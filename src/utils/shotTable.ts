import { composePrompt, type ComposerInput, type ComposerResult } from '@/utils/promptComposer'
import { lexicons } from '@/data/lexiconAccess'
import { normalizeShotStatus, type ShotStatus } from '@/utils/shotStatus'
import { assetRoleLabel } from '@/utils/assetRole'
import type { ResolvedAsset } from '@/utils/assetCompile'

/** 镜头表中的一行：一个可独立生成、可独立重抽的片段 */
export interface ShotRow {
  id: string
  name: string
  seconds: number
  actionPrompt: string
  camera: string
  transition: string
  /** 台词 / 旁白，P4 项目工作台新增；旧草稿没有该字段时按空处理 */
  dialogue?: string
  /** 单镜追加的负向词，与基底负向词叠加 */
  negativePrompt?: string
  /** 镜头状态，与后端 ENUM 一致；本地新建为 draft，旧草稿缺省也按 draft */
  status?: ShotStatus
}

/**
 * 资产锁定区：整条视频只选一次，所有镜头共同引用。
 * 级联字段保存完整路径数组，叶子 value 即对应资产库的条目 id。
 */
export interface ShotLock {
  project: string
  characterAnchor: string
  stylePath: string[]
  costumePath: string[]
  characterNos: string[][]
  sceneNos: string[][]
  compositionNos: string[][]
  lightNos: string[][]
  cameraNos: string[][]
  special: string
  referenceImages: string
}

export interface CompiledShot extends ShotRow {
  start: string
  end: string
  /** 可直接粘贴到图生视频工具的完整提示词 */
  text: string
}

export interface ShotExport {
  project: string
  locked: ShotLock
  base: ComposerResult
  shots: (Omit<CompiledShot, 'text'> & { prompt: string })[]
}

/** 草稿 / 外部数据可能缺字段或类型异常，统一转成字符串，避免渲染时抛错白屏 */
const asText = (value: unknown): string => (typeof value === 'string' ? value : value === null || value === undefined ? '' : String(value))

const asPath = (value: unknown): string[] => (Array.isArray(value) ? value.map(asText).filter(Boolean) : [])

const asPaths = (value: unknown): string[][] =>
  Array.isArray(value)
    ? value
        .filter(Array.isArray)
        .map((path) => (path as unknown[]).map(asText))
        .filter((path) => path.length > 0)
    : []

const leaf = (paths: string[][]): string[] => paths.map((path) => String(path[path.length - 1] ?? '')).filter(Boolean)

/** 时长统一为正整数 1–30 秒，保证时间码与统计一致 */
const normalizeSeconds = (value: unknown): number => {
  const parsed = Math.round(Number(value))
  return Number.isFinite(parsed) ? Math.min(30, Math.max(1, parsed)) : 4
}

const timeCode = (totalSeconds: number): string => {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export const shotId = (index: number): string => `S${String(index + 1).padStart(2, '0')}`

export const lockIds = (lock: ShotLock): ComposerInput => ({
  subject: asText(lock.characterAnchor).trim(),
  styleId: asPath(lock.stylePath).length === 2 ? asPath(lock.stylePath)[1] : '',
  costumeKey: asPath(lock.costumePath).length === 3 ? asPath(lock.costumePath)[2] : '',
  characterNos: leaf(asPaths(lock.characterNos)),
  sceneNos: leaf(asPaths(lock.sceneNos)),
  compositionNos: leaf(asPaths(lock.compositionNos)),
  lightNos: leaf(asPaths(lock.lightNos)),
  cameraNos: leaf(asPaths(lock.cameraNos)),
  special: asText(lock.special).trim(),
})

/** 锁定区编译出的基底词：所有镜头共用，不随镜头改写 */
export const buildBase = (lock: ShotLock): ComposerResult => composePrompt(lockIds(lock))

const entryLabel = (libId: string, ids: string[]): string => {
  const lib = lexicons()?.library.promptLibraryData.libraries.find((item) => item.id === libId)
  if (!lib) return ''
  return ids
    .map((id) => lib.entries.find((entry) => String(entry.no) === id)?.item)
    .filter(Boolean)
    .join('、')
}

/** 已锁定的人类可读摘要，用于页面上的「引用」提示条 */
export const lockSummary = (lock: ShotLock, assets: ResolvedAsset[] = []): string[] => {
  const ids = lockIds(lock)
  const parts: string[] = []
  const costume = lexicons()?.costumes.costumeData.prompts.find((item) => item.id === ids.costumeKey)
  if (costume) {
    parts.push(`costumeKey: ${costume.id}（${costume.era} · ${costume.gender} · ${costume.scene}${costume.season ? `·${costume.season}` : ''}）`)
  }
  const style = lexicons()?.styles.styleData.styles.find((item) => item.id === ids.styleId)
  if (style) parts.push(`styleId: ${style.id}（${style.styleName}）`)
  const groups: [string, string, string[][]][] = [
    ['characters', '人物', asPaths(lock.characterNos)],
    ['scene', '场景', asPaths(lock.sceneNos)],
    ['composition', '构图', asPaths(lock.compositionNos)],
    ['lightcolor', '光影', asPaths(lock.lightNos)],
    ['camera', '运镜', asPaths(lock.cameraNos)],
  ]
  for (const [libId, name, paths] of groups) {
    const label = entryLabel(libId, leaf(paths))
    if (label) parts.push(`${name}: ${label}`)
  }
  if (assets.length) parts.push(`资产: ${assets.map((asset) => `${asset.code}（${assetRoleLabel(asset.role)}）`).join('、')}`)
  return parts
}

const refLines = (lock: ShotLock): string[] =>
  asText(lock.referenceImages)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

/** 绑定资产的锚定词行：按 ID 锁定，前端编译与服务端 compilerV2 语义一致 */
const assetAnchorLines = (assets: ResolvedAsset[]): string[] =>
  assets.map((asset) => {
    const anchor = asset.anchorText.trim()
    const name = asset.name.trim() || asset.code
    const weight = asset.weight && asset.weight !== 1 ? `（权重 ${asset.weight}）` : ''
    return `  ${asset.code} · ${assetRoleLabel(asset.role)} · ${name}${anchor ? `：${anchor}` : ''}${weight}`
  })

/** 把锁定区 + 每一行镜头编译成结构化镜头包 */
export const compileShots = (lock: ShotLock, rows: ShotRow[], assets: ResolvedAsset[] = []): CompiledShot[] => {
  const ids = lockIds(lock)
  const base = buildBase(lock)
  const costume = lexicons()?.costumes.costumeData.prompts.find((item) => item.id === ids.costumeKey)
  const style = lexicons()?.styles.styleData.styles.find((item) => item.id === ids.styleId)
  const refs = refLines(lock)
  const assetLines = lockSummary(lock)
  const boundLines = assetAnchorLines(assets)
  const boundNegative = assets
    .map((asset) => asset.negativeText.trim())
    .filter(Boolean)
    .join('，')
  const boundRefs = assets.map((asset) => asset.coverUrl.trim()).filter(Boolean)
  let cursor = 0

  return rows.map((row, index) => {
    const seconds = normalizeSeconds(row.seconds)
    const start = timeCode(cursor)
    cursor += seconds
    const end = timeCode(cursor)
    const lines: string[] = [
      `[${asText(row.id) || shotId(index)} | ${start}-${end}] ${asText(row.name).trim() || `镜头 ${index + 1}`}`,
      `项目：${asText(lock.project).trim() || '未命名项目'}`,
      `角色锚定：${asText(lock.characterAnchor).trim() || '未设置（建议补充，否则跨镜头容易换脸）'}`,
      '',
      '── 锁定区（以下所有镜头完全一致，不可改写）──',
      ...assetLines.map((line) => `  ${line}`),
      `  服装：${costume ? `${costume.era} · ${costume.gender} · ${costume.scene}${costume.season ? `·${costume.season}` : ''}` : '未锁定'}`,
      `  风格：${style ? style.styleName : '通用写实'}`,
      `  基底正向词（中文）：${base.zh}`,
      `  基底正向词（English）：${base.en}`,
      `  基底负向词：${base.negativeZh}`,
      ...(boundNegative ? [`  资产负向词：${boundNegative}`] : []),
      ...(boundLines.length ? ['', '── 引用资产（按资产 ID 锁定，逐镜一致）──', ...boundLines] : []),
      '',
      '── 本镜头 ──',
      `动作：${asText(row.actionPrompt).trim() || '未填写'}`,
      `镜头：${asText(row.camera).trim() || '未填写'}`,
      `衔接：${asText(row.transition).trim() || '无'}`,
      ...(asText(row.dialogue).trim() ? [`台词：${asText(row.dialogue).trim()}`] : []),
      ...(asText(row.negativePrompt).trim() ? [`负向词：${asText(row.negativePrompt).trim()}`] : []),
      `参考图：${[...boundRefs, ...refs].join(' / ') || '角色三视图、服饰效果图、骨架图（请自行补充链接）'}`,
    ]
    return { ...row, id: asText(row.id) || shotId(index), seconds, start, end, text: lines.join('\n') }
  })
}

export const buildExport = (lock: ShotLock, rows: ShotRow[], assets: ResolvedAsset[] = []): ShotExport => {
  const shots = compileShots(lock, rows, assets)
  return {
    project: lock.project,
    locked: lock,
    base: buildBase(lock),
    shots: shots.map(({ text, ...rest }) => ({ ...rest, prompt: text })),
  }
}

const csvCell = (value: string | number): string => {
  let text = String(value)
  // Excel / WPS 会把以这些字符开头的 CSV 单元格当公式执行，前置单引号阻断
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export const shotsToCsv = (data: ShotExport): string => {
  const head = ['镜号', '开始', '结束', '时长(秒)', '镜头名', '动作', '镜头', '衔接', '完整提示词']
  const rows = data.shots.map((shot) =>
    [shot.id, shot.start, shot.end, shot.seconds, shot.name, shot.actionPrompt, shot.camera, shot.transition, shot.prompt].map(csvCell).join(','),
  )
  return '\uFEFF' + [head.map(csvCell).join(','), ...rows].join('\r\n')
}

/** 从素材库反查级联路径，避免示例数据与实际维度名对不上 */
const libraryPath = (libId: string, no: number): string[] => {
  const lib = lexicons()?.library.promptLibraryData.libraries.find((item) => item.id === libId)
  const entry = lib?.entries.find((item) => item.no === no)
  return entry ? [entry.dimension, String(entry.no)] : []
}

/** 空白锁定区：首次打开、草稿损坏或用户清空后的初始状态 */
export const emptyLock = (): ShotLock => ({
  project: '',
  characterAnchor: '',
  stylePath: [],
  costumePath: [],
  characterNos: [],
  sceneNos: [],
  compositionNos: [],
  lightNos: [],
  cameraNos: [],
  special: '',
  referenceImages: '',
})

export const emptyShot = (index: number): ShotRow => ({
  id: shotId(index),
  name: '',
  seconds: 4,
  actionPrompt: '',
  camera: '',
  transition: '',
  dialogue: '',
  negativePrompt: '',
  status: 'draft',
})

/** 归一化草稿中的镜头行：字段缺失、类型异常、非法时长一并修正 */
const normalizeShotRows = (rows: unknown[]): ShotRow[] =>
  rows.map((raw, index) => {
    const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    return {
      id: shotId(index),
      name: asText(row.name),
      seconds: normalizeSeconds(row.seconds ?? 4),
      actionPrompt: asText(row.actionPrompt),
      camera: asText(row.camera),
      transition: asText(row.transition),
      dialogue: asText(row.dialogue),
      negativePrompt: asText(row.negativePrompt),
      status: normalizeShotStatus(row.status),
    }
  })

/** 解析草稿：结构不合法返回 null，避免脏数据让页面白屏 */
export const normalizeShotDraft = (raw: unknown): { lock: ShotLock; shots: ShotRow[] } | null => {
  if (!raw || typeof raw !== 'object') return null
  const draft = raw as Record<string, unknown>
  if (!Array.isArray(draft.shots)) return null
  const source = (draft.lock && typeof draft.lock === 'object' ? draft.lock : {}) as Record<string, unknown>
  // 缺字段时回退到空白，避免坏草稿又变回「默认填入示例提示词」
  const fallback = emptyLock()
  const lock: ShotLock = {
    project: asText(source.project ?? fallback.project),
    characterAnchor: asText(source.characterAnchor ?? fallback.characterAnchor),
    stylePath: asPath(source.stylePath ?? fallback.stylePath),
    costumePath: asPath(source.costumePath ?? fallback.costumePath),
    characterNos: asPaths(source.characterNos ?? fallback.characterNos),
    sceneNos: asPaths(source.sceneNos ?? fallback.sceneNos),
    compositionNos: asPaths(source.compositionNos ?? fallback.compositionNos),
    lightNos: asPaths(source.lightNos ?? fallback.lightNos),
    cameraNos: asPaths(source.cameraNos ?? fallback.cameraNos),
    special: asText(source.special ?? fallback.special),
    referenceImages: asText(source.referenceImages ?? fallback.referenceImages),
  }
  return { lock, shots: normalizeShotRows(draft.shots) }
}

export const sampleLock = (): ShotLock => {
  const costume = lexicons()?.costumes.costumeData.prompts.find((item) => item.id === 'tang-f-c')
  const style = lexicons()?.styles.styleData.styles.find((item) => item.id === 'D003')
  return {
    project: '隋唐女子春日游园',
    characterAnchor: '同一位白衣女子，齐胸襦裙，双环髻，面容与服装在所有镜头中保持一致',
    costumePath: costume ? [costume.era, costume.gender, costume.id] : [],
    stylePath: style ? [style.category, style.id] : [],
    characterNos: [],
    sceneNos: [libraryPath('scene', 61)].filter((path) => path.length) as string[][],
    compositionNos: [libraryPath('composition', 3)].filter((path) => path.length) as string[][],
    lightNos: [libraryPath('lightcolor', 1)].filter((path) => path.length) as string[][],
    cameraNos: [libraryPath('camera', 1)].filter((path) => path.length) as string[][],
    special: '全身入画，不要现代元素',
    referenceImages: '',
  }
}

export const sampleShots = (): ShotRow[] => [
  {
    id: 'S01',
    name: '走入园中',
    seconds: 4,
    actionPrompt: '自画面左侧缓步走入庭院，重心平稳，双手自然垂落，衣摆轻微摆动',
    camera: '全身中景，正面平视，缓慢推近',
    transition: '末帧保留抬手预备姿态，供 S02 接续',
  },
  {
    id: 'S02',
    name: '抬手接落花',
    seconds: 4,
    actionPrompt: '重心移至左脚，右臂缓慢抬起接住飘落的花瓣，脊柱由微屈到展开，配合缓慢吸气',
    camera: '半身特写，侧逆光，机位固定',
    transition: '末帧右臂停在半空，供 S03 转身动作接续',
  },
  {
    id: 'S03',
    name: '转身走远',
    seconds: 5,
    actionPrompt: '以左脚为轴转身，重心前移，沿石径向画面深处缓步走远，衣摆随身形摆动',
    camera: '全景，背面平视，镜头缓慢拉远',
    transition: '收势，画面淡出',
  },
]
