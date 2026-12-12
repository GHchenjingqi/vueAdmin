import type { CostumePromptEntry } from '@/data/costumes'
import type { StyleEntry } from '@/data/styles'
import { lexicons } from '@/data/lexiconAccess'
import { findPreset, recommendPreset, type ShotPreset } from '@/data/shotPresets'
import { emptyLock, shotId, type ShotLock, type ShotRow } from '@/utils/shotTable'

/** 一句话生成镜头表的输入；presetId / subject 留空时由平台自动推断 */
export interface GenerateShotInput {
  story: string
  presetId?: string
  subject?: string
}

export interface GenerateShotResult {
  lock: ShotLock
  shots: ShotRow[]
  preset: ShotPreset
  /** 自动匹配结果的可读说明，用于生成后的提示条 */
  matched: string[]
}

interface StoryContext {
  story: string
  subject: string
  scene: string
  detail: string
  weather: string
  mood: string
  time: string
  era: string
  gender: string
  season: string
  formScene: string
  isAnimal: boolean
}

const ERA_HINTS: [RegExp, string][] = [
  [/隋唐|盛唐|唐代|唐朝|唐制|唐/, '隋唐'],
  [/宋制|宋代|宋朝|汴京|宋/, '宋'],
  [/明制|明代|明朝|明/, '明'],
  [/清|旗装|满族/, '清'],
  [/魏晋|南北朝|魏/, '魏晋南北朝'],
  [/汉制|汉代|汉朝|汉服|西汉|东汉/, '汉'],
  [/秦/, '秦'],
  [/民国/, '民国'],
  [/元/, '元'],
  [/春秋|战国/, '春秋战国'],
  [/夏商周|商周|先秦/, '夏商周'],
]

const SCENE_HINTS: [RegExp, string][] = [
  [/院门|宅门|大门|门前/, '古宅院门'],
  [/庭院|院中|院内|院子|院落/, '古风庭院'],
  [/长街|街道|街巷|巷/, '青石长街'],
  [/宫墙|宫殿|殿前|宫中|朝堂/, '宫墙殿宇'],
  [/竹林|林径/, '竹林小径'],
  [/桃树|果树|树上|枝头|林间|树林|林中/, '林间果树'],
  [/江|河|湖|渡口|岸边/, '江畔水岸'],
  [/山道|山间|山径/, '山间石径'],
  [/石桥|桥上|桥头/, '石桥'],
  [/梅园|梅林|梅花/, '梅园'],
  [/妆台|窗前|室内|房中|阁内/, '室内窗前'],
  [/城门|城楼/, '城门长道'],
  [/花苑|花园|花丛/, '花苑'],
]

const ROLE_HINTS = ['白衣女子', '黑衣男子', '女子', '男子', '姑娘', '少女', '少年', '书生', '公子', '将军', '侠客', '妃子', '宫女', '王爷', '侍女']

// 双字词在前，避免「熊猫」被切成「猫」、「猴子」被切成「猴」；单字词不收「马」，避免「马上」误判
const ANIMAL_WORDS = [
  '熊猫',
  '猴子',
  '猩猩',
  '老虎',
  '狮子',
  '狐狸',
  '蝴蝶',
  '大象',
  '蜻蜓',
  '鹦鹉',
  '孔雀',
  '燕子',
  '麻雀',
  '老鹰',
  '小猫',
  '小狗',
  '兔子',
  '老鼠',
  '骏马',
  '黄牛',
  '山羊',
  '锦鲤',
  '金鱼',
  '雄鹰',
  '白鹤',
  '苍狼',
  '野狼',
  '黑熊',
  '麋鹿',
  '蜘蛛',
  '蚂蚁',
  '蜜蜂',
  '猴',
  '虎',
  '狼',
  '狐',
  '猫',
  '狗',
  '犬',
  '兔',
  '鸟',
  '鹰',
  '鹤',
  '雀',
  '蛇',
  '龙',
  '鱼',
  '熊',
  '象',
  '鹿',
  '虫',
]

const firstMatch = (hints: [RegExp, string][], story: string): string => hints.find(([re]) => re.test(story))?.[1] ?? ''

const parseStory = (story: string, subjectOverride?: string): StoryContext => {
  const female = /女子|姑娘|少女|妃|夫人|小姐|娘子|宫女|侍女|美人|她/.test(story)
  const male = /男子|公子|书生|将军|侠客|少年|王爷|大人|侍卫|武士|他/.test(story)
  const gender = male && !female ? '男' : '女'
  const role = ROLE_HINTS.find((word) => story.includes(word))
  const animal = ANIMAL_WORDS.find((word) => story.includes(word)) ?? ''
  const isAnimal = !role && Boolean(animal)
  const subject = subjectOverride?.trim() || role || animal || (gender === '男' ? '古装男子' : '古装女子')

  const season = /雪|冬|寒|腊/.test(story)
    ? '冬'
    : /春|柳|桃|燕/.test(story)
      ? '春'
      : /夏|荷|蝉|暑/.test(story)
        ? '夏'
        : /秋|枫|桂|落叶/.test(story)
          ? '秋'
          : ''
  const formScene = /婚|嫁|吉服|凤冠/.test(story)
    ? '婚服/吉服'
    : /朝服|官服|上朝|朝堂|冕/.test(story)
      ? '礼制服饰'
      : /铠甲|披甲|戎装|甲胄|战甲/.test(story)
        ? '铠甲'
        : '常服'

  const detailMatch = story.match(/(?:看见|望见|瞧见|发现|遇见|撞见|只见|见到|露出|出现|递出)([^，。；！？,.!?]+)/)
  const lastClause = story.split(/[，,]/).pop()?.trim() ?? ''
  const scene = firstMatch(SCENE_HINTS, story) || '古风庭院'
  const detail = detailMatch?.[1]?.trim() || (lastClause.length > 2 && lastClause !== story ? lastClause : `${scene}深处`)

  const weather = /雪/.test(story) ? '细雪飘落' : /雨/.test(story) ? '细雨' : /雾/.test(story) ? '薄雾' : /风/.test(story) ? '微风拂动' : '光线柔和'
  const mood = /笑|喜|欣喜/.test(story)
    ? '神情由平静转为浅笑'
    : /泪|哭|悲|怅|伤/.test(story)
      ? '神情微沉，眼眶泛红'
      : /惊|怔|愣/.test(story)
        ? '微微一怔'
        : /怒|冷/.test(story)
          ? '神色转冷'
          : '神情平静，眼神专注'
  const time = /夜|月|掌灯|三更/.test(story) ? '夜晚' : /晨|朝|日出|拂晓/.test(story) ? '清晨' : /暮|黄昏|夕阳|傍晚/.test(story) ? '黄昏' : '日间'

  return {
    story,
    subject,
    scene,
    detail,
    weather,
    mood,
    time,
    era: firstMatch(ERA_HINTS, story),
    gender,
    season,
    formScene,
    isAnimal,
  }
}

/** 从朝代服饰库打分挑一条：朝代 > 季节 > 性别 > 服饰类别 */
const matchCostume = (ctx: StoryContext): CostumePromptEntry | undefined => {
  // 动物主角不穿朝代服饰，强行套汉服会让出图变成拟人古装
  if (ctx.isAnimal) return undefined
  let best: CostumePromptEntry | undefined
  let bestScore = -1
  for (const item of lexicons()?.costumes.costumeData.prompts ?? []) {
    let score = 0
    if (ctx.era && item.era === ctx.era) score += 6
    if (!ctx.era && item.era === '明') score += 2
    if (item.gender === ctx.gender) score += 4
    if (item.scene === ctx.formScene) score += 3
    if (ctx.season && item.season === ctx.season) score += 5
    else if (ctx.season && item.seasonal) score -= 2
    // 故事没提季节时优先用不带季节的条目，避免凭空替用户指定春夏秋冬
    if (!ctx.season && !item.seasonal) score += 2
    if (score > bestScore) {
      best = item
      bestScore = score
    }
  }
  return best
}

const matchStyle = (story: string): StyleEntry | undefined => {
  const hints: [RegExp, string][] = [
    [/水墨|国画|丹青/, '水墨 / 国画'],
    [/电影|胶片|质感大片/, '电影感 / 胶片'],
    [/夜景|弱光|暗光/, '夜景 / 弱光'],
    [/写真|时尚大片|商业/, '时尚人像 / 商业大片'],
  ]
  const wanted = firstMatch(hints, story) || '电影感 / 胶片'
  const styles = lexicons()?.styles.styleData.styles ?? []
  return styles.find((item) => item.styleName === wanted) ?? styles.find((item) => item.styleName === '超写实 / 照片级写实')
}

/** 素材库条目名 → 级联路径 [维度, 序号]，写进锁定区后由编排器编译成基底词 */
const libraryPaths = (libId: string, names: string[]): string[][] => {
  const lib = lexicons()?.library.promptLibraryData.libraries.find((item) => item.id === libId)
  if (!lib) return []
  const paths: string[][] = []
  for (const name of names) {
    const entry = lib.entries.find((item) => item.item === name)
    if (entry && !paths.some((path) => path[1] === String(entry.no))) paths.push([entry.dimension, String(entry.no)])
  }
  return paths
}

const uniq = (items: string[]): string[] => [...new Set(items.filter(Boolean))]

/** 按故事里的天气 / 时间 / 景物补充素材库选择 */
const contextualPicks = (ctx: StoryContext, preset: ShotPreset): ShotPreset['picks'] => {
  const scene = [...(preset.picks.scene ?? [])]
  const lightcolor = [...(preset.picks.lightcolor ?? [])]
  if (/雪|冬|寒/.test(ctx.story)) lightcolor.push('冷调光线')
  if (/夜|月|灯|烛/.test(ctx.story)) lightcolor.push('夜晚暗光', '月光')
  if (/雨|雾|阴/.test(ctx.story)) lightcolor.push('软光')
  if (/晨|日出|朝霞/.test(ctx.story)) lightcolor.push('晨昏柔光')
  if (/梅|花|春/.test(ctx.story)) scene.push('花卉田园')
  if (/竹/.test(ctx.story)) scene.push('竹林 / 林径')
  if (/树|枝|桃/.test(ctx.story)) scene.push('山水风光')
  if (/江|河|湖|渡/.test(ctx.story)) scene.push('湖泊河流')
  if (/山/.test(ctx.story)) scene.push('山水风光')
  if (/宫|殿|朝堂/.test(ctx.story)) scene.push('宫殿厅堂')
  if (/市集|店铺|街市/.test(ctx.story)) scene.push('店铺市集')
  return {
    scene: uniq(scene),
    composition: uniq([...(preset.picks.composition ?? []), '横版 16:9']),
    lightcolor: uniq(lightcolor),
    camera: preset.picks.camera ?? [],
  }
}

const fill = (template: string, ctx: StoryContext): string => {
  const vars: Record<string, string> = {
    '{subject}': ctx.subject,
    '{scene}': ctx.scene,
    '{detail}': ctx.detail,
    '{weather}': ctx.weather,
    '{mood}': ctx.mood,
    '{story}': ctx.story,
  }
  let text = template
  for (const [key, value] of Object.entries(vars)) text = text.split(key).join(value)
  return text
}

/** 用户在锁定区手工选过的资产不被生成结果覆盖 */
const mergeWithCurrent = (generated: ShotLock, current?: ShotLock): ShotLock => {
  if (!current) return generated
  const lock = { ...generated }
  if (current.stylePath.length) lock.stylePath = current.stylePath
  if (current.costumePath.length) lock.costumePath = current.costumePath
  if (current.characterNos.length) lock.characterNos = current.characterNos
  if (current.sceneNos.length) lock.sceneNos = current.sceneNos
  if (current.compositionNos.length) lock.compositionNos = current.compositionNos
  if (current.lightNos.length) lock.lightNos = current.lightNos
  if (current.cameraNos.length) lock.cameraNos = current.cameraNos
  if (current.special.trim()) lock.special = current.special
  if (current.referenceImages.trim()) lock.referenceImages = current.referenceImages
  return lock
}

/** 一句话 → 完整锁定区 + 逐镜提示词；纯规则，不调用任何模型 */
export const generateShotTable = (input: GenerateShotInput, current?: ShotLock): GenerateShotResult => {
  const story = input.story.trim()
  const ctx = parseStory(story, input.subject)
  const preset = findPreset(input.presetId ?? '') ?? recommendPreset(story)
  const costume = matchCostume(ctx)
  const style = matchStyle(story)
  const picks = contextualPicks(ctx, preset)

  const costumeLabel = costume ? `${costume.era}·${costume.gender}·${costume.scene}${costume.season ? `·${costume.season}` : ''}` : ''
  const generated: ShotLock = {
    ...emptyLock(),
    project: story.length > 28 ? `${story.slice(0, 28)}…` : story,
    characterAnchor: ctx.isAnimal
      ? `${/^[一二三四五六七八九十\d]+[只头匹条群个]/.test(ctx.subject) ? ctx.subject : `同一只${ctx.subject}`}（真实动物，不拟人化、不穿衣物），毛色、体态与体型在所有镜头中完全一致，不换形态、不出现第二只同类`
      : `同一位${ctx.subject}${costumeLabel ? `，身着${costumeLabel}服饰` : ''}，面容、发型、服装、配饰在所有镜头中完全一致，不换脸、不换装、不改变年龄`,
    costumePath: costume ? [costume.era, costume.gender, costume.id] : [],
    stylePath: style ? [style.category, style.id] : [],
    sceneNos: libraryPaths('scene', picks.scene ?? []),
    compositionNos: libraryPaths('composition', picks.composition ?? []),
    lightNos: libraryPaths('lightcolor', picks.lightcolor ?? []),
    cameraNos: libraryPaths('camera', picks.camera ?? []),
    special: `全片统一：${ctx.time}、${ctx.weather}，16:9 横版，主体全身入画，不出现现代元素、文字与水印`,
  }

  const shots: ShotRow[] = preset.steps.map((step, index) => ({
    id: shotId(index),
    name: step.name,
    seconds: step.seconds,
    actionPrompt: fill(step.action, ctx),
    camera: step.camera,
    transition: step.transition,
  }))

  const matched = [
    `桥段：${preset.name}（${preset.steps.length} 镜）`,
    costume ? `服饰：${costumeLabel}` : ctx.isAnimal ? '服饰：动物题材，不套朝代服饰' : '服饰：未匹配到朝代服饰',
    style ? `风格：${style.styleName}` : '风格：通用写实',
    `锁定素材：${generated.sceneNos.length + generated.compositionNos.length + generated.lightNos.length + generated.cameraNos.length} 项`,
  ]

  return { lock: mergeWithCurrent(generated, current), shots, preset, matched }
}
