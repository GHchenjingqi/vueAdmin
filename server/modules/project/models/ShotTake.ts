import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type TakeStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled' | 'skipped'

class ShotTake extends Model<InferAttributes<ShotTake>, InferCreationAttributes<ShotTake>> {
  declare id: CreationOptional<number>
  declare shotId: number
  declare takeNo: number
  declare provider: CreationOptional<string>
  declare modelKey: CreationOptional<string>
  declare params: CreationOptional<Record<string, unknown> | null>
  declare promptSnapshot: CreationOptional<Record<string, unknown> | null>
  declare status: CreationOptional<TakeStatus>
  declare externalTaskId: CreationOptional<string | null>
  declare videoUrl: CreationOptional<string | null>
  declare coverUrl: CreationOptional<string | null>
  declare durationSec: CreationOptional<number | null>
  declare width: CreationOptional<number | null>
  declare height: CreationOptional<number | null>
  declare costMicros: CreationOptional<number>
  declare errorCode: CreationOptional<string | null>
  declare errorMessage: CreationOptional<string | null>
  declare startedAt: CreationOptional<Date | null>
  declare finishedAt: CreationOptional<Date | null>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

ShotTake.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    shotId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    takeNo: { type: DataTypes.INTEGER, allowNull: false },
    provider: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'local' },
    modelKey: { type: DataTypes.STRING(64), allowNull: false, defaultValue: 'manual' },
    params: { type: DataTypes.JSON, allowNull: true },
    promptSnapshot: { type: DataTypes.JSON, allowNull: true },
    status: {
      type: DataTypes.ENUM('queued', 'running', 'succeeded', 'failed', 'canceled', 'skipped'),
      allowNull: false,
      defaultValue: 'queued',
    },
    externalTaskId: { type: DataTypes.STRING(128), allowNull: true },
    videoUrl: { type: DataTypes.STRING(500), allowNull: true },
    coverUrl: { type: DataTypes.STRING(500), allowNull: true },
    durationSec: { type: DataTypes.INTEGER, allowNull: true },
    width: { type: DataTypes.INTEGER, allowNull: true },
    height: { type: DataTypes.INTEGER, allowNull: true },
    costMicros: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
    errorCode: { type: DataTypes.STRING(64), allowNull: true },
    errorMessage: { type: DataTypes.STRING(500), allowNull: true },
    startedAt: { type: DataTypes.DATE, allowNull: true },
    finishedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'shot_takes' },
)

export default ShotTake
