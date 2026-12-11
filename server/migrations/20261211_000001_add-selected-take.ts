import type { QueryInterface } from 'sequelize'
import { DataTypes } from 'sequelize'

/**
 * P2-4：镜头记录当前选定的生成记录；Take 状态补充 skipped。
 * 只加字段与扩展枚举，不改动既有 Take 的业务数据。
 */

const STATUS_COLUMN = (withSkipped: boolean) =>
  `ENUM('queued', 'running', 'succeeded', 'failed', 'canceled'${withSkipped ? ", 'skipped'" : ''}) NOT NULL DEFAULT 'queued' COMMENT '任务状态'`

export async function up(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.addColumn('video_shots', 'selectedTakeId', {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    comment: '当前选定的生成记录 ID',
  })
  await queryInterface.sequelize.query(`ALTER TABLE shot_takes MODIFY COLUMN status ${STATUS_COLUMN(true)}`)
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.sequelize.query(`UPDATE shot_takes SET status = 'canceled' WHERE status = 'skipped'`)
  await queryInterface.sequelize.query(`ALTER TABLE shot_takes MODIFY COLUMN status ${STATUS_COLUMN(false)}`)
  await queryInterface.removeColumn('video_shots', 'selectedTakeId')
}
