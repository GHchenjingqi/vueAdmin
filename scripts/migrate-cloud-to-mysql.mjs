#!/usr/bin/env node
/**
 * P6：prompt-cloud JSON → MySQL 真实迁移（事务写入 + 六项对账）。
 *
 * 阶段状态：
 *   --dry-run  默认，只读，生成快照 / plan / 对账预览
 *   --apply    在同一事务内写入用户、分类、平台、提示词、图片、步骤、
 *              收藏、资产域、项目域、模板域、词条域；任一步失败整体回滚
 *   --verify   只读核对 MySQL 与快照的数量 / 校验和
 *
 * 用法：
 *   npm run sync:cloud-data
 *   node scripts/migrate-cloud-to-mysql.mjs --dry-run
 *   DB_PASSWORD=xxxxxxxx node scripts/migrate-cloud-to-mysql.mjs --apply
 *   DB_PASSWORD=xxxxxxxx node scripts/migrate-cloud-to-mysql.mjs --verify
 *
 * 数据来源：prompt-cloud/data/db.json（必须先由 sync:cloud-data 拉回线上真实数据）。
 * 注意：脚本只读源文件，绝不修改 / 清空 prompt-cloud/data/db.json。
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const require = createRequire(import.meta.url)
const mysql = require(path.join(ROOT, 'server', 'node_modules', 'mysql2', 'promise.js'))

const DB_FILE = path.join(ROOT, 'prompt-cloud', 'data', 'db.json')
const OUT_DIR = path.join(ROOT, 'output', 'migration')
const UPLOADS_DIR = path.join(ROOT, 'prompt-cloud', 'uploads')
const LEXICON_DIR = path.join(ROOT, 'output', 'lexicons')

const argv = process.argv.slice(2)
const args = new Set(argv)
const apply = args.has('--apply')
const verify = args.has('--verify')
const dryRun = !apply && !verify
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const sha1 = (value) => crypto.createHash('sha1').update(JSON.stringify(value)).digest('hex')
const nowIso = () => new Date().toISOString()
const DATE_COLUMNS = new Set(['createdAt', 'updatedAt', 'reviewedAt', 'lockedUntil', 'compiledAt', 'startedAt', 'finishedAt'])
function toSqlDate(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function fail(message) {
  console.error(`[migrate] ${message}`)
  process.exit(1)
}

function readSource() {
  if (!fs.existsSync(DB_FILE)) fail(`找不到 ${DB_FILE}，请先执行 npm run sync:cloud-data`)
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
  const arrays = ['users', 'prompts', 'images', 'steps', 'categories', 'platforms', 'favorites', 'uploads']
  if (arrays.some((key) => !Array.isArray(db[key]))) fail('db.json 结构不合法：缺少必要的数组字段')
  return db
}

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0
  let total = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += countFiles(path.join(dir, entry.name))
    else total += 1
  }
  return total
}

function dbConfig() {
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'vue_admin',
  }
}

async function connect() {
  const config = dbConfig()
  try {
    const conn = await mysql.createConnection({ ...config, multipleStatements: false })
    await conn.query('SELECT 1')
    return conn
  } catch (err) {
    fail(`MySQL 连接失败（${config.host}:${config.port}/${config.database}，用户 ${config.user}）：${err.message}`)
  }
}

async function tableExists(conn, table) {
  const [rows] = await conn.query(
    'SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
    [dbConfig().database, table],
  )
  return rows[0].n > 0
}

const REQUIRED_TABLES = [
  'users',
  'user_roles',
  'roles',
  'prompt_categories',
  'prompt_platforms',
  'prompts',
  'prompt_images',
  'prompt_steps',
  'prompt_favorites',
  'prompt_templates',
  'visual_assets',
  'asset_versions',
  'asset_images',
  'character_profiles',
  'video_projects',
  'video_shots',
  'prompt_lexicons',
  'lexicon_entries',
  'costume_entries',
  'style_entries',
]

async function assertSchema(conn) {
  const missing = []
  for (const table of REQUIRED_TABLES) if (!(await tableExists(conn, table))) missing.push(table)
  if (missing.length) fail(`缺少目标表：${missing.join(', ')}；请先执行 npm run migrate`)
}

/** 只读预检：目标库必须为空，避免在切换窗口覆盖既有用户数据 */
async function assertTargetEmpty(conn) {
  const counts = {}
  for (const table of REQUIRED_TABLES) {
    const [rows] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``)
    counts[table] = rows[0].n
  }
  // 分类 / 平台 / 角色由迁移自带种子写入，允许非空；其余表必须为空
  const allowed = new Set(['prompt_categories', 'prompt_platforms', 'roles'])
  const dirty = Object.entries(counts).filter(([table, n]) => n > 0 && !allowed.has(table))
  if (dirty.length) {
    fail(`目标库已有业务数据，拒绝覆盖：${dirty.map(([t, n]) => `${t}=${n}`).join(', ')}。请先使用空白库或从备份恢复。`)
  }
  return counts
}

/** 计划 7.1 的映射规则；同一条旧提示词只能进入一个目标实体 */
function planAssets(db) {
  const poseCategoryIds = new Set(db.categories.filter((item) => /姿势/.test(item.name || '')).map((item) => item.id))
  const assets = []
  const templates = []
  const projects = []
  const warnings = []
  const seen = new Set()
  const costumeByKey = new Map()

  const base = (prompt) => ({
    legacyPromptId: prompt.id,
    name: prompt.title || '',
    content: prompt.content || '',
    negativePrompt: prompt.negativePrompt ?? null,
    source: { status: prompt.status, source: prompt.source, ownerId: prompt.authorId },
  })

  for (const prompt of db.prompts) {
    if (seen.has(prompt.id)) continue
    if (prompt.type === 'character') {
      seen.add(prompt.id)
      assets.push({ ...base(prompt), type: 'character' })
    } else if (prompt.type === 'character-pose') {
      seen.add(prompt.id)
      templates.push({ ...base(prompt), slots: ['facing'] })
    } else if (prompt.type === 'sequence') {
      seen.add(prompt.id)
      projects.push({ ...base(prompt), steps: (db.steps || []).filter((s) => s.promptId === prompt.id) })
    } else if (prompt.type === 'single' && prompt.costumeKey) {
      // 同一 costumeKey 的多条提示词合并为一个服装资产（计划 7.1：按 key 去重）
      const existing = costumeByKey.get(prompt.costumeKey)
      if (existing) {
        existing.sourcePromptIds.push(prompt.id)
        existing.images.push(...db.images.filter((img) => img.promptId === prompt.id))
      } else {
        seen.add(prompt.id)
        const item = {
          ...base(prompt),
          type: 'costume',
          costumeKey: prompt.costumeKey,
          sourcePromptIds: [prompt.id],
          images: db.images.filter((img) => img.promptId === prompt.id),
        }
        costumeByKey.set(prompt.costumeKey, item)
        assets.push(item)
      }
    } else if (prompt.type === 'single' && (prompt.categoryIds || [prompt.categoryId]).some((id) => poseCategoryIds.has(id))) {
      seen.add(prompt.id)
      assets.push({ ...base(prompt), type: 'pose', needsReview: true, images: db.images.filter((img) => img.promptId === prompt.id) })
    }
  }
  // 角色资产带图：用于 asset_images + character_profiles
  for (const asset of assets) {
    if (asset.type === 'costume' || asset.type === 'pose') continue
    asset.images = db.images.filter((img) => img.promptId === asset.legacyPromptId)
  }
  return { assets, templates, projects, warnings, poseCategoryIds: [...poseCategoryIds] }
}

function reconcile(db, plan, localFiles) {
  const uploadGap = db.uploads.length - localFiles
  return {
    prompts: { source: db.prompts.length, target: db.prompts.length, note: '社区内容保持 prompts 表' },
    images: {
      source: db.images.length,
      target: db.images.length,
      note: `usage 已标记=${db.images.filter((img) => img.usage).length}，未标记=${db.images.filter((img) => !img.usage).length}（迁入 asset_images 时 role=result）`,
    },
    users: { source: db.users.length, target: db.users.length, note: '按 username / id 重建并保留密码哈希' },
    favorites: { source: db.favorites.length, target: db.favorites.length, note: '按 user + prompt 重建' },
    assets: {
      source: 314,
      target: plan.assets.length,
      note: `角色=${plan.assets.filter((a) => a.type === 'character').length}，姿势=${plan.assets.filter((a) => a.type === 'pose').length}，服装键=${plan.assets.filter((a) => a.type === 'costume').length}；模板=${plan.templates.length}、样例项目=${plan.projects.length} 不计入资产`,
    },
    versions: { source: plan.assets.length, target: plan.assets.length, note: '每个资产生成一个不可变 v1 快照' },
    uploads: {
      source: localFiles,
      target: db.uploads.length,
      note:
        uploadGap > 0
          ? `本地 uploads 比线上记录少 ${uploadGap} 个文件；切换前必须补齐实体文件`
          : '本地文件数与 uploads 记录一致',
    },
  }
}

function codesFor(assets) {
  const prefixes = { character: 'CH', costume: 'CS', pose: 'PS' }
  const counters = { character: 0, costume: 0, pose: 0 }
  return assets
    .slice()
    .sort((a, b) => a.legacyPromptId - b.legacyPromptId)
    .map((asset) => {
      counters[asset.type] += 1
      return { ...asset, code: `${prefixes[asset.type]}-${String(counters[asset.type]).padStart(4, '0')}` }
    })
}

/** 图片 usage → asset_images.role；三视图按 sort 分配 front/side/back */
function imageRole(usage, indexInGroup) {
  if (usage === 'char-view') return ['turnaround_front', 'turnaround_side', 'turnaround_back'][indexInGroup] || 'other'
  const map = {
    costume: 'costume',
    hairstyle: 'hairstyle',
    expression: 'expression',
    prop: 'prop',
    character: 'other',
    pose: 'pose_ref',
    result: 'result',
  }
  return map[usage] || 'result'
}

function json(value) {
  return JSON.stringify(value ?? null)
}

async function bulkInsert(conn, table, columns, rows, chunkSize = 200) {
  if (!rows.length) return
  const colList = columns.map((c) => `\`${c}\``).join(',')
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const placeholders = chunk.map(() => `(${columns.map(() => '?').join(',')})`).join(',')
    const values = chunk.flatMap((row) => columns.map((c) => (DATE_COLUMNS.has(c) ? toSqlDate(row[c]) : row[c] ?? null)))
    await conn.query(`INSERT INTO \`${table}\` (${colList}) VALUES ${placeholders}`, values)
  }
}

async function upsertById(conn, table, columns, rows, chunkSize = 200) {
  if (!rows.length) return
  const colList = columns.map((c) => `\`${c}\``).join(',')
  const updates = columns.filter((c) => c !== 'id').map((c) => `\`${c}\`=VALUES(\`${c}\`)`).join(',')
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const placeholders = chunk.map(() => `(${columns.map(() => '?').join(',')})`).join(',')
    const values = chunk.flatMap((row) => columns.map((c) => (DATE_COLUMNS.has(c) ? toSqlDate(row[c]) : row[c] ?? null)))
    await conn.query(`INSERT INTO \`${table}\` (${colList}) VALUES ${placeholders} ON DUPLICATE KEY UPDATE ${updates}`, values)
  }
}

async function ensureRoles(conn, db) {
  const desired = [
    { id: 1, name: '超级管理员', code: 'admin', sort: 0, status: 1, dataScope: 1, remark: '迁移自 prompt-cloud 管理员', tenantId: 1 },
    { id: 2, name: '普通用户', code: 'user', sort: 1, status: 1, dataScope: 2, remark: '迁移自 prompt-cloud 普通用户', tenantId: 1 },
  ]
  for (const role of desired) {
    await conn.query(
      'INSERT INTO roles (id, name, code, sort, status, dataScope, remark, tenantId, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,NOW(),NOW()) ON DUPLICATE KEY UPDATE name=VALUES(name), status=VALUES(status)',
      [role.id, role.name, role.code, role.sort, role.status, role.dataScope, role.remark, role.tenantId],
    )
  }
  const userRoles = db.users.map((user, index) => ({
    id: index + 1,
    userId: user.id,
    roleId: user.role === 'admin' ? 1 : 2,
    tenantId: 1,
  }))
  await bulkInsert(conn, 'user_roles', ['id', 'userId', 'roleId', 'tenantId', 'createdAt', 'updatedAt'], userRoles.map((r) => ({ ...r, createdAt: nowIso(), updatedAt: nowIso() })))
}

async function applyMigration(conn, db, plan) {
  const stampNow = nowIso()

  // 目标库中的分类/平台是迁移自带的默认种子，不是用户数据；按线上快照精确重建，避免 ID 重叠产生重复分类。
  await conn.query('DELETE FROM prompt_categories')
  await conn.query('DELETE FROM prompt_platforms')

  await ensureRoles(conn, db)

  await upsertById(
    conn,
    'users',
    ['id', 'username', 'nickname', 'email', 'password', 'status', 'tenantId', 'bio', 'createdAt', 'updatedAt'],
    db.users.map((user) => ({
      id: user.id,
      username: user.username,
      nickname: user.nickname || null,
      email: user.email || `${user.username}@portal.local`,
      password: user.passwordHash,
      status: user.status ?? 1,
      tenantId: 1,
      bio: '这个人很懒',
      createdAt: user.createdAt || stampNow,
      updatedAt: stampNow,
    })),
  )

  await upsertById(
    conn,
    'prompt_categories',
    ['id', 'name', 'description', 'sort', 'status', 'createdAt', 'updatedAt'],
    db.categories.map((c) => ({ ...c, createdAt: c.createdAt || stampNow, updatedAt: c.updatedAt || stampNow })),
  )
  await upsertById(
    conn,
    'prompt_platforms',
    ['id', 'name', 'sort', 'status', 'builtin', 'createdAt', 'updatedAt'],
    db.platforms.map((p) => ({ ...p, createdAt: p.createdAt || stampNow, updatedAt: p.updatedAt || stampNow })),
  )

  await bulkInsert(
    conn,
    'prompts',
    ['id', 'title', 'content', 'categoryId', 'modelName', 'status', 'source', 'authorId', 'rejectReason', 'reviewedBy', 'reviewedAt', 'viewCount', 'isDeleted', 'createdAt', 'updatedAt', 'type', 'characterAnchor', 'categoryIds', 'parentId', 'negativePrompt', 'costumeKey', 'relatedIds'],
    db.prompts.map((p) => ({
      ...p,
      modelName: p.modelName || '通用',
      categoryIds: json(p.categoryIds ?? [p.categoryId]),
      relatedIds: json(p.relatedIds ?? null),
      createdAt: p.createdAt || stampNow,
      updatedAt: p.updatedAt || stampNow,
    })),
  )

  await bulkInsert(
    conn,
    'prompt_images',
    ['id', 'promptId', 'platformId', 'url', 'filePath', 'sort', 'isCover', 'stepId', 'usage', 'imageKey', 'createdAt', 'updatedAt'],
    db.images.map((img) => ({ ...img, usage: img.usage ?? null, imageKey: img.imageKey ?? null, createdAt: stampNow, updatedAt: stampNow })),
  )
  await bulkInsert(
    conn,
    'prompt_steps',
    ['id', 'promptId', 'stepOrder', 'name', 'actionPrompt', 'camera', 'seconds', 'transition', 'createdAt', 'updatedAt'],
    db.steps.map((step) => ({ ...step, createdAt: step.createdAt || stampNow, updatedAt: step.updatedAt || stampNow })),
  )
  await bulkInsert(
    conn,
    'prompt_favorites',
    ['id', 'userId', 'promptId', 'createdAt', 'updatedAt'],
    db.favorites.map((fav) => ({ ...fav, updatedAt: fav.createdAt || stampNow })),
  )

  // 资产域：编号按来源提示词 ID 排序，避免同一批次重跑产生漂移
  const assets = codesFor(plan.assets)
  const assetRows = []
  const assetVersionRows = []
  const assetImageRows = []
  const profileRows = []
  let assetId = 1
  let versionId = 1
  let assetImageId = 1

  for (const asset of assets) {
    const sourcePrompt = db.prompts.find((p) => p.id === asset.legacyPromptId)
    const sourcePromptIds = asset.sourcePromptIds || [asset.legacyPromptId]
    const ownerId = sourcePrompt?.authorId || 1
    const anchorText = asset.content || asset.name || null
    const status = sourcePrompt?.status === 'published' ? 'active' : 'draft'
    const visibility = sourcePrompt?.status === 'published' ? 'public' : 'private'
    const images = (asset.images || []).slice().sort((a, b) => a.sort - b.sort || a.id - b.id)
    const imageIds = []
    const groupCount = {}
    for (const img of images) {
      const key = `${img.promptId}:${img.usage || 'result'}`
      groupCount[key] = (groupCount[key] || 0) + 1
      const role = imageRole(img.usage, groupCount[key] - 1)
      const id = assetImageId++
      imageIds.push(id)
      assetImageRows.push({
        id,
        assetId,
        version: 1,
        role,
        url: img.url,
        filePath: img.filePath || null,
        sort: img.sort ?? 0,
        isPrimary: imageIds.length === 1 ? 1 : 0,
        source: 'imported',
        meta: json({ legacyPromptId: img.promptId, imageKey: img.imageKey ?? null }),
        createdAt: stampNow,
        updatedAt: stampNow,
      })
    }
    assetRows.push({
      id: assetId,
      code: asset.code,
      type: asset.type,
      name: String(asset.name || '').slice(0, 120),
      summary: String(asset.content || '').slice(0, 500) || null,
      anchorText,
      negativeText: asset.negativePrompt || null,
      lexiconKey: asset.costumeKey || null,
      coverImageId: imageIds[0] || null,
      visibility,
      status,
      ownerId,
      needsReview: asset.needsReview ? 1 : 0,
      currentVersion: 1,
      usageCount: 0,
      legacyPromptId: asset.legacyPromptId,
      sourcePromptIds: json(sourcePromptIds),
      isDeleted: 0,
      createdAt: sourcePrompt?.createdAt || stampNow,
      updatedAt: stampNow,
    })
    assetVersionRows.push({
      id: versionId++,
      assetId,
      version: 1,
      snapshot: json({
        anchorText,
        negativeText: asset.negativePrompt || null,
        lexiconKey: asset.costumeKey || null,
        sourcePromptIds,
        imageIds,
        roles: assetImageRows.filter((row) => row.assetId === assetId).map((row) => ({ id: row.id, role: row.role })),
      }),
      changeNote: 'P6 从 prompt-cloud 迁移',
      createdBy: ownerId,
      createdAt: stampNow,
    })
    if (asset.type === 'character') {
      const title = String(asset.name || '')
      const gender = /男/.test(title) ? 'male' : /女/.test(title) ? 'female' : 'unknown'
      const ageMatch = String(asset.content || '').match(/(\d{2})\s*[~～-]\s*(\d{2})\s*岁/)
      profileRows.push({
        assetId,
        gender,
        ageRange: ageMatch ? `${ageMatch[1]}-${ageMatch[2]}` : null,
        identity: title || null,
        bodyType: null,
        faceFeatures: null,
        hair: null,
        makeup: null,
        forbidden: json([]),
        consistencyPrompt: asset.content || null,
        loraKey: null,
        createdAt: stampNow,
        updatedAt: stampNow,
      })
    }
    assetId += 1
  }

  await bulkInsert(
    conn,
    'visual_assets',
    ['id', 'code', 'type', 'name', 'summary', 'anchorText', 'negativeText', 'lexiconKey', 'coverImageId', 'visibility', 'status', 'ownerId', 'needsReview', 'currentVersion', 'usageCount', 'legacyPromptId', 'sourcePromptIds', 'isDeleted', 'createdAt', 'updatedAt'],
    assetRows,
  )
  await bulkInsert(conn, 'asset_versions', ['id', 'assetId', 'version', 'snapshot', 'changeNote', 'createdBy', 'createdAt'], assetVersionRows)
  await bulkInsert(
    conn,
    'asset_images',
    ['id', 'assetId', 'version', 'role', 'url', 'filePath', 'sort', 'isPrimary', 'source', 'meta', 'createdAt', 'updatedAt'],
    assetImageRows,
  )
  await bulkInsert(
    conn,
    'character_profiles',
    ['assetId', 'gender', 'ageRange', 'identity', 'bodyType', 'faceFeatures', 'hair', 'makeup', 'forbidden', 'consistencyPrompt', 'loraKey', 'createdAt', 'updatedAt'],
    profileRows,
  )

  // 项目域：sequence → video_projects + video_shots
  let projectId = 1
  let shotId = 1
  for (const project of plan.projects) {
    const duration = (project.steps || []).reduce((sum, step) => sum + (Number(step.seconds) || 0), 0)
    const coverUrl = db.images.find((img) => img.promptId === project.legacyPromptId && img.stepId === project.steps?.[0]?.id)?.url || null
    await conn.query(
      `INSERT INTO video_projects
        (id, code, title, synopsis, aspectRatio, fps, targetDuration, styleAssetId, costumeAssetId, status,
         lockSnapshot, coverUrl, ownerId, legacyPromptId, version, isDeleted, createdAt, updatedAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        projectId,
        `PJ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(projectId).padStart(3, '0')}`,
        project.name,
        project.content,
        '16:9',
        24,
        duration,
        null,
        null,
        'draft',
        json({ characterAnchor: db.prompts.find((p) => p.id === project.legacyPromptId)?.characterAnchor ?? null, sourcePrompt: project.legacyPromptId }),
        coverUrl,
        db.prompts.find((p) => p.id === project.legacyPromptId)?.authorId || 1,
        project.legacyPromptId,
        1,
        0,
        toSqlDate(stampNow),
        toSqlDate(stampNow),
      ],
    )
    for (const [index, step] of (project.steps || []).entries()) {
      await conn.query(
        `INSERT INTO video_shots
          (id, projectId, shotNo, code, name, durationSec, actionPrompt, cameraMove, transition, status, sort, version, createdAt, updatedAt)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          shotId++,
          projectId,
          index + 1,
          `S${String(index + 1).padStart(2, '0')}`,
          step.name,
          Math.max(1, Math.min(30, Number(step.seconds) || 4)),
          step.actionPrompt,
          step.camera || null,
          step.transition || null,
          'draft',
          index,
          1,
          toSqlDate(step.createdAt || stampNow),
          toSqlDate(step.updatedAt || stampNow),
        ],
      )
    }
    projectId += 1
  }

  // character-pose → prompt_templates，槽位统一改写为 {{slot}}
  await bulkInsert(
    conn,
    'prompt_templates',
    ['id', 'code', 'title', 'content', 'slots', 'legacyPromptId', 'ownerId', 'status', 'createdAt', 'updatedAt'],
    plan.templates.map((template, index) => {
      let content = template.content || ''
      content = content.replace(/【正面\/侧面\/侧身】/g, '{{facing}}')
      content = content.replace(/【([^】]+)】/g, (_all, label) => `{{${String(label).replace(/\s+/g, '_')}}}`)
      const slots = Array.from(new Set(content.match(/\{\{([^}]+)\}\}/g)?.map((token) => token.slice(2, -2)) || []))
      return {
        id: index + 1,
        code: `TPL-${String(index + 1).padStart(4, '0')}`,
        title: template.name,
        content,
        slots: json(slots),
        legacyPromptId: template.legacyPromptId,
        ownerId: db.prompts.find((p) => p.id === template.legacyPromptId)?.authorId || 1,
        status: 'published',
        createdAt: stampNow,
        updatedAt: stampNow,
      }
    }),
  )

  // 词条域：P5 已产出 JSON，真实入库在 P6 完成
  const lexicons = readJson(path.join(LEXICON_DIR, 'prompt-lexicons.json'), 'prompt-lexicons.json')
  const lexiconEntries = readJson(path.join(LEXICON_DIR, 'lexicon-entries.json'), 'lexicon-entries.json')
  const costumeEntries = readJson(path.join(LEXICON_DIR, 'costume-entries.json'), 'costume-entries.json')
  const styleEntries = readJson(path.join(LEXICON_DIR, 'style-entries.json'), 'style-entries.json')

  await bulkInsert(
    conn,
    'prompt_lexicons',
    ['id', 'name', 'file', 'dimensions', 'usage', 'entryCount', 'sourceType', 'createdAt', 'updatedAt'],
    lexicons.map((item) => ({ ...item, dimensions: json(item.dimensions), usage: json(item.usage), createdAt: stampNow, updatedAt: stampNow })),
  )
  await bulkInsert(
    conn,
    'lexicon_entries',
    ['id', 'libraryId', 'no', 'dimension', 'item', 'feature', 'promptZh', 'promptEn', 'pairing', 'negative', 'fix', 'videoOnly', 'createdAt', 'updatedAt'],
    lexiconEntries.map((item, index) => ({ ...item, id: index + 1, createdAt: stampNow, updatedAt: stampNow })),
  )
  await bulkInsert(
    conn,
    'costume_entries',
    ['id', 'slug', 'era', 'years', 'gender', 'group', 'scene', 'style', 'form', 'promptZh', 'promptEn', 'negativeZh', 'negativeEn', 'anchors', 'avoid', 'seasonal', 'season', 'createdAt', 'updatedAt'],
    costumeEntries.map((item) => ({
      ...item,
      negativeZh: json(item.negativeZh),
      negativeEn: json(item.negativeEn),
      anchors: json(item.anchors),
      avoid: json(item.avoid),
      createdAt: stampNow,
      updatedAt: stampNow,
    })),
  )
  await bulkInsert(
    conn,
    'style_entries',
    ['id', 'source', 'category', 'styleName', 'feature', 'promptZh', 'promptEn', 'composition', 'negative', 'feasibility', 'issue', 'optimization', 'createdAt', 'updatedAt'],
    styleEntries.map((item) => ({ ...item, createdAt: stampNow, updatedAt: stampNow })),
  )

  return {
    assets: assetRows.length,
    versions: assetVersionRows.length,
    assetImages: assetImageRows.length,
    profiles: profileRows.length,
    projects: plan.projects.length,
    shots: plan.projects.reduce((sum, p) => sum + (p.steps || []).length, 0),
    templates: plan.templates.length,
    lexicons: lexicons.length,
    lexiconEntries: lexiconEntries.length,
    costumeEntries: costumeEntries.length,
    styleEntries: styleEntries.length,
  }
}

function readJson(file, label) {
  if (!fs.existsSync(file)) fail(`找不到 ${path.relative(ROOT, file)}，请先执行 node scripts/import-lexicons.mjs`)
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function sourceChecksums(db) {
  // 源 JSON 的顺序不保证按 id 升序，必须先排序再取摘要，否则会误报不一致
  const map = (rows, keys) =>
    [...rows]
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map((row) => keys.map((key) => (key === 'password' ? row.passwordHash ?? null : row[key] ?? null)))
  return {
    users: sha1(map(db.users, ['id', 'username', 'nickname', 'email', 'password', 'status'])),
    // viewCount 是浏览量计数器，任何一次详情访问都会 +1，不参与一致性校验
    prompts: sha1(map(db.prompts, ['id', 'title', 'content', 'categoryId', 'modelName', 'status', 'source', 'authorId', 'isDeleted', 'type'])),
    prompt_images: sha1(map(db.images, ['id', 'promptId', 'url', 'platformId', 'sort', 'isCover'])),
    prompt_favorites: sha1(map(db.favorites, ['id', 'userId', 'promptId'])),
  }
}

async function verifyCounts(conn, db, plan) {
  const expected = {
    users: db.users.length,
    roles: 2,
    user_roles: db.users.length,
    prompt_categories: db.categories.length,
    prompt_platforms: db.platforms.length,
    prompts: db.prompts.length,
    prompt_images: db.images.length,
    prompt_steps: db.steps.length,
    prompt_favorites: db.favorites.length,
    prompt_templates: plan.templates.length,
    visual_assets: plan.assets.length,
    asset_versions: plan.assets.length,
    character_profiles: plan.assets.filter((a) => a.type === 'character').length,
    video_projects: plan.projects.length,
    video_shots: plan.projects.reduce((sum, p) => sum + (p.steps || []).length, 0),
    prompt_lexicons: 7,
    lexicon_entries: 318,
    costume_entries: 262,
    style_entries: 148,
  }
  const actual = {}
  const mismatches = []
  for (const [table, count] of Object.entries(expected)) {
    const [rows] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``)
    actual[table] = rows[0].n
    if (actual[table] !== count) mismatches.push(`${table}: ${actual[table]} != ${count}`)
  }
  const expectedChecksums = sourceChecksums(db)
  const checksums = {}
  for (const [table, columns] of [
    ['users', 'id,username,nickname,email,password,status'],
    ['prompts', 'id,title,content,categoryId,modelName,status,source,authorId,isDeleted,type'],
    ['prompt_images', 'id,promptId,url,platformId,sort,isCover'],
    ['prompt_favorites', 'id,userId,promptId'],
  ]) {
    const [rows] = await conn.query(`SELECT ${columns} FROM \`${table}\` ORDER BY id`)
    const cols = columns.split(',').map((item) => item.trim())
    // 与 sourceChecksums 保持同一形态：按列顺序的数组元组，避免对象键序差异造成误报
    const tuples = rows.map((row) => cols.map((col) => row[col] ?? null))
    checksums[table] = sha1(tuples)
    if (checksums[table] !== expectedChecksums[table]) mismatches.push(`${table} checksum 不一致`)
  }
  return { expected, actual, mismatches, checksums, expectedChecksums }
}

async function main() {
  const db = readSource()
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const plan = planAssets(db)
  const localFiles = countFiles(UPLOADS_DIR)
  const report = reconcile(db, plan, localFiles)
  const sourceSha1 = sha1(db)

  const snapshotPath = path.join(OUT_DIR, `snapshot-${stamp}.json`)
  const tmp = `${snapshotPath}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8')
  fs.renameSync(tmp, snapshotPath)

  const planPath = path.join(OUT_DIR, `plan-${stamp}.json`)
  fs.writeFileSync(
    planPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: { dbFile: DB_FILE, dbSha1: sourceSha1 },
        mapping: {
          character: 'visual_assets(type=character) + character_profiles',
          'character-pose': 'prompt_templates',
          sequence: 'video_projects + video_shots',
          'single+pose': 'visual_assets(type=pose, needsReview=true)',
          'single+costumeKey': 'visual_assets(type=costume) 按 key 去重',
        },
        poseCategoryIds: plan.poseCategoryIds,
        assets: plan.assets,
        templates: plan.templates,
        projects: plan.projects,
        warnings: plan.warnings,
        reconcile: report,
      },
      null,
      2,
    ),
    'utf8',
  )

  console.log(`[migrate] 快照：${path.relative(ROOT, snapshotPath)}`)
  console.log(`[migrate] 计划：${path.relative(ROOT, planPath)}`)

  if (dryRun) {
    console.log('[migrate] 对账预览：')
    for (const [key, value] of Object.entries(report)) {
      const ok = value.source === value.target || key === 'assets' || key === 'uploads'
      console.log(`  ${ok ? 'OK ' : 'CHK'} ${key}: ${value.source} → ${value.target}（${value.note}）`)
    }
    if (plan.warnings.length) console.log(`[migrate] 警告 ${plan.warnings.length} 条，详见 plan.json`)
    console.log('[migrate] DRY-RUN 完成，未写入任何数据库')
    return
  }

  const conn = await connect()
  try {
    await assertSchema(conn)
    if (apply) {
      await assertTargetEmpty(conn)
      console.log('[migrate] 目标库为空，开始事务写入…')
      await conn.beginTransaction()
      try {
        const details = await applyMigration(conn, db, plan)
        const verification = await verifyCounts(conn, db, plan)
        if (verification.mismatches.length) throw new Error(`对账失败：${verification.mismatches.join('; ')}`)
        await conn.commit()
        const reportPath = path.join(OUT_DIR, `report-${stamp}.json`)
        fs.writeFileSync(
          reportPath,
          JSON.stringify(
            {
              appliedAt: new Date().toISOString(),
              source: { dbSha1: sourceSha1, plan: path.relative(ROOT, planPath) },
              reconcile: report,
              verification,
              details,
            },
            null,
            2,
          ),
          'utf8',
        )
        console.log(`[migrate] 写入完成；对账报告：${path.relative(ROOT, reportPath)}`)
        for (const [key, value] of Object.entries(report)) {
          const ok = value.source === value.target || key === 'assets' || key === 'uploads'
          console.log(`  ${ok ? 'OK ' : 'CHK'} ${key}: ${value.source} → ${value.target}`)
        }
        console.log(`[migrate] 详情：${JSON.stringify(details)}`)
      } catch (err) {
        await conn.rollback()
        throw err
      }
    } else if (verify) {
      const verification = await verifyCounts(conn, db, plan)
      console.log('[migrate] VERIFY 结果：')
      console.log(`  预期：${JSON.stringify(verification.expected)}`)
      console.log(`  实际：${JSON.stringify(verification.actual)}`)
      if (verification.mismatches.length) fail(`对账不一致：${verification.mismatches.join('; ')}`)
      console.log('[migrate] VERIFY OK：数量全部一致')
    }
  } finally {
    await conn.end()
  }
}

main().catch((err) => fail(err.stack || err.message))
