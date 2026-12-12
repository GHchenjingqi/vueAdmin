import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  available: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  saveFull: vi.fn(),
}))

vi.mock('@/api/project', () => ({
  projectApiAvailable: mocks.available,
  projectApi: {
    list: mocks.list,
    detail: mocks.detail,
    saveFull: mocks.saveFull,
    create: vi.fn(),
    remove: vi.fn(),
  },
}))

const loadRepo = async () => {
  vi.resetModules()
  return import('@/utils/projectRepository')
}

const remoteProject = {
  id: 12,
  code: 'PJ-20261211-001',
  title: '远程项目',
  synopsis: '简介',
  aspectRatio: '16:9',
  fps: 24,
  targetDuration: 30,
  status: 'storyboard',
  lockSnapshot: { characterAnchor: '同一只猫' },
  coverUrl: null,
  version: 3,
  createdAt: '2026-12-11T10:00:00.000Z',
  updatedAt: '2026-12-11T11:00:00.000Z',
}

const remoteShot = {
  id: 7,
  projectId: 12,
  shotNo: 1,
  code: 'S01',
  name: '镜头一',
  durationSec: 5,
  actionPrompt: '奔跑',
  cameraMove: '推镜',
  shotSize: null,
  cameraAngle: null,
  transition: '切',
  dialogue: '台词',
  sfx: null,
  negativePrompt: '模糊',
  promptZh: null,
  promptEn: null,
  selectedTakeId: null,
  status: 'draft',
  sort: 1,
  version: 1,
  createdAt: remoteProject.createdAt,
  updatedAt: remoteProject.updatedAt,
}

describe('项目仓储模式切换与远程映射', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('探测失败时回落本地模式且不抛错', async () => {
    mocks.available.mockRejectedValue(new Error('offline'))
    const repo = await loadRepo()
    await expect(repo.detectProjectMode()).resolves.toBe('local')
  })

  it('探测可用时走远程模式，镜头字段按本地结构映射', async () => {
    mocks.available.mockResolvedValue(true)
    mocks.detail.mockResolvedValue({ data: { project: remoteProject, shots: [remoteShot] } })
    const repo = await loadRepo()
    expect(await repo.detectProjectMode()).toBe('remote')

    const project = await repo.getProject('remote', '12')
    expect(project?.id).toBe('12')
    expect(project?.remoteVersion).toBe(3)
    expect(project?.remoteShotIds).toEqual([7])
    expect(project?.lock).toMatchObject({ characterAnchor: '同一只猫' })
    expect(project?.shots[0]).toMatchObject({ seconds: 5, camera: '推镜', transition: '切', dialogue: '台词', negativePrompt: '模糊' })
  })

  it('远程保存一次提交项目、镜头与绑定（P2-3）', async () => {
    mocks.saveFull.mockResolvedValue({
      data: {
        project: remoteProject,
        shots: [{ ...remoteShot, version: 3 }],
        assets: [{ assetId: 101, assetVersion: 2, role: 'character', weight: 1.2, sort: 0, locked: 1 }],
      },
    })
    const repo = await loadRepo()

    const saved = await repo.saveProject('remote', {
      id: '12',
      code: 'PJ-20261211-001',
      title: '远程项目',
      synopsis: '',
      aspectRatio: '16:9',
      fps: 24,
      targetDuration: null,
      status: 'storyboard',
      coverUrl: '',
      lock: { characterAnchor: '同一只猫' } as never,
      assetBindings: [{ assetId: 101, assetVersion: 2, role: 'character', weight: 1.2, sort: 0, locked: 1 }],
      shots: [
        { id: 'R7', name: '镜头一', seconds: 5, actionPrompt: '奔跑', camera: '推镜', transition: '切' },
        { id: 'S02', name: '镜头二', seconds: 4, actionPrompt: '走近', camera: '拉镜', transition: '淡入' },
      ],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
      remoteVersion: 3,
      remoteShotIds: [7],
      remoteShotVersions: [2],
    })

    expect(mocks.saveFull).toHaveBeenCalledTimes(1)
    const [projectId, payload] = mocks.saveFull.mock.calls[0]
    expect(projectId).toBe(12)
    expect(payload.project).toMatchObject({ title: '远程项目', version: 3, lockSnapshot: { characterAnchor: '同一只猫' } })
    expect(payload.shots[0]).toMatchObject({ id: 7, version: 2, name: '镜头一', seconds: 5, camera: '推镜' })
    expect(payload.shots[1].id).toBeUndefined()
    expect(payload.assets[0]).toMatchObject({ assetId: 101, assetVersion: 2, role: 'character', weight: 1.2 })
    // 旧的逐条请求不再发生，避免多请求半更新
    expect(mocks.detail).not.toHaveBeenCalled()
    // 保存后刷新镜头版本，下一次保存仍能对上服务端
    expect(saved.remoteShotVersions).toEqual([3])
  })

  it('远程列表只请求一次，镜头数取服务端聚合值（B-3）', async () => {
    mocks.list.mockResolvedValue({
      data: { list: [{ ...remoteProject, shotCount: 4, totalSeconds: 18, assetCount: 2 }], total: 1, page: 1, pageSize: 100 },
    })
    const repo = await loadRepo()

    const projects = await repo.listProjects('remote')
    expect(mocks.list).toHaveBeenCalledTimes(1)
    expect(mocks.detail).not.toHaveBeenCalled()
    expect(projects[0]).toMatchObject({ id: '12', shotCount: 4, totalSeconds: 18, assetCount: 2 })
  })
})
