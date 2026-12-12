/**
 * 项目域 API（对齐 docs/upgrade/03-api-contract.md 与 server/modules/project）
 *
 * 说明：MySQL 版后端未上线前，这些接口在 prompt-cloud 上不存在（404）。
 * 页面通过 projectApiAvailable() 探测后决定走远程还是本地草稿模式，
 * 避免切换期出现空白页。
 */
import request from '@/utils/request'
import type { ShotLock, ShotRow } from '@/utils/shotTable'
import type { ShotStatus } from '@/utils/shotStatus'

export type ProjectStatus = 'draft' | 'storyboard' | 'generating' | 'review' | 'done' | 'archived'
/** 镜头状态与后端 ENUM 同一来源，定义见 utils/shotStatus */
export type { ShotStatus }

export interface VideoProject {
  id: number
  code: string
  title: string
  synopsis: string | null
  aspectRatio: string
  fps: number
  targetDuration: number | null
  styleAssetId: number | null
  costumeAssetId: number | null
  status: ProjectStatus
  lockSnapshot: Record<string, unknown> | null
  coverUrl: string | null
  ownerId: number
  version: number
  createdAt: string
  updatedAt: string
}

export interface VideoShot {
  id: number
  projectId: number
  shotNo: number
  code: string
  name: string | null
  durationSec: number
  actionPrompt: string | null
  cameraMove: string | null
  shotSize: string | null
  cameraAngle: string | null
  transition: string | null
  dialogue: string | null
  sfx: string | null
  negativePrompt: string | null
  promptZh: string | null
  promptEn: string | null
  selectedTakeId: number | null
  status: ShotStatus
  sort: number
  version: number
  createdAt: string
  updatedAt: string
}

/** 后端 listProjects 返回 { list, total, page, pageSize }，不是分页通用结构的 rows */
export interface ProjectListData {
  list: VideoProject[]
  total: number
  page: number
  pageSize: number
}

export type ProjectAssetRole = 'character' | 'costume' | 'scene' | 'style' | 'prop' | 'reference'

/** 项目绑定资产，字段对齐 server/modules/project/models/ProjectAsset.ts */
export interface ProjectAsset {
  id: number
  projectId: number
  assetId: number
  assetVersion: number
  role: ProjectAssetRole
  weight: number
  sort: number
  locked: number
}

export interface ProjectDetail {
  project: VideoProject
  shots?: VideoShot[]
  assets?: ProjectAsset[]
}

export interface BindAssetInput {
  assetId: number
  assetVersion?: number
  role: ProjectAssetRole
  weight?: number
  sort?: number
  locked?: number
}

/** 整项目保存：项目、镜头与绑定一次性提交，服务端单事务写入 */
export interface FullSaveInput {
  project: Partial<ProjectInput> & { status?: ProjectStatus; lockSnapshot?: unknown; version?: number }
  shots?: Array<ShotInput & { id?: number; version?: number }>
  assets?: BindAssetInput[]
}

export interface ProjectInput {
  title: string
  synopsis?: string | null
  aspectRatio?: string
  fps?: number
  targetDuration?: number | null
}

export interface ShotInput {
  name?: string | null
  seconds?: number
  actionPrompt?: string | null
  camera?: string | null
  shotSize?: string | null
  cameraAngle?: string | null
  transition?: string | null
  dialogue?: string | null
  negativePrompt?: string | null
}

/** 本地项目导入云端的草稿：对齐后端 importLock 的 { lock, shots } 入参 */
export interface ImportDraft {
  lock: ShotLock
  shots: ShotRow[]
}

export interface ImportLockResult {
  projectId: number
  code: string
  shots: number
}

/** 编译产物的参考图：与后端 `CompiledReference` 一致，按角色顺序排列 */
export interface CompiledReference {
  assetId: number
  assetCode: string
  role: string
  imageId: number
  url: string
  weight: number
}

/** 单镜编译结果：与后端 compilerV2 的 `CompiledShot` 逐字对齐 */
export interface CompiledShotResult {
  promptZh: string
  promptEn: string
  negativeZh: string
  negativeEn: string
  params: Record<string, unknown>
  references: CompiledReference[]
  warnings: string[]
  trace: { assetCodes: string[]; lexiconKeys: string[]; templateId?: number; modelKey?: string }
  timecode: { start: string; end: string }
  /** 仅单镜编译：命中 project.version 缓存时为 true */
  cached?: boolean
}

export interface CompiledProjectResult {
  projectId: number
  compilerVersion: string
  shots: CompiledShotResult[]
}

export const projectApi = {
  list(params?: { page?: number; pageSize?: number; status?: ProjectStatus }) {
    return request.get<ProjectListData>('/projects', { params })
  },
  detail(id: number | string, withRelated: Array<'shots' | 'assets'> = ['shots']) {
    return request.get<ProjectDetail>(`/projects/${id}`, { params: { with: withRelated.join(',') } })
  },
  bindAsset(projectId: number | string, data: BindAssetInput) {
    return request.post<ProjectAsset>(`/projects/${projectId}/assets`, data)
  },
  unbindAsset(projectId: number | string, assetId: number | string) {
    return request.delete<{ message: string }>(`/projects/${projectId}/assets/${assetId}`)
  },
  create(data: ProjectInput) {
    return request.post<{ projectId: number; code: string }>('/projects', data)
  },
  update(id: number | string, data: Partial<ProjectInput> & { status?: ProjectStatus; lockSnapshot?: unknown; version?: number }) {
    return request.patch<VideoProject>(`/projects/${id}`, data)
  },
  saveFull(projectId: number | string, data: FullSaveInput) {
    return request.put<ProjectDetail>(`/projects/${projectId}/save`, data)
  },
  remove(id: number | string) {
    return request.delete<null>(`/projects/${id}`)
  },
  addShot(projectId: number | string, data: ShotInput) {
    return request.post<VideoShot>(`/projects/${projectId}/shots`, data)
  },
  updateShot(shotId: number | string, data: ShotInput & { version?: number }) {
    return request.patch<VideoShot>(`/shots/${shotId}`, data)
  },
  removeShot(shotId: number | string) {
    return request.delete<null>(`/shots/${shotId}`)
  },
  reorder(projectId: number | string, items: Array<{ shotId: number; sort: number }>) {
    return request.post<{ updated: number }>(`/projects/${projectId}/shots/reorder`, { items })
  },
  compileProject(projectId: number | string) {
    return request.post<CompiledProjectResult>(`/projects/${projectId}/compile`, {})
  },
  compileShot(shotId: number | string) {
    return request.post<CompiledShotResult>(`/shots/${shotId}/compile`, {})
  },
  importLock(title: string, draft: ImportDraft) {
    return request.post<ImportLockResult>('/projects/import-lock', { title, draft })
  },
}

/** 探测项目接口是否可用：prompt-cloud 上没有这些路由，返回 404 即视为不可用 */
let available: boolean | null = null
let probing: Promise<boolean> | null = null

export const projectApiAvailable = async (): Promise<boolean> => {
  if (available !== null) return available
  if (probing) return probing
  probing = projectApi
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
