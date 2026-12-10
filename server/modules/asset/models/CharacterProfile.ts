import { DataTypes, Model, CreationOptional, InferAttributes, InferCreationAttributes } from 'sequelize'
import sequelize from '../../../config/database.js'

/** 角色扩展档案：与 visual_assets(type=character) 一对一 */
class CharacterProfile extends Model<InferAttributes<CharacterProfile>, InferCreationAttributes<CharacterProfile>> {
  declare assetId: number
  declare gender: CreationOptional<'female' | 'male' | 'unknown'>
  declare ageRange: CreationOptional<string | null>
  declare identity: CreationOptional<string | null>
  declare bodyType: CreationOptional<string | null>
  declare faceFeatures: CreationOptional<string | null>
  declare hair: CreationOptional<string | null>
  declare makeup: CreationOptional<string | null>
  declare forbidden: CreationOptional<unknown[] | null>
  declare consistencyPrompt: CreationOptional<string | null>
  declare loraKey: CreationOptional<string | null>

  declare readonly createdAt: CreationOptional<Date>
  declare readonly updatedAt: CreationOptional<Date>
}

CharacterProfile.init(
  {
    assetId: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true },
    gender: { type: DataTypes.ENUM('female', 'male', 'unknown'), allowNull: false, defaultValue: 'unknown' },
    ageRange: { type: DataTypes.STRING(32), allowNull: true },
    identity: { type: DataTypes.STRING(120), allowNull: true },
    bodyType: { type: DataTypes.STRING(120), allowNull: true },
    faceFeatures: { type: DataTypes.TEXT, allowNull: true },
    hair: { type: DataTypes.TEXT, allowNull: true },
    makeup: { type: DataTypes.TEXT, allowNull: true },
    forbidden: { type: DataTypes.JSON, allowNull: true },
    consistencyPrompt: { type: DataTypes.TEXT, allowNull: true },
    loraKey: { type: DataTypes.STRING(64), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  } as any,
  {
    sequelize,
    tableName: 'character_profiles',
  },
)

export default CharacterProfile
