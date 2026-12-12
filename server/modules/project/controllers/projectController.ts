import * as projectService from '../services/projectService.js'
import { portalUserId } from '../../prompt/middleware/portalAuth.js'
import { AppError } from '../../../middleware/errorHandler.js'

function wrap(fn: (req: any, res: any) => Promise<any>) {
  return async (req: any, res: any, next: any) => {
    try {
      const result = await fn(req, res)
      if (result !== undefined) res.json({ code: 0, data: result })
    } catch (err) {
      next(err)
    }
  }
}

const withParam = (withRaw: string[]): string[] =>
  String(withRaw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

// ==================== 项目 ====================

export const list = wrap((req) => projectService.listProjects(req.query))

export const detail = wrap((req) => {
  const withRelated = withParam(req.query.with)
  return projectService.getProject(Number(req.params.id), withRelated)
})

export const create = wrap((req) => projectService.createProject(req.body, portalUserId(req)))

export const update = wrap((req) => projectService.updateProject(Number(req.params.id), { ...req.body, version: req.body.version }, portalUserId(req)))

/** 整项目保存：项目、绑定、镜头、排序单事务提交 */
export const saveFull = wrap((req) => projectService.saveProjectFull(Number(req.params.id), req.body, portalUserId(req)))

export const remove = wrap(async (req) => {
  await projectService.deleteProject(Number(req.params.id), portalUserId(req))
  return { message: '删除成功' }
})

export const bindAsset = wrap((req) => projectService.bindAsset(Number(req.params.id), req.body, portalUserId(req)))

export const unbindAsset = wrap(async (req) => {
  await projectService.unbindAsset(Number(req.params.id), Number(req.params.assetId), portalUserId(req))
  return { message: '解绑成功' }
})

export const addShot = wrap((req) => projectService.addShot(Number(req.params.id), req.body, portalUserId(req)))

export const reorderShots = wrap((req) => projectService.reorderShots(Number(req.params.id), req.body.items ?? req.body, portalUserId(req)))

export const importLock = wrap((req) => {
  const title = (req.body?.title ?? '').trim()
  if (!title) throw new AppError(400, '导入项目需要填写标题')
  return projectService.importLock(req.body?.draft ?? req.body?.lock, title, portalUserId(req))
})

// ==================== 镜头 ====================

export const updateShot = wrap((req) => projectService.updateShot(Number(req.params.id), { ...req.body, version: req.body.version }, portalUserId(req)))

export const deleteShot = wrap(async (req) => {
  await projectService.deleteShot(Number(req.params.id), portalUserId(req))
  return { message: '删除成功' }
})
