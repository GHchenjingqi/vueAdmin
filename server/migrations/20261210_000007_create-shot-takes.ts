import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * 生成结果：shot_takes
 * P2 只建表 + 状态流转骨架，真实模型适配/worker 留 P7。
 * costMicros 用 BIGINT UNSIGNED，JS 侧以整数微元存取避免浮点误差（P0 评审）。
 */
export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.createTable('shot_takes', {
    id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
    shotId: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, comment: '镜头 ID' },
    takeNo: { type: DataTypes.INTEGER, allowNull: false, comment: '第几次生成' },
    provider: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'local', comment: '提供方' },
    modelKey: { type: DataTypes.STRING(64), allowNull: false, defaultValue: 'manual', comment: '模型标识' },
    params: { type: DataTypes.JSON, allowNull: true, comment: '生成参数' },
    promptSnapshot: { type: DataTypes.JSON, allowNull: true, comment: '提交时编译快照' },
    status: {
      type: DataTypes.ENUM('queued', 'running', 'succeeded', 'failed', 'canceled'),
      allowNull: false,
      defaultValue: 'queued',
      comment: '任务状态',
    },
    externalTaskId: { type: DataTypes.STRING(128), allowNull: true, comment: '第三方任务 ID' },
    videoUrl: { type: DataTypes.STRING(500), allowNull: true, comment: '成片地址' },
    coverUrl: { type: DataTypes.STRING(500), allowNull: true, comment: '封面' },
    durationSec: { type: DataTypes.INTEGER, allowNull: true },
    width: { type: DataTypes.INTEGER, allowNull: true },
    height: { type: DataTypes.INTEGER, allowNull: true },
    costMicros: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '成本（微元）' },
    errorCode: { type: DataTypes.STRING(64), allowNull: true },
    errorMessage: { type: DataTypes.STRING(500), allowNull: true },
    startedAt: { type: DataTypes.DATE, allowNull: true },
    finishedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: true },
    updatedAt: { type: DataTypes.DATE, allowNull: true },
  })
  await queryInterface.addIndex('shot_takes', ['shotId', 'takeNo'], { name: 'uk_take_shot_no', unique: true })
  await queryInterface.addIndex('shot_takes', ['shotId', 'status'], { name: 'idx_takes_shot_status' })
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.removeIndex('shot_takes', 'idx_takes_shot_status')
  await queryInterface.removeIndex('shot_takes', 'uk_take_shot_no')
  await queryInterface.dropTable('shot_takes')
}
