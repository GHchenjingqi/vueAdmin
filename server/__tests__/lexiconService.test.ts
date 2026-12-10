import { describe, it, expect, vi } from 'vitest'

// 词条服务依赖模型（init 连库），全部 mock 为内存数组
const { store } = vi.hoisted(() => ({
  store: {
    lexicons: [
      {
        id: 'scene',
        sourceType: 'library',
        toJSON() {
          return { ...this }
        },
      },
      {
        id: 'style',
        sourceType: 'style',
        toJSON() {
          return { ...this }
        },
      },
      {
        id: 'costume',
        sourceType: 'costume',
        toJSON() {
          return { ...this }
        },
      },
    ] as any[],
    entries: [
      {
        id: 1,
        libraryId: 'scene',
        no: 1,
        dimension: '环境',
        item: '竹林',
        toJSON() {
          return { ...this }
        },
      },
      {
        id: 2,
        libraryId: 'scene',
        no: 2,
        dimension: '天气',
        item: '雪夜',
        toJSON() {
          return { ...this }
        },
      },
    ] as any[],
    styles: [
      {
        id: 'D001',
        category: '写实',
        styleName: '超写实',
        feature: '照片级',
        toJSON() {
          return { ...this }
        },
      },
      {
        id: 'D002',
        category: '国风',
        styleName: '水墨',
        feature: '写意',
        toJSON() {
          return { ...this }
        },
      },
    ] as any[],
    costumes: [
      {
        id: 'tang-f-c',
        era: '唐',
        gender: '女',
        scene: '常服',
        season: '春',
        promptZh: '唐制襦裙',
        toJSON() {
          return { ...this }
        },
      },
      {
        id: 'ming-m-w',
        era: '明',
        gender: '男',
        scene: '常服',
        season: '冬',
        promptZh: '明制道袍',
        toJSON() {
          return { ...this }
        },
      },
    ] as any[],
  },
}))

vi.mock('../config/database.js', () => ({ default: {} }))
vi.mock('../modules/lexicon/models/PromptLexicon.js', () => ({
  default: { findAll: vi.fn(async () => store.lexicons), findByPk: vi.fn(async (id: string) => store.lexicons.find((l) => l.id === id) ?? null) },
}))
vi.mock('../modules/lexicon/models/LexiconEntry.js', () => ({
  default: {
    findAndCountAll: vi.fn(async ({ where }: any) => {
      let rows = store.entries.filter((e) => e.libraryId === where.libraryId)
      if (where.dimension) rows = rows.filter((e) => e.dimension === where.dimension)
      return { rows, count: rows.length }
    }),
  },
}))
vi.mock('../modules/lexicon/models/StyleEntry.js', () => ({
  default: {
    findAndCountAll: vi.fn(async ({ where }: any) => {
      let rows = store.styles
      if (where.category) rows = rows.filter((e) => e.category === where.category)
      return { rows, count: rows.length }
    }),
  },
}))
vi.mock('../modules/lexicon/models/CostumeEntry.js', () => ({
  default: {
    findAndCountAll: vi.fn(async ({ where }: any) => {
      let rows = store.costumes
      for (const k of ['era', 'gender', 'scene', 'season']) {
        if (where[k]) rows = rows.filter((e) => e[k] === where[k])
      }
      return { rows, count: rows.length }
    }),
  },
}))

import { listLexicons, listEntries, listCostumes, listStyles } from '../modules/lexicon/services/lexiconService.js'

describe('lexiconService', () => {
  it('词条库列表返回 5+2 个库元信息', async () => {
    const list = await listLexicons()
    expect(list.map((l) => l.id)).toContain('scene')
    expect(list.map((l) => l.id)).toContain('costume')
  })

  it('单库词条按 libraryId 与维度筛选', async () => {
    const all = await listEntries('scene', {})
    expect(all.list).toHaveLength(2)
    expect(all.library.sourceType).toBe('library')
    const filtered = await listEntries('scene', { dimension: '天气' })
    expect(filtered.list.map((e) => e.item)).toEqual(['雪夜'])
  })

  it('style 库路由到 style_entries，costume 库路由到 costume_entries', async () => {
    const styles = await listEntries('style', {})
    expect((styles.list[0] as any).styleName).toBe('超写实')
    const costumes = await listEntries('costume', {})
    expect(costumes.list[0].id).toBe('tang-f-c')
  })

  it('不存在的库报 404', async () => {
    await expect(listEntries('nope', {})).rejects.toMatchObject({ statusCode: 404 })
  })

  it('服饰按朝代/性别/季节组合筛选', async () => {
    const r1 = await listCostumes({ era: '唐' })
    expect(r1.list).toHaveLength(1)
    expect(r1.list[0].id).toBe('tang-f-c')
    const r2 = await listCostumes({ gender: '男', season: '冬' })
    expect(r2.list.map((e) => e.id)).toEqual(['ming-m-w'])
  })

  it('风格按分类筛选', async () => {
    const r = await listStyles({ category: '国风' })
    expect(r.list.map((e) => e.styleName)).toEqual(['水墨'])
  })
})
