import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

/** 资产版本快照：不可变，发布时新增，资产 currentVersion 指向最新生效版本 */
class AssetVersion extends Model<InferAttributes<AssetVersion>, InferCreationAttributes<AssetVersion>> {
  declare id: CreationOptional<number>
  declare assetId: number
  declare version: number
  declare snapshot: Record<string, unknown>
  declare changeNote: CreationOptional<string | null>
  declare createdBy: number

  declare readonly createdAt: CreationOptional<Date>
}

AssetVersion.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false },
    snapshot: { type: DataTypes.JSON, allowNull: false },
    changeNote: { type: DataTypes.STRING(255), allowNull: true },
    createdBy: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  {
    sequelize,
    tableName: 'asset_versions',
    timestamps: true,
    updatedAt: false,
  },
)

export default AssetVersion
