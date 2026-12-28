# 跨文件调用与索引：宿主消费边界审查

日期：2026-09-26。只读基线：Core `cda3842`、Main `3ff21a0`、Plugin `ebbc817`；Agent 实读 HEAD 为 `4ac13c8`，仅作为当时快照，不主张其并行开发已经冻结。

本次只做定向源码、包入口、调用方及已有测试阅读。外层搜索使用 `rg --no-ignore`，覆盖 Main/Plugin 的 `lib`、`bin` 和 Agent 的 `src`，另核对 Core 的生产方、exports 与测试入口。下述大文件只读了相关函数和调用链，不标作逐字全文审查。没有运行测试、构建、SDK、服务或迁移，没有修改产品、测试、配置、仓库状态或提交。仅新增本报告。

## 结论

当前存在两条独立且活跃的代码事实链：Main 在生成准备阶段维护 SQLite SourceGraph，现有 CodeGraph 分支存储符号与文件级 imports；Plugin 的 `alembic_graph` 从请求内 ProjectContext 事实构建关系图，`impact` 遍历这张有界图。两者当前都没有形成完整项目的跨文件调用绑定及反向调用查询闭环。

Core 当前 worker 的 `extractFromSource` 是单文件、不落 SDK 索引的提取。已经接通的 SDK calls 路线证明“这段源码有这个调用”，并利用 AST 验证调用点、caller 和局部绑定；它明确不证明跨文件 callee。不能把这次提取返回的 references、文件 import 边、Main 的库存计数，或 Plugin 的有界 BFS 等同于成熟项目调用索引。

`SourceGraphQueryService` 是保留的内部查询实现；旧 SourceGraph 公共工具已退休。`CallGraphAnalyzer` 是有实现和测试消费的旧分析路线。`CodeEntityGraph` 仍是公共能力，但当前三宿主没有装配它的实例。Agent 图查询是条件宿主端口，Main 未提供对应图实例。这些状态不构成删除公共 Core API 的依据。

## 真实生产与消费表

| 路线 / 状态 | 真实入口与输入 | 输出与状态 | 可核对位置 |
| --- | --- | --- | --- |
| Main SourceGraph / 活跃 | 生成准备拿真实 repository bundle；以 control root、project descriptor、data root、同次 session signal 调用 `catchUpOnStartup` | 持久化 generation/files/symbols/edges；返回 action、freshness、status、表计数；普通失败降级，取消穿透 | `Alembic/lib/recipe-pipeline/generate/execution/AiDimensionPreparation.ts:97,167–204`；`Alembic/lib/injection/modules/InfraModule.ts:34–42` |
| Main SourceGraph prompt / 活跃但默认关闭 | `ALEMBIC_SOURCE_GRAPH_EVIDENCE === '1'` 才把准备结果传入 evidence builder；该开关不控制前面的索引工作 | 结构/命名类维度只读库存计数和就绪状态；没有查 incoming calls 或具体索引实体 | `Alembic/lib/recipe-pipeline/generate/execution/AiDimensionSessionRunner.ts:155–190`；`Alembic/lib/recipe-pipeline/generate/execution/DimensionRuntimeBuilder.ts:240–249`；`AlembicCore/src/workflows/surfaces/host-agent/briefing/EvidenceStarterBuilder.ts:434–458` |
| Main certified ProjectContext / 活跃 | 验证真实 scope 后，在原生 CodeGraph session 中 capture；legacy collector 仍按被选文件请求 file-flow/file-symbols | 认证 facts 与其闭包/身份属于另一条链；SourceGraph 是 live 辅助观测，不能冒充该闭包 | `Alembic/lib/project-facts/CertifiedProjectFactsRuntime.ts:227–237`；`Alembic/lib/project-facts/ProjectContextWorkflowFacts.ts:347–369` |
| Plugin Graph / 活跃 | Host read-only executor → structure handler → ProjectGraphProvider；输入 GraphInput、request identity、build session、signal | 请求内 GraphBuild、ProjectContext refs、continuation；无知识 DB 服务容器装配 | `AlembicPlugin/lib/host-runtime/mcp/host/read-only-graph-executor.ts:9–38`；`AlembicPlugin/lib/host-runtime/mcp/handlers/structure.ts:229–255` |
| Plugin impact/neighborhood / 活跃、有界派生 | concrete node anchor；遍历本次 build 的关系；显式 filePath 路径只读取该文件 flow 和包含它的 repo context | 默认 depth 2、item 20；没边时 partial + next action；不是持久化索引的全局 incoming 查询 | `AlembicPlugin/lib/service/project-knowledge-context/project/ProjectGraphProvider.ts:1071–1111,4649–4705` |
| Agent graph / 保留条件端口 | `graph.query` 按方法可用性调用宿主 projectGraph/codeEntityGraph | 等待异步结果，保留 `{type,entity,result}` 的嵌套值；方法缺失失败；仅 null/undefined 才走备用 | `AlembicAgent/src/tools/runtime/handlers/graph.ts:53–155,188–200`；`AlembicAgent/src/tools/runtime/availability.ts:75–95` |
| Main → Agent 图装配 / 未接通 | ToolContextFactory 明确 `projectGraph: null`；不注入 codeEntityGraph；runtime 也为 null | `callGraphResult` 在准备对象中固定 null，后续参数只是保留兼容消费面 | `Alembic/lib/tools/ToolContextFactory.ts:140–161`；`Alembic/lib/recipe-pipeline/generate/execution/RuntimeInitializer.ts:59`；`Alembic/lib/recipe-pipeline/generate/execution/AiDimensionPreparation.ts:55,220` |

Main/Plugin 生产目录扫描没有找到 `SourceGraphQueryService`、`new CallGraphAnalyzer`、`new CodeEntityGraph`、`populateCallGraph` 或 `syncFileChanges` 调用。Main 仅有上述 lifecycle 引入与构造。这个结论限定为当前源代码调用链，不把包 exports、测试、文档或未来动态消费者视作不存在。

## Core 两种 facts 的当前语义

### 文件观察与 imports

`AlembicCore/resources/codegraph/worker.mjs:42` 以 `{index:false}` 在私有目录创建 SDK 实例；`:66` 调用 `extractFromSource(filePath, source)`。`AlembicCore/src/infrastructure/analysis/CodeGraphProcess.ts:212–230` 串行排队单文件 IPC。当前 worker 没有调用 `indexAll`、`indexFiles`、`sync` 或 `resolveReferences`。

`AlembicCore/src/service/code-analysis/CodeGraphFlow.ts:27–29` 明确声明 SDK 与 AST 都不证明跨文件目标。`:47–54,71–145` 要求完整 SDK/AST 观察，按真实行列、语法形态、名称和重数匹配；缺失、歧义或覆盖不完整变为 unavailable。`:149–159` 报告 `targetResolution: 'file-scoped-observation'`。这部分应保留为调用点真实性与补充语义的边界，不能直接用 SDK node id 代替 caller/ref。

`AlembicCore/src/service/project-context/fileFlow/normalize.ts:41–76` 的 `callers` 和 `callees` 是**同批当前文件调用关系的两种排序**，不是分别查询整个项目的入边和出边。`:200–235` 使用当前文件 symbols 解析端点，未解析目标仍有明确 reason；`:246–254` 只有真实同一行 ref 冲突才使用 AST 列。跨文件增强必须保持普通 ref、排序、预算、未解析含义和这个现有观察范围，不能静默把 `callers` 改为全项目 reverse query。

Imports 已有真实跨文件但较窄的能力：`:96–140` 通过统一 source reader 解析 import target，保留 import specifier、target ref、unresolved/reason；找不到文件有诊断。文件导入目标可用并不证明该文件导出的某个符号就是一次调用的 callee。

### 持久化 SourceGraph

`AlembicCore/src/service/source-graph/SourceGraphFileAnalyzer.ts:138–215` 的 SDK 路径：

1. 同一份已读文本产生 legacy AST 与 SDK symbols（`:155–157`），unavailable 文件明确失败。
2. SDK symbols 与 file/module symbol 转成 SourceGraph symbols（`:164–171`）。
3. 共用 Core import 提取（`:180–181`），仅遍历 `flow.imports` 生成 `kind:'imports'` 边（`:186–214`）。边从当前文件 module 指向目标文件；没有持久化调用边的循环。

因此 Main 已经存在可复用的 durable generation、scope、身份和 freshness 外壳，但“已就绪”指当前索引策略的完成状态，不代表 calls 已被解析。源文件 hash 不变也不意味着 import 目标、导出绑定、配置或解析策略不变；未来若接入 binding，依赖失效与 engine/policy identity 必须属于同一结果的有效性判断，不能只给原存量行多加一条边。

## 保留实现、退休接口和装配差异

### SourceGraphQueryService：内部保留，不能当现成公共调用图工具

Root 只暴露生命周期相关入口，见 `AlembicCore/src/index.ts:64–71`。`AlembicCore/test/CorePackage.test.ts:69–70` 约束 SourceGraphService/QueryService 不出现在 root；`AlembicCore/test/PublicSourceGraphEntrypoints.test.ts:41–42` 约束不存在 `./source-graph` package 入口。

内部 `SourceGraphService.ts:62–91` 将 search/explore/node/callers/callees/impact 等转给 QueryService；后者按 generation 或 project scope 取 snapshot（`SourceGraphQueryService.ts:534–545`），有 freshness 与正文读取约束。没有真实外层查询调用。另一个精确语义差异是 `SourceGraphQueryService.ts:804–808` 的 callers/callees 端点选择没有按 `kind === 'calls'` 过滤；不能只按方法名把它接到新的 calls-only 查询端口。这是接入前兼容约束，本轮未执行故障 probe，也不据此新增修复任务。

Plugin 的旧 SourceGraph MCP 名称有正式退休约束：`AlembicPlugin/test/unit/McpToolSchemaHonesty.test.ts:128–153` 同时检查 schema 中缺席和真实 server 返回 `CODEX_UNKNOWN_TOOL`。不建议恢复这些工具来绕开已有 Graph 入口。

### CallGraphAnalyzer：真实旧实现，有测试消费者

`AlembicCore/src/core/analysis/CallGraphAnalyzer.ts:257–305` 从完整 `AstProjectSummary` 构造符号表、ImportPathResolver、CallEdgeResolver；有分级、抽样和超时 partial，import-only 分支不解析 calls。它与当前 SDK 单文件提取不是同一实现或同一状态。

未找到 Main/Plugin 的生产构造；`AlembicCore/src/test-fixtures.ts:46–53` 仍公开给测试，`AlembicPlugin/test/unit/CallGraphAnalyzer.test.ts:11–18,624` 有直接消费。可以停止在新的生产链重复装配这条 resolver，但不能由“宿主没有实例”推导出可删除该能力或测试。

### CodeEntityGraph：公共旧存储，和 SourceGraph/Agent port 都不等价

`AlembicCore/src/knowledge.ts:162–165` 公开它。`CodeEntityGraph.ts:839–934` 接收已解析 CallEdges，写 code entity/knowledge edge；按 caller/callee 聚合 call count/await，最多存 10 个调用点（`:871–912`）。这是旧知识图表的状态，不是 generation-scoped SourceGraph 表。

`CodeEntityGraph.ts:1047–1050` 将 `file::qualifiedName` 截成后半段短 ID。若把新跨文件事实直接灌进去，会失去文件维度的身份隔离；这不是新的 SourceGraph symbol ID 方案。当前没有生产装配，报告不把它夸成已发生的线上碰撞。

接口还存在不能直接互换的差异：

| 接口 | 参数/输出 | 不能视为等价的原因 |
| --- | --- | --- |
| Core CodeEntityGraph `getCallers/getCallees` | `(methodId, maxDepth=2)`；返回 caller/callee、depth、callType | 第二参数是遍历深度；不是结果条数。见 `CodeEntityGraph.ts:944–974,983` |
| Core CodeEntityGraph impact | `getCallImpactRadius(methodId)`，内部 depth 3 | 不叫 `impactAnalysis`；返回计数与文件。见 `CodeEntityGraph.ts:1023–1038` |
| Agent projectGraph | `getCallers/getCallees(entity, limit)` | 把默认 20 条当 Core depth 20 会改语义。见 `AlembicAgent/src/tools/runtime/handlers/graph.ts:70–78,192` |
| Agent codeEntityGraph | `queryCallGraph(entity,direction,limit)`、`impactAnalysis(entity,limit)`、`queryEntity` | Core 同名 class 没有这些方法，不能直接注入。见同文件 `:64–87` |
| SDK 1.6 public API | `getCallers/getCallees(nodeId,maxDepth?)`，返回 `{node,edge}[]` | 是 SDK 节点与 SDK 索引语义，不是 Alembic ref 或 Agent DTO。见 SDK `dist/index.d.ts:523–542` |

Agent 另有可选文本上下文消费：`AlembicAgent/src/agent/profiles/presets/insightPreset.ts:62–69` → `src/agent/prompts/insightAnalyst.ts:485–496` 调用 `generateContextForAgent({maxEntities:20,maxEdges:40})`，失败不阻断。Main 当前未提供该对象；这个文本入口也不证明 callers/impact 的方法已经装配。

## Plugin 图投影与预算必须保留

生产路径为：read-only executor → `structure.graph` → provider acquire/build → CodeGraph ProjectContext session → file-flow/import facts → GraphBuild → query/impact → continuation/output。

- `AlembicPlugin/lib/service/project-knowledge-context/project/ProjectGraphProvider.ts:464–481` 在获胜 build 的 owner signal 下创建 session；纯认证投影不启动新引擎。先读 identity 再选 cache，并核对启动时 engineHash；跨文件批次不能挪到每个 waiter 单独管理。
- `:1071–1111` 的显式 filePath 路径不是完整 repo calls 收集。包含 repo 的 context 可提供包/模块依赖，不能据此宣称所有调用者都已扫描。
- `:2346–2389` 消费 import target file/module，以及 flow.callees/outflow。`:2809–2830,2866–2874` 只将关系 kind 和 filePath/symbol 端点投成图节点/边；该层不消费 argCount、isAwait、receiver，也不保留完整调用位置或 unresolved reason。
- `:4227–4253` 按 from/type/to 去重，保留第一条 summary；不是逐调用点存储。
- `:4649–4705` 的 impact 使用本次 GraphBuild BFS；`:5454–5462` 输出默认 item/ref 20，关系 cap 为 `max(relationHopLimit*20,20)`。不能把 SDK 默认遍历或排序替代这些预算。
- `:5900–5912` 对 calls/calledBy 明确要求 source-slice 核验；`:5522–5523,5978–5979` 标记 `sourceOfTruth:false` 与 `callClaimsRequireSourceVerification:true`。保留这些边界，不能因为更换底层解析器就把粗关系摘要升级为完整可证明调用图。

## 保持 API 的最小接入候选

以下是讨论方案，不是新增实施要求。最小有真实消费的闭环应先落在 **现有 Core ProjectContext file-flow → 现有 Plugin Graph**，而非新增 facade、MCP 或复活 Agent placeholder。

1. **输入与 scope 仍由 Core 负责。** 以已接受的文件清单、源码字节、配置观察、取消与 source identity 组成批次。SDK 可在现有 worker 所有权下处理跨文件上下文；若使用 SDK 的落盘索引 API，需要明确输入物化/导入方式，不能直接令 SDK 自行扫描未认证的 live root。具体方式本报告未验证。
2. **SDK 负责已有成熟的项目解析/绑定步骤；Core 负责接受与投影。** 当前精确 pin 为 `@colbymchenry/codegraph@1.6.0`（`AlembicCore/package.json:326`）。本地声明确有 `indexAll/indexFiles/sync`（SDK `dist/index.d.ts:153–165`）、reference resolution（`:264–286`）和查询能力，但本次只读了声明，没证明其所有语言/alias/re-export 行为。`extractFromSource` 明确不存储（`:260–263`），单独多调用几次再查询不能被视为闭环证据。
3. **只投影被证明的跨文件 callee。** 保留现有调用点、caller 验证和 AST 语义补充；目标必须能回到同 scope 的真实文件/符号范围与内容身份，不能借 SDK ID 或裸名唯一性猜目标。未知、遮蔽、多候选保留 unresolved/reason。公共 DTO 不增加字段，普通 refs、排序、预算和 file-flow 观察范围不变。
4. **现有 Plugin 自然消费更准确的 endpoints。** 保持原 read-only 容器、owner signal、engine key、分页和 source-slice 核验。先证明现有 file-flow/Graph 请求实际收到跨文件目标，而不是仅给内部 resolver 写测试。此闭环仍不承诺“给一个 callee 找到所有项目调用者”。
5. **若本轮选择持久化，同一 canonical facts 再交 SourceGraph 的现有 generation/lifecycle。** Main 已有真实消费者，无须添加第二套 host lifecycle。解析身份、导出/导入依赖变化和 generation 原子发布必须一起验证；不建议同时双写 CodeEntityGraph 来恢复一个尚未接通的旧 Agent 路径。

真正的全局 incoming calls、全项目 impact 或 Agent graph 注入需要明确完整性、freshness、limit/depth 与结果适配决定；当前调用链没有这项完成事实。它们是可讨论的后续边界，不是本次读代码发现后自动扩大出来的需求。

可减少的重复职责是：新生产链不再复建 CallGraphAnalyzer 的名称/导入猜测 resolver，不再另造 imports regex，不再并行写两种图表作为同一调用事实的主存储。应保留 SDK 结果接受校验、AST 调用点补充、ProjectContext ref/预算投影、SourceGraph generation 持久化和宿主生命周期，它们解决的问题不同。**本报告没有提出立即删除任何文件、测试或公共 export。**

## 后续可验证入口（本次未执行）

| 目标 | 既有真实入口 / 套件 | 应证明的行为 |
| --- | --- | --- |
| Core 提取与投影 | `test/CodeGraphProjectContext.test.ts`、`test/ProjectContextFileFlow.test.ts` | 两真实文件的 named/default/alias import 绑定回真实声明；无关同名/参数遮蔽/未知 receiver 不误连；保持普通 ref、同行位置区分、排序和预算 |
| SourceGraph 状态 | `test/SourceGraphIndexer.test.ts`、`test/unit/SourceGraphLifecycleCatchUp.test.ts` | 若选择持久化 calls：目标编辑/删除/改名与 import 变化使绑定失效；同 scope/identity 才能 noop；取消不发布 generation。只有表计数不够 |
| Main 生产装配 | `Alembic/test/unit/ProjectContextCertifiedAdapters.test.ts` | 现有真实 SQLite 准备入口保持 data root/descriptor/signal；live SourceGraph 不改 certified carrier 身份 |
| Plugin 真实消费 | `AlembicPlugin/test/unit/ProjectGraphTool.test.ts`、`test/unit/ProjectContextBuildSession.test.ts` | public route 收到实际跨文件端点；只扫描所需范围、owner cancellation/cleanup、engine key、partial 与 source verification 标记保留 |
| 保留/退休边界 | Core `test/CorePackage.test.ts`、`test/PublicSourceGraphEntrypoints.test.ts`；Plugin `test/unit/McpToolSchemaHonesty.test.ts` | 不增加退休入口，不误删旧内部/公共能力 |
| 若另行批准 Agent 接线 | `AlembicAgent/test/tool-system.test.ts:716–759`、`test/tool-schema-projection.test.ts:160–176` | 使用真实 host adapter 才证明可用；limit 不变 depth，保留异步等待、this、备用路径、嵌套结构和 unavailable |

本轮没有执行 runtime probe，所以不将静态能力缺口标成已复现 P1/P2 回归。报告给出的是当前生产状态、接口差异与可复核的接入约束；SDK 实际绑定质量和项目级失效行为需要独立真实批次证据。
