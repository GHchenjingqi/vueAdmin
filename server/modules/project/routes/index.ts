/**
 * 项目域路由（挂载于 /api/v1 根级，路径对齐 P0 契约）
 * /projects  /shots  /takes
 * 读接口公开，写接口需门户登录；不使用 adminGuard。
 */
import { Router } from 'express'
import { optionalAuth, requirePortalUser } from '../../prompt/middleware/portalAuth.js'
import * as projectController from '../controllers/projectController.js'
import * as compileController from '../controllers/compileController.js'
import * as takeController from '../controllers/takeController.js'

// ==================== /projects ====================
export const projectRoutes = Router()
projectRoutes.use(optionalAuth)

// 静态路径必须在 /:id 之前，否则会被当作 id
projectRoutes.post('/import-lock', requirePortalUser, projectController.importLock)

projectRoutes.get('/', projectController.list)
projectRoutes.get('/:id', projectController.detail)

projectRoutes.use(requirePortalUser)
projectRoutes.post('/', projectController.create)
projectRoutes.patch('/:id', projectController.update)
projectRoutes.put('/:id/save', projectController.saveFull)
projectRoutes.delete('/:id', projectController.remove)
projectRoutes.post('/:id/assets', projectController.bindAsset)
projectRoutes.delete('/:id/assets/:assetId', projectController.unbindAsset)
projectRoutes.post('/:id/shots', projectController.addShot)
projectRoutes.post('/:id/shots/reorder', projectController.reorderShots)
projectRoutes.post('/:id/compile', compileController.compileProject)

// ==================== /shots ====================
export const shotRoutes = Router()
shotRoutes.use(optionalAuth)

shotRoutes.use(requirePortalUser)
shotRoutes.patch('/:id', projectController.updateShot)
shotRoutes.delete('/:id', projectController.deleteShot)
shotRoutes.post('/:id/compile', compileController.compileShot)
shotRoutes.post('/:id/takes', takeController.create)
shotRoutes.get('/:id/takes', takeController.list)
shotRoutes.post('/:id/takes/:takeId/select', takeController.select)

// ==================== /takes ====================
export const takeRoutes = Router()
takeRoutes.use(optionalAuth)

takeRoutes.get('/:id', takeController.detail)
takeRoutes.use(requirePortalUser)
takeRoutes.post('/:id/cancel', takeController.cancel)
