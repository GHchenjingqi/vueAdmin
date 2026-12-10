import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/** 角色扩展档案：与 visual_assets 一对一，主键即 assetId */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('character_profiles', {
    assetId: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, comment: '角色资产 ID' },
    gender: {
      type: DataTypes.ENUM('female', 'male', 'unknown'),
      allowNull: false,
      defaultValue: 'unknown',
      comment: '性别',
    },
    ageRange: { type: DataTypes.STRING(32), allowNull: true, comment: '年龄段' },
    identity: { type: DataTypes.STRING(120), allowNull: true, comment: '身份' },
    bodyType: { type: DataTypes.STRING(120), allowNull: true, comment: '体型' },
    faceFeatures: { type: DataTypes.TEXT, allowNull: true, comment: '面部特征' },
    hair: { type: DataTypes.TEXT, allowNull: true, comment: '发型发色' },
    makeup: { type: DataTypes.TEXT, allowNull: true, comment: '妆容' },
    forbidden: { type: DataTypes.JSON, allowNull: true, comment: '禁忌特征' },
    consistencyPrompt: { type: DataTypes.TEXT, allowNull: true, comment: '一致性提示词' },
    loraKey: { type: DataTypes.STRING(64), allowNull: true, comment: 'LoRA 键' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.dropTable('character_profiles')
}
