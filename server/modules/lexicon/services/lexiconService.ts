import { Op } from 'sequelize'
import PromptLexicon from '../models/PromptLexicon.js'
import LexiconEntry from '../models/LexiconEntry.js'
import CostumeEntry from '../models/CostumeEntry.js'
import StyleEntry from '../models/StyleEntry.js'
import { AppError } from '../../../middleware/errorHandler.js'

/** 词条库列表（不含词条明细，供选择器按库懒加载） */
export async function listLexicons() {
  return PromptLexicon.findAll({ order: [['id', 'ASC']] })
}

export interface EntryQuery {
  dimension?: string
  keyword?: string
  page?: number
  pageSize?: number
}

function normalizePage(q: EntryQuery) {
  const page = Math.max(1, Number(q.page) || 1)
  const pageSize = Math.min(500, Math.max(1, Number(q.pageSize) || 200))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

/** 单库词条：默认一次给全（单库最多 100 条级），支持维度/关键词筛选与分页 */
export async function listEntries(libraryId: string, q: EntryQuery) {
  const lexicon = await PromptLexicon.findByPk(libraryId)
  if (!lexicon) throw new AppError(404, '词条库不存在')

  if (lexicon.sourceType === 'style') {
    const where: any = {}
    if (q.keyword) where[Op.or] = [{ styleName: { [Op.like]: `%${q.keyword}%` } }, { feature: { [Op.like]: `%${q.keyword}%` } }]
    if (q.dimension) where.category = q.dimension
    const { page, pageSize, offset } = normalizePage(q)
    const { rows, count } = await StyleEntry.findAndCountAll({ where, offset, limit: pageSize, order: [['id', 'ASC']] })
    return { library: lexicon.toJSON(), list: rows.map((r) => r.toJSON()), total: count, page, pageSize }
  }

  if (lexicon.sourceType === 'costume') {
    const where: any = {}
    if (q.keyword) where.promptZh = { [Op.like]: `%${q.keyword}%` }
    if (q.dimension) where.scene = q.dimension
    const { page, pageSize, offset } = normalizePage(q)
    const { rows, count } = await CostumeEntry.findAndCountAll({ where, offset, limit: pageSize, order: [['id', 'ASC']] })
    return { library: lexicon.toJSON(), list: rows.map((r) => r.toJSON()), total: count, page, pageSize }
  }

  const where: any = { libraryId }
  if (q.keyword) where.item = { [Op.like]: `%${q.keyword}%` }
  if (q.dimension) where.dimension = q.dimension
  const { page, pageSize, offset } = normalizePage(q)
  const { rows, count } = await LexiconEntry.findAndCountAll({ where, offset, limit: pageSize, order: [['no', 'ASC']] })
  return { library: lexicon.toJSON(), list: rows.map((r) => r.toJSON()), total: count, page, pageSize }
}

export interface CostumeQuery {
  era?: string
  gender?: string
  scene?: string
  season?: string
  keyword?: string
  page?: number
  pageSize?: number
}

/** 服饰词条：支持 era/gender/scene/season 组合筛选（计划 P5 API 契约） */
export async function listCostumes(q: CostumeQuery) {
  const where: any = {}
  if (q.era) where.era = q.era
  if (q.gender) where.gender = q.gender
  if (q.scene) where.scene = q.scene
  if (q.season) where.season = q.season
  if (q.keyword) where.promptZh = { [Op.like]: `%${q.keyword}%` }
  const page = Math.max(1, Number(q.page) || 1)
  const pageSize = Math.min(500, Math.max(1, Number(q.pageSize) || 200))
  const { rows, count } = await CostumeEntry.findAndCountAll({
    where,
    offset: (page - 1) * pageSize,
    limit: pageSize,
    order: [['id', 'ASC']],
  })
  return { list: rows.map((r) => r.toJSON()), total: count, page, pageSize }
}

export interface StyleQuery extends EntryQuery {
  category?: string
}

export async function listStyles(q: StyleQuery) {
  const where: any = {}
  if (q.keyword) where[Op.or] = [{ styleName: { [Op.like]: `%${q.keyword}%` } }, { feature: { [Op.like]: `%${q.keyword}%` } }]
  // 前端契约传 category；dimension 作为别名保留（listEntries 的 style 分支复用）
  const category = q.category ?? q.dimension
  if (category) where.category = category
  const { page, pageSize, offset } = normalizePage(q)
  const { rows, count } = await StyleEntry.findAndCountAll({ where, offset, limit: pageSize, order: [['id', 'ASC']] })
  return { list: rows.map((r) => r.toJSON()), total: count, page, pageSize }
}
