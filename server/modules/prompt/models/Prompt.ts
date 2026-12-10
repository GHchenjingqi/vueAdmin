import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type PromptStatus = 'draft' | 'pending' | 'published' | 'rejected' | 'offline'
export type PromptType = 'single' | 'sequence' | 'character' | 'character-pose' | 'collection'
export type PromptSource = 'admin' | 'user' | 'demo' | 'system'

class Prompt extends Model<InferAttributes<Prompt>, InferCreationAttributes<Prompt>> {
  declare id: CreationOptional<number>
  declare title: string
  declare content: string
  declare negativePrompt: CreationOptional<string | null>
  declare costumeKey: CreationOptional<string | null>
  declare relatedIds: CreationOptional<number[] | null>
  declare categoryId: number
  declare categoryIds: CreationOptional<number[] | null>
  declare parentId: CreationOptional<number | null>
  declare modelName: string
  declare type: CreationOptional<PromptType>
  declare characterAnchor: CreationOptional<string | null>
  declare status: CreationOptional<PromptStatus>
  declare source: CreationOptional<PromptSource>
  declare authorId: number
  declare rejectReason: CreationOptional<string | null>
  declare reviewedBy: CreationOptional<number | null>
  declare reviewedAt: CreationOptional<Date | null>
  declare viewCount: CreationOptional<number>
  declare isDeleted: CreationOptional<number>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

Prompt.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING(200), allowNull: false, comment: '标题' },
    content: { type: DataTypes.TEXT, allowNull: false, comment: '提示词正文' },
    negativePrompt: { type: DataTypes.TEXT, allowNull: true, comment: '负向/约束提示词' },
    costumeKey: { type: DataTypes.STRING(64), allowNull: true, comment: '朝代服饰词条键' },
    relatedIds: { type: DataTypes.JSON, allowNull: true, comment: '专题关联提示词 ID 列表' },
    categoryId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '主分类 ID（categoryIds 首项）' },
    categoryIds: { type: DataTypes.JSON, allowNull: true, comment: '所属分类 ID 列表' },
    parentId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: '派生自的提示词 ID' },
    modelName: { type: DataTypes.STRING(100), allowNull: false, comment: '模型名称' },
    type: {
      type: DataTypes.ENUM('single', 'sequence', 'character', 'character-pose', 'collection'),
      allowNull: false,
      defaultValue: 'single',
      comment: '内容形态',
    },
    characterAnchor: { type: DataTypes.TEXT, allowNull: true, comment: '角色锚定提示词' },
    status: { type: DataTypes.ENUM('draft', 'pending', 'published', 'rejected', 'offline'), allowNull: false, defaultValue: 'draft' },
    source: { type: DataTypes.ENUM('admin', 'user', 'demo', 'system'), allowNull: false, defaultValue: 'admin' },
    authorId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '作者用户 ID' },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    reviewedBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    viewCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    isDeleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  {
    sequelize,
    tableName: 'prompts',
  },
)

export default Prompt
