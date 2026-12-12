/**
 * 项目仓储：本地 localStorage 与服务端 /projects 的统一入口。
 *
 * P2-5：启动时探测接口可用性，远程可用走 API，不可用（含无网络、404）回落本地。
 * 远程镜头 id 按 shots 顺序缓存在 LocalProject.remoteShotIds，保存时按序增删改排。
 */
import { projectApi, projectApiAvailable } from '@/api/project'
import { emptyLock, type ShotLock, type ShotRow } from '@/utils/shotTable'
import { normalizeShotStatus } from '@/utils/shotStatus'
import {
  createProject as createLocal,
  deleteProject as deleteLocal,
  getProject as getLocal,
  listProjects as listLocal,
  saveProject as saveLocal,
  type LocalProject,
  type ProjectAssetBinding,
} from '@/utils/projectStore'

export type ProjectMode = 'local' | 'remote'

let detected: ProjectMode | null = null

/** 探测一次并缓存；探测异常一律回落本地，不向页面抛错 */
export const detectProjectMode = async (): Promise<ProjectMode> => {
  if (detected) return detected
  try {
    detected = (await projectApiAvailable()) ? 'remote' : 'local'
  } catch {
    detected = 'local'
  }
  return detected
}

const asLocalStatus = (status: string): LocalProject['status'] => {
  if (status === 'done' || status === 'archived') return 'done'
  if (status === 'storyboard' || status === 'generating' || status === 'review') return 'storyboard'
  return 'draft'
}

const fromRemoteShot = (shot: {
  id: number
  name: string | null
  durationSec: number
  cameraMove: string | null
  transition: string | null
  dialogue: string | null
  negativePrompt: string | null
  actionPrompt: string | null
  status: string
  version?: number
}): ShotRow => ({
  id: `R${shot.id}`,
  name: shot.name ?? '',
  seconds: shot.durationSec,
  actionPrompt: shot.actionPrompt ?? '',
  camera: shot.cameraMove ?? '',
  transition: shot.transition ?? '',
  dialogue: shot.dialogue ?? '',
  negativePrompt: shot.negativePrompt ?? '',
  status: normalizeShotStatus(shot.status),
})

const toShotInput = (row: ShotRow) => ({
  name: row.name,
  seconds: row.seconds,
  actionPrompt: row.actionPrompt,
  camera: row.camera,
  transition: row.transition,
  dialogue: row.dialogue,
  negativePrompt: row.negativePrompt,
})

const fromRemote = (
  project: {
    id: number
    code: string
    title: string
    synopsis: string | null
    aspectRatio: string
    fps: number
    targetDuration: number | null
    status: string
    lockSnapshot: Record<string, unknown> | null
    coverUrl: string | null
    version: number
    createdAt: string
    updatedAt: string
    /** 列表接口聚合字段 */
    shotCount?: number
    totalSeconds?: number
    assetCount?: number
  },
  shots: Parameters<typeof fromRemoteShot>[0][],
  assets: Array<{
    assetId: number
    assetVersion: number
    role: ProjectAssetBinding['role']
    weight: number
    sort: number
    locked: number
  }> = [],
): LocalProject => ({
  id: String(project.id),
  code: project.code,
  title: project.title,
  synopsis: project.synopsis ?? '',
  aspectRatio: project.aspectRatio,
  fps: project.fps,
  targetDuration: project.targetDuration,
  status: asLocalStatus(project.status),
  coverUrl: project.coverUrl ?? '',
  lock: (project.lockSnapshot as unknown as ShotLock) ?? emptyLock(),
  shots: shots.map(fromRemoteShot),
  assetBindings: assets.map((a) => ({
    assetId: a.assetId,
    assetVersion: a.assetVersion,
    role: a.role,
    weight: Number(a.weight) || 1,
    sort: a.sort ?? 0,
    locked: a.locked ?? 1,
  })),
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
  remoteVersion: project.version,
  remoteShotIds: shots.map((shot) => shot.id),
  remoteShotVersions: shots.map((shot) => Number(shot.version) || 1),
  shotCount: project.shotCount ?? shots.length,
  totalSeconds: project.totalSeconds,
  assetCount: project.assetCount ?? assets.length,
})

export interface ProjectPage {
  list: LocalProject[]
  total: number
}

/** 分页读取项目：远程模式带 total，供列表页判断是否被截断（P3） */
export const listProjectsPage = async (mode: ProjectMode, page = 1, pageSize = 20): Promise<ProjectPage> => {
  if (mode === 'local') {
    const list = listLocal()
    return { list, total: list.length }
  }
  const res = await projectApi.list({ page, pageSize })
  return { list: res.data.list.map((project) => fromRemote(project, [])), total: res.data.total }
}

/** 列表只发一次请求：镜头数/总时长/资产数由服务端聚合返回，不再逐个拉详情（B-3） */
export const listProjects = async (mode: ProjectMode): Promise<LocalProject[]> => {
  const page = await listProjectsPage(mode, 1, 100)
  return page.list
}

export const getProject = async (mode: ProjectMode, id: string): Promise<LocalProject | null> => {
  if (mode === 'local') return getLocal(id)
  try {
    const res = await projectApi.detail(id, ['shots', 'assets'])
    return fromRemote(res.data.project, res.data.shots ?? [], res.data.assets ?? [])
  } catch {
    return null
  }
}

export const createProject = async (
  mode: ProjectMode,
  input: { title: string; synopsis?: string; aspectRatio?: string; targetDuration?: number | null },
): Promise<LocalProject> => {
  if (mode === 'local') return createLocal(input)
  const res = await projectApi.create({
    title: input.title,
    synopsis: input.synopsis ?? '',
    aspectRatio: input.aspectRatio ?? '16:9',
    fps: 24,
    targetDuration: input.targetDuration ?? null,
  })
  const detail = await projectApi.detail(res.data.projectId, ['shots', 'assets'])
  return fromRemote(detail.data.project, detail.data.shots ?? [], detail.data.assets ?? [])
}

export const deleteProject = async (mode: ProjectMode, id: string): Promise<void> => {
  if (mode === 'local') return deleteLocal(id)
  await projectApi.remove(id)
}

export const saveProject = async (mode: ProjectMode, project: LocalProject): Promise<LocalProject> => {
  if (mode === 'local') return saveLocal(project)
  const projectId = Number(project.id)
  if (!Number.isFinite(projectId) || projectId <= 0) throw new Error('远程项目 id 无效')

  // 整项目一次提交：项目、绑定、镜头与排序由服务端单事务写入，避免多请求半更新（P2-3）
  const res = await projectApi.saveFull(projectId, {
    project: {
      title: project.title,
      synopsis: project.synopsis,
      aspectRatio: project.aspectRatio,
      fps: project.fps,
      targetDuration: project.targetDuration,
      status: project.status,
      lockSnapshot: project.lock,
      version: project.remoteVersion,
    },
    shots: project.shots.map((shot, index) => {
      const numericId = Number(String(shot.id).replace(/^R/, ''))
      return {
        ...toShotInput(shot),
        id: Number.isFinite(numericId) && numericId > 0 ? numericId : undefined,
        version: project.remoteShotVersions?.[index],
      }
    }),
    assets: (project.assetBindings ?? []).map((binding) => ({
      assetId: Number(binding.assetId),
      assetVersion: binding.assetVersion,
      role: binding.role,
      weight: binding.weight,
      sort: binding.sort,
      locked: binding.locked,
    })),
  })
  return fromRemote(res.data.project, res.data.shots ?? [], res.data.assets ?? [])
}
