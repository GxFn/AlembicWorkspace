# L6-agent-context-memory 层汇总审阅（2026-10-01）

> 只读审阅汇总：输入为 U33–U43 十一个单元的逐文件记录和核实投票。结论以当前 main（HEAD cbf92c8）代码为准，三条 high 与 U36-F1、U43-F1 已抽查源码复核。没有修改仓库文件。

## 概述

L6-agent-context-memory 共 31 个文件（U33–U43），覆盖 src/agent/context（ContextWindow 压缩、L4 记忆包、探索状态机与策略、nudge、计划跟踪、信号检测、对话持久化）、src/agent/memory（ActiveContext 工作记忆、MemoryCoordinator、SessionStore、PersistentMemory/MemoryStore/MemoryRetriever/MemoryEmbeddingStore、固化器）与 src/agent/prompts（Analyst/Gate/Evolver/Producer/Scan 提示）。分层方向正确：只依赖 #ai、#tools、#shared 与 @alembic/core 子路径；唯一的反向类型依赖是 MemoryFlushContract/ActiveContext → agent/production 的严格投影类型（随决定⑤）。共 120 条发现：115 条 confirmed，2 条 refuted（U34-F8 scan PRODUCE 文本轮由阶段提示与空转退出兜底；U40-F5 MemoryStoreWriteError 覆盖面问题只在无调用方的链上），1 条 uncertain（U34-F15 对话持久化归属），2 条 unverified（U33-F5、U35-F3，未核实，不纳入问题）。confirmed 按根因合并为 66 条问题：high 3 条、medium 30 条、low 33 条。三条 high：(1) ActiveContext 的观察压缩策略按裸结果编写，生产传入的是 ToolResultEnvelope，toolCallSummary/Observation Ledger 变成 callId/startedAt 元数据噪声，并经 distill 流入 SessionStore 与宿主 DimensionResultConsumer/SkillConsumer；(2) EpisodicConsolidator 在 0 候选时仍以 clearPrevious 整代删除上一次 bootstrap 的语义记忆且无告警；(3) SessionStore 构造函数无条件注册闭包持有 this 的全局清理 interval，宿主从不 dispose，daemon 每次 generate 泄漏整个会话存储。medium 集中在：上下文压缩丢失 L4 摘要与 [evidence] 尾注、文本轮阶段转换跳过 VERIFY 且吞掉转换 nudge、nudge 与终结指令多处副本漂移、analyst RECORD 配额不可达、零证据时发收敛 nudge、PlanTracker 把“未完成比例”当偏差、计划步骤匹配过宽/过严、计划提取授权不过期、固化去重窗口 50 行与无 token 文本相似度 1.0、矛盾检测误报、MERGE 截断丢新内容、向量 sidecar 无写入者却每次付 query embedding、无 query 排序自强化、隐式 scope 回退、digest 在恢复路径被清空、写入口绕过 schema、跨维度建议被尾部截断、对话淘汰按创建顺序、索引损坏静默重置、summarize 丢消息、L4 包丢 unresolvedQuestions、Evolver 提示误渲染审计计数并丢弃 impactEvidence、Gate 提示把未读文件标为已验证、深度 retry 推回槽位、fast-retry 复用拒绝提示、提交字段合同三份手写副本漂移、证据段预算挤掉第 3 个文件。修复组织为 28 个可独立提交的包，按“注释 → 本地死代码 → 持久记忆（Store→Consolidator→Episodic→Retriever）→ SessionStore → ActiveContext → Coordinator → L4 包 → ContextWindow → PlanTracker → 策略/nudge → ExplorationTracker → ConversationStore → 提示 → 跨层 fast-retry → 待决事项与跨仓”排序；其中 11 个包可直接实施，17 个包涉及宿主可见行为、公开面、跨仓或待决事项①②③④⑤，需要用户决定。

说明：behaviorChange 中 visible 指宿主或模型可观察的行为/数据变化；凡 visible、public-api、cross-repo 或依赖待决事项的包均标 needsDecision。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 上下文窗口与压缩 | src/agent/context/ContextWindow.ts | system 场景协议消息历史的追加、runtime nudge 替换、L1 截断/L2 合并/L3 读时折叠/L4 摘要替换、投影视图、token 用量与工具结果配额、提交标题保留；同文件 limitToolResult 负责工具结果入历史前的裁剪与 [evidence] 尾注保护。 | ContextWindow 类（append*/compactIfNeeded/compactForProviderInputBudget/compactL4/toProjectedMessages/getToolResultQuota/resolveTokenBudget 静态方法/MODEL_CONTEXT_WINDOWS）、limitToolResult、ContextMessage/CompactionConfig/ProviderInputBudget* 类型（经 @alembic/agent/context 公开）。 | SystemRunContextFactory.createContextWindow；MessageAdapter(ContextWindowAdapter、formatToolResult)；toolReceipt.projectToolReceipt；BudgetController；AgentRuntime（compactForProviderInputBudget、L4 provider）；宿主 DimensionRuntimeBuilder 经工厂间接使用 tokenBudget。 | M2 L4 记忆包；#ai/registry/ModelRegistry；#shared/tokenUtils、observers；agent/utils/toolOutcomes；@alembic/core/logging；env ALEMBIC_AI_PROVIDER。 | needs-fix |
| M2 L4 记忆包 | src/agent/context/l4MemoryPackage.ts | 把 ActiveContext.distill、工具回执、诊断失败状态与近期消息投影为 L4MemoryPackage v1，渲染摘要提示，校验摘要保留关键事实，格式化替换消息。不负责触发 L4 与模型调用。 | buildL4MemoryPackage/renderL4MemoryPackage/validateL4Summary/formatL4MemorySummary 与 L4MemoryPackage(Input) 类型（公开）。 | ContextWindow.compactL4；BudgetController（类型）；AgentRuntime l4MemoryPackageProvider。宿主无直接使用。 | agent/utils/toolOutcomes；ActiveContext.distill 的鸭子类型。 | minor-issues |
| M3 探索生命周期状态机 | src/agent/context/ExplorationTracker.ts<br>src/agent/context/exploration/ExplorationStrategies.ts<br>src/agent/context/exploration/NudgeGenerator.ts<br>src/agent/context/exploration/SignalDetector.ts | ExplorationTracker 持有阶段状态机、轮次/提交/证据/发现计数、退出判定与文本轮处理；ExplorationStrategies 是纯策略叶子（阶段、转换规则、配额函数、PipelineType）；NudgeGenerator 生成每轮一条运行时 nudge 与转换/阶段文本；SignalDetector 判定工具调用是否带来新信息。 | ExplorationTracker.resolve/tick/endRound/onTextResponse/getNudge/getToolChoice/getPhaseContext/rollbackTick/shouldExit/forceTerminal；STRATEGY_ANALYST/STRATEGY_PRODUCER/createGenerateStrategy 与配额函数；NudgeGenerator；SignalDetector/isSearchAction/SEARCH_TOOLS（均公开）。 | SystemRunContextFactory、PipelineStrategy.#resolveStageTracker、ExitController、AgentRuntime（文本路径/每轮 nudge）、toolPipeline/observations、LLMInputAssembly；宿主 DimensionRuntimeBuilder（ExplorationTracker.resolve analyst）。 | M4 计划跟踪；agent/utils/toolOutcomes；tools/runtime/registry(DEPTH_SLOT_KEYS)；#shared/serialization；@alembic/core/events、logging。 | needs-fix |
| M4 计划跟踪 | src/agent/context/exploration/PlanTracker.ts | 单次运行内计划进度：第 1 轮计划征询、周期/偏差 replan（带上限与冷却）、每轮把动作模糊匹配到计划步骤并就地标记完成。计划文本解析与存储归 ActiveContext。 | PlanTracker（checkPlanning/updatePlanProgress/getPlanProgress/getQualityMetrics），公开。 | ExplorationTracker（构造与透传）；AgentRuntime 间接（每轮 updatePlanProgress、getNudge）；LLMInputAssembly（planProgress 进入模型可见上下文）。 | M5 ActiveContext 的计划端口（getPlan/getPlanStepsMutable/getCurrentRoundActions/expectPlan）；ExplorationStrategies 常量；agent/utils/toolOutcomes。 | needs-fix |
| M5 工作记忆 | src/agent/memory/ActiveContext.ts<br>src/agent/memory/MemoryFlushContract.ts | 单个维度 scope 的工作记忆：scratchpad 关键发现、ReAct 轮次、工具观察滑动窗口与压缩 Observation Ledger、计划提取与历史、distill 蒸馏报告、严格链投影绑定；MemoryFlushContract 声明 distill 返回形状 DistilledContext。 | ActiveContext（recordToolCall/startRound/endRound/extractAndSetPlan/expectPlan/getPlan*/buildContext/distill/toJSON/fromJSON/buildObservationMeta 等）、DistilledContext 类型、DimensionFlushManifest、extractHighPriorityFindings（公开）。 | MemoryCoordinator；AgentRuntime；toolPipeline/observations(traceRecord)；PlanTracker；NudgeGenerator；l4MemoryPackage；LLMInputAssembly；宿主 DimensionResultConsumer/SkillConsumer 消费 distill().toolCallSummary 文本。 | #tools/kernel（类型）；agent/production（严格投影类型，反向依赖，随决定⑤）；agent/utils/toolOutcomes；#shared；@alembic/core/logging。 | needs-fix |
| M6 记忆协调与读取策略 | src/agent/memory/MemoryCoordinator.ts<br>src/agent/memory/MemoryPrompt.ts<br>src/agent/memory/MemoryReadPolicy.ts | MemoryCoordinator 管理每个 scope 的 ActiveContext、四层记忆预算与快照、静态/动态记忆 prompt 装配、note_finding 回执、前序证据检索桥接与 SessionStore 代理；MemoryPrompt 是预算纯计算与 persistent section 读取；MemoryReadPolicy 提供共享 deadline、取消、诊断与向量校验。 | MemoryCoordinator（createDimensionScope/getActiveContext/buildDynamicMemoryPrompt/noteFinding/searchEvidence(WithDiagnostics)/allocateBudget 及大量无消费者方法）；allocateMemoryBudget/readPersistentMemorySection；readMemoryValue/memoryReadDeadline/reportMemoryRead/isMemoryVector。 | SystemRunContextFactory（scan 链路不注入 sessionStore）；AgentRuntime（每轮动态记忆）；toolPipeline/observations；AgentStageFactoryRegistry（allocateBudget('producer')）；tools/runtime/handlers/memory.ts 经 MemoryCoordinatorLike 端口；insightAnalyst（直接 readPersistentMemorySection）；宿主 RuntimeInitializer。 | M5 ActiveContext；M7 SessionStore（类型）；#shared/tokenUtils、operation、observers；@alembic/core/logging。 | minor-issues |
| M7 会话存储 | src/agent/memory/SessionStore.ts<br>src/agent/memory/SessionStoreSchema.ts | Bootstrap 会话级跨维度状态：维度报告、按文件证据、跨维度引用、Tier 反思、已提交候选、只读工具缓存、checkpoint 存取与 JSON 快照，并为后续维度渲染跨维度上下文；SessionStoreSchema 负责快照边界校验。 | SessionStore（storeDimensionReport/addDimensionDigest/addTierReflection/buildContextForDimension/getRelevantReflections/searchEvidence/toJSON/fromJSON/saveCheckpoint/loadCheckpoint/dispose 等）、validateSessionStoreShape、SessionStoreSerialized（公开）。 | 宿主 RuntimeInitializer（创建）、DimensionResultConsumer、TierReflectionConsumer、DimensionRestoreState、SessionResultConsumer；MemoryCoordinator；EpisodicConsolidator（toJSON 读反思）；insightAnalyst/insightPreset（buildContextForDimension）。 | @alembic/core/events(timerRegistry)、io、logging；#shared/serialization、tokenUtils、observers；node:fs。 | needs-fix |
| M8 持久语义记忆存储与检索 | src/agent/memory/PersistentMemory.ts<br>src/agent/memory/MemoryStore.ts<br>src/agent/memory/MemoryRetriever.ts<br>src/agent/memory/MemoryEmbeddingStore.ts | PersistentMemory 是 façade；MemoryStore 拥有 semantic_memories 表的同步 SQL 读写、相似候选、compact 与容量淘汰；MemoryRetriever 拥有 recency×importance×relevance 打分、混合向量相关性、prompt section 渲染与旧 Memory.js 兼容入口；MemoryEmbeddingStore 是向量 JSON sidecar。 | PersistentMemory、MemoryStore/MemoryStoreWriteError/schema tripwire、MemoryRetriever、MemoryEmbeddingStore（均经 @alembic/agent/memory 公开）。 | 宿主 RuntimeInitializer（带 embeddingFn+profileId）、CompletionSteps（无 embeddingFn/profileId 的兜底实例）；insightAnalyst（toPromptSection）；M9 固化器；MemoryCoordinator（无生产调用的 append/toPromptSection）。 | @alembic/core/memory、search；MemoryReadPolicy；#shared/tokenUtils。 | needs-fix |
| M9 记忆固化 | src/agent/memory/MemoryConsolidator.ts<br>src/agent/memory/EpisodicConsolidator.ts | EpisodicConsolidator 从 SessionStore 规则化提取候选（findings、Tier 反思、analysisText 正则）；MemoryConsolidator 在单事务内做代际清理、矛盾替换、UPDATE/MERGE/ADD 与容量淘汰，另含 legacy 迁移。 | EpisodicConsolidator（经 @alembic/agent/domain 公开）；MemoryConsolidator（经 @alembic/agent/memory 公开）；PersistentMemory.consolidate/migrateFromLegacy 委托。 | 宿主 CompletionSteps.consolidateSemanticMemory（clearPrevious:true，bootstrap 完成后）；PersistentMemory。 | M8 MemoryStore；SessionStore 的结构化端口；#shared/observers。 | needs-fix |
| M10 对话持久化 | src/agent/context/ConversationStore.ts | Dashboard 对话 JSONL 与 index.json 索引的读写、按 token 预算裁剪历史、可选 AI 摘要与过期清理。 | ConversationStore（create/load/append/summarize/list/delete/cleanup/estimateTokens），公开。 | 宿主 ../Alembic/lib/http/routes/ai.ts（POST /api/v1/ai/chat 只用 create/load/append）；MemoryCoordinator 的 conversationLog 端口（生产无人注入）。 | node:fs/path/crypto；@alembic/core/io、logging；#shared/tokenUtils、observers。 | needs-fix |
| M11 Analyst/Gate/Evolver 提示 | src/agent/prompts/insightAnalyst.ts<br>src/agent/prompts/insightGate.ts<br>src/agent/prompts/insightEvolver.ts | Analyst 系统提示、静态与动态预算、buildAnalystPrompt 分段装配；质量门打回后的 retry/record repair/summary rewrite 提示；Evolution 系统提示与 buildEvolverPrompt。 | ANALYST_SYSTEM_PROMPT/ANALYST_BUDGET/computeAnalystBudget/computeModuleAnalystBudget/buildAnalystPrompt/ANALYST_TOOLS；buildRetryPrompt/buildRecordRepairPrompt/buildSummaryRewritePrompt；EVOLVER_*、buildEvolverPrompt（经 @alembic/agent/prompts 公开）。 | insightPreset、evolutionPreset、evaluation/stageBuilders、PipelineStrategy（repair/rewrite）、ScopedModuleMiningAgentRun、AgentStageFactoryRegistry；宿主 DimensionRuntimeBuilder 只用 computeAnalystBudget。 | M6 MemoryPrompt/MemoryReadPolicy；M7 SessionStore（结构化端口）；evaluation/qualityGates；@alembic/core/dimensions、knowledge。 | needs-fix |
| M12 Producer/Scan 提示 | src/agent/prompts/insightProducer.ts<br>src/agent/prompts/producerFindings.ts<br>src/agent/prompts/producerRetry.ts<br>src/agent/prompts/scanPrompts.ts | 冷启动 Producer 系统提示与 v1/v2 用户提示、可逐字复制证据段 buildCodeContextSection（scan 复用）、发现分流投影、提交重试提示、scan extract/summarize 提示与 fallback。 | PRODUCER_SYSTEM_PROMPT/PRODUCER_BUDGET/PRODUCER_TOOLS/buildProducerPrompt/buildProducerPromptV2/buildCodeContextSection；buildProducerFindingsSection；buildProducerRetryPrompt；SCAN_TASK_CONFIGS 等。 | insightPreset（produce）、evaluation/stageBuilders（scan produce/retry）、AgentStageFactoryRegistry、ScanAgentRun；宿主 /extract、/summarize、ModuleService 间接。 | @alembic/core/knowledge（renderGuidance、describeSubmitToolFields）；tools/runtime/recipeProductionContract；agent/evidence/EvidenceCollector；agent/utils/toolOutcomes。 | needs-fix |
| M13 子路径 barrel | src/agent/context/index.ts<br>src/agent/memory/index.ts<br>src/agent/prompts/index.ts | @alembic/agent/context、/memory、/prompts 三个冻结公开子路径的再导出，不含逻辑。 | 见 config/agent-public-api-signatures.json 对应子路径。 | src/index.ts 根 facade；package.json exports；宿主 ai.ts、DimensionRuntimeBuilder、RuntimeInitializer、CompletionSteps 等。 | 各自目录下实现文件；prompts/index 另再导出 evaluation 的 10 个符号。 | minor-issues |

### 模块备注

- **M1 上下文窗口与压缩**：L3 折叠会把 L4 记忆摘要藏出投影（C01），L1 截断切碎证据尾注（C02）；L4 有两个互不知情的开关（C05）；模型窗口数据与 ModelRegistry 两份（C06）。limitToolResult 与窗口状态无关，可拆成独立归一化模块（导出名不变）。toMessages() 返回可变内部数组，compactL4 已为此付出 JSON 快照防御成本。
- **M2 L4 记忆包**：默认生产中 L4 关闭（env ALEMBIC_AGENT_ENABLE_L4_COMPACTION），影响面限于显式开启的运行；开启后中文摘要误拒会经 BudgetController 升级为 hardStop（C49）。evidence/explorationLog 输入目前只有测试使用，去留随决定①。
- **M3 探索生命周期状态机**：文本轮可连续两次转换并吞掉转换 nudge（C10）；终结/收敛指令在 Tracker、NudgeGenerator、AgentRuntime 三处副本已漂移（C11）；analyst RECORD 配额在无文件台账时不可达（C12）；零证据时发收敛 nudge（C13）。bootstrap 生成策略生产不可达（决定②④）。策略对象是未冻结的模块级单例；transitions 以字符串键描述，拼写错误会静默失效。
- **M4 计划跟踪**：deviationScore 实为未完成比例，按计划推进也在第 3 轮触发偏差 replan（C16）；匹配回退过宽/过严且把记录类动作计为偏离（C17）。计划状态所有权在 ActiveContext、PlanTracker、NudgeGenerator 三处分裂；ActiveTrace 与 ExplorationTrace 是同一端口的两份定义（C19）。
- **M5 工作记忆**：压缩策略不拆 envelope（C21，high），本地 envelope 守卫弱于 kernel 版本；计划提取授权永不过期、拒绝 1 步计划（C22）。旧 RT/WM 兼容入口、lightweight、fromJSON、严格投影与 DimensionFlushManifest 无生产消费者（决定②④⑤）。两个 totalObservations 语义不同并存于 distill 结果。
- **M6 记忆协调与读取策略**：隐式 scope 回退无诊断（C40）；get_previous_evidence 在 scan 链路无日志地降级（C25）；allocateBudget 清空所有 scope 快照（C39，生产不可达）。persistent 记忆生产只走 insightAnalyst 直读路径，与 Coordinator 静态装配是两套预算模型。tools/kernel 的 MemoryCoordinatorLike 是同一端口的第二份形状，缺类型兼容断言。
- **M7 会话存储**：构造期全局 interval 泄漏（C41，high）；续跑路径 digest 被整代清空（C42）；addDimensionDigest/addTierReflection 不过 schema（C43）；面向本维度的 crossRefs 与反思排在尾部被截断（C44）。与宿主 DimensionContext 双写同一跨维度状态（决定③）；缓存子系统生产恒空（决定①）。
- **M8 持久语义记忆存储与检索**：无 token 文本相似度判 1.0（C30）、候选窗口 50 行（C29）、向量 sidecar 生产无写入者却每次付 query embedding（C36）、无 query 排序自强化（C38）、未绑定 profile 实例覆盖已绑定 sidecar（C37）。MemoryStore 是 Core MemoryRepository 之外的第二套实现（RC6 SD-4 待决）；检索与去重用两套分词。
- **M9 记忆固化**：0 候选整代清空（C26，high）、矛盾检测误报（C27）、候选契约与元数据丢弃（C28）、MERGE 截断丢新内容（C31）。“近重复处理”在 MemoryConsolidator 与 MemoryRetriever.append 各一套；compact/enforceCapacity 调用分散在三个文件；EpisodicConsolidator 与其余 memory 类分属两个公开子路径。
- **M10 对话持久化**：淘汰按创建顺序删除活跃对话（C45）、索引损坏静默重置（C46）、append 未知 id 留孤儿（C47）、summarize 丢消息（C48）。是否属于 Agent context 层存在边界争议（U34-F15，uncertain，待用户决定）。
- **M11 Analyst/Gate/Evolver 提示**：Evolver 把审计计数渲染成百分比并丢弃 impactEvidence（C52）；Gate 提示把未读路径标为已验证（C54）；深度 retry 推回四槽（C55）；recall(tags:finding) 必然空返回（C53）。note_finding 要求在 5 处重复；ANALYST_TOOLS/EVOLVER_TOOLS 是与真实工具集漂移的死常量。
- **M12 Producer/Scan 提示**：fast-retry 复用拒绝专用提示（C58，修复点在 PipelineStrategy）；提交字段合同三份副本漂移（C59）；证据段预算挤掉第 3 个文件（C60）。buildCodeContextSection 被 scan 共用却放在 insight 专属文件；PRODUCER_SYSTEM_PROMPT 完全替换 GenerateProduce 片段，两份文案口径相反。
- **M13 子路径 barrel**：memory 子路径不导出 Finding/DimensionDigest/TierReflection 等数据类型，宿主只能 Parameters<typeof> 强转（C66）；prompts/index 注释“11 个符号”与实际 10 个不符（C09）。大量再导出符号无宿主消费者，收窄随决定②。

### 职责调整建议

- 工具语义分类有多份副本：ExplorationTracker.isEvidenceToolCall、SignalDetector 的工具分支与 SEARCH_TOOLS、PlanTracker 的语义回退、NudgeGenerator 与 onTextResponse 中硬编码的 code/graph/terminal/note_finding 工具名。建议集中到 tools/catalog（或 agent 内单一分类函数），nudge 文本按宿主实际可用工具生成，避免未接线的 graph 被引导调用。
- 计划状态所有权分裂：ActiveContext 负责解析、存储与 expectPlan 授权并暴露可变步骤引用，PlanTracker 负责授权时机与进度并就地改写步骤，NudgeGenerator 的反思 nudge 又诱导编号列表输出。修 C16/C17/C22 时应约定一个计划端口（含“可计入计划的探索动作”判定），R06 登记的可变 seam 保持但不再扩散。
- 终结/收敛/转换指令应以 NudgeGenerator 为唯一来源：ExplorationTracker.onTextResponse 的内联文本、AgentRuntime digestNudge、forcedSummary 的“对齐”注释都改为调用它；note_finding 要求在 insightAnalyst §5、ANALYST_SYSTEM_PROMPT、insightGate 两处与 GenerateAnalyze 片段重复 5 处，建议抽共享片段。
- 工具结果 envelope 拆包应统一走 agent/utils/toolOutcomes.readToolObservation 与 kernel isToolResultEnvelope；ActiveContext 压缩策略是唯一没拆包的消费者（C21）。
- 近重复处理有两套：MemoryConsolidator.consolidate 与 MemoryRetriever.append 各自实现阈值与 access_count 写法，且检索与去重用两套分词（Core tokenizeForSimilarity vs MemoryRetriever.#tokenizeWords）。建议收敛到 MemoryStore 或 MemoryConsolidator 的单一方法，并统一“无 token”语义。
- compact/enforceCapacity 的调用时机分散在 EpisodicConsolidator（事务外 compact）、MemoryConsolidator（事务内）、MemoryStore 三处，应集中由 MemoryConsolidator 决定。
- persistent 记忆有两套预算模型：生产走 insightAnalyst 直接 readPersistentMemorySection，MemoryCoordinator 的静态装配与四层预算无生产调用方。决定②时二选一，保留则统一到同一路径。
- SessionStore 与宿主 DimensionContext 双写同一份跨维度状态（digest、candidates、上下文渲染），且首跑与续跑写入顺序相反（C42 的根因）。双写去留属决定③；短期在 SessionStore 内提供单一维度 upsert 入口并区分“未提供”与“清空”。
- SessionStore 写入口校验强度不一（C43）：SessionStoreSchema 应导出 digest/reflection/candidate/finding 单项校验器供所有写入口复用。
- EpisodicConsolidator 经 @alembic/agent/domain 公开，其余 memory 类经 @alembic/agent/memory 公开，宿主需同时导入两个子路径并做类型断言；可在决定②时由 memory 子路径提供“从 SessionStore 固化”的单一入口。
- buildCodeContextSection 被冷启动与 scan 共用却定义在 insight 专属的 insightProducer.ts，建议仿照 producerFindings.ts 抽到共享文件（如 producerEvidence.ts），scan 调用同时传 knownSummaries 与冷启动一致。
- 提交字段合同应以 Core describeSubmitToolFields/renderGuidance 为单一来源：producerRetry 与 scanPrompts 的手写清单改为复用（C59）；PRODUCER_SYSTEM_PROMPT 完全替换 GenerateProduce 片段，两份文案口径相反，应确定一份权威。
- limitToolResult 与 V1 搜索/文件裁剪与 ContextWindow 状态无关，可拆为独立归一化模块（导出名不变），并与 L1 共用保尾注截断辅助函数。
- L4 开关分属 ContextWindow（enableL4LLM）与 BudgetController（env），应收敛为一个（C05）。
- tools/kernel/registry.ts 的 MemoryCoordinatorLike/MemoryNoteFindingResult 与 MemoryCoordinator.ts 是同一端口的两份形状，应加类型兼容断言测试防漂移。
- MemoryFlushContract 与 ActiveContext 从 agent/production type-import 严格投影类型，形成 memory→production 反向依赖，归属随决定⑤调整。
- hasRemainingProducerSubmits 在 ExplorationTracker 与 ExplorationStrategies 各一份且对非 producer 管线答案相反，建议合并为以 pipelineType 为显式参数的单一函数；STRATEGY_ANALYST/STRATEGY_PRODUCER 应 Object.freeze，transitions 键与 phases 应收窄为 ExplorationPhase 字面量类型。
- ConversationStore 的 [对话摘要]/[上下文截断] 以 role='system' 返回，而 AgentRuntime #initLoop 把非 assistant 历史都当 user 追加，两侧应约定标记角色语义；对话持久化是否属于 Agent context 层见 uncertainFindings（U34-F15）。
- MessageAdapter 基类 compactForProviderInputBudget 默认实现返回 beforeProjectedTokens:0，与 ContextWindow 口径不一致（属 runtime 层单元确认）。

## 问题清单（66 条：high 3 / medium 30 / low 33）

| ID | 严重度 | 标题 | 发现 | 影响 | 需决定 |
|---|---|---|---|---|---|
| C21 | high | ActiveContext 观察压缩策略按裸结果编写，生产传入 ToolResultEnvelope，toolCallSummary/Observation Ledger 变成 envelope 元数据噪声；本地 envelope 守卫弱于 kernel 版本 | U37-F1, U37-F9 | visible | 是 |
| C26 | high | EpisodicConsolidator 在候选为空时仍以 clearPrevious 整代清空上一代 bootstrap 语义记忆，且无告警 | U38-F1 | visible | 是 |
| C41 | high | SessionStore 构造函数无条件注册闭包持有 this 的全局清理 interval，宿主从不 dispose，长驻进程每次 generate 泄漏一个完整会话存储 | U41-F1 | internal | 否 |
| C01 | medium | L4 记忆摘要位于 index 1，后续 L3 折叠会把它归入折叠区并从投影中消失 | U33-F1 | internal | 否 |
| C02 | medium | L1 截断旧工具结果不保护 [evidence] 尾注，台账 E-id 被切碎或丢失 | U33-F2 | internal | 否 |
| C10 | medium | 文本轮阶段转换：同一轮 endRound 与 onTextResponse 可连续转换两次（VERIFY 零轮被跳过），且文本触发的非终结转换不给转换 nudge | U34-F1, U34-F2 | visible | 是 |
| C11 | medium | 终结/收敛 nudge 文本没有单源：Tracker、NudgeGenerator、AgentRuntime 三份副本已漂移，PRODUCE 收敛要求输出 JSON 与 producer/scan 的 Markdown 契约冲突 | U34-F3, U35-F8 | visible | 是 |
| C12 | medium | analyst VERIFY→RECORD 按原始发现数放行，RECORD→SUMMARIZE 按已核实配额收口；台账无文件条目时配额下限仍为 3，RECORD 空转到 maxIterations | U35-F1 | visible | 是 |
| C13 | medium | analyst 的 convergence nudge 只可能在零代码证据时触发，却宣称“已充分探索”，与 toolChoice=required 和 Tracker 拒收文本相矛盾；停滞反思每轮叠加 | U35-F4 | visible | 是 |
| C16 | medium | PlanTracker 的 deviationScore 实为“未完成比例”，按计划推进的运行在第 3 轮就收到“计划偏差检查”并耗尽 replan 配额 | U36-F1 | visible | 是 |
| C17 | medium | 计划步骤匹配与偏离归属失准：语义回退过宽（code.search 完成“总结分析发现”、单字“类”/read 子串）、文件目标抽取把 Node.js/e.g 当文件、记录类与失败动作被计为偏离 | U36-F2, U36-F3, U36-F4 | internal | 否 |
| C22 | medium | 计划提取：expectPlan 授权永不过期，后续反思回答可覆盖计划；解析器拒绝提示词允许的 1 步计划和空行分隔列表 | U37-F2, U37-F3 | internal | 否 |
| C27 | medium | 矛盾检测只看“一方含否定词 + 共享 2 个词”，把一致的发现互相覆盖，且替换时错配来源元数据 | U38-F2 | visible | 是 |
| C28 | medium | CandidateMemory 契约不归一：未声明 ADD 实际写入的来源字段，UPDATE/MERGE/替换丢弃 tags/relatedEntities/sourceDimension/sourceEvidence；无 type 候选在矛盾检测、相似检索、写入三处使用不同缺省类型 | U38-F4, U38-F9 | internal | 否 |
| C29 | medium | 相似候选窗口写死为最近更新的 50 行，一次 bootstrap 固化数百候选时去重与矛盾检测失效，append 去重同样受影响 | U38-F3, U40-F2 | visible | 是 |
| C30 | medium | computeSimilarity 在两段文本都没有 token（西里尔文、韩文、假名、纯符号）时返回 1.0，新记忆被判为重复而静默丢弃 | U40-F1 | visible | 是 |
| C31 | medium | MERGE 截断到 500 字时把新候选整段丢弃，却仍计入 merged | U38-F5 | visible | 是 |
| C36 | medium | 向量 sidecar 在生产中没有写入者，但每次带 query 的 persistent 读取仍先发起一次 query embedding（计费、占用读取 deadline），结果从不参与打分 | U39-F2, U40-F3 | cross-repo | 是 |
| C38 | medium | 无 query 渲染分支按无上限 access_count 排序并对注入行 touchAccess，形成自我强化的固定 top-N | U40-F4 | internal | 否 |
| C40 | medium | scopeId 缺省时静默回退到“最近创建的 scope”，多维度共享同一实例时 finding 或动态记忆会写到别的维度 | U39-F4 | visible | 是 |
| C42 | medium | storeDimensionReport 在 input 不带 digest 时整代清空已有 digest 与其 crossRefs，断点续跑（先 digest 后报告）丢失 digest | U41-F2 | visible | 是 |
| C43 | medium | SessionStore 写入口校验强度不一致：addDimensionDigest/addTierReflection 绕过 schema（AI 产出的对象值渲染成 [object Object]，续跑无报告分支抛 TypeError，产生自身 fromJSON 会拒绝的状态）；快照校验对错误类型字段静默填默认值 | U41-F3, U41-F8 | visible | 是 |
| C44 | medium | 面向当前维度的跨维度建议与 Tier 反思排在会话上下文末尾，按 1400 token 尾部截断时最先被裁掉 | U41-F4, U42-F6 | internal | 否 |
| C45 | medium | ConversationStore 超过 100 个对话时按创建顺序淘汰，会删除仍在使用的对话历史文件 | U34-F4 | visible | 是 |
| C46 | medium | 索引 JSON 解析失败被静默当作空索引，下一次写入永久丢失全部条目并留下孤儿文件；无 WriteZone 时 writeFileSync 非原子 | U34-F5 | internal | 否 |
| C48 | medium | ConversationStore.summarize 只把前 4000 字符交给模型，却删除全部待摘要消息（最近的待摘要消息最先丢失） | U34-F7 | public-api | 是 |
| C50 | medium | L4 包归一化了 unresolvedQuestions，但渲染与校验都不使用，L4 替换历史后被静默丢弃 | U35-F5 | internal | 否 |
| C52 | medium | Evolver 提示与 Core 审计/影响证据契约不对齐：symbolsAlive/codeFilesExist 是计数却按比例 ×100 渲染（100%/200%），增量 rescan 传入的 impactEvidence 被整体丢弃 | U42-F1, U42-F2 | internal | 否 |
| C54 | medium | summary_rewrite/record_repair 提示把含文本提及与搜索命中的 referencedFiles 标为“已验证文件” | U42-F4 | internal | 否 |
| C55 | medium | 深度缺口 retry 文案把门控通用指令当作“维度名”列出并要求回到四个深度槽，与门控双轨（自由叙述）设计冲突 | U42-F5 | internal | 否 |
| C58 | medium | PipelineStrategy fast-retry（超时零工具）复用拒绝专用的 retryPromptBuilder：Producer 收到“你的 0 个提交被拒绝了”且不含任何发现与证据 | U43-F1 | visible | 是 |
| C59 | medium | Producer/Scan 提交字段合同存在三份手写副本并已漂移：重试提示要求 content.pattern（会触发 SNIPPET_MISMATCH 硬拒）且漏 whenClause/dontClause；scan extract 来源示例是无行号裸路径；summarize 要求优先 pattern 却不提 scope:narrow；系统提示把祈使动词等软规则写成必拒 | U43-F2, U43-F4, U43-F5, U43-F8 | internal | 否 |
| C60 | medium | buildCodeContextSection 的 1600 字符预算通常只容下 2 个满额文件，其余证据文件的引用与可复制 coreCode 被静默丢弃 | U43-F3 | internal | 否 |
| C03 | low | compactL4 在 provider 因 abort 抛错时返回 failed 而非 cancelled，取消被计为 L4 失败 | U33-F3 | internal | 否 |
| C04 | low | compactIfNeeded 入口用 session 压力融合用量，逐级升级只看投影用量，session 压力最多推动 L1 | U33-F4 | internal | 否 |
| C05 | low | L4 存在两个互不知情的开关：CompactionConfig.enableL4LLM 只影响 needsL4Compaction，真正执行权在 BudgetController 的环境变量 | U33-F6 | visible | 是 |
| C06 | low | resolveTokenBudget 在工厂不传 provider 时读 env（可能为 auto/别名），registry 查找落空后静默回退到重复的正则表 | U33-F8 | visible | 是 |
| C07 | low | snipHeadTail 在收缩 keepHead/safeTail 之前计算 omitted，审计 marker 的省略字数偏小 | U33-F9 | internal | 否 |
| C08 | low | limitSearchResult 字符串/非对象分支不可达且末尾仍纯头截断；limitFileContent 单行超长时正文全丢 | U33-F10 | internal | 否 |
| C09 | low | 多文件注释与实现漂移（预算档位、阈值、自动摘要、无状态声明、V2 标签、步骤编号、残缺 JSDoc、符号计数等） | U33-F7, U34-F14, U35-F10, U36-F10, U38-F12, U39-F8, U41-F10, U42-F11, U43-F10 | none | 否 |
| C14 | low | rollbackTick 不感知同一 tick 内的阶段转换，phaseRounds 变为 -1 | U34-F9 | internal | 否 |
| C15 | low | endRound(skipped) 早返回前不重置 #currentRoundHasSearch，搜索标记泄漏到下一轮；signalBus 选项无人传入 | U34-F13 | internal | 否 |
| C18 | low | replan 触发成立但被上限/后段/冷却抑制时静默返回 null | U36-F5 | internal | 否 |
| C19 | low | ActiveTrace 与 ExplorationTrace 重复定义同一 trace 端口且字段不一致，靠三处 as 强转衔接 | U36-F9 | none | 否 |
| C20 | low | SignalDetector 的 graph 信号读取 className/protocolName/name 别名，成功的 graph 调用必带 entity，别名分支不可达 | U36-F7 | none | 否 |
| C23 | low | 批量读取中部分失败的文件不进入 Observation Ledger 的 failureSet，'Attempted read' 分支不可达 | U37-F10 | internal | 否 |
| C24 | low | buildObservationMeta 对每次完整结果做 JSON.stringify 只为无人读取的 resultSize；search keyFact 对 envelope 恒为 '?' | U37-F8 | internal | 否 |
| C25 | low | 多处静默 catch 与无诊断降级（违反仓库 catch/日志规则）：对话历史读取、L4 蒸馏、观察压缩与 ledger 跳过、scan 链路 get_previous_evidence 降级、Coordinator 缓存/摘要、persistent 读取错误类别、touchAccess/safeParseJSON | U34-F10, U35-F7, U37-F4, U39-F1, U39-F7, U39-F11, U40-F6 | internal | 否 |
| C32 | low | replaced（覆盖已有记忆次数）不出现在汇总日志与 EpisodicConsolidator 返回值中 | U38-F8 | internal | 否 |
| C33 | low | EpisodicConsolidator 的结构化端口冗余：不可达字符串 finding 分支、未用的 clearBootstrapMemories 成员、恒真开关、单元素批量 API，以及为读 tierReflections 深拷贝整个 SessionStore | U38-F10, U38-F11 | internal | 否 |
| C34 | low | compact 的 archived 计数把已在下限 1 的行反复计入；façade 注释称 compact 做容量控制 | U40-F7 | internal | 否 |
| C35 | low | 会删除或改写持久数据、影响 prompt 的关键分支缺少回归测试（MERGE/UPDATE、容量淘汰、遗忘/归档、候选窗口、并行 scope 预算、隐式 scope、证据降级、无 profile sidecar、Evolver 渲染与 Analyst 预算档位、rescan 小节） | U38-F13, U39-F12, U40-F9, U42-F10 | none | 否 |
| C37 | low | MemoryEmbeddingStore 绑定语义不一致：未绑定 profile 的实例静默加载并在写回时去掉已绑定 sidecar 的 profileId；has/getMissingIds 只按 id 判断，与 get(id,content) 的正文绑定语义不一致 | U39-F5, U39-F10 | visible | 是 |
| C39 | low | allocateBudget 改写会话全局模式并清空所有 scope 的预算快照，与“每个 scope 独立快照”的承诺冲突 | U39-F3 | internal | 否 |
| C47 | low | append 对不在索引中的 conversationId 照写文件但不登记，产生永不清理的孤儿文件且无日志 | U34-F6 | internal | 否 |
| C49 | low | validateL4Summary 的分词与失败针对中文摘要误拒、对平凡英文词（true）误接受；开启 L4 时误拒累积会触发 BudgetController hardStop | U35-F2 | internal | 否 |
| C51 | low | L4 工具摘要同时拼接 ActiveContext 蒸馏摘要与原始回执后取最后 12 条，蒸馏摘要在生产中总被挤掉 | U35-F6 | internal | 否 |
| C53 | low | Analyst 提示让模型用 memory.recall(tags:['finding']) 回顾已记录发现，但 note_finding 不写入该存储，必然空返回 | U42-F3 | internal | 否 |
| C56 | low | Analyst 代码实体图谱段生产不可达，失败静默吞掉且无超时；abort 短路无诊断；系统提示仍让模型优先使用注入的 codeEntityGraph | U42-F7 | internal | 是 |
| C57 | low | 静态 ANALYST_BUDGET 与 computeAnalystBudget 对同一 24 轮基线使用两套每轮 token 估算（345.6k vs 216k） | U42-F9 | public-api | 是 |
| C61 | low | 文档证据被整体降级为“无行号、绝不可用作 sourceRefs”，与同一提示的检索画像契约允许文档精确引用作 provenance 矛盾 | U43-F6 | internal | 否 |
| C62 | low | producerFindings 的未核实判定正则把“无台账运行”标记也算作 unverified，与 note_finding“无台账不参与判定”的语义冲突 | U43-F7 | internal | 否 |
| C63 | low | 公开面上无生产消费者的 API 与兼容路径：bootstrap 生成策略与未知策略静默回退、ConversationStore summarize/list/delete/cleanup、PlanTracker/ExplorationTracker.getQualityMetrics、SEARCH_TOOLS、ActiveContext 旧 RT/WM 入口/lightweight/fromJSON、legacy 迁移、MemoryCoordinator 十余个生命周期方法、DimensionFlushManifest/extractHighPriorityFindings、ProjectSemanticMemory 别名、SessionStore checkpoint 与多个读取方法、ANALYST/EVOLVER/PRODUCER_TOOLS、buildProducerPrompt v1 | U34-F11, U34-F12, U35-F9, U36-F6, U36-F8, U37-F5, U37-F6, U38-F6, U38-F7, U39-F6, U39-F9, U40-F8, U41-F6, U41-F7, U42-F8, U43-F9 | public-api | 是 |
| C64 | low | SessionStore 只读工具缓存子系统在生产中不可达（recordObservation 因 cacheHit 恒为 true 从不写入，kernel getCachedResult 只有类型），却驱动了 C41 的定时器 | U41-F5 | public-api | 是 |
| C65 | low | 严格分析上下文绑定（bindStrictAnalysisContext、distill/toJSON 严格分支、analysisArtifact strictColdStart）没有生产写入方，只由测试驱动 | U37-F7 | cross-repo | 是 |
| C66 | low | memory 子路径不导出 SessionStore 的输入输出数据类型（Finding、DimensionDigest、TierReflection、DimensionReportInput 等），宿主只能用 Parameters<typeof ...> 强转，掩盖了 digest 未校验的漂移 | U41-F9 | public-api | 是 |

### 问题详情

#### C21 [high] ActiveContext 观察压缩策略按裸结果编写，生产传入 ToolResultEnvelope，toolCallSummary/Observation Ledger 变成 envelope 元数据噪声；本地 envelope 守卫弱于 kernel 版本

- 发现：U37-F1, U37-F9
- 根因：runtimeBridge 总是设置 metadata.envelope，traceRecord 以 meta.envelope||result 调 recordToolCall；#compressObservation 不拆包直接交给 TOOL_COMPRESS_STRATEGIES/defaultCompress（同文件 buildObservationMeta、#extractObservationLedgerItems 都显式拆包）；文件内自写的 isToolResultEnvelope 只查三个字符串字段。distill().toolCallSummary 是跨仓契约，宿主 DimensionResultConsumer/SkillConsumer 直接拼进文本。
- 涉及文件：src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryFlushContract.ts, test/ActiveContext.test.ts
- 修复：抽私有 helper：先用 #tools/kernel 的 isToolResultEnvelope（删除本地弱守卫）拆包，payload=structuredContent??text，交给策略或 defaultCompress；env.ok===false 时加 [status] 前缀；code 策略同时覆盖结构化 payload 与纯文本首行；策略异常 catch 改 catch(err: unknown) 并留诊断。在 MemoryFlushContract 注明 toolCallSummary 每项为人类可读摘要。补以 envelope 输入断言 toolCallSummary 不含 callId/startedAt 且含匹配/文件信息、graph 含类名的测试，并确认真实信封能通过严格守卫。
- 对外影响：visible；需用户决定：是
- 决定问题：修复后宿主 SessionStore 与 DimensionResultConsumer/SkillConsumer 拼接的 toolCallSummary 从元数据噪声变为真实摘要（宿主无需改代码），是否接受这一宿主可见内容变化？

#### C26 [high] EpisodicConsolidator 在候选为空时仍以 clearPrevious 整代清空上一代 bootstrap 语义记忆，且无告警

- 发现：U38-F1
- 根因：EpisodicConsolidator.consolidate 不看 allCandidates.length 就传 clearPreviousBootstrap:true，MemoryConsolidator 在事务内无条件 DELETE；第 165 行“失败保留上一代”的保护只覆盖抛异常，不覆盖“提取成功但为空”。宿主 CompletionSteps 在每次非 rescan bootstrap 后都调用。
- 涉及文件：src/agent/memory/EpisodicConsolidator.ts, src/agent/memory/MemoryConsolidator.ts, test/memory-context.test.ts
- 修复：clearPrevious 且 allCandidates.length===0 时不传 clearPreviousBootstrap（保留 compact），记 warn '[Consolidator] clearPrevious skipped: 0 candidates extracted, previous bootstrap generation retained'，返回 clearSkipped:true；可选在 MemoryConsolidator 对同条件短路作双保险并把清除日志提升为 info 带删除条数。补空 SessionStore+clearPrevious 保留旧代的 RED 用例（需 Node 22 环境运行）。“仅少数维度成功时是否替换”是产品决定，不在本修复。
- 对外影响：visible；需用户决定：是
- 决定问题：0 候选时保留上一代 bootstrap 记忆（宿主可见：空跑不再抹掉历史记忆），是否同意？另外“只有部分维度成功时是否允许整代替换”需要产品决定，是否另立需求？

#### C41 [high] SessionStore 构造函数无条件注册闭包持有 this 的全局清理 interval，宿主从不 dispose，长驻进程每次 generate 泄漏一个完整会话存储

- 发现：U41-F1
- 根因：默认 ttlMs=30min、cleanupIntervalMs=5min 下必然注册 'SessionStore/cleanup'；Core TimerRegistry 把 handle 存入实例级 Map 只 unref 不移除；MemoryCoordinator.dispose 只置空引用。而该 timer 服务的缓存在生产中从不写入（C64）。
- 涉及文件：src/agent/memory/SessionStore.ts, test/memory-context.test.ts
- 修复：构造期不再创建 interval：仅调用方显式传 cleanupIntervalMs>0 时才注册（注释说明默认惰性清扫原因）；cacheToolResult 写入前顺带 #evictExpired()，getCachedResult 的 TTL 判断不变；可选让显式 timer 闭包经 WeakRef 持有。补“默认构造后 timerRegistry.diagnostics() 无 SessionStore/cleanup、构造多个实例不新增条目”RED 用例。宿主在 generate 结束时 dispose 属跨仓（P28）。
- 对外影响：internal；需用户决定：否

#### C01 [medium] L4 记忆摘要位于 index 1，后续 L3 折叠会把它归入折叠区并从投影中消失

- 发现：U33-F1
- 根因：toProjectedMessages 把 slice(1, collapseThreshold) 整段折叠，没有像 L2 那样保护 metadata.kind 的运行记忆消息；L4 成功后 #collapseThreshold 重置，下一次 L3 就把摘要折叠掉。
- 涉及文件：src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：toProjectedMessages 中把折叠区内 metadata.kind==='l4_memory_summary' 的消息原样保留在 messages[0] 之后、折叠摘要之前，不计入 toolRounds；或让 #compactL3Collapse 的折叠起点落在摘要之后。补“L4 → 追加 ≥10 轮 → provider 预算压缩 → 投影仍含摘要”回归。
- 对外影响：internal；需用户决定：否

#### C02 [medium] L1 截断旧工具结果不保护 [evidence] 尾注，台账 E-id 被切碎或丢失

- 发现：U33-F2
- 根因：尾注保护只在 limitToolResult 入口实现；#compactL1 直接调 snipHeadTail(content,500)，原地改写 #messages，后续投影无法恢复。
- 涉及文件：src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：把 limitToolResult 的“摘尾注（封顶 800）→ 正文按 max(200,budget-annotation) 截断 → 接回尾注”抽成模块内辅助函数，#compactL1 改用它；确认二次 L1 时尾注仍能被 EVIDENCE_TAIL_RE 匹配（幂等）。补 L1+尾注、provider 预算下倒数第二轮保留尾注两条用例。
- 对外影响：internal；需用户决定：否

#### C10 [medium] 文本轮阶段转换：同一轮 endRound 与 onTextResponse 可连续转换两次（VERIFY 零轮被跳过），且文本触发的非终结转换不给转换 nudge

- 发现：U34-F1, U34-F2
- 根因：Tracker 没有“本轮已转换”标记，onTextResponse 不知道 endRound 刚转换过；AgentRuntime 文本路径（AgentRuntime.ts:1812）丢弃 endRound 返回的 phase_transition nudge，onTextResponse 的非终结转换又在阶段分支落空时返回 nudge=null。
- 涉及文件：src/agent/context/ExplorationTracker.ts, src/agent/runtime/AgentRuntime.ts, test/ExplorationStrategies.test.ts
- 修复：在 #transitionTo 记录本轮转换标记（tick 清零，不复用 #justTransitioned），onTextResponse 已转换时跳过 #checkTextTransition 并记 info；onTextResponse 转换到非终结阶段且 nudge 为空时回退 buildTransitionNudge；AgentRuntime 文本路径在 onTextResponse 无 nudge 时补发 endRound 的转换 nudge（runtime 单元配套）。补“两次文本轮不得跳过 VERIFY”“EXPLORE→VERIFY 文本转换带 VERIFY nudge”回归。
- 对外影响：visible；需用户决定：是
- 决定问题：修复后 analyst 文本轮会多出 VERIFY 阶段与转换提示（宿主阶段日志/进度事件可见变化），并需要同步修改 AgentRuntime 文本路径（runtime 层文件），是否同意？

#### C11 [medium] 终结/收敛 nudge 文本没有单源：Tracker、NudgeGenerator、AgentRuntime 三份副本已漂移，PRODUCE 收敛要求输出 JSON 与 producer/scan 的 Markdown 契约冲突

- 发现：U34-F3, U35-F8
- 根因：同一阶段指令按触发路径各写一份；analyst 弱版缺 note_finding grounding 约束；convergence 文本沿用 bootstrap dimensionDigest JSON 契约而不按 pipelineType 区分。
- 涉及文件：src/agent/context/ExplorationTracker.ts, src/agent/context/exploration/NudgeGenerator.ts, src/agent/runtime/AgentRuntime.ts, src/agent/runtime/forcedSummary.ts, test/ExplorationStrategies.test.ts
- 修复：onTextResponse 终结分支删除内联文本，改用 nudgeGenerator.buildTransitionNudge；AgentRuntime digestNudge 改复用同一生成器；convergence 按 pipelineType 生成（producer/scan 用 Markdown 生产总结并写明未提交原因，以命中 isProducerCompletionText；bootstrap 保留 JSON）。测试应覆盖 VERIFY 回文本两跳转换的真实触发路径。
- 对外影响：visible；需用户决定：是
- 决定问题：终结阶段统一采用严格版指令（核心章节只能来自已记录 note_finding；producer 不得从 Analyst 摘要新增主题），且 PRODUCE 收敛改要求 Markdown 总结，这会改变部分运行的产出文本，是否接受？

#### C12 [medium] analyst VERIFY→RECORD 按原始发现数放行，RECORD→SUMMARIZE 按已核实配额收口；台账无文件条目时配额下限仍为 3，RECORD 空转到 maxIterations

- 发现：U35-F1
- 根因：两条转换规则使用不同口径（memoryFindingCount vs effectiveMemoryFindingCount），且没有“配额不可达”出口；targetMemoryFindingCount 下限 3 被测试锁定为有意行为。
- 涉及文件：src/agent/context/exploration/ExplorationStrategies.ts, src/agent/context/ExplorationTracker.ts, src/agent/context/exploration/NudgeGenerator.ts, test/ExplorationStrategies.test.ts
- 修复：RECORD→SUMMARIZE 增加配额不可达出口（ledgerDistinctFiles===0 且 memoryFindingCount>=target，或 RECORD 连续 N 轮 verified 增量为 0），触发时 Tracker 记 warn（target/effective/memoryFindingCount）；可选把 VERIFY→RECORD 改用 effective 口径；RECORD hint 同时显示已核实数。不改下限 3。
- 对外影响：visible；需用户决定：是
- 决定问题：analyst 在台账无文件条目的退化场景下提前进入 SUMMARIZE（而不是空转到 maxIterations），是否接受？出口条件选“无文件台账”还是“连续 N 轮无新核实”？

#### C13 [medium] analyst 的 convergence nudge 只可能在零代码证据时触发，却宣称“已充分探索”，与 toolChoice=required 和 Tracker 拒收文本相矛盾；停滞反思每轮叠加

- 发现：U35-F4
- 根因：convergence 在非 PRODUCE 分支没有证据门槛；停滞反思没有间隔抑制。
- 涉及文件：src/agent/context/exploration/NudgeGenerator.ts, test/runtime-efficiency.test.ts
- 修复：analyst 非 PRODUCE 分支要求 evidenceToolCallCount>=2 或已有 finding 才发 convergence；证据不足改发“先取得真实代码证据”或不发并记诊断；“已充分探索”仅在 uniqueFiles>0 时使用；停滞反思加间隔抑制。补 ev=0/iteration=10/stale=3 用例。
- 对外影响：visible；需用户决定：是
- 决定问题：宿主未接线 code 工具或读取全部失败时，analyst 不再收到“已充分探索、开始总结”的提示，改为“先取得代码证据”，是否接受？

#### C16 [medium] PlanTracker 的 deviationScore 实为“未完成比例”，按计划推进的运行在第 3 轮就收到“计划偏差检查”并耗尽 replan 配额

- 发现：U36-F1
- 根因：updatePlanProgress 把 deviationScore 定义为 1 - covered/total，checkPlanning 以 >0.6 作为偏差触发；pendingReplan 重置块也不清 deviationScore；getQualityMetrics 的 adherence 因此与 completion 恒等。
- 涉及文件：src/agent/context/exploration/PlanTracker.ts, test/ExplorationStrategies.test.ts
- 修复：新增 matchedActions 计数（随 pendingReplan 归零），deviationScore 改为 unplanned/(matched+unplanned)，或只用 consecutiveOffPlan>=3 触发偏差 replan、未完成度交给周期触发；adherenceRate 改用同一定义；保留 planProgress 字段名。补“每轮命中 1 步在 replanInterval 前不触发”“连续 3 轮未命中才触发”“replan 后旧分数不延续”用例。
- 对外影响：visible；需用户决定：是
- 决定问题：偏差度量选哪种：(a) 自上次计划起的计划外动作占比；(b) 只用连续 3 轮偏离触发。修复后 replan nudge 明显减少，planProgress.deviationScore 语义变化（模型可见），是否接受？

#### C17 [medium] 计划步骤匹配与偏离归属失准：语义回退过宽（code.search 完成“总结分析发现”、单字“类”/read 子串）、文件目标抽取把 Node.js/e.g 当文件、记录类与失败动作被计为偏离

- 发现：U36-F2, U36-F3, U36-F4
- 根因：#findMatchingStep 缺少“动作类别”与“步骤类别”的分类：没有排除总结/汇报步骤、关键词非词边界、文件目标无扩展名白名单且在非 read 工具上硬性 continue；updatePlanProgress 把 note_finding/knowledge/失败动作都计为 unplanned。
- 涉及文件：src/agent/context/exploration/PlanTracker.ts, test/ExplorationStrategies.test.ts
- 修复：语义回退排除总结/汇总/summary/报告类步骤；search 关键词去掉“分析”；英文关键词用词边界正则；“类”改为多字词；文件目标只接受含 '/' 或源码扩展名白名单且排除 X.js 技术名，非 read 工具降为软匹配；updatePlanProgress 只把探索类动作纳入统计，本轮无可计动作时保持 consecutiveOffPlan。monorepo 后缀匹配与现有 exact-path 测试冲突，暂不放宽。VERIFY 是否停止 replan 随决定④。
- 对外影响：internal；需用户决定：否

#### C22 [medium] 计划提取：expectPlan 授权永不过期，后续反思回答可覆盖计划；解析器拒绝提示词允许的 1 步计划和空行分隔列表

- 发现：U37-F2, U37-F3
- 根因：extractAndSetPlan 只在成功提取后清授权，提取失败或纯工具轮都保留；clear() 不重置；#extractPlanFromText 遇空行即 break 且要求 ≥2 行，与 PlanTracker“不超过 3 步/1-3 条”提示不一致。
- 涉及文件：src/agent/memory/ActiveContext.ts, test/ActiveContext.test.ts
- 修复：在 extractAndSetPlan 入口一次性消费授权（或按 iteration 过期），clear() 重置；覆盖、拒绝、过期三分支加 debug 诊断；解析允许授权或命中计划标记时的 1 步计划，列表内空行后若下一非空行仍是列表项则继续；保留问句占比防御。补授权覆盖、未授权拒绝、授权过期、clear 不残留、1 步计划、空行列表六条用例。
- 对外影响：internal；需用户决定：否

#### C27 [medium] 矛盾检测只看“一方含否定词 + 共享 2 个词”，把一致的发现互相覆盖，且替换时错配来源元数据

- 发现：U38-F2
- 根因：#detectContradiction 的判定是宽松的 OR 条件，avoid/drop/deprecated 等普通动词即可触发；替换只改 content，不同步 sourceDimension/sourceEvidence/tags。
- 涉及文件：src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryStore.ts, test/memory-context.test.ts
- 修复：收紧判定：要求相似度 ≥ SIMILARITY_MERGE 且去否定词后主题词交集占较短句大部分；同一 bootstrapSession 内不同 sourceDimension 命中“矛盾”时改 ADD 并记带两侧维度的诊断；确需替换时同步写入新候选的来源元数据（MemoryUpdates 增可选字段、MemoryStore.update 增分支）。用户记忆写入重新接线前，应禁止 bootstrap 候选替换非 bootstrap 行。
- 对外影响：visible；需用户决定：是
- 决定问题：同批不同维度的“矛盾”改为都保留（bootstrap 记忆条数略增、replaced 减少），是否接受？

#### C28 [medium] CandidateMemory 契约不归一：未声明 ADD 实际写入的来源字段，UPDATE/MERGE/替换丢弃 tags/relatedEntities/sourceDimension/sourceEvidence；无 type 候选在矛盾检测、相似检索、写入三处使用不同缺省类型

- 发现：U38-F4, U38-F9
- 根因：候选进入 consolidate 循环前没有归一化步骤，类型与行为不一致；findSimilar 收到 undefined type 时跨全部类型检索，可把无 type 候选合并进 preference/insight 行。
- 涉及文件：src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryStore.ts, test/memory-context.test.ts
- 修复：循环开头归一化 const type = candidate.type || 'fact' 并传给三处；在 CandidateMemory（非公开类型）中显式声明 sourceDimension?/sourceEvidence?/relatedEntities?/tags?/ttlDays?；MERGE/UPDATE 对 tags/relatedEntities 取并集截断、sourceEvidence 为空时补上；MemoryStore.update 增 sourceDimension/sourceEvidence 分支。补无 type 候选不合并进 insight 行、MERGE 后元数据合并两条用例。
- 对外影响：internal；需用户决定：否

#### C29 [medium] 相似候选窗口写死为最近更新的 50 行，一次 bootstrap 固化数百候选时去重与矛盾检测失效，append 去重同样受影响

- 发现：U38-F3, U40-F2
- 根因：MemoryStore.getCandidates ORDER BY updated_at DESC LIMIT 50，而容量上限是 MAX_MEMORIES=500；MemoryConsolidator 与 MemoryRetriever.append 共用该窗口。
- 涉及文件：src/agent/memory/MemoryStore.ts, src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryRetriever.ts, test/memory-context.test.ts
- 修复：给 getCandidates/findSimilar 增加可选窗口参数（默认 50 保持检索行为），MemoryConsolidator 两处传入 ≥MAX_MEMORIES 或按 type 读取全部活跃行；一次 consolidate 内缓存活跃行分词结果并增量更新；窗口截断时记诊断。补“>50 条无关记忆后复述最早一条判为 UPDATE”的固化与 append 两条用例。
- 对外影响：visible；需用户决定：是
- 决定问题：修复后 bootstrap 固化统计中 ADD 减少、UPDATE/MERGE 增多，重复记忆减少，是否接受？

#### C30 [medium] computeSimilarity 在两段文本都没有 token（西里尔文、韩文、假名、纯符号）时返回 1.0，新记忆被判为重复而静默丢弃

- 发现：U40-F1
- 根因：Agent 覆盖了 Core jaccardSimilarity 的空集合语义（Core 返回 0）；Core 分词只保留拉丁与 CJK 字符。
- 涉及文件：src/agent/memory/MemoryStore.ts, test/memory-context.test.ts
- 修复：删除 1.0 分支，改为 lowerA.trim()===lowerB.trim()?1:0，退化为精确比较时记 debug；补两条无关西里尔文/韩文都 ADD、完全相同仍 UPDATE 的用例（可放在不依赖 better-sqlite3 的纯函数测试）。Core MemoryRepository.computeSimilarity 同样缺陷作为跨仓观察另交 AlembicCore。
- 对外影响：visible；需用户决定：是
- 决定问题：非拉丁非 CJK 文本不再被误合并（固化 added/updated 计数会变），是否接受？Core MemoryRepository 的同一缺陷是否另交 AlembicCore 窗口？

#### C31 [medium] MERGE 截断到 500 字时把新候选整段丢弃，却仍计入 merged

- 发现：U38-F5
- 根因：合并后直接 substring(0,500)，没有长度预判与降级路径。
- 涉及文件：src/agent/memory/MemoryConsolidator.ts, test/memory-context.test.ts
- 修复：合并前计算 existing+2+candidate 长度，超过 500 时降级为 ADD（不计 merged）并记 MERGE→ADD 日志（sim、两段长度）；候选已是子串时按 UPDATE/NOOP 计。补接近上限、部分截断、批内多次合并用例。
- 对外影响：visible；需用户决定：是
- 决定问题：高频主题在 MERGE 超长时改为新增一条记忆（记忆条数略增、merged 统计更真实），是否接受？

#### C36 [medium] 向量 sidecar 在生产中没有写入者，但每次带 query 的 persistent 读取仍先发起一次 query embedding（计费、占用读取 deadline），结果从不参与打分

- 发现：U39-F2, U40-F3
- 根因：唯一写入路径 embedAllMemories 在 src 与宿主均无调用；MemoryRetriever.#rank 只要有 embeddingFn 就先嵌入 query，没有“是否存在可用向量”的前置判断。
- 涉及文件：src/agent/memory/MemoryRetriever.ts, src/agent/memory/MemoryEmbeddingStore.ts, test/memory-context.test.ts
- 修复：Agent 内：sidecar 为空（size===0）时跳过 query embedding 与逐行 get/sha256，报一次 reportMemoryRead({phase:'embedding', reason:'no-stored-vectors'})；补空 sidecar 不调 embeddingFn、有向量仍混合排序两条用例。真正启用向量召回（固化后调用 embedAllMemories、flushSync、CompletionSteps 注入 embeddingFn/profileId）需改宿主，属跨仓（P28）。
- 对外影响：cross-repo；需用户决定：是
- 决定问题：向量召回的产品意图是什么：(A) 在宿主固化后接线 embedAllMemories 真正启用（跨仓改 ../Alembic）；(B) 只在 Agent 内跳过无效的 query embedding，暂不启用向量召回？

#### C38 [medium] 无 query 渲染分支按无上限 access_count 排序并对注入行 touchAccess，形成自我强化的固定 top-N

- 发现：U40-F4
- 根因：importance*0.6 + access_count*0.4 中 access_count 无上限，注入 11 次后连 importance=10 的新记忆也进不来。生产不可达（协调器静态装配无调用方），属下一个调用方会踩的契约漂移。
- 涉及文件：src/agent/memory/MemoryRetriever.ts, test/memory-context.test.ts
- 修复：无 query 分支改用有界热度（log1p(access_count) 封顶）或复用 #rank 的 recency×importance 分量，importance 仍为主导项；补多次注入后新增高重要性记忆仍进 top-N 用例。若决定②删除协调器静态装配，本条优先级随之降低。
- 对外影响：internal；需用户决定：否

#### C40 [medium] scopeId 缺省时静默回退到“最近创建的 scope”，多维度共享同一实例时 finding 或动态记忆会写到别的维度

- 发现：U39-F4
- 根因：getActiveContext(scopeId?) 回退到 #currentScopeId，createDimensionScope 每次覆盖，completeDimension/completeSession 生产无人调用；回退无任何日志。当前 bootstrap/scan 链路显式设置 scopeId，暂未触发。
- 涉及文件：src/agent/memory/MemoryCoordinator.ts, test/memory-context.test.ts
- 修复：只在内部调用点（noteFinding、#dynamicPromptForBudget）加守卫：scopeId 缺省且 scope 数>1 时 noteFinding 返回 {recorded:false,target:'missing-active-context'}、动态 prompt 返回 '' 并 warn（含 scope 数）；单 scope 保留回退并记 debug 'implicit-current-scope'。公开 getActiveContext() 无参语义不改。
- 对外影响：visible；需用户决定：是
- 决定问题：多 scope 并存且未传 scopeId 时 noteFinding 改为拒绝写入（当前生产无此调用方），是否同意？

#### C42 [medium] storeDimensionReport 在 input 不带 digest 时整代清空已有 digest 与其 crossRefs，断点续跑（先 digest 后报告）丢失 digest

- 发现：U41-F2
- 根因：整代替换语义不区分“未提供”与“清空”；宿主首跑先报告后 digest、续跑先 digest 后报告，两条路径顺序相反。
- 涉及文件：src/agent/memory/SessionStore.ts, test/memory-context.test.ts
- 修复：input.digest===undefined 时沿用已有 digest 并重建 from=dimId 的 crossRefs，只有显式 null 才清空；修改 L242 附近注释写明“缺省=沿用、null=清空”。补先 digest 后报告保留、显式 null 清空、坏报告不破坏旧代三条用例。长期建议收敛为单一维度 upsert 入口。
- 对外影响：visible；需用户决定：是
- 决定问题：storeDimensionReport 对缺省 digest 改为沿用（公开方法签名不变但语义变化，续跑 prompt 与首跑一致），是否同意？

#### C43 [medium] SessionStore 写入口校验强度不一致：addDimensionDigest/addTierReflection 绕过 schema（AI 产出的对象值渲染成 [object Object]，续跑无报告分支抛 TypeError，产生自身 fromJSON 会拒绝的状态）；快照校验对错误类型字段静默填默认值

- 发现：U41-F3, U41-F8
- 根因：只有 storeDimensionReport 与 fromJSON/loadCheckpoint 走 SessionStoreSchema；Schema 对 dimId/completedAt/analysisText 类型错误静默归一化，与 findings 抛错的处理不一致；workingMemory 顶层字段只校验不往返。
- 涉及文件：src/agent/memory/SessionStore.ts, src/agent/memory/SessionStoreSchema.ts, test/memory-context.test.ts
- 修复：SessionStoreSchema 导出单 digest/单反思校验归一化函数；addDimensionDigest/addTierReflection 入口归一化（keyFindings 非数组→[]、crossRefs 非字符串值丢弃、summary 非字符串→''），每次降级 warn（dimId、字段、原始类型），无法归一化时抛 Error；Schema 对“存在但类型错误”的字段改为抛错（缺失仍补默认以兼容旧快照），dimId 与键名不一致时抛错。同包修 L819 catch 类型守卫。移除 workingMemory 类型字段随决定②。
- 对外影响：visible；需用户决定：是
- 决定问题：畸形 AI digest 在入口归一化并告警（而不是原样入库），快照中类型错误字段由静默归一化改为拒绝恢复，是否同意？宿主 parseDimensionDigest 在边界同样归一化属跨仓，是否另行授权？

#### C44 [medium] 面向当前维度的跨维度建议与 Tier 反思排在会话上下文末尾，按 1400 token 尾部截断时最先被裁掉

- 发现：U41-F4, U42-F6
- 根因：SessionStore.buildContextForDimension 的段落顺序是维度循环→文件列表→crossRefs→反思；insightAnalyst 用数组形式调用不传 tokenBudget，再在外层整体截断；反思去重检查比对的是截断前文本，阻止反思从其他位置重新注入。
- 涉及文件：src/agent/memory/SessionStore.ts, src/agent/prompts/insightAnalyst.ts, test/llm-input-layering.test.ts
- 修复：SessionStore 在传入 tokenBudget 时按“跨维度建议/反思 > 相关维度发现 > 文件清单”优先级装配后截断（或把 §3/§4 移到维度循环前、文件列表移到最后）；insightAnalyst 改用对象形式传 {focusKeywords, tokenBudget}，保留外层兜底，去重改比对实际注入文本。补 8 个以上维度、1400 预算时 crossRefs 与 suggestionsForNextTier 仍在提示中的用例。
- 对外影响：internal；需用户决定：否

#### C45 [medium] ConversationStore 超过 100 个对话时按创建顺序淘汰，会删除仍在使用的对话历史文件

- 发现：U34-F4
- 根因：create 用 unshift 头插并 splice 尾部，append 不调整条目位置；同文件 cleanup 用 updatedAt 判断“旧”，两处不一致；淘汰无日志。
- 涉及文件：src/agent/context/ConversationStore.ts, test/memory-context.test.ts
- 修复：append 时把条目移到索引头部（LRU），或淘汰前按 updatedAt 降序排序；每个被淘汰对话记 info（id、updatedAt、原因）。补“活跃对话在 100 次 create 后仍在索引与磁盘”用例。
- 对外影响：visible；需用户决定：是
- 决定问题：对话列表顺序将从“最近创建优先”变为“最近活跃优先”（宿主生产当前未调用 list），并按活跃度淘汰，是否接受？

#### C46 [medium] 索引 JSON 解析失败被静默当作空索引，下一次写入永久丢失全部条目并留下孤儿文件；无 WriteZone 时 writeFileSync 非原子

- 发现：U34-F5
- 根因：#loadIndex 的 catch 不记日志直接返回 []（形状错误分支却会 warn）；宿主 ai.ts 不传 WriteZone，生产走非原子原地覆盖。
- 涉及文件：src/agent/context/ConversationStore.ts, test/memory-context.test.ts
- 修复：catch(err: unknown) 记 warn；过滤丢弃条目时记计数；无 wz 分支改为写 index.json.tmp 再 renameSync。可选增强：损坏文件改名保留，并从目录 *.jsonl 重建条目（需同步更新 'recovers a malformed index shape' 用例预期）。
- 对外影响：internal；需用户决定：否

#### C48 [medium] ConversationStore.summarize 只把前 4000 字符交给模型，却删除全部待摘要消息（最近的待摘要消息最先丢失）

- 发现：U34-F7
- 根因：toSummarize 拼接后 substring(0,4000)，重写为 [摘要, ...toKeep]；生产无调用方，但它是公开方法。
- 涉及文件：src/agent/context/ConversationStore.ts, test/memory-context.test.ts
- 修复：若保留：从最新往前按预算截取待摘要消息，未进入提示的较早消息保留在文件中或分块摘要，截断时记诊断。若决定②删除 summarize 与 MemoryCoordinator 自动摘要端口，则随死代码一并移除。
- 对外影响：public-api；需用户决定：是
- 决定问题：ConversationStore.summarize（及 MemoryCoordinator 的 conversationLog 自动摘要端口）是保留并修复，还是在决定②中删除？

#### C50 [medium] L4 包归一化了 unresolvedQuestions，但渲染与校验都不使用，L4 替换历史后被静默丢弃

- 发现：U35-F5
- 根因：字段只在类型与归一化中出现，renderL4MemoryPackage/validateL4Summary/formatL4MemorySummary 均未处理；当前生产 provider 不传，下一个调用方会踩。
- 涉及文件：src/agent/context/l4MemoryPackage.ts, src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：首选只改渲染文本：在 Failure/Degraded 段前加 '## Unresolved Questions'（空时 '- none'），compactL4 摘要提示要求保留；需要保证时在 validateL4Summary 对非空问题做覆盖检查。删除字段属公开类型变更，随决定②。
- 对外影响：internal；需用户决定：否

#### C52 [medium] Evolver 提示与 Core 审计/影响证据契约不对齐：symbolsAlive/codeFilesExist 是计数却按比例 ×100 渲染（100%/200%），增量 rescan 传入的 impactEvidence 被整体丢弃

- 发现：U42-F1, U42-F2
- 根因：ExistingRecipeForEvolution/AuditHint 类型没有对齐 Core RelevanceAuditResult.evidence 与 EvolutionAuditRecipe.impactEvidence 的语义；渲染没有测试。
- 涉及文件：src/agent/prompts/insightEvolver.ts, src/agent/runs/evolution/EvolutionAgentRun.ts, test/llm-input-layering.test.ts
- 修复：按计数渲染（如“符号存活: N”“代码文件存在: N/sourceRefs 数”），非有限值渲染“未知”，布尔缺失不渲染成 ❌，注释写明与 Core 同义；ExistingRecipeForEvolution 增可选 impactEvidence（与 EvolutionAuditRecipe 对齐或复用），每条 Recipe 渲染“变更影响（仅供定位）”：reason、impactScore、前 5 个 affectedFiles、matchedTokens，并做最小类型守卫。只是类型层可选字段追加，不改运行时绑定。补 Core 形状 auditHint 与 impactEvidence 渲染断言。
- 对外影响：internal；需用户决定：否

#### C54 [medium] summary_rewrite/record_repair 提示把含文本提及与搜索命中的 referencedFiles 标为“已验证文件”

- 发现：U42-F4
- 根因：两处只读 referencedFiles，工件中已存在区分接地的 groundedFiles。
- 涉及文件：src/agent/prompts/insightGate.ts, test/analysis-quality-gates.test.ts
- 修复：优先使用 record.groundedFiles（过滤为字符串数组），缺省才回退 referencedFiles 并注明“旧工件未区分接地”；标题改为“已读取接地的文件”，另列“仅提及、未读取（禁止作为引用）”；同步硬性规则文案。补 groundedFiles≠referencedFiles 时两份提示只列接地文件的用例。
- 对外影响：internal；需用户决定：否

#### C55 [medium] 深度缺口 retry 文案把门控通用指令当作“维度名”列出并要求回到四个深度槽，与门控双轨（自由叙述）设计冲突

- 发现：U42-F5
- 根因：buildRetryPrompt 不区分 missing 是维度名还是通用 gapHint；通用 hint 在门控与提示两侧是字面量副本。
- 涉及文件：src/agent/prompts/insightGate.ts, src/agent/evaluation/qualityGates.ts, test/analysis-quality-gates.test.ts
- 修复：按 missing 分两支：维度名保留原文案；通用指令或空时改为“回到代码在正文中为核心发现补写接地深度断言（因果/代价/例外/对照，各带真实来源 file:line），恰好对应槽位再顺手填槽，读不到证据就不写”；把通用 gapHint 提成 qualityGates 导出常量供两侧同源判断。更新 C9 用例并新增通用分支断言。
- 对外影响：internal；需用户决定：否

#### C58 [medium] PipelineStrategy fast-retry（超时零工具）复用拒绝专用的 retryPromptBuilder：Producer 收到“你的 0 个提交被拒绝了”且不含任何发现与证据

- 发现：U43-F1
- 根因：fast-retry 分支把 retryPromptBuilder 当通用重试提示调用，此时 phaseResults 中本阶段结果尚未写入、上下文窗口已重置；insight/scan produce 与 insight analyze 的 retryPromptBuilder 都是“门禁拒绝后修复”语义。
- 涉及文件：src/agent/strategies/PipelineStrategy.ts, src/agent/prompts/producerRetry.ts, test/agent-surface-floor.test.ts
- 修复：修复点在 PipelineStrategy（strategies 层）：fast-retry 不再调用 retryPromptBuilder，改为复用首轮已构建的 stagePrompt 并前置“上一轮硬超时且未调用任何工具，请直接开始”；stagePrompt 为空时回退重新构建并记 info 日志（promptSource）。不改 buildProducerRetryPrompt 语义与公开面。补 produce 与 analyze 两个阶段的 fast-retry 回归，断言重试提示保留原阶段发现与 evidence refs。
- 对外影响：visible；需用户决定：是
- 决定问题：超时零工具的 fast-retry 改为复用原阶段提示（宿主可见：超时后的重试能真正产出候选），修改落在 PipelineStrategy（strategies 层单元），是否同意由该层实施？

#### C59 [medium] Producer/Scan 提交字段合同存在三份手写副本并已漂移：重试提示要求 content.pattern（会触发 SNIPPET_MISMATCH 硬拒）且漏 whenClause/dontClause；scan extract 来源示例是无行号裸路径；summarize 要求优先 pattern 却不提 scope:narrow；系统提示把祈使动词等软规则写成必拒

- 发现：U43-F2, U43-F4, U43-F5, U43-F8
- 根因：只有 PRODUCER_SUBMIT_FIELD_CONTRACT 经 Core describeSubmitToolFields 单源，producerRetry 与 scanPrompts 手写清单；2026-07-04 软硬分级后提示文案未同步。
- 涉及文件：src/agent/prompts/producerRetry.ts, src/agent/prompts/scanPrompts.ts, src/agent/prompts/insightProducer.ts, test/llm-input-layering.test.ts, test/ExplorationStrategies.test.ts
- 修复：重试提示删除 content.pattern（或注明可选且必须逐字），字段清单复用 PRODUCER_SUBMIT_FIELD_CONTRACT 并补 whenClause/dontClause，长度/代码块标为建议；scan extract 示例改为 path:start-end，可选拼接 renderGuidance 门禁文本；summarize 改为单文件默认 kind=fact，确属单文件模式/规则须声明 scope:'narrow'，来源须为项目内真实文件；PRODUCER_SYSTEM_PROMPT 拆为硬门与风格建议两组，口径与 GenerateProduce 片段一致。同步核对 llm-input-layering:430 与 ExplorationStrategies:881 的文本断言。/summarize 是否落库属跨仓产品决定（openQuestions）。
- 对外影响：internal；需用户决定：否

#### C60 [medium] buildCodeContextSection 的 1600 字符预算通常只容下 2 个满额文件，其余证据文件的引用与可复制 coreCode 被静默丢弃

- 发现：U43-F3
- 根因：引用行与代码片段共用一个预算且条目按片段数降序，耗尽即 break，无省略提示或日志；与“rule/pattern 至少引 3 个不同文件”的门禁冲突。
- 涉及文件：src/agent/prompts/insightProducer.ts, test/llm-input-layering.test.ts
- 修复：两遍渲染：先为每个非文档条目输出一行 path:起-止 引用（单独上限），再用剩余预算按条目轮转注入片段；耗尽时段尾追加“另有 N 个证据文件因预算未展开”并记诊断。补 ≥3 个满额文件时每个文件引用都在场的用例。
- 对外影响：internal；需用户决定：否

#### C03 [low] compactL4 在 provider 因 abort 抛错时返回 failed 而非 cancelled，取消被计为 L4 失败

- 发现：U33-F3
- 根因：catch 分支不检查 opts.abortSignal?.aborted；本仓 provider 在 abort 时 throw AbortError，BudgetController 因此累加 l4FailureCount。
- 涉及文件：src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：catch 开头若 abortSignal.aborted（可辅以 AbortError 类型守卫）则记日志并返回 {level:4,removed:0,failed:true,cancelled:true}。补 provider 在 abort 时 reject 的用例。
- 对外影响：internal；需用户决定：否

#### C04 [low] compactIfNeeded 入口用 session 压力融合用量，逐级升级只看投影用量，session 压力最多推动 L1

- 发现：U33-F4
- 根因：入口与升级判断使用两套用量口径，注释承诺“主动压缩减少每轮 input token”与实际只做 L1 不符；BudgetController 激进路径日志不写实际等级。
- 涉及文件：src/agent/context/ContextWindow.ts, src/agent/runtime/BudgetController.ts, test/ContextWindow.test.ts
- 修复：推荐方案(b)：改注释说明 session 压力只触发压缩周期（至少 L1），L2/L3 仍按投影升级；BudgetController 激进路径日志写出实际返回 level；补用例锁定行为。方案(a)会改变压缩强度，需先跑 mining-e2e 回归。
- 对外影响：internal；需用户决定：否

#### C05 [low] L4 存在两个互不知情的开关：CompactionConfig.enableL4LLM 只影响 needsL4Compaction，真正执行权在 BudgetController 的环境变量

- 发现：U33-F6
- 根因：ContextWindow 与 BudgetController 各自持有 L4 开关，激进 session 路径绕过 needsL4Compaction；生产唯一构造点不传 enableL4LLM。
- 涉及文件：src/agent/context/ContextWindow.ts, src/agent/runtime/BudgetController.ts
- 修复：收敛为一个开关：compactL4 在 !enableL4LLM 时短路并记日志，由 BudgetController 同步开关；或删除 enableL4LLM（公开类型字段，依赖决定②）。注意加短路后“只开 env 不传 enableL4LLM”的 session 压力路径将不再执行 L4。
- 对外影响：visible；需用户决定：是
- 决定问题：L4 的唯一开关以哪个为准：BudgetController 的 env ALEMBIC_AGENT_ENABLE_L4_COMPACTION，还是 CompactionConfig.enableL4LLM？若选 env，是否同意在决定②时删除 enableL4LLM 字段？

#### C06 [low] resolveTokenBudget 在工厂不传 provider 时读 env（可能为 auto/别名），registry 查找落空后静默回退到重复的正则表

- 发现：U33-F8
- 根因：SystemRunContextFactory 只持有 Pick<AiProvider,'model'>，不传 provider；回退到 MODEL_CONTEXT_WINDOWS 或默认 32000 全程无日志；模型窗口数据与 ModelRegistry 两份维护。
- 涉及文件：src/agent/context/ContextWindow.ts, src/agent/service/SystemRunContextFactory.ts
- 修复：(1) 回退到正则表或默认值时记 info/warn（providerHint、modelName、所选路径）；(2) SystemRunContextFactory 传 provider: aiProvider.name（另一单元文件，可能改变部分模型预算数值）；(3) 删除 MODEL_CONTEXT_WINDOWS 静态成员依赖决定②。
- 对外影响：visible；需用户决定：是
- 决定问题：是否同意让 SystemRunContextFactory 传入真实 provider 名？这会让部分模型（env=auto 或回退 provider 时）的 tokenBudget 数值变化，宿主 computeAnalystBudget 随之变化。

#### C07 [low] snipHeadTail 在收缩 keepHead/safeTail 之前计算 omitted，审计 marker 的省略字数偏小

- 发现：U33-F9
- 根因：marker 生成后不随收缩重算。
- 涉及文件：src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：收缩完成后用最终 keepHead/safeTail 重算 omitted 并重建 marker，按 text.length 位数预留或循环收敛，保持总长不超 budget。补小 budget 断言 marker 数字等于实际省略量。
- 对外影响：internal；需用户决定：否

#### C08 [low] limitSearchResult 字符串/非对象分支不可达且末尾仍纯头截断；limitFileContent 单行超长时正文全丢

- 发现：U33-F10
- 根因：V1 结构化兼容路径未随 snipHeadTail 统一改造。
- 涉及文件：src/agent/context/ContextWindow.ts
- 修复：删除不可达分支并把参数收窄为 SearchResultLike；末尾截断改用 snipHeadTail；limitFileContent 在 head 为空时退化为字符级头尾截断并记诊断。整体删除 V1 路径与决定③相关，本次不做。
- 对外影响：internal；需用户决定：否

#### C09 [low] 多文件注释与实现漂移（预算档位、阈值、自动摘要、无状态声明、V2 标签、步骤编号、残缺 JSDoc、符号计数等）

- 发现：U33-F7, U34-F14, U35-F10, U36-F10, U38-F12, U39-F8, U41-F10, U42-F11, U43-F10
- 根因：重构后注释没有同步更新；上一轮台账已登记的部分（如 NudgeGenerator 无状态声明）未修。
- 涉及文件：src/agent/context/ContextWindow.ts, src/agent/context/ConversationStore.ts, src/agent/context/exploration/NudgeGenerator.ts, src/agent/context/exploration/SignalDetector.ts, src/agent/memory/EpisodicConsolidator.ts, src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryCoordinator.ts, src/agent/memory/SessionStore.ts, src/agent/prompts/index.ts, src/agent/prompts/insightGate.ts, src/agent/prompts/insightProducer.ts
- 修复：按各发现 fixGuidance 只改注释：resolveTokenBudget 两套档位、L0 阈值无效、不变量 3/4；ConversationStore 头注释（无自动摘要、估算口径）；NudgeGenerator 有状态、force_exit 不可达；SignalDetector 去 V2 标签、结构化 matches 为主路径；Episodic ≤120、步骤编号；Coordinator 静态装配/completeSession/recordObservation 实际行为；getRelevantReflections 返回全部、三处残缺 JSDoc、SessionStore L418；prompts/index 10 个符号、insightGate 重复列名；buildCodeContextSection JSDoc 与文件头引用方。不要为让旧注释成立去补能力（WM06-O1）。
- 对外影响：none；需用户决定：否

#### C14 [low] rollbackTick 不感知同一 tick 内的阶段转换，phaseRounds 变为 -1

- 发现：U34-F9
- 根因：shouldExit/forceTerminal 在 tick 后把 phaseRounds 置 0，随后 AI 失败的 rollbackTick 无条件递减。
- 涉及文件：src/agent/context/ExplorationTracker.ts, test/ExplorationStrategies.test.ts
- 修复：tick 时记录 #phaseAtTick，rollbackTick 仅在阶段未变时递减 phaseRounds。补 maxIterations 强制终结与 forceTerminal 后同轮回退两条用例。
- 对外影响：internal；需用户决定：否

#### C15 [low] endRound(skipped) 早返回前不重置 #currentRoundHasSearch，搜索标记泄漏到下一轮；signalBus 选项无人传入

- 发现：U34-F13
- 根因：skipped 分支位于重置语句之前；signalBus 是未接线的观测面。
- 涉及文件：src/agent/context/ExplorationTracker.ts
- 修复：本地：skipped 早返回前同样重置 #currentRoundHasSearch（或删除无调用方的 skipped 参数）。signalBus 字段属 BudgetInput 构造类型，删除依赖决定②（并入 P25）。
- 对外影响：internal；需用户决定：否

#### C18 [low] replan 触发成立但被上限/后段/冷却抑制时静默返回 null

- 发现：U36-F5
- 根因：PlanTracker 无 logger，ExplorationTracker 只在非空时记日志。
- 涉及文件：src/agent/context/exploration/PlanTracker.ts, src/agent/context/ExplorationTracker.ts
- 修复：checkPlanning 向调用方暴露抑制原因（replan_cap/bootstrap_late/cooldown），由 ExplorationTracker 以 debug 记录 iteration、replanCount、触发类型；保持返回 null 语义。
- 对外影响：internal；需用户决定：否

#### C19 [low] ActiveTrace 与 ExplorationTrace 重复定义同一 trace 端口且字段不一致，靠三处 as 强转衔接

- 发现：U36-F9
- 根因：ExplorationTrace.getCurrentRoundActions 元素类型缺 ok/successfulReadPaths，PlanTracker 另立 ActiveTrace；按公开类型实现的 trace 会让失败读完成步骤而类型检查无法发现。
- 涉及文件：src/agent/context/exploration/ExplorationStrategies.ts, src/agent/context/exploration/PlanTracker.ts, src/agent/context/ExplorationTracker.ts
- 修复：把 ok?/successfulReadPaths? 加入 ExplorationTrace 的动作类型（可选字段，属放宽），PlanTracker 直接使用并删除 ActiveTrace 与强转；tsc --noEmit 验证。
- 对外影响：none；需用户决定：否

#### C20 [low] SignalDetector 的 graph 信号读取 className/protocolName/name 别名，成功的 graph 调用必带 entity，别名分支不可达

- 发现：U36-F7
- 根因：与 001241e 的别名清理方向不一致的残留。
- 涉及文件：src/agent/context/exploration/SignalDetector.ts
- 修复：只读 typeof args.entity==='string' 的值，删除其余别名。ActiveContext.ts:1144 与 EvidenceCollector 的同类别名另行登记，不扩大本次范围。
- 对外影响：none；需用户决定：否

#### C23 [low] 批量读取中部分失败的文件不进入 Observation Ledger 的 failureSet，'Attempted read' 分支不可达

- 发现：U37-F10
- 根因：code.read 部分失败时整体 ok=true，ledger 只遍历 successfulReadPaths。
- 涉及文件：src/agent/memory/ActiveContext.ts, src/agent/utils/toolOutcomes.ts, test/ActiveContext.test.ts
- 修复：code.read 分支额外遍历 payload.files/batchResults 中 ok=false 的条目生成 failureSet 与 nextHints（可在 toolOutcomes 增加对称的 failedReadPaths）；删除不可达三元。补部分失败批量读取的 ledger 用例。
- 对外影响：internal；需用户决定：否

#### C24 [low] buildObservationMeta 对每次完整结果做 JSON.stringify 只为无人读取的 resultSize；search keyFact 对 envelope 恒为 '?'

- 发现：U37-F8
- 根因：观察元数据大多没有消费者（只有 gotNewInfo 被使用）。
- 涉及文件：src/agent/memory/ActiveContext.ts
- 修复：本地先去掉完整序列化（仅对字符串取长度或惰性计算），search 分支从 envelope.text 解析匹配数或去掉该 keyFact；删除 resultSize/keyFacts 字段改变静态方法返回形状，随决定②（P25）。
- 对外影响：internal；需用户决定：否

#### C25 [low] 多处静默 catch 与无诊断降级（违反仓库 catch/日志规则）：对话历史读取、L4 蒸馏、观察压缩与 ledger 跳过、scan 链路 get_previous_evidence 降级、Coordinator 缓存/摘要、persistent 读取错误类别、touchAccess/safeParseJSON

- 发现：U34-F10, U35-F7, U37-F4, U39-F1, U39-F7, U39-F11, U40-F6
- 根因：这些路径写于“降级必须留痕”规则落地之前，使用裸 catch 或 (err as Error).message，降级结果对模型与运维都不可区分。
- 涉及文件：src/agent/context/ConversationStore.ts, src/agent/context/l4MemoryPackage.ts, src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryCoordinator.ts, src/agent/memory/MemoryPrompt.ts, src/agent/memory/MemoryStore.ts
- 修复：统一改为 catch(err: unknown) + instanceof 守卫，按各模块补可定位日志：ConversationStore 三处 warn（load 对缺失文件记 info 区分新对话）；readDistilled 把 distill_failed 写入包的 failureState；ActiveContext 压缩降级 warn、ledger 跳过/截断 info；Coordinator searchEvidence session-store-missing 分支记 debug（每 coordinator 至多一次 warn），四处静默 catch 补日志；persistent 读取 error 的 reason 带 err.name；MemoryStore 注入或经 Core Logger 记 warn，deserialize 对非数组回退并记录。handler 层返回 degraded 字段需扩展 tools/kernel 端口（随决定②，不在本条）。
- 对外影响：internal；需用户决定：否

#### C32 [low] replaced（覆盖已有记忆次数）不出现在汇总日志与 EpisodicConsolidator 返回值中

- 发现：U38-F8
- 根因：汇总日志在写入 stats.replaced 之前打印，Episodic 本地 ConsolidateResult 没有该字段。
- 涉及文件：src/agent/memory/MemoryConsolidator.ts, src/agent/memory/EpisodicConsolidator.ts
- 修复：汇总日志加 ↺${replaced} REPLACE；ConsolidateResult 增 replaced?: number 并打印。只加可选字段。
- 对外影响：internal；需用户决定：否

#### C33 [low] EpisodicConsolidator 的结构化端口冗余：不可达字符串 finding 分支、未用的 clearBootstrapMemories 成员、恒真开关、单元素批量 API，以及为读 tierReflections 深拷贝整个 SessionStore

- 发现：U38-F10, U38-F11
- 根因：端口形状随清理移入事务后没有收敛；SessionStore 已有 getTierReflections 却无人调用。
- 涉及文件：src/agent/memory/EpisodicConsolidator.ts
- 修复：删除字符串 finding 分支、PersistentMemoryLike.clearBootstrapMemories、VERBOSE_CONSOLIDATION；#preResolveConflicts 改单候选签名；SessionStoreLike 增可选 getTierReflections?() 优先调用，缺失时回退 toJSON 并记 debug。不需改宿主。
- 对外影响：internal；需用户决定：否

#### C34 [low] compact 的 archived 计数把已在下限 1 的行反复计入；façade 注释称 compact 做容量控制

- 发现：U40-F7
- 根因：归档 SQL 匹配 importance=1 的行，SQLite changes 计入值未变的行。
- 涉及文件：src/agent/memory/MemoryStore.ts, src/agent/memory/PersistentMemory.ts
- 修复：归档条件加 AND importance > 1；把 compact 注释改为“过期清理+遗忘+归档，容量控制由 consolidate 内 enforceCapacity 负责”。不改返回结构。
- 对外影响：internal；需用户决定：否

#### C35 [low] 会删除或改写持久数据、影响 prompt 的关键分支缺少回归测试（MERGE/UPDATE、容量淘汰、遗忘/归档、候选窗口、并行 scope 预算、隐式 scope、证据降级、无 profile sidecar、Evolver 渲染与 Analyst 预算档位、rescan 小节）

- 发现：U38-F13, U39-F12, U40-F9, U42-F10
- 根因：这些分支写入时只测了主路径；部分测试文件本机因 better-sqlite3 ABI 无法运行。
- 涉及文件：test/memory-context.test.ts, test/ActiveContext.test.ts, test/llm-input-layering.test.ts
- 修复：随各自修复包补 RED 用例，不单独新增只锁定现状的测试；SQLite 相关用例需在 Node 22 环境验证。migrateFromLegacy 的测试只在决定②保留它时补。
- 对外影响：none；需用户决定：否

#### C37 [low] MemoryEmbeddingStore 绑定语义不一致：未绑定 profile 的实例静默加载并在写回时去掉已绑定 sidecar 的 profileId；has/getMissingIds 只按 id 判断，与 get(id,content) 的正文绑定语义不一致

- 发现：U39-F5, U39-F10
- 根因：profile 比对只在实例自身有 profileId 时执行；“id 存在”与“向量可用”两种语义混用。
- 涉及文件：src/agent/memory/MemoryEmbeddingStore.ts, test/memory-context.test.ts
- 修复：#load 在实例未绑定而文件已绑定时报 'embedding-profile-unbound' 并跳过加载，后续拒绝覆盖写盘（报 sidecar-write-skipped）；has/getMissingIds 的 JSDoc 写明只判断 id 存在。增加 content 参数属公开签名扩展，随决定②。宿主兜底实例传 profileId 属跨仓（P28）。
- 对外影响：visible；需用户决定：是
- 决定问题：未绑定 profile 的 MemoryEmbeddingStore 遇到已绑定 sidecar 时改为不加载、不覆盖（已导出类的行为变化，当前宿主兜底实例无 embeddingFn 看不到差异），是否同意？

#### C39 [low] allocateBudget 改写会话全局模式并清空所有 scope 的预算快照，与“每个 scope 独立快照”的承诺冲突

- 发现：U39-F3
- 根因：allocateBudget 执行 #promptBudgets.clear() 并清零 surplus；AgentStageFactoryRegistry 的 producer 调用在 AgentRuntime 显式传 mode 后是空操作。生产不可达。
- 涉及文件：src/agent/profiles/AgentStageFactoryRegistry.ts, src/agent/memory/MemoryCoordinator.ts
- 修复：删除 AgentStageFactoryRegistry.ts:183 的 allocateBudget('producer') 调用及仅为它服务的类型断言（profiles 层，宿主无差异）；allocateBudget 快照失效范围的语义修改随决定②或静态装配接线时处理。
- 对外影响：internal；需用户决定：否

#### C47 [low] append 对不在索引中的 conversationId 照写文件但不登记，产生永不清理的孤儿文件且无日志

- 发现：U34-F6
- 根因：append 先无条件写 jsonl 再 find 索引条目，找不到时没有分支。
- 涉及文件：src/agent/context/ConversationStore.ts, test/memory-context.test.ts
- 修复：首选 Agent 内修：找不到条目时自动登记（category 'user'，title 取首条 user 消息前 60 字）并复用 create 的淘汰逻辑，记 info。改为拒绝写入则需宿主 /api/v1/ai/chat 配合（跨仓，P28 备选）。
- 对外影响：internal；需用户决定：否

#### C49 [low] validateL4Summary 的分词与失败针对中文摘要误拒、对平凡英文词（true）误接受；开启 L4 时误拒累积会触发 BudgetController hardStop

- 发现：U35-F2
- 根因：按非字母数字切分使连续中文成为整句 token；失败针包含布尔末段 'true'/'false'。
- 涉及文件：src/agent/context/l4MemoryPackage.ts, src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 修复：中文按 2–4 字 n-gram 判断覆盖，英文过滤停用词或提高长度下限；失败针去掉布尔末段，改为要求 key 或中文同义词；摘要提示要求原样保留 finding id 与 Failure/Degraded 行。补中文发现+中文摘要、degraded=true、平凡词不通过三类用例。
- 对外影响：internal；需用户决定：否

#### C51 [low] L4 工具摘要同时拼接 ActiveContext 蒸馏摘要与原始回执后取最后 12 条，蒸馏摘要在生产中总被挤掉

- 发现：U35-F6
- 根因：normalizeToolSummary 对两个描述同一批调用的来源不设分配。
- 涉及文件：src/agent/context/l4MemoryPackage.ts, test/ContextWindow.test.ts
- 修复：有蒸馏摘要时 toolCalls 只追加失败回执，或按固定配额组合（蒸馏 8、失败 4）。补 20 个成功调用+非空蒸馏摘要时输出仍含蒸馏摘要用例。
- 对外影响：internal；需用户决定：否

#### C53 [low] Analyst 提示让模型用 memory.recall(tags:['finding']) 回顾已记录发现，但 note_finding 不写入该存储，必然空返回

- 发现：U42-F3
- 根因：提示文本与工具实际数据流不一致。
- 涉及文件：src/agent/prompts/insightAnalyst.ts, test/llm-input-layering.test.ts
- 修复：删除该句或改指真实入口（note_finding 回执计数与 scratchpad；前序证据用 get_previous_evidence；已采证据用 evidence.search/get）；断言提示不再引导 recall tags=finding。GenerateProduce.ts:67 同类表述另行核实。
- 对外影响：internal；需用户决定：否

#### C56 [low] Analyst 代码实体图谱段生产不可达，失败静默吞掉且无超时；abort 短路无诊断；系统提示仍让模型优先使用注入的 codeEntityGraph

- 发现：U42-F7
- 根因：generateContextForAgent 在 Agent、Core、宿主均无实现，宿主只把 codeEntityGraph 作为工具端口传入。
- 涉及文件：src/agent/prompts/insightAnalyst.ts
- 修复：依赖决定①（图谱接线）：不接线则删除 §9 段与系统提示中的 codeEntityGraph（保留参数位）；保留则改 catch(err: unknown)+reportMemoryRead、用 readMemoryValue 共享 deadline/abort，abort 短路补诊断。
- 对外影响：internal；需用户决定：是
- 决定问题：代码实体图谱是否会接入 Analyst 提示（与另一窗口 42b0c7e/d08f8f6 的图谱证据收集相关）？不接则删除 §9 与系统提示引用。

#### C57 [low] 静态 ANALYST_BUDGET 与 computeAnalystBudget 对同一 24 轮基线使用两套每轮 token 估算（345.6k vs 216k）

- 发现：U42-F9
- 根因：两处各自写死每轮估算，注释互相矛盾；宿主生产总是走 computeAnalystBudget，静态值只兜底。
- 涉及文件：src/agent/prompts/insightAnalyst.ts, test/generate-analyze-budget.test.ts
- 修复：抽出默认每轮预算常量或让 ANALYST_BUDGET 的 session 字段由 analystBudgetForIterations(24) 派生；改变公开常量数值（名与种类不变），需核对兜底断言。若不改数值，至少修正注释。
- 对外影响：public-api；需用户决定：是
- 决定问题：是否同意修改公开常量 ANALYST_BUDGET 的 session 数值以与 computeAnalystBudget 统一口径（只影响未经宿主计算的兜底路径）？

#### C61 [low] 文档证据被整体降级为“无行号、绝不可用作 sourceRefs”，与同一提示的检索画像契约允许文档精确引用作 provenance 矛盾

- 发现：U43-F6
- 根因：buildCodeContextSection 对文档条目直接 continue，丢掉行区间。
- 涉及文件：src/agent/prompts/insightProducer.ts, test/llm-input-layering.test.ts
- 修复：有片段的文档条目单独成节保留 path:start-end，标注只能作为 retrieval-profile provenance 写入 reasoning.sources，不可作 coreCode、不计入 3 文件代码证据，不输出可复制 coreCode 行（避免 4f2e89a 处理过的抄文档问题）；无片段的才写“无行号”。
- 对外影响：internal；需用户决定：否

#### C62 [low] producerFindings 的未核实判定正则把“无台账运行”标记也算作 unverified，与 note_finding“无台账不参与判定”的语义冲突

- 发现：U43-F7
- 根因：正则 /[[(]unverified:/i 同时命中台账校验失败与无台账两种标记；探索配额侧把无台账视为已核实。
- 涉及文件：src/agent/prompts/producerFindings.ts, src/tools/runtime/handlers/memory.ts, test/llm-input-layering.test.ts
- 修复：只匹配 '[unverified:'，并把 memory.ts 无台账分支措辞改为不含 'unverified:' 的说法（tools 层文件）；更稳的做法是 note_finding 落库携带结构化 verified 字段。补无台账发现进入已确认区用例。
- 对外影响：internal；需用户决定：否

#### C63 [low] 公开面上无生产消费者的 API 与兼容路径：bootstrap 生成策略与未知策略静默回退、ConversationStore summarize/list/delete/cleanup、PlanTracker/ExplorationTracker.getQualityMetrics、SEARCH_TOOLS、ActiveContext 旧 RT/WM 入口/lightweight/fromJSON、legacy 迁移、MemoryCoordinator 十余个生命周期方法、DimensionFlushManifest/extractHighPriorityFindings、ProjectSemanticMemory 别名、SessionStore checkpoint 与多个读取方法、ANALYST/EVOLVER/PRODUCER_TOOLS、buildProducerPrompt v1

- 发现：U34-F11, U34-F12, U35-F9, U36-F6, U36-F8, U37-F5, U37-F6, U38-F6, U38-F7, U39-F6, U39-F9, U40-F8, U41-F6, U41-F7, U42-F8, U43-F9
- 根因：公开面冻结（451 个绑定、宿主只用约 56 个）使无消费者 API 无法删除，部分已与真实行为漂移（PRODUCER_TOOLS 含 code、buildProducerPrompt v1 不渲染结构化发现、checkpoint save/load 路径不对称、bootstrap 限流先消耗一次性标志再丢弃 nudge）。
- 涉及文件：src/agent/context/ExplorationTracker.ts, src/agent/context/ConversationStore.ts, src/agent/context/exploration/NudgeGenerator.ts, src/agent/context/exploration/PlanTracker.ts, src/agent/context/exploration/SignalDetector.ts, src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryConsolidator.ts, src/agent/memory/PersistentMemory.ts, src/agent/memory/MemoryCoordinator.ts, src/agent/memory/MemoryFlushContract.ts, src/agent/memory/SessionStore.ts, src/agent/prompts/insightAnalyst.ts, src/agent/prompts/insightEvolver.ts, src/agent/prompts/insightProducer.ts, src/agent/prompts/scanPrompts.ts, config/agent-public-api-signatures.json
- 修复：决定前可做的本地部分（不触公开面）：未知 strategy 名记 warn；bootstrap 一次性标志在 #emitNudge 返回非空后才置位并留抑制诊断；ActiveContext.ts:745 注释与 lightweight 注释修正；SEARCH_TOOLS 注明口径；SessionStore L819 catch 守卫与 L418 注释；删除 PersistentMemory 的 ProjectSemanticMemory 别名与 default 导出（不在签名基线内）、删除 scanPrompts 的 default 导出（index 用 export * 不再导出 default）。决定②收窄后：删除上述无消费者方法/常量并同步签名文件与 contract-surface 测试；legacy 迁移若保留则按 U38-F7 补校验与日志。
- 对外影响：public-api；需用户决定：是
- 决定问题：决定②：上述无生产消费者的公开方法、常量与兼容入口（清单见 C63）是否随公开面收窄删除？若保留，是否接受标 @deprecated 并修正其与真实行为的漂移？

#### C64 [low] SessionStore 只读工具缓存子系统在生产中不可达（recordObservation 因 cacheHit 恒为 true 从不写入，kernel getCachedResult 只有类型），却驱动了 C41 的定时器

- 发现：U41-F5
- 根因：缓存链路随重复调用缓存（duplicateCache）演进而失去写入者。
- 涉及文件：src/agent/memory/SessionStore.ts, src/agent/memory/MemoryCoordinator.ts, src/tools/kernel/context.ts
- 修复：依赖决定①：移除则删除缓存 Map、别名、清理定时器、Coordinator 缓存代理与 kernel getCachedResult 契约（public-api，同步签名文件与宿主 SessionResultConsumer 的 cache 统计，跨仓）；保留则在 ToolRouter 读路径真正接线并统一 read 命中返回形状。决定前不改缓存本体（C41 的惰性改造与此独立）。
- 对外影响：public-api；需用户决定：是
- 决定问题：决定①：SessionStore 的只读工具缓存是随重复调用缓存一起删除，还是在 ToolRouter 读路径真正接线？

#### C65 [low] 严格分析上下文绑定（bindStrictAnalysisContext、distill/toJSON 严格分支、analysisArtifact strictColdStart）没有生产写入方，只由测试驱动

- 发现：U37-F7
- 根因：严格链由宿主 StrictColdStartOrchestrator 承担还是在 Agent 内接线尚未决定；MemoryFlushContract 因此形成 memory→production 反向类型依赖。
- 涉及文件：src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryFlushContract.ts, src/agent/evaluation/analysisArtifact.ts
- 修复：依赖决定④⑤：严格链由宿主独立承担则删除 Agent 内严格投影字段、绑定方法与 strictColdStart 分支；在 Agent 内接线则先确定由哪个运行时入口在维度开始时绑定投影；严格契约下沉 Core 时类型导入改指 Core。本层不擅自接线。
- 对外影响：cross-repo；需用户决定：是
- 决定问题：决定④⑤：严格链的分析上下文投影由宿主独立承担（删除 Agent 内支链）还是在 Agent 运行时接线？严格契约库归 Agent 还是 Core？

#### C66 [low] memory 子路径不导出 SessionStore 的输入输出数据类型（Finding、DimensionDigest、TierReflection、DimensionReportInput 等），宿主只能用 Parameters<typeof ...> 强转，掩盖了 digest 未校验的漂移

- 发现：U41-F9
- 根因：类型在 SessionStore.ts 中 export 但没有任何公开子路径再导出。
- 涉及文件：src/agent/memory/index.ts, config/agent-public-api-signatures.json
- 修复：依赖决定②：扩大声明面时在 memory/index.ts 增纯 export type（不增加运行时绑定，确认签名文件是否需更新）；宿主去掉强转属跨仓。
- 对外影响：public-api；需用户决定：是
- 决定问题：决定②：是否为 @alembic/agent/memory 增加 SessionStore 数据类型的纯类型导出（扩大声明面但不增加运行时绑定）？

## 修复包顺序

顺序按本层内依赖：注释与本地死代码先行；持久记忆按 MemoryStore → MemoryConsolidator → EpisodicConsolidator → MemoryRetriever；SessionStore 先于其消费者；ActiveContext 先于 MemoryCoordinator、L4 包、PlanTracker；L4 包先于 ContextWindow；PlanTracker 与策略/nudge 先于 ExplorationTracker；提示层最后；待决事项与跨仓放在末尾。P05（high，0 候选整代清空）、P07（high，定时器泄漏）、P10（high，压缩不拆 envelope）与前序包没有代码依赖，可优先实施。

| 序 | 包 | 问题 | 影响 | 需决定 |
|---|---|---|---|---|
| 1 | P01 注释与文档漂移纠偏（无行为变化） | C09 | none | 否 |
| 2 | P02 本地死代码清理（不触公开面） | C20, C63 | none | 否 |
| 3 | P03 MemoryStore 去重相似度、候选窗口与 compact 计数 | C30, C29, C34, C25, C35 | visible | 是 |
| 4 | P04 MemoryConsolidator 写入路径正确性 | C27, C28, C31, C32, C35 | visible | 是 |
| 5 | P05 EpisodicConsolidator 空候选保护与端口精简 | C26, C33, C35 | visible | 是 |
| 6 | P06 MemoryRetriever/MemoryEmbeddingStore 读侧修正 | C36, C38, C37, C35 | visible | 是 |
| 7 | P07 SessionStore 清理定时器改为惰性 | C41 | internal | 否 |
| 8 | P08 SessionStore 维度写入契约与快照校验 | C42, C43, C63 | visible | 是 |
| 9 | P09 会话上下文按优先级装配（SessionStore + insightAnalyst） | C44 | internal | 否 |
| 10 | P10 ActiveContext 观察压缩拆 envelope 与 ledger 补全 | C21, C23, C24, C25 | visible | 是 |
| 11 | P11 ActiveContext 计划提取授权与解析 | C22 | internal | 否 |
| 12 | P12 MemoryCoordinator scope 守卫、预算调用与诊断 | C40, C39, C25, C35 | visible | 是 |
| 13 | P13 L4 记忆包校验与渲染 | C49, C50, C51, C25 | internal | 否 |
| 14 | P14 ContextWindow 压缩保留运行记忆与证据 | C01, C02, C03, C07, C08 | internal | 否 |
| 15 | P15 ContextWindow 压缩信号、L4 开关与预算解析 | C04, C05, C06 | visible | 是 |
| 16 | P16 PlanTracker 偏差度量、步骤匹配与端口统一 | C16, C17, C18, C19 | visible | 是 |
| 17 | P17 探索策略配额出口与 nudge 文本单源 | C12, C13, C11, C63 | visible | 是 |
| 18 | P18 ExplorationTracker 文本轮转换、回退与局部缺陷 | C10, C14, C15, C63 | visible | 是 |
| 19 | P19 ConversationStore 持久化健壮性 | C45, C46, C47, C25 | visible | 是 |
| 20 | P20 Evolver 提示对齐 Core 审计与影响证据 | C52, C35 | internal | 否 |
| 21 | P21 Analyst/Gate 修复类提示纠偏 | C53, C54, C55 | internal | 否 |
| 22 | P22 Producer 证据段渲染与发现分流 | C60, C61, C62 | internal | 否 |
| 23 | P23 Producer/Scan 提交字段合同单源 | C59 | internal | 否 |
| 24 | P24 PipelineStrategy fast-retry 复用原阶段提示（跨层配套） | C58 | visible | 是 |
| 25 | P25 公开面变更（依赖决定②） | C63, C66, C57, C48, C15 | public-api | 是 |
| 26 | P26 缓存与图谱未接线链路（依赖决定①） | C64, C56 | public-api | 是 |
| 27 | P27 严格分析上下文投影去留（依赖决定④⑤） | C65 | cross-repo | 是 |
| 28 | P28 宿主侧配套（跨仓，需授权） | C36, C37, C41, C43, C47 | cross-repo | 是 |

### P01 注释与文档漂移纠偏（无行为变化）

- 问题：C09
- 文件：src/agent/context/ContextWindow.ts, src/agent/context/ConversationStore.ts, src/agent/context/exploration/NudgeGenerator.ts, src/agent/context/exploration/SignalDetector.ts, src/agent/memory/EpisodicConsolidator.ts, src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryCoordinator.ts, src/agent/memory/SessionStore.ts, src/agent/prompts/index.ts, src/agent/prompts/insightGate.ts, src/agent/prompts/insightProducer.ts
- 改法：按 C09 清单只改注释与 JSDoc；同时修 C63 中纯注释部分（ActiveContext.ts:745、lightweight、SEARCH_TOOLS 口径说明、SessionStore L418）。
- 测试（先 RED）：无需新测试；运行 npx tsc -p tsconfig.json --noEmit 与 Biome lint，确认 dist 签名无变化。
- 风险：极低。注意不要为让旧注释成立而补能力。
- 对外影响：none；需用户决定：否

### P02 本地死代码清理（不触公开面）

- 问题：C20, C63
- 文件：src/agent/context/exploration/SignalDetector.ts, src/agent/memory/PersistentMemory.ts, src/agent/prompts/scanPrompts.ts
- 改法：SignalDetector graph 信号只读 entity；删除 PersistentMemory 末尾 ProjectSemanticMemory 别名与 default 导出、scanPrompts 的 default 导出（均不在签名基线内）。删除前 rg 确认 src/test/宿主无默认导入。
- 测试（先 RED）：RED 不适用（死代码删除）；运行 contract-surface、ExplorationStrategies、scan-run-projection 测试与 lint:public-api 签名检查确认基线不变。
- 风险：低：若有未发现的默认导入会编译失败，tsc 可发现。
- 对外影响：none；需用户决定：否

### P03 MemoryStore 去重相似度、候选窗口与 compact 计数

- 问题：C30, C29, C34, C25, C35
- 文件：src/agent/memory/MemoryStore.ts, src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryRetriever.ts, src/agent/memory/PersistentMemory.ts, test/memory-context.test.ts
- 改法：computeSimilarity 无 token 时退化为精确比较；getCandidates/findSimilar 增可选窗口参数（默认 50），MemoryConsolidator 传 ≥MAX_MEMORIES；归档 SQL 加 importance>1 并修 compact 注释；touchAccess/safeParseJSON 改 catch(err: unknown) 记 warn，deserialize 用 Array.isArray 校验。
- 测试（先 RED）：先写 RED：两条无关西里尔文/韩文都 ADD、相同西里尔文 UPDATE；>50 条无关记忆后复述最早一条判 UPDATE（固化与 append 各一）；importance=1 行不计 archived；enforceCapacity 501+ 条淘汰顺序与 forget/archive 阈值（C35）。memory-context 需在 Node 22 环境运行；纯函数相似度用例放在不依赖 better-sqlite3 的文件。
- 风险：中：窗口扩大后每条候选扫描最多 500 行，需在一次 consolidate 内缓存分词；固化统计变化可能影响宿主日志断言。Core MemoryRepository 同类缺陷不在本仓修。
- 对外影响：visible；需用户决定：是
- 决定问题：固化统计中 ADD 减少、UPDATE/MERGE 增多、无 token 文本不再被误合并，是否接受？Core MemoryRepository.computeSimilarity 的同一缺陷是否另交 AlembicCore 窗口？

### P04 MemoryConsolidator 写入路径正确性

- 问题：C27, C28, C31, C32, C35
- 文件：src/agent/memory/MemoryConsolidator.ts, src/agent/memory/MemoryStore.ts, src/agent/memory/EpisodicConsolidator.ts, test/memory-context.test.ts
- 改法：循环开头归一化候选 type；CandidateMemory 声明来源字段；收紧矛盾检测并对同批不同维度改 ADD；替换/MERGE/UPDATE 同步或合并来源元数据（MemoryUpdates 与 MemoryStore.update 增 sourceDimension/sourceEvidence）；MERGE 超长降级 ADD；汇总日志与 Episodic 返回值带 replaced。
- 测试（先 RED）：RED：两条一致但含 avoid 的不同维度发现都保留；无 type 候选不合并进 insight 行；MERGE 后 tags/relatedEntities 为并集；接近 500 字时 MERGE 降级为 ADD 且不计 merged；UPDATE 路径 importance 取最大、access_count+1。需同步检查现有“批内矛盾（同句加否定）”用例仍判矛盾。
- 风险：中：矛盾判定收紧可能漏判真正的反转陈述；用 SIMILARITY_MERGE 门槛加主题交集比例平衡，并保留诊断日志便于回看。
- 对外影响：visible；需用户决定：是
- 决定问题：同批不同维度的“矛盾”改为都保留、MERGE 超长改为新增（记忆条数略增），是否接受？

### P05 EpisodicConsolidator 空候选保护与端口精简

- 问题：C26, C33, C35
- 文件：src/agent/memory/EpisodicConsolidator.ts, src/agent/memory/MemoryConsolidator.ts, test/memory-context.test.ts
- 改法：0 候选时跳过 clearPreviousBootstrap 并 warn、返回 clearSkipped:true；MemoryConsolidator 对同条件短路作双保险并把清除日志提升为 info（带删除条数）；删除不可达字符串分支、未用端口成员与恒真开关；SessionStoreLike 增可选 getTierReflections 优先调用。
- 测试（先 RED）：RED：空 SessionStore + clearPrevious:true 后旧 bootstrap 记忆仍在且返回 clearSkipped；Tier 反思与 analysisText 正则提取的数量/type/importance；clearPrevious=false 时 compact 在事务外执行。
- 风险：低：只在 0 候选时改变行为；部分维度成功时仍会整代替换（产品决定，未处理）。虽在依赖顺序上位于 P03/P04 之后，但它与二者无代码依赖，作为 high 可最先实施。
- 对外影响：visible；需用户决定：是
- 决定问题：0 候选时保留上一代 bootstrap 记忆是否同意？“仅部分维度成功时是否允许整代替换”是否另立产品需求？

### P06 MemoryRetriever/MemoryEmbeddingStore 读侧修正

- 问题：C36, C38, C37, C35
- 文件：src/agent/memory/MemoryRetriever.ts, src/agent/memory/MemoryEmbeddingStore.ts, test/memory-context.test.ts
- 改法：sidecar 为空时跳过 query embedding 与逐行 hash 并报 no-stored-vectors；无 query 排序改有界热度；未绑定实例遇已绑定 sidecar 时不加载不覆盖并报诊断；has/getMissingIds JSDoc 写明只判断 id。
- 测试（先 RED）：RED：空 sidecar 时 embeddingFn 不被调用且有诊断；有匹配向量仍混合排序；多次无 query 注入后新高重要性记忆仍进 top-N；未绑定 store 读取已绑定文件不加载、写盘不丢 profileId。
- 风险：低到中：跳过 query embedding 只去掉无效调用；未绑定 store 的行为变化属已导出类语义，当前宿主兜底实例无 embeddingFn 看不到差异。真正启用向量召回属 P28。
- 对外影响：visible；需用户决定：是
- 决定问题：未绑定 profile 的 MemoryEmbeddingStore 遇已绑定 sidecar 改为不加载不覆盖，是否同意？向量召回走方案 A（宿主接线）还是只做本包的方案 B？

### P07 SessionStore 清理定时器改为惰性

- 问题：C41
- 文件：src/agent/memory/SessionStore.ts, test/memory-context.test.ts
- 改法：构造期仅在显式 cleanupIntervalMs>0 时注册 timer（注释说明默认惰性的原因），cacheToolResult 写入前 #evictExpired()；可选让显式 timer 闭包经 WeakRef 持有。MemoryCoordinator.dispose 不连带 dispose 注入的 store（拥有关系属宿主）。
- 测试（先 RED）：RED：默认构造后 timerRegistry.diagnostics() 中无 SessionStore/cleanup；构造多个实例不新增条目；显式 cleanupIntervalMs 仍注册并能被 dispose 清除；过期条目在下一次写入时被清扫。现有用例普遍传 cleanupIntervalMs:0，无需改动。
- 风险：低：缓存在生产中本就不写入（C64），惰性清扫不改变可见行为。
- 对外影响：internal；需用户决定：否

### P08 SessionStore 维度写入契约与快照校验

- 问题：C42, C43, C63
- 文件：src/agent/memory/SessionStore.ts, src/agent/memory/SessionStoreSchema.ts, test/memory-context.test.ts
- 改法：storeDimensionReport 区分缺省 digest（沿用并重建 crossRefs）与显式 null（清空）；SessionStoreSchema 导出单 digest/单反思校验归一化，addDimensionDigest/addTierReflection 入口复用并告警；Schema 对存在但类型错误的字段抛错、dimId 与键不一致抛错；L819 catch 改类型守卫。
- 测试（先 RED）：RED：先 addDimensionDigest 再 storeDimensionReport(无 digest) 保留 digest 与 crossRefs；显式 null 清空；crossRefs 值为对象时被丢弃并告警、存储状态可通过自身 fromJSON；无报告维度续跑 keyFindings 为字符串不抛 TypeError；类型错误快照被拒绝。现有“坏报告不破坏旧代”“recovers malformed”类用例需复核预期。
- 风险：中：严格化快照校验可能拒绝历史上被静默接受的 checkpoint；缺失字段仍补默认以兼容旧快照。
- 对外影响：visible；需用户决定：是
- 决定问题：缺省 digest 沿用语义、畸形 digest 入口归一化告警、类型错误快照拒绝恢复，是否同意？宿主 parseDimensionDigest 边界归一化是否另行授权（跨仓）？

### P09 会话上下文按优先级装配（SessionStore + insightAnalyst）

- 问题：C44
- 文件：src/agent/memory/SessionStore.ts, src/agent/prompts/insightAnalyst.ts, test/llm-input-layering.test.ts
- 改法：buildContextForDimension 传入 tokenBudget 时按“跨维度建议/反思 > 相关维度发现 > 文件清单”装配后截断；insightAnalyst 改用对象形式传 {focusKeywords, tokenBudget: memoryBudget.sessionStore}，保留外层兜底截断与诊断，反思去重改比对实际注入文本。
- 测试（先 RED）：RED：8 个以上维度、1400 预算时提示仍含 crossRefs 与 suggestionsForNextTier，截断诊断仍发出。同步核对 llm-input-layering 中会话反思去重与持久记忆预算用例。
- 风险：低：只改变模型可见的段落顺序与保留内容；签名不变（数组形式调用保留兼容）。
- 对外影响：internal；需用户决定：否

### P10 ActiveContext 观察压缩拆 envelope 与 ledger 补全

- 问题：C21, C23, C24, C25
- 文件：src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryFlushContract.ts, src/agent/utils/toolOutcomes.ts, test/ActiveContext.test.ts
- 改法：抽私有拆包 helper（用 #tools/kernel isToolResultEnvelope，删除本地弱守卫），#compressObservation 与 ledger 共用；失败加 [status] 前缀；策略异常 catch(err: unknown)+warn，ledger 跳过/截断 info；code.read 部分失败进入 failureSet；buildObservationMeta 去掉完整序列化；MemoryFlushContract 注明 toolCallSummary 为人类可读摘要。
- 测试（先 RED）：RED：以生产形态 envelope 调 recordToolCall 后 distill().toolCallSummary 不含 callId/startedAt，code 条目含匹配/文件信息、graph 含类名；traceRecord 实际传入的真实信封通过严格守卫；部分失败批量读取的 ledger 含失败路径。现有只按条数断言的 toolCallSummary 用例需改为内容断言。
- 风险：中：严格守卫若拒绝某种真实信封会改变 ledger 与 resultType，需用 runtimeBridge 产出的信封做夹具验证。
- 对外影响：visible；需用户决定：是
- 决定问题：宿主 SessionStore 与 DimensionResultConsumer/SkillConsumer 拼接的 toolCallSummary 将从元数据噪声变为真实摘要（宿主无需改码），是否接受？

### P11 ActiveContext 计划提取授权与解析

- 问题：C22
- 文件：src/agent/memory/ActiveContext.ts, test/ActiveContext.test.ts
- 改法：extractAndSetPlan 入口一次性消费授权（或按 iteration 过期），clear() 重置；三分支 debug 诊断；允许授权或命中计划标记时的 1 步计划，列表内空行后继续收集；保留问句占比防御。
- 测试（先 RED）：RED：授权覆盖、未授权拒绝、授权过期拒绝、clear 不残留、1 步计划、空行分隔列表六条。需与 PlanTracker 的 1–3 步提示核对。
- 风险：低：可能让单条编号列表在授权轮被当计划，已用授权窗口与计划标记限制。
- 对外影响：internal；需用户决定：否

### P12 MemoryCoordinator scope 守卫、预算调用与诊断

- 问题：C40, C39, C25, C35
- 文件：src/agent/memory/MemoryCoordinator.ts, src/agent/memory/MemoryPrompt.ts, src/agent/profiles/AgentStageFactoryRegistry.ts, test/memory-context.test.ts
- 改法：noteFinding/#dynamicPromptForBudget 在多 scope 且无 scopeId 时拒绝并 warn，单 scope 回退记 debug；删除 AgentStageFactoryRegistry 中空操作的 allocateBudget('producer') 调用；searchEvidence 降级分支记 debug、四处静默 catch 补日志、(err as Error) 改守卫；persistent 读取 error 的 reason 带 err.name。
- 测试（先 RED）：RED：两个 scope 并存不传 scopeId 调 noteFinding 被拒并有诊断；单 scope 仍可写；handler 层在无 SessionStore 时调 get_previous_evidence 能在日志中定位降级。加一条 MemoryCoordinatorLike 类型兼容断言（const _: MemoryCoordinatorLike = new MemoryCoordinator()）。
- 风险：低：生产链路均显式传 scopeId；AgentStageFactoryRegistry 改动属 profiles 层文件，宿主无差异。
- 对外影响：visible；需用户决定：是
- 决定问题：多 scope 并存且未传 scopeId 时 noteFinding 改为拒绝写入（当前无生产调用方），是否同意？

### P13 L4 记忆包校验与渲染

- 问题：C49, C50, C51, C25
- 文件：src/agent/context/l4MemoryPackage.ts, src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 改法：validateL4Summary 对中文用 n-gram、英文过滤停用词，失败针去布尔末段；渲染 Unresolved Questions 段并在摘要提示要求保留 finding id、失败行与未决问题；工具摘要按来源设配额；readDistilled 把 distill_failed 写入 failureState。
- 测试（先 RED）：RED：中文发现+中文改写摘要通过；仅含平凡词 true 的摘要不通过 failure_state；非空 unresolvedQuestions 出现在渲染文本；20 个成功调用+蒸馏摘要时保留蒸馏摘要；distill 抛错时包内有 distill_failed。
- 风险：低：L4 默认关闭；开启时误拒减少。
- 对外影响：internal；需用户决定：否

### P14 ContextWindow 压缩保留运行记忆与证据

- 问题：C01, C02, C03, C07, C08
- 文件：src/agent/context/ContextWindow.ts, test/ContextWindow.test.ts
- 改法：投影保留 L4 摘要不参与折叠；L1 使用与 limitToolResult 共用的“保尾注截断”辅助函数；compactL4 abort 归为 cancelled；snipHeadTail 收缩后重算 marker；删除 limitSearchResult 不可达分支、末尾改 snipHeadTail，limitFileContent 单行超长退化为字符级截断。
- 测试（先 RED）：RED：L4 → 追加 ≥10 轮 → provider 预算压缩后投影仍含摘要；L1 截断后旧结果仍含完整 [evidence] 尾注且二次 L1 幂等；provider 在 abort 时 reject 返回 cancelled；小 budget marker 数字等于实际省略量。现有 'L1 头尾幂等'、'provider-input budget 折叠'用例需复核。
- 风险：低：保留摘要与尾注会略增投影 token，仍受 L3 与预算约束。
- 对外影响：internal；需用户决定：否

### P15 ContextWindow 压缩信号、L4 开关与预算解析

- 问题：C04, C05, C06
- 文件：src/agent/context/ContextWindow.ts, src/agent/runtime/BudgetController.ts, src/agent/service/SystemRunContextFactory.ts, test/ContextWindow.test.ts
- 改法：按方案(b)修注释并让 BudgetController 激进路径日志写出实际 level；按用户选择收敛 L4 开关；resolveTokenBudget 回退路径记日志，SystemRunContextFactory 传 provider 名。
- 测试（先 RED）：RED：只有 session 压力时 compactIfNeeded 只到 L1（锁定行为）；resolveTokenBudget 在 env=auto、registry 命中、正则回退、默认值四条路径的结果与日志；L4 开关关闭时 compactL4 短路。
- 风险：中：传 provider 名可能改变部分模型的 tokenBudget；L4 开关收敛可能改变“只开 env”的执行路径。
- 对外影响：visible；需用户决定：是
- 决定问题：L4 唯一开关以 env 还是 enableL4LLM 为准？是否同意 SystemRunContextFactory 传入真实 provider 名（部分模型预算数值会变）？

### P16 PlanTracker 偏差度量、步骤匹配与端口统一

- 问题：C16, C17, C18, C19
- 文件：src/agent/context/exploration/PlanTracker.ts, src/agent/context/exploration/ExplorationStrategies.ts, src/agent/context/ExplorationTracker.ts, test/ExplorationStrategies.test.ts
- 改法：按用户选定方案重定义 deviationScore 与 adherence；语义回退排除总结步骤、词边界、多字中文、文件目标白名单与软匹配；只统计探索类动作；抑制原因经 ExplorationTracker 记 debug；ExplorationTrace 纳入 ok/successfulReadPaths 并删除 ActiveTrace 与强转。
- 测试（先 RED）：RED：每轮命中 1 步在 replanInterval 前不触发 planning；连续 3 轮未命中才触发；replan 后分数不延续；“总结分析发现”不被 code.search 完成；“按类型分类”不被 graph 完成；Node.js 计划步骤可被搜索完成；3 轮仅 note_finding 或失败读不增长 consecutiveOffPlan；三种抑制原因有日志。
- 风险：中：匹配收紧会让部分步骤更难被自动标完成；保持“近似、建议性”定位，不新增门禁。VERIFY 是否停止 replan 留给决定④。
- 对外影响：visible；需用户决定：是
- 决定问题：偏差度量选(a)计划外动作占比还是(b)只用连续 3 轮偏离？replan nudge 将明显减少，是否接受？

### P17 探索策略配额出口与 nudge 文本单源

- 问题：C12, C13, C11, C63
- 文件：src/agent/context/exploration/ExplorationStrategies.ts, src/agent/context/exploration/NudgeGenerator.ts, src/agent/context/ExplorationTracker.ts, src/agent/runtime/AgentRuntime.ts, test/ExplorationStrategies.test.ts, test/runtime-efficiency.test.ts
- 改法：RECORD→SUMMARIZE 增配额不可达出口并记 warn，RECORD hint 显示已核实数；convergence 加证据门槛、措辞与停滞反思间隔；终结/收敛文本收敛到 NudgeGenerator 单源并按 pipelineType 生成（Tracker 与 AgentRuntime digestNudge 改为调用）；bootstrap 一次性标志在发出后才置位并留抑制诊断。
- 测试（先 RED）：RED：ledgerDistinctFiles=0 且全部未核实时 RECORD 能在出口条件下进入 SUMMARIZE；analyst ev=0/iteration=10/stale=3 不发“已充分探索”；VERIFY 回文本两跳转换拿到严格版终结指令；producer PRODUCE 收敛 nudge 要求 Markdown；bootstrap 限流丢弃时标志不被消耗。
- 风险：中：改变模型可见指令文本与部分运行的阶段时序；AgentRuntime 属 runtime 层文件，需同步该层单元。
- 对外影响：visible；需用户决定：是
- 决定问题：analyst 退化台账提前收口、零证据不发收敛提示、终结阶段统一严格版指令、PRODUCE 收敛改 Markdown，是否接受？出口条件选“无文件台账”还是“连续 N 轮无新核实”？

### P18 ExplorationTracker 文本轮转换、回退与局部缺陷

- 问题：C10, C14, C15, C63
- 文件：src/agent/context/ExplorationTracker.ts, src/agent/runtime/AgentRuntime.ts, test/ExplorationStrategies.test.ts
- 改法：增加本轮转换标记，onTextResponse 已转换时跳过二次转换并记 info；非终结转换无 nudge 时回退 buildTransitionNudge；AgentRuntime 文本路径补发 endRound 转换 nudge；rollbackTick 感知同 tick 转换；skipped 早返回前重置搜索标记；未知 strategy 名记 warn。
- 测试（先 RED）：RED：≥40% 轮次一次无新信息工具轮后接文本轮停在 VERIFY 且收到 VERIFY 转换提示；两次文本轮不跳过 VERIFY；maxIterations 强制终结与 forceTerminal 后同轮回退 phaseRounds 为 0；skipped 轮不泄漏搜索标记。现有 VERIFY 只断言 phases 字面量的用例保留。
- 风险：中：analyst 运行多出 VERIFY 轮，可能略增轮次；依赖 P17 的 nudge 单源。
- 对外影响：visible；需用户决定：是
- 决定问题：analyst 文本轮多出 VERIFY 阶段与转换提示（宿主阶段日志可见），并修改 AgentRuntime 文本路径，是否同意？

### P19 ConversationStore 持久化健壮性

- 问题：C45, C46, C47, C25
- 文件：src/agent/context/ConversationStore.ts, test/memory-context.test.ts
- 改法：append 移到索引头部（LRU）并按活跃度淘汰、记 info；#loadIndex 解析失败与过滤丢弃记 warn，无 wz 分支 tmp+rename 原子写；append 未知 id 自动登记并复用淘汰逻辑；load/删除/索引三处 catch 改守卫记日志。
- 测试（先 RED）：RED：活跃对话在 100 次 create 后仍在索引与磁盘；索引截断后 create 有 warn（可选增强时旧对话可重建）；append 未知 id 后 list 可见且受淘汰约束；load 读失败有 warn。若做重建增强，需更新 'recovers a malformed index shape' 预期。
- 风险：低到中：list 排序变化对宿主生产无影响（未调用 list）；原子写依赖同目录 rename。
- 对外影响：visible；需用户决定：是
- 决定问题：对话列表改为“最近活跃优先”并按活跃度淘汰，append 未知 id 改为自动登记（而非拒绝），是否接受？

### P20 Evolver 提示对齐 Core 审计与影响证据

- 问题：C52, C35
- 文件：src/agent/prompts/insightEvolver.ts, src/agent/runs/evolution/EvolutionAgentRun.ts, test/llm-input-layering.test.ts
- 改法：审计字段按计数渲染并处理缺失值；ExistingRecipeForEvolution 增可选 impactEvidence（与 EvolutionAuditRecipe 对齐）并渲染“变更影响（仅供定位）”；AuditHint 注释写明计数语义。
- 测试（先 RED）：RED：Core 形状 auditHint（symbolsAlive=1、sourceRefs 4 个）不渲染 100%/NaN；impactEvidence 的 reason 与前 5 个 affectedFiles 出现在提示；computeAnalystBudget(0/40/70/100/150/500, 20000) 档位与 verify-only rescan 小节（C35）。
- 风险：低：只改模型可见提示与类型层可选字段。
- 对外影响：internal；需用户决定：否

### P21 Analyst/Gate 修复类提示纠偏

- 问题：C53, C54, C55
- 文件：src/agent/prompts/insightAnalyst.ts, src/agent/prompts/insightGate.ts, src/agent/evaluation/qualityGates.ts, test/analysis-quality-gates.test.ts, test/llm-input-layering.test.ts
- 改法：删除 recall(tags:finding) 引导；rewrite/repair 优先列 groundedFiles 并另列仅提及路径；深度 retry 按 missing 分支，通用 gapHint 提为 qualityGates 导出常量。
- 测试（先 RED）：RED：提示不再出现 recall tags=finding；groundedFiles≠referencedFiles 时两份提示只把接地文件列为可引用；深度缺口通用分支不出现四槽清单且包含来源引导。更新 C9 深度缺口用例的维度名分支断言。
- 风险：低：qualityGates 导出新常量属 evaluation 内部（不在 prompts 公开名集）；需确认不进入签名基线。
- 对外影响：internal；需用户决定：否

### P22 Producer 证据段渲染与发现分流

- 问题：C60, C61, C62
- 文件：src/agent/prompts/insightProducer.ts, src/agent/prompts/producerFindings.ts, src/tools/runtime/handlers/memory.ts, test/llm-input-layering.test.ts
- 改法：buildCodeContextSection 两遍渲染保证每个文件引用在场并提示省略；带区间文档条目单独成节标注 provenance 用途；producerFindings 只认 '[unverified:'，memory.ts 无台账措辞改为不含 'unverified:'（tools 层文件）。
- 测试（先 RED）：RED：≥3 个满额（3 片段×30 行）文件时每个文件 path:行 引用都在场且有省略提示；带区间文档条目保留区间并标为仅 provenance；无台账发现进入已确认区。复核 evidence-collector-fidelity 闭环用例。
- 风险：低：引用行占用预算会减少片段总量；memory.ts 改动需同步 tools 层相关断言。
- 对外影响：internal；需用户决定：否

### P23 Producer/Scan 提交字段合同单源

- 问题：C59
- 文件：src/agent/prompts/producerRetry.ts, src/agent/prompts/scanPrompts.ts, src/agent/prompts/insightProducer.ts, test/llm-input-layering.test.ts, test/ExplorationStrategies.test.ts
- 改法：把 PRODUCER_SUBMIT_FIELD_CONTRACT 抽为 prompts 内部共享常量，重试提示复用并删 content.pattern、补 whenClause/dontClause；scan extract 示例带行区间，可选拼接 renderGuidance；summarize 改为单文件默认 fact、模式/规则须 scope:'narrow'；PRODUCER_SYSTEM_PROMPT 拆硬门与风格建议。
- 测试（先 RED）：RED：重试提示不含 content.pattern 且含 whenClause/dontClause；scan extract 示例匹配 SOURCE_REF_RE；summarize 提示含 scope:'narrow'；系统提示中祈使动词归入“不阻断”。同步更新 llm-input-layering:430、ExplorationStrategies:881 的文本断言。
- 风险：低：只改提示文本；/summarize 粘贴代码的 SOURCE_REF_NOT_FOUND 不在本包（跨仓产品决定）。
- 对外影响：internal；需用户决定：否

### P24 PipelineStrategy fast-retry 复用原阶段提示（跨层配套）

- 问题：C58
- 文件：src/agent/strategies/PipelineStrategy.ts, test/agent-surface-floor.test.ts
- 改法：fast-retry 分支不再调用 retryPromptBuilder，复用首轮 stagePrompt 并前置超时说明；stagePrompt 为空时回退重建并记 info（promptSource）。
- 测试（先 RED）：RED：mock reactLoop 首次 timedOut 且零工具，第二次拿到的提示包含原阶段发现与 evidence refs、不含“0 个提交被拒绝”；produce 与 analyze 两个阶段各一条。
- 风险：中：修改在 strategies 层，需该层单元确认与 retryBudget、上下文重置的交互。
- 对外影响：visible；需用户决定：是
- 决定问题：超时零工具的 fast-retry 改为复用原阶段提示，修改落在 PipelineStrategy（strategies 层），是否同意由该层实施？

### P25 公开面变更（依赖决定②）

- 问题：C63, C66, C57, C48, C15
- 文件：config/agent-public-api-signatures.json, src/agent/context/index.ts, src/agent/memory/index.ts, src/agent/prompts/index.ts, src/agent/context/ConversationStore.ts, src/agent/memory/MemoryCoordinator.ts, src/agent/memory/ActiveContext.ts, src/agent/memory/SessionStore.ts, src/agent/prompts/insightAnalyst.ts, src/agent/prompts/insightProducer.ts, test/contract-surface.test.ts
- 改法：按决定②删除或 @deprecated C63 清单中的无消费者方法与常量（含 signalBus、getQualityMetrics、SEARCH_TOOLS、旧 RT/WM 入口、fromJSON、checkpoint、DimensionFlushManifest、ANALYST/EVOLVER/PRODUCER_TOOLS、buildProducerPrompt v1、bootstrap 生成策略需同时参考决定④）；summarize 保留则修复（C48）；memory 子路径增纯类型导出（C66）；ANALYST_BUDGET 数值统一（C57）。每次删除附 src/test/宿主零引用扫描证据，同步签名文件。
- 测试（先 RED）：RED 不适用于删除；运行 lint:public-api 签名检查、contract-surface 测试与 tsc；保留并修复的 summarize 需补“超过 4000 字符不丢消息”用例。
- 风险：中：公开面变化影响潜在外部消费者；宿主生产代码不使用这些符号。
- 对外影响：public-api；需用户决定：是
- 决定问题：决定②：C63 清单中的无消费者公开 API 删除还是 @deprecated？summarize 保留还是删除？是否为 memory 子路径增加数据类型导出？ANALYST_BUDGET 数值是否统一？

### P26 缓存与图谱未接线链路（依赖决定①）

- 问题：C64, C56
- 文件：src/agent/memory/SessionStore.ts, src/agent/memory/MemoryCoordinator.ts, src/tools/kernel/context.ts, src/agent/prompts/insightAnalyst.ts
- 改法：按决定①：移除 SessionStore 只读缓存、Coordinator 缓存代理与 kernel getCachedResult 契约，或在 ToolRouter 读路径接线；图谱段不接线则删除 §9 与系统提示引用，接线则补超时/取消/诊断。
- 测试（先 RED）：移除路径以签名检查与 tsc 为主；接线路径需补读命中返回形状一致、图谱读取超时与 abort 诊断用例。
- 风险：中：删除缓存涉及宿主 SessionResultConsumer 的 cache 统计（跨仓）。
- 对外影响：public-api；需用户决定：是
- 决定问题：决定①：重复调用缓存与图谱接线的最终方向是什么？SessionStore 缓存与 Analyst 图谱段分别删除还是接线？

### P27 严格分析上下文投影去留（依赖决定④⑤）

- 问题：C65
- 文件：src/agent/memory/ActiveContext.ts, src/agent/memory/MemoryFlushContract.ts, src/agent/evaluation/analysisArtifact.ts, test/strict-production-chain.test.ts
- 改法：严格链由宿主承担则删除 Agent 内严格投影字段、绑定方法与 strictColdStart 分支；在 Agent 内接线则先确定绑定入口；严格契约下沉 Core 则类型导入改指 Core。
- 测试（先 RED）：删除路径需同步 strict-production-chain 测试；接线路径需端到端用例证明维度开始时绑定。
- 风险：中：涉及跨仓边界与严格链收敛。
- 对外影响：cross-repo；需用户决定：是
- 决定问题：决定④⑤：严格链分析上下文投影由宿主独立承担还是 Agent 接线？严格契约库归 Agent 还是 Core？

### P28 宿主侧配套（跨仓，需授权）

- 问题：C36, C37, C41, C43, C47
- 文件：../Alembic/lib/recipe-pipeline/generate/completion/CompletionSteps.ts, ../Alembic/lib/recipe-pipeline/generate/execution/RuntimeInitializer.ts, ../Alembic/lib/recipe-pipeline/generate/execution/DimensionContext.ts, ../Alembic/lib/http/routes/ai.ts
- 改法：可选宿主改动：固化后调用 embedAllMemories 并 flushSync、CompletionSteps 兜底实例传 profileId 或不传 embeddingStore（C36/C37）；generate 结束时 dispose SessionStore（C41）；parseDimensionDigest 边界归一化（C43）；/api/v1/ai/chat 对未知 conversationId 改走 create（仅当 C47 选择拒绝写入时）。本仓不擅自修改宿主。
- 测试（先 RED）：由宿主窗口按其测试规则补用例；Agent 侧先完成 P06/P07/P08/P19。
- 风险：中：跨仓改动需宿主窗口独立提交与验证。
- 对外影响：cross-repo；需用户决定：是
- 决定问题：是否授权宿主（../Alembic）窗口实施：向量固化接线、兜底实例 profileId、generate 结束 dispose SessionStore、digest 边界归一化？

## 未确定的发现

- U34-F15（ConversationStore 放在 Agent context 层是否越界，uncertain）：事实成立（node:fs 管理 JSONL、唯一生产消费者是宿主 HTTP 路由），但仓库规则把 context assembly/memory handoff 划给 Agent，文件设计含 system 类别与 MemoryCoordinator 端口，上一轮台账也列为 Agent 职责。缺少的是产品决定：对话持久化归宿主（Alembic lib）、Core 持久化层还是 Agent。建议与决定②及 C63/C48 一并由用户裁定。
- U33-F5（compactForProviderInputBudget 无变化时仍报 level=3 并重复写日志与 compactionLog、仍超预算无信号，unverified）：审阅者探针显示“无变化仍报 L3、重复写日志”，但未经对抗核实；缺少：(1) 生产中每轮重复日志的实际频率与 compactionLog 增长证据；(2) 压缩后仍超 maxProjectedTokens 的真实场景复现；(3) PCV inputProjection 消费 level 字段的方式。核实后可并入 P14/P15（新增 stillOverBudget 只是公开类型追加）。
- U35-F3（extractPathAndLine 把未核实标签中的 'code.read' 与 'Foo.bar' 成员访问当作证据路径，unverified）：审阅者 tsx 探针给出 evidenceRefs[0]={path:'code.read'}，但未经对抗核实；缺少：生产中 L4 开启时 finding 证据串的真实形态（台账展开格式是否总带 E-n=file），以及 validateL4Summary 因伪路径误拒/误收的实际触发。核实后并入 P13。

## 已驳回的发现（不进入问题清单）

- U34-F8：scan 管线 PRODUCE 文本轮不给 nudge。路径可达，但每轮 getPhaseContext 已带提交提示，空转由 consecutiveIdleRounds 退出规则兜底；若担心空转应调 STRATEGY_PRODUCER 的退出阈值。
- U40-F5：MemoryStoreWriteError 只覆盖 INSERT 段。代码事实属实，但唯一诊断消费方 extractFromConversation 无调用方，且负 ttlDays 是测试有意使用的行为；随决定②一并处理。

## 待决问题

- C26/P05：bootstrap 0 候选时保留上一代语义记忆是否同意？“只有部分维度成功时是否允许整代替换”需要产品决定，是否另立需求（涉及宿主 CompletionSteps 固定 clearPrevious:true）？
- C36/P06/P28：记忆向量召回的产品意图——在宿主固化后接线 embedAllMemories 真正启用（跨仓），还是暂时只在 Agent 内跳过无效的 query embedding？
- C41/P07/P28：SessionStore 定时器改惰性后，是否仍授权宿主在 generate 结束时 dispose SessionStore（跨仓）？
- C16/P16：PlanTracker 偏差度量采用“计划外动作占比”还是“只用连续 3 轮偏离”？VERIFY 阶段是否停止 replan（随决定④阶段策略对象）？
- C10/C11/C12/C13（P17/P18）：探索状态机修复会改变模型可见指令与阶段时序（多出 VERIFY 轮、退化台账提前收口、终结统一严格版、PRODUCE 收敛改 Markdown），并需修改 runtime 层 AgentRuntime 文本路径，是否同意整体实施？
- C58/P24：fast-retry 修复点在 strategies 层 PipelineStrategy，是否由该层汇总单元统一实施（同时修 analyze 阶段同类问题）？
- C05/C06（P15）：L4 唯一开关以 env 还是 enableL4LLM 为准？是否同意传入真实 provider 名（部分模型预算数值变化）？
- C59：/api/v1/ai/summarize 对“项目外粘贴代码”的产出形态——入库候选（需解决 SOURCE_REF_NOT_FOUND）还是只返回摘要？属宿主路由与 scan 任务语义的跨仓决定。
- C30：Core MemoryRepository.computeSimilarity 存在逐字相同的“无 token 返回 1.0”缺陷，是否另交 AlembicCore 窗口？MemoryStore 第二套实现的归属仍待 RC6 SD-4。
- 决定①：SessionStore 只读工具缓存（C64）与 Analyst 代码实体图谱段（C56）分别删除还是接线？
- 决定②：C63 清单中的无消费者公开 API、C48 summarize、C66 memory 数据类型导出、C57 ANALYST_BUDGET 数值统一如何处理？
- 决定③：SessionStore 与宿主 DimensionContext 的双写、ContextWindow 的 V1 结构化兼容路径（C08）、ActiveContext 旧 RT/WM 入口是否随单宿主假设一起移除？
- 决定④⑤：严格分析上下文投影（C65）由宿主承担还是 Agent 接线？严格契约库归 Agent 还是 Core？bootstrap 生成策略（C63 中 createGenerateStrategy）是否随 insight/strict 链收敛删除？
- U34-F15：对话持久化（ConversationStore）归属 Agent、宿主还是 Core？
- 测试环境：memory-context.test.ts 依赖的 better-sqlite3 为 Node 22 编译，P03–P08、P12、P19 的 RED 用例需在 Node 22 环境运行，是否由总控提供该环境或在修复包中改用 node:sqlite 适配夹具？
