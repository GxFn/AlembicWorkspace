# AlembicAgent 文件级审阅索引

基线 `dabfb4faeb59784fa7f421b28eba385118bcf485`，入场清单561个文件。293个产品源文件及23个脚本均完整阅读实现正文；过程中变化的源文件有独立diff补读。

full＝实现主体/类型/字符串数据；partial＝定向正文；indexed＝结构/归属索引。测试正文未逐行穷尽，实际阅读与执行分开记录。源文件差异补读有hash，不代表后续改动自动通过审阅。

[机器清单](coverage.json)含版本与关联测试。表内路径相对AlembicAgent仓根。

## 产品源码

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `src/agent/context/ContextWindow.ts` | full | Provider历史、token投影及L1-L4压缩 | 保留首prompt与完整tool回合→截断/合并/折叠→可选L4记忆摘要 |
| `src/agent/context/ConversationStore.ts` | full | JSONL对话历史及索引 | create/append→LRU100→预算读取；AI摘要仅替换确认未变的原历史 |
| `src/agent/context/ExplorationTracker.ts` | full | 探索阶段机和指标总控 | tick→成功回执记证据/发现/提交→metrics/text transition→nudge/exit |
| `src/agent/context/exploration/ExplorationStrategies.ts` | full | analyst/producer/bootstrap阶段声明 | SCAN/EXPLORE/VERIFY/RECORD/SUMMARIZE转换、toolChoice和配额规则 |
| `src/agent/context/exploration/NudgeGenerator.ts` | full | 探索收敛、反思和结束提示 | 按优先级生成一次性nudge；bootstrap预算/TTL限流；区别阶段输出契约 |
| `src/agent/context/exploration/PlanTracker.ts` | full | 计划授权、步骤匹配和重规划诊断 | 仅成功探索动作→路径/语义匹配→完成/延续/偏离计数→有上限重规划 |
| `src/agent/context/exploration/SignalDetector.ts` | full | 新信息信号 | 成功工具回执→文件/搜索词/graph entity/query去重 |
| `src/agent/context/index.ts` | full | 上下文子路径出口 | 组合窗口/对话/探索/记忆包能力 |
| `src/agent/context/l4MemoryPackage.ts` | full | L4结构化记忆包、渲染和摘要覆盖校验 | distill+证据+失败+最近消息→有界package→摘要关键词/路径校验 |
| `src/agent/coordination/AgentRunCoordinator.ts` | full | 真实 Service 子运行分区、分 tier/并发限流、懒构造、stop-new、回调结算、部分结果、确定性 merger 与墙钟耗时。 | 父 RunInput → partitioner → child Service runs → settle hooks → merger/partialResult。 |
| `src/agent/domain/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | 公开兼容 facade → evidence Collector 与 memory EpisodicConsolidator。 |
| `src/agent/evaluation/DurableSemanticReviewRuntime.ts` | full | 可信 ledger/signing/model bootstrap，Core V5 durable gateway、harvest/物理见证绑定、隔离 provider 调用、取消超时与不可重用回执。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/IndependentValueReviewer.ts` | full | 冻结证据六轴独立价值评审，引用和轴配对校验、narrow/pass/reject，保留现有身份/跨仓G2兼容缺口。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/InvestigatedEmptyReviewer.ts` | full | 零产出终态委托 Core execution-denominator + KnowledgeDispositionReview，构造身份仅兼容不授 authority。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/MiningJudge.ts` | full | 离线四轴 refute-first judge，项目内声明范围重切、citation校验、30样本/负例/覆盖率/kappa校准和模型加载回执。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/StrictProductionFixtureEvaluation.ts` | full | 无网络 frozen-fixture 源字节/hash 驱动评估链；明确冻结输出来测 wiring，不证明真实模型质量。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/analysisArtifact.ts` | full | legacy 分析正文清理、证据/真实 memory finding 合并、受限根内锚点补读、质量分与 PCV 的上游工件。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/gateEvaluators.ts` | full | 质量门工件、深度+模块覆盖叠加、同轮 graph/range 回填、进化决策守恒、生产拒绝率跨尝试合计。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/qualityGates.ts` | full | 四维分数与候选/分析阈值、Core findings 底线、record_repair/summary_rewrite/analysis_retry/degrade 路由及深度接地。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。 |
| `src/agent/evaluation/stageBuilders.ts` | full＋差异补读 | scan 四阶段及只读关系发现两阶段工厂，artifact-aware Producer 提示和有诊断的 fallback。 | 执行/证据/模型输出 → 质量或独立审查 → typed verdict / durable attestation。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/evidence/EvidenceCapture.ts` | full | 证据类工具回执落账及 E-n 标注；连续 N／ 解析、partial 搜索命中保留、空证据跳过、secret-bearing 丢 range。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/EvidenceCollector.ts` | full | legacy Analyst 工具轨迹萃取：32k字符片段预算、每文件3片、30行，准确负空间、graph引用、按 finding 锚点补读。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/EvidenceLedgerStore.ts` | full | append-only JSONL、连续 E-n、canonical contentHash、hydrate/污染拒绝、部分尾行、权限加固、进程内 HMAC freshness。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` | full | 公共 production factory，capture/read facet 真实 WeakMap 绑定，坐标及 draft 白名单，默认脱敏/逐字见证物理隔离。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/evidenceFileClass.ts` | full | secret-bearing/source/config 来源分类数据表；只用于回读资格，不替代路径安全或内容脱敏。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/loopLedger.ts` | full | 每循环依据 dataRoot/job/session/dimension 打开唯一 authority；合成维度在空台账时 seed 兄弟证据。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/evidence/witnessGate.ts` | full | 逐字见证写盘前拒绝策略：1MiB、UTF-8往返/U+FFFD、固定高置信 token/JWT/PEM 子集，不改写内容。 | 工具/可信capture → JSONL或片段地图 → note_finding/producer/readback/strict witness。 |
| `src/agent/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | package exports → 明确 facade → 私有实现；消费者经包子路径接入。 |
| `src/agent/memory/ActiveContext.ts` | full | scope工作记忆、scratchpad、计划和观察账本 | 工具回执→成功/失败/部分结果→近邻保留及压缩→budget prompt/distill |
| `src/agent/memory/EpisodicConsolidator.ts` | full | 会话报告/反思到持久候选的提取 | findings+reflection+regex facts→候选→代际替换/固化收据 |
| `src/agent/memory/MemoryConsolidator.ts` | full | 持久记忆去重、冲突和事务固化 | 同type相似查询→矛盾替换/同义UPDATE/相关MERGE/ADD→容量淘汰 |
| `src/agent/memory/MemoryCoordinator.ts` | full | 记忆预算与scope协调器 | 分配analyst/producer/user预算→静态session/persistent+动态ActiveContext；失败诊断降级 |
| `src/agent/memory/MemoryEmbeddingStore.ts` | full | 带profile/contentHash的向量sidecar | 向量校验→缓存→2s延迟原子flush；错profile/旧content拒用 |
| `src/agent/memory/MemoryFlushContract.ts` | full | 维度蒸馏/flush DTO与高优先发现投影 | ActiveContext.distill→筛选importance阈值 |
| `src/agent/memory/MemoryPrompt.ts` | full | 三类模式预算与持久读取边界 | 分配→保留时间余量→MemoryReadPolicy→token预算投影 |
| `src/agent/memory/MemoryReadPolicy.ts` | full | 5秒默认记忆读取deadline/降级诊断 | runOperation合作signal→超时/取消/错误回执；有效向量检查 |
| `src/agent/memory/MemoryRetriever.ts` | full | 混合检索、prompt投影与向量回填 | recency.2+importance.3+relevance.5→token内选条→touch；回填前复核content |
| `src/agent/memory/MemoryStore.ts` | full | Core semantic schema上的SQL CRUD及相似度 | schema tripwire→SQLite操作→多脚本token补齐/候选窗口→反序列化 |
| `src/agent/memory/PersistentMemory.ts` | full | 持久记忆门面 | Core unwrapRawDb→Store/Retriever/Consolidator组合 |
| `src/agent/memory/SessionStore.ts` | full | 会话报告、证据、反思、缓存及checkpoint | 报告替换同步更新索引→按相关性prompt；序列化校验恢复；缓存兼容面未接生产 |
| `src/agent/memory/SessionStoreSchema.ts` | full | 会话快照验证与输入软归一 | 严格snapshot→structuredClone；digest/reflection malformed字段降级有诊断 |
| `src/agent/memory/index.ts` | full | 记忆子路径公开出口 | 暴露协调/存储/检索/契约，不自动装配宿主依赖 |
| `src/agent/policies/BudgetPolicy.ts` | full | 迭代/墙钟/会话输入与总 token 预算停止判定 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/policies/Policy.ts` | full | before/during/after 策略基类与 StepState 合同 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/policies/PolicyEngine.ts` | full | 有序首拒绝策略组合、工具 safety/fileScope 门与预算投影 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/policies/QualityGatePolicy.ts` | full | 回复长度、引用、工具次数和自定义质量校验 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/policies/SafetyPolicy.ts` | full | sender allowlist、共享终端安全检查、路径范围与禁用工具 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/policies/index.ts` | full | 策略公开转发 | Agent runtime → PolicyEngine → lifecycle/tool safety decision |
| `src/agent/production/StrictProductionPipeline.ts` | full | strict 私有聚合入口，重导出 analysisLoop/analyst/expressions/gates/lineage，未复制 Core 实现。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/StrictProductionPrompts.ts` | full | 严格 Analyst/Producer JSON 输出契约单源：模型提案、host-owned、host-sealed、neverEmit；仅当前 population 全量内联。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/StrictProductionStages.ts` | full＋差异补读 | strict analyze→G1→produce→G2，无工具；有界 epoch 端口、扩展登记差集校验、pass 后 seal、异常分类拒绝。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/production/strict/analysisLoop.ts` | full | 不可变上下文和 epoch/snapshot/outcome 哈希；append-only retry 进展守恒；Core expansion receipt 登记与最终日程封口。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/strict/analyst.ts` | full | 宿主事实/执行 authority+模型提案+独立审查合并，交 Core canonical population/cluster/induction/falsification，生成可复核 epoch/fixpoint。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/strict/expressions.ts` | full | 0/1/N Producer 表达集、前驱版本和两次语义修复、零处置封印、authored fingerprint 与终态表达守恒。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/strict/gates.ts` | full | Core typed gate return 适配与 strict Analyst/Producer 工具回执禁权校验。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/strict/lineage.ts` | full | epoch/fixpoint/frozen evidence 对账派生 knowledgeRootId/lineage；因果修复节点与跨进程完整性重建。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/production/strict/primitives.ts` | full | 严格链 ID集合、必填文本/hash、错误、递归冻结与两种历史兼容 canonical hash。 | 宿主/Core可信输入 → strict认知提案 → 校验/血缘/回执 → 宿主后续准入持久化。 |
| `src/agent/profiles/AgentProfileCompiler.ts` | full | 合并参数，编译 JSON profile/override，验证 fanout 与 concurrency 一致、支持 policy 种类，并生成 runtimeOverrides。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/AgentProfileRegistry.ts` | full | 持有声明快照；拒绝函数、Set/Map、RegExp、Date、非有限数等非 JSON 声明，读写不共享可变对象。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/AgentStageFactoryRegistry.ts` | full＋差异补读 | 装配 scan、relation、按 recipe 规模 evolution、动态预算 generate 或 strict 四阶段流水线。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/profiles/definitions/evolution.profile.ts` | full | evolution-audit 声明与 recipe 数驱动预算单源；首轮加两次重试总期限覆盖 stage 窗口。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/generate.profile.ts` | full | generate-session 的 tiered coordinator 与 generate-dimension 的 pipeline 声明。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/index.ts` | full | 把8组 profile 声明组合为 BUILTIN_PROFILES，含待退役 signal 和实验性扇出。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts` | full | module-mining-session 按 Core ProjectContext modules 分区；每个模块 child 使用 generateDimensionPipeline。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/plan.profile.ts` | full | plan-selection 的无能力 single profile；persona 由 Core renderPlanPersonaDescription 单源生成。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/relation.profile.ts` | full | 只读 relation_exploration profile；两阶段预算总期限 540s。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/scan.profile.ts` | full | scan-extract/scan-summarize 声明；共同 analyze 运行默认值与 scanPipeline 工厂。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/signal.profile.ts` | full | 保留 signal-analysis 公开兼容声明；目前无生产入口、auto 模式关联未注册工具。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/definitions/translation.profile.ts` | full | translation-json 无能力 single profile；一轮 JSON 翻译与英文目标 persona。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/presets/chatPreset.ts` | full | 对话运行时默认块：conversation+code_analysis、single、BudgetPolicy 与描述性 persona/memory。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/presets/evolutionPreset.ts` | full＋差异补读 | evolve→evolution_gate 默认块；补写重试仅 knowledge.manage 决策，不重做探索。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/profiles/presets/index.ts` | full | preset 默认块查询与策略实例化；按数据容器拷贝并保留函数/端口身份，生成 single/pipeline/fan_out。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/profiles/presets/insightPreset.ts` | full＋差异补读 | analyze→quality_gate→produce→rejection_gate；分析产物按门名交接，生产覆盖预算和拒绝重试各有语义。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/profiles/presets/types.ts` | full | preset 策略配置、阶段最小形状与 policy 工厂配置；区分 fan_out 运行时词汇与 fanout 声明词汇。 | JSON声明/params/context → stage factory + preset runtime defaults → CompiledAgentProfile。 |
| `src/agent/prompts/index.ts` | full | prompt与evaluation兼容出口 | 公开构造器与质量门桥接 |
| `src/agent/prompts/insightAnalyst.ts` | full | Analyst预算和分层prompt | 维度SOP+项目/记忆/图谱/增量信号→要求真实代码和note_finding |
| `src/agent/prompts/insightEvolver.ts` | full | 现有Recipe进化核验prompt | 已有Recipe+audit/impact导航→读真实代码→knowledge.manage三类决策 |
| `src/agent/prompts/insightGate.ts` | full | 质量门失败后的定向修复prompt | depth/引用/结构/发现不足分类→record repair或纯summary rewrite；已读/仅提及分离 |
| `src/agent/prompts/insightProducer.ts` | full | Producer结构化发现到候选prompt | 结构化finding唯一义务→bounded evidence/coreCode→Core字段合同→提交/去重 |
| `src/agent/prompts/producerFindings.ts` | full | 结构化finding展示 | 已确认按importance排序去重；unverified单列且不形成候选义务 |
| `src/agent/prompts/producerRetry.ts` | full | 提交字段合同与硬门/风格建议单源 | Core字段说明→失败回执计数→有限重提指令 |
| `src/agent/prompts/scanPrompts.ts` | full | extract/summarize扫描生产策略prompt | 共享提交合同+证据自救；允许仅补读已有定位文件 |
| `src/agent/runs/evolution/EvolutionAgentRun.ts` | full | 对非空待审 recipe 集运行 evolution-audit，按唯一期望 ID 校验每条成功决策，统计 proposal/deprecated/verified。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/module-mining/ModuleContextAssembler.ts` | full | 纯函数模块导航图谱、共同父目录分组、40 文件展示上限与超过60文件的目录贪心分箱。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts` | full | 选模块、规模封顶、超大模块拆分、contextMap 与动态 analyst 预算附着，交 coordinator，失败保留子结果。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/plan/PlanAgentRun.ts` | full | legacy PlanSelection 解析验证与 strict Plan 冻结上下文/0..2 次因果修复；只修模型可修复结构/语义，Core 决定计划是否合法。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/relation/RelationAgentRun.ts` | full | 两阶段只读关系发现后解析 JSON；非成功抛 partialResult，解析失败按既有决定回退零关系。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/result.ts` | full | runFailure 构造带原始结果 cause/partialResult 的 Error，失败不抹掉已确认副作用。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/scan/ScanAgentRun.ts` | full | 校验 extract/summarize，预装 fileCache 与系统 scope，运行服务后转扫描业务结果。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/scan/ScanRunProjection.ts` | full | 只从已持久化 knowledge.submit created 回执抽取 Recipe；零持久化返回任务 fallback 和明确诊断。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/systemTaskRunInput.ts` | full | 六类系统 run 共用 Input 装配；信号按需透传，未传信号保持历史键形状，fanout 期限为每 child。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runs/translation/TranslationAgentRun.ts` | full | 无工具翻译运行；非成功返回原文/error；JSON 解析恢复、缺字段回退与旁路诊断。 | 宿主领域输入 → buildSystemTaskRunInput → AgentService → 领域结果投影/错误。 |
| `src/agent/runtime/AgentEventBus.ts` | full | 事件发布、订阅与有界 request/reply | 隔离观察者错误；reset 取消待响应请求 |
| `src/agent/runtime/AgentExecutionTimeoutError.ts` | full | 运行超时错误与 owner 绑定的失败快照 | Runtime→Service；WeakMap 防止其他运行回执被误采信 |
| `src/agent/runtime/AgentInterfaceContract.ts` | full | 冻结的分支/普通输出/失败分类 manifest | 从 Core taxonomy 投影 Agent 合同并检查清单一致性 |
| `src/agent/runtime/AgentMessage.ts` | full | 统一消息及历史渠道工厂 | Service 构造消息；replyFn 投递与已完成运行结论分离 |
| `src/agent/runtime/AgentRuntime.ts` | full＋差异补读 | 唯一 ReAct 执行内核 | execute→Strategy→reactLoop→LLM→ToolPipeline→finalize；保留部分回执；增量：summaryMode改由阶段context声明；有Tracker但缺声明时固定dimension-digest并诊断，移除pipelineType/recordRepair推断；continueResult类型收窄 |
| `src/agent/runtime/AgentRuntimeBoundary.ts` | full | Agent/Core/Host 所有权与不支持路由 | manifest 公开说明；不实现 Codex host agent |
| `src/agent/runtime/AgentRuntimeResponsibility.ts` | full | 职责 seam、词汇表和配置旗标声明 | 静态约束材料；不自动执行其中声明的能力 |
| `src/agent/runtime/AgentRuntimeTypes.ts` | full＋差异补读 | Runtime/Loop/LLM/事件/诊断类型 | 统一公开 DTO；部分兼容字段仍为宽 Record；增量：LLMResult.type收窄为CONTINUE字面量 |
| `src/agent/runtime/AgentState.ts` | full | 运行状态机与快照 | idle→planning→executing↔reflecting→终态；观察投影不驱动业务重试 |
| `src/agent/runtime/AnalyzeGroundingGuard.ts` | full | 可选 analyze 文本 grounding 阻断 | 仅 enforcement=guard；连续阻断上限2，默认off |
| `src/agent/runtime/BudgetController.ts` | full | 运行用量、阶段增量、压缩压力与工具配额 | 75%/90%压力→压缩；L4显式开关、冷却和失败停止 |
| `src/agent/runtime/DiagnosticsCollector.ts` | full | 诊断、工具回执和计数聚合 | 有限非负数校验、阶段隔离合并、复制公开快照 |
| `src/agent/runtime/ExitController.ts` | full | 退出优先级及预算/空响应判断 | 已接线 before/afterLLM/afterTools；其他公开方法需区分未接线兼容面 |
| `src/agent/runtime/HookSystem.ts` | full | 优先级/once Hook 与观察故障隔离 | tool:execute:before 的 false 可阻断；抛错按既有合同诊断后继续 |
| `src/agent/runtime/LLMInputAssembly.ts` | full | 六节输入装配和阶段投影 | 身份/阶段/工具/任务/证据/动态上下文；预算裁剪与可见refs |
| `src/agent/runtime/LLMInputMeasurement.ts` | full | 完整请求的本地 token/重复块估算 | system+messages+tools；R1：遗漏独立 reasoningContent |
| `src/agent/runtime/LLMResultType.ts` | full＋差异补读 | LLM循环控制标识 | continueResult 驱动内部重试，不是提供商业务响应；增量：删除无运行分派消费者的TEXT/TOOL_CALLS/ERROR/FATAL常量 |
| `src/agent/runtime/LoopContext.ts` | full | 单 loop 可变状态与 read-view identity | runId/viewId/revision；消息、台账、Tracker、诊断与控制器 |
| `src/agent/runtime/MessageAdapter.ts` | full＋差异补读 | ContextWindow/简单数组两种历史接口 | 续接保留、裁剪、读取视图失效；简单数组无压缩有诊断；增量：抽象基类；删除未接线format/quota/compact方法与contextWindow getter；无合法readViewRevision窗口改为构造期拒绝 |
| `src/agent/runtime/PcvNodeEvidenceRecorder.ts` | full | PCV证据观察快照 | input→output→tool→finding→gate；有界sourceRefs与缺链诊断 |
| `src/agent/runtime/ProviderToolChoicePolicy.ts` | full | provider差异下的工具可见性决策 | 注册quirks驱动，DeepSeek analyze首轮例外；不授予工具权限 |
| `src/agent/runtime/SystemPromptBuilder.ts` | full | 静态身份与能力提示、预算/不可用工具说明 | 从capability/host availability生成；权限仍在执行门 |
| `src/agent/runtime/SystemRunContext.ts` | full＋差异补读 | 系统运行资源的共同投影 | 同scope trace/activeContext一致性；共享资源保持身份；增量：移除allowDistinctActiveContext，trace与activeContext必须同一对象 |
| `src/agent/runtime/ToolExecutionPipeline.ts` | full | 公开兼容入口与默认中间件装配 | createToolPipeline 是完整安全链；单独具名导出并非全集 |
| `src/agent/runtime/finalAnswer.ts` | full | 清除已登记nudge回显 | R2：全局 MEMORY_BLOCK_RE 在围栏保护之前执行 |
| `src/agent/runtime/forcedSummary.ts` | full＋差异补读 | 统一有界回执摘要 | 模式选择、取消/迟到丢弃、失败降级；无工具重新执行；增量：summaryMode必填且校验失败即抛错、不再本地推断；删除两个兼容入参与default export |
| `src/agent/runtime/index.ts` | full | runtime公开桶出口 | 兼容面仍导出，不能把可导入当作已接入主循环 |
| `src/agent/runtime/llmInput.ts` | full | 工具策略与provider输入预算 | 显式上限→模型窗口扣输出→128k；size守卫消费measurement |
| `src/agent/runtime/processEvents.ts` | full | 开发者可见过程事件纯投影 | 正文/metadata脱敏、隐藏reasoning原文；不持有运行状态 |
| `src/agent/runtime/toolPipeline/accessGates.ts` | full | 动作白名单、参数大小与安全策略 | 所有准入先于缓存；code路径按projectRoot规范化 |
| `src/agent/runtime/toolPipeline/callNormalization.ts` | full | 工具字段与note_finding兼容翻译 | record-only阶段触发条件单源 |
| `src/agent/runtime/toolPipeline/contracts.ts` | full | 管道最小Runtime/Loop端口及生命周期类型 | 类型依赖不拥有真实执行 |
| `src/agent/runtime/toolPipeline/duplicateCache.ts` | full | 确定性只读重复缓存 | 要求snapshot与manifest；可变code/memory/knowledge/evidence排除 |
| `src/agent/runtime/toolPipeline/engine.ts` | full | 正序before/executor/after驱动 | 短路仍跑after；后置失败回执按Error/context/call身份留存 |
| `src/agent/runtime/toolPipeline/observations.ts` | full | 证据、Tracker、trace与可选通知 | 默认装配含证据/Tracker/trace；observationRecord不在默认链 |
| `src/agent/runtime/toolPipeline/phaseGates.ts` | full | Evolution/RECORD/VERIFY/Producer阶段限制 | 在运行时限制动作，不依赖prompt约束 |
| `src/agent/runtime/toolPipeline/runtimeBridge.ts` | full | 唯一宿主router调用桥 | 请求组装→取消复查→execute→私有字段清理→回执/诊断 |
| `src/agent/runtime/toolPipeline/submissionLedger.ts` | full | 已持久化提交的去重与Producer台账 | 只依据真实created回执登记；不创建候选 |
| `src/agent/runtime/toolReceipt.ts` | full | 回执身份保存与模型显示配额 | 畸形信封仅text降级；code.read显示丢失使read-view失效 |
| `src/agent/service/AgentRunContracts.ts` | full | 声明 Profile、RunInput、RunResult、上下文、执行选项与注入 Runtime 的结构边界；明确哪些字段仅描述元数据。 | 宿主 RunInput → compiler → coordinator 或 builder → Runtime → Service 结果DTO。 |
| `src/agent/service/AgentRuntimeBuilder.ts` | full | 把编译产物展开为 preset、每次新建 capabilities、实例化 policy 工厂、注入宿主 provider/router/container 后构造 Runtime。 | 宿主 RunInput → compiler → coordinator 或 builder → Runtime → Service 结果DTO。 |
| `src/agent/service/AgentService.ts` | full | 校验与编译入口，选择协调或单 Runtime；有界取消预检、剩余期限、消息投影、结果状态归类及恢复超时诊断投影。 | 宿主 RunInput → compiler → coordinator 或 builder → Runtime → Service 结果DTO。 |
| `src/agent/service/SystemRunContextFactory.ts` | full | 按 provider/model 创建 ContextWindow、独立 MemoryCoordinator 维度 scope 与 analyst tracker。 | 宿主 RunInput → compiler → coordinator 或 builder → Runtime → Service 结果DTO。 |
| `src/agent/service/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | 宿主 RunInput → compiler → coordinator 或 builder → Runtime → Service 结果DTO。 |
| `src/agent/strategies/FanOutStrategy.ts` | full | 同 Runtime 的 item strategy 扇出，诊断隔离，显式共享循环资源时串行，默认合并摘要及 itemResults。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/strategies/PipelineStrategy.ts` | full＋差异补读 | 顺序执行阶段、工具/预算隔离、quality gate、多类修复、strict fail-closed、超时终态、producer 配额及 outcome 投影。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。；增量：summaryMode阶段声明与条件转发；详见delta-orchestration-review.md |
| `src/agent/strategies/SingleStrategy.ts` | full | 把消息、history、metadata context 与显式 options 委托 reactLoop。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/strategies/Strategy.ts` | full | Strategy/StrategyRuntime/StrategyResult 以及扇出 item 的最小合同。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/strategies/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/strategies/pipeline/attempt.ts` | full | 阶段准备和 reactLoop 共享截止时间；记录实际工具开始/完成，保留部分回执并标注 requiresReadback，关闭迟到观察入口。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/strategies/pipeline/contracts.ts` | full | PipelineRuntime 可选观察面与 StageResult 部分执行证据；未知 startedToolCalls 用 null 表示。 | Runtime.execute → Strategy → reactLoop/阶段门 → 回执、成本、diagnostics。 |
| `src/agent/tasks/AgentTaskHandlers.ts` | full | 待退役 ./tasks 的5个 DAG 包装器，工具 envelope 白名单与私有字段清理；4类工具不存在，关系发现有替代 run。 | 宿主 DAG 入口 → tool envelope/关系 run → 结构化业务结果，待退役。 |
| `src/agent/tasks/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | 宿主 DAG 入口 → tool envelope/关系 run → 结构化业务结果，待退役。 |
| `src/agent/utils/Redaction.ts` | full | 开发者文本脱敏门面 | applyRedactionFloor→text/report；展示与证据freshness同一入口 |
| `src/agent/utils/jsonReply.ts` | full | 模型JSON对象回复级联解析 | 围栏块→完整回复→首个配平对象；错误只保留类别 |
| `src/agent/utils/redaction/detectors.ts` | full | 工作树新增T1凭据形态检测表 | 共享scratch线性扫描→prefixed/JWT/header/cookie/URL/SAS区间→Floor追加 |
| `src/agent/utils/redaction/frozenBaselines.ts` | full | 四代历史规则冻结实现 | 供运行时重放自检和零回退底线使用，不在此演进规则 |
| `src/agent/utils/redaction/hiddenSpans.ts` | full | 宽/窄对齐和遮蔽区间oracle | marker lex→行pieces最早/最晚对齐→superset/subset；不可信行保守处理 |
| `src/agent/utils/redaction/legacyFloor.ts` | full | 四版底线并集与不动点 | 冻结规则+tracked replay自检→区间并集+T1→render→最多8轮；异常行fail-closed |
| `src/agent/utils/redaction/render.ts` | full | 按原位置单次渲染 | 原子marker/换行扩展→历史gap优先铺排→新marker fallback→provenance |
| `src/agent/utils/redaction/trackedReplay.ts` | full | 历史replace规则的来源追踪回放 | 字符segment provenance→解码/重编码→对照冻结输出→hidden/gaps/换行结构 |
| `src/agent/utils/toolOutcomes.ts` | full | 工具业务回执语义单源 | 展开envelope/data→成功状态→已持久化candidate、evolution及批量读成功/失败路径 |
| `src/ai/AiFactory.ts` | full | 公开 Provider 工厂；身份自动发现和受限 fallback | 配置身份→具体 Provider；仅不可恢复 provider 限制触发备选 |
| `src/ai/AiProvider.ts` | full | Provider 门面、延迟 Gateway、用量观察、独立 probe | chat/tools/structured/embed→Gateway；probe 独立30s/零重试；自定义子类保留文本降级 |
| `src/ai/AiProviderManager.ts` | full | 生成 Provider 热切换和 DI 补偿 | prepare→wire→sync→invalidate→notify；失败恢复路由并标记 recoveryRequired |
| `src/ai/configuration.ts` | full | 统一环境、别名、模型与连接解析 | config优先→provider环境→默认；trim key、冻结连接、只读就绪声明 |
| `src/ai/contracts.ts` | full | 厂商中立消息、工具、continuation、usage DTO | Provider/Gateway/Transport 共用，不携带运行时授权 |
| `src/ai/deepseekToolCallCompat.ts` | full | DeepSeek 显式 XML 工具声明兼容解析 | 避开代码围栏/嵌套块→allowlist过滤→标记compat调用→后续schema校验 |
| `src/ai/errors.ts` | full | 缺 key、HTTP、取消和非法模型输出错误 | 原始异常→安全状态/退避元数据→各层统一分类 |
| `src/ai/gateway/LLMGateway.ts` | full | 模型路由和可靠性/用量集中入口 | ModelRegistry→ParameterGuard→provider controller→Transport→用量+公开响应 |
| `src/ai/gateway/index.ts` | full | Gateway 公开出口 | 导出配置、请求、类与单例管理 |
| `src/ai/guard/ParameterGuard.ts` | full | 模型参数 allow/deny 与数值钳制 | 注册表约束→过滤诊断/有效temperature、maxTokens、toolChoice、effort |
| `src/ai/index.ts` | full | AI 包子路径出口 | 工厂、管理、注册表、参数守卫、transport 的公开组合 |
| `src/ai/management/ProviderUsageTracker.ts` | full | 请求级用量归属和单回调槽订阅 | 保留旧在途provider hook→检查计数→record→原观察者；不重试副作用 |
| `src/ai/management/contracts.ts` | full | 热切换最小Provider及计量端口 | Manager 与宿主 DI/TokenRecorder 类型边界 |
| `src/ai/providers/ClaudeProvider.ts` | full | Claude Provider轻量门面 | 固定身份→resolveProviderSettings→基类Gateway委托；embedding能力差异明确 |
| `src/ai/providers/DeepSeekProvider.ts` | full | DeepSeek Provider轻量门面 | 固定身份→resolveProviderSettings→基类Gateway委托；embedding能力差异明确 |
| `src/ai/providers/GoogleGeminiProvider.ts` | full | GoogleGemini Provider轻量门面 | 固定身份→resolveProviderSettings→基类Gateway委托；embedding能力差异明确 |
| `src/ai/providers/OllamaProvider.ts` | full | Ollama Provider轻量门面 | 固定身份→resolveProviderSettings→基类Gateway委托；embedding能力差异明确 |
| `src/ai/providers/OpenAiProvider.ts` | full | OpenAi Provider轻量门面 | 固定身份→resolveProviderSettings→基类Gateway委托；embedding能力差异明确 |
| `src/ai/registry/ModelDefs.ts` | full | 模型能力和参数限制声明类型 | provider身份、上下文窗口、reasoning、参数约束供路由读取 |
| `src/ai/registry/ModelQuirks.ts` | full | 模型兼容策略查询 | 注册表优先→名称fallback；DeepSeekV4和Google协议行为提示 |
| `src/ai/registry/ModelRegistry.ts` | full | 内置/动态模型注册表 | 明确provider匹配→未登记模型保守128k/8192定义；告警去重 |
| `src/ai/registry/ProviderConfig.ts` | full | Provider 默认模型/endpoint/环境变量表 | 配置解析和工厂身份共用单源 |
| `src/ai/registry/models/claude.ts` | full | claude模型声明数据 | id/API model/context/output/capability/reasoning/parameter/退役声明进入注册表 |
| `src/ai/registry/models/deepseek.ts` | full | deepseek模型声明数据 | id/API model/context/output/capability/reasoning/parameter/退役声明进入注册表 |
| `src/ai/registry/models/google.ts` | full | google模型声明数据 | id/API model/context/output/capability/reasoning/parameter/退役声明进入注册表 |
| `src/ai/registry/models/ollama.ts` | full | ollama模型声明数据 | id/API model/context/output/capability/reasoning/parameter/退役声明进入注册表 |
| `src/ai/registry/models/openai.ts` | full | openai模型声明数据 | id/API model/context/output/capability/reasoning/parameter/退役声明进入注册表 |
| `src/ai/shared/concurrency.ts` | full | 并发容量统一解析 | 显式配置→provider环境→google2/其他4；非法值构造拒绝 |
| `src/ai/shared/errorClassify.ts` | full | 纯错误分类 | 区分取消、本地输入、模型输出、408/429/5xx、网络及程序错误 |
| `src/ai/shared/reliability.ts` | full | provider并发、退避、限流和熔断 | 每HTTP尝试重新门禁；等待释放槽；半开独占；epoch隔离迟到结果 |
| `src/ai/shared/schemaValidation.ts` | full | Ajv方言编译缓存和严格结构化校验 | schema快照→LRU64→原样验证；有schema拒绝截断修复 |
| `src/ai/shared/structuredOutput.ts` | full | 结构化提取兼容出口 | 复用 shared/structuredOutput 实现 |
| `src/ai/toolTranscript.ts` | full | 工具历史闭环归一 | 完整assistant+tool回合保留；缺失/重复id或孤儿转文本并丢续接 |
| `src/ai/transport/ClaudeTransport.ts` | full | Anthropic SDK adapter | none删除工具→doGenerate→thinking/红acted metadata规范化 |
| `src/ai/transport/DeepSeekTransport.ts` | full | DeepSeek原生SDK与明确兼容路径 | 闭合tool历史→V4 thinking策略→原生调用或XML翻译→统一schema校验 |
| `src/ai/transport/GoogleTransport.ts` | full | Google SDK adapter及100条embedding批次 | 原生生成→签名续接；embedding批次验证，不返回半批 |
| `src/ai/transport/LLMTransport.ts` | full | HTTP生命周期和代理公共实现 | 代理配置/NO_PROXY→借用LRU8 dispatcher→runOperation期限→安全HTTP错误 |
| `src/ai/transport/OpenAiTransport.ts` | full | OpenAI Chat/Responses 与 Ollama SDK adapter | SDK doGenerate→sdkResponse；embedding按index重排并检查维度 |
| `src/ai/transport/index.ts` | full | Transport公开出口 | 公开抽象transport及四类适配器 |
| `src/ai/transport/sdkContext.ts` | full | 连接身份及消息投影哈希 | sha256(provider,endpoint,key)→continuation作用域；正文/调用/附件稳定哈希 |
| `src/ai/transport/sdkContinuation.ts` | full | 原生reasoning/签名捕获与回放 | 绑定身份+投影→校验顺序/范围→原生parts；旧历史显式未验证兼容 |
| `src/ai/transport/sdkErrors.ts` | full | SDK错误安全投影 | SDK本地输入→LLM_INVALID_REQUEST；2xx坏协议→LLM_INVALID_RESPONSE；HTTP保留状态 |
| `src/ai/transport/sdkProtocol.ts` | full | SDK协议输入输出归一 | 先编译工具schema→SDK prompt→工具id/名称/args/schema验证→usage/continuation |
| `src/evaluation.ts` | full | 公开 evaluation facade：durable review、冻结证据、独立价值与零产出 reviewer。 | package exports → 明确 facade → 私有实现；消费者经包子路径接入。 |
| `src/index.ts` | full | 显式聚合/兼容出口；转出本层已有实现，未创建第二条运行链。 | package exports → 明确 facade → 私有实现；消费者经包子路径接入。 |
| `src/production.ts` | full | 公开 production facade：durable review、真实 ledger factory、严格认知与表达合同。 | package exports → 明确 facade → 私有实现；消费者经包子路径接入。 |
| `src/runs.ts` | full | 公开 strict Plan 专用 facade，避免依赖内部 runs 目录。 | package exports → 明确 facade → 私有实现；消费者经包子路径接入。 |
| `src/shared/concurrency.ts` | full | 通用有限并发FIFO | 队列→微任务执行→finally归还许可 |
| `src/shared/observers.ts` | full | 同步/异步观察者隔离 | 业务结果与诊断失败解耦，避免异常观察者触发副作用重试 |
| `src/shared/operation.ts` | full | 单次异步操作deadline/取消终态 | 先锁终态后abort；32位timer分段；迟到resolve/reject不改结果 |
| `src/shared/packageAssets.ts` | full | 按需定位Agent包根 | 向上找package name；跳过不可读JSON，保留最终cause |
| `src/shared/projectPath.ts` | full | 文件端口词法+真实路径双重约束 | 词法根/realRoot预检查→最近存在祖先realpath→根内判定；拒绝悬空symlink |
| `src/shared/serialization.ts` | full | 会话缓存稳定序列化 | 对象键排序、Set/Map归一；非Core权威收据hash |
| `src/shared/structuredOutput.ts` | full | 无schema JSON提取/数组恢复 | 外层边界→字符串感知尾逗号→最多32个完整对象候选恢复；诊断不回显原文 |
| `src/shared/tokenUtils.ts` | full | 共享粗略token估算和Unicode安全截断 | 估算→二分前缀→含标记预算；非法预算回空且诊断 |
| `src/tools/catalog/CapabilityCatalog.ts` | full | manifest 注册与按选择集投影 flat schema | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/catalog/CapabilityManifest.ts` | full | kernel manifest 的旧路径类型转发 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/catalog/UnifiedToolCatalog.ts` | full | 冻结公开 ToolDefinition、handler 和 lazy 兼容目录 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/catalog/schemaQuery.ts` | full | 现代/旧 schema 查询入口与 fail-closed 输出收窄 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/index.ts` | full | 工具公开 facade | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/availability.ts` | full | 宿主动作/参数可用性快照合同 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/context.ts` | full | 调用身份、资源作用域、DI 与 runtime 端口 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/decision.ts` | full | 准入判定与 allow/deny 构造器 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/handler.ts` | full | 冻结的旧 InternalToolHandler 兼容合同与 context 转译 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/index.ts` | full | 包内 kernel 桶与私有结果规范化转发 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/knowledge.ts` | full | 知识读取、检索 DTO、管理端口 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/manifest.ts` | full | 能力元数据/风险/治理合同；多数字段为描述信息 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/presenter.ts` | full | 普通输出 text 投影与信封数据形状守卫 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/registry.ts` | full | ToolSpec/Action/Context/Capability、宿主端口与结果构造器 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/request.ts` | full | 外部 ToolCallRequest/ToolRouterContract | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/result.ts` | full | 稳定结果信封、JSON 安全化、D23 字段清理与显示预算 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/routing.ts` | full | 从服务合同解析并验证 router | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/toolSchema.ts` | full | schema 查询、selection 与 action allowlist 合同 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/kernel/toolSelection.ts` | full | 快照、归一、交集、动作/参数权限单一算法 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts` | full | 基于当前接线与选择集查询 schema 和 allowedTools | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/adapter/ToolRouterAdapter.ts` | full | ToolRouterContract 实现、context factory、稳定信封与 trust 派生 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/adapter/index.ts` | full | adapter 公开转发 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/admission.ts` | full | 准入拒绝的标准 data/状态/诊断 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/availability.ts` | full | 按真实宿主方法派生工具/动作/operation 可用性 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/cache/DeltaCache.ts` | full | 完整可见基线/指纹分离、行 LCS delta、写前 freshness 与容量控制 | router → code handlers → file/rg + scope cache + invalidation generation |
| `src/tools/runtime/cache/SearchCache.ts` | full | 有界 LRU 搜索缓存 | router → code handlers → file/rg + scope cache + invalidation generation |
| `src/tools/runtime/cache/index.ts` | full | 缓存公开转发 | router → code handlers → file/rg + scope cache + invalidation generation |
| `src/tools/runtime/compressor/OutputCompressor.ts` | full | 按命令加载 strict parser；stderr 保留；泛型回退/预算裁剪 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/index.ts` | full | 压缩器公开转发 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/GitDiffParser.ts` | full | 完整 hunk 完整性校验与 diff/stat 概要 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/GitLogParser.ts` | full | 完整/单行提交日志归一及20条上限 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/GitStatusParser.ts` | full | porcelain/human 状态分类与冲突保护 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/GrepParser.ts` | full | rg JSON/普通匹配输出解析、去重、30条展示 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/LintOutputParser.ts` | full | ESLint/tsc 诊断摘要、10条上限与数量一致性 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/PackageParser.ts` | full | npm/pnpm 安装摘要、警告/漏洞保留与失败回退 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/TestOutputParser.ts` | full | Vitest/Jest/Pytest/Mocha 汇总及失败详情完整性检查 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/TreeParser.ts` | full | tree/find/ls-R 转树；显式目标禁用忽略过滤 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/parsers/index.ts` | full | 8 个 parser 的兼容入口 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/compressor/strip.ts` | full | ANSI 清除、重复行压缩与 Unicode 边界头尾截断 | terminal.exec → compressor → strict parser / generic fallback |
| `src/tools/runtime/handlers/code.ts` | full | 源码搜索/全文区间批读/AST提纲/目录树/安全写入 | router → code handlers → file/rg + scope cache + invalidation generation |
| `src/tools/runtime/handlers/evidence.ts` | full | 证据 ref/子区间判错、台账检索及 fresh 源码逐字回读 | runtime evidenceLedger/memoryCoordinator/sessionStore → handler → structured result |
| `src/tools/runtime/handlers/graph.ts` | full | 只读 graph 分支方法路由、legacy 回退与取消 | registered handler → bound host read port/session store → result |
| `src/tools/runtime/handlers/knowledge.ts` | full | knowledge 动作分发与入口取消门 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/handlers/knowledge/authoring.ts` | full | 提交预处理、证据硬门、有限风格 repair、软建议与止损 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/contracts.ts` | full | Core RecipeProductionPort 别名及来源/维度合同 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/input.ts` | full | 提交和管理参数验证、维度注入、review queue limit 策略 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/management.ts` | full | Core 发布/复核/普通管理/进化提案与不确定写回执 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/operation.ts` | full | 写前取消、已确认写后取消诊断与安全观察日志 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/queries.ts` | full | search/detail/prime 读取 DTO 与降级诊断 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/sessionState.ts` | full | 每会话提交次数、拒绝/修复/豁免/就绪计数 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/sourceRange.ts` | full | 统一本项目有界源文件/行区间解析，拒绝 symlink 越界 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/sources.ts` | full | bare refs 接地、snippet 修复提示与 prepared item gate | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/submission.ts` | full | 完整提交编排到 Core createOrStage 单入口 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/knowledge/submissionResult.ts` | full | Core outcome 分类、提交已持久化回执与后置降级保护 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/memory.ts` | full | session save/recall、台账引用校验后 note_finding、前序证据 | runtime evidenceLedger/memoryCoordinator/sessionStore → handler → structured result |
| `src/tools/runtime/handlers/meta.ts` | full | 受限 schema 自省、计划存储、提交摘要复核 | registered handler → bound host read port/session store → result |
| `src/tools/runtime/handlers/recipeAuthoringGate.ts` | full | Agent 文件范围解析适配 Core authoring gate | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/recipeProductionAdapter.ts` | full | bounded 来源验证、coreCode 准入、retrievalProfile 确定性生成 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/searchCacheGeneration.ts` | full | 写/terminal 后以 WeakMap generation 失效搜索缓存 | router → code handlers → file/rg + scope cache + invalidation generation |
| `src/tools/runtime/handlers/submitEvidenceExpansion.ts` | full | 证据展开/新鲜度/来源修正/风格 repair 及候选提示 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/handlers/terminal.ts` | full | 终端输入/路径/安全门、宿主执行/显式直接降级、压缩与审计 | ToolRouter → terminal handler → static checks → sandboxExecutor / explicit plain exec |
| `src/tools/runtime/handlers/terminalSafety.ts` | full | shell 静态词法、嵌套/包装器检查、危险命令与只读正向约束 | ToolRouter → terminal handler → static checks → sandboxExecutor / explicit plain exec |
| `src/tools/runtime/index.ts` | full | 运行时子路径公开出口 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/parameters.ts` | full | Ajv 执行参数校验、64 项 schema 缓存和维度变体 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/recipeProductionContract.ts` | full | 知识生产检索 profile 与 bounded coreCode 提示合同 | knowledge handler → authoring/evidence preparation → Core port → authoritative receipt |
| `src/tools/runtime/registry.ts` | full | 7 工具/22 动作注册表与 action envelope schema 投影 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/router.ts` | full | 解析、准入、排队重检、互斥调度、handler 分发与字符串截断 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/selection.ts` | full | 宿主 availability 校验及不可变 registry 视图 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |
| `src/tools/runtime/toolsets/Capability.ts` | full | 能力扩展基类及上下文/步骤钩子 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/CapabilityRegistry.ts` | full | 7 个可实例化能力；拒绝 system_interaction 名称 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/Conversation.ts` | full | 对话能力、SOUL 和 project briefing 装配 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/Evolution.ts` | full | 进化工具/operation 收窄、只读取证终端意图 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/GenerateAnalyze.ts` | full | 分析阶段探索/证据记录能力与提示 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/GenerateProduce.ts` | full | 基于 findings 的只生产能力与证据硬要求 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/RelationExploration.ts` | full | 知识关系只读探索能力 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/RuntimeCapability.ts` | full | 能力到 kernel Def 与注册表权限摘要转译 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/ScanAnalyze.ts` | full | 增量扫描分析与 note_finding 要求 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/ScanProduce.ts` | full | 增量生产及证据自救读取通道 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/System.ts` | full | 仍公开但默认 registry 退役的全系统能力类 | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/runtime/toolsets/index.ts` | full | 能力公开转发（关系探索和 registry 不从此桶导出） | profile/runtime capability → allowedTools + prompt → schema/runtimeSafetyGate/router |
| `src/tools/workflow/WorkflowRegistry.ts` | full | workflow 定义注册表；不执行工作流 | schema selection → adapter → router admission/scheduler → handler → kernel envelope |

## 脚本

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `scripts/build-agent.mjs` | full | 清理本仓 dist 后执行 TypeScript NodeNext 构建 | 写本仓生成目录 dist；不写邻仓 |
| `scripts/check-agent-space-edges.mjs` | full | 只读 Core canonical 空间 DAG；校验 manifest/source 依赖与工具链底线 | 只读 node_modules Core 链接或相邻 Core config |
| `scripts/codemod-rename.mjs` | full | 默认 dry-run；规划相对 import 与路径字符串更新，--apply 后 git mv + 改文件 | --apply 修改本仓源码与引用；需给明确 rename map，非常规检查 |
| `scripts/eval-judge-calibration.mjs` | full | 人工标签校准 judge，冻结模型load receipt与源码hash，输出统计报告 | 可能调用真实provider；读取input指定项目源；写out目录 |
| `scripts/eval-mining.mjs` | full | 复制golden fixture到临时项目，组装AgentService/runScopedModuleMining并评分 | 可能调用真实provider；写临时目录和test-reports；临时根finally清理 |
| `scripts/eval-strict-production.mjs` | full | 冻结无网络严格生产语义fixture，保真receipt/lineage/hash与负例 | 读built模块与fixture，写报告；非真实模型评估 |
| `scripts/fixtures/strict-public-connected-probe.mjs` | full | 公共facade真实Core fact executor→分析→生产terminal→durable V5连接证明与11负例 | 只写os.tmpdir控制根和证据ledger，finally清理；邻仓仅作为包解析cwd |
| `scripts/guard-agent-release-package.mjs` | full | 阻止含file:../依赖的开发根直接pack/publish | 只读package与lock；失败是开发根的预期保护 |
| `scripts/lib/mining-eval-core.mjs` | full | 无IO评分/观测聚合/Markdown报告纯函数 | 无宿主副作用；关键词启发式不等于语义正确率 |
| `scripts/lib/mining-eval-runtime.mjs` | full | 内存生产网关、source hash receipt和judge诊断格式化 | 内存候选不发布；受真实根校验的证据读取 |
| `scripts/lint-agent-import-boundary.mjs` | full | 禁止Plugin/Codex/MCP/Skill交付实现进入Agent | 只读源码/配置/测试/脚本 |
| `scripts/lint-agent-public-api-boundary.mjs` | full | exact export分类、dist/types目标、contract matrix及禁用样例完整性 | 只读manifest/config |
| `scripts/lint-doctrine.mjs` | full | 正则检查模块级let/空Map/Set与副作用白名单登记 | 启发式静态门；不等于完整副作用证明 |
| `scripts/lint-implicit-keys.mjs` | full | AST识别_通道/字段/动态前缀，核对登记与读写方 | 只读src与config；host写入仍是登记事实 |
| `scripts/lint-layer-contract.mjs` | full | AST依赖图、type-only豁免、cross-area与文件级精确runtime import门 | 只读；--report仅输出观测图 |
| `scripts/lint-naming.mjs` | full | 按artifact类型检查文件命名/例外 | 只读文件名和config |
| `scripts/lint-provider-neutral-kernel.mjs` | full | 运行时/策略/评估层provider名字正则门与显式豁免标记 | 只读；简单去注释启发式，不是语义分析 |
| `scripts/probe-agent-public-strict-consumer.mjs` | full | 在Main消费环境fresh process跑连接probe，并用虚拟source做TS public consumer检查 | 要求相邻Alembic的agent链接；不写邻仓产品文件 |
| `scripts/probe-embedding-capacity-hint.mjs` | full | dist AI provider嵌入并发hint配置/env/default投影probe | 不发网络请求；只改当前子进程env |
| `scripts/smoke-agent-public-imports.mjs` | full | 15 exact subpath可导入、关键函数存在、deep路径拒绝 | 仅导入built模块；不证明业务行为 |
| `scripts/smoke-agent-public-signatures.mjs` | full | 逐出口runtime名字/种类/hash精确冻结 | 不比较函数参数、类型签名或业务行为 |
| `scripts/stage-agent-publish-package.mjs` | full | 生成发布暂存manifest、registry Core依赖与source commit元数据 | 重建本仓tmp/release目录；只读邻仓Core git/package且要求Core clean |
| `scripts/verify-agent-validation-floor.mjs` | full | 测试文件/AST声明数底线、公开出口数/Core引用基线/pack条目数与suite名字 | npm pack --dry-run --ignore-scripts；写本仓npm cache，不发布 |

## 配置

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `config/agent-public-api-boundary.json` | full | 15稳定公开入口、各层归属和禁用深导入矩阵 | 由public API lint和import smoke读取 |
| `config/agent-public-api-signatures.json` | full | 15出口的全部runtime binding/kind/hash及待收窄登记 | signature smoke精确比较，contract-surface测试核对废弃登记 |
| `config/agent-validation-floor.json` | full | 最少测试/pack底线和必有suite名称 | 历史护栏，不代表覆盖率或测试通过 |
| `config/core-import-boundary.json` | full | Core facade消费者扫描根/参考计数/禁用内部路径 | 实际scanner位于相邻Core；本仓不复制内核 |
| `config/implicit-keys.json` | full | 共享隐式通道、key族、字段与owner/writer登记 | 无人写通道显式unwiredReason；避免把声明当接线 |
| `config/layer-contract.json` | full | agent→ai/tools/shared；tools/ai→shared的runtime DAG及文件级边界 | type-only exempt；root facade有聚合权限 |
| `config/naming-lint.json` | full | src camel/Pascal、scripts/config kebab、barrel与profile family | test命名当前不纳入该门 |
| `config/side-effect-doctrine.json` | full | singleton/模块缓存与豁免登记 | 说明容许的例外与外部Core singleton边界 |

## 测试、fixture与辅助

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `test/ActiveContext.test.ts` | indexed | 测试：ActiveContext observation retention configuration；ActiveContext observation ledger | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/AgentRuntime.test.ts` | indexed；其后有变化 | 测试：runtime loop boundaries；agent runtime forced summary suppression | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/AiFactory.test.ts` | indexed | 测试：AiFactory fallback selection；isGeoOrProviderError | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/BudgetController.test.ts` | indexed | 测试：BudgetController L4 cooldown；BudgetController session pressure lifecycle | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ContextWindow.test.ts` | indexed | 测试：ContextWindow L4 compaction transcript safety；A-1 #compactL1 head+tail retention | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/DimensionSchemaVariant.test.ts` | indexed | 测试：M1a 维度 submit schema 变体（契约面=校验面）；M1c 深度槽双面在场 + 配额加权 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/EvidenceCapture.test.ts` | indexed | 测试：EvidenceCapture（E2 采集即落盘）；run-13 EVIDENCE_STALE 事故回归钉（判据×形态交叉） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/EvidenceLedgerBoundary.test.ts` | indexed | 测试：EvidenceLedger PCV 边界（主线零 Pcv 依赖） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/EvidenceLedgerStore.test.ts` | indexed | 测试：EvidenceLedgerStore；EvidenceLedgerStore partial tail repair | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/EvidenceToolAndQuota.test.ts` | indexed | 测试：evidence 工具（E4 全链可查） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ExplorationStrategies.test.ts` | indexed | 测试：analyst exploration strategy boundaries；R06 real pipeline exploration observations | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/LLMGateway.test.ts` | indexed | 测试：LLMGateway horizontal capabilities；LLMGateway model declaration diagnostics | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/Redaction.test.ts` | indexed | 测试：redactDeveloperText scalar secret boundaries；redactDeveloperText keeps ordinary source text verbatim | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/SubmissionSanitize.test.ts` | indexed | 测试：sanitizeSubmissionEvidence（E7）；repairStyleViolations（E7-R 修复子调用） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/SubmitEvidenceExpansion.test.ts` | indexed | 测试：checkFreshness（同区间/同截断/同脱敏一把尺）；expandEvidenceRefsForSubmit（E5 机械展开） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/active-context-runtime-envelope.test.ts` | indexed | 测试：ActiveContext with envelopes produced by the runtime bridge；ActiveContext summaries of production payload shapes (L6-P10a) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/active-context-summary-anchors.test.ts` | indexed | 测试：ActiveContext read summary only trusts an omission suffix on its own line；ActiveContext graph.overview summary | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-context-memory-doc-drift.test.ts` | indexed | 测试：agent context/memory/prompts doc drift guard | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-dcr-retirements.test.ts` | indexed | 测试：retired tool package exports；removed AiProvider enrich surface (Train B DCR default-delete) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-entry-comment-type-drift.test.ts` | indexed | 测试：system run context projection keeps concrete field types (U55-F10)；AgentRuntimeBuilder comments and casts match the code (U54-F8) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-event-bus-subscription-cleanup.test.ts` | indexed | 测试：AgentEventBus subscription cleanup | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-lifecycle.test.ts` | partial | 实际Runtime扇出、预算/诊断/metadata隔离和item超时分类；未覆盖全子失败经Service的状态。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/agent-message-reply-delivery.test.ts` | full | 对应主链的实际测试断言阅读 | fixture/mock→真实模块→回执断言 |
| `test/agent-profile-compiler-session-fields.test.ts` | indexed | 测试：AgentProfileCompiler 策略层会话字段告警 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-profile-declaration-readers.test.ts` | indexed | 测试：L8-C11 serviceKind 三条编译路径同口径；L8-C11 lifecycle=deprecated 编译告警 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-run-coordinator-abort-policy.test.ts` | full | stop-new声明、同tier排队取消、未实现枚举降级与logger隔离。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/agent-run-coordinator-duration.test.ts` | full | 墙钟耗时、并发/分tier、自定义merger、回调失败partialResult。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/agent-run-coordinator-observability.test.ts` | indexed | 测试：AgentRunCoordinator observability — concurrency source；AgentRunCoordinator observability — skips, cancellation and hooks | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-runtime-grounding-block-limit.test.ts` | indexed | 测试：analyze grounding guard 连续阻断上限（I38） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-runtime-internal-cleanup.test.ts` | indexed | 测试：agent runtime evidence ledger fallback job id；agent runtime capability step hooks | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-runtime-provider-input-limit.test.ts` | indexed | 测试：provider input limit follows the model context window (I14) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-runtime-quality-check-skip.test.ts` | indexed | 测试：AgentRuntime post-run quality check skip (I43 / L5-P44)；insight preset run-level quality policy removal (I43 / L5-P44) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-state-snapshot-copy.test.ts` | partial | 按疑点或兼容合同定向核对 | 未声称全文穷尽 |
| `test/agent-surface-floor.test.ts` | indexed | 测试：task handler public contracts；policy public contracts | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-task-private-fields.test.ts` | indexed | 测试：agent task D23 private fields | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/agent-utils-json-reply.test.ts` | indexed | 测试：parseJsonObjectWithDiagnostics (L8-P10) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ai-configuration-projection.test.ts` | indexed | 测试：aiConfigInfo declaration projection (not readiness) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ai-configuration-readiness-guidance.test.ts` | indexed | 测试：runtime readiness comes from autoDetectProvider, not the declaration projection；readiness guidance in the projection docs | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ai-configuration.test.ts` | indexed | 测试：effective AI connection configuration；provider identity resolution boundary | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ai-provider-manager.test.ts` | indexed | 测试：AiProviderManager usage ownership；AiProviderManager routing lifecycle | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/ai-provider.test.ts` | indexed | 测试：AI provider public entrypoint；AI provider credential guidance | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/analysis-artifact-sanitize-grounding.test.ts` | indexed | 测试：sanitizeAnalysisText 以真实 nudge 模板为样本整块清除 (L7-P16/C06/C47)；生产链 cleanFinalAnswer → sanitizeAnalysisText：回显块之后的无标题正文完整保留 (L7-P16/C06) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/analysis-quality-gates.test.ts` | indexed | 测试：analysisQualityGate — coherence 短板分流；applyDepthRetryGate — 深度断言缺口分流 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/budget-controller-l4-switch.test.ts` | indexed | 测试：BudgetController L4 switch authority (L6-P15 C05)；BudgetController preflight compaction log (L6-P15 C04) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/capability-registry-system-interaction.test.ts` | full | 对应模块的回归测试 | 完整短测试 |
| `test/code-outline-port.test.ts` | indexed | 测试：outlineFile port (I16)；code.outline kinds / maxDepth filter (I16) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/code-search-deadline.test.ts` | full | 对应模块的回归测试 | 完整短测试 |
| `test/code-search-patterns-param.test.ts` | indexed | 测试：code.search reads patterns[] only | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/context-window-registry-budget.test.ts` | indexed | 测试：ContextWindow.resolveTokenBudget registry lookup；SystemRunContextFactory provider hint | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/contract-surface.test.ts` | indexed | 测试：explicit AlembicAgent contract subpaths；tool router contract seam (L3-C09) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/conversation-capability.test.ts` | indexed | 测试：conversation capability；conversation SOUL diagnostics | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/conversation-soul-resolution.test.ts` | indexed | 测试：conversation SOUL package-root resolution；agent runtime builder soulPath passthrough | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/conversation-store-summarize-budget.test.ts` | indexed | 测试：ConversationStore.summarize prompt budget (C48) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/diagnostics-collector-merge-guards.test.ts` | indexed | 测试：DiagnosticsCollector.merge shape guards；degrade gate action predicate | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/dimension-submit-knowledge-type.test.ts` | indexed | 测试：dimension submit schema advertises the allowed knowledgeType enum；Producer prompt explains knowledgeType self-selection | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/durable-semantic-review-runtime.test.ts` | partial | 真实ledger+Core V5新进程复核、取消超时与非Error取消原因；其余用例仅标题索引。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/entrypoint-effects.test.ts` | full | 对应主链的实际测试断言阅读 | fixture/mock→真实模块→回执断言 |
| `test/evaluation-evidence-comment-drift.test.ts` | indexed | 测试：evaluation gate comments match the code they document (C54)；EvidenceCollector comments match the current tool receipts (C54) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-capture-search-incomplete.test.ts` | indexed | 测试：EvidenceCapture × code.search incomplete receipts (L4-P13) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-collector-fidelity.test.ts` | indexed | 测试：EvidenceCollector 采集端保真 (B1-B4)；端到端保真闭环：工具返回 → 采集 → 渲染 → 照抄候选 → cold-start 门禁 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-file-class.test.ts` | indexed | 测试：secret-bearing 规则表（数据 + 正反例）；优先级：名称优先 > 源码扩展名 > 配置与其他 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-ledger-hardening.test.ts` | indexed | 测试：D7：新建台账的权限与自忽略 .gitignore；D7：打开旧台账时收紧权限 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-ledger-readback.test.ts` | indexed | 测试：测试要求 1：P5 反例转正例（coreCode 不再被剥除）；测试要求 2：进程内原文摘要消除假 fresh | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-ledger-store-content-transformation.test.ts` | indexed | 测试：EvidenceLedgerStore.describeContentTransformation | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-recording-phase-chain.test.ts` | indexed | 测试：evidence recording quality gate actions；record repair pipeline stage | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/evidence-subrange-diagnostics.test.ts` | indexed | 测试：evidence.get 子区间失败归类；evidence.get 超行数预算提示按坐标系给出示例 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/exit-controller-runtime-timeout.test.ts` | indexed | 测试：策略超时短于阶段超时：按 stage_timeout 收口 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/exit-controller-unwired-methods.test.ts` | indexed | 测试：ExitController 未接线方法：注释与实际接线一致（I34）；ExitController 未接线方法：注释所写的语义差异是真实行为（特征测试） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/exit-controller.test.ts` | indexed | 测试：ExitController.checkBeforeIteration 判定顺序；ExitController token 超限 grace | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/feishu-remote-removal.test.ts` | indexed | 测试：removed external bridge contract | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/final-answer-nudge-echo.test.ts` | full | 对应主链的实际测试断言阅读 | fixture/mock→真实模块→回执断言 |
| `test/fixtures/coldstart-baseline-2026-07-04.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/mining-e2e/src/handlers/billing-handler.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/mining-e2e/src/handlers/order-handler.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/mining-e2e/src/handlers/user-handler.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/mining-e2e/src/shared/result.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/mining-eval/golden.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/public-strict-consumer/strict-facades.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-baselines/redaction-at-1b394ce.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-baselines/redaction-at-246055e.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-baselines/redaction-at-b60a61e.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-baselines/redaction-at-d113986.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-catalog/catalog.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-catalog/credentialGrammar.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-catalog/fuzzCorpus.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-catalog/legacyRegressionOracle.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/redaction-catalog/trackedReplay.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/golden.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/judge-calibration.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/projects/alembic-workspace-single-file/src/agent/production/StrictProductionStages.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/projects/bilidili-three-file/BiliDili/Assets.xcassets/AccentColor.colorset/Contents.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/projects/bilidili-three-file/BiliDili/Assets.xcassets/Contents.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-production/projects/bilidili-three-file/BiliDili/Assets.xcassets/LaunchScreenImage.imageset/Contents.json` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/fixtures/strict-semantic-authority.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/forced-summary.test.ts` | indexed；其后有变化 | 测试：produceForcedSummary — 取消语义；produceForcedSummary — 契约选择 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/gate-evaluators-decayed-recipes-alias-diagnostic.test.ts` | indexed | 测试：evolutionGateEvaluator decayedRecipes alias diagnostics (C49) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/generate-analyze-budget.test.ts` | indexed | 测试：bootstrapDimensionPipeline analyze budget wiring；generateDimensionPipeline produce stage and the shared MemoryCoordinator (L8-C14) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/generate-evolution-handoff.test.ts` | indexed | 测试：generateDimensionPipeline evolution → analyze handoff；evolution gate decision breakdown | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/generate-stage-lookup.test.ts` | indexed | 测试：generateDimensionPipeline preset stage lookup | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/helpers/developerRedaction.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/helpers/mockFetch.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/helpers/tempProject.ts` | indexed | 受控测试fixture/辅助资产 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/hook-system-event-constants.test.ts` | indexed | 测试：registerDefaultHooks event names follow AgentEvents constants | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/hook-system-run-diagnostics.test.ts` | partial | 按疑点或兼容合同定向核对 | 未声称全文穷尽 |
| `test/hook-system.test.ts` | indexed | 测试：AgentEventBus subscriptions；AgentEventBus request/reply | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/implicit-keys-lint.test.ts` | indexed | 测试：implicit key lint CLI | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/independent-value-reviewer-axis-pairing-diagnostics.test.ts` | indexed | 测试：IndependentValueReviewer — 轴 verdict/score 配对校验（P21/C01）；IndependentValueReviewer — 拒绝诊断（P21/C15） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/independent-value-reviewer-content-hash-format.test.ts` | indexed | 测试：createFrozenEvidenceProjection contentHash format (C40) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/independent-value-reviewer-core-g2-contract.test.ts` | full | 六轴映射、7种整体拒绝、5个expected-failure、身份不可比的已知现状。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/independent-value-reviewer-independence-uncomparable.test.ts` | indexed | 测试：IndependentValueReviewer — producer/reviewer 身份坐标不可比诊断（P20/C05） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/insight-analyst-budget-baseline.test.ts` | indexed | 测试：ANALYST_BUDGET static baseline (C57) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/insight-analyst-graph-diagnostics.test.ts` | partial | 对应模块的回归测试 | 1–100行 |
| `test/insight-gate-analyze-retry-prompt.test.ts` | indexed | 测试：analyze retry prompt is single-sourced in prompts/insightGate (C53) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/knowledge-review-queue-limit.test.ts` | indexed | 测试：knowledge.manage(review-queue) default limit and in-band truncation (L3-P6d)；knowledge.manage(review-queue) ordering and drain hint against Core semantics (L3-P6e) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/knowledge-source-range.test.ts` | full | 对应模块的回归测试 | 完整短测试 |
| `test/knowledge-submit-stop-loss.test.ts` | indexed | 测试：knowledge.submit 拒绝止损覆盖全部模型可修的拒绝分支（I39）；F4f 裸路径规范化计入修复层计量（I39） | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/layer-contract.test.ts` | indexed | 测试：layer contract CLI | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/llm-input-correctness.test.ts` | full | 对应主链的实际测试断言阅读 | fixture/mock→真实模块→回执断言 |
| `test/llm-input-layering.test.ts` | partial | 按疑点或兼容合同定向核对 | 未声称全文穷尽 |
| `test/loopLedger-synthesis-dimension-ids.test.ts` | indexed | 测试：openLoopEvidence synthesis dimension ids | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-consolidation-empty-candidate-guard.test.ts` | full | 对应模块的回归测试 | 全文463行 |
| `test/memory-consolidator-korean-negation.test.ts` | indexed | 测试：hasKoreanNegation | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-context.test.ts` | indexed | 测试：MemoryStore；MemoryStore dedupe similarity, candidate window and maintenance (L6-P3) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-coordinator-cache-proxy.test.ts` | indexed | 测试：MemoryCoordinator cache proxy diagnostics (C64) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-prompts-retired-default-exports.test.ts` | indexed | 测试：retired module-local default/alias exports | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-session-store-lazy-cleanup.test.ts` | indexed | 测试：SessionStore cleanup timer lifecycle | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-store-script-dedup.test.ts` | indexed | 测试：MemoryStore dedupe of statements that differ only in a Core identifier (L6-P3r4)；MemoryStore dedupe of Korean statements built from single-syllable words (L6-P3r4) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-store-similarity.test.ts` | indexed | 测试：MemoryStore.computeSimilarity without comparable tokens；MemoryStore.computeSimilarity with scripts outside Core tokenizer coverage | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/memory-store-token-cache.test.ts` | indexed | 测试：MemoryStore.findSimilar token cache lifecycle (L6-P3r4) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/mining-e2e-pipeline.test.ts` | indexed | 测试：mining E2E — 真实组合链路(fixture 仓 + 脚本化 provider)；装配诊断 — capabilityCatalog 缺席 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/mining-eval-harness.test.ts` | indexed | 测试：mining-eval-core — 匹配与指标(确定性)；mining-judge — 切片/解析/引用机械校验(确定性) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/module-context-assembler.test.ts` | indexed | 测试：buildModuleContextMap — 静态图谱(P1-B-1)；splitOversizedModule — 超大模块目录拆分(P1-B-2) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/module-mining-agent-run.test.ts` | indexed | 测试：module mining profiles；runModuleMining | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/native-provider-sdk.test.ts` | indexed | 测试：$name SDK lifecycle；native SDK provider contracts | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/openai-sdk.test.ts` | indexed | 测试：OpenAI SDK transport contract | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/package-assets.test.ts` | indexed | 测试：package asset root lookup | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pcv-observe-only-baseline.characterization.test.ts` | indexed | 测试：PCV observe-only characterization — AP-3 两模式（默认 off / guard 开启）；CP1 grounding-policy 指令文本注入 (LLMInputAssembly) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pcv-observe-only-five-scenario.acceptance.test.ts` | indexed | 测试：AP-5 PCV observe-only 五场景端到端验收 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pipeline-context-projection.test.ts` | indexed；其后有变化 | 测试：AgentService pipeline context projection | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pipeline-outcome-abandoned.test.ts` | partial | completed/abandoned/aborted、微阶段后最终主回复、重试成本；其余只定向索引。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/pipeline-preset-fast-retry-prompt.test.ts` | indexed | 测试：L8-C05 shipped produce stages: fast retry reuses the stage prompt, gate retry keeps retryPromptBuilder | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pipeline-stage-session-budget.test.ts` | indexed | 测试：AgentRuntime stage session budget baseline (I02)；PipelineStrategy analysis retry budget suppression uses the stage-internal scale (I02) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pipeline-strategy-analysis-gate-handoff.test.ts` | indexed | 测试：PipelineStrategy — producer 按门名读取 quality_gate 分析产物(I37)；PipelineStrategy — 严格链 producer 仍消费 G1 的显式投影(I37 不改严格链语义) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/pipeline-strategy-strict-timeout-terminal.test.ts` | indexed | 测试：PipelineStrategy — 严格链的超时终态(I05) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/plan-agent-run.test.ts` | indexed | 测试：plan-selection Agent profile；runPlanAgent | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/production-dead-barrel.test.ts` | indexed | 测试：production directory barrel is retired (C28) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/production-evidence-ledger-authority.test.ts` | partial | factory身份冻结、错误draft输入开头部分、storage/session绑定、污染拒绝。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/production-evidence-witness-profile.test.ts` | indexed | 测试：verbatim witness profile capture；verbatim witness profile rejects before writing | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/provider-facades.test.ts` | indexed | 测试：AI provider facade lifecycle and configuration；OpenAiProvider Responses API style | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/quality-gates-findings-floor.test.ts` | indexed | 测试：quality gate note_finding floor follows Core DIMENSION_COMPLETION_FLOOR | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/recipe-authoring-inprocess-flatten.test.ts` | indexed | 测试：P1.4b producer-prompt-first (renders from RecipeAuthoringSpec module)；P1.4b in-process gate re-point (validateAgainst, profile-resolved) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/recipe-production-han-collation.test.ts` | indexed | 测试：recipe provenance order under a Chinese default locale (L4-P2) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/recipe-production-profile-adapter.test.ts` | indexed | 测试：knowledge management boundaries；Agent Recipe production profile adapter | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-detectors.test.ts` | partial；其后有变化 | 对应模块的回归测试 | 入场版本1–185与960–1225，之后有并发变化 |
| `test/redaction-differential-safety.test.ts` | indexed | 测试：redaction differential safety: credential shapes (A) — monotonic gate；redaction differential safety: source shapes (B) — cost report only | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-floor-fuzz.test.ts` | indexed | 测试：adversarial fuzz (fixed seed)；carrier sandwiches: current-rules-only and legacy-only values in one carrier | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-floor-performance.test.ts` | full；其后有变化 | 对应模块的回归测试 | 入场版本183行，之后有并发变化 |
| `test/redaction-floor-properties.test.ts` | indexed | 测试：grammar grid: zero regression, idempotence and newline conservation；unique-character exact oracle | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-legacy-floor.test.ts` | indexed | 测试：phase-1 legacy floor closes known regressions；regression corpus: failure catalog and new findings (raw and carrier forms) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-render.test.ts` | indexed | 测试：atomic markers；newlines inside masked spans | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/redaction-tracked-replay.test.ts` | indexed | 测试：tracked replay equivalence (requirement 6): zero mismatch on every corpus；runtime self-check: fail closed when the replay diverges from the frozen output | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/reliability.test.ts` | indexed | 测试：ReliabilityController admission and recovery；ReliabilityController retry & circuit breaker | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-bridge-private-fields.test.ts` | indexed | 测试：runtime bridge D23 private fields on the structured path；runtime bridge D23 on text-only envelopes forwarded by a host router | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-bridge-terminal-output.test.ts` | indexed | 测试：runtime bridge keeps terminal stdout opaque (L3-P7c) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-degrade-diagnostics.test.ts` | indexed | 测试：LLMInputAssembly evidenceContext probes；ProviderToolChoicePolicy tracker probe failure | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-efficiency.test.ts` | indexed | 测试：tool pipeline lifecycle；runtime efficiency diagnostics | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-public-surface-compat.test.ts` | indexed；其后有变化 | 测试：AgentRuntime → produceForcedSummary 参数；公开面兼容成员 @deprecated 标注 | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-safety-gate-file-scope.test.ts` | partial | 按疑点或兼容合同定向核对 | 未声称全文穷尽 |
| `test/runtime-terminal-safety.test.ts` | partial | 按疑点或兼容合同定向核对 | 未声称全文穷尽 |
| `test/runtime-text-transition-nudge.test.ts` | indexed | 测试：L6-P18 AgentRuntime text-round transition nudge (C10) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/runtime-tool-call-diagnostics.test.ts` | indexed | 测试：run diagnostics record every executed tool call envelope；runtime bridge tool call diagnostics | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/scan-run-production-integration.test.ts` | indexed | 测试：scan run production projection | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/scan-run-projection.test.ts` | indexed | 测试：ScanRunProjection persisted Recipe identity；scan observation truth and partial failures | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/shared-ai-utils.test.ts` | indexed | 测试：shared/operation lifecycle；ai/errors createLlmAbortError contract | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/shared-project-path-symlink-root.test.ts` | indexed | 测试：shared/projectPath symlinked project root | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/signal-detector-graph-entity.test.ts` | indexed | 测试：SignalDetector graph signal (entity only) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/stage-builders-relations-explore-readonly.test.ts` | indexed | 测试：relation_exploration capability；relationsPipeline explore stage toolset | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-analysis-loop-seal-diagnostics.test.ts` | indexed | 测试：strict analysis expansion port no-argument seal diagnostics (C26) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-analyst-review-rebound.test.ts` | indexed | 测试：strict Analyst disposition review ledger rebound | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-canonical-golden.test.ts` | indexed | 测试：agent-internal canonical hash golden (shared hashCanonical)；IndependentValueReviewer decisionHash golden | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-canonical-locale.test.ts` | indexed | 测试：agent-internal canonical hashes do not depend on the process locale；recipe production provenance order does not depend on the process locale | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-core-canonical-hash.test.ts` | indexed | 测试：hashCoreCanonical matches the Core canonical JSON byte order | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-core-canonical-mirror.test.ts` | indexed | 测试：hashCoreCanonical stays byte-identical to Core hashCanonicalJson | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-iterative-analysis.test.ts` | indexed | 测试：strict iterative Analyst epochs；strict Analyst prompt population projection | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-production-chain-closure.test.ts` | indexed | 测试：strict cold-start options are no longer part of the typed surface (compiler probes)；JS callers that still pass strictColdStart get the ordinary behavior | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-production-chain.test.ts` | indexed | 测试：strict Plan cognition；strict context projection | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-production-prompts-output-contract.test.ts` | partial | 最小lineage fixture与模型输出key/host标记镜像校验helper；其余未逐行读。 | 定向审阅测试正文；是否运行以主审统一验证结果为准。 |
| `test/strict-production-rework.test.ts` | indexed | 测试：strict producer predecessor-bound causal lineage；R07 strict Producer actual model input boundary | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-production-stages-gate-classification.test.ts` | indexed | 测试：strict gate exception classification (C19)；strict stage fail-closed branches through gate evaluators (C29) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/strict-production-stages-port-signal.test.ts` | indexed | 测试：strict production runtime port cancellation signal (C25) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/structured-output-validation.test.ts` | indexed | 测试：structured validator diagnostic boundary；structured validator compile cache | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/task-tool-outcomes.test.ts` | indexed | 测试：task tool outcomes；task successful result projections | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-availability-prompt.test.ts` | indexed | 测试：system prompt reflects host tool availability；system prompt follows the conditions handlers actually enforce | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-availability.test.ts` | indexed | 测试：schema, introspection, and static execution admission；host service availability description | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-contract-comments.test.ts` | indexed | 测试：tool contract comments describe current facts | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-envelope-duration.test.ts` | full；其后有变化 | 对应模块的回归测试 | 完整短测试 |
| `test/tool-outcomes-failed-read-paths.test.ts` | indexed | 测试：failedReadPaths | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-output-compression.test.ts` | indexed | 测试：terminal output fidelity and budgets；package output facts | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-pipeline-dead-links.test.ts` | indexed | 测试：default tool pipeline assembly (L5-P47 / I45)；runtime bridge request projection (L5-P47 / I45) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-pipeline-manage-operation-allowlist.test.ts` | indexed | 测试：runtimeSafetyGate capability parameter allowlist (L4-P29)；tool pipeline with a capability-less host adapter (L4-P29) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-pipeline-terminal-intent.test.ts` | indexed | 测试：terminal intent reaches the host executor on the production chain (L4-P38 / I47)；runtime bridge projects the loop terminal intent onto the request (L4-P38) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-resource-scope.test.ts` | indexed；其后有变化 | 测试：code read observation；runtime-owned tool resource lifecycle | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-runtime-comment-audit.test.ts` | indexed | 测试：ToolRouterAdapter normalization comment matches what normalizeToolResultContent rewrites (L3-P5)；ToolResultMeta comment states the full ok/resultStatus composition (L3-P5) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-runtime-comment-facts.test.ts` | indexed | 测试：tools/runtime comments describe current facts (L4-P1) | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-runtime-contract.test.ts` | indexed | 测试：Tool adapter receipt ownership；ToolRouter scheduling and cancellation | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-runtime-legacy-host-compat.test.ts` | indexed | 测试：graph.query host method table is a single shared constant；graph legacy reader trace survives a throwing or canceled read | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-runtime-manage-operation-allowlist.test.ts` | indexed | 测试：ToolRouter capability parameter allowlist for knowledge.manage (L4-P29)；findDeniedToolParameter | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-schema-projection.test.ts` | indexed | 测试：tool schema selection；runtime schema query | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/tool-system.test.ts` | indexed | 测试：tool kernel contract；knowledge host ports through ToolRouterAdapter | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/transport-protocols.test.ts` | indexed | 测试：ClaudeTransport Anthropic protocol translation；ClaudeTransport structured output and error normalization | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/transport-proxy.test.ts` | indexed | 测试：LLMTransport.resolveProxyUrl；LLMTransport proxy fetch wiring | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |
| `test/witness-gate-rules.test.ts` | indexed | 测试：witness gate PEM single-line form at real key lengths；witness gate PEM single-line scan stays linear on 1 MiB adversarial input | 已解析imports、suite与全部静态case声明；未声称全文人工审阅 |

## 历史评估产物

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `test-reports/strict-production/judge-calibration/calibration.json` | partial | 历史冻结mock评估产物 | 核对executionMode、fixture/provider、历史日期和主要指标；不作为本次运行证据 |
| `test-reports/strict-production/mining/report.json` | partial | 历史冻结mock评估产物 | 核对executionMode、fixture/provider、历史日期和主要指标；不作为本次运行证据 |
| `test-reports/strict-production/mining/report.md` | partial | 历史冻结mock评估产物 | 核对executionMode、fixture/provider、历史日期和主要指标；不作为本次运行证据 |
| `test-reports/strict-production/report.json` | partial | 历史冻结mock评估产物 | 核对executionMode、fixture/provider、历史日期和主要指标；不作为本次运行证据 |

## 根目录材料

| 文件 | 阅读 | 职责 | 流程/边界 |
| --- | --- | --- | --- |
| `.claude/settings.json` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `.git-blame-ignore-revs` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `.github/workflows/ci.yml` | full | checkout Agent+Core sibling、Node22、Core先build、check:ci、public-import smoke | CI写runner checkout依赖/build；需要Core仓库访问权限 |
| `.gitignore` | full | 依赖、dist、cache、tmp、环境密钥及编辑器文件忽略规则 | test-reports默认不在忽略表，eval输出需有意识管理 |
| `AGENTS.md` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `CLAUDE.md` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `README.md` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `README.zh-CN.md` | full | 项目规则、架构/宿主合同或开发配置 | 与当前实现和验证结果交叉核对 |
| `biome.json` | full | 统一格式与lint规则，fixtures项目排除 | noExplicitAny等为warn；braces/Error throw是error |
| `package-lock.json` | partial | lockfile v3与164条依赖；定向核对root manifest/Core file link | 完整JSON已解析；未逐包审阅integrity/license/依赖安全 |
| `package.json` | full | ESM/Node>=22、15exports、#alias、dev Core本地链接、验证/发布/eval脚本 | 发布根有prepack gate；check与check:ci有不同宿主要求 |
| `tsconfig.json` | full | ES2022输出/ES2024 lib、NodeNext严格TS、d.ts emit | src为root；dist ignored生成 |
| `vitest.config.ts` | full | alembic-dev alias直连源码、test超时、coverage门槛 | 默认test不等同运行test:coverage；coverage阈值52/42/56/52 |

