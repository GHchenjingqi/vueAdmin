import { describe, it, expect } from 'vitest'
import { buildBase, compileShots, lockIds, sampleLock, type ShotLock, type ShotRow } from '../../src/utils/shotTable.js'
import { loadLexicons } from '../../src/data/lexiconAccess.js'
import { costumeData } from '../../src/data/costumes.js'
import { styleData } from '../../src/data/styles.js'
import { promptLibraryData } from '../../src/data/promptLibrary.js'
import { compileProjectShots, type CompileShotInput, type ResolvedAsset, type ResolvedLexicon, type ShotDraft } from '../modules/project/services/compilerV2.js'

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

  it('固有差异写入快照，作为待收敛白名单', () => {
    const frontNegative = new Set<string>(buildBase(FIXED_LOCK).negativeZh.split('，'))
    const serverNegative = new Set<string>(back[0].negativeZh.split('，'))
    expect({
      frontBaseZh: buildBase(FIXED_LOCK).zh,
      serverPromptZh: back[0].promptZh,
      onlyFrontNegative: [...frontNegative].filter((item) => !serverNegative.has(item)),
      onlyServerNegative: [...serverNegative].filter((item) => !frontNegative.has(item)),
      dialogueInFrontText: FIXED_ROWS.map((row) => row.dialogue).filter(Boolean),
      dialogueInServerPromptZh: FIXED_ROWS.some((row, index) => Boolean(row.dialogue) && back[index].promptZh.includes(String(row.dialogue))),
    }).toMatchSnapshot()
  })
})
