import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type ShotStatus = 'draft' | 'ready' | 'queued' | 'generating' | 'done' | 'failed'
export type ContinuityMode = 'chain' | 'reference' | 'free'

class VideoShot extends Model<InferAttributes<VideoShot>, InferCreationAttributes<VideoShot>> {
  declare id: CreationOptional<number>
  declare projectId: number
  declare shotNo: number
  declare code: string
  declare name: CreationOptional<string | null>
  declare durationSec: CreationOptional<number>
  declare actionPrompt: CreationOptional<string | null>
  declare cameraMove: CreationOptional<string | null>
  declare shotSize: CreationOptional<string | null>
  declare cameraAngle: CreationOptional<string | null>
  declare transition: CreationOptional<string | null>
  declare dialogue: CreationOptional<string | null>
  declare sfx: CreationOptional<string | null>
  declare negativePrompt: CreationOptional<string | null>
  declare promptZh: CreationOptional<string | null>
  declare promptEn: CreationOptional<string | null>
  declare compilerVersion: CreationOptional<string | null>
  declare compiledAt: CreationOptional<Date | null>
  declare firstFrameUrl: CreationOptional<string | null>
  declare lastFrameUrl: CreationOptional<string | null>
  declare firstFrameAssetId: CreationOptional<number | null>
  declare lastFrameAssetId: CreationOptional<number | null>
  declare selectedTakeId: CreationOptional<number | null>
  declare continuityMode: CreationOptional<ContinuityMode>
  declare status: CreationOptional<ShotStatus>
  declare sort: CreationOptional<number>
  declare version: CreationOptional<number>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

VideoShot.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    projectId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    shotNo: { type: DataTypes.INTEGER, allowNull: false },
    code: { type: DataTypes.STRING(16), allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: true },
    durationSec: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 4 },
    actionPrompt: { type: DataTypes.TEXT, allowNull: true },
    cameraMove: { type: DataTypes.STRING(120), allowNull: true },
    shotSize: { type: DataTypes.STRING(64), allowNull: true },
    cameraAngle: { type: DataTypes.STRING(64), allowNull: true },
    transition: { type: DataTypes.TEXT, allowNull: true },
    dialogue: { type: DataTypes.TEXT, allowNull: true },
    sfx: { type: DataTypes.TEXT, allowNull: true },
    negativePrompt: { type: DataTypes.TEXT, allowNull: true },
    promptZh: { type: DataTypes.TEXT, allowNull: true },
    promptEn: { type: DataTypes.TEXT, allowNull: true },
    compilerVersion: { type: DataTypes.STRING(16), allowNull: true },
    compiledAt: { type: DataTypes.DATE, allowNull: true },
    firstFrameUrl: { type: DataTypes.STRING(500), allowNull: true },
    lastFrameUrl: { type: DataTypes.STRING(500), allowNull: true },
    firstFrameAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    lastFrameAssetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    selectedTakeId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    continuityMode: { type: DataTypes.ENUM('chain', 'reference', 'free'), allowNull: false, defaultValue: 'free' },
    status: {
      type: DataTypes.ENUM('draft', 'ready', 'queued', 'generating', 'done', 'failed'),
      allowNull: false,
      defaultValue: 'draft',
    },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'video_shots' },
)

export default VideoShot
