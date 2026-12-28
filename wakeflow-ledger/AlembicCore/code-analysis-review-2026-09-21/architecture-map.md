# 当前代码分析与架构理解能力地图

基线：Core main@0308cf9；Main main@b6b0ece；Plugin main@a0a18e4；Agent main@be0a4dd。以下是已追踪的生产链和关键实现，不把公共类型、接口名称或手工注入测试数据当成生产能力。没有声明所有语言walker、所有discovery parser已逐行审毕。

## 现有链路

```mermaid
flowchart TD
  Scope["ProjectScope：项目/仓库/目录边界"] --> Discovery["Discoverer：构建清单/targets/声明依赖"]
  Discovery --> Repo["ProjectContext repo / module seeds"]
  Live["实时源码读取"] --> AST["AstAnalyzer / language walkers"]
  AST --> Files["fileSymbols / fileFlow"]
  Files --> Module["moduleLayers / module / map"]
  Repo --> Module
  Module --> Arch["层级/环/热点/架构风格启发式"]
  Module --> Capture["Foundation capture / certified artifact"]
  Frozen["先捕获的源码字节"] --> Capture
  Capture --> Plugin["Plugin图投影与 strict流程"]
  Live --> Index["SourceGraphIndexer：独立索引链"]
  Index --> DB["source_graph_* SQLite"]
  DB --> Starter["Main挖掘准备 / 可选starter"]
  AST --> Guard["Guard语法与Recipe规则"]
  AST --> Chunk["ASTChunker语法分块"]
```

持久SourceGraph、即时ProjectContext、旧CallGraph/CodeEntityGraph并非同一个后端。当前第一条链能输出模块/层级/依赖/环等结构，但不能概括为编译器级架构语义。

## 文件与模块职责

以下路径除特别标记外相对AlembicCore；“关键路径”表示审查了本次涉及的生产/消费、状态与失败链，不等于该文件每个分支都经过执行验证。

| 文件/组 | 已实现职责 | 能力边界与CodeGraph取舍 | 审查深度 |
| --- | --- | --- | --- |
| core/discovery/ProjectDiscoverer.ts | detect/load/listTargets/getTargetFiles/getDependencyGraph合同 | 构建声明与源码调用关系分开；保留合同及真实实现 | 合同全文 |
| core/discovery/DiscovererRegistry.ts、index.ts、DiscovererPreference.ts | 九类discoverer注册、按置信度选择、歧义/偏好 | 全局注册的对象还持项目可变状态，D-1已复现串项目 | 关键路径+真实入口probe |
| core/discovery/NodeDiscoverer.ts | package/workspaces、targets、依赖声明与文件扫描 | workspace glob为简化展开，不是完整构建系统求值；保留声明事实 | load与依赖/扫描路径 |
| core/discovery/SpmDiscoverer.ts | Package.swift、package/target/contains/depends_on | 静态解析，含300文件扫描上限；不等同实际编译依赖求值 | 依赖、target、扫描路径 |
| core/discovery/{Go,Rust,Jvm,Dart,Python,Generic,CustomConfig}Discoverer.ts | 各生态声明/目录结构；CustomConfig接CMake、Gradle、Ruby DSL、Starlark、YAML/JSON等 | 继续属于Build/Ownership事实来源，不能用函数call graph替换 | 边界与依赖输出部分审查 |
| core/AstAnalyzer.ts、core/ast/index.ts、parserInit.ts | AST运行时、插件与Parser/Tree生命周期 | 本轮沿用已修复的资源管理；CodeGraph未覆盖的真实语法消费者保留 | 调用与生命周期边界 |
| core/analysis/CallGraphAnalyzer.ts、SymbolTableBuilder、ImportPathResolver、CallEdgeResolver、DataFlowInferrer | 符号/FQN、导入、调用候选和推断数据流 | 存在实现，但本次四仓生产扫描未找到CallGraphAnalyzer实例化接线；不是首条迁移入口 | 分析链相关部分 |
| service/project-context/sourceSlice/fileAccess.ts | realpath边界、读文本、短hash、行信息 | 可作为统一SourceReader基础，当前多个请求会分别读取实时文件 | 关键路径 |
| service/project-context/fileSymbols/{fileSymbols,extract,normalize,ranges,naming}.ts | 声明提取、范围和稳定ref | 最小的首批CodeGraph事实适配入口 | 关键路径 |
| service/project-context/fileFlow/{fileFlow,extract,normalize,contracts}.ts | import/export/callSite、本文件关系及未解析原因 | JS行解析与AST并用；保留关系种类与unknown，后续共用一次提取 | 关键路径 |
| service/project-context/shared/moduleLayers-module/contracts.ts | module seed、文件归属、目录清单 | PC-3确认吞目录读取错误；应统一完整性报告 | 关键路径+fault probe |
| service/project-context/moduleLayers/moduleLayers.ts、module/module.ts | 文件组、模块角色、层级、边界与公共表面 | 内部直调默认handler；O-1实测重复解析 | 关键路径+调用计数 |
| service/project-context/shared/module-map/contracts.ts、map/map.ts | 跨模块汇总、拓扑深度、环、热点、major flows | PC-2确认多owner被单值覆盖；层级/流是图投影，不等于业务数据流证明 | 关键路径+纯函数probe |
| service/project-context/architectureIntelligence/{architectureIntelligence,contracts}.ts | 领域信号、风格、耦合/复杂度与补充建议 | 使用名称/库/配置/图特征加权；confidence是启发式分数，不是准确率；fileToModule也为单值映射 | 评分与归属相关部分 |
| service/project-context/interface/*、ProjectContextService.ts、capabilities.ts | 请求标准化、分发、投影、裁剪、脱敏 | 对外入口应保持；内部注入要覆盖全部子请求 | 关键路径 |
| service/project-context/foundation/{capture,nodePorts,requestV2,ownersV2,readiness,frozen,store,scope}.ts | 源清单、范围/归属、冻结字节、回执与可重放证据 | PC-1确认输出与冻结字节未完全绑定；终态fence不能排除ABA | 关键路径+真实NodePorts probe |
| service/plan/facts/{collectProjectContext,projectSourceFacts,projectInfoTree,transientTransport}.ts | 多目录计划事实收集、完整信息树、维度证据和轻量投递 | 与legacy workflow、certified capture存在不同读取入口；迁移应共用事实，不复制新扫描器 | 调用、清单、层级/预算部分 |
| service/source-graph/SourceGraphIndexer.ts | 清单、hash、JS/TS正则声明及相对imports；非JS部分AST符号 | 不产生内置calls；SG-1/2/3确认增量/状态/NodeNext问题 | 关键路径+真实SQLite probe |
| service/source-graph/{SourceGraphService,SourceGraphLifecycle,SourceGraphQueryService}.ts | 换代编排、查询、片段、影响与测试建议 | SG-4/5确认新鲜度与预算缺陷；callers/callees未限定calls，impact为局部传播 | 关键路径+查询probe |
| repository/source-graph/SourceGraphRepository.ts、domain/source-graph/SourceGraphContracts.ts | 四表、事务、行映射与状态/图DTO | 同步事务应保留；分页读取与内部完整扫描必须分开 | 关键路径+真实SQLite probe |
| service/guard/GuardCheckEngine.ts、infrastructure/vector/ASTChunker.ts | 上下文语法谓词/复杂度与源码分块 | 仍需源码与Tree，不能只拿符号列表替换 | 实际消费者边界 |
| service/production/StrictFactExecution.ts | 冻结事实backend、见证、执行回执和manifest | 真实授权factory/producer/hash身份保留，不接受结构化伪造backend | 接入与裁决边界 |

## 宿主与证据消费

| 仓库/文件 | 当前接线 | 对接要求 |
| --- | --- | --- |
| Main AiDimensionPreparation / AiDimensionSessionRunner | 总会维护SourceGraph；开关只控制starter注入 | 建库与“可查询”必须分别验证；目前projectGraph端口为空 |
| Main CertifiedProjectFactsRuntime / ProjectContextWorkflowFacts / IncrementalRescanWorkflow | strict certified与legacy/rescan是分开的生产链 | 不把一条链的成功推广到全部构建入口 |
| Plugin PluginCertifiedProjectFactsProducer / structure.ts / ProjectGraphProvider | certified broad图与显式文件窄读 | 窄读中的实时来源需独立验证，不能借用旧snapshot指纹 |
| Plugin ProjectContextBuildSessionManager | 缓存、分页、取消、lease/readback | 替换后继续保留所有权及源版本绑定 |
| Agent graph.ts / code.ts → runtimeBridge / AgentRuntime → EvidenceCollector → analysisArtifact / insightProducer | 工具结果进入分析/生产证据 | A-1确认图结果丢失；A-2确认搜索范围丢失 |

架构风格、模块角色和复杂度属于解释层。CodeGraph接入后需显式选择哪些边参与耦合/环/层级统计，避免把contains、类型引用、启发式调用全混为同一种依赖。知识图管理Recipe关系，继续独立于源码图。
