import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

class StyleEntry extends Model<InferAttributes<StyleEntry>, InferCreationAttributes<StyleEntry>> {
  declare id: string
  declare source: CreationOptional<string | null>
  declare category: CreationOptional<string | null>
  declare styleName: string
  declare feature: CreationOptional<string | null>
  declare promptZh: CreationOptional<string | null>
  declare promptEn: CreationOptional<string | null>
  declare composition: CreationOptional<string | null>
  declare negative: CreationOptional<string | null>
  declare feasibility: CreationOptional<string | null>
  declare issue: CreationOptional<string | null>
  declare optimization: CreationOptional<string | null>
  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

StyleEntry.init(
  {
    id: { type: DataTypes.STRING(40), primaryKey: true },
    source: { type: DataTypes.STRING(120), allowNull: true },
    category: { type: DataTypes.STRING(80), allowNull: true },
    styleName: { type: DataTypes.STRING(160), allowNull: false },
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
  } as any,
  { sequelize, tableName: 'style_entries' },
)

export default StyleEntry
