# API 契约（P0 定稿）

所有路径由 `server/app.ts:154` 统一挂 `/api/v1`，下列路径为模块内相对路径。
认证沿用现有 `authMiddleware`；写操作按现有惯例加 `quotaGuard` 与 `validate`。
响应格式沿用 `{ code: 0, data: ... }`；分页沿用 `{ list, total, page, pageSize }`。

## 资产 `/assets`

| 方法   | 路径                          | 说明                                                      | 权限                    |
| ------ | ----------------------------- | --------------------------------------------------------- | ----------------------- |
| GET    | `/assets`                     | 列表：`type / keyword / status / owner / page / pageSize` | public 可读，其余需登录 |
| POST   | `/assets`                     | 创建资产，返回 `assetId` + `code`                         | 登录                    |
| GET    | `/assets/:id`                 | 详情：当前版本 + 图片组 + 角色档案                        | public 可读元数据       |
| PATCH  | `/assets/:id`                 | 改基础信息                                                | 仅 owner                |
| DELETE | `/assets/:id`                 | 软删除                                                    | 仅 owner                |
| POST   | `/assets/:id/images`          | 追加图片（multipart，复用现有 upload）                    | 仅 owner                |
| DELETE | `/assets/:id/images/:imageId` | 删除图片                                                  | 仅 owner                |
| POST   | `/assets/:id/publish`         | 生成新版本并置 active                                     | 仅 owner                |
| GET    | `/assets/:id/versions`        | 版本列表                                                  | 登录                    |

## 项目 `/projects`

| 方法   | 路径                            | 说明                                   |
| ------ | ------------------------------- | -------------------------------------- |
| GET    | `/projects`                     | 我的项目列表，支持 `status` 筛选       |
| POST   | `/projects`                     | 新建项目，自动生成 `PJ-YYYYMMDD-NNN`   |
| GET    | `/projects/:id`                 | 详情，`with=shots,assets` 控制关联     |
| PATCH  | `/projects/:id`                 | 改项目信息/状态，带 `version` 做乐观锁 |
| DELETE | `/projects/:id`                 | 软删除                                 |
| POST   | `/projects/:id/assets`          | 绑定资产并锁定 `assetVersion`          |
| DELETE | `/projects/:id/assets/:assetId` | 解绑                                   |
| POST   | `/projects/:id/shots`           | 新增镜头，`shotNo` 自动递增            |
| POST   | `/projects/:id/shots/reorder`   | 批量排序，body 为 `[{ shotId, sort }]` |
| POST   | `/projects/import-lock`         | 导入旧 localStorage ShotLock 快照      |

## 镜头 `/shots`

| 方法   | 路径                              | 说明                                     |
| ------ | --------------------------------- | ---------------------------------------- |
| PATCH  | `/shots/:id`                      | 改镜头，2 秒防抖由前端控制；带 `version` |
| DELETE | `/shots/:id`                      | 删除镜头                                 |
| POST   | `/shots/:id/compile`              | 单镜编译，返回 `CompiledShot`            |
| POST   | `/shots/:id/takes`                | 提交生成（P7）                           |
| POST   | `/shots/:id/takes/:takeId/select` | 选定为镜头成片（P7）                     |

## 编译 `/compile`

| 方法 | 路径                    | 说明                                                                            |
| ---- | ----------------------- | ------------------------------------------------------------------------------- |
| POST | `/projects/:id/compile` | 全量编译，返回 `{ projectId, compilerVersion, shots: CompiledShot[] }`          |
| POST | `/shots/:id/compile`    | 单镜编译，返回 `CompiledShot`；命中 project.version 缓存时多一个 `cached: true` |

`CompiledShot` 契约（与计划 5.3 一致，2026-12-12 P1-4 对齐）：

```ts
interface CompiledShot {
  promptZh: string
  promptEn: string
  negativeZh: string
  negativeEn: string
  params: Record<string, unknown>
  references: Array<{ assetId: number; assetCode: string; role: string; imageId: number; url: string; weight: number }>
  warnings: string[]
  trace: { assetCodes: string[]; lexiconKeys: string[]; templateId?: number; modelKey?: string }
  timecode: { start: string; end: string }
}
```

注意区分：`CompiledShot.negativeZh` 是**编译产物的负向词**（拼接质量基底/服饰/资产/模板/本镜而来）；镜头实体上的 `negativePrompt` 是**用户输入的原始负向词**，两者不同名、不可互换。

## 词条与模型（P5 / P7）

| 方法 | 路径                     | 阶段                                     |
| ---- | ------------------------ | ---------------------------------------- |
| GET  | `/lexicons`              | P5                                       |
| GET  | `/lexicons/:key/entries` | P5                                       |
| GET  | `/costumes`              | P5，支持 `era / gender / scene / season` |
| GET  | `/styles`                | P5                                       |
| GET  | `/model-profiles`        | P7                                       |

## 兼容层

- 现有 `/portal/*` 与 `/prompt/*` 全部保留，旧前端不受影响。
- `POST /portal/prompts` 收到 `type=character` → 内部转 `assetService.create`，响应补 `assetId` / `assetCode`。
- `type=character-pose` → `prompt_templates` + 示例资产，响应补 `templateId`。
- 旧路由 `/portal/characters`、`/portal/shots` 由前端 301 到 `/portal/assets?type=character`、`/portal/projects`。

## 乐观锁约定

PATCH 请求带 `version`（整数，从 1 起），服务端比对失败返回 `code: 409` + `{ currentVersion, latestUpdatedAt }`，前端提示刷新。
版本字段在 `video_projects` / `video_shots` 上需新增（计划 DDL 未列出，P2 建表时补 `version INT NOT NULL DEFAULT 1`）。
