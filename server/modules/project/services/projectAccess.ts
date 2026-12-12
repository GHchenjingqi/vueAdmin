import VideoShot from '../models/VideoShot.js'
import VideoProject from '../models/VideoProject.js'
import { AppError } from '../../../middleware/errorHandler.js'

/**
 * 镜头鉴权：镜头本身不带 ownerId，要投影到项目再比所有者。
 * 生成记录（B-5）与单镜编译（P2-2）共用同一份判定，避免两处口径漂移。
 */
export async function assertShotOwner(shotId: number, ownerId: number) {
  const shot = await VideoShot.findOne({ where: { id: shotId } })
  if (!shot) throw new AppError(404, '镜头不存在')
  const project = await VideoProject.findOne({ where: { id: (shot as any).projectId, isDeleted: 0 } })
  if (!project || (project as any).ownerId !== ownerId) throw new AppError(403, '只有项目创建者可以操作该镜头')
  return shot
}
