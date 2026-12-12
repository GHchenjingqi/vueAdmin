/**
 * 服饰级联选项的纯构造函数：不引任何静态数据，供懒加载方复用。
 * 静态页面（发布提示词 / 提示词管理）仍走 costumeOptions 的同步导出。
 */
export interface CostumeCascaderNode {
  /** 兼容 element-plus 的 CascaderOption（要求索引签名） */
  [key: string]: unknown
  value: string
  label: string
  children?: CostumeCascaderNode[]
}

export interface CostumeOptionEntry {
  id: string
  era: string
  gender: string
  scene: string
  season?: string | null
}

/** 朝代 → 性别 → 场合 三级联选项，叶子 value 为服饰条目 id（即 costumeKey） */
export const buildCostumeOptions = (entries: CostumeOptionEntry[]): CostumeCascaderNode[] => {
  const result = new Map<string, CostumeCascaderNode>()
  for (const entry of entries) {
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
}
