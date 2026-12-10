import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/** 资产图片：role 11 个枚举值与计划 4.1 的 usage 映射一一对应 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('asset_images', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '资产 ID' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '归属版本号' },
    role: {
      type: DataTypes.ENUM(
        'turnaround_front',
        'turnaround_side',
        'turnaround_back',
        'costume',
        'hairstyle',
        'expression',
        'prop',
        'pose_ref',
        'scene_ref',
        'result',
        'other',
      ),
      allowNull: false,
      defaultValue: 'other',
      comment: '图片角色',
    },
    url: { type: DataTypes.STRING(500), allowNull: false, comment: '访问地址' },
    filePath: { type: DataTypes.STRING(500), allowNull: true, comment: '相对存储路径' },
    width: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '宽度' },
    height: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '高度' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序' },
    isPrimary: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '是否主图: 1/0' },
    source: {
      type: DataTypes.ENUM('upload', 'generated', 'imported'),
      allowNull: false,
      defaultValue: 'upload',
      comment: '图片来源',
    },
    meta: { type: DataTypes.JSON, allowNull: true, comment: '扩展元数据' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('asset_images', ['assetId', 'version', 'role', 'sort'], {
    name: 'idx_asset_images_group',
  })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('asset_images', 'idx_asset_images_group')
  await queryInterface.dropTable('asset_images')
}
