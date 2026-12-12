import type { QueryInterface } from 'sequelize'

/**
 * P0 复审 A-1：为已发布资产补草稿图片基线。
 *
 * 迁移导入的资产把图片直接放在 currentVersion（多为 v1），待发布版本（v2）没有图片行，
 * 导致资产编辑器打开是空图、发布新版本又拿不到图。这里把 currentVersion 的图片整体复制
 * 一份到 currentVersion + 1，让「草稿 = 已发布副本 + 本版新增」的语义成立。
 *
 * 只补齐缺失的行，已有草稿行（含手工上传的部分草稿）不动；新增行 id 变化不影响任何引用（引用走 assetId）。
 * 幂等键为 (assetId, version, role, sort, url)：某个资产只补了一部分草稿时，其余已发布图仍会补齐。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    INSERT INTO asset_images (assetId, version, role, url, filePath, width, height, sort, isPrimary, source, meta, createdAt, updatedAt)
    SELECT i.assetId, i.version + 1, i.role, i.url, i.filePath, i.width, i.height, i.sort, i.isPrimary, i.source, i.meta, NOW(), NOW()
    FROM asset_images i
    JOIN visual_assets a ON a.id = i.assetId
    WHERE a.currentVersion > 0
      AND i.version = a.currentVersion
      AND NOT EXISTS (
        SELECT 1 FROM asset_images d
        WHERE d.assetId = i.assetId
          AND d.version = i.version + 1
          AND d.role = i.role
          AND d.sort = i.sort
          AND d.url = i.url
      )
  `)
}

/**
 * 数据回填不可逆：基线行与用户自己上传的草稿行无法区分，
 * 删除会误伤真实数据，这里只保留空实现。
 */
export async function down(): Promise<void> {
  // 有意为空：草稿基线属于数据修复，不回滚
}
