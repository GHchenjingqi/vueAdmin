import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

class CostumeEntry extends Model<InferAttributes<CostumeEntry>, InferCreationAttributes<CostumeEntry>> {
  declare id: string
  declare slug: CreationOptional<string | null>
  declare era: string
  declare years: CreationOptional<string | null>
  declare gender: CreationOptional<string | null>
  declare group: CreationOptional<string | null>
  declare scene: CreationOptional<string | null>
  declare style: CreationOptional<string | null>
  declare form: CreationOptional<string | null>
  declare promptZh: CreationOptional<string | null>
  declare promptEn: CreationOptional<string | null>
  declare negativeZh: CreationOptional<string[]>
  declare negativeEn: CreationOptional<string[]>
  declare anchors: CreationOptional<string[]>
  declare avoid: CreationOptional<string[]>
  declare seasonal: CreationOptional<number>
  declare season: CreationOptional<string | null>
  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

CostumeEntry.init(
  {
    id: { type: DataTypes.STRING(120), primaryKey: true },
    slug: { type: DataTypes.STRING(120), allowNull: true },
    era: { type: DataTypes.STRING(40), allowNull: false },
    years: { type: DataTypes.STRING(60), allowNull: true },
    gender: { type: DataTypes.STRING(20), allowNull: true },
    group: { type: DataTypes.STRING(80), allowNull: true },
    scene: { type: DataTypes.STRING(80), allowNull: true },
    style: { type: DataTypes.STRING(120), allowNull: true },
    form: { type: DataTypes.STRING(200), allowNull: true },
    promptZh: { type: DataTypes.TEXT, allowNull: true },
    promptEn: { type: DataTypes.TEXT, allowNull: true },
    negativeZh: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    negativeEn: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    anchors: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    avoid: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    seasonal: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    season: { type: DataTypes.STRING(20), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'costume_entries' },
)

export default CostumeEntry
