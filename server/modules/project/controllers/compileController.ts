import * as compileService from '../services/compileService.js'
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

export const compileProject = wrap((req) => compileService.compileProject(Number(req.params.id), portalUserId(req)))

export const compileShot = wrap((req) => compileService.compileOne(Number(req.params.id), req.body?.modelKey ?? 'default', portalUserId(req)))
