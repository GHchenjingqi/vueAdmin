import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * 资产域主表：visual_assets + asset_versions
 * P1 小范围验证的第一批表；字段按 P0 评审统一为驼峰，表名保持蛇形复数。
 * down 严格逆序，保证 P6 迁移失败可逐表回滚。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('visual_assets', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(24), allowNull: false, comment: '对外资产编号' },
    type: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'prop', 'pose'),
      allowNull: false,
      comment: '资产类型',
    },
    name: { type: DataTypes.STRING(120), allowNull: false, comment: '资产名称' },
    summary: { type: DataTypes.STRING(500), allowNull: true, comment: '摘要' },
    anchorText: { type: DataTypes.TEXT, allowNull: true, comment: '一致性锚定词' },
    negativeText: { type: DataTypes.TEXT, allowNull: true, comment: '负向约束词' },
    lexiconKey: { type: DataTypes.STRING(64), allowNull: true, comment: '关联词条键' },
    coverImageId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '封面图片 ID' },
    visibility: {
      type: DataTypes.ENUM('private', 'team', 'public'),
      allowNull: false,
      defaultValue: 'private',
      comment: '可见范围',
    },
    status: {
      type: DataTypes.ENUM('draft', 'reviewing', 'active', 'archived'),
      allowNull: false,
      defaultValue: 'draft',
      comment: '状态',
    },
    ownerId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '所有者用户 ID' },
    teamId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '团队 ID' },
    // P1 小范围验证：needsReview 标记（姿势库迁移用），计划 4.1 要求；非计划 DDL 原字段，单独加成可空列
    needsReview: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '是否待审核: 1/0' },
    currentVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '当前生效版本号' },
    usageCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0, comment: '被引用次数' },
    legacyPromptId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '来源旧提示词 ID' },
    sourcePromptIds: { type: DataTypes.JSON, allowNull: true, comment: '来源提示词 ID 列表（服装去重多来源）' },
    isDeleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '软删除标记: 1/0' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('visual_assets', ['code'], { name: 'uk_assets_code', unique: true })
  await queryInterface.addIndex('visual_assets', ['legacyPromptId'], { name: 'uk_assets_legacy', unique: true })
  await queryInterface.addIndex('visual_assets', ['type', 'status', 'isDeleted'], { name: 'idx_assets_type_status' })
  await queryInterface.addIndex('visual_assets', ['ownerId'], { name: 'idx_assets_owner' })
  await queryInterface.addIndex('visual_assets', ['lexiconKey'], { name: 'idx_assets_lexicon' })

  await queryInterface.createTable('asset_versions', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '资产 ID' },
    version: { type: DataTypes.INTEGER, allowNull: false, comment: '版本号，从 1 起' },
    snapshot: { type: DataTypes.JSON, allowNull: false, comment: '不可变版本快照' },
    changeNote: { type: DataTypes.STRING(255), allowNull: true, comment: '变更说明' },
    createdBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '发布人用户 ID' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('asset_versions', ['assetId', 'version'], { name: 'uk_asset_version', unique: true })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('asset_versions', 'uk_asset_version')
  await queryInterface.dropTable('asset_versions')
  await queryInterface.removeIndex('visual_assets', 'idx_assets_lexicon')
  await queryInterface.removeIndex('visual_assets', 'idx_assets_owner')
  await queryInterface.removeIndex('visual_assets', 'idx_assets_type_status')
  await queryInterface.removeIndex('visual_assets', 'uk_assets_legacy')
  await queryInterface.removeIndex('visual_assets', 'uk_assets_code')
  await queryInterface.dropTable('visual_assets')
}
