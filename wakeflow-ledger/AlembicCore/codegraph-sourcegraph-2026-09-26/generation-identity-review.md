# SourceGraph generation 身份、继承与持久化复核

基线：Core `main@a0e4660`。本次是 SourceGraph 后续接入的只读 review input；没有修改产品或正式测试，没有 build 或 commit。探针使用主代理已冻结的 Core dist 和 Node 22.23.2，在系统临时目录创建真实源码与 SQLite，结束后关闭数据库并删除临时 fixture。

## 本轮核对范围

| 文件 | 实际核对职责与边界 |
| --- | --- |
| `src/service/source-graph/SourceGraphIndexer.ts` | full/incremental、上一代选择与复制、inventory、JS/非 JS 解析分叉、版本记录、freshness、有效 roots/options 归一化、文件变化判断；重点完整追踪 generation 继承链。 |
| `src/service/source-graph/SourceGraphLifecycle.ts` | 全文件：冷启动、启动追赶、文件变化和 inspect 的决策及返回 DTO。 |
| `src/repository/source-graph/SourceGraphRepository.ts` | generation 创建/读取/最新选择/完整替换、file/symbol/edge 读取、内部完整 edges 与目标关系查找、projectRoot 推导。没有重审所有通用 SQL mapper。 |
| `src/service/source-graph/SourceGraphQueryService.ts` | query target/context、snapshot 选择、callers/callees/impact/affected-tests、freshness 诊断、live source hash/realpath 检查及正文降级。没有重审全部排名分值 helper。 |
| `src/service/source-graph/SourceGraphService.ts`、`src/domain/source-graph/SourceGraphContracts.ts` | 生命周期/查询委托，snapshot/freshness/diagnostic 形状和默认值。 |
| `src/index.ts`、`src/repositories.ts` | 现有公开生命周期类型/runtime 类和真实 repository bundle。 |
| `Alembic/lib/recipe-pipeline/generate/execution/AiDimensionPreparation.ts:163` | 实际宿主调用 `SourceGraphLifecycleService.catchUpOnStartup({projectRoot})`，持久化计数供日志；异常降级为 sourceGraphResult=null。当前没有向该入口传 extractorVersion/signal。 |
| 既有 SourceGraph 测试 | 定位并阅读相关 fixture/断言：生命周期 noop、版本继承、descriptor scope、parse gaps、DB 事务失败、分页与完整边、query live-source 验证。未运行正式测试。 |

在 Main/Plugin `lib/**/*.ts` 扫描中，生命周期生产调用命中上述 Main 准备阶段；未将 Plugin 的 ProjectContext/SDK graph 入口推断成 SourceGraphLifecycle 消费者。

## 可重跑 RED

从 Core 仓库执行，确保使用 Node >=22 且 dist 对应上述基线：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-sourcegraph-2026-09-26/generation-identity-probe.mjs
```

- 实际运行 Node `v22.23.2`，退出码 **1**，表示下列预期不变量失败；没有工具异常或 SQLite 初始化失败。
- 脚本：`generation-identity-probe.mjs`。
- 原始结果：`generation-identity-probe.red.json`；完整 stdout/stderr：`generation-identity-probe.red.log`。
- 默认执行会写同名 red.json，后续复验可给脚本第一个参数指定独立输出文件，保留原 RED。

| 场景 | 真实观察 | 结论 |
| --- | --- | --- |
| 已有 engine A；源码完全不变；startup 请求 engine B | `fresh-noop`、`fresh`、DB 仍 `version-a`/engine A，B generation 不存在，diagnostics 为空。 | **P1，迁移阻断**：新解析器永远不会因自身身份变化被启动追赶激活。 |
| 已有 engine A；只改 edited.ts；直接 incremental(engine B) | snapshot 宣称 engine B/fresh，edited.ts 与其符号 B；未改 stable.ts 和两个符号仍 A，file indexedAt 仍 1000。 | **同一 P1 的第二入口**：直接增量不应把混合旧生产者结果宣称为同一新版本 generation。 |
| 相同 version，maxParseBytes 从 1 提升到 10000；源码不变 | startup 仍 fresh-noop/partial、2 个 module 符号；显式 full 在同一真实源码得到 fresh、5 个符号。 | **P2，同一 identity 缺口**：影响事实覆盖的解析策略没有进入继承判定。不是“partial 自动重试”需求；输入策略已明确改变。 |
| 同一 root/repo，两个已存在的空 scope 切换 | 请求 empty-two，startup 返回 empty-one 的 fresh-noop/fresh。 | **P2，同一 identity 缺口**：文件差集不能代替 scope 身份；空输入最直接暴露。 |
| 显式 generationId 与另一个 root/repo 同时传 query | generationId 优先，结果 root 为该 generation 的实际 root；此时旧源码确有已修改文件，查询正确降为 stale。 | **兼容观察，不计缺陷**：当前 selector 优先级明确；不能声称 query 把 A 数据伪装成请求 B。 |

版本探针使用现有真实 extractor，只改变其声明版本并检查持久化 file/symbol provenance；它证明“没有重解析且被新 generation 继承”，没有伪称跑过两套不同 SDK 算法。策略探针独立证明继承确实会保留较少的实际符号结果。

## 根因与最小修复面

1. `SourceGraphIndexer.ts:165` 根据显式 baseGenerationId 或 root/repo 最新记录选择上一代，没有验证其版本、scope 或解析策略。
2. `SourceGraphIndexer.ts:213`、`:218` 直接保留未受文件变化影响的 file/symbol；`:221` 已正确使用内部完整 edge 读取，不应退回有分页的 listEdges。
3. `SourceGraphIndexer.ts:312`、`:324` 把本轮新版本写入 snapshot，但没有确认保留行由该版本产生。
4. `SourceGraphIndexer.ts:393`、`:397`、`:956` 的 freshness 仅看 inventory/content 差异。extractorVersion 已正常归一化（`:457`），只是没有被比较。
5. `SourceGraphLifecycle.ts:38`→`:59` 无差异则 fresh-noop；它信任上述 inspect，不能仅在 lifecycle 另写版本补丁，因为 direct incremental 仍会漏。
6. `SourceGraphRepository.ts:235` 最新记录键为 projectRoot+repoId；projectScope 不在 SQL 筛选中，历史 generation 有现成 scope 字段却未参与兼容检查。

建议新增一个**内部 generation 兼容判定**，同时供 inspect 和 buildIncremental 使用；不要给两入口复制不同校验表，也不要引入另一份活动图数据库：

- producer 身份：沿用现有 `snapshot.extractionVersion`；SDK opt-in 时由真实 backend engine/config 身份驱动，而非给所有返回结果硬贴新版本。
- scope 身份：规范化 projectRoot、repoId、projectScope 与**实际有效 root 集合**。descriptor 多根的路径必须参与，不能只保存一个 projectScopeId 或 graphRoot。
- 事实策略：规范化 includeExtensions、ignoreDirectories、maxFileSizeBytes、maxParseBytes。set 类型排序/去重后参与 identity；now、generationId、changedFiles/deletedFiles 提示不参与。
- 可在现有 snapshot.metadata 追加小型身份对象/指纹，无需改四张表或重写公开 ref/SDK ID。保留已有 metadata 字段。
- 任一不兼容：inspect 给明确 stale + 原因/旧新身份诊断；incremental **整代重解析当前 inventory**（或内部转 full），不继承旧符号/边，更不能只重标 metadata。旧 generation 留存至完整新结果成功提交。
- lifecycle 应准确暴露实际执行的 full 或 incremental 决策；若需 report 增 additive 的“必须重建”信息，应使用显式字段或共享内部结果，不解析诊断 message。仍保留旧 action 枚举。
- 旧快照缺策略/root 集合指纹时不可假定它曾使用 defaults。建议仅在 indexing/catch-up 入口做一次有诊断的重建来建立可证明 identity；历史 generation query 仍可按原 DTO 查询，不能让普通读自动迁移/删表。
- public `extractorVersion` 的 trim/default 行为、generationId、symbolId/edgeId、排序、edge/line 预算都可维持不变。

只修版本的最短切片至少需要覆盖 inspect 和 incremental 两入口。既已实证 scope/解析策略同根因，完整 identity 切片比后续再叠两套 invalidation 更一致；但具体实现文件拆分由主代理确定，当前未编辑。

## scope 兼容边界

- 显式 generation 读现在按全局唯一 generationId 选定快照（`SourceGraphQueryService.ts:534`），返回 snapshot 自己的 root/repo。纯 generation 查询应继续可用。
- 如果新设计要求同时给 root/repo 时作为约束，应明确采用已有 `wrong-scope`/`worktree-index-mismatch` 语义并增加回归，不能在查询中偷偷重绑定 snapshot root。当前查询的 wrong-scope 诊断只是响应已标该状态的 snapshot（`:1050`），不会主动比较请求 selector。
- 增量 baseGenerationId 也未与本轮 root/repo 核对；新的兼容 helper 应在**复制前**拒绝跨身份继承。尚未把该显式参数组合声明为已实证数据泄漏。
- `SourceGraphIndexer.ts:468`：显式 projectScope 优先于 descriptor roots；descriptor 仅选 active folders；当前默认 graphRoot 不完整表达 descriptor 多根。指纹须来自 normalized graphRoots，不改变该已有选择顺序。

## 取消、持久化与查询必须保留的行为

- 当前 IndexOptions（`:41`）和 QueryTarget（`SourceGraphQueryService.ts:39`）没有 signal；构建通过 Promise.all 解析文件（`SourceGraphIndexer.ts:268`）。因此本轮不把额外 JS 字段被忽略报成既有取消契约回归。
- 接入异步 SDK 时，可 additive 增 options.signal：入口、inventory/read、extract await 前后和 replaceGeneration 前检查；取消原样抛出，不能被 `parseAstFile` 风格 catch（`:658`）转成 failed-file 后继续发布。资源 owner 生命周期仍由宿主/有界 session 管理。
- 同步 SQLite transaction 内不能 await extractor 或 file I/O；应先得到完整 generation，再统一提交。不能承诺异步取消能回滚已经同步完成的 DB commit；关键验收是取消在提交前已发生时零新持久化。
- `SourceGraphRepository.ts:155` 预构造节点，`:179` 同步事务包含 snapshot、旧三表删除、新 file/symbol/edge、stats，失败日志明确 rollback。保留此完整原子边界；不是另添异步 UoW 的理由。
- complete `listGenerationEdges`（`:419`）用于代际复制；bounded listEdges（`:381`）留给查询。目标关系先筛后预算（QueryService `:267`/`:303`/`:341`）不能退回全图预 LIMIT。
- live source 在查询期依旧逐文件核对 indexed hash 和 realpath（QueryService `:1091`），非 fresh 不返回正文（`:1087`/`:1209`）。engine 升级不能绕过这个证据边界，也不应让 read 自动改写 snapshot。

## 最合适的正式回归入口

| 新/保留场景 | 测试落点与现有不应删除的覆盖 |
| --- | --- |
| 同身份无变化 noop；版本 A→B 不能 noop；升级失败旧 generation 不变；升级成功后第二次 noop | `test/unit/SourceGraphLifecycleCatchUp.test.ts:67` 既有真实 SQLite 全量→noop→内容增量场景旁添加。保留 Swift 生产者场景 `:38`。 |
| direct incremental 升级包含一个变动文件和一个不变文件，所有实际持久化 node provenance 必须新版本 | `test/SourceGraphIndexer.test.ts:274` 附近；不得仅断言 snapshot.extractionVersion。 |
| policy 改变、空 scope 改变、descriptor root 集合改变 | 复用 Indexer fixture，分别靠近 `:244` scope 与 `:399` parser budget；保留 `:452` 同身份时未改 parse gaps 继续 partial 的断言，不能把它改成每轮强制重解析。 |
| 取消：pre-abort、await extractor 期间、before-commit；正常结果仍单次落库 | 用实际 lifecycle/indexer + 真实 SQLite，异步 extractor 用受控 gate；核对旧 snapshot/三表而非只计 mock callback。属于新增可取消契约验收，本轮未跑。 |
| DB 中途失败/统计失败 | 保留 `test/SourceGraphRepository.test.ts:89` 两个真实 SQLite trigger 回滚点；无需复制到新 helper 测试。 |
| 501 edges 全保留，查询预算不扩张 | 保留 Repository `:54` 与 Indexer `:81`。 |
| live-source hash/符号链接/全查询正文降级 | 保留 QueryService `:80`、`:384`、`:463`、`:486`；不因 SDK 迁移删除或放松。 |

本轮没有测试精简建议：现有断言分别保护 persistence、incremental provenance、query budget、live evidence 的不同边界，合并成一条大 smoke 会削弱定位。

## 完成状态

只读调查完成；4 个同链 RED 已用真实持久化复现，1 个 explicit-generation selector 观察明确未报缺陷。未改 Core 产品、测试、AGENTS 或状态；无提交的原因是本轮仅授权 advisory/probe。`git diff --check` 与最终 `git status --short` 用于确认未引入产品差异；产品实现与唯一 build 由主代理安排。
