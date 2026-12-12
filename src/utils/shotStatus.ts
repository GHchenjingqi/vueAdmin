/**
 * 镜头状态：与 server/modules/project/models/VideoShot.ts 的 ShotStatus 一一对应。
 * 前端不再出现 compiled / generated / locked 这些历史值，旧草稿读取时统一映射。
 */
export type ShotStatus = 'draft' | 'ready' | 'queued' | 'generating' | 'done' | 'failed'

/** 数组顺序即工作流顺序，列表、筛选、图例都按此排列 */
export const SHOT_STATUSES: readonly ShotStatus[] = ['draft', 'ready', 'queued', 'generating', 'done', 'failed']

/** 与 el-tag 的 type 对齐：告知态、进行态、终态各用一种色调 */
export type ShotStatusTone = 'info' | 'primary' | 'warning' | 'success' | 'danger'

export const SHOT_STATUS_TONE: Record<ShotStatus, ShotStatusTone> = {
  draft: 'info',
  ready: 'primary',
  queued: 'warning',
  generating: 'warning',
  done: 'success',
  failed: 'danger',
}

/** 状态文案的 i18n key，组件不写死字符串 */
export const SHOT_STATUS_I18N: Record<ShotStatus, string> = {
  draft: 'portal.shotStatusDraft',
  ready: 'portal.shotStatusReady',
  queued: 'portal.shotStatusQueued',
  generating: 'portal.shotStatusGenerating',
  done: 'portal.shotStatusDone',
  failed: 'portal.shotStatusFailed',
}

/** 历史值映射：compiled 是「已编译待生成」→ ready；generated → done；locked 是本地旧标记 → ready */
const LEGACY_STATUS: Record<string, ShotStatus> = {
  compiled: 'ready',
  generated: 'done',
  locked: 'ready',
}

export const isShotStatus = (value: unknown): value is ShotStatus => typeof value === 'string' && (SHOT_STATUSES as readonly string[]).includes(value)

/** 脏数据与未知值一律归 draft，避免远程返回新枚举时渲染空标签 */
export const normalizeShotStatus = (value: unknown): ShotStatus => {
  if (isShotStatus(value)) return value
  if (typeof value === 'string') return LEGACY_STATUS[value] ?? 'draft'
  return 'draft'
}
