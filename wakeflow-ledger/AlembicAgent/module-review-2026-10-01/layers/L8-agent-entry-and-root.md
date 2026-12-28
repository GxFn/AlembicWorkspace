# L8 Agent 入口与包根层审阅汇总（2026-10-02）

> 只读审阅汇总；结论以当前工作区代码为准。输入：units/U51–U55.json 与 verify/ 投票记录。

## 概要

L8 覆盖 Agent 入口与包根，共 41 个文件，分属 7 个模块：公开 facade 与聚合出口、profile 声明、preset 运行时默认块、profile 注册/编译/阶段工厂、服务入口与运行装配、任务级 run helper、旧 DAG 任务流。分层方向正确（agent 只依赖 ai/tools/shared 与 @alembic/core 子路径），facade 纯再导出且 tsc 通过。本层的问题主要不是主路径算错，而是“声明了却没生效”：(1) 取消/期限信号进不去 run helper 与任务上下文，宿主取消模块挖掘 job 后 fan-out 仍继续调用 LLM 并持久化（唯一 high，需跨仓接线）；(2) profile 注册与编译链对未注册 id、未知 policy 声明、RegExp 等非 JSON 值、缺 concurrency 的 fanout、拼错的 scan task 都静默降级，错误要到运行时才暴露，或者根本不暴露；(3) 预算有三层来源互相遮蔽，evolution-audit 按规模算出的预算进不了 evolve 阶段，relation-discovery 的整次期限小于两阶段窗口之和，宿主传的模块挖掘 budget 不生效；(4) 快速重试提示、严格 Plan 修复链、关系/翻译/扫描的回退路径有提示错误或缺诊断；(5) abortPolicy、strategy 副本、memory、persona.system、responseShape、serviceKind 等声明字段无读取者，tasks 子路径 5 个任务中有 4 个调用不存在的工具。按根因合并为 21 个已确认问题（1 high、9 medium、11 low），组织成 17 个修复包。其中 9 个不依赖用户决定、可以直接做，另外 8 个涉及公开面、宿主可见行为、跨仓或待决事项②③⑤。

- 已确认问题：21 条（high 1 / medium 9 / low 11），合并自 51 条 confirmed 发现。
- 修复包：17 个，其中可直接实施 7 个，需决定 10 个。
- 被驳回、不纳入的：U51-F4（strictProduction 畸形端口降级在类型层面不可达）、U55-F3（裸 catch 的分支在生产中不可达）、U55-F9（核心语义已有测试）。
- 未定或状态冲突：U54-F1、U53-F2、U53-F8（见“未定发现”）。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 公开 facade 与聚合出口 | src/index.ts<br>src/evaluation.ts<br>src/production.ts<br>src/runs.ts<br>src/agent/index.ts<br>src/agent/domain/index.ts<br>src/agent/profiles/index.ts<br>src/agent/service/index.ts<br>src/agent/tasks/index.ts<br>src/agent/runs/index.ts | 包根 @alembic/agent 与 agent 相关公开子路径的投影层：纯再导出，不含实现。src/agent/runs/index.ts 是内部聚合（不是包子路径），供 service/index.ts 挑选公开。 | 根：export * 汇合 agent/context、agent、agent/memory、ai、tools 五层，另导出 alembicAgentPackage；./evaluation 与 ./production 都导出 DurableSemanticReview 那 11 个绑定，./production 另有证据台账权威和严格生产 creator/validator；./runs 只导出 runStrictPlanAgent 及其类型；./agent；./domain（EvidenceCollector、EpisodicConsolidator）；./profiles（7 个绑定）；./service（协调器、编译三件套、9 个 run helper/投影、契约类型、AgentService、AgentRuntimeBuilder、SystemRunContextFactory）；./tasks（5 个任务函数和 7 个类型）。 | 宿主 ../Alembic/lib：injection/modules/AgentModule.ts、ServiceMap.ts、http/routes/ai.ts、recipes.ts、extract.ts、recipe-pipeline/**（含 strict/*）、cli/AiScanService.ts、service/module/ModuleService.ts、service/semantic-review/*；../Alembic/bin/cli.ts；test/contract-surface、entrypoint-effects、public-strict-consumer fixture。 | 各层 barrel；agent/evaluation、agent/production、agent/runs、agent/service、agent/profiles、agent/tasks 的实现文件。 | minor-issues |
| M2 Profile 声明（definitions） | src/agent/profiles/definitions/index.ts<br>src/agent/profiles/definitions/evolution.profile.ts<br>src/agent/profiles/definitions/generate.profile.ts<br>src/agent/profiles/definitions/plan.profile.ts<br>src/agent/profiles/definitions/relation.profile.ts<br>src/agent/profiles/definitions/scan.profile.ts<br>src/agent/profiles/definitions/signal.profile.ts<br>src/agent/profiles/definitions/translation.profile.ts<br>src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts | 11 条可 JSON 序列化的内置 profile 声明（scan×2、relation、evolution、plan、translation、signal、generate×2、module-mining×2），以 BUILTIN_PROFILES 公开。只声明，不执行。 | BUILTIN_PROFILES（AgentProfileDefinition[]，公开数据）；各 *_PROFILES 常量（内部）。 | AgentProfileRegistry 的默认参数；AgentRunCoordinator 按 partitioner/merger 名和默认 childProfile 读取；各 run helper 按 id 引用；宿主 AgentModule/PcvStageNodeMap 调用 new AgentProfileRegistry()。 | service/AgentRunContracts（类型，profiles→service 反向依赖）；@alembic/core/plans（plan persona 单源渲染）。 | needs-fix |
| M3 Preset 运行时默认块 | src/agent/profiles/presets/index.ts<br>src/agent/profiles/presets/chatPreset.ts<br>src/agent/profiles/presets/insightPreset.ts<br>src/agent/profiles/presets/evolutionPreset.ts<br>src/agent/profiles/presets/types.ts | chat/insight/evolution 三个含闭包和 Policy 工厂的运行时默认块（能力、策略、阶段、提示构建器、预算），以及 getPreset 合并快照、resolveStrategy 实例化和内部 cloneRuntimeConfig。阶段名是 generateDimensionPipeline 的取用契约。 | PRESETS（浅冻结）、getPreset(name, overrides)、resolveStrategy(StrategyConfig)；StrategyConfig/PolicyFactoryConfig/MinimalStage/StrategyMergeResult 类型。 | AgentRuntimeBuilder.build（getPreset）；AgentStageFactoryRegistry（按阶段名取 insight/evolution 阶段）；宿主 http/routes/ai.ts（PRESETS 投影给 /agent/capabilities，以及 {preset:'chat'} 调用）。 | agent/policies、agent/strategies、agent/prompts、@alembic/core/knowledge（质量门阈值）。 | needs-fix |
| M4 Profile 注册、编译与阶段工厂 | src/agent/profiles/AgentProfileRegistry.ts<br>src/agent/profiles/AgentProfileCompiler.ts<br>src/agent/profiles/AgentStageFactoryRegistry.ts | Registry 以 JSON 快照持有声明；Compiler 把 ref、override 或已编译 profile 编成 CompiledAgentProfile，负责展开 pipeline 模板、实例化 policy、投影 actionSpace/并发计划/runtimeOverrides；StageFactoryRegistry 按名称注册阶段工厂（scanPipeline、relationsPipeline、generateDimensionPipeline），选择严格链或旧链，接线 terminal 工具，并合并 analyze 动态预算。三者都不执行阶段。 | AgentProfileRegistry(register/get/require/list)；AgentProfileCompiler.compile(input,{params,context})；AgentStageFactoryRegistry(register/resolve/build/list)；AgentStageFactory/AgentStageFactoryInput 类型。 | AgentService.run（每次 run 前编译）；AgentRuntimeBuilder（收到未编译 ref 时懒编译）；宿主 AgentModule DI 单例；宿主 PcvStageNodeMap 二次编译 generate-dimension 读取阶段工具策略（用 catch {} 吞掉错误）。 | M2 声明、M3 presets、agent/policies、agent/evaluation/stageBuilders、agent/prompts（SCAN_TASK_CONFIGS）、agent/production（严格阶段构建）。 | needs-fix |
| M5 服务入口与运行装配 | src/agent/service/AgentService.ts<br>src/agent/service/AgentRuntimeBuilder.ts<br>src/agent/service/AgentRunContracts.ts<br>src/agent/service/SystemRunContextFactory.ts | AgentService 是统一运行入口：校验输入、编译 profile、带并发计划时交给协调器、做开工前取消与期限检查、调用 runtime.execute，并把结果和异常归一化为 AgentRunResult。AgentRuntimeBuilder 把已编译 profile 装配成新的 AgentRuntime。AgentRunContracts 是 run/profile/execution/result 的公开类型词汇。SystemRunContextFactory 为扫描类 system run 组装彼此隔离的记忆、上下文窗口和探索追踪器。 | AgentService.run(input) → Promise<AgentRunResult>；AgentRuntimeBuilder.build(profile, opts)；AgentRunInput/AgentRunExecutionOptions/AgentRunResult/AgentConcurrencyPlan/AgentProfile* 等类型；SystemRunContextFactory.createSystemContext/createContextWindow/project。 | M6 各 run helper、M7 tasks、AgentRunCoordinator；宿主 AgentModule（单例并注入编译器和协调器）、recipe-pipeline/generate/execution/*、strict/*、ModuleMiningWorkflow、IncrementalRescanWorkflow、cli/AiScanService、DimensionRuntimeBuilder（借用 createContextWindow）。 | M4、agent/coordination、AgentRuntime、tools/runtime/toolsets（CapabilityRegistry）、agent/memory、agent/context。 | minor-issues |
| M6 任务级 run helper | src/agent/runs/result.ts<br>src/agent/runs/evolution/EvolutionAgentRun.ts<br>src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts<br>src/agent/runs/module-mining/ModuleContextAssembler.ts<br>src/agent/runs/plan/PlanAgentRun.ts<br>src/agent/runs/relation/RelationAgentRun.ts<br>src/agent/runs/scan/ScanAgentRun.ts<br>src/agent/runs/scan/ScanRunProjection.ts<br>src/agent/runs/translation/TranslationAgentRun.ts | 把一类系统任务（进化审计、模块挖掘、Plan/严格 Plan、关系发现、扫描、翻译）组装成 AgentService.run 的输入，再把 AgentRunResult 投影成宿主友好的结果；result.ts 统一失败载体（cause/partialResult 指向同一结果）。 | runEvolutionAudit/projectEvolutionAuditResult、runModuleMining（runScopedModuleMining）、runPlanAgent、runStrictPlanAgent、runRelationDiscovery/projectRelationDiscoveryResult、runScanAgentTask/projectScanRunResult、runTranslationJson、runFailure（内部）、buildModuleContextMap/splitOversizedModule（内部）。 | 宿主 IncrementalRescanWorkflow、ModuleMiningWorkflow、PlanSelectionGate、StrictPlanningRuntime、http/routes/recipes.ts、ai.ts（/summarize、/translate）、extract.ts、cli/AiScanService、ModuleService、bin/cli.ts；M7 taskDiscoverAllRelations；scripts/eval-mining.mjs。 | M5（AgentService、契约、SystemRunContextFactory）、agent/utils（toolOutcomes）、agent/prompts、@alembic/core 子路径（plans、knowledge）。 | needs-fix |
| M7 旧 DAG 任务流 | src/agent/tasks/AgentTaskHandlers.ts | 为宿主 POST /api/v1/ai/agent/task 提供 5 个预定义任务流：查重提交建议、批量关系发现、批量补全、质量审计、Guard 全量扫描。invokeTaskTool 做 fail-closed 回执判定和结构校验。 | taskCheckAndSubmit、taskDiscoverAllRelations、taskFullEnrich、taskQualityAudit、taskGuardFullScan；TaskContext 等 7 个类型。 | 宿主 ../Alembic/lib/http/routes/ai.ts（DAG_TASK_HANDLERS，GET /agent/capabilities 对外列出 5 个任务）；工作区内没有任何调用 /agent/task 的客户端。 | M6 runRelationDiscovery、M5 AgentService 类型、tools kernel 的 ToolResultEnvelope。 | needs-redesign |

### 模块备注

- **M1 公开 facade 与聚合出口**：重复出口：evaluation/production 共有 11 个绑定（U51-F10）；getPreset/PRESETS/resolveStrategy 经 ./agent、./profiles、./service 三处出口，编译三件套经 ./profiles、./service 两处；runs/index 再导出的严格 Plan 符号没有消费者（U53-F15）。这些都等待事项②（公开面收窄）的决定。
- **M2 Profile 声明（definitions）**：声明值普遍没有到达执行面。evolution-audit 的伸缩预算被阶段预算遮蔽（U52-F2）；relation 的整次期限小于阶段窗口之和（U52-F3）；memory、persona.system、abortPolicy、strategy 副本都没有读取者（U52-F4/F5/F7）；signal-analysis 没有调用者，还授予了两个不存在的工具（U52-F6）。
- **M3 Preset 运行时默认块**：produce.retryPromptBuilder 被 PipelineStrategy 的“硬超时 0 工具快速重试”复用，清空上下文后只给模型一句“0 个提交被拒绝”（U52-F1）；evolve 阶段静态预算遮蔽了编译器的规模预算（U52-F2）；注释与当前门动作集合、profile 名不符（U52-F8）；StrategyConfig.single/pipeline/fanOut 没有读取者（U52-F9）。PRESETS 只做了浅冻结，属于观察项。
- **M4 Profile 注册、编译与阶段工厂**：对非法声明一律静默降级，不会 fail-fast（U51-F1/F2/F3/F5/F9）；按 id 硬编码的规则（evolution-audit 预算、signal-analysis 工具、scan-* 默认 task）散落在编译器里；produce 的 promptBuilder 会改写会话共享的 MemoryCoordinator（U51-F6）；元数据 serviceKind 在三条编译路径上推导不一致（U51-F8）。
- **M5 服务入口与运行装配**：主路径健康，测试较密。问题有：runtime 构建在 try 外，失败时没有日志（U54-F5）；shouldAbort 预检耗时没有从期限中扣除（U54-F6）；冗余分支和不可达分支（U54-F11）；契约里有无读取字段 abortPolicy/responseShape（U54-F3/F7）；注释与 as never（U54-F8）；createSystemContext 的返回类型被擦除（U55-F10）。U54-F1（按消息正则归类状态）未定。
- **M6 任务级 run helper**：所有 helper 都不透传取消和期限（U53-F1，high）；模块挖掘的 budget 不生效（U53-F3）；严格 Plan 的可修复判定和修复提示有问题（U53-F4/F5）；关系、翻译、扫描的回退路径缺诊断或回调失效（U53-F6/F7、U54-F2/F4）；解析器有三份实现；AgentRunInput 外壳每个 helper 各写一遍。U53-F2/F8 在汇总状态与 verify 记录之间有冲突。
- **M7 旧 DAG 任务流**：5 个任务中有 4 个调用的工具（check_duplicate/enrich_candidate/quality_score/guard_check_code）不存在，生产上必然失败（U55-F1）。这一问题上一轮已登记为 R08-OBS-1，至今未决。可达的只有关系发现（只是薄包装）和 guard 缺参分支（U55-F7）。整个子路径应作为事项②的退役候选来评估。

## 职责调整建议

1. profile 类型（AgentProfileDefinition/Ref/Override/CompiledAgentProfile/AgentConcurrencyPlan）定义在 service/AgentRunContracts.ts，被 profiles/** 反向依赖（profiles→service）。建议把 profile 相关类型移到 profiles/ 下，再由 service 再导出；公开路径和绑定不变。
2. 按 id 硬编码的业务规则散落在 AgentProfileCompiler（evolution-audit 预算公式、signal-analysis 动作空间、scan-* 默认 task）和 AgentStageFactoryRegistry（严格/旧链选择、rescan 产出预算），声明文件看不出真实运行参数。应改成声明式字段（defaultParams、预算公式名、actionSpaceByMode）由编译器统一解释，与待决事项④（阶段策略对象）一起设计。
3. 预算来源有三层且互相遮蔽：profile policies 编译成 BudgetPolicy 后只剩外层 timeoutMs 生效；preset 阶段 budget 在 PipelineStrategy 中整体覆盖；strategyContext._computedBudget 只合并进 analyze。应在编译器或阶段工厂确定唯一的“profile 预算→阶段预算”合并点，并加守护测试：外层期限 ≥ Σ(阶段期限+60s)×可能重试次数。
4. fanout 编排只读 concurrency 计划（AgentRunCoordinator）。strategy 模板里的 fanout 副本（childProfile/partitioner/merge）、abortPolicy、StrategyConfig.fanOut/single/pipeline 都是无读取者的第二份声明，应只保留 concurrency 一处。
5. AgentService 与 AgentRuntimeBuilder 各自懒建默认编译器。builder 收到未编译的 ref 时会用默认 registry 编译，绕过宿主注入的编译器（生产中是死路径）。建议 builder 只接受 CompiledAgentProfile，或注入同一个编译器（公开面变化，属事项②）。
6. 各 run helper 手写同一段 AgentRunInput 外壳（source/runtimeSource/responseShape），也都漏掉了 execution 的取消字段。建议在 runs/ 内抽出内部 buildSystemTaskRunInput，统一透传 abortSignal/shouldAbort/timeoutMs。
7. JSON 回复解析有三份实现（PlanAgentRun、RelationAgentRun、TranslationAgentRun），尝试顺序和失败语义各不相同。应收敛到 agent/utils 中一个带诊断返回值的解析器，由各 helper 自己决定抛错还是回退，并统一打日志。
8. 进化审计的业务判定有两套：utils/toolOutcomes.collectEvolutionDecisions 按 Recipe 归并，供门控使用；projectEvolutionAuditResult 逐调用计数。应以前者为单源，投影只做命名映射（依赖 U53-F2 的状态核对）。
9. 模块身份解析有三处：ScopedModuleMiningAgentRun.normalizeScopedIndexModule、ModuleContextAssembler.moduleIdOf、AgentRunCoordinator 的 partition/merge，回退顺序各不相同。应收敛到一个 moduleIdOf。
10. tasks/AgentTaskHandlers 与 runs/ 职责重叠：taskDiscoverAllRelations 只是 runRelationDiscovery 的薄包装，其余 4 个任务调用不存在的工具。整个 ./tasks 子路径和宿主 DAG 入口应作为事项②的退役候选。
11. 失败语义有三种：runFailure 抛错、Scan 返回带 error 的投影、Translation 回退原文；AgentService 还有 reject 与 resolve(status≠success) 两类失败面。至少应在 JSDoc 中写清，供宿主据此处理。

## 已确认问题清单

| ID | 严重度 | 标题 | 合并发现 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| L8-C01 | high | 取消和期限信号无法进入 run helper 与任务上下文，宿主取消后 fan-out 和 LLM 调用继续 | U53-F1, U54-F10, U55-F2 | cross-repo | 是 |
| L8-C02 | medium | profile 注册与编译链遇到不支持的声明时静默降级，错误拖到运行时，或根本不报 | U51-F1, U51-F2, U51-F3, U51-F5, U51-F9 | visible | 是 |
| L8-C03 | medium | profile 声明的预算和期限被阶段预算遮蔽，外层期限与阶段窗口不自洽 | U52-F2, U52-F3, U51-F11 | visible | 是 |
| L8-C04 | medium | 宿主传入的模块挖掘 budget 在真实执行路径上从未生效，测试只断言透传，形成假保证 | U53-F3 | cross-repo | 是 |
| L8-C05 | medium | produce 的门重试提示被“硬超时、0 次工具调用”的快速重试复用，清空上下文后模型拿不到分析产物 | U52-F1 | internal | 否 |
| L8-C06 | medium | 严格 Plan 修复链：按 /^PLAN_/ 前缀判定能否修复，修复轮也不带父输出 | U53-F4, U53-F5 | visible | 是 |
| L8-C07 | medium | 关系发现和翻译的 JSON 回复解析失败或缺字段时静默回退，没有日志和诊断 | U53-F6, U54-F2 | visible | 是 |
| L8-C08 | medium | 扫描入口的契约字段失效：onParseError 从不调用、文件 language 被丢弃、诊断字段名称误导 | U53-F7, U54-F4, U54-F9, U53-F12 | public-api | 是 |
| L8-C09 | medium | fanout 声明字段没有读取者：abortPolicy 'finish-tier' 与实际的取消语义（停止派发、透传取消）不符，strategy 副本和 StrategyConfig 也是死字段 | U54-F3, U52-F7, U52-F9 | public-api | 是 |
| L8-C10 | medium | tasks 子路径 5 个对外广告的任务中，4 个调用不存在的工具，生产上必然失败；相关的 AI 分支与截断逻辑也不可达 | U55-F1, U55-F4, U55-F5, U55-F8 | cross-repo | 是 |
| L8-C11 | low | 描述性元数据和 memory、persona.system 声明都没有消费者，容易被当作行为开关误用 | U51-F8, U54-F7, U52-F4, U52-F5 | public-api | 是 |
| L8-C12 | low | signal-analysis profile 没有调用者，编译器还为它按 id 硬编码了一条提权分支，授予两个不存在的工具 | U51-F7, U52-F6 | public-api | 是 |
| L8-C13 | low | 公开面有重复出口和无调用方成员：evaluation/production 重复的 11 个绑定、runs/index 的冗余再导出、SystemRunContextFactory.project() 与 default 导出 | U51-F10, U53-F15, U55-F11 | public-api | 是 |
| L8-C14 | low | produce 阶段的 promptBuilder 改写会话共享的 MemoryCoordinator，并发维度之间互相干扰，而且这次调用本身没有作用 | U51-F6 | internal | 否 |
| L8-C15 | low | AgentService 运行边界的缺口：runtime 构建失败不记日志，预检耗时不扣期限，有冗余和不可达分支 | U54-F5, U54-F6, U54-F11 | internal | 否 |
| L8-C16 | low | 注释漂移和类型擦除：insight 注释过期，builder 的“能力复用”说法与代码相反，as never 无注释，createSystemContext 返回类型被擦除 | U52-F8, U54-F8, U55-F10 | none | 否 |
| L8-C17 | low | runEvolutionAudit 的完整性判定与门控口径不一致，主路径没有测试 | U53-F9, U53-F13 | internal | 否 |
| L8-C18 | low | 模块挖掘上下文冗余：父 run 序列化完整 projectFacts 却从不发给模型，contextMap 的文件清单与 guide 的全量 ownedFiles 重复 | U53-F10, U53-F11 | internal | 否 |
| L8-C19 | low | 严格 Plan 的 PLAN_TOOL_FORBIDDEN 丢失 partialResult，catch 可能重抛非 Error 值，修复上限被静默截断 | U53-F14 | internal | 否 |
| L8-C20 | low | guard_full_scan 缺少 code 时以成功值返回错误对象，HTTP 200 加 success:true | U55-F7 | visible | 是 |
| L8-C21 | low | 关系发现的 mock 跳过分支读取宿主私有单例，已不可达；跳过时没有日志，返回形状也与成功时不同 | U55-F6 | cross-repo | 是 |

### L8-C01 [high] 取消和期限信号无法进入 run helper 与任务上下文，宿主取消后 fan-out 和 LLM 调用继续

- 合并发现：U53-F1, U54-F10, U55-F2
- 涉及文件：`src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `src/agent/runs/evolution/EvolutionAgentRun.ts`, `src/agent/runs/relation/RelationAgentRun.ts`, `src/agent/runs/scan/ScanAgentRun.ts`, `src/agent/runs/plan/PlanAgentRun.ts`, `src/agent/runs/translation/TranslationAgentRun.ts`, `src/agent/tasks/AgentTaskHandlers.ts`
- 根因：AgentService 和 AgentRunCoordinator 只从 input.execution 读取 abortSignal/shouldAbort/timeoutMs（AgentService.ts:86-116,272-273；AgentRunCoordinator.ts:199-205）。但所有公开 run helper（runScopedModuleMining、runEvolutionAudit、runRelationDiscovery、runScanAgentTask、runPlanAgent/runStrictPlanAgent、runTranslationJson）和 TaskContext 都没有这些字段，execution 只写 budgetOverride 或 toolChoiceOverride。宿主的 daemon job 对非 bootstrap job 也没有 AbortController。探针证实：经 helper 进入时取消后 5 个 child 全部启动；在父 execution 补上 abortSignal 后只启动 1 个。
- 修复：Agent 侧：给各 helper 的输入和 TaskContext 增加可选的 abortSignal?: AbortSignal、shouldAbort?: () => boolean | Promise<boolean>、timeoutMs?: number，通过 stripUndefined 与已有的 budgetOverride/toolChoiceOverride 一起并入 execution。不传时 execution 与现状逐字节一致。建议抽出内部 buildSystemTaskRunInput 统一处理，模块挖掘优先。AI 直调（taskCheckAndSubmit/taskGuardFullScan）也透传 abortSignal。宿主侧（跨仓，需授权）：runDaemonJob 按 jobId 建 AbortController，cancelDaemonJob 的非 bootstrap 分支触发它；ModuleMiningWorkflow/IncrementalRescanWorkflow 传入 signal，取消后跳过 writeModuleMiningCoverageLedger；/translate 和 /agent/task 用 req close 驱动。只改 Agent 不会改变生产行为。
- 对外影响：cross-repo；需决定：是
- 需要回答：是否同意为 run helper 和 TaskContext 扩展可选的取消/期限入参？这会改变公开函数的入参类型，但绑定名和种类不变，451 冻结表不受影响。是否同时授权宿主 ../Alembic 为 moduleMining/rescan daemon job、/translate、/agent/task 建立取消通道？若只批 Agent 侧，生产行为不变。

### L8-C02 [medium] profile 注册与编译链遇到不支持的声明时静默降级，错误拖到运行时，或根本不报

- 合并发现：U51-F1, U51-F2, U51-F3, U51-F5, U51-F9
- 涉及文件：`src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/AgentProfileRegistry.ts`, `src/agent/profiles/AgentStageFactoryRegistry.ts`, `src/agent/prompts/scanPrompts.ts`, `src/agent/runs/scan/ScanAgentRun.ts`
- 根因：编译和注册层没有对输入做 fail-fast。#compileRef 把注册表未命中的 id 一律当 preset 名，{未知 id, preset} 会被静默换成 preset（AgentProfileCompiler.ts:47-58）。compilePolicyDeclarations 把非 budget/safety 的声明原样强转为 Policy（:182-200）。snapshotProfile 只拒绝函数和 Set/Map，RegExp 变成 {}，Date 变成字符串，NaN 变成 null（AgentProfileRegistry.ts:40-51），SafetyPolicy.commandBlacklist 因此退化成匹配一切。compileStrategy 把 fanout 模板编成 undefined，缺 concurrency 时退化为 basePreset 默认管线（:176-178）。scanPipeline 把未知 task 静默当成 extract，迭代上限 12/24 与 ScanAgentRun 各写一份（AgentStageFactoryRegistry.ts:72,83）。这些路径都没有日志。
- 修复：各项改法：(1) #compileRef 显式给了 id 但注册表未命中时，抛出 Unknown agent profile；如果保留“id 写成 preset 名”的兼容写法，只在 Object.hasOwn(PRESETS,id) 时回退，并用 Logger 记录回退路径。{未知 id, preset} 抛错。(2) compilePolicyDeclarations 只放行 Policy 实例、策略工厂函数（AgentRuntimeBuilder 支持）和 type 为 budget/safety 的声明，其余抛 Unsupported agent policy declaration at index i: <type|missing>。不要顺带新增 quality 映射。(3) snapshotProfile 遇到非纯数据就带键路径 fail-fast。注意 Date 的 toJSON 先于 replacer 执行，要用 replacer 的 this[key] 读取原值来判断。NaN 和 Infinity 也要拒绝。(4) fanout 模板缺 concurrency 或 mode 为 none 时抛错，并校验 strategy 与 concurrency 的 childProfile/partitioner/merge 是否一致。(5) 把 analyzeMaxIterations 收进 SCAN_TASK_CONFIGS，两处共用；工厂遇到未知 task 抛 Unknown scan task。全部用中文注释说明支持的声明种类。
- 对外影响：visible；需决定：是
- 需要回答：是否接受把非法 profile id、未知 policy 声明、非 JSON 值、缺 concurrency 的 fanout 从运行时错误或静默降级改为编译期显式错误？合法的宿主调用不受影响，rg 也没有找到把 preset 名当 id 用的地方。“id 写成 preset 名”的兼容写法要不要保留（与待决事项③旧兼容分支相关）？另外，宿主 PcvStageNodeMap 会用 catch {} 把编译错误静默降级到硬编码阶段，宿主那边是否同步补上日志？

### L8-C03 [medium] profile 声明的预算和期限被阶段预算遮蔽，外层期限与阶段窗口不自洽

- 合并发现：U52-F2, U52-F3, U51-F11
- 涉及文件：`src/agent/profiles/definitions/evolution.profile.ts`, `src/agent/profiles/presets/evolutionPreset.ts`, `src/agent/profiles/definitions/relation.profile.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/AgentStageFactoryRegistry.ts`
- 根因：PipelineStrategy 先取 stage.budget，只有在没有阶段预算时，policy 预算才会兜底（PipelineStrategy.ts:1048-1051；AgentRuntime.ts:689）。evolution-audit 按 recipe 数算出的 maxIterations（每条 4 轮，上限 120）因此到不了 evolve 阶段（固定 20 轮、180s，再加 60s 缓冲）。gate 声明可重试 8 次，但 600s 外层期限内最多只能跑约 2.5 次阶段尝试。relation-discovery 的整次期限 420s，小于 explore（300+60s）与 synthesize（60+60s）两个窗口之和 480s，maxIterations=28 也不起作用。编译器的预算公式没有任何测试锁定。
- 修复：relation：把 timeoutMs 提到不低于 480_000（建议 540_000）；maxIterations 删掉，或注明“迭代上限由阶段预算决定”；用中文注释说明期限是怎么推导出来的。evolution-audit：参照 analyze 合并 _computedBudget 的做法，注册 evolutionAuditPipeline 工厂，按名取 evolve 和 evolution_gate 两个阶段，把编译出的 maxIterations 和按规模放大、带上限的 timeoutMs 合并进 evolve.budget；外层期限要满足 ≥(1+gate.maxRetries)×(阶段期限+60s)，或者下调 gate.maxRetries，二者自洽即可；profile 的 strategy 改为指向该 pipeline。补上编译器预算推导和 params.concurrency 覆盖的测试。
- 对外影响：visible；需决定：是
- 需要回答：是否接受以下两项宿主可见的时长和预算变化：relation-discovery 的最长运行时间从 420s 提到约 540s；evolution-audit 的 evolve 阶段按 recipe 数放大预算（上限 120 轮），同时调整外层期限或 gate 重试次数，使两者自洽。

### L8-C04 [medium] 宿主传入的模块挖掘 budget 在真实执行路径上从未生效，测试只断言透传，形成假保证

- 合并发现：U53-F3
- 涉及文件：`src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `test/module-mining-agent-run.test.ts`
- 根因：runScopedModuleMining 把宿主 budget 放进 execution.budgetOverride，child 原样继承。但 child profile 是 pipeline 策略，阶段 budget 会整体覆盖 budgetOverride。所以 Plan 给的 totalRecipeBudget、rescan 给的 {contentMaxLines,maxFiles} 都不约束 child，也没有日志说明被忽略。如果将来换成 single 策略，这些字段会整体替换 runtime budget，maxIterations 等字段会丢失。test/module-mining-agent-run.test.ts:162 只断言 mock runtime 收到了这个值。
- 修复：(a) 不改宿主行为的最小修复：把 budget 从 execution.budgetOverride 中移除，只保留在 params/promptContext 里作为提示字段；JSDoc 写明它不约束 child；对存在但未执行的 budget 字段记一次诊断；同时改正测试名和断言。(b) 如果要真正约束：把能识别的字段映射进各模块的 strategyContext._computedBudget，不能识别的字段记录诊断。
- 对外影响：cross-repo；需决定：是
- 需要回答：宿主传给 runModuleMining 的 budget（Plan 的 totalRecipeBudget 等，以及 rescan 的 contentMaxLines/maxFiles）应该只作为提示字段（方案 a，挖掘规模不变），还是应该真正约束每个 child 的运行（方案 b，宿主可见的挖掘规模会变）？

### L8-C05 [medium] produce 的门重试提示被“硬超时、0 次工具调用”的快速重试复用，清空上下文后模型拿不到分析产物

- 合并发现：U52-F1
- 涉及文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/evaluation/stageBuilders.ts`
- 根因：PipelineStrategy 的快速重试分支（PipelineStrategy.ts:1082-1089）只要阶段带了 retryPromptBuilder 就优先使用它，传入的 reason 是“Stage hard timeout with 0 tool calls”。insight 和 scan 的 produce 阶段都用 buildProducerRetryPrompt，而它忽略 retryCtx，只按 prev.produce 的被拒提交数生成修复清单。上下文窗口被清空后，模型只看到“0 个提交被拒绝”，看不到 quality_gate 产物、维度配置和项目信息。结果要么空转以 0 候选“完成”，要么凭空编造。
- 修复：在 PipelineStrategy 的快速重试分支复用已构建的 stagePrompt，前面加一句“上一次尝试超时且未调用任何工具，请直接开始工作”；retryPromptBuilder 只在存在 _retryContext 的门重试时使用。这样一处改动同时修复 insight 和 scan 两条管线。同时发一条诊断事件，记录快速重试的原因和所选提示来源。PipelineStrategy 不在本层，要与 strategies 层的审阅结论协调。
- 对外影响：internal；需决定：否

### L8-C06 [medium] 严格 Plan 修复链：按 /^PLAN_/ 前缀判定能否修复，修复轮也不带父输出

- 合并发现：U53-F4, U53-F5
- 涉及文件：`src/agent/runs/plan/PlanAgentRun.ts`
- 根因：PlanAgentRun.ts:129-136 只要错误码以 PLAN_ 开头就进入语义修复。结果是模型修不了的确定性错误（如 PLAN_SCALE_UNSUPPORTED、PLAN_FACT_*、PLAN_POLICY_*）被重复花两次全量 LLM 调用，最后改标为 PLAN_SEMANTIC_REPAIR_LIMIT；而模型本来能修的 JSON 或形状错误（STRICT_PLAN_INTENT_SHAPE_INVALID）反而直接失败。另外修复段（:283-289）只写了父 invocationId 和拒绝原因，没有带上一轮被拒的 intent，所以修复实际上是带错误提示的重新采样，receipt 里声称的因果链与实际生成过程不符。
- 修复：可修复集合改成显式白名单，只列模型输出能影响的 cognition 校验码，并注明来源是 Core coldStartProductionPlan.ts；不在白名单的 PLAN_* 原样抛出。JSON 和形状非法纳入同一修复预算，作为结构修复原因写进 lineage.repairs。修复轮附上父输出：用 hashStrictPlanIntentV1 同一规范化形态的 JSON 单独成段，或作为 message.history 中的 assistant 轮；要求在此基础上最小修改。本地 PLAN_UNKNOWN_FROZEN_QUERY 要带上违规 action 的定位信息。inputHash 仍按完整 prompt 计算。
- 对外影响：visible；需决定：是
- 需要回答：可修复的 PLAN_* 白名单应由 Core 导出还是由 Agent 常量登记（待决事项⑤，严格契约库归属）？修复轮带入父输出会改变严格 Plan 的 prompt 内容，宿主冻结的 StrictPlanningAuthorizationV1.promptHash 是否代表模板版本、是否要同步评估基线？JSON 或形状非法是否占用同一个修复预算？

### L8-C07 [medium] 关系发现和翻译的 JSON 回复解析失败或缺字段时静默回退，没有日志和诊断

- 合并发现：U53-F6, U54-F2
- 涉及文件：`src/agent/runs/relation/RelationAgentRun.ts`, `src/agent/runs/translation/TranslationAgentRun.ts`
- 根因：RelationAgentRun.parseJsonResponse 用贪婪正则截取再 JSON.parse，失败时用裸 catch 返回 {analyzed:0, relations:[]}。宿主于是把任务标记为完成，结果是“0 条关系”。TranslationAgentRun.normalizeTranslation 在键名不同、只翻了部分字段、reply 为 null 或空串时，静默回退为中文原文，不设 error，onParseError 也不触发，宿主 /translate 返回 success:true 且不带 warning。仓内三份解析器的顺序和失败语义各不相同。
- 修复：关系发现：改为 catch (err: unknown) 加类型守卫；在 diagnostics 中加 parseError 和 usedFallback:true，并用 Logger.warn 记录回复长度、解析策略和错误信息，不记正文；解析策略改为级联：代码块、全文、从首个 { 括号配平截取。翻译：区分完全解析、部分字段回退、整体回退三种情况，后两种设置 error（如 translation_fallback: missing usageGuideEn），记录诊断，并通过 observeSafely 通知观察者。保持 R08-RUN-5 合同：观察者异常不得导致 reject。建议同时把解析器收敛到 agent/utils。
- 对外影响：visible；需决定：是
- 需要回答：翻译在缺字段或无法解析时返回 error（宿主 /translate 会因此附带 warning，属宿主可见的改进），是否接受？关系发现只是新增诊断字段和日志，属于加法，可以先行落地。关系发现解析失败时，是否改为抛 runFailure，让宿主把任务标记为 error？

### L8-C08 [medium] 扫描入口的契约字段失效：onParseError 从不调用、文件 language 被丢弃、诊断字段名称误导

- 合并发现：U53-F7, U54-F4, U54-F9, U53-F12
- 涉及文件：`src/agent/runs/scan/ScanRunProjection.ts`, `src/agent/runs/scan/ScanAgentRun.ts`, `src/agent/runtime/AgentRuntimeTypes.ts`
- 根因：b3c4998 让投影只认已持久化的 knowledge.submit 回执之后，projectScanRunResult 不再解析文本。onParseError 只是被透传，从不调用，diagnostics.parseError 恒为 null，宿主 /summarize 和 /extract 期望的回退告警永远不会出现。toScanFileCache 丢掉了 ScanAgentFileInput.language，FileCacheEntry 也没有这个字段。collectScanRecipeCallCount 实际统计的是全部 knowledge 调用，沿用的还是已删除的 collect_scan_recipe 语义。
- 修复：onParseError 有两种处理，二选一：(a) 在回退分支用 observeSafely 调用它，传入一个描述原因的 Error（含 label、task、runStatus、persistenceOutcome），同时由 Agent 侧 Logger 输出一条诊断；(b) 标为 @deprecated，并删除宿主三处传参（公开面收窄）。无论选哪种，都删除恒为 null 的 parseError，或改成有真实来源的字段。FileCacheEntry 增加可选 language 并透传。collectScanRecipeCallCount 改名为 knowledgeCallCount，可以先保留旧键过渡一段时间；宿主目前不读这个键。
- 对外影响：public-api；需决定：是
- 需要回答：扫描的 onParseError 应该复活为“未持久化回退”告警（宿主会开始看到 warn，不改签名），还是标为 deprecated 并删掉宿主 ai.ts/extract.ts 里的传参（公开面收窄，待决事项②）？

### L8-C09 [medium] fanout 声明字段没有读取者：abortPolicy 'finish-tier' 与实际的取消语义（停止派发、透传取消）不符，strategy 副本和 StrategyConfig 也是死字段

- 合并发现：U54-F3, U52-F7, U52-F9
- 涉及文件：`src/agent/service/AgentRunContracts.ts`, `src/agent/profiles/definitions/generate.profile.ts`, `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts`, `src/agent/profiles/presets/types.ts`, `src/agent/coordination/AgentRunCoordinator.ts`, `src/agent/profiles/AgentProfileCompiler.ts`
- 根因：fanout 编排由 AgentRunCoordinator 只读 concurrency 的 partitioner/merge 完成。abortPolicy 只出现在类型和两处 'finish-tier' 声明中，实际行为是：在层边界和每个 child 启动前检查 shouldAbort（相当于 stop-new），父级 abortSignal 透传给运行中的 child（相当于 cancel-running）。strategy 模板里的 childProfile/partitioner/merge 被 compileStrategy 丢弃；StrategyConfig.single/pipeline/fanOut 也没有读取者。resolveStrategy 只认 'fan_out'，与模板里的 'fanout' 是两套词汇。
- 修复：推荐做法：删除 abortPolicy 字段和两处声明，在 runChildren 旁用中文注释写明实际语义，并补一条“同层排队的 child 被中止”的测试；把 fanout 模板收窄为只作标记 {type:'fanout'}，或注释说明编排只读 concurrency；删除 StrategyConfig 的三个死字段；在 AgentProfileOverride.strategy 的注释中写明它只接受运行时 StrategyConfig 词汇。备选做法：在协调器中真正实现 abortPolicy，但这会改变宿主冷启动的取消行为。只加注释的部分可以先做，不需要等决定。
- 对外影响：public-api；需决定：是
- 需要回答：是否删除公开类型 AgentConcurrencyPlan.abortPolicy 和 fanout 模板中的重复字段？这只是类型收窄，不涉及运行时绑定，可并入待决事项②。还是要在协调器中按声明实现 'finish-tier'？后者会改变冷启动取消行为。

### L8-C10 [medium] tasks 子路径 5 个对外广告的任务中，4 个调用不存在的工具，生产上必然失败；相关的 AI 分支与截断逻辑也不可达

- 合并发现：U55-F1, U55-F4, U55-F5, U55-F8
- 涉及文件：`src/agent/tasks/AgentTaskHandlers.ts`, `src/agent/tasks/index.ts`, `config/agent-public-api-signatures.json`
- 根因：taskCheckAndSubmit、taskFullEnrich、taskQualityAudit、taskGuardFullScan 调用的 check_duplicate、enrich_candidate、quality_score、guard_check_code 在唯一的工具注册表（src/tools/runtime/registry.ts）、宿主和 Core 中都不存在。invokeTaskTool 正确地 fail-closed，但宿主的 GET /agent/capabilities 仍然对外广告这些任务。依附在这些任务上的代码也都不可达：AI 查重判定没有归一化为枚举（U55-F4），Guard 建议的结构化输出没有校验（U55-F5），full_enrich 静默截断到 20 个且返回未校验的结果（U55-F8）。上一轮已登记为 R08-OBS-1，至今未决。
- 修复：在用户决定之前保持 fail-closed，不补别名，也不做假实现。选项 A（退役）：删除这 4 个导出，同步更新签名冻结文件；在宿主 ai.ts 移除对应的 DAG 条目和 capabilities 列表项；调整 ../Alembic/test/unit/AgentTaskHandlers.test.ts。执行前必须满足三项事实：导入扫描干净、有替代入口（或明确说明没有）、代表性验证通过。选项 B（重新接线）：先指定真实的 Core 或宿主替代入口，再随接线一起修复 F4（用 /\b(DUPLICATE|SIMILAR|UNIQUE)\b/ 取首个匹配并记日志）、F5（传入数组 schema，解析失败保持 null 并记日志）、F8（上限显式化、截断记日志、返回 {requested, submitted, truncated, result} 并加校验器）。
- 对外影响：cross-repo；需决定：是
- 需要回答：待决事项②：退役 taskCheckAndSubmit、taskFullEnrich、taskQualityAudit、taskGuardFullScan，以及宿主 /agent/task 的对应条目和 capabilities 广告？还是为它们指定真实的替代工具或 Core 入口并重新接线？整个 ./tasks 子路径是否一并退役（taskDiscoverAllRelations 只是 runRelationDiscovery 的薄包装，工作区内也没有 /agent/task 客户端）？

### L8-C11 [low] 描述性元数据和 memory、persona.system 声明都没有消费者，容易被当作行为开关误用

- 合并发现：U51-F8, U54-F7, U52-F4, U52-F5
- 涉及文件：`src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/service/AgentRunContracts.ts`, `src/agent/profiles/presets/chatPreset.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/profiles/presets/evolutionPreset.ts`, `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts`, `src/agent/runtime/AgentRuntime.ts`, `src/agent/runtime/SystemPromptBuilder.ts`
- 根因：CompiledAgentProfile 的 serviceKind、lifecycle、projection 只被复制，没有被读取。serviceKind 在三条编译路径上的推导也不一致：{basePreset:'chat'} 得到 system-analysis，{preset:'chat'} 得到 conversation。responseShape 只写不读，AgentProfile 接口没有任何引用。preset/profile 的 memory 声明中，enabled 和 tiers 没有读取者，mode 经 SystemPromptBuilder 传给能力后也没人读，所以 memory:{enabled:false} 并不会关闭记忆注入。module-mining 的 persona.system 不会进入模型输入，而且其中“不得写 repository”与 produce 阶段提交候选的行为相矛盾。
- 修复：现在就能做、不需要决定的部分：在这些字段上注明“仅描述性元数据，运行时不消费”；override 路径改用 serviceKindForPreset(basePreset)；lifecycle 为 deprecated 时发 Logger 警告；删除 module-mining 的 persona.system，模块边界改由协调器的 promptContext 表达，不要改成 description。等事项②决定后：删除 responseShape、AgentProfile、memory 块，以及 memoryConfig→memoryMode 这条空传递。不要采用“enabled:false 时去掉 memoryCoordinator”的做法，那会破坏 scan/insight 的 note_finding。
- 对外影响：public-api；需决定：是
- 需要回答：待决事项②：是否从公开类型和 PRESETS 值中删除 responseShape、AgentProfile、serviceKind/lifecycle/projection、memory 这些无读取者的字段？还是保留它们，只注释说明为描述性元数据？

### L8-C12 [low] signal-analysis profile 没有调用者，编译器还为它按 id 硬编码了一条提权分支，授予两个不存在的工具

- 合并发现：U51-F7, U52-F6
- 涉及文件：`src/agent/profiles/definitions/signal.profile.ts`, `src/agent/profiles/definitions/index.ts`, `src/agent/profiles/AgentProfileCompiler.ts`
- 根因：AgentProfileCompiler.ts:210-212 在 auto 模式下给 signal-analysis 授予 suggest_skills/create_skill，但这两个工具在目录和宿主中都不存在。仓内、宿主和测试中都没有运行这个 profile 的入口。它通过 BUILTIN_PROFILES 公开导出。
- 修复：事项②获批后，按删除规则（扫描结果、替代入口、测试证据）删除 signal.profile.ts、definitions/index.ts 中的展开和编译器里的特判。决定之前，可以只删掉指向不存在工具的 auto 特判，并加中文注释说明原因。
- 对外影响：public-api；需决定：是
- 需要回答：待决事项②：是否从 BUILTIN_PROFILES 删除 signal-analysis？数组内容会少一条，属于公开值变化。

### L8-C13 [low] 公开面有重复出口和无调用方成员：evaluation/production 重复的 11 个绑定、runs/index 的冗余再导出、SystemRunContextFactory.project() 与 default 导出

- 合并发现：U51-F10, U53-F15, U55-F11
- 涉及文件：`src/evaluation.ts`, `src/production.ts`, `src/agent/runs/index.ts`, `src/agent/runs/evolution/EvolutionAgentRun.ts`, `src/agent/service/SystemRunContextFactory.ts`, `config/agent-public-api-signatures.json`
- 根因：evaluation.ts 和 production.ts 第 1-13 行完全相同，宿主只用 production 那一份。runs/index.ts 再导出的 runStrictPlanAgent 和 PlanContextProjectionV1 没有消费者（./runs 子路径直接从 PlanAgentRun 导入）。collectEvolutionDecisionIds 的注释自称“公开兼容入口”，实际并未公开。SystemRunContextFactory.project() 和 default 导出都没有调用方。
- 修复：不需要决定、可以先做的内部清理：删除 runs/index 中严格 Plan 的再导出；把 collectEvolutionDecisionIds 的注释改为“内部 helper”，或让测试直接改用 collectSuccessfulEvolutionIds；删除 SystemRunContextFactory 的 default 导出（它不在公开子路径上）。等事项②决定后：从 evaluation 删除这 11 个重复绑定（或先标 deprecated 并写明移除条件），删除 project()，并同步更新签名冻结文件。
- 对外影响：public-api；需决定：是
- 需要回答：待决事项②：重复的 DurableSemanticReview 绑定是否只保留 production 入口？SystemRunContextFactory.project() 是否删除（会改变公开类的 TS 形状）？

### L8-C14 [low] produce 阶段的 promptBuilder 改写会话共享的 MemoryCoordinator，并发维度之间互相干扰，而且这次调用本身没有作用

- 合并发现：U51-F6
- 涉及文件：`src/agent/profiles/AgentStageFactoryRegistry.ts`
- 根因：AgentStageFactoryRegistry.ts:182-183 调用 memoryCoordinator.allocateBudget('producer')，这会改写实例级的 #allocationMode 并清空所有 scope 的 #promptBudgets。AgentRuntime 构建动态记忆提示时总会显式传 mode，所以模式切换本身无效；但清空 #promptBudgets 会让并发维度丢失静态快照和 surplus。
- 修复：删除这行调用，以及只为它存在的局部变量。将来如果确实需要按阶段配额，应按 scopeId 粒度实现，并记录诊断。
- 对外影响：internal；需决定：否

### L8-C15 [low] AgentService 运行边界的缺口：runtime 构建失败不记日志，预检耗时不扣期限，有冗余和不可达分支

- 合并发现：U54-F5, U54-F6, U54-F11
- 涉及文件：`src/agent/service/AgentService.ts`
- 根因：runtimeBuilder.build、setFileCache、buildAgentMessage 都在 try 之外（AgentService.ts:153-161），失败时只有 'run start' 日志。shouldAbort 预检用完整的 timeoutMs 包住，之后 runtime 又拿到一份完整的 timeoutMs，最坏情况总时长接近 2×timeoutMs。runtimeSourceFor 中间的 if 与末尾返回值相同；coordinated 为空后回落到单 runtime 的分支在类型上不可达，却会静默重跑。
- 修复：把 build、setFileCache、buildAgentMessage 包进独立的 try/catch (err: unknown)，记录 '[AgentService] runtime build failed'（带 trace 和耗时）后原样重抛，保持 reject 语义。传给 runtime 的 timeoutMs 改为 max(1, timeoutMs - 预检耗时)，耗尽时走现有的 preflight timeout 分支，并在诊断里记录预检耗时。删除冗余的 if。canCoordinate 为真而协调器返回空值时，记 warn 并抛 Error，不再回落到单 runtime。可以顺带把 profile 编译也包进 try，并记录 'profile compile failed'。
- 对外影响：internal；需决定：否

### L8-C16 [low] 注释漂移和类型擦除：insight 注释过期，builder 的“能力复用”说法与代码相反，as never 无注释，createSystemContext 返回类型被擦除

- 合并发现：U52-F8, U54-F8, U55-F10
- 涉及文件：`src/agent/profiles/presets/insightPreset.ts`, `src/agent/profiles/presets/index.ts`, `src/agent/service/AgentRuntimeBuilder.ts`, `src/agent/service/SystemRunContextFactory.ts`, `src/agent/runs/scan/ScanAgentRun.ts`
- 根因：insightPreset 注释写的是三态门动作、bootstrap-dimension 这个旧名、orchestrator 注入 onToolCall，还有宿主行号，都与当前实现不符。AgentRuntimeBuilder 注释说能力实例跨运行复用，实际每次 build 都会新建。aiProvider/toolRegistry 用 as never 绕过类型检查，也没有注明原因。projectSystemRunContext 返回 Record<string, unknown>，导致 ScanAgentRun 必须两处强转，字段一旦改名，编译器发现不了。
- 修复：更新注释：门动作改为指向 PipelineStrategy 的处理处；profile 名改为 generate-dimension/module-mining-dimension；说明 runtime 级 onToolCall 经 execution 传入；宿主引用改为符号名，不写行号；补全 getPreset 的 @returns；builder 注释改为“每次 build 新建”。为 aiProvider/toolRegistry 声明与 RuntimeConfig 对齐的最小结构类型，取代 as never；暂时做不到的话，就地注明原因。为 createSystemContext 声明具体返回接口，并删除两处 as。
- 对外影响：none；需决定：否

### L8-C17 [low] runEvolutionAudit 的完整性判定与门控口径不一致，主路径没有测试

- 合并发现：U53-F9, U53-F13
- 涉及文件：`src/agent/runs/evolution/EvolutionAgentRun.ts`, `test/agent-surface-floor.test.ts`
- 根因：runEvolutionAudit 比较的是 Set 的 size 和可能带重复 ID 的 recipes.length，门控却按 expectedIds.filter 计算 pending。输入中有重复 ID 时，门控判定已完成，本函数却抛出 pending 为空的 incomplete。当前宿主的 RecipeImpactPlanner 已经按 recipeId 合并，所以暂时不可达。runEvolutionAudit 的空输入短路、sharedState 透传、非 success 时抛错、incomplete 时抛错、strategyContext 键名与门控耦合，都没有任何测试。
- 修复：用 [...new Set(recipes.map(r=>r.id))] 作为期望集合，完整性比较和 pending 计算都基于它；遇到重复 ID 时输出诊断。新增 mock AgentService 用例，覆盖空 recipes、全部已决策、部分决策（断言 pending 和 partialResult）、proposalSource 进入 sharedState、existingRecipes 键名与门控一致、非 success 时抛错。
- 对外影响：internal；需决定：否

### L8-C18 [low] 模块挖掘上下文冗余：父 run 序列化完整 projectFacts 却从不发给模型，contextMap 的文件清单与 guide 的全量 ownedFiles 重复

- 合并发现：U53-F10, U53-F11
- 涉及文件：`src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `src/agent/runs/module-mining/ModuleContextAssembler.ts`, `src/agent/coordination/AgentRunCoordinator.ts`
- 根因：module-mining-session 总是走协调器，父 run 不进入模型循环，所以 buildProjectIndexScopedModulePrompt 对 projectFacts 做的缩进 JSON 序列化没有人消费。AgentRunCoordinator 的 guide 逐行列出全部 ownedFiles（没有上限），后面再拼上 contextMap 中封顶 40 个的清单，清单预算因此失效。
- 修复：父 message.content 改成简短的任务描述（模块数、阶段名），保持非空以通过 validateRunInput；projectFacts 继续经 params/promptContext 传递。coordinator 在 moduleRecord.contextMap 存在时省略全量 ownedFiles，或同样封顶并给出计数，让 contextMap 成为唯一的文件导航来源。同步更新涉及 guide 文本的测试。
- 对外影响：internal；需决定：否

### L8-C19 [low] 严格 Plan 的 PLAN_TOOL_FORBIDDEN 丢失 partialResult，catch 可能重抛非 Error 值，修复上限被静默截断

- 合并发现：U53-F14
- 涉及文件：`src/agent/runs/plan/PlanAgentRun.ts`
- 根因：PlanAgentRun.ts:83-85 用 new Error('PLAN_TOOL_FORBIDDEN')，而同文件其他地方用的是 runFailure，所以宿主拿不到已执行工具的信息。:131-133 对非 PLAN_ 错误原样 throw，宿主 validateReceipt 抛出非 Error 值时，违反“throw 只抛 Error 实例”。semanticRepairLimit 用 Math.min 静默截断到 2，不记任何信息；Core 侧这个值固定为 2，所以生产中不会触发。
- 修复：改为 throw runFailure(result, `PLAN_TOOL_FORBIDDEN: ${工具名列表}`)；非 PLAN_ 错误改为 throw error instanceof Error ? error : new Error(String(error))；validateStrictPlanContext 对 semanticRepairLimit 大于 2 的值显式拒绝，与 Core 的字面量 2 对齐。
- 对外影响：internal；需决定：否

### L8-C20 [low] guard_full_scan 缺少 code 时以成功值返回错误对象，HTTP 200 加 success:true

- 合并发现：U55-F7
- 涉及文件：`src/agent/tasks/AgentTaskHandlers.ts`
- 根因：AgentTaskHandlers.ts:239-241 在缺 code 时返回 {error}，宿主原样包装成 {success:true,data:{error}}，返回 200。这个分支在调用不存在的工具之前，所以生产可达；本文件其他失败一律抛 Error，语义不一致。
- 修复：改为 throw new Error('guard_full_scan requires code')。如果希望宿主映射为 400，需要宿主识别这个错误（跨仓）。若事项②决定退役该任务，此修复随之取消。
- 对外影响：visible；需决定：是
- 需要回答：在 L8-C10 的退役/重接线决定出来之前，是否先把 guard_full_scan 缺参由 200+error 字段改为错误响应？这是宿主可见的 HTTP 响应变化。

### L8-C21 [low] 关系发现的 mock 跳过分支读取宿主私有单例，已不可达；跳过时没有日志，返回形状也与成功时不同

- 合并发现：U55-F6
- 涉及文件：`src/agent/tasks/AgentTaskHandlers.ts`
- 根因：AgentTaskHandlers.ts:137-141 通过双重强转读取宿主私有的 singletons._aiProviderManager。宿主入口 requireAiReady() 已经拒绝 mock，所以这个分支在唯一的生产宿主下不可达；即使触发，返回的 {discovered, message} 与成功形状也不一致，而且没有日志。
- 修复：待决事项③确认单宿主后，删除这个分支。如果要保留兼容，改为由 TaskContext 显式注入 aiAvailable，跳过时记日志，并返回与成功同形状的结果。
- 对外影响：cross-repo；需决定：是
- 需要回答：待决事项③：是否确认单宿主，并删除 taskDiscoverAllRelations 中依赖宿主私有 _aiProviderManager 的 mock 兼容分支？

## 修复包（按实施顺序）

排序原则：被调用者先于调用者，契约先于实现。注册表和编译器排在前面，其次是 preset 与声明、服务入口、run helper、任务流；公开面收窄只做删除、不阻塞其他包，并且依赖多项决定，所以放在最后。

| 顺序 | ID | 标题 | 问题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| 1 | L8-P01 | profile 注册、编译与阶段工厂 fail-fast | L8-C02 | visible | 是 |
| 2 | L8-P02 | relation-discovery 整次期限与阶段窗口自洽 | L8-C03 | visible | 是 |
| 3 | L8-P03 | evolution-audit 规模预算进入 evolve 阶段，重试次数与外层期限自洽 | L8-C03 | visible | 是 |
| 4 | L8-P04 | 快速重试改用阶段原提示，门重试才用 retryPromptBuilder | L8-C05 | internal | 否 |
| 5 | L8-P05 | 删除 produce 阶段对共享 MemoryCoordinator 的全局改写 | L8-C14 | internal | 否 |
| 6 | L8-P06 | AgentService 运行边界：失败日志、期限核算、清理死分支 | L8-C15 | internal | 否 |
| 7 | L8-P07 | 注释校正与类型收紧（insight 注释、builder 注释与 as never、SystemRunContext 返回类型） | L8-C16 | none | 否 |
| 8 | L8-P08 | runEvolutionAudit 完整性口径对齐与主路径测试 | L8-C17 | internal | 否 |
| 9 | L8-P09 | 严格 Plan 错误载体与仓规修正 | L8-C19 | internal | 否 |
| 10 | L8-P10 | 关系发现与翻译的 JSON 回退诊断（收敛共享解析器） | L8-C07 | visible | 是 |
| 11 | L8-P11 | 扫描入口契约字段修正（onParseError、language、诊断命名） | L8-C08 | public-api | 是 |
| 12 | L8-P12 | 严格 Plan 修复链：显式可修复白名单，修复轮携带父输出 | L8-C06 | visible | 是 |
| 13 | L8-P13 | 模块挖掘上下文去冗余 | L8-C18 | internal | 否 |
| 14 | L8-P14 | 模块挖掘宿主 budget 语义落定 | L8-C04 | cross-repo | 是 |
| 15 | L8-P15 | run helper 与任务上下文透传取消和期限 | L8-C01 | cross-repo | 是 |
| 16 | L8-P16 | DAG 任务面退役或重接线 | L8-C10, L8-C20, L8-C21 | cross-repo | 是 |
| 17 | L8-P17 | 公开面收窄与无读取声明清理 | L8-C09, L8-C11, L8-C12, L8-C13 | public-api | 是 |

### 1. L8-P01 profile 注册、编译与阶段工厂 fail-fast

- 问题：L8-C02
- 文件：`src/agent/profiles/AgentProfileRegistry.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/AgentStageFactoryRegistry.ts`, `src/agent/prompts/scanPrompts.ts`, `src/agent/runs/scan/ScanAgentRun.ts`, `test/agent-surface-floor.test.ts`
- 改法：被调用者先改：先改 Registry 的快照校验，再改 Compiler 的 #compileRef、compilePolicyDeclarations、compileStrategy 的 fanout 校验，最后改 StageFactoryRegistry 的 scanPipeline，并把 analyzeMaxIterations 收进 SCAN_TASK_CONFIGS，与 ScanAgentRun 共用。所有拒绝路径都抛 Error 实例，消息带上 id、下标或键路径；保留的兼容回退路径（如果决定保留）要用 Logger 记录。
- 测试（RED 先行与同步调整）：先写 RED：compile({id:'generate-dimesion'}) 应抛 Unknown agent profile；compile({id:'module-mining-dimenson',preset:'insight'}) 应抛错；defaults.policies 中 [{type:'quality_gate'}] 和 [{foo:1}] 应抛 Unsupported agent policy declaration at index 0；Policy 实例和工厂函数仍被放行；register 一个 commandBlacklist 含 RegExp 的 safety 声明应抛错，消息带键路径；含 Date 或 NaN 的声明也应抛错；fanout 定义缺 concurrency，或 strategy 与 concurrency 的 childProfile 不一致，应抛错；scanPipeline 的 params.task='summarise' 应抛 Unknown scan task；analyzeMaxIterations 两处同源。需要同步检查的现有测试：agent-surface-floor 中的 'registers serializable profile definitions…'、'compiles definitions through stage factories…'、agent-lifecycle 中的 override 原始 policy 用例，确认合法输入不受影响；module-mining、generate-stage-lookup 回归通过。补 U51-F11 中编译器的 params.concurrency 覆盖用例（取整，非正数和 NaN 时保持定义值）。
- 风险：宿主 PcvStageNodeMap 二次编译时用 catch {} 吞错，编译期的新错误会被它静默降级到硬编码阶段顺序。宿主当前编译的都是已注册 id，不受影响，但需要告知宿主窗口。“id 写成 preset 名”的兼容写法若被去掉，下游可能有外部调用方受影响（rg 在本仓和宿主中均未发现）。
- 对外影响：visible；需决定：是
- 需要用户回答：是否接受非法 profile id、policy 声明、非 JSON 值和不完整的 fanout 在编译期显式报错？“id 写成 preset 名”的兼容写法是否保留（与待决事项③相关）？

### 2. L8-P02 relation-discovery 整次期限与阶段窗口自洽

- 问题：L8-C03
- 文件：`src/agent/profiles/definitions/relation.profile.ts`, `test/agent-surface-floor.test.ts`
- 改法：把 timeoutMs 提到 540_000（不低于 480_000 再留余量）；maxIterations=28 删掉，或改为中文注释“迭代上限由阶段预算决定”；在 profile 旁说明期限的推导方式。只修复“explore 偏晚结束，synthesize 被整次期限截断”这个窄窗口，不改阶段预算。
- 测试（RED 先行与同步调整）：RED：编译 relation-discovery，对 relationsPipeline 的各个阶段断言：profile 的 timeoutMs ≥ Σ(stage.timeoutMs + 60_000)。可参照 verify 探针。没有需要调整的现有测试。
- 风险：宿主 recipes.ts 后台关系发现的最长时长增加约 2 分钟；不影响结果形状。
- 对外影响：visible；需决定：是
- 需要用户回答：是否接受 relation-discovery 的最长运行时长从 420s 提到约 540s？

### 3. L8-P03 evolution-audit 规模预算进入 evolve 阶段，重试次数与外层期限自洽

- 问题：L8-C03
- 文件：`src/agent/profiles/AgentStageFactoryRegistry.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/definitions/evolution.profile.ts`, `src/agent/profiles/presets/evolutionPreset.ts`, `test/agent-surface-floor.test.ts`
- 改法：注册 evolutionAuditPipeline 工厂：按名取 evolve 和 evolution_gate 两个阶段，把编译器算出的 maxIterations 合并进 evolve.budget，timeoutMs 按规模放大并设上限；evolution.profile.ts 的 strategy 改为 {type:'pipeline', factory:'evolutionAuditPipeline'}。外层期限满足 ≥(1+gate.maxRetries)×(阶段期限+60s)，或者把 gate.maxRetries 下调到与外层期限匹配。把 resolvePolicyDeclarations 中的按 id 公式与工厂合并，变成一个决定点。依赖 P01（同改编译器）。
- 测试（RED 先行与同步调整）：RED：编译 30 条 recipe 的 evolution-audit 后，断言 evolve 阶段 budget.maxIterations=120，且随规模变化；0 条为 10，5 条为 30；外层 timeoutMs ≥ (1+maxRetries)×(阶段期限+60s)。用真实的 AgentService→PipelineStrategy 路径（替换 reactLoop）断言 evolve 收到的 budgetOverride 为规模化的值。同步回归 generate-stage-lookup 和 generate-evolution-handoff（generate-dimension 复用的 evolve 阶段不能被改动）。
- 风险：全量进化审计的耗时上限和 LLM 消耗会增加；必须保证 generateDimensionPipeline 复用的 evolve 阶段保持原值，否则冷启动维度的预算会被意外放大。
- 对外影响：visible；需决定：是
- 需要用户回答：evolution-audit 是按规模放大阶段预算并拉长外层期限，还是保持 600s，只把 gate.maxRetries 下调到可达的次数？

### 4. L8-P04 快速重试改用阶段原提示，门重试才用 retryPromptBuilder

- 问题：L8-C05
- 文件：`src/agent/strategies/PipelineStrategy.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/evaluation/stageBuilders.ts`
- 改法：在 PipelineStrategy.executeAttempt 的 fastRetry 分支，改用已构建的 stagePrompt，前面加一句“上一次尝试超时且未调用任何工具，请直接开始工作/提交”；retryPromptBuilder 只在 phaseResults._retryContext 存在时使用。发一条诊断事件，记录 reason 和 promptSource=stage。insightPreset 和 stageBuilders 不需要改代码，只在注释里写明 retryPromptBuilder 只服务于门重试。这个包的主文件在 strategies 层，需要与该层的审阅结论合并实施。
- 测试（RED 先行与同步调整）：RED（fake runtime）：produce 第一次尝试超时且 0 次工具调用，断言第二次 reactLoop 收到的 prompt 包含 quality_gate 的 AnalysisArtifact 内容和“上次超时”提示，不包含“0 个提交被拒绝”；scan 管线的 produce 同样断言。回归：agent-surface-floor 中 produce 被拒重试提示的用例（约 :1026），以及 analysis-quality-gates。
- 风险：改变了模型在快速重试时看到的提示；严格链不走快速重试，不受影响。
- 对外影响：internal；需决定：否

### 5. L8-P05 删除 produce 阶段对共享 MemoryCoordinator 的全局改写

- 问题：L8-C14
- 文件：`src/agent/profiles/AgentStageFactoryRegistry.ts`, `test/generate-analyze-budget.test.ts`
- 改法：删除 produce.promptBuilder 中的 allocateBudget('producer') 调用，以及只为它存在的 memoryCoordinator 局部变量。runtime 已经按 pipelinePhase 显式传入 mode。
- 测试（RED 先行与同步调整）：RED：同一个 MemoryCoordinator 下有两个 scope，A 先记录静态快照，B 进入 produce 并构建 prompt，断言 A 的预算快照和 surplus 没有变化。回归 generate-analyze-budget。
- 风险：很低；如果有其他调用方依赖 #allocationMode 被切成 producer，测试会暴露。目前没有这样的调用方。
- 对外影响：internal；需决定：否

### 6. L8-P06 AgentService 运行边界：失败日志、期限核算、清理死分支

- 问题：L8-C15
- 文件：`src/agent/service/AgentService.ts`, `test/agent-lifecycle.test.ts`
- 改法：把编译和 build/setFileCache/buildAgentMessage 包进 try/catch (err: unknown)，记录 'profile compile failed' 和 'runtime build failed'（带 trace），然后原样重抛。预检计时，传给 runtime 的 timeoutMs 取剩余预算 max(1, timeoutMs - elapsed)，耗尽时走 preflight timeout 分支，并在诊断里记录 preflightMs。删除 runtimeSourceFor 的冗余 if。canCoordinate 为真而协调器返回空值时，记 warn 并抛 Error。
- 测试（RED 先行与同步调整）：RED：runtimeBuilder.build 抛错时，run() 仍然 reject，且 Logger 收到 runtime build failed；shouldAbort 异步耗时 300ms、timeoutMs=1000 时，runtime 收到的 timeoutMs ≤ 700；伪造协调器返回 null 时，run() 以明确的 Error reject，且 runtime 没有被构建。回归 agent-lifecycle 中关于预检真、挂起、超时的用例。
- 风险：如果异步 shouldAbort 很慢，runtime 拿到的期限会变短，但更符合调用方声明的期限；目前宿主不传异步 shouldAbort。
- 对外影响：internal；需决定：否

### 7. L8-P07 注释校正与类型收紧（insight 注释、builder 注释与 as never、SystemRunContext 返回类型）

- 问题：L8-C16
- 文件：`src/agent/profiles/presets/insightPreset.ts`, `src/agent/profiles/presets/index.ts`, `src/agent/service/AgentRuntimeBuilder.ts`, `src/agent/service/SystemRunContextFactory.ts`, `src/agent/runtime/SystemRunContext.ts`, `src/agent/runs/scan/ScanAgentRun.ts`
- 改法：纯注释修订，加上类型收紧：为 projectSystemRunContext/createSystemContext 声明具体返回接口（systemRunContext: SystemRunContext、scopeId: string 和其余投影字段），删除 ScanAgentRun 的两处 as；为 AgentRuntime 构造参数声明最小结构类型，取代 as never，做不到就就地注明原因。运行时行为和导出名都不变。
- 测试（RED 先行与同步调整）：npx tsc -p tsconfig.json --noEmit 通过即可；回归 agent-lifecycle 的 factory 隔离用例和 scan-run-projection。这个包不需要新的 RED 测试（类型层面的保护由 tsc 承担）。
- 风险：声明的返回接口如果改变了 d.ts 的推导结果，要确认公开签名冻结文件只冻结名称和种类，不受影响。
- 对外影响：none；需决定：否

### 8. L8-P08 runEvolutionAudit 完整性口径对齐与主路径测试

- 问题：L8-C17
- 文件：`src/agent/runs/evolution/EvolutionAgentRun.ts`, `test/agent-surface-floor.test.ts`
- 改法：期望集合改为去重后的 ID，完整性比较和 pending 计算都基于它；发现重复 ID 时输出诊断。修正 collectEvolutionDecisionIds 的注释。如果总控确认 U53-F2 为 confirmed，再在本包内把 projectEvolutionAuditResult 改为按 Recipe 归并计数：proposed 包括 Core 降级的提案，deprecated 只算 immediately-executed。这会改变宿主可见的数值，届时需要单独确认。
- 测试（RED 先行与同步调整）：RED：recipes=[r1,r1] 且 r1 已决策时不抛错；空 recipes 不调用 run；部分决策时抛 runFailure，断言 pending=['r3'] 和 partialResult；proposalSource 出现在 strategyContext.sharedState；existingRecipes 键名与 evolutionGateEvaluator 读取的一致；非 success 时抛错。
- 风险：低；只改了完整性判定口径。若并入 U53-F2，rescan 汇总数字会变小。
- 对外影响：internal；需决定：否

### 9. L8-P09 严格 Plan 错误载体与仓规修正

- 问题：L8-C19
- 文件：`src/agent/runs/plan/PlanAgentRun.ts`, `test/strict-production-chain.test.ts`
- 改法：PLAN_TOOL_FORBIDDEN 改用 runFailure，并在消息中带上工具名；非 PLAN_ 错误包装成 Error 实例后再抛；validateStrictPlanContext 显式拒绝 semanticRepairLimit 大于 2 的值，不再用 Math.min。
- 测试（RED 先行与同步调整）：RED：provider 返回带 toolCalls 的结果时，错误带 partialResult 且消息含工具名；validateReceipt 抛出字符串时，调用方收到 Error 实例；semanticRepairLimit=3 时抛 STRICT_PLAN_CONTEXT_INVALID。回归 plan-agent-run、strict-production-chain。
- 风险：低；semanticRepairLimit 大于 2 原本被静默截断，现在会报错。Core 固定传 2，生产不受影响。
- 对外影响：internal；需决定：否

### 10. L8-P10 关系发现与翻译的 JSON 回退诊断（收敛共享解析器）

- 问题：L8-C07
- 文件：`src/agent/utils/（新增或复用共享 JSON 解析器）`, `src/agent/runs/relation/RelationAgentRun.ts`, `src/agent/runs/translation/TranslationAgentRun.ts`, `test/agent-surface-floor.test.ts`
- 改法：第一步，在 agent/utils 提供 parseJsonObjectWithDiagnostics，返回 {value, strategy, parseError?}，按代码块、全文、括号配平的顺序级联尝试。第二步，relation 改用它：解析失败时在 diagnostics 加 parseError 和 usedFallback，并记录 Logger.warn（不记正文）。这一步是加法，不需要等决定。第三步，translation 区分完全解析、部分字段回退、整体回退，后两种设置 error 并通知观察者（经 observeSafely）。这一步需要决定。PlanAgentRun 的解析器可以后续再迁移。
- 测试（RED 先行与同步调整）：RED：relation 回复是前后带说明文字和多组花括号的文本时，diagnostics.usedFallback=true 且带 parseError，Logger 收到 warn；relation 回复是被截断的 JSON 时同样如此。translation 用例：{summary_en} 的结果 error 包含 missing summaryEn；只翻译了 summaryEn 时 error 包含 missing usageGuideEn；空 reply 或 'null' 时 error 为整体回退；用代码块包裹时正常解析；status 非 success 时保持现有行为。回归 'retains translation fallback when the optional parse observer throws'。
- 风险：translation 设置 error 后，宿主 /translate 会附带 warning，前端可能显示提示。relation 只增加字段。
- 对外影响：visible；需决定：是
- 需要用户回答：是否接受翻译回退时返回 error，使宿主 /translate 附带 warning？关系发现解析失败时，是继续回退为 0 条加诊断，还是改为抛 runFailure？

### 11. L8-P11 扫描入口契约字段修正（onParseError、language、诊断命名）

- 问题：L8-C08
- 文件：`src/agent/runs/scan/ScanRunProjection.ts`, `src/agent/runs/scan/ScanAgentRun.ts`, `src/agent/runtime/AgentRuntimeTypes.ts`, `test/scan-run-projection.test.ts`
- 改法：不需要决定、可以先做：FileCacheEntry 增加可选 language，toScanFileCache 透传它；collectScanRecipeCallCount 改名为 knowledgeCallCount，旧键保留一个过渡期并标 deprecated；删除恒为 null 的 parseError 诊断字段。需要决定的部分：方案 a 在回退分支用 observeSafely 调用 onParseError，并由 Agent Logger 记录诊断；方案 b 给 onParseError 加 @deprecated，跨仓删除宿主传参。
- 测试（RED 先行与同步调整）：RED：toScanFileCache 保留 language；0 次 submit 和 submit 被拒这两种回退，方案 a 下 onParseError 各调用一次，有 created 回执时不调用，观察者抛错时仍返回 fallback；诊断中有 knowledgeCallCount。回归 scan-run-projection（12 例）、scan-run-production-integration。
- 风险：方案 a 下宿主日志会开始出现 warn（运维可见）；方案 b 需要宿主同步改动。
- 对外影响：public-api；需决定：是
- 需要用户回答：扫描的 onParseError 是复活为回退告警，还是废弃并删除宿主传参（待决事项②）？

### 12. L8-P12 严格 Plan 修复链：显式可修复白名单，修复轮携带父输出

- 问题：L8-C06
- 文件：`src/agent/runs/plan/PlanAgentRun.ts`, `test/strict-production-chain.test.ts`, `test/plan-agent-run.test.ts`
- 改法：登记可修复 PLAN_* 白名单（来源由决定确定：Core 导出，或 Agent 常量并注明出处 coldStartProductionPlan.ts），非白名单的原样抛出；JSON 或形状非法时进入同一修复预算，并写入 lineage.repairs；修复轮附上父 intent 的规范化 JSON，指令要求最小修改；本地 PLAN_UNKNOWN_FROZEN_QUERY 带上定位信息。依赖 P09（同一文件，先修错误载体）。
- 测试（RED 先行与同步调整）：RED：validateReceipt 抛出 PLAN_SCALE_UNSUPPORTED 时只调用一次 LLM，原错误码透传；第一次输出是截断的 JSON 时进入修复，lineage 记录结构修复；修复轮的 message.content（或 history）包含父输出中的唯一标记；仍然最多修复两次。需要同步调整 strict-production-chain 中关于第三次拒绝和本地冻结查询修复的断言。
- 风险：prompt 内容变化会影响宿主冻结的 promptHash 和评估基线；白名单如果和 Core 不同步，会把可修复的错误漏判为不可修复。
- 对外影响：visible；需决定：是
- 需要用户回答：白名单的归属（待决事项⑤）；修复 prompt 改变后，promptHash 基线怎么处理；JSON 或形状非法是否占用修复预算。

### 13. L8-P13 模块挖掘上下文去冗余

- 问题：L8-C18
- 文件：`src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `src/agent/runs/module-mining/ModuleContextAssembler.ts`, `src/agent/coordination/AgentRunCoordinator.ts`, `test/module-context-assembler.test.ts`, `test/module-mining-agent-run.test.ts`
- 改法：父 content 改成简短的任务描述；coordinator 在 contextMap 存在时不再列出全量 ownedFiles。可以顺带把三处 moduleIdOf 收敛为一个内部函数（职责调整第 9 条）。coordinator 属于协调层，需要与该层的审阅合并实施。
- 测试（RED 先行与同步调整）：RED：父 run 的 message.content 不含 projectFacts 的 JSON；一个 300 个文件的单目录模块，child guide 中文件路径行数不超过 40 加计数行。同步更新涉及 guide 文本的快照和断言。
- 风险：改变 child 的首轮提示，可能影响挖掘质量，建议跑一次 scripts/eval-mining.mjs 做对照（只读 dist 时注意不要重建宿主正在使用的 dist）。
- 对外影响：internal；需决定：否

### 14. L8-P14 模块挖掘宿主 budget 语义落定

- 问题：L8-C04
- 文件：`src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `test/module-mining-agent-run.test.ts`
- 改法：方案 a：从 execution.budgetOverride 中移除 budget，只保留在 params/promptContext，JSDoc 写明它不约束 child，对未执行的字段记诊断，把测试改成反映真实语义。方案 b：把能识别的字段映射进各模块的 _computedBudget，不能识别的记诊断。和 P15 一样会改 execution 的组装，建议在 P15 抽出 buildSystemTaskRunInput 之前或同时进行。
- 测试（RED 先行与同步调整）：RED：方案 a 下，child execution 不含 budgetOverride，且有一条 'host budget not enforced' 诊断；方案 b 下，在真实 pipeline 中断言 analyze 阶段预算来自宿主字段。改写 test/module-mining-agent-run.test.ts:162 的“preserving full per-child budget”用例。
- 风险：方案 b 会改变宿主可见的挖掘规模和费用；方案 a 不改变实际行为。
- 对外影响：cross-repo；需决定：是
- 需要用户回答：宿主的模块挖掘 budget 只作提示（a），还是真正约束 child（b）？

### 15. L8-P15 run helper 与任务上下文透传取消和期限

- 问题：L8-C01
- 文件：`src/agent/runs/（新增内部 buildSystemTaskRunInput）`, `src/agent/runs/module-mining/ScopedModuleMiningAgentRun.ts`, `src/agent/runs/evolution/EvolutionAgentRun.ts`, `src/agent/runs/relation/RelationAgentRun.ts`, `src/agent/runs/scan/ScanAgentRun.ts`, `src/agent/runs/plan/PlanAgentRun.ts`, `src/agent/runs/translation/TranslationAgentRun.ts`, `src/agent/tasks/AgentTaskHandlers.ts`, `test/module-mining-agent-run.test.ts`, `test/plan-agent-run.test.ts`, `test/agent-surface-floor.test.ts`
- 改法：抽出内部的 buildSystemTaskRunInput({profileId, params, message, context, execution})，用 stripUndefined 合并 abortSignal/shouldAbort/timeoutMs 和各 helper 已有的 execution 字段；各 helper 增加这三个可选入参；TaskContext 增加 signal?，taskDiscoverAllRelations 透传给 runRelationDiscovery，AI 直调也透传 abortSignal。中止路径沿用 coordinator/AgentService 现有的 aborted 诊断，helper 里不新增静默分支。模块挖掘优先。宿主接线另由宿主窗口执行。
- 测试（RED 先行与同步调整）：RED：(a) 传入已 aborted 的 signal 时，没有任何 child 启动，helper 以 runFailure 抛出，status 为 aborted；(b) 第 1 个 child 完成后 shouldAbort 返回 true，后续 child 为 child-run-aborted，父结果不是 success；(c) 不传信号时 execution 只含 budgetOverride（回归）；plan、evolution、relation、scan、translation 各断言一次信号原样透传到 execution（toMatchObject）。test/plan-agent-run.test.ts:105 的现有断言不需要改。
- 风险：只改 Agent 时生产行为不变；公开入参类型扩展后，如果有 d.ts 快照需要同步。宿主接线前，宣称“可取消”会造成误解，回填时必须写清楚。
- 对外影响：cross-repo；需决定：是
- 需要用户回答：是否批准公开入参扩展？是否授权宿主 ../Alembic 为 daemon job、/translate、/agent/task 建立取消通道？

### 16. L8-P16 DAG 任务面退役或重接线

- 问题：L8-C10, L8-C20, L8-C21
- 文件：`src/agent/tasks/AgentTaskHandlers.ts`, `src/agent/tasks/index.ts`, `config/agent-public-api-signatures.json`, `test/task-tool-outcomes.test.ts`, `test/contract-surface.test.ts`
- 改法：退役路线：先做导入扫描，并说明替代入口（或明确说明没有替代）；删除 4 个死任务和 mock 分支（事项③）；guard_full_scan 随之删除，L8-C20 因此取消；同步更新签名冻结文件和 contract-surface；宿主 ai.ts 删除 DAG 条目和 capabilities 广告（跨仓）。重接线路线：先接上真实入口，再修 C10 中依附的 F4/F5/F8，把 C20 改为抛错，C21 改为显式注入 aiAvailable。
- 测试（RED 先行与同步调整）：退役路线：RED 是 contract-surface 断言这 4 个导出已不存在，task-tool-outcomes 中相关用例同步删除；代表性验证是宿主 /agent/task 只剩保留的任务。重接线路线：真实 ToolRouterAdapter 下每个任务都能成功；AI 判定 'Duplicate.' 时归一化为 DUPLICATE；guard 建议解析失败时为 null 并记日志；45 个候选截断时返回 truncated=25；guard 缺 code 时抛错。
- 风险：退役会改变公开面（451 个绑定将减少）和宿主 HTTP 能力列表；重接线需要指定 Core 或宿主的真实工具，范围超出本层。
- 对外影响：cross-repo；需决定：是
- 需要用户回答：待决事项②和③：tasks 子路径整体退役，还是重新接线？如果退役，taskDiscoverAllRelations 是否一并退役（宿主 recipes.ts 直接用 runRelationDiscovery）？

### 17. L8-P17 公开面收窄与无读取声明清理

- 问题：L8-C09, L8-C11, L8-C12, L8-C13
- 文件：`src/agent/service/AgentRunContracts.ts`, `src/agent/profiles/presets/types.ts`, `src/agent/profiles/definitions/generate.profile.ts`, `src/agent/profiles/definitions/module-mining/ScopedModuleMiningProfile.ts`, `src/agent/profiles/definitions/signal.profile.ts`, `src/agent/profiles/definitions/index.ts`, `src/agent/profiles/AgentProfileCompiler.ts`, `src/agent/profiles/presets/chatPreset.ts`, `src/agent/profiles/presets/insightPreset.ts`, `src/agent/profiles/presets/evolutionPreset.ts`, `src/agent/coordination/AgentRunCoordinator.ts`, `src/evaluation.ts`, `src/agent/runs/index.ts`, `src/agent/runs/evolution/EvolutionAgentRun.ts`, `src/agent/service/SystemRunContextFactory.ts`, `config/agent-public-api-signatures.json`, `test/contract-surface.test.ts`
- 改法：拆成两步提交。第一步不需要决定：给 abortPolicy、responseShape、serviceKind、lifecycle、projection、memory 加中文注释，说明它们的实际语义或“不生效”；override 路径的 serviceKind 改用 serviceKindForPreset；deprecated 时发警告；删除 module-mining 的 persona.system；删除 runs/index 的冗余再导出和 SystemRunContextFactory 的 default 导出；修正 collectEvolutionDecisionIds 的注释；删除 signal-analysis 的 auto 特判。第二步在事项②决定后：删除 abortPolicy 和 fanout 模板的重复字段、StrategyConfig 的死字段、responseShape、AgentProfile、memory 块及其空传递、signal-analysis profile、evaluation 中重复的 11 个绑定、project()，同步更新签名冻结文件。这个包排在最后，因为它依赖 P01（fanout 校验）、P11、P16 的决定结果，而且只做删除，不阻塞其他包。
- 测试（RED 先行与同步调整）：第一步：RED 是 {basePreset:'chat'} 与 {preset:'chat'} 编译出的 serviceKind 一致；lifecycle 为 deprecated 时发出 Logger 警告；同层排队的 child 被中止（锁定 stop-new 语义）。第二步：更新 contract-surface 和签名冻结文件；改动 BUILTIN_PROFILES 相关测试；确认 entrypoint-effects 通过；跑 npm run lint:layer-contract 和签名探针（只读命令，不要运行 build）。
- 风险：第二步会改变公开类型、PRESETS 值形状和导出绑定，宿主 ai.ts 的 PRESETS 投影要回归；如果第一步删除 persona.system 时误改成 description，会改变无 systemPrompt 阶段的提示。
- 对外影响：public-api；需决定：是
- 需要用户回答：待决事项②：本包第二步列出的类型字段、profile、重复出口和方法，是否一并删除？

## 未定发现

- U54-F1（uncertain，核实后 low，src/agent/service/AgentService.ts:359）：inferErrorStatus 按错误消息子串（timeout/abort/denied）归类终态，这个机制是真的（探针 4/4 通过）。但审阅者给的可达路径在生产中不成立：AgentEventBus.request 没有调用方，'Access denied' 来自工具结果而不是 execute 抛错。还缺的证据：生产中 runtime.execute 抛出消息含这些子串的普通 Error 的真实路径（如 provider SDK 或 Core 工具错误），以及宿主 isRecoverableProducerTimeoutIssue 因此误判的样例。补齐前只作为加固项：改用 AgentExecutionTimeoutError、AbortError 或 abortSignal.aborted 做结构化分类，并在诊断里记录 service_error_classified。
- U53-F2（汇总列表为 unverified，votes 为空；但 verify/U53-F2--combined.json 的结论是 confirmed/medium/visible）：projectEvolutionAuditResult 逐调用计数，门控按 Recipe 归并，探针显示同一组调用投影为 proposed=4、skipped=2，而门产物三类合计只有 3。审阅者“Core 降级的提案应算 deprecated”这一点被驳回，降级提案计入 proposed 符合宿主和 Core 语义。需要总控核对状态合并，确认后并入修复包 P08（按 Recipe 归并计数，返回数值的语义会变，宿主可见）。
- U53-F8（汇总列表为 unverified；verify/U53-F8--combined.json 的结论是 confirmed/low/cross-repo）：决策不完整时宿主漏计已落库的提案。归因已修正为宿主 IncrementalRescanWorkflow 的 catch 没有消费 err.partialResult；Agent 侧只需在 JSDoc 写明可以用 projectEvolutionAuditResult(partialResult) 还原。需要总控核对状态，并决定是否交给宿主窗口处理。

## 待决问题

1. 待决事项②（公开面收窄）：tasks 子路径的 4 个死任务（以及宿主 DAG 条目和 capabilities 广告）是否退役？signal-analysis profile、evaluation/production 重复的 11 个绑定、SystemRunContextFactory.project()、responseShape/AgentProfile/serviceKind/lifecycle/projection/memory/abortPolicy 等无读取字段，以及扫描的 onParseError，是删除还是保留并注释？
2. 取消通道（跨仓）：是否批准 run helper 和 TaskContext 扩展可选的 abortSignal/shouldAbort/timeoutMs？是否授权宿主 ../Alembic 为 moduleMining/rescan daemon job、/translate、/agent/task 建立 AbortController？只改 Agent 不会改变生产行为。
3. 模块挖掘的宿主 budget 只作提示字段（不改规模），还是要真正约束 child 运行（规模和费用会变）？
4. 严格 Plan：可修复 PLAN_* 白名单由 Core 导出还是 Agent 登记（待决事项⑤）？修复轮带入父输出后，promptHash 基线怎么处理？JSON 或形状非法是否占用修复预算？
5. profile 编译 fail-fast：是否保留“id 写成 preset 名”的兼容写法（待决事项③）？宿主 PcvStageNodeMap 的 catch {} 是否同步补日志？
6. 宿主可见的时长和预算：relation-discovery 期限提到约 540s；evolution-audit 按规模放大阶段预算并调整外层期限或 gate 重试次数。这两项是否接受？
7. 翻译回退时返回 error，使宿主 /translate 附带 warning，是否接受？关系发现解析失败时，是回退加诊断，还是抛错？
8. guard_full_scan 缺参由 200+error 改为错误响应，是否先做？如果该任务会被退役，就取消这项改动。
9. 待决事项③：是否删除 taskDiscoverAllRelations 中读取宿主私有 _aiProviderManager 的 mock 分支？
10. 请总控核对状态：U53-F2、U53-F8 在汇总列表中是 unverified，但 verify 目录的记录已是 confirmed（分别为 medium/visible、low/cross-repo）。确认后，U53-F2 并入 P08；U53-F8 主要交给宿主窗口，Agent 侧只补 JSDoc。
11. 交给宿主窗口的跨仓观察（只读记录，不在本仓处理）：/summarize 超时但已有 created Recipe 时返回 400，客户端拿不到 id；AiScanService/ModuleService 缓存了 aiDependent 单例，AI 热重载后预算按旧模型计算；DimensionRuntimeBuilder 重复组装 system run 上下文，默认值可能与 SystemRunContextFactory 漂移；IncrementalRescanWorkflow 的 catch 没有消费 err.partialResult。
12. P04 和 P13 的主改动分别在 strategies 层（PipelineStrategy）和 coordination 层（AgentRunCoordinator），需要总控与这两层的汇总结论合并排期，避免重复修改。
