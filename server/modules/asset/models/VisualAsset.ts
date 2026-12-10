import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type AssetType = 'character' | 'costume' | 'scene' | 'prop' | 'pose'
export type AssetVisibility = 'private' | 'team' | 'public'
export type AssetStatus = 'draft' | 'reviewing' | 'active' | 'archived'

class VisualAsset extends Model<InferAttributes<VisualAsset>, InferCreationAttributes<VisualAsset>> {
  declare id: CreationOptional<number>
  declare code: string
  declare type: AssetType
  declare name: string
  declare summary: CreationOptional<string | null>
  declare anchorText: CreationOptional<string | null>
  declare negativeText: CreationOptional<string | null>
  declare lexiconKey: CreationOptional<string | null>
  declare coverImageId: CreationOptional<number | null>
  declare visibility: CreationOptional<AssetVisibility>
  declare status: CreationOptional<AssetStatus>
  declare ownerId: number
  declare teamId: CreationOptional<number | null>
  declare needsReview: CreationOptional<number>
  declare currentVersion: CreationOptional<number>
  declare usageCount: CreationOptional<number>
  declare legacyPromptId: CreationOptional<number | null>
  declare sourcePromptIds: CreationOptional<number[] | null>
  declare isDeleted: CreationOptional<number>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

VisualAsset.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(24), allowNull: false, comment: '对外资产编号' },
    type: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'prop', 'pose'),
      allowNull: false,
      comment: '资产类型',
    },
    name: { type: DataTypes.STRING(120), allowNull: false, comment: '资产名称' },
    summary: { type: DataTypes.STRING(500), allowNull: true },
    anchorText: { type: DataTypes.TEXT, allowNull: true, comment: '一致性锚定词' },
    negativeText: { type: DataTypes.TEXT, allowNull: true },
    lexiconKey: { type: DataTypes.STRING(64), allowNull: true },
    coverImageId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    visibility: { type: DataTypes.ENUM('private', 'team', 'public'), allowNull: false, defaultValue: 'private' },
    status: {
      type: DataTypes.ENUM('draft', 'reviewing', 'active', 'archived'),
      allowNull: false,
      defaultValue: 'draft',
    },
    ownerId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    teamId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    needsReview: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    currentVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    usageCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    legacyPromptId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    sourcePromptIds: { type: DataTypes.JSON, allowNull: true },
    isDeleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  {
    sequelize,
    tableName: 'visual_assets',
  },
)

export default VisualAsset
