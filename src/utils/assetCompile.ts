/**
 * 项目绑定资产的编译输入（P0 复审 A-3）
 *
 * 资产 ID 化的核心是「项目按 ID 引用资产并影响出图」。这里把 assetBindings 的
 * assetId 解析成锚定词、负向词与参考图，交给前端编译函数；资产接口不可用时
 * （prompt-cloud 上没有 /assets）回落到绑定上缓存的名称，不影响页面渲染。
 */
import { assetApi } from '@/api/asset'
import { ASSET_ROLE_LABEL as ASSET_ROLE_LABELS, assetRoleLabel, type AssetRole } from '@/utils/assetRole'
import type { ProjectAssetBinding } from '@/utils/projectStore'

/** 编译可用的资产视图：锚定词与负向词来自资产详情，其余来自绑定 */
export interface ResolvedAsset {
  assetId: number
  assetVersion: number
  code: string
  name: string
  type: string
  role: AssetRole
  anchorText: string
  negativeText: string
  coverUrl: string
  weight: number
}

interface AssetMeta {
  assetId: number
  code: string
  name: string
  type: string
  anchorText: string
  negativeText: string
  coverUrl: string
}

/** 同一资产版本在一次会话内只解析一次，避免每次输入都打接口 */
const metaCache = new Map<string, AssetMeta>()

const loadMeta = async (assetId: number, version: number): Promise<AssetMeta | null> => {
  const key = `${assetId}@${version}`
  const cached = metaCache.get(key)
  if (cached) return cached
  try {
    // 按绑定钉住的版本取图与锚定词：服务端编译用 ProjectAsset.assetVersion，
    // 前端预览必须同源，否则资产发布新版后两边不一致（P1-1）
    const res = await assetApi.detail(assetId, version > 0 ? version : undefined)
    const asset = res.data.asset
    const images = res.data.images
    const cover = images.find((img) => img.id === asset.coverImageId) ?? images.find((img) => img.isPrimary === 1) ?? images[0]
    const meta: AssetMeta = {
      assetId,
      code: asset.code,
      name: asset.name,
      type: asset.type,
      anchorText: asset.anchorText ?? '',
      negativeText: asset.negativeText ?? '',
      coverUrl: cover?.url ?? '',
    }
    // 钉住版本的元数据可缓存；未钉版本（0）每次同步都取最新，避免资产发新版后预览仍是旧图
    if (version > 0) metaCache.set(key, meta)
    return meta
  } catch {
    // 解析失败不缓存：接口恢复后下一次编辑能补上
    return null
  }
}

/** 绑定 → 编译输入；顺序沿用绑定顺序（同角色按 sort） */
export const resolveBindings = async (bindings: ProjectAssetBinding[] = []): Promise<ResolvedAsset[]> => {
  if (!bindings.length) return []
  const list = await Promise.all(
    bindings.map(async (binding) => {
      const assetId = Number(binding.assetId)
      const assetVersion = Number(binding.assetVersion) || 0
      const meta = await loadMeta(assetId, assetVersion)
      return {
        assetId,
        assetVersion,
        code: meta?.code || `#${assetId}`,
        name: binding.name || meta?.name || '',
        type: meta?.type || '',
        role: binding.role,
        anchorText: meta?.anchorText || '',
        negativeText: meta?.negativeText || '',
        coverUrl: binding.coverImage || meta?.coverUrl || '',
        weight: Number(binding.weight) || 1,
      } satisfies ResolvedAsset
    }),
  )
  return list
}

export const ASSET_ROLE_LABEL = ASSET_ROLE_LABELS
export { assetRoleLabel }
export type { AssetRole }
