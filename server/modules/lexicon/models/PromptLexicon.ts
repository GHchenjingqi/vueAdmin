import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

class PromptLexicon extends Model<InferAttributes<PromptLexicon>, InferCreationAttributes<PromptLexicon>> {
  declare id: string
  declare name: string
  declare file: CreationOptional<string | null>
  declare dimensions: CreationOptional<string[]>
  declare usage: CreationOptional<string[]>
  declare entryCount: CreationOptional<number>
  declare sourceType: CreationOptional<'library' | 'style' | 'costume'>
  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

PromptLexicon.init(
  {
    id: { type: DataTypes.STRING(64), primaryKey: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    file: { type: DataTypes.STRING(200), allowNull: true },
    dimensions: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    usage: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    entryCount: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
    sourceType: { type: DataTypes.ENUM('library', 'style', 'costume'), allowNull: false, defaultValue: 'library' },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  { sequelize, tableName: 'prompt_lexicons' },
)

export default PromptLexicon
