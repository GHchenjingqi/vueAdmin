import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  available: vi.fn(),
  list: vi.fn(),
  detail: vi.fn(),
  update: vi.fn(),
  addShot: vi.fn(),
  updateShot: vi.fn(),
  removeShot: vi.fn(),
  reorder: vi.fn(),
  bindAsset: vi.fn(),
  unbindAsset: vi.fn(),
}))

vi.mock('@/api/project', () => ({
  projectApiAvailable: mocks.available,
  projectApi: {
    list: mocks.list,
    detail: mocks.detail,
    create: vi.fn(),
    remove: vi.fn(),
    update: mocks.update,
    addShot: mocks.addShot,
    updateShot: mocks.updateShot,
    removeShot: mocks.removeShot,
    reorder: mocks.reorder,
    bindAsset: mocks.bindAsset,
    unbindAsset: mocks.unbindAsset,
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

  it('远程保存按序更新已有镜头、新增镜头并重排', async () => {
    mocks.update.mockResolvedValue({ data: remoteProject })
    mocks.updateShot.mockResolvedValue({ data: remoteShot })
    mocks.addShot.mockResolvedValue({ data: { ...remoteShot, id: 8 } })
    mocks.reorder.mockResolvedValue({ data: { updated: 2 } })
    mocks.detail.mockResolvedValue({ data: { project: remoteProject, shots: [remoteShot] } })
    const repo = await loadRepo()

    await repo.saveProject('remote', {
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
      assetBindings: [],
      shots: [
        { id: 'S01', name: '镜头一', seconds: 5, actionPrompt: '奔跑', camera: '推镜', transition: '切' },
        { id: 'S02', name: '镜头二', seconds: 4, actionPrompt: '走近', camera: '拉镜', transition: '淡入' },
      ],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
      remoteShotIds: [7],
    })

    expect(mocks.update).toHaveBeenCalledWith(12, expect.objectContaining({ lockSnapshot: expect.objectContaining({ characterAnchor: '同一只猫' }) }))
    expect(mocks.updateShot).toHaveBeenCalledWith(7, expect.objectContaining({ seconds: 5 }))
    expect(mocks.addShot).toHaveBeenCalledWith(12, expect.objectContaining({ name: '镜头二' }))
    expect(mocks.reorder).toHaveBeenCalledWith(12, [
      { shotId: 7, sort: 1 },
      { shotId: 8, sort: 2 },
    ])
  })

  it('远程保存携带项目与镜头版本，供服务端乐观锁校验（A-5）', async () => {
    mocks.update.mockResolvedValue({ data: remoteProject })
    mocks.updateShot.mockResolvedValue({ data: { ...remoteShot, version: 3 } })
    mocks.detail.mockResolvedValue({ data: { project: remoteProject, shots: [{ ...remoteShot, version: 3 }] } })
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
      assetBindings: [],
      shots: [{ id: 'S01', name: '镜头一', seconds: 5, actionPrompt: '奔跑', camera: '推镜', transition: '切' }],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
      remoteVersion: 3,
      remoteShotIds: [7],
      remoteShotVersions: [2],
    })

    expect(mocks.update).toHaveBeenCalledWith(12, expect.objectContaining({ version: 3 }))
    expect(mocks.updateShot).toHaveBeenCalledWith(7, expect.objectContaining({ version: 2 }))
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

  it('远程保存按 assetId 差集补绑与解绑资产，保持幂等', async () => {
    mocks.available.mockResolvedValue(true)
    // 首次 detail(['assets']) 返回已有绑定 [101, 102]；最终 detail 返回空绑定即可
    mocks.detail
      .mockResolvedValueOnce({
        data: {
          project: remoteProject,
          shots: [],
          assets: [
            { assetId: 101, assetVersion: 1, role: 'character', weight: 1, sort: 0, locked: 1 },
            { assetId: 102, assetVersion: 1, role: 'costume', weight: 1, sort: 1, locked: 1 },
          ],
        },
      })
      .mockResolvedValue({ data: { project: remoteProject, shots: [], assets: [] } })
    mocks.update.mockResolvedValue({ data: {} })
    mocks.reorder.mockResolvedValue({ data: { updated: 0 } })
    const repo = await loadRepo()

    const base = {
      code: 'PJ-20261211-001',
      title: '远程项目',
      synopsis: '',
      aspectRatio: '16:9',
      fps: 24,
      targetDuration: null,
      status: 'draft' as const,
      coverUrl: '',
      lock: { characterAnchor: '' } as never,
      shots: [],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
    }
    // 期望保留 101、解绑 102、补绑 103
    await repo.saveProject('remote', {
      ...base,
      id: '12',
      assetBindings: [
        { assetId: 101, assetVersion: 1, role: 'character', weight: 1, sort: 0, locked: 1 },
        { assetId: 103, assetVersion: 2, role: 'scene', weight: 1, sort: 1, locked: 1 },
      ],
    })

    expect(mocks.unbindAsset).toHaveBeenCalledTimes(1)
    expect(mocks.unbindAsset).toHaveBeenCalledWith(12, 102)
    expect(mocks.bindAsset).toHaveBeenCalledTimes(1)
    expect(mocks.bindAsset).toHaveBeenCalledWith(12, expect.objectContaining({ assetId: 103, assetVersion: 2, role: 'scene' }))
  })

  it('已绑定资产的钉住版本变化时重新 PATCH', async () => {
    mocks.available.mockResolvedValue(true)
    mocks.detail
      .mockResolvedValueOnce({
        data: {
          project: remoteProject,
          shots: [],
          assets: [{ assetId: 101, assetVersion: 1, role: 'character', weight: 1, sort: 0, locked: 1 }],
        },
      })
      .mockResolvedValue({ data: { project: remoteProject, shots: [], assets: [] } })
    mocks.update.mockResolvedValue({ data: {} })
    mocks.reorder.mockResolvedValue({ data: { updated: 0 } })
    const repo = await loadRepo()

    await repo.saveProject('remote', {
      code: 'PJ-20261211-001',
      title: '远程项目',
      synopsis: '',
      aspectRatio: '16:9',
      fps: 24,
      targetDuration: null,
      status: 'draft' as const,
      coverUrl: '',
      lock: { characterAnchor: '' } as never,
      shots: [],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
      id: '12',
      assetBindings: [{ assetId: 101, assetVersion: 2, role: 'character', weight: 1, sort: 0, locked: 1 }],
    })

    expect(mocks.bindAsset).toHaveBeenCalledTimes(1)
    expect(mocks.bindAsset).toHaveBeenCalledWith(12, expect.objectContaining({ assetId: 101, assetVersion: 2, role: 'character' }))
  })

  it('四元组完全一致时不重复发绑定请求', async () => {
    mocks.available.mockResolvedValue(true)
    mocks.detail
      .mockResolvedValueOnce({
        data: {
          project: remoteProject,
          shots: [],
          assets: [
            { assetId: 101, assetVersion: 2, role: 'character', weight: 1, sort: 0, locked: 1 },
            { assetId: 102, assetVersion: 3, role: 'scene', weight: 2, sort: 1, locked: 1 },
          ],
        },
      })
      .mockResolvedValue({ data: { project: remoteProject, shots: [], assets: [] } })
    mocks.update.mockResolvedValue({ data: {} })
    mocks.reorder.mockResolvedValue({ data: { updated: 0 } })
    const repo = await loadRepo()

    await repo.saveProject('remote', {
      code: 'PJ-20261211-001',
      title: '远程项目',
      synopsis: '',
      aspectRatio: '16:9',
      fps: 24,
      targetDuration: null,
      status: 'draft' as const,
      coverUrl: '',
      lock: { characterAnchor: '' } as never,
      shots: [],
      createdAt: remoteProject.createdAt,
      updatedAt: remoteProject.updatedAt,
      id: '12',
      assetBindings: [
        { assetId: 101, assetVersion: 2, role: 'character', weight: 1, sort: 0, locked: 1 },
        { assetId: 102, assetVersion: 3, role: 'scene', weight: 2, sort: 1, locked: 1 },
      ],
    })

    expect(mocks.bindAsset).not.toHaveBeenCalled()
    expect(mocks.unbindAsset).not.toHaveBeenCalled()
  })
})
