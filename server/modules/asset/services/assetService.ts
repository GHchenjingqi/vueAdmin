import { Op } from 'sequelize'
import VisualAsset, { type AssetType } from '../models/VisualAsset.js'
import AssetVersion from '../models/AssetVersion.js'
import AssetImage, { type AssetImageRole } from '../models/AssetImage.js'
import CharacterProfile from '../models/CharacterProfile.js'
import { AppError } from '../../../middleware/errorHandler.js'

/** 编号前缀：计划 3.4 编号与命名 */
export const ASSET_CODE_PREFIX: Record<AssetType, string> = {
  character: 'CH',
  costume: 'CS',
  scene: 'SC',
  prop: 'PR',
  pose: 'PS',
}

/** 已知编号集合里，按类型前缀取最大序号 +1；空集合从 1 起。纯函数，便于独立测试 */
export function nextCode(type: AssetType, existingCodes: string[]): string {
  const prefix = ASSET_CODE_PREFIX[type]
  const re = new RegExp(`^${prefix}-(\\d{4})$`)
  let max = 0
  for (const code of existingCodes) {
    const m = re.exec(code)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`
}

export interface AssetQuery {
  page?: number
  pageSize?: number
  keyword?: string
  type?: AssetType
  status?: string
  owner?: number
}

export interface AssetInput {
  type: AssetType
  name: string
  summary?: string | null
  anchorText?: string | null
  negativeText?: string | null
  lexiconKey?: string | null
  visibility?: 'private' | 'team' | 'public'
  teamId?: number | null
  needsReview?: number
  legacyPromptId?: number | null
  sourcePromptIds?: number[] | null
}

export interface ProfileInput {
  gender?: 'female' | 'male' | 'unknown'
  ageRange?: string | null
  identity?: string | null
  bodyType?: string | null
  faceFeatures?: string | null
  hair?: string | null
  makeup?: string | null
  forbidden?: unknown[] | null
  consistencyPrompt?: string | null
  loraKey?: string | null
}

export interface ImageInput {
  url: string
  filePath?: string | null
  role?: AssetImageRole
  width?: number | null
  height?: number | null
  sort?: number
  isPrimary?: number
  source?: 'upload' | 'generated' | 'imported'
  meta?: Record<string, unknown> | null
}

function normalizePage(params: AssetQuery) {
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 10))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

/** 组装不可变版本快照：资产基础字段 + 角色档案 + 当前图片列表 */
export function buildSnapshot(asset: any, profile: any, images: any[]): Record<string, unknown> {
  return {
    type: asset.type,
    name: asset.name,
    summary: asset.summary ?? null,
    anchorText: asset.anchorText ?? null,
    negativeText: asset.negativeText ?? null,
    lexiconKey: asset.lexiconKey ?? null,
    coverImageId: asset.coverImageId ?? null,
    visibility: asset.visibility,
    profile: profile ? { ...profile } : null,
    images: images.map((img) => ({
      id: img.id,
      role: img.role,
      url: img.url,
      filePath: img.filePath ?? null,
      sort: img.sort,
      isPrimary: img.isPrimary,
      source: img.source,
    })),
  }
}

export async function listAssets(params: AssetQuery) {
  const { page, pageSize, offset } = normalizePage(params)
  const where: any = { isDeleted: 0 }
  if (params.type) where.type = params.type
  if (params.status) where.status = params.status
  if (params.owner) where.ownerId = Number(params.owner)
  if (params.keyword) where.name = { [Op.like]: `%${params.keyword}%` }

  const { rows, count } = await VisualAsset.findAndCountAll({
    where,
    order: [['id', 'ASC']],
    offset,
    limit: pageSize,
  })
  return { list: rows.map((row) => row.toJSON()), total: count, page, pageSize }
}

export async function getAsset(id: number) {
  const asset = await VisualAsset.findOne({ where: { id, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  return asset.toJSON()
}

/** 详情：基础信息 + 已发布/草稿两组图片 + 角色档案；公开视图只读 images */
export async function getAssetDetail(id: number) {
  const asset = await VisualAsset.findOne({ where: { id, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  const currentVersion = Number((asset as any).currentVersion) || 0
  const draftVersion = currentVersion + 1
  const [activeVersion, publishedRows, draftRows, profile] = await Promise.all([
    currentVersion > 0 ? AssetVersion.findOne({ where: { assetId: id, version: currentVersion } }) : Promise.resolve(null),
    currentVersion > 0 ? AssetImage.findAll({ where: { assetId: id, version: currentVersion }, order: [['sort', 'ASC']] }) : Promise.resolve([]),
    AssetImage.findAll({ where: { assetId: id, version: draftVersion }, order: [['sort', 'ASC']] }),
    asset.type === 'character' ? CharacterProfile.findOne({ where: { assetId: id } }) : Promise.resolve(null),
  ])
  const publishedImages = publishedRows.map((img) => img.toJSON())
  const draftImages = draftRows.map((img) => img.toJSON())
  return {
    asset: asset.toJSON(),
    currentVersion,
    draftVersion,
    activeVersion: activeVersion ? activeVersion.toJSON() : null,
    images: publishedImages,
    publishedImages,
    draftImages,
    profile: profile ? profile.toJSON() : null,
  }
}

export async function createAsset(input: AssetInput, ownerId: number, profile?: ProfileInput) {
  const name = input.name?.trim()
  if (!name) throw new AppError(400, '资产名称不能为空')
  if (!input.type) throw new AppError(400, '资产类型不能为空')

  // 编号基于同类型已有 code 生成（含软删除，避免编号复用）
  const existing = await VisualAsset.findAll({ attributes: ['code'], where: { type: input.type }, raw: true })
  const code = nextCode(
    input.type,
    (existing as any[]).map((row) => row.code),
  )

  const asset = await VisualAsset.create({
    code,
    type: input.type,
    name,
    summary: input.summary ?? null,
    anchorText: input.anchorText ?? null,
    negativeText: input.negativeText ?? null,
    lexiconKey: input.lexiconKey ?? null,
    visibility: input.visibility ?? 'private',
    status: 'draft',
    ownerId,
    teamId: input.teamId ?? null,
    needsReview: input.needsReview ?? 0,
    currentVersion: 0, // 草稿：未发布，首次发布生成 v1
    usageCount: 0,
    legacyPromptId: input.legacyPromptId ?? null,
    sourcePromptIds: input.sourcePromptIds ?? null,
    isDeleted: 0,
  } as any)

  if (input.type === 'character') {
    await CharacterProfile.create({
      assetId: asset.id,
      gender: profile?.gender ?? 'unknown',
      ageRange: profile?.ageRange ?? null,
      identity: profile?.identity ?? null,
      bodyType: profile?.bodyType ?? null,
      faceFeatures: profile?.faceFeatures ?? null,
      hair: profile?.hair ?? null,
      makeup: profile?.makeup ?? null,
      forbidden: profile?.forbidden ?? null,
      consistencyPrompt: profile?.consistencyPrompt ?? null,
      loraKey: profile?.loraKey ?? null,
    } as any)
  }

  return { assetId: asset.id, code: asset.code }
}

export async function updateAsset(id: number, input: Partial<AssetInput>, ownerId: number) {
  const asset = await VisualAsset.findOne({ where: { id, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  if (asset.ownerId !== ownerId) throw new AppError(403, '只有所有者可以修改资产')

  const patch: any = {}
  for (const key of ['name', 'summary', 'anchorText', 'negativeText', 'lexiconKey', 'visibility', 'teamId'] as const) {
    if (input[key] !== undefined) patch[key] = input[key]
  }
  if (patch.name !== undefined) {
    patch.name = String(patch.name).trim()
    if (!patch.name) throw new AppError(400, '资产名称不能为空')
  }
  await asset.update(patch)
  return asset.toJSON()
}

export async function deleteAsset(id: number, ownerId: number) {
  const asset = await VisualAsset.findOne({ where: { id, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  if (asset.ownerId !== ownerId) throw new AppError(403, '只有所有者可以删除资产')
  await asset.update({ isDeleted: 1 } as any)
}

export async function addImages(assetId: number, input: ImageInput[], ownerId: number) {
  const asset = await VisualAsset.findOne({ where: { id: assetId, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  if (asset.ownerId !== ownerId) throw new AppError(403, '只有所有者可以添加图片')
  if (!input.length) throw new AppError(400, '图片列表不能为空')
  for (const img of input) {
    if (!img.url?.trim()) throw new AppError(400, '图片地址不能为空')
  }

  // 图片归属到待发布版本：草稿期 currentVersion=0 → v1；已发布 currentVersion=n → 下一版 n+1
  const draftVersion = asset.currentVersion + 1
  const rows = await AssetImage.bulkCreate(
    input.map((img) => ({
      assetId,
      version: draftVersion,
      role: img.role ?? 'other',
      url: img.url,
      filePath: img.filePath ?? null,
      width: img.width ?? null,
      height: img.height ?? null,
      sort: img.sort ?? 0,
      isPrimary: img.isPrimary ?? 0,
      source: img.source ?? 'upload',
      meta: img.meta ?? null,
    })) as any[],
  )
  return rows.map((row) => row.toJSON())
}

export async function deleteImage(assetId: number, imageId: number, ownerId: number) {
  const asset = await VisualAsset.findOne({ where: { id: assetId, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  if (asset.ownerId !== ownerId) throw new AppError(403, '只有所有者可以删除图片')
  const image = await AssetImage.findOne({ where: { id: imageId, assetId } })
  if (!image) throw new AppError(404, '图片不存在')
  await image.destroy()
  if (asset.coverImageId === imageId) await asset.update({ coverImageId: null } as any)
}

/** 发布新版本：构造不可变快照，写 asset_versions，更新 currentVersion 与状态 */
export async function publishAsset(assetId: number, ownerId: number, changeNote?: string) {
  const asset = await VisualAsset.findOne({ where: { id: assetId, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  if (asset.ownerId !== ownerId) throw new AppError(403, '只有所有者可以发布资产')

  const publishedVersion = asset.currentVersion + 1
  const profile = asset.type === 'character' ? await CharacterProfile.findOne({ where: { assetId } }) : null
  // 发布读取待发布版本的图片。
  // 兼容：若历史/迁移数据把图片直接放在 currentVersion（未 +1）下则回退读取，
  // 保证「空图片草稿发布」与「已有图片发布」都能产出正确快照。
  let images = await AssetImage.findAll({ where: { assetId, version: publishedVersion }, order: [['sort', 'ASC']] })
  if (!images.length && publishedVersion > 1) {
    images = await AssetImage.findAll({ where: { assetId, version: asset.currentVersion }, order: [['sort', 'ASC']] })
  }

  const snapSource = { ...asset.toJSON(), currentVersion: publishedVersion }
  const snapshot = buildSnapshot(
    snapSource,
    profile?.toJSON() ?? null,
    images.map((img) => img.toJSON()),
  )
  const version = await AssetVersion.create({
    assetId,
    version: publishedVersion,
    snapshot,
    changeNote: changeNote ?? null,
    createdBy: ownerId,
  } as any)

  // 封面取主图或首图
  const primary = images.find((img) => img.isPrimary === 1) ?? images[0]
  await asset.update({
    currentVersion: publishedVersion,
    status: 'active',
    coverImageId: primary?.id ?? asset.coverImageId ?? null,
  } as any)

  return version.toJSON()
}

export async function listVersions(assetId: number) {
  const asset = await VisualAsset.findOne({ where: { id: assetId, isDeleted: 0 } })
  if (!asset) throw new AppError(404, '资产不存在')
  return AssetVersion.findAll({ where: { assetId }, order: [['version', 'ASC']] })
}
