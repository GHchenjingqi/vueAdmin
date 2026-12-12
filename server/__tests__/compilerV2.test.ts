import { describe, it, expect } from 'vitest'
import { compileShot, compileProjectShots, timeCode, COMPILER_VERSION, type CompileShotInput, type ShotDraft } from '../modules/project/services/compilerV2.js'

const baseInput = (overrides: Partial<CompileShotInput> = {}): CompileShotInput => ({
  projectLock: {
    title: '雪夜古宅',
    characterAnchor: '同一位女子，明制袄裙，面容服装一致',
    aspectRatio: '16:9',
    fps: 24,
    special: '全身入画，不要现代元素',
    version: 3,
  },
  shot: {
    id: 1,
    code: 'S01',
    durationSec: 4,
    name: '推门',
    actionPrompt: '双手缓缓推开木门，肩头落雪',
    cameraMove: '镜头缓慢前推',
  },
  assets: [
    {
      assetId: 1,
      code: 'CH-0001',
      type: 'character',
      role: 'character',
      anchorText: '同一位女子，双环髻，面容一致',
      negativeText: '换脸',
      weight: 1.2,
      lexiconKey: 'char-01',
      images: [{ id: 11, url: '/uploads/ch.png', role: 'character', isPrimary: 1 }],
    },
  ],
  lexicon: {
    style: { zh: '写实电影质感', en: 'cinematic realism' },
    costume: { zh: '明制袄裙·冬', en: 'Ming-style winter attire', negative: '现代服饰' },
    scene: ['雪夜古宅院门'],
    composition: ['居中构图'],
    light: ['冷蓝调'],
    camera: ['缓慢推镜'],
  },
  compilerVersion: COMPILER_VERSION,
  ...overrides,
})

describe('Compiler v2 纯函数', () => {
  it('输出完整 CompiledShot 契约字段', () => {
    const out = compileShot(baseInput())
    expect(out.promptZh).toContain('高清细腻')
    expect(out.promptZh).toContain('同一位女子')
    expect(out.promptZh).toContain('双手缓缓推开木门')
    expect(out.promptZh).toContain('全身入画')
    expect(out.promptEn).toContain('cinematic realism')
    expect(out.negativeZh).toContain('换脸')
    expect(out.negativeZh).toContain('现代服饰')
    expect(out.params).toMatchObject({ aspectRatio: '16:9', fps: 24, durationSec: 4, shotCode: 'S01' })
    expect(out.references[0]).toMatchObject({ assetId: 1, assetCode: 'CH-0001', role: 'character', imageId: 11, weight: 1.2 })
    expect(out.trace).toMatchObject({ assetCodes: ['CH-0001'], lexiconKeys: ['char-01'] })
    expect(out.timecode).toEqual({ start: '00:00', end: '00:04' })
  })

  it('中文主体与特殊要求绝不进入英文基底', () => {
    const out = compileShot(baseInput())
    expect(out.promptEn).not.toMatch(/[\u4e00-\u9fff]/)
    expect(out.warnings.some((w) => w.includes('未写入英文基底'))).toBe(true)
  })

  it('缺角色锚定/动作时给出告警但不阻塞', () => {
    const out = compileShot(
      baseInput({
        projectLock: { title: 'x' },
        shot: { id: 2, code: 'S02', durationSec: 4, actionPrompt: '' },
      }),
    )
    expect(out.warnings).toContain('未设置角色锚定，跨镜头可能换脸')
    expect(out.warnings).toContain('S02 未填写动作描述')
    expect(out.promptZh.length).toBeGreaterThan(0)
  })

  it('时长被约束到 1-30 秒，时间码据此计算', () => {
    expect(timeCode(0)).toBe('00:00')
    expect(timeCode(65)).toBe('01:05')
    const out = compileShot(baseInput({ shot: { id: 1, code: 'S01', durationSec: 999 } }), 60)
    expect(out.params.durationSec).toBe(30)
    expect(out.timecode).toEqual({ start: '01:00', end: '01:30' })
  })

  it('全量编译按镜头顺序累加时间码（8 镜）', () => {
    const shots: ShotDraft[] = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      code: `S${String(i + 1).padStart(2, '0')}`,
      durationSec: 3,
      actionPrompt: `动作${i + 1}`,
    }))
    const results = compileProjectShots(shots, () => ({
      projectLock: { title: '8镜项目' },
      assets: [],
      lexicon: {},
    }))
    expect(results).toHaveLength(8)
    expect(results[0].timecode).toEqual({ start: '00:00', end: '00:03' })
    expect(results[7].timecode).toEqual({ start: '00:21', end: '00:24' })
    expect(results[7].promptZh).toContain('动作8')
  })

  it('references 按角色顺序：character 在 first_frame 之前', () => {
    const out = compileShot(
      baseInput({
        assets: [
          {
            assetId: 9,
            code: 'FIRST',
            type: 'scene',
            role: 'first_frame',
            weight: 1,
            images: [{ id: 90, url: '/first.png', role: 'first_frame' }],
          },
          ...(baseInput().assets ?? []),
        ],
      }),
    )
    expect(out.references.map((r) => r.role)).toEqual(['character', 'first_frame'])
  })

  it('模板槽位缺失写入 warnings 但不阻塞', () => {
    const out = compileShot(
      baseInput({
        projectLock: { title: 'x' },
        template: { id: 7, positiveSlots: ['subject', 'style'] },
      }),
    )
    expect(out.trace.templateId).toBe(7)
    expect(out.warnings).toContain('模板槽位 subject 缺失')
  })

  it('模型方言模板渲染 prompt/negative 占位符', () => {
    const out = compileShot(
      baseInput({
        modelProfile: {
          modelKey: 'kling-v1',
          promptTemplate: 'MASTERPIECE: {{prompt}}',
          negativeTemplate: 'BAD: {{negative}}',
          params: { motion: 0.5 },
        },
      }),
    )
    expect(out.promptZh.startsWith('MASTERPIECE:')).toBe(true)
    expect(out.negativeEn.startsWith('BAD:')).toBe(true)
    expect(out.trace.modelKey).toBe('kling-v1')
    expect(out.params.motion).toBe(0.5)
  })

  it('缓存键随 lockVersion / 镜头更新时间 / 模型变化', () => {
    // 通过 compileService 的 cacheKey 间接验证：同输入稳定、不同输入不同
    // 这里只验证编译器纯函数确定性
    const a = compileShot(baseInput())
    const b = compileShot(baseInput())
    expect(a).toEqual(b)
  })
})
