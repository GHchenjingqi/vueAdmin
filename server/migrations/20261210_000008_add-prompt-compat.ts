import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * P6 迁移兼容层：线上 prompt-cloud 的高级提示词字段在 MySQL 版缺失，
 * 若直接切库会丢失角色库 / 专题 / 角色+姿势 / 负面词 / 服饰关联数据。
 *
 * 本迁移只扩列、不改现有数据；旧值保持 NULL，由 P6 数据迁移脚本回填。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`
    ALTER TABLE prompts
    MODIFY COLUMN type ENUM('single', 'sequence', 'character', 'character-pose', 'collection')
    NOT NULL DEFAULT 'single'
  `)
  await queryInterface.sequelize.query(`
    ALTER TABLE prompts
    MODIFY COLUMN source ENUM('admin', 'user', 'demo', 'system')
    NOT NULL DEFAULT 'admin'
  `)

  await queryInterface.addColumn('prompts', 'negativePrompt', {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: '负向/约束提示词（迁自 prompt-cloud）',
  })
  await queryInterface.addColumn('prompts', 'costumeKey', {
    type: DataTypes.STRING(64),
    allowNull: true,
    comment: '朝代服饰词条键（迁自 prompt-cloud）',
  })
  await queryInterface.addColumn('prompts', 'relatedIds', {
    type: DataTypes.JSON,
    allowNull: true,
    comment: '专题关联的提示词 ID 列表（迁自 prompt-cloud）',
  })

  await queryInterface.addColumn('prompt_images', 'usage', {
    type: DataTypes.STRING(32),
    allowNull: true,
    comment: '图片分组：char-view/costume/hairstyle/expression/prop/character/pose/result',
  })
  await queryInterface.addColumn('prompt_images', 'imageKey', {
    type: DataTypes.STRING(64),
    allowNull: true,
    comment: '角色+姿势的角色图/姿势图配对键',
  })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeColumn('prompt_images', 'imageKey')
  await queryInterface.removeColumn('prompt_images', 'usage')
  await queryInterface.removeColumn('prompts', 'relatedIds')
  await queryInterface.removeColumn('prompts', 'costumeKey')
  await queryInterface.removeColumn('prompts', 'negativePrompt')
  await queryInterface.sequelize.query(`
    ALTER TABLE prompts
    MODIFY COLUMN source ENUM('admin', 'user')
    NOT NULL DEFAULT 'admin'
  `)
  await queryInterface.sequelize.query(`
    ALTER TABLE prompts
    MODIFY COLUMN type ENUM('single', 'sequence')
    NOT NULL DEFAULT 'single'
  `)
}
