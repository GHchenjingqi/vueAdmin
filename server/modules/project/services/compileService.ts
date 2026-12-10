import { createHash } from 'node:crypto'
import VideoProject from '../models/VideoProject.js'
import VideoShot from '../models/VideoShot.js'
import ProjectAsset from '../models/ProjectAsset.js'
import ShotAsset from '../models/ShotAsset.js'
import VisualAsset from '../../asset/models/VisualAsset.js'
import AssetVersion from '../../asset/models/AssetVersion.js'
import AssetImage from '../../asset/models/AssetImage.js'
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

/** 从资产版本快照解析出编译所需的锚定词/负向词/图片 */
async function resolveAsset(assetId: number, version: number, role: string, overrideImageId?: number | null): Promise<ResolvedAsset | null> {
  const asset = await VisualAsset.findOne({ where: { id: assetId } })
  if (!asset) return null
  const versionRow = await AssetVersion.findOne({ where: { assetId, version } })
  const snapshot: any = versionRow ? (versionRow as any).snapshot : {}
  const imagesAll = await AssetImage.findAll({ where: { assetId, version }, order: [['sort', 'ASC']] })
  let images = imagesAll.map((img) => ({
    id: Number((img as any).id),
    url: String((img as any).url ?? ''),
    role: String((img as any).role ?? 'other'),
    isPrimary: Number((img as any).isPrimary ?? 0),
  }))
  if (overrideImageId) images = images.filter((img) => img.id === Number(overrideImageId))
  return {
    assetId,
    code: String((asset as any).code ?? `A${assetId}`),
    type: (asset as any).type,
    role,
    anchorText: snapshot.anchorText ?? (asset as any).anchorText ?? null,
    negativeText: snapshot.negativeText ?? (asset as any).negativeText ?? null,
    lexiconKey: snapshot.lexiconKey ?? (asset as any).lexiconKey ?? null,
    weight: 1,
    images: images.filter((img) => img.url),
  }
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

/** 构造一条镜头的编译上下文（项目锁定资产 + 本镜额外资产 + 词条占位） */
async function buildContext(projectId: number, shotRow: any): Promise<Omit<CompileShotInput, 'shot' | 'compilerVersion'>> {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  const p: any = project

  const projectAssets = await ProjectAsset.findAll({ where: { projectId, locked: 1 }, order: [['sort', 'ASC']] })
  const shotAssets = await ShotAsset.findAll({ where: { shotId: shotRow.id }, order: [['id', 'ASC']] })
  const pairs: Array<{ assetId: number; version: number; role: string; imageId?: number | null }> = [
    ...projectAssets.map((row) => ({
      assetId: Number((row as any).assetId),
      version: Number((row as any).assetVersion),
      role: String((row as any).role),
    })),
    ...shotAssets.map((row) => ({
      assetId: Number((row as any).assetId),
      version: Number((row as any).assetVersion),
      role: String((row as any).role),
      imageId: (row as any).refImageId,
    })),
  ]
  const resolved: ResolvedAsset[] = []
  for (const pair of pairs) {
    const asset = await resolveAsset(pair.assetId, pair.version, pair.role, pair.imageId)
    if (asset) resolved.push(asset)
  }

  // 首尾帧 URL 作为第一帧/尾帧资产注入（无资产时以 URL 形式进入 references）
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

  const lock: ProjectLockSnapshot = {
    title: p.title,
    synopsis: p.synopsis,
    ...(p.lockSnapshot && typeof p.lockSnapshot === 'object' ? (p.lockSnapshot as ProjectLockSnapshot) : {}),
    aspectRatio: p.aspectRatio,
    fps: p.fps,
    version: p.version,
  }
  // 词条内容由 P5 的词条服务读取；这里留结构化占位，避免项目域与词条域强耦合。
  // 资产自身的 lexiconKey 已进 trace；词条文本注入点在 P4 工作台接 API 时补齐。
  const lexicon: ResolvedLexicon = {}
  return { projectLock: lock, assets: resolved, lexicon }
}

/** 全量编译：写回 promptZh/promptEn/compilerVersion/compiledAt，返回每镜结果 + 时间码 */
export async function compileProject(projectId: number) {
  const project = await VideoProject.findOne({ where: { id: projectId, isDeleted: 0 } })
  if (!project) throw new AppError(404, '项目不存在')
  const shots = await VideoShot.findAll({
    where: { projectId },
    order: [
      ['sort', 'ASC'],
      ['shotNo', 'ASC'],
    ],
  })
  if (!shots.length) throw new AppError(400, '项目没有镜头，无法编译')

  const contexts: Array<Omit<CompileShotInput, 'shot' | 'compilerVersion'>> = []
  const drafts: ShotDraft[] = []
  for (const row of shots) {
    contexts.push(await buildContext(projectId, row))
    drafts.push(toShotDraft(row))
  }

  const compiled = compileProjectShots(drafts, (shot) => {
    const index = drafts.findIndex((d) => d.id === shot.id)
    return contexts[index]
  })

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
export async function compileOne(shotId: number, modelKey = 'default') {
  const shot = await VideoShot.findOne({ where: { id: shotId } })
  if (!shot) throw new AppError(404, '镜头不存在')
  const row = shot as any
  const context = await buildContext(row.projectId, row)
  const key = cacheKey(context.projectLock.version ?? 1, row.updatedAt, modelKey)
  const cached = cache.get(key)
  if (cached) return { ...cached, cached: true }
  const result = compileShot({ ...context, shot: toShotDraft(row), compilerVersion: COMPILER_VERSION })
  return put(key, result)
}
