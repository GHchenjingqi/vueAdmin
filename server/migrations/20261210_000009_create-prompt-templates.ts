import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/** P6 迁移兼容层：角色+姿势通用模板从 prompt-cloud 的 character-pose 提示词迁入 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('prompt_templates', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(32), allowNull: true, comment: '模板编号' },
    title: { type: DataTypes.STRING(200), allowNull: false, comment: '模板名' },
    content: { type: DataTypes.TEXT, allowNull: false, comment: '正文，槽位使用 {{slot}}' },
    slots: { type: DataTypes.JSON, allowNull: false, defaultValue: [], comment: '槽位名列表' },
    legacyPromptId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '迁移来源提示词 ID' },
    ownerId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '创建人' },
    status: {
      type: DataTypes.ENUM('draft', 'published', 'offline'),
      allowNull: false,
      defaultValue: 'draft',
      comment: '状态',
    },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('prompt_templates', ['legacyPromptId'], {
    name: 'uk_template_legacy',
    unique: true,
  })
  await queryInterface.addIndex('prompt_templates', ['code'], { name: 'uk_template_code', unique: true })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('prompt_templates', 'uk_template_code')
  await queryInterface.removeIndex('prompt_templates', 'uk_template_legacy')
  await queryInterface.dropTable('prompt_templates')
}
