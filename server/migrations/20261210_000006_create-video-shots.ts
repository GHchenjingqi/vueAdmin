import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * 镜头域：video_shots + shot_assets
 * 字段按计划 4.2；version 乐观锁对齐 PATCH /shots/:id 契约。
 * durationSec 沿用前端 normalizeSeconds(1..30)。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('video_shots', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    projectId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '项目 ID' },
    shotNo: { type: DataTypes.INTEGER, allowNull: false, comment: '镜号，从 1 起' },
    code: { type: DataTypes.STRING(16), allowNull: false, comment: 'S01' },
    name: { type: DataTypes.STRING(120), allowNull: true, comment: '镜头名' },
    durationSec: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 4, comment: '时长 1-30 秒' },
    actionPrompt: { type: DataTypes.TEXT, allowNull: true, comment: '本镜动作' },
    cameraMove: { type: DataTypes.STRING(120), allowNull: true, comment: '运镜' },
    shotSize: { type: DataTypes.STRING(64), allowNull: true, comment: '景别' },
    cameraAngle: { type: DataTypes.STRING(64), allowNull: true, comment: '机位视角' },
    transition: { type: DataTypes.TEXT, allowNull: true, comment: '与下一镜衔接' },
    dialogue: { type: DataTypes.TEXT, allowNull: true, comment: '台词/旁白' },
    sfx: { type: DataTypes.TEXT, allowNull: true, comment: '音效' },
    negativePrompt: { type: DataTypes.TEXT, allowNull: true, comment: '本镜负向词' },
    // 计划 DDL 为 MEDIUMTEXT，Sequelize 无此类型；TEXT(64KB) 足够容纳中英编译结果
    promptZh: { type: DataTypes.TEXT, allowNull: true, comment: '编译结果中文' },
    promptEn: { type: DataTypes.TEXT, allowNull: true, comment: '编译结果英文' },
    compilerVersion: { type: DataTypes.STRING(16), allowNull: true, comment: '编译版本' },
    compiledAt: { type: DataTypes.DATE, allowNull: true, comment: '编译时间' },
    firstFrameUrl: { type: DataTypes.STRING(500), allowNull: true, comment: '首帧' },
    lastFrameUrl: { type: DataTypes.STRING(500), allowNull: true, comment: '尾帧' },
    firstFrameAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '首帧资产' },
    lastFrameAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '尾帧资产' },
    continuityMode: {
      type: DataTypes.ENUM('chain', 'reference', 'free'),
      allowNull: false,
      defaultValue: 'free',
      comment: '连贯模式',
    },
    status: {
      type: DataTypes.ENUM('draft', 'ready', 'queued', 'generating', 'done', 'failed'),
      allowNull: false,
      defaultValue: 'draft',
      comment: '镜头状态',
    },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '乐观锁版本' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('video_shots', ['projectId', 'shotNo'], { name: 'uk_shot_project_no', unique: true })
  await queryInterface.addIndex('video_shots', ['projectId', 'sort'], { name: 'idx_shots_project_sort' })

  await queryInterface.createTable('shot_assets', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    shotId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '镜头 ID' },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '资产 ID' },
    assetVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '锁定版本' },
    role: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'prop', 'pose_ref', 'first_frame', 'last_frame'),
      allowNull: false,
      comment: '引用角色',
    },
    refImageId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '指定参考图' },
    weight: { type: DataTypes.DECIMAL(4, 2), allowNull: false, defaultValue: 1, comment: '权重' },
  })
  await queryInterface.addIndex('shot_assets', ['shotId', 'assetId', 'role'], {
    name: 'uk_shot_asset_role',
    unique: true,
  })
  await queryInterface.addIndex('shot_assets', ['shotId'], { name: 'idx_shot_assets_shot' })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('shot_assets', 'idx_shot_assets_shot')
  await queryInterface.removeIndex('shot_assets', 'uk_shot_asset_role')
  await queryInterface.dropTable('shot_assets')
  await queryInterface.removeIndex('video_shots', 'idx_shots_project_sort')
  await queryInterface.removeIndex('video_shots', 'uk_shot_project_no')
  await queryInterface.dropTable('video_shots')
}
