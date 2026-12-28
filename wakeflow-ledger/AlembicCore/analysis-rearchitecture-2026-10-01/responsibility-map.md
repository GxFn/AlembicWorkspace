# 目标项目分析与挖掘模块：职责地图（现状）

日期：2026-10-01。基线：AlembicCore `063adf2`、Alembic `9c6092f`、AlembicPlugin `2e6e917`、AlembicAgent `819f71a`。
范围：AlembicCore 内与"分析目标项目、把事实变成挖掘上下文"有关的全部代码，以及三个外层仓库对它的消费。

证据等级：**[核]** 为本窗口亲自读码或跑扫描核实；**[报]** 为只读子代理的阅读结论，本窗口抽查过关键点但未逐条复核。
扫描口径：`AlembicCore/src`、`Alembic/lib`、`AlembicPlugin/lib`、`AlembicAgent/src`、`AlembicDashboard/src` 为生产代码，
各仓库 `test/` 为测试。数据见 `data/outer-consumers.json`、`data/core-area-import-edges.json`。

## 1. 规模

Core `src/` 共 629 个文件、171,455 行。本模块约占 99,000 行：

| 区域 | 行数 | 说明 |
|---|---|---|
| `core/ast` + `core/AstAnalyzer.ts` | 10,110 | tree-sitter 运行时与 11 种语言插件 |
| `core/analysis` | 2,798 | 调用点提取器 + 旧调用图引擎 |
| `core/discovery` | 7,865 | 构建系统与模块发现 |
| `core/enhancement` | 3,753 | 框架增强包 |
| `infrastructure/analysis` + `infrastructure/io` | 2,422 | CodeGraph 子进程、输入读取与快照 |
| `service/code-analysis` | 1,020 | CodeGraph 捕获式解析 |
| `service/project-context`（不含 foundation） | 13,592 | 查询协议与九种查询 |
| `service/project-context/foundation` | 8,097 | 认证 |
| `service/source-graph` + domain + repository | 6,485 | 持久图索引 |
| `service/knowledge/CodeEntityGraph` + `repository/code` | 1,724 | 另一套实体图 |
| `service/plan` | 5,152 | Plan 事实与意图 |
| `service/production` | 16,650 | 严格生产 |
| `workflows` | 16,860 | 简报、分析包、会话、持久化、覆盖 |
| `types`（快照族） | 1,851 | 跨层类型 |

## 2. 职责与现有实现

每项职责理想上只有一个实现。下表列出现在各有几个。

| # | 职责 | 现有实现 | 个数 |
|---|---|---|---|
| R1 | 读取目标项目输入（枚举、读文件、忽略规则、冻结） | `infrastructure/io/ProjectSourceReader`（live）、`ProjectInputSnapshot`（记录/重放）、`ProjectInputView`、`foundation/nodePorts` 自己的 fs 盘点、`core/discovery` 各自的遍历、`service/plan/facts/projectSourceFacts` 的遍历、`moduleLayers-module/contracts` 的遍历、`SourceGraphIndexer` 的盘点、`core/enhancement/detectFrameworks` 直接用 `node:fs` | 9 |
| R2 | 解析（语法运行时、语法加载） | `core/ast/parserInit` + `AstAnalyzer`；CodeGraph 自带 | 2 |
| R3 | 单文件符号大纲 | `AstAnalyzer.analyzeFile` → `fileSymbols/extract`；CodeGraph SDK 符号（`codeGraphSymbols`）；SourceGraph 正则符号；SourceGraph AST 符号 | 4 |
| R4 | 单文件出现点（导入、导出、调用点） | 各语言插件 + `core/analysis/*Extractor` → `fileFlow/extract`；CodeGraph `extractFromSource` | 2 |
| R5 | 导入目标解析 | `ImportPathResolver`、`service/code-analysis/moduleSourceCandidates`、SourceGraph `resolveRelativeImport`、模块图的导入拼接、CodeGraph | 5 |
| R6 | 调用链接（调用点 → 目标符号） | `fileFlow/normalize`（同文件）、`CapturedCodeGraphCalls`（跨文件，仅 import）、旧引擎 `CallEdgeResolver`（无生产调用方）、Plugin `ProjectGraphProvider` 自建 | 4 |
| R7 | 模块发现与归属 | `core/discovery` 目标、`resolveProjectContextModuleSeed`（自带遍历与角色推断）、`foundation/nodePorts.inferOwnerModuleIds`（路径启发式）；外层另有 5 份种子推导 | 3 + 5 |
| R8 | 图的持久化与新鲜度 | SourceGraph 四张表、`CodeEntityGraph`（`code_entities` + `knowledge_edges`）、`ProjectGraph` + `GraphCache`（文件缓存）、Plugin 内存图 | 4 |
| R9 | 图查询（调用方、被调用方、影响面、路径） | `SourceGraphQueryService`（无生产调用方）、`CodeEntityGraph`（从未被构造）、Plugin `ProjectGraphProvider`（13 种查询，自己做 BFS）、`file-flow`（只有本文件、无反向） | 4 |
| R10 | 对宿主的查询协议 | `domain/project-context` + 九个处理器 | 1 |
| R11 | 认证（输入与输出的可复现性） | foundation V1、V2；`service/production` 的见证层再证一遍 | 2 + 1 |
| R12 | 挖掘上下文组装 | Core `collectProjectContext`、Main `ProjectContextWorkflowFacts`、Plugin `project-context-analysis`；简报有快照分支与 ProjectContext 分支 | 3 + 2 |
| R13 | 挖掘门禁 | `domain/knowledge/recipe-authoring-spec/gateRules`（含 `GRAPH_REF_INVALID`） | 1 |
| R14 | 框架知识 | `core/enhancement` 15 个包；生态识别另有 4 处 | 1 + 4 |
| R15 | Guard 的 AST 规则 | `GuardCheckEngine` + `AstAnalyzer` 内的三个查询函数 | 1 |

辅助表的重复 **[报]**：扩展名到语言的映射 9 处（`.tsx` 在 `LanguageService` 里是 `typescript`，在 `parserLanguage` 里是 `tsx`）；
忽略目录 7 处；角色推断 3 处；`encodeRefPart` 定义 8 次且有两种行为。

## 3. 倒挂

倒挂指依赖方向或事实来源方向与职责层次相反。

1. **第三方 SDK 被放在自有 AST 之下当单文件符号源。** `FileAnalysisSession` 先跑自有 AST，再把结果作为 `legacy`
   交给 CodeGraph 重新产出符号与 flow，并要求两边调用点一一对应，否则整文件不可用。正确方向是：自有层是身份空间，
   外部索引器只补充边。**[核]**
2. **索引建在查询协议的内部之上，协议却不读索引。** `service/source-graph` 导入 `service/project-context/{analysis,fileFlow,fileSymbols,shared}`
   和 `service/code-analysis`；而 `file-flow` 每次查询重新计算，没有反向查询。索引只由 Main 的 `AiDimensionPreparation`
   在挖掘准备阶段构建，产出只取计数，且在环境变量开关之后。**[核]**
3. **`service/code-analysis` 与 `service/project-context` 互相导入**（6 + 2 + 2 + 4 + 3 + 3 条对 2 + 1 条）。
   `project-context` 内部 `analysis` 与 `fileFlow`、`fileSymbols`、`sourceSlice`、`interface`、`shared`、`ProjectContextService` 之间成环。**[核]**
4. **语法层依赖"分析层"。** `core/ast` 的语言插件导入 `core/analysis`（10 条），而 `core/analysis` 只有 1 条指向 `core/ast`；
   `core/ast` 与 `core/AstAnalyzer.ts` 互相导入。`AstAnalyzer` 里还有面向提示词的文本渲染 `generateContextForAgent`。**[核]**
5. **认证层自己推断模块归属。** `foundation/nodePorts.ts` 的 `inferOwnerModuleIds` 用路径启发式，写死了
   `Sources/{Core,Infrastructure,Features}` 布局和项目名 `'BiliDili'`，没有用发现层的结果。
   严格生产的事实执行以这个归属作分母。**[核]**
6. **通用哈希工具从认证模块导出。** `service/production`（7 个文件）、`service/knowledge`、`service/plan/intent`、`service/vector`
   从 `project-context/foundation/canonical` 取 `hashCanonicalJson`，而它本就在 `shared/canonicalJson.ts`。**[核]**
7. **新事实被塞进旧形状。** `buildProjectContextMissionBriefing` 把 ProjectContext 的结果伪装成旧的
   `DependencyGraph`、`LocalPackage`、`Panorama` 形状再交给旧简报函数，于是每个模块都被当成"本地包"，
   非目标名的图节点被标成"第三方依赖"。**[报]**
8. **事实来源在外层分叉，Core 的同名实现只剩测试在用。** 维度完成流程 Core 734 行为测试专用，生产跑的是 Plugin 的 2,128 行分叉；
   ProjectContext 采集在 Core、Main、Plugin 各一份，种子上限分别为无、6、25。**[报，已抽查调用方]**
9. **门禁先于能力。** 提示词让模型用 `graph` 查调用方，`GRAPH_REF_INVALID` 拒绝没有图引用的调用链结论，
   但生产里 `projectGraph`、`callGraphResult` 等输入恒为 `null`，没有任何路径能产出合法的图引用。**[核]**
10. **外层仓库的测试钉住 Core 的死代码。** `./test-fixtures` 导出旧调用图引擎，唯一消费者是 Plugin 的 16 个测试文件。**[核]**

## 4. 无生产调用方的代码

"无生产调用方"指四个仓库的生产目录里没有任何导入或调用；带 * 的仍被测试或冒烟脚本引用。

### 4.1 分析侧 **[核]**

| 代码 | 行数 | 现存引用 |
|---|---|---|
| `core/analysis/CallGraphAnalyzer.ts`、`CallEdgeResolver.ts`、`DataFlowInferrer.ts`、`SymbolTableBuilder.ts` | 1,156 | * `test-fixtures`、Core 2 个测试、Plugin 1 个测试 |
| `AstAnalyzer` 的 `analyzeProject`、继承图、指标聚合、`generateContextForAgent` | 约 350 | * `test-fixtures`、Plugin 4 个测试 |
| `core/ast/ProjectGraph.ts` | 851 | * Core 1 个测试 |
| `infrastructure/cache/GraphCache.ts` | 173 | * Core 1 个测试 |
| `service/knowledge/CodeEntityGraph.ts` | 1,234 | * 从未被 `new`；Core 2 个测试；Agent 只有一个结构化接口名 |
| `SourceGraphQueryService`、`SourceGraphService` | 2,084 | * 仅 Core 测试（按计划将接入，不是删除对象） |
| SourceGraph 的正则符号与正则导入路径 | 约 180 | 仅在未注入 CodeGraph 时走到 |

`repository/code/CodeEntityRepository.ts`（490 行）在 Plugin 的依赖注入与两个仓库的 `CleanupService` 里有生产引用，只用于清表，不属于此表。

### 4.2 挖掘侧 **[报，已抽查入口调用方]**

| 代码 | 行数 | 说明 |
|---|---|---|
| 旧 `ProjectSnapshot` 分支：`buildMissionBriefing` 的 ast/callGraph/codeEntity/guardAudit 汇总、快照分析包、`projectSnapshotBuilder`、`SnapshotViews`、内部呈现器 | 约 3,000 | 所有宿主入口都走 ProjectContext 分支；两个宿主各有测试禁止使用 `ProjectSnapshot` |
| `workflows/surfaces/presentation/LanguageExtensionBuilder.ts`、`TargetFileMapBuilder.ts` | 1,028 | 只被上面的死呈现器调用 |
| `HostAgentDimensionCompletionWorkflow.ts` | 734 | * 测试专用；生产用 Plugin 分叉 |
| `MiningSessionStore` 中未被调用的 API | 约 400 | 只有 4 个方法在用 |
| `FileDiffPlanner.evaluate` 与快照存储的读取、差异、推断侧 | 约 400 | Main 读自己的快照行 |
| `service/plan/status` | 584 | * 测试专用 |
| 增强包的 `detectPatterns`、`preprocessFile`、`getExtraDimensions`、`getReferenceSkillPath` | 约 2,500 | 生产只用 `getGuardRules`（约 616 行） |
| `EvidenceStarterBuilder` 里依赖旧输入的起点 | 约 350 | 输入恒为空 |

### 4.3 严格生产与认证 **[报，已抽查]**

| 代码 | 行数 | 说明 |
|---|---|---|
| `StrictProductionAuthority.ts` | 2,846 | `createStrictProductionAuthorityReceiptV1` 只有 Core 测试调用 |
| 语义评审 V1–V4 的旧版本 | 约 2,100 | Main 只接受 `schemaVersion === 5` |
| 认证 V1 入口与仅测试使用的导出 | 约 400 | `captureCertifiedProjectFacts`、两个 readiness 评估器等 |
| 依赖归属分类 | 约 1,040 | 没有生产生产方；Plugin 合成这些字段只是为了通过 readiness |
| 工件里没有读者的字段 | — | `projections`、详情决策与预览、`legacyEntries`、两个请求信封索引、`blobTable`、`ownersV2` |

严格生产是可选的冷启动路径：任务体带 `strictProduction` 才进入，且生产代码里没有写授权回执的地方。
它 16,650 行里只有约 16%（`StrictFactExecution` 与其回执）接触目标项目分析，其余管 LLM 挖掘步骤与发布。

## 5. 对外出口与外层消费

Core 有 68 个导出子路径。与本模块有关的消费情况 **[核]**：

| 子路径 | 外层生产消费 | 备注 |
|---|---|---|
| `./core`、`./core/analysis`、`./core/ast`、`./core/ast/*`、`./core/discovery`、`./repository/code*` | 无 | 在 `config/public-api-boundary.json` 里属于 transitional-internal 档 |
| `./test-fixtures` | 无（Plugin 16 个、Alembic 2 个测试文件） | stable-public 档；导出旧引擎与发现层内部符号 |
| `./project-context` | Alembic 5、Plugin 7、Agent 1 | `withCodeGraphProjectContextSession` 有 3 个生产调用点，`getCodeGraphProjectContextIdentity` 1 个 |
| 根入口的 `SourceGraphLifecycleService` | Alembic 1 | `AiDimensionPreparation` |
| `./project-context-foundation` | Alembic 20、Plugin 6、Agent 1 | 其中 15 个 Alembic 文件只用哈希工具和类型 |
| `./production` | Alembic 6、Agent 9 | 未接线的 SPA 不在消费名单里 |
| `./service/planFacts` | Alembic 2、Plugin 5 | 约 30 个导出函数无人使用 |
| `./host-agent-workflows` | 57 个文件 | 95 个符号在用 |
| `./enhancement` | Alembic 2、Plugin 2 | 只用初始化与取注册表 |
| `./infrastructure/cache` | Alembic 1 | 只用 `initCacheAdapter` |
| `./workflows*`（10 个子路径） | 无 | 生产与测试都没有导入 |

CodeGraph 引擎在外层只有四个调用点：Alembic `CertifiedProjectFactsRuntime.ts`、Plugin `PluginCertifiedProjectFactsProducer.ts`、
Plugin `ProjectGraphProvider.ts`、Alembic `AiDimensionPreparation.ts`。保住 `withCodeGraphProjectContextSession` 的签名即可让它们不改代码。

## 6. 主要语言视角的能力缺口

| 语言 | 现状 |
|---|---|
| TypeScript / JavaScript | 提取完整；同文件解析可用；跨文件只有标准导入写法经 CodeGraph 可解（NodeNext 的 `.js` 写法为零） |
| Swift | 调用点缺 init/deinit 体、属性初始值、扩展内类名；跨文件解析为零；模块图只有导入边；`self` 不被当作同类接收者 |
| Objective-C | 不提取消息发送；`.h` 不解析；符号只有 `.m` 里的类与方法 |
| 模块发现（Swift/ObjC） | 只认 SPM；没有 pbxproj 与 Podfile 解析，这类仓库落到"整仓一个目标" **[报]** |
| 模块发现（混合仓库） | 根目录同时有 `Package.swift` 与 `package.json` 时判为歧义，不产出任何目标；偏好文件没有生产写入方 **[报]** |
| 宿主侧 | 两个宿主用 `kind === 'spm'` 判断，Core 产出的是 `swift-package-manager`，`hasSpm` 恒为假 **[核]** |

## 7. 一句话总结

本模块的问题不是缺功能，而是同一件事有多份实现且互不相通：提取四份、导入解析五份、调用链接四份、图存储四份。
真正在生产里起作用的只有"自有 AST 的单文件事实"和"捕获式 CodeGraph 的 import 绑定"两条，其余要么没人调用，
要么被 `null` 喂空。索引和查询服务已经写好，却没有接到协议上。
