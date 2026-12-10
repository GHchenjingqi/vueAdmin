/**
 * 词条域路由（挂载于 /api/v1 根级，路径对齐 P0 契约）
 * GET /lexicons                 词条库列表
 * GET /lexicons/:key/entries    单库词条（按库懒加载）
 * GET /costumes                 服饰词条（era/gender/scene/season 筛选）
 * GET /styles                   风格词条
 * 全部为公开读接口；写操作由 P6 迁移/seeder 完成，不开放在线编辑。
 */
import { Router } from 'express'
import * as lexiconController from '../controllers/lexiconController.js'

const router = Router()

router.get('/lexicons', lexiconController.listLexicons)
router.get('/lexicons/:key/entries', lexiconController.listEntries)
router.get('/costumes', lexiconController.listCostumes)
router.get('/styles', lexiconController.listStyles)

export default router
