import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

export type ProjectAssetRole = 'character' | 'costume' | 'scene' | 'style' | 'prop' | 'reference'

class ProjectAsset extends Model<InferAttributes<ProjectAsset>, InferCreationAttributes<ProjectAsset>> {
  declare id: CreationOptional<number>
  declare projectId: number
  declare assetId: number
  declare assetVersion: CreationOptional<number>
  declare role: ProjectAssetRole
  declare weight: CreationOptional<number>
  declare sort: CreationOptional<number>
  declare locked: CreationOptional<number>
}

ProjectAsset.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    projectId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    assetId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    assetVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    role: {
      type: DataTypes.ENUM('character', 'costume', 'scene', 'style', 'prop', 'reference'),
      allowNull: false,
    },
    weight: { type: DataTypes.DECIMAL(4, 2), allowNull: false, defaultValue: 1 },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    locked: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
  } as any,
  { sequelize, tableName: 'project_assets', timestamps: false },
)

export default ProjectAsset
