import * as takeService from '../services/takeService.js'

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

export const create = wrap((req) => takeService.createTake(Number(req.params.id), req.body))

export const detail = wrap((req) => takeService.getTake(Number(req.params.id)))

export const list = wrap((req) => takeService.listTakes(Number(req.params.id)))

export const cancel = wrap((req) => takeService.transition(Number(req.params.id), 'cancel'))

export const select = wrap((req) => takeService.transition(Number(req.params.takeId), 'select'))
