import ShotTake, { type TakeStatus } from '../models/ShotTake.js'
import VideoShot from '../models/VideoShot.js'
import { assertShotOwner } from './projectAccess.js'
import { AppError } from '../../../middleware/errorHandler.js'

/** Take 状态流转骨架：P2 只做创建/查询/取消/选定的状态管理，真实生成适配留 P7 */

export interface TakeInput {
  provider?: string
  modelKey?: string
  params?: Record<string, unknown> | null
  promptSnapshot?: Record<string, unknown> | null
}

export async function createTake(shotId: number, input: TakeInput = {}, ownerId?: number) {
  const shot = ownerId === undefined ? await VideoShot.findOne({ where: { id: shotId } }) : await assertShotOwner(shotId, ownerId)
  if (!shot) throw new AppError(404, '镜头不存在')
  const existing = await ShotTake.findAll({ where: { shotId }, attributes: ['takeNo'], raw: true })
  const takeNo = (existing as any[]).reduce((max, row) => Math.max(max, Number(row.takeNo) || 0), 0) + 1
  const row = await ShotTake.create({
    shotId,
    takeNo,
    provider: input.provider ?? 'local',
    modelKey: input.modelKey ?? 'manual',
    params: input.params ?? null,
    promptSnapshot: input.promptSnapshot ?? null,
    status: 'queued',
    costMicros: 0,
  } as any)
  return row.toJSON()
}

/** 读取单条生成记录：按记录所属镜头反查项目，非所有者 403（复审 P2-2） */
export async function getTake(id: number, ownerId?: number) {
  const row = await ShotTake.findOne({ where: { id } })
  if (!row) throw new AppError(404, '生成记录不存在')
  if (ownerId !== undefined) await assertShotOwner(Number((row as any).shotId), ownerId)
  return row.toJSON()
}

export async function listTakes(shotId: number, ownerId?: number) {
  if (ownerId !== undefined) await assertShotOwner(shotId, ownerId)
  return ShotTake.findAll({ where: { shotId }, order: [['takeNo', 'DESC']] })
}

const TRANSITIONS: Record<string, TakeStatus[]> = {
  cancel: ['queued', 'running'],
  select: ['succeeded'],
}

export async function transition(id: number, action: 'cancel' | 'select', ownerId?: number) {
  const row = await ShotTake.findOne({ where: { id } })
  if (!row) throw new AppError(404, '生成记录不存在')
  if (ownerId !== undefined) await assertShotOwner(Number((row as any).shotId), ownerId)
  const status = (row as any).status as TakeStatus
  if (!TRANSITIONS[action].includes(status)) {
    throw new AppError(409, `${action === 'cancel' ? '取消' : '选定'}失败：当前状态为 ${status}`)
  }
  if (action === 'cancel') {
    await row.update({ status: 'canceled', finishedAt: new Date() } as any)
    return row.toJSON()
  }

  const shotId = Number((row as any).shotId)
  const shot = await VideoShot.findOne({ where: { id: shotId } })
  if (!shot) throw new AppError(404, '镜头不存在')
  await row.update({ status: 'succeeded' } as any)
  await shot.update({ selectedTakeId: id } as any)
  const others = await ShotTake.findAll({ where: { shotId } })
  for (const other of others) {
    if (Number((other as any).id) === Number(id)) continue
    await other.update({ status: 'skipped' } as any)
  }
  return row.toJSON()
}
