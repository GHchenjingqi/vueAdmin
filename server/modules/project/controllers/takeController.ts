import * as takeService from '../services/takeService.js'
import { portalUserId } from '../../prompt/middleware/portalAuth.js'

function wrap(fn: (req: any) => Promise<any>) {
  return async (req: any, res: any, next: any) => {
    try {
      const result = await fn(req)
      res.json({ code: 0, data: result })
    } catch (err) {
      next(err)
    }
  }
}

// 写操作都带 portalUserId：生成记录只能由项目所有者操作（复审 B-5）
export const create = wrap((req) => takeService.createTake(Number(req.params.id), req.body, portalUserId(req)))

export const detail = wrap((req) => takeService.getTake(Number(req.params.id), portalUserId(req)))

export const list = wrap((req) => takeService.listTakes(Number(req.params.id), portalUserId(req)))

export const cancel = wrap((req) => takeService.transition(Number(req.params.id), 'cancel', portalUserId(req)))

export const select = wrap((req) => takeService.transition(Number(req.params.takeId), 'select', portalUserId(req)))
