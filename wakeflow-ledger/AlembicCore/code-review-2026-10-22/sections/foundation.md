# 基础设施、公共入口与 Guard 审阅

基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。这是只读源码审阅；没有修改产品源码、提交、分支、vendor 或工作流状态。逐文件阅读级别见总清单，`full` 表示实际全文阅读，`partial` 表示入口、关键方法或用例/声明选读。执行测试与人工全文阅读是两种独立证据。

## 公共入口与分层

`package.json` 是对外 API 权威：68 个 export，61 exact、7 wildcard；31 stable、8 provisional、29 transitional。内部目录存在不等于允许外层直接 import。`src/index.ts` 聚合基础层及明确选中的共享入口，知识、数据库、搜索、向量、项目事实、宿主工作流、production 与 sustain 各有门面。`repositories.ts` 将一个 database handle 装配为14类仓储；`memory.ts` 封装 raw SQLite→Drizzle 及语义记忆表，`report.ts` 的读取类型只提供 query/stats。

`core/` 是分析叶子，不是高于全仓的总控层。运行时依赖由 `config/layer-contract.json` 约束，type-only bridges有明确豁免。例外包括数据迁移读取维度注册表，以及AST chunker消费分析叶子。子区规则进一步固定syntax→facts→linking→index→query的方向。此轮门禁读取602条跨区运行时import与341条type桥，通过4条子区规则。

三个实际消费者位于 `Alembic/lib`、`AlembicPlugin/lib`、`AlembicAgent/src`；三份 package manifest 都配置 `file:../AlembicCore`。实际下游扫描分别有654、518、290个Core引用。Core自身不持有MCP server/CLI/dashboard/tool router/agent本体；目录、入口、类名与import的边界测试均存在且通过。

## 路径与持久化坐标

`projectRoot` 指向源码，`dataRoot` 指向运行数据。标准模式两者相同；Ghost将数据放到外置workspace；ProjectScope支持多folder，控制根不作为源码folder，新Scope仅允许Ghost存储。`WorkspaceResolver.fromProjectScopeRegistry` 是扫描/写入路径的默认恢复入口；有意的单根路径需注记。

`ProjectRegistry` 按realpath生成稳定ID，普通register保留已登记模式；显式setWorkspaceMode才改模式。`ProjectScope`处理最长前缀定位、qualified source身份以及歧义ref。`WriteZone`把Project/Data/Global路径用类型分开；`PathGuard`是写入检查。类型分区与运行时真实文件边界必须同时正确：本次源码probe已证实`.asd`软链接可把实际写入转向根外，lexical guard仍返回允许（见R02）。

配置有两条不同线：ConfigLoader合并包配置并进行非阻塞schema警告；WorkspaceSettingsStore保存工作区settings与secrets并掩码展示，写前拒绝损坏JSON。后者仍保留provider配置字段和兼容职责，不能凭职责文档推断这些字段已从Core移除。不得读取真实secret来完成代码审查，本次仅阅读实现与隔离测试。

## 事件、信号与资源生命周期

EventBus是同步EventEmitter。emitAsync按注册次序串行await，首个拒绝中止后续监听器。历史环是观测记录，不是重放队列；无监听器则事件丢失，重启不补发。SignalBus提供类型/通配同步广播并隔离监听器异常；SignalBridge转发到EventBus。SignalTraceWriter写JSONL；SignalAggregator按类型滑窗聚合、限制5000项、记录overflow和baseline异常。

CacheService仅是进程内TTL缓存，adapter借用同一个实例；有数据才启动unref清扫、清空停止、shutdown后set可重用。TimerRegistry统一资源清理，dispose后再次登记会诊断但不会再回收；宿主应先flush待写队列，再dispose。ShutdownCoordinator按LIFO关闭hook，限时退出，不能由纯import启动进程信号监听。

## Guard完整路径

1. `GuardService.createRule/enableRule/disableRule` 以 `KnowledgeEntry(kind=rule, knowledgeType=boundary-constraint)` 保存规则。file store存在时走统一file-first提交，然后失效引擎缓存并写audit。
2. `GuardCheckEngine.getRules`读取允许生命周期的DB规则，分regex/AST，合并内置与增强包，统一筛选语言和disabled rules。
3. `checkCode`再按path/test/scope筛选，执行逐行regex、跨行启发式和AST两层检查，记录命中计数并附reasoning。
4. `auditFiles`汇总每文件结果并追加跨文件检查（直接循环依赖、重复声明、init、extension）。返回violations、uncertain与capability report，并向SignalBus发送guard/盲区信号。
5. ViolationsStore持久化历史；GuardFeedbackLoop比较历史消失的ruleId并确认使用；RuleLearner用人工反馈计算precision/recall/F1；ExclusionManager维护路径、单文件规则、全局规则三级排除。

重要限制：regex与部分跨行/跨文件检查是启发式；没有报错不能直接证明所有规则均执行。当前批量capability report丢失层计数与skip/boundaries，实测有uncertain仍返回100%（R03）。注入/g正则时lastIndex在连续行间泄漏，三行违规只报1和3（R04）。这两项均由当前源码隔离probe证实。

## 质量门禁与文档现状

已实跑TypeScript、全量Vitest、Biome、public API、层方向、consumer import、scope检查。测试213文件通过/1跳过，2605用例通过/1跳过。无产品源码修改，因此未重新构建dist或运行发布流程；public API预算门禁读取现有dist，其结论不能解释为本次重新封装的发布验收。

脚本的职责应逐个看：clean-dist与codemod有显式写行为，foundation/strict probes会建临时或报告产物；文档里“所有scripts只读”和“包入口无filesystem读取”的绝对表述与当前实现并不完全一致（packageRoot导入时读取package.json）。这作为文档一致性观察，不据此擅自删兼容能力。

## 审查发现与观察

- R02：PathGuard/WriteZone对符号链接缺少真实目标边界校验，隔离写入已复现。
- R03：Guard批量capabilityReport聚合遗失检查统计，coverage错误显示100%，已复现。
- R04：外部global/sticky RegExp跨行lastIndex状态导致漏报，已复现global场景。
- 观察：GuardService.searchRules先分页再过滤规则并将total改为页内长度，需要补真实查询分页回归；未纳入本轮已复现主发现。
- 观察：SignalTraceWriter/ReportStore读取全量JSONL后分页、部分异常静默；SignalBridge未提供dispose。需结合宿主数据量/装配寿命判断优先级。

本轮发现来自代码与验证，不自动成为实施任务。修复建议保持现有exports、wire与持久化兼容；任何修复应先补本报告对应失败场景，再走Core及下游边界验证。
