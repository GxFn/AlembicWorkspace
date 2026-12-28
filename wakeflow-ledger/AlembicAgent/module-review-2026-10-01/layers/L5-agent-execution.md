# L5-agent-execution 层汇总审阅（2026-10-01）

> 只读审阅汇总：输入为 U19–U32 十四个单元的逐文件记录与 verify/ 下的核实投票。结论以当前 main 工作区代码为准，三条 high 发现已抽查源码复核（AgentRuntime#prepareIteration 的 forceSummary、BudgetController 无预算分支、withProducerCoverageBudget）。没有修改仓库文件。

## 概述

L5-agent-execution 共 55 个文件（U19–U32），覆盖 Agent 执行层的全部运行时：父 run 协调器（AgentRunCoordinator）、策略协议与 Single/FanOut/Pipeline 三种策略、ReAct 引擎 AgentRuntime 及其支撑（LoopContext、ExitController、BudgetController、Policy 引擎）、每轮模型输入装配与工具可见性（LLMInputAssembly/llmInput/ProviderToolChoicePolicy/MessageAdapter/SystemPromptBuilder）、收尾（forcedSummary/finalAnswer）、工具管道（ToolExecutionPipeline 与 toolPipeline/*、toolReceipt、toolOutcomes）、可观测性（DiagnosticsCollector、HookSystem、AgentEventBus、processEvents、Redaction、PcvNodeEvidenceRecorder）以及运行时公开清单。分层方向正确（agent → ai/tools/shared，确定性能力经 @alembic/core 子路径），生产主链为宿主 → AgentService →（协调器 →）AgentRuntime → PipelineStrategy → reactLoop → 工具管道 → ToolRouterAdapter。输入共 137 条发现：129 条按 confirmed 纳入（其中 U19-F1、U25-F2 在输入清单中标为 unverified，但 verify/ 目录已有对抗核实记录判 confirmed，分别为 low 与 medium，本报告按核实记录纳入），7 条 refuted（U19-F8、U21-F3、U22-F4、U25-F3、U27-F7、U29-F3、U31-F02），1 条 uncertain（U27-F2）。confirmed 发现按根因合并为 51 条问题：high 3 条、medium 25 条、low 23 条。三条 high：(1) ContextWindow.sessionPressure 没有清零方，analyze 留下的高压会让 produce 全程工具结果被截到 400 字符并误触发 L1 压缩；(2) withProducerCoverageBudget 无条件按 findings 放大 maxSubmits，突破增量重扫 createBudget 硬配额约 5 倍，gate 重试预算同样被放大；(3) 超时阶段经 summary_rewrite/record_repair/pass 救回后 produce 照跑并持久化候选，但 outcome 必判 failed，宿主把已入库候选计为超时、0 有效候选。medium 集中在四类根因：会话预算与退出判定没有单一拥有者（策略结果靠 reason 子串分类、阶段预算与运行累计口径错配、策略超时被归为 policy_stop）；阶段动作约束分散在执行门、schema 广告、toolChoice、提示文本四处已漂移（record_repair 末轮强制 none、analyst RECORD 无执行门）；模型输入装配把权威事实放在会被字符预算截断的位置（Producer 提交台账、grounding 政策行）且诊断宣称“已提供”；以及若干契约健壮性（强制摘要契约选择、cleanFinalAnswer 误删、Redaction 误伤源码与漏网凭据、Core 校验器改写 submitted* Set、协调器取消/abortPolicy、FanOut 失败判定）。修复组织为 49 个可独立提交的包，顺序为“注释/死代码/诊断叶子 → 预算与退出契约 → 输入装配 → 阶段动作与工具管道 → Runtime 循环 → 收尾 → PCV → PipelineStrategy → 协调器 → 公开面待决事项”；其中 16 个包不涉及公开面或宿主可见行为、可直接实施，33 个包需要用户决定（多数是“纯纠错但宿主可见”，建议批量授权；其余挂在待决事项①–⑥上）。

问题分布：high 3 条，medium 25 条，low 23 条；修复包 49 个，其中可直接实施 16 个。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 父 run 协调器（profile 级 fan-out 调度） | `coordination/AgentRunCoordinator.ts` | 按 profile.concurrency 选择 partitioner/merger，分层或并行派发 child run；派发前取消复核、宿主懒构造 child 输入、调用宿主 onChildResult/onTierComplete（含 checkpoint），合并父结果；回调失败时停止新任务、结算已启动 child 并抛出带 partialResult/coordinationFailures 的错误。同时内置 bootstrap 维度与 ProjectIndex scoped module 两套业务 partition/merge。 | AgentRunCoordinator 类（canCoordinate/run，公开子路径 '.'、'./agent'、'./service'）；内部 Partitioner/Merger 注册表。 | AgentService.run（canCoordinate 为真时进入）；宿主 generate-session（SessionExecutionBuilder 懒工厂）与 module-mining-session。 | #shared/concurrency（createLimit）、AgentRunContracts 类型、process.env 并发开关。 | needs-fix |
| M2 策略协议与扇出策略 | `strategies/Strategy.ts`<br>`strategies/SingleStrategy.ts`<br>`strategies/index.ts`<br>`strategies/FanOutStrategy.ts` | 定义 Strategy 基类与 StrategyRuntime/StrategyResult 最小协议；SingleStrategy 把消息原样转给 reactLoop；FanOutStrategy 按 tier 分组、组内并发执行 item 策略并合并；barrel 再导出。 | Strategy、SingleStrategy、FanOutStrategy 类及 FanOutItem/结果类型（公开）；strategies barrel 默认导出对象（无消费者）。 | resolveStrategy（profiles/presets/index.ts）、PipelineStrategy 继承、AgentRuntimeTypes 类型；宿主无直接使用，内置 preset 当前不用 fan_out。 | agent/runtime（AgentMessage、DiagnosticsCollector、AgentEventBus）。 | needs-fix |
| M3 Pipeline 阶段状态机 | `strategies/PipelineStrategy.ts`<br>`strategies/pipeline/attempt.ts`<br>`strategies/pipeline/contracts.ts` | 顺序执行 stages：阶段间 ContextWindow/Tracker 隔离、门控动作分派（pass/analysis_retry/retry/record_repair/summary_rewrite/degrade 与严格链 typed return）、修复微阶段、per-attempt 期限与 fast retry、producer 预算放大、阶段资源注入、_pipelineOutcome 投影；attempt.ts 管单次 attempt 的期限/取消/partial 回执。 | PipelineStrategy 类（公开）；内部 runStageAttempt、PipelineRuntime/StageResult 契约。 | resolveStrategy（type='pipeline'）、AgentStageFactoryRegistry 拼装的 insight/evolution/strict 阶段；宿主经 AgentService 间接使用，读 phases.* 与 diagnostics。 | AgentRuntime.reactLoop、ExplorationTracker、ContextWindow、qualityGates/insightGate 评估器、@alembic/core 包子路径。 | needs-fix |
| M4 ReAct 引擎核心与运行时类型 | `runtime/AgentRuntime.ts`<br>`runtime/LoopContext.ts`<br>`runtime/LLMResultType.ts`<br>`runtime/AgentRuntimeTypes.ts`<br>`runtime/AgentExecutionTimeoutError.ts`<br>`runtime/AgentState.ts` | execute 负责单次运行边界（策略委托、runOperation 期限/取消、Policy 前后校验、AGENT_* 事件、失败快照登记）；reactLoop 负责阶段循环（schema 投影、每轮 toolChoice、LLM 调用与错误恢复、工具回合、文本回合与 tracker 路由、强制摘要）；LoopContext 是单次循环状态容器；AgentState 记录阶段遥测；超时错误文件同时承载失败快照登记表。 | AgentRuntime 类、RuntimeConfig/AgentResult/ReactLoopOpts 等类型、LoopContext、LLMResultType/continueResult、AgentState/AgentPhase（公开）；AgentExecutionTimeoutError 与 bind/readRuntimeFailureSnapshot（内部）。 | AgentRuntimeBuilder/AgentService（唯一生产入口）、各策略的 reactLoop 调用、toolPipeline 与 PCV 记录器读写 LoopContext。 | M5/M6/M7/M8/M9/M10/M11 全部，@alembic/core/logging、#ai/registry、#tools/catalog 与 kernel。 | needs-fix |
| M5 退出与预算控制 | `runtime/ExitController.ts`<br>`runtime/BudgetController.ts` | ExitController 在迭代前/LLM 后/工具轮后给出 ExitSignal（abort、阶段超时、tracker、迭代上限、Policy.validateDuring 与 token grace）；BudgetController 每个 reactLoop 一个实例，负责 session input 预算预检与 sessionPressure 同步、常规与 L4 压缩调度、运行级 tokenUsage 累加、工具字符配额与 TurnTelemetry。 | ExitController/createExitController、ExitReason/ExitSignal；BudgetController 与 BudgetControllerConfig/SessionBudgetSummary（runtime 公开子路径）。 | AgentRuntime（#initLoop 构造、#shouldExit/#callLLM/#processToolCalls 调用检查点、压缩与配额）。 | ContextWindow（sessionPressure、压缩、配额）、ExplorationTracker、PolicyEngine、process.env（L4 开关）。 | needs-fix |
| M6 Policy 策略层 | `policies/Policy.ts`<br>`policies/BudgetPolicy.ts`<br>`policies/PolicyEngine.ts`<br>`policies/QualityGatePolicy.ts`<br>`policies/SafetyPolicy.ts`<br>`policies/index.ts` | Policy 生命周期基类（before/during/after/applyToConfig）；BudgetPolicy 迭代/墙钟/会话 token 判停；SafetyPolicy 发送者白名单、命令黑名单、词法 fileScope、审批名单；QualityGatePolicy 运行后阈值告警；PolicyEngine 组合短路并叠加安全决策。 | 五个公开类与 PolicyContext/PolicyResult/StepState 等类型；PolicyEngine.validateToolCall、getBudget、get(Class)。 | AgentRuntime（执行前后校验与预算）、ExitController（validateDuring）、accessGates.runtimeSafetyGate、runtimeBridge（透传 SafetyPolicy）、presets 与 AgentProfileCompiler 构造。 | node:path、toolOutcomes.isPersistedSubmission。 | needs-fix |
| M7 模型输入装配与工具可见性 | `runtime/LLMInputAssembly.ts`<br>`runtime/LLMInputMeasurement.ts`<br>`runtime/llmInput.ts`<br>`runtime/ProviderToolChoicePolicy.ts`<br>`runtime/SystemPromptBuilder.ts`<br>`runtime/AnalyzeGroundingGuard.ts`<br>`runtime/MessageAdapter.ts` | 每轮把系统提示与五个运行时输入章节装配为 provider 输入（含 produce 阶段 submit 轮次折叠、章节预算与跨章节去重、PCV metadata）；测量输入体积；决定工具 schema 与 effectiveToolChoice、阶段投影预算与输入长度上限；DeepSeek V4 首轮 tool-choice 兼容；系统提示组装；analyze grounding 守卫决策；MessageAdapter 在 ContextWindow 与裸数组之间统一消息存储与 provider 输入预算投影。 | buildLlmInputAssembly/resolveLlmInputStageProfile、measure*（公开）；selectLlmInputTools/validateLlmInputSize（内部）；SystemPromptBuilder、createMessageAdapter/ContextWindowAdapter/SimpleArrayAdapter（公开）；AnalyzeGroundingGuard 两个函数。 | AgentRuntime.#callLLM/#prepareIteration/#processTextResponse、PcvNodeEvidenceRecorder.recordPcvInputAssembly、processEvents.projectLlmInputEvent。 | #ai/AiProvider 类型、#ai/registry/ModelQuirks、#shared/tokenUtils、ContextWindow、PCV 记录器的 ref 抽取。 | needs-fix |
| M8 收尾与最终答复 | `runtime/forcedSummary.ts`<br>`runtime/finalAnswer.ts` | 循环无最终文本时用最近工具回执的有界视图做一次 toolChoice=none 的强制摘要（analyst Markdown / bootstrap dimensionDigest JSON / user Markdown），处理取消、AI 失败降级与空回复兜底；cleanFinalAnswer 去掉 Final Answer 前缀、[MEMORY] 块与回显的 nudge 行。 | produceForcedSummary（公开，含两个死参数与默认导出）、cleanFinalAnswer（公开）。 | AgentRuntime.#finalize 与三处文本终答路径；宿主 DimensionResultConsumer/AgentRunProcessEvents 以 parseDimensionDigest 解析 reply。 | AiProvider、ExplorationTracker 类型、toolOutcomes。 | needs-fix |
| M9 工具管道与回执语义 | `runtime/ToolExecutionPipeline.ts`<br>`runtime/toolPipeline/engine.ts`<br>`runtime/toolPipeline/contracts.ts`<br>`runtime/toolPipeline/accessGates.ts`<br>`runtime/toolPipeline/callNormalization.ts`<br>`runtime/toolPipeline/phaseGates.ts`<br>`runtime/toolPipeline/duplicateCache.ts`<br>`runtime/toolPipeline/observations.ts`<br>`runtime/toolPipeline/runtimeBridge.ts`<br>`runtime/toolPipeline/submissionLedger.ts`<br>`runtime/toolReceipt.ts`<br>`utils/toolOutcomes.ts` | 固定默认中间件顺序（准入门→阶段门→重复调用缓存→证据/观察/tracker/trace/提交登记），engine 执行 before→executor→after 生命周期；runtimeBridge 是唯一宿主路由端口；toolReceipt 构造回执与配额投影；toolOutcomes 是工具回执 ok/提交/进化决策/读取路径的归一单源。 | ToolExecutionPipeline/createToolPipeline 与 11 个中间件（部分公开）；ToolCallEntry 投影；isPersistedSubmission/readToolObservation/collectEvolutionDecisions 等。 | AgentRuntime.#processToolCalls（唯一执行入口）、PipelineStrategy/evaluation/context 读取 toolOutcomes；宿主 ToolRouterAdapter 为接收端。 | #tools/kernel、PolicyEngine、ExplorationTracker、ActiveContext、MemoryCoordinator、EvidenceLedger、Core RecipeProductionGateway（经宿主注入）。 | needs-fix |
| M10 可观测投影、钩子与脱敏 | `runtime/DiagnosticsCollector.ts`<br>`runtime/HookSystem.ts`<br>`runtime/AgentEventBus.ts`<br>`runtime/processEvents.ts`<br>`utils/Redaction.ts` | DiagnosticsCollector 聚合单次运行诊断并产出 AgentDiagnostics 快照；HookSystem 优先级钩子与到事件总线的默认桥接；AgentEventBus 进程级单例事件总线；processEvents 投影开发者过程事件；Redaction 是开发者文本与证据台账内容的同步脱敏入口（台账哈希规范的一部分）。 | DiagnosticsCollector、HookSystem/HookEvent、AgentEventBus/AgentEvents（公开）；createAgentProcessEvent 等投影函数；redactDeveloperText（内部）。 | AgentRuntime、toolPipeline、PipelineStrategy/FanOut/attempt、EvidenceLedgerStore（台账落盘）、宿主 AgentRunProjections/AgentRunProcessEvents/Dashboard。 | @alembic/core/logging、#shared/observers、#shared/operation、#tools/kernel 类型。 | needs-fix |
| M11 PCV 节点证据记录 | `runtime/PcvNodeEvidenceRecorder.ts` | 单次循环的 PCV 节点证据可变状态与记录 API：输入装配引用与 grounding 台账、工具回执来源引用与 note_finding 采纳/拒绝、质量门证据合成、结果快照与进程事件元数据投影、基于 ProjectScope 来源身份的引用规范化。只观察不驱动控制流。 | createPcvNodeEvidence、record*、buildPcvNodeEvidenceSummary、buildPcvNodeEvidenceProcessMetadata 等 11 个公开运行时函数（宿主只消费数据形状）。 | LoopContext、AgentRuntime、LLMInputAssembly、AnalyzeGroundingGuard、gateEvaluators；宿主 PcvObservabilityLinkage/ReportAugmenters 读取结果形状。 | #ai/registry、#tools/kernel 类型。 | needs-fix |
| M12 运行时公开清单、消息信封与系统上下文 | `runtime/AgentInterfaceContract.ts`<br>`runtime/AgentRuntimeBoundary.ts`<br>`runtime/AgentRuntimeResponsibility.ts`<br>`runtime/AgentMessage.ts`<br>`runtime/SystemRunContext.ts`<br>`runtime/index.ts` | D5/D23/D25 接口契约清单与自检、运行时区域归属与职责清单（静态元数据）；AgentMessage 统一消息信封与 HTTP/CLI/MCP/internal 工厂；SystemRunContext 创建/识别/投影/展开；runtime 子路径桶导出。 | ALEMBIC_AGENT_INTERFACE_CONTRACT/validateAgentInterfaceContract、ALEMBIC_AGENT_RUNTIME_BOUNDARY、AgentMessage/Channel、createSystemRunContext/projectSystemRunContext 等（公开）。 | AgentService（new AgentMessage）、FanOutStrategy（AgentMessage.internal）、PipelineStrategy（expandSystemRunContext）、宿主 DimensionRuntimeBuilder（SystemRunContext）；契约清单只有测试消费。 | @alembic/core/shared（failure taxonomy）、#tools/kernel。 | minor-issues |

（文件列中省略了公共前缀 `src/agent/`。）

### 模块备注

- **M1 父 run 协调器（profile 级 fan-out 调度）**：生产主路径可用且 R05 修过的回执边界成立；但整文件无日志（I21），abortPolicy 只声明不实现（I20），shouldAbort 不竞速且错误归类不一（I19），工厂产物与单元 id 不归一（I22），父 durationMs 是 child 之和（I23）。业务专用 partition/merge 与通用调度耦合在同一文件。
- **M2 策略协议与扇出策略**：Strategy/Single 健康；FanOutStrategy 无生产调用方但作为公开策略存在失败判定漏 timedOut/aborted、共享 tracker 只串行不隔离、tier 0 并入 tier 1、事件计数累计等问题（I24），并与 M1 形成两套语义已分叉的 fan-out 实现，去留属待决事项②。
- **M3 Pipeline 阶段状态机**：两条 high（I04 预算放大越过 createBudget；I05 超时救回后判 failed）均在本模块；另有 fast retry 丢提示、分析产物非按名交接、门耗尽无诊断、微阶段会话预算口径错配。按阶段名嗅探的领域知识偏多，阶段策略对象化属待决事项④。attempt.ts 健康。
- **M4 ReAct 引擎核心与运行时类型**：取消/超时/回执保留主链扎实。问题：record-only 阶段末轮被强制 toolChoice='none'（I06）、本地装配异常被当作 provider 错误（I08）、懒加载 schema 全局状态（I15）、state 不复位且转移静默（I39）、replyFn 在期限外（I41）、Capability 空钩子每轮拷贝历史（I48）。文件 2544 行职责偏重，note_finding schema 拼装、维度名提取可下沉。
- **M5 退出与预算控制**：high I01（sessionPressure 无清零方）与 I02（阶段预算对比运行累计）在此；ExitController 用 reason 子串屏蔽会话失败、策略超时归为 policy_stop（I03）；三个公开方法未接线且与 Runtime 内联逻辑分叉（I34）；无直接单测（I33）。会话预算的唯一拥有者需要决定。
- **M6 Policy 策略层**：生产只构造 BudgetPolicy 与 QualityGatePolicy。决策契约只有 {ok, action?, reason?}，下游靠文本分类（I03）；SafetyPolicy 的 fileScope 不覆盖 code.structure directory 与 code.search（I17），命令黑名单是 terminalSafety 的弱化副本，审批名单实为硬拒（I18）；QualityGatePolicy 与 PipelineStrategy#evaluateGate 两份阈值门已漂移（I43）；applyToConfig 链无调用方。
- **M7 模型输入装配与工具可见性**：evidenceContext 字符预算会截断 Producer 台账与 grounding 政策行（I09/I10）；toolChoice=none 时装配保留 schema 而 Gateway 实际不发送（I13）；输入上限恒为 128k（I14）；SimpleArrayAdapter 与 ContextWindow 在 nudge 替换、submit 参数压缩、输入预算上已漂移（I16）；grounding guard 无连续阻断上限（I38）。阶段画像一轮内被解析三次。
- **M8 收尾与最终答复**：契约按 source+pipelineType 推断且默认 bootstrap，producer 与无 tracker 的系统微阶段拿到 digest JSON，兜底形状不一致（I11）；cleanFinalAnswer 的宽正则会删除正常建议句与引用行（I12）。摘要契约与 NudgeGenerator/ExplorationTracker 各维护一份。
- **M9 工具管道与回执语义**：Core 校验器直接改写 submitted* Set 使“只在确认创建后登记”契约失效（I25）；fileScope 不覆盖 directory（I17）；阶段门与 handler/白名单不一致、RECORD 无执行门（I06/I07）；blocked 元数据不进回执、engine 把任意短路记为缓存命中（I44）；observationRecord 空操作、progressEmitter 重复、runtimeBridge 无人读取字段（I45）。duplicateCache 的去留属待决事项①（U29-F3 已驳回：生产两道闸门都关闭）。
- **M10 可观测投影、钩子与脱敏**：Redaction 把 ===/== 与类型注解当作凭据赋值改写并持久化，同时漏掉 AWS_SECRET_ACCESS_KEY/PEM/URL userinfo（I26）；merge 不校验数组（I29）；HookEvent 中 5 个事件从不发出、agent:exit 桥接为死代码、工具钩子错误在事件发出后才附加（I30）；sanitizeDeveloperData 误标共享引用、nudge 标题缺分支（I46）；EventBus 取消订阅不清空 topic（I31）。
- **M11 PCV 节点证据记录**：来源身份索引只认宿主从不写入的键，生产中规范化从未生效（I27）；诊断与 missingLinkReasons 无上限（I27）；失败调用参数计入 sourceRefs、类型守卫过弱、ledger stats 陈旧且静默吞错（I28）。来源规范化与 Core/宿主共三份实现，归属依赖待决事项③⑤。
- **M12 运行时公开清单、消息信封与系统上下文**：契约清单宣称普通输出带 failureTaxonomy 但生产从不附带，host-adapter fixture 与 taxonomy 自相矛盾，featureFlags sourceRefs 指错、tool-v2 summary 过时（I42）；fromHttp 把请求体 userId 当身份、三个 transport 工厂无调用方且语义漂移（I41）。是否保留在 runtime 公开面属待决事项②（U21-F3 已驳回：Core 自检保证 taxonomy 条目齐全）。

## 职责调整建议

- 阶段动作约束目前有四个事实源：phaseGates（执行）、AgentRuntime#getIterationToolSchemas（schema 广告）与 #prepareIteration（toolChoice）、LLMInputAssembly/SystemPromptBuilder（提示文本），已产生 I06/I07 两类漂移。建议先抽 isRecordOnlyStage/isProducerLoop 等共享谓词（P16），再随待决事项④收敛为单一“阶段 → 允许动作/toolChoice/提示”表，同时保留宿主可见的 `${gate}_record_repair` 阶段命名。
- 会话预算没有单一拥有者：BudgetPolicy（策略层会话字段）、createExitController 的屏蔽包装（只看阶段 maxSessionInputTokens）、BudgetController（只执行 input 预检、maxSessionTokens 收下不用）三方口径不一；sessionPressure 只有写入方没有清零方。建议：会话预算由 BudgetController 唯一执行，ContextWindow.resetForNewStage 负责清零压力，Policy 只做运行级迭代/超时，并给 Policy 决策加结构化 code（I01/I02/I03）。
- 退出判定分三处：ExitController（三个接线检查点）、AgentRuntime 内联（AI 错误、toolChoice 违规、文本终答）、ExplorationTracker.shouldExit；ExitSignal.needsSummary 无人消费，是否摘要实际由 #finalize 的抑制清单决定。应确定 ExitController 为唯一退出入口或删除其未接线部分（I34）。
- 收尾/摘要契约（analyst Markdown、producer 总结、dimensionDigest JSON、scan 无文本）在 forcedSummary、NudgeGenerator、ExplorationTracker 三处各维护一份，cleanFinalAnswer 又靠启发式删除这些注入文本。建议注入文本常量化、摘要模式由调用方显式传入（I11/I12），长期并入阶段策略对象（④）。
- 两套 fan-out：AgentRunCoordinator（profile 级父 run，生产主路径）与 FanOutStrategy（Runtime 内 item 策略，无生产调用方）在 tier 编号、取消、失败判定、共享资源处理上已分叉。建议 FanOut 的去留随②决定；Coordinator 内置的 bootstrap/module partition/merge 与 dimConfig/guide 文案拼装可移到 coordination/builtinFanOuts.ts，本文件只保留调度生命周期。
- 取消检查重复且契约不一：协调器每个 child 开工前调用 shouldAbort（不竞速），AgentService preflight 又用 runOperation 竞速调用一次。建议竞速与错误归类统一走 runOperation 语义，协调器只负责 tier 边界与失败停派（I19）。
- 来源引用规范化有三份实现：PcvNodeEvidenceRecorder（qualified + basename）、Core shared/ProjectScope（qualified/relative/absolute + 歧义）、宿主 ProjectScopeAnalysis（qualified + absolute，拒绝 relative）；别名候选表在 PipelineStrategy 与记录器中各一套。应收敛到一处并委托 Core 语义（③⑤，I27）。
- submitted* Set 的所有权跨宿主（创建跨维度共享 Set）→ Agent runtimeBridge（透传）→ Core UnifiedValidator（持有引用并在校验阶段改写）三层，导致“只在确认创建后登记”的契约失效；应明确 submitDedup 是唯一登记者，Core 侧只读或复制（I25）。codeFingerprint 应由 Core 稳定门面导出，Agent 不再手抄。
- AgentExecutionTimeoutError.ts 实际承载“Runtime 失败快照登记表 + 超时错误”两件事，建议改名或拆为 RuntimeFailureSnapshot.ts（非公开，无公开面影响）。
- AgentInterfaceContract、AgentRuntimeBoundary、AgentRuntimeResponsibility 是文档型契约 fixture，宿主不消费，却作为 runtime 公开运行时绑定导出；AgentMessage.fromHttp/fromCli/fromMcp 是宿主 transport 适配逻辑。两者按仓库定位都不应留在 Agent runtime 公开面（②）。
- 工具成功判定有三套：observations.isSuccessfulToolObservation（含 blocked）、AgentRuntime.toolSucceeded（不含 blocked）、duplicateCache.after；应把“blocked 必为失败 payload”收敛到 engine 一处（I44）。toolOutcomes 继续作为回执语义单源。
- 消息存储与 token 估算各有两套：SimpleArrayAdapter 部分重复 ContextWindow 且未同步修复（I16）；LLMInputMeasurement 与 ContextWindow#estimateMessagesTokens 口径不同（U25-F3 已驳回其生产影响，但仍建议抽共享“消息 → token”估算并以 toSdkPrompt 的发送规则为准）。
- PipelineStrategy 通过阶段名嗅探（'produce'/'producer'、含 'quality'、'analyze'）承载领域规则，预算上限由 Factory 与 Pipeline 两层互相覆盖（I04）。建议阶段描述显式声明 hardSubmitCap、analysisGate 等字段，Pipeline 只读取声明，不再按名推断。
- 维度/目标名提取（_dimensionMeta.id → dimensionId → dimId）在 AgentRuntime 的 buildAgentProcessEvent、buildSemanticNudgeProcessEvent、describeLoopCall 与 openLoopEvidence 中重复，可收敛为 LoopContext 上的单一投影；note_finding schema 构造与 record-only 工具面选择可下沉到阶段策略模块，减轻 2544 行的 AgentRuntime。
- SafetyPolicy 的路径/命令语义分散在 PolicyEngine.validateSafetyToolCall（按工具名硬编码参数）、accessGates.runtimeSafetyGate（只归一三个键）与 terminalSafety（真正拦截）三处；路径参数应由工具 spec 声明，策略层按 spec 抽取（I17/I18）。

## 问题清单（confirmed，按根因合并）

| ID | 严重度 | 标题 | 合并的发现 | 影响 | 需决定 |
|---|---|---|---|---|---|
| I01 | high | sessionPressure 没有清零方：analyze 的高压值泄漏到无会话预算的 produce，工具结果被截到 400 字符并误触发 L1 压缩 | U23-F01 | visible | 是 |
| I04 | high | withProducerCoverageBudget 无条件按 findings 放大提交上限：突破增量重扫 createBudget 硬配额，gate 重试预算也被放大 | U31-F01, U31-F05 | visible | 是 |
| I05 | high | 超时阶段经 summary_rewrite/record_repair/pass 救回后，produce 照跑并持久化候选，但 outcome 必判 failed、宿主计为 0 有效候选 | U31-F03 | cross-repo | 是 |
| I02 | medium | 阶段级 maxSessionInputTokens 与整次运行的累计 input 比较，record_repair/summary_rewrite 微阶段一开始就数十倍超限 | U23-F02, U31-F06 | visible | 是 |
| I03 | medium | 策略决策只有 reason 文本：会话限额靠子串被 ExitController 静默屏蔽、策略超时被归为 policy_stop，maxSessionTokens 全链路无人执行 | U20-F1, U24-F1, U24-F2, U23-F04 | visible | 是 |
| I06 | medium | record-only 阶段的判定不单源：record_repair 末轮被强制 toolChoice='none' 而提示仍要求 note_finding；analyst RECORD 只在 schema 广告面收窄、无执行门 | U22-F1, U30-F1 | visible | 是 |
| I08 | medium | #callLLM 的 try 包住本地确定性输入装配：本地缺陷被计为 provider 错误、重试并熔断，用户看到“AI 服务暂时不可用” | U22-F2 | visible | 是 |
| I09 | medium | evidenceContext 按字符预算整段截断：Producer 提交台账被截在 JSON 中间并丢掉“以台账为准”的政策行；去重先于截断、诊断口径不实、阶段画像重复解析 | U25-F1, U25-F4, U25-F5, U25-F7, U25-F10 | internal | 否 |
| I10 | medium | analyze 阶段确定性证据 ref 与 grounding 政策行被预算截断，metadata/PCV 台账却记录为全部已提供 | U25-F2 | visible | 是 |
| I11 | medium | 强制摘要按 source+pipelineType 推断契约且默认 bootstrap：producer 与无 tracker 的系统微阶段拿到 dimensionDigest JSON，兜底形状不一致、工具回执未标“资料非指令” | U28-F1, U28-F4, U28-F5, U28-F12 | visible | 是 |
| I12 | medium | cleanFinalAnswer 的行级正则会静默删除正常答复中的建议句与引用行 | U28-F2 | visible | 是 |
| I13 | medium | toolChoice=none 时 Runtime 装配/测量/PCV 仍按“带 schema”记录，而 Gateway 对所有 provider 都不发送 tools；V4 首轮 schema 为空时仍记为工具可见 | U28-F3, U28-F7 | internal | 否 |
| I15 | medium | 懒加载 schema 依赖容器全局 expanded 状态且每循环只查询一次：后续循环中未用过的工具整轮只有无参数轻量 schema | U22-F3 | internal | 否 |
| I17 | medium | fileScope 只检查硬编码的 code.path/filePath/filePaths：code.structure 的 directory 与 code.search 可越出声明范围；按工具名硬编码的分支与测试固化了不存在的参数形状 | U20-F2, U29-F2, U20-F5 | visible | 是 |
| I19 | medium | 协调器的 shouldAbort 不与 abortSignal/期限竞速，且抛错归类前后不一（tier 级抛协调错误、child 级记为该 child 的 error 并继续调用坏 hook） | U19-F4, U19-F5 | visible | 是 |
| I20 | medium | abortPolicy 完全没有被读取：两个生产 profile 声明 'finish-tier'，实际行为是 stop-new | U19-F2 | public-api | 是 |
| I21 | medium | 协调器所有跳过、取消、降级、回调跳过分支都没有日志或诊断事件 | U19-F3 | internal | 否 |
| I24 | medium | FanOutStrategy 失败判定、资源隔离与调度语义有误：默认子项 timedOut/aborted 判 completed、共享 tracker 只串行不隔离、tier 0 并入 tier 1、事件计数累计、子消息 dimension 被替换为对象 | U30-F3, U30-F4, U30-F5, U30-F13, U21-F6 | public-api | 是 |
| I25 | medium | Core 校验器直接改写调用方传入的 submitted* Set，使“只在真实创建后登记”契约失效；Agent 侧登记手抄 Core 指纹算法、台账写入无读取者的字段 | U30-F2, U30-F11, U30-F12 | cross-repo | 是 |
| I26 | medium | Redaction 误伤与漏网：把源码 ===/== 比较和类型注解当凭据赋值改写并持久化到证据台账；AWS_SECRET_ACCESS_KEY、SECRET_KEY、PEM 私钥块、URL user:pass、数组值原样保留 | U32-F1, U32-F2 | visible | 是 |
| I27 | medium | PCV 来源身份索引只认宿主从不写入的键，规范化在生产从未生效；诊断与 missingLinkReasons 无上限；PipelineStrategy 的 7+3 个别名同样无写入方 | U27-F1, U27-F3, U31-F09 | cross-repo | 是 |
| I29 | medium | DiagnosticsCollector.merge 只归一化计数不校验数组：外部畸形诊断抛 TypeError 让运行在启动前失败；recordGateFailure 的自动降级谓词与 PipelineStrategy 不一致 | U24-F3, U24-F9 | internal | 否 |
| I30 | medium | Hook 与事件契约漂移：HookEvent 中 5 个事件运行时从不发出，agent:exit→step:completed 桥接是死代码；事件常量与 HookSystem 字面量两份；工具钩子错误在事件发出后才附加 | U24-F4, U22-F6, U20-F8, U24-F8 | public-api | 是 |
| I35 | medium | 门重试耗尽、未知动作终止下游以及门评估器抛错时都没有日志与诊断，宿主看不到原因 | U31-F07, U31-F11 | internal | 否 |
| I36 | medium | fast retry 在阶段有 retryPromptBuilder 时丢弃已构建的阶段提示，只剩“提交被拒”文案且上下文已清空 | U31-F04 | internal | 否 |
| I37 | medium | Producer 的分析产物取自“任意门最近一次的真值 artifact”，没有按阶段名交接 | U31-F08 | internal | 否 |
| I38 | medium | guard 模式下 invalid-no-evidence 阻断没有连续上限，每次阻断都 rollbackTick，tracker 轮次不前进 | U23-F03 | internal | 否 |
| I41 | medium | AgentMessage 的 transport 工厂与 replyFn 是无消费者的宿主适配面：fromHttp 把请求体 userId 当身份可伪造 SafetyPolicy 白名单，三个工厂语义已漂移，replyFn 在期限与取消之外被 await | U21-F4, U21-F8, U22-F10 | public-api | 是 |
| I07 | low | 阶段门与工具 handler/能力白名单不一致：producer 门放行并推荐 code.read，VERIFY 门把 symbol/name/path 当聚焦实体；evolution 门与 producer SUMMARIZE 分支无测试 | U30-F6, U30-F7, U30-F8 | internal | 否 |
| I14 | low | 输入长度守卫读取的三个预算键在生产无人写入，守卫恒为与模型无关的 128k | U28-F6 | visible | 是 |
| I16 | low | SimpleArrayAdapter 与 ContextWindow 的消息语义漂移：输入预算静默跳过且诊断记 0 token、runtime nudge 只追加不替换、submit 参数不压缩、toMessages 别名语义不同 | U26-F1, U26-F2, U26-F3, U26-F5 | internal | 否 |
| I18 | low | SafetyPolicy 内置命令黑名单是 terminalSafety 的弱化副本、SAFE_COMMANDS 无读取方；requireApprovalFor 实为硬拒却告诉模型“需要人工确认” | U20-F6, U20-F7 | public-api | 是 |
| I22 | low | 协调器输入与单元 id 不归一：懒构造产物不校验、id 重复被静默覆盖、id 推导两份靠下标对齐、child context 继承父 coordination 回调；懒构造路径无本仓测试 | U19-F1, U19-F6, U19-F7, U19-F10, U19-F11 | internal | 否 |
| I23 | low | 协调父结果 usage.durationMs 是各 child 耗时之和，并发下高估墙钟时间 | U19-F9 | visible | 是 |
| I28 | low | PCV 证据细节：失败或被阻断的工具参数仍计入节点 sourceRefs；摘要类型守卫过弱导致质量门 TypeError；ledgerRefs.stats 只在循环开始时取一次且读取异常被静默吞掉 | U27-F4, U27-F5, U27-F6 | visible | 是 |
| I31 | low | AgentEventBus 取消订阅后不清理空 topic，getStats().subscriptionTopics 持续虚高 | U20-F9 | internal | 否 |
| I32 | low | 运行级超时错误的稳定 code 无人读取，AgentService 用 /timeout/i 文案分类；失败快照采用不校验 owner | U21-F1, U21-F5 | visible | 是 |
| I33 | low | ExitController 没有直接单元测试，文件头与配置注释描述已不存在的迁移期设计 | U24-F7, U24-F10 | none | 否 |
| I34 | low | ExitController 的 checkAfterAiError/checkAfterTextResponse/checkToolChoiceViolation 公开但未接线，与 AgentRuntime 内联判定语义已分叉；needsSummary/nudge 无消费者 | U22-F7, U24-F6 | public-api | 是 |
| I39 | low | #safeTransition 注释与 AgentState.send 语义不符且静默丢弃转移；state 不随 execute 复位，空闲 abort() 会污染下一次结果 | U22-F5 | internal | 否 |
| I40 | low | AgentState 是只写遥测且终态无保护：通配 abort/error 可改写 completed，toJSON 返回内部引用；guard/action/fromJSON 等在生产无调用方 | U23-F06, U23-F07 | public-api | 是 |
| I42 | low | 运行时公开契约清单与实际漂移：D25 宣称普通输出附带 failureTaxonomy 而生产从不附带、host-adapter fixture 与所挂 taxonomy 自相矛盾、featureFlags sourceRefs 指错且漏项、tool-v2 summary 过时；自检只比对常量 | U21-F2, U21-F7, U23-F08, U23-F10 | public-api | 是 |
| I43 | low | 运行级 QualityGatePolicy 与管线 #evaluateGate 两份阈值门已漂移：对 produce 回复做分析质量检查、取消后仍报质量不足、文件引用正则把 e.g./Node.js/v1.2 计为引用；applyToConfig 链与 toGateConfig 无生产调用方 | U20-F3, U20-F4, U20-F10 | visible | 是 |
| I44 | low | 工具管道短路结果语义：blocked 只在 metadata 不进回执，Runtime 与管道观察者成功判定分叉；engine 把任何非 blocked 短路记为缓存命中 | U29-F1, U29-F9 | public-api | 是 |
| I45 | low | 工具管道死链与公开面不完整：observationRecord 在生产是空操作、progressEmitter/eventBusPublisher 与 Runtime 发射逻辑漂移、runtime 子路径只导出部分默认中间件、runtimeBridge 投影四个无人读取字段、recordToolCallEnvelope 无调用方 | U29-F4, U29-F5, U28-F11, U30-F9, U24-F5 | public-api | 是 |
| I46 | low | 开发者过程事件投影：sanitizeDeveloperData 把共享引用误标为 [Circular]；evidence-grounding 等 nudge 缺标题/摘要分支；action 级白名单拒绝与完整度分支缺测试 | U29-F6, U29-F7, U29-F10 | visible | 是 |
| I47 | low | 多处降级/异常路径静默：safeCall 与裸 catch 吞掉异常无诊断，L4 异常路径与正常失败路径 hardStop 口径不一，runtimeBridge 装配失败被误标为宿主执行失败 | U25-F6, U28-F8, U29-F8, U23-F05, U30-F10 | internal | 否 |
| I48 | low | 非公开死代码与重复类型：Capability 空钩子每轮复制整份历史、strategies 默认导出对象、PipelineRuntime.logger、GroundingEnforcement 四处重写、RuntimeConfig jobId 回退不稳定且 hookSystem 经强转读取 | U22-F8, U32-F4, U32-F5, U23-F11, U23-F09 | internal | 否 |
| I49 | low | 公开面上的死参数、死成员与无记录的兼容分支：LLMResultType 只用 CONTINUE、produceForcedSummary 两个兼容输入与默认导出、allowDistinctActiveContext、MessageAdapter 四个无调用成员、伪抽象基类、旧 duck-typed 窗口读视图兼容分支 | U25-F8, U28-F9, U28-F10, U26-F4, U26-F6, U26-F7 | public-api | 是 |
| I50 | low | 注释漂移与测试残留：预算预检“触发 SUMMARIZE”、LoopContext 只读/本轮说法、PipelineStrategy 模块头三态与回退索引、严格链回执“校验连续性”的描述，以及测试中已删除的 skipOnDegrade | U22-F9, U25-F9, U31-F12, U31-F10, U31-F13 | none | 否 |
| I51 | low | toolOutcomes 的旧进化工具名映射无生产者，status 兼容回退会把 knowledge.manage evolve 的 evolution_skipped 误判为 verified | U32-F3 | public-api | 是 |

### I01（high）sessionPressure 没有清零方：analyze 的高压值泄漏到无会话预算的 produce，工具结果被截到 400 字符并误触发 L1 压缩

- 发现：U23-F01
- 根因：全仓唯一的 setSessionPressure 写入点在 BudgetController.checkBeforeLLMCall 的 hasSessionBudget 守卫之后；无会话预算的阶段直接返回 noop，不写 0。ContextWindow.resetForNewStage 只清消息、折叠阈值与读视图，不清 #sessionPressure。宿主每个维度只建一个 ContextWindow，PipelineStrategy 在阶段间复用它，所以 analyze 结束时 0.95 的压力在 produce 全程生效：getToolResultQuota 取 max(使用率, 压力) 得到 400 字符/2 条匹配，compactIfNeeded 取 max(使用率, 压力×0.8) 让每轮 messages>4 时都触发 L1。三视角均用探针复现。
- 文件：`src/agent/runtime/BudgetController.ts`, `src/agent/context/ContextWindow.ts`, `test/BudgetController.test.ts`
- 修法：两处一起改，均不改公开签名：(a) ContextWindow.resetForNewStage 加 `this.#sessionPressure = 0`，并在 RESET_STAGE 日志中写出清除前的压力值（阶段隔离语义的根修复，同时覆盖 fast retry 重置）；(b) BudgetController.checkBeforeLLMCall 的无预算分支在返回 noop 前调用 `this.#contextWindow?.setSessionPressure(0)`，并记一条 info/debug 日志说明“本 loop 无会话预算，已清除会话压力（原值 x）”。有预算阶段会在首轮预检时重新写入，不丢有效压力。
- 对外影响：visible；需要决定：是
- 待回答：这是纯纠错，但会让 produce 阶段的工具结果配额与压缩频率恢复正常（宿主可见的产出质量变化）。是否按“可见纠错”批量授权直接实施？

### I04（high）withProducerCoverageBudget 无条件按 findings 放大提交上限：突破增量重扫 createBudget 硬配额，gate 重试预算也被放大

- 发现：U31-F01, U31-F05
- 根因：AgentStageFactoryRegistry 在 rescanCreateBudget>0 时把 produce 的 maxSubmits/softSubmitLimit 写成 createBudget（Core 简报与 insightProducer 文案都声明是硬配额，宿主 PcvStageNodeMap 记为 gapLimit）。PipelineStrategy.withProducerCoverageBudget 不区分来源，令 targetSubmits=findings、maxSubmits=max(base, findings+4)，并按 90s/次放大时间；探针中 createBudget=2、findings=10 时 tracker 到第 10 次提交才转 SUMMARIZE。rejection_gate 判 retry 时，声明为“缩减预算”的 retryBudget（300s）同样被放大到 1800s 并带 targetSubmits=20，tracker 继续催促提交全部 findings。
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/AgentStageFactoryRegistry.ts`, `test/pipeline-outcome-abandoned.test.ts`
- 修法：1) AgentStageFactoryRegistry 在 rescanCreateBudget>0 时给 produce budget 写一个非下划线的阶段预算字段 hardSubmitCap（StageBudget 有索引签名，不进入共享容器，不受 implicit-keys 约束，不新增导出）。2) withProducerCoverageBudget 读到有限正数 hardSubmitCap 时：targetSubmits=min(findings, cap)、maxSubmits=cap，时间只按封顶后的目标放大；无 cap（bootstrap 冷启动）保留 H3 放大。3) isRetry 且阶段有 retryBudget 时跳过放大（或仅在 retryBudget 未声明 timeoutMs/maxSubmits 时补齐，不注入 targetSubmits）。4) 放大、封顶与跳过都记一条日志（原 maxSubmits、findings、cap、最终值）。不改公开导出。
- 对外影响：visible；需要决定：是
- 待回答：增量重扫的 createBudget 应作为 produce 提交的硬上限（重扫产出数量会减少到配额内）；gate 重试应沿用声明的 retryBudget。是否按此授权？

### I05（high）超时阶段经 summary_rewrite/record_repair/pass 救回后，produce 照跑并持久化候选，但 outcome 必判 failed、宿主计为 0 有效候选

- 发现：U31-F03
- 根因：PipelineStrategy 只看每个执行阶段最终回执的 timedOut；summary_rewrite 用 {...source, reply} 写回、保留了 timedOut，门直接 pass 时源回执不变，而 #executeStage 遇超时只发进度事件、不终止下游。于是 produce 完整运行并经 knowledge.submit 入库，outcome 却为 failed；AgentService.inferRunStatus 要求 outcome==='completed' 才承认 recoveredTimeouts，返回 timeout；宿主 DimensionResultConsumer 在 runIssue 为 timeout 时令 effectiveCandidateCount=0。c0a70e4/c27fae3 已把“最终回执超时即终态”定为语义，而 qualityGates 的 summary_rewrite 典型场景正是超时打断，两者矛盾。
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/service/AgentService.ts`, `src/agent/evaluation/qualityGates.ts`, `test/agent-lifecycle.test.ts`
- 修法：需先定语义。方案 A“超时终态”（只改 Agent）：#processGate 在源阶段最终回执 timedOut 时不把 pass/summary_rewrite 视为恢复，有重试额度时走 analysis_retry 整段重跑（最终回执规则唯一承认的恢复路径），额度用尽则置终态并 break，写 abandonInfo 与可定位日志 pipeline_timeout_terminal；执行阶段最终回执超时且下一阶段不是门时直接 break，避免 produce 白跑与持久化。方案 B“门可修复超时”：rewrite/repair 后门判 pass 时把源回执标为 {timedOut:false, recoveredFromTimeout:true}，保留 partial 与 diagnostics.timedOutStages 供审计；但宿主 AgentRunProjections 只要 timedOutStages 非空就判 timeout，需要跨仓同步。
- 对外影响：cross-repo；需要决定：是
- 待回答：阶段超时是终态（方案 A，Agent 单仓可落地，超时维度不再产出候选）还是可被门修复（方案 B，需宿主 AgentRunProjections 同步改判）？

### I02（medium）阶段级 maxSessionInputTokens 与整次运行的累计 input 比较，record_repair/summary_rewrite 微阶段一开始就数十倍超限

- 发现：U23-F02, U31-F06
- 根因：AgentRuntime 每个 reactLoop 新建 BudgetController，maxSessionInputTokens 取阶段预算，cumulativeUsage 却引用运行级 this.tokenUsage（只在 #executeRun 清零）。PipelineStrategy 给 record_repair 设 12_000、summary_rewrite 设 24_000 的会话预算，analyze 用过 30 万 input 后首轮 ratio≈25，sessionPressure 被钳到 1、配额降到最低档、每轮激进压缩；开启 L4 时一次失败即硬停。与 I01 叠加时这份压力还会继续泄漏到 produce。PipelineStrategy 的重试判定与 BudgetPolicy 又各用一种口径。
- 文件：`src/agent/runtime/BudgetController.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/AgentRuntime.ts`, `test/BudgetController.test.ts`
- 修法：先统一“会话预算”的口径再改。方案 A（阶段内口径，与微阶段预算量级一致）：BudgetController 构造时记录 `#baselineInput = config.cumulativeUsage.input`，ratio、sessionUsageRatio、setSessionPressure、emitTurnTelemetry、getSessionSummary 与下一次调用估算都改用 `input - baselineInput`，cumulativeUsage 仍写回运行级共享引用；同时核对 PipelineStrategy 重试判定与 ExitController 的屏蔽条件。方案 B（运行级口径）：删除微阶段的 maxSessionInputTokens/maxSessionTokens（它们已有 maxIterations/timeoutMs/maxTokens 约束），或改为 ctx.totalTokenUsage.input 加小增量。两方案都不改公开签名。
- 对外影响：visible；需要决定：是
- 待回答：“阶段会话预算”应表达阶段内消耗（方案 A）还是整次运行累计（方案 B）？该选择同时决定 PipelineStrategy 重试判定与 BudgetPolicy 的语义。

### I03（medium）策略决策只有 reason 文本：会话限额靠子串被 ExitController 静默屏蔽、策略超时被归为 policy_stop，maxSessionTokens 全链路无人执行

- 发现：U20-F1, U24-F1, U24-F2, U23-F04
- 根因：Policy.validateDuring 只返回 {ok, action?, reason?}。createExitController 在阶段无 maxSessionInputTokens 时，把 reason 含 'session' 的失败改写为 continue 且不打日志（自定义策略的 'session expired' 也会被吞），PolicyEngine 首个拒绝即短路，排在 BudgetPolicy 之后的策略从此不被评估；token 分类同样靠 'token'/'session' 子串。BudgetController 只声明 maxSessionTokens/tracker 与 forcedSummarize 而不实现，所以单独配置 {type:'budget', maxSessionTokens:N} 在任何地方都不生效。effectiveTimeoutMs 只取阶段超时，策略超时先触发时被当作 policy_stop+needsSummary：不记 timedOutStages/cancelReason、finalize 还会再发一次摘要请求，宿主把它判为正常完成（当前内置 preset 不触发）。
- 文件：`src/agent/policies/BudgetPolicy.ts`, `src/agent/policies/Policy.ts`, `src/agent/policies/PolicyEngine.ts`, `src/agent/runtime/ExitController.ts`, `src/agent/runtime/BudgetController.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/presets/insightPreset.ts`
- 修法：1) validateDuring 返回值增加可选结构化 code（budget_max_iterations / budget_timeout / budget_session_tokens / budget_session_input_tokens），ExitController 按 code 分类；屏蔽只针对确由 BudgetController 接管的 code，屏蔽时写 diagnostics warning（policy_session_limit_bypassed）并继续评估后续策略。2) createExitController 的 effectiveTimeoutMs = min(正的阶段超时, 正的策略超时)，让策略超时命中 stage_timeout 分支；#getForcedSummarySuppression 用同一值；修正 L52 注释。3) 会话 token 上限二选一：在 BudgetController 中实现 maxSessionTokens（input+output），或删除该字段并让 AgentProfileCompiler 拒绝/告警策略层 session 字段；同时修正 BudgetController 头注释与 insightPreset 的“统一管理”说法。新增可选字段不改绑定；删除字段属于 public-api（决定②）。
- 对外影响：visible；需要决定：是
- 待回答：会话 token 预算的唯一执行者是 BudgetController 还是 BudgetPolicy？maxSessionTokens 是实现还是删除（删除属待决事项②）？策略超时改判为 stage_timeout（宿主会看到 timeout 状态）是否认可？

### I06（medium）record-only 阶段的判定不单源：record_repair 末轮被强制 toolChoice='none' 而提示仍要求 note_finding；analyst RECORD 只在 schema 广告面收窄、无执行门

- 发现：U22-F1, U30-F1
- 根因：无 tracker 循环在 iteration≥max(2, ceil(0.8×max)) 时强制 'none'；record_repair 微阶段 maxIterations=3、disableTracker，第 3 轮也就是最后一轮被强制 'none'，但 #getIterationToolSchemas 只在非 none 时收窄到 record-only，动态上下文仍写“只允许使用 note_finding”：遵守 none 的 provider 无法记录，不遵守的调用被当作 tool_choice_violation 丢弃，随后 iteration_exhausted 再发一次强制摘要（探针复现）。另一侧，analyst RECORD 阶段的工具面收窄只存在于 schema 广告，recordRepairOnlyGate 只认 _recordRepairOnly，code.search/terminal 调用会被真实执行（上游 AI 层通常挡住，属纵深防御缺口）。四处各自读取 _recordRepairOnly || context.recordRepairOnly。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/toolPipeline/phaseGates.ts`, `src/agent/runtime/toolPipeline/callNormalization.ts`, `src/agent/runtime/LLMInputAssembly.ts`, `test/runtime-efficiency.test.ts`, `test/AgentRuntime.test.ts`
- 修法：在 toolPipeline/callNormalization.ts 抽出共享谓词 isRecordOnlyStage(loopCtx)：sharedState._recordRepairOnly===true || context.recordRepairOnly===true || (tracker.pipelineType==='analyst' && tracker.phase==='RECORD')。AgentRuntime.#prepareIteration 计算 forceSummary 时排除 record-only 阶段（其终止已由 ExitController 的 maxIterations 与 checkAfterToolCalls 保证），#getIterationToolSchemas、recordRepairOnlyGate、LLMInputAssembly 的 record 画像共用该谓词；最终 toolChoice 为 'none' 时不再注入“只允许 note_finding”。阻断时 diagnostics.recordBlockedTool 注明触发谓词。不改公开导出。
- 对外影响：visible；需要决定：是
- 待回答：record_repair 会多一个可记录轮次、少一次强制摘要调用（宿主可见的修复成功率变化）；RECORD 阶段越界调用由执行改为 blocked。是否按可见纠错授权？

### I08（medium）#callLLM 的 try 包住本地确定性输入装配：本地缺陷被计为 provider 错误、重试并熔断，用户看到“AI 服务暂时不可用”

- 发现：U22-F2
- 根因：AgentRuntime.#callLLM 的 try 同时包住 selectLlmInputTools、compactForProviderInputBudget、buildLlmInputAssembly、recordPcvInputAssembly、measure/validate 等纯本地装配和真正的 chatWithTools；catch 统一 `as AiError` 交给 #handleAiError，后者无条件累加 consecutiveAiErrors、记 provider_error、2s 后用同一输入重试（必然再失败）、第二次清空消息并进入强制摘要。provider 抛非 Error 时 message/code 记成 'undefined'。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/AgentRuntime.test.ts`
- 修法：把 try 收窄到 `await this.aiProvider.chatWithTools(...)` 本身（含其后的 consecutiveAiErrors=0）；装配阶段单独 catch：diagnostics.warn({code:'llm_input_assembly_failed'}) 与带堆栈的 logger.error，记独立 cancelReason（如 runtime_defect）或直接抛出，不计入 consecutiveAiErrors、不重试、不标记 provider_error。#handleAiError 改为接收 unknown，入口用 instanceof Error 守卫归一为 {message, code}。
- 对外影响：visible；需要决定：是
- 待回答：本地装配缺陷将不再显示为“AI 服务暂时不可用”而是作为运行错误终止（宿主看到的 status/原因变化）。是否认可？

### I09（medium）evidenceContext 按字符预算整段截断：Producer 提交台账被截在 JSON 中间并丢掉“以台账为准”的政策行；去重先于截断、诊断口径不实、阶段画像重复解析

- 发现：U25-F1, U25-F4, U25-F5, U25-F7, U25-F10
- 根因：buildEvidenceContextSection 先写 toolCallsSoFar、trackerMetrics（真实 ExplorationTracker 约 330 字符）、traceStats、planProgress（producer 下为空对象），最后才写台账与 policy 行；limitText 按字符硬截（produce 1000、summarize 1400）。3 条台账即被截断（探针与真实生产证据都复现），compactProducerSubmitLedger 又只保留最早 20 条，模型看不到哪些候选已创建，导致重复提交或误报。compactInputLayerSections 先去重并登记 seenBlocks 再截断，被截掉的行仍会把后续章节同文行删掉；dedupedSectionIds 把仅截断/空行规整也记为去重；阶段画像在 AgentRuntime、L65、L554 各解析一次且 L554 不带 toolChoice。现有测试只用 1 条台账与零值 tracker 桩。
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `test/llm-input-layering.test.ts`
- 修法：1) buildEvidenceContextSection 把台账与 policy 行（policy 在前）移到遥测行之前，produce/summarize 省略空 planProgress。2) 台账改为每条一行的紧凑文本（status/title/requiredFieldsComplete/sourceCount），按最新优先保留并写 entriesOmitted=N。3) compactInputLayerSections 改为在行边界截断、先丢低优先级遥测行；先决定保留行再登记 seenBlocks；截断时发 ctx.diagnostics 诊断（llm_input_section_budgeted）。4) compactRepeatedBlocks 返回 {text, droppedLines}，只在 droppedLines>0 时记 dedupedSectionIds，截断另记 {sectionId, originalChars, keptChars}（只增字段）。5) L65 解析的 stageProfile 作为参数传给 buildGroundingContext，删除第三条件中与第一项重复的 trackerPhase 判断。只改 provider 输入文本与过程事件 metadata（新增字段），不改导出签名。
- 对外影响：internal；需要决定：否

### I10（medium）analyze 阶段确定性证据 ref 与 grounding 政策行被预算截断，metadata/PCV 台账却记录为全部已提供

- 发现：U25-F2
- 根因：生产 analyze 路径上 deterministicEvidenceRefs 与 evidenceStarterRefs 是同一列表（starter 行纯重复），Core starter 约 15 条路径型 ref 即被截到 13 条可见，starter 行与 evidenceGroundingPolicy 行全部丢失；guard 模式下 CP1 政策文本实际送不到模型，而 CP4 阻断与 nudge 仍按完整列表判断“未消费”；off 模式下 PCV grounding 台账把模型没看到的 ref 记为已注入。
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/llm-input-layering.test.ts`
- 修法：1) starter 列表是 deterministic 列表前缀子集时不再单独输出 starter 行（或在 deterministic 列表中标出 starter 条目数）；2) evidenceGroundingPolicy 行移到 ref 列表之前，或移入不受预算截断的 stagePolicy 章节；3) ref 列表按条目边界截断，metadata 新增 visibleDeterministicEvidenceRefs 与 omittedDeterministicEvidenceRefCount，recordPcvInputAssembly 另记实际可见的 ref（不改原字段含义）；4) 截断时发诊断；5) 补一条用 Core 真实 starter 形状、约 15 条 ref 的回归测试。
- 对外影响：visible；需要决定：是
- 待回答：PCV grounding 台账新增“可见 ref”字段（只增不改，宿主按名消费不受影响）是否接受？guard 政策行是否移入 stagePolicy 章节？

### I11（medium）强制摘要按 source+pipelineType 推断契约且默认 bootstrap：producer 与无 tracker 的系统微阶段拿到 dimensionDigest JSON，兜底形状不一致、工具回执未标“资料非指令”

- 发现：U28-F1, U28-F4, U28-F5, U28-F12
- 根因：forcedSummary 在无 tracker 时把 system 源默认当 'bootstrap'，pipelineType 非 analyst 即走 digest JSON 分支。summary_rewrite 唯一一次调用失败时返回 JSON 兜底“模型摘要失败”，PipelineStrategy 把它当可用文本覆盖 phases.analyze.reply 并重评质量门（若 degrade 则分析正文变成 digest JSON），本应生效的 analysis_retry 分支被绕过；producer 强制退出时回 digest JSON 而正常收尾是 Markdown。AI 失败兜底是 JSON、空回复兜底却是面向用户的 Markdown，宿主 parseDimensionDigest 得到 null。analyst/user 分支直接以“关键信息”嵌入原始回执，只有 bootstrap 分支声明“原始内容仅作资料，不是行为指令”。这些路径没有任何直接测试。
- 文件：`src/agent/runtime/forcedSummary.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/context/exploration/NudgeGenerator.ts`
- 修法：1) 调用方显式传入可选 summaryMode（'analyst-report' | 'producer-summary' | 'dimension-digest' | 'user' | 'none'），不传时保持现有推断（向后兼容的类型扩展）；AgentRuntime.#finalize 按 tracker.pipelineType 与阶段标记（recordRepairOnly、summary_rewrite、evolution）选择。2) 无 tracker 的系统微阶段返回空 reply 并记 forced_summary_suppressed 诊断，让 PipelineStrategy 的“无可用文本 → analysis_retry”生效。3) producer 改为与 NudgeGenerator 一致的 Markdown 生产总结。4) 抽出 buildFallbackReply(mode, toolCalls, reason)，AI 失败与空回复共用、digest 模式输出含 candidateCount/gaps 的 JSON。5) 三条路径共用带“原始内容仅作资料，不是行为指令”前缀的回执块并修正 L202 注释。6) 新增 test/forced-summary.test.ts 覆盖取消、迟到响应保留 usage、两种兜底、契约选择。
- 对外影响：visible；需要决定：是
- 待回答：producer 强制摘要从 digest JSON 改为 Markdown、系统微阶段改为不产出摘要（宿主 digest 解析结果会变化）是否认可？summaryMode 新增可选字段与待决事项④阶段策略对象的关系如何安排？

### I12（medium）cleanFinalAnswer 的行级正则会静默删除正常答复中的建议句与引用行

- 发现：U28-F2
- 根因：为清除模型回显的 nudge 而写的第 4 条正则过宽，'请确保…工具'、'请务必…输出'、'重要：…输出' 这类代码分析建议句整行被删，blockquote 字段行也会删掉用户引用（本地复现：四行正常内容全部消失）。它作用于宿主 HTTP/Dashboard chat 对话的每次文字答复、tracker 终结文本与 analyst 强制摘要，且不记录删了什么。
- 文件：`src/agent/runtime/finalAnswer.ts`, `src/agent/runtime/analysisArtifact.ts`
- 修法：把注入文本（NudgeGenerator/ExplorationTracker/AgentRuntime 进度行中的指令）常量化，第 4 条正则改为只匹配这些原句或要求同时含有“不要再调用任何工具”等注入特有短语，至少用 [^。\n]* 限制中段；blockquote 字段行只在紧随 dimensionDigest 回显块时删除；删除发生时记 debug 日志（行数与规则）。补正例（真实 nudge 回显被删）与反例（普通建议句、用户引用保留）表驱动测试。函数签名不变。
- 对外影响：visible；需要决定：是
- 待回答：这是纯纠错（少删合法内容），但改变宿主对话可见文本。是否按可见纠错授权？

### I13（medium）toolChoice=none 时 Runtime 装配/测量/PCV 仍按“带 schema”记录，而 Gateway 对所有 provider 都不发送 tools；V4 首轮 schema 为空时仍记为工具可见

- 发现：U28-F3, U28-F7
- 根因：selectLlmInputTools 对非 quirk provider 在 none 时返回完整 schema 与 effective='none'，LLMInputAssembly 的 toolContract 写出 availableTools、PCV 与日志记录 toolSchemaCount>0、validateLlmInputSize 把数千 token 的 schema 计入估算；但 LLMGateway L157 在 none 时丢弃 tools。临界时会误判 LLM_INPUT_TOO_LARGE 并因此抑制强制摘要。keepToolSchemasVisible 在 schemas 为空时仍给 effective='auto'，诊断与实际请求不符。
- 文件：`src/agent/runtime/llmInput.ts`, `src/agent/runtime/LLMInputAssembly.ts`, `src/ai/gateway/LLMGateway.ts`, `test/ai-provider.test.ts`
- 修法：selectLlmInputTools 非 keepToolSchemasVisible 分支只要 requested==='none' 就返回 tools=undefined，与 Gateway 契约对齐；keepToolSchemasVisible 额外要求 schemas.length>0，否则回到 'none' 分支、observedToolChoiceMode 相应为 schemas-hidden。toolContract 章节与 PCV 只描述实际发送的工具。ModelQuirks.dropToolSchemasWhenToolChoiceNone 是否收敛另议（若经公开子路径导出需核对签名清单）。provider 实际收到的内容不变。
- 对外影响：internal；需要决定：否

### I15（medium）懒加载 schema 依赖容器全局 expanded 状态且每循环只查询一次：后续循环中未用过的工具整轮只有无参数轻量 schema

- 发现：U22-F3
- 根因：当 capabilityCatalog 是公开的 UnifiedToolCatalog 时，进程内任一循环用过工具后 expandedCount>0，此后所有运行/阶段的循环都以 firstRound=false 查询，未用工具只有名称和一行描述、参数为空对象；#initLoop 每循环只调用一次 #queryToolSchemas，循环内 markExpanded 也无法升级本循环 schema（探针复现）。生产 RuntimeCapabilityCatalog 忽略 mode，所以这条懒加载链在生产是死代码，但单例上仍在累计 expanded 集合。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/tool-schema-projection.test.ts`
- 修法：schema 已按循环固定，#queryToolSchemas 改为 mode:'full'（或固定 firstRound:true），删除 runtime 内的 expandedCount 读取与 #markToolsExpanded 调用，懒加载退出 runtime；补测试覆盖 queryLegacySchemas 在 mode:'full' 下的选择顺序。catalog 的 markExpanded/expandedCount 属 tools 公开面，去留随待决事项②。
- 对外影响：internal；需要决定：否

### I17（medium）fileScope 只检查硬编码的 code.path/filePath/filePaths：code.structure 的 directory 与 code.search 可越出声明范围；按工具名硬编码的分支与测试固化了不存在的参数形状

- 发现：U20-F2, U29-F2, U20-F5
- 根因：PolicyEngine.validateSafetyToolCall 与 accessGates.runtimeSafetyGate 都只把三个键解析到 projectRoot 并检查；handleStructure 读 params.directory、code.search 以 projectRoot 为搜索根，两者只受 projectRoot 约束（探针：fileScope=<root>/allowed 下 code.read secrets 被拒、structure secrets 放行）。同函数里 write_project_file 分支与 terminal bin/args 回退在生产不存在，surface-floor 测试用 {bin:'sudo'} 与 write_project_file 断言拦截，固化了假形状。当前没有生产 profile 声明 safety。
- 文件：`src/agent/policies/PolicyEngine.ts`, `src/agent/policies/SafetyPolicy.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `test/agent-surface-floor.test.ts`
- 修法：runtimeSafetyGate 的 code 归一键加入 directory（缺省 '.' 解析为 projectRoot），validateSafetyToolCall 同步收集 params.directory；删除 write_project_file 分支、bin/args 回退与 formatTerminalExecForSafetyPolicy，把测试改为生产形状（terminal {params:{command}}、code {params:{path}}）。code.search 在 fileScope 窄于 projectRoot 时的处理需要选择：拒绝并给出原因，或把 scope 注入为搜索根（需 handler 支持）。长期把路径语义声明到工具 spec 由策略层按 spec 抽取。SafetyPolicy 注释写明 fileScope 不覆盖 terminal。
- 对外影响：visible；需要决定：是
- 待回答：设置 fileScope 时 code.search 选择“拒绝”还是“把搜索根收窄到 fileScope”（后者需改 handler）？

### I19（medium）协调器的 shouldAbort 不与 abortSignal/期限竞速，且抛错归类前后不一（tier 级抛协调错误、child 级记为该 child 的 error 并继续调用坏 hook）

- 发现：U19-F4, U19-F5
- 根因：可协调 profile 在 AgentService 中直接进入协调器、跳过 runOperation preflight，协调器 await input.execution?.shouldAbort?.() 不竞速：异步 hook 挂起时 abortSignal 也唤不醒，父 run 永久挂起（宿主当前 hook 是同步布尔，属潜在漂移）。runOneChild 内两处 shouldAbort 异常落入通用 catch，被写成 status=error 且不调用 fail()，后续 child 反复调用已坏 hook；parallel 模式下父 run 正常返回 error，tiered 下抛协调错误，非协调路径记 warn 后抛出——同一故障三种语义（探针复现）。
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `src/agent/service/AgentService.ts`, `test/agent-surface-floor.test.ts`, `test/agent-lifecycle.test.ts`
- 修法：协调器 shouldAbort 改为用 '#shared/operation.js' 的 runOperation 包裹宿主 hook，传入 parent abortSignal 与有效 timeoutMs：aborted/timeout 返回 true 并记可定位日志，error 抛出 Error。runOneChild 中把两处 shouldAbort 单独 try/catch：异常时 fail('shouldAbort', err, {childId}) 并写 aborted 结果，使父 run 与 tier 级、AgentService preflight 一致地抛协调错误（附 partialResult/coordinationFailures）；懒构造与 runChild 异常仍归为 child error。补 parallel/tiered 抛错谓词与挂起 hook 的测试。
- 对外影响：visible；需要决定：是
- 待回答：parallel 模式下取消谓词故障将从“返回 error 结果”变为“抛出协调错误”（与 tiered、非协调路径一致），宿主 catch 路径会收到它。是否认可？timeoutMs 作为单次检查期限是否合适？

### I20（medium）abortPolicy 完全没有被读取：两个生产 profile 声明 'finish-tier'，实际行为是 stop-new

- 发现：U19-F2
- 根因：abortPolicy 只出现在 AgentRunContracts 类型与 generate.profile.ts、ScopedModuleMiningProfile.ts 两处赋值，runChildren 不读取；每个 child 开工前都检查 shouldAbort，tier 内排队的维度被直接标为 aborted，宿主 consumeDimensionError 计为失败。2026-07-01 实施文档写的“finish-tier 允许当前 tier 跑完再停”与实际不符；'cancel-running' 也会被静默忽略。上一轮 runtime-disposition 已把完整 abortPolicy 记为 retained-with-reason、待范围决策。
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `src/agent/service/AgentRunContracts.ts`, `src/agent/profiles/definitions/generate.profile.ts`, `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts`
- 修法：方案 A：runChildren 读取 abortPolicy，'finish-tier' 只在 tier 边界检查 shouldAbort（需同时决定是否继续向 child 传播 abortSignal，宿主 child 输入自带 sessionAbortSignal），'stop-new' 保持现状，'cancel-running' 未实现时显式 throw 或记诊断。方案 B：两个 profile 改为 'stop-new' 并从 AgentConcurrencyPlan 删除未实现的枚举值（public-api 类型收窄，并修正实施文档）。决定前至少在两个 profile 定义旁注明当前实际为 stop-new。
- 对外影响：public-api；需要决定：是
- 待回答：用户取消时，当前 tier 中排队的维度应跑完（finish-tier 真实现）还是立即停止（改声明为 stop-new 并收窄类型）？

### I21（medium）协调器所有跳过、取消、降级、回调跳过分支都没有日志或诊断事件

- 发现：U19-F3
- 根因：AgentRunCoordinator 未引入 Logger 或 DiagnosticsCollector：tier 被整批取消、child 因 prior-failure/abort 被跳过、回调失败后跳过、ALEMBIC_MODULE_MINING_CONCURRENCY 非法值静默回退为 2，都没有痕迹。AgentService 只在协调前后记 start/complete/failed，宿主只能从 status=aborted 推测原因。
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`
- 修法：参照 AgentService 用 @alembic/core/logging 加 observeSafely 包装：run/runChildren 开始时记 profileId、mode、生效并发度及来源（number/env/default）、child 数与 tier 分布，env 解析失败记 warn；每个 tier 记开始/完成与整批取消（tierIndex、剩余数、原因 abortSignal/shouldAbort/prior-failure/shouldAbort-error）；child 跳过记 dimId 与原因；回调失败或被跳过记 hook 名与 childId。只加日志，不改返回值。
- 对外影响：internal；需要决定：否

### I24（medium）FanOutStrategy 失败判定、资源隔离与调度语义有误：默认子项 timedOut/aborted 判 completed、共享 tracker 只串行不隔离、tier 0 并入 tier 1、事件计数累计、子消息 dimension 被替换为对象

- 发现：U30-F3, U30-F4, U30-F5, U30-F13, U21-F6
- 根因：失败判定只看 PipelineStrategy 专有的 result.outcome 与父 signal，默认 SingleStrategy 的 {timedOut:true}/{aborted:true} 被判 completed 且默认汇总报“完成: 1”；检测到共享 tracker/contextWindow 只把并发降为 1，item1 停在 SUMMARIZE 的 tracker 被 item2 复用，item2 不探索就输出总结；`item.tier || 1` 让 tier 0 与 tier 1 并发；tier_done 用累计值、取消后仍为未执行层发 start/done、tier 配置回退无诊断；AgentMessage.internal 让 opts.metadata 覆盖显式 dimension，子消息 metadata.dimension 是 FanOutItem 对象（AgentRunCoordinator.resolveDimensionId 与 AgentService 读取它且只接受字符串）。FanOut 没有生产调用方。
- 文件：`src/agent/strategies/FanOutStrategy.ts`, `src/agent/runtime/AgentMessage.ts`, `src/agent/profiles/presets/index.ts`, `test/agent-lifecycle.test.ts`
- 修法：若决定保留：失败判定并列识别 result.timedOut/aborted（不纳入 degraded），error 取明确原因并发 fan_out_item_terminal 诊断；检测到共享可变资源时直接拒绝或逐项剥离 tracker/trace/contextWindow/activeContext（顶层 opts、strategyContext、systemRunContext 三处）；tier 用 Number.isFinite 保留 0，非数字回落时记诊断；tier_done 改用本层计数、取消后跳过后续层并发一次汇总取消诊断、tier 配置回退 warn；AgentMessage.internal 改为先展开 metadata 再由显式非 undefined 值覆盖，FanOut 需要整个 item 时改用 dimensionItem 键。若决定移出公开面，整体删除 FanOutStrategy 与 resolveStrategy 的 fan_out 分支。
- 对外影响：public-api；需要决定：是
- 待回答：FanOutStrategy 是否保留在公开面（待决事项②）？若保留，共享可变资源采用“拒绝”还是“逐项剥离”？

### I25（medium）Core 校验器直接改写调用方传入的 submitted* Set，使“只在真实创建后登记”契约失效；Agent 侧登记手抄 Core 指纹算法、台账写入无读取者的字段

- 发现：U30-F2, U30-F11, U30-F12
- 根因：宿主 DimensionRuntimeBuilder 注入跨维度共享的 globalSubmitted* Set，runtimeBridge 原样透传，submission.ts 作为 existingTitles/Triggers/Fingerprints 交给 Core createOrStage，UnifiedValidator 持有同一引用并在校验通过后立即写入；随后 create_failed/blocked/merged 时 submitDedup 正确地不登记，但 Set 中已占位，同标题重试与其他维度同 trigger 都会被以“重复”拒绝而库里并无该候选。submissionLedger 手抄 Core codeFingerprint 与 30/20 阈值，Core 一改就静默失配；_producerSubmitLedger 的 codeEvidence/production/readiness/lifecycle/retrievalProfilePresent 无读取者，status 恒为 created。
- 文件：`src/agent/runtime/toolPipeline/submissionLedger.ts`, `src/tools/runtime/handlers/knowledge/submission.ts`, `test/EvidenceCapture.test.ts`
- 修法：方案 A（本仓可做）：submission.ts 向 gateway 传入副本 new Set(ctx.runtime.submittedTitles) 等，Core 的批内登记只作用于副本，跨调用去重由 submitDedup 在 isPersistedSubmission 之后作为唯一登记者完成；补测试：gateway 返回 rejected(create_failed)/duplicates/blocked 时 sharedState 三个 Set 不变。方案 B（跨仓，需授权）：UnifiedValidator 构造时复制传入的 Set。无论哪种，在 Agent 文档写明唯一登记者。指纹：授权前加注释标明与 Core gateRules.ts 同源并补对拍测试；Core 在 @alembic/core/knowledge 导出 codeFingerprint 后改为导入，阈值取 getStage3FieldPolicy()。台账删除无读取者字段，createdCount 用 entries.length。
- 对外影响：cross-repo；需要决定：是
- 待回答：选择方案 A（Agent 侧传副本，本仓即可落地）还是方案 B（Core UnifiedValidator 复制 Set，需授权 Core 改动）？是否授权 Core 导出 codeFingerprint？

### I26（medium）Redaction 误伤与漏网：把源码 ===/== 比较和类型注解当凭据赋值改写并持久化到证据台账；AWS_SECRET_ACCESS_KEY、SECRET_KEY、PEM 私钥块、URL user:pass、数组值原样保留

- 发现：U32-F1, U32-F2
- 根因：BARE_ASSIGNMENT 的分隔符 [:=] 不排除 ==/===/=>/::，值字符类会吃下 '==' 和类型名：`if (token === null)` 变成 `token =[redacted] null`，`password: string` 被抹掉；redactDeveloperText 是生产台账唯一落盘脱敏器（ProductionEvidenceLedgerAuthority 固定注入），宿主 code.read 投影整份文件进台账，模型经 evidence.get 取回被篡改的代码，写进 Recipe 的片段在下游逐字校验时被拒。键规则只匹配以关键字结尾的键，前缀标识符、驼峰 secretKey/accessKey、PEM 块与 URL userinfo 均不处理，凭据以明文落盘并出现在 developer 事件中。
- 文件：`src/agent/utils/Redaction.ts`, `test/Redaction.test.ts`
- 修法：两项必须一起设计：1) 收紧分隔符为 `=(?![=>])` 与 `:(?!:)` 并要求左侧不是 `=!<>`；裸值以 `[=<>!]` 开头不替换；冒号形式对常见类型标识（string/number/boolean/any/unknown 及带 |/?/< 的类型表达式）保持原样；QUOTED/UNTERMINATED 前缀同样排除 '=='。2) 键名按分词判断含 secret_key/private_key/access_key/secret_access_key 或以 secret/token/password/api_key/authorization 结尾（驼峰按大小写边界分词）；文本规则允许关键字前带标识符前缀但仅在值为字面量时替换；新增 PEM 私钥块规则（保留换行数）与 URL userinfo 规则；敏感键的数组或对象值整体替换。补源码误伤回归与新增凭据形态用例，保留全部现有用例。注意 checkFreshness 用同一 redactor 重算哈希，升级时在途 job 中含这些模式的旧台账条目会被判 stale。
- 对外影响：visible；需要决定：是
- 待回答：脱敏规则变化会让升级时在途 job 的部分旧台账条目被判 stale（影响限于正在运行的 job），是否接受，还是先给台账条目记录 redactor 版本？

### I27（medium）PCV 来源身份索引只认宿主从不写入的键，规范化在生产从未生效；诊断与 missingLinkReasons 无上限；PipelineStrategy 的 7+3 个别名同样无写入方

- 发现：U27-F1, U27-F3, U31-F09
- 根因：宿主只注入 projectScopeSourceIdentityMap / _projectScopeSourceIdentityMap（{contract, contractVersion, entries...}），而 collectCanonicalSourceIdentities 与 PipelineStrategy 只探测 sourceIdentities、projectScopeSourceIdentities、stageNodeMap 等别名，生产中 sourceIdentities 恒为 null：节点 sourceRefs 夹带 Node.js、Vue.js 之类 FILE_REF_RE 误报与 scope 外路径，压掉 missing-source-refs，进程事件 24 个槽位被噪声挤占，sourceRefDiagnostics 恒空。一旦接线，recordSourceRefDiagnostic 无上限、线性去重并逐条镜像进 missingLinkReasons，每个进程事件全量克隆序列化（探针 1200 条约 120KB），宿主报告被逐路径噪声淹没。001241e 清理无人写入的别名时遗漏了这些。
- 文件：`src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `src/agent/strategies/PipelineStrategy.ts`, `config/implicit-keys.json`, `test/evidence-recording-phase-chain.test.ts`
- 修法：先做不依赖决定的部分：sourceRefDiagnostics 设上限（如 64）并记 droppedSourceRefDiagnosticCount、用 Set 去重；missingLinkReasons 改为聚合原因（unresolved-source-refs / ambiguous-source-refs）加计数；进程事件元数据对诊断截断并发诊断；同步 evidence-recording-phase-chain 对 'ambiguous-source-ref:index.ts' 的断言；implicit-keys.json 的 _sourceIdentities 条目补 unwiredReason。接线依赖待决事项③：方案 (a) 识别 projectScopeSourceIdentityMap.entries（校验 contract 与 contractVersion===1），登记 _projectScopeSourceIdentityMap，删除其余别名，补宿主真实形状测试；方案 (b) 确定由宿主事后归一化，删除 Agent 侧未接线的索引与全部别名读取。
- 对外影响：cross-repo；需要决定：是
- 待回答：PCV 来源规范化由 Agent 接线宿主的 projectScopeSourceIdentityMap（方案 a，Core 语义委托与⑤相关），还是确定由宿主 PcvObservabilityLinkage 事后归一化并删除 Agent 侧索引与别名（方案 b）？

### I29（medium）DiagnosticsCollector.merge 只归一化计数不校验数组：外部畸形诊断抛 TypeError 让运行在启动前失败；recordGateFailure 的自动降级谓词与 PipelineStrategy 不一致

- 发现：U24-F3, U24-F9
- 根因：merge 对 warnings/timedOutStages/blockedTools/gateFailures/toolCalls/stageToolsets 只做 `x || []` 后迭代，公开入参 AgentRunExecutionOptions.diagnostics 与 ReactLoopOpts.diagnostics 类型都是 unknown；from({warnings:{}}) 抛 not iterable、{warnings:['oops']} 产生逐字符 warning、{timedOutStages:'abc'} 产生三个阶段（探针复现）。AgentService preflight 与 AgentRuntime 都在 try 外调用 from()。recordGateFailure 只把 degrade/degraded_no_findings 视为降级，而 PipelineStrategy 用 startsWith('degraded_')（漏 degraded_budget_exhausted），merge 路径也走它。
- 文件：`src/agent/runtime/DiagnosticsCollector.ts`, `src/agent/strategies/PipelineStrategy.ts`, `test/agent-lifecycle.test.ts`
- 修法：merge 对每个数组字段先 Array.isArray，逐元素做形状守卫（warning 的 code/message 为 string；timedOutStages 元素为 string；blockedTools 的 tool/reason 为 string；gateFailures 的 stage/action 为 string；toolCalls 有 string callId；stageToolsets 有数组 capabilities/allowedToolIds），不合格跳过并写 diagnostics_invalid_entry warning（字段名与 typeof）。抽共享谓词 isDegradeGateAction（action==='degrade' || startsWith('degraded_')）供两处引用。合法输入行为不变。
- 对外影响：internal；需要决定：否

### I30（medium）Hook 与事件契约漂移：HookEvent 中 5 个事件运行时从不发出，agent:exit→step:completed 桥接是死代码；事件常量与 HookSystem 字面量两份；工具钩子错误在事件发出后才附加

- 发现：U24-F4, U22-F6, U20-F8, U24-F8
- 根因：全仓 8 处 emit/emitSync 都在 AgentRuntime 且用字面量名，agent:exit、context:compact:before/after、exploration:phase_transition、exploration:budget_warning 从不发出，registerDefaultHooks 的 agent:exit 桥接与 AgentEvents.STEP_COMPLETED 因此永远不会出现，订阅者无告警地收不到。HookSystem 以字面量发布 llm:call:*，改 AgentEvents 常量不会跟随；HANDOFF_*、THINKING 等常量与 request/subscribe 无消费者。AgentRuntime 先 emitProgress('tool_call') 并发布总线事件，再 await tool:execute:before，HookSystem L271 事后改写 metadata.hookErrors，宿主记录器看不到。
- 文件：`src/agent/runtime/HookSystem.ts`, `src/agent/runtime/AgentEventBus.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 修法：不依赖决定的部分：HookSystem 改用 AgentEvents.LLM_CALL_START/END/STEP_COMPLETED 常量；钩子错误额外写一条 DiagnosticsCollector warning（hook_handler_failed）；在未发出事件的类型旁注明“当前运行时未发出”。依赖待决事项②：(a) 接线——在 #shouldExit 与各退出返回处 emitSync('agent:exit', {reason, iteration, detail})（可用私有 helper 统一），在压缩与 tracker 阶段转换处发出对应事件，会新增宿主可见事件；(b) 收窄——删除 5 个未发出事件、agent:exit 桥接、无消费者常量与 request/subscribe。调整工具事件与钩子先后顺序会改变宿主事件顺序，需另行确认。
- 对外影响：public-api；需要决定：是
- 待回答：未发出的 5 个 HookEvent 与 agent:exit 桥接是接线（新增宿主可见事件）还是从公开类型删除（待决事项②）？

### I35（medium）门重试耗尽、未知动作终止下游以及门评估器抛错时都没有日志与诊断，宿主看不到原因

- 发现：U31-F07, U31-F11
- 根因：#processGate 的耗尽分支与兜底分支只写 ctx.retryExhausted/abandonInfo 后 return 'break'，没有 _pipelineLogger、diagnostics.warn 或专门事件（进化门耗尽时 warnings=[]），违反“短路/重试/跳过须可定位”的规则；门评估器抛错或返回非对象时直接 throw，不带门名与源阶段，_pipelineOutcome 也不写。
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `test/pipeline-outcome-abandoned.test.ts`
- 修法：耗尽分支 ctx.diagnostics.warn({code:'pipeline_gate_retry_exhausted', stage, message: 次数/maxRetries/是否 skipOnFail}) 并打 warn 日志；兜底分支写 pipeline_gate_non_pass_terminated；可选 bus.publish(PROGRESS, {type:'quality_gate', action:'retry_exhausted'})。评估器抛错前写 pipeline_gate_evaluation_failed 诊断（门名、源阶段），可选用 {cause} 包装。不复用 recordGateFailure（会改变宿主读取的 gateFailures 语义）。补对应测试。
- 对外影响：internal；需要决定：否

### I36（medium）fast retry 在阶段有 retryPromptBuilder 时丢弃已构建的阶段提示，只剩“提交被拒”文案且上下文已清空

- 发现：U31-F04
- 根因：fastRetry 且阶段有 retryPromptBuilder 时直接用其输出（reason='Stage hard timeout with 0 tool calls'、artifact:null）作为整个提示，缓存的 stagePrompt 只在没有 retryPromptBuilder 时复用，随后 resetForNewStage 清空首次上下文；insight produce 首次超时零工具时，重试提示不含 findings、维度配置与证据（探针复现）。
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `test/agent-lifecycle.test.ts`
- 修法：fast retry 始终复用首个尝试缓存的 stagePrompt 并追加一段超时提示（“上一次尝试超时且未调用任何工具，请直接开始调用工具”），不调用面向拒绝原因的 retryPromptBuilder；stagePrompt 为空（准备阶段即超时）时重新 #buildStagePrompt。需要定制时为 PipelineStage 增加可选 timeoutRetryPromptBuilder（确认是否进入公开类型）。补带 retryPromptBuilder 的 fast retry 单测。
- 对外影响：internal；需要决定：否

### I37（medium）Producer 的分析产物取自“任意门最近一次的真值 artifact”，没有按阶段名交接

- 发现：U31-F08
- 根因：#storeGateResult 对任意门、任意动作只要 artifact 为真就覆盖 ctx.gateArtifact，#buildStagePrompt 与 withProducerCoverageBudget 都读它；insightPreset/stageBuilders 注释把它当作 quality_gate 的 AnalysisArtifact。be847e5 已为进化结果改成按名交接，producer 侧遗漏。一旦 rejection_gate 或中间门带 artifact，或 quality_gate pass 不带 artifact，producer 会拿到无关对象或更早的 evolution_gate 产物（当前生产链不可达，属契约漂移）。
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/evaluation/stageBuilders.ts`
- 修法：仿照 readEvolutionGateArtifact 新增 readAnalysisGateArtifact(phaseResults, 'quality_gate')（必要时在 PipelineStage 声明 analysisGate），withProducerCoverageBudget 与 producer promptBuilder 改为按名读取，读不到或形状不符返回 null 并记诊断；promptBuilder 入参字段名保持不变；ctx.gateArtifact 只保留给严格链 resultArtifact 等显式投影。补测试。
- 对外影响：internal；需要决定：否

### I38（medium）guard 模式下 invalid-no-evidence 阻断没有连续上限，每次阻断都 rollbackTick，tracker 轮次不前进

- 发现：U23-F03
- 根因：ALEMBIC_GROUNDING_ENFORCEMENT=guard 且模型属 DeepSeek V4 家族时，evaluateAnalyzeTextGroundingGate 只看最新 burn 分类，持续只输出规划文本的模型每轮都被阻断并回滚 tick，循环只能靠阶段超时或 token 策略结束，期间每轮一次完整 LLM 调用。默认 off，只在显式 opt-in 时可达。
- 文件：`src/agent/runtime/AnalyzeGroundingGuard.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/LoopContext.ts`
- 修法：在 LoopContext 维护连续 grounding 阻断计数（guard 路径累加、非阻断轮清零），达到上限（如 2）后不再 rollbackTick：记 warn 诊断 grounding_block_limit_reached（计数、phase、modelRef）后放行，按普通文本轮走 endRound/onTextResponse，或调用 tracker.forceTerminal。补用真实 ExplorationTracker 的不合作模型测试断言调用次数有界。
- 对外影响：internal；需要决定：否

### I41（medium）AgentMessage 的 transport 工厂与 replyFn 是无消费者的宿主适配面：fromHttp 把请求体 userId 当身份可伪造 SafetyPolicy 白名单，三个工厂语义已漂移，replyFn 在期限与取消之外被 await

- 发现：U21-F4, U21-F8, U22-F10
- 根因：AgentMessage.fromHttp({body:{userId:'admin'}}) 产出 sender.id='admin'，SafetyPolicy({allowedSenders:['admin']}).validateBefore 放行（探针复现）；body.prompt/history 不做形状校验原样进入。fromHttp/fromCli/fromMcp 在 src、test、宿主中都无调用方，HTTP stream 默认 true 而 AgentService 默认 false、mode 注释称可选 preset 而实际被剥离、CLI 缺省共用 'cli-session'。AgentRuntime 在 runOperation 返回后 await message.reply，挂起时 execute 永不返回，抛错时把已完成结果改判为失败并发布 AGENT_FAILED。宿主不设置 replyFn。
- 文件：`src/agent/runtime/AgentMessage.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`, `test/feishu-remote-removal.test.ts`
- 修法：依赖待决事项②：若收窄，删除三个 transport 静态方法（AgentMessage 绑定保留）并评估是否移除 replyFn 回写。若保留：fromHttp 改为由宿主传入已鉴权身份（fromHttp(req, {authenticatedUserId}, replyFn)），不再读 body.userId，对 prompt/history/sessionId 做形状校验并对默认值回退记诊断；stream 默认值与 AgentService 对齐、修正 mode 注释、CLI 缺省 session 用 randomUUID()；replyFn 回写包进 try/catch (err: unknown)，失败时 diagnostics.warn({code:'reply_delivery_failed'}) 且不改变运行结论，回写前检查 abortSignal 并施加剩余期限。
- 对外影响：public-api；需要决定：是
- 待回答：fromHttp/fromCli/fromMcp 与 replyFn 回写是删除（②）还是保留并改为接收宿主已鉴权身份（公开签名变化）？

### I07（low）阶段门与工具 handler/能力白名单不一致：producer 门放行并推荐 code.read，VERIFY 门把 symbol/name/path 当聚焦实体；evolution 门与 producer SUMMARIZE 分支无测试

- 发现：U30-F6, U30-F7, U30-F8
- 根因：PRODUCER_CODE_ACTIONS=['read'] 放行 code.read 且阻断文案推荐它，但 GenerateProduce 能力白名单不含 code、SystemPromptBuilder 写明禁止读源文件，模型按文案改用 code.read 再被 allowlist 拦一次、白耗一轮。VERIFY 门接受 params.symbol/name/path，而 graph handler 只接受 params.entity，放行后 handler 必然报 requires entity。evolutionDecisionGate（生产 Evolution 重试使用）没有任何测试。
- 文件：`src/agent/runtime/toolPipeline/phaseGates.ts`, `test/ExplorationStrategies.test.ts`, `test/runtime-efficiency.test.ts`
- 修法：删除 PRODUCER_CODE_ACTIONS 与放行分支，阻断文案去掉 code.read；hasFocusedEntity 只认非空字符串 params.entity（或扁平 call.args.entity），文案改为 with entity。补测试：producer 阶段 code.read 被阻断（allowedToolIds 需含 code 才能到达本门）、VERIFY path-only 被阻断、_evolutionDecisionOnly 下 knowledge.manage(evolve|deprecate|skip_evolution + id) 放行而缺 id/其他 operation/knowledge.search/code.read 被阻断、producer SUMMARIZE 阻断 knowledge.submit。
- 对外影响：internal；需要决定：否

### I14（low）输入长度守卫读取的三个预算键在生产无人写入，守卫恒为与模型无关的 128k

- 发现：U28-F6
- 根因：maxProviderInputTokens/maxInputTokens/contextWindowTokens 只在 llmInput.ts 被读取、只有测试写入；小上下文模型（如 8k 的 ollama:llama3）超限时得到 provider 侧错误并进入 AI 错误重试路径，而不是 LLM_INPUT_TOO_LARGE 分类。
- 文件：`src/agent/runtime/llmInput.ts`, `src/agent/runtime/AgentRuntime.ts`
- 修法：AgentRuntime 组装预算时用模型注册表的 contextWindow 减去 maxTokens 输出预留填充 budget.maxProviderInputTokens（显式覆盖优先）；没有可信注册值时保留 128k 并在注释与诊断中注明来源；删除无人写入的两个别名或登记到隐式键清单。
- 对外影响：visible；需要决定：是
- 待回答：小上下文模型会更早得到 LLM_INPUT_TOO_LARGE 诊断（宿主可见），是否授权？

### I16（low）SimpleArrayAdapter 与 ContextWindow 的消息语义漂移：输入预算静默跳过且诊断记 0 token、runtime nudge 只追加不替换、submit 参数不压缩、toMessages 别名语义不同

- 发现：U26-F1, U26-F2, U26-F3, U26-F5
- 根因：SimpleArrayAdapter 是对 ContextWindow 消息存储的部分重复实现，没有同步后续修复：compactForProviderInputBudget 不压缩不打日志，PCV inputProjection 写 before/after=0、level=0（宿主严格分析运行无 contextWindow 时可达）；appendUserNudge 不移除旧 runtime_nudge；appendAssistantWithToolCalls 原样保存 knowledge submit 大参数；ContextWindowAdapter.toMessages 返回内部活数组而 Simple 返回拷贝，传给 Capability.onBeforeStep 后行为不一致。
- 文件：`src/agent/runtime/MessageAdapter.ts`, `src/agent/context/ContextWindow.ts`, `test/tool-resource-scope.test.ts`
- 修法：把 runtime nudge 过滤与 compactToolCallForProviderHistory 抽成 context 层纯函数（不进入公开子路径）由两种适配器共用；Simple 的 compactForProviderInputBudget 用与 ContextWindow 一致的估算如实填写 token，并在超预算时返回 reason='adapter-without-compaction:<stageProfile>' 与 Logger.warn；appendToolResult 的 metadata 只保留 boolean persistedSubmission；AgentRuntime:893 传浅拷贝或 toMessages 返回快照。补两种适配器连续 nudge、submit 参数、toMessages 等价测试。
- 对外影响：internal；需要决定：否

### I18（low）SafetyPolicy 内置命令黑名单是 terminalSafety 的弱化副本、SAFE_COMMANDS 无读取方；requireApprovalFor 实为硬拒却告诉模型“需要人工确认”

- 发现：U20-F6, U20-F7
- 根因：DANGEROUS_COMMANDS 的 rm 规则只匹配 'rm -rf /'，'rm -fr'、'rm -r -f' 漏网，真正生效的拦截在 terminal handler 的 detectDangerousShellPayload（所以没有安全绕过，只是两份规则漂移）。needsApproval 命中后直接 ok:false，全链路无审批通道，文案误导模型等待或重试。生产无 profile 设置 requireApprovalFor。
- 文件：`src/agent/policies/SafetyPolicy.ts`, `src/agent/policies/PolicyEngine.ts`, `test/agent-surface-floor.test.ts`
- 修法：checkCommand 先复用 tools 层 detectDangerousShellPayload（agent→tools 合法）再叠加自定义黑名单；审批拒绝文案改为“工具被安全策略禁止（当前无人工审批通道）”并带 rule 码 safety-approval-unavailable，同步测试断言。删除或废弃 DANGEROUS_COMMANDS/SAFE_COMMANDS 两个公开静态属性依赖待决事项②；真正的审批端口需要宿主配合（③）。
- 对外影响：public-api；需要决定：是
- 待回答：DANGEROUS_COMMANDS/SAFE_COMMANDS 是否随公开面收窄（②）删除或标注废弃？

### I22（low）协调器输入与单元 id 不归一：懒构造产物不校验、id 重复被静默覆盖、id 推导两份靠下标对齐、child context 继承父 coordination 回调；懒构造路径无本仓测试

- 发现：U19-F1, U19-F6, U19-F7, U19-F10, U19-F11
- 根因：resolveLazyChildInput 原样返回工厂产物，类型违规的产物会让 createChildErrorResult 二次抛 TypeError，父 run 提前 reject 且兄弟 child 在 reject 后才写 checkpoint（生产 TS 宿主不可达，verify 记录判 low）。两个 partitioner 不检查 id 唯一，merger 用 Object.fromEntries 后写覆盖前写，ScopedModuleMiningAgentRun 缺 id 时以 moduleName 为 id，失败维度可能从宿主 failedDimensionIds 中消失。merger 从父 params 重新推导 id 而非读 childInput。child context 原样复制 coordination 回调，嵌套 fan-out 时孙级会写父级 checkpoint。本仓 test/ 没有 childInputFactories/abandonedDimensions 用例（宿主测试有三条）。
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `test/agent-surface-floor.test.ts`
- 修法：1) resolveLazyChildInput 校验 isRecord、profile、非空 message.content、context.source，不满足时 throw new Error(`childInputFactories[${dimId}] returned invalid AgentRunInput: ...`)；createChildErrorResult/AbortedResult 与 childId 一律用 planned 推导；runOneChild 外层兜底 fail('runOneChild', err) 保证不 reject。2) 两个 partitioner 检测重复 id 直接 throw。3) runChildren 把 childInputs 交给 merger（Merger 非公开类型），merger 读 params.dimId/moduleId 作为键。4) 两个 partitioner 的 child context 置 coordination: undefined 并加中文注释。5) 把宿主三条懒构造用例语义下沉到 agent-surface-floor 'coordination asynchronous admission'，再补 concurrency=1 时工厂与 runChild 交替的断言。可选把内置 partition/merge 移到 coordination/builtinFanOuts.ts。
- 对外影响：internal；需要决定：否

### I23（low）协调父结果 usage.durationMs 是各 child 耗时之和，并发下高估墙钟时间

- 发现：U19-F9
- 根因：defaultMerge 对 durationMs 与 tokens/iterations 一样求和；宿主 AiDimensionSessionRunner 在同一条日志里同时输出墙钟 durationMs 与 usage，两个数值互相矛盾。只用于日志。
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`
- 修法：run() 记录开始时间，父 usage.durationMs 改为墙钟耗时，累计值放入 phases.childDurationMsTotal；或至少在 defaultMerge 旁注明是 child 耗时之和。不改导出。
- 对外影响：visible；需要决定：是
- 待回答：宿主日志中的父 usage.durationMs 将从累计值变为墙钟值，是否认可？

### I28（low）PCV 证据细节：失败或被阻断的工具参数仍计入节点 sourceRefs；摘要类型守卫过弱导致质量门 TypeError；ledgerRefs.stats 只在循环开始时取一次且读取异常被静默吞掉

- 发现：U27-F4, U27-F5, U27-F6
- 根因：recordPcvToolResult 在读取 toolSucceeded 之前就并入 args/result 的引用，被 hook 阻断或读取失败的 code.read 路径进入 sourceRefs，宿主把全部读取失败的节点显示为 linked。isPcvNodeEvidenceSummary 只查 schemaVersion 与 nodeId，进程事件元数据形状也能通过，cloneEvidence 无保护地解引用数组字段。buildLedgerRefs 只在 createPcvNodeEvidence 调用一次，buildResult 返回循环开始时的 {totalRounds:0,...}；safeCall 用裸 catch {}。
- 文件：`src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/evidence-recording-phase-chain.test.ts`
- 修法：toolSucceeded===false（未传时退回 envelope.ok===false 或 result.error）时不并入 args/result 引用，需要审计时记一条诊断；note_finding 被拒 finding 的引用一并决定；isPcvNodeEvidenceSummary 改为结构守卫，不通过时走 createFallbackQualityGateEvidence 并写 invalid-source-pcv-evidence，cloneEvidence 缺 groundingEnforcement 时补 'off'；删除 ledgerRefs 中的 stats 快照（宿主不读）或在 buildResult 时重取；safeCall 改为 catch (err: unknown) 并写 observation-ledger-stats-unavailable。补对应单测。
- 对外影响：visible；需要决定：是
- 待回答：pcvNodeEvidence.sourceRefs 将不再包含失败调用的路径、ledgerRefs.stats 字段删除（宿主不读）。是否按可见纠错授权？

### I31（low）AgentEventBus 取消订阅后不清理空 topic，getStats().subscriptionTopics 持续虚高

- 发现：U20-F9
- 根因：取消函数只 splice、从不 delete 空数组，subscriptionTopics 取 Map.size；动态 topic 订阅/取消时 Map 只增不减，泄漏排查会得出错误结论。生产无 subscribe 调用方。
- 文件：`src/agent/runtime/AgentEventBus.ts`
- 修法：splice 后数组为空则 this.#subscriptions.delete(type)；补订阅后取消、统计归零的测试。
- 对外影响：internal；需要决定：否

### I32（low）运行级超时错误的稳定 code 无人读取，AgentService 用 /timeout/i 文案分类；失败快照采用不校验 owner

- 发现：U21-F1, U21-F5
- 根因：AgentExecutionTimeoutError 设置 code='AGENT_EXECUTION_TIMEOUT' 但不设 name，AgentService.inferErrorStatus 以 /timeout/、/abort/、/forbidden|blocked|denied/ 文案正则分类；provider 报错在 Runtime 内被吞（主场景不可达），但策略/工具抛出文案含 timeout 的普通 Error 时会被误判为 'timeout'。readRuntimeFailureSnapshot 在登记表查不到 owner 时回退采用 error.partialResult，AgentRuntime catch 对任意超时错误都采用其快照并原地改写，与“按 owner 隔离、不采信 Error 自带快照”的注释矛盾（嵌套 Runtime 或包装对象时可达）。
- 文件：`src/agent/runtime/AgentExecutionTimeoutError.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/service/AgentService.ts`, `test/agent-lifecycle.test.ts`
- 修法：inferErrorStatus 先判 err instanceof AgentExecutionTimeoutError（或 code），去掉 /timeout/i；abort 用 name==='AbortError'/code==='ABORT_ERR'；blocked 用策略拒绝的结构化标记（与 I03 的 code 一起）；构造器补 this.name。AgentRuntime 抛超时错误时用模块内 WeakMap 记录 error→owner，catch 仅 owner===this 才采用 partialResult；readRuntimeFailureSnapshot 删除不查 owner 的回退。补“文案含 timeout 的普通 Error 得到 error”与“外部 Runtime 超时错误不被采用”的用例。可考虑把文件改名为 RuntimeFailureSnapshot.ts（非公开）。
- 对外影响：visible；需要决定：是
- 待回答：文案含 timeout 的非超时失败将从 status='timeout' 变为 'error'（宿主可能不再把它当作可恢复生产者超时），是否认可？

### I33（low）ExitController 没有直接单元测试，文件头与配置注释描述已不存在的迁移期设计

- 发现：U24-F7, U24-F10
- 根因：test/ 中没有 ExitController 用例，token grace、会话屏蔽、策略超时分类与 SUMMARIZE 空响应 grace 均无覆盖（U24-F1/F2 都在零覆盖分支上）；L206 用双重断言读 tracker metrics 而 ExplorationTracker 已有公开 getter。文件头声称合并 13 条退出路径、@module core/ExitController、L52 写 min(stage, policy) 语义、优先级标注 P0/P2/P1/P3 与执行顺序不符。
- 文件：`src/agent/runtime/ExitController.ts`, `test/exit-controller.test.ts`
- 修法：新增 test/exit-controller.test.ts，用假 tracker/假 policies 覆盖：abort 先于 timeout、timeout 先于 tracker、token grace 只给一次、checkAfterLLM 在 SUMMARIZE 下 phaseRounds 0/1/2 的结果（会话屏蔽与策略超时分类留给 I03 修复时按新语义补，避免把错误行为写死）；L206 改为 this.#tracker.metrics.phaseRounds；改写文件头与 L52、按执行顺序重编优先级标注。
- 对外影响：none；需要决定：否

### I34（low）ExitController 的 checkAfterAiError/checkAfterTextResponse/checkToolChoiceViolation 公开但未接线，与 AgentRuntime 内联判定语义已分叉；needsSummary/nudge 无消费者

- 发现：U22-F7, U24-F6
- 根因：三个方法只有定义无调用，注释却称 'replaces #handleAiError'；checkToolChoiceViolation 条件为 (isGraceful||isTerminal)，与 Runtime 的 (isGracefulExit || (toolChoice==='none' && !allowToolCallsUnderForcedNone)) 不同且不考虑 provider 例外。按文档复用的新调用方会放行不该执行的工具调用；needsSummary 只在内部赋值、finalize 实际由抑制清单决定。
- 文件：`src/agent/runtime/ExitController.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 修法：二选一：(a) Runtime 改为调用这三个方法并传入 toolChoice 与 providerToolChoiceMode 例外，删除内联重复，逐分支对齐语义并补测试；(b) 删除三个方法与 needsSummary/nudge/'graceful_exit'（ExitController 公开导出类，属 public-api）。决定前至少修正注释说明这些方法未被 Runtime 使用。
- 对外影响：public-api；需要决定：是
- 待回答：退出判定以 ExitController 为单一入口（a）还是删除未接线方法（b，待决事项②）？

### I39（low）#safeTransition 注释与 AgentState.send 语义不符且静默丢弃转移；state 不随 execute 复位，空闲 abort() 会污染下一次结果

- 发现：U22-F5
- 根因：send 遇非法转移返回 false 而不抛错，catch 实际吞掉的是观察者/action 异常，二者都无日志；state 只在构造时创建，空闲时调用 abort() 会转移到 aborted 并发布 AGENT_ABORTED，同一实例下次成功执行的 start/finish 都被静默丢弃、result.state.phase 报 aborted。AgentService 每次新建 runtime，生产主路径未触发。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/agent-lifecycle.test.ts`
- 修法：#safeTransition 读取 send 返回值，false 时 logger.debug 记 event 与当前 phase，catch (err: unknown) 用 logger.warn 记观察者异常并保持不中断；修正注释；#executeRun 开头复位 state；abort() 在无活动执行时只记日志，不转移、不发布。
- 对外影响：internal；需要决定：否

### I40（low）AgentState 是只写遥测且终态无保护：通配 abort/error 可改写 completed，toJSON 返回内部引用；guard/action/fromJSON 等在生产无调用方

- 发现：U23-F06, U23-F07
- 根因：DEFAULT_TRANSITIONS 的 '*' abort/error 在终态仍可匹配，正常结束后再 abort() 会把 phase 改为 aborted 并向已返回的 result.state.history（同一数组引用）追加记录。AgentService 构造的 AgentRunResult 不含 state，宿主不引用 AgentState/AgentPhase；每轮 step_done 把含 toolCalls 的 stepResult 合并进 data 并复制进 history，无读取方却扩大了冻结公开面。
- 文件：`src/agent/runtime/AgentState.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 修法：本地可做：toJSON 返回 data/history 浅拷贝、fromJSON 复制 history。依赖待决事项②：收窄则从 agent/runtime 子路径移除 AgentState/AgentPhase，在 AgentRuntime 内以最小 phase 字段替代或删除；保留则加终态保护（拒绝 abort/error 并记诊断）、文件头注明仅诊断用途、停止把 stepResult.toolCalls 合并进 data 或默认 keepHistory=false。
- 对外影响：public-api；需要决定：是
- 待回答：AgentState/AgentPhase 是否随公开面收窄（②）移除？

### I42（low）运行时公开契约清单与实际漂移：D25 宣称普通输出附带 failureTaxonomy 而生产从不附带、host-adapter fixture 与所挂 taxonomy 自相矛盾、featureFlags sourceRefs 指错且漏项、tool-v2 summary 过时；自检只比对常量

- 发现：U21-F2, U21-F7, U23-F08, U23-F10
- 根因：所有 projectToolResultOrdinaryOutput 生产调用都不传 failureTaxonomy，ToolResultEnvelope 本身也无该字段；validateAgentInterfaceContract 只校验清单内部一致性，偏离不会被发现。host-adapter fixture 挂 capability-mismatch（Core 中 agentBranch='failure'、status='blocked'），自身 toolStatus=null，自检不比对 branch/toolStatus。featureFlags 的 sourceRefs 指向 AiFactory/DeepSeekProvider 等非读取点，遗漏 ALEMBIC_AGENT_ENABLE_L4_COMPACTION、ALEMBIC_AI_PROXY 等；tool-v2 条目 summary 仍写 'Tool V2 router'。
- 文件：`src/agent/runtime/AgentInterfaceContract.ts`, `src/agent/runtime/AgentRuntimeBoundary.ts`, `src/agent/runtime/AgentRuntimeResponsibility.ts`, `test/contract-surface.test.ts`
- 修法：不改导出名的部分：在 D25 policy/fixtures/validate 旁用中文注释写明“静态契约 fixture，运行时仅在调用方显式传入时附带”；修正 featureFlags sourceRefs、补遗漏开关、改写 tool-v2 summary（保留冻结 area id），并在 contract-surface 增加“sourceRefs 文件存在且包含该名称”与 process.env.ALEMBIC_* 读取集合为清单子集的校验。改变常量取值的部分依赖待决事项②⑤：validateBranchFixtures 增加 agentBranch===branch 与 toolStatus 投影一致检查并修正 host-adapter fixture；或真正接线 failureTaxonomy（模型可见输出新增字段）；或把清单移出 runtime 公开面。注意宿主 GenerateProjection.test.ts 回放 fixture。
- 对外影响：public-api；需要决定：是
- 待回答：契约清单是保留在 runtime 公开面并修正常量（②），还是移到测试/契约 fixture 位置？failureTaxonomy 是否真正接线到普通输出（⑤ 契约归属）？

### I43（low）运行级 QualityGatePolicy 与管线 #evaluateGate 两份阈值门已漂移：对 produce 回复做分析质量检查、取消后仍报质量不足、文件引用正则把 e.g./Node.js/v1.2 计为引用；applyToConfig 链与 toGateConfig 无生产调用方

- 发现：U20-F3, U20-F4, U20-F10
- 根因：insight 预设的运行级 QualityGatePolicy 评估最后主阶段 produce 的提交汇报而非分析正文，AgentRuntime 在 cancelled 时先改写 reply 再无条件 validateAfter，产生误导性的 quality_warning；两份正则与持久化豁免规则不同，同文本得出不同结论。applyToConfig 链（Policy/BudgetPolicy/SafetyPolicy/PolicyEngine）无调用方，SafetyPolicy.applyToConfig 还把自身实例塞进 config，序列化后安全约束静默丢失。
- 文件：`src/agent/policies/QualityGatePolicy.ts`, `src/agent/policies/SafetyPolicy.ts`, `src/agent/policies/PolicyEngine.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/profiles/presets/insightPreset.ts`
- 修法：可先做：AgentRuntime 在 cancelled/timedOut 时跳过 validateAfter 或改记“因取消跳过质量校验”诊断，补取消运行不产生 quality_warning 的测试。依赖待决事项④：运行级质量策略改评估 analyze 回复还是从 insight 预设移除；抽共享 countFileRefs（要求路径分隔符或已知扩展名、排除版本号与缩写）供两处共用（会改变判定）。依赖②：删除 applyToConfig 链与 toGateConfig，或改为写入可序列化选项快照。
- 对外影响：visible；需要决定：是
- 待回答：运行级质量告警是改评估 analyze 回复还是从 insight 预设移除（④）？applyToConfig 链与 toGateConfig 是否随②删除？

### I44（low）工具管道短路结果语义：blocked 只在 metadata 不进回执，Runtime 与管道观察者成功判定分叉；engine 把任何非 blocked 短路记为缓存命中

- 发现：U29-F1, U29-F9
- 根因：before 门返回 {blocked:true, result:{retained:'x'}} 时 createToolReceipt 不带 blocked，observations 以 `!meta.blocked && ok` 判失败，AgentRuntime 以 readToolObservation(toolEntry).ok 判成功，PCV/证据计数/下游 hasPersistedCandidate 视为成功；result 为 undefined 时 limitToolResult 抛 TypeError。内置门都返回带 error 的结果，所以生产不可达。engine 对非 blocked 的 before 结果一律置 cacheHit=true，runtime-efficiency.test.ts:345 固化了这一语义。
- 文件：`src/agent/runtime/toolPipeline/engine.ts`, `src/agent/runtime/toolReceipt.ts`, `test/runtime-efficiency.test.ts`
- 修法：engine.runBeforeMiddlewares 的 blocked 分支归一结果：result 为 undefined 或 readToolObservation({...call,result}).ok 为真时包装为 {error: diagnosticReason(result), status:'blocked', data: result}，让三处成功判定只读 payload；同步 runtime-efficiency.test.ts:212 的身份断言。删除 engine 中的 metadata.cacheHit=true，由短路中间件自行声明（duplicate guard 已设置），更新 :345 断言并在 BeforeVerdict 注释写明非 blocked result 只表示跳过执行器（ToolExecutionPipeline 公开语义变化）。
- 对外影响：public-api；需要决定：是
- 待回答：ToolExecutionPipeline 自定义中间件的非 blocked 短路不再隐式记为缓存命中，是否随公开面决定（②）一起接受？

### I45（low）工具管道死链与公开面不完整：observationRecord 在生产是空操作、progressEmitter/eventBusPublisher 与 Runtime 发射逻辑漂移、runtime 子路径只导出部分默认中间件、runtimeBridge 投影四个无人读取字段、recordToolCallEnvelope 无调用方

- 发现：U29-F4, U29-F5, U28-F11, U30-F9, U24-F5
- 根因：宿主正常执行总带信封，observationRecord 传 cacheHit=true 不写缓存，无信封路径都带 error 被 SessionStore 拒收；progressEmitter 用 `envelope.text || result.error` 而 Runtime 只在 !envelope.ok 时取信封文本，事件缺 processEvent；runtime/index 公开 11 个中间件却缺 toolArgumentBoundsGate/producerSubmitOnlyGate/evidenceCapture/runtimeSafetyGate 与 ToolMiddleware 类型，无法组出同等安全的管道；runtimeBridge 每次调用 O(n) 映射全部历史填 sessionToolCalls，cache/policyValidator/currentRound 也无读取者；自 33ed20d 删除 LightweightRouter 后 recordToolCallEnvelope 与 AgentDiagnostics.toolCalls 是空通道。
- 文件：`src/agent/runtime/ToolExecutionPipeline.ts`, `src/agent/runtime/toolPipeline/observations.ts`, `src/agent/runtime/toolPipeline/runtimeBridge.ts`, `src/agent/runtime/index.ts`, `src/agent/runtime/DiagnosticsCollector.ts`, `src/tools/kernel/context.ts`, `src/tools/kernel/handler.ts`, `src/agent/runtime/HookSystem.ts`, `config/agent-public-api-signatures.json`
- 修法：不依赖决定：从 createToolPipeline 默认装配移除 observationRecord 并同步 ToolExecutionPipeline.ts:59 与 HookSystem.ts:305 的顺序注释；runtimeBridge 删除 policyValidator、sessionToolCalls（含 projectSessionToolCalls）、currentRound 投影与 handler.ts 的 _sessionToolCalls/_currentRound 映射；cache 字段加注释说明当前无消费者。依赖②/①：observationRecord 公开导出与 MemoryCoordinator.recordObservation/SessionStore 工具缓存去留；progressEmitter/eventBusPublisher 删除或改为与 Runtime 同源错误选择并引用 AgentEvents 常量；runtime 子路径只公开 createToolPipeline 或补齐全部默认中间件；recordToolCallEnvelope、ToolDiagnosticsRecorder 端口与 AgentDiagnostics.toolCalls 接线或删除。
- 对外影响：public-api；需要决定：是
- 待回答：工具管道相关公开导出（observationRecord、progressEmitter、eventBusPublisher、单个中间件、recordToolCallEnvelope/toolCalls）按②收窄到只保留 createToolPipeline 与类型，还是补齐？SessionStore 工具缓存去留是否并入①？

### I46（low）开发者过程事件投影：sanitizeDeveloperData 把共享引用误标为 [Circular]；evidence-grounding 等 nudge 缺标题/摘要分支；action 级白名单拒绝与完整度分支缺测试

- 发现：U29-F6, U29-F7, U29-F10
- 根因：seen 集合只增不删，是“已访问”而非“祖先栈”语义，{a:x, b:x} 的第二处被替换为 '[Circular]'，Dashboard 与 PcvObservabilityLinkage 读到失真元数据。semanticKind='evidence-grounding-nudge' 落到“Agent 反思 Nudge”，planning/convergence 摘要回退英文通用句。test/ 中没有 action 级拒绝、'(missing)'、tool_call_only、'[Circular]' 的断言。
- 文件：`src/agent/runtime/processEvents.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `test/runtime-efficiency.test.ts`
- 修法：sanitizeDeveloperData 改为祖先栈语义（处理完子节点后 seen.delete(value)）；为 evidence-grounding-nudge 增加中文标题与摘要，为 planning（区分 replan）/convergence 补摘要分支；补测试：allowedToolActions={code:['read']} 时 code.write 被拒、schema 要求 action 缺失被拒、memory.note_finding 授权时直呼放行、projectLlmOutput 的 tool_call_only/empty、token 指标白名单与 DAG/真循环。
- 对外影响：visible；需要决定：是
- 待回答：Dashboard 时间线标题文案与过程事件元数据内容会变化（纯纠错），是否按可见纠错授权？

### I47（low）多处降级/异常路径静默：safeCall 与裸 catch 吞掉异常无诊断，L4 异常路径与正常失败路径 hardStop 口径不一，runtimeBridge 装配失败被误标为宿主执行失败

- 发现：U25-F6, U28-F8, U29-F8, U23-F05, U30-F10
- 根因：LLMInputAssembly 的 safeCall/safeJson、ProviderToolChoicePolicy 的 safeCall（异常时按零证据判首轮适格）、duplicateCache.cloneCacheValue（克隆失败共享引用、随后 evidenceCapture 就地改写污染缓存）、accessGates 与 processEvents 的退化路径都用无绑定或丢弃 err 的 catch；BudgetController L4 catch 为 `catch (err)` 且缺少“连续失败≥2 且≥1.0”的 hardStop 条件、返回 level 0 不计入压缩，L4 结果与用量不进诊断；runtimeBridge 把 policies.get/SafetyPolicy 装配与 toolRouter.execute 放在同一个 try，诊断只写“Host execution failed”不带原文。均违反 catch (err: unknown) 与“降级须可定位”的仓库规则。
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `src/agent/runtime/ProviderToolChoicePolicy.ts`, `src/agent/runtime/toolPipeline/duplicateCache.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `src/agent/runtime/processEvents.ts`, `src/agent/runtime/BudgetController.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/toolPipeline/runtimeBridge.ts`
- 修法：统一为 catch (err: unknown) + 类型守卫：safeCall/safeJson 增加 source 参数并经 ctx.diagnostics 发 llm_input_context_probe_failed；ProviderToolChoicePolicy 异常时判不适格并 warn（modelRef、trackerPhase）；cloneCacheValue 克隆失败不入缓存并记 TOOL_CACHE_CLONE_FAILED；stringifyDeveloperData 退化时注明原因；BudgetController 抽 #isL4HardStop 两路共用、catch 分支返回 level 4 并 #trackCompaction，AgentRuntime L4 分支在 removed>0 时 recordCompaction、有 usage 时 recordTokenUsage；runtimeBridge 把请求装配放进独立 try 发 TOOL_REQUEST_ASSEMBLY_FAILED，两个分支 warn 都附截断后的错误原文。返回值形状不变。
- 对外影响：internal；需要决定：否

### I48（low）非公开死代码与重复类型：Capability 空钩子每轮复制整份历史、strategies 默认导出对象、PipelineRuntime.logger、GroundingEnforcement 四处重写、RuntimeConfig jobId 回退不稳定且 hookSystem 经强转读取

- 发现：U22-F8, U32-F4, U32-F5, U23-F11, U23-F09
- 根因：Capability.onBeforeStep/onAfterStep 无任何覆盖，#shouldExit 每轮为每个能力调用 ctx.messages.toMessages() 只为传给空函数且未用 observeSafely 隔离；strategies/index.ts 的默认导出对象无默认导入、不含 PipelineStrategy；PipelineRuntime.logger 无读取者（日志统一走 Core logger）；'off'|'guard' 在 AgentRunContracts/LoopContext/PcvNodeEvidenceRecorder 中重写而已有 GroundingEnforcement；jobId 回退为 run-${Date.now()}，同毫秒并发会落到同一证据台账目录，hookSystem 以未声明字段强转读取。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/strategies/index.ts`, `src/agent/strategies/pipeline/contracts.ts`, `src/agent/runtime/AgentRuntimeTypes.ts`, `src/agent/service/AgentRunContracts.ts`, `src/agent/runtime/LoopContext.ts`, `src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/conversation-capability.test.ts`
- 修法：删除 AgentRuntime 两处 Capability 钩子调用（保留基类空方法，不动 tools 公开面；或改为仅在能力覆盖时惰性构造并 observeSafely）；删除 strategies barrel 默认导出与 PipelineRuntime.logger；统一 import type { GroundingEnforcement }；jobId 回退改为 run-${this.id}，RuntimeConfig 显式声明可选 hookSystem?: HookSystem 并删除强转（若无注入需求则删除读取）。运行 tsc --noEmit、lint:layer-contract 与签名检查确认运行时绑定不变。
- 对外影响：internal；需要决定：否

### I49（low）公开面上的死参数、死成员与无记录的兼容分支：LLMResultType 只用 CONTINUE、produceForcedSummary 两个兼容输入与默认导出、allowDistinctActiveContext、MessageAdapter 四个无调用成员、伪抽象基类、旧 duck-typed 窗口读视图兼容分支

- 发现：U25-F8, U28-F9, U28-F10, U26-F4, U26-F6, U26-F7
- 根因：这些成员经 @alembic/agent/runtime 公开但 src 与宿主无使用：LLMResultType 自称“类型安全控制流”而 type 是 string、L29 JSDoc 残缺；AgentRuntime 仍向 produceForcedSummary 传 contextWindow/tokenUsage；trace 恒为 activeContext；formatToolResult/getToolResultQuota/compactIfNeeded/contextWindow getter 是遗留副本；MessageAdapter 基类是普通 class 加 throw，漏实现只能在运行时发现，resetToPromptOnly 注释与有 history 时的行为不符；#legacyReadView 分支只有测试 Proxy 能进入且未记录消费者、移除条件与清理触发点。
- 文件：`src/agent/runtime/LLMResultType.ts`, `src/agent/runtime/forcedSummary.ts`, `src/agent/runtime/SystemRunContext.ts`, `src/agent/runtime/MessageAdapter.ts`, `src/agent/runtime/AgentRuntime.ts`, `test/tool-resource-scope.test.ts`, `config/agent-public-api-signatures.json`
- 修法：不依赖决定：AgentRuntime 停止传 contextWindow/tokenUsage；改写 LLMResultType L4 注释与 L29 JSDoc；MessageAdapter 修正 @returns/@module 与 resetToPromptOnly 注释、四个成员标注“兼容保留、运行时不使用”；兼容分支旁写明消费者、原因、移除条件与清理触发点；两个兼容字段与 allowDistinctActiveContext 标 @deprecated。依赖②：删除 LLMResultType 非 CONTINUE 成员并收紧类型、删除兼容字段与默认导出、删除 allowDistinctActiveContext、删除 MessageAdapter 四个成员并改为 abstract class。依赖③：删除 #legacyReadView 分支与对应 Proxy 用例，构造参数收紧为必须带 readViewRevision。
- 对外影响：public-api；需要决定：是
- 待回答：这些公开成员是否随②收窄删除？旧 duck-typed 窗口兼容分支是否随③删除？

### I50（low）注释漂移与测试残留：预算预检“触发 SUMMARIZE”、LoopContext 只读/本轮说法、PipelineStrategy 模块头三态与回退索引、严格链回执“校验连续性”的描述，以及测试中已删除的 skipOnDegrade

- 发现：U22-F9, U25-F9, U31-F12, U31-F10, U31-F13
- 根因：BudgetController 预检只返回 normal|compress，AgentRuntime 只用 compaction；LoopContext 标为 core/LoopContext、“配置(只读)”分组含构造后挂接与被 ??= 改写的字段，toolCalls/tokenUsage 是 loop 累计；PipelineStrategy 头注释写“从 strategies.js 提取”“三态 pass/retry/degrade”，#processGate @returns 写“回退索引 (i-1)”；implicit-keys.json 称 _strictAnalysisLoopReceipt 由 PipelineStrategy 校验连续性，实际只追加（单条一致性由 validateStrictAnalysisEpochTransitionV1 保证）；pipeline-outcome-abandoned.test.ts 仍传 18dba34 已删除的 skipOnDegrade。
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/LoopContext.ts`, `src/agent/strategies/PipelineStrategy.ts`, `config/implicit-keys.json`, `test/pipeline-outcome-abandoned.test.ts`
- 修法：只改注释与测试残留：#prepareIteration 注释改为“会话预算预检只触发额外压缩与 L4 挂起，终止由 ExitController 与 policy 负责”；LoopContext 改模块路径并拆分分组注释、“本轮”改为“本次 loop 累计”（不加 readonly，避免改变公开 d.ts）；PipelineStrategy 头注释按当前实现列动作表、终态与非终态、skipOnFail、严格链 fail-closed、修复微阶段与 _pipelineOutcome，@returns 改为“'break' | 'continue' | 目标阶段索引-1”（若 I04/I05 修复改变门语义，在其后统一改）；implicit-keys.json 的 purpose 改为实际语义；删除测试中的 skipOnDegrade 属性。PipelineStrategy 回归用例随 I04/I05/I36 等修复提交时添加。
- 对外影响：none；需要决定：否

### I51（low）toolOutcomes 的旧进化工具名映射无生产者，status 兼容回退会把 knowledge.manage evolve 的 evolution_skipped 误判为 verified

- 发现：U32-F3
- 根因：LEGACY_EVOLUTION_TOOLS 三个工具名在 registry、宿主、Core 中都无生产者；status 回退对 knowledge.manage 回执同样生效，缺 outcome 时 'evolution_skipped' 被映射为 'verified'，collectEvolutionDecisions 记为“仍有效”，与 L103 注释意图相反。当前生产 handler 总带 outcome，不触发；evolutionGateEvaluator/projectEvolutionAuditResult 接受外部 toolCalls。
- 文件：`src/agent/utils/toolOutcomes.ts`, `src/agent/prompts/insightEvolver.ts`, `test/agent-surface-floor.test.ts`
- 修法：依赖待决事项③②：删除路线——移除 LEGACY_EVOLUTION_TOOLS 与 status 回退，只认 Core outcome，同步 surface-floor legacy 用例与 insightEvolver.ts 注释；保留路线——status 回退仅对旧工具名生效，knowledge.manage 缺 outcome 时返回 null 并记诊断，补 evolve+evolution_skipped 回归用例。
- 对外影响：public-api；需要决定：是
- 待回答：旧进化工具名兼容是否随③删除？

## 严重度说明

- U22-F1 原报 high，三视角投票为 medium/high/medium，按多数取 medium（并入 I06）。
- U31-F03 三视角为 high/high/medium，取 high（I05）；U31-F01 三视角均为 high（I04）；U23-F01 三视角均为 high（I01）。
- U21-F1、U21-F2、U24-F7（test-gap）、U29-F1、U30-F1、U19-F6、U26-F1、U26-F2、U27-F3、U27-F4 均按核实结论下调为 low。
- U19-F1、U25-F2 输入清单标为 unverified，按 verify/ 下的 combined 核实记录纳入（low / medium）。

## 已驳回的发现（不进入问题清单）

- U19-F8：partialResult 的 phases.childResults 已按下标携带全部原始 child 结果，无读取方；在错误路径调用业务 merger 反而可能用 merger 自身异常覆盖原始协调错误。
- U21-F3：Core validateCoreFailureTaxonomy 对 CORE_FIELD_FAILURE_KINDS 每个 kind 缺条目都报错，Core 测试断言 kinds 完全相等，所以“Core 删掉非必需 kind 后自检仍通过”不成立；模块求值时 fail-fast 是合理的契约不变量保护。
- U22-F4：runtime 级 additionalTools 与阶段 additionalToolsOverride 叠加是上一轮台账 mustPreserve 记录的有意语义。
- U25-F3：探针构造了生产不可达的状态（带 reasoningContent 却无 continuation）；真实链路上 reasoning 必然产生 content-replay-v1 continuation 并在测量中计入。
- U27-F7：produce 不是宿主 canonical PCV 节点，回退为 agent:produce:<scope> 是注释写明的有意设计，'agent:' 前缀已可区分。
- U29-F3：重复调用缓存在生产中被两道独立闸门关闭（快照通道无写入方、目录中没有 graph/terminal 只读 manifest），作为待决事项①的输入记录。
- U31-F02：进化门前缀分支在当前宿主不可达（重扫入口总会 prescreen），且“耗尽默认停止、skipOnFail=false 才继续”是台账记录并有测试钉住的通用语义；耗尽无诊断的部分已在 I35 处理。

## 修复包顺序

顺序原则：先做无行为变化的注释/死代码/诊断叶子（P01–P05，含 Redaction 这一被台账与过程事件共同调用的叶子）；再定预算与退出契约（P06–P10，会话压力 → 口径 → 结构化策略 code → ExitController 收敛）；随后是被循环调用的输入装配（P11–P15）与阶段动作/工具管道（P16–P21）；再修 AgentRuntime 循环本身（P22–P24）与收尾（P25–P26，cleanFinalAnswer 先于 forcedSummary）；然后是 PCV（P27–P28，诊断上限先于接线）；再是调用 Runtime 的 PipelineStrategy（P29–P33，预算 → 提示 → 产物 → 诊断 → 超时语义）；最后是最外层的协调器（P34–P38）与挂在待决事项上的公开面包（P39–P49）。

| 序 | 包 | 问题 | 影响 | 需决定 |
|---|---|---|---|---|
| 1 | P01 注释纠偏与 ExitController 基线测试（无行为变化） | I50, I33 | none | 否 |
| 2 | P02 非公开死代码与重复类型清理 | I48 | internal | 否 |
| 3 | P03 降级/异常路径补可定位诊断 | I47 | internal | 否 |
| 4 | P04 Redaction 收紧误伤并补全凭据形态 | I26 | visible | 是 |
| 5 | P05 诊断聚合器与事件总线叶子修复 | I29, I31 | internal | 否 |
| 6 | P06 sessionPressure 生命周期修复（high） | I01 | visible | 是 |
| 7 | P07 统一阶段会话预算口径 | I02 | visible | 是 |
| 8 | P08 策略决策结构化 code 与会话/超时限额单一执行者 | I03 | visible | 是 |
| 9 | P09 ExitController 与 Runtime 退出判定收敛 | I34 | public-api | 是 |
| 10 | P10 grounding guard 连续阻断上限 | I38 | internal | 否 |
| 11 | P11 LLM 输入章节预算：权威事实优先、行边界截断、去重顺序与诊断口径 | I09 | internal | 否 |
| 12 | P12 analyze ref 可见性与 PCV 台账新增可见字段 | I10 | visible | 是 |
| 13 | P13 工具可见性与 Gateway 对齐 | I13 | internal | 否 |
| 14 | P14 输入长度上限按模型上下文窗口 | I14 | visible | 是 |
| 15 | P15 SimpleArrayAdapter 与 ContextWindow 语义对齐 | I16 | internal | 否 |
| 16 | P16 record-only 阶段判定单源（record_repair 末轮与 RECORD 执行门） | I06 | visible | 是 |
| 17 | P17 阶段门与 handler/白名单对齐并补门测试 | I07 | internal | 否 |
| 18 | P18 SafetyPolicy fileScope 覆盖 directory 并删除假形状分支 | I17 | visible | 是 |
| 19 | P19 工具管道短路结果语义归一 | I44 | public-api | 是 |
| 20 | P20 开发者过程事件投影修正与补测 | I46 | visible | 是 |
| 21 | P21 submitted* Set 所有权：只有 submitDedup 在确认创建后登记 | I25 | cross-repo | 是 |
| 22 | P22 #callLLM 收窄 try：本地装配缺陷与 provider 错误分开归类 | I08 | visible | 是 |
| 23 | P23 懒加载 schema 退出 runtime | I15 | internal | 否 |
| 24 | P24 AgentRuntime 状态转移可观测与复位 | I39 | internal | 否 |
| 25 | P25 cleanFinalAnswer 只清除真实注入的 nudge 回显 | I12 | visible | 是 |
| 26 | P26 强制摘要显式 summaryMode、兜底统一与回执边界标注 | I11 | visible | 是 |
| 27 | P27 PCV 证据细节修正 | I28 | visible | 是 |
| 28 | P28 PCV 来源身份：诊断上限先行，接线按决定③ | I27 | cross-repo | 是 |
| 29 | P29 produce 提交上限：rescan 硬上限与重试预算不放大（high） | I04 | visible | 是 |
| 30 | P30 fast retry 复用阶段提示 | I36 | internal | 否 |
| 31 | P31 Producer 分析产物按门名交接 | I37 | internal | 否 |
| 32 | P32 门耗尽、未知动作与评估异常的诊断 | I35 | internal | 否 |
| 33 | P33 超时阶段救回语义统一（high） | I05 | cross-repo | 是 |
| 34 | P34 协调器可观测性 | I21 | internal | 否 |
| 35 | P35 协调器输入归一、单元 id 单源与懒构造测试 | I22 | internal | 否 |
| 36 | P36 协调器取消检查竞速与错误归类统一 | I19 | visible | 是 |
| 37 | P37 abortPolicy 实现或收窄 | I20 | public-api | 是 |
| 38 | P38 协调父结果 durationMs 改墙钟 | I23 | visible | 是 |
| 39 | P39 FanOutStrategy 去留与语义修正（依赖②） | I24 | public-api | 是 |
| 40 | P40 超时与错误分类结构化、失败快照按 owner 采用 | I32 | visible | 是 |
| 41 | P41 Hook 与事件契约（依赖②） | I30 | public-api | 是 |
| 42 | P42 AgentMessage transport 面与 replyFn（依赖②） | I41 | public-api | 是 |
| 43 | P43 运行时公开契约清单修正（依赖②⑤） | I42 | public-api | 是 |
| 44 | P44 运行级质量告警与阈值门收敛（依赖④②） | I43 | visible | 是 |
| 45 | P45 SafetyPolicy 命令规则复用与审批文案（依赖②） | I18 | public-api | 是 |
| 46 | P46 AgentState 公开语义（依赖②） | I40 | public-api | 是 |
| 47 | P47 工具管道死链与公开导出（依赖②①） | I45 | public-api | 是 |
| 48 | P48 公开面死参数与兼容分支（依赖②③） | I49 | public-api | 是 |
| 49 | P49 toolOutcomes 旧进化兼容（依赖③②） | I51 | public-api | 是 |

### P01 注释纠偏与 ExitController 基线测试（无行为变化）

- 问题：I50, I33
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/LoopContext.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/ExitController.ts`, `config/implicit-keys.json`, `test/pipeline-outcome-abandoned.test.ts`, `test/exit-controller.test.ts`
- 做法：按 I50/I33 修正注释与 implicit-keys 描述、删除测试中的 skipOnDegrade；新增 ExitController 直接单测，只覆盖语义无争议的分支；L206 改读公开 metrics getter。PipelineStrategy 头注释若与后续 P29/P33 冲突，在那些包里再统一。
- 测试（先 RED）与同步调整：新增 test/exit-controller.test.ts（abort 先于 timeout、timeout 先于 tracker、token grace 只给一次、SUMMARIZE 空响应 phaseRounds 0/1/2），这些用例在当前代码上应直接通过（作为基线）；不要为会话屏蔽与策略超时分类写断言，留给 P08。跑 npx tsc -p tsconfig.json --noEmit 与 lint:implicit-keys。
- 风险：极低。
- 对外影响：none；需要决定：否

### P02 非公开死代码与重复类型清理

- 问题：I48
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/strategies/index.ts`, `src/agent/strategies/pipeline/contracts.ts`, `src/agent/runtime/AgentRuntimeTypes.ts`, `src/agent/service/AgentRunContracts.ts`, `src/agent/runtime/LoopContext.ts`, `src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/conversation-capability.test.ts`
- 做法：删除 Capability 空钩子的两处调用、strategies 默认导出、PipelineRuntime.logger；统一 GroundingEnforcement；jobId 回退改 run-${this.id}；RuntimeConfig 显式声明可选 hookSystem 并去掉强转。
- 测试（先 RED）与同步调整：RED：给 AgentRuntime 加一条“两个并发 runtime 的证据台账回退目录不同”的测试（当前同毫秒时可能相同，可用 vi.useFakeTimers 固定 Date.now 让它稳定失败）。同步：conversation-capability.test.ts 若意在守护 runtime 调用 onAfterStep，需调整。跑 tsc、lint:layer-contract 与公开签名检查，确认 451 个运行时绑定不变（RuntimeConfig 新增可选字段只改类型）。
- 风险：低；RuntimeConfig 新增可选字段改变 d.ts 但属兼容扩展。
- 对外影响：internal；需要决定：否

### P03 降级/异常路径补可定位诊断

- 问题：I47
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `src/agent/runtime/ProviderToolChoicePolicy.ts`, `src/agent/runtime/toolPipeline/duplicateCache.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `src/agent/runtime/processEvents.ts`, `src/agent/runtime/BudgetController.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/toolPipeline/runtimeBridge.ts`
- 做法：按 I47 统一 catch (err: unknown) 与诊断码；ProviderToolChoicePolicy 异常时改判不适格；cloneCacheValue 克隆失败不入缓存；BudgetController L4 两路共用 hardStop 判定并计入压缩；runtimeBridge 装配与执行分开归类。
- 测试（先 RED）与同步调整：RED：tracker.getMetrics 抛错时 evidenceContext 装配产生 llm_input_context_probe_failed 诊断；getMetrics 抛错时 V4 首轮判不适格；compactL4 抛异常两次且压力在 1.0–1.3 时 hardStop 与返回 failed 时一致；allowedToolActions 值非数组时 runtimeBridge 产生 TOOL_REQUEST_ASSEMBLY_FAILED 且 message 含原文。同步：BudgetController.test 中对 L4 异常路径返回 level 0 的断言（如有）。
- 风险：低；ProviderToolChoicePolicy 异常路径更保守（只在 tracker 抛错时生效）。
- 对外影响：internal；需要决定：否

### P04 Redaction 收紧误伤并补全凭据形态

- 问题：I26
- 文件：`src/agent/utils/Redaction.ts`, `test/Redaction.test.ts`
- 做法：按 I26 两项一起改；提交说明写明台账哈希兼容影响，或先给台账条目记录 redactor 版本（若选后者需同步 EvidenceLedgerStore 所在单元）。
- 测试（先 RED）与同步调整：RED：`if (token === null) return;`、`secret == other`、`password: string;`、`token == "x"` 原样保留；AWS_SECRET_ACCESS_KEY=...、SECRET_KEY=...、secretKey: '...'、PEM 私钥块（换行数不变）、https://user:pass@host、{"password":["a"]} 被脱敏。保留全部现有用例（含短值 password=p）。
- 风险：中：正则改动可能漏掉某种现有凭据写法，靠保留全部现有用例兜住；在途 job 旧台账条目可能被判 stale。
- 对外影响：visible；需要决定：是
- 待回答：是否接受升级时在途 job 的部分旧台账条目被判 stale，还是先为台账条目记录 redactor 版本？

### P05 诊断聚合器与事件总线叶子修复

- 问题：I29, I31
- 文件：`src/agent/runtime/DiagnosticsCollector.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/AgentEventBus.ts`, `test/agent-lifecycle.test.ts`
- 做法：DiagnosticsCollector.merge 逐字段 Array.isArray 与元素形状守卫并写 diagnostics_invalid_entry；抽 isDegradeGateAction 供 DiagnosticsCollector 与 PipelineStrategy 共用；AgentEventBus 取消订阅后清理空 topic。
- 测试（先 RED）与同步调整：RED：from({warnings:{}})、{blockedTools:[null]}、{stageToolsets:[{stage:'x'}]} 不抛错且产生 diagnostics_invalid_entry；{warnings:['oops']} 不产生逐字符 warning；{timedOutStages:'abc'} 被跳过；recordGateFailure(stage,'degraded_budget_exhausted') 置 degraded=true；订阅后取消 subscriptionTopics 归零。
- 风险：低；合法输入行为不变。
- 对外影响：internal；需要决定：否

### P06 sessionPressure 生命周期修复（high）

- 问题：I01
- 文件：`src/agent/runtime/BudgetController.ts`, `src/agent/context/ContextWindow.ts`, `test/BudgetController.test.ts`
- 做法：ContextWindow.resetForNewStage 清零 #sessionPressure 并在日志中写出原值；BudgetController 无会话预算分支先 setSessionPressure(0) 并记 info 日志。ContextWindow 属 agent/context 单元，两处同一提交。
- 测试（先 RED）与同步调整：RED：有预算阶段把压力推到 0.95 → resetForNewStage → 无预算阶段，断言 getToolResultQuota 恢复默认档、compactIfNeeded 在 messages>4 且实际使用率低时不触发 L1；同一窗口被无预算 reactLoop 直接复用（不调用 reset）时压力也被清零。同步：检查 ContextWindow 相关测试中对 RESET_STAGE 日志文本的断言。
- 风险：低；有预算阶段首轮预检会重新写入压力。宿主可见：produce 工具结果配额恢复正常。
- 对外影响：visible；需要决定：是
- 待回答：可见纠错（produce 工具配额恢复），是否批量授权？

### P07 统一阶段会话预算口径

- 问题：I02
- 文件：`src/agent/runtime/BudgetController.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/AgentRuntime.ts`, `test/BudgetController.test.ts`
- 做法：按用户选择实施方案 A（BudgetController 以构造时 baselineInput 计算阶段内消耗）或方案 B（删除/改写微阶段会话预算）；同时核对 PipelineStrategy 重试判定与 ExitController 的屏蔽条件使用同一口径。依赖 P06（压力清零）先落地。
- 测试（先 RED）与同步调整：RED：cumulativeUsage.input=300000、阶段 maxSessionInputTokens=12000 时，record_repair 首轮 ratio 应接近 est/12000 而非 25（方案 A），或微阶段不再声明会话预算（方案 B）；工具配额不处于最低档。同步：BudgetController.test 中依赖运行级累计比值的断言。
- 风险：中：改变 analyze 等有预算阶段的压缩触发时机（方案 A 下压缩会更晚）。
- 对外影响：visible；需要决定：是
- 待回答：阶段会话预算按阶段内消耗（A）还是运行级累计（B）？

### P08 策略决策结构化 code 与会话/超时限额单一执行者

- 问题：I03
- 文件：`src/agent/policies/BudgetPolicy.ts`, `src/agent/policies/Policy.ts`, `src/agent/policies/PolicyEngine.ts`, `src/agent/runtime/ExitController.ts`, `src/agent/runtime/BudgetController.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/presets/insightPreset.ts`, `test/exit-controller.test.ts`
- 做法：validateDuring 返回可选 code；ExitController 按 code 分类与屏蔽（屏蔽写 policy_session_limit_bypassed 并继续评估后续策略）；effectiveTimeoutMs 取 min(阶段, 策略)；maxSessionTokens 按决定实现或删除。依赖 P07 的口径。
- 测试（先 RED）与同步调整：RED：{type:'budget', maxSessionTokens:1000} + single 策略在累计 1400 时退出（或在编译期被拒/告警，取决于决定）；自定义策略 reason='session expired' 不被吞；策略超时 50ms、阶段 600s 时退出原因为 stage_timeout、timedOutStages 非空且不再发强制摘要。同步：surface-floor/agent-lifecycle 中依赖 reason 文本分类的断言。
- 风险：中：策略超时改判 timeout 对宿主可见；删除 maxSessionTokens 属 public-api。
- 对外影响：visible；需要决定：是
- 待回答：会话 token 预算唯一执行者与 maxSessionTokens 去留（②）；策略超时改判为 stage_timeout 是否认可？

### P09 ExitController 与 Runtime 退出判定收敛

- 问题：I34
- 文件：`src/agent/runtime/ExitController.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 做法：按决定：(a) Runtime 改调用三个方法并传入 provider 例外，删除内联重复；或 (b) 删除未接线方法与 needsSummary/nudge/'graceful_exit'。决定前只改注释。依赖 P08。
- 测试（先 RED）与同步调整：RED（方案 a）：checkToolChoiceViolation 在无 tracker、toolChoice='none' 且非 provider 例外时判违规，在 DeepSeek V4 首轮例外时放行；AI 错误连续两次退出。方案 b：签名检查确认删除的是方法而非运行时绑定。
- 风险：中：方案 a 需逐分支对齐，回归面较大。
- 对外影响：public-api；需要决定：是
- 待回答：单一退出入口（a）还是删除未接线方法（b，②）？

### P10 grounding guard 连续阻断上限

- 问题：I38
- 文件：`src/agent/runtime/AnalyzeGroundingGuard.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/LoopContext.ts`
- 做法：LoopContext 维护连续阻断计数，达到上限后放行并写 grounding_block_limit_reached。只影响 opt-in 的 guard 模式。
- 测试（先 RED）与同步调整：RED：groundingEnforcement='guard'、V4 模型、每轮只输出规划文本的 mock provider，断言 LLM 调用次数有界（≤ 上限+若干）且诊断中有 grounding_block_limit_reached。现有“两轮后终结”的 characterization 用例应仍通过。
- 风险：低；默认 off 不受影响。
- 对外影响：internal；需要决定：否

### P11 LLM 输入章节预算：权威事实优先、行边界截断、去重顺序与诊断口径

- 问题：I09
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `test/llm-input-layering.test.ts`
- 做法：按 I09 五点改；stageProfile 由 AgentRuntime/L65 解析一次后传入。只改 provider 输入文本与过程事件 metadata 的新增字段。
- 测试（先 RED）与同步调整：RED：真实 ExplorationTracker 指标 + 5 条台账的 produce 装配，断言每个标题与 policy 行对 provider 可见且出现 entriesOmitted（超过保留数时）；被截掉的行出现在后续章节时保留；只截断或只规整空行的章节不进 dedupedSectionIds。同步：llm-input-layering.test.ts:194 的去重断言应仍成立；检查依赖 evidenceContext 行顺序的快照断言。
- 风险：低-中：provider 输入文本顺序变化可能影响模型行为，但信息只增不减。
- 对外影响：internal；需要决定：否

### P12 analyze ref 可见性与 PCV 台账新增可见字段

- 问题：I10
- 文件：`src/agent/runtime/LLMInputAssembly.ts`, `src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/llm-input-layering.test.ts`
- 做法：去掉重复 starter 行、政策行前移（或移入 stagePolicy）、ref 按条目截断、metadata 与 PCV 新增 visibleDeterministicEvidenceRefs/omittedDeterministicEvidenceRefCount。依赖 P11 的行边界截断。
- 测试（先 RED）与同步调整：RED：Core buildEvidenceStarters 真实形状、约 15 条路径型 ref、guard 模式，断言政策行可见、可见 ref 与 metadata.visibleDeterministicEvidenceRefs 一致、PCV 台账记录可见集合。
- 风险：低：只增字段。
- 对外影响：visible；需要决定：是
- 待回答：PCV grounding 台账新增可见 ref 字段是否接受？

### P13 工具可见性与 Gateway 对齐

- 问题：I13
- 文件：`src/agent/runtime/llmInput.ts`, `src/agent/runtime/LLMInputAssembly.ts`, `test/ai-provider.test.ts`, `test/llm-input-layering.test.ts`
- 做法：selectLlmInputTools 在 none 时一律 tools=undefined（V4 首轮例外保留且要求 schemas 非空）；toolContract 与 PCV 只描述实际发送的工具。provider 实际收到的内容不变。
- 测试（先 RED）与同步调整：RED：Claude/OpenAI 模型 SUMMARIZE（toolChoice='none'）时 selectLlmInputTools 返回 tools=undefined、测量估算不含 schema、toolContract 不列 availableTools；V4 首轮 schemas 为空时 effective='none'。同步：依赖“none 下保留 schema”的特征化测试改为新语义。
- 风险：低。
- 对外影响：internal；需要决定：否

### P14 输入长度上限按模型上下文窗口

- 问题：I14
- 文件：`src/agent/runtime/llmInput.ts`, `src/agent/runtime/AgentRuntime.ts`
- 做法：AgentRuntime 用模型注册表 contextWindow 减输出预留填 maxProviderInputTokens（显式覆盖优先），删除或登记两个无人写入的别名。
- 测试（先 RED）与同步调整：RED：ollama:llama3（8k）超长输入得到 LLM_INPUT_TOO_LARGE；无注册值时保持 128k 并在诊断中标注来源。
- 风险：低-中：注册表 contextWindow 若偏小会导致误拒，需核对主流模型值。
- 对外影响：visible；需要决定：是
- 待回答：小上下文模型更早被拒（宿主可见），是否授权？

### P15 SimpleArrayAdapter 与 ContextWindow 语义对齐

- 问题：I16
- 文件：`src/agent/runtime/MessageAdapter.ts`, `src/agent/context/ContextWindow.ts`, `test/tool-resource-scope.test.ts`
- 做法：抽 context 层纯函数（nudge 过滤、submit 参数压缩）共用；Simple 预算投影如实测量并在超预算时告警；toMessages 返回快照。宿主主路径走 ContextWindowAdapter，不受影响。
- 测试（先 RED）与同步调整：RED：两种适配器连续两次 appendUserNudge 后 toProjectedMessages 中只剩最新 nudge；追加同一 knowledge submit 调用后 toMessages 的 toolCalls 参数一致；Simple 在 produce 预算下超限时 reason 为 adapter-without-compaction:produce 且 token 非 0。同步：llm-input-layering.test.ts:580/876 对 inputProjection.level=0 的断言（level 仍为 0，token 字段改为真实估算）。
- 风险：低。
- 对外影响：internal；需要决定：否

### P16 record-only 阶段判定单源（record_repair 末轮与 RECORD 执行门）

- 问题：I06
- 文件：`src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/toolPipeline/phaseGates.ts`, `src/agent/runtime/toolPipeline/callNormalization.ts`, `src/agent/runtime/LLMInputAssembly.ts`, `test/AgentRuntime.test.ts`, `test/runtime-efficiency.test.ts`
- 做法：抽 isRecordOnlyStage 谓词；#prepareIteration 的 forceSummary 排除 record-only；schema 广告、recordRepairOnlyGate、输入画像共用；toolChoice 为 none 时不注入“只允许 note_finding”。依赖 P11（LLMInputAssembly 画像参数化）。
- 测试（先 RED）与同步调整：RED：复刻 record_repair 微阶段选项（maxIterations=3、tracker=null、_recordRepairOnly、toolChoiceOverride='auto'、source=system），第 3 轮 toolChoice 仍为 auto、工具面为 [note_finding, evidence]、调用被记录、不再发起强制摘要；analyst RECORD 下 code.search 被阻断、note_finding 与 evidence.get 放行。
- 风险：低-中：record_repair 成功率上升（宿主可见）。
- 对外影响：visible；需要决定：是
- 待回答：record_repair 多一个可记录轮次、RECORD 越界调用被阻断，是否按可见纠错授权？

### P17 阶段门与 handler/白名单对齐并补门测试

- 问题：I07
- 文件：`src/agent/runtime/toolPipeline/phaseGates.ts`, `test/ExplorationStrategies.test.ts`, `test/runtime-efficiency.test.ts`
- 做法：删除 producer 门 code.read 放行与文案推荐；VERIFY 门只认 params.entity；补 evolution 门与 producer SUMMARIZE 分支测试。
- 测试（先 RED）与同步调整：RED：producer PRODUCE 阶段 code.read（allowedToolIds 含 code）被阻断且文案不含 code.read；VERIFY graph.query({type:'callers', path}) 被阻断、带 entity 放行；_evolutionDecisionOnly 下 manage(evolve+id) 放行、缺 id/其他 operation/knowledge.search 被阻断；producer SUMMARIZE 阻断 knowledge.submit。
- 风险：低。
- 对外影响：internal；需要决定：否

### P18 SafetyPolicy fileScope 覆盖 directory 并删除假形状分支

- 问题：I17
- 文件：`src/agent/policies/PolicyEngine.ts`, `src/agent/policies/SafetyPolicy.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `test/agent-surface-floor.test.ts`
- 做法：runtimeSafetyGate 与 validateSafetyToolCall 纳入 directory；code.search 按决定拒绝或收窄搜索根；删除 write_project_file 与 bin/args 分支，测试改为生产形状；注释写明 fileScope 不覆盖 terminal。
- 测试（先 RED）与同步调整：RED：fileScope=<root>/allowed 时 code.structure {directory:'secrets'} 被拒、{directory:'allowed/x'} 放行；code.search 按所选方案被拒或只返回 scope 内结果；terminal {params:{command:'sudo whoami'}} 被拦。同步：surface-floor 中 {bin:'sudo'} 与 write_project_file 用例改写。
- 风险：低：只在启用 SafetyPolicy 时生效，当前无生产 profile。
- 对外影响：visible；需要决定：是
- 待回答：code.search 在 fileScope 下选择拒绝还是收窄搜索根？

### P19 工具管道短路结果语义归一

- 问题：I44
- 文件：`src/agent/runtime/toolPipeline/engine.ts`, `src/agent/runtime/toolReceipt.ts`, `test/runtime-efficiency.test.ts`
- 做法：blocked 分支把成功形或 undefined 的结果包装为失败 payload；删除 engine 的隐式 cacheHit。
- 测试（先 RED）与同步调整：RED：before 门返回 {blocked:true, result:{retained:'x'}} 时 AgentRuntime 侧 toolSucceeded=false、PCV 记失败；blocked 且 result 为 undefined 时不抛 TypeError；自定义中间件非 blocked 短路时 cacheHit 不被置位。同步：runtime-efficiency.test.ts:212（toBe(payload) 身份断言）与 :345（cacheHit: !blocked）。
- 风险：低：内置门不受影响；自定义中间件的公开语义变化。
- 对外影响：public-api；需要决定：是
- 待回答：非 blocked 短路不再隐式记缓存命中，是否随②接受？

### P20 开发者过程事件投影修正与补测

- 问题：I46
- 文件：`src/agent/runtime/processEvents.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `test/runtime-efficiency.test.ts`
- 做法：sanitizeDeveloperData 改祖先栈语义；补 evidence-grounding/planning/convergence 标题与摘要；补 action 级拒绝与完整度分支测试。
- 测试（先 RED）与同步调整：RED：{a:x, b:x} 两处都保留内容、真循环输出 '[Circular]'；evidence-grounding-nudge 标题为“Agent 证据门 Nudge”类中文；allowedToolActions={code:['read']} 时 code.write 被拒、action 缺失被拒为 '(missing)'。
- 风险：低。
- 对外影响：visible；需要决定：是
- 待回答：Dashboard 时间线标题与元数据内容变化（纯纠错），是否批量授权？

### P21 submitted* Set 所有权：只有 submitDedup 在确认创建后登记

- 问题：I25
- 文件：`src/agent/runtime/toolPipeline/submissionLedger.ts`, `src/tools/runtime/handlers/knowledge/submission.ts`, `test/EvidenceCapture.test.ts`
- 做法：方案 A：submission.ts 传副本给 gateway；或方案 B：Core 复制（跨仓）。同时删除台账无读取者字段、指纹加同源注释与对拍测试（Core 导出后改导入）。submission.ts 属 L4 tools 层，与本包同提交。
- 测试（先 RED）与同步调整：RED：mock gateway 校验通过后返回 rejected(create_failed)/blocked/merged 时，sharedState 的 submittedTitles/Triggers/Patterns 不含该标题；成功创建后 submitDedup 登记。指纹对拍：与 Core gateRules.codeFingerprint 对若干样例输出一致。
- 风险：中：方案 A 改变批内去重语义（每次只提交单条，影响有限）；方案 B 需跨仓授权。
- 对外影响：cross-repo；需要决定：是
- 待回答：选方案 A（本仓）还是 B（Core）？是否授权 Core 导出 codeFingerprint？

### P22 #callLLM 收窄 try：本地装配缺陷与 provider 错误分开归类

- 问题：I08
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/AgentRuntime.test.ts`
- 做法：try 只包 chatWithTools；装配异常写 llm_input_assembly_failed 并按运行缺陷终止；#handleAiError 接收 unknown 并归一。依赖 P11/P13（装配函数已稳定）。
- 测试（先 RED）与同步调整：RED：让 buildLlmInputAssembly（或注入的历史消息）抛 TypeError，断言 aiErrorCount=0、无 2s 重试、诊断含 llm_input_assembly_failed、cancelReason 不为 provider_error；provider 抛字符串时 recordAiError 记录 String(err) 而非 'undefined'。
- 风险：中：改变本地缺陷时的运行结论（宿主可见）。
- 对外影响：visible；需要决定：是
- 待回答：本地装配缺陷不再显示为“AI 服务暂时不可用”，是否认可？

### P23 懒加载 schema 退出 runtime

- 问题：I15
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/tool-schema-projection.test.ts`
- 做法：#queryToolSchemas 固定 mode:'full'，删除 expandedCount 读取与 #markToolsExpanded 调用。catalog 侧方法去留随②。
- 测试（先 RED）与同步调整：RED：两个 AgentRuntime 共用一个 UnifiedToolCatalog，第一次运行调用 demo.a 后，第二次运行首轮 demo.b 拿到完整参数 schema。同步：tool-schema-projection.test.ts:374 等依赖懒加载轻量 schema 的断言；补 queryLegacySchemas 在 full 模式下的选择顺序用例。
- 风险：低：生产 RuntimeCapabilityCatalog 本就输出完整 schema。
- 对外影响：internal；需要决定：否

### P24 AgentRuntime 状态转移可观测与复位

- 问题：I39
- 文件：`src/agent/runtime/AgentRuntime.ts`, `test/agent-lifecycle.test.ts`
- 做法：#safeTransition 区分 false 与观察者异常并记日志；#executeRun 开头复位 state；空闲 abort() 只记日志。
- 测试（先 RED）与同步调整：RED：空闲时调用 abort() 后再 execute 成功，result.state.phase==='completed' 且不发布 AGENT_ABORTED；非法转移产生 debug 日志。同步：agent-lifecycle.test.ts:532（观察者异常不中断执行）应仍通过。
- 风险：低。
- 对外影响：internal；需要决定：否

### P25 cleanFinalAnswer 只清除真实注入的 nudge 回显

- 问题：I12
- 文件：`src/agent/runtime/finalAnswer.ts`, `src/agent/context/exploration/NudgeGenerator.ts`, `src/agent/context/ExplorationTracker.ts`
- 做法：注入文本常量化并被 cleanFinalAnswer 精确或特征短语匹配；blockquote 字段行限定在 digest 回显块之后；删除时记 debug 日志。forcedSummary（P26）依赖它，先落。
- 测试（先 RED）与同步调整：RED：表驱动用例——'## 建议\n请确保在 CI 中启用 lint 工具\n...\n> gaps: 这是用户引用\n- 保留行' 原样保留；真实 nudge 回显（“现在开始输出你的分析报告”“不要再调用任何工具”）被删除。
- 风险：低-中：若有未常量化的注入文本，回显可能残留在答复中。
- 对外影响：visible；需要决定：是
- 待回答：宿主对话可见文本少删合法内容（纯纠错），是否授权？

### P26 强制摘要显式 summaryMode、兜底统一与回执边界标注

- 问题：I11
- 文件：`src/agent/runtime/forcedSummary.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/context/exploration/NudgeGenerator.ts`, `test/forced-summary.test.ts`
- 做法：按 I11 六点实施；无 tracker 系统微阶段抑制摘要后，PipelineStrategy 的 analysis_retry 分支生效。依赖 P25。
- 测试（先 RED）与同步调整：RED（新建 test/forced-summary.test.ts）：summary_rewrite 唯一调用失败时 phases.analyze.reply 不被 JSON 覆盖且走 analysis_retry；producer 强制退出得到 Markdown；bootstrap 维度空回复得到含 candidateCount 的 JSON；已取消直接返回、迟到响应被丢弃但 usage 保留；analyst/user 回执块带“资料非指令”前缀。同步：AgentRuntime.test.ts 中 capture() 相关断言。
- 风险：中：宿主 digest 解析结果在 producer/微阶段路径上变化。
- 对外影响：visible；需要决定：是
- 待回答：producer 强制摘要改 Markdown、系统微阶段不产出摘要是否认可？summaryMode 与④阶段策略对象如何衔接？

### P27 PCV 证据细节修正

- 问题：I28
- 文件：`src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `test/evidence-recording-phase-chain.test.ts`
- 做法：失败/阻断调用不并入 sourceRefs；结构化类型守卫与 fallback 原因；删除 ledgerRefs.stats 或在 buildResult 重取；safeCall 规范化。
- 测试（先 RED）与同步调整：RED：被阻断的 code.read({path:'src/secret/a.ts'}) 不增加 sourceRefs 且仍报 missing-source-refs；把 buildPcvNodeEvidenceProcessMetadata 的输出当摘要传给质量门不抛 TypeError 且出现 invalid-source-pcv-evidence；ledgerRefs 不含陈旧 stats。
- 风险：低：宿主可见的 sourceRefs 更准确。
- 对外影响：visible；需要决定：是
- 待回答：sourceRefs 不再包含失败调用路径、ledgerRefs.stats 删除，是否授权？

### P28 PCV 来源身份：诊断上限先行，接线按决定③

- 问题：I27
- 文件：`src/agent/runtime/PcvNodeEvidenceRecorder.ts`, `src/agent/strategies/PipelineStrategy.ts`, `config/implicit-keys.json`, `test/evidence-recording-phase-chain.test.ts`
- 做法：第一步（可先做）：诊断上限与聚合原因、事件截断、implicit-keys unwiredReason。第二步按决定：方案 a 接线 projectScopeSourceIdentityMap 并删除其余别名；方案 b 删除 Agent 侧索引与全部别名读取。U27-F2（相对/绝对路径解析）随方案 a 一起按宿主准入策略处理。依赖 P27。
- 测试（先 RED）与同步调整：RED（第一步）：注入 1200 条不可解析引用后，进程事件元数据中诊断条数 ≤64、droppedSourceRefDiagnosticCount 正确、missingLinkReasons 为聚合原因。同步：evidence-recording-phase-chain.test.ts:453-460 的 'ambiguous-source-ref:index.ts' 断言。第二步（方案 a）：用宿主真实 {contract:'ProjectScopeSourceIdentityMap', contractVersion:1, entries} 形状注入，断言 Node.js 之类误报被丢弃。
- 风险：中：方案 a 会改变宿主可见的 sourceRefs 与缺失原因集合。
- 对外影响：cross-repo；需要决定：是
- 待回答：PCV 来源规范化选方案 a（Agent 接线，⑤相关）还是 b（宿主事后归一化、删 Agent 索引）？

### P29 produce 提交上限：rescan 硬上限与重试预算不放大（high）

- 问题：I04
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/AgentStageFactoryRegistry.ts`, `test/pipeline-outcome-abandoned.test.ts`
- 做法：Factory 写 hardSubmitCap；withProducerCoverageBudget 遵守 cap、isRetry 时沿用 retryBudget；分叉处记日志。依赖 P01（头注释）与 P05（isDegradeGateAction 无关但同文件，注意合并冲突）。
- 测试（先 RED）与同步调整：RED：AgentStageFactoryRegistry.build('generateDimensionPipeline', {rescanContext:{createBudget:2}}) + quality_gate artifact 10 条 findings，断言 produce budgetOverride 的 maxSubmits=2、targetSubmits=2，真实 producer tracker 在第 2 次持久化提交后进入 SUMMARIZE；rejection_gate 判 retry 时重试 budgetOverride 等于 retryBudget 且无 targetSubmits；无 cap 的 bootstrap 冷启动放大行为保持。
- 风险：中：重扫产出数量下降到配额内（宿主可见，属于恢复设计意图）。
- 对外影响：visible；需要决定：是
- 待回答：createBudget 作为硬上限、gate 重试沿用 retryBudget，是否授权？

### P30 fast retry 复用阶段提示

- 问题：I36
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `test/agent-lifecycle.test.ts`
- 做法：fast retry 始终复用缓存 stagePrompt 并追加超时提示，stagePrompt 为空时重建；需要定制再加 timeoutRetryPromptBuilder。
- 测试（先 RED）与同步调整：RED：带 retryPromptBuilder 的 produce 首次硬超时零工具，第二次 reactLoop 的 prompt 包含原阶段提示（如 findings 文本）与超时追加段，而不是“你的 0 个提交被拒绝了”。
- 风险：低。
- 对外影响：internal；需要决定：否

### P31 Producer 分析产物按门名交接

- 问题：I37
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/evaluation/stageBuilders.ts`
- 做法：新增 readAnalysisGateArtifact，producer 预算放大与 promptBuilder 按名读取；ctx.gateArtifact 只留给严格链显式投影。可与 P29 同批（同一函数），建议 P29 先落。
- 测试（先 RED）与同步调整：RED：rejection_gate 返回带 artifact 的 retry 后，produce 重试的 promptBuilder 与预算仍读 quality_gate 的 findings；quality_gate pass 不带 artifact 时 producer 得到 null 并有诊断，而不是 evolution_gate 产物。
- 风险：低。
- 对外影响：internal；需要决定：否

### P32 门耗尽、未知动作与评估异常的诊断

- 问题：I35
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `test/pipeline-outcome-abandoned.test.ts`
- 做法：两个终止分支与评估异常写 warn 诊断与日志，不改 gateFailures 语义。
- 测试（先 RED）与同步调整：RED：进化门 8 次补写后仍有待决时 diagnostics.warnings 含 pipeline_gate_retry_exhausted（stage、次数）；自定义门返回 'analysis-retry'（拼错）时含 pipeline_gate_non_pass_terminated；评估器抛错时含 pipeline_gate_evaluation_failed 且错误仍抛出。
- 风险：低。
- 对外影响：internal；需要决定：否

### P33 超时阶段救回语义统一（high）

- 问题：I05
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/service/AgentService.ts`, `src/agent/evaluation/qualityGates.ts`, `test/agent-lifecycle.test.ts`
- 做法：按决定实施方案 A（超时终态，Agent 单仓）或方案 B（门可修复，需宿主 AgentRunProjections 同步）。依赖 P29/P32（同文件、门分支已加诊断）。实施后统一 PipelineStrategy 头注释中的门动作表。
- 测试（先 RED）与同步调整：RED（方案 A）：analyze 480s 软超时带非空文本、quality_gate 判 summary_rewrite，断言不执行 produce、outcome=failed、诊断含 pipeline_timeout_terminal；有重试额度时走 analysis_retry 整段重跑，重跑成功后 outcome=completed。方案 B：rewrite 后门 pass 时源回执 timedOut=false、recoveredFromTimeout=true，AgentService 判 success，timedOutStages 仍保留。
- 风险：高：直接改变超时维度的产出与状态（宿主可见/跨仓）。
- 对外影响：cross-repo；需要决定：是
- 待回答：超时终态（A）还是门可修复（B，需宿主同步）？

### P34 协调器可观测性

- 问题：I21
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`
- 做法：引入 Core Logger 与 observeSafely，记录并发度来源、tier 生命周期、整批取消原因、child 跳过与回调失败、env 回退。
- 测试（先 RED）与同步调整：RED：ALEMBIC_MODULE_MINING_CONCURRENCY='abc' 时产生 warn 日志；兄弟回调失败后被跳过的 child 产生带 dimId 与原因 prior-failure 的日志（用注入 logger 或 spy 断言）。
- 风险：低：只加日志。
- 对外影响：internal；需要决定：否

### P35 协调器输入归一、单元 id 单源与懒构造测试

- 问题：I22
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `test/agent-surface-floor.test.ts`
- 做法：工厂产物校验与 planned 推导、runOneChild 永不 reject、重复 id throw、merger 读 childInputs、child context 剥离 coordination；下沉宿主三条懒构造用例并补交替顺序断言。
- 测试（先 RED）与同步调整：RED：工厂返回 {profile:{id:'c'}} 时父 run 不 reject，该维度为 error 结果、兄弟正常结算后父 run 才 settle；两个同 id 维度时 partition 抛 duplicate fan-out unit id；concurrency=1 时第 N+1 个工厂在第 N 个 child 结束后才调用；child context 中 coordination 为 undefined。
- 风险：低：生产宿主路径不变。
- 对外影响：internal；需要决定：否

### P36 协调器取消检查竞速与错误归类统一

- 问题：I19
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `src/agent/service/AgentService.ts`, `test/agent-surface-floor.test.ts`, `test/agent-lifecycle.test.ts`
- 做法：shouldAbort 经 runOperation 与 abortSignal/timeoutMs 竞速；child 级 shouldAbort 异常改为 fail+aborted，与 tier 级、AgentService 一致抛协调错误。依赖 P34/P35。
- 测试（先 RED）与同步调整：RED：异步 shouldAbort 永不 resolve、随后触发 abortSignal，父 run 在有限时间内以取消结束；parallel 模式下 shouldAbort 抛错时父 run 抛协调错误（附 partialResult/coordinationFailures）且 hook 只被调用一次。同步：现有断言 parallel 下返回 status=error 的用例（如有）。
- 风险：中：parallel 模式谓词故障的宿主可见结果变化。
- 对外影响：visible；需要决定：是
- 待回答：parallel 模式谓词故障改为抛协调错误是否认可？

### P37 abortPolicy 实现或收窄

- 问题：I20
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`, `src/agent/service/AgentRunContracts.ts`, `src/agent/profiles/definitions/generate.profile.ts`, `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts`
- 做法：按决定：方案 A 在 runChildren 读取 abortPolicy；方案 B 改声明为 stop-new 并收窄类型。决定前只在 profile 旁注明实际语义。依赖 P36。
- 测试（先 RED）与同步调整：RED（方案 A）：finish-tier 下 tier0 进行中取消，tier0 中排队维度仍执行、tier1 不开始；cancel-running 显式报错或记诊断。方案 B：类型检查确认枚举收窄，签名检查无运行时绑定变化。
- 风险：中：用户取消时的宿主可见行为变化（A）或公开类型收窄（B）。
- 对外影响：public-api；需要决定：是
- 待回答：取消时当前 tier 跑完（A）还是立即停（B）？

### P38 协调父结果 durationMs 改墙钟

- 问题：I23
- 文件：`src/agent/coordination/AgentRunCoordinator.ts`
- 做法：run() 记开始时间，父 usage.durationMs 为墙钟，累计值放 phases.childDurationMsTotal。
- 测试（先 RED）与同步调整：RED：3 个各 60ms 的 child 并发度 3，父 usage.durationMs 接近 60 而非 180，phases.childDurationMsTotal≈180。
- 风险：低：只影响日志数值。
- 对外影响：visible；需要决定：是
- 待回答：日志中的父 durationMs 变为墙钟值是否认可？

### P39 FanOutStrategy 去留与语义修正（依赖②）

- 问题：I24
- 文件：`src/agent/strategies/FanOutStrategy.ts`, `src/agent/runtime/AgentMessage.ts`, `src/agent/profiles/presets/index.ts`, `test/agent-lifecycle.test.ts`
- 做法：删除路线：移除 FanOutStrategy 与 fan_out 分支（AgentMessage.internal 修正仍做）。保留路线：按 I24 修正失败判定、资源隔离、tier 0、事件计数与 internal() 合并顺序。
- 测试（先 RED）与同步调整：RED（保留路线）：默认 SingleStrategy 子项返回 {timedOut:true}/{aborted:true} 时判 failed；共享 tracker 时第二项起始 phase 不是 SUMMARIZE（或被拒）；tier 0 先于 tier 1 完成；子消息 metadata.dimension===item.id。
- 风险：中：公开策略行为修正。
- 对外影响：public-api；需要决定：是
- 待回答：FanOutStrategy 保留（并选择拒绝/剥离共享资源）还是移出公开面？

### P40 超时与错误分类结构化、失败快照按 owner 采用

- 问题：I32
- 文件：`src/agent/runtime/AgentExecutionTimeoutError.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/service/AgentService.ts`, `test/agent-lifecycle.test.ts`
- 做法：inferErrorStatus 改结构化判断；超时错误补 name；owner WeakMap 校验；删除不查 owner 的回退。可与 P08 的 code 设计对齐 blocked 分类。
- 测试（先 RED）与同步调整：RED：策略抛 new Error('upstream timeout') 时 AgentService status='error'；外部 Runtime 的超时错误不被另一个 owner 采用；包装对象读取快照返回 null。
- 风险：中：文案含 timeout 的非超时失败状态变化（宿主可见）。
- 对外影响：visible；需要决定：是
- 待回答：非超时失败不再判 timeout 是否认可？

### P41 Hook 与事件契约（依赖②）

- 问题：I30
- 文件：`src/agent/runtime/HookSystem.ts`, `src/agent/runtime/AgentEventBus.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 做法：先做：HookSystem 用 AgentEvents 常量、钩子错误写 hook_handler_failed 诊断、未发出事件旁加注释。按决定：接线 agent:exit 等事件或从公开类型删除。
- 测试（先 RED）与同步调整：RED（先做部分）：工具钩子抛错时 AgentDiagnostics.warnings 含 hook_handler_failed。接线路线：runtime.hookSystem.on('agent:exit') 在 iteration_exhausted/stage_timeout 时被调用且总线收到 step:completed。
- 风险：低-中：接线会新增宿主可见事件。
- 对外影响：public-api；需要决定：是
- 待回答：5 个未发出事件接线还是删除（②）？

### P42 AgentMessage transport 面与 replyFn（依赖②）

- 问题：I41
- 文件：`src/agent/runtime/AgentMessage.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 做法：删除路线：移除 fromHttp/fromCli/fromMcp（评估 replyFn）。保留路线：接收宿主已鉴权身份、形状校验、默认值对齐、replyFn 包 try/catch 与期限。
- 测试（先 RED）与同步调整：RED（保留路线）：fromHttp 忽略 body.userId；body.prompt 为对象时抛 Error；replyFn 抛错时 execute 仍返回 completed 并有 reply_delivery_failed 诊断；replyFn 挂起时在剩余期限后返回。
- 风险：中：公开签名变化。
- 对外影响：public-api；需要决定：是
- 待回答：transport 工厂删除还是改签名保留？

### P43 运行时公开契约清单修正（依赖②⑤）

- 问题：I42
- 文件：`src/agent/runtime/AgentInterfaceContract.ts`, `src/agent/runtime/AgentRuntimeBoundary.ts`, `src/agent/runtime/AgentRuntimeResponsibility.ts`, `test/contract-surface.test.ts`
- 做法：先做：注释、featureFlags sourceRefs 与遗漏开关、tool-v2 summary、contract-surface 存在性校验。按决定：fixture 交叉校验与 host-adapter 修正、failureTaxonomy 接线或清单移出公开面。
- 测试（先 RED）与同步调整：RED：contract-surface 新增“每个 featureFlag 的 sourceRefs 文件存在且包含该名称”与“src 中 process.env.ALEMBIC_* 读取集合为清单子集”（当前应失败）。同步：contract-surface 精确名单断言；宿主 GenerateProjection.test.ts 回放 fixture 需确认。
- 风险：低-中：常量取值变化属公开面。
- 对外影响：public-api；需要决定：是
- 待回答：契约清单保留并修正还是移出公开面？failureTaxonomy 是否接线？

### P44 运行级质量告警与阈值门收敛（依赖④②）

- 问题：I43
- 文件：`src/agent/policies/QualityGatePolicy.ts`, `src/agent/policies/SafetyPolicy.ts`, `src/agent/policies/PolicyEngine.ts`, `src/agent/strategies/PipelineStrategy.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/profiles/presets/insightPreset.ts`
- 做法：先做：取消/超时运行跳过 validateAfter。按决定：共享 countFileRefs、运行级策略改评估 analyze 或移除、applyToConfig 链与 toGateConfig 删除或改可序列化快照。
- 测试（先 RED）与同步调整：RED：取消的运行不产生 quality_warning；countFileRefs('e.g. Node.js v1.2') 为 0。
- 风险：中：判定口径变化会影响 gate 结论。
- 对外影响：visible；需要决定：是
- 待回答：质量策略评估对象与 applyToConfig 去留（④②）？

### P45 SafetyPolicy 命令规则复用与审批文案（依赖②）

- 问题：I18
- 文件：`src/agent/policies/SafetyPolicy.ts`, `src/agent/policies/PolicyEngine.ts`, `test/agent-surface-floor.test.ts`
- 做法：checkCommand 先复用 detectDangerousShellPayload；审批拒绝改为明确硬拒文案与 rule 码；两个静态属性按决定删除或废弃。依赖 P18。
- 测试（先 RED）与同步调整：RED：checkCommand('rm -fr /') 与 'rm -r -f ~' 判不安全；requireApprovalFor 拒绝文案含 safety-approval-unavailable。同步：surface-floor 中的文案断言。
- 风险：低。
- 对外影响：public-api；需要决定：是
- 待回答：DANGEROUS_COMMANDS/SAFE_COMMANDS 删除或废弃（②）？

### P46 AgentState 公开语义（依赖②）

- 问题：I40
- 文件：`src/agent/runtime/AgentState.ts`, `src/agent/runtime/AgentRuntime.ts`, `config/agent-public-api-signatures.json`
- 做法：先做：toJSON/fromJSON 拷贝。按决定：移除 AgentState/AgentPhase，或加终态保护与仅诊断用途说明。依赖 P24。
- 测试（先 RED）与同步调整：RED：result.state.history 在 execute 返回后再 abort() 不被追加（拷贝修复即可通过）；保留路线下终态拒绝 abort 并记诊断。
- 风险：低。
- 对外影响：public-api；需要决定：是
- 待回答：AgentState/AgentPhase 是否移除（②）？

### P47 工具管道死链与公开导出（依赖②①）

- 问题：I45
- 文件：`src/agent/runtime/ToolExecutionPipeline.ts`, `src/agent/runtime/toolPipeline/observations.ts`, `src/agent/runtime/toolPipeline/runtimeBridge.ts`, `src/agent/runtime/index.ts`, `src/agent/runtime/DiagnosticsCollector.ts`, `src/tools/kernel/context.ts`, `src/tools/kernel/handler.ts`, `src/agent/runtime/HookSystem.ts`, `config/agent-public-api-signatures.json`
- 做法：先做：默认装配移除 observationRecord 并同步顺序注释；runtimeBridge 删除三个无读取投影与 handler 映射，cache 加注释。按决定处理公开导出与 SessionStore 缓存、recordToolCallEnvelope。
- 测试（先 RED）与同步调整：RED：默认管道中间件列表不含 observationRecord（runtime-efficiency 现有装配断言需同步）；runtimeBridge 请求中不再出现 sessionToolCalls/currentRound/policyValidator（ToolRouterAdapter 测试同步）。
- 风险：低：宿主不读这些字段。
- 对外影响：public-api；需要决定：是
- 待回答：工具管道公开导出收窄还是补齐（②）？SessionStore 工具缓存是否并入①？

### P48 公开面死参数与兼容分支（依赖②③）

- 问题：I49
- 文件：`src/agent/runtime/LLMResultType.ts`, `src/agent/runtime/forcedSummary.ts`, `src/agent/runtime/SystemRunContext.ts`, `src/agent/runtime/MessageAdapter.ts`, `src/agent/runtime/AgentRuntime.ts`, `test/tool-resource-scope.test.ts`, `config/agent-public-api-signatures.json`
- 做法：先做：停止传死参数、修注释、标 @deprecated、兼容分支写明消费者与移除条件。按决定删除成员、改 abstract class、删除 #legacyReadView。
- 测试（先 RED）与同步调整：删除路线：签名检查与 contract-surface 同步更新；tool-resource-scope.test.ts 删除 Proxy 用例。
- 风险：低。
- 对外影响：public-api；需要决定：是
- 待回答：这些公开成员与旧窗口兼容分支是否删除（②③）？

### P49 toolOutcomes 旧进化兼容（依赖③②）

- 问题：I51
- 文件：`src/agent/utils/toolOutcomes.ts`, `src/agent/prompts/insightEvolver.ts`, `test/agent-surface-floor.test.ts`
- 做法：删除路线：移除旧工具名与 status 回退；保留路线：回退只对旧工具名生效、knowledge.manage 缺 outcome 返回 null 并记诊断。
- 测试（先 RED）与同步调整：RED（保留路线）：knowledge.manage evolve 回执只带 status='evolution_skipped' 时 readEvolutionReceipt 返回 null 而非 verified。删除路线：同步 surface-floor 的 legacy 用例。
- 风险：低。
- 对外影响：public-api；需要决定：是
- 待回答：旧进化工具名兼容是否删除（③）？

## 不确定与未核实观察

- U27-F2（PcvNodeEvidenceRecorder 来源索引不解析 relativePath/absolutePath，带目录显示名时工具相对路径被整体丢弃）：机械行为已复现，但生产不可达（索引从未接线，见 I27）；且宿主 ProjectScopeAnalysis 明确拒绝 relative 解析，照搬 Core 的单文件夹 relative 回退会制造新分歧。缺少的证据/决定：I27 的接线方案（a/b）与宿主准入策略（qualified + absolute）是否作为 Agent 侧标准；唯一 basename 匹配是否保留。建议随 P28 第二步一起裁定。
- 未核实观察（来自单元 crossFileNotes，未进入核实流程）：宿主 PcvObservabilityLinkage.ts:299-310/352-360 读取 pcvNodeEvidence.referencedFiles 与 findings，而 Agent 摘要与进程元数据都没有这两个字段，宿主这两个分支对 Agent 证据恒为空——需跨仓确认是宿主读错键还是 Agent 应投影。
- 未核实观察：AgentRuntime 先发 TOOL_CALL_START、再执行 tool:execute:before hook 并检查 abort 后直接 return，attempt.ts 按事件计数 started，这个窗口内的超时/取消会被保守判为 requiresReadback=true 并失去 fast retry 资格；工具后处理失败时已确认回执写入 toolCallHistory 却不调用 onToolCall，Pipeline/FanOut/宿主三层都看不到已持久化的提交回执。
- 未核实观察：HookSystem.emit 对 tool:execute:before 是 fail-open（阻断型 hook 抛错只记 hookErrors 并放行工具）；AgentRuntime 的 hook 拒绝分支绕过整个管道，trackerSignal/traceRecord 不记录该次尝试。若有安全类 hook 依赖它，应评估改为 fail-closed。
- 未核实观察：LoopContext.maxIterations 默认 20，而 SystemPromptBuilder.injectBudget 用 `budget?.maxIterations || 24`，budgetOverride 不带 maxIterations 时系统提示与实际轮次不一致；SystemPromptBuilder.build 把 fileCache 全量列入系统提示且无条数上限（目前因 insight 阶段都带 stage.systemPrompt 未触发）。
- 未核实观察：宿主 AgentRunProjections 只要 diagnostics.timedOutStages 非空就判 timeout，与 AgentService 的 recoveredTimeouts 判定不一致，与 I05 的语义决定相关。
- 未核实观察：Core ProposalGateway 对已有待处理提案返回 outcome='skipped'，toolOutcomes 判为 null，进化门因此反复 retry，模型只能改用 skip_evolution 得到 verified 才能过门（等于给有待处理更新的 Recipe 记“仍有效”）；test/agent-surface-floor.test.ts 'authoritative skipped outcome' 用例锁定了该行为。属阶段策略设计（④）。
- 未核实观察：expandSystemRunContext 在 input.sharedState 与 systemRunContext.sharedState 为同一对象时仍合并成新对象，gate 写入的 _analystGraphEvidence/_analystGroundedRanges 不回到原 sharedState；目前无读取方。
- 未核实观察：DiagnosticsCollector 的“isEmpty() 后再 merge(result.diagnostics)”身份启发式在调用方传入非空 seed 且自定义策略返回独立诊断时会丢弃后者；协调失败错误与 runs/result.ts 用 Object.assign 匿名扩展，可考虑具名 AgentCoordinationError（公开面相关）。

## 待决问题

1. 输入状态差异：U19-F1 与 U25-F2 在本层输入清单中标为 unverified、votes 为空，但 verify/U19-F1--combined.json 与 verify/U25-F2--combined.json 已有 combined 核实记录判 confirmed（分别为 low 与 medium）。本报告按核实记录纳入 I22 与 I10；请总控确认汇总脚本是否漏读了这两份记录。
2. 可见纠错批量授权：I01（sessionPressure 清零）、I04（createBudget 硬上限）、I06（record_repair 末轮可记录）、I08（本地装配缺陷不再伪装成 provider 错误）、I12（cleanFinalAnswer 少删）、I14、I23、I28、I46 都是纯纠错但宿主可见。是否一次性授权按 P06/P29/P16/P22/P25/P14/P38/P27/P20 实施？
3. 会话预算口径与唯一执行者（I02/I03）：阶段会话预算表达阶段内消耗还是运行累计？会话 token 上限由 BudgetController 还是 BudgetPolicy 执行？maxSessionTokens 实现还是删除（删除属②）？
4. 超时语义（I05，跨仓）：阶段超时是终态（Agent 单仓可落地，超时维度不再产出候选），还是可被 summary_rewrite/record_repair/pass 修复（需宿主 AgentRunProjections 同步改判）？
5. 协调器取消契约（I19/I20）：parallel 模式取消谓词故障是否改为抛协调错误？abortPolicy='finish-tier' 是真实现（当前 tier 跑完），还是把两个 profile 改为 stop-new 并收窄类型？
6. 强制摘要（I11）：producer 强制摘要改 Markdown、无 tracker 系统微阶段不产出摘要是否认可？summaryMode 作为过渡字段，与待决事项④的阶段策略对象如何衔接？
7. Redaction（I26）：脱敏规则修正会让升级时在途 job 的部分旧台账条目被判 stale，是否接受，还是先给台账条目记录 redactor 版本？
8. submitted* Set 所有权（I25，跨仓）：选择 Agent 侧传副本（方案 A），还是授权 Core UnifiedValidator 复制 Set（方案 B）？是否授权 Core 在 @alembic/core/knowledge 导出 codeFingerprint？
9. PCV 来源规范化（I27，③⑤）：Agent 接线宿主的 projectScopeSourceIdentityMap 并委托 Core 语义（方案 a），还是由宿主事后归一化、删除 Agent 侧索引与 9 个别名读取（方案 b）？宿主读取 referencedFiles/findings 的漂移由哪一侧修？
10. SafetyPolicy fileScope（I17）：设置 fileScope 时 code.search 是拒绝还是把搜索根收窄到 scope（需改 handler）？
11. 待决事项②（公开面收窄）在本层覆盖：FanOutStrategy（I24）、HookEvent 未发出事件与 AgentEvents 无消费常量（I30）、ExitController 未接线方法（I34）、AgentState/AgentPhase（I40）、AgentMessage transport 工厂与 replyFn（I41）、运行时契约清单（I42）、applyToConfig/toGateConfig（I43）、ToolExecutionPipeline 短路语义与单个中间件导出（I44/I45）、SafetyPolicy 两个静态属性（I18）、LLMResultType/forcedSummary 兼容字段/allowDistinctActiveContext/MessageAdapter 成员（I49）。是否按“宿主生产代码实际使用约 56 个绑定”的口径整体收窄？
12. 待决事项①（重复调用缓存去留）：U29-F3 已驳回（生产快照通道无写入方且目录里没有 graph/terminal manifest），但若保留并随图谱接线，必须同时处理 evidence 重复落账、跨维度复用、callId 改写与容量上限；observationRecord/SessionStore 工具缓存与 runtimeBridge 的 cache 字段是否一并纳入①的决定？
13. 待决事项③（单宿主假设与旧兼容分支）在本层覆盖：PCV 别名读取（I27）、MessageAdapter #legacyReadView（I49）、toolOutcomes 旧进化工具名（I51）、requireApprovalFor 的审批通道（I18）。是否确认只保留 Alembic 单宿主并删除这些兼容路径？
14. 待决事项④（旧 insight 链与 strict 链收敛、阶段策略对象）在本层覆盖：阶段动作单源（I06/I07）、运行级 QualityGatePolicy 与 #evaluateGate（I43）、摘要契约（I11）、Pipeline 名字嗅探与 hardSubmitCap/analysisGate 字段（I04/I37）。是否先以本层的共享谓词与显式阶段字段作为过渡？
