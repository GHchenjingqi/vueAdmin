# P0-1：现有 MySQL schema 与计划 DDL 差异评审

核对对象：`server/migrations/`（51 个迁移）、`server/modules/prompt/models/`、`server/config/database.ts`、`server/routes/index.ts`、`server/app.ts`、`server/scripts/migrate.ts`。

## 结论

计划的 9 张新表 DDL **字段设计可用**，但要按项目现有约定改写为 Sequelize 迁移文件后才能落地。以下 6 处必须调整：

| #   | 计划原文                       | 项目实际约定                                                                                                       | 处理方式                                                                           |
| --- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 1   | 附录 A 直接给 `.sql`           | 迁移是 `server/migrations/YYYYMMDD_NNNNNN_*.ts`，导出 `up(queryInterface)` / `down(queryInterface)`，由 Umzug 执行 | 每个新表写成 TS 迁移，`down` 中按逆序 `removeIndex/removeColumn/dropTable`         |
| 2   | DDL 显式 `createdAt/updatedAt` | `config/database.ts` 设 `timestamps: true`、模型自动补两列；迁移文件中仍需手写列定义                               | 保留 DDL 中的时间列；模型文件不再重复声明                                          |
| 3   | DDL 用蛇形/驼峰混合命名        | `freezeTableName: true`、`underscored: false`，现有 `prompts` 用 `categoryIds`、`characterAnchor` 等驼峰           | 全部字段统一驼峰，表名保持计划中的蛇形复数                                         |
| 4   | 计划 API 写 `/api/v1/assets`   | `app.ts:154` 已统一 `app.use('/api/v1', apiRoutes)`                                                                | 路由模块内只写 `/assets`，不再重复前缀                                             |
| 5   | 图片 `url` 假定对象存储        | 现有上传走 `server/uploads` + `/uploads` 静态目录（P0 决策：视频存储推迟）                                         | `asset_images.url` 先存本地路径，`source` 记 `imported/upload`；对象存储留 P7 适配 |
| 6   | `ownerId` 未说明来源           | 现有 `server/models/User.ts` 已有用户主键；`billing` 有 `Subscription`/`Usage`                                     | `ownerId` 指向现有 `users.id`；额度直接复用 billing，不新建表                      |

## 字段级注意点

- `visual_assets.legacyPromptId` 与 `video_projects.legacyPromptId` 都设唯一键：迁移前须确认一条旧提示词不会被映射成两种资产。计划 7.1 里 `type=character`→角色、`type=single+costumeKey`→服装、`type=single+姿势分类`→姿势，三者互斥，可行。
- `asset_versions.snapshot` 为 JSON：MySQL 5.7+ / MariaDB 10.2+ 支持；同机 `docker-compose.yml` 用的是 MySQL 8，无问题。
- `shot_takes.costMicros BIGINT UNSIGNED`：Sequelize 映射为 `DataTypes.BIGINT.UNSIGNED`，JavaScript 侧金额计算需用 `BigInt` 或整数微元，避免浮点误差。
- `video_shots.durationSec` 与现有 `shotTable.ts` 的 `normalizeSeconds(1..30)` 一致；迁移导入时沿用同一校验。
- `asset_images.role` 的 11 个枚举值需与 P6 的 `usage` 映射表一一对应（见计划 4.1）。`char-view` 按 `sort` 拆成三视图，需迁移脚本显式处理。
- 索引命名沿用现有 `idx_ps_prompt_order` / `uk_asset_version` 风格；新表索引建议 `idx_assets_type_status`、`uk_assets_code` 等，与计划一致。

## 迁移文件实际编号（P0 建议 → 实作调整）

按阶段落地顺序 lexicons(P5) 早于项目域(P2)，实际编号如下；Umzug 按文件名排序执行，编号必须唯一：

```
20261210_000001_create-visual-assets.ts        # P1: visual_assets + asset_versions
20261210_000002_create-asset-images.ts         # P1: asset_images
20261210_000003_create-character-profiles.ts   # P1: character_profiles
20261210_000004_create-lexicons.ts             # P5: prompt_lexicons + lexicon_entries + costume_entries + style_entries
20261210_000005_create-video-projects.ts       # P2: video_projects + project_assets
20261210_000006_create-video-shots.ts          # P2: video_shots + shot_assets
20261210_000007_create-shot-takes.ts           # P2: shot_takes
20261210_000008_create-model-and-templates.ts  # P7: model_profiles + prompt_templates（未建）
```

每个文件必须可独立 `up`，`down` 严格逆序，保证 P6 迁移失败可逐个回滚。
P2 实作调整：`video_shots.promptZh/promptEn` 用 `TEXT` 替代计划 DDL 的 `MEDIUMTEXT`（Sequelize DataTypes 无此类型，TEXT 64KB 足够）。

## P6 前置补齐项（dry-run 发现）

- **上传文件同步**：`scripts/sync-cloud-data.mjs` 只拉 `db.json`，不拉 `prompt-cloud/uploads/` 实体文件。本地 1551 个 vs 线上记录 1647 条，差 96 个。P6 切换前需新增文件级同步（或 rsync / 打包下载），并对账文件 SHA1。
- **服装资产去重**：`visual_assets.legacyPromptId` 的唯一键不能直接存服装提示词 ID——4 个 `costumeKey` 各有 2 条提示词。服装资产用 `costumeKey` 作为身份，来源提示词 ID 存到 `sourcePromptIds` 数组（JSON 字段），`legacyPromptId` 留空或存首条。
