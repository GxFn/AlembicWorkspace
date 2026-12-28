# L7-agent-evidence-production 层汇总审阅（2026-10-01）

> 只读审阅汇总：输入为 U44–U50 七个单元的逐文件记录和核实投票。结论以当前 main（HEAD cbf92c8）代码为准；五条 high 中 C01、C02、C04 及 C21 的行号已抽查源码复核。没有修改仓库文件。

## 概述

L7-agent-evidence-production 共 25 个文件（U44–U50），覆盖 src/agent/evaluation（G2 独立价值评审、Durable 语义评审运行时、investigated-empty 兼容壳、离线 judge 与冻结 fixture、legacy 分析工件/质量门/门评估器、scan/relations 阶段装配）、src/agent/evidence（台账采集、legacy 证据投影、台账存储、production authority、循环台账）与 src/agent/production（严格阶段适配与提示、分析循环契约、Analyst/表达集/lineage/工具检查/原语封印层、兼容入口与 barrel）。输入 76 条发现：68 条 confirmed，6 条 refuted（U44-F5、U45-F10、U48-F4、U49-F5、U49-F8、U50-F06，不纳入），2 条 unverified（U44-F7、U48-F3，列入待证）。confirmed 按根因合并为 58 条问题：high 5 条、medium 19 条、low 34 条。五条 high 都落在 Agent 与唯一宿主/Core 的严格链契约衔接处：(1) IndependentValueReviewer 的裁决不保证 Core G2 可编码，单条 LLM 坏输出即可中止整个 strict 运行；(2) 严格 Analyst/Producer 提示不给输出契约且要求模型自带只能由独立审查生成的 Core 回执，真实模型下严格链必然失败关闭；(3) production capture 静默脱敏截断，与宿主逐字节见证冲突且 runId 不可恢复；(4) relations 探索阶段拿不到必需的 knowledge.search 却拿到 knowledge.submit；(5) G2 独立性检查因身份坐标不可比在生产中永不命中。medium 集中在 legacy 链证据质量（nudge 清理正则、派生 findings 不看接地、展示态剥离过宽、片段名额与锚点覆盖、glob 负信号、空读落账）、门语义（拒绝率门只看最后一次、候选判据分裂）、严格链输入归一与哈希稳定性（数组排序区域依赖、重建口径、narrowed 父假设、模型 JSON 形状）、离线评估可信度（校准覆盖率、file:N、冻结 provider）与诊断缺失。修复组织为 28 个可独立提交的包，按“注释 → 死代码 → 严格原语 → 严格封印层 → 严格阶段/提示 → 严格跨仓 → 台账存储 → 采集 → 证据投影 → 分析工件 → 门与装配 → G2 评审 → Durable → 离线评估 → 挂起清理”排序；其中 13 个包可直接实施，15 个包涉及宿主可见行为、公开面、跨仓或待决事项②③④⑤⑥，需要用户决定。

说明：behaviorChange 中 visible 指宿主或模型可观察的行为/数据变化；凡 visible、public-api、cross-repo 或依赖待决事项的包均标 needsDecision。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 G2 独立价值评审 | src/agent/evaluation/IndependentValueReviewer.ts | strict 生产链 G2 的 Agent 侧评审：冻结证据投影（createFrozenEvidenceProjection）、构造上下文隔离的六轴 rubric 提示、调用宿主注入的 chat、解析 axes/novelty/duplicate/引用行，推导 pass/narrow/reject 并给出 decisionHash。不拥有 LLM 调用、G2 回执生成（宿主经 Core createStrictG2ReceiptV1）、admission 与持久化。 | IndependentValueReviewer 类（review）、createFrozenEvidenceProjection、FrozenEvidenceEntryV1/FrozenEvidenceProjectionV1/ReviewerIdentityV1/IndependentReviewAxisV1/IndependentReviewDecisionV1 等类型；借道再导出 MiningJudge 的 computeJudgeCalibration/JudgeCalibrationRecordV1。经 @alembic/agent/evaluation 公开。 | 宿主 ../Alembic StrictAnalysisRuntime.prepareStrictAnalysis（冻结证据，手工剥 sha256: 前缀）、StrictPrivateCorpusRuntime.createStrictIndependentReviewer/persistStrictProposal（每个候选一次 review，再 createStrictG2FromIndependentReview → Core createStrictG2ReceiptV1）；scripts/eval-strict-production.mjs（经 dist 用校准函数）；src/evaluation.ts facade。 | M3 MiningJudge（再导出）；node:crypto；仓内 sortCanonical（en 键序）。不依赖 Core 的 G2 推导。 | needs-fix |
| M2 严格评审运行时适配 | src/agent/evaluation/DurableSemanticReviewRuntime.ts<br>src/agent/evaluation/InvestigatedEmptyReviewer.ts | DurableSemanticReviewRuntime 把生产 Evidence Ledger 只读 facet、签名 key、reviewer provider 与 model-load 回执绑定到 Core V5 durable semantic-review gateway，负责请求校验、并发去重、ledger 快照冻结、证据加载与见证子集校验、reviewer 调用（无工具、temperature 0）以及取消/超时/错误码归类。InvestigatedEmptyReviewer 是 Core createInvestigatedEmptyDecisionV1 的兼容 class 壳，构造参数不参与 authority。 | createDurableSemanticReviewRuntime 系列与 DurableSemanticReviewRuntimeError（18 个错误码）、SemanticReviewSigningKeyProviderV1 等类型；InvestigatedEmptyReviewer 与两个输入/决定类型。经 @alembic/agent/evaluation 与 /production 公开。 | 宿主 StrictSemanticReviewRuntimeFactory.openSession（timeoutMs=120000，不传 diagnostics）；宿主 StrictFinalizationRuntime.buildStrictCandidateCoverage（investigated-empty）；scripts/fixtures/strict-public-connected-probe.mjs、scripts/eval-strict-production.mjs。 | M8 ProductionEvidenceLedgerAuthority（WeakMap 认证 read facet）；@alembic/core 的 V5 gateway 与 production 决定构造器；#ai provider。 | minor-issues |
| M3 离线评估 | src/agent/evaluation/MiningJudge.ts<br>src/agent/evaluation/StrictProductionFixtureEvaluation.ts | 离线 mining 评估的独立 judge（按 reasoning.sources 切源码、反驳优先四轴提示、严格解析、引用区间校验、judge 与人工标注校准统计、冻结 judge 装载回执），以及严格生产评估的冻结 fixture 运行时与不联网的冻结 provider。不在宿主生产链上。 | sliceEvidenceForJudge/buildJudgePrompt/parseJudgeVerdict/verifyJudgeCitations/judgeCandidate/computeJudgeCalibration/create\|assertFrozenJudgeModelLoadReceiptV1；createStrictProductionSourceFixtureRuntimeV1、FrozenStrictProductionEvaluationProviderV1。子路径在 boundary 配置中列为禁止消费路径。 | scripts/eval-mining.mjs、scripts/eval-judge-calibration.mjs、scripts/eval-strict-production.mjs（均经 dist）；M1 再导出 computeJudgeCalibration。宿主无引用。 | M9 严格阶段（StrictProductionRuntimePortV1 类型）与 M11 严格封印层；@alembic/core 路径解析；仓内 sortCanonical 副本。 | needs-fix |
| M4 legacy 分析工件与质量门 | src/agent/evaluation/analysisArtifact.ts<br>src/agent/evaluation/qualityGates.ts<br>src/agent/evaluation/gateEvaluators.ts | legacy insight/scan 链：analysisArtifact 清理 Analyst 回复中的 nudge 回显，归纳 referencedFiles（提及）与 groundedFiles（接地），构建 V1 报告或 V2 工件并按根内限定补读锚点；qualityGates 做四维评分与 analysis_retry/record_repair/summary_rewrite/degrade 路由及深度接地门；gateEvaluators 把 PipelineStrategy gate.evaluator 适配到基础门、深度门、模块覆盖门、进化决策门、提交拒绝率门，并把 graphEvidence/接地行范围写入 sharedState。 | sanitizeAnalysisText、buildAnalysisReport、buildAnalysisArtifact；buildQualityScores、analysisQualityGate、applyDepthRetryGate、路由常量；insightGateEvaluator、applyModuleCoverageGate、evolutionGateEvaluator、readEvolutionGateArtifact、producerRejectionGateEvaluator、EVOLUTION_GATE_STAGE。部分经 @alembic/agent/prompts 公开。 | insightPreset、evolutionPreset、AgentStageFactoryRegistry、stageBuilders（M5）、prompts/insightGate；宿主 CLI/HTTP scan 与 PCV generate 主路径间接到达；tools 层 knowledge submit handler 读 sharedState 侧信道。 | M6 EvidenceCollector；@alembic/core（reviewRecipeDepth、DIMENSION_COMPLETION_FLOOR、resolveProjectPath、Logger）；agent/utils/toolOutcomes。 | needs-fix |
| M5 scan/relations 阶段装配 | src/agent/evaluation/stageBuilders.ts<br>src/agent/evaluation/index.ts | 为 scanPipeline 组装 analyze→quality_gate→produce→rejection_gate，为 relationsPipeline 组装 explore→synthesize，拥有阶段名、预算、能力选择与提示文本；evaluation/index.ts 是只被 prompts/index.ts 使用的内部 barrel。 | buildScanPipelineStages、buildRelationsPipelineStages（经 @alembic/agent/prompts 公开）。 | AgentStageFactoryRegistry 的 scanPipeline/relationsPipeline 工厂；宿主 AiScanService、ModuleService、/extract、/ai、/recipes/discover-relations 间接到达。 | M4 门评估器；prompts 下 5 个提示模块；CapabilityRegistry 能力名。 | needs-fix |
| M6 legacy 证据投影 | src/agent/evidence/EvidenceCollector.ts | 把旧 insight 链 Analyst 的 toolCalls 历史投影为有预算的 evidenceMap 片段、探索日志、零命中负信号与 graph 引用，并经注入的 SnippetRangeReader 把 finding 锚点补成逐字片段；导出 isDocEvidencePath。 | EvidenceCollector（processToolCall/groundFindingRefs/build）、isDocEvidencePath、SnippetRangeReader、EvidenceEntry/CodeSnippet/NegativeSignal 等类型（经 @alembic/agent/domain 公开）。 | M4 analysisArtifact；prompts/insightProducer（渲染“可复制 coreCode”）；qualityGates（类型与 explorationLog）；l4MemoryPackage（结构等价副本类型）。 | code.read/code.search/graph 的回执形态（tools/runtime/handlers）；无 Core 依赖。 | needs-fix |
| M7 证据台账采集 | src/agent/evidence/EvidenceCapture.ts | 工具管线 after 钩子背后的机械采集：把证据类工具成功回执归一为台账草稿（code.read 剥 N\| 前缀取真实 range，code.search 按文件分组，其它兜底），append 到注入的 EvidenceLedgerStore，并生成模型可见的 [evidence] 标注。 | resolveEvidenceAction、captureEvidenceFromEnvelope、EvidenceCaptureCall/EvidenceCaptureEnvelope 等。 | runtime/toolPipeline/observations.ts（evidenceCapture.after）；ToolExecutionPipeline 重导出。 | M8 EvidenceLedgerStore；@alembic/core EVIDENCE_TOOL_IDS 契约。 | minor-issues |
| M8 证据台账存储与生产 authority | src/agent/evidence/EvidenceLedgerStore.ts<br>src/agent/evidence/ProductionEvidenceLedgerAuthority.ts<br>src/agent/evidence/loopLedger.ts | EvidenceLedgerStore 拥有单个 jobId/dimensionId JSONL 的 append-only 持久化、脱敏+上限截断、内容哈希、hydrate 完整性诊断、查询/切片/新鲜度与合成维度 seed；ProductionEvidenceLedgerAuthority 是公开 production 工厂（可信坐标校验、冻结 capture/read facet、WeakMap 真实性绑定）；loopLedger 在 AgentRuntime 每次循环打开台账并为合成维度 seed。 | createProductionEvidenceLedgerAuthority 与 6 个类型（经 @alembic/agent/production 公开）；内部 EvidenceLedgerStore、resolveProductionEvidenceLedgerStore/ReadBinding、openLoopEvidence。 | 宿主 StrictSemanticReviewRuntimeFactory（openFactEvidenceAuthority 逐文件 capture 并要求逐字节一致）；M2 Durable runtime；AgentRuntime；M7 EvidenceCapture；PcvNodeEvidenceRecorder、submitEvidenceExpansion 等查询方。 | @alembic/core/knowledge（EvidenceEntry 结构与 strict snapshot）、redactDeveloperText；node:fs。 | needs-fix |
| M9 严格阶段适配与提示 | src/agent/production/StrictProductionStages.ts<br>src/agent/production/StrictProductionPrompts.ts | 严格生产四阶段工厂（analyze→G1→produce→G2）与宿主运行端口 StrictProductionRuntimePortV1 的契约与适配：端口形状校验、epoch 快照哈希复核、取消检查点、G1 transition 校验与 seal、G2 结果归一化；以及 Analyst/Producer 阶段提示词渲染。 | buildStrictProductionPipelineStagesV1、StrictProductionRuntimePortV1/StrictProductionGateResultV1 类型（后两者经 @alembic/agent/production 公开）；buildStrictAnalystPrompt/buildStrictProducerPrompt（内部）。 | AgentStageFactoryRegistry（strictProduction.enabled 时）；宿主 StrictAnalysisRuntime 实现端口并解析模型 JSON；M3 fixture runtime。 | M10 analysisLoop、M11 封印层；PipelineStrategy 的 strategyContext（abortSignal）。 | needs-redesign |
| M10 严格分析循环契约 | src/agent/production/strict/analysisLoop.ts | 上下文白名单投影、epoch 快照、G1 typed outcome、epoch transition 校验（retry/pass/reject 的 append-only 与上限规则）、append-only 扩展登记端口（委托 Core 校验与 final schedule 收据）。 | createStrictAnalysisContextProjectionV1、createStrictAnalysisEpochSnapshotV1、validateStrictAnalysisEpochTransitionV1、createStrictAnalysisExpansionPortV1（seal 兼容无参调用）、assertStrictContextIntegrity 与相关类型（经 /production 公开）。 | M9 Stages、M11 lineage/analyst、PipelineStrategy、ActiveContext；宿主 StrictAnalysisRuntime（prepare/execute/finalize）。 | M11 primitives；@alembic/core 扩展校验与 final schedule 收据。 | minor-issues |
| M11 严格封印层 | src/agent/production/strict/analyst.ts<br>src/agent/production/strict/expressions.ts<br>src/agent/production/strict/lineage.ts<br>src/agent/production/strict/gates.ts<br>src/agent/production/strict/primitives.ts | analyst 把 Analyst epoch 输入送进 Core 构造器并封成 StrictAnalystEpochV1、经 Core fixpoint 门关闭与跨进程重建校验；lineage 绑定 epoch/fixpoint/冻结证据成 Producer lineage 收据与有界因果修复节点；expressions 封印 0/1/N 表达集并桥接 Core HypothesisExpressionSet 终态收据；gates 做阶段工具调用的事后检查与 typed gate return 转发；primitives 提供 ID 集合、文本/哈希守卫、两种规范哈希与深冻结。 | validateStrictAnalystEpochV1、createStrictAnalysisFixpointV1、createStrictProducerLineageReceiptV1、createCausalRepairNodeV1、createStrictProducerExpressionSetV1、createStrictHypothesisExpressionSetReceiptV1、createStrictTypedGateReturnV1、validateStrictStageToolCallsV1 及类型（大部分经 /production 公开）。 | 宿主 StrictAnalysisRuntime（validateAnalystResult/buildProducerInput/reviewStrictProducerResult）与 StrictPrivateCorpusRuntime（零终态重建、lineageHash 持久化、终态收据）；PipelineStrategy（gates）；M9、M10。 | @alembic/core production/knowledge 构造器与断言（assertKnowledgeDispositionReviewV1 等）；node:crypto。 | needs-fix |
| M12 production/evaluation barrel | src/agent/production/StrictProductionPipeline.ts<br>src/agent/production/index.ts | StrictProductionPipeline.ts 是 strict/* 五个叶子模块按原公开名的兼容再导出入口；production/index.ts 是 export * 三文件的目录 barrel。（evaluation/index.ts 归入 M5 一并说明。） | StrictProductionPipeline.ts：strict 叶子模块全部函数与类型；index.ts：无独立契约。 | src/production.ts、PipelineStrategy、ActiveContext、MemoryFlushContract、analysisArtifact、各 strict 测试；production/index.ts 无任何导入方。 | M10、M11、M9 叶子文件。 | minor-issues |

### 模块备注

- **M1 G2 独立价值评审**：verdict 推导、轴配对、整体拒绝空轴三处都不保证 Core G2 可编码（C01，high）；producerIdentity 与 reviewer 坐标不可比，独立性检查生产中永不命中（C05，high）；七种拒绝无诊断（C15）。G2 verdict 在 Agent、宿主映射、Core deriveStrictG2Verdict 三处各自推导，应收敛到单一来源（随决定⑤）。证据投影规范化与 lineage 校验各写一份（C31）。
- **M2 严格评审运行时适配**：实现严密、测试 15 例较充分。问题限于 abort reason 非 Error 被直接抛出（C41）和 bootstrap 静态不变量推迟到 execute 校验（C42）。U44-F7（OUTPUT_INVALID 合并三种原因）未核实。InvestigatedEmptyReviewer 丢弃 identity 是已注释的兼容设计（U45-F10 已驳回），去留随决定②⑤。
- **M3 离线评估**：校准晋级门无覆盖率下限、不校验人工标签（C16）；judge 切片拒收生产允许的 file:N（C17）；冻结 runtime 不拒绝真实 provider，负例 fixture 空洞通过（C18）；无诊断（C44）。冻结 provider 按提示文案识别角色是跨文件隐式文本契约；eval-strict-production.mjs 另有一份 loadSourceFixture。
- **M4 legacy 分析工件与质量门**：多行 nudge 块只删首行（C06）；派生 findings 与评分不贯彻接地原则（C07）；拒绝率门只看最后一次 produce（C08）；候选模式判据分裂（C09）。sharedState._analystGraphEvidence/_analystGroundedRanges 是无类型的跨层侧信道，应纳入 b600d9b 的隐式键登记表核对。
- **M5 scan/relations 阶段装配**：relations explore 阶段拿不到提示强制要求的 knowledge.search，却拿到 knowledge.submit（C04，high）。文件本质是阶段工厂与提示文本，放在 evaluation/ 下使 evaluation 反向依赖 prompts；scan 与 insightPreset 两套平行装配（C53 等，随决定④）。
- **M6 legacy 证据投影**：宽松剥离器把 delta 缓存派生视图和行号残片当成逐字源码（C10）；search 单行片段占满名额、锚点覆盖只看起始行（C11）；glob 限定零命中写成全项目负证据（C12）；无诊断（C13）；graph 结果未校验（C56）。导出的 EvidenceEntry 与 Core 台账 EvidenceEntry 同名不同义（随决定②）。
- **M7 证据台账采集**：空读取（range 越过 EOF）被记成带 file、内容为 "" 的证据（C14）；无 mode 的批量 read 兼容分支无生产来源（C58，随决定③）。其 stripReadDisplayDecorations 是严格版剥离器，应与 M6 共享。
- **M8 证据台账存储与生产 authority**：production capture 静默脱敏并截断到 8000 字符，与宿主逐字节见证冲突（C03，high）。循环写入路径绕过 capture facet 的健康闸门，两条写入路径保护强度不同；半行拼接（C35）只出现在循环路径。freezeEvidenceEntry 两份。U48-F3（seed 目标写失败被吞）未核实；U48-F4 已驳回。
- **M9 严格阶段适配与提示**：提示词不给出宿主解析器要求的输出契约，且要求模型携带只能由独立审查生成的 Core 回执，真实模型下严格链必然失败关闭（C02，high）；端口不收 abort signal（C25）；catch-all 把基础设施错误归为语义拒绝（C19）；Analyst 提示重复序列化历次 population（C20）。maxObligations 与 expansionPort.obligationCap 两套上限未断言一致；PipelineStrategy#strictProductionContext 与 readStrictAnalysisEpoch 重复复核。
- **M10 严格分析循环契约**：seal() 无参兼容路径无日志，且唯一宿主在 Agent 校验前就无参 seal（C26，随决定③）；5 个可空 hash 字段不校验（C27）。assertStrictContextIntegrity 使用 STRICT_PRODUCER_LINEAGE_CONTEXT_* 错误码，在本模块内报错会误导定位。U49-F5（populations 与 hash 绑定）已驳回：载荷有意不透明。
- **M11 严格封印层**：审查回执被设计为模型输入（C02，与 M9 同根）；数组元素排序依赖进程默认区域并进入持久化哈希（C21）；重建口径漏前提事实（C22）；narrowed 父假设只做真值判断（C23）；模型 JSON 无形状归一（C24）；修复节点完整性不全（C32）；专用重复码不可达（C33）。authoredFingerprintHash 包含零处置审查回执，名不副实，修 C02 时一并决定。U50-F06（gates 黑名单）已驳回：执行前准入由空工具契约与 allowlistGate 保证。
- **M12 production/evaluation barrel**：production/index.ts 是死 barrel，会以 export * 暴露未冻结的提示词与阶段工厂（C28）。

## 职责调整建议

- stageBuilders.ts 实为阶段工厂与提示文本，却放在 evaluation/ 下，使 evaluation 反向依赖 5 个 prompts 模块；建议随 AgentStageFactoryRegistry 归入 profiles/stages（或 prompts），evaluation 只保留评分与门判定。scan 管线与 insightPreset 是两套平行装配，应在决定④的阶段策略对象中统一。
- G2 verdict 在 Agent IndependentValueReviewer、宿主 createStrictG2FromIndependentReview、Core deriveStrictG2Verdict 三处各自推导；应收敛为 Core 导出的单一纯函数，Agent 与宿主都调用（随决定⑤）。
- createFrozenEvidenceProjection 位于 evaluation/，但其产物由 strict/lineage 再校验；证据投影规范化应以 strict 层为单一所有者，evaluation 调用它（P03）。
- 同一 code.read 展示格式有两套剥离器：EvidenceCapture.stripReadDisplayDecorations（严格）与 EvidenceCollector.sanitizeReadSnippet（宽松）；应抽为 evidence 目录内一个共享纯函数，两边按各自降级语义使用（P13）。
- 严格链 Analyst/Producer 的输出 schema 只存在于宿主解析器，Agent 的输入类型、提示词与宿主解析互不引用；schema 应由 Agent（或按决定⑤由 Core）持有，提示与宿主共同消费。审查回执的产出职责应明确归宿主经独立会话注入，而非模型输出（C02）。
- 证据台账两条写入路径保护强度不同：宿主经 capture facet 有白名单与写前健康闸门，AgentRuntime 循环路径经 resolveProductionEvidenceLedgerStore 取回可变 store 直接 append；建议由 store 提供一个内部 append 入口统一承担健康检查与尾部换行修复。freezeEvidenceEntry 在 store 与 authority 各一份。
- production capture facet 同时承担“脱敏后的循环证据”和宿主“逐字节见证”两种语义，职责冲突（C03）；应拆成两个 facet 或由 Core 持有见证存储（决定⑤）。
- IndependentValueReviewer 借道再导出 MiningJudge 的 computeJudgeCalibration/JudgeCalibrationRecordV1，使离线评估函数进入公开 evaluation facade；MiningJudge 与 StrictProductionFixtureEvaluation 是纯离线工具却随运行时包构建（决定②）。
- StrictProductionFixtureEvaluation 的冻结 provider 按提示文案（“independent evidence auditor”“strict cold-start Producer”）识别角色，是跨文件隐式文本契约；应提成共享常量标记。scripts/eval-strict-production.mjs 另有一份 loadSourceFixture。
- 来源引用格式在 knowledge/sources.ts、recipeProductionAdapter、MiningJudge、EvidenceCollector FINDING_REF_RE 四处各自解析且口径不同；建议在 shared 层提供单一 sourceRef 解析函数。
- sortCanonical/hashCanonical 在 strict primitives、IndependentValueReviewer、MiningJudge、StrictProductionFixtureEvaluation、PlanAgentRun 共五份；hashCoreCanonical 是 Core hashCanonicalJson 的镜像（决定⑥与 C30）。
- assertStrictContextIntegrity 定义在 analysisLoop.ts，却使用 STRICT_PRODUCER_LINEAGE_CONTEXT_* 错误码，在快照创建时报错会误导定位；应改中性错误码（需确认无外部按错误码匹配）。
- obligation 上限有两个来源：StrictProductionRuntimePortV1.analysisLimits.maxObligations 与 StrictAnalysisExpansionPortV1.obligationCap，readStrictPort 不断言一致；maxEpochs 宿主与 Agent 各判一次且宿主先触发，Agent 分支生产不可达。应只保留一个来源或断言一致。
- PipelineStrategy#strictProductionContext 与 StrictProductionStages.readStrictAnalysisEpoch 各自实现“读快照→剥离→重建→比对”；gates.ts 按阶段名识别 Producer，而 PipelineStrategy/Stages 已有 strictRoleSurface 作为角色单源。
- EvidenceCollector 导出的 EvidenceEntry（文件→片段）与 Core 台账 EvidenceEntry 同名不同义，且经 @alembic/agent/domain 公开（决定②）；l4MemoryPackage 另写结构等价的 EvidenceCollectorResultLike，Collector 结果形状变化不会被类型检查传递。
- insightGateEvaluator 通过 sharedState._analystGraphEvidence/_analystGroundedRanges 向 tools 层 knowledge submit handler 传数据，是无类型的跨层侧信道；应纳入 b600d9b 的隐式键登记表并声明所有权。
- expressions.ts 的 authoredFingerprintHash 实际包含零处置审查回执，名称暗示只覆盖 authored 内容；宿主替换真实审查后 fingerprint/repairNode 改变而 context.hypothesisExpressionSetHash 仍按模型阶段 setHash 计算，修 C02 时一并决定。

## 问题清单

| ID | 严重度 | 发现 | 标题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| C01 | high | U44-F1, U44-F2, U44-F3, U44-F11 | IndependentValueReviewer 的裁决不保证 Core G2 可编码：narrow 压过 novelty/duplicate 拒绝、轴 verdict/score 不配对、整体拒绝 axes 为空，单条 LLM 输出即可让宿主 G2 构造抛错并中止整个 strict 运行 | cross-repo | 是 |
| C02 | high | U49-F1, U50-F01 | 严格链模型可见契约缺失：Analyst/Producer 提示词不给出宿主解析器要求的输出 JSON 形状，并要求模型自带只能由独立审查生成的 Core KnowledgeDispositionReview 回执，真实 provider 下 G1/G2 必然失败关闭 | cross-repo | 是 |
| C03 | high | U48-F1 | production capture 静默脱敏并截断到 8000 字符，与宿主严格语义评审/Core direct witness 的逐字节一致要求冲突，超长或含敏感模式的源文件会让会话失败且 runId 不可恢复 | cross-repo | 是 |
| C04 | high | U46-F1 | relations 探索阶段拿不到提示强制要求的 knowledge.search，却被授予 knowledge.submit 写权限 | visible | 是 |
| C05 | high | U44-F4 | producer 与 reviewer 身份坐标格式不同（producer/<sha256> 对比 provider/model），G2 独立性检查在生产中永远不会命中，同模型自评可被当作独立 G2 持久化 | cross-repo | 是 |
| C06 | medium | U45-F1 | sanitizeAnalysisText 的多行 nudge 块正则在 m 标志下只删除首行，结尾的计划小节完全不删，残留进入 analysisText、coherence 评分与 referencedFiles | visible | 是 |
| C07 | medium | U45-F2, U46-F4 | 接地原则没有贯彻到 findings 计分：派生 findings 的 knownFiles 过滤恒真，未读文件的文本提及被当成带证据的发现；buildQualityScores 接收 derivedFindingCount 却不用 | visible | 是 |
| C08 | medium | U46-F2 | 提交拒绝率门只看最后一次 produce 尝试，重试后会把已持久化候选的维度判为 abandoned | visible | 是 |
| C09 | medium | U46-F3 | 候选模式判据分裂：基础门按 outputType 判定候选档，深度接地门只看 needsCandidates，scan 候选因此跳过深度接地门 | visible | 是 |
| C10 | medium | U47-F1, U47-F3 | EvidenceCollector 的展示态剥离器过宽：单 path read 的 delta 缓存派生视图（[unchanged since last read]、diff）被当成第 1 行逐字源码，clamp 截断后的行号残片也进入“可复制 coreCode” | visible | 是 |
| C11 | medium | U47-F2, U47-F11 | 片段名额与锚点覆盖判定不区分来源和区间：search 单行片段占满每文件 3 个名额后，全文读与锚点补齐被静默丢弃；范围锚点只按起始行判断已覆盖 | visible | 是 |
| C12 | medium | U47-F4 | glob 限定范围的 search 零命中被写成“未在项目中找到”的全项目负空间证据 | visible | 是 |
| C13 | medium | U47-F5 | EvidenceCollector 丢弃提取异常原因，预算与名额导致的丢弃没有任何计数或诊断 | internal | 否 |
| C14 | medium | U47-F6 | 空读取（range 越过文件末尾）落进通用兜底，被记成带 file、内容为 "" 的证据条目并计入 RECORD 配额 | visible | 是 |
| C15 | medium | U44-F6 | IndependentValueReviewer 七种拒绝分类都没有日志或诊断，解析错误被无绑定 catch 吞掉，原始输出被丢弃 | internal | 否 |
| C16 | medium | U45-F3, U45-F8 | judge 校准缺输入与覆盖率校验：无效/无法解析裁决被整体剔除后晋级门不看覆盖率，拼错或缺失的 humanDecision 被静默当成负例 | visible | 是 |
| C17 | medium | U45-F4 | judge 切片只接受 file:start-end，生产允许的 file:N 单行来源被静默丢弃，judge 被迫按“无证据”判 reject | internal | 否 |
| C18 | medium | U45-F5 | 冻结 fixture runtime 不拒绝真实 provider：真实模型跑严格 golden 时门以未编码 SyntaxError 拒绝，负例 fixture 空洞通过且回执带真实 provider 身份 | internal | 否 |
| C19 | medium | U49-F3 | G1/G2 gate 的 catch-all 把端口接线错误与宿主执行异常归类为 Analyst/Reviewer 语义拒绝，丢失堆栈且无日志 | internal | 否 |
| C20 | medium | U49-F4 | Analyst 提示词全量序列化历次累积 population，观测重复且不标识当前份，提示词随 epoch 成倍增长 | visible | 是 |
| C21 | medium | U50-F02 | 进入持久化哈希的数组元素排序仍用默认区域 localeCompare，158f9b1 只固定了对象键排序 | internal | 否 |
| C22 | medium | U50-F03 | epoch 完整性重建从 epoch 自身推导 knownFactIds/enrolledObligationIds，漏掉假设前提事实，也无法复核外部权威 | visible | 是 |
| C23 | medium | U50-F04 | narrowed 假设的 causalParentHypothesisId 只做真值判断，空白、自引用或不存在的父假设都能进入 Producer lineage | visible | 是 |
| C24 | medium | U50-F05 | 模型 JSON 未做形状归一化即进入核心校验：缺字段抛无码 TypeError，额外字段直接进入 epoch 哈希 | internal | 否 |
| C25 | low | U49-F2 | 宿主端口 validateAnalystResult/reviewProducerResult 不接收 abort signal，取消后宿主仍在后台执行事实查询并改写已丢弃的状态 | cross-repo | 是 |
| C26 | low | U49-F6 | seal() 无参兼容路径无日志，唯一宿主在 Agent 校验 transition 之前就无参 seal，Stages 的“失败不得提前封口”在生产路径上不成立 | cross-repo | 是 |
| C27 | low | U49-F7 | 上下文投影的 5 个可空 hash 字段不做类型/空串校验，undefined 与 null 语义不同却都能进入 contextHash | internal | 否 |
| C28 | low | U49-F9 | production/index.ts barrel 无任何导入方，且会以 export * 暴露未冻结的提示词与阶段工厂 | none | 否 |
| C29 | low | U49-F10, U50-F12 | 严格链多条 fail-closed 分支没有测试：入口上限、reject 篡改快照、seal 后 retry、身份漂移、append-only、端口形状、证据投影、lineage 绑定、终态父收据、零处置审查、narrowed | none | 否 |
| C30 | low | U50-F07 | hashCoreCanonical 注释称 Core 未从公开子路径导出实现，实际 @alembic/core/project-context-foundation 已导出 hashCanonicalJson | internal | 否 |
| C31 | low | U50-F08 | 证据投影规范化在 evaluation（createFrozenEvidenceProjection）与 strict lineage（assertEvidenceProjectionIntegrity）各实现一份，口径已有差异 | internal | 否 |
| C32 | low | U50-F09 | 因果修复节点完整性只复算 nodeHash，不复算 nodeId，不校验 stage 枚举与 rootIds，与父集合的结构绑定不全 | internal | 否 |
| C33 | low | U50-F10 | 表达集专用重复码不可达，expressionId 以未 trim 形式存储却以 trim 后判重 | internal | 否 |
| C34 | low | U50-F11 | 每个可用假设创建 lineage 都完整重建一次 epoch（含 Core population 规范化） | none | 是 |
| C35 | low | U48-F2 | 写失败残留半行后，下一次 append 直接拼接在半行之后，已回执的条目在重开后丢失 | internal | 否 |
| C36 | low | U48-F5 | 旧版 domain-separated 哈希兼容分支在生产路径不可达 | internal | 否 |
| C37 | low | U48-F6 | seed 按 readdirSync 的文件系统顺序重编号，合成维度 E-n 分配跨机不确定 | internal | 否 |
| C38 | low | U48-F7 | 合成维度 id 硬编码，未复用 Core SYNTHESIS_DIM_IDS | internal | 否 |
| C39 | low | U48-F8 | 证据台账打开处断言“submit schema 变体已生效”，但该事实由之后每轮的 schema 选择决定 | internal | 否 |
| C40 | low | U44-F8 | FrozenEvidenceEntryV1.contentHash 使用裸 hex，与 Core EvidenceEntry 的 sha256: 前缀格式不一致，宿主只能手工剥前缀 | public-api | 是 |
| C41 | low | U44-F9 | DurableSemanticReviewRuntime 内部直接抛出 abortSignal.reason，可能抛出非 Error 值 | internal | 否 |
| C42 | low | U44-F10 | provider 与 modelLoadReceipt 一致性是 bootstrap 静态不变量，却推迟到每次 execute 才校验 | visible | 是 |
| C43 | low | U45-F6 | 锚点补读读盘端口用无参 catch 静默吞掉所有异常，包括根外访问拒绝 | internal | 否 |
| C44 | low | U45-F7 | judge 切片跳过与裁决解析失败没有任何诊断，空 catch 违反仓库规则 | internal | 否 |
| C45 | low | U45-F9 | buildAnalysisArtifact 的 strictColdStart 分支与 strictAnalysisContext 透传没有生产调用方，且未开启 strictColdStart 时仍会透传严格投影与 legacy 派生混合 | public-api | 是 |
| C46 | low | U45-F11 | 规范哈希 sortCanonical/hashCanonical 在 MiningJudge 与 StrictProductionFixtureEvaluation（以及 IVR、PlanAgentRun、strict primitives）各有副本 | none | 是 |
| C47 | low | U45-F12 | sanitizeAnalysisText 与 deriveFindingsFromAnalysisText 在生产主路径上却没有任何直接测试 | none | 否 |
| C48 | low | U46-F5 | note_finding 数量阈值与 V1 门阈值硬编码，绕开 Core DIMENSION_COMPLETION_FLOOR 单源 | none | 否 |
| C49 | low | U46-F6 | 进化门保留无人写入的 decayedRecipes 别名 | internal | 是 |
| C50 | low | U46-F7 | submitToolNames 选项对非 knowledge 工具语义失效，scan 侧 isToolDriven 恒真 | public-api | 是 |
| C51 | low | U46-F8 | buildScanPipelineStages 用 `{} as ScanPipelineOpts` 伪造默认参数，无参调用产出没有拒绝率门与系统提示的残缺管线 | public-api | 是 |
| C52 | low | U46-F9 | 空 reply 的 degrade 分支既不打 [QualityGate] 日志，也不产生 PCV 质量门节点证据 | internal | 否 |
| C53 | low | U46-F10 | scan analyze 的 retryPromptBuilder 与 insightPreset 同名构建器逐字重复 | none | 否 |
| C54 | low | U46-F11, U47-F9 | 注释与 JSDoc 漂移：insightGateEvaluator 的 JSDoc 被孤立、残缺 @returns、activeContext 来源描述错误、过时类型断言；EvidenceCollector 仍称 search 返回格式化字符串，兼容分支未登记消费方 | none | 否 |
| C55 | low | U46-F12 | relations 管线、拒绝率门二次判定、readEvolutionGateArtifact 畸形输入均无测试 | none | 否 |
| C56 | low | U47-F7 | graph 宿主结果未经校验就调用数组方法，且结构摘要先于宿主 graphRefs 计算，一处畸形就丢掉全部引用并留下空条目 | internal | 否 |
| C57 | low | U47-F8 | 多模式 search 的命中一律标成第一个模式；analystNote 没有任何消费方 | internal | 否 |
| C58 | low | U47-F10 | EvidenceCapture 无 mode 的批量 read 兼容分支没有生产来源，且会给未剥离的展示内容配上请求区间 | internal | 是 |

### 问题详情

#### C01（high）IndependentValueReviewer 的裁决不保证 Core G2 可编码：narrow 压过 novelty/duplicate 拒绝、轴 verdict/score 不配对、整体拒绝 axes 为空，单条 LLM 输出即可让宿主 G2 构造抛错并中止整个 strict 运行

- 发现：U44-F1, U44-F2, U44-F3, U44-F11
- 根因：Agent、宿主 createStrictG2FromIndependentReview、Core deriveStrictG2Verdict 三处各自推导 G2 verdict，Agent 侧没有以 Core G2 的可编码性为契约：L219-227 先判 narrow/score1/merge 再判 novelty/duplicate；parseReview 只分别校验枚举不校验 pass↔2/narrow↔1/fail↔0；#reject 对 7 种整体拒绝固定返回 axes=[]，Core normalizeStrictG2Rows 要求恰好 6 行。宿主 persistStrictExpressionSets 对 G2 构造没有 catch。现有测试只用一致的 {pass,2}，没有任何契约测试把 Agent 裁决喂给 Core createStrictG2ReceiptV1。
- 涉及文件：src/agent/evaluation/IndependentValueReviewer.ts；test/strict-production-chain.test.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictPrivateCorpusRuntime.ts（跨仓）
- 修法：Agent 侧（P21）：parseReview 强制轴配对，不配对返回 null 并带可定位原因；verdict 按 Core 顺序重写——任一 fail/0 → reject；novelty 不是 novel-project-specific 或 duplicate 不是 no-match（含 merge/duplicate）→ reject，并用中文注释说明重复判定权威在 Core admission；有 narrow → narrow；其余 pass；提示词 L149 写明配对规则。整体拒绝空轴（P20，跨仓二选一）：A 宿主遇 reject 且 axes 为空直接 recordStrictRejectedTerminal 并带 reasonCode；B Agent #reject 产出六轴 fail/0 行。两者必须同批落地，否则失败只从配对路径转移到空轴路径。补表驱动组合测试与经 @alembic/core 包子路径调用 createStrictG2ReceiptV1 的契约测试。
- 对外影响：cross-repo；需决定：是
- 待回答：整体拒绝时空 axes 由谁处理：A 宿主跳过 G2 构造直接终结为 g2-rejected（Agent 输出不变）；还是 B Agent 产出六轴 fail/0 行（axes 可见内容变化）？merge 判定是否同意统一按 reject 处理？是否同意把 G2 verdict 推导收敛为 Core 导出的单一纯函数（决定⑤）？

#### C02（high）严格链模型可见契约缺失：Analyst/Producer 提示词不给出宿主解析器要求的输出 JSON 形状，并要求模型自带只能由独立审查生成的 Core KnowledgeDispositionReview 回执，真实 provider 下 G1/G2 必然失败关闭

- 发现：U49-F1, U50-F01
- 根因：Analyst envelope（epoch/expansions）与 Producer 输出（expressionSets[{hypothesisId,proposals,zeroDisposition}]）的形状只存在于宿主 parseAnalystEnvelope/parseProducerOutput；Agent 输入类型 StrictAnalystEpochInputV1 / CreateStrictProducerExpressionSetInputV1 把 KnowledgeDispositionReviewV1 当作调用方输入，宿主只把模型 JSON 强转后直接传入，中间没有“提案→独立审查→封印”的注入步骤；promptBuilder 还丢弃宿主 message。现有 fixture provider 按关键字返回脚本化回复，宿主集成测试预先伪造审查，因此测试全绿。
- 涉及文件：src/agent/production/StrictProductionPrompts.ts；src/agent/production/StrictProductionStages.ts；src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictAnalysisRuntime.ts（跨仓）
- 修法：决定前最小动作：修正 StrictProductionPrompts.ts:16/36 与相关类型注释，如实写明审查由宿主经独立语义审查会话注入、模型只输出处置提案。决定后：在 Agent（或按决定⑤在 Core）定义 Analyst 输出 envelope 与 Producer 输出的单一 schema 常量，由提示词渲染、宿主解析器消费；把输入拆成“模型处置提案”与“宿主封印审查”两段，宿主在 validateStrictAnalystEpochV1 / createStrictProducerExpressionSetV1 之前经 semanticReviewSession 生成真实审查并注入；Producer 零处置允许以待审查形态通过 G2，由 persistStrictZeroTerminal 封印；扩展端口暴露只读 knownFactFamilies/knownSubjectRefs 供提示列出。同时决定 authoredFingerprintHash 是否排除审查回执。
- 对外影响：cross-repo；需决定：是
- 待回答：严格链是否仍保留 strictProduction 外部输入？若保留，审查回执由谁产出（宿主经独立会话注入，模型只给提案）？输出 schema 归 Agent 还是 Core（决定④⑤）？是否接受改变 StrictAnalystEpochInputV1 / CreateStrictProducerExpressionSetInputV1 公开输入类型？

#### C03（high）production capture 静默脱敏并截断到 8000 字符，与宿主严格语义评审/Core direct witness 的逐字节一致要求冲突，超长或含敏感模式的源文件会让会话失败且 runId 不可恢复

- 发现：U48-F1
- 根因：EvidenceLedgerStore#redactAndCap 对所有落盘内容统一脱敏+上限截断，这对循环证据是有意设计；但唯一宿主 StrictSemanticReviewRuntimeFactory 把同一个 capture facet 当作逐字节见证存储，比对 content===原文 与 contentHash===sha256(原文)。capture 不报告内容被变换，宿主在写入部分 E-n 后才发现不匹配，且以 read.get('E-1')!==null 判断已捕获，同 runId 永远数量不匹配。
- 涉及文件：src/agent/evidence/ProductionEvidenceLedgerAuthority.ts；src/agent/evidence/EvidenceLedgerStore.ts；test/production-evidence-ledger-authority.test.ts；../Alembic/lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts（跨仓）
- 修法：保持现有脱敏 capture 不变（已被测试钉住，循环路径依赖）；二选一：(a) capture 在脱敏或截断会改变内容时于写盘前抛 ALEMBIC_AGENT_EVIDENCE_LEDGER_CAPTURE_INVALID:CONTENT_TRANSFORMED 并记录诊断，宿主写入前先预检全部文件；(b) 新增逐字节（不脱敏不截断）的见证捕获 facet，超限时写盘前抛带理由 Error，并把截断上限与脱敏版本纳入 storeConfigHash。宿主同步调整捕获循环与已存在但不匹配台账的处理。补超长与含敏感模式 capture 的测试。
- 对外影响：cross-repo；需决定：是
- 待回答：逐字节见证存储归 Agent 还是 Core（决定⑤）？选 (a) 写盘前拒绝变换，还是 (b) 新增逐字节见证 facet？含 API key 形态的源文件进入逐字节见证是否可接受（脱敏与见证一致性取舍）？宿主侧何时同步改造 openFactEvidenceAuthority？

#### C04（high）relations 探索阶段拿不到提示强制要求的 knowledge.search，却被授予 knowledge.submit 写权限

- 发现：U46-F1
- 根因：buildRelationsPipelineStages 默认 exploreCaps=['knowledge_production','code_analysis']，能力名与提示脱节：GenerateProduce（非 strict）的 knowledge 只开放 submit，GenerateAnalyze 不含 knowledge；relation.profile 的 actionSpace 为 none，没有额外工具。RELATIONS_EXPLORE_PROMPT 第 1 步却硬性要求调用 knowledge.search 并记录 id。宿主 POST /api/v1/recipes/discover-relations → runRelationDiscovery 主路径受影响：模型凭代码臆造关系，宿主再用 token Jaccard 模糊匹配写入知识图谱。
- 涉及文件：src/agent/evaluation/stageBuilders.ts；src/agent/profiles/definitions/relation.profile.ts；test/（新增 relations 管线用例）
- 修法：为 explore 阶段改用只读能力集：最小改动是默认值改为 ['scan_analyze','code_analysis']（得到 knowledge.search、code/graph/memory 只读、不含 submit），或新增 relation_exploration 能力（knowledge:[search,detail]、code:[read,search,outline]、graph:[query]、memory:[recall]，不含 submit/terminal）。修复前确认宿主为 knowledge.search/detail 接好 searchEngine。补测试断言 explore 阶段解析后 allowedTools 含 knowledge.search、不含 knowledge.submit。
- 对外影响：visible；需决定：是
- 待回答：选择复用 scan_analyze（含 terminal.exec 与 meta.plan）还是新增专用只读能力 relation_exploration？宿主是否已为 knowledge.search/detail 接线 searchEngine（未接线时需先在宿主补齐，属跨仓）？

#### C05（high）producer 与 reviewer 身份坐标格式不同（producer/<sha256> 对比 provider/model），G2 独立性检查在生产中永远不会命中，同模型自评可被当作独立 G2 持久化

- 发现：U44-F4
- 根因：IndependentValueReviewer.review 用 `${provider}/${model}` 与自由字符串 producerIdentity 全等比较；唯一宿主传入 `producer/${planning.modelHash}`，两种坐标没有任何规范化映射；Core G2 的 identity 比较同样失效。同层 Durable runtime 用 Core evaluatorRunId 判定 self-review，两种独立性口径不一致。
- 涉及文件：src/agent/evaluation/IndependentValueReviewer.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictPrivateCorpusRuntime.ts（跨仓）
- 修法：过渡期（Agent 内）：识别 producerIdentity 不可比（如 producer/sha256:<64hex>）时发出 reviewer-independence-uncomparable 诊断，verdict 不变，并注释两种坐标的来源。长期：producerIdentity 改为与 ReviewerIdentityV1 同构的结构化身份或双方都带 modelHash，Agent 与 Core 用同一规范化函数比较，chat 返回实际执行的 provider/model 回执校验 identity 声明。
- 对外影响：cross-repo；需决定：是
- 待回答：独立性身份比较以什么为准（结构化 provider/model、modelHash，还是与 Durable runtime 一致的 evaluatorRunId 回执）？是否接受修改 IndependentValueReviewInputV1.producerIdentity 公开类型（决定②⑤）？过渡期仅加诊断是否足够？

#### C06（medium）sanitizeAnalysisText 的多行 nudge 块正则在 m 标志下只删除首行，结尾的计划小节完全不删，残留进入 analysisText、coherence 评分与 referencedFiles

- 发现：U45-F1
- 根因：块正则带 m 标志，`$` 在每个行尾都成立，惰性 [\s\S]*? 到第一个行尾即停；第 80 行前瞻没有文本结尾分支。没有任何测试以 NudgeGenerator/PlanTracker 的真实输出为样本。
- 涉及文件：src/agent/evaluation/analysisArtifact.ts；test/（新增 sanitizeAnalysisText 用例）
- 修法：第 86/87/88/90 行块正则末尾的 `|$))` 改为 `|(?![\s\S])))`，保留 m 给 `^` 行首锚定；第 80 行补 `|(?![\s\S])`；确认第 88 行探索计划块的 `\n\n(?=[^#\s\d-])` 终止不误删后续正文。以 NudgeGenerator 反思块、思考方向块与 PlanTracker 输出为样本，覆盖块在中间、在结尾、后跟真实小节三种位置。
- 对外影响：visible；需决定：是
- 待回答：是否接受宿主可见的 artifact.analysisText 内容变化（更干净），以及由此带来的 coherence/referencedFiles 小幅变化？

#### C07（medium）接地原则没有贯彻到 findings 计分：派生 findings 的 knownFiles 过滤恒真，未读文件的文本提及被当成带证据的发现；buildQualityScores 接收 derivedFindingCount 却不用

- 发现：U45-F2, U46-F4
- 根因：buildAnalysisArtifact 以 referencedFiles（含文本提及）作为 knownReferencedFiles 传给 deriveFindingsFromAnalysisText，而小节 body 来自同一段文本，过滤为空操作；knownFiles 为空时全部放行。buildQualityScores 只读 memoryFindingCount，派生 findings 走 60+n*10 的满分分支。探针：零读取时 evidenceScore 从 0 升到 90、totalScore 从 2 升到 37。
- 涉及文件：src/agent/evaluation/analysisArtifact.ts；src/agent/evaluation/qualityGates.ts；test/evidence-recording-phase-chain.test.ts；test/analysis-quality-gates.test.ts
- 修法：派生用的已知集合改为接地集合（派生前的 groundedFiles 并上 evidenceMap 中有片段的 key），删除 knownFiles 为空即放行的分支，并为跳过/过滤的提及数打诊断；修正第 378 行注释。buildQualityScores 在 findings 全为派生时 evidence 沿用 40 分上限，coherence 只计 memory findings 加分。补“只提及未读取时 derivedFindingCount=0、evidenceScore 不上升”的测试。
- 对外影响：visible；需决定：是
- 待回答：是否接受 legacy 质量门打分下降带来的宿主可见变化（部分维度由 pass 变为 retry/degrade）？派生 findings 是否应该完全不计入 evidenceScore？

#### C08（medium）提交拒绝率门只看最后一次 produce 尝试，重试后会把已持久化候选的维度判为 abandoned

- 发现：U46-F2
- 根因：producerRejectionGateEvaluator 只统计 source.toolCalls；PipelineStrategy#executeStage 以 phaseResults[stage.name] 覆盖首轮 produce 回执；rejection_gate maxRetries:1，重试轮再被拒 2 次即耗尽，走 retry_exhausted，AgentRunCoordinator.collectAbandonedUnits 与 FanOutStrategy 把已有落库候选的单元标为 failed/abandoned。
- 涉及文件：src/agent/evaluation/gateEvaluators.ts；src/agent/strategies/PipelineStrategy.ts；test/agent-surface-floor.test.ts
- 修法：进入 rejection_gate retry 前保存首轮 produce 提交回执（内部键，如 _priorAttempts_produce），或给门增加“只累计同名源阶段各次尝试”的选项；不能直接打开 useCumulativeToolCalls（会混入 analyze/evolve 的 supersedes 提交）。重试轮按合计 persisted 判断：有已持久化候选则 pass 并在 reason 记录拒绝/成功数，或返回不被 retry_exhausted 吞并的质量信号 action。补 PipelineStrategy + 门的首轮持久化、重试轮被拒场景测试。
- 对外影响：visible；需决定：是
- 待回答：重试轮仍被拒但首轮已有落库候选时，期望的 outcome 是 pass（附拒绝统计）还是新的“质量告警”状态？是否接受 abandonment rate 统计口径变化？

#### C09（medium）候选模式判据分裂：基础门按 outputType 判定候选档，深度接地门只看 needsCandidates，scan 候选因此跳过深度接地门

- 发现：U46-F3
- 根因：SystemRunContextFactory.createSystemContext 固定 outputType:'candidate' 而不写 needsCandidates；insightGateEvaluator 把两套判据分别传给 analysisQualityGate 与 applyDepthRetryGate，scan-extract/scan-summarize 与 outputType='dual' 只得到一半候选门。
- 涉及文件：src/agent/evaluation/gateEvaluators.ts；test/analysis-quality-gates.test.ts
- 修法：在 insightGateEvaluator 内派生单一 isCandidateOutput = needsCandidates===true || outputType∈{candidate,dual}（needsCandidates 显式 false 时以它为准），同时传给两个门；补以真实 createSystemContext 形状为输入的 scan 回归测试。若 scan 不做深度门是有意设计，则改为在注释与测试中显式记录。
- 对外影响：visible；需决定：是
- 待回答：scan 管线是否应该执行深度接地门（会多一次 summary_rewrite/analysis_retry）？

#### C10（medium）EvidenceCollector 的展示态剥离器过宽：单 path read 的 delta 缓存派生视图（[unchanged since last read]、diff）被当成第 1 行逐字源码，clamp 截断后的行号残片也进入“可复制 coreCode”

- 发现：U47-F1, U47-F3
- 根因：sanitizeReadSnippet 首行无 N| 前缀时原样返回，只用正则识别 outline 与头尾预览两种模板，未覆盖 DeltaCache 输出；clamp 截断后不丢弃可能残缺的末行，前缀剥离只看合格行。#isEffective 对字符串只看 length>10。EvidenceCapture.stripReadDisplayDecorations 已是严格版本（每行 N| 且行号连续），两套实现严格程度不同。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts；src/agent/evidence/EvidenceCapture.ts；test/evidence-collector-fidelity.test.ts
- 修法：在 src/agent/evidence 内抽共享纯函数（如 parseNumberedReadDisplay）：先去掉 clamp/路由截断标记之后的 tail 与省略尾行并丢弃 head 最后一行，再要求每行都是行号连续的 N|，否则返回 null。Collector 字符串分支与 sanitizeReadSnippet 改用它，返回 null 时不入片段并在 explorationLog 注明原因；#isEffective 同口径（或识别 unchanged/delta 前缀）。Capture 可改为复用该函数并保留“不合格即降级 file-only”。修正 L96 注释。补单 path unchanged/delta 与切点落在前缀中间两条回归。
- 对外影响：visible；需决定：是
- 待回答：是否接受 Producer 提示中不再出现占位/残片片段、并且重读文件不再计为有效探索（breadthScore 可能下降）？

#### C11（medium）片段名额与锚点覆盖判定不区分来源和区间：search 单行片段占满每文件 3 个名额后，全文读与锚点补齐被静默丢弃；范围锚点只按起始行判断已覆盖

- 发现：U47-F2, U47-F11
- 根因：#addCodeSnippet 在每文件片段数达到 MAX_SNIPPETS_PER_FILE=3 时直接 return，不区分来源；#addSearchMatch 只按 startLine 相等去重；groundFindingRefs 只用 startLine 调 #hasSnippetCovering，不看 requestedEnd，入库仍走同一受名额限制的路径。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts；test/evidence-collector-fidelity.test.ts
- 修法：#addSearchMatch 用 #hasSnippetCovering 去重；名额满时 read/锚点连续片段可替换其覆盖的 search 单行（同步回收字符预算），或 search 单行另设小上限；groundFindingRefs 判定 [startLine, requestedEnd] 是否被完整覆盖，部分覆盖只补读缺失尾段，名额满时可挤掉不覆盖锚点的 search 单行。补“search 先占满后全文读/锚点补齐仍入库”“已有 1-12 片段加 10-25 锚点”测试。
- 对外影响：visible；需决定：是
- 待回答：是否接受 Producer 提示中片段组成变化（更多连续片段、更少零散单行）？

#### C12（medium）glob 限定范围的 search 零命中被写成“未在项目中找到”的全项目负空间证据

- 发现：U47-F4
- 根因：#extractSearchPatterns 只取 patterns/pattern/query，不看 args.glob；#addNegativeSignal 固定写全项目口径的 implication，并以模式为去重键，窄范围信号会压住全项目结论。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts；test/evidence-collector-fidelity.test.ts
- 修法：args.glob 非空时二选一：跳过负空间信号并在探索日志注明“范围限定零命中不计负证据”；或只改 implication 为“未在 <glob> 范围内找到”并把范围纳入去重键。结构化与字符串两种回执同样处理；可选：模式之后有命中时移除负信号。NegativeSignal 增加 scope 字段属于公开类型增量（决定②），不动类型时只改文案。
- 对外影响：visible；需决定：是
- 待回答：glob 限定零命中是跳过负信号，还是保留并在文案中标注范围？是否需要在 NegativeSignal 公开类型上增加 scope 字段（决定②）？

#### C13（medium）EvidenceCollector 丢弃提取异常原因，预算与名额导致的丢弃没有任何计数或诊断

- 发现：U47-F5
- 根因：processToolCall 的 catch 用 void err 丢弃类型与消息，只记 [evidence extraction failed]；#addCodeSnippet 的各个 return 分支无计数，analysisArtifact 的 anchor grounding 日志只有 groundedSnippets=+0，无法区分路径解析失败、名额满与预算耗尽。违反“跳过/降级必须有可定位诊断”。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts；src/agent/evaluation/analysisArtifact.ts
- 修法：在 Collector 内维护私有诊断计数（extractionErrors[{tool,action,message}]、droppedByBudget、droppedByFileCap、droppedOversize、anchorReaderMiss、anchorAlreadyCovered），catch 改为记录 err instanceof Error ? err.message : String(err) 并拼入 resultSummary；通过新增实例方法 diagnostics()（不进入 build() 返回值）由 analysisArtifact 并入现有 anchor grounding 日志。
- 对外影响：internal；需决定：否

#### C14（medium）空读取（range 越过文件末尾）落进通用兜底，被记成带 file、内容为 "" 的证据条目并计入 RECORD 配额

- 发现：U47-F6
- 根因：readSingleFile 对越界 startLine 返回 content ''，回执仍为成功；EvidenceCapture 单 path 分支在 textContent 为空时不进入任何专用分支，通用兜底对字符串 structuredContent 做 JSON.stringify 得到 '""' 并落账。
- 涉及文件：src/agent/evidence/EvidenceCapture.ts；test/EvidenceCapture.test.ts
- 修法：单 path 分支 textContent 为空（或剥前缀后为空）时 return [] 并打 debug 诊断（path、请求区间、空读不落账）；通用兜底对字符串 structuredContent 直接使用原串，为空不落账；批量分支同样跳过空成员。补单 path 与批量越界 range 不产生条目、不追加 [evidence] 标注、stats 不变的测试。
- 对外影响：visible；需决定：是
- 待回答：是否接受越界读取不再出现 [evidence] 标注（模型可见变化）？

#### C15（medium）IndependentValueReviewer 七种拒绝分类都没有日志或诊断，解析错误被无绑定 catch 吞掉，原始输出被丢弃

- 发现：U44-F6
- 根因：文件不引入 Logger、不接收诊断回调；parseReview L332 是无绑定 catch {}；#reject 固定 axes=[]、citedLines=[]，raw、缺失或越界的轴名、越界引用都不进入任何可观测面。
- 涉及文件：src/agent/evaluation/IndependentValueReviewer.ts
- 修法：模块内用 Core Logger（参照 gateEvaluators 的 lazy logger）。每次 #reject 记录分类、admissionReceiptId、repairAttempt；chat 之后的分支额外记录 raw 的 sha256 与长度（不记全文）、parse 失败原因（L332 改为 catch (err: unknown)）、缺失/越界轴名与越界引用。不写入 decision，避免改变 decisionHash。
- 对外影响：internal；需决定：否

#### C16（medium）judge 校准缺输入与覆盖率校验：无效/无法解析裁决被整体剔除后晋级门不看覆盖率，拼错或缺失的 humanDecision 被静默当成负例

- 发现：U45-F3, U45-F8
- 根因：computeJudgeCalibration 先剔除 judgeVerdict 为 null 或 invalidCitation 的记录，所有分母只基于 judged，promotionEligible 没有 judged/total 或有效负例比例下限；humanDecision 只有类型声明，脚本传入 String(sample.humanDecision ?? '')，非 uphold 一律计为负例。探针：40 个负例全部无效仍 promotionEligible=true。
- 涉及文件：src/agent/evaluation/MiningJudge.ts；scripts/eval-judge-calibration.mjs；test/mining-eval-harness.test.ts
- 修法：开头校验 humanDecision∈{uphold,narrow,trivial,reject}，不合法抛 JUDGE_CALIBRATION_HUMAN_DECISION_INVALID（附索引）或计入 invalidLabels 并强制不可晋级；返回新增 invalid/void 计数、coverage、negativeCoverage，并通过 options 增加 minCoverage/minNegativeCoverage（默认如 0.9）纳入 promotionEligible；保留“无效不计入一致率分母”。脚本打印新的不合格原因。补“无效集中在负例”“非法标签”测试。
- 对外影响：visible；需决定：是
- 待回答：覆盖率门限默认值取多少（建议 0.9）？非法人工标签是直接抛错还是计入 invalidLabels 并判不可晋级？invalidCitation 的负例是否按失败计入而非剔除？

#### C17（medium）judge 切片只接受 file:start-end，生产允许的 file:N 单行来源被静默丢弃，judge 被迫按“无证据”判 reject

- 发现：U45-F4
- 根因：MiningJudge.ts:80 正则要求区间；Core gateRules SOURCE_REF_RE、recipeProductionAdapter、sources.ts、verifyJudgeCitations 都接受 file:N。来源引用格式在三处解析不一致。
- 涉及文件：src/agent/evaluation/MiningJudge.ts；scripts/lib/mining-eval-runtime.mjs；test/mining-eval-harness.test.ts
- 修法：正则改为 /^(.+?):(\d+)(?:-(\d+))?$/u，缺 end 时取 start；先过滤合法来源再按 maxSlices 截断；同步 mining-eval-runtime.mjs:50 的正则；补单行来源用例。长期可在 shared 层提供单一 sourceRef 解析函数。
- 对外影响：internal；需决定：否

#### C18（medium）冻结 fixture runtime 不拒绝真实 provider：真实模型跑严格 golden 时门以未编码 SyntaxError 拒绝，负例 fixture 空洞通过且回执带真实 provider 身份

- 发现：U45-F5
- 根因：createStrictProductionSourceFixtureRuntimeV1 接受任意 provider；eval-mining.mjs 对带 expectedDisposition 的 fixture 不限定 provider；assertFrozenStageReply 的 JSON.parse 未包裹，SyntaxError 被 invokeStrictAnalysisGate 转成 reject，候选数 0 使负例记为 passed。
- 涉及文件：src/agent/evaluation/StrictProductionFixtureEvaluation.ts；scripts/eval-mining.mjs；test/mining-eval-harness.test.ts
- 修法：入口断言 provider instanceof FrozenStrictProductionEvaluationProviderV1，否则抛 STRICT_FIXTURE_PROVIDER_NOT_FROZEN；eval-mining.mjs 在含 expectedDisposition 的 case 而 provider 非 frozen-fixture 时启动前报错退出；assertFrozenStageReply 的 JSON.parse 包进 try/catch (err: unknown) 转成 STRICT_FIXTURE_<PHASE>_REPLY_INVALID。
- 对外影响：internal；需决定：否

#### C19（medium）G1/G2 gate 的 catch-all 把端口接线错误与宿主执行异常归类为 Analyst/Reviewer 语义拒绝，丢失堆栈且无日志

- 发现：U49-F3
- 根因：StrictProductionStages.ts:121-127 与 :225-231 对任何异常统一返回 {action:'reject', pass:false, reason:error.message}；Stages 本身不打日志，TypeError、宿主 I/O 错误、RUNTIME_PORT_* 与 STRICT_* 语义码在 diagnostics 中无法区分。
- 涉及文件：src/agent/production/StrictProductionStages.ts；test/strict-iterative-analysis.test.ts
- 修法：最小改动：两个 catch 用 observeSafely 包裹 Logger.warn，记录 gate、error.name、message、stack、是否已取消，以及 classification（STRICT_* 与 STRICT_PRODUCTION_ABORTED 归 semantic-reject，其余与 RUNTIME_PORT_* 归 infrastructure），并把 classification 写入返回 artifact 或 reason 前缀。是否进一步让 infrastructure 异常重新抛出走 evaluation.status==='error'，另行决定。
- 对外影响：internal；需决定：否

#### C20（medium）Analyst 提示词全量序列化历次累积 population，观测重复且不标识当前份，提示词随 epoch 成倍增长

- 发现：U49-F4
- 根因：buildStrictAnalystPrompt 对 epoch.populations 整体 JSON.stringify；宿主 append-only 追加 population，而 validateAnalystResult 只用当前 state.population 校验，模型按全部副本统计分母会被 G1 拒绝；最多 8 个 epoch。
- 涉及文件：src/agent/production/StrictProductionPrompts.ts；test/strict-iterative-analysis.test.ts
- 修法：把 epoch.populations 最后一项作为“Current population（必须对其中每个观测聚类和处置）”全量内联，其余只列 populationHash/revision/parentPopulationHash 并标注 superseded；第 14 行措辞改为针对当前 population 保持分母。snapshot 结构与 snapshotHash 不变，不触及决定⑥。
- 对外影响：visible；需决定：是
- 待回答：是否接受模型可见提示词变化？以数组末项识别当前 population 是否足够，还是需要在快照上新增 currentPopulationHash（类型与 snapshotHash 变化，需宿主跟进）？

#### C21（medium）进入持久化哈希的数组元素排序仍用默认区域 localeCompare，158f9b1 只固定了对象键排序

- 发现：U50-F02
- 根因：analyst.ts:167/306/603、expressions.ts:226、lineage.ts:282、IndependentValueReviewer.ts:117 的数组比较器不带 locale；hashCanonical/hashCoreCanonical 不排数组，元素顺序直接进入 epochHash、setHash/authoredFingerprintHash/setId、projectionHash。test/strict-canonical-locale.test.ts 只检查 sortCanonical 函数体。
- 涉及文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；src/agent/production/strict/lineage.ts；src/agent/evaluation/IndependentValueReviewer.ts；test/strict-canonical-locale.test.ts
- 修法：六处比较器统一改为 localeCompare(x, 'en')，与 158f9b1 的键序规则一致，en/zh 环境下 ASCII 标识符顺序不变，无需迁移，不涉及决定⑥的码元序迁移。扩展测试：扫描 strict/ 与 evaluation/ 中参与规范哈希的 localeCompare 必须带 locale 参数；默认区域为 da 时 createFrozenEvidenceProjection 与 validateStrictAnalystEpochV1 的哈希不变。必须与 C31 同一提交，避免投影两侧失配。
- 对外影响：internal；需决定：否

#### C22（medium）epoch 完整性重建从 epoch 自身推导 knownFactIds/enrolledObligationIds，漏掉假设前提事实，也无法复核外部权威

- 发现：U50-F03
- 根因：validateStrictAnalystEpochV1 用调用方传入的 knownFactIds 校验 premiseFactIds，公开契约只要求 population 事实是其子集；rebuildStrictAnalystEpoch 只用 population 观测与反例 factIds 拼出 knownFactIds。首次校验与重建口径不一致；重建自证外部集合，FACT_INVENTED/QUERY_UNENROLLED 在完整性校验中恒真。当前宿主两者相同，未触发。
- 涉及文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/lineage.ts；test/strict-production-rework.test.ts
- 修法：推荐 (a)：validateStrictAnalystEpochV1 要求 premiseFactIds（按需含 counterexampleFactIds）属于 population 事实，与重建口径一致，签名不变但收窄公开函数的接受范围。备选 (b)：把 knownFactIds/enrolledObligationIds 或其哈希写入 StrictAnalystEpochV1（公开类型变化，随决定⑤）。两者都修正 analyst.ts:411-413 注释：重建只复核结构一致性与 Core 构造器不变量。补回归用例。
- 对外影响：visible；需决定：是
- 待回答：选 (a) 收窄 validateStrictAnalystEpochV1 的输入范围（前提事实必须来自 population），还是 (b) 把外部权威集合写入 epoch 公开类型？

#### C23（medium）narrowed 假设的 causalParentHypothesisId 只做真值判断，空白、自引用或不存在的父假设都能进入 Producer lineage

- 发现：U50-F04
- 根因：resolveStrictHypothesisDispositions 只判断 !causalParentHypothesisId，原样写入 ProducerEligibleHypothesisV1；宿主 parseAnalystEnvelope 只做类型断言，模型输出直达；Agent、宿主、Core 都没有其他读取或校验。
- 涉及文件：src/agent/production/strict/analyst.ts；test/strict-production-rework.test.ts
- 修法：对存在的父 ID 做 typeof string + requireText；禁止等于自身；要求落在本 epoch 假设集合内且父假设非 refuted/unknown；明确 survived 携带父 ID 时拒绝或忽略并记诊断码。若允许跨 epoch 父假设，需调用方传入此前假设集合（公开输入类型变化）。
- 对外影响：visible；需决定：是
- 待回答：因果父假设是否只允许本 epoch 内的假设？survived 状态携带父 ID 时应拒绝还是忽略？

#### C24（medium）模型 JSON 未做形状归一化即进入核心校验：缺字段抛无码 TypeError，额外字段直接进入 epoch 哈希

- 发现：U50-F05
- 根因：validateStrictAnalystEpochV1 / createStrictProducerExpressionSetV1 入口不检查数组字段与元素形状；宿主 parseAnalystEnvelope/parseProducerOutput 只做 as 断言；hypothesisDispositions 原样冻结进 epoch，额外字段改变 epochHash。违反“AI 输出进入核心流程前必须校验或归一化”。
- 涉及文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；test/strict-production-rework.test.ts
- 修法：入口对 clusterInputs/nonClusteredDispositions/inductionInputs/falsificationInputs/hypothesisDispositions/dispositionReviews 做 Array.isArray + 普通对象守卫，falsificationInputs[i].counterqueryApplicability 必须是对象，失败抛 STRICT_ANALYST_INPUT_SHAPE_INVALID:<field>[i]；Producer 侧同理抛 STRICT_PRODUCER_INPUT_SHAPE_INVALID；hypothesisDispositions 只投影 {hypothesisId,status,causalParentHypothesisId}。合法输入哈希不变（需确认无带额外字段的已持久化 epoch）。
- 对外影响：internal；需决定：否

#### C25（low）宿主端口 validateAnalystResult/reviewProducerResult 不接收 abort signal，取消后宿主仍在后台执行事实查询并改写已丢弃的状态

- 发现：U49-F2
- 根因：StrictProductionRuntimePortV1 两个方法签名没有 signal；invokeStrictAnalysisGate/invokeGatePort 把 strategyContext.abortSignal 留在 Agent 侧，只能阻止 seal。
- 涉及文件：src/agent/production/StrictProductionStages.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictAnalysisRuntime.ts（跨仓）
- 修法：两个端口方法增加可选参数 options?: { readonly signal?: AbortSignal }，Stages 传入 strategyContext.abortSignal（公开类型增量，不改运行时绑定数）；宿主在 enroll 与改写 state 前检查 signal；真正打断事实查询还需 Core executeStrictFactScheduleV1 支持逐 obligation 检查。
- 对外影响：cross-repo；需决定：是
- 待回答：是否在 StrictProductionRuntimePortV1 公开类型上增加可选 signal 参数，并安排宿主（及 Core 事实执行）跟进？

#### C26（low）seal() 无参兼容路径无日志，唯一宿主在 Agent 校验 transition 之前就无参 seal，Stages 的“失败不得提前封口”在生产路径上不成立

- 发现：U49-F6
- 根因：analysisLoop.ts:394-414 无参 seal 跳过预期哈希核对且无日志；宿主 finalizeStrictAnalysisGate 在 validateAnalystResult 内无参调用 seal，早于 Agent 的 validateStrictAnalysisEpochTransitionV1。当前 G1 reject 后直接终止，无功能后果。
- 涉及文件：src/agent/production/strict/analysisLoop.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictAnalysisRuntime.ts（跨仓）
- 修法：Agent 侧先给无参 seal 分支加诊断日志（标明调用者未提供预期哈希的兼容路径）；宿主改为用 previewExpandedSchedule 构造预览，把 seal 留给 Agent 的 seal(expectedHash)，之后删除无参签名。
- 对外影响：cross-repo；需决定：是
- 待回答：是否按单宿主假设（决定③）安排宿主改用预览日程并删除 seal() 无参兼容？

#### C27（low）上下文投影的 5 个可空 hash 字段不做类型/空串校验，undefined 与 null 语义不同却都能进入 contextHash

- 发现：U49-F7
- 根因：createStrictAnalysisContextProjectionV1 只校验 REQUIRED_CONTEXT_TEXT_FIELDS；retry 校验用 !== null，undefined 会被误报为 RETRY_AFTER_FIXPOINT_FORBIDDEN，数字或空串也被接受。
- 涉及文件：src/agent/production/strict/analysisLoop.ts；test/strict-iterative-analysis.test.ts
- 修法：对 expansionHeadHash/finalExpandedScheduleHash/analysisFixpointHash/privateCorpusRevision/hypothesisExpressionSetHash 统一校验“null 或非空字符串”，否则 fail('STRICT_CONTEXT_<FIELD>_INVALID')；补单测。当前宿主均传 null 或 Core hash，兼容。
- 对外影响：internal；需决定：否

#### C28（low）production/index.ts barrel 无任何导入方，且会以 export * 暴露未冻结的提示词与阶段工厂

- 发现：U49-F9
- 根因：所有消费方经 src/production.ts 导入叶子文件；package.json 无通配 exports，该 barrel 包外不可达。
- 涉及文件：src/agent/production/index.ts
- 修法：删除前再 rg 一次，删除后运行 npx tsc --noEmit、lint:layer-contract 与公开面签名检查，确认 451 个绑定不变。
- 对外影响：none；需决定：否

#### C29（low）严格链多条 fail-closed 分支没有测试：入口上限、reject 篡改快照、seal 后 retry、身份漂移、append-only、端口形状、证据投影、lineage 绑定、终态父收据、零处置审查、narrowed

- 发现：U49-F10, U50-F12
- 根因：rg test/ 对 LOOP_LIMIT_INVALID_AT_ENTRY、RETRY_AFTER_SCHEDULE_SEAL、REJECT_MUTATED_EPOCH、EPOCH_IDENTITY_DRIFT、NOT_APPEND_ONLY、RUNTIME_PORT_INVALID、STRICT_PRODUCER_LINEAGE_EVIDENCE_*、*_BINDING_MISMATCH、EXPRESSION_PARENT_RECEIPT_MISMATCH、ZERO_REVIEW_INVALID、NARROWING_PARENT_REQUIRED、DISPOSITION_REVIEW_REBOUND 均无精确断言；Stages 与 analysisLoop 各有一份差集实现。
- 涉及文件：test/strict-iterative-analysis.test.ts；test/strict-production-rework.test.ts；src/agent/production/StrictProductionStages.ts；src/agent/production/strict/analysisLoop.ts
- 修法：为每个错误码写最小篡改用例并精确断言错误码：直接调用 validateStrictAnalysisEpochTransitionV1 与经 buildStrictProductionPipelineStagesV1 的 gate evaluator 各覆盖一次；复用现有 epoch/lineage fixture；加正向交叉用例 createFrozenEvidenceProjection 产物能通过 lineage 创建。可顺带让 Stages 复用 analysisLoop 的内部差集工具（不新增公开导出）。
- 对外影响：none；需决定：否

#### C30（low）hashCoreCanonical 注释称 Core 未从公开子路径导出实现，实际 @alembic/core/project-context-foundation 已导出 hashCanonicalJson

- 发现：U50-F07
- 根因：注释过时；镜像实现对非有限数、-0、非 JSON 类型的处理与 Core toCanonicalJson 不同，Core 规则调整时会静默漂移。
- 涉及文件：src/agent/production/strict/primitives.ts；config/layer-contract.json；test/strict-core-canonical-hash.test.ts
- 修法：最小：修正注释，写明 Core 已导出及保留镜像的真实理由与非有限数差异。完整：在 layer-contract 为 primitives.ts 登记 @alembic/core/project-context-foundation，hashCoreCanonical 委托 hashCanonicalJson 并删除 sortCoreCanonical，补代表性 projection 哈希一致测试。
- 对外影响：internal；需决定：否

#### C31（low）证据投影规范化在 evaluation（createFrozenEvidenceProjection）与 strict lineage（assertEvidenceProjectionIntegrity）各实现一份，口径已有差异

- 发现：U50-F08
- 根因：两处各自做字段校验、sha256、行范围、排序与 hashCanonical；评审侧拒绝空 entries，lineage 侧接受。任一侧单独调整排序或字段（如 C21 只改一处）即导致宿主产出的 projectionHash 在 lineage 校验失败。
- 涉及文件：src/agent/production/strict/lineage.ts；src/agent/evaluation/IndependentValueReviewer.ts；test/strict-production-rework.test.ts
- 修法：把规范化与哈希抽为 strict 层内部函数（如 canonicalizeEvidenceProjection），错误码前缀作为参数保持现有错误码；两侧共用。加交叉测试：createFrozenEvidenceProjection 产物必须通过 createStrictProducerLineageReceiptV1。lineage 是否同样拒绝空 entries 先保持现状并在注释说明，作为开放问题。
- 对外影响：internal；需决定：否

#### C32（low）因果修复节点完整性只复算 nodeHash，不复算 nodeId，不校验 stage 枚举与 rootIds，与父集合的结构绑定不全

- 发现：U50-F09
- 根因：assertCausalRepairNodeIntegrity 与 createCausalRepairNodeV1 的派生规则不对称；跨进程收到的节点可改写 nodeId/rootIds 并重算哈希后通过校验。父 lineageHash 一致性已由 expressions.ts:165/381-389 覆盖。
- 涉及文件：src/agent/production/strict/lineage.ts；src/agent/production/strict/expressions.ts；test/strict-production-rework.test.ts
- 修法：按 createCausalRepairNodeV1 规则复算 nodeId，校验 stage 属于允许枚举、rootIds 非空；assertStrictProducerExpressionSetIntegrity 增加结构检查：version=1 时 rootIds===[knowledgeRootId]、parentNodeIds 为空、深度 0；有父集合时 parentNodeIds 等于父节点 nodeId。不删除 stage 变体（公开类型）。
- 对外影响：internal；需决定：否

#### C33（low）表达集专用重复码不可达，expressionId 以未 trim 形式存储却以 trim 后判重

- 发现：U50-F10
- 根因：normalizeIds 先 trim、判重并抛 STRICT_ID_SET_INVALID，expressions.ts:197 的长度比较恒假；expressions.ts:215 存储原始 expressionId，带首尾空白的 ID 进入 setHash 与终态收据。
- 涉及文件：src/agent/production/strict/expressions.ts；test/strict-production-rework.test.ts
- 修法：删除不可达分支，或在 normalizeIds 前用原始值判重抛 STRICT_PRODUCER_EXPRESSION_DUPLICATE；对 expressionId 做 requireText 并拒绝 value!==value.trim()（新错误码 STRICT_PRODUCER_EXPRESSION_ID_INVALID），不静默 trim，避免改变已持久化哈希；补测试。
- 对外影响：internal；需决定：否

#### C34（low）每个可用假设创建 lineage 都完整重建一次 epoch（含 Core population 规范化）

- 发现：U50-F11
- 根因：宿主 buildProducerInput 逐假设调用 createStrictProducerLineageReceiptV1，每次 assertStrictAnalystEpochIntegrity → rebuildStrictAnalystEpoch；同类优化 U49-F8 已以“削弱 fail-closed、无剖析证据”为由驳回。
- 涉及文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/lineage.ts
- 修法：需剖析证据后再做：仅当 Object.isFrozen(epoch) 且引用已在模块级 WeakSet 中时跳过重建，并用中文注释说明深冻结前提；补“篡改副本（新对象）仍失败”测试。不新增批量公开 API。
- 对外影响：none；需决定：是
- 待回答：是否有真实 population 规模的剖析数据证明重建是热点？在没有证据前是否同意不做此优化（与 U49-F8 驳回理由一致）？

#### C35（low）写失败残留半行后，下一次 append 直接拼接在半行之后，已回执的条目在重开后丢失

- 发现：U48-F2
- 根因：#writeLine 不检查文件末字节；循环路径（EvidenceCapture → store.append）绕过 capture facet 的健康闸门，appendFileSync 短写后下一行被接成坏 JSON，模型已见到的 E-n 在新实例中读不到，下一轮 openLoopEvidence 以 PRODUCTION_AUTHORITY_INVALID 失败。
- 涉及文件：src/agent/evidence/EvidenceLedgerStore.ts；test/EvidenceLedgerStore.test.ts
- 修法：#writeLine 在文件存在且 size>0 时读取最后一个字节，不是换行先补写换行并打 warn 诊断（filePath、补换行原因）；补“短写残行后 append 再重开 E-2 可读、残行仍报 line-N:json”回归。让循环路径也走健康闸门属于模型可见变化，另行评估。
- 对外影响：internal；需决定：否

#### C36（low）旧版 domain-separated 哈希兼容分支在生产路径不可达

- 发现：U48-F5
- 根因：两处生产构造点都在 hydrate 后立即对任何 issue fail closed，旧哈希条目先被记 authority issue 再保留，兼容逻辑从不生效。
- 涉及文件：src/agent/evidence/EvidenceLedgerStore.ts；test/EvidenceLedgerStore.test.ts
- 修法：删除 hashLegacyEvidenceContent，旧哈希按任意错哈希处理后 continue；把测试中 retainsForCompatibility 改为 false 或删除断言，核对头注释。
- 对外影响：internal；需决定：否

#### C37（low）seed 按 readdirSync 的文件系统顺序重编号，合成维度 E-n 分配跨机不确定

- 发现：U48-F6
- 根因：readdirSync 返回 OS 目录序，seed 按此顺序 append 分配连续 E-n。
- 涉及文件：src/agent/evidence/EvidenceLedgerStore.ts；test/EvidenceLedgerStore.test.ts
- 修法：改为 [...readdirSync(dir)].sort()（码元序）；seed 测试构造多个兄弟文件断言按维度名升序。
- 对外影响：internal；需决定：否

#### C38（low）合成维度 id 硬编码，未复用 Core SYNTHESIS_DIM_IDS

- 发现：U48-F7
- 根因：loopLedger.ts:57 写死 'cross-dimension-synthesis'；@alembic/core/dimensions 已公开 SYNTHESIS_DIM_IDS，insightAnalyst 已从该子路径导入。
- 涉及文件：src/agent/evidence/loopLedger.ts；config/layer-contract.json
- 修法：从 @alembic/core/dimensions 导入 SYNTHESIS_DIM_IDS 并改为 includes 判定；运行 lint:core-import-boundary 与 AgentRuntime seed 用例。
- 对外影响：internal；需决定：否

#### C39（low）证据台账打开处断言“submit schema 变体已生效”，但该事实由之后每轮的 schema 选择决定

- 发现：U48-F8
- 根因：变体实际在 AgentRuntime 每轮按工具集是否含 knowledge 施加；分析阶段无 knowledge、宿主未接线或 RECORD 早返回时变体不生效，日志仍声称 active。
- 涉及文件：src/agent/evidence/loopLedger.ts；src/agent/runtime/AgentRuntime.ts；test/AgentRuntime.test.ts
- 修法：loopLedger 只记录台账已打开（job、维度、条目数）；在 projection 之后仅当 schemas 含 knowledge 时输出 variant active，或改写措辞；同步调整 AgentRuntime.test.ts:266 观察器用例的触发配置。
- 对外影响：internal；需决定：否

#### C40（low）FrozenEvidenceEntryV1.contentHash 使用裸 hex，与 Core EvidenceEntry 的 sha256: 前缀格式不一致，宿主只能手工剥前缀

- 发现：U44-F8
- 根因：类型无格式注释，L109 用裸 hex 比较；宿主 StrictAnalysisRuntime 先校验 sha256:<hex> 再 slice(7)。下一个直接传台账条目的调用方会得到误导性的 CONTENT_HASH_MISMATCH。
- 涉及文件：src/agent/evaluation/IndependentValueReviewer.ts
- 修法：最小：类型加注释“裸 64 位小写 hex，不带 sha256: 前缀”，并对带前缀的输入报单独格式错误码。若改为两种格式都接受，内部归一为裸 hex 保持 projectionHash 不变，但属于放宽公开输入契约。
- 对外影响：public-api；需决定：是
- 待回答：是否放宽 createFrozenEvidenceProjection 的 contentHash 输入格式（同时接受 sha256: 前缀），还是只加注释与专用格式错误码？

#### C41（low）DurableSemanticReviewRuntime 内部直接抛出 abortSignal.reason，可能抛出非 Error 值

- 发现：U44-F9
- 根因：createCancellation 的 update 直接 controller.abort(parentSignal.reason)；宿主以字符串 abort 时 throwIfAborted/raceWithAbort 抛出字符串；`?? new Error(...)` 兜底实际不可达。
- 涉及文件：src/agent/evaluation/DurableSemanticReviewRuntime.ts；test/durable-semantic-review-runtime.test.ts
- 修法：归一化 reason：instanceof Error 原样，否则 new Error('semantic review cancelled', { cause: reason })，再 abort；删除无效兜底；补“字符串 reason 取消仍得 CANCELLED 且 cause 链为 Error”测试。
- 对外影响：internal；需决定：否

#### C42（low）provider 与 modelLoadReceipt 一致性是 bootstrap 静态不变量，却推迟到每次 execute 才校验

- 发现：U44-F10
- 根因：isValidReviewerBootstrap 不检查 modelLoadReceipt 是否存在及与 provider 一致；assertReviewerLoadBinding 每次 execute 都比较两组创建后不变的值。当前宿主保证一致，不触发。
- 涉及文件：src/agent/evaluation/DurableSemanticReviewRuntime.ts；test/durable-semantic-review-runtime.test.ts
- 修法：isValidReviewerBootstrap 增加 modelLoadReceipt 存在且 providerId/modelId 与 provider 一致的检查，不一致走 BOOTSTRAP_INVALID；execute 只保留请求回执比较；补 create 阶段失败测试。
- 对外影响：visible；需决定：是
- 待回答：是否接受配置错误的失败时机从 execute（REVIEWER_LOAD_MISMATCH）提前到 create（BOOTSTRAP_INVALID）？

#### C43（low）锚点补读读盘端口用无参 catch 静默吞掉所有异常，包括根外访问拒绝

- 发现：U45-F6
- 根因：createFsSnippetRangeReader 的 catch 不区分 symlink 逃逸 Access denied、ENOENT 与读错误；anchor grounding 日志只有计数。
- 涉及文件：src/agent/evaluation/analysisArtifact.ts
- 修法：改为 catch (err: unknown)，按 ENOENT / Access denied / 其它与 startLine 越界分类累计，在闭包内维护计数并并入已有 [AnalysisArtifact] anchor grounding 日志；返回值仍为 null，不新增 metadata 字段。
- 对外影响：internal；需决定：否

#### C44（low）judge 切片跳过与裁决解析失败没有任何诊断，空 catch 违反仓库规则

- 发现：U45-F7
- 根因：sliceEvidenceForJudge 对格式/越界来源直接 continue，读错误被吞；parseJudgeVerdict 无参 catch；“无可读切片”的 reject 与真实 reject 无法区分。
- 涉及文件：src/agent/evaluation/MiningJudge.ts；scripts/eval-mining.mjs；scripts/eval-judge-calibration.mjs
- 修法：sliceEvidenceForJudge 增加可选 onSkip(source, reasonCode)（FORMAT/ABSOLUTE/OUT_OF_RANGE/READ_DENIED/READ_FAILED）；judgeCandidate 透传可选 onDiagnostic；parseJudgeVerdict 改 catch (err: unknown) 并上报 JSON_PARSE/FIELD_MISSING/VERDICT_AXIS_CONFLICT；脚本逐条打印。只新增可选参数，离线面。
- 对外影响：internal；需决定：否

#### C45（low）buildAnalysisArtifact 的 strictColdStart 分支与 strictAnalysisContext 透传没有生产调用方，且未开启 strictColdStart 时仍会透传严格投影与 legacy 派生混合

- 发现：U45-F9
- 根因：gateEvaluators.ts:133 是唯一 src 调用方且只传 projectRoot；宿主无调用；该分支只被测试触达；第 453 行在 ActiveContext.fromJSON 恢复严格上下文时会与 legacy findings 混合。
- 涉及文件：src/agent/evaluation/analysisArtifact.ts；test/strict-production-chain.test.ts
- 修法：依赖决定④：严格链确定不经过 legacy 工件时删除 strictColdStart 选项与透传并调整测试（公开参数类型变化）；保留时把“有 strictAnalysisContext 但未开启 strictColdStart”改为抛错或告警。
- 对外影响：public-api；需决定：是
- 待回答：决定④：严格链是否彻底不再经过 legacy buildAnalysisArtifact？

#### C46（low）规范哈希 sortCanonical/hashCanonical 在 MiningJudge 与 StrictProductionFixtureEvaluation（以及 IVR、PlanAgentRun、strict primitives）各有副本

- 发现：U45-F11
- 根因：五份副本是各自独立的回执编码合同，已登记在 strict-canonical-locale 测试；当前输出等价，但迁移时漏改一处即造成冻结回执被误判篡改或 golden 报告哈希漂移。
- 涉及文件：src/agent/evaluation/MiningJudge.ts；src/agent/evaluation/StrictProductionFixtureEvaluation.ts
- 修法：依赖决定⑥：迁移时抽到 agent 内部共享 canonical 工具（不进入公开子路径），两文件改为导入并保持各自前缀语义；迁移决定前不改排序规则。
- 对外影响：none；需决定：是
- 待回答：决定⑥：仓内规范哈希何时迁移到码元序？迁移时是否同意把各副本收敛为一个内部工具？

#### C47（low）sanitizeAnalysisText 与 deriveFindingsFromAnalysisText 在生产主路径上却没有任何直接测试

- 发现：U45-F12
- 根因：rg test/ 无 sanitizeAnalysisText；派生函数为私有，只能经 buildAnalysisArtifact 间接触达；约 30 条正则依赖 NudgeGenerator/PlanTracker 文案，没有回归信号。
- 涉及文件：test/analysis-quality-gates.test.ts；test/evidence-recording-phase-chain.test.ts
- 修法：以 NudgeGenerator/PlanTracker 真实输出模板（从源码生成函数取，避免复制文案）为样本断言整块清除与正文保留；经 buildAnalysisArtifact 断言派生 findings 的来源约束；随 C06/C07 一起提交。
- 对外影响：none；需决定：否

#### C48（low）note_finding 数量阈值与 V1 门阈值硬编码，绕开 Core DIMENSION_COMPLETION_FLOOR 单源

- 发现：U46-F5
- 根因：qualityGates.ts:168 写死 <3，:53 文案写死 “At least 3”，同文件 SUMMARY_REWRITE_MIN_FINDINGS 却取 Core floor；V1 候选档 400 字与 Core minAnalysisChars=500 不一致且无注释。
- 涉及文件：src/agent/evaluation/qualityGates.ts
- 修法：把 3 换成 DIMENSION_COMPLETION_FLOOR.minKeyFindings，INSUFFICIENT_MEMORY_FINDINGS_SUGGESTION 仍保持为由 floor 拼出的模块级常量（它是 buildRetryPrompt 的路由键）；V1 候选档 400 加中文注释说明理由（改为 500 会改变判定，需另行确认）。
- 对外影响：none；需决定：否

#### C49（low）进化门保留无人写入的 decayedRecipes 别名

- 发现：U46-F6
- 根因：Agent、宿主、Core 都没有 decayedRecipes 的写入方，只有 test/agent-surface-floor.test.ts:466-475 钉住；与 001241e 的清理口径相反。
- 涉及文件：src/agent/evaluation/gateEvaluators.ts；test/agent-surface-floor.test.ts
- 修法：依赖决定③：确认单宿主后删除注释、类型字段、:282-286 回退分支与对应测试断言；顺带把 existingRecipes 计算一次复用。
- 对外影响：internal；需决定：是
- 待回答：决定③：是否确认只支持当前单一宿主，从而删除旧宿主兼容别名？

#### C50（low）submitToolNames 选项对非 knowledge 工具语义失效，scan 侧 isToolDriven 恒真

- 发现：U46-F7
- 根因：ScanPipelineOpts.task 只有 extract/summarize，isToolDriven 恒真、submitToolNames 恒为 ['knowledge']；hasPersistedCandidate 只认 knowledge 回执形状，其他工具一律计为 rejected；参数名 _strategyContext 实际被使用。
- 涉及文件：src/agent/evaluation/stageBuilders.ts；src/agent/evaluation/gateEvaluators.ts
- 修法：内部先做：删除 stageBuilders 中恒真的 isToolDriven/submitToolNames 分支，_strategyContext 改名。删除 GateStrategyContext.submitToolNames 或要求调用方提供持久化判定函数属于 ./prompts 公开参数类型变化，按决定②处理。
- 对外影响：public-api；需决定：是
- 待回答：决定②：是否在公开面收窄时删除 producerRejectionGateEvaluator 的 submitToolNames 选项？

#### C51（low）buildScanPipelineStages 用 `{} as ScanPipelineOpts` 伪造默认参数，无参调用产出没有拒绝率门与系统提示的残缺管线

- 发现：U46-F8
- 根因：默认参数加类型断言让 opts 可选，task 为 undefined 时 isToolDriven=false 且不报错；该函数经 ./prompts 公开，唯一内部调用方传全参。
- 涉及文件：src/agent/evaluation/stageBuilders.ts
- 修法：先做（不改签名）：入口校验 task∈{extract,summarize} 且 producePrompt 非空，否则抛带字段名 Error。改为必填参数属于公开参数可选性变化，按决定②处理。
- 对外影响：public-api；需决定：是
- 待回答：决定②：是否把 buildScanPipelineStages 的 opts 改为必填？

#### C52（low）空 reply 的 degrade 分支既不打 [QualityGate] 日志，也不产生 PCV 质量门节点证据

- 发现：U46-F9
- 根因：gateEvaluators.ts:125-127 提前返回，跳过 buildPcvQualityGateEvidence 与 [QualityGate] 日志；PipelineStrategy 仍发 PROGRESS 与 recordGateFailure，但按维度追 PCV 链会断节点。
- 涉及文件：src/agent/evaluation/gateEvaluators.ts
- 修法：提前返回分支用 observeSafely 打 `[QualityGate] dim=... action=degrade reason="No analysis output" toolCalls=N`，区分空 reply 与 analyze 出错；确认 buildPcvQualityGateEvidence 能接受空 artifact 时补最小证据，否则只加日志。判定不变。
- 对外影响：internal；需决定：否

#### C53（low）scan analyze 的 retryPromptBuilder 与 insightPreset 同名构建器逐字重复

- 发现：U46-F10
- 根因：stageBuilders.ts:111-119 与 insightPreset.ts:90-98 逻辑相同，修一处另一处悄悄分叉。
- 涉及文件：src/agent/evaluation/stageBuilders.ts；src/agent/profiles/presets/insightPreset.ts；src/agent/prompts/insightGate.ts
- 修法：在 prompts/insightGate.ts 新增内部函数 buildAnalyzeRetryPrompt(retryCtx, prev)，两处改为调用；不从 ./prompts 公开导出。
- 对外影响：none；需决定：否

#### C54（low）注释与 JSDoc 漂移：insightGateEvaluator 的 JSDoc 被孤立、残缺 @returns、activeContext 来源描述错误、过时类型断言；EvidenceCollector 仍称 search 返回格式化字符串，兼容分支未登记消费方

- 发现：U46-F11, U47-F9
- 根因：代码演进后注释未同步；EvidenceCollector 的字符串与 batchResults 兼容分支没有登记消费方、原因与移除条件，文件头仍写 .js，build() JSDoc 缺 graphEvidence。
- 涉及文件：src/agent/evaluation/gateEvaluators.ts；src/agent/evaluation/qualityGates.ts；src/agent/evaluation/stageBuilders.ts；src/agent/evidence/EvidenceCollector.ts
- 修法：把 gateEvaluators.ts:42-52 挪到 insightGateEvaluator 定义前并补 @returns；删除或补全残缺 @returns；stageBuilders.ts:123-126 改为“SystemRunContextFactory 按维度创建 activeContext 并注入”；qualityGates.ts:361-364 直接读 depthReview.groundedSignalCount；EvidenceCollector L152-155 改为“旧轨迹/旧宿主字符串回执兼容解析”并登记消费方与移除条件，文件头改 .ts，build() 补 graphEvidence，删空段。兼容分支是否删除随决定③。
- 对外影响：none；需决定：否

#### C55（low）relations 管线、拒绝率门二次判定、readEvolutionGateArtifact 畸形输入均无测试

- 发现：U46-F12
- 根因：buildRelationsPipelineStages 只有 typeof 断言；producerRejectionGateEvaluator 只有单次判定；readEvolutionGateArtifact 只有正常与“未跑”间接覆盖。C04、C08 在测试全绿时存在。
- 涉及文件：test/contract-surface.test.ts；test/agent-surface-floor.test.ts；test/generate-evolution-handoff.test.ts
- 修法：只加测试：relations explore 工具集断言（期望以 C04 的决定为准）；PipelineStrategy + 拒绝率门首轮持久化、重试轮被拒的 outcome 断言（随 C08 决定）；readEvolutionGateArtifact 对缺字段、负数、NaN、数组产物、非对象 phaseResults 返回 null 的表驱动用例（可立即做）。
- 对外影响：none；需决定：否

#### C56（low）graph 宿主结果未经校验就调用数组方法，且结构摘要先于宿主 graphRefs 计算，一处畸形就丢掉全部引用并留下空条目

- 发现：U47-F7
- 根因：#extractGraphEvidence 先算 protocols.join/methods.slice/conformers.slice 再记录 hostGraphRefs；graph handler 只做包装不校验字段形状；TypeError 被外层 catch 吞掉。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts；test/evidence-collector-fidelity.test.ts
- 修法：先记录 hostGraphRefs 再算摘要（摘要失败只丢摘要）；protocols/methods/conformers/properties 用 Array.isArray 守卫并计入 C13 诊断；确认至少有一段摘要再创建条目；补“畸形 protocols + 合法 graphRefs”测试。
- 对外影响：internal；需决定：否

#### C57（low）多模式 search 的命中一律标成第一个模式；analystNote 没有任何消费方

- 发现：U47-F8
- 根因：L575/L617 用 patterns[0] 作为 searchNote，code.search 合并多模式命中不标来源；analystNote 只写不读。
- 涉及文件：src/agent/evidence/EvidenceCollector.ts
- 修法：短期：多模式时不写 analystNote 或写 search: "a|b"。删除 CodeSnippet.analystNote 字段属 domain 公开类型变化，随决定②。
- 对外影响：internal；需决定：否

#### C58（low）EvidenceCapture 无 mode 的批量 read 兼容分支没有生产来源，且会给未剥离的展示内容配上请求区间

- 发现：U47-F10
- 根因：code.ts 的 ReadSingleSuccess.mode 必填，clampReadResult 保留 mode，只有测试夹具走到该分支；若真有无 mode 且剥离失败的内容进来，会重现 run-13 的 EVIDENCE_STALE。
- 涉及文件：src/agent/evidence/EvidenceCapture.ts；test/EvidenceCapture.test.ts
- 修法：依赖决定③：删除无 mode 的 requestedRange 推断（统一降级 file-only）及只为它服务的 extractRequestedRange/firstFiniteInt，测试夹具改为带 mode:'range' 与 N| 前缀的真实形态；若保留则登记消费方与移除条件。
- 对外影响：internal；需决定：是
- 待回答：决定③：是否确认不再兼容返回无 mode 批量 read 的旧宿主/旧 handler？

## 修复包顺序

| 顺序 | 包 | 标题 | 问题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| 1 | P01 | 注释与文档漂移纠偏（无行为变化） | C54, C30 | none | 否 |
| 2 | P02 | 死 barrel 与内部重复清理 | C28, C53 | none | 否 |
| 3 | P03 | 严格原语：数组排序区域无关与证据投影规范化单源 | C21, C31 | internal | 否 |
| 4 | P04 | 严格封印层与分析循环内部校验收紧 | C24, C27, C32, C33, C29 | internal | 否 |
| 5 | P05 | 严格 Analyst epoch 公开输入收紧（前提事实口径与 narrowed 父假设） | C22, C23 | visible | 是 |
| 6 | P06 | 严格阶段 gate 异常分类诊断与适配层测试 | C19, C29 | internal | 否 |
| 7 | P07 | Analyst 提示只内联当前 population | C20 | visible | 是 |
| 8 | P08 | 严格链模型输出契约与审查回执注入（跨仓重设计） | C02 | cross-repo | 是 |
| 9 | P09 | 严格端口取消信号与 seal 无参兼容收敛（跨仓） | C25, C26 | cross-repo | 是 |
| 10 | P10 | 证据台账存储内部健壮性与日志 | C35, C36, C37, C38, C39 | internal | 否 |
| 11 | P11 | production capture 逐字节见证（跨仓） | C03 | cross-repo | 是 |
| 12 | P12 | EvidenceCapture 空读不落账与无 mode 兼容分支 | C14, C58 | visible | 是 |
| 13 | P13 | 共享严格展示剥离器（Collector 不再收录派生视图与残片） | C10 | visible | 是 |
| 14 | P14 | EvidenceCollector 诊断计数与宿主结果归一化 | C13, C56, C57 | internal | 否 |
| 15 | P15 | EvidenceCollector 片段名额、锚点区间覆盖与范围化负信号 | C11, C12 | visible | 是 |
| 16 | P16 | analysisArtifact 清理正则、派生接地与读盘诊断 | C06, C07, C43, C47 | visible | 是 |
| 17 | P17 | 质量门与阶段装配内部清理（不改签名） | C48, C52, C50, C51, C55 | internal | 否 |
| 18 | P18 | 提交拒绝率门累计尝试与候选模式单一判据 | C08, C09, C55 | visible | 是 |
| 19 | P19 | relations explore 阶段只读能力 | C04, C55 | visible | 是 |
| 20 | P20 | G2 整体拒绝编码与独立身份契约（跨仓决定） | C01, C05 | cross-repo | 是 |
| 21 | P21 | IndependentValueReviewer 裁决按 Core 顺序推导、轴配对校验与拒绝诊断 | C01, C15 | visible | 是 |
| 22 | P22 | Durable 语义评审取消原因归一 | C41 | internal | 否 |
| 23 | P23 | Durable bootstrap 不变量前移 | C42 | visible | 是 |
| 24 | P24 | 离线 judge 单行来源与诊断 | C17, C44 | internal | 否 |
| 25 | P25 | 离线校准覆盖率门与人工标签校验 | C16 | visible | 是 |
| 26 | P26 | 冻结 fixture runtime 拒绝真实 provider | C18 | internal | 否 |
| 27 | P27 | 依赖待决事项的兼容与公开面清理（挂起） | C40, C45, C46, C49, C50, C51 | public-api | 是 |
| 28 | P28 | lineage 创建的 epoch 重建性能（需剖析证据） | C34 | none | 是 |

### P01 注释与文档漂移纠偏（无行为变化）

- 问题：C54, C30
- 文件：src/agent/evaluation/gateEvaluators.ts；src/agent/evaluation/qualityGates.ts；src/agent/evaluation/stageBuilders.ts；src/agent/evidence/EvidenceCollector.ts；src/agent/production/strict/primitives.ts
- 改法：只改注释、JSDoc 与一处过时类型断言（qualityGates.ts:361-364 直接读 groundedSignalCount）；EvidenceCollector 兼容分支登记消费方/原因/移除条件；primitives.ts 注释如实写明 Core 已导出 hashCanonicalJson 与保留镜像的理由（C30 的代码迁移另行考虑，不在本包）。
- 测试：RED：无。运行 npx tsc -p tsconfig.json --noEmit 与 Biome lint，确认公开签名不变。
- 风险：极低；不要为让旧注释成立而补能力。
- 对外影响：none；需决定：否

### P02 死 barrel 与内部重复清理

- 问题：C28, C53
- 文件：src/agent/production/index.ts；src/agent/evaluation/stageBuilders.ts；src/agent/profiles/presets/insightPreset.ts；src/agent/prompts/insightGate.ts
- 改法：删除 production/index.ts；把 analyze retryPromptBuilder 抽为 insightGate.ts 内部函数，两处调用，不加入 ./prompts 公开导出。
- 测试：RED：先写一条断言 scan 与 insight 两条管线 analyze 重试提示一致的测试（当前因两份拷贝相同而通过，作为防分叉守护）。删除 barrel 后跑 tsc、lint:layer-contract 与公开面签名检查（451 个绑定不变）。
- 风险：低；注意 prev 参数类型标注差异。
- 对外影响：none；需决定：否

### P03 严格原语：数组排序区域无关与证据投影规范化单源

- 问题：C21, C31
- 文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；src/agent/production/strict/lineage.ts；src/agent/evaluation/IndependentValueReviewer.ts；test/strict-canonical-locale.test.ts；test/strict-production-rework.test.ts
- 改法：先把证据投影的规范化与哈希抽为 strict 层内部函数（错误码前缀参数化，保持现有错误码），createFrozenEvidenceProjection 与 assertEvidenceProjectionIntegrity 共用；再把六处数组比较器统一为 localeCompare(x, 'en')。evaluation → strict 是 agent 层内依赖，核对 layer-contract。lineage 是否拒绝空 entries 暂保持现状。
- 测试：RED：(1) 交叉测试 createFrozenEvidenceProjection 产物必须通过 createStrictProducerLineageReceiptV1；(2) 在默认区域为 da 的子进程或 Intl 模拟下，validateStrictAnalystEpochV1 的 epochHash 与 projectionHash 等于 en 下的值（当前对含 aa/å 类 ID 的夹具会失败）；(3) 扫描测试：strict/ 与 evaluation/ 中参与规范哈希的 localeCompare 必须带 locale 参数。现有 strict-canonical-locale 测试需扩展登记。
- 风险：中低；en/zh 环境下哈希逐字节不变，必须两处同提交，否则 projectionHash 两侧失配。
- 对外影响：internal；需决定：否

### P04 严格封印层与分析循环内部校验收紧

- 问题：C24, C27, C32, C33, C29
- 文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；src/agent/production/strict/lineage.ts；src/agent/production/strict/analysisLoop.ts；test/strict-production-rework.test.ts；test/strict-iterative-analysis.test.ts
- 改法：analyst/expressions 入口形状守卫与 hypothesisDispositions 投影（C24）；analysisLoop 5 个可空 hash 字段统一校验（C27）；修复节点 nodeId 复算、stage 枚举、rootIds 与父集合结构检查（C32）；expressionId 专用重复码与首尾空白拒绝（C33）。同时补齐 C29 中封印层与 analysisLoop 的 fail-closed 用例。
- 测试：RED：缺 inductionInputs/counterqueryApplicability 时期望 STRICT_ANALYST_INPUT_SHAPE_INVALID（当前抛 TypeError）；处置行带 notes 字段时 epochHash 与不带时相同；finalExpandedScheduleHash=undefined 期望 STRICT_CONTEXT_*_INVALID；伪造 nodeId/rootIds 后重算哈希期望失败；重复/带空白 expressionId 期望专用码。另按 C29 清单为每个现有错误码补精确断言（这些多为 GREEN 守护）。
- 风险：低；合法输入哈希不变。需确认没有已持久化的带额外字段的 epoch；当前宿主均传 null 或 Core hash。
- 对外影响：internal；需决定：否

### P05 严格 Analyst epoch 公开输入收紧（前提事实口径与 narrowed 父假设）

- 问题：C22, C23
- 文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/lineage.ts；test/strict-production-rework.test.ts
- 改法：C22 采用方案 (a)：前提事实必须属于 population 事实，并修正 analyst.ts:411-413 注释；C23 对 causalParentHypothesisId 做文本、非自引用、本 epoch 存在且非 refuted 的校验，并定义 survived 携带父 ID 的处理。
- 测试：RED：knownFactIds 含非 population 事实且被用作前提时，validate 期望在首次校验即失败（当前首次通过、重建时报 FACT_INVENTED）；narrowed 父 ID 为空白/自引用/不存在/已 refuted 时期望新错误码。
- 风险：中；收窄公开函数接受范围，宿主当前 knownFactIds 与 population 相同，预计不受影响，需宿主回归。
- 对外影响：visible；需决定：是
- 待回答：C22 选 (a) 收窄输入还是 (b) 把权威集合写入 epoch 公开类型？narrowed 父假设是否只允许本 epoch 内？survived 携带父 ID 时拒绝还是忽略？

### P06 严格阶段 gate 异常分类诊断与适配层测试

- 问题：C19, C29
- 文件：src/agent/production/StrictProductionStages.ts；test/strict-iterative-analysis.test.ts；test/strict-production-chain.test.ts
- 改法：两个 catch 用 observeSafely 包裹 Logger.warn 记录 gate、错误名、消息、堆栈、是否取消与 classification，并把 classification 写入返回 artifact 或 reason 前缀；不改变 reject 行为。补 C29 中 Stages 侧用例（端口形状非法、入口上限、seal 后 retry）。
- 测试：RED：端口抛 TypeError 时期望返回结果带 classification=infrastructure 且观察器收到 warn（当前无）；端口抛 STRICT_* 时为 semantic-reject。
- 风险：低；只增加诊断。是否让 infrastructure 异常改走 status==='error' 留作开放问题。
- 对外影响：internal；需决定：否

### P07 Analyst 提示只内联当前 population

- 问题：C20
- 文件：src/agent/production/StrictProductionPrompts.ts；test/strict-iterative-analysis.test.ts
- 改法：以 populations 末项为当前份全量内联，历史份只列 hash/revision/parent 并标 superseded；措辞改为针对当前 population。快照结构与哈希不变。
- 测试：RED：构造 3 个 epoch 的快照，断言提示中同一 observationId 只出现一次且带 Current 标记，历史份只出现 populationHash。
- 风险：低；模型可见行为变化，fixture provider 按关键字回复需确认不受影响。
- 对外影响：visible；需决定：是
- 待回答：是否接受提示词变化？以数组末项识别当前份是否足够，还是要在快照上新增 currentPopulationHash（类型与 snapshotHash 变化）？

### P08 严格链模型输出契约与审查回执注入（跨仓重设计）

- 问题：C02
- 文件：src/agent/production/StrictProductionPrompts.ts；src/agent/production/StrictProductionStages.ts；src/agent/production/strict/analyst.ts；src/agent/production/strict/expressions.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictAnalysisRuntime.ts（跨仓）；../Alembic/lib/recipe-pipeline/generate/strict/StrictPrivateCorpusRuntime.ts（跨仓）
- 改法：第一步（决定前可做的最小动作）：修正提示与类型注释，如实写明审查由宿主注入。第二步（决定后）：定义 Analyst envelope 与 Producer 输出的单一 schema 常量，由提示渲染、宿主解析器消费；输入拆为“模型处置提案”与“宿主封印审查”；扩展端口暴露只读 knownFactFamilies/knownSubjectRefs；Producer 零处置允许以待审查形态通过 G2；决定 authoredFingerprintHash 是否排除审查。
- 测试：RED：提示词必须包含宿主解析器要求的全部输出键（epoch.clusterInputs…、expansions[].factFamilyId…、expressionSets[].hypothesisId…）的契约测试；以“只输出提案、不含审查”的模型回复经宿主注入审查后能通过 G1/G2 的跨仓集成测试。需同步调整宿主集成测试中预先伪造审查的夹具。
- 风险：高；改变公开输入类型与宿主调用链，影响已持久化 setHash/fingerprint。
- 对外影响：cross-repo；需决定：是
- 待回答：严格链是否保留 strictProduction 外部输入？审查回执是否改由宿主经独立会话注入？schema 与严格契约归 Agent 还是 Core（决定④⑤）？是否接受公开输入类型变化与已持久化哈希的迁移？

### P09 严格端口取消信号与 seal 无参兼容收敛（跨仓）

- 问题：C25, C26
- 文件：src/agent/production/StrictProductionStages.ts；src/agent/production/strict/analysisLoop.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictAnalysisRuntime.ts（跨仓）
- 改法：Agent 侧：无参 seal 分支加诊断日志（可先做）；端口方法增加可选 options.signal 并由 Stages 透传。宿主侧：enroll/改写 state 前检查 signal，finalize 改用 previewExpandedSchedule 并把 seal 留给 Agent 的 seal(expectedHash)，之后删除无参签名。
- 测试：RED：端口实现记录收到的第二参数，断言 Stages 传入的 signal 与 strategyContext.abortSignal 同一；无参 seal 时观察器收到兼容路径诊断。
- 风险：中；公开类型增量（不改运行时绑定数），删除无参签名依赖宿主先改。
- 对外影响：cross-repo；需决定：是
- 待回答：是否在 StrictProductionRuntimePortV1 上增加可选 signal？是否按决定③安排宿主改用预览日程后删除 seal() 无参兼容？

### P10 证据台账存储内部健壮性与日志

- 问题：C35, C36, C37, C38, C39
- 文件：src/agent/evidence/EvidenceLedgerStore.ts；src/agent/evidence/loopLedger.ts；src/agent/runtime/AgentRuntime.ts；test/EvidenceLedgerStore.test.ts；test/AgentRuntime.test.ts
- 改法：#writeLine 补尾部换行并打 warn（C35）；删除旧哈希兼容分支（C36）；seed 目录排序（C37）；合成维度 id 改用 Core SYNTHESIS_DIM_IDS（C38）；variant active 日志迁移到 projection 之后并仅在含 knowledge 时输出（C39）。
- 测试：RED：人工追加半行后 append 再新实例重开，期望 E-2 可读（当前 null）；多个兄弟台账 seed 后 callId 前缀按维度名升序；含 knowledge 工具的配置下才出现 variant active 日志。同步调整 EvidenceLedgerStore.test.ts 的 legacy hash 用例与 AgentRuntime.test.ts:266 观察器用例。
- 风险：低；全部内部行为。注意 U48-F3（seed 目标写失败）未核实，不在本包。
- 对外影响：internal；需决定：否

### P11 production capture 逐字节见证（跨仓）

- 问题：C03
- 文件：src/agent/evidence/ProductionEvidenceLedgerAuthority.ts；src/agent/evidence/EvidenceLedgerStore.ts；test/production-evidence-ledger-authority.test.ts；../Alembic/lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts（跨仓）
- 改法：保持现有脱敏 capture 不变；按决定选 (a) 写盘前拒绝内容变换并记录诊断，或 (b) 新增不脱敏不截断的逐字节见证 facet 并把上限与脱敏版本纳入 storeConfigHash。宿主先预检全部文件再写，并处理已存在但不匹配的台账。
- 测试：RED：9000 字符源文件与含 apiKey 字面量源文件 capture 后，期望 (a) 写盘前抛 CONTENT_TRANSFORMED 且台账无新条目，或 (b) 见证 facet 返回逐字节内容；现有“capture 后 content 不含 must-redact”测试保持。
- 风险：高；涉及公开 capture 行为与敏感内容落盘取舍，需宿主同步。
- 对外影响：cross-repo；需决定：是
- 待回答：逐字节见证归 Agent 还是 Core（决定⑤）？选 (a) 还是 (b)？含敏感模式的源文件进入逐字节见证是否可接受？

### P12 EvidenceCapture 空读不落账与无 mode 兼容分支

- 问题：C14, C58
- 文件：src/agent/evidence/EvidenceCapture.ts；test/EvidenceCapture.test.ts
- 改法：单 path 与批量空内容 return [] 并打 debug 诊断，通用兜底对字符串 structuredContent 用原串、为空不落账（C14）。按决定③删除无 mode 的 range 推断与 extractRequestedRange/firstFiniteInt，夹具改为真实形态（C58）。
- 测试：RED：越界 range 读（单 path 与批量）期望不产生条目、不追加 [evidence] 标注、stats 不变（当前落账 E-1）。C58 需把 EvidenceCapture.test.ts:48 的“range 取请求区间”用例改为带 mode 与 N| 前缀。
- 风险：低；越界读取不再出现 [evidence] 标注属于模型可见变化。
- 对外影响：visible；需决定：是
- 待回答：是否接受越界读取不再出现 [evidence] 标注？决定③是否确认删除无 mode 兼容分支？

### P13 共享严格展示剥离器（Collector 不再收录派生视图与残片）

- 问题：C10
- 文件：src/agent/evidence/EvidenceCollector.ts；src/agent/evidence/EvidenceCapture.ts；test/evidence-collector-fidelity.test.ts；test/EvidenceCapture.test.ts
- 改法：抽 parseNumberedReadDisplay 共享纯函数（规则同 stripReadDisplayDecorations，并丢弃 clamp 截断后的末行）；Collector 字符串分支与 sanitizeReadSnippet 改用，返回 null 不入片段并在 explorationLog 注明；#isEffective 同口径；Capture 可复用并保留降级语义。
- 测试：RED：真实 ToolRouterAdapter + DeltaCache 单 path 重读，期望 evidenceMap 不含 [unchanged since last read] 片段（当前含）；clamp 切点落在 N| 前缀中间时期望片段不以行号残片结尾、endLine 正确。现有 B4 批量 unchanged 用例保持。
- 风险：中低；需确认没有合法调用方依赖“无前缀纯源码入库”。
- 对外影响：visible；需决定：是
- 待回答：是否接受 Producer 提示不再出现占位/残片片段、重读不再计为有效探索？

### P14 EvidenceCollector 诊断计数与宿主结果归一化

- 问题：C13, C56, C57
- 文件：src/agent/evidence/EvidenceCollector.ts；src/agent/evaluation/analysisArtifact.ts；test/evidence-collector-fidelity.test.ts
- 改法：私有诊断计数与 diagnostics() 方法，由 analysisArtifact 并入 anchor grounding 日志（C13）；graph 先记宿主 graphRefs、数组守卫、确认有摘要再建条目（C56）；多模式 search 不写或合并 analystNote（C57）。
- 测试：RED：畸形 protocols:'P' + 合法 graphRefs 期望 graphEvidence 保留宿主引用（当前为空）；名额满时 diagnostics().droppedByFileCap>0；异常时 resultSummary 含错误消息。
- 风险：低；不改 build() 返回形状与公开类型。
- 对外影响：internal；需决定：否

### P15 EvidenceCollector 片段名额、锚点区间覆盖与范围化负信号

- 问题：C11, C12
- 文件：src/agent/evidence/EvidenceCollector.ts；test/evidence-collector-fidelity.test.ts
- 改法：search 去重改用覆盖判定，名额满时连续片段可替换被覆盖的 search 单行，锚点按完整区间判定并只补缺失尾段（C11）；glob 限定零命中按决定跳过或在文案中标注范围并纳入去重键（C12）。依赖 P14 的诊断计数记录丢弃。
- 测试：RED：search 命中 3/9/20 行后全文读与锚点 :40，期望 evidenceMap 含连续片段与锚点片段（当前只剩 3 个单行）；已有 1-12 片段加 10-25 锚点期望补到 25；glob:'*.swift' 零命中期望不产生全项目口径负信号。
- 风险：中；Producer 提示片段组成变化，字符预算回收需仔细核对。
- 对外影响：visible；需决定：是
- 待回答：glob 零命中是跳过还是标注范围？是否需要 NegativeSignal.scope 公开字段（决定②）？是否接受片段组成变化？

### P16 analysisArtifact 清理正则、派生接地与读盘诊断

- 问题：C06, C07, C43, C47
- 文件：src/agent/evaluation/analysisArtifact.ts；src/agent/evaluation/qualityGates.ts；test/analysis-quality-gates.test.ts；test/evidence-recording-phase-chain.test.ts
- 改法：修多行块正则终止条件（C06）；派生 findings 改用派生前接地集合、无接地不派生并打诊断，buildQualityScores 对纯派生 findings 用 40 分上限（C07）；读盘端口分类计数并入日志（C43）；补 C47 测试。依赖 P14（anchor grounding 日志合并点）。
- 测试：RED：NudgeGenerator 反思块回显后期望整块被删（当前剩后续行）；结尾 ## 执行计划 期望被删；零读取 markdown 小节提及 3 个未读文件期望 derivedFindingCount=0 且 evidenceScore 不升（当前 90）。需同步检查 evidence-recording-phase-chain 中 count=0 用例与 analysis-quality-gates 评分快照。
- 风险：中；legacy 质量门打分下降，部分维度可能由 pass 变为 retry/degrade。
- 对外影响：visible；需决定：是
- 待回答：是否接受 legacy 质量门分数下降与 analysisText 内容变化？派生 findings 是否完全不计 evidenceScore？

### P17 质量门与阶段装配内部清理（不改签名）

- 问题：C48, C52, C50, C51, C55
- 文件：src/agent/evaluation/qualityGates.ts；src/agent/evaluation/gateEvaluators.ts；src/agent/evaluation/stageBuilders.ts；test/generate-evolution-handoff.test.ts；test/agent-surface-floor.test.ts
- 改法：findings 阈值改用 Core floor 并保持路由键常量，V1 400 字加注释（C48）；空 reply degrade 打 [QualityGate] 日志（C52）；删除 stageBuilders 恒真 isToolDriven 分支并给 _strategyContext 改名（C50 内部部分）；buildScanPipelineStages 入口校验 task 与 producePrompt（C51 不改签名部分）；readEvolutionGateArtifact 畸形输入表驱动测试（C55 可立即做的部分）。
- 测试：RED：buildScanPipelineStages({}) 期望抛带字段名 Error（当前产出残缺管线）；空 reply 时观察器收到 [QualityGate] 行；readEvolutionGateArtifact 对数组/负数/NaN 产物返回 null（若当前不返回 null 即为 RED）。
- 风险：低；数值阈值不变。入口校验对公开函数是行为收紧，唯一内部调用方传全参。
- 对外影响：internal；需决定：否

### P18 提交拒绝率门累计尝试与候选模式单一判据

- 问题：C08, C09, C55
- 文件：src/agent/evaluation/gateEvaluators.ts；src/agent/strategies/PipelineStrategy.ts；test/agent-surface-floor.test.ts；test/analysis-quality-gates.test.ts
- 改法：PipelineStrategy 在 rejection_gate retry 前保存首轮 produce 提交回执到内部键，门在重试轮按合计 persisted 判断（C08）；insightGateEvaluator 派生单一 isCandidateOutput 同时传给基础门与深度门（C09）；补 C55 对应场景测试。
- 测试：RED：首轮持久化 2 个、拒绝 3 个，重试轮再拒 2 个，期望 outcome 不为 abandoned（当前 abandoned）；以真实 createSystemContext 形状（outputType=candidate、无 needsCandidates）且深度分节全挂未读文件，期望深度门触发（当前放行）。
- 风险：中；宿主可见的 abandonment 统计与 scan 重试次数变化；PipelineStrategy 属其他层，需协调。
- 对外影响：visible；需决定：是
- 待回答：重试轮仍被拒但已有落库候选时期望 pass（附统计）还是新的质量告警状态？scan 是否应执行深度接地门？

### P19 relations explore 阶段只读能力

- 问题：C04, C55
- 文件：src/agent/evaluation/stageBuilders.ts；src/agent/profiles/definitions/relation.profile.ts；test/（新增 relations 管线用例）
- 改法：默认 exploreCaps 改为只读能力集（scan_analyze 或新增 relation_exploration），同步 relation.profile 的 skills；确认宿主 knowledge.search/detail 已接 searchEngine。
- 测试：RED：经 AgentStageFactoryRegistry 解析 relationsPipeline 的 explore 阶段，断言 allowedTools 含 knowledge.search、不含 knowledge.submit（当前相反）。
- 风险：中；宿主关系发现行为变化（能检索真实 id、不再能写候选）；若宿主未接 searchEngine 会返回 Search engine not available。
- 对外影响：visible；需决定：是
- 待回答：复用 scan_analyze 还是新增 relation_exploration？宿主是否已接线 knowledge.search/detail？

### P20 G2 整体拒绝编码与独立身份契约（跨仓决定）

- 问题：C01, C05
- 文件：src/agent/evaluation/IndependentValueReviewer.ts；../Alembic/lib/recipe-pipeline/generate/strict/StrictPrivateCorpusRuntime.ts（跨仓）
- 改法：先做决定并落地契约：整体拒绝空轴由宿主跳过 G2（方案 A）或 Agent 产出六轴 fail/0（方案 B）；独立性身份比较口径。Agent 过渡期可先加 reviewer-independence-uncomparable 诊断（不改 verdict）。宿主同时停止硬编码 duplicate:'no-match'、不按 review.verdict 推 permittedRepairFields。
- 测试：RED（契约测试）：经 @alembic/core 包子路径调用 createStrictG2ReceiptV1，按宿主映射喂入 Agent 的 7 种整体拒绝结果，期望不抛 STRICT_G2_AXIS_SET_INVALID（方案 A 下在宿主侧测试“坏输出只拒绝单候选”）；producerIdentity=producer/sha256:… 时期望出现不可比诊断。
- 风险：高；跨仓、公开类型（producerIdentity）可能变化。
- 对外影响：cross-repo；需决定：是
- 待回答：整体拒绝空轴选 A 还是 B？独立性以何种身份为准，是否改 producerIdentity 公开类型（决定②⑤）？G2 verdict 推导是否收敛为 Core 单一纯函数？

### P21 IndependentValueReviewer 裁决按 Core 顺序推导、轴配对校验与拒绝诊断

- 问题：C01, C15
- 文件：src/agent/evaluation/IndependentValueReviewer.ts；test/strict-production-chain.test.ts
- 改法：parseReview 强制 pass↔2/narrow↔1/fail↔0，提示写明配对；verdict 按 Core 顺序重写，merge/duplicate 归 reject 并加中文注释；L332 改 catch (err: unknown)；用 Core Logger 记录拒绝分类、raw 哈希与长度、失败轴与越界引用（不进入 decision）。必须与 P20 的空轴方案同批发布。
- 测试：RED：表驱动 axes×novelty×duplicate 组合——narrow+not-novel、narrow+duplicate、全 pass+merge 期望 reject（当前 narrow）；{pass,1} 期望 review-output-invalid（当前 narrow）；七种提前拒绝 reasonCode 各一条；契约测试按宿主映射喂 Core createStrictG2ReceiptV1 不抛错且 verdict 一致。
- 风险：中；宿主可见 verdict 变化（原中止运行的情况变为单候选拒绝），公开类型不变。
- 对外影响：visible；需决定：是
- 待回答：是否接受 merge 一律按 reject 处理？是否接受 P21 必须等待 P20 方案落地后同批发布？

### P22 Durable 语义评审取消原因归一

- 问题：C41
- 文件：src/agent/evaluation/DurableSemanticReviewRuntime.ts；test/durable-semantic-review-runtime.test.ts
- 改法：createCancellation 中把非 Error reason 包装为 new Error(..., { cause }) 后再 abort，删除不可达兜底。
- 测试：RED：父 signal 以字符串 abort，期望 Core gateway 回调中捕获的值 instanceof Error，最终 CANCELLED 的 cause 链为 Error。
- 风险：极低；对外错误码不变。
- 对外影响：internal；需决定：否

### P23 Durable bootstrap 不变量前移

- 问题：C42
- 文件：src/agent/evaluation/DurableSemanticReviewRuntime.ts；test/durable-semantic-review-runtime.test.ts
- 改法：isValidReviewerBootstrap 增加回执存在与 provider 一致性检查，execute 只保留请求回执比较。
- 测试：RED：provider 与 modelLoadReceipt 不一致时期望 create 阶段以 BOOTSTRAP_INVALID 失败（当前创建成功、execute 报 REVIEWER_LOAD_MISMATCH）；调整 L847 附近现有 mismatch 用例。
- 风险：低；当前宿主不受影响。
- 对外影响：visible；需决定：是
- 待回答：是否接受配置错误的失败时机与错误码从 execute 提前到 create？

### P24 离线 judge 单行来源与诊断

- 问题：C17, C44
- 文件：src/agent/evaluation/MiningJudge.ts；scripts/lib/mining-eval-runtime.mjs；scripts/eval-mining.mjs；scripts/eval-judge-calibration.mjs；test/mining-eval-harness.test.ts
- 改法：来源正则接受 file:N 并先过滤后截断；同步脚本正则；新增可选 onSkip/onDiagnostic 回调与 parse 失败原因。
- 测试：RED：sources=['package.json:3'] 期望切出 start=end=3 的片段（当前空）；格式非法来源触发 onSkip(FORMAT)。
- 风险：低；只影响离线评估；MiningJudge 源码哈希若进入冻结回执需确认更新流程。
- 对外影响：internal；需决定：否

### P25 离线校准覆盖率门与人工标签校验

- 问题：C16
- 文件：src/agent/evaluation/MiningJudge.ts；scripts/eval-judge-calibration.mjs；test/mining-eval-harness.test.ts
- 改法：校验 humanDecision 枚举；返回 invalid 计数、coverage、negativeCoverage，options 增加 minCoverage/minNegativeCoverage 纳入 promotionEligible；脚本打印新不合格原因。
- 测试：RED：25 uphold + 5 reject + 40 个无效负例，期望 promotionEligible=false（当前 true）；含 'upheld' 标签期望抛 JUDGE_CALIBRATION_HUMAN_DECISION_INVALID 或判不可晋级。
- 风险：低；离线校准结论可能变严，返回对象新增字段（经 IVR 再导出进入公开 evaluation facade）。
- 对外影响：visible；需决定：是
- 待回答：覆盖率默认门限取多少？非法标签抛错还是计入 invalidLabels？invalidCitation 负例是否按失败计入？

### P26 冻结 fixture runtime 拒绝真实 provider

- 问题：C18
- 文件：src/agent/evaluation/StrictProductionFixtureEvaluation.ts；scripts/eval-mining.mjs；test/mining-eval-harness.test.ts
- 改法：入口断言冻结 provider；eval-mining.mjs 对含 expectedDisposition 的 case 校验 provider；JSON.parse 包裹为带码错误。
- 测试：RED：以非冻结 mock provider 创建 runtime 期望抛 STRICT_FIXTURE_PROVIDER_NOT_FROZEN；冻结 runtime 收到非 JSON 回复期望 STRICT_FIXTURE_ANALYST_REPLY_INVALID。
- 风险：低；只影响离线入口。
- 对外影响：internal；需决定：否

### P27 依赖待决事项的兼容与公开面清理（挂起）

- 问题：C40, C45, C46, C49, C50, C51
- 文件：src/agent/evaluation/IndependentValueReviewer.ts；src/agent/evaluation/analysisArtifact.ts；src/agent/evaluation/MiningJudge.ts；src/agent/evaluation/StrictProductionFixtureEvaluation.ts；src/agent/evaluation/gateEvaluators.ts；src/agent/evaluation/stageBuilders.ts；config/agent-public-api-signatures.json
- 改法：按各决定执行：contentHash 格式（注释或放宽，public-api）；strictColdStart 分支删除或改抛错（④）；规范哈希副本收敛（⑥）；decayedRecipes 别名删除（③）；submitToolNames 选项与 buildScanPipelineStages 必填参数（②）。决定前不动。
- 测试：按决定后具体改动编写；涉及公开签名的改动需更新 config/agent-public-api-signatures.json 并跑 contract-surface 测试。
- 风险：中；公开面与宿主兼容变化。
- 对外影响：public-api；需决定：是
- 待回答：决定②③④⑥分别如何落地？contentHash 是放宽输入还是只加注释？

### P28 lineage 创建的 epoch 重建性能（需剖析证据）

- 问题：C34
- 文件：src/agent/production/strict/analyst.ts；src/agent/production/strict/lineage.ts
- 改法：仅在有剖析证据时：对深冻结且已校验的 epoch 引用用模块级 WeakSet 跳过重建，并注释前提。
- 测试：RED：先写性能基准（数千 observation × 数十假设）确认热点；功能测试：篡改副本（新对象）仍失败。
- 风险：中；可能削弱 fail-closed，与 U49-F8 驳回理由冲突。
- 对外影响：none；需决定：是
- 待回答：是否有真实规模剖析数据？无证据前是否同意不做？

## 未定与未核实发现

- U44-F7（unverified，medium，DurableSemanticReviewRuntime.ts:333）：OUTPUT_INVALID 把截断、内容过滤、空文本三种原因合并且不带 finishReason，非超时/取消失败无诊断事件。未经对抗核实；还缺：确认 finishReason 在该分支是否可得、diagnostics 可选注入下 recordAiError/recordGateFailure 是否可调用，以及宿主不传 diagnostics 时实际可观测面有多大。
- U48-F3（unverified，medium，EvidenceLedgerStore.ts:499）：seed 把目标（合成维度）台账写失败当成“跳过来源”吞掉，与 loopLedger“持久化失败必须终止初始化”矛盾，且部分 seed 后不再补齐。未经核实；还缺：构造目标 JSONL 不可写的探针，确认 seedLedgerFromJobSiblings 的 catch 是否包住目标 append、openLoopEvidence 是否仍返回 store，以及“entries>0 后不再 seed”的触发条件与宿主 tier 调度的关系。

已驳回（不纳入问题）：U44-F5（取消应在宿主闭包与循环处理，本文件无需扩展公开面）、U45-F10（identity 丢弃是已注释的兼容设计）、U48-F4（不同 session 重开 fail closed 是有意设计，生产不可达）、U49-F5（population 载荷有意不透明）、U49-F8（重复哈希开销可忽略，WeakSet 跳过会削弱 fail-closed）、U50-F06（执行前准入由空工具契约与 allowlistGate 保证）。

## 待决问题

1. 决定⑤（严格契约库归属）：G2 verdict 推导、严格 Analyst/Producer 输出 schema、逐字节证据见证存储，分别归 Agent 还是 Core？这决定 C01、C02、C03 的修法方向。
2. C01/P20：整体拒绝时 axes 为空，选方案 A（宿主跳过 G2 直接终结为 g2-rejected）还是方案 B（Agent 产出六轴 fail/0 行）？merge 是否统一按 reject？
3. C02/P08：严格链是否保留 strictProduction 外部输入？若保留，是否同意改为“模型只出提案、宿主经独立语义审查会话注入 KnowledgeDispositionReview 后再封印”，并接受公开输入类型与已持久化 setHash/fingerprint 的变化？
4. C03/P11：逐字节见证选“写盘前拒绝内容变换”还是“新增不脱敏不截断的见证 facet”？含 API key 形态的源文件进入逐字节见证是否可接受？
5. C05：G2 独立性身份以什么为准（结构化 provider/model、modelHash、还是与 Durable runtime 一致的 evaluatorRunId 回执）？是否修改 producerIdentity 公开类型？
6. C04/P19：relations explore 复用 scan_analyze 还是新增只读能力 relation_exploration？宿主是否已为 knowledge.search/detail 接好 searchEngine？
7. C08/P18：首轮已有落库候选、重试轮仍被拒时，期望 outcome 为 pass（附统计）还是新的质量告警状态？C09：scan 管线是否应执行深度接地门？
8. C06/C07/P16：是否接受 legacy 质量门打分下降与 analysisText 变化带来的宿主可见结果变化？
9. C10/C11/C12/C14：EvidenceCollector 与 EvidenceCapture 的模型可见变化（Producer 片段组成、负信号、[evidence] 标注）是否一并接受？NegativeSignal 是否需要公开 scope 字段（决定②）？
10. C22/C23/P05：是否接受收窄 validateStrictAnalystEpochV1 的公开输入范围（前提事实来自 population、narrowed 父假设限本 epoch）？
11. C19：严格 gate 的基础设施异常在加诊断之后，是否进一步改为重新抛出（run 失败而非语义拒绝）？这会改变宿主错误处理路径。
12. C25/C26/P09：是否在 StrictProductionRuntimePortV1 上增加可选 signal，并按决定③安排宿主改用预览日程、删除 seal() 无参兼容？
13. C31：strict lineage 是否也应拒绝空证据投影（与评审侧口径一致）？
14. 决定②③④⑥的挂起清理（P27）：submitToolNames 选项、buildScanPipelineStages 必填参数、decayedRecipes 别名、strictColdStart 分支、无 mode 兼容分支、规范哈希副本收敛，分别何时处理？
15. C34/P28：是否有真实规模剖析数据支持 lineage 重建优化？无数据前是否同意不做？
16. U44-F7 与 U48-F3 两条 unverified 发现是否需要补一轮对抗核实后再纳入修复计划？
