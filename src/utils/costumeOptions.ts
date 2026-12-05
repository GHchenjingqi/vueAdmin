import { costumeData } from '@/data/costumes'

export interface CostumeCascaderNode {
  value: string
  label: string
  children?: CostumeCascaderNode[]
}

/** 朝代 → 性别 → 场合 三级联选项，叶子 value 为服饰条目 id（即 costumeKey） */
export const costumeCascaderOptions: CostumeCascaderNode[] = (() => {
  const result = new Map<string, CostumeCascaderNode>()
  for (const entry of costumeData.prompts) {
    let eraNode = result.get(entry.era)
    if (!eraNode) {
      eraNode = { value: entry.era, label: entry.era, children: [] }
      result.set(entry.era, eraNode)
    }
    let genderNode = eraNode.children!.find((node) => node.value === entry.gender)
    if (!genderNode) {
      genderNode = { value: entry.gender, label: entry.gender, children: [] }
      eraNode.children!.push(genderNode)
    }
    genderNode.children!.push({ value: entry.id, label: entry.season ? `${entry.scene}·${entry.season}` : entry.scene })
  }
  return [...result.values()]
})()

/** 由 costumeKey 反查可读标签，如「唐 · 男 · 常服·夏」；无效值返回空串 */
export const costumeKeyLabel = (key: string | null | undefined): string => {
  if (!key) return ''
  const entry = costumeData.prompts.find((item) => item.id === key)
  return entry ? `${entry.era} · ${entry.gender} · ${entry.scene}${entry.season ? `·${entry.season}` : ''}` : ''
}
