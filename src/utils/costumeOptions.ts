import { costumeData } from '@/data/costumes'
import { buildCostumeOptions, type CostumeCascaderNode } from '@/utils/costumeOptionNodes'

export type { CostumeCascaderNode }

/** 朝代 → 性别 → 场合 三级联选项，叶子 value 为服饰条目 id（即 costumeKey） */
export const costumeCascaderOptions: CostumeCascaderNode[] = buildCostumeOptions(costumeData.prompts)

/** 由 costumeKey 反查可读标签，如「唐 · 男 · 常服·夏」；无效值返回空串 */
export const costumeKeyLabel = (key: string | null | undefined): string => {
  if (!key) return ''
  const entry = costumeData.prompts.find((item) => item.id === key)
  return entry ? `${entry.era} · ${entry.gender} · ${entry.scene}${entry.season ? `·${entry.season}` : ''}` : ''
}
