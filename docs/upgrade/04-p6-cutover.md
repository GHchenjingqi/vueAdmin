# P6 数据迁移与线上切换 Runbook

适用版本：2026-12-10（P0/P1/P2/P5/P6 本地完成）
目标：把 `prompt-cloud` 的 JSON 数据一次性迁移到同机 MySQL `vue_admin`，下线 JSON 单文件服务，保留原社区前台能力。
原则：**只读窗口、一次性切换、不做双写；任何对账失败立即停止。**

## 1. 已确认前提

| 项       | 结论                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------- |
| MySQL    | 同机 3306，库 `vue_admin`；项目 `.env` 中 root/root 已过期，执行迁移时用 `DB_PASSWORD` 覆盖为机器实际密码 |
| 线上数据 | 分享码 `RZIJYISE44`；`npm run sync:cloud-data` 可拉取真实 `db.json`                                       |
| 用户决定 | `prompt-cloud` 下线；288 条姿势全部迁移并标 `needsReview`；不做长期双写                                   |
| 回滚方式 | 保留 `output/migration/snapshot-*.json` + `prompt-cloud/uploads` 归档；必要时重新部署 `prompt-cloud`      |

### 1.1 线上切换的硬前提（未满足，阻塞）

| 项       | 现状                                                                         | 影响                                          |
| -------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| 托管环境 | 线上分享链接跑在 WorkBuddy 托管沙箱，只提供静态站点 + 单进程 Node            | 沙箱内**没有 MySQL 实例**，`server/` 连不上库 |
| 数据库   | 本机 3306 可用，但沙箱无法回连本机 3306                                      | 迁移结果无法直接被线上进程使用                |
| 结论     | 数据迁移与本地演练已完成，**线上切换需先确定可承载 Node + MySQL 的运行环境** | 两条路径见 1.2                                |

### 1.2 切换路径二选一

- **路径 A（推荐）**：准备一台云主机（2C4G 起）+ 云数据库 MySQL 8，部署 `server/` 并反代域名；迁移脚本指向该库执行 `--apply`，前端 `VITE_API_BASE` 指向新域名后发布。
- **路径 B（过渡）**：线上继续跑 `prompt-cloud`（JSON），MySQL 版本地/内网并行验证，等环境就绪再一次性切换；期间 `prompt-cloud` 仍是唯一写入方，不双写。

## 2. 迁移前检查清单

```bash
cd D:/codes/web
npm run sync:cloud-data
node scripts/sync-cloud-uploads.mjs --dry-run
node scripts/migrate-cloud-to-mysql.mjs --dry-run
```

必须满足：

- 提示词 368 / 图片 1646 / 用户 6 / 收藏 12 / 资产 314 / 版本 314
- uploads 清单 1647 个文件全部存在（本地可能多于清单，属历史遗留文件，可保留）
- `plan-*.json` 的 warnings 为 0
- 迁移前对账报告归档到 `output/migration/`

## 3. 表结构准备

在**空白目标库**执行（目标库已有业务数据时禁止继续）：

```bash
DB_PASSWORD=<actual> npm --prefix server run migrate
DB_PASSWORD=<actual> node scripts/migrate-cloud-to-mysql.mjs --apply
DB_PASSWORD=<actual> node scripts/migrate-cloud-to-mysql.mjs --verify
```

`--apply` 的行为：

- 单一事务写入；任一步失败整体回滚
- 不修改源 `prompt-cloud/data/db.json`
- 清空并重建目标库中的分类/平台种子（非用户数据），按线上快照精确落库
- 写入：用户 6、角色 2、用户角色 6、分类 16、平台 10、提示词 368、图片 1646、步骤 3、收藏 12
- 写入：资产 314、版本 314、资产图片 1536、角色档案 3、项目 1、镜头 3、模板 2
- 写入：词条库 7、素材词条 318、服饰词条 262、风格词条 148

## 4. 本地验证结果（2026-12-10）

| 项               | 结果                                                           |
| ---------------- | -------------------------------------------------------------- |
| dry-run          | 六项对账全绿；uploads 补齐前为 1551/1647，补齐后清单内全部存在 |
| apply            | 事务提交成功；六项对账全绿                                     |
| verify           | 19 张目标表数量全部一致，四张核心表校验和通过                  |
| 回滚演练         | 事务内清空全部 20 张表后 rollback，20 张表计数完整恢复         |
| 服务端 typecheck | 通过                                                           |
| 服务端测试       | 382 通过；7 项 `workflowEngine.test.ts` 失败为既有基线问题     |

### 4.1 本地复验（2026-12-12，C-3 收口）

隔离库 `vue_admin_cutover_test`（同机 3306，新建空库，未触碰正在使用的 `vue_admin`），凭据用环境变量覆盖、不写回仓库：

```powershell
$env:DB_NAME='vue_admin_cutover_test'; $env:DB_PASSWORD='<本机实际密码>'
npm --prefix server run migrate
node scripts/sync-cloud-uploads.mjs --dry-run
node scripts/migrate-cloud-to-mysql.mjs --dry-run
node scripts/migrate-cloud-to-mysql.mjs --apply
node scripts/migrate-cloud-to-mysql.mjs --verify
```

| 项             | 结果                                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| uploads 前提   | 清单 1647 个文件全部存在（本地 1659 个，多出的 12 个为历史遗留，保留不动）                                                               |
| dry-run        | 七项对账全绿（prompts 368 / images 1646 / users 6 / favorites 12 / assets 314 / versions 314 / uploads 1647）                            |
| migrate        | 17 个迁移全部执行，含本批新增 `20261212_000001_asset-draft-image-baseline`                                                               |
| apply          | 事务提交；写入资产 314、版本 314、资产图片 1536、角色档案 3、项目 1、镜头 3、模板 2、词条 7/318/262/148                                  |
| verify         | 19 张表数量逐项一致                                                                                                                      |
| 回填迁移真实性 | 在「已有 1536 条 v1 图片」的库上重跑该迁移，生成 314 个资产 × 1536 行草稿基线，主图唯一、无重复行；再跑一次行数不变（`NOT EXISTS` 幂等） |

复验结论：**runbook 的 dry-run / apply / verify 三步在真实 MySQL 8.4 上全绿**，本批新增的回填迁移不依赖空库顺序，存量库直接执行即可生效且可重复执行。

校验和口径（避免误报）：

- 两侧都先按 `id` 升序再取摘要（`db.json` 的数组顺序不保证按 id）。
- 两侧都转成“按列顺序的数组元组”后哈希，不直接哈希行对象（对象键序不同会误报）。
- `prompts.viewCount` 不参与校验：它是浏览量计数器，任何一次详情访问都会 +1。
- 本地 `--verify` 时这 6 条提示词 `viewCount` 比快照各高 1–2，来源是冒烟请求 `/portal/prompts/:id`，属正常写入。

## 5. 只读窗口切换步骤

1. 公告维护窗口，停止 `prompt-cloud` 新写入（关闭投稿/上传/后台编辑；只读页面可暂留）。
2. 再次执行 `npm run sync:cloud-data` 与 `node scripts/sync-cloud-uploads.mjs`，确认实体文件无缺口。
3. 归档当前 `prompt-cloud/data/db.json`、`prompt-cloud/data/archive/`、`prompt-cloud/uploads/` 到带时间戳目录；保留至少 7 天。
4. 在空白 MySQL 库完成第 3 节迁移与 verify。
5. 启动 MySQL 版后端（`server/`），用 5199 等隔离端口做冒烟；通过后再切正式端口/反代。
6. 冒烟清单：

   先跑自动化五步冒烟（新建 → 传图 → 发布 → 绑定 → 编译，只写 `SMOKE-` 前缀数据并自清理）：

   ```bash
   cd server
   DB_NAME=<目标库> DB_PASSWORD=<实际密码> npx tsx scripts/smoke-portal-asset-flow.ts
   ```

   期望 `32 通过 / 0 失败`；覆盖发布结转草稿基线、无图发布被拒、排序不改图片 id、编译产物含资产锚定词/负向词/参考图、台词不进提示词。

   再人工核对以下接口：
   - `/api/v1/portal/categories?scope=pose|collection|character`
   - `/api/v1/portal/prompts?scope=`（普通）/ `pose` / `collection` / `character`
   - 详情：角色库、专题、角色+姿势、普通提示词各 1 条
   - `/api/v1/portal/costume-effects`
   - `/api/v1/lexicons`、`/costumes`、`/styles`
   - 登录、我的投稿、收藏、上传

7. 观察 30 分钟，确认无写入异常后解除只读。

## 6. 回滚

**触发条件**：任一冒烟失败、六项对账不一致、页面出现数据缺失。

1. 立即把反代/分享入口切回 `prompt-cloud` 只读实例（如尚未下线）或停止新写入。
2. 若 MySQL 库需要重来：在空白库重新执行 `migrate` + `migrate-cloud-to-mysql.mjs --apply`。
3. 若需恢复 JSON 服务：用 `output/migration/snapshot-<时间戳>.json` 覆盖 `prompt-cloud/data/db.json`，用归档的 `uploads` 恢复实体文件，重新部署 `prompt-cloud`。
4. 回滚后用 `--verify` 或原对账报告复核 368/1646/6/12/314/314 六项。

## 7. 已知风险与处理

| 风险                            | 处理                                                                                                                                                                                                                          |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.env` 密码错误                 | 迁移与启动命令统一用 `DB_PASSWORD` 覆盖；不要把本机密码写进仓库                                                                                                                                                               |
| `JWT_SECRET` 未配置             | 代码已无默认密钥，非测试环境读到空值或不足 32 位会拒绝启动。部署前执行 `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` 写入 `server/.env`；换密钥会让已签发 token 全部失效，需在切流窗口内一次完成 |
| 本地 uploads 比清单多 12 个文件 | 不删除；只保证清单内文件存在                                                                                                                                                                                                  |
| 288 条姿势语义不准              | 资产 `needsReview=1`；上线后抽检 10%，使用批量改 role 工具修正                                                                                                                                                                |
| `prompt_templates` 槽位自动转义 | 仅 `【正面/侧面/侧身】` 固定映射为 `{{facing}}`，其余中文槽位按原标签生成；P4/P7 再细化                                                                                                                                       |
| 高级字段接口缺失                | P6 已补 `negativePrompt`/`costumeKey`/`relatedIds` 与角色库/专题/角色+姿势读写                                                                                                                                                |
| 包体优化                        | P5 已把词条上云脚本与前端兼容层落地；静态包删除仍待 P4 前确认                                                                                                                                                                 |
