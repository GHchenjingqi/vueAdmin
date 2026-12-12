import { describe, it, expect, vi, beforeEach } from 'vitest'

// 资产服务依赖模型（模型 init 会连数据库），全部 mock 掉，纯逻辑与调用契约验证
// transaction 用直通实现，保证「主表 + 档案」的调用顺序可断言
vi.mock('../config/database.js', () => ({
  default: {
    transaction: async (fn: (t: unknown) => Promise<unknown>) => fn({}),
  },
}))

// vi.mock 会被提升到顶层，mock 对象必须用 vi.hoisted 定义
const { store, VisualAsset, AssetVersion, AssetImage, CharacterProfile } = vi.hoisted(() => {
  const store = {
    assets: [] as any[],
    versions: [] as any[],
    images: [] as any[],
    profiles: [] as any[],
    seq: 1,
  }
  const makeRow = (data: any) => ({
    ...data,
    id: data.id ?? store.seq++,
    toJSON() {
      return { ...this }
    },
    async update(patch: any) {
      Object.assign(this, patch)
      return this
    },
    async destroy() {},
  })
  const VisualAsset = {
    findAll: vi.fn(async ({ where }: any = {}) => store.assets.filter((a) => !where?.isDeleted || a.isDeleted === where.isDeleted)),
    findOne: vi.fn(async ({ where }: any) => store.assets.find((a) => a.id === where.id && a.isDeleted === 0) ?? null),
    findAndCountAll: vi.fn(async ({ where }: any) => {
      let rows = store.assets.filter((a) => a.isDeleted === 0)
      if (where?.type) rows = rows.filter((a) => a.type === where.type)
      if (where?.keyword) rows = rows.filter((a) => a.name.includes(String(where.keyword.like).replace(/%/g, '')))
      return { rows, count: rows.length }
    }),
    create: vi.fn(async (data: any) => {
      const row = makeRow(data)
      store.assets.push(row)
      return row
    }),
  }
  const AssetVersion = {
    findOne: vi.fn(async ({ where }: any) => store.versions.find((v) => v.assetId === where.assetId && v.version === where.version) ?? null),
    findAll: vi.fn(async ({ where }: any) => store.versions.filter((v) => v.assetId === where.assetId)),
    create: vi.fn(async (data: any) => {
      const row = makeRow(data)
      store.versions.push(row)
      return row
    }),
  }
  const AssetImage = {
    findAll: vi.fn(async ({ where, order }: any) => {
      const rows = store.images.filter((i) => i.assetId === where.assetId && i.version === where.version)
      return order ? [...rows].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0)) : rows
    }),
    findOne: vi.fn(async ({ where }: any) => store.images.find((i) => i.id === where.id && i.assetId === where.assetId) ?? null),
    bulkCreate: vi.fn(async (data: any[]) => {
      const rows = data.map((d) => makeRow(d))
      store.images.push(...rows)
      return rows
    }),
  }
  const CharacterProfile = {
    findOne: vi.fn(async ({ where }: any) => store.profiles.find((p) => p.assetId === where.assetId) ?? null),
    create: vi.fn(async (data: any) => {
      const row = makeRow(data)
      store.profiles.push(row)
      return row
    }),
  }
  return { store, VisualAsset, AssetVersion, AssetImage, CharacterProfile }
})

vi.mock('../modules/asset/models/VisualAsset.js', () => ({ default: VisualAsset }))
vi.mock('../modules/asset/models/AssetVersion.js', () => ({ default: AssetVersion }))
vi.mock('../modules/asset/models/AssetImage.js', () => ({ default: AssetImage }))
vi.mock('../modules/asset/models/CharacterProfile.js', () => ({ default: CharacterProfile }))

import {
  nextCode,
  buildSnapshot,
  createAsset,
  updateAsset,
  addImages,
  publishAsset,
  getAssetDetail,
  listVersions,
  reorderImages,
} from '../modules/asset/services/assetService.js'

function reset() {
  store.assets = []
  store.versions = []
  store.images = []
  store.profiles = []
  store.seq = 1
}

describe('assetService 编号与快照（纯函数）', () => {
  it('nextCode 按类型前缀递增，空集合从 0001 起', () => {
    expect(nextCode('character', [])).toBe('CH-0001')
    expect(nextCode('pose', ['PS-0001', 'PS-0288'])).toBe('PS-0289')
    expect(nextCode('costume', ['CH-0009', 'CS-0023'])).toBe('CS-0024')
  })

  it('nextCode 忽略其它类型与非法编号', () => {
    expect(nextCode('scene', ['SC-0007', 'CH-0007', 'SC-xxxx'])).toBe('SC-0008')
  })

  it('buildSnapshot 固化基础字段、档案与图片，不含可变状态字段', () => {
    const snap = buildSnapshot(
      { type: 'character', name: '角色A', anchorText: '同一位角色A', status: 'draft', currentVersion: 1 },
      { gender: 'female', identity: '侠女' },
      [{ id: 3, role: 'result', url: '/uploads/a.png', sort: 0, isPrimary: 1, source: 'upload' }],
    )
    expect(snap).toMatchObject({ type: 'character', name: '角色A', anchorText: '同一位角色A' })
    expect((snap as any).profile.identity).toBe('侠女')
    expect((snap as any).images[0].url).toBe('/uploads/a.png')
    expect(snap).not.toHaveProperty('status')
    expect(snap).not.toHaveProperty('currentVersion')
  })
})

describe('assetService 建资产 → 传图 → 发布 v1 → 二次发布 v2', () => {
  beforeEach(reset)

  it('首发布生成 v1 快照并置 active，二次发布生成 v2 且打包新一批图片', async () => {
    const created = await createAsset({ type: 'character', name: '测试角色' }, 7, { gender: 'female', identity: '侠女' })
    expect(created.code).toBe('CH-0001')

    const assetId = created.assetId
    const asset = store.assets.find((a) => a.id === assetId)!
    expect(asset.currentVersion).toBe(0)
    expect(asset.status).toBe('draft')
    expect(store.profiles).toHaveLength(1)

    // 草稿期传图 → 归属待发布版本 v1
    const imgs1 = await addImages(assetId, [{ url: '/uploads/v1.png', role: 'result', isPrimary: 1 }], 7)
    expect(imgs1).toHaveLength(1)
    expect(store.images[0].version).toBe(1)

    // 发布 v1
    const v1 = await publishAsset(assetId, 7, '首版')
    expect(v1.version).toBe(1)
    expect(asset.currentVersion).toBe(1)
    expect(asset.status).toBe('active')
    expect(asset.coverImageId).toBe(store.images[0].id)
    expect((v1.snapshot as any).images).toHaveLength(1)
    expect((v1.snapshot as any).images[0].url).toBe('/uploads/v1.png')

    // 详情读已发布版本图片
    const detail = await getAssetDetail(assetId)
    expect(asset.currentVersion).toBe(1)
    expect((detail.activeVersion as any).version).toBe(1)
    expect(detail.currentVersion).toBe(1)
    expect(detail.draftVersion).toBe(2)
    expect(detail.images).toHaveLength(1)

    // 二次编辑：发布后的新草稿版本自动继承 v1 图片，本版新增图叠加在后面
    expect(store.images.filter((i) => i.version === 2).map((i) => i.url)).toEqual(['/uploads/v1.png'])
    await addImages(assetId, [{ url: '/uploads/v2.png', role: 'result' }], 7)
    expect(store.images.filter((i) => i.version === 2).map((i) => i.url)).toEqual(['/uploads/v1.png', '/uploads/v2.png'])
    const v2 = await publishAsset(assetId, 7, '换装')
    expect(v2.version).toBe(2)
    expect(asset.currentVersion).toBe(2)
    expect((v2.snapshot as any).images.map((i: any) => i.url)).toEqual(['/uploads/v1.png', '/uploads/v2.png'])

    const versions = await listVersions(assetId)
    expect(versions.map((v) => v.version)).toEqual([1, 2])
    // 发布 v2 后为 v3 建立基线，继续编辑不会又变成空图
    expect(store.images.filter((i) => i.version === 3).map((i) => i.url)).toEqual(['/uploads/v1.png', '/uploads/v2.png'])
  })

  it('详情分组返回已发布图与草稿图：未发布时公开图为空，编辑器仍可见草稿', async () => {
    const created = await createAsset({ type: 'character', name: '分组测试' }, 7)
    const assetId = created.assetId
    await addImages(assetId, [{ url: '/uploads/draft-v1.png' }], 7)

    const beforePublish = await getAssetDetail(assetId)
    expect(beforePublish.currentVersion).toBe(0)
    expect(beforePublish.draftVersion).toBe(1)
    expect(beforePublish.images).toEqual([])
    expect(beforePublish.publishedImages).toEqual([])
    expect(beforePublish.draftImages.map((img: any) => img.url)).toEqual(['/uploads/draft-v1.png'])

    await publishAsset(assetId, 7)
    await addImages(assetId, [{ url: '/uploads/draft-v2.png' }], 7)
    const afterPublish = await getAssetDetail(assetId)
    expect(afterPublish.currentVersion).toBe(1)
    expect(afterPublish.draftVersion).toBe(2)
    expect(afterPublish.images.map((img: any) => img.url)).toEqual(['/uploads/draft-v1.png'])
    // 草稿 = 上一版副本 + 本版新增，编辑器不再空图
    expect(afterPublish.draftImages.map((img: any) => img.url)).toEqual(['/uploads/draft-v1.png', '/uploads/draft-v2.png'])
  })

  it('迁移资产缺草稿行时详情回退版本快照，发布被拒绝而不是清空封面', async () => {
    const created = await createAsset({ type: 'character', name: '迁移资产' }, 7)
    const assetId = created.assetId
    await addImages(assetId, [{ url: '/uploads/legacy.png', role: 'result', isPrimary: 1 }], 7)
    await publishAsset(assetId, 7)
    // 模拟迁移数据：只有 currentVersion 的图片行，没有草稿基线
    store.images = store.images.filter((i) => i.version === 1)

    const detail = await getAssetDetail(assetId)
    expect(detail.draftImages).toEqual([])
    expect(detail.images.map((img: any) => img.url)).toEqual(['/uploads/legacy.png'])
    await expect(publishAsset(assetId, 7)).rejects.toMatchObject({ statusCode: 400 })
    expect(store.assets.find((a) => a.id === assetId)!.currentVersion).toBe(1)

    // 连已发布版本的图片行都缺失时，详情回退版本快照，不再返回空图与空封面
    store.images = []
    const fallback = await getAssetDetail(assetId)
    expect(fallback.images.map((img: any) => img.url)).toEqual(['/uploads/legacy.png'])
  })

  it('排序只更新 sort 与主图标记，图片 id 不变', async () => {
    const created = await createAsset({ type: 'character', name: '排序测试' }, 7)
    const assetId = created.assetId
    const first = await addImages(assetId, [{ url: '/uploads/a.png', isPrimary: 1 }], 7)
    const second = await addImages(assetId, [{ url: '/uploads/b.png' }], 7)

    const ordered = await reorderImages(
      assetId,
      [
        { id: second[0].id, sort: 0, isPrimary: 1 },
        { id: first[0].id, sort: 1 },
      ],
      7,
    )
    expect(ordered.map((img: any) => img.url)).toEqual(['/uploads/b.png', '/uploads/a.png'])
    expect(ordered.map((img: any) => img.id)).toEqual([second[0].id, first[0].id])
    expect(ordered.map((img: any) => img.isPrimary)).toEqual([1, 0])
    await expect(reorderImages(assetId, [{ id: 999, sort: 0 }], 7)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('编号在同类资产间递增，角色与姿势各自独立计数', async () => {
    await createAsset({ type: 'character', name: '角色1' }, 7)
    await createAsset({ type: 'character', name: '角色2' }, 7)
    const pose = await createAsset({ type: 'pose', name: '姿势1' }, 7)
    expect(store.assets.map((a) => a.code)).toEqual(['CH-0001', 'CH-0002', 'PS-0001'])
    expect(pose.code).toBe('PS-0001')
  })

  it('非所有者不能发布或加图', async () => {
    const created = await createAsset({ type: 'scene', name: '场景' }, 7)
    await expect(addImages(created.assetId, [{ url: '/uploads/x.png' }], 99)).rejects.toMatchObject({ statusCode: 403 })
    await expect(publishAsset(created.assetId, 99)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('空图片也可发布，快照 images 为空数组', async () => {
    const created = await createAsset({ type: 'prop', name: '道具' }, 7)
    const v1 = await publishAsset(created.assetId, 7)
    expect((v1.snapshot as any).images).toEqual([])
    expect((v1.snapshot as any).profile).toBeNull()
  })
})

describe('assetService 编辑角色档案（P0-2）', () => {
  beforeEach(reset)

  it('更新角色时档案五个字段落库', async () => {
    const created = await createAsset({ type: 'character', name: '角色档案' }, 7, { gender: 'female', identity: '旧身份' })
    await updateAsset(
      created.assetId,
      { name: '角色档案', profile: { gender: 'male', identity: '新身份', bodyType: '修长', hair: '长发', consistencyPrompt: '同一位角色' } },
      7,
    )
    const profile = store.profiles.find((row) => row.assetId === created.assetId)!
    expect(profile.gender).toBe('male')
    expect(profile.identity).toBe('新身份')
    expect(profile.bodyType).toBe('修长')
    expect(profile.hair).toBe('长发')
    expect(profile.consistencyPrompt).toBe('同一位角色')
  })

  it('空串转为 null，未提交的字段保持原值', async () => {
    const created = await createAsset({ type: 'character', name: '角色空串' }, 7, { gender: 'female', identity: '身份', hair: '短发' })
    await updateAsset(created.assetId, { profile: { identity: '  ', hair: undefined, bodyType: '纤细' } }, 7)
    const profile = store.profiles.find((row) => row.assetId === created.assetId)!
    expect(profile.identity).toBeNull()
    expect(profile.hair).toBe('短发')
    expect(profile.bodyType).toBe('纤细')
  })

  it('越权字段被忽略，不写进档案', async () => {
    const created = await createAsset({ type: 'character', name: '角色越权' }, 7)
    await updateAsset(created.assetId, { profile: { identity: '合法', ageRange: '18-25', loraKey: 'hack' } as any }, 7)
    const profile = store.profiles.find((row) => row.assetId === created.assetId)!
    expect(profile.identity).toBe('合法')
    expect(profile.get ? profile.get('ageRange') : profile.ageRange).toBeNull()
    expect(profile.loraKey).toBeNull()
  })

  it('非 character 类型提交 profile 不落库也不报错', async () => {
    const created = await createAsset({ type: 'pose', name: '姿势档案' }, 7)
    await expect(updateAsset(created.assetId, { profile: { identity: '不该写入' } }, 7)).resolves.toBeTruthy()
    expect(store.profiles).toHaveLength(0)
  })
})

describe('assetService 按版本读取详情（P1-1）', () => {
  beforeEach(reset)

  it('指定 version 返回该版本图片与快照字段，不受后续编辑影响', async () => {
    const created = await createAsset({ type: 'character', name: '版本角色', anchorText: 'v1 锚定词' }, 7, { identity: '少女' })
    await addImages(
      created.assetId,
      [
        { url: '/uploads/v1-a.png', sort: 0 },
        { url: '/uploads/v1-b.png', sort: 1 },
      ],
      7,
    )
    await publishAsset(created.assetId, 7)
    // 发布后编辑锚定词：历史版本读取应仍是 v1 的值
    await updateAsset(created.assetId, { anchorText: 'v2 新锚定词' }, 7)

    const v1 = await getAssetDetail(created.assetId, 1)
    expect(v1.version).toBe(1)
    expect(v1.images).toHaveLength(2)
    expect((v1.asset as any).anchorText).toBe('v1 锚定词')
    expect(v1.draftImages).toHaveLength(0)

    const current = await getAssetDetail(created.assetId)
    expect((current.asset as any).anchorText).toBe('v2 新锚定词')
    expect(current.draftImages).toHaveLength(2)
  })

  it('指定不存在的版本返回 404', async () => {
    const created = await createAsset({ type: 'pose', name: '缺版本' }, 7)
    await expect(getAssetDetail(created.assetId, 9)).rejects.toMatchObject({ statusCode: 404 })
  })
})
