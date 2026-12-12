import { createHash } from 'node:crypto'
import { Op } from 'sequelize'
import VideoProject from '../models/VideoProject.js'
import VideoShot from '../models/VideoShot.js'
import ProjectAsset from '../models/ProjectAsset.js'
import ShotAsset from '../models/ShotAsset.js'
import VisualAsset from '../../asset/models/VisualAsset.js'
import AssetVersion from '../../asset/models/AssetVersion.js'
import AssetImage from '../../asset/models/AssetImage.js'
import StyleEntry from '../../lexicon/models/StyleEntry.js'
import CostumeEntry from '../../lexicon/models/CostumeEntry.js'
import LexiconEntry from '../../lexicon/models/LexiconEntry.js'
import { assertShotOwner } from './projectAccess.js'
import { AppError } from '../../../middleware/errorHandler.js'
import {
  compileProjectShots,
  compileShot,
  COMPILER_VERSION,
  type CompiledShot,
  type CompileShotInput,
  type ProjectLockSnapshot,
  type ResolvedAsset,
  type ResolvedLexicon,
  type ShotDraft,
} from './compilerV2.js'

/** 内存缓存：命中直接返回，避免重复编译（计划 5.3 第 9 步） */
const cache = new Map<string, CompiledShot>()
const CACHE_LIMIT = 500

export const cacheKey = (lockVersion: number, shotUpdatedAt: string | Date, modelKey: string, compilerVersion = COMPILER_VERSION): string =>
  createHash('sha1')
    .update([lockVersion, new Date(shotUpdatedAt).getTime(), modelKey, compilerVersion].join('|'))
    .digest('hex')

function put(key: string, value: CompiledShot): CompiledShot {
  if (cache.size >= CACHE_LIMIT) {
    const first = cache.keys().next().value
    if (first) cache.delete(first)
  }
  cache.set(key, value)
  return value
}

export function clearCompileCache(): void {
  cache.clear()
}

type AssetPair = { assetId: number; version: number; role: string; imageId?: number | null; weight: number }

interface CompileBatch {
  lock: ProjectLockSnapshot
  projectAssets: any[]
  shotAssets: any[]
  assets: Map<number, any>
  versions: Map<string, any>
  images: Map<string, any[]>
  lexicon: ResolvedLexicon
}

const pairKey = (assetId: number, version: number): string => `${assetId}:${version}`

const leafOf = (value: unknown): string => {
  if (!Array.isArray(value)) return ''
  const last = value[value.length - 1]
  return String(Array.isArray(last) ? (last[last.length - 1] ?? '') : (last ?? ''))
}

const lockValue = (lock: ProjectLockSnapshot, key: string): unknown => (lock as Record<string, unknown>)[key]

const LIB_TARGET: Record<string, 'scene' | 'composition' | 'light' | 'camera'> = {
  scene: 'scene',
  composition: 'composition',
  lightcolor: 'light',
  camera: 'camera',
}

/** 按锁定区读取词条：分维度编号、relatedIds 与 lexiconKeys 都是单次批量查询 */
async function loadLexicon(lock: ProjectLockSnapshot): Promise<ResolvedLexicon> {
  const styleKey = String(lockValue(lock, 'styleKey') ?? leafOf(lockValue(lock, 'stylePath')) ?? '')
  const costumeKey = String(lockValue(lock, 'costumeKey') ?? leafOf(lockValue(lock, 'costumePath')) ?? '')
  const numbersOf = (key: string): string[] => {
    const value = lockValue(lock, key)
    return Array.isArray(value) ? value.map(leafOf).filter(Boolean) : []
  }
  const conditions: any[] = []
  for (const [libraryId, key] of [
    ['scene', 'sceneNos'],
    ['composition', 'compositionNos'],
    ['lightcolor', 'lightNos'],
    ['camera', 'cameraNos'],
  ]) {
    for (const no of numbersOf(key)) conditions.push({ libraryId, no: Number(no) })
  }
  const related = lockValue(lock, 'relatedIds')
  if (Array.isArray(related)) {
    for (const id of related) {
      const numeric = Number(id)
      if (Number.isFinite(numeric)) conditions.push({ id: numeric })
    }
  }
  const lexiconKeys = lockValue(lock, 'lexiconKeys')
  if (Array.isArray(lexiconKeys)) {
    for (const item of lexiconKeys) {
      if (typeof item === 'string' && item.includes(':')) {
        const [libraryId, no] = item.split(':')
        if (libraryId && no) conditions.push({ libraryId, no: Number(no) })
      } else if (item && typeof item === 'object') {
        const row = item as Record<string, unknown>
        if (row.libraryId && row.no) conditions.push({ libraryId: String(row.libraryId), no: Number(row.no) })
      }
    }
  }

  const [entries, style, costume] = await Promise.all([
    conditions.length ? LexiconEntry.findAll({ where: { [Op.or]: conditions }, order: [['id', 'ASC']] }) : Promise.resolve([]),
    styleKey ? StyleEntry.findByPk(styleKey) : Promise.resolve(null),
    costumeKey ? CostumeEntry.findByPk(costumeKey) : Promise.resolve(null),
  ])
  const grouped: Record<'scene' | 'composition' | 'light' | 'camera', string[]> = { scene: [], composition: [], light: [], camera: [] }
  for (const row of entries as any[]) {
    const target = LIB_TARGET[String(row.libraryId)]
    if (target && row.promptZh) grouped[target].push(String(row.promptZh))
  }
  return {
    style: style ? { zh: (style as any).promptZh ?? '', en: (style as any).promptEn ?? '' } : null,
    costume: costume
      ? { zh: (costume as any).promptZh ?? '', en: (costume as any).promptEn ?? '', negative: ((costume as any).negativeZh ?? []).join('，') }
      : null,
    scene: grouped.scene,
    composition: grouped.composition,
    light: grouped.light,
    camera: grouped.camera,
  }
}

/** 一次性预加载编译所需全部数据；查询次数固定，与镜头数无关 */
export async function loadCompileBatch(projectId: number, shotIds: number[]): Promise<CompileBatch> {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  const [projectAssets, shotAssets] = await Promise.all([
    ProjectAsset.findAll({ where: { projectId, locked: 1 }, order: [['sort', 'ASC']] }),
    shotIds.length ? ShotAsset.findAll({ where: { shotId: { [Op.in]: shotIds } }, order: [['id', 'ASC']] }) : Promise.resolve([]),
  ])
  const pairs: AssetPair[] = [
    ...(projectAssets as any[]).map((row) => ({
      assetId: Number(row.assetId),
      version: Number(row.assetVersion),
      role: String(row.role),
      weight: Number(row.weight) || 1,
    })),
    ...(shotAssets as any[]).map((row) => ({
      assetId: Number(row.assetId),
      version: Number(row.assetVersion),
      role: String(row.role),
      imageId: row.refImageId,
      weight: Number(row.weight) || 1,
    })),
  ]
  const assetIds = [...new Set(pairs.map((pair) => pair.assetId))]
  const [assets, versions, images] = await Promise.all([
    assetIds.length ? VisualAsset.findAll({ where: { id: { [Op.in]: assetIds } } }) : Promise.resolve([]),
    assetIds.length ? AssetVersion.findAll({ where: { assetId: { [Op.in]: assetIds } } }) : Promise.resolve([]),
    assetIds.length ? AssetImage.findAll({ where: { assetId: { [Op.in]: assetIds } }, order: [['sort', 'ASC']] }) : Promise.resolve([]),
  ])
  const assetMap = new Map<number, any>((assets as any[]).map((row) => [Number(row.id), row]))
  const versionMap = new Map<string, any>((versions as any[]).map((row) => [pairKey(Number(row.assetId), Number(row.version)), row]))
  const imageMap = new Map<string, any[]>()
  for (const row of images as any[]) {
    const key = pairKey(Number(row.assetId), Number(row.version))
    const list = imageMap.get(key) ?? []
    list.push(row)
    imageMap.set(key, list)
  }
  const p: any = project
  const lock: ProjectLockSnapshot = {
    title: p.title,
    synopsis: p.synopsis,
    ...(p.lockSnapshot && typeof p.lockSnapshot === 'object' ? (p.lockSnapshot as ProjectLockSnapshot) : {}),
    aspectRatio: p.aspectRatio,
    fps: p.fps,
    version: p.version,
  }
  return {
    lock,
    projectAssets: projectAssets as any[],
    shotAssets: shotAssets as any[],
    assets: assetMap,
    versions: versionMap,
    images: imageMap,
    lexicon: await loadLexicon(lock),
  }
}

/** 从预加载批次中组装一条镜头的编译上下文，不再访问数据库 */
export function contextForShot(batch: CompileBatch, shotRow: any): Omit<CompileShotInput, 'shot' | 'compilerVersion'> {
  const pairs: AssetPair[] = [
    ...batch.projectAssets.map((row) => ({
      assetId: Number(row.assetId),
      version: Number(row.assetVersion),
      role: String(row.role),
      weight: Number(row.weight) || 1,
    })),
    ...batch.shotAssets
      .filter((row) => Number(row.shotId) === Number(shotRow.id))
      .map((row) => ({
        assetId: Number(row.assetId),
        version: Number(row.assetVersion),
        role: String(row.role),
        imageId: row.refImageId,
        weight: Number(row.weight) || 1,
      })),
  ]
  const resolved: ResolvedAsset[] = []
  for (const pair of pairs) {
    const asset = batch.assets.get(pair.assetId)
    if (!asset) continue
    const snapshotRow = batch.versions.get(pairKey(pair.assetId, pair.version))
    const snapshot: any = snapshotRow ? snapshotRow.snapshot : {}
    let images = (batch.images.get(pairKey(pair.assetId, pair.version)) ?? []).map((img) => ({
      id: Number(img.id),
      url: String(img.url ?? ''),
      role: String(img.role ?? 'other'),
      isPrimary: Number(img.isPrimary ?? 0),
    }))
    if (pair.imageId) images = images.filter((img) => img.id === Number(pair.imageId))
    resolved.push({
      assetId: pair.assetId,
      code: String(asset.code ?? `A${pair.assetId}`),
      type: asset.type,
      role: pair.role,
      anchorText: snapshot.anchorText ?? asset.anchorText ?? null,
      negativeText: snapshot.negativeText ?? asset.negativeText ?? null,
      lexiconKey: snapshot.lexiconKey ?? asset.lexiconKey ?? null,
      weight: pair.weight,
      images: images.filter((img) => img.url),
    })
  }

  if (shotRow.firstFrameUrl) {
    resolved.push({
      assetId: Number(shotRow.firstFrameAssetId ?? 0),
      code: 'FIRST',
      type: 'scene',
      role: 'first_frame',
      weight: 1,
      images: [{ id: 0, url: shotRow.firstFrameUrl, role: 'first_frame' }],
    })
  }
  if (shotRow.lastFrameUrl) {
    resolved.push({
      assetId: Number(shotRow.lastFrameAssetId ?? 0),
      code: 'LAST',
      type: 'scene',
      role: 'last_frame',
      weight: 1,
      images: [{ id: 0, url: shotRow.lastFrameUrl, role: 'last_frame' }],
    })
  }
  return { projectLock: batch.lock, assets: resolved, lexicon: batch.lexicon }
}

/** 从 video_shots 行转 ShotDraft */
export const toShotDraft = (row: any): ShotDraft => ({
  id: row.id,
  code: row.code,
  name: row.name,
  durationSec: row.durationSec,
  actionPrompt: row.actionPrompt,
  cameraMove: row.cameraMove,
  shotSize: row.shotSize,
  cameraAngle: row.cameraAngle,
  transition: row.transition,
  dialogue: row.dialogue,
  sfx: row.sfx,
  negativePrompt: row.negativePrompt,
})

/** 全量编译：写回 promptZh/promptEn/compilerVersion/compiledAt，返回每镜结果 + 时间码 */
export async function compileProject(projectId: number, ownerId?: number) {
  // 全量编译会写回 promptZh/status，属写操作：传 ownerId 时校验项目归属（P2-2）
  if (ownerId !== undefined) {
    const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
    if (!project) throw new AppError(404, '项目不存在')
    if ((project as any).ownerId !== ownerId) throw new AppError(403, '只有创建者可以编译该项目')
  }
  const shots = await VideoShot.findAll({
    where: { projectId },
    order: [
      ['sort', 'ASC'],
      ['shotNo', 'ASC'],
    ],
  })
  if (!shots.length) throw new AppError(400, '项目没有镜头，无法编译')
  const batch = await loadCompileBatch(
    projectId,
    (shots as any[]).map((row) => Number(row.id)),
  )
  const drafts = (shots as any[]).map(toShotDraft)
  const contexts = (shots as any[]).map((row) => contextForShot(batch, row))
  const compiled = compileProjectShots(drafts, (shot) => contexts[drafts.findIndex((draft) => draft.id === shot.id)])

  for (let index = 0; index < shots.length; index++) {
    const row = shots[index] as any
    const result = compiled[index]
    await row.update({
      promptZh: result.promptZh,
      promptEn: result.promptEn,
      compilerVersion: COMPILER_VERSION,
      compiledAt: new Date(),
      status: 'ready',
    })
  }
  return { projectId, compilerVersion: COMPILER_VERSION, shots: compiled }
}

/** 单镜编译：带缓存，命中直接返回；编译结果不写库（由全量编译或前端落库） */
export async function compileOne(shotId: number, modelKey = 'default', ownerId?: number) {
  // 传 ownerId 时校验镜头归属：编译结果会暴露他人的锁定区与提示词（P2-2）
  const shot = ownerId === undefined ? await VideoShot.findOne({ where: { id: shotId } }) : await assertShotOwner(shotId, ownerId)
  if (!shot) throw new AppError(404, '镜头不存在')
  const row = shot as any
  const batch = await loadCompileBatch(row.projectId, [shotId])
  const context = contextForShot(batch, row)
  const key = cacheKey(context.projectLock.version ?? 1, row.updatedAt, modelKey)
  const cached = cache.get(key)
  if (cached) return { ...cached, cached: true }
  const result = compileShot({ ...context, shot: toShotDraft(row), compilerVersion: COMPILER_VERSION })
  return put(key, result)
}
