import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type AssetImageRole =
  'turnaround_front' | 'turnaround_side' | 'turnaround_back' | 'costume' | 'hairstyle' | 'expression' | 'prop' | 'pose_ref' | 'scene_ref' | 'result' | 'other'

class AssetImage extends Model<InferAttributes<AssetImage>, InferCreationAttributes<AssetImage>> {
  declare id: CreationOptional<number>
  declare assetId: number
  declare version: CreationOptional<number>
  declare role: CreationOptional<AssetImageRole>
  declare url: string
  declare filePath: CreationOptional<string | null>
  declare width: CreationOptional<number | null>
  declare height: CreationOptional<number | null>
  declare sort: CreationOptional<number>
  declare isPrimary: CreationOptional<number>
  declare source: CreationOptional<'upload' | 'generated' | 'imported'>
  declare meta: CreationOptional<Record<string, unknown> | null>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

AssetImage.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    role: {
      type: DataTypes.ENUM(
        'turnaround_front',
        'turnaround_side',
        'turnaround_back',
        'costume',
        'hairstyle',
        'expression',
        'prop',
        'pose_ref',
        'scene_ref',
        'result',
        'other',
      ),
      allowNull: false,
      defaultValue: 'other',
    },
    url: { type: DataTypes.STRING(500), allowNull: false },
    filePath: { type: DataTypes.STRING(500), allowNull: true },
    width: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    height: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    isPrimary: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    source: { type: DataTypes.ENUM('upload', 'generated', 'imported'), allowNull: false, defaultValue: 'upload' },
    meta: { type: DataTypes.JSON, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  {
    sequelize,
    tableName: 'asset_images',
  },
)

export default AssetImage
