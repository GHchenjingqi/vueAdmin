import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type ProjectStatus = 'draft' | 'storyboard' | 'generating' | 'review' | 'done' | 'archived'

class VideoProject extends Model<InferAttributes<VideoProject>, InferCreationAttributes<VideoProject>> {
  declare id: CreationOptional<number>
  declare code: string
  declare title: string
  declare synopsis: CreationOptional<string | null>
  declare aspectRatio: CreationOptional<string>
  declare fps: CreationOptional<number>
  declare targetDuration: CreationOptional<number | null>
  declare styleAssetId: CreationOptional<number | null>
  declare costumeAssetId: CreationOptional<number | null>
  declare status: CreationOptional<ProjectStatus>
  declare lockSnapshot: CreationOptional<Record<string, unknown> | null>
  declare coverUrl: CreationOptional<string | null>
  declare ownerId: number
  declare teamId: CreationOptional<number | null>
  declare legacyPromptId: CreationOptional<number | null>
  declare version: CreationOptional<number>
  declare isDeleted: CreationOptional<number>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

VideoProject.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    code: { type: DataTypes.STRING(32), allowNull: false },
    title: { type: DataTypes.STRING(200), allowNull: false },
    synopsis: { type: DataTypes.TEXT, allowNull: true },
    aspectRatio: { type: DataTypes.STRING(12), allowNull: false, defaultValue: '16:9' },
    fps: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 24 },
    targetDuration: { type: DataTypes.INTEGER, allowNull: true },
    styleAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    costumeAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    status: {
      type: DataTypes.ENUM('draft', 'storyboard', 'generating', 'review', 'done', 'archived'),
      allowNull: false,
      defaultValue: 'draft',
    },
    lockSnapshot: { type: DataTypes.JSON, allowNull: true },
    coverUrl: { type: DataTypes.STRING(500), allowNull: true },
    ownerId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    teamId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    legacyPromptId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    isDeleted: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'video_projects' },
)

export default VideoProject
