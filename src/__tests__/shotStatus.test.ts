import { describe, it, expect } from 'vitest'
import { SHOT_STATUSES, SHOT_STATUS_I18N, SHOT_STATUS_TONE, isShotStatus, normalizeShotStatus } from '@/utils/shotStatus'
import { emptyLock, normalizeShotDraft } from '@/utils/shotTable'

describe('镜头状态枚举', () => {
  it('与后端 ENUM 六个值一一对应，顺序固定', () => {
    expect(SHOT_STATUSES).toEqual(['draft', 'ready', 'queued', 'generating', 'done', 'failed'])
    for (const status of SHOT_STATUSES) expect(isShotStatus(status)).toBe(true)
  })

  it('合法值原样返回', () => {
    for (const status of SHOT_STATUSES) expect(normalizeShotStatus(status)).toBe(status)
  })

  it('旧草稿历史值映射到新枚举', () => {
    expect(normalizeShotStatus('compiled')).toBe('ready')
    expect(normalizeShotStatus('generated')).toBe('done')
    expect(normalizeShotStatus('locked')).toBe('ready')
  })

  it('脏数据与未知值回落 draft', () => {
    expect(normalizeShotStatus(undefined)).toBe('draft')
    expect(normalizeShotStatus(null)).toBe('draft')
    expect(normalizeShotStatus('')).toBe('draft')
    expect(normalizeShotStatus('compiling')).toBe('draft')
    expect(normalizeShotStatus(1)).toBe('draft')
    expect(normalizeShotStatus({ status: 'done' })).toBe('draft')
  })

  it('色调与文案对每个状态都有定义', () => {
    for (const status of SHOT_STATUSES) {
      expect(SHOT_STATUS_TONE[status]).toBeTruthy()
      expect(SHOT_STATUS_I18N[status]).toMatch(/^portal\.shotStatus/)
    }
    expect(SHOT_STATUS_TONE.done).toBe('success')
    expect(SHOT_STATUS_TONE.failed).toBe('danger')
  })

  it('加载旧草稿时归一化镜头状态', () => {
    const draft = normalizeShotDraft({
      lock: emptyLock(),
      shots: [{ name: '旧草稿', status: 'compiled' }, { name: '无状态' }, { name: '脏值', status: 42 }],
    })
    expect(draft?.shots.map((row) => row.status)).toEqual(['ready', 'draft', 'draft'])
  })
})
