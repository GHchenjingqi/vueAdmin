import { describe, it, expect } from 'vitest'
import { buildBase, compileShots, lockIds, sampleLock, type ShotLock, type ShotRow } from '../../src/utils/shotTable.js'
import { loadLexicons } from '../../src/data/lexiconAccess.js'
import { costumeData } from '../../src/data/costumes.js'
import { styleData } from '../../src/data/styles.js'
import { promptLibraryData } from '../../src/data/promptLibrary.js'
import { compileProjectShots, type CompileShotInput, type ResolvedAsset, type ResolvedLexicon, type ShotDraft } from '../modules/project/services/compilerV2.js'
import { ANCIENT_NEGATIVE_ZH, GENERIC_NEGATIVE_ZH, hasModernHint } from '../shared/promptNegatives.js'

// 前端词条改为懒加载后，编译前必须先载入；顶层 await 保证下方 sampleLock() 拿到真实数据
await loadLexicons()

/** 固定输入：前端锁定区与服务端快照必须来自同一份数据，否则比较无意义 */
const FIXED_LOCK: ShotLock = {
  ...sampleLock(),
  project: '雪夜古宅',
  characterAnchor: '同一位白衣女子，齐胸襦裙，面容与服装在所有镜头中保持一致',
  special: '全身入画，不要现代元素',
  referenceImages: '/uploads/ch.png\n/uploads/cs.png\n/uploads/sc.png',
}

const FIXED_ROWS: ShotRow[] = [
  {
    id: 'S01',
    name: '走入园中',
    seconds: 4,
    actionPrompt: '自左侧缓步走入庭院，衣摆轻微摆动',
    camera: '全身中景，缓慢推近',
    transition: '末帧保留姿态，供 S02 接续',
    dialogue: '你来啦',
    negativePrompt: '脚步漂浮',
  },
  {
    id: 'S02',
    name: '抬手接花',
    seconds: 3,
    actionPrompt: '右臂缓慢抬起接住飘落的花瓣',
    camera: '半身特写，机位固定',
    transition: '画面淡出',
  },
]

const findEntry = (libId: string, no: string) => promptLibraryData.libraries.find((lib) => lib.id === libId)?.entries.find((entry) => String(entry.no) === no)

/** 把前端锁定区映射为服务端编译输入，词条取同一份静态数据 */
function toServerInput(lock: ShotLock, rows: ShotRow[]) {
  const ids = lockIds(lock)
  const style = styleData.styles.find((item) => item.id === ids.styleId)
  const costume = costumeData.prompts.find((item) => item.id === ids.costumeKey)
  const texts = (libId: string, nos: string[]) => nos.map((no) => findEntry(libId, no)?.promptZh).filter((v): v is string => !!v)
  const lexicon: ResolvedLexicon = {
    style: style ? { zh: style.promptZh, en: style.promptEn } : null,
    costume: costume ? { zh: costume.promptZh, en: costume.promptEn, negative: costume.negativeZh.join('，') } : null,
    scene: texts('scene', ids.sceneNos),
    composition: texts('composition', ids.compositionNos),
    light: texts('lightcolor', ids.lightNos),
    camera: texts('camera', ids.cameraNos),
  }

  const urls = lock.referenceImages
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const types: ResolvedAsset['type'][] = ['character', 'costume', 'scene']
  const roles: ResolvedAsset['role'][] = ['character', 'costume', 'scene']
  const assets: ResolvedAsset[] = urls.map((url, index) => ({
    assetId: index + 1,
    code: `AS-${String(index + 1).padStart(4, '0')}`,
    type: types[index] ?? 'prop',
    role: roles[index] ?? 'reference',
    anchorText: `资产锚定${index + 1}`,
    negativeText: `资产负向${index + 1}`,
    weight: 1,
    images: [{ id: 100 + index, url, role: roles[index] ?? 'reference', isPrimary: 1 }],
  }))

  const projectLock: CompileShotInput['projectLock'] = {
    title: lock.project,
    characterAnchor: lock.characterAnchor,
    special: lock.special,
    aspectRatio: '16:9',
    fps: 24,
    version: 1,
  }
  const shots: ShotDraft[] = rows.map((row, index) => ({
    id: index + 1,
    code: row.id,
    name: row.name,
    durationSec: row.seconds,
    actionPrompt: row.actionPrompt,
    cameraMove: row.camera,
    transition: row.transition,
    dialogue: row.dialogue,
    negativePrompt: row.negativePrompt,
  }))
  return { projectLock, lexicon, assets, shots, urls }
}

describe('双编译器一致性（P1-3）', () => {
  const front = compileShots(FIXED_LOCK, FIXED_ROWS)
  const server = toServerInput(FIXED_LOCK, FIXED_ROWS)
  const buildFor = () => ({ projectLock: server.projectLock, assets: server.assets, lexicon: server.lexicon })
  const back = compileProjectShots(server.shots, buildFor)

  it('时间码逐字一致', () => {
    expect(back.map((shot) => shot.timecode)).toEqual(front.map((shot) => ({ start: shot.start, end: shot.end })))
  })

  it('中文基底共同片段全部保留', () => {
    for (let index = 0; index < front.length; index += 1) {
      for (const part of ['高清细腻', FIXED_LOCK.characterAnchor, FIXED_ROWS[index].actionPrompt, FIXED_LOCK.special]) {
        expect(back[index].promptZh).toContain(part)
      }
    }
  })

  it('参考图顺序一致', () => {
    expect(back.map((shot) => shot.references.map((ref) => ref.url))).toEqual(front.map(() => server.urls))
  })

  it('本镜负向词传递一致', () => {
    for (let index = 0; index < FIXED_ROWS.length; index += 1) {
      const negative = FIXED_ROWS[index].negativePrompt?.trim()
      if (negative) expect(back[index].negativeZh).toContain(negative)
    }
  })

  it('两套实现重复编译结果稳定', () => {
    expect(compileShots(FIXED_LOCK, FIXED_ROWS)).toEqual(front)
    expect(compileProjectShots(server.shots, buildFor)).toEqual(back)
  })

  it('台词不进提示词，只作为镜头数据保留（C-1 决策）', () => {
    for (let index = 0; index < FIXED_ROWS.length; index += 1) {
      const dialogue = FIXED_ROWS[index].dialogue?.trim()
      if (!dialogue) continue
      expect(back[index].promptZh).not.toContain(dialogue)
      expect(front[index].text).not.toContain(dialogue)
    }
  })

  it('基底负向词同源：通用与古风逐项一致，剩余差异只来自素材条目（C-1）', () => {
    const frontBase = new Set(buildBase(FIXED_LOCK).negativeZh.split('，'))
    const serverNeg = new Set(back[0].negativeZh.split('，'))
    // 本例特殊要求含「现代」，古风补充词按规则不追加；通用层必须两端一致
    const ancients = hasModernHint(`${FIXED_LOCK.characterAnchor} ${FIXED_LOCK.special}`) ? [] : ANCIENT_NEGATIVE_ZH
    const shared = [...GENERIC_NEGATIVE_ZH, ...ancients]

    // 通用层与古风层是同一份常量，两端都必须逐项出现
    expect(shared.filter((item) => !frontBase.has(item))).toEqual([])
    expect(shared.filter((item) => !serverNeg.has(item))).toEqual([])

    // 服务端多出来的只能是服饰 / 资产 / 本镜这些上下文补充
    const costumeNeg = new Set((server.lexicon.costume?.negative ?? '').split('，').filter(Boolean))
    const assetNeg = new Set(server.assets.flatMap((asset) => (asset.negativeText ?? '').split('，')).filter(Boolean))
    const shotNeg = new Set(FIXED_ROWS.flatMap((row) => (row.negativePrompt ?? '').split('，')).filter(Boolean))
    expect([...serverNeg].filter((item) => !shared.includes(item) && !costumeNeg.has(item) && !assetNeg.has(item) && !shotNeg.has(item))).toEqual([])

    // 前端多出来的只能是素材库条目自带的负向词（服务端 ResolvedLexicon 暂不带 negative，待补齐）
    const ids = lockIds(FIXED_LOCK)
    const libraries: [string, string[]][] = [
      ['scene', ids.sceneNos],
      ['composition', ids.compositionNos],
      ['lightcolor', ids.lightNos],
      ['camera', ids.cameraNos],
    ]
    const entryNeg = new Set(
      libraries
        .flatMap(([libId, nos]) =>
          nos.flatMap(
            (no) =>
              findEntry(libId, no)
                ?.negative?.split('，')
                .map((s) => s.trim()) ?? [],
          ),
        )
        .concat(costumeData.prompts.find((item) => item.id === ids.costumeKey)?.negativeZh ?? [])
        .filter(Boolean),
    )
    expect([...frontBase].filter((item) => !serverNeg.has(item) && !entryNeg.has(item))).toEqual([])
  })
})
