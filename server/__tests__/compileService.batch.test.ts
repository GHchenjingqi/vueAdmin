import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../config/database.js', () => ({ default: {} }))

const h = vi.hoisted(() => {
  const calls: Record<string, number> = {}
  const bump = (key: string) => {
    calls[key] = (calls[key] ?? 0) + 1
  }
  const makeRow = (data: any) => ({
    ...data,
    toJSON() {
      return { ...this }
    },
    async update(patch: any) {
      Object.assign(this, patch)
      return this
    },
  })
  const store: any = {
    calls,
    project: makeRow({ id: 1, title: '雪夜古宅', synopsis: '', aspectRatio: '16:9', fps: 24, version: 3, lockSnapshot: {} }),
    shots: [] as any[],
    projectAssets: [] as any[],
    shotAssets: [] as any[],
    assets: [] as any[],
    versions: [] as any[],
    images: [] as any[],
    style: null as any,
    costume: null as any,
    entries: [] as any[],
  }
  const VideoProject = { findOne: vi.fn(async ({ where }: any) => (bump('project'), where.id === store.project.id ? store.project : null)) }
  const VideoShot = {
    findAll: vi.fn(async () => (bump('shots'), store.shots)),
    findOne: vi.fn(async ({ where }: any) => (bump('shot'), store.shots.find((row: any) => row.id === where.id) ?? null)),
  }
  const ProjectAsset = { findAll: vi.fn(async () => (bump('projectAssets'), store.projectAssets)) }
  const ShotAsset = { findAll: vi.fn(async () => (bump('shotAssets'), store.shotAssets)) }
  const VisualAsset = { findAll: vi.fn(async () => (bump('assets'), store.assets)) }
  const AssetVersion = { findAll: vi.fn(async () => (bump('versions'), store.versions)) }
  const AssetImage = { findAll: vi.fn(async () => (bump('images'), store.images)) }
  const StyleEntry = { findByPk: vi.fn(async () => (bump('style'), store.style)) }
  const CostumeEntry = { findByPk: vi.fn(async () => (bump('costume'), store.costume)) }
  const LexiconEntry = { findAll: vi.fn(async () => (bump('entries'), store.entries)) }
  return { store, VideoProject, VideoShot, ProjectAsset, ShotAsset, VisualAsset, AssetVersion, AssetImage, StyleEntry, CostumeEntry, LexiconEntry }
})

vi.mock('../modules/project/models/VideoProject.js', () => ({ default: h.VideoProject }))
vi.mock('../modules/project/models/VideoShot.js', () => ({ default: h.VideoShot }))
vi.mock('../modules/project/models/ProjectAsset.js', () => ({ default: h.ProjectAsset }))
vi.mock('../modules/project/models/ShotAsset.js', () => ({ default: h.ShotAsset }))
vi.mock('../modules/asset/models/VisualAsset.js', () => ({ default: h.VisualAsset }))
vi.mock('../modules/asset/models/AssetVersion.js', () => ({ default: h.AssetVersion }))
vi.mock('../modules/asset/models/AssetImage.js', () => ({ default: h.AssetImage }))
vi.mock('../modules/lexicon/models/StyleEntry.js', () => ({ default: h.StyleEntry }))
vi.mock('../modules/lexicon/models/CostumeEntry.js', () => ({ default: h.CostumeEntry }))
vi.mock('../modules/lexicon/models/LexiconEntry.js', () => ({ default: h.LexiconEntry }))

import { clearCompileCache, compileOne, compileProject, contextForShot, loadCompileBatch, toShotDraft } from '../modules/project/services/compileService.js'
import { compileShot, COMPILER_VERSION } from '../modules/project/services/compilerV2.js'

const makeShot = (id: number): any =>
  h.store.project && {
    id,
    projectId: 1,
    code: `S${String(id).padStart(2, '0')}`,
    name: '推门',
    durationSec: 4,
    actionPrompt: '双手缓缓推开木门',
    cameraMove: '镜头缓慢前推',
    transition: '',
    negativePrompt: null,
    updatedAt: new Date('2026-12-11T00:00:00Z'),
    async update(patch: any) {
      Object.assign(this, patch)
      return this
    },
  }

const queryTotal = (): number => Object.values(h.store.calls as Record<string, number>).reduce((sum, count) => sum + count, 0)
const resetCalls = (): void => {
  for (const key of Object.keys(h.store.calls)) delete h.store.calls[key]
}

describe('编译上下文批量加载（P1-1 / P1-2）', () => {
  beforeEach(() => {
    const store = h.store
    resetCalls()
    clearCompileCache()
    store.project.lockSnapshot = {
      title: '雪夜古宅',
      characterAnchor: '同一位女子',
      stylePath: ['写实', 'D003'],
      costumePath: ['明', '女', 'ming-f-1'],
      sceneNos: [['场景', '61']],
      compositionNos: [['构图', '3']],
      lightNos: [['光影', '1']],
      cameraNos: [['运镜', '1']],
      relatedIds: [7],
    }
    store.shots = [makeShot(1)]
    store.projectAssets = [{ projectId: 1, assetId: 1, assetVersion: 1, role: 'character', locked: 1, sort: 0 }]
    store.shotAssets = [{ shotId: 1, assetId: 1, assetVersion: 1, role: 'scene', refImageId: null }]
    store.assets = [{ id: 1, code: 'CH-0001', type: 'character', anchorText: '资产锚定' }]
    store.versions = [{ assetId: 1, version: 1, snapshot: { anchorText: '版本锚定', negativeText: '换脸' } }]
    store.images = [{ id: 11, assetId: 1, version: 1, url: '/uploads/ch.png', role: 'character', isPrimary: 1, sort: 0 }]
    store.style = { promptZh: '电影感', promptEn: 'cinematic' }
    store.costume = { promptZh: '明制袄裙', promptEn: 'Ming attire', negativeZh: ['现代服饰', '塑料质感'] }
    store.entries = [
      { id: 7, libraryId: 'scene', no: 61, promptZh: '雪夜古宅' },
      { id: 8, libraryId: 'composition', no: 3, promptZh: '居中构图' },
      { id: 9, libraryId: 'lightcolor', no: 1, promptZh: '冷蓝调' },
      { id: 10, libraryId: 'camera', no: 1, promptZh: '缓慢推镜' },
    ]
  })

  it('锁定区词条注入六个维度', async () => {
    const batch = await loadCompileBatch(1, [1])
    expect(batch.lexicon).toEqual({
      style: { zh: '电影感', en: 'cinematic' },
      costume: { zh: '明制袄裙', en: 'Ming attire', negative: '现代服饰，塑料质感' },
      scene: ['雪夜古宅'],
      composition: ['居中构图'],
      light: ['冷蓝调'],
      camera: ['缓慢推镜'],
    })
  })

  it('词条文本进入编译结果', async () => {
    const batch = await loadCompileBatch(1, [1])
    const context = contextForShot(batch, h.store.shots[0])
    const result = compileShot({ ...context, shot: toShotDraft(h.store.shots[0]), compilerVersion: COMPILER_VERSION })
    expect(result.promptZh).toContain('电影感')
    expect(result.promptZh).toContain('明制袄裙')
    expect(result.promptZh).toContain('雪夜古宅')
    expect(result.promptZh).toContain('缓慢推镜')
    expect(result.negativeZh).toContain('现代服饰')
    expect(result.negativeZh).toContain('换脸')
  })

  it('绑定权重进入参考图，与服务端编译口径一致（P2）', async () => {
    h.store.projectAssets = [{ projectId: 1, assetId: 1, assetVersion: 1, role: 'character', weight: 1.4, locked: 1, sort: 0 }]
    h.store.shotAssets = [{ shotId: 1, assetId: 1, assetVersion: 1, role: 'scene', weight: 0.8, refImageId: null }]
    const batch = await loadCompileBatch(1, [1])
    const context = contextForShot(batch, h.store.shots[0])
    const result = compileShot({ ...context, shot: toShotDraft(h.store.shots[0]), compilerVersion: COMPILER_VERSION })
    expect(result.references.find((ref) => ref.role === 'character')?.weight).toBeCloseTo(1.4)
    expect(result.references.find((ref) => ref.role === 'scene')?.weight).toBeCloseTo(0.8)
  })

  it('40 镜查询次数不随镜头数增长', async () => {
    await compileProject(1)
    const oneShotQueries = queryTotal()
    resetCalls()
    h.store.shots = Array.from({ length: 40 }, (_, index) => makeShot(index + 1))
    h.store.shotAssets = h.store.shots.map((shot: any) => ({ shotId: shot.id, assetId: 1, assetVersion: 1, role: 'scene', refImageId: null }))
    await compileProject(1)
    const manyShotQueries = queryTotal()
    expect(oneShotQueries).toBe(manyShotQueries)
    expect(manyShotQueries).toBeLessThanOrEqual(10)
  })

  it('项目版本递增后 compileOne 不再命中旧缓存', async () => {
    const first = await compileOne(1)
    expect(first).not.toHaveProperty('cached', true)
    const second = await compileOne(1)
    expect((second as any).cached).toBe(true)

    h.store.project.version += 1
    const third = await compileOne(1)
    expect(third).not.toHaveProperty('cached', true)
    expect(third.promptZh).toBe(first.promptZh)
  })

  it('lexiconKeys 支持「库:序号」字符串与对象两种写法（C-2）', async () => {
    h.store.project.lockSnapshot = { title: '无路径项目', lexiconKeys: ['scene:61', { libraryId: 'camera', no: 1 }] }
    h.store.entries = [
      { id: 7, libraryId: 'scene', no: 61, promptZh: '雪夜古宅' },
      { id: 10, libraryId: 'camera', no: 1, promptZh: '缓慢推镜' },
    ]
    const batch = await loadCompileBatch(1, [1])
    expect(batch.lexicon.scene).toEqual(['雪夜古宅'])
    expect(batch.lexicon.camera).toEqual(['缓慢推镜'])
  })

  it('词条缺失时不注入空片段', async () => {
    h.store.project.lockSnapshot = { title: '无词条项目', characterAnchor: '同一位女子' }
    h.store.style = null
    h.store.costume = null
    h.store.entries = []
    const batch = await loadCompileBatch(1, [1])
    expect(batch.lexicon).toEqual({ style: null, costume: null, scene: [], composition: [], light: [], camera: [] })
  })
})
