/**
 * 资产域 API（对齐 server/modules/asset/routes/index.ts 与 docs/upgrade/03-api-contract.md）
 *
 * 说明：MySQL 版后端未上线前，这些接口在 prompt-cloud 上不存在（404）。
 * 页面通过 assetApiAvailable() 探测后决定走资产接口还是旧数据源，避免切换期空白页。
 */
import request from '@/utils/request'

export type AssetType = 'character' | 'costume' | 'scene' | 'prop' | 'pose'
export type AssetStatus = 'draft' | 'active'
export type AssetVisibility = 'private' | 'team' | 'public'
export type AssetImageRole =
  'turnaround_front' | 'turnaround_side' | 'turnaround_back' | 'costume' | 'hairstyle' | 'expression' | 'prop' | 'pose_ref' | 'scene_ref' | 'result' | 'other'

export interface VisualAsset {
  id: number
  code: string
  type: AssetType
  name: string
  summary: string | null
  anchorText: string | null
  negativeText: string | null
  lexiconKey: string | null
  visibility: AssetVisibility
  status: AssetStatus
  ownerId: number
  teamId: number | null
  needsReview: number
  currentVersion: number
  coverImageId: number | null
  usageCount: number
  legacyPromptId: number | null
  sourcePromptIds: number[] | null
  isDeleted: number
  /** 列表接口批量补的封面地址，等价 detail.images 的封面，省掉逐条详情请求 */
  coverUrl?: string | null
  createdAt: string
  updatedAt: string
}

export interface AssetImage {
  id: number
  assetId: number
  version: number
  role: AssetImageRole
  url: string
  filePath: string | null
  width: number | null
  height: number | null
  sort: number
  isPrimary: number
  source: 'upload' | 'generated' | 'imported'
  meta: Record<string, unknown> | null
}

export interface AssetVersion {
  id: number
  assetId: number
  version: number
  snapshot: Record<string, unknown>
  changeNote: string | null
  createdBy: number
  createdAt: string
  updatedAt: string
}

export interface CharacterProfile {
  id: number
  assetId: number
  gender: 'female' | 'male' | 'unknown'
  ageRange: string | null
  identity: string | null
  bodyType: string | null
  faceFeatures: string | null
  hair: string | null
  makeup: string | null
  forbidden: unknown[] | null
  consistencyPrompt: string | null
  loraKey: string | null
}

/** 详情：images 只含已发布图；draftImages 供编辑器使用 */
export interface AssetDetail {
  asset: VisualAsset
  currentVersion: number
  draftVersion: number
  activeVersion: AssetVersion | null
  images: AssetImage[]
  publishedImages: AssetImage[]
  draftImages: AssetImage[]
  profile: CharacterProfile | null
}

export interface AssetListData {
  list: VisualAsset[]
  total: number
  page: number
  pageSize: number
}

export interface AssetInput {
  type: AssetType
  name: string
  summary?: string | null
  anchorText?: string | null
  negativeText?: string | null
  lexiconKey?: string | null
  visibility?: AssetVisibility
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

export interface AssetImageInput {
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

export const assetApi = {
  list(params?: { page?: number; pageSize?: number; keyword?: string; type?: AssetType; status?: AssetStatus | string; owner?: number }) {
    return request.get<AssetListData>('/assets', { params })
  },
  detail(id: number | string, version?: number) {
    // 项目钉住的历史版本要按版本取图与锚定词，未传则取当前发布版本（P1-1）
    return request.get<AssetDetail>(`/assets/${id}`, version ? { params: { version } } : undefined)
  },
  create(data: AssetInput & { profile?: ProfileInput }) {
    return request.post<{ assetId: number; code: string }>('/assets', data)
  },
  update(id: number | string, data: Partial<AssetInput> & { profile?: ProfileInput }) {
    return request.patch<VisualAsset>(`/assets/${id}`, data)
  },
  remove(id: number | string) {
    return request.delete<{ message: string }>(`/assets/${id}`)
  },
  addImages(id: number | string, images: AssetImageInput[]) {
    return request.post<AssetImage[]>(`/assets/${id}/images`, { images })
  },
  deleteImage(id: number | string, imageId: number | string) {
    return request.delete<{ message: string }>(`/assets/${id}/images/${imageId}`)
  },
  /** 草稿图片排序 / 设主图：一次性提交，只改 sort 与 isPrimary，图片 id 不变 */
  reorderImages(id: number | string, items: Array<{ id: number; sort: number; isPrimary?: number }>) {
    return request.put<AssetImage[]>(`/assets/${id}/images/order`, { items })
  },
  publish(id: number | string, changeNote?: string) {
    return request.post<AssetVersion>(`/assets/${id}/publish`, { changeNote })
  },
  versions(id: number | string) {
    return request.get<AssetVersion[]>(`/assets/${id}/versions`)
  },
  uploadImage(formData: FormData) {
    return request.post<{ id: string; url: string; name: string; size: number; mimetype: string }>('/assets/upload-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

/** 探测资产接口是否可用：prompt-cloud 上没有这些路由，返回 404 即视为不可用 */
let available: boolean | null = null
let probing: Promise<boolean> | null = null

export const assetApiAvailable = async (): Promise<boolean> => {
  if (available !== null) return available
  if (probing) return probing
  probing = assetApi
    .list({ page: 1, pageSize: 1 })
    .then(() => {
      available = true
      return true
    })
    .catch(() => {
      available = false
      return false
    })
    .finally(() => {
      probing = null
    })
  return probing
}
