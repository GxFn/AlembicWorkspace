# P5 外层现状梳理

日期：2026-10-01。来源：三个只读子代理的阅读结论，本窗口尚未逐条复核——实现时用到的每一点都要先核实。
路径相对工作区根。标注"（推断）"的是子代理从代码路径推出、没有直接读到的结论。

## 1. Plugin 的 `alembic_graph`

主文件 `AlembicPlugin/lib/service/project-knowledge-context/project/ProjectGraphProvider.ts`（6,652 行）。

- 13 种查询 = 9 种 ProjectContext 查询 + 4 种派生遍历（path、impact、neighborhood、stats）。
- 四种派生遍历都是：每次请求用 ProjectContext 的回答在内存里拼一张图，再做广度优先。
  - 没有明确文件路径时走"宽构建"：space、各 repo、最多 4 个模块种子的 module / module-layers、map。
    这种构建里**不跑任何 file-flow**，调用关系只来自模块的跨层边界。
  - impact / neighborhood 带文件路径时走"窄构建"：只查所在 repo 和这一个文件的 file-flow。
- 调用边：Core 的 file-flow 里 `callers` 与 `callees` 是同一组关系的两种排序，只有本文件的调用点；
  跨文件目标只有 JS/TS 的导入绑定。Plugin 不看 `unresolved`，未解析的调用也会被画成指向同文件
  合成符号的 `calls` 边（推断）。
- 关系类型表里的 `calledBy`、`dependsOn`、`referencesSymbol` 从未产出。
- 遍历算出的统计、路径是否找到、深度等结果字段不在输出契约里，不会给到调用方。
- 输出恒带 `sourceOfTruth: false`、`callClaimsRequireSourceVerification: true`。
- Plugin 生产代码没有任何地方读写 Core 的索引；依赖注入里没有注册 `sourceGraphRepository`。
- 图工具的处理器拿到的是一个空壳容器，没有数据库句柄；旁边的只读执行器（recipe-map、search）
  的做法是把库文件复制到临时目录再只读打开。
- 如果派生遍历改读索引，约 400–450 行（遍历与窄构建的专用分支）会变得多余（推断）。

## 2. 图门禁与图引用

规则在 `AlembicCore/src/domain/knowledge/recipe-authoring-spec/gateRules.ts`（`graph-evidence`，
拒绝码 `GRAPH_REF_INVALID`、`STALE_GRAPH`，不可豁免）。

- 门禁**不接收任何图输入**，只看候选条目自己的字段：
  - 触发"关系断言"：`graphRefs` / `sourceGraphRefs` / `relations` / `relationships` 任一字段为真，
    或三个布尔标记之一为 true，或描述、正文、理由里出现 call chain、caller、callee、called by、
    invokes、调用链、调用方、被调用。
  - 通过条件：至少有一个非空字符串引用，且没有引用含独立单词 stale、partial、pending。
  - 不检查引用的格式、是否存在、是否新鲜、是否相关。路径里带 `pending` 的引用会被误判为过期。
- 主进程路径（Alembic 经 Agent）：
  - Agent 的 `graph` 工具读 `ctx.projectGraph` 与 `ctx.codeEntityGraph`；Alembic 传的是
    `projectGraph: null`，后者从不设置，所以所有图动作都不可用。
  - 自动注入步骤把分析阶段收集到的图证据抄进 `reasoning.graphRefs`；证据只在类与协议查询的结果
    带 `filePath` 时产生（`graph:class …`、`graph:protocol …`，最多 8 条）。调用方、被调方、
    影响面、搜索的结果从不成为引用。
  - 于是这条路上门禁唯一走得通的办法是让模型把断言改写掉。
- Plugin 路径：宿主模型可以把任意字符串填进 `sourceGraphRefs`（比如 `alembic_graph` 给的
  ProjectContext 引用 id），门禁不核验。
- `callGraphResult`、`panoramaResult`、`astProjectSummary`、`guardAudit` 在生产里恒为 null。
- 提示词里多处让模型"用 graph 查调用方"（Agent 的 `GenerateAnalyze.ts`、`insightAnalyst.ts` 等）。

## 3. 宿主对索引的使用

- 只有 Alembic 写索引：每次 AI 维度挖掘的准备阶段调一次
  `SourceGraphLifecycleService.catchUpOnStartup`（`AiDimensionPreparation.ts`），传
  `projectRoot`、`projectScopeDescriptor`、`codeGraph: { dataRoot }`、`signal`，不传 `repoId`。
- 结果只取计数；环境变量 `ALEMBIC_SOURCE_GRAPH_EVIDENCE=1` 时才把计数与就绪标志放进一条证据起点。
- 没有任何宿主读关系。Core 的根出口只导出 `SourceGraphLifecycleService` 与两个类型，
  查询服务不在任何包出口里；仓库类可从 `@alembic/core/repositories` 取到。
- Dashboard 的图相关接口读的是知识条目之间的边，不是代码。

## 4. 模块归属的推导副本

根因：Core 的 `map` 查询要求调用方传 `moduleSeeds`；`repo` 查询内部算出了"文件属于哪个目标"，
但没有对外给出。于是各处自己推：

- Alembic：`ProjectContextWorkflowFacts`（种子上限 6）、`ProjectMapModules`（含自写的
  Package.swift 正则与目录前缀启发式）、`ProjectContextConsumerFacts`（种子上限 12）、
  `PanoramaEndpointFacts`、`ModuleMiningEvidence`、Wiki 的路径推断。
- Plugin：`project-context-analysis`（Alembic 第一份的近似拷贝）、`ProjectGraphProvider`、
  `ModuleService`（种子上限 24）。
- Core：`plan/facts/collectProjectContext`、`plan/facts/projectSourceFacts`、
  认证的 `inferOwnerModuleIds`（纯路径启发式，含写死的项目名）。
- Agent 不推导，只消费宿主给的模块。

## 5. `'spm'` 判断

两个宿主用 `packageSystems.some(kind === 'spm')` 计算 `hasSpm`，Core 实际给出的是
`'swift-package-manager'`，所以恒为假；没有任何地方读 `hasSpm`。字符串 `'spm'` 在 Core 里只作为
发现器 id 与依赖图的 `source` 出现。

## 6. 协作注意

AlembicAgent 有另一个窗口在同时修改（工作树里有未跟踪文件，提交历史在推进）。
本窗口在那里只动与图引用有关的文件，只提交自己改的文件。
