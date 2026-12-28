# L4-tools-runtime 层汇总审阅（2026-10-01）

> 只读审阅汇总：输入为 U11–U18 八个单元的逐文件记录和核实投票。结论以当前 main（HEAD d08f8f6）代码为准，关键 high 发现已抽查源码复核。没有修改仓库文件。

## 概述

L4-tools-runtime 共 58 个文件（U11–U18），覆盖 src/tools/runtime 下的注册表与参数校验、可用性/准入、ToolRouter 与宿主适配器、读视图缓存、终端输出压缩、7 个原生工具 handler（code/evidence/terminal/graph/memory/meta/knowledge）以及 toolsets 能力声明。分层方向正确：只依赖 #tools/kernel、#shared 与 @alembic/core 子路径，没有反向依赖 agent。唯一生产链路为宿主 AgentModule → ToolRouterAdapter/RuntimeCapabilityCatalog → ToolRouter.explain/execute → handler；准入、取消、排队撤权等上一轮已修的主链仍成立。共 99 条发现：95 条 confirmed，4 条 refuted（U11-F2 深度槽 file:line 是 Core reviewRecipeDepth 的接地输入；U11-F6 两条 schema 投影走同一实现；U12-F11 exclusive 屏障已有测试；U18-F2 进化门在生产不可达），无 uncertain。confirmed 发现按根因合并为 47 条问题：high 4 条、medium 24 条、low 19 条。四条 high：(1) Evolution 只读 allowlist 可被 `node 脚本 --test`、`--import/--require`、写类参数与路径限定同名可执行文件绕过，而宿主沙箱是 project-write；(2) 风格修复子调用只给模型看 markdown 前 1800 字却整体替换正文，且只按违规条数减少采纳，长正文会被截断入库或把可入库候选变成硬拒；(3) knowledge.manage 没有操作级权限，Evolution 智能体可直接 approve/publish/update/reject；(4) code.search 多 pattern 时一个常见词输出超 2MB 就整体 break，后续 pattern 不执行且诊断不说明。medium 集中在：可用性快照与 handler 拒绝条件漂移、router 截断/异常无诊断、trust 元数据语义颠倒、DeltaCache 插删行时 diff 膨胀、terminal 写盘后搜索缓存陈旧、压缩器在预算内也丢正文、多个 parser 在真实格式下给出错误事实、终端输出两次截断、code.write 保护路径可绕过、code.read 降级/部分结果报成完整成功、adapter 的 profile 证据引用与事实 provenanceRefs 脱节、三套有界来源读取换行语义不一、知识提交输入被静默改写（knowledgeType、标题前缀）、拒绝止损计数遗漏、Core merged 结果被折叠成无日志的 processed、SOUL.md 在生产中静默缺失。修复组织为 38 个可独立提交的包，按“注释/死代码 → 可用性与路由契约 → 缓存 → 终端安全 → 压缩器 → 终端 handler → code handler → 证据/图谱/记忆 → 知识提交链 → 知识管理与权限 → toolsets → 待决事项与跨仓”排序；其中 9 个包不涉及公开面或宿主可见行为，可直接实施（含 high 级的风格修复保真包）；29 个包需要用户决定或确认，其中多数是“纯纠错但宿主可见”的输出变化，建议用户批量授权。

问题分布：high 4 条，medium 24 条，low 19 条；修复包 38 个，其中可直接实施 9 个。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 原生工具注册表与参数契约 | `registry.ts`<br>`parameters.ts`<br>`recipeProductionContract.ts` | 7 个原生工具 22 个动作的 summary/description/参数 JSON schema/handler 绑定/cache/concurrency/risk/maxOutputTokens 单源；从 Core DEPTH_DIMENSIONS 渲染 note_finding 深度槽；轻量 schema 投影与维度 submit 模型变体；parameters.ts 用 Ajv strict 做运行期参数形状校验（含维度 submit 执行变体与有界编译缓存）；recipeProductionContract.ts 是所有 knowledge.submit 表面共享的 retrievalProfile/coreCode 提示约定。 | 公开（tools/runtime 子路径）：TOOL_REGISTRY、DEPTH_SLOT_PROPS、DEPTH_SLOT_KEYS、generateLightweightSchemas 等 registry 值；内部：validateToolParameters、DIMENSION_SUBMIT_REQUIREMENT_NOTE、applyDimensionSubmitSchemaVariant、RECIPE_PRODUCTION_PROFILE_PROMPT。 | router.ts（查 spec、参数预检）、availability.ts（动作名与枚举）、RuntimeCapabilityCatalog（querySchemas）、RuntimeCapability（promptFragment）、AgentRuntime（维度变体、直呼 note_finding schema）、insightProducer/scanPrompts/Conversation/GenerateProduce（共享提示）。 | #tools/kernel（ToolSpec/ToolAction 类型、selection 投影）、各 handler 模块、@alembic/core（DEPTH_DIMENSIONS）、ajv。 | minor-issues |
| M2 可用性、授权视图与准入回执 | `availability.ts`<br>`selection.ts`<br>`admission.ts` | availability.ts 按宿主注入对象的方法事实生成稀疏 ToolAvailabilitySnapshot（actions、参数分支枚举、unavailable 原因）；selection.ts 把宿主快照一次性读取校验成冻结视图，并基于授权集与稀疏约束生成不可变 registry 视图；admission.ts 把 explain 的拒绝裁决统一成 not-started 的 ToolResult。不执行服务、不替代 Core/actor 业务权限。 | describeToolAvailability（经 ToolRouter.describeAvailability 静态出口公开）；readToolAvailability、createToolRegistryView、projectRegistrySchemas（内部）；toolAdmissionFailure（内部）。 | 宿主 ../Alembic/lib/tools/ToolContextFactory.ts（每次查询/执行重读可用性）、AgentModule（RuntimeCapabilityCatalog availability 绑定）；router.ts（准入、handler 视图）；RuntimeCapabilityCatalog；AgentRuntime.ts:750（tool_host_unavailable 诊断）与 SystemPromptBuilder（未接线说明）读取 unavailable。 | M1 registry、#tools/kernel（toolSelection/availability 类型）。 | minor-issues |
| M3 路由执行与宿主适配 | `router.ts`<br>`adapter/ToolRouterAdapter.ts`<br>`adapter/RuntimeCapabilityCatalog.ts`<br>`adapter/index.ts`<br>`index.ts` | ToolRouter 是内置工具调用的唯一执行入口：静态准入 explain、参数解析、single/exclusive 并发调度与取消出队、获得 slot 后实时重检、构造 handler 只读 registry 视图、调用 handler 并按 maxOutputTokens 截断字符串输出。ToolRouterAdapter 把 ToolRouter 适配到 kernel ToolRouterContract（请求→ToolResultEnvelope，含 cache/diagnostics/trust/显示归一、取消与父调用关联、releaseScope 转发）。RuntimeCapabilityCatalog 用同一可用性快照同时产出模型 schema 与有效动作集。index.ts 是 @alembic/agent/tools/runtime 公开出口。 | 公开：ToolRouter、RouterConfig、ToolRouterAdapter、RuntimeCapabilityCatalog、ToolContextFactoryContract/ToolContextProviderContract 类型，以及 cache/compressor/toolsets 的再导出与 kernel 契约类型、ok/fail/estimateTokens。 | 宿主 AgentModule.ts:36/65（catalog 与 toolRouter 单例）、../Alembic/lib/http/routes/ai.ts:623-696（HTTP 直调）、ToolScopeResources/ToolContextFactory（类型与缓存类）；Agent 侧 runtimeBridge.ts、AgentRuntime.ts:2214-2250。 | M1、M2、#tools/kernel（result/presenter/request）、各 handler（经 registry）。 | needs-fix |
| M4 读视图缓存 | `cache/DeltaCache.ts`<br>`cache/SearchCache.ts`<br>`cache/index.ts` | DeltaCache：按路径保存读取版本指纹与内容的有界 LRU，区分仅指纹（写前新鲜度门）与模型已完整看过（unchanged/delta 基线）。SearchCache：按不透明字符串键缓存搜索结果的有界 LRU。二者生命周期由宿主 ToolScopeResources 按 run×owner×view 管理。 | 公开类：DeltaCache（check/set/get/forgetFullRead 等）、SearchCache（get/set/clear/has/makeKey）及条目类型；经 kernel 的 DeltaCacheLike/SearchCacheLike 注入 handler。 | handlers/code.ts（读路径、写后刷新、写前门、搜索读写）；宿主 ../Alembic/lib/tools/ToolScopeResources.ts:54（每个 view new DeltaCache(200)/SearchCache(100)）。 | node:crypto（md5）。 | needs-fix |
| M5 终端输出压缩 | `compressor/OutputCompressor.ts`<br>`compressor/index.ts`<br>`compressor/strip.ts`<br>`compressor/parsers/GitDiffParser.ts`<br>`compressor/parsers/GitLogParser.ts`<br>`compressor/parsers/GitStatusParser.ts`<br>`compressor/parsers/GrepParser.ts`<br>`compressor/parsers/LintOutputParser.ts`<br>`compressor/parsers/PackageParser.ts`<br>`compressor/parsers/TestOutputParser.ts`<br>`compressor/parsers/TreeParser.ts`<br>`compressor/parsers/index.ts` | 按命令前缀把 terminal.exec 的 stdout 交给 8 个专用 parser，stderr 原样保留；parser 返回 null 或复合命令时走 ANSI 清理加重复行折叠；最后按 tokenBudget*4 字符头尾截断。不执行命令，不决定预算来源。 | 公开：OutputCompressor（compress/compressSync）、8 个 parse*Output 别名、cleanOutput、truncateOutput（冻结公开面，宿主只用 OutputCompressor）。内部：stripAnsi、collapseRepeats。 | 宿主 ToolContextFactory.ts:104/120 构造并注入 ctx.compressor；handlers/terminal.ts compressOutput（唯一调用点）；test/tool-output-compression.test.ts。 | @alembic/core/logging（fallback 诊断）。 | needs-fix |
| M6 代码与证据 IO handler | `handlers/code.ts`<br>`handlers/evidence.ts` | code.ts：code.search（ripgrep、进程级 fallback、取消/超时、输出预算投影、读视图内 searchCache 失效代数）、code.read（单文件/批量、区间、≤500 行全文、>500 行骨架或头尾预览、deltaCache 可见性与写前指纹）、code.outline、code.structure、带新鲜度门与保护路径的 code.write。evidence.ts：证据台账只读 get（含 @start-end 子区间，最多 120 行）与 search。 | 模块内 handle(action, params, ctx)，只经 registry 绑定、不在公开面。 | registry（CODE_SPEC/EVIDENCE_SPEC）→ ToolRouter.execute；EvidenceCapture/EvidenceCollector 读取其结果形状（mode、incomplete 等）；宿主经 ToolRouterAdapter 与 HTTP 直通入口间接调用。 | M4 缓存（经 kernel Like 接口）、#shared/projectPath、宿主注入的 astAnalyzer、ctx.runtime.evidenceLedger、rg 可执行文件。 | needs-fix |
| M7 终端执行与命令安全 | `handlers/terminal.ts`<br>`handlers/terminalSafety.ts` | terminal.ts：命令/cwd 校验、调用 terminalSafety 预检、无沙箱执行器时 fail-closed（仅 allowUnsandboxedTerminal 时降级 plain exec 并标注）、137 与执行器抛错时保留部分输出、输出压缩、审计。terminalSafety.ts：危险命令正则预检加 shell 词法器按命令位置检查禁用可执行文件与 rm 递归强删；capability 级只读 allowlist（禁 shell 元字符、bin 白名单、写类参数黑名单、git/npm/tsc/node/biome 子命令约束）。 | terminal handle（内部）；checkTerminalCommandSafety、checkTerminalCommandAllowlist（被 agent 层 accessGates 使用），DENIED_BINS/detectDangerousShellPayload/containsShellMeta 导出但无外部消费者。 | registry TERMINAL_SPEC（maxOutputTokens=4000）；src/agent/runtime/toolPipeline/accessGates.ts:160-169（按 loopCtx.capabilities 预检 allowlist）；宿主 ToolContextFactory 注入 SandboxExecutorBridge（project-write）、auditLog、compressor。 | M5 压缩器（经 OutputCompressorLike）、strip.ts（stripAnsi）、宿主 sandboxExecutor。 | needs-fix |
| M8 图谱、记忆与元工具 handler | `handlers/graph.ts`<br>`handlers/memory.ts`<br>`handlers/meta.ts` | graph：overview/query 按 query type 选宿主端口方法并顺序回落，备用端口时打 GRAPH_QUERY_FALLBACK。memory：save/recall 读写 sessionStore；note_finding 校验 evidenceRefs、展开台账并拼接深度槽后交给 MemoryCoordinator；get_previous_evidence 检索前序维度证据。meta：tools 自省收窄后的注册表视图；plan 存计划；review 统计会话提交。 | 模块内 handle(action, params, ctx)，只经 registry 绑定。 | registry（GRAPH/MEMORY/META_SPEC）；宿主 ProjectGraphPorts（projectGraph/codeEntityGraph）、ToolScopeResources.sessionStore、runtime.memoryCoordinator；availability.ts 按同一方法表判定可用。 | #tools/kernel 端口类型、M1（DEPTH_SLOT_PROPS）、宿主注入服务。 | minor-issues |
| M9 知识工具入口、查询与管理 | `handlers/knowledge.ts`<br>`handlers/knowledge/queries.ts`<br>`handlers/knowledge/management.ts`<br>`handlers/knowledge/contracts.ts`<br>`handlers/knowledge/operation.ts` | knowledge.ts 先检查取消再把五个 action 分派到子模块；queries 实现 search/prime/detail 只读投影；management 实现 knowledge.manage 全部操作（approve/publish 走 Core readiness+publish，reject/update/score/validate 走 knowledgeManagement 或 legacy knowledgeRepo，review 走 staging，evolve/deprecate/skip_evolution 走 ProposalGateway）；contracts 是来源常量与端口别名；operation 提供取消辅助与 KNOWLEDGE_MUTATION_COMPLETED_AFTER_ABORT 诊断。 | 模块内 handle/handleSearch/handlePrime/handleDetail/handleManage；AGENT_RUNTIME_SOURCE、LEGACY_IDE_AGENT_SOURCE、DimensionMetaLike 等内部类型；abortedKnowledgeResult、completedMutationMeta。 | registry KNOWLEDGE_SPEC；唯一授予 manage 的能力 toolsets/Evolution.ts；宿主 KnowledgeServiceAdapter（searchEngine/knowledgeRead）、knowledgeManagement、recipeGateway、stagingManager、proposalGateway。 | #tools/kernel 知识端口、@alembic/core（readiness、EvolutionPolicy 语义）、M10 input.ts（validateManagementInput）。 | needs-fix |
| M10 知识提交流水线 | `handlers/knowledge/submission.ts`<br>`handlers/knowledge/authoring.ts`<br>`handlers/knowledge/input.ts`<br>`handlers/knowledge/submissionResult.ts`<br>`handlers/knowledge/sessionState.ts`<br>`handlers/knowledge/sources.ts`<br>`handlers/submitEvidenceExpansion.ts`<br>`handlers/recipeAuthoringGate.ts`<br>`handlers/recipeProductionAdapter.ts` | knowledge.submit 端到端：submission 编排（gateway 检查→参数预检→prepareSubmission→最终取消检查→Core createOrStage→结果映射）；authoring 是写入前准备流水线（同标题止损、证据展开/回推、EVIDENCE_REFS_REQUIRED、来源净化、Core prepare、权威门禁、graphRefs 注入、waiver、风格修复子调用、软违规 advisory、硬拒反馈与止损）；input 做廉价结构校验与候选组装（也为 manage 提供 validateManagementInput）；submitEvidenceExpansion 做台账 ID 展开、手写来源矫正、候选提示与风格修复子调用；recipeAuthoringGate 向 Core validateAgainst 注入 in-process fs 来源解析端口；recipeProductionAdapter 把提交转成 Core CreateRecipeItem 并约束 coreCode；submissionResult 处理 created 之后的 readiness/会话记录/投影；sessionState 提供会话计数盒；sources 提供裸路径规范化、修复提示与门禁薄封装。 | 模块内 handleSubmit、prepareSubmission、completeCreatedSubmission、buildSubmissionInput、validateSubmitParams、expandEvidenceRefsForSubmit、inferEvidenceRefsFromSources、sanitizeSubmissionEvidence、buildEvidenceCandidatesHint、repairStyleViolations、createInProcessSourceRefResolver、prepareRecipeProductionItem、sessionCounterBox 等，均不在公开面。 | knowledge.ts（submit 分支）；Agent 侧 submissionLedger.ts、toolOutcomes.ts、PipelineStrategy.ts（读取 status/id/readiness 与会话计数）；scripts/lib/mining-eval-core.mjs（修复层命中率）；宿主经 GenerateProduce/ScanProduce/Conversation 能力间接调用。 | @alembic/core（RecipeProductionPort、validateAgainst、styleWaiver、readiness）、ctx.runtime.evidenceLedger、ctx.aiProvider（修复子调用）、#shared/projectPath。 | needs-fix |
| M11 能力声明（toolsets） | `toolsets/Capability.ts`<br>`toolsets/CapabilityRegistry.ts`<br>`toolsets/RuntimeCapability.ts`<br>`toolsets/Conversation.ts`<br>`toolsets/Evolution.ts`<br>`toolsets/GenerateAnalyze.ts`<br>`toolsets/GenerateProduce.ts`<br>`toolsets/ScanAnalyze.ts`<br>`toolsets/ScanProduce.ts`<br>`toolsets/System.ts`<br>`toolsets/index.ts` | Capability 叶子基类（打破 agent↔tools 循环）与名称→构造器的全局注册表；RuntimeCapability 从 allowedTools 自动生成 tools/promptFragment/toDef；7 个场景能力声明各阶段可用工具动作、命令 allowlist 与提示片段。 | 公开：Capability、CapabilityRegistry（经 agent/index）、RuntimeCapability 与 7 个能力类（经 tools barrel 与 tools/runtime 子路径）。 | AgentRuntimeBuilder（按 preset 创建）、AgentRuntime（阶段覆盖、instanceof、钩子）、SystemPromptBuilder、AgentStageFactoryRegistry、insight/chat/evolution preset、accessGates（commandAllowlist.bins）。 | M1 registry（TOOL_REGISTRY、RECIPE_PRODUCTION_PROFILE_PROMPT）、#tools/kernel（normalizeToolActions）、node:fs（SOUL.md）。 | minor-issues |

（文件列中省略了公共前缀 `src/tools/runtime/`。）

### 模块备注

- **M1 原生工具注册表与参数契约**：schema 编译失败被吞并归类为模型 TOOL_CALL_INVALID（U11-F3）；头注释“新增动作只需加一行”已过时（U11-F7）；note_finding 在 registry 与 AgentRuntime.buildDirectNoteFindingSchema 有两份约束不同的 schema（未核实观察）；TOOL_REGISTRY/DEPTH_SLOT_PROPS 为可变导出对象。22 个动作 schema 在 base 与 dimension-submit 两种变体下均可被 Ajv strict 编译（探针确认），但没有守护测试。
- **M2 可用性、授权视图与准入回执**：快照与 handler 实际拒绝条件漂移：terminal.exec 无沙箱执行器时 handler 必拒但仍被广告（U11-F1）；meta.review 依赖 sessionStore 却不收窄（U11-F5/U15-F14）；knowledge.search 的 kind 剔除不产出 unavailable 条目（U11-F4）。availability 硬编码工具/动作名，与 registry 之间没有守护测试；graph.ts 的 queryReaders 与 availability 的 graph 分支是同一张方法表的两份拷贝。selection.ts 本身健康。
- **M3 路由执行与宿主适配**：字符串截断不设 degraded/warning（U12-F4）；handler 抛错与宿主 create/getAvailability 抛错无诊断码（U12-F7）；trust 元数据把文件内容/终端输出标为 internal、不含不可信文本，只给失败结果标不可信，语义颠倒（U12-F5）；cache.hit 依赖 handler 从不设置的 _meta.cached（U12-F6）。executeParallel/getSchemas 无生产调用者（U12-F9，待决事项②）。一次 Adapter.execute 内 explain 跑三次、每次深拷贝整张 registry 视图（性能观察）。宿主构造 Adapter 时不传 capability，router 内 commandAllowlist 分支在生产未接线，终端 allowlist 实际由 agent 层 accessGates 与 terminal.ts 两处执行。
- **M4 读视图缓存**：逐位置 diff 在插入/删除一行时膨胀为全文两倍并触发截断（U12-F1）；不可见条目也保存整文件内容（U12-F3）；指纹在 DeltaCache 与 code.ts 各实现一份（U12-F8）；SearchCache 的失效代数（WeakMap generation）实际住在 code.ts 且只随 code.write 递增，terminal.exec 写盘后返回陈旧匹配（U12-F2）。缓存类只是容器，失效与可见性语义由 code.ts 定义，属于职责错位。makeKey/has/createdAt 无生产使用且 makeKey 键维度与真实键不一致（U12-F10，待决事项②）。
- **M5 终端输出压缩**：预算内也用 parser 摘要替换原文（git diff 正文全丢、无“已摘要”标记）且 generic 路径预算内也折叠重复行（U13-F1/F14）；多个 parser 在常见真实格式下给出错误事实或丢明细（git status 人类格式、' A'、diff --stat、ESLint stylish、pytest/mocha 失败名、mocha pending、ls -la、静默过滤 dist/.vscode、npm 单级漏洞、Biome 正则是死代码）；预算与 router 的 maxOutputTokens 不一致导致两次截断（U13-F9）；parser 内部 catch 让 parser-error 分支不可达（U13-F12）。GitStatusParser 的分桶在 porcelain 与 human 两处重复。
- **M6 代码与证据 IO handler**：多 pattern 搜索遇输出上限整体 break 且计数语义失真（U14-F1/F12，high）；rg 缺席 fallback 的 glob/上限/忽略集与 rg 不一致（U14-F5）；保护路径只按根目录、区分大小写匹配（U14-F2）；AST 骨架鸭子类型与 Core 不符且宿主未注册（U14-F3/F10）；>500 行头尾预览与 batch 部分失败都报成完整 success（U14-F4/F6）；行数多算一行、区间参数未归一、structure 不可取消（U14-F8/F9/F13）。code.ts 约 1400 行同时承担进程管理、fallback 引擎、投影、缓存语义、AST 适配与写入门，建议按 action 拆私有子模块；IGNORED_DIRS 与 RG_EXCLUDE_GLOBS 两套忽略集。
- **M7 终端执行与命令安全**：Evolution 只读 allowlist 可被 node 位置参数 --test、--import/--require、未登记写类参数（find -fls、eslint -o、jest --outputFile、tsc --init）与路径限定同名可执行文件绕过（U16-F1/F4/F12，high）；危险命令黑名单只认四种 wrapper，timeout/nice/xargs/find -exec/反引号均可绕过，正则预检又误拦参数中的 sudo/su/dd（U16-F2/F13）；审计不区分拦截与执行失败（U16-F6）；timeout 参数无下界（U16-F5）；压缩器与审计 sink 异常被空 catch 吞掉（U16-F11）；降级分支 exitCode 可能是字符串（U16-F14）。宿主沙箱固定 project-write 并不读取 capability intent，因此 allowlist 是唯一只读屏障。
- **M8 图谱、记忆与元工具 handler**：graph.query(search) 在生产宿主上恒被标 fallbackUsed（U15-F1）；旧宿主端口读取器在唯一宿主上不存在（U15-F10，待决事项③）；get_previous_evidence 把未接线/检索失败都报成“没有前序证据”（U15-F5）；note_finding 无台账降级无诊断、round 恒为 0（U15-F6/F7）；字符串回执兼容分支无生产者（U15-F9）；meta.review 无 store 时裸 ok（U15-F14）。memory.ts buildDepthBlock 与 registry 重复深度槽过滤逻辑。
- **M9 知识工具入口、查询与管理**：knowledge.manage 只有 action 级授权，Evolution 智能体可直接 approve/publish/update/reject（U17-F1，high）；进化 outcome:error 一律报 writeState unknown（U17-F6，依赖 Core 结构化信号）；confidence/source 默认值替换无日志（U17-F7）；search/detail 参数只做类型断言（U18-F11）；prime 的 search-only 降级无诊断（U18-F6）；knowledge.ts 重导出 Core 软规则函数无消费者（U15-F11）；KnowledgeRepoLike 已废弃无消费者（U17-F9）。operation.ts 健康。MANAGEMENT_EDITABLE_FIELDS 与 Core UPDATABLE 手工同步（依赖待决事项⑤）。
- **M10 知识提交流水线**：风格修复截断正文并按条数采纳（U16-F3/U17-F2，high）；profile 证据引用规范化后与事实 provenanceRefs 不一致、不合格引用被静默丢弃（U15-F2/F4）；三套有界来源读取换行与越界语义不一（U15-F3/F15、U18-F7）；台账条目选择先到先得/取最早（U16-F7/F10）；file-only 条目伪造行号（U16-F8）；knowledgeType 被强制为列表第一个、标题前缀正则无词边界（U17-F3/F4）；止损与修复计量遗漏分支（U17-F5、U18-F5）；Core merged/取消后写入映射不完整（U18-F1/F3）；waiver 语义漂移（U17-F10）。recipeAuthoringGate/recipeProductionAdapter/submitEvidenceExpansion 只服务 knowledge 提交却放在 handlers/ 顶层；buildSubmissionInput 以 spread 透传全部模型字段（未核实观察）。
- **M11 能力声明（toolsets）**：ScanProduce 未开放拒绝提示所指的 evidence 工具（U18-F4）；strictColdStart 构造分支生产不可达（U18-F8，待决事项④）；scan_analyze/system_interaction 无使用者且 register/_registry 可变公开（U18-F9，待决事项②）；SOUL.md 在包内不存在、生产中静默为 null（U18-F10）；Evolution commandAllowlist.intent 只声明不执行（U18-F12）。Capability/CapabilityRegistry 从 agent/index 导出、其余能力从 tools barrel 导出，出口不一致；AgentRuntime 阶段覆盖调用 CapabilityRegistry.create 不传 opts（agent 层观察）。

## 职责调整建议

- recipeAuthoringGate.ts、recipeProductionAdapter.ts、submitEvidenceExpansion.ts 只服务 knowledge.submit，却放在 handlers/ 顶层；建议下沉到 handlers/knowledge/，并同步 config/layer-contract.json 的文件边界登记（可随 P22 或单独提交）。
- “读取项目内 path:start-end 来源”有三套实现（recipeAuthoringGate 的 in-process resolver、recipeProductionAdapter.readProjectSourceEvidence、knowledge/sources.readRefRangeCode），应抽出 readBoundedSourceRange 单源，三处只保留各自的违规码、行数上限与截断策略（P22）。
- DeltaCache/SearchCache 是纯容器，失效代数（WeakMap generation）与指纹（freshnessFingerprint）实际定义在 handlers/code.ts，terminal.ts 无法参与失效；应把指纹收回 DeltaCache、把 generation 抽成 handlers 下不公开的内部模块，由 code.write 与 terminal.exec 共用（P06、P15）。
- graph.ts 的 queryReaders 与 availability.ts 的 graph 分支是同一张“query type → 宿主方法”表的两份拷贝，必须手工同步；应抽成共享常量（P34 删除旧端口时一并完成）。
- 输出预算散在四处：OutputCompressor 的 tokenBudget*4、router.enforceOutputLimit 的 maxOutputTokens*4、code.ts 各自的自限（search 用 min、单读读 registry、batch 硬编码 5000）、AgentRuntime 最终 limitToolResult；建议由 action 规格与 tokenBudget 推导一个共享 helper，terminal 把 action 上限传给 compressor，router 截断统一产出诊断（P04、P12）。
- 操作级授权（knowledge.manage 的 operation）不应只靠提示词或 handler 分散硬编码，应作为能力声明（parameterAllowlist）由准入层统一执行；由于生产宿主构造 ToolRouterAdapter 时不传 capability，router 内的 capability 级检查（含 commandAllowlist 分支）在生产未接线，实际执行点是 agent 层 accessGates，二者需要明确唯一权威执行点（P29）。
- 终端 allowlist 在 agent 层 accessGates 与 terminal.ts 各检查一次，调用同一 terminalSafety 函数、错误消息不同；修复只需在 terminalSafety 一处完成，但应统一两处的拒绝文案与诊断规则名。
- code.ts 约 1400 行同时承担 rg 进程管理、JS fallback 引擎、结果投影、读视图缓存语义、AST 适配与写入门；建议按 action 拆成私有子模块（search/read/write/structure），handle 入口与 registry 绑定不变，不触及公开面。IGNORED_DIRS 与 RG_EXCLUDE_GLOBS 应收成单一忽略集。
- availability.ts 硬编码工具/动作名，与 registry 之间没有守护测试；registry 头注释应列出新增动作需同步的位置（handler、availability、toolsets 白名单、phaseGates 动作集、测试），并加“快照中每个 tool/action 都存在于 TOOL_REGISTRY”的守护测试（P01、P03）。
- sessionCounterBox 盒内的键分散在 authoring.ts 与 submissionResult.ts 写入、PipelineStrategy 读取，没有统一类型，implicit-keys.json 只登记了部分；应在 sessionState.ts 定义 SessionCounters 接口与访问器（P25）。
- submitEvidenceExpansion 的 REPAIRABLE_STYLE_CODES 与 Core styleWaiver 的 SOFT_VIOLATION_CODES 是不同集合（前者含 Core 视为硬规则的 GRAPH_REF_INVALID），属于“Agent 拥有修复预算、不复制 Core 谓词”的既有设计，但差异理由应写在常量旁。
- input.ts 的 MANAGEMENT_EDITABLE_FIELDS 与 Core KnowledgeService.update 的 UPDATABLE 手工同步；应由 Core 导出常量后直接引用（依赖待决事项⑤）。
- Capability 与 CapabilityRegistry 经 agent/index 公开、其余能力类经 tools barrel 与 tools/runtime 子路径公开，出口不一致；可在待决事项②中统一。
- GitStatusParser 的 StatusBuckets 初始化与分桶逻辑在 porcelain 与 human 两个分支重复，human 分支未复用 porcelain 语义正是 I08 的成因；应抽共享 bucketFor(kind, section)。

## 问题清单（confirmed，按根因合并）

| ID | 严重度 | 标题 | 合并的发现 | 影响 | 需决定 |
|---|---|---|---|---|---|
| I13 | high | code.search 多 pattern 结果不完整且计数失真：一个 pattern 输出超 2MB 即整体 break，后续 pattern 不执行、诊断不说明 | U14-F1, U14-F12 | visible | 是 |
| I30 | high | Evolution 只读 allowlist 可被绕过执行任意代码或写文件：node 位置参数 --test 与 --import/--require、未登记写类参数、路径限定的同名可执行文件 | U16-F1, U16-F4, U16-F12 | visible | 是 |
| I32 | high | 风格修复子调用截断正文并按“违规条数减少”采纳：超过 1800 字的 markdown 被截断入库，可带 advisory 入库的候选被改成硬拒 | U16-F3, U17-F2 | internal | 否 |
| I36 | high | knowledge.manage 没有操作级权限：Evolution 智能体可直接 approve/publish/update/reject 任意 Recipe，绕过提案观察窗口与人工复核 | U17-F1 | public-api | 是 |
| I01 | medium | 可用性快照与 handler 实际拒绝/降级条件漂移：terminal.exec、meta.review、knowledge.search kind 被错误广告或静默剔除 | U11-F1, U11-F4, U11-F5, U15-F14 | visible | 是 |
| I02 | medium | 路由与参数层的截断、异常、schema 编译失败都没有诊断码，错误归类混同 | U12-F4, U12-F7, U11-F3 | visible | 是 |
| I03 | medium | envelope trust 元数据语义颠倒：文件内容、终端输出、知识库内容被标为 internal、已清洗、不含不可信文本 | U12-F5 | visible | 是 |
| I04 | medium | DeltaCache 的增量与条目语义不单源：插删行时 diff 膨胀、不可见条目保存全文、指纹双实现 | U12-F1, U12-F3, U12-F8 | internal | 否 |
| I05 | medium | code.search 缓存语义：terminal.exec 写盘后同一 view 返回陈旧匹配，命中也从不可观测 | U12-F2, U12-F6, U14-F11 | visible | 是 |
| I07 | medium | 压缩器在预算内也改写输出：parser 摘要丢掉 git diff 正文且无标记，generic 路径插入与内容无法区分的“(repeated N times)” | U13-F1, U13-F14 | visible | 是 |
| I08 | medium | git 系 parser 在常见真实格式下给出错误事实：人类格式 deleted 报成 modified、' A' 产出空串、diff --stat 只剩汇总行 | U13-F2, U13-F4, U13-F8 | visible | 是 |
| I09 | medium | lint/test parser 丢明细：ESLint stylish 只剩计数、pytest/mocha 失败名提取不到、mocha pending 不计、Biome 正则对应自造格式 | U13-F3, U13-F5, U13-F11, U13-F13 | visible | 是 |
| I10 | medium | tree/package parser 误判与静默过滤：ls -la 被当作 find 路径打乱、ls -p 丢目录标记、node_modules/dist/.vscode 静默过滤、npm 单级漏洞行丢失 | U13-F6, U13-F7, U13-F10 | visible | 是 |
| I11 | medium | 终端输出两次截断：压缩预算取宿主 tokenBudget=8000，router 又按 terminal maxOutputTokens=4000 截一次 | U13-F9 | visible | 是 |
| I14 | medium | rg 缺席时的 fallback 搜索与 rg 语义不一致：路径型 glob 静默 0 命中、5000 文件上限与读失败无诊断、忽略集不同 | U14-F5 | visible | 是 |
| I15 | medium | code.write 保护路径只按根目录、区分大小写、'/' 前缀匹配：.env.local、子目录 .env、嵌套 node_modules、macOS 上 .GIT/config 都能写 | U14-F2 | visible | 是 |
| I16 | medium | AST 骨架端口与 Core analyzeFile 签名不一致且宿主从未注册 astAnalyzer；code.outline 的 kinds/maxDepth 参数被忽略 | U14-F3, U14-F10 | cross-repo | 是 |
| I17 | medium | code.read 的降级与部分结果被报成完整成功：>500 行头尾预览无 degraded，batch read 部分失败/取消/截断仍是 success | U14-F4, U14-F6 | visible | 是 |
| I24 | medium | recipeProductionAdapter 的 profile 证据引用与事实 provenanceRefs 脱节：规范化改写导致 fact-ungrounded，不合格引用被静默丢弃 | U15-F2, U15-F4 | visible | 是 |
| I25 | medium | 三套“读取项目内 path:start-end 来源”实现的越界判定与换行语义各不相同：CRLF 多行 coreCode 被误删、path:N+1 结论不一、修复提示展示无关片段 | U15-F3, U15-F15, U18-F7 | visible | 是 |
| I31 | medium | 危险命令黑名单只认命令位置与四种 wrapper：timeout/nice/time/stdbuf/xargs/find -exec/反引号包裹的 rm -r -f 放行；正则预检又误拦参数中的 sudo/su/dd | U16-F2, U16-F13 | visible | 是 |
| I33 | medium | 证据展开对台账条目的选择与记录失真：候选提示先到先得漏掉带区间条目，引用推断先截前 5 条子串命中再精确过滤并取最早条目，全丢回退仍记入 dropped | U16-F7, U16-F10, U16-F9 | internal | 否 |
| I34 | medium | file-only 台账条目一律按内容 'NN:' 前缀派生行号，terminal.exec/降级读视图条目会产出伪造的 file:line | U16-F8 | internal | 否 |
| I37 | medium | 维度运行强制使用 allowedKnowledgeTypes[0]，静默覆盖模型给出的合法 knowledgeType | U17-F3 | visible | 是 |
| I38 | medium | 去项目名前缀的正则没有词边界：'WebSocket' 变 'Socket'、'AlembicCore' 变 'Core'，且原地改写 params、不留日志 | U17-F4 | visible | 是 |
| I39 | medium | 提交拒绝止损与修复计量只覆盖部分分支：前置证据拒绝不计 streak/total 也不附 STOP，F4f 裸路径规范化不计数 | U17-F5, U18-F5 | internal | 否 |
| I43 | medium | 提交结果映射不完整：Core merged（整合提案）被折叠成无日志的 ok 'processed'，createOrStage 期间取消的已提交写入不带 KNOWLEDGE_MUTATION_COMPLETED_AFTER_ABORT | U18-F1, U18-F3 | visible | 是 |
| I46 | medium | SOUL.md 在生产中静默缺失：@alembic/agent 包内没有 SOUL.md、宿主不传 soulPath，Conversation 的人格恒为 null；读取失败与 sources.ts 的 ref 读取失败都用裸 catch | U18-F10 | cross-repo | 是 |
| I06 | low | 公开面上无生产消费者的 API：executeParallel/getSchemas、SearchCache.makeKey/has、scan_analyze/system_interaction 与可变 register/_registry | U12-F9, U12-F10, U18-F9 | public-api | 是 |
| I12 | low | 压缩链与终端附属步骤的失败不可观测：parser 内 catch 使 parser-error 分支不可达，compressSync 静默走 generic，terminal 吞掉压缩器与审计 sink 异常 | U13-F12, U13-F15, U16-F11 | internal | 否 |
| I18 | low | code.read 按 split('\n') 计行：结尾换行多算一行，恰好 500 行的文件被降级为头尾预览、全文读多出空编号行、CRLF 残留 '\r' | U14-F8 | visible | 是 |
| I19 | low | handler 对模型数值/字符串参数只做类型断言：code.read 负数/小数区间、terminal 负数 timeout、knowledge.search 负数 limit 与非字符串 query/id | U14-F9, U16-F5, U18-F11 | visible | 是 |
| I20 | low | code.structure 递归遍历不检查 abortSignal、不限条目数，单个子目录 readdir 失败让整次调用失败 | U14-F13 | visible | 是 |
| I21 | low | evidence.get 把“id 存在但子区间越界/落在截断尾部”误报为“无法解析 id”，截断提示也没说明 range 条目用文件行号 | U14-F7 | visible | 是 |
| I22 | low | graph.query(search) 的读取器顺序沿用旧宿主形态，在唯一生产宿主上每次都被标 fallbackUsed 并附 GRAPH_QUERY_FALLBACK | U15-F1 | internal | 否 |
| I23 | low | 旧宿主兼容分支无生产者：noteFinding 字符串回执、codeEntityGraph.queryEntity/queryCallGraph/search 与 overrides/extensions 读取器、顶层 _submitTitleAttempts 别名、prime 的 knowledgeRepo search-only 回落 | U15-F9, U15-F10, U17-F8, U18-F6 | cross-repo | 是 |
| I26 | low | memory handler 对运行时状态的反映不实：get_previous_evidence 把未接线/检索失败报成“没有前序证据”，note_finding 无台账降级无诊断、round 恒为 0 | U15-F5, U15-F6, U15-F7 | visible | 是 |
| I27 | low | provenance.evidenceRefs 用未固定区域的 localeCompare 排序，进入 Core profileHash/documentSetHash（158f9b1 遗漏） | U15-F8 | internal | 否 |
| I28 | low | 非公开面的死代码：knowledge.ts 重导出 Core 软规则函数、@deprecated KnowledgeRepoLike、code.search 单数 pattern 回退 | U15-F11, U17-F9, U14-F14 | internal | 否 |
| I29 | low | 注释漂移：registry 扩展方式与“按引用直达”、recipeAuthoringGate“逐字节复刻 host resolver/gateway.create”、memory M3 verified 判定、悬空的 buildEvidenceCandidatesHint 注释 | U11-F7, U15-F12, U15-F13, U16-F15 | none | 否 |
| I35 | low | terminal handler 结果归类与归一不足：审计不区分拦截/缺沙箱/非零退出/中断，降级分支 exitCode 可能是字符串、执行器返回值未归一化 | U16-F6, U16-F14 | visible | 是 |
| I40 | low | 进化 outcome:'error' 一律当作已开始写入：Core 明确未写入的 'Recipe not found' 也报成 writeState unknown + requiresReadback + degraded | U17-F6 | cross-repo | 是 |
| I41 | low | 进化决策的 confidence 与 source 默认值替换无日志：evolve 代填 0.9 让缺省提案直接进入 observing，非法 source 静默回落 | U17-F7 | internal | 否 |
| I42 | low | advisory 分层后 waiver 申辩与每会话 5 次上限已不再决定是否放行，schema 描述与实际语义不一致 | U17-F10 | visible | 是 |
| I44 | low | ScanProduce 未开放 evidence.get/search，但带维度台账的扫描 Produce 拒绝提示要求模型调用 evidence.search | U18-F4 | visible | 是 |
| I45 | low | GenerateProduce/ScanProduce 的 strictColdStart 构造分支在生产中不可达，只有测试锁定，形成虚假保证 | U18-F8 | public-api | 是 |
| I47 | low | Evolution commandAllowlist.intent 声明 network:'none'/filesystem:'read-only'，但全仓没有任何地方消费或执行 | U18-F12 | cross-repo | 是 |

### I13（high）code.search 多 pattern 结果不完整且计数失真：一个 pattern 输出超 2MB 即整体 break，后续 pattern 不执行、诊断不说明

- 发现：U14-F1, U14-F12
- 根因：7262a09 为修 rg 超时迟到 close 引入 incomplete 通道，输出超限的 partial 复用了同一通道，于是 handleSearch 的 `if (result.incomplete) break` 也会因输出上限终止整个循环；合并结果按 pattern 顺序拼接后 slice(0,maxResults)，后面的 pattern 即使执行也挤不进前 10 条。total 在 rg 路径取 stats.matches（子匹配、受每文件 --max-count 截断），在 fallback 路径按行计数且收满即停，两种引擎都不是全仓总数。探针在 ../Alembic 与合成项目稳定复现 ['import', 'TargetSymbol'] 漏掉目标符号。
- 文件：`src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`, `src/agent/evidence/EvidenceCapture.ts`
- 修法：spawnRg 中输出超限不再与 timeout/aborted 共用中断语义：流式统计 match，已收满 maxResults 后按“请求已满足”收尾（total 标为下界，不设 incomplete）；命中不足即超限时才保留 partial。handleSearch 只有 timeout/aborted 才 break，单 pattern 超限记录名字并继续；合并改为按 pattern 轮转取名额，保证每个有命中的 pattern 出现，或返回每 pattern 的 total/shown；code_search_incomplete 警告列出受影响与被跳过的 pattern。rg 计数改用 stats.matched_lines，SearchProjection 注明 total 是已观察下界（或加 totalScope 字段，需同步检查 EvidenceCapture）。
- 对外影响：visible；需要决定：是
- 待回答：合并策略采用“按 pattern 轮转取名额”还是“返回每 pattern 计数”？是否新增 totalScope 字段（模型可见数据变化）？

### I30（high）Evolution 只读 allowlist 可被绕过执行任意代码或写文件：node 位置参数 --test 与 --import/--require、未登记写类参数、路径限定的同名可执行文件

- 发现：U16-F1, U16-F4, U16-F12
- 根因：checkNodeSubcommand 只要 args 任意位置含 '--test' 就放行，只拦 eval/print，不识别 --import/--require/-r/--loader；写类参数黑名单缺 find -fls、eslint -o/--output-file/--cache、jest --outputFile、tsc --init/--generateTrace/--build、biome --apply；allowlist 只比较 path.basename(rawBin)，'./scripts/git log' 运行仓库脚本。accessGates 与 terminal.ts 两层检查调用同一函数，没有独立防线；宿主 SandboxExecutorBridge 固定 project-write 且不读 intent，allowlist 是唯一只读屏障。生产路径 IncrementalRescanWorkflow → runEvolutionAudit 可达。
- 文件：`src/tools/runtime/handlers/terminalSafety.ts`, `test/runtime-terminal-safety.test.ts`
- 修法：只改 terminalSafety.ts 内部：checkNodeSubcommand 只扫描 node 自身选项段（第一个非 '-' 参数即测试/脚本起点，'--test' 必须在其前），选项段采用白名单（--test 与只读的 --test-name-pattern/--test-skip-pattern/--test-only/--test-concurrency/--test-timeout/--test-reporter，需值选项支持 '=' 与空格两种写法），其余选项一律拒绝；补齐写类参数（小写，含 '=' 前缀匹配），更稳妥的是对 eslint/jest/find 改参数白名单；allowlist 模式拒绝含路径分隔符的 rawBin（规则名 allowlist-path-qualified-bin）。每条绕过补回归用例。注意 npm test/vitest/jest 本身会执行仓库代码，真正只读需要宿主按 intent 选择 read-only 沙箱（跨仓，见 I47）。
- 对外影响：visible；需要决定：是
- 待回答：接受 Evolution 中 node 只允许选项段白名单、拒绝路径限定可执行文件吗？是否进一步从只读 allowlist 移除 node（以及 npm/vitest/jest 等会执行仓库代码的命令）？

### I32（high）风格修复子调用截断正文并按“违规条数减少”采纳：超过 1800 字的 markdown 被截断入库，可带 advisory 入库的候选被改成硬拒

- 发现：U16-F3, U17-F2
- 根因：repairStyleViolations 只给模型看 markdown.slice(0,1800)，又要求 CONTENT_CONTRAST_MISSING 时“在 markdown 追加”，随后用返回的 markdown 整体替换，既不检查前缀/长度，也不按违规码限定可采纳字段；authoring.ts:288 只要 reVerified.length < gateViolations.length 就采纳，原本全为软违规（不修也会带 advisory 完整入库）的候选可能因修复引入 GRAPH_REF_INVALID 被硬拒并计入止损，或以截断正文入库。三视角投票与端到端探针一致复现。
- 文件：`src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `test/SubmissionSanitize.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：repairStyleViolations：按违规码限定可采纳字段（DO_CLAUSE_* → doClause/dontClause；STAGE3_TITLE_TOO_GENERIC → title；CONTENT_CONTRAST_MISSING 与 STAGE3_MARKDOWN_TOO_SHORT → markdown；GRAPH_REF_INVALID → markdown/doClause/dontClause），越界字段丢弃并 Logger.warn('[style-repair] dropped field ...')；CONTENT_CONTRAST_MISSING 改为只返回对比块（如 contrastBlock 字段），由程序拼到完整原文末尾；其他需要改写正文的场景在原文超过 1800 字时要求返回值以展示前缀开头并拼回未展示尾部，否则丢弃 markdown。authoring.ts：原违规全为软规则时，要求修复后也全为软规则且 code 集合是原集合子集；不引入新的硬违规。
- 对外影响：internal；需要决定：否

### I36（high）knowledge.manage 没有操作级权限：Evolution 智能体可直接 approve/publish/update/reject 任意 Recipe，绕过提案观察窗口与人工复核

- 发现：U17-F1
- 根因：授权只到 action 级：router.explain、stage allowlist 与 accessGates 都只用 isToolActionAllowed(tool, action)，不看 params.operation；全仓只有 Evolution 授予 knowledge.manage，提示词只提 evolve/deprecate/skip_evolution，而 handleManage 对全部 operation 直接分派；phaseGates 的 evolutionDecisionGate 只覆盖 decision-only 补写阶段。探针在 evolution_analysis 能力下用真实 ToolRouter 证实 approve/publish 触发 gateway.publish、update 直接写入且 proposalGateway 零调用。
- 文件：`src/tools/runtime/toolsets/RuntimeCapability.ts`, `src/tools/kernel/registry.ts`, `src/tools/runtime/router.ts`, `src/tools/runtime/selection.ts`, `src/tools/runtime/toolsets/Evolution.ts`, `src/tools/runtime/handlers/knowledge/management.ts`, `test/tool-runtime-contract.test.ts`
- 修法：在 CapabilityDef 增加可选 parameterAllowlist（形状与宿主 availability.parameters 一致：tool → action → param → string[]），RuntimeCapability 增加默认 undefined 的 getter 并在 toDef() 投影；Evolution 声明 knowledge.manage.operation 为 ['evolve','deprecate','skip_evolution']；ToolRouter.explain 在 action 通过后按 params 检查并以 blocked 返回、写含 capability/operation/id 的诊断；selection 的 enum 投影与该 allowlist 求交，让模型看不到越权操作。因宿主构造 Adapter 时不传 capability，还需在 agent 层 accessGates（按 loopCtx.capabilities）执行同一约束，或改为由 stage runtime 投影。补测试：Evolution 下 approve/publish/update/reject 返回 blocked 且端口零调用。
- 对外影响：public-api；需要决定：是
- 待回答：Evolution 允许的 manage 操作集合是否只含 evolve/deprecate/skip_evolution（review/review-queue 是否交给 in-process 智能体）？是否接受在公开 RuntimeCapability/CapabilityDef 类型上新增可选字段（运行时绑定不变）？约束放在 router 还是 agent 层 accessGates？

### I01（medium）可用性快照与 handler 实际拒绝/降级条件漂移：terminal.exec、meta.review、knowledge.search kind 被错误广告或静默剔除

- 发现：U11-F1, U11-F4, U11-F5, U15-F14
- 根因：describeToolAvailability 只按部分宿主方法收窄。1cfe23a 让 terminal handler 在无 sandboxExecutor 时 fail-closed，但快照没同步；meta.review 依赖 sessionStore 却没有 check，handler 无 store 时返回裸 ok（meta.plan 同条件下有 META_PLAN_NOT_PERSISTED）；knowledge.search 的 kind 只做 parameters 收窄、不推 unavailable，生产宿主 supportedKinds=['all'] 时 recipe/candidate 每次都被静默剔除，全不相交时原因文案误报为 search 方法缺失。
- 文件：`src/tools/runtime/availability.ts`, `src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/handlers/meta.ts`, `test/tool-availability.test.ts`
- 修法：availability.ts 加 check('terminal','exec', hasMethod(ctx.sandboxExecutor,'exec') || ctx.allowUnsandboxedTerminal===true, ...)，并把 174 行注释改为只保留 memory.get_previous_evidence；terminal handler 改用 exec 方法存在性判断。meta.review 二选一：快照加 check('meta','review', sessionMethod('recall'), ...)，或 handler 返回 degraded + META_REVIEW_STORE_MISSING（推荐前者并保留 handler 侧诊断兜底）。knowledge.search kind 改为复用 branches()，为每个被剔除的 kind 推 operation 级 unavailable，全缺时区分“无 search 方法”与“supportedKinds 与注册枚举不相交”。
- 对外影响：visible；需要决定：是
- 待回答：未注入沙箱的宿主不再看到 terminal.exec schema、系统提示会多列 knowledge.search 的 recipe/candidate 分支说明，可否接受？meta.review 选择“快照隐藏”还是“保留广告 + degraded”？

### I02（medium）路由与参数层的截断、异常、schema 编译失败都没有诊断码，错误归类混同

- 发现：U12-F4, U12-F7, U11-F3
- 根因：router.enforceOutputLimit 截断字符串时只改 data 与 tokensEstimate，不设 degraded/warning；router 与 adapter 的 catch 返回无 _meta 的 fail，handler 崩溃、宿主 create/getAvailability 抛错与业务 fail 在 envelope 上无法区分；parameters.ts 以 void err 丢弃 Ajv 编译异常、失败结果不缓存，并经 explain 的 stage:'discover' 映射为模型侧 TOOL_CALL_INVALID。三处都违反“截断/降级/错误归类须有可定位诊断”的仓库规则。
- 文件：`src/tools/runtime/router.ts`, `src/tools/runtime/parameters.ts`, `src/tools/runtime/adapter/ToolRouterAdapter.ts`, `test/tool-runtime-contract.test.ts`
- 修法：enforceOutputLimit 实际截断时设 _meta.degraded=true 并追加 tool_output_truncated（handler 已有同义 code_read_partial_view 时不重复；resultStatus 只在未设置时考虑 partial，不覆盖 terminal 非零退出的 error）。router catch 返回带 _meta 的结果与 tool_handler_threw；adapter catch 分别对 create 与 getAvailability 标注 tool_host_context_failed(stage)。parameters.ts 保留 Ajv 编译错误 message（只含 schema 关键字与路径）、输出一次 tool_parameter_schema_invalid 诊断并缓存失败结果；增加遍历 TOOL_REGISTRY 全部动作两种变体可编译的守护测试。
- 对外影响：visible；需要决定：是
- 待回答：截断时 envelope.status 是否由 success 改为 partial（需确认 runtimeBridge/证据收集对 partial 的处理）？schema 编译失败的错误码是否从 TOOL_CALL_INVALID 改为 TOOL_UNAVAILABLE？

### I03（medium）envelope trust 元数据语义颠倒：文件内容、终端输出、知识库内容被标为 internal、已清洗、不含不可信文本

- 发现：U12-F5
- 根因：ToolRouterAdapter 对所有结果使用常量 DEFAULT_TRUST，仅按 !result.ok 设置 containsUntrustedText；成功的 code.read（可含提示注入文本）与 terminal.exec（可打印 .env 密钥）被声明为 source=internal、sanitized=true、containsSecrets=false。当前无行为消费者，但下一个按 trust 决定隔离/脱敏的消费者会被误导。
- 文件：`src/tools/runtime/adapter/ToolRouterAdapter.ts`, `src/tools/kernel/result.ts`, `src/tools/runtime/registry.ts`
- 修法：按工具/动作派生 trust：terminal.* → source 'terminal'、containsUntrustedText true；code.read/search/outline、knowledge.* 等返回仓库/用户内容的成功结果 → containsUntrustedText true；sanitized 仅在确有清洗步骤时为 true；containsSecrets 在无检测时不断言 false（在 kernel/result.ts 注释中定义 false=未检测到，或增加“未检测”语义）。可在 ToolAction 上增加可选 trust 提示字段（增量）。
- 对外影响：visible；需要决定：是
- 待回答：containsSecrets 的“未检测”语义采用注释定义（不改类型）还是修改 kernel 类型（public-api）？是否在 ToolAction 增加可选 trust 提示字段？

### I04（medium）DeltaCache 的增量与条目语义不单源：插删行时 diff 膨胀、不可见条目保存全文、指纹双实现

- 发现：U12-F1, U12-F3, U12-F8
- 根因：check() 的 computeSimpleDiff 逐位置比较，文件头插入一行即每行都成为 -/+，delta 约为全文两倍、超过 code.read 的 5000 token 被 router 截断且无行号；set() 对仅指纹条目也保存整文件内容（只有 visible 分支会读），每 view 最多 200 份；指纹由 DeltaCache 私有 md5 与 code.ts freshnessFingerprint 两处实现，靠注释同步。
- 文件：`src/tools/runtime/cache/DeltaCache.ts`, `src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 修法：check() visible 分支在 diff.length >= currentContent.length（或变更行占比超阈值）时返回 mode:'full' 并刷新基线，同时给出可定位原因；set() 对不可见条目只保留 hash/lineCount，content 存 ''，check() 走 full/delta 时直接写 visible 条目；set() 的 hash 参数改为可省略由缓存自算，并提供 isFresh(path, content) 供写前门使用，删除 code.ts 的 freshnessFingerprint。不改公开签名（hash 参数可选是兼容扩展）。
- 对外影响：internal；需要决定：否

### I05（medium）code.search 缓存语义：terminal.exec 写盘后同一 view 返回陈旧匹配，命中也从不可观测

- 发现：U12-F2, U12-F6, U14-F11
- 根因：搜索缓存的失效代数是 code.ts 模块私有 WeakMap，只在 code.write 时递增；terminal.exec（sed -i、格式化器、codegen）写盘后缓存键不变，返回旧行号。命中时 handler 只 continue、不设 _meta.cached，ToolRouterAdapter 把 envelope.cache.hit 恒填 false，runtimeBridge 还会把真实命中记成 cacheMiss。
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/cache/SearchCache.ts`, `test/tool-runtime-contract.test.ts`, `test/runtime-terminal-safety.test.ts`
- 修法：把 generation WeakMap 与递增逻辑抽到 handlers 下的内部模块（不经公开子路径导出），code.write 与 terminal.exec 共用；terminal 在执行器真正被调用后（无论成功、失败、超时）递增并输出 search cache invalidated 诊断，被拦截未启动的不递增。code.search 全部 pattern 命中时设 _meta.cached=true，部分命中附 code_search_cache_hit 计数；code.read unchanged 模式设 cached=true。按 mtime 失效或 TTL 属于待决事项①，不在本次扩展。
- 对外影响：visible；需要决定：是
- 待回答：terminal.exec 执行后是否一律失效搜索缓存（包括 Evolution 只读 allowlist 命令）？code.read 的 delta 模式是否算缓存命中？

### I07（medium）压缩器在预算内也改写输出：parser 摘要丢掉 git diff 正文且无标记，generic 路径插入与内容无法区分的“(repeated N times)”

- 发现：U13-F1, U13-F14
- 根因：compressSync 只要命令匹配就采用 parser 结果，预算只用于截断摘要；generic 路径在预算判断前对所有输出执行 cleanOutput（含 collapseRepeats）。宿主预算 8000 token 下，300 字的补丁只剩计数，cat/sed 读文件的连续空行被改写成不存在的行。
- 文件：`src/tools/runtime/compressor/OutputCompressor.ts`, `src/tools/runtime/compressor/strip.ts`, `test/tool-output-compression.test.ts`
- 修法：不采用全局“预算内返回原文”（会取消模块目的并破坏大量断言）。按 parser 区分：ParserEntry 增加内部字段（如 keepRawWithinBudget），git-diff 等“丢正文”类在 cleanOutput 后未超预算时返回原补丁（或摘要行+原补丁），超预算才只返回摘要，并在首行加 '[summarized by <parser>; raw <N> chars]'；generic 路径预算内只 stripAnsi，超预算才 collapseRepeats 再截断（只改 OutputCompressor 调用顺序，不改公开 cleanOutput）。
- 对外影响：visible；需要决定：是
- 待回答：预算内保留原文的 parser 清单（建议至少 git-diff）是否认可？摘要首行加 [summarized by ...] 标记是否认可？

### I08（medium）git 系 parser 在常见真实格式下给出错误事实：人类格式 deleted 报成 modified、' A' 产出空串、diff --stat 只剩汇总行

- 发现：U13-F2, U13-F4, U13-F8
- 根因：GitStatusParser.parseHumanReadable 匹配到变更类型后丢弃它，只按 section 分桶，且 'HEAD detached' 行使整段回退、分支 ahead/behind 被吞；porcelain 工作区列不处理 'A'，只有该行时返回 ''，OutputCompressor 把空串当压缩结果；GitDiffParser 的 stat-only 分支只返回第一条汇总行。三处都缺“无法完整表达就回退原文”的守卫。
- 文件：`src/tools/runtime/compressor/parsers/GitStatusParser.ts`, `src/tools/runtime/compressor/parsers/GitDiffParser.ts`, `test/tool-output-compression.test.ts`
- 修法：parseHumanReadable 捕获变更类型并与 porcelain 分桶对齐（抽共享 bucketFor(kind, section)），冲突段进 conflicted 或回退，'On branch/HEAD detached/Your branch' 作为首行 branch: 保留；工作区 'A' 归入 intent-to-add 桶，任一行未进桶或格式化结果为空串时返回 null；stat-only 时保留全部 '<file> | N' 行（超预算交给 truncateOutput），仅 --shortstat 维持现状。
- 对外影响：visible；需要决定：是
- 待回答：这是纯纠错的可见输出变化，可否随“可见纠错类批量授权”一起实施？

### I09（medium）lint/test parser 丢明细：ESLint stylish 只剩计数、pytest/mocha 失败名提取不到、mocha pending 不计、Biome 正则对应自造格式

- 发现：U13-F3, U13-F5, U13-F11, U13-F13
- 根因：LintOutputParser 的 ESLint 行正则要求同行 file:line:col，默认 stylish 一行都匹配不上，summary 命中后返回只有计数的摘要；TestOutputParser 的失败块正则终止条件在真实输出中不成立、mocha 只读 passing/failing；Biome 正则对应的是测试自造格式，真实 pretty 输出得 null。共同根因是 summary 命中即接管、缺少“failed>0 却无明细就回退”的守卫。
- 文件：`src/tools/runtime/compressor/parsers/LintOutputParser.ts`, `src/tools/runtime/compressor/parsers/TestOutputParser.ts`, `test/tool-output-compression.test.ts`
- 修法：tryEslint 增加 stylish 状态机（非缩进行为当前文件，缩进问题行规则 id 可选），summary 命中但 issues 为 0 时返回 null；pytest 用 /^(?:FAILED|ERROR) (\S+)(?: - (.*))?$/gm，mocha 解析 'N failing' 后的编号块，failed>0 而 failures 为空时返回 null；增加 pending → skipped；Biome 二选一：按真实 pretty 输出重写并换真实 fixture，或从命令 pattern 移除 biome 并删除 tryBiome 与自造用例。
- 对外影响：visible；需要决定：是
- 待回答：Biome 选择“重写解析”还是“移除专用解析走 generic”？其余为纯纠错，可否批量授权？

### I10（medium）tree/package parser 误判与静默过滤：ls -la 被当作 find 路径打乱、ls -p 丢目录标记、node_modules/dist/.vscode 静默过滤、npm 单级漏洞行丢失

- 发现：U13-F6, U13-F7, U13-F10
- 根因：TreeParser 只要输出含 '/' 就走 find 分支，不拒绝 ls 长格式/total/符号链接行，目录标记仅凭 children.size 判断；15 个名字的条目被过滤且无计数；PackageParser 的漏洞正则要求数字后紧跟 vulnerabilit，'2 moderate severity vulnerabilities' 不匹配却仍因 added 行命中而返回摘要。
- 文件：`src/tools/runtime/compressor/parsers/TreeParser.ts`, `src/tools/runtime/compressor/parsers/PackageParser.ts`, `src/tools/runtime/compressor/OutputCompressor.ts`, `test/tool-output-compression.test.ts`
- 修法：tryFindOutput 遇到 ls 长格式、'total N'、' -> ' 行整体返回 null；TreeNode 记录 isDir（以 '/' 结尾的条目）；统计被忽略条目并在结尾追加 '(N entries under dist, .vscode omitted)'，命令显式指向被忽略名时关闭过滤；可选把 tree 命令模式收窄为 ls -R/find/tree。NPM_AUDIT_RE 支持可选严重级别与括号明细，原文含 vulnerabilit 行却未识别时返回 null。
- 对外影响：visible；需要决定：是
- 待回答：命令显式指向 dist/.vscode 等目录时关闭过滤、并对普通 ls 不再走 TreeParser，是否认可？

### I11（medium）终端输出两次截断：压缩预算取宿主 tokenBudget=8000，router 又按 terminal maxOutputTokens=4000 截一次

- 发现：U13-F9
- 根因：terminal.ts 把 ctx.tokenBudget 交给 compressor（32000 字符），router.enforceOutputLimit 再按 16000 字符截断；compressor 保留的尾部（测试摘要、[stderr] 段）大多被切掉，最终文本含两种截断标记，router 还可能切出孤立代理半字。测试中两者恰好都是 4000，测不出来。
- 文件：`src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/router.ts`, `test/runtime-terminal-safety.test.ts`
- 修法：compressOutput 传入 min(ctx.tokenBudget, ctx.toolRegistry?.terminal?.actions.exec?.maxOutputTokens ?? ∞)（与 code.ts:160 写法一致），并为 '[exit N]' 前缀与 unsandboxed 诊断后缀预留余量，使 compressor 成为实际生效的截断、router 只兜底；enforceOutputLimit 复用 truncateOutput 或补代理半字处理（诊断部分并入 I02）。补宿主预算 8000 下的回归测试。
- 对外影响：visible；需要决定：是
- 待回答：这是纯纠错的可见输出变化，可否批量授权？

### I14（medium）rg 缺席时的 fallback 搜索与 rg 语义不一致：路径型 glob 静默 0 命中、5000 文件上限与读失败无诊断、忽略集不同

- 发现：U14-F5
- 根因：collectFiles 把 glob 当扩展名列表（'src/**/*.ts' 变成 'src//.ts'），只匹配文件名；文件上限只在单层生效且不标 incomplete；读文件/readdir 失败静默跳过；IGNORED_DIRS 与 RG_EXCLUDE_GLOBS 不一致且不读 .gitignore。EvidenceCollector 会把“完整空搜索”当负空间信号。
- 文件：`src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 修法：fallback 对 POSIX 相对路径用 path.matchesGlob（Node 22+）匹配，无分隔符的 glob 同时匹配 basename；能力外形状显式拒绝或给 code_search_fallback_glob_unsupported；文件上限改全局硬停并返回 incomplete{status:'partial', reason:'fallback file cap'}；读失败与 readdir 失败计数写入 warning；以单一忽略集生成 rg --glob 并在 fallback 至少读取根 .gitignore。
- 对外影响：visible；需要决定：是
- 待回答：这是纯纠错的可见行为变化（fallback 结果可能出现 partial），可否批量授权？

### I15（medium）code.write 保护路径只按根目录、区分大小写、'/' 前缀匹配：.env.local、子目录 .env、嵌套 node_modules、macOS 上 .GIT/config 都能写

- 发现：U14-F2
- 根因：PROTECTED_PATHS 判定为 relPath===p 或 startsWith(p+'/')；resolveProjectPath 只做 realpath 包含校验，不归一大小写；registry 对外声明“受保护路径被拦截”与实现不符。宿主 HTTP 直通入口对无 manifest 工具默认放行（RuntimeCapabilityCatalog.getManifest 恒返回 null），code.write 也可经 POST /api/v1/ai/agent/tool 调用。
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/runtime/registry.ts`, `test/tool-runtime-contract.test.ts`
- 修法：按路径段匹配：relPath 按 path.sep 与 '/' 拆段，统一小写比较；任一段等于 .git 或 node_modules，或匹配 /^\.env(\..+)?$/ 即拒绝，拒绝时发出含路径与命中规则的诊断；同步 registry.ts:215 描述。宿主 HTTP 直通入口的默认放行属于跨仓问题，单独决定。
- 对外影响：visible；需要决定：是
- 待回答：.env.example/.env.sample 是否放行？宿主 HTTP 直通入口对无 manifest 的副作用工具是否改为默认拒绝（跨仓）？

### I16（medium）AST 骨架端口与 Core analyzeFile 签名不一致且宿主从未注册 astAnalyzer；code.outline 的 kinds/maxDepth 参数被忽略

- 发现：U14-F3, U14-F10
- 根因：code.ts 以鸭子类型调用 astAnalyzer.analyzeFile(absPath, ...)，而 Core 是 analyzeFile(source, lang)；宿主 ToolContextFactory 只 tryGet('astAnalyzer')，宿主与 Core 都没有注册，生产中 code.outline 被 availability 隐藏、>500 行 code.read 永远走头尾预览，registry 却承诺返回 AST outline。schema 声明的 kinds/maxDepth 在 handler 中没有消费。
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/kernel/registry.ts`, `src/tools/runtime/availability.ts`, `src/tools/runtime/registry.ts`, `../Alembic/lib/tools/ToolContextFactory.ts`
- 修法：在 kernel 定义明确的 outline 端口（如 outlineFile(absPath, relPath) => Promise<OutlineDefinition[] | null>），availability 按新端口检查，修正 939-941 注释；宿主读源码、按扩展名映射 lang、调 Core analyzeFile 并适配 definitions 后注册；buildAstOutline 增加可选 filter 实现 kinds/maxDepth（generateOutlineForRead 不传），过滤后为空返回带说明的空 outline。谁负责适配取决于待决事项⑤。
- 对外影响：cross-repo；需要决定：是
- 待回答：outline 适配由 Agent 端口 + 宿主实现，还是由 Core 提供现成端口（待决事项⑤）？决定前 registry 描述是否先改为“AST outline when available, otherwise head/tail preview”？

### I17（medium）code.read 的降级与部分结果被报成完整成功：>500 行头尾预览无 degraded，batch read 部分失败/取消/截断仍是 success

- 发现：U14-F4, U14-F6
- 根因：generateOutlineForRead 在 analyzer 缺席、语言不支持或 analyzer 抛错时都安静退回头尾预览，buildAstOutline 用裸 catch 吞掉异常并误报为“不可用”，批量结果把头尾预览也标成 mode:'outline'；handleBatchRead 在 failed>0、取消（'Read aborted'）或截断时只返回普通 ok，不设 resultStatus/degraded/diagnosticWarnings，与单读和 search 的约定不一致。
- 文件：`src/tools/runtime/handlers/code.ts`, `src/agent/evidence/EvidenceCapture.ts`, `src/agent/evidence/EvidenceCollector.ts`, `test/tool-runtime-contract.test.ts`, `test/evidence-collector-fidelity.test.ts`
- 修法：generateOutlineForRead 返回 {content, source:'ast'|'head-tail', reason, errorName?}，buildAstOutline 改 catch (err: unknown) 区分抛错与 null；head-tail 时附 degraded/fallbackUsed 与 code_read_outline_fallback（说明原因），ReadSingleSuccess 增加 head-tail 模式或 outlineSource 字段（需同步核对 EvidenceCapture/EvidenceCollector 对 mode==='outline' 的判断）。batch 在 failed>0 或截断时设 degraded 与 resultStatus（有 'Read aborted' 时为 aborted，否则 partial），附 code_read_batch_partial，保持 ok:true 与 data 形状。
- 对外影响：visible；需要决定：是
- 待回答：batch read 部分失败时 envelope.status 改为 partial/aborted、头尾预览新增 mode 或 outlineSource 字段，是否接受？

### I24（medium）recipeProductionAdapter 的 profile 证据引用与事实 provenanceRefs 脱节：规范化改写导致 fact-ungrounded，不合格引用被静默丢弃

- 发现：U15-F2, U15-F4
- 根因：readProjectSourceEvidence 把引用规范化（path.posix.normalize、单行补成 N-N）后写入 provenance.evidenceRefs，而 concepts/scenarios/exclusions 的 provenanceRefs 原样透传，Core readiness 用精确字符串集合判接地，单行引用或 './' 前缀引用到发布时才失败；格式不符、越界、超过 160 行、非文件、空内容与任何 fs 异常（裸 catch）一律 return null，没有日志或原因，而门禁对同一引用没有行数上限。提交时都显示“成功”，到发布才失败。
- 文件：`src/tools/runtime/handlers/recipeProductionAdapter.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/recipeProductionContract.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：ProjectSourceEvidence 同时携带 declared 原文与规范 ref：provenance.evidenceRefs 写 declared 原文（与注释和上一轮台账一致），规范 ref 只用于路径安全校验与 codeEvidence.provenanceRef；或用同一“原文→规范”映射同时改写事实 provenanceRefs，二选一。readProjectSourceEvidence 返回 {evidence}|{rejected:{ref, reason, detail}}，catch 改 (err: unknown)；PreparedRecipeProductionItem 增加 profileEvidence.rejected（内部类型），authoring 用 Logger.warn 记录，并在 readiness 提示中带上被丢弃引用与原因；RECIPE_PRODUCTION_PROFILE_PROMPT 写明 160 行上限。可选：提交阶段预跑一次 evaluateRecipeRetrievalReadiness 作为非阻断诊断。
- 对外影响：visible；需要决定：是
- 待回答：evidenceRefs 写声明原文，还是改写事实 provenanceRefs 为规范形式？是否在提交阶段预跑 readiness 作为非阻断诊断（阻断与否属需求决定）？

### I25（medium）三套“读取项目内 path:start-end 来源”实现的越界判定与换行语义各不相同：CRLF 多行 coreCode 被误删、path:N+1 结论不一、修复提示展示无关片段

- 发现：U15-F3, U15-F15, U18-F7
- 根因：recipeProductionAdapter（realpath+startsWith，按 '\n' 切行去末尾空行）、recipeAuthoringGate（resolveProjectPath，按 /\r?\n/ 切行保留末尾空行）、knowledge/sources.ts（按 '\n' 切行）各自实现。CRLF 文件在 adapter 中每行残留 '\r'，多行 coreCode 判 unbounded-or-unrelated 被清空并计入不安全统计，而门禁对同一引用判通过；buildSnippetRepairHint 只取第一个可读 ref，与违规 ref 无关，也不看 reasoning.sources。
- 文件：`src/tools/runtime/handlers/recipeProductionAdapter.ts`, `src/tools/runtime/handlers/recipeAuthoringGate.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `test/SubmissionSanitize.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：在 handlers/knowledge/ 下抽 readBoundedSourceRange(projectRoot, ref) → {ok, relative, realFile, start, end, lines}|{reason}，统一 resolveProjectPath 与 /\r?\n/ 切行，末尾空行只定一种语义；门禁（保持 Core 违规码与文案）、adapter（保留 160 行上限）、修复提示（允许截断）各自保留差异策略。buildSnippetRepairHint 接收 gateViolations，只从违规 ref 中挑可读范围，找不到时只列违规路径与文件实际行数，候选集合取 sourceRefs ∪ reasoning.sources。
- 对外影响：visible；需要决定：是
- 待回答：末尾换行文件的 path:N+1（N 为最后一行）统一判为有效还是越界？门禁结论对模型可见。

### I31（medium）危险命令黑名单只认命令位置与四种 wrapper：timeout/nice/time/stdbuf/xargs/find -exec/反引号包裹的 rm -r -f 放行；正则预检又误拦参数中的 sudo/su/dd

- 发现：U16-F2, U16-F13
- 根因：unwrapLiteralCommand 只解 env/command/exec/nohup；find 的 -exec 不作为嵌套命令检查；词法器不把反引号视为命令替换边界，正则边界字符类含 '(' 不含反引号。另一方面原始正则预检对任意位置的 su/sudo/dd 单词生效，'rg -n sudo src'、'git log --grep su' 被当作提权拦截，与 119 行注释矛盾。GenerateAnalyze/ScanAnalyze/System 能力只靠这份黑名单加 project-write 沙箱。
- 文件：`src/tools/runtime/handlers/terminalSafety.ts`, `test/runtime-terminal-safety.test.ts`
- 修法：unwrapLiteralCommand 增加 timeout（跳过选项与时长）、nice/ionice（跳过 -n/-c 值）、time（-p）、stdbuf、setsid、xargs（跳过其带值选项）的解包；find 的 -exec/-execdir/-ok/-okdir 截取到 ';' 或 '+' 递归检查；反引号与 '$(' 同样切分递归，或未加引号的反引号直接 fail-closed；在 wrapper 补齐后把 sudo/su/dd 判定交给 token 级命令位置检查，正则预检只保留 token 化无法表达的模式。注释写清黑名单是启发式纵深防御，真正写边界是宿主沙箱 profile。
- 对外影响：visible；需要决定：是
- 待回答：接受新增 wrapper 解包后更多命令被拦、以及 'rg -n sudo' 类取证命令不再被误拦吗？

### I33（medium）证据展开对台账条目的选择与记录失真：候选提示先到先得漏掉带区间条目，引用推断先截前 5 条子串命中再精确过滤并取最早条目，全丢回退仍记入 dropped

- 发现：U16-F7, U16-F10, U16-F9
- 根因：buildEvidenceCandidatesHint 按采集序（旧→新）去重，先 search 后 read 同一文件时带区间的 read 条目被 file-only 条目占住；超过 5 个带区间文件时展示最旧的 5 个。inferEvidenceRefsFromSources 调 searchByFile(limit=5) 后才做 entry.file===filePart 精确过滤，子串干扰可挤掉精确条目，且总取最早条目（可能是过期或无区间的）。sanitizeList 在 kept 为空回退原列表前已 push 到 dropped，日志与 evidence_sanitized 统计失真，且 sources/sourceRefs 同一路径记两次。
- 文件：`src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `test/SubmissionSanitize.test.ts`
- 修法：提示：从新到旧遍历，先为每个文件取最新带区间条目（最多 5），再为其余文件补裸文件名，文案改为“台账共 N 个可引用文件”。推断：searchByFile 不设小上限（或用 stats().entries），先精确过滤，再优先最新带 range 条目、其次最新 file-only 条目，保持每文件一条、总数 5。sanitizeList 用局部 droppedHere，仅 kept.length>0 时并入；全丢回退记入新的 retainedUnresolved（内部类型），authoring 单独打印且不计 evidence_sanitized。
- 对外影响：internal；需要决定：否

### I34（medium）file-only 台账条目一律按内容 'NN:' 前缀派生行号，terminal.exec/降级读视图条目会产出伪造的 file:line

- 发现：U16-F8
- 根因：派生逻辑原为 code.search 分组条目设计，但 EvidenceCapture 的通用兜底会把 terminal.exec 输出归属到命令中的首个仓内路径且不设 range，code.read 的 outline/delta 降级视图同样是 file-only；kernel EvidenceLedgerLike 的返回类型不带 tool 字段，展开函数无法区分来源。cat openapi.yaml 中的 '404:' 会被展开成 file:404-404，导致 SOURCE_REF_LINE_OUT_OF_RANGE 误拒或持久化错误行号。
- 文件：`src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/kernel/context.ts`, `test/SubmissionSanitize.test.ts`
- 修法：在 kernel EvidenceLedgerLike.get/search/listRecent 的返回类型中加入可选 tool 字段（EvidenceLedgerStore 条目已带 tool；ProductionEvidenceLedgerAuthority 若实现该接口也需透传），只在 tool==='code.search' 时派生命中行标签，其余 file-only 条目保持裸文件标签并打 debug 诊断。同步更新 SubmissionSanitize.test.ts 的 P1c terminal 用例。代价：grep -n 的终端输出不再自动得到行号标签。
- 对外影响：internal；需要决定：否

### I37（medium）维度运行强制使用 allowedKnowledgeTypes[0]，静默覆盖模型给出的合法 knowledgeType

- 发现：U17-F3
- 根因：buildSubmissionInput 在有 dimensionMeta 时无条件取 allowed[0]，没有日志；宿主 DimensionRuntimeBuilder 以 dimConfig.allowedKnowledgeTypes 构造 dimensionMeta，所有维度的所有候选都只得到第一个类型。维度 submit schema 也没有向模型暴露 knowledgeType 枚举，单改 input.ts 修复分支很少被触发。
- 文件：`src/tools/runtime/handlers/knowledge/input.ts`, `src/tools/runtime/registry.ts`, `src/tools/runtime/parameters.ts`, `src/agent/prompts/insightProducer.ts`
- 修法：模型给出的 knowledgeType 在 allowedKnowledgeTypes 内时采用，缺失或不在列表时回落 allowed[0] 并打含原值/替换值/dimensionId 的诊断；在 applyDimensionSubmitSchemaVariant 中按当前维度的 allowedKnowledgeTypes 给 knowledgeType 加可选 enum，并在 Producer 提示中说明由模型自选。补“列表内保留、列表外替换并留日志、缺失取 allowed[0]”测试。
- 对外影响：visible；需要决定：是
- 待回答：是否让模型在维度允许的类型中自选 knowledgeType（会改变入库类型分布与维度 submit schema）？

### I38（medium）去项目名前缀的正则没有词边界：'WebSocket' 变 'Socket'、'AlembicCore' 变 'Core'，且原地改写 params、不留日志

- 发现：U17-F4
- 根因：stripProjectNamePrefix 用 ^<projectName>\s*[的—–-]?\s* 加 i 标志，项目名后不要求分隔符；改写后的标题写入 Core、作为同标题止损 key、并出现在后续日志中，改写本身无日志。
- 文件：`src/tools/runtime/handlers/knowledge/input.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：要求项目名后紧跟分隔符或串尾（如 ^<escaped>(?=$|[\s的—–:：\-])\s*[的—–:：\-]?\s*）；改写时打 info 日志（原标题、新标题、项目名）；改为纯投影，不改调用方 params。补 WebSocket/Apis/AlembicCore 不被截断、'web 的路由约定' 仍去前缀、params 不变的测试。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错（入库标题不再被改坏），可否批量授权？

### I39（medium）提交拒绝止损与修复计量只覆盖部分分支：前置证据拒绝不计 streak/total 也不附 STOP，F4f 裸路径规范化不计数

- 发现：U17-F5, U18-F5
- 根因：authoring.ts 只在最终门禁拒绝分支累加 gateRejectStreak/Total 并按 3/12 两档附 STOP；expansion 失败与 EVIDENCE_REFS_REQUIRED 直接 return，换标题即可绕过同标题止损，模型可一直重试到 maxSubmits 或 stage_timeout。normalizeBareSourceRefs 改写时只打 info，不 bump 修复层计数，评估 harness 的 repair-hit-rate 中 F4f 恒为 0；sessionState.ts 注释的层清单与真实键不符，测试样例还用不存在的 core_code_backfilled 键。
- 文件：`src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `src/tools/runtime/handlers/knowledge/sessionState.ts`, `test/pipeline-outcome-abandoned.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：提取局部 recordRejectAndDirective(dimId)，封装 streak/total 累加、STOP 指令选择与止损日志，在 expansion 失败、EVIDENCE_REFS_REQUIRED 与最终门禁三处调用并把指令拼进 fail 文案；同标题硬止损与必填项拒绝是否计入 total 由维护者确定（建议计入 total）。normalizeBareSourceRefs 改为返回 {item, changed}，changed 时 bump 'bare_refs_normalized'；sessionState.ts 注释与真实键一一对应，测试样例换真实键；在 sessionState.ts 定义 SessionCounters 接口。补“连续 3 次 EVIDENCE_REFS_REQUIRED 后出现 STOP、第 12 次出现预算上限指令”测试。
- 对外影响：internal；需要决定：否

### I43（medium）提交结果映射不完整：Core merged（整合提案）被折叠成无日志的 ok 'processed'，createOrStage 期间取消的已提交写入不带 KNOWLEDGE_MUTATION_COMPLETED_AFTER_ABORT

- 发现：U18-F1, U18-F3
- 根因：submission.ts 只对 created/duplicates/rejected/blocked 有分支，Core 在 merge/reorganize 并创建提案时返回 created=[]、merged=[1]，落入兜底 processed；GenerateProduce 提示只教了 created/duplicate_blocked 两种路由，模型会改写重提或误报成功。completeCreatedSubmission 在已取消时只记 READINESS_UNAVAILABLE/SESSION_SAVE_SKIPPED，与 knowledge.manage 使用的 completedMutationMeta 不一致。
- 文件：`src/tools/runtime/handlers/knowledge/submission.ts`, `src/tools/runtime/handlers/knowledge/submissionResult.ts`, `src/tools/runtime/toolsets/GenerateProduce.ts`, `test/recipe-production-profile-adapter.test.ts`
- 修法：在 duplicates 分支后增加 merged 分支：Logger.warn（标题、dim、proposalId、targetRecipeId、type）并返回 ok({status:'merged_into_proposal', proposalId, proposalType, targetRecipeId, targetTitle, message, codeEvidence})（不计入已持久化提交），GenerateProduce 提示补一句路由；pendingSemanticReview 非空时附到 data 或诊断；兜底分支改为 warn + 带 status 的 degraded/fail；以 Core 结果类型穷举做集中映射。completeCreatedSubmission 入口在已取消时合并 completedMutationMeta(ctx,'submit')，readiness 预取消可改记 KNOWLEDGE_READINESS_SKIPPED_AFTER_ABORT；扩展已有取消用例断言具体 code（有/无 sessionStore）。
- 对外影响：visible；需要决定：是
- 待回答：新增工具结果 status 'merged_into_proposal' 的命名与提示路由是否认可？兜底分支由 ok 改为 degraded/fail 是否认可？

### I46（medium）SOUL.md 在生产中静默缺失：@alembic/agent 包内没有 SOUL.md、宿主不传 soulPath，Conversation 的人格恒为 null；读取失败与 sources.ts 的 ref 读取失败都用裸 catch

- 发现：U18-F10
- 根因：PACKAGE_ROOT 解析到 Agent 包根，只有宿主 ../Alembic/SOUL.md 存在；existsSync 为假分支与读取异常分支都不打日志。sources.ts:67 的裸 catch 只影响修复提示。
- 文件：`src/tools/runtime/toolsets/Conversation.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `src/agent/profiles/presets/chatPreset.ts`, `../Alembic/SOUL.md`
- 修法：Conversation 改 catch (err: unknown)，读取失败打 warn（路径与错误），文件不存在时打 warn/info 并区分显式 soulPath 与默认路径；sources.ts:67 改 catch (err: unknown) 并打 debug。归属二选一（跨仓）：宿主经 profile/opts 传 soulPath，或把 SOUL.md 移入 Agent 包并加入 package.json files。补“默认路径缺失时产生诊断”测试。
- 对外影响：cross-repo；需要决定：是
- 待回答：SOUL.md 归属宿主（传 soulPath）还是 Agent 包（随包发布）？

### I06（low）公开面上无生产消费者的 API：executeParallel/getSchemas、SearchCache.makeKey/has、scan_analyze/system_interaction 与可变 register/_registry

- 发现：U12-F9, U12-F10, U18-F9
- 根因：这些导出只被测试或注册表引用：executeParallel 绕过排队后的可用性重读且总预算可超 tokenBudget；makeKey 的键维度与 code.search 真实键不一致；System 能力开放 code.write 与无 allowlist 的 terminal.exec，任何 profile skills 写上 system_interaction 即获得这些权限；register/_registry 是可变全局。
- 文件：`src/tools/runtime/router.ts`, `src/tools/runtime/cache/SearchCache.ts`, `src/tools/runtime/toolsets/CapabilityRegistry.ts`, `src/tools/runtime/toolsets/ScanAnalyze.ts`, `src/tools/runtime/toolsets/System.ts`, `config/agent-public-api-signatures.json`
- 修法：依赖待决事项②：收窄时删除 executeParallel（getSchemas 改内部或仅测试）、makeKey/has/createdAt、ScanAnalyze/System 的注册与导出，register/_registry 改模块私有，并更新签名快照；保留时 executeParallel 透传 getAvailability 并按 tokenBudget 封顶，makeKey 改为对象参数作为 code.search 键的唯一来源。决定前至少从注册表移除 system_interaction 或给 System 加 commandAllowlist，并补“编译后的 profile 不能解析到 system_interaction”测试。
- 对外影响：public-api；需要决定：是
- 待回答：待决事项②（公开面收窄）是否覆盖这三组导出？决定前是否先把 system_interaction 从 CapabilityRegistry 移除？

### I12（low）压缩链与终端附属步骤的失败不可观测：parser 内 catch 使 parser-error 分支不可达，compressSync 静默走 generic，terminal 吞掉压缩器与审计 sink 异常

- 发现：U13-F12, U13-F15, U16-F11
- 根因：8 个 parser 都 catch 后 void err 返回 null，OutputCompressor 只能记 unrecognized-output；compressSync 在 parser 未加载时无诊断，而干净仓库的 git status/'[no output]' 每次都以 warn 记 fallback，噪声掩盖真故障；terminal.ts 的 compressOutput 与审计写入都是空 catch。
- 文件：`src/tools/runtime/compressor/OutputCompressor.ts`, `src/tools/runtime/compressor/parsers/*.ts`, `src/tools/runtime/handlers/terminal.ts`
- 修法：保守修法（不改公开 parse* 的“不抛错”契约）：parser catch 内经模块级 reportParserError(name, err.name) 记录（不含原文）；compressSync 在未加载时记一次 parsers-not-loaded；空输出与 '[no output]' 跳过 parser 且不记 fallback；unrecognized-output 降为 debug/info，warn 留给 parser-error 与加载失败。terminal.ts 两处改 catch (err: unknown)，压缩失败加 terminal_compressor_failed 诊断，审计失败 Logger.warn（只记 commandHash）。修正 terminal.ts 文件头“截断属于本流程”的注释。
- 对外影响：internal；需要决定：否

### I18（low）code.read 按 split('\n') 计行：结尾换行多算一行，恰好 500 行的文件被降级为头尾预览、全文读多出空编号行、CRLF 残留 '\r'

- 发现：U14-F8
- 根因：readSingleFile、generateOutlineForRead、buildAstOutline 都用 content.split('\n')，而同文件 fallback 搜索已用 /\r?\n/ 并 pop 末尾空串，两处不一致。
- 文件：`src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 修法：抽本文件内 splitSourceLines(content)：按 /\r?\n/ 切分，以换行结尾时 pop 末尾空串；三处统一使用；deltaCache 与新鲜度指纹仍对原始 content 计算。补“恰好 500 行且以换行结尾走 full 且无 501 号行”与 CRLF 用例。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错，可否批量授权？

### I19（low）handler 对模型数值/字符串参数只做类型断言：code.read 负数/小数区间、terminal 负数 timeout、knowledge.search 负数 limit 与非字符串 query/id

- 发现：U14-F9, U16-F5, U18-F11
- 根因：schema 只写 type:'number'（无 minimum/integer），Ajv 放行负数与小数；code.read 的 endLine:-1 从尾部反向切片、小数行号产生 '1.5|'；terminal 的 timeout:-1 在 1ms 后被杀并报 unknown-termination；knowledge.search 负数 limit 原样传给宿主、非字符串 query/id 进入宿主端口。同文件中 maxLines、prime 已有归一化，说明是遗漏。违反“AI 输出进入核心流程前必须校验或归一化”。
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/handlers/knowledge/queries.ts`, `src/tools/runtime/registry.ts`
- 修法：handler 侧先落地：code.read 对显式 startLine/endLine 要求正整数、startLine>endLine 明确报错、startLine>lineCount 返回空区间并附警告；terminal 的 timeout 非有限正数时回落 30000 并加 terminal_timeout_normalized，137 中断诊断带上生效 timeout；knowledge.search/detail 的 query/id 用 typeof+trim，limit 夹在 [1,50]（默认 10），kind/category 做 typeof 检查。schema 是否加 integer/minimum/maximum 另行决定。
- 对外影响：visible；需要决定：是
- 待回答：是否同时在 registry schema 上收紧 integer/minimum/maximum（模型可见契约变化）？handler 侧归一化可否批量授权？

### I20（low）code.structure 递归遍历不检查 abortSignal、不限条目数，单个子目录 readdir 失败让整次调用失败

- 发现：U14-F13
- 根因：handleStructure 与 buildDirectoryTree 不读取 ctx.abortSignal，也不计数；任一子目录 EACCES 冒泡到外层 catch。深度上限 5 加 IGNORED_DIRS 限制了规模。
- 文件：`src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 修法：把 signal 与共享计数器传入 buildDirectoryTree：每次 readdir 前检查 aborted，取消时返回已构造部分并带 degraded/incomplete；约 400 行上限，超限附 code_structure_truncated；子目录 readdir 失败标 '<unreadable>' 并计入 warning，根目录失败仍 fail。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错，可否批量授权？

### I21（low）evidence.get 把“id 存在但子区间越界/落在截断尾部”误报为“无法解析 id”，截断提示也没说明 range 条目用文件行号

- 发现：U14-F7
- 根因：EvidenceLedgerStore.get 在子区间无效时返回 null，evidence.ts 对所有 null 一律报“只能引用 [evidence] 标注过的条目 id”；registry 参数说明写 '1-indexed sub-range'，与 range 条目使用文件绝对行号的设计不符。memory.ts:145 与 submitEvidenceExpansion.ts:84 有同类文案。
- 文件：`src/tools/runtime/handlers/evidence.ts`, `src/tools/runtime/registry.ts`, `src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`
- 修法：ledger.get(ref) 为 null 且含 '@' 时用基础 id 再查；基础条目存在则返回“子区间越界/位于截断尾部”，写明可用区间（range 条目用 range.start-range.end，无 range 条目用 1-lineCount）；截断提示按是否带 range 给具体示例；registry 说明改为“range 条目用文件行号，无 range 条目用条目内 1 起行号”；memory 与 submit 同类文案一并区分。补三种错误文案各不相同的测试。
- 对外影响：visible；需要决定：是
- 待回答：仅模型可见文案变化，可否批量授权？

### I22（low）graph.query(search) 的读取器顺序沿用旧宿主形态，在唯一生产宿主上每次都被标 fallbackUsed 并附 GRAPH_QUERY_FALLBACK

- 发现：U15-F1
- 根因：search 的读取器顺序是 [codeEntityGraph.search, projectGraph.searchEntities]，生产宿主的 codeEntityGraph 只有 impactAnalysis，第一项恒为 undefined，循环把 selected 设为 1，单次调用的诊断恒为回退；运行级 AgentDiagnostics 并不受影响（核实已纠正原发现的说法）。class/callers/callees 都是项目图优先。
- 文件：`src/tools/runtime/handlers/graph.ts`, `test/tool-system.test.ts`
- 修法：把 search 改为 [projectGraph.searchEntities, codeEntityGraph.search]，与其他 type 一致；或只在已调用的前序读取器返回空时才记 fallback（主端口缺失不算回退）。同步修改 test/tool-system.test.ts:715-752 依赖旧优先级的用例，补按生产宿主形态断言 fallbackUsed=false 的用例。旧端口删除留给待决事项③。
- 对外影响：internal；需要决定：否

### I23（low）旧宿主兼容分支无生产者：noteFinding 字符串回执、codeEntityGraph.queryEntity/queryCallGraph/search 与 overrides/extensions 读取器、顶层 _submitTitleAttempts 别名、prime 的 knowledgeRepo search-only 回落

- 发现：U15-F9, U15-F10, U17-F8, U18-F6
- 根因：唯一生产宿主 ../Alembic 只提供对象回执的 MemoryCoordinator、只有 impactAnalysis 的 codeEntityGraph、不预写顶层 _submitTitleAttempts、并通过 knowledgeRead 提供详情；这些分支只被测试替身触发，维持“两套宿主接口”的假象。其中 prime 的 search-only 回落还缺 degraded 诊断，guidance 仍要求遵循 do/dont。
- 文件：`src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/graph.ts`, `src/tools/runtime/availability.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/knowledge/queries.ts`, `src/tools/kernel/registry.ts`, `config/implicit-keys.json`, `test/tool-system.test.ts`, `test/recipe-production-profile-adapter.test.ts`, `test/tool-runtime-contract.test.ts`
- 修法：决定前先做不涉及删除的部分：prime search-only 分支追加 KNOWLEDGE_PRIME_SEARCH_ONLY 诊断与 degraded，guidance 改为不承诺 do/dont 的文案；在 queryReaders、normalizeNoteFindingResult、顶层别名旁用中文注明消费者与移除条件。确认单宿主后：删除字符串回执分支并把 MemoryCoordinatorLike.noteFinding 收窄（类型层公开契约）；删除旧端口读取器与 overrides/extensions 两个 query type（registry enum 同步，模型可见 schema 变化）；删除顶层 _submitTitleAttempts 读写与 implicit-keys 登记；考虑强制要求 knowledgeRead。
- 对外影响：cross-repo；需要决定：是
- 待回答：待决事项③：是否确认 ../Alembic 是唯一宿主、可删除这四类兼容分支？

### I26（low）memory handler 对运行时状态的反映不实：get_previous_evidence 把未接线/检索失败报成“没有前序证据”，note_finding 无台账降级无诊断、round 恒为 0

- 发现：U15-F5, U15-F6, U15-F7
- 根因：handler 只调 searchEvidence()，丢弃 searchEvidenceWithDiagnostics 中的 MEMORY_EVIDENCE_STORE_MISSING/SEARCH_FAILED；协调器缺失也返回同一句；note_finding 无台账分支只把 unverified 写进文本、ok 不带 degraded；round 读自 schema 未声明的 params.round，而轮次已在 ctx.runtime.iteration。与 graph handler“未接线不当成空”的原则相反。
- 文件：`src/tools/runtime/handlers/memory.ts`, `src/tools/kernel/registry.ts`, `test/tool-runtime-contract.test.ts`
- 修法：在 kernel MemoryCoordinatorLike 增加可选 searchEvidenceWithDiagnostics 类型声明（只改类型），handler 优先调用：degraded/ok:false 时返回 ok 但带 _meta.degraded 与原诊断码，message 写明“本次运行没有前序证据存储/检索失败”；协调器缺失用 MEMORY_EVIDENCE_COORDINATOR_MISSING。note_finding 无台账分支返回 degraded + MEMORY_FINDING_UNVERIFIED_NO_LEDGER。round 改读 ctx.runtime.iteration。
- 对外影响：visible；需要决定：是
- 待回答：在公开类型 MemoryCoordinatorLike 上增加可选方法（类型层增量）是否可以？

### I27（low）provenance.evidenceRefs 用未固定区域的 localeCompare 排序，进入 Core profileHash/documentSetHash（158f9b1 遗漏）

- 发现：U15-F8
- 根因：distinctSorted 不带区域参数，sv_SE 等区域下排序与 en/zh/C 不同；只有同一配方在不同区域进程里重新撰写时才得到不同哈希。
- 文件：`src/tools/runtime/handlers/recipeProductionAdapter.ts`, `test/strict-canonical-locale.test.ts`
- 修法：短期与 158f9b1 一致改为 localeCompare(right, 'en')，并把本文件加入 strict-canonical-locale 测试扫描范围。是否改为码元序及已持久化哈希迁移属于待决事项⑥。
- 对外影响：internal；需要决定：否

### I28（low）非公开面的死代码：knowledge.ts 重导出 Core 软规则函数、@deprecated KnowledgeRepoLike、code.search 单数 pattern 回退

- 发现：U15-F11, U17-F9, U14-F14
- 根因：三者都没有生产消费者：重导出只被一条引用相等断言守护；KnowledgeRepoLike 全仓无引用；pattern 单数回退因 schema required:['patterns'] 在 Ajv 阶段即被拒，不可达。它们误导维护者以为存在外部消费者或兼容需求。
- 文件：`src/tools/runtime/handlers/knowledge.ts`, `src/tools/runtime/handlers/knowledge/contracts.ts`, `src/tools/runtime/handlers/code.ts`, `test/recipe-authoring-inprocess-flatten.test.ts`
- 修法：删除 knowledge.ts 第 8 行重导出并修改文件头注释，测试改为从 authoring 路径断言不重复实现或删除该断言；删除 KnowledgeRepoLike（先确认没有被公开入口 export * 带出，删除后跑 tsc 与签名检查）；code.search 改为只读 params.patterns，保留空数组 fail。SignalDetector 中的 pattern 单数读取另行处理。
- 对外影响：internal；需要决定：否

### I29（low）注释漂移：registry 扩展方式与“按引用直达”、recipeAuthoringGate“逐字节复刻 host resolver/gateway.create”、memory M3 verified 判定、悬空的 buildEvidenceCandidatesHint 注释

- 发现：U11-F7, U15-F12, U15-F13, U16-F15
- 根因：注释描述的设计已被后续改动取代：新增动作需同步 handler/availability/toolsets/phaseGates；投影已深拷贝；in-process resolver 额外做了符号链接越界判定、实际写路径是 createOrStage；verified 已放宽为“有 file 即 verified”；435 行注释错位。
- 文件：`src/tools/runtime/registry.ts`, `src/tools/runtime/handlers/recipeAuthoringGate.ts`, `src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`
- 修法：registry 头注释列出新增动作需同步的位置，870 行改为“投影已深拷贝、变体仍只返回克隆”；recipeAuthoringGate 注明在 Plugin 版基础上增加了符号链接越界防护（不得为“逐字节一致”回退），gateway.create 改为 recipeGateway.createOrStage，“host 侧”明确指 AlembicPlugin；memory.ts:130-132 与 148-155 统一；435-438 注释移到 buildEvidenceCandidatesHint 之前。纯注释。
- 对外影响：none；需要决定：否

### I35（low）terminal handler 结果归类与归一不足：审计不区分拦截/缺沙箱/非零退出/中断，降级分支 exitCode 可能是字符串、执行器返回值未归一化

- 发现：U16-F6, U16-F14
- 根因：buildTerminalAuditEntry 对所有 failure 一律写 'terminal.exec failed'；降级分支 catch 后用类型断言读 e.code，maxBuffer 超限时 exitCode 为字符串 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'；宿主执行器返回的 stdout/stderr/exitCode 不做 typeof 校验。违反 catch 类型守卫与“宿主事件先归一化”规则。
- 文件：`src/tools/runtime/handlers/terminal.ts`, `test/runtime-terminal-safety.test.ts`
- 修法：finish 接收稳定失败分类码写入审计 error（invalid:missing_command、blocked:cwd_outside_root、blocked:<rule>、blocked-allowlist:<rule>、blocked:terminal_sandbox_required、exit:<code>、interrupted:<status>、executor-threw:<status>），只用规则 id 与状态码，保持命令脱敏断言；降级分支 typeof e.code==='number' ? e.code : 1，字符串 code 写入诊断；执行器结果按 typeof/Number.isInteger 归一化并在发生时加诊断。补 maxBuffer 超限用例。
- 对外影响：visible；需要决定：是
- 待回答：宿主审计的 error 字段改为上述稳定分类码，是否认可其格式？

### I40（low）进化 outcome:'error' 一律当作已开始写入：Core 明确未写入的 'Recipe not found' 也报成 writeState unknown + requiresReadback + degraded

- 发现：U17-F6
- 根因：management.ts 对 error 固定传 writeStarted=true；Core ProposalGateway.submit 在 findById 为空或未知 action 时于写入前返回 error，只有 #immediateDeprecate 的 catch 可能处于写入中途；EvolutionResult 没有可区分的结构化字段，Agent 不应匹配错误字符串。
- 文件：`src/tools/runtime/handlers/knowledge/management.ts`, `../AlembicCore/src（ProposalGateway、EvolutionResult）`
- 修法：跨仓：先在 Core EvolutionResult 增加结构化字段（如 code: 'RECIPE_NOT_FOUND'|'UNKNOWN_ACTION' 或 writeState:'not-started'），在 ProposalGateway 写入前的两个早返回处填写；Agent 按该字段传 writeStarted=false，缺失时保持保守的 true。补 not-found 单测断言 writeState='not-started'、requiresReadback=false。
- 对外影响：cross-repo；需要决定：是
- 待回答：是否在 Core 的 EvolutionResult 增加结构化 code/writeState 字段（Core 仓库变更）？

### I41（low）进化决策的 confidence 与 source 默认值替换无日志：evolve 代填 0.9 让缺省提案直接进入 observing，非法 source 静默回落

- 发现：U17-F7
- 根因：模型与参数都未给 confidence 时 evolve 代填 0.9、deprecate 代填 0.7，Core EvolutionPolicy 据此决定初始状态；resolveEvolutionSource 遇非法字符串静默回落为 alembic-agent，失去 metabolism 不立即废弃的保护。违反 fallback 必须有日志的规则。
- 文件：`src/tools/runtime/handlers/knowledge/management.ts`
- 修法：confidence 采用默认值时打 info（operation、id、代填值）并在 evidence 中加 confidenceDefaulted:true；source 为非空但非法字符串时打 warn（原值与回落值）。是否把 evolve 默认值降到 0.7 以下属于产品决策，不随本修复修改。
- 对外影响：internal；需要决定：否

### I42（low）advisory 分层后 waiver 申辩与每会话 5 次上限已不再决定是否放行，schema 描述与实际语义不一致

- 发现：U17-F10
- 根因：Core applyStyleWaiver 与 isSoftAuthoringViolation 使用同一软规则集合，凡 waiver 能放行的情况 advisory 分层同样无条件放行；waiver 只剩“跳过修复子调用、以 styleWaiver 代替 styleAdvisories 落库”两点作用，会话上限只是日志摆设；registry 仍告诉模型“软规则被拒后带理由重提即可通过”，与 2026-07-04“软门不阻断”的裁定漂移，模型会多花一个回合。
- 文件：`src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/registry.ts`
- 修法：保留 waiver：改 waiverJustification 描述为“软违规会自动作为 advisory 入库，该字段只用于附理由并跳过自动修复”，删除或改写 session waivers=x/5 的上限措辞与注释。删除 waiver：移除 authoring.ts:232-254 与 schema 字段（模型可见工具 schema 变更），同步测试。不改 Core。
- 对外影响：visible；需要决定：是
- 待回答：waiver 保留（改描述）还是删除（改 schema）？

### I44（low）ScanProduce 未开放 evidence.get/search，但带维度台账的扫描 Produce 拒绝提示要求模型调用 evidence.search

- 发现：U18-F4
- 根因：扫描运行经 _dimensionScopeId 打开台账，authoring.ts 遇 INSUFFICIENT_EVIDENCE/SOURCE_REF_NOT_FOUND/EVIDENCE_STALE 时提示调用 evidence.search，被 accessGates 判为不允许，白白消耗一轮（扫描 Produce 只有 12-24 轮、10 次提交）。
- 文件：`src/tools/runtime/toolsets/ScanProduce.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `test/tool-runtime-contract.test.ts`
- 修法：二选一：给 ScanProduce 常规模式加 evidence:['get','search'] 并在提示说明自救通道；或让拒绝提示按当前运行允许的工具生成。补“scan_production 的 allowedTools 与拒绝提示提到的工具一致”测试。
- 对外影响：visible；需要决定：是
- 待回答：选择给 ScanProduce 开放 evidence 工具（改变扫描阶段工具 schema），还是改拒绝提示按可用工具生成？

### I45（low）GenerateProduce/ScanProduce 的 strictColdStart 构造分支在生产中不可达，只有测试锁定，形成虚假保证

- 发现：U18-F8
- 根因：CapabilityRegistry.create 从 builder 收到的 opts 不含 strictColdStart；严格链阶段使用 capabilities:[]；宿主不直接构造这两个类。
- 文件：`src/tools/runtime/toolsets/GenerateProduce.ts`, `src/tools/runtime/toolsets/ScanProduce.ts`, `test/strict-production-chain.test.ts`, `config/agent-public-api-signatures.json`
- 修法：依赖待决事项④：若严格链确定以 capabilities:[] 表达，删除两个类的 strictColdStart 选项与 promptFragment 分支，测试改为断言严格阶段配置的 capabilities/additionalTools 为空，同步签名快照。决定前先加注释说明该分支无生产调用方。
- 对外影响：public-api；需要决定：是
- 待回答：待决事项④：严格链是否确定以 capabilities:[] 表达、可删除 strictColdStart 构造分支？

### I47（low）Evolution commandAllowlist.intent 声明 network:'none'/filesystem:'read-only'，但全仓没有任何地方消费或执行

- 发现：U18-F12
- 根因：terminal handler 与 accessGates 只消费 .bins，宿主 SandboxExecutorBridge 固定 project-write 并传入完整 process.env，不接收 intent；allowlist 中的 npm/vitest/node 可联网写文件。测试只锁定声明本身，给审阅者虚假保证。
- 文件：`src/tools/runtime/toolsets/Evolution.ts`, `src/tools/kernel/registry.ts`, `test/tool-runtime-contract.test.ts`, `../Alembic/lib/tools/ToolContextFactory.ts`
- 修法：短期：在 TerminalCommandAllowlist.intent 类型注释与 Evolution 中写明“仅声明、当前不执行，实际约束只有 bins”（并入注释包）。长期二选一：把 intent 传给 sandboxExecutor 由宿主选择 read-only/无网络 profile（跨仓，可同时降低 I30 的影响），或删除/改名该字段（kernel 类型 public-api 变更，更新签名快照与测试）。
- 对外影响：cross-repo；需要决定：是
- 待回答：是否由宿主按 capability intent 选择 read-only/无网络沙箱 profile（跨仓），还是删除 intent 字段？

## 已驳回的发现（不进入问题清单）

- U11-F2：深度槽里的 file:line 是 Core reviewRecipeDepth 的接地输入格式，改成台账 id 会让接地失效；属有意设计。
- U11-F6：generateLightweightSchemas 与 querySchemas 调用同一对投影函数，不会分叉；去留只随待决事项②。
- U12-F11：exclusive 屏障已有参数化用例覆盖读写交错与排队取消。
- U18-F2：进化门把 supersedes 计为 evolved 的场景在生产进化阶段不可达；残留的 produce 阶段可观测性缺口可另立低优先级条目。

## 修复包顺序

顺序原则：注释/死代码先行；契约（可用性、路由诊断、trust）先于实现；被调用者（缓存、terminalSafety、压缩器 parser）先于调用者（terminal handler、code handler）；知识提交链按“来源读取单源 → 风格修复 → 输入归一 → 计量 → 结果映射”推进；权限约束在路由契约稳定后落地；待决事项与跨仓放最后。

| 序 | 包 | 问题 | 影响 | 需决定 |
|---|---|---|---|---|
| 1 | P01 注释与文案纠偏（无行为变化） | I29, I47 | none | 否 |
| 2 | P02 非公开死代码清理与固定排序区域 | I28, I27 | internal | 否 |
| 3 | P03 可用性快照与 handler 拒绝条件对齐 | I01 | visible | 是 |
| 4 | P04 路由与参数层诊断补齐 | I02 | visible | 是 |
| 5 | P05 envelope trust 元数据按来源派生 | I03 | visible | 是 |
| 6 | P06 DeltaCache 增量回退、不可见条目瘦身与指纹单源 | I04 | internal | 否 |
| 7 | P07 Evolution 只读 allowlist 收紧 | I30 | visible | 是 |
| 8 | P08 危险命令黑名单 wrapper 解包与反引号处理 | I31 | visible | 是 |
| 9 | P09 git 系 parser 事实纠错 | I08 | visible | 是 |
| 10 | P10 lint/test/tree/package parser 纠错 | I09, I10 | visible | 是 |
| 11 | P11 压缩流水线策略与 fallback 可观测 | I07, I12 | visible | 是 |
| 12 | P12 terminal handler：预算对齐、参数归一、审计分类与异常可观测 | I11, I35, I19, I12 | visible | 是 |
| 13 | P13 code.search 多 pattern 完整性与计数语义 | I13 | visible | 是 |
| 14 | P14 code.search fallback 语义对齐 | I14 | visible | 是 |
| 15 | P15 code.search 缓存失效与命中可观测 | I05 | visible | 是 |
| 16 | P16 code.write 保护路径按段匹配 | I15 | visible | 是 |
| 17 | P17 code.read/structure 降级、部分结果与边界健壮性 | I17, I18, I20, I19 | visible | 是 |
| 18 | P18 evidence.get 子区间错误归类与坐标说明 | I21 | visible | 是 |
| 19 | P19 证据展开：台账条目选择、净化记录与 file-only 行号派生 | I33, I34 | internal | 否 |
| 20 | P20 graph 读取器顺序与回退判定 | I22 | internal | 否 |
| 21 | P21 memory handler 降级诊断与轮次 | I26 | visible | 是 |
| 22 | P22 有界来源读取单源化与 adapter profile 证据一致性 | I25, I24 | visible | 是 |
| 23 | P23 风格修复采纳条件与 markdown 保真 | I32 | internal | 否 |
| 24 | P24 提交输入归一化：knowledgeType 自选与标题前缀词边界 | I37, I38 | visible | 是 |
| 25 | P25 拒绝止损与修复层计量统一 | I39 | internal | 否 |
| 26 | P26 提交结果映射完整化 | I43 | visible | 是 |
| 27 | P27 knowledge 查询参数归一与 prime search-only 诊断 | I19, I23 | visible | 是 |
| 28 | P28 进化管理默认值与回落日志 | I41 | internal | 否 |
| 29 | P29 knowledge.manage 操作级 allowlist | I36 | public-api | 是 |
| 30 | P30 ScanProduce 证据自救通道 | I44 | visible | 是 |
| 31 | P31 Conversation 与 sources 的读取失败日志 | I46 | internal | 否 |
| 32 | P32 waiver 契约去留 | I42 | visible | 是 |
| 33 | P33 公开面收窄候选（待决事项②） | I06, I12 | public-api | 是 |
| 34 | P34 旧宿主兼容分支删除（待决事项③） | I23 | cross-repo | 是 |
| 35 | P35 strictColdStart 构造分支（待决事项④） | I45 | public-api | 是 |
| 36 | P36 AST outline 端口（待决事项⑤，跨仓） | I16 | cross-repo | 是 |
| 37 | P37 进化 error 的结构化写入状态（Core 跨仓） | I40 | cross-repo | 是 |
| 38 | P38 终端 intent 与宿主沙箱 profile（跨仓） | I47, I46 | cross-repo | 是 |

### P01 注释与文案纠偏（无行为变化）

- 问题：I29, I47
- 文件：`src/tools/runtime/registry.ts`, `src/tools/runtime/handlers/recipeAuthoringGate.ts`, `src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/runtime/toolsets/Evolution.ts`, `src/tools/kernel/registry.ts`, `src/tools/runtime/handlers/terminal.ts`
- 做法：按 I29 修正四处过时注释；在 TerminalCommandAllowlist.intent 与 Evolution 注明“仅声明、当前不执行”；修正 terminal.ts 文件头“截断属于本流程”的说法。只改注释。
- 测试（先 RED）与同步调整：无需新测试；运行 npx tsc -p tsconfig.json --noEmit 与 lint 确认无代码变化。
- 风险：极低。
- 对外影响：none；需要决定：否

### P02 非公开死代码清理与固定排序区域

- 问题：I28, I27
- 文件：`src/tools/runtime/handlers/knowledge.ts`, `src/tools/runtime/handlers/knowledge/contracts.ts`, `src/tools/runtime/handlers/code.ts`, `src/tools/runtime/handlers/recipeProductionAdapter.ts`, `test/recipe-authoring-inprocess-flatten.test.ts`, `test/strict-canonical-locale.test.ts`
- 做法：删除 knowledge.ts 重导出、KnowledgeRepoLike、code.search 单数 pattern 回退；recipeProductionAdapter.distinctSorted 改为 localeCompare(right, 'en')。码元序迁移留给待决事项⑥。
- 测试（先 RED）与同步调整：RED：把 recipeProductionAdapter.ts 加入 strict-canonical-locale.test.ts 的扫描范围（当前应失败）。同步：recipe-authoring-inprocess-flatten.test.ts 删除或改写引用相等断言。删除后跑 tsc 与公开面签名检查，确认 KnowledgeRepoLike 未被 export * 带出。
- 风险：低；排序变化只影响新撰写配方的 evidenceRefs 顺序（en 与常见区域一致）。
- 对外影响：internal；需要决定：否

### P03 可用性快照与 handler 拒绝条件对齐

- 问题：I01
- 文件：`src/tools/runtime/availability.ts`, `src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/handlers/meta.ts`, `test/tool-availability.test.ts`, `test/tool-availability-prompt.test.ts`
- 做法：按 I01：快照加 terminal.exec 与 meta.review 检查，knowledge.search kind 复用 branches() 推 operation 级 unavailable 并区分两种全缺原因；terminal handler 改用 exec 方法存在性；meta.review handler 无 store 时 degraded + META_REVIEW_STORE_MISSING 兜底。另加守护测试：快照中每个 tool/action 都存在于 TOOL_REGISTRY。
- 测试（先 RED）与同步调整：RED：无 sandboxExecutor 且未许可时 actions.terminal 不含 exec 且 unavailable 有原因；allowUnsandboxedTerminal=true 时可用；无 sessionStore 时 meta.review 不可用；supportedKinds=['all'] 时 unavailable 含 recipe/candidate 两条；supportedKinds 不相交时原因不是 search 方法缺失。同步：tool-availability-prompt 中依赖旧提示文本的断言。
- 风险：中；系统提示与模型 schema 变化，需确认生产宿主（注入沙箱、sessionStoreAvailable:true）下 schema 不变。
- 对外影响：visible；需要决定：是
- 待回答：未注入沙箱的宿主不再看到 terminal.exec、系统提示多列 knowledge.search kind 分支，可否接受？meta.review 选择快照隐藏还是保留广告加 degraded？

### P04 路由与参数层诊断补齐

- 问题：I02
- 文件：`src/tools/runtime/router.ts`, `src/tools/runtime/parameters.ts`, `src/tools/runtime/adapter/ToolRouterAdapter.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I02：截断时 degraded + tool_output_truncated（enforceOutputLimit 需要 call 参数）；router catch 返回 tool_handler_threw；adapter 对 create/getAvailability 分别标注 tool_host_context_failed；Ajv 编译失败保留 message、输出 tool_parameter_schema_invalid 并缓存失败结果。
- 测试（先 RED）与同步调整：RED：超 maxOutputTokens 的字符串结果 envelope.diagnostics.degraded=true 且含 tool_output_truncated；handler 抛 TypeError 时 warnings 含 tool_handler_threw；contextFactory.create 抛错时含 tool_host_context_failed(stage:'context')；给参数加未注册 format 时返回诊断而非静默。守护：遍历 TOOL_REGISTRY 全部动作 base 与 dimension-submit 两种变体可编译。
- 风险：中；status 由 success 变 partial 会影响 runtimeBridge 与证据收集的计数，需先核对消费者。
- 对外影响：visible；需要决定：是
- 待回答：截断时 status 是否改为 partial？schema 编译失败错误码是否改为 TOOL_UNAVAILABLE？

### P05 envelope trust 元数据按来源派生

- 问题：I03
- 文件：`src/tools/runtime/adapter/ToolRouterAdapter.ts`, `src/tools/kernel/result.ts`, `src/tools/runtime/registry.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I03：在 Adapter 内按工具/动作派生 trust；kernel/result.ts 注释定义 containsSecrets 语义；可选在 ToolAction 增加 trust 提示字段并让 manifest 的 externalTrust 与之一致。
- 测试（先 RED）与同步调整：RED：对含提示注入文本的文件执行 code.read，断言 containsUntrustedText=true；terminal.exec 的 trust.source='terminal'；失败结果仍为不可信。同步：presenter 形状校验测试。
- 风险：低（当前无行为消费者），但 trust 字段对宿主可见。
- 对外影响：visible；需要决定：是
- 待回答：containsSecrets 未检测语义用注释定义还是改 kernel 类型？是否在 ToolAction 增加可选 trust 字段？

### P06 DeltaCache 增量回退、不可见条目瘦身与指纹单源

- 问题：I04
- 文件：`src/tools/runtime/cache/DeltaCache.ts`, `src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I04：diff 不小于全文时回退 full 并刷新基线（handler full 分支自带行号前缀）；不可见条目 content 存 ''；set() 的 hash 可省略、新增 isFresh(path, content)（DeltaCacheLike 增加可选方法，宿主只用 new DeltaCache 实例）；删除 code.ts freshnessFingerprint。
- 测试（先 RED）与同步调整：RED：文件首行插入后 re-read 返回 full（或紧凑 diff）；中间单行修改仍返回紧凑 delta；范围读后 get().content==='' 且 hash 可用于写前门。同步：现有 write freshness 用例应保持通过。
- 风险：低；写前门依赖指纹，需确认 isFresh 与旧 md5 结果一致。
- 对外影响：internal；需要决定：否

### P07 Evolution 只读 allowlist 收紧

- 问题：I30
- 文件：`src/tools/runtime/handlers/terminalSafety.ts`, `test/runtime-terminal-safety.test.ts`
- 做法：按 I30：node 选项段白名单、写类参数补齐（或 eslint/jest/find 参数白名单）、拒绝路径限定可执行文件。只改 terminalSafety.ts 内部，不改导出。
- 测试（先 RED）与同步调整：RED（先写，应全部失败）：'node scripts/release.mjs --test'、'node --test --import data:...'、'node --test --import=data:...'、'node --test --require ./x.cjs'、'node -r ./x.cjs --test'、'find . -fls out'、'eslint -o src/index.ts src'、'jest --outputFile=package.json'、'tsc --init --noEmit'、'./scripts/git log' 均被拦；对照：'node --test test/a.test.mjs'、'node --test --test-name-pattern foo' 仍放行。
- 风险：中；可能误拦既有 Evolution 合法命令，需对照 evolutionPreset 提示中的示例命令。
- 对外影响：visible；需要决定：是
- 待回答：接受 node 选项段白名单与拒绝路径限定可执行文件吗？是否进一步从只读 allowlist 移除 node/npm test 等会执行仓库代码的命令？

### P08 危险命令黑名单 wrapper 解包与反引号处理

- 问题：I31
- 文件：`src/tools/runtime/handlers/terminalSafety.ts`, `test/runtime-terminal-safety.test.ts`
- 做法：按 I31：补 timeout/nice/ionice/time/stdbuf/setsid/xargs 解包、find -exec 递归、反引号切分或 fail-closed；sudo/su/dd 判定移交 token 级检查，正则预检只保留 token 化无法表达的模式。
- 测试（先 RED）与同步调整：RED：'timeout 5 rm -r -f build'、'nice -n 5 rm -R -f src'、'time rm -r -f build'、'xargs rm -r -f < list'、'find . -exec rm -r -f {} +'、'echo `sudo reboot`'、'timeout 5 bash -c "rm -r -f x"' 被拦；'rg -n sudo src'、'git log --grep su'、'ls dd' 放行。同步：blocks 表中依赖正则预检的既有断言。
- 风险：中；放宽正则预检可能漏拦变体，需逐条对照现有拦截表。
- 对外影响：visible；需要决定：是
- 待回答：接受更多 wrapper 命令被拦、以及取证命令不再被误拦吗？

### P09 git 系 parser 事实纠错

- 问题：I08
- 文件：`src/tools/runtime/compressor/parsers/GitStatusParser.ts`, `src/tools/runtime/compressor/parsers/GitDiffParser.ts`, `test/tool-output-compression.test.ts`
- 做法：按 I08：human 格式按变更类型分桶（抽共享 bucketFor）、保留 branch 行、HEAD detached 可识别；' A' 进 intent-to-add 桶，未进桶或空串返回 null；diff --stat 保留逐文件行。
- 测试（先 RED）与同步调整：RED：human 格式未暂存 deleted 报 deleted；暂存 renamed/deleted/new file 分别进对应桶；' A new.ts' 单独与混合两种；'git diff --stat' 保留文件名；HEAD detached 输出不再整体回退。
- 风险：低；只改 parser 输出文本。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错的可见输出变化，可否随批量授权实施？

### P10 lint/test/tree/package parser 纠错

- 问题：I09, I10
- 文件：`src/tools/runtime/compressor/parsers/LintOutputParser.ts`, `src/tools/runtime/compressor/parsers/TestOutputParser.ts`, `src/tools/runtime/compressor/parsers/TreeParser.ts`, `src/tools/runtime/compressor/parsers/PackageParser.ts`, `src/tools/runtime/compressor/OutputCompressor.ts`, `test/tool-output-compression.test.ts`
- 做法：按 I09/I10：ESLint stylish 状态机与“只有计数则回退”；pytest/mocha 失败逐行解析、failed>0 无明细回退、mocha pending；Biome 按决定重写或移除；Tree 拒绝 ls 长格式、isDir、忽略计数提示；npm 漏洞正则扩展与未识别回退。
- 测试（先 RED）与同步调整：RED：真实 stylish 多文件输出保留文件/行号/规则；pytest short summary 与 mocha 编号块提取失败名；'3 passing/1 pending/1 failing' 计 5 个；ls -la 含符号链接回退；ls -p 保留 '/'；find 含 dist/.vscode 时结尾有省略提示；'2 moderate severity vulnerabilities' 保留。同步：lint output counts（自造 eslint 夹具）与 Biome 自造格式用例、formatResult 增加 skipped 后受影响的期望。
- 风险：低到中；formatResult 增加 skipped 会改变 vitest/jest/pytest 摘要文本。
- 对外影响：visible；需要决定：是
- 待回答：Biome 选择重写解析还是移除专用解析？命令显式指向被忽略目录时关闭过滤是否认可？

### P11 压缩流水线策略与 fallback 可观测

- 问题：I07, I12
- 文件：`src/tools/runtime/compressor/OutputCompressor.ts`, `src/tools/runtime/compressor/strip.ts`, `src/tools/runtime/compressor/parsers/*.ts`, `test/tool-output-compression.test.ts`
- 做法：按 I07：ParserEntry 增加内部 keepRawWithinBudget，git-diff 预算内返回原补丁，摘要首行加 [summarized by ...]；generic 路径预算内只 stripAnsi。按 I12（压缩器部分）：parser catch 经模块级 reportParserError 记录；compressSync 未加载时记 parsers-not-loaded；空输出跳过 parser；unrecognized-output 降级为 debug/info。
- 测试（先 RED）与同步调整：RED：250 字 git diff 在 8000 预算下保留正文；超预算时首行有 [summarized by git-diff]；预算内 'a\n\n\n\n\nb' 原样保留；parser 内部抛错时诊断记 parser-error。同步：依赖“预算内也摘要”的 git diff facts 等断言。
- 风险：中；改变模型看到的终端输出形态。
- 对外影响：visible；需要决定：是
- 待回答：预算内保留原文的 parser 清单（建议至少 git-diff）与 [summarized by ...] 标记是否认可？

### P12 terminal handler：预算对齐、参数归一、审计分类与异常可观测

- 问题：I11, I35, I19, I12
- 文件：`src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/router.ts`, `src/tools/runtime/registry.ts`, `test/runtime-terminal-safety.test.ts`
- 做法：依赖 P07/P08/P11。按 I11：compressor 预算取 min(tokenBudget, exec.maxOutputTokens) 并为前缀/后缀预留余量，enforceOutputLimit 复用 truncateOutput。按 I35：审计稳定分类码、降级分支 exitCode 守卫、执行器结果归一。按 I19（terminal 部分）：timeout 归一并加 terminal_timeout_normalized。按 I12（terminal 部分）：两处空 catch 改为诊断/日志。
- 测试（先 RED）与同步调整：RED：宿主预算 8000 下 30000 字输出只出现一种截断标记且保留尾部 [stderr]；安全拦截、缺沙箱、exit 2、exit 137、执行器抛错五种审计 error 各不相同且不含命令原文；timeout:-1 不再立即中断；maxBuffer 超限时 exitCode 为数字；压缩器抛错时结果带 terminal_compressor_failed。
- 风险：中；审计格式变化对宿主可见。
- 对外影响：visible；需要决定：是
- 待回答：审计 error 的稳定分类码格式是否认可？是否同时收紧 terminal timeout 的 schema（minimum/maximum）？

### P13 code.search 多 pattern 完整性与计数语义

- 问题：I13
- 文件：`src/tools/runtime/handlers/code.ts`, `src/agent/evidence/EvidenceCapture.ts`, `test/tool-runtime-contract.test.ts`, `test/evidence-collector-fidelity.test.ts`
- 做法：按 I13：输出超限与 timeout/aborted 分离、收满即“请求已满足”、只有 timeout/aborted 才 break、按 pattern 轮转取名额、警告列出受影响与被跳过的 pattern、rg 计数改 matched_lines 并注明下界语义。
- 测试（先 RED）与同步调整：RED：合成项目（1500 文件大量 import + 一个含 UniqueTargetSymbol 的文件）搜索 ['import','UniqueTargetSymbol'] 结果包含 target.ts，且 import 不被标 degraded；对调顺序结果一致；单 pattern 超限且命中不足时仍为 partial。同步：依赖旧 total 值的断言、EvidenceCapture 对 incomplete 的处理用例。
- 风险：中；结果排序与计数对模型可见，证据采集端的负空间判断需复核。
- 对外影响：visible；需要决定：是
- 待回答：合并采用按 pattern 轮转取名额还是返回每 pattern 计数？是否新增 totalScope 字段？

### P14 code.search fallback 语义对齐

- 问题：I14
- 文件：`src/tools/runtime/handlers/code.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I14：path.matchesGlob、全局文件上限与 incomplete、读失败计数、单一忽略集与根 .gitignore。
- 测试（先 RED）与同步调整：RED（PATH='' 模拟无 rg）：glob 'src/**/*.ts' 与 'src/**' 命中与 rg 一致；超过文件上限返回 incomplete partial；不可读子目录计入 warning；被 .gitignore 的目录不被搜索。
- 风险：低；只影响无 rg 环境。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错（fallback 可能出现 partial），可否批量授权？

### P15 code.search 缓存失效与命中可观测

- 问题：I05
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/runtime/handlers/terminal.ts`, `新增内部模块 src/tools/runtime/handlers/searchCacheGeneration.ts（名称示意，不经公开子路径导出）`, `test/tool-runtime-contract.test.ts`, `test/runtime-terminal-safety.test.ts`
- 做法：依赖 P06、P12。按 I05：generation 抽内部模块，code.write 与 terminal.exec（执行器被调用后）递增并输出诊断；全部 pattern 命中设 _meta.cached=true，部分命中附 code_search_cache_hit；code.read unchanged 设 cached。不引入 TTL/mtime（待决事项①）。
- 测试（先 RED）与同步调整：RED：同一 SearchCache 上 code.search → terminal.exec（模拟写盘）→ code.search 重新执行；被 allowlist 拦截的 terminal 不失效；两次相同 code.search 的第二次 envelope.cache.hit=true 且 runtimeBridge 不记 cacheMiss。
- 风险：低到中；terminal 之后多一次重搜。
- 对外影响：visible；需要决定：是
- 待回答：terminal.exec 后是否一律失效（含只读 allowlist 命令）？delta 模式是否算命中？

### P16 code.write 保护路径按段匹配

- 问题：I15
- 文件：`src/tools/runtime/handlers/code.ts`, `src/tools/runtime/registry.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I15：按路径段、统一小写匹配 .git/node_modules/.env 族，拒绝时诊断；同步 registry 描述。宿主 HTTP 直通入口默认放行另行跨仓处理。
- 测试（先 RED）与同步调整：RED：.env.local、packages/x/.env、packages/x/node_modules/a.js、.GIT/config（macOS）均被拒；.env.example 按决定放行或拒绝；正常源码文件可写。
- 风险：低；可能拒绝此前可写的 .env.* 文件。
- 对外影响：visible；需要决定：是
- 待回答：.env.example/.env.sample 是否放行？宿主 HTTP 直通入口对无 manifest 副作用工具是否改为默认拒绝（跨仓）？

### P17 code.read/structure 降级、部分结果与边界健壮性

- 问题：I17, I18, I20, I19
- 文件：`src/tools/runtime/handlers/code.ts`, `src/agent/evidence/EvidenceCapture.ts`, `src/agent/evidence/EvidenceCollector.ts`, `src/tools/runtime/registry.ts`, `test/tool-runtime-contract.test.ts`, `test/evidence-collector-fidelity.test.ts`, `test/llm-input-correctness.test.ts`
- 做法：按 I17：outline 来源与原因、head-tail 降级诊断、batch partial/aborted 状态。按 I18：splitSourceLines。按 I20：structure 取消、上限与 unreadable。按 I19（code 部分）：startLine/endLine 正整数校验。registry 描述改为 'AST outline when available, otherwise head/tail preview'。
- 测试（先 RED）与同步调整：RED：1200 行文件无 analyzer 时带 code_read_outline_fallback 且 reason=analyzer-missing；analyzer 抛错时 reason=analyzer-error；batch 部分缺失/截断/中途取消三种 envelope.status 分别为 partial/partial/aborted；恰好 500 行以换行结尾走 full 且无 501 号行；CRLF 行无 '\r'；endLine:-1、startLine:1.5、startLine>endLine 报错；structure 取消返回部分树、EACCES 子目录标 <unreadable>。同步：EvidenceCapture/EvidenceCollector 按 mode==='outline' 的判断与 evidence-collector-fidelity:809 用例；llm-input-correctness 的 ok/summary 断言应保持成立。
- 风险：中；mode 字段变化会影响证据采集，需与 agent 层证据单元协同。
- 对外影响：visible；需要决定：是
- 待回答：batch read 部分失败改为 partial/aborted、头尾预览新增 mode 或 outlineSource 字段是否接受？

### P18 evidence.get 子区间错误归类与坐标说明

- 问题：I21
- 文件：`src/tools/runtime/handlers/evidence.ts`, `src/tools/runtime/registry.ts`, `src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`
- 做法：按 I21：基础 id 存在时返回子区间越界/截断尾部错误并写明可用区间；截断提示按 range 给示例；registry 与同类文案统一坐标说明。
- 测试（先 RED）与同步调整：RED：range 条目用相对行号越界、截断尾部越界、id 不存在三种情况错误文案各不相同且前两者包含可用区间。
- 风险：低；只改模型可见文案。
- 对外影响：visible；需要决定：是
- 待回答：仅模型可见文案变化，可否批量授权？

### P19 证据展开：台账条目选择、净化记录与 file-only 行号派生

- 问题：I33, I34
- 文件：`src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/kernel/context.ts`, `test/SubmissionSanitize.test.ts`
- 做法：按 I33：候选提示倒序两遍扫描、推断先精确过滤再取最新带区间条目、sanitize 全丢回退改记 retainedUnresolved。按 I34：EvidenceLedgerLike 返回类型加可选 tool，只为 code.search 条目派生行号。
- 测试（先 RED）与同步调整：RED：先 search 后 read 同一文件时提示展示 E-x=file:start-end；超过 5 个带区间文件时展示最新 5 个；台账先有 app.tsx 等 5 条子串命中时仍能推断出精确的 src/app.ts；同文件多条目选最新带区间；全丢回退时 dropped 为空、retainedUnresolved 非空；terminal 条目内容含 '404:' 时只产出裸文件标签。同步：SubmissionSanitize 的 P1c terminal 用例。
- 风险：低到中；kernel 类型增加可选字段（类型增量），grep -n 输出不再自动得行号。
- 对外影响：internal；需要决定：否

### P20 graph 读取器顺序与回退判定

- 问题：I22
- 文件：`src/tools/runtime/handlers/graph.ts`, `test/tool-system.test.ts`
- 做法：按 I22：search 改为项目图优先，或仅在已调用的前序读取器返回空时记 fallback。不删除旧端口（留给 P34）。
- 测试（先 RED）与同步调整：RED：按生产宿主形态（codeEntityGraph 只有 impactAnalysis）调用 graph.query(search) 时 fallbackUsed=false 且无 GRAPH_QUERY_FALLBACK。同步：tool-system.test.ts:715-752 依赖旧优先级的用例。
- 风险：低。
- 对外影响：internal；需要决定：否

### P21 memory handler 降级诊断与轮次

- 问题：I26
- 文件：`src/tools/runtime/handlers/memory.ts`, `src/tools/kernel/registry.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I26：MemoryCoordinatorLike 增加可选 searchEvidenceWithDiagnostics 类型，get_previous_evidence 透出降级与诊断码；note_finding 无台账 degraded；round 读 ctx.runtime.iteration。
- 测试（先 RED）与同步调整：RED：store 缺失/检索抛错/协调器缺失三种情况结果带 degraded 与对应 code；无台账 note_finding 带 MEMORY_FINDING_UNVERIFIED_NO_LEDGER；noteFinding 收到的 round 等于 runtime.iteration。注意 test/memory-context.test.ts 在本机因 better-sqlite3 编译版本失败，属环境问题。
- 风险：低。
- 对外影响：visible；需要决定：是
- 待回答：在公开类型 MemoryCoordinatorLike 上增加可选方法是否可以？

### P22 有界来源读取单源化与 adapter profile 证据一致性

- 问题：I25, I24
- 文件：`src/tools/runtime/handlers/knowledge/sourceRange.ts（新增，名称示意）`, `src/tools/runtime/handlers/recipeProductionAdapter.ts`, `src/tools/runtime/handlers/recipeAuthoringGate.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/recipeProductionContract.ts`, `config/layer-contract.json（若下沉文件需同步）`, `test/SubmissionSanitize.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：先抽 readBoundedSourceRange（被调用者先行），再改三处调用方保留各自策略；buildSnippetRepairHint 按违规 ref 选片段。随后按 I24 处理 evidenceRefs 原文/规范映射与 rejected 列表、160 行上限写入提示。可顺带把 recipeAuthoringGate/recipeProductionAdapter/submitEvidenceExpansion 下沉到 handlers/knowledge/（同步 layer-contract allowlist），也可留作单独包。
- 测试（先 RED）与同步调整：RED：CRLF 文件多行 coreCode 判 bounded-match；以换行结尾文件的 path:N+1 在门禁与 adapter 中结论一致；单行 'path:N'、'./' 前缀、反斜杠引用的事实能通过 Core evaluateRecipeRetrievalReadiness；引用 'src/Big.swift:10-200' 时 authoring 打出含原因的 warn；两条 ref 第二条越界时修复提示不含第一条的代码。
- 风险：中；门禁对边界引用的结论会变化，影响已有拒绝路径。
- 对外影响：visible；需要决定：是
- 待回答：evidenceRefs 写声明原文还是改写事实 provenanceRefs？path:N+1 统一判有效还是越界？是否在提交阶段预跑 readiness 作为非阻断诊断？

### P23 风格修复采纳条件与 markdown 保真

- 问题：I32
- 文件：`src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `test/SubmissionSanitize.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：依赖 P22（re-prepare 使用 adapter，但改动互不冲突，可并行）。按 I32：repairStyleViolations 按违规码限定字段、CONTENT_CONTRAST_MISSING 改为追加对比块由程序拼接、长正文前缀校验；authoring.ts:288 收紧采纳为“原全软则修复后全软且 code 集合是子集，不引入新硬违规”。
- 测试（先 RED）与同步调整：RED（经 handleKnowledge('submit')，mock aiProvider 与内存 gateway）：3000 字 markdown + {DO_CLAUSE_NON_IMPERATIVE, CONTENT_CONTRAST_MISSING}，修复返回截断正文加对比块时入库正文长度不小于原文且尾部标记保留；修复引入 GRAPH_REF_INVALID 时不采纳、候选带 advisory 入库；只报 DO_CLAUSE 时模型回显的 markdown 被丢弃。
- 风险：低；只改 Agent 内部采纳判定与修复字段契约，入库内容不再被截断。
- 对外影响：internal；需要决定：否

### P24 提交输入归一化：knowledgeType 自选与标题前缀词边界

- 问题：I37, I38
- 文件：`src/tools/runtime/handlers/knowledge/input.ts`, `src/tools/runtime/registry.ts`, `src/tools/runtime/parameters.ts`, `src/agent/prompts/insightProducer.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：按 I37：允许列表内采用模型值、列表外回落并诊断，维度 submit schema 加可选 enum 与提示说明。按 I38：前缀正则要求分隔符或串尾、改写打日志、改为纯投影。
- 测试（先 RED）与同步调整：RED：dimensionMeta 允许 ['architecture','module-dependency','boundary-constraint'] 时提交 boundary-constraint 保留；列表外值被替换并留日志；缺失取第一个；/p/web 下 'WebSocket 重连' 不变，'web 的路由约定' 去前缀；params.title 不被改写。
- 风险：中；入库 knowledgeType 分布变化，Dashboard 统计可见。
- 对外影响：visible；需要决定：是
- 待回答：是否让模型在维度允许的类型中自选 knowledgeType？

### P25 拒绝止损与修复层计量统一

- 问题：I39
- 文件：`src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `src/tools/runtime/handlers/knowledge/sessionState.ts`, `test/pipeline-outcome-abandoned.test.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：按 I39：recordRejectAndDirective 覆盖三处拒绝分支；normalizeBareSourceRefs 返回 changed 并计数 bare_refs_normalized；sessionState.ts 定义 SessionCounters 接口、注释与真实键对齐。同标题硬止损是否计入 total 采用“计入 total、不计 streak”的保守默认，并在提交说明中标注。
- 测试（先 RED）与同步调整：RED（共享 sharedState）：连续 3 次 EVIDENCE_REFS_REQUIRED 后 fail 文案包含 STOP；第 12 次任意拒绝出现预算上限指令；裸路径规范化后 submitRepairStats.bare_refs_normalized=1。同步：pipeline-outcome-abandoned.test.ts 中的 core_code_backfilled 样例键。
- 风险：低；只改拒绝文案与内部计数。
- 对外影响：internal；需要决定：否

### P26 提交结果映射完整化

- 问题：I43
- 文件：`src/tools/runtime/handlers/knowledge/submission.ts`, `src/tools/runtime/handlers/knowledge/submissionResult.ts`, `src/tools/runtime/toolsets/GenerateProduce.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：按 I43：merged 分支与 merged_into_proposal 状态、pendingSemanticReview 附带、兜底分支 degraded/fail、以 Core 结果类型穷举集中映射；created 期间取消合并 completedMutationMeta。GenerateProduce 提示同步路由说明。
- 测试（先 RED）与同步调整：RED：gateway 返回 created=[]、merged=[{proposalId,...}] 时结果 status='merged_into_proposal' 且有 warn 日志；未知组合不再返回裸 ok processed；createOrStage 内触发 abort 时 diagnosticWarnings 含 KNOWLEDGE_MUTATION_COMPLETED_AFTER_ABORT（有/无 sessionStore 两种）。补一条提示与状态值一致的守护测试。
- 风险：中；新增状态值需与 Agent 侧 submissionLedger/toolOutcomes 的持久化判定核对。
- 对外影响：visible；需要决定：是
- 待回答：新增 status 'merged_into_proposal' 的命名与提示路由、兜底分支由 ok 改为 degraded/fail 是否认可？

### P27 knowledge 查询参数归一与 prime search-only 诊断

- 问题：I19, I23
- 文件：`src/tools/runtime/handlers/knowledge/queries.ts`, `test/tool-system.test.ts`
- 做法：按 I19（queries 部分）：query/id typeof+trim、limit 夹在 [1,50]、kind/category typeof 检查。按 I23 中不涉及删除的部分：prime search-only 分支加 KNOWLEDGE_PRIME_SEARCH_ONLY 诊断与 degraded，guidance 改为不承诺 do/dont。
- 测试（先 RED）与同步调整：RED：limit:-5 传给宿主的是 1（或 fail）；query:['a'] 与 id:123 返回参数错误；无 knowledgeRead 时 prime 结果带 degraded 与 KNOWLEDGE_PRIME_SEARCH_ONLY。
- 风险：低。
- 对外影响：visible；需要决定：是
- 待回答：纯纠错与诊断补齐，可否批量授权？

### P28 进化管理默认值与回落日志

- 问题：I41
- 文件：`src/tools/runtime/handlers/knowledge/management.ts`, `test/tool-system.test.ts`
- 做法：按 I41：confidence 代填时 info 日志与 confidenceDefaulted:true，source 非法时 warn。不改默认值。
- 测试（先 RED）与同步调整：RED：未给 confidence 的 evolve 提案 evidence 含 confidenceDefaulted:true；source='metabolism ' 时记录 warn。
- 风险：极低（只加日志与 evidence 标记）。
- 对外影响：internal；需要决定：否

### P29 knowledge.manage 操作级 allowlist

- 问题：I36
- 文件：`src/tools/kernel/registry.ts`, `src/tools/runtime/toolsets/RuntimeCapability.ts`, `src/tools/runtime/toolsets/Evolution.ts`, `src/tools/runtime/router.ts`, `src/tools/runtime/selection.ts`, `src/agent/runtime/toolPipeline/accessGates.ts`, `src/tools/runtime/handlers/knowledge/management.ts`, `test/tool-runtime-contract.test.ts`, `config/agent-public-api-signatures.json`
- 做法：契约先行：CapabilityDef/RuntimeCapability 增加可选 parameterAllowlist；Evolution 声明 operation 集合；router.explain 与 agent 层 accessGates 执行同一约束（生产宿主不传 capability，必须覆盖 accessGates）；selection 的 enum 投影求交。
- 测试（先 RED）与同步调整：RED：evolution_analysis 能力下 approve/publish/update/reject 返回 blocked 且 gateway/knowledgeManagement 零调用；evolve/deprecate/skip_evolution 正常；模型 schema 的 operation enum 只含允许值；不带 capability 的 Adapter + loopCtx.capabilities 路径同样拦截。
- 风险：中；需确认没有其他生产流程依赖 Evolution 调用 approve/review。
- 对外影响：public-api；需要决定：是
- 待回答：Evolution 允许的 manage 操作集合（是否含 review/review-queue）？是否接受在公开能力类型上新增可选字段？约束放 router 还是 accessGates，或两处都放？

### P30 ScanProduce 证据自救通道

- 问题：I44
- 文件：`src/tools/runtime/toolsets/ScanProduce.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/submitEvidenceExpansion.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I44 二选一：开放 evidence get/search 并更新提示，或拒绝提示按当前运行允许的工具生成。
- 测试（先 RED）与同步调整：RED：scan_production 能力下拒绝提示中提到的工具都在 allowedTools 内。
- 风险：低。
- 对外影响：visible；需要决定：是
- 待回答：开放 evidence 工具还是改拒绝提示？

### P31 Conversation 与 sources 的读取失败日志

- 问题：I46
- 文件：`src/tools/runtime/toolsets/Conversation.ts`, `src/tools/runtime/handlers/knowledge/sources.ts`, `test/tool-runtime-contract.test.ts`
- 做法：按 I46 的日志部分：两处改 catch (err: unknown) 并打 warn/debug，SOUL.md 不存在时区分显式与默认路径。归属决定（跨仓）不在本包。
- 测试（先 RED）与同步调整：RED：默认路径缺失时产生可定位日志；显式 soulPath 读取失败时 warn 含路径。
- 风险：极低。
- 对外影响：internal；需要决定：否

### P32 waiver 契约去留

- 问题：I42
- 文件：`src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/registry.ts`, `test/recipe-production-profile-adapter.test.ts`
- 做法：按 I42：保留则改 schema 描述与上限日志措辞；删除则移除 authoring.ts:232-254 与 schema 字段并同步测试。不改 Core。
- 测试（先 RED）与同步调整：RED（保留方案）：schema 描述不再承诺“带理由重提即可通过”的断言；（删除方案）提交 waiverJustification 时 Ajv 拒绝或忽略。
- 风险：低。
- 对外影响：visible；需要决定：是
- 待回答：waiver 保留（改描述）还是删除（改 schema）？

### P33 公开面收窄候选（待决事项②）

- 问题：I06, I12
- 文件：`src/tools/runtime/router.ts`, `src/tools/runtime/cache/SearchCache.ts`, `src/tools/runtime/toolsets/CapabilityRegistry.ts`, `src/tools/runtime/toolsets/ScanAnalyze.ts`, `src/tools/runtime/toolsets/System.ts`, `src/tools/runtime/compressor/index.ts`, `config/agent-public-api-signatures.json`
- 做法：按决定②：删除或内部化 executeParallel/getSchemas、SearchCache.makeKey/has/createdAt、ScanAnalyze/System 注册与导出、register/_registry；评估 8 个 parse*Output 与 cleanOutput/truncateOutput 是否保留（若删除，parser 可改为抛错由 OutputCompressor 统一归类）。决定前先从注册表移除 system_interaction。
- 测试（先 RED）与同步调整：RED：编译后的 profile 不能解析到 system_interaction；签名快照按决定更新后 lint 通过。同步：tool-runtime-contract.test.ts:548/582/611-617 等测试迁移到 querySchemas 与 code.search 真实路径。
- 风险：中；公开面变更需要宿主 ../Alembic 类型检查确认未使用。
- 对外影响：public-api；需要决定：是
- 待回答：决定②是否覆盖这些导出？决定前是否先移除 system_interaction 注册？

### P34 旧宿主兼容分支删除（待决事项③）

- 问题：I23
- 文件：`src/tools/runtime/handlers/memory.ts`, `src/tools/runtime/handlers/graph.ts`, `src/tools/runtime/availability.ts`, `src/tools/runtime/registry.ts`, `src/tools/runtime/handlers/knowledge/authoring.ts`, `src/tools/runtime/handlers/knowledge/queries.ts`, `src/tools/kernel/registry.ts`, `config/implicit-keys.json`, `test/tool-system.test.ts`, `test/recipe-production-profile-adapter.test.ts`, `test/tool-runtime-contract.test.ts`
- 做法：确认单宿主后：删除 noteFinding 字符串回执分支并收窄 MemoryCoordinatorLike；删除 codeEntityGraph 旧读取器与 overrides/extensions query type（graph 方法表抽成常量供 availability 共用）；删除顶层 _submitTitleAttempts 别名与登记；prime 强制 knowledgeRead。
- 测试（先 RED）与同步调整：RED：graph 方法表常量被 availability 与 graph handler 共用的守护测试；替身改为只提供生产宿主形态后全部用例通过。同步：tool-system.test.ts 中旧端口替身、recipe-production-profile-adapter.test.ts:1036-1066、tool-runtime-contract.test.ts:171。
- 风险：中；模型可见 schema 的 query type enum 收窄。
- 对外影响：cross-repo；需要决定：是
- 待回答：是否确认 ../Alembic 为唯一宿主、可删除这四类兼容分支？

### P35 strictColdStart 构造分支（待决事项④）

- 问题：I45
- 文件：`src/tools/runtime/toolsets/GenerateProduce.ts`, `src/tools/runtime/toolsets/ScanProduce.ts`, `test/strict-production-chain.test.ts`, `config/agent-public-api-signatures.json`
- 做法：按决定④删除 strictColdStart 选项与 promptFragment 分支，测试改断言严格阶段配置；决定前加注释。
- 测试（先 RED）与同步调整：RED：严格阶段配置的 capabilities/additionalTools 为空。同步：strict-production-chain.test.ts:619-620。
- 风险：低。
- 对外影响：public-api；需要决定：是
- 待回答：严格链是否确定以 capabilities:[] 表达？

### P36 AST outline 端口（待决事项⑤，跨仓）

- 问题：I16
- 文件：`src/tools/kernel/registry.ts`, `src/tools/runtime/handlers/code.ts`, `src/tools/runtime/availability.ts`, `src/tools/runtime/registry.ts`, `../Alembic/lib/tools/ToolContextFactory.ts`, `../AlembicCore/src（analyzeFile）`
- 做法：按 I16：kernel 定义 outline 端口、availability 按端口检查、宿主适配 Core analyzeFile 并注册、buildAstOutline 实现 kinds/maxDepth 过滤。P17 已先处理降级诊断与描述。
- 测试（先 RED）与同步调整：RED：注入符合新端口的 analyzer 时 >500 行 code.read 返回 AST 骨架；kinds:['class'] 与 maxDepth:1 生效；过滤后为空返回带说明的空 outline。宿主侧需在 ../Alembic 补接线测试。
- 风险：中；跨仓协同。
- 对外影响：cross-repo；需要决定：是
- 待回答：outline 适配由谁实现（Agent 端口 + 宿主适配，或 Core 提供端口）？

### P37 进化 error 的结构化写入状态（Core 跨仓）

- 问题：I40
- 文件：`src/tools/runtime/handlers/knowledge/management.ts`, `../AlembicCore/src（ProposalGateway、EvolutionResult）`
- 做法：Core 先在 EvolutionResult 增加结构化 code/writeState 并在两个早返回处填写，Agent 再据此传 writeStarted=false。
- 测试（先 RED）与同步调整：RED（Agent 侧）：Core 返回 code:'RECIPE_NOT_FOUND' 时 writeState='not-started'、requiresReadback=false、无 degraded；缺字段时保持保守行为。
- 风险：低；需 Core 先发版。
- 对外影响：cross-repo；需要决定：是
- 待回答：是否在 Core EvolutionResult 增加结构化字段？

### P38 终端 intent 与宿主沙箱 profile（跨仓）

- 问题：I47, I46
- 文件：`src/tools/kernel/registry.ts`, `src/tools/runtime/toolsets/Evolution.ts`, `../Alembic/lib/tools/ToolContextFactory.ts`, `../Alembic/SOUL.md`, `package.json`, `test/tool-runtime-contract.test.ts`
- 做法：按决定：宿主 SandboxExecutorBridge 按 capability intent 选择 read-only/无网络 profile 并避免把完整 process.env（含 provider API key）传入沙箱，或删除/改名 intent 字段；同时决定 SOUL.md 归属（宿主传 soulPath 或随 Agent 包发布）。
- 测试（先 RED）与同步调整：RED（宿主侧）：Evolution 运行的沙箱 profile 为 read-only 且无网络；（Agent 侧）若删除 intent，签名快照与 tool-runtime-contract.test.ts:559 同步。Conversation 在生产配置下能读到 SOUL.md。
- 风险：中；跨仓且影响 Evolution 运行能力（npm test 等可能因只读失败）。
- 对外影响：cross-repo；需要决定：是
- 待回答：宿主是否按 intent 选择只读/无网络沙箱并收窄传入的环境变量？SOUL.md 归属哪一方？

## 不确定与未核实观察

- 本层核实结果中没有 status=uncertain 的发现。以下为审阅单元记录在 crossFileNotes 中、尚未进入核实流程的观察，列出缺少的证据，供后续单元或用户判断：
- [未核实观察] buildSubmissionInput 以 ...params 透传全部模型字段；Core gateRules 的 hasRelationshipClaim 在 item.relations 为真时视为关系断言，模型随手带上 relations 可能触发 GRAPH_REF_INVALID。缺少：真实 Producer 输出中出现 relations 字段的样本与门禁复现。
- [未核实观察] submissionLedger 与 submissionResult 记录的是修复前标题，而风格修复可能改写标题，会话内 submittedTitles 去重键可能与实际入库标题不一致。缺少：修复改写标题后再次同题提交的端到端复现。
- [未核实观察] authoring.ts 先推断 evidenceRefs（精确文件匹配）后做 basename 矫正，漏仓库前缀的手写来源无法推断而被 EVIDENCE_REFS_REQUIRED 拒绝。缺少：顺序调整是否违背 2026-07-05 拒收治理策略的需求确认。
- [未核实观察] RuntimeCapabilityCatalog 的 lazy 展开状态挂在宿主进程级单例上，AgentRuntime 用 expandedCount===0 计算 firstRound，首个 run 之后都不再是首轮。当前内置目录忽略 firstRound 无影响；缺少：换用尊重 firstRound 的目录时的复现（L3 已记录同类问题）。
- [未核实观察] 一次 Adapter.execute 内 explain 执行三次，且每次都深拷贝整张 registry 视图。缺少：性能测量数据，证明其占工具调用开销的比例。
- [未核实观察] note_finding 在 registry 与 AgentRuntime.buildDirectNoteFindingSchema 有两份约束不同的模型面 schema，执行校验只用前者。缺少：直呼路径下 importance 越界被 registry schema 放行的复现。
- [未核实观察] RECIPE_PRODUCTION_PROFILE_PROMPT 要求 provenanceRefs 指向 reasoning.sources 中的 file:start-end，而维度运行变体告诉模型 sources 由台账自动展开、不要手写，二者同时出现在维度 Producer 输入中。缺少：Core readiness 对 provenanceRefs 的校验是否依赖模型可见的展开标签（与 I24 相关）。
- [未核实观察，跨仓] 宿主 SandboxExecutorBridge 把完整 process.env（含 provider API key）传入沙箱；宿主 HTTP 直通入口 /api/v1/ai/agent/tool 对无 manifest 的副作用工具默认放行。缺少：宿主仓的独立审阅与复现（已在 I15、I47 的决定问题中提出）。
- [未核实观察] rg 默认多线程遍历，同一查询在不同 run 中展示的前 10 条命中可能不同，影响证据可复现性。缺少：重复运行的差异样本与 --sort path 的性能代价测量。

## 待决问题

1. 可见纠错类批量授权：P08–P10、P14、P17、P18、P27 以及 I18/I20/I38 等属于“修正错误事实或补诊断、对模型或宿主可见”的变化，没有产品取舍。是否可以统一授权直接实施，只把含真实取舍的问题单独确认？
2. Evolution 只读边界（I30、I47）：Agent 侧会收紧 node 与写类参数并拒绝路径限定可执行文件。是否同时从只读 allowlist 移除 node、npm test、vitest、jest 这类本身会执行仓库代码的命令？宿主是否应按 capability intent 选择 read-only/无网络沙箱，并停止把完整 process.env 传入沙箱（跨仓）？
3. knowledge.manage 权限（I36）：Evolution 允许的操作是否只有 evolve/deprecate/skip_evolution？review/review-queue 是否交给 in-process 智能体？能否在公开 RuntimeCapability/CapabilityDef 类型上新增可选的 parameterAllowlist？约束的权威执行点放在 router、agent 层 accessGates，还是两处都放？
4. code.write 保护（I15）：.env.example/.env.sample 是否放行？宿主 HTTP 直通入口对无 manifest 的副作用工具是否改为默认拒绝（跨仓）？
5. trust 元数据（I03）：containsSecrets 的“未检测”语义是用注释定义（不改类型），还是修改 kernel 类型（public-api）？
6. 压缩器（I07）：预算内保留原文的 parser 清单（建议至少 git-diff），以及摘要首行的 [summarized by ...] 标记是否认可？Biome 是重写解析还是移除专用解析（I09）？
7. code.search（I13、I05）：多 pattern 合并采用“按 pattern 轮转取名额”还是“返回每 pattern 计数”？是否新增 totalScope 字段？terminal.exec 后是否一律失效搜索缓存（含只读 allowlist 命令）？按 mtime/TTL 失效仍随待决事项①。
8. recipeProductionAdapter（I24、I25）：evidenceRefs 写声明原文，还是改写事实 provenanceRefs 为规范形式？以换行结尾文件的 path:N+1 统一判有效还是越界？是否在提交阶段预跑一次 readiness 作为非阻断诊断（阻断与否属需求决定）？
9. 知识提交输入（I37）：是否让模型在维度允许的类型中自选 knowledgeType？这会改变入库类型分布与维度 submit schema。
10. 提交结果（I43）：新增工具结果状态 'merged_into_proposal' 的命名与 GenerateProduce 提示路由是否认可？兜底分支由 ok 改为 degraded/fail 是否认可？
11. waiver（I42）：保留并改描述，还是删除 schema 字段？
12. SOUL.md（I46）：人格文件归属宿主（经 profile/opts 传 soulPath），还是随 Agent 包发布？
13. 进化默认值（I41）：evolve 缺省 confidence=0.9 会让提案跳过 pending 直接进入 observing，是否需要下调到 Core 阈值以下？这是产品决策，本层只补日志。
14. Core 跨仓（I40、I16）：是否在 Core EvolutionResult 增加结构化 code/writeState？AST outline 端口由谁实现（Agent 端口 + 宿主适配，或 Core 提供端口，对应待决事项⑤）？
15. 待决事项②③④⑥在本层的落点：②覆盖 I06（executeParallel/getSchemas、SearchCache.makeKey/has、scan_analyze/system_interaction、register/_registry）以及 parse*Output/cleanOutput/truncateOutput；③覆盖 I23 的四类兼容分支；④覆盖 I45 strictColdStart；⑥覆盖 I27 的码元序迁移（本层已先按 158f9b1 改为 'en'）。决定前是否先把 system_interaction 从 CapabilityRegistry 移除，以免 profile 误配获得写文件与无 allowlist 终端权限？
