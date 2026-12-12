import { beforeAll, describe, expect, it } from 'vitest'
import { costumeData } from '@/data/costumes'
import { findPreset, recommendPreset, shotPresets } from '@/data/shotPresets'
import { loadLexicons } from '@/data/lexiconAccess'
import { generateShotTable } from '@/utils/shotGenerator'
import { buildBase, compileShots, emptyLock } from '@/utils/shotTable'

// 词条数据改为懒加载：编译前先显式载入，测试语义与页面挂载后一致
beforeAll(async () => {
  await loadLexicons()
})

const DEMO = '明制汉服女子，雪夜推开院门，看见满院梅花，浅浅一笑'

describe('shotPresets', () => {
  it('每个桥段都有完整的四镜骨架', () => {
    for (const preset of shotPresets) {
      expect(preset.steps.length).toBeGreaterThanOrEqual(4)
      for (const step of preset.steps) {
        expect(step.seconds).toBeGreaterThan(0)
        expect(step.action).toBeTruthy()
        expect(step.camera).toBeTruthy()
        expect(step.transition).toBeTruthy()
      }
    }
  })

  it('按故事关键词推荐桥段，显式选择优先', () => {
    expect(recommendPreset(DEMO).id).toBe('push-door')
    expect(recommendPreset('侠客在竹林拔剑出鞘').id).toBe('draw-sword')
    expect(findPreset('not-exist')).toBeUndefined()
    expect(generateShotTable({ story: DEMO, presetId: 'first-meet' }).preset.id).toBe('first-meet')
    expect(generateShotTable({ story: DEMO, presetId: 'not-exist' }).preset.id).toBe('push-door')
  })
})

describe('generateShotTable', () => {
  it('一句话生成整张表：镜号、时长、文案与衔接齐备且无占位符残留', () => {
    const result = generateShotTable({ story: DEMO })
    expect(result.shots).toHaveLength(4)
    expect(result.shots.map((shot) => shot.id)).toEqual(['S01', 'S02', 'S03', 'S04'])
    expect(result.shots.reduce((sum, shot) => sum + shot.seconds, 0)).toBe(14)
    for (const shot of result.shots) {
      expect(shot.name).toBeTruthy()
      expect(shot.actionPrompt.length).toBeGreaterThan(10)
      expect(shot.actionPrompt).not.toMatch(/\{(subject|scene|detail|weather|mood|story)\}/)
      expect(shot.camera).toBeTruthy()
      expect(shot.transition).toBeTruthy()
    }
    expect(result.shots[0].actionPrompt).toContain(DEMO)
    expect(result.shots[2].actionPrompt).toContain('满院梅花')
  })

  it('自动匹配明制冬装、电影风格与素材库资产', () => {
    const { lock, matched } = generateShotTable({ story: DEMO })
    expect(lock.costumePath).toHaveLength(3)
    const costume = costumeData.prompts.find((item) => item.id === lock.costumePath[2])
    expect(costume?.era).toBe('明')
    expect(costume?.gender).toBe('女')
    expect(costume?.season).toBe('冬')
    expect(lock.stylePath).toHaveLength(2)
    expect(lock.characterAnchor).toContain('不换脸')
    expect(lock.project).toBe(DEMO)
    expect(lock.sceneNos.length + lock.compositionNos.length + lock.lightNos.length + lock.cameraNos.length).toBeGreaterThan(0)
    expect(matched).toHaveLength(4)
  })

  it('动物主角不套古装、不硬套推门桥段，动作来自故事本身', () => {
    const story = '一只猴子，跳到树上摘桃子'
    const { lock, shots, preset, matched } = generateShotTable({ story })
    expect(preset.id).toBe('free-action')
    expect(lock.costumePath).toEqual([])
    expect(lock.characterAnchor).toContain('同一只猴子')
    expect(lock.characterAnchor).not.toContain('古装女子')
    expect(lock.characterAnchor).not.toContain('身着')
    expect(matched.join(' ')).toContain('不套朝代服饰')
    expect(shots[2].actionPrompt).toContain('摘桃子')
    expect(shots.some((shot) => shot.actionPrompt.includes('推门'))).toBe(false)
    for (const shot of shots) {
      expect(shot.actionPrompt).not.toMatch(/\{(subject|scene|detail|weather|mood|story)\}/)
    }
    expect(buildBase(lock).zh).not.toContain('汉服')
  })

  it('角色框填了带量词的动物名时不出现「同一一只」', () => {
    const { lock } = generateShotTable({ story: '一只猴子，跳到树上摘桃子', subject: '一只猴子' })
    expect(lock.characterAnchor).toContain('一只猴子（真实动物')
    expect(lock.characterAnchor).not.toContain('同一一只')
  })

  it('按朝代与季节切换到不同服饰', () => {
    const tang = generateShotTable({ story: '隋唐女子春日游园，看见满院桃花' })
    const costume = costumeData.prompts.find((item) => item.id === tang.lock.costumePath[2])
    expect(costume?.era).toBe('隋唐')
    expect(costume?.season).toBe('春')
  })

  it('故事没写季节时优先使用不带季节的服饰条目', () => {
    // 注：明·男·常服只提供四季条目，无季节线索时仍会取其中一条，可在锁定区改
    const { lock } = generateShotTable({ story: '明代男子身穿朝服上朝' })
    const costume = costumeData.prompts.find((item) => item.id === lock.costumePath[2])
    expect(costume?.seasonal).toBe(false)
    expect(costume?.id).toBe('ming-m-f')
  })

  it('中英文基底各自干净：中文锚定不污染英文基底', () => {
    const { lock } = generateShotTable({ story: DEMO })
    const base = buildBase(lock)
    expect(base.zh).toContain('同一位')
    expect(base.zh).toContain('16:9')
    expect(base.en).not.toMatch(/[\u4e00-\u9fff]/)
    expect(base.negativeEn).not.toMatch(/[\u4e00-\u9fff]/)
  })

  it('用户在锁定区手选的资产不被生成结果覆盖', () => {
    const current = { ...emptyLock(), costumePath: ['隋唐', '女', 'tang-f-c'], special: '手持镜头' }
    const { lock } = generateShotTable({ story: DEMO }, current)
    expect(lock.costumePath).toEqual(['隋唐', '女', 'tang-f-c'])
    expect(lock.special).toBe('手持镜头')
    expect(lock.project).toBe(DEMO)
  })

  it('生成的镜头表可直接编译成完整提示词', () => {
    const { lock, shots } = generateShotTable({ story: DEMO })
    const compiled = compileShots(lock, shots)
    expect(compiled).toHaveLength(4)
    expect(compiled[0].start).toBe('00:00')
    expect(compiled[3].end).toBe('00:14')
    expect(compiled[1].text).toContain('── 锁定区')
    expect(compiled[1].text).toContain('动作：')
    expect(compiled[1].text).toContain('── 本镜头 ──')
  })

  it('空故事与纯符号输入不抛错', () => {
    expect(() => generateShotTable({ story: '' })).not.toThrow()
    expect(() => generateShotTable({ story: '！！！' })).not.toThrow()
    expect(generateShotTable({ story: '' }).shots).toHaveLength(4)
  })
})
