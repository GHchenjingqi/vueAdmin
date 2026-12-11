import { beforeEach, describe, expect, it } from 'vitest'
import { IMPORTED_KEY, markImported, readImportedMap } from '@/utils/projectStore'

describe('项目云端导入映射', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('无记录时返回空映射', () => {
    expect(readImportedMap()).toEqual({})
  })

  it('忽略损坏的本地记录', () => {
    localStorage.setItem(IMPORTED_KEY, JSON.stringify({ a: { projectId: 0 }, b: 'bad', c: { projectId: 7, code: 'PJ-TEST-001' } }))
    const map = readImportedMap()
    expect(map).toEqual({ c: expect.objectContaining({ projectId: 7, code: 'PJ-TEST-001' }) })
  })

  it('标记已导入后可重复读取，重复标记同一项目只保留一条', () => {
    const first = markImported('local-1', { projectId: 11, code: 'PJ-TEST-002' })
    expect(first['local-1'].projectId).toBe(11)
    expect(readImportedMap()['local-1'].code).toBe('PJ-TEST-002')

    const second = markImported('local-1', { projectId: 12, code: 'PJ-TEST-003' })
    expect(Object.keys(second)).toEqual(['local-1'])
    expect(second['local-1'].projectId).toBe(12)
  })

  it('不同本地项目分别记录，互不影响', () => {
    markImported('local-1', { projectId: 1, code: 'PJ-TEST-004' })
    markImported('local-2', { projectId: 2, code: 'PJ-TEST-005' })
    const map = readImportedMap()
    expect(Object.keys(map).sort()).toEqual(['local-1', 'local-2'])
    expect(map['local-2'].projectId).toBe(2)
  })
})
