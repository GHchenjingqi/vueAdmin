import type { PromptLibraryEntry } from '@/data/promptLibrary'
import { lexicons } from '@/data/lexiconAccess'

/** 编排器级联选项节点 */
export interface ComposerCascaderNode {
  value: string
  label: string
  children?: ComposerCascaderNode[]
}

/** 按维度分组的素材库级联选项，叶子 value 为条目序号字符串；词条未就绪时返回空列表 */
export const libraryCascaderOptions = (libId: string): ComposerCascaderNode[] => {
  const lib = lexicons()?.library.promptLibraryData.libraries.find((item) => item.id === libId)
  if (!lib) return []
  return lib.dimensions.map((dimension) => ({
    value: dimension,
    label: dimension,
    children: lib.entries
      .filter((entry) => entry.dimension === dimension)
      .map((entry) => ({
        value: String(entry.no),
        label: entry.videoOnly ? `${entry.item}（视频）` : entry.item,
      })),
  }))
}

/** 风格下拉选项：按分类分组 */
export const styleCascaderOptions = (): ComposerCascaderNode[] => {
  const styleData = lexicons()?.styles.styleData
  if (!styleData) return []
  return styleData.categories.map((category) => ({
    value: category,
    label: category,
    children: styleData.styles.filter((item) => item.category === category).map((item) => ({ value: item.id, label: item.styleName })),
  }))
}

const findEntry = (libId: string, no: string): PromptLibraryEntry | undefined => {
  const lib = lexicons()?.library.promptLibraryData.libraries.find((item) => item.id === libId)
  return lib?.entries.find((entry) => String(entry.no) === no)
}

/** 编排器输入 */
export interface ComposerInput {
  subject: string
  styleId: string
  costumeKey: string
  characterNos: string[]
  sceneNos: string[]
  compositionNos: string[]
  lightNos: string[]
  cameraNos: string[]
  special: string
}

/** 编排器输出（对齐执行文档第六章模板） */
export interface ComposerResult {
  zh: string
  en: string
  negativeZh: string
  negativeEn: string
  tags: { label: string; value: string }[]
  notes: string[]
}

const QUALITY_ZH = '高清细腻，细节丰富，画面清晰，质感真实，光影自然，构图均衡，主体突出，层次分明'
const QUALITY_EN = 'detailed, high definition, clear image, realistic texture, natural lighting, balanced composition, prominent subject, layered frame'
const STYLE_FALLBACK_ZH = '写实风格，细腻质感'
const STYLE_FALLBACK_EN = 'realistic style, fine texture'
const CAMERA_FALLBACK_ZH = '静态画面'
const CAMERA_FALLBACK_EN = 'static image'
const GENERIC_NEG_ZH = [
  '多余肢体',
  '手部畸形',
  '手指错乱',
  '面部崩坏',
  '五官扭曲',
  '穿模',
  '物体悬浮',
  '透视变形',
  '主体出框',
  '边缘扭曲',
  '画面杂乱',
  '重复错位',
  '低清晰度',
  '模糊噪点',
  '比例失调',
]
const GENERIC_NEG_EN = [
  'extra limbs',
  'deformed hands',
  'messed fingers',
  'broken face',
  'distorted features',
  'clipping',
  'floating objects',
  'perspective distortion',
  'subject out of frame',
  'warped edges',
  'cluttered frame',
  'misaligned repetition',
  'low resolution',
  'blur and noise',
  'disproportionate proportions',
]
/** 古风题材针对性负向词（执行文档 7.5） */
const ANCIENT_NEG_ZH = ['现代服饰', '电子产品', '现代建筑', '塑料质感']
const ANCIENT_NEG_EN = ['modern clothing', 'electronic devices', 'modern architecture', 'plastic texture']
/** 现代词启发式：主体/特殊要求里出现这些词时视为现代题材 */
const MODERN_HINTS = ['现代', '都市', '手机', '电脑', '汽车', '电子', '霓虹', '科幻', '机甲']

const dedupe = (items: string[]): string[] => {
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const key = item.trim()
    if (key && !seen.has(key)) {
      seen.add(key)
      result.push(key)
    }
  }
  return result
}

const joinZh = (parts: string[]): string => dedupe(parts.flatMap((p) => p.split('，'))).join('，')
const joinEn = (parts: string[]): string => dedupe(parts.flatMap((p) => p.split(', '))).join(', ')

/** 按执行文档公式拼装提示词：画质基底 + 风格 + 人物/服装 + 场景道具 + 镜头构图 + 光影色彩 + 动态/画幅 */
export const composePrompt = (input: ComposerInput): ComposerResult => {
  const styleData = lexicons()?.styles.styleData
  const costumeData = lexicons()?.costumes.costumeData
  const subject = input.subject.trim()
  const styleEntry = styleData?.styles.find((item) => item.id === input.styleId)
  const costumeEntry = costumeData?.prompts.find((item) => item.id === input.costumeKey)
  const characterEntries = input.characterNos.map((no) => findEntry('characters', no)).filter(Boolean) as PromptLibraryEntry[]
  const sceneEntries = input.sceneNos.map((no) => findEntry('scene', no)).filter(Boolean) as PromptLibraryEntry[]
  const compositionEntries = input.compositionNos.map((no) => findEntry('composition', no)).filter(Boolean) as PromptLibraryEntry[]
  const lightEntries = input.lightNos.map((no) => findEntry('lightcolor', no)).filter(Boolean) as PromptLibraryEntry[]
  const cameraEntries = input.cameraNos.map((no) => findEntry('camera', no)).filter(Boolean) as PromptLibraryEntry[]
  const special = input.special.trim()
  // 中文主体 / 特殊要求只进中文基底；英文基底由各素材库的英文条目组成
  const hasCjk = (text: string): boolean => /[\u4e00-\u9fff]/.test(text)

  // —— 各段中文/英文 ——
  const styleZh = styleEntry ? styleEntry.promptZh : STYLE_FALLBACK_ZH
  const styleEn = styleEntry ? styleEntry.promptEn : STYLE_FALLBACK_EN

  const personZhParts: string[] = []
  const personEnParts: string[] = []
  if (costumeEntry) {
    personZhParts.push(costumeEntry.promptZh)
    personEnParts.push(costumeEntry.promptEn)
  }
  for (const entry of characterEntries) {
    personZhParts.push(entry.promptZh)
    personEnParts.push(entry.promptEn)
  }
  if (subject) {
    personZhParts.unshift(subject)
    if (!hasCjk(subject)) personEnParts.unshift(subject)
  }

  const sceneZh = joinZh(sceneEntries.map((entry) => entry.promptZh))
  const sceneEn = joinEn(sceneEntries.map((entry) => entry.promptEn))

  const cameraZh = joinZh(cameraEntries.map((entry) => entry.promptZh))
  const cameraEn = joinEn(cameraEntries.map((entry) => entry.promptEn))
  const hasVideoOnly = cameraEntries.some((entry) => entry.videoOnly)

  const zh = joinZh([
    QUALITY_ZH,
    styleZh,
    joinZh(personZhParts),
    sceneZh,
    joinZh(compositionEntries.map((entry) => entry.promptZh)),
    joinZh(lightEntries.map((entry) => entry.promptZh)),
    cameraZh || CAMERA_FALLBACK_ZH,
    special,
  ])
  const en = joinEn([
    QUALITY_EN,
    styleEn,
    joinEn(personEnParts),
    sceneEn,
    joinEn(compositionEntries.map((entry) => entry.promptEn)),
    joinEn(lightEntries.map((entry) => entry.promptEn)),
    cameraEn || CAMERA_FALLBACK_EN,
    hasCjk(special) ? '' : special,
  ])

  // —— 负向词：通用 + 服饰定向 + 素材定向 + 古风题材（执行文档 7.2 / 7.5） ——
  const negZhParts = [...GENERIC_NEG_ZH]
  const negEnParts = [...GENERIC_NEG_EN]
  if (costumeEntry) {
    negZhParts.push(...costumeEntry.negativeZh)
    negEnParts.push(...costumeEntry.negativeEn)
  }
  for (const entry of [...characterEntries, ...sceneEntries, ...compositionEntries, ...lightEntries]) {
    negZhParts.push(...entry.negative.split('，').map((s) => s.trim()))
  }
  const textAll = [subject, special].join(' ')
  // 古风题材：已选朝代服饰且主体/特殊要求未出现现代词时，补充针对性负向词（7.5）
  const hasModernHint = MODERN_HINTS.some((hint) => textAll.includes(hint))
  if (costumeEntry && !hasModernHint) {
    negZhParts.push(...ANCIENT_NEG_ZH)
    negEnParts.push(...ANCIENT_NEG_EN)
  }
  const negativeZh = dedupe(negZhParts).join('，')
  const negativeEn = dedupe(negEnParts).join(', ')

  // —— 选用标签 ——
  const tags: { label: string; value: string }[] = []
  tags.push({ label: '风格', value: styleEntry ? styleEntry.styleName : '通用写实' })
  const personTag: string[] = []
  if (costumeEntry) personTag.push(`${costumeEntry.era}${costumeEntry.gender}${costumeEntry.scene}`)
  if (characterEntries.length) personTag.push(characterEntries.map((entry) => entry.item).join('、'))
  if (personTag.length) tags.push({ label: '人物', value: personTag.join('｜') })
  if (sceneEntries.length) tags.push({ label: '场景', value: sceneEntries.map((entry) => entry.item).join('、') })
  if (compositionEntries.length) tags.push({ label: '镜头', value: compositionEntries.map((entry) => entry.item).join('、') })
  if (lightEntries.length) tags.push({ label: '光影', value: lightEntries.map((entry) => entry.item).join('、') })
  tags.push({ label: '动态', value: cameraEntries.length ? cameraEntries.map((entry) => entry.item).join('、') : '静态' })
  if (special) tags.push({ label: '特殊要求', value: special })

  // —— 备注：缺失假设 + 冲突检查（执行文档 2.3 / 第八章） ——
  const notes: string[] = []
  if (!subject) notes.push('未填写主体描述：编排器只做描述组织，请补充画面核心对象（人物 / 动物 / 物件 / 场景）。')
  if (!styleEntry) notes.push('未指定风格：已按通用写实描述处理。')
  if (!compositionEntries.length) notes.push('未指定镜头构图：建议至少补充景别与画幅（如中景、3:4 竖幅）。')
  if (!lightEntries.length) notes.push('未指定光影色彩：建议补充光源与色调，保证画面基础氛围。')
  if (hasVideoOnly) notes.push('所选运镜含视频生成专属项：静态图生成时建议移除「（视频）」标注的词项。')
  // 光影冷暖冲突（8.1）
  const lightText = lightEntries.map((entry) => `${entry.item}${entry.promptZh}`).join(' ')
  const hasWarm = /暖/.test(lightText)
  const hasCool = /冷|蓝调|冷调|冷色/.test(lightText)
  if (hasWarm && hasCool) notes.push('光影冷暖混用：暖光与冷调同时出现，请确认是否刻意做冷暖对比，否则会互相冲突。')
  // 古风题材混入现代词（8.2）
  if (costumeEntry && MODERN_HINTS.some((hint) => textAll.includes(hint))) {
    notes.push('题材冲突：已选朝代服饰，但主体/特殊要求含现代元素词，请确认是否刻意混搭；古风题材建议在负向词排除现代元素。')
  }

  return { zh, en, negativeZh, negativeEn, tags, notes }
}
