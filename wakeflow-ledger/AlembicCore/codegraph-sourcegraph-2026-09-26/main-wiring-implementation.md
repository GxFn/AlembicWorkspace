# Main SourceGraph 必要接线与验证（2026-09-26）

基线：Main `main@d055441`，消费已提交 Core `9cf3ca2` 的稳定 dist。按授权仅修改 Main 两个文件；没有修改 Core / Plugin / Agent、vendor、安装缓存或指针，没有运行 build，也没有 commit。所有验证进程已结束，产品与测试已冻结，交主审独立检查、构建并提交。

## 实现范围

- `Alembic/lib/recipe-pipeline/generate/execution/AiDimensionPreparation.ts:97`：在获取 taskManager 后、依赖图与 artifact 的异步读取前，捕获一次已有 session 的 AbortSignal；调用 SourceGraph 和返回 preparation 均使用原对象。
- 同文件 `:177`：通过已有 `resolveProjectScopeAnalysisContext(container)` 取得实际 WorkspaceResolver / 注册表 descriptor。仅 SourceGraph 的 projectRoot 使用真实 controlRoot（无 descriptor 时保留原 projectRoot），并原样传递完整 descriptor；没有从文件列表合成 scope，也没有筛掉声明的外部 folder。
- 同文件 `:183`：在既有 lifecycle.catchUpOnStartup 传入 `codeGraph: {dataRoot}` 与该 signal；移除仓储 constructor 参数的冗余断言。仓储仍经既有 getCoreRepositoryBundle 创建和缓存，SQLite 连接所有权未变。
- 同文件 `:194`：取消不再进入普通失败降级，记录取消分类及原原因后向上抛出；非取消失败仍返回 null。原 workflow projectRoot / dataRoot、认证 carrier 和计数 evidence 开关保持不变。
- `Alembic/test/unit/ProjectContextCertifiedAdapters.test.ts:56`、`:112`、`:177`：新增三个行为用例，公共入口均为真实 prepareAiDimensionPipeline；新 helper 位于 `:904`，使用真实 SQLite、ServiceContainer、GenerateSessionManager 和 GenerateTaskManager，不替换 SourceGraph 结果。

SourceGraph 在此仍是本次 live 辅助观测，不绑定或改写 certified input closure；代码注释与测试都明确此边界。

## 真实验证与 RED/GREEN

全部通过 Node 22 runner `/tmp/alembic-sourcegraph-20260926.py` 记录，工作目录为 Main。

| 日志 | 结果 |
| --- | --- |
| `main-sourcegraph-baseline.log` | 原适配套件 19 PASS。 |
| `main-sourcegraph-red-bounded.log` | 3 条有效 RED：缺 SDK 成员符号、成员入口使用错误 SourceGraph root、取消后正常返回。 |
| `main-sourcegraph-green.log` | 3 条新增用例 PASS。 |
| `main-sourcegraph-final.log` | 完整适配套件 22 PASS；空 descriptor 已改为正式 createProjectDescriptor 工厂生成。 |
| `main-sourcegraph-types.log` | `node node_modules/typescript/bin/tsc --noEmit` exit 0。 |
| `main-sourcegraph-lint.log` | 两个改动文件 Biome check exit 0，无修复。 |
| `main-sourcegraph-diff.log` | `git diff --check` exit 0。 |

最终行为命令：

```sh
python3 /tmp/alembic-sourcegraph-20260926.py main-sourcegraph-final node node_modules/vitest/vitest.mjs run test/unit/ProjectContextCertifiedAdapters.test.ts
```

三个用例验证：

1. 真实 SQLite 持久化 SDK 产生的 `LiveController.execute` 成员符号，extractionVersion 包含 Core 实际 engineHash；第一次 built-full，第二次 fresh-noop，generationId 相同且数据库只有一代。worker 私有目录在原 dataRoot，退出后无活动子目录，源码根不产生 SDK 目录。返回的 signal 保持对象身份。认证之后修改源码，live SourceGraph 观察到新成员，而原 carrier.sourceVectorHash 不变。
2. 从 MemberA 启动，真实 descriptor 同时声明 MemberA/MemberB：SourceGraph 以 controlRoot 为路径锚点，只存两成员文件，不收 control loose.ts 或 vendor。workflow.projectRoot 仍为 MemberA。随后通过 createProjectDescriptor 生成保持相同项目身份的空 folders 配置，准备段返回 null 且不新增 generation，未回退为 controlRoot 扫描。
3. 已启动的真实 GenerateTaskManager，在 prepare 已进入并取真实 database 仓储时触发 abortSession；其内部 controller 已被清空，但预先捕获的 signal 仍生效，prepare 抛 AbortError，SQLite 中没有新 generation。此用例控制取消发生时机，不 mock SourceGraph 或数据库。

初始 `main-sourcegraph-red.log` 保留调查记录：第三个用例用 `.rejects` 检查实际 fulfilled 的 preparation，失败报告会展开包含 SQLite/容器的大对象，运行耗时异常后停止了本次测试的 worker。换成只投影 status/name 的有界断言后，产品未改即正常得到三条 RED。因此不把中止记录算作产品执行挂起或完整有效 RED。

## 生产时序与验证边界

普通 cold-start 在 `ColdStartWorkflow.ts:303` 创建 task session，`:338` 才 dispatch；普通 rescan 在 `IncrementalRescanWorkflow.ts:684` 创建 session，`:827/:830` 才运行 pipeline；`AiDimensionPipeline.ts:30` 进入本次 prepare。因此测试对应 prepare 入口时已有 session signal 的正式路径。

更早的 Plan / certified capture 先于上述 task session 创建；初始化失败、prepare 前 controller 已清空，以及其它 strict-production / per-module 分支不能据此称为完成了 daemon 全取消闭环。本轮未扩大既有 pre-plan job 注册缺口。

SourceGraph 允许 descriptor 的 source folder 位于 controlRoot 之外，本次原样传 descriptor，不为避免 `../` 而丢弃 folder；新增 native fixture 只覆盖 controlRoot 内的两个成员。已退休的 SourceGraph QueryService 正文边界没有修改，也不宣称跨根查询能力已完成。

已对两个最终 diff 做功能与范围自审：scope 来源、dataRoot、同次 signal、普通失败/取消分叉、真实持久化和认证 carrier 隔离均与授权一致；最终 Main build 与提交由主审负责。
