/**
 * 资产域路由（挂载于 /api/v1/assets）
 * 读接口公开（已登录时识别 owner），写接口强制登录；不使用 adminGuard。
 * 图片上传复用框架上传控制器，绕开默认配额为 0 时不可用的问题。
 */
import { Router } from 'express'
import { optionalAuth, requirePortalUser } from '../../prompt/middleware/portalAuth.js'
import * as uploadController from '../../../controllers/uploadController.js'
import * as assetController from '../controllers/assetController.js'

const router = Router()

router.use(optionalAuth)

// ==================== 公开读 ====================
router.get('/', assetController.list)
router.get('/:id', assetController.detail)

// ==================== 以下需登录 ====================
router.use(requirePortalUser)

// 效果图上传：与后台共用校验与存储目录
router.post('/upload-image', uploadController.uploadFile)

router.post('/', assetController.create)
router.patch('/:id', assetController.update)
router.delete('/:id', assetController.remove)
router.post('/:id/images', assetController.addImages)
router.put('/:id/images/order', assetController.reorderImages)
router.delete('/:id/images/:imageId', assetController.deleteImage)
router.post('/:id/publish', assetController.publish)
router.get('/:id/versions', assetController.versions)

export default router
