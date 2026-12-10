import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * 词条域 4 张表：prompt_lexicons / lexicon_entries / costume_entries / style_entries
 * 来源：src/data/promptLibrary.ts(318) / costumes.ts(262) / styles.ts(148)，字段不裁剪。
 * 放在 P1 迁移编号之后（P5 阶段），与计划 7.2 的迁移顺序一致。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  // 词条库定义：5 个素材库 + 风格库（风格词条另存 style_entries，这里留 style 定义便于统一枚举）
  await queryInterface.createTable('prompt_lexicons', {
    id: { type: DataTypes.STRING(64), primaryKey: true, comment: '库标识，如 scene/composition/style' },
    name: { type: DataTypes.STRING(120), allowNull: false, comment: '库名称' },
    file: { type: DataTypes.STRING(200), allowNull: true, comment: '来源文件名' },
    dimensions: { type: DataTypes.JSON, allowNull: false, defaultValue: [], comment: '维度列表' },
    usage: { type: DataTypes.JSON, allowNull: false, defaultValue: [], comment: '用法说明列表' },
    entryCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0, comment: '词条数' },
    sourceType: {
      type: DataTypes.ENUM('library', 'style', 'costume'),
      allowNull: false,
      defaultValue: 'library',
      comment: '词条存储来源：library→lexicon_entries, style→style_entries, costume→costume_entries',
    },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })

  // 素材库词条明细（318 条）
  await queryInterface.createTable('lexicon_entries', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    libraryId: { type: DataTypes.STRING(64), allowNull: false, comment: '所属库 ID' },
    no: { type: DataTypes.INTEGER, allowNull: false, comment: '库内序号' },
    dimension: { type: DataTypes.STRING(120), allowNull: false, comment: '维度' },
    item: { type: DataTypes.STRING(300), allowNull: false, comment: '词条' },
    feature: { type: DataTypes.TEXT, allowNull: true, comment: '特征说明' },
    promptZh: { type: DataTypes.TEXT, allowNull: true, comment: '中文提示词' },
    promptEn: { type: DataTypes.TEXT, allowNull: true, comment: '英文提示词' },
    pairing: { type: DataTypes.TEXT, allowNull: true, comment: '搭配建议' },
    negative: { type: DataTypes.TEXT, allowNull: true, comment: '负向提示词' },
    fix: { type: DataTypes.TEXT, allowNull: true, comment: '修复建议' },
    videoOnly: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '是否仅视频: 1/0' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('lexicon_entries', ['libraryId', 'no'], { name: 'idx_lex_entries_lib_no' })
  await queryInterface.addIndex('lexicon_entries', ['dimension'], { name: 'idx_lex_entries_dim' })

  // 服饰词条（262 条）：保留全字段
  await queryInterface.createTable('costume_entries', {
    id: { type: DataTypes.STRING(120), primaryKey: true, comment: '词条 ID（slug/id）' },
    slug: { type: DataTypes.STRING(120), allowNull: true },
    era: { type: DataTypes.STRING(40), allowNull: false, comment: '朝代' },
    years: { type: DataTypes.STRING(60), allowNull: true, comment: '年份区间' },
    gender: { type: DataTypes.STRING(20), allowNull: true, comment: '性别' },
    group: { type: DataTypes.STRING(80), allowNull: true },
    scene: { type: DataTypes.STRING(80), allowNull: true, comment: '场景' },
    style: { type: DataTypes.STRING(120), allowNull: true },
    form: { type: DataTypes.STRING(200), allowNull: true, comment: '形制' },
    promptZh: { type: DataTypes.TEXT, allowNull: true },
    promptEn: { type: DataTypes.TEXT, allowNull: true },
    negativeZh: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    negativeEn: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    anchors: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    avoid: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    seasonal: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    season: { type: DataTypes.STRING(20), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('costume_entries', ['era', 'gender', 'scene'], { name: 'idx_costume_era_gender_scene' })
  await queryInterface.addIndex('costume_entries', ['season'], { name: 'idx_costume_season' })

  // 风格词条（148 条）：保留全字段
  await queryInterface.createTable('style_entries', {
    id: { type: DataTypes.STRING(40), primaryKey: true, comment: '风格 ID' },
    source: { type: DataTypes.STRING(120), allowNull: true },
    category: { type: DataTypes.STRING(80), allowNull: true },
    styleName: { type: DataTypes.STRING(160), allowNull: false, comment: '风格名' },
    feature: { type: DataTypes.TEXT, allowNull: true },
    promptZh: { type: DataTypes.TEXT, allowNull: true },
    promptEn: { type: DataTypes.TEXT, allowNull: true },
    composition: { type: DataTypes.TEXT, allowNull: true },
    negative: { type: DataTypes.TEXT, allowNull: true },
    feasibility: { type: DataTypes.TEXT, allowNull: true },
    issue: { type: DataTypes.TEXT, allowNull: true },
    optimization: { type: DataTypes.TEXT, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('style_entries', ['category'], { name: 'idx_style_category' })
  await queryInterface.addIndex('style_entries', ['source'], { name: 'idx_style_source' })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('style_entries', 'idx_style_source')
  await queryInterface.removeIndex('style_entries', 'idx_style_category')
  await queryInterface.dropTable('style_entries')
  await queryInterface.removeIndex('costume_entries', 'idx_costume_season')
  await queryInterface.removeIndex('costume_entries', 'idx_costume_era_gender_scene')
  await queryInterface.dropTable('costume_entries')
  await queryInterface.removeIndex('lexicon_entries', 'idx_lex_entries_dim')
  await queryInterface.removeIndex('lexicon_entries', 'idx_lex_entries_lib_no')
  await queryInterface.dropTable('lexicon_entries')
  await queryInterface.dropTable('prompt_lexicons')
}
