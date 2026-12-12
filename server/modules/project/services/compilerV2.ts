/**
 * Compiler v2 纯函数核心（计划 5.3）
 * 输入已解析好的资产/词条，输出 CompiledShot 契约。不依赖数据库，便于独立测试。
 * 拼接顺序：质量基底 → 角色一致性 → 资产锚定 → 风格 → 服饰 → 场景 → 构图 → 光影 → 运镜 → 本镜动作 → 特殊要求
 * 关键约束：中文主体/特殊要求只进中文基底，英文基底保持纯英文（避免污染图生视频工具的英文提示词）。
 */
import { ANCIENT_NEGATIVE_EN, ANCIENT_NEGATIVE_ZH, GENERIC_NEGATIVE_EN, GENERIC_NEGATIVE_ZH, hasModernHint } from '../../../shared/promptNegatives.js'

export const COMPILER_VERSION = 'v2'

export interface ResolvedAsset {
  assetId: number
  code: string
  type: 'character' | 'costume' | 'scene' | 'prop' | 'pose'
  role: string
  anchorText?: string | null
  negativeText?: string | null
  lexiconKey?: string | null
  weight: number
  images: Array<{ id: number; url: string; role: string; isPrimary?: number }>
}

export interface ResolvedLexicon {
  style?: { zh?: string; en?: string } | null
  costume?: { zh?: string; en?: string; negative?: string } | null
  scene?: string[]
  composition?: string[]
  light?: string[]
  camera?: string[]
}

export interface ShotDraft {
  id: number | string
  code: string
  name?: string | null
  durationSec: number
  actionPrompt?: string | null
  cameraMove?: string | null
  shotSize?: string | null
  cameraAngle?: string | null
  transition?: string | null
  dialogue?: string | null
  sfx?: string | null
  negativePrompt?: string | null
}

export interface ProjectLockSnapshot {
  title?: string
  synopsis?: string
  characterAnchor?: string
  aspectRatio?: string
  fps?: number
  special?: string
  version?: number
  [key: string]: unknown
}

export interface ModelProfileInput {
  modelKey: string
  /** {{prompt}} / {{negative}} 占位符方言模板 */
  promptTemplate?: string | null
  negativeTemplate?: string | null
  params?: Record<string, unknown> | null
}

export interface PromptTemplateInput {
  id: number
  positiveSlots?: string[] | null
  negativeSlots?: string[] | null
}

export interface CompileShotInput {
  projectLock: ProjectLockSnapshot
  shot: ShotDraft
  assets: ResolvedAsset[]
  lexicon: ResolvedLexicon
  template?: PromptTemplateInput | null
  modelProfile?: ModelProfileInput | null
  compilerVersion?: 'v2'
}

export interface CompiledReference {
  assetId: number
  assetCode: string
  role: string
  imageId: number
  url: string
  weight: number
}

export interface CompiledShot {
  promptZh: string
  promptEn: string
  negativeZh: string
  negativeEn: string
  params: Record<string, unknown>
  references: CompiledReference[]
  warnings: string[]
  trace: { assetCodes: string[]; lexiconKeys: string[]; templateId?: number; modelKey?: string }
  timecode: { start: string; end: string }
}

const QUALITY_ZH = '高清细腻，细节丰富，画面清晰，质感真实，光影自然，构图均衡，主体突出，层次分明'
const QUALITY_EN = 'detailed, high definition, clear image, realistic texture, natural lighting, balanced composition, prominent subject, layered frame'
// 基底负向词与前端编排器共用同一份常量（C-1），切服务端编译后保护不丢、不单边新增
const NEGATIVE_ZH = GENERIC_NEGATIVE_ZH.join('，')
const NEGATIVE_EN = GENERIC_NEGATIVE_EN.join(', ')

const isCjk = (text: string): boolean => /[\u4e00-\u9fff]/.test(text)

/** 纯英文片段才允许进入英文基底；含中文的可选片段记 warning 后跳过 */
function enPart(text: string | null | undefined, label: string, warnings: string[]): string {
  const value = (text ?? '').trim()
  if (!value) return ''
  if (isCjk(value)) {
    warnings.push(`${label} 含中文，未写入英文基底`)
    return ''
  }
  return value
}

export const timeCode = (totalSeconds: number): string => {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** 引用图排序：角色 → 服饰 → 场景 → 姿势 → 首尾帧，与计划 5.3 第 7 步一致 */
const ROLE_ORDER = ['character', 'costume', 'scene', 'pose_ref', 'prop', 'first_frame', 'last_frame', 'reference']

function buildReferences(assets: ResolvedAsset[]): CompiledReference[] {
  const refs: CompiledReference[] = []
  const sorted = [...assets].sort((a, b) => {
    const ai = ROLE_ORDER.indexOf(a.role)
    const bi = ROLE_ORDER.indexOf(b.role)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })
  for (const asset of sorted) {
    for (const img of asset.images) {
      refs.push({
        assetId: asset.assetId,
        assetCode: asset.code,
        role: asset.role,
        imageId: img.id,
        url: img.url,
        weight: Number(asset.weight) || 1,
      })
    }
  }
  return refs
}

function applyTemplate(text: string, modelProfile: ModelProfileInput | null | undefined): string {
  if (!modelProfile) return text
  const tpl = modelProfile.promptTemplate?.trim()
  if (!tpl || !tpl.includes('{{prompt}}')) return text
  return tpl.replaceAll('{{prompt}}', text)
}

function applyNegativeTemplate(text: string, modelProfile: ModelProfileInput | null | undefined): string {
  if (!modelProfile) return text
  const tpl = modelProfile.negativeTemplate?.trim()
  if (!tpl || !tpl.includes('{{negative}}')) return text
  return tpl.replaceAll('{{negative}}', text)
}

/**
 * 编译单镜。startSec 为前面镜头累计秒数，用于时间码。
 * 纯函数：相同输入恒返回相同输出（缓存由上层 compileService 负责）。
 */
export function compileShot(input: CompileShotInput, startSec = 0): CompiledShot {
  const { projectLock, shot, assets, lexicon, template, modelProfile } = input
  const warnings: string[] = []
  const seconds = Math.min(30, Math.max(1, Math.round(Number(shot.durationSec) || 4)))

  // 1) 角色一致性锚定（锁定区），中文主体只进中文基底
  const anchor = (projectLock.characterAnchor ?? '').trim()
  if (!anchor) warnings.push('未设置角色锚定，跨镜头可能换脸')

  // 2) 资产锚定词：中英分流
  const assetZh = assets.map((a) => (a.anchorText ?? '').trim()).filter(Boolean)
  const assetEn = assets.map((a) => enPart(a.anchorText, `资产 ${a.code} 锚定`, warnings)).filter(Boolean)

  // 3) 风格 / 服饰 / 场景 / 构图 / 光影 / 运镜
  const styleZh = (lexicon.style?.zh ?? '').trim()
  const styleEn = enPart(lexicon.style?.en, '风格词条', warnings)
  const costumeZh = (lexicon.costume?.zh ?? '').trim()
  const costumeEn = enPart(lexicon.costume?.en, '服饰词条', warnings)
  const sceneZh = (lexicon.scene ?? []).filter(Boolean)
  const compositionZh = (lexicon.composition ?? []).filter(Boolean)
  const lightZh = (lexicon.light ?? []).filter(Boolean)
  const cameraZh = (lexicon.camera ?? []).filter(Boolean)
  if (!styleZh && !styleEn) warnings.push('未锁定风格，使用通用画质基底')
  if (template) {
    // 槽位缺失告警：模板要求的正向槽位在当前词库里没有对应内容时不阻塞编译
    for (const slot of template.positiveSlots ?? []) {
      const present = slot === 'subject' ? !!anchor : slot === 'style' ? !!styleZh || !!styleEn : true
      if (!present) warnings.push(`模板槽位 ${slot} 缺失`)
    }
  }

  // 4) 本镜动作（中文为主，英文可选片段）
  const actionZh = (shot.actionPrompt ?? '').trim()
  if (!actionZh) warnings.push(`${shot.code} 未填写动作描述`)
  const cameraMoveZh = (shot.cameraMove ?? '').trim()
  const shotSizeZh = (shot.shotSize ?? '').trim()
  const angleZh = (shot.cameraAngle ?? '').trim()
  const special = (projectLock.special ?? '').trim()

  // 中文基底：质量 → 锚定 → 资产 → 风格 → 服饰 → 场景 → 构图 → 光影 → 运镜 → 本镜动作 → 特殊要求
  const zhParts = [
    QUALITY_ZH,
    anchor,
    ...assetZh,
    styleZh,
    costumeZh,
    ...sceneZh,
    ...compositionZh,
    ...lightZh,
    ...cameraZh,
    shotSizeZh,
    angleZh,
    cameraMoveZh,
    actionZh,
    special,
  ].filter(Boolean)
  const promptZh = applyTemplate(zhParts.join('，'), modelProfile)

  // 英文基底：只放纯英文片段；本镜动作/锚定/特殊要求含中文时不写入
  const enParts = [QUALITY_EN, ...assetEn, styleEn, costumeEn].filter(Boolean)
  const promptEn = applyTemplate(enParts.join(', '), modelProfile)

  // 5) 负向词：通用（与前端同源）→ 古风补充 → 服饰 → 资产 → 模板 → 本镜
  const assetNegZh = assets.map((a) => (a.negativeText ?? '').trim()).filter(Boolean)
  const costumeNeg = (lexicon.costume?.negative ?? '').trim()
  const templateNeg = (template?.negativeSlots ?? []).filter(Boolean)
  const shotNeg = (shot.negativePrompt ?? '').trim()
  // 古风补充与前端同规则：已选朝代服饰且锚定/特殊要求未出现现代词时追加
  const ancientText = [projectLock.characterAnchor ?? '', projectLock.special ?? ''].join(' ')
  const ancientNeg = costumeNeg && !hasModernHint(ancientText) ? ANCIENT_NEGATIVE_ZH : []
  const negativeZh = [NEGATIVE_ZH, ...ancientNeg, costumeNeg, ...assetNegZh, ...templateNeg, shotNeg].filter(Boolean).join('，')
  const negativeEn = applyNegativeTemplate([NEGATIVE_EN, ...(ancientNeg.length ? ANCIENT_NEGATIVE_EN : [])].join(', '), modelProfile)

  // 6) params：画幅/帧率/时长 + 模型参数
  const params: Record<string, unknown> = {
    aspectRatio: projectLock.aspectRatio ?? '16:9',
    fps: projectLock.fps ?? 24,
    durationSec: seconds,
    shotCode: shot.code,
  }
  if (modelProfile?.params) Object.assign(params, modelProfile.params)

  // 7) trace
  const trace: CompiledShot['trace'] = {
    assetCodes: assets.map((a) => a.code),
    lexiconKeys: assets.map((a) => a.lexiconKey).filter((k): k is string => !!k),
  }
  if (template) trace.templateId = template.id
  if (modelProfile) trace.modelKey = modelProfile.modelKey

  return {
    promptZh,
    promptEn,
    negativeZh,
    negativeEn,
    params,
    references: buildReferences(assets),
    warnings,
    trace,
    timecode: { start: timeCode(startSec), end: timeCode(startSec + seconds) },
  }
}

/** 全量编译：按镜头顺序累加时间码，返回每镜 CompiledShot */
export function compileProjectShots(shots: ShotDraft[], buildFor: (shot: ShotDraft) => Omit<CompileShotInput, 'shot' | 'compilerVersion'>): CompiledShot[] {
  let cursor = 0
  return shots.map((shot) => {
    const compiled = compileShot({ ...buildFor(shot), shot, compilerVersion: COMPILER_VERSION }, cursor)
    cursor += Math.min(30, Math.max(1, Math.round(Number(shot.durationSec) || 4)))
    return compiled
  })
}
