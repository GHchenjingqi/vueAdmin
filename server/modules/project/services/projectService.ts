import { Op, fn, col } from 'sequelize'
import VideoProject, { type ProjectStatus } from '../models/VideoProject.js'
import ProjectAsset, { type ProjectAssetRole } from '../models/ProjectAsset.js'
import VideoShot, { type ShotStatus } from '../models/VideoShot.js'
import AssetVersion from '../../asset/models/AssetVersion.js'
import { AppError } from '../../../middleware/errorHandler.js'

/** 项目编号 PJ-YYYYMMDD-NNN，按已有同日编号取最大序号 +1。纯函数，便于测试 */
export function nextProjectCode(existingCodes: string[], now = new Date()): string {
  const stamp = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('')
  const prefix = `PJ-${stamp}-`
  const re = new RegExp(`^PJ-${stamp}-(\\d{3})$`)
  let max = 0
  for (const code of existingCodes) {
    const m = re.exec(code)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`
}

/** 镜号 S01 / S02 ... */
export const shotCode = (shotNo: number): string => `S${String(shotNo).padStart(2, '0')}`

/** 时长统一为正整数 1-30 秒，与前端 normalizeSeconds 一致 */
export function normalizeSeconds(value: unknown): number {
  const parsed = Math.round(Number(value))
  return Number.isFinite(parsed) ? Math.min(30, Math.max(1, parsed)) : 4
}

export interface ProjectInput {
  title: string
  synopsis?: string | null
  aspectRatio?: string
  fps?: number
  targetDuration?: number | null
  styleAssetId?: number | null
  costumeAssetId?: number | null
}

export interface ShotInput {
  name?: string | null
  seconds?: number
  durationSec?: number
  actionPrompt?: string | null
  cameraMove?: string | null
  camera?: string | null
  shotSize?: string | null
  cameraAngle?: string | null
  transition?: string | null
  dialogue?: string | null
  sfx?: string | null
  negativePrompt?: string | null
  continuityMode?: 'chain' | 'reference' | 'free'
  sort?: number
}

function normalizePage(params: { page?: number; pageSize?: number }) {
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 10))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

/** 乐观锁：带 version 时比对，不一致返回 409；不带 version 时放行（兼容内部调用） */
async function assertVersion(row: any, version: unknown): Promise<void> {
  if (version === undefined || version === null || version === '') return
  if (Number(version) !== Number(row.version)) throw new AppError(409, '数据已被其他操作修改，请刷新后重试')
}

/** 项目结构变更统一递增版本，使 compileOne 的 lockVersion 缓存键失效 */
async function bumpProjectVersion(project: any): Promise<number> {
  const next = Number(project.version ?? 0) + 1
  await project.update({ version: next } as any)
  return next
}

/** 列表：聚合镜头数、总时长与绑定资产数，避免前端逐个项目调详情（复审 B-3） */
export async function listProjects(params: { page?: number; pageSize?: number; status?: ProjectStatus } = {}) {
  const { page, pageSize, offset } = normalizePage(params)
  const where: any = { isDeleted: 0 }
  if (params.status) where.status = params.status
  const { rows, count } = await VideoProject.findAndCountAll({ where, order: [['id', 'DESC']], offset, limit: pageSize })
  const ids = rows.map((row) => Number(row.id)).filter(Boolean)
  if (!ids.length) return { list: [], total: count, page, pageSize }

  const [shotStats, assetStats] = (await Promise.all([
    VideoShot.findAll({
      attributes: ['projectId', [fn('COUNT', col('id')), 'shotCount'], [fn('COALESCE', fn('SUM', col('durationSec')), 0), 'totalSeconds']],
      where: { projectId: { [Op.in]: ids } },
      group: ['projectId'],
      raw: true,
    }),
    ProjectAsset.findAll({
      attributes: ['projectId', [fn('COUNT', col('id')), 'assetCount']],
      where: { projectId: { [Op.in]: ids } },
      group: ['projectId'],
      raw: true,
    }),
  ])) as any

  const shotMap = new Map<number, { shotCount: number; totalSeconds: number }>(
    (shotStats as any[]).map((row) => [Number(row.projectId), { shotCount: Number(row.shotCount) || 0, totalSeconds: Number(row.totalSeconds) || 0 }]),
  )
  const assetMap = new Map<number, number>((assetStats as any[]).map((row) => [Number(row.projectId), Number(row.assetCount) || 0]))
  const list = rows.map((row) => {
    const id = Number(row.id)
    const stats = shotMap.get(id)
    return {
      ...row.toJSON(),
      shotCount: stats?.shotCount ?? 0,
      totalSeconds: stats?.totalSeconds ?? 0,
      assetCount: assetMap.get(id) ?? 0,
    }
  })
  return { list, total: count, page, pageSize }
}

export async function getProject(id: number, withRelated: string[] = []) {
  const project = await VideoProject.findOne({ where: { id, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  const result: Record<string, unknown> = { project: project.toJSON() }
  if (withRelated.includes('shots')) {
    const shots = await VideoShot.findAll({
      where: { projectId: id },
      order: [
        ['sort', 'ASC'],
        ['shotNo', 'ASC'],
      ],
    })
    result.shots = shots.map((row) => row.toJSON())
  }
  if (withRelated.includes('assets')) {
    const assets = await ProjectAsset.findAll({ where: { projectId: id }, order: [['sort', 'ASC']] })
    result.assets = assets.map((row) => row.toJSON())
  }
  return result
}

export async function createProject(input: ProjectInput, ownerId: number) {
  const title = input.title?.trim()
  if (!title) throw new AppError(400, '项目名不能为空')
  const existing = await VideoProject.findAll({ attributes: ['code'], raw: true })
  const code = nextProjectCode((existing as any[]).map((row) => row.code))
  const project = await VideoProject.create({
    code,
    title,
    synopsis: input.synopsis ?? null,
    aspectRatio: input.aspectRatio ?? '16:9',
    fps: input.fps ?? 24,
    targetDuration: input.targetDuration ?? null,
    styleAssetId: input.styleAssetId ?? null,
    costumeAssetId: input.costumeAssetId ?? null,
    status: 'draft',
    lockSnapshot: null,
    coverUrl: null,
    ownerId,
    teamId: null,
    legacyPromptId: null,
    version: 1,
    isDeleted: 0,
  } as any)
  return { projectId: project.id, code: project.code }
}

export async function updateProject(
  id: number,
  input: Partial<ProjectInput> & { status?: ProjectStatus; version?: number; lockSnapshot?: Record<string, unknown> },
  ownerId: number,
) {
  const project = await VideoProject.findOne({ where: { id, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if (project.ownerId !== ownerId) throw new AppError(403, '只有创建者可以修改项目')
  await assertVersion(project, input.version)

  const patch: any = {}
  for (const key of ['title', 'synopsis', 'aspectRatio', 'fps', 'targetDuration', 'styleAssetId', 'costumeAssetId', 'status', 'lockSnapshot'] as const) {
    if (input[key] !== undefined) patch[key] = input[key]
  }
  if (patch.title !== undefined) {
    patch.title = String(patch.title).trim()
    if (!patch.title) throw new AppError(400, '项目名不能为空')
  }
  patch.version = Number(project.version) + 1
  await project.update(patch)
  return (await VideoProject.findOne({ where: { id } }))!.toJSON()
}

export async function deleteProject(id: number, ownerId: number) {
  const project = await VideoProject.findOne({ where: { id, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if (project.ownerId !== ownerId) throw new AppError(403, '只有创建者可以删除项目')
  await project.update({ isDeleted: 1, version: Number(project.version) + 1 } as any)
}

/** 绑定资产并锁定版本；同 project+asset+role 已存在则更新版本 */
export async function bindAsset(
  projectId: number,
  input: { assetId: number; assetVersion?: number; role: ProjectAssetRole; weight?: number; sort?: number; locked?: number },
  ownerId: number,
) {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if (project.ownerId !== ownerId) throw new AppError(403, '只有创建者可以绑定资产')
  if (!input.assetId || !input.role) throw new AppError(400, 'assetId 与 role 必填')

  let lockedVersion = input.assetVersion
  if (lockedVersion === undefined || lockedVersion === null) {
    // 未指定版本时取资产当前生效版本快照；无已发布版本则锁 v1
    const versionRow = await AssetVersion.findOne({ where: { assetId: input.assetId }, order: [['version', 'DESC']] })
    lockedVersion = versionRow ? Number((versionRow as any).version) : 1
  }
  const where = { projectId, assetId: input.assetId, role: input.role }
  const existing = await ProjectAsset.findOne({ where })
  let result: any
  if (existing) {
    await existing.update({
      assetVersion: lockedVersion,
      weight: input.weight ?? (existing as any).weight,
      sort: input.sort ?? (existing as any).sort,
      locked: input.locked ?? 1,
    } as any)
    result = (await ProjectAsset.findOne({ where }))!.toJSON()
  } else {
    const row = await ProjectAsset.create({
      projectId,
      assetId: input.assetId,
      assetVersion: lockedVersion,
      role: input.role,
      weight: input.weight ?? 1,
      sort: input.sort ?? 0,
      locked: input.locked ?? 1,
    } as any)
    result = row.toJSON()
  }
  await bumpProjectVersion(project)
  return result
}

export async function unbindAsset(projectId: number, assetId: number, ownerId: number) {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if (project.ownerId !== ownerId) throw new AppError(403, '只有创建者可以解绑资产')
  const rows = await ProjectAsset.findAll({ where: { projectId, assetId } })
  for (const row of rows) await row.destroy()
  await bumpProjectVersion(project)
}

/** 内容字段：任一变化都意味着旧编译结果作废（sort 只影响顺序，不算内容） */
const CONTENT_FIELDS = [
  'name',
  'actionPrompt',
  'cameraMove',
  'shotSize',
  'cameraAngle',
  'transition',
  'dialogue',
  'sfx',
  'negativePrompt',
  'continuityMode',
  'durationSec',
]

function shotPatch(input: ShotInput, shotNo: number, sort: number): any {
  const seconds = normalizeSeconds(input.seconds ?? input.durationSec ?? 4)
  return {
    shotNo,
    code: shotCode(shotNo),
    name: input.name ?? null,
    durationSec: seconds,
    actionPrompt: input.actionPrompt ?? null,
    cameraMove: input.cameraMove ?? input.camera ?? null,
    shotSize: input.shotSize ?? null,
    cameraAngle: input.cameraAngle ?? null,
    transition: input.transition ?? null,
    dialogue: input.dialogue ?? null,
    sfx: input.sfx ?? null,
    negativePrompt: input.negativePrompt ?? null,
    continuityMode: input.continuityMode ?? 'free',
    status: 'draft' as ShotStatus,
    sort,
    version: 1,
  }
}

export async function addShot(projectId: number, input: ShotInput, ownerId: number) {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if (project.ownerId !== ownerId) throw new AppError(403, '只有创建者可以添加镜头')
  const existing = await VideoShot.findAll({ where: { projectId }, attributes: ['shotNo'], raw: true })
  const shotNo = (existing as any[]).reduce((max, row) => Math.max(max, Number(row.shotNo) || 0), 0) + 1
  const sort = input.sort ?? shotNo
  const row = await VideoShot.create({ projectId, ...shotPatch(input, shotNo, sort) } as any)
  return row.toJSON()
}

export async function updateShot(shotId: number, input: Partial<ShotInput> & { version?: number }, ownerId: number) {
  const shot = await VideoShot.findOne({ where: { id: shotId } })
  if (!shot) throw new AppError(404, '镜头不存在')
  const project = await VideoProject.findOne({ where: { id: (shot as any).projectId, isDeleted: 0 } })
  if (!project || (project as any).ownerId !== ownerId) throw new AppError(403, '只有创建者可以修改镜头')
  await assertVersion(shot, input.version)

  const patch: any = {}
  for (const key of ['name', 'actionPrompt', 'shotSize', 'cameraAngle', 'transition', 'dialogue', 'sfx', 'negativePrompt', 'continuityMode', 'sort'] as const) {
    if (input[key] !== undefined) patch[key] = input[key]
  }
  if (input.cameraMove !== undefined) patch.cameraMove = input.cameraMove
  else if (input.camera !== undefined) patch.cameraMove = input.camera
  if (input.seconds !== undefined || input.durationSec !== undefined) {
    patch.durationSec = normalizeSeconds(input.seconds ?? input.durationSec)
  }
  // 内容变更后旧编译结果失效：回到草稿态并清空 promptZh/promptEn，避免继续显示过期提示词（复审 B-2）
  const contentChanged = CONTENT_FIELDS.some((key) => key in patch && String(patch[key] ?? '') !== String((shot as any)[key] ?? ''))
  if (contentChanged) {
    patch.status = 'draft' as ShotStatus
    patch.promptZh = null
    patch.promptEn = null
    patch.compilerVersion = null
    patch.compiledAt = null
  }
  patch.version = Number((shot as any).version) + 1
  await shot.update(patch)
  if (contentChanged) await bumpProjectVersion(project)
  return (await VideoShot.findOne({ where: { id: shotId } }))!.toJSON()
}

export async function deleteShot(shotId: number, ownerId: number) {
  const shot = await VideoShot.findOne({ where: { id: shotId } })
  if (!shot) throw new AppError(404, '镜头不存在')
  const project = await VideoProject.findOne({ where: { id: (shot as any).projectId, isDeleted: 0 } })
  if (!project || (project as any).ownerId !== ownerId) throw new AppError(403, '只有创建者可以删除镜头')
  await shot.destroy()
}

/** 批量排序：body 为 [{ shotId, sort }]，按给定顺序重排并连续编号 shotNo */
export async function reorderShots(projectId: number, items: Array<{ shotId: number; sort: number }>, ownerId: number) {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  if ((project as any).ownerId !== ownerId) throw new AppError(403, '只有创建者可以排序镜头')
  if (!Array.isArray(items) || !items.length) throw new AppError(400, '排序列表不能为空')

  const shots = await VideoShot.findAll({ where: { projectId } })
  const byId = new Map(shots.map((row) => [Number((row as any).id), row]))
  const ordered = [...items].sort((a, b) => Number(a.sort) - Number(b.sort))
  for (let index = 0; index < ordered.length; index++) {
    const item = ordered[index]
    const row = byId.get(Number(item.shotId))
    if (!row) throw new AppError(400, `镜头 ${item.shotId} 不属于本项目`)
    await row.update({ sort: index + 1, shotNo: index + 1, code: shotCode(index + 1) } as any)
    byId.delete(Number(item.shotId))
  }
  // 未在列表中的镜头排到末尾
  let tail = ordered.length + 1
  for (const row of byId.values()) {
    await row.update({ sort: tail, shotNo: tail, code: shotCode(tail) } as any)
    tail++
  }
  await bumpProjectVersion(project)
  const result = await VideoShot.findAll({ where: { projectId }, order: [['sort', 'ASC']] })
  return result.map((row) => row.toJSON())
}

/**
 * 导入旧 localStorage 草稿：lock 原样存入 lockSnapshot，shots 转成 video_shots。
 * 全部字段做类型归一，坏草稿不会让项目页崩溃。
 */
export function normalizeLockImport(raw: unknown): { lock: Record<string, unknown>; shots: ShotInput[] } | null {
  if (!raw || typeof raw !== 'object') return null
  const draft = raw as Record<string, unknown>
  if (!Array.isArray(draft.shots)) return null
  const lock = draft.lock && typeof draft.lock === 'object' ? (draft.lock as Record<string, unknown>) : {}
  const shots: ShotInput[] = draft.shots.map((item) => {
    const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    const text = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
    return {
      name: text(row.name),
      seconds: normalizeSeconds(row.seconds ?? row.durationSec ?? 4),
      actionPrompt: text(row.actionPrompt),
      camera: text(row.camera ?? row.cameraMove),
      shotSize: text(row.shotSize),
      cameraAngle: text(row.cameraAngle),
      transition: text(row.transition),
      dialogue: text(row.dialogue),
      sfx: text(row.sfx),
      negativePrompt: text(row.negativePrompt),
    }
  })
  return { lock, shots }
}

export async function importLock(raw: unknown, title: string, ownerId: number) {
  const parsed = normalizeLockImport(raw)
  if (!parsed) throw new AppError(400, '草稿格式不正确，缺少 shots 列表')
  const created = await createProject({ title, synopsis: (parsed.lock.synopsis as string) ?? null }, ownerId)
  const projectId = created.projectId
  const project = await VideoProject.findOne({ where: { id: projectId } })
  await project!.update({ lockSnapshot: parsed.lock, status: 'storyboard' } as any)
  for (let index = 0; index < parsed.shots.length; index++) {
    await VideoShot.create({ projectId, ...shotPatch(parsed.shots[index], index + 1, index + 1) } as any)
  }
  return { projectId: created.projectId, code: created.code, shots: parsed.shots.length }
}
