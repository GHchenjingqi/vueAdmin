import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * 项目域主表：video_projects + project_assets
 * P2 第一批表；字段按 P0 评审统一驼峰，version 为乐观锁（计划 DDL 未列出，按契约补）。
 * down 严格逆序，保证 P6 迁移失败可逐表回滚。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('video_projects', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(32), allowNull: false, comment: '项目编号 PJ-YYYYMMDD-NNN' },
    title: { type: DataTypes.STRING(200), allowNull: false, comment: '项目名' },
    synopsis: { type: DataTypes.TEXT, allowNull: true, comment: '故事梗概' },
    aspectRatio: { type: DataTypes.STRING(12), allowNull: false, defaultValue: '16:9', comment: '画幅' },
    fps: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 24, comment: '帧率' },
    targetDuration: { type: DataTypes.INTEGER, allowNull: true, comment: '目标总时长（秒）' },
    styleAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '主风格资产' },
    costumeAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '主服装资产' },
    status: {
      type: DataTypes.ENUM('draft', 'storyboard', 'generating', 'review', 'done', 'archived'),
      allowNull: false,
      defaultValue: 'draft',
      comment: '项目状态',
    },
    // 旧 ShotLock 兼容快照，只读；由 /projects/import-lock 写入
    lockSnapshot: { type: DataTypes.JSON, allowNull: true, comment: '旧锁定区快照' },
    coverUrl: { type: DataTypes.STRING(500), allowNull: true, comment: '封面' },
    ownerId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '创建人' },
    teamId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '团队预留' },
    legacyPromptId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '迁移来源提示词' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '乐观锁版本' },
    isDeleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '软删除' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('video_projects', ['code'], { name: 'uk_project_code', unique: true })
  await queryInterface.addIndex('video_projects', ['ownerId', 'status'], { name: 'idx_project_owner_status' })
  await queryInterface.addIndex('video_projects', ['legacyPromptId'], { name: 'uk_project_legacy', unique: true })

  await queryInterface.createTable('project_assets', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    projectId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '项目 ID' },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '资产 ID' },
    assetVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '锁定版本' },
    role: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'style', 'prop', 'reference'),
      allowNull: false,
      comment: '资产角色',
    },
    weight: { type: DataTypes.DECIMAL(4, 2), allowNull: false, defaultValue: 1, comment: '参考权重' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '顺序' },
    locked: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '是否随项目锁定' },
  })
  await queryInterface.addIndex('project_assets', ['projectId', 'assetId', 'role'], {
    name: 'uk_project_asset_role',
    unique: true,
  })
  await queryInterface.addIndex('project_assets', ['projectId'], { name: 'idx_project_assets_project' })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('project_assets', 'idx_project_assets_project')
  await queryInterface.removeIndex('project_assets', 'uk_project_asset_role')
  await queryInterface.dropTable('project_assets')
  await queryInterface.removeIndex('video_projects', 'uk_project_legacy')
  await queryInterface.removeIndex('video_projects', 'idx_project_owner_status')
  await queryInterface.removeIndex('video_projects', 'uk_project_code')
  await queryInterface.dropTable('video_projects')
}
