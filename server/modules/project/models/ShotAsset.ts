import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type ShotAssetRole = 'character' | 'costume' | 'scene' | 'prop' | 'pose_ref' | 'first_frame' | 'last_frame'

class ShotAsset extends Model<InferAttributes<ShotAsset>, InferCreationAttributes<ShotAsset>> {
  declare id: CreationOptional<number>
  declare shotId: number
  declare assetId: number
  declare assetVersion: CreationOptional<number>
  declare role: ShotAssetRole
  declare refImageId: CreationOptional<number | null>
  declare weight: CreationOptional<number>
}

ShotAsset.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    shotId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    assetVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    role: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'prop', 'pose_ref', 'first_frame', 'last_frame'),
      allowNull: false,
    },
    refImageId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    weight: { type: DataTypes.DECIMAL(4, 2), allowNull: false, defaultValue: 1 },
  } as any,
  { sequelize, tableName: 'shot_assets', timestamps: false },
)

export default ShotAsset
