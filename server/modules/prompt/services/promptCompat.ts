import { Op, literal } from 'sequelize'
import Prompt from '../models/Prompt.js'
import PromptCategory from '../models/PromptCategory.js'
import PromptImage from '../models/PromptImage.js'

/** 与线上 prompt-cloud 保持一致的特殊分类约定 */
export const SPECIAL_CATEGORY_NAMES = { collection: '提示词', character: '角色库' } as const
export type PromptScope = '' | 'pose' | 'collection' | 'character'

export interface CompatImageInput {
  url: string
  filePath?: string | null
  sort?: number
  isCover?: boolean | number
  usage?: string | null
  imageKey?: string | null
}

export interface CompatImageGroupInput {
  platformId: number
  images: CompatImageInput[]
}

export interface CompatPoseInput {
  key?: string
  poseImage: CompatImageInput | null
  platformGroups: CompatImageGroupInput[]
}

export interface CompatCharacterPoseInput {
  characterImage: CompatImageInput | null
  poses: CompatPoseInput[]
}

export type CompatCharacterLibraryInput = Record<
  'turnarounds' | 'costumes' | 'hairstyles' | 'props' | 'expressions',
  Array<{ url: string; filePath?: string | null; sort?: number }>
>

const LIBRARY_USAGE = {
  turnarounds: 'char-view',
  costumes: 'costume',
  hairstyles: 'hairstyle',
  props: 'prop',
  expressions: 'expression',
} as const

export async function resolveScopeIds() {
  const categories = await PromptCategory.findAll({ attributes: ['id', 'name'], raw: true })
  // 源数据中 288 条姿势提示词均带根分类「姿势」（ID 12），子分类通过 categoryIds 同时携带，无需 parentId 展开。
  const pose = categories.filter((item) => /姿势/.test(String(item.name))).map((item) => Number(item.id))
  const special = {
    collection: categories.find((item) => item.name === SPECIAL_CATEGORY_NAMES.collection)?.id ?? null,
    character: categories.find((item) => item.name === SPECIAL_CATEGORY_NAMES.character)?.id ?? null,
  }
  return { pose, special }
}

export function promptGroup(row: any, poseIds: number[]): PromptScope {
  if (row.type === 'collection') return 'collection'
  if (row.type === 'character') return 'character'
  const categoryIds = Array.isArray(row.categoryIds) && row.categoryIds.length ? row.categoryIds.map(Number) : [Number(row.categoryId)]
  if (categoryIds.some((id: number) => poseIds.includes(id))) return 'pose'
  return ''
}

/** Sequelize where 片段：按前端 scope 过滤普通 / 姿势 / 专题 / 角色库 */
export async function buildScopeWhere(scope?: string): Promise<any> {
  const { pose, special } = await resolveScopeIds()
  const s = String(scope || '') as PromptScope
  const typeNotSpecial = { type: { [Op.notIn]: ['collection', 'character'] } }
  const jsonHas = (id: number) => `JSON_CONTAINS(COALESCE(categoryIds, JSON_ARRAY()), JSON_ARRAY(${id})) = 1`
  const notPose = literal(
    pose.length ? `NOT (${pose.map((id) => `(categoryId = ${id} OR ${jsonHas(id)})`).join(' OR ')})` : '1 = 1',
  )

  if (s === 'collection') return { type: 'collection' }
  if (s === 'character') return { type: 'character' }
  if (s === 'pose') {
    if (!pose.length) return { id: { [Op.in]: [] } }
    return {
      [Op.and]: [literal(pose.map((id) => `(categoryId = ${id} OR ${jsonHas(id)})`).join(' OR ')), typeNotSpecial],
    }
  }
  return { [Op.and]: [typeNotSpecial, notPose] }
}

/** 角色库 / 角色+姿势的独立图片载荷写入 prompt_images，保留 usage/imageKey 供详情页还原 */
export async function replaceSpecialImages(promptId: number, data: any, transaction: any) {
  await PromptImage.destroy({ where: { promptId }, transaction })
  const defaultPlatformId = 1
  const rows: any[] = []
  const push = (image: CompatImageInput, extra: any = {}) => {
    if (!image?.url) return
    rows.push({
      promptId,
      platformId: Number(extra.platformId) || defaultPlatformId,
      url: image.url,
      filePath: image.filePath ?? null,
      sort: Number(image.sort) || rows.length,
      isCover: image.isCover ? 1 : 0,
      usage: extra.usage ?? 'result',
      imageKey: extra.imageKey ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  }

  if (data.type === 'character') {
    const library = data.characterLibrary || {}
    for (const [group, usage] of Object.entries(LIBRARY_USAGE)) {
      for (const image of library[group] || []) push(image, { usage })
    }
  } else if (data.type === 'character-pose') {
    const payload = data.characterPose || {}
    push(payload.characterImage, { usage: 'character' })
    for (const pose of payload.poses || []) {
      const key = pose.key || `pose-${rows.length + 1}`
      push(pose.poseImage, { usage: 'pose', imageKey: key })
      for (const group of pose.platformGroups || []) {
        for (const image of group.images || []) push(image, { usage: 'result', imageKey: key, platformId: group.platformId })
      }
    }
  }
  if (rows.length) await PromptImage.bulkCreate(rows, { transaction })
}

/** 组装 characterLibrary / characterPose / relatedPrompts / 封面，对齐线上 decorate 返回结构 */
export async function decorateSpecial(rows: any[], options: { images: Map<number, any[]>; platforms: Map<number, string>; categories: Map<number, string> }) {
  const relatedIds = Array.from(
    new Set(
      rows
        .filter((row) => row.type === 'collection')
        .flatMap((row) => (Array.isArray(row.relatedIds) ? row.relatedIds : []).map(Number))
        .filter((id) => Number.isFinite(id) && id > 0),
    ),
  )
  const relatedRows = relatedIds.length
    ? await Prompt.findAll({ where: { id: { [Op.in]: relatedIds }, status: 'published', isDeleted: 0 } })
    : []
  const relatedImages = relatedIds.length
    ? await PromptImage.findAll({ where: { promptId: { [Op.in]: relatedIds } }, order: [['sort', 'ASC'], ['id', 'ASC']] })
    : []
  const relatedImageMap = new Map<number, any[]>()
  for (const image of relatedImages) {
    const list = relatedImageMap.get(image.promptId) ?? []
    list.push(image.toJSON())
    relatedImageMap.set(image.promptId, list)
  }
  const relatedBriefs = relatedRows.map((row) => {
    const images = relatedImageMap.get(row.id) ?? []
    return {
      id: row.id,
      title: row.title,
      coverImage: images.find((image: any) => image.isCover === 1)?.url ?? images[0]?.url ?? '',
      modelName: row.modelName || '',
      categoryName: options.categories.get(row.categoryId) ?? '',
      type: row.type || 'single',
    }
  })

  const result: Record<number, any> = {}
  for (const row of rows) {
    const images = options.images.get(row.id) ?? []
    const type = row.type || 'single'
    const extra: any = { relatedIds: type === 'collection' ? (row.relatedIds || []).map(Number) : [], relatedPrompts: [] }
    if (type === 'character') {
      const library: any = {}
      for (const [group, usage] of Object.entries(LIBRARY_USAGE)) {
        library[group] = images
          .filter((image: any) => image.usage === usage)
          .map((image: any) => ({ url: image.url, filePath: image.filePath ?? null, sort: image.sort ?? 0 }))
      }
      extra.characterLibrary = library
    }
    if (type === 'character-pose') {
      const characterImage = images.find((image: any) => image.usage === 'character')
      const poseImages = images.filter((image: any) => image.usage === 'pose')
      extra.characterPose = {
        characterImage: characterImage
          ? { url: characterImage.url, filePath: characterImage.filePath ?? null, sort: characterImage.sort ?? 0, isCover: Boolean(characterImage.isCover) }
          : null,
        poses: poseImages.map((pose: any) => {
          const key = pose.imageKey || `pose-${pose.id}`
          const generated = images.filter((image: any) => image.usage === 'result' && image.imageKey === key)
          return {
            key,
            poseImage: { url: pose.url, filePath: pose.filePath ?? null, sort: pose.sort ?? 0, isCover: Boolean(pose.isCover) },
            platformGroups: groupByPlatform(generated, options.platforms),
          }
        }),
      }
    }
    if (type === 'collection') extra.relatedPrompts = relatedBriefs
    const coverPool =
      type === 'character-pose'
        ? images.filter((image: any) => image.usage === 'result')
        : type === 'collection'
          ? relatedBriefs.map((brief) => ({ url: brief.coverImage, isCover: 0 }))
          : images
    extra.compatCover = coverPool.find((image: any) => image.isCover === 1)?.url ?? coverPool[0]?.url ?? ''
    result[row.id] = extra
  }
  return result
}

function groupByPlatform(images: any[], platformMap: Map<number, string>) {
  const groups = new Map<number, any>()
  for (const image of images) {
    const platformId = Number(image.platformId) || 1
    if (!groups.has(platformId)) {
      groups.set(platformId, { platformId, platformName: platformMap.get(platformId) ?? '通用', images: [], coverImage: '' })
    }
    groups.get(platformId).images.push(image)
  }
  return Array.from(groups.values()).map((group) => ({
    ...group,
    coverImage: group.images.find((image: any) => image.isCover === 1)?.url ?? group.images[0]?.url ?? '',
  }))
}

export function isSpecialType(type?: string) {
  return type === 'character' || type === 'character-pose' || type === 'collection'
}
