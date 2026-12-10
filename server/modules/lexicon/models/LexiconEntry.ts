import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

class LexiconEntry extends Model<InferAttributes<LexiconEntry>, InferCreationAttributes<LexiconEntry>> {
  declare id: CreationOptional<number>
  declare libraryId: string
  declare no: number
  declare dimension: string
  declare item: string
  declare feature: CreationOptional<string | null>
  declare promptZh: CreationOptional<string | null>
  declare promptEn: CreationOptional<string | null>
  declare pairing: CreationOptional<string | null>
  declare negative: CreationOptional<string | null>
  declare fix: CreationOptional<string | null>
  declare videoOnly: CreationOptional<number>
  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

LexiconEntry.init(
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    libraryId: { type: DataTypes.STRING(64), allowNull: false },
    no: { type: DataTypes.INTEGER, allowNull: false },
    dimension: { type: DataTypes.STRING(120), allowNull: false },
    item: { type: DataTypes.STRING(300), allowNull: false },
    feature: { type: DataTypes.TEXT, allowNull: true },
    promptZh: { type: DataTypes.TEXT, allowNull: true },
    promptEn: { type: DataTypes.TEXT, allowNull: true },
    pairing: { type: DataTypes.TEXT, allowNull: true },
    negative: { type: DataTypes.TEXT, allowNull: true },
    fix: { type: DataTypes.TEXT, allowNull: true },
    videoOnly: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'lexicon_entries' },
)

export default LexiconEntry
