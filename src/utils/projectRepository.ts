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

/** 列表只发一次请求：镜头数/总时长/资产数由服务端聚合返回，不再逐个拉详情（B-3） */
export const listProjects = async (mode: ProjectMode): Promise<LocalProject[]> => {
  if (mode === 'local') return listLocal()
  const res = await projectApi.list({ page: 1, pageSize: 100 })
  return res.data.list.map((project) => fromRemote(project, []))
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

  await projectApi.update(projectId, {
    title: project.title,
    synopsis: project.synopsis,
    aspectRatio: project.aspectRatio,
    fps: project.fps,
    targetDuration: project.targetDuration,
    status: project.status,
    lockSnapshot: project.lock,
    // 乐观锁：带上读取时的版本，双标签页后写会拿到 409 而不是静默覆盖（A-5）
    version: project.remoteVersion,
  })

  // 同步资产绑定：以 assetId 为键做差集，幂等地补绑/解绑
  const remoteDetail = await projectApi.detail(projectId, ['assets'])
  const remoteBindings = remoteDetail.data.assets ?? []
  const desired = project.assetBindings ?? []
  const desiredIds = new Set(desired.map((b) => Number(b.assetId)))
  for (const remote of remoteBindings) {
    if (!desiredIds.has(Number(remote.assetId))) {
      await projectApi.unbindAsset(projectId, remote.assetId)
    }
  }
  const remoteIds = new Map(remoteBindings.map((row) => [Number(row.assetId), row]))
  for (const binding of desired) {
    const remote = remoteIds.get(Number(binding.assetId))
    // 四元组一致才跳过：改角色、改钉住版本、改权重/顺序都要 PATCH 回去（P1-1）
    const same =
      remote &&
      Number(remote.assetVersion) === Number(binding.assetVersion) &&
      String(remote.role) === String(binding.role) &&
      Number(remote.weight ?? 1) === Number(binding.weight ?? 1) &&
      Number(remote.sort ?? 0) === Number(binding.sort ?? 0)
    if (same) continue
    await projectApi.bindAsset(projectId, {
      assetId: Number(binding.assetId),
      assetVersion: binding.assetVersion || undefined,
      role: binding.role,
      weight: binding.weight,
      sort: binding.sort,
      locked: binding.locked,
    })
  }

  const ids = [...(project.remoteShotIds ?? [])]
  const versions = [...(project.remoteShotVersions ?? [])]
  const keep: number[] = []
  for (let index = 0; index < project.shots.length; index++) {
    const payload = toShotInput(project.shots[index])
    const existingId = ids[index]
    if (existingId) {
      await projectApi.updateShot(existingId, { ...payload, version: versions[index] })
      keep.push(existingId)
    } else {
      const created = await projectApi.addShot(projectId, payload)
      ids[index] = created.data.id
      versions[index] = Number(created.data.version) || 1
      keep.push(created.data.id)
    }
  }
  for (const oldId of ids) {
    if (oldId && !keep.includes(oldId)) await projectApi.removeShot(oldId)
  }
  const ordered = ids.slice(0, project.shots.length).filter((id): id is number => Boolean(id))
  if (ordered.length) {
    await projectApi.reorder(
      projectId,
      ordered.map((shotId, index) => ({ shotId, sort: index + 1 })),
    )
  }

  const detail = await projectApi.detail(projectId, ['shots', 'assets'])
  return fromRemote(detail.data.project, detail.data.shots ?? [], detail.data.assets ?? [])
}
