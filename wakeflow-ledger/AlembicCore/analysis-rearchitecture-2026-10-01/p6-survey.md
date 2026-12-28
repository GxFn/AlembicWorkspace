# P6 / P7 现状梳理

日期：2026-10-01。来源：三个只读子代理的阅读结论（建议性输入），加本窗口的实测。
标"（已核）"的是本窗口读代码或跑探针确认过的；标"（推断）"的是从代码路径推出、没有执行的。
基线：Core `6c93293`，Alembic `d9f27e3`，Plugin `955d2fa`，Agent `d08f8f6`。路径相对各仓库根。

## 1. Core 的认证代码

| 部分 | 行数 | 说明 |
|---|---|---|
| `src/service/project-context/foundation/`（14 个文件） | 8,097 | `capture.ts` 2,494、`nodePorts.ts` 2,064、`contracts.ts` 781、`store.ts` 759、`requestV2.ts` 564、`readiness.ts` 436、`scope.ts` 250、`ownersV2.ts` 176、`consumerPort.ts` 148、`inputClosure.ts` 125、`canonical.ts` 120、`consumerReceipts.ts` 88、`frozen.ts` 80、`index.ts` 12 |
| `src/infrastructure/io/` 里的记录 / 重放读取器 | 1,317 | `ProjectInputSnapshot.ts` 817、`ProjectSourceReader.ts` 193、`CodeGraphGitInput.ts` 132、`ProjectInputView.ts` 127、`ProjectInputScope.ts` 48 |
| 公开入口 | 8 | `src/projectContextFoundation.ts`，整目录再导出（`inputClosure.ts` 除外） |
| Core 内唯一的工件消费者 | 2,489 | `src/service/production/StrictFactExecution.ts` |
| 测试与脚本 | — | `test/ProjectContextFoundation.test.ts` 3,665、`ProjectInputSnapshot.test.ts` 891、`StrictFactExecution.test.ts` 859、`ProjectContextStrictSession.test.ts`；`scripts/audit-project-context-foundation.mjs` 2,034（没有接进 npm 脚本） |

`CodeGraphGitInput.ts` 现在只被"重新观察旧闭包"用到，Core 里已经没有生产方产生新的 `codegraph-git` 观察。

## 2. 捕获流程（已核）

`captureCertifiedProjectFactsV2` → `captureCertifiedProjectFactsInternal`：

1. 首次盘点（`captureRepositories`）：每个仓库先观察版本，枚举合格文件，逐个读盘并哈希，再观察版本，
   然后做快照核验（`verifySnapshot`）。
2. 建清单面与详情面（严格模式下每个合格文件都冻结成分块）。
3. 建输入捕获：记录读取器，把首次盘点的字节逐个"种"进去，并声明源码清单。
4. 第一遍执行全部请求；逐条核对分析读到的源码版本等于清单里的版本，读到清单外的源码即作废。
5. 取快照，建重放读取器，**第二遍执行全部请求**，比对两遍输出的哈希。
6. 输入核验（`verify`）：把记录过的每一项重新观察一遍——包括把每个种子文件重新读盘哈希。
7. 冻结输入闭包（观察记录 + 重放输出哈希），闭包里的字节并入分块。
8. 收尾的第二次完整盘点（`assertSourceStateStable`），与首次的文件行和版本逐项比较。
9. 组装工件：事实、就绪摘要、投影占位、源码版本向量、清单、`artifactId`、认证绑定哈希；最后整体校验一遍
   （校验里重算就绪、重新水合闭包）。

每个文件读盘并哈希的遍数（Node 宿主）：首次盘点 1；每次快照核验 0 或 1（干净 git 根且与 `ls-tree` 一致时为 0，
脏树、嵌套包根、非 git 目录为 1）；输入核验 1；第二次盘点 1 加它的快照核验 0 或 1。合计 **3 或 5**。
目录遍历 2 或 4 次，宿主在捕获前为建请求矩阵还要再走 1 次。每个仓库的版本观察 6 次。

## 3. 就绪与依赖归属（已核）

- 就绪摘要在捕获内生成（`buildCaptureReadinessSummary`），不抛错，结论写进工件；`store.put` 拒绝未通过的工件。
- 依赖守恒：`dependencyObservationCount` 必须等于 `dependencyResolutions` 的条数。观测数取"外部依赖不属于模块种子"
  这类诊断的条数；决议只有在宿主给了依赖归属目录时才生成。两个宿主都不传目录。
- Plugin 的 `conserveDependencyEvidence`（`lib/project-facts/PluginCertifiedProjectFactsProducer.ts`）解析诊断文本，
  给每条外部依赖补一条 `expected-external` 决议，并把观测数改成决议数、重建对账计数。Main 没有对应的代码。
- 实测：Main 的捕获在 AlembicCore 与 BiliDili 上都因此就绪失败，基线与现在相同。

## 4. 宿主对认证的使用

- **Alembic**：19 个生产文件导入认证入口，其中 14 个只用哈希工具。真正用到捕获、存储、重开的只有
  `lib/project-facts/CertifiedProjectFactsRuntime.ts`；另有 4 个严格路径文件把整个工件原样交给 Core 的严格事实执行。
  消费者四个：plan、recipe-generation、dependency-graph、module-coverage。
  每次重开消费者都新建一个 preparation，并对工件做三次完整校验。
- **Plugin**：4 个生产文件。生产方（`PluginCertifiedProjectFactsProducer.ts`）与运行时
  （`PluginCertifiedProjectFactsRuntime.ts`）；消费者五个（多一个 dimension-completion）。
  实时探针自己重算清单行哈希与版本规则，并用 `observeInputClosureHash` 重新观察闭包。
- **Agent**：不导入认证入口，不接触工件，只收到不透明的哈希字符串与 Core 的见证绑定。
- 三个仓库都没有任何数据库列保存源码版本向量哈希；它存在于工件库、会话快照、严格运行的检查点 / 日志 / 报告，
  以及 Main 发布的路由与服务清单里。
- 两个宿主的清单策略不同（Main 23 种扩展名，Plugin 31 种），仓库标识的推导也不同。（已核：Main 的策略不含
  `.cjs`、`.mts`、`.cts`，并按目录名排除 `coverage`。）

## 5. 无读者或仅测试使用（Core 内）

- 仅测试：`captureCertifiedProjectFacts`（V1 入口）、`evaluateCertifiedProjectFactsReadiness`（V1）、
  `createProjectContextConsumerLineageReceipt`（V1）、`CertifiedProjectFactsConsumerPort.reopen`、
  `readCertifiedProjectFactsFrozenPage`。
- 测试加未接线的审计脚本：`evaluateCertifiedProjectFactsReadinessV2`、`createProjectContextConsumerLineageReceiptV2`。
- 工件字段：`manifest.blobTable` 没有任何读者；`facts.inputClosure` 在 Core 内没有功能读者（Plugin 探针用）；
  `detail` 的预览与决策、`legacyEntries`、`ownersV2`、文件 `mode`、请求结果上的依赖三件套与 V2 身份字段、
  `certification` 里除范围身份外的四个哈希，都只有校验器读。

## 6. 模块归属的启发式（已核）

`nodePorts.ts` 的 `inferOwnerModuleIds`：按路径段猜（`packages/*/Sources/X`、`Sources/{Core,Infrastructure,Features}`、
`Tests/X`、`src|lib|app|source`），其中有一行写死了 `BiliDili`。它的结果进入清单行的所属模块，
进而进入清单哈希、就绪里的模块覆盖检查、严格事实执行的模块主体，并作为 map / module 请求的种子。

## 7. 挖掘侧（第三份调查）

子代理在四个仓库的生产目录（`AlembicCore/src`、`Alembic/lib|bin`、`AlembicPlugin/lib|bin`、`AlembicAgent/src`）
里逐项查了调用点。下面是它的结论；每一项在动手删除前由本窗口重新扫描确认，结果记在 `execution-plan.md` 对应阶段。

| 编号 | 对象 | 结论 |
|---|---|---|
| F1 | 简报里的旧 `ProjectSnapshot` 分支 | 生产入口只有 `buildProjectContextMissionBriefing`（Plugin 冷启动、Plugin rescan、Main 的 `ProjectContextWorkflowFacts`），它不传 `astData`、`codeEntityResult`、`callGraphResult`、`guardAudit`、`incrementalPlan`。于是这些汇总函数在生产里只执行开头的空值判断。同一分支上还有：`buildHostAgentMissionBriefing`、`createHostAgentWorkflowSession`、`cacheProjectAnalysisSession`、`toSessionCache`、`buildProjectSnapshot`、分析包构建器里约 850 行的快照一半、两个呈现器文件里的 "Internal" 呈现器、`selectColdStartDimensions`、`buildColdStartSelectionSummary`、`extractCodeEntities`、`extractDependencyEdges`。`getActiveHostAgentWorkflowSession` 在用，不属于这一支。 |
| F2 | `LanguageExtensionBuilder`、`TargetFileMapBuilder` | `inferLang` 被两个宿主的 `ModuleService` 调用（**在用**）；`buildLanguageExtension`（连同约 900 行的语言表）与 `buildTargetFileMap` 只被上面那些无调用方的函数调用。 |
| F3 | `service/plan/status` | 六个函数与全部类型四仓库生产零调用，只有 Core 一个测试与冒烟脚本。 |
| F4 | `MiningSessionStore`、`FileDiffPlanner`、快照存储 | `MiningSessionStore` 在生产里用到五个成员（构造、`fromJSON`、`storeDimensionReport`、`toJSON`、`getDimensionReport`），其余 22 个方法没有调用方。快照存储的写入一侧在用（Main 的 AI 管线经 `persistWorkflowResult`）；`FileDiffPlanner.evaluate` 与读取、比较、推断一侧没有调用方——Main 自己读写另一张表做增量计划。 |
| F7 | 维度完成流程 | Core 的 734 行版本没有生产调用方；Plugin 的 MCP 处理器用的是自己 2,128 行的分叉，分叉里多出证据门、认证预检、分析单元回填、技能生成、覆盖台账等。 |
| F8 | 增强包钩子 | 五个钩子里只有 `getGuardRules` 在生产里被调用（两个宿主的 Guard 处理器）；`detectPatterns`、`preprocessFile`、`getExtraDimensions`、`getReferenceSkillPath` 没有调用方，Plugin 有三个集成测试在测它们。 |
| — | `buildEvidenceStarters` 的输入 | 两个生产调用点里，`astData`、`guardAudit`、`callGraphResult` 恒为空；`depGraphData` 可以非空；`panoramaResult` 在简报路径上非空但键名对不上（读 `modules`、`cycles`，给的是 `layers`、`couplingHotspots`、`cyclicDependencies`），这个分支实际不出内容；`sourceGraphResult` 只有设了环境变量才非空。 |
| S1 | `StrictProductionAuthority.ts`（2,846 行） | 四仓库生产零调用；只有 Core 四个测试、冒烟脚本与一个探针脚本（`probe:strict-production`）。 |
| S2 | 语义评审旧版本 | Agent 只产出第 5 版，Main 只接受第 5 版（别的版本直接抛错）。第 3、4 版的网关与校验、执行 V1 整条、执行 V2 的消费没有外层生产调用。请求 V1 与信任策略 V3 仍被 Main 使用。 |
| — | `./workflows*` 十个子路径 | 外层生产零导入，都经 `./host-agent-workflows` 取同样的符号；`config/public-api-boundary.json` 里十个都标着"暂留"，复查日期 2026-09-12 已过。 |
| — | `./service/planFacts` | 47 个函数里没有"外层不导入、Core 内也不用"的；15 个被外层直接导入，其余被这 15 个间接用到。 |

不确定之处（子代理自述）：按名字搜索，经计算字符串访问属性的调用找不到（没有发现这种写法）；
旧运行留下的会话文件可能带着非空的 `snapshotCache`，静态看不出来；`panoramaResult` 分支"不出内容"是读代码的结论，没有执行。

## 8. 认证机制的来历（2026-10-01 核对）

| 机制 | 引入 | 依据 |
|---|---|---|
| 清单 + 冻结字节 + 请求结果 + 就绪摘要的工件、内容寻址的存储、准备与租约 | 2026-07-15 前后 | 需求 `recipe-coldstart-production-quality-2026-07-15`（P0）的 PC-F 门 |
| 收尾的第二次完整盘点（`assertSourceStateStable`） | Core `5414d68`（07-15） | 同上，第一轮加固 |
| 每轮盘点前后的版本围栏 + 快照核验；依赖归属目录与守恒检查 | Core `443ab56`（07-15） | 任务包 `i1-i2-core-project-context-foundation-rootcause2-p1`：总控复现了两项缺陷——MR 五仓里至少 170 条内部依赖被归成外部；干净的 git 版本号配上被改过的内容仍能通过认证 |
| content 模式的终态重读 | 任务包 `i1-i2-core-content-terminal-fence-p1` | 同一需求 |
| 范围清单、V2 请求矩阵、全部文件冻结、`ownersV2`、消费者投影与谱系回执 V2 | Core `e86aca8`（07-16） | 任务包 `i1-i2-core-foundation-authority-v2-p1`，明确要求"保持既有 dependency ownership 成果" |
| Plugin 在端口外补造依赖决议（`conserveDependencyEvidence`） | Plugin `9c8a485`（07-16） | 任务包 i2-2，已验收 |
| 输入闭包 + 捕获内重放 | Core `f27749a`（09-21） | 没有对应的需求设计文档，是 9 月接入 CodeGraph 那一轮的工作 |

那份 P0 需求已于 07-31 归档（"用户授权由 v2 取代，保留已接受的证据"），v2 于 08-03 取消归档；
现行需求是 `coldstart-global-test-mainline-supplement-2026-08-04`（Main 单一生产主链，状态 planned）。
Main 的认证适配当时的验收证据（`wakeflow-ledger/Alembic/recipe-coldstart-production-quality-2026-07-15/
project-context-capability-audit-main.json`）注明运行对象是"13 个文件的临时项目，不是 Alembic 或 BiliDili"。

## 9. 7 月的验收审计在现在的代码上还能不能跑（已核，2026-10-01）

用 `scripts/audit-project-context-foundation.mjs --child` 对当前工作区各跑了一次捕获（Core `ed134f1` 的构建产物）：

| 范围 | 文件 | 请求行 | 就绪 | `map` 上的依赖决议 |
|---|---|---|---|---|
| SP：BiliDili 根 + 4 个包 | 236 | 167 | 通过，无错误 | 兄弟包 6，预期外部 51，内部 0，缺陷 0 |
| MR：Alembic 五仓 | 4,219 | 153 | 通过，无错误 | 兄弟仓库 95，预期外部 102，内部 0，缺陷 0 |

审计脚本自己带归属目录（由各仓库 `package.json` 的名字与导出、以及按模式写死的 Swift 包名生成）。
结论两条：这轮重构没有弄坏 7 月的验收工具；归属目录确实带信息——MR 里 197 条"外部依赖"有 95 条
其实是仓库之间的依赖（`@alembic/agent/*`、`@alembic/core/*` 等），SP 里 57 条有 6 条是本地包。
7 月记录的另一类（156 条本仓库内的私有导入被当成外部）现在是 0：P5 之后分析层自己就能解析到文件。

第一次跑 MR 时审计报了源码漂移——那是本窗口当时正在改 AlembicCore 的文件，捕获的终态核验把它拦下了。停手重跑后通过。
