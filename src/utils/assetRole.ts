/** 项目资产角色：与 server/modules/project/models/ProjectAsset.ts 的 ENUM 一致 */
export type AssetRole = 'character' | 'costume' | 'scene' | 'style' | 'prop' | 'reference'

export const ASSET_ROLE_LABEL: Record<AssetRole, string> = {
  character: '角色',
  costume: '服饰',
  scene: '场景',
  style: '风格',
  prop: '道具',
  reference: '参考',
}

export const assetRoleLabel = (role: AssetRole): string => ASSET_ROLE_LABEL[role] ?? role
