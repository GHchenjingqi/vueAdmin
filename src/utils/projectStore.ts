/**
 * 项目本地存储（切换期降级方案）
 *
 * MySQL 版后端上线前，prompt-cloud 没有 /projects 接口。为了不让「项目列表 / 工作台」
 * 变成空白页，项目先落在 localStorage，结构对齐 video_projects + video_shots，
 * 后端可用后可通过 importLock 一次性导入，字段不丢。
 */
import { emptyLock, normalizeShotDraft, type ShotLock, type ShotRow } from '@/utils/shotTable'

export const PROJECTS_KEY = 'portal-projects-v1'
/** 旧版单草稿键：首次进入项目列表时提示导入 */
export const LEGACY_DRAFT_KEY = 'portal-shot-table-draft-v1'

export type LocalProjectStatus = 'draft' | 'storyboard' | 'done'

/** 项目绑定资产：字段对齐后端 ProjectAsset，本地模式也用同一结构暂存 */
export interface ProjectAssetBinding {
  assetId: number
  assetVersion: number
  role: 'character' | 'costume' | 'scene' | 'style' | 'prop' | 'reference'
  weight: number
  sort: number
  locked: number
  /** 仅本地展示用，后端不存 */
  name?: string
  coverImage?: string
}

export interface LocalProject {
  id: string
  code: string
  title: string
  synopsis: string
  aspectRatio: string
  fps: number
  targetDuration: number | null
  status: LocalProjectStatus
  coverUrl: string
  lock: ShotLock
  shots: ShotRow[]
  assetBindings: ProjectAssetBinding[]
  createdAt: string
  updatedAt: string
  /** 远程模式：服务端项目版本，保存时用于乐观锁 */
  remoteVersion?: number
  /** 远程模式：与 shots 顺序一一对应的服务端镜头 id，保存时按序同步 */
  remoteShotIds?: number[]
  /** 远程模式：与 shots 顺序一一对应的服务端镜头版本，用于单镜乐观锁 */
  remoteShotVersions?: number[]
  /** 远程列表聚合返回的镜头数与总时长，避免列表页 N+1 详情请求 */
  shotCount?: number
  totalSeconds?: number
  assetCount?: number
}

const asText = (value: unknown): string => (typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value))

const asSeconds = (value: unknown): number => {
  const parsed = Math.round(Number(value))
  return Number.isFinite(parsed) ? Math.min(30, Math.max(1, parsed)) : 4
}

const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

export const projectCode = (existing: LocalProject[], now = new Date()): string => {
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  const prefix = `PJ-${stamp}-`
  const max = existing.reduce((acc, item) => {
    const matched = new RegExp(`^${prefix}(\\d{3})$`).exec(item.code)
    return matched ? Math.max(acc, Number(matched[1])) : acc
  }, 0)
  return `${prefix}${pad(max + 1, 3)}`
}

const normalizeAssetBindings = (value: unknown): ProjectAssetBinding[] => {
  if (!Array.isArray(value)) return []
  const roles = new Set(['character', 'costume', 'scene', 'style', 'prop', 'reference'])
  return value
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
    .map((row) => ({
      assetId: Number(row.assetId),
      assetVersion: Number(row.assetVersion) || 0,
      role: roles.has(String(row.role)) ? (row.role as ProjectAssetBinding['role']) : 'reference',
      weight: Number(row.weight) || 1,
      sort: Number(row.sort) || 0,
      locked: row.locked === undefined ? 1 : Number(row.locked) ? 1 : 0,
      name: row.name === undefined ? undefined : asText(row.name),
      coverImage: row.coverImage === undefined ? undefined : asText(row.coverImage),
    }))
    .filter((row) => Number.isFinite(row.assetId) && row.assetId > 0)
}

const normalizeProject = (raw: unknown): LocalProject | null => {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const draft = normalizeShotDraft({ lock: item.lock, shots: item.shots })
  if (!draft) return null
  const status = item.status === 'storyboard' || item.status === 'done' ? item.status : 'draft'
  const now = new Date().toISOString()
  return {
    id: asText(item.id) || `local-${Date.now()}`,
    code: asText(item.code),
    title: asText(item.title) || '未命名项目',
    synopsis: asText(item.synopsis),
    aspectRatio: asText(item.aspectRatio) || '16:9',
    fps: Number(item.fps) || 24,
    targetDuration: item.targetDuration === null || item.targetDuration === undefined ? null : asSeconds(item.targetDuration),
    status,
    coverUrl: asText(item.coverUrl),
    lock: draft.lock,
    shots: draft.shots,
    assetBindings: normalizeAssetBindings(item.assetBindings),
    createdAt: asText(item.createdAt) || now,
    updatedAt: asText(item.updatedAt) || now,
    remoteVersion: typeof item.remoteVersion === 'number' ? item.remoteVersion : undefined,
    remoteShotIds: Array.isArray(item.remoteShotIds) ? item.remoteShotIds.map(Number).filter((id) => Number.isFinite(id) && id > 0) : undefined,
    remoteShotVersions: Array.isArray(item.remoteShotVersions) ? item.remoteShotVersions.map(Number).filter((n) => Number.isFinite(n)) : undefined,
    shotCount: typeof item.shotCount === 'number' ? item.shotCount : undefined,
    totalSeconds: typeof item.totalSeconds === 'number' ? item.totalSeconds : undefined,
    assetCount: typeof item.assetCount === 'number' ? item.assetCount : undefined,
  }
}

export const readProjects = (): LocalProject[] => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(PROJECTS_KEY)
  } catch {
    return []
  }
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeProject).filter((item): item is LocalProject => Boolean(item))
  } catch {
    return []
  }
}

const writeProjects = (projects: LocalProject[]): boolean => {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects))
    return true
  } catch {
    return false
  }
}

export const listProjects = (): LocalProject[] => readProjects().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0))

export const getProject = (id: string): LocalProject | null => readProjects().find((item) => item.id === id) ?? null

export const createProject = (input: { title: string; synopsis?: string; aspectRatio?: string; targetDuration?: number | null }): LocalProject => {
  const existing = readProjects()
  const now = new Date().toISOString()
  const project: LocalProject = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    code: projectCode(existing),
    title: input.title.trim() || '未命名项目',
    synopsis: input.synopsis?.trim() ?? '',
    aspectRatio: input.aspectRatio || '16:9',
    fps: 24,
    targetDuration: input.targetDuration ?? null,
    status: 'draft',
    coverUrl: '',
    lock: emptyLock(),
    shots: [],
    assetBindings: [],
    createdAt: now,
    updatedAt: now,
  }
  writeProjects([...existing, project])
  return project
}

/** 从旧镜头表草稿导入：lock 原样保留，镜头行按新结构归一 */
export const createFromLegacyDraft = (title: string): LocalProject | null => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(LEGACY_DRAFT_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const draft = normalizeShotDraft(JSON.parse(raw))
    if (!draft) return null
    const project = createProject({ title })
    const next = { ...project, lock: draft.lock, shots: draft.shots, status: 'storyboard' as LocalProjectStatus }
    return saveProject(next)
  } catch {
    return null
  }
}

export const hasLegacyDraft = (): boolean => {
  try {
    return Boolean(localStorage.getItem(LEGACY_DRAFT_KEY))
  } catch {
    return false
  }
}

export const clearLegacyDraft = (): void => {
  try {
    localStorage.removeItem(LEGACY_DRAFT_KEY)
  } catch {
    // 存储不可用时忽略
  }
}

export const saveProject = (project: LocalProject): LocalProject => {
  const next: LocalProject = { ...project, updatedAt: new Date().toISOString() }
  const others = readProjects().filter((item) => item.id !== next.id)
  writeProjects([...others, next])
  return next
}

export const deleteProject = (id: string): void => {
  writeProjects(readProjects().filter((item) => item.id !== id))
}

export const projectStats = (project: LocalProject): { shots: number; seconds: number } => ({
  shots: project.shotCount ?? project.shots.length,
  seconds: project.totalSeconds ?? project.shots.reduce((sum, row) => sum + asSeconds(row.seconds), 0),
})

/** 兼容旧草稿：把 shots 行转成 VideoShot 形态，供未来导入后端时复用 */
export const toImportPayload = (project: LocalProject): { lock: ShotLock; shots: ShotRow[] } => ({
  lock: project.lock,
  shots: project.shots,
})

/** 本地项目 → 云端项目的导入映射，用于标记已导入并保证重复导入幂等 */
export const IMPORTED_KEY = 'portal-projects-imported-v1'

export interface ImportedProject {
  projectId: number
  code: string
  importedAt: string
}

export type ImportedMap = Record<string, ImportedProject>

const asImportedProject = (raw: unknown): ImportedProject | null => {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const projectId = Number(item.projectId)
  if (!Number.isFinite(projectId) || projectId <= 0) return null
  return { projectId, code: asText(item.code), importedAt: asText(item.importedAt) }
}

export const readImportedMap = (): ImportedMap => {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(IMPORTED_KEY)
  } catch {
    return {}
  }
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: ImportedMap = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const item = asImportedProject(value)
      if (item) result[id] = item
    }
    return result
  } catch {
    return {}
  }
}

export const markImported = (localId: string, result: { projectId: number; code: string }): ImportedMap => {
  const next: ImportedMap = {
    ...readImportedMap(),
    [localId]: { projectId: result.projectId, code: result.code, importedAt: new Date().toISOString() },
  }
  try {
    localStorage.setItem(IMPORTED_KEY, JSON.stringify(next))
  } catch {
    // 存储不可用时保留本次会话的映射
  }
  return next
}
