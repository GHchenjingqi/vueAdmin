import * as assetService from '../services/assetService.js'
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

export const list = wrap((req) => assetService.listAssets(req.query))

export const detail = wrap((req) => {
  const version = req.query?.version === undefined || req.query?.version === '' ? undefined : Number(req.query.version)
  if (version !== undefined && !Number.isFinite(version)) throw new AppError(400, 'version 必须是数字')
  return assetService.getAssetDetail(Number(req.params.id), version)
})

export const create = wrap(async (req) => {
  const result = await assetService.createAsset(req.body, portalUserId(req), req.body.profile)
  return { ...result }
})

export const update = wrap((req) => assetService.updateAsset(Number(req.params.id), req.body, portalUserId(req)))

export const remove = wrap(async (req) => {
  await assetService.deleteAsset(Number(req.params.id), portalUserId(req))
  return { message: '删除成功' }
})

/**
 * 追加图片：multipart 上传由 uploadController 完成落盘，这里接收已落盘的 URL 列表。
 * 前端先 POST /portal/upload-image 拿到 urls，再带 urls 调本接口入库。
 * 若 body.images 缺失但有 req.files（兼容直接 multipart），从 file 映射 URL。
 */
export const addImages = wrap(async (req) => {
  const ownerId = portalUserId(req)
  let images = req.body?.images
  if (!images && Array.isArray(req.files) && req.files.length) {
    images = req.files.map((f: Express.Multer.File) => ({
      url: '/uploads/' + f.path.replace(/\\/g, '/').split('uploads/').pop(),
      filePath: f.filename,
      role: req.body?.role ?? 'other',
      source: 'upload',
    }))
  }
  if (!Array.isArray(images) || images.length === 0) {
    throw new AppError(400, '缺少图片，请先上传文件或提供 images 列表')
  }
  return assetService.addImages(Number(req.params.id), images, ownerId)
})

export const deleteImage = wrap(async (req) => {
  await assetService.deleteImage(Number(req.params.id), Number(req.params.imageId), portalUserId(req))
  return { message: '删除成功' }
})

/** 草稿图片排序 / 设主图：一次性提交 { items: [{ id, sort, isPrimary }] }，图片 id 不变 */
export const reorderImages = wrap((req) => assetService.reorderImages(Number(req.params.id), req.body?.items ?? [], portalUserId(req)))

export const publish = wrap((req) => assetService.publishAsset(Number(req.params.id), portalUserId(req), req.body?.changeNote))

export const versions = wrap((req) => assetService.listVersions(Number(req.params.id)))
