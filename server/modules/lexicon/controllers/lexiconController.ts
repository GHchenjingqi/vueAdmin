import * as lexiconService from '../services/lexiconService.js'

function wrap(fn: (req: any) => Promise<any>) {
  return async (req: any, res: any, next: any) => {
    try {
      res.json({ code: 0, data: await fn(req) })
    } catch (err) {
      next(err)
    }
  }
}

export const listLexicons = wrap(() => lexiconService.listLexicons())
export const listEntries = wrap((req) => lexiconService.listEntries(req.params.key, req.query))
export const listCostumes = wrap((req) => lexiconService.listCostumes(req.query))
export const listStyles = wrap((req) => lexiconService.listStyles(req.query))
