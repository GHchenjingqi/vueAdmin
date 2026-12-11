# P2 阶段发布清单

- 日期：2026-12-11
- 分支：`prompt`
- 范围：P2-1 ~ P2-7（资产版本图片继承、草稿图分组、项目版本递增、选定 Take、远程模式切换、导入本地项目、下线旧镜头表入口）

## 一、发布前置结论（先读）

1. 线上仍运行 `prompt-cloud`（`data/db.json` + `uploads`），**没有 MySQL、也没有 `/api/v1/projects` 接口**。
2. 因此本次发布后，前端探测 `/projects` 失败，会自动回落为**本地模式**，项目仍存浏览器 `localStorage`。页面页头会明确显示"本地模式"。
3. "换浏览器、换设备打开同一项目"要等 **P3 切库**后才真正生效；本次发布不改变线上数据形态，也不迁移任何线上数据。
4. P2-7 下线旧镜头表入口的前提已具备：项目工作台已包含一句话生成、编译预览、JSON / CSV 导出；用户旧的镜头表草稿仍可通过项目页的"导入旧草稿"按钮迁移。

## 二、本次代码变更

| 编号 | 内容 | 关键文件 | 验证 |
| --- | --- | --- | --- |
| P2-1 | 资产版本图片继承（既有实现，补单测口径） | `assetService.ts` | 资产服务 8 例 |
| P2-2 | 详情返回已发布图与草稿图两组 | `assetService.ts` | 资产服务 8 例 |
| P2-3 | 绑定/解绑/排序递增 `project.version` | `projectService.ts` | 项目服务 + 编译缓存用例 |
| P2-4 | `selectedTakeId` 与新 `skipped` 状态 | 迁移 `20261211_000001`、模型、`takeService.ts` | 本地 MySQL 字段/枚举已核对 |
| P2-5 | 项目列表/工作台探测远程接口，可用走 API、不可用回落本地 | 新增 `src/utils/projectRepository.ts`、`ProjectList.vue`、`ProjectWorkbench.vue`、`api/project.ts` | 仓储 3 例；后端 `lockSnapshot` 单测 1 例 |
| P2-6 | 本地项目"导入到云端"，标记已导入且重复导入幂等 | `ProjectList.vue`、`projectStore.ts`、`api/project.ts` | 导入映射 4 例 |
| P2-7 | 侧栏移除"镜头表"，旧地址重定向到项目列表 | `FrontLayout.vue`、`router/index.ts`、`ShotTable.vue`（标注弃用） | 路由/构建验证 |

> 为让远程模式真正可用，后端 `updateProject` 补了 `lockSnapshot` 入参；前端列表响应类型从通用的 `rows` 修正为服务端实际返回的 `list`。

## 三、发布前检查（按顺序，全部通过才发布）

```powershell
npm run sync:cloud-data                       # 1. 先把线上真实数据拉回本地，禁止带本地测试数据发布
npm run typecheck                             # 2. 前端类型检查
npm --prefix server run typecheck             # 3. 后端类型检查
npm run lint                                  # 4. 前端 ESLint
npm run test                                  # 5. 根测试（允许已知 7 项 workflowEngine 基线失败）
npm --prefix server run test                  # 6. 后端测试（同上基线）
npm run build                                 # 7. 必须在原生 Windows PowerShell 执行
git checkout -- src/components.d.ts           # 8. 若构建污染了生成文件，还原后再确认 typecheck
cp -r dist/. prompt-cloud/client/             # 9. 覆盖式同步，不要 rm -rf client
```

**数据核对基线**（发布前本地 `prompt-cloud/data/db.json` 必须与线上一致）：

- prompts `368`、users `6`、images `1646`、categories `16`、favorites `12`
- 普通提示词 `61`、姿势 `288`、专题 `3`、角色库 `3`
- 服饰键 `23`

**目录体积**：`prompt-cloud` 约 937MB 时发布易 `ECONNRESET`。发布前临时移出 `client/assets`、`data/backups`、`data/archive`，构建同步后体积约 666MB，发布成功再恢复。

## 四、发布动作

按既有托管发布流程发布 `prompt-cloud`（前端静态资源来自 `prompt-cloud/client`）。本次**不切库、不停 `prompt-cloud`、不改线上 `db.json`**。

## 五、发布后验证清单

- [ ] 线上数据条数与发布前完全一致（零丢失），上述基线逐项核对。
- [ ] 统计接口与提示词广场、角色库、服饰库等核心页面正常。
- [ ] 侧边栏只剩一个"项目"入口，"镜头表"已消失。
- [ ] 直接访问 `/portal/shots` 会跳转到 `/portal/projects`。
- [ ] 项目列表页页头显示"本地模式"；"导入到云端"按钮**不显示**（线上无 `/projects`）。
- [ ] 项目工作台一句话生成仍可用：输入"一只猴子，跳到树上摘桃子"→ 生成 4 镜、14 秒，猴子锚定且不穿汉服。
- [ ] 浏览器控制台 0 报错。

## 六、风险与回滚

| 风险 | 处置 |
| --- | --- |
| 用户习惯旧镜头表入口 | 旧地址自动跳转项目页；旧草稿通过项目页"导入旧草稿"按钮迁移，数据不丢 |
| 远程模式未生效 | 预期行为，等 P3 切库后自动探测生效；本地模式功能完整 |
| 发布后数据异常 | 优先用服务端恢复接口 `POST /prompt/data/backups/:name/restore` 或本地 `data/archive` 快照；前端回滚用上一版本 `dist` |
| 发布包过大失败 | 按第三节临时移出三个大目录后重发，成功后恢复 |

## 七、已知基线问题（非本次引入）

- `workflowEngine.test.ts` 7 例失败，长期存在，与 P2 改动无关。
- `components.d.ts` 在构建时可能被加入 `ElCascader` 声明并引发一批 `CascaderOption` 报错；还原该生成文件后再跑类型检查即可通过。
