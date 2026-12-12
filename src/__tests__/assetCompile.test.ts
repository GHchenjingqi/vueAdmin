import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ detail: vi.fn() }))

vi.mock('@/api/asset', () => ({
  assetApi: { detail: mocks.detail },
  assetApiAvailable: vi.fn(async () => true),
}))

import { resolveBindings } from '@/utils/assetCompile'
import { loadLexicons } from '@/data/lexiconAccess'
import { compileShots, emptyLock, lockSummary } from '@/utils/shotTable'
import type { ProjectAssetBinding } from '@/utils/projectStore'

beforeAll(async () => {
  await loadLexicons()
})

const binding = (over: Partial<ProjectAssetBinding> = {}): ProjectAssetBinding => ({
  assetId: 1,
  assetVersion: 1,
  role: 'character',
  weight: 1,
  sort: 0,
  locked: 1,
  ...over,
})

const assetDetail = (over: Record<string, unknown> = {}) => ({
  data: {
    asset: {
      id: 1,
      code: 'CH-0001',
      type: 'character',
      name: '白衣女子',
      anchorText: '同一位白衣女子，齐胸襦裙',
      negativeText: '换脸，双人',
      coverImageId: 11,
      ...over,
    },
    images: [{ id: 11, url: '/uploads/ch1.png', isPrimary: 1, role: 'result', version: 1, sort: 0 }],
  },
})

describe('绑定资产参与编译（A-3）', () => {
  beforeEach(() => vi.clearAllMocks())

  it('resolveBindings 把 assetId 解析成锚定词、负向词与封面', async () => {
    mocks.detail.mockResolvedValue(assetDetail())
    const refs = await resolveBindings([binding()])
    expect(refs[0]).toMatchObject({
      assetId: 1,
      code: 'CH-0001',
      name: '白衣女子',
      anchorText: '同一位白衣女子，齐胸襦裙',
      negativeText: '换脸，双人',
      coverUrl: '/uploads/ch1.png',
      role: 'character',
    })
  })

  it('资产接口失败时回落绑定上缓存的名称，不抛错', async () => {
    mocks.detail.mockRejectedValue(new Error('404'))
    const refs = await resolveBindings([binding({ assetId: 99, name: '离线角色', coverImage: '/uploads/offline.png' })])
    expect(refs[0]).toMatchObject({ assetId: 99, code: '#99', name: '离线角色', anchorText: '', coverUrl: '/uploads/offline.png' })
  })

  it('编译结果包含引用资产段、资产负向词与资产封面参考图', async () => {
    mocks.detail.mockResolvedValue(assetDetail())
    const refs = await resolveBindings([binding()])
    const shots = compileShots(emptyLock(), [{ id: 'S01', name: '走入园中', seconds: 4, actionPrompt: '缓步走入', camera: '中景', transition: '无' }], refs)
    const text = shots[0].text
    expect(text).toContain('── 引用资产（按资产 ID 锁定，逐镜一致）──')
    expect(text).toContain('CH-0001 · 角色 · 白衣女子：同一位白衣女子，齐胸襦裙')
    expect(text).toContain('资产负向词：换脸，双人')
    expect(text).toContain('参考图：/uploads/ch1.png')

    expect(lockSummary(emptyLock(), refs)).toContain('资产: CH-0001（角色）')
  })

  it('按绑定钉住的版本取详情，版本未变时命中缓存不重复请求', async () => {
    mocks.detail.mockResolvedValue(assetDetail())
    await resolveBindings([binding({ assetId: 21, assetVersion: 3 })])
    expect(mocks.detail).toHaveBeenCalledWith(21, 3)
    mocks.detail.mockClear()
    await resolveBindings([binding({ assetId: 21, assetVersion: 3 })])
    expect(mocks.detail).not.toHaveBeenCalled()
  })

  it('没有绑定资产时编译结果不出现资产段', () => {
    const shots = compileShots(emptyLock(), [{ id: 'S01', name: '镜头', seconds: 4, actionPrompt: '走', camera: '', transition: '' }], [])
    expect(shots[0].text).not.toContain('引用资产')
  })
})
