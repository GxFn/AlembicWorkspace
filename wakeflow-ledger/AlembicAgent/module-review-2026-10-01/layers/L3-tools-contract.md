# L3-tools-contract 层汇总审阅（2026-10-01）

> 只读审阅汇总：输入为 U08/U09/U10 三个单元的逐文件记录和核实投票。结论以当前 main（HEAD d08f8f6）代码为准。没有修改仓库文件。

## 概述

L3 覆盖工具层的契约与目录：src/tools/index.ts、src/tools/catalog/*（5 个）、src/tools/kernel/*（14 个）和 src/tools/workflow/WorkflowRegistry.ts，共 20 个文件，按真实职责分成 8 个模块。分层正确：tools 层只依赖自身和 shared，没有反向依赖 agent 或宿主。schema 选择与授权快照（toolSchema/toolSelection/availability）和 schemaQuery 的 fail-closed 校验质量高、测试充分。核实后有 15 条确认问题（4 条 medium、11 条 low，由 21 条确认发现按根因合并而来；U09-F2 已被驳回）。medium 问题有四条：(1) result.ts 的 4096 节点“显示预算”被 ToolRouterAdapter 当作规范化步骤，大结构化结果被静默掏空成 {}，status 却仍为 success；(2) D23 普通输出禁用字段在带 structuredContent 的生产路径上不执行，而在纯文本路径上按任意深度误删 message/success 等业务字段；(3) 严格信封守卫要求 durationMs≥0，adapter 却用墙钟差值计算，守卫失败时整份信封被序列化给模型，而且没有日志；(4) UnifiedToolCatalog 的 lazy 展开状态挂在进程级实例上，从不重置，跨运行时会丢失参数 schema（生产宿主当前不受影响）。其余 low 问题大多是契约面比真实调用链宽：未接线的运行时端口、空的 service-contract/routing 接缝、遗留 handler 层、WorkflowRegistry 空注册表等，去留几乎都取决于待决事项②（公开面收窄）。可以直接实施的有 5 个修复包（测试补齐、schemaQuery 加固、durationMs 与回执回退、AgentRuntime 停用跨运行 lazy、注释纠偏），其余 8 个包需要用户决定。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| M1 工具层聚合出口 | `src/tools/index.ts`<br>`src/tools/kernel/index.ts`<br>`src/tools/catalog/CapabilityManifest.ts` | 把 catalog、kernel 契约、runtime、toolsets、workflow 再导出给包根 src/index.ts（根子路径 '.'），并为 agent 层提供 #tools/kernel/index.js 统一入口；CapabilityManifest.ts 是 kernel/manifest 类型的旧类型入口。三者都没有运行时逻辑。 | export * 再导出（不转发 default 导出）；kernel barrel 导出 availability/manifest/toolSchema 类型，以及 context/decision/handler/presenter/registry/request/result/routing 的全部内容；CapabilityManifest 以 type-only 方式转发 15 个能力合同类型和 ToolSchemaProjection。 | src/index.ts（根公开面）；agent 层 AgentRuntime/MessageAdapter/toolReceipt/DiagnosticsCollector/runtimeBridge/ActiveContext/AgentTaskHandlers 等经 #tools/kernel/index.js 导入；宿主 ../Alembic/lib/injection/modules/AgentModule.ts、ServiceMap.ts、tools/adapters/DashboardOperations.ts、SkillCapabilities.ts 经包根导入。 | M2–M8 各叶子文件；tools/runtime 与 toolsets 的 index。 | healthy |
| M2 Schema/选择契约与授权快照 | `src/tools/kernel/toolSchema.ts`<br>`src/tools/kernel/toolSelection.ts`<br>`src/tools/kernel/availability.ts` | 定义模型可见 schema 投影、ToolSelection 与 ToolActionAllowlist 的 null/[]/缺键语义、schema 查询的入参与结果端口（ToolSchemaQueryPort），以及宿主接线可用性快照类型。toolSelection 提供“只读一次再校验”的授权快照，以及选择、归一、准入、求交四个纯函数。 | 类型：ToolSchemaProjection、ToolActionAllowlist、ToolSelection、ToolSchemaQuery、ToolSchemaQueryResult、ToolSchemaQueryPort、ToolUnavailableReason、ToolAvailabilitySnapshot、ToolAvailabilityContext。函数（模块直接导入，不进 barrel、不在公开面）：isToolStringList、snapshotToolActionAllowlist、snapshotToolSelection、selectToolActions、normalizeToolActions、isToolActionAllowed、intersectToolActions。 | src/tools/runtime/{router,selection,availability}.ts、RuntimeCapabilityCatalog.ts、RuntimeCapability.ts；src/tools/catalog/{CapabilityCatalog,schemaQuery,UnifiedToolCatalog}.ts；src/agent/runtime/{AgentRuntime,SystemPromptBuilder}.ts、toolPipeline/accessGates.ts；宿主 ../Alembic/lib/http/routes/ai.ts（类型）与 ToolContextFactory.ts（可用性上下文）。 | kernel/registry.ts（ToolContext 类型）、kernel/context.ts（ToolRuntimeCallContext 类型）。 | healthy |
| M3 Schema 目录查询适配 | `src/tools/catalog/schemaQuery.ts` | AgentRuntime 读取宿主 schema 目录的唯一仓内入口：调用前冻结 selection 快照；新端口 querySchemas 优先，要求同步并校验结果形状；没有新端口时按固定优先级探测旧方法，并发出 legacy/降级诊断；最后按 selection 和宿主 allowedTools 求交，重新收窄 schemas、action enum 和 allowedTools。 | queryToolSchemas(catalog: unknown, query: ToolSchemaQuery, onLegacy): ToolSchemaQueryResult。selection 非法、新端口异步或结果非法时抛 Error（fail-closed）；catalog 为空时返回空投影。 | src/agent/runtime/AgentRuntime.ts#queryToolSchemas（每次 reactLoop 在 #initLoop 中调用一次）。宿主 ../Alembic/lib/http/routes/ai.ts:719-729 自己实现了一份探测逻辑，没有经过本函数。 | M2（toolSelection 函数与 toolSchema 类型）、#shared/observers.js、@alembic/core/logging。 | minor-issues |
| M4 能力目录与 manifest 存储 | `src/tools/catalog/CapabilityCatalog.ts`<br>`src/tools/catalog/UnifiedToolCatalog.ts`<br>`src/tools/kernel/manifest.ts` | manifest.ts 定义可序列化的能力清单 ToolCapabilityManifest。CapabilityCatalog 是泛型 manifest 注册表，实现了 ToolSchemaQueryPort。UnifiedToolCatalog 在其上叠加 ToolDefinition（handler、modelOverrides）、router 绑定、InternalToolHandlerStore 视图和 lazy 展开投影。生产中，UnifiedToolCatalog 只作为宿主的 toolRegistry 单例，用来存放 Dashboard/Skill manifest。 | CapabilityCatalog：register/registerAll/unregister/has/getManifest/list(filter)/toToolSchemas/querySchemas。UnifiedToolCatalog：registerDefinition(s)/getDefinition/getHandler/getInternalTool/setRouter/getRouter/toToolSchemasForModel/toMixedSchemas/markExpanded/markExpandedAll/resetExpanded/expandedCount。manifest 类型：ToolCapabilityManifest 及各 profile 类型。 | 宿主 AgentModule.ts:73-80（new UnifiedToolCatalog() 并注册 manifest）、ServiceMap.ts；src/agent/service/AgentRuntimeBuilder.ts:97-99 与 AgentRuntime.ts:207-210（getRouter?.() 兜底，结果恒为 null）；toolPipeline/duplicateCache.ts（getManifest?.()，运行时工具 id 不在这里注册，结果恒为 null）；AgentRuntime 的 lazy 驱动（expandedCount/markExpanded 读写的是 capabilityCatalog，生产中是 RuntimeCapabilityCatalog）。 | M2（toolSelection/toolSchema）、kernel/handler.ts 与 request.ts 的类型（M8/M5）。 | needs-fix |
| M5 调用请求、上下文与路由契约 | `src/tools/kernel/request.ts`<br>`src/tools/kernel/context.ts`<br>`src/tools/kernel/decision.ts`<br>`src/tools/kernel/routing.ts` | 定义一次工具调用的请求（ToolCallRequest）、身份（surface/actor/source）、运行时投影（ToolRuntimeCallContext：allowedTools、resourceScope、证据台账等）、准入裁决 ToolDecision，以及路由契约 ToolRouterContract（execute/executeChildCall/explain/releaseScope?）和 service-contract 接缝的读写 helper。 | 类型：ToolCallRequest、ToolExecutionRequest、ToolExecutionPreviewRequest、ToolExecutionAdapter、ToolRouterContract、ToolSurface/ToolActor/ToolCallSource、ToolCallContext、ToolRuntimeCallContext、ToolServiceContracts 等 6 组 contract、ToolPolicyValidator/ToolResultCachePort/ToolDiagnosticsRecorder、EvidenceLedgerLike、ToolDecision。函数：allowToolDecision、denyToolDecision、createToolRoutingServiceContract、resolveToolRouterFromContext。 | src/tools/runtime/adapter/ToolRouterAdapter.ts（实现 ToolRouterContract）；src/tools/runtime/router.ts、admission.ts（ToolDecision）；src/agent/runtime/toolPipeline/runtimeBridge.ts（组装 runtime 并调用 execute）；AgentRuntime.ts（releaseScope）；src/tools/runtime/handlers/*（读取 ctx.runtime 的部分字段）；宿主 ai.ts、ToolContextFactory.ts、ToolScopeResources.ts、DashboardOperations.ts、dashboard-operation.ts。 | M7（result.ts 类型）、M2（toolSchema 类型）、manifest.ts 类型。 | minor-issues |
| M6 Handler 执行契约与宿主知识端口 | `src/tools/kernel/registry.ts`<br>`src/tools/kernel/knowledge.ts` | registry.ts 定义 handler 侧的执行契约（ToolAction/ToolSpec/ToolRegistry、ParsedToolCall、ToolResult/ToolResultMeta、ToolContext 依赖注入、终端白名单、*Like 端口），以及 ok/fail/estimateTokens 三个辅助函数。knowledge.ts 定义知识读、搜索、管理三类宿主端口的 DTO 和默认搜索 kind。 | 经 @alembic/agent/tools/runtime 公开：ok、fail、estimateTokens、KNOWLEDGE_SEARCH_DEFAULT_KIND，以及各类型。 | src/tools/runtime/{registry,router}.ts、handlers/*、adapter/ToolRouterAdapter.ts；toolPipeline/accessGates.ts；宿主 ToolContextFactory.ts、KnowledgeServiceAdapter.ts。 | availability.ts、context.ts、result.ts、toolSchema.ts 类型。 | minor-issues |
| M7 结果信封与输出投影 | `src/tools/kernel/result.ts`<br>`src/tools/kernel/presenter.ts` | result.ts 定义 ToolResultEnvelope 七态信封、诊断、信任、产物与资源引用、D23 普通输出禁用字段，以及普通输出投影（禁用字段删除、不可序列化值降级、节点预算）。presenter.ts 提供 presentToolResult 文本投影和严格守卫 isToolResultEnvelope。 | ToolResultStatus、ToolResultEnvelope<T>、TOOL_RESULT_FORBIDDEN_ORDINARY_OUTPUT_FIELDS（冻结数组）、ToolResultDiagnostics/Trust/ArtifactRef/ResourceRef/CacheInfo/FailureTaxonomy、projectToolResultOrdinaryOutput(envelope, options)、presentToolResult(envelope)、isToolResultEnvelope(value)。 | ToolRouterAdapter.ts:261（forbiddenFields:[]，把投影写回规范 structuredContent 和 text）；runtimeBridge.ts:24-29 与 AgentTaskHandlers.ts:365-369（只在没有 structuredContent 时走默认投影）；toolReceipt.ts:28、MessageAdapter.ts:169（严格守卫）；AgentInterfaceContract.ts（再导出 D23 列表）；宿主 tool-envelope-response.ts（按 status 映射 HTTP 状态码）。presentToolResult 没有生产调用方。 | 无运行时依赖。 | needs-fix |
| M8 遗留兼容层与空注册表 | `src/tools/kernel/handler.ts`<br>`src/tools/workflow/WorkflowRegistry.ts` | handler.ts 是遗留的 InternalToolHandler 合同，contextFromToolCall 把 ToolCallContext 投影成带下划线前缀的旧上下文。WorkflowRegistry 是进程内的 workflow 定义注册表，只能增删查列，没有执行入口。两者都不参与当前 ToolRouter → ActionHandler 执行链。 | InternalToolLogger/SharedState/HandlerContext/Handler/HandlerEntry/HandlerStore 类型、contextFromToolCall；WorkflowHandlerContext/WorkflowHandler/WorkflowDefinition 类型、WorkflowRegistry 类（register/unregister/get/has/list）。 | UnifiedToolCatalog 实现 InternalToolHandlerStore（getInternalTool 只被测试调用）；contextFromToolCall 没有调用方；宿主 AgentModule.ts:83 注册 workflowRegistry 单例，但从不解析。 | kernel/context.ts、kernel/request.ts 类型。 | minor-issues |

### 模块备注

- **M1 工具层聚合出口**（healthy）：公开出口分散在三个 barrel：kernel/index 自称是单一来源，但 knowledge.ts 和 toolSelection.ts 不经它导出；toolSchema 类型有四条导入路径。CapabilityCatalog 和 UnifiedToolCatalog 的 default 导出在包外不可达。这些都可以在待决事项②中一并梳理。
- **M2 Schema/选择契约与授权快照**（healthy）：语义自洽，与 router/catalog/AgentRuntime 一致。缺口：snapshotToolSelection/intersectToolActions 的非法输入分支，以及 normalizeToolActions 对空注册动作的剔除，都没有直接测试（U10-F5）。ToolSchemaQueryResult.unavailable 没有写明“限定在 query.selection 内”（与 U08-F02 相关）。intersectToolActions 左侧按 enumerable 读、右侧按 own 读，存在不对称；现有 capability 都是普通对象，所以不构成发现。
- **M3 Schema 目录查询适配**（minor-issues）：unavailable 条目不按 selection 过滤（U08-F02，low），重名 schema 不被拒绝（U08-F04，low）。旧方法探测分支在唯一生产宿主下不可达，是否收敛取决于待决事项③。
- **M4 能力目录与 manifest 存储**（needs-fix）：lazy 展开状态是进程级的，从不重置；AgentRuntime 每次运行只查询一次 schema，导致运行内无效、跨运行时有害（U08-F01，medium）。handler/router/InternalToolHandlerStore 表面在生产中没有消费者（U08-F03）。头注释描述了不存在的协作方（U08-F06）。list({lifecycle:'disabled'}) 恒返回空（U08-F05）。manifest 的执行/治理字段只是描述性的，没有执行方（U09-F10）。宿主同时持有 UnifiedToolCatalog（toolRegistry）和 RuntimeCapabilityCatalog（capabilityCatalog）两个目录，manifest 应以哪一个为唯一来源尚未决定。
- **M5 调用请求、上下文与路由契约**（minor-issues）：契约面明显宽于真实调用链。policyValidator/cache/diagnostics 端口有装配无读取，recordToolCallEnvelope 从未被调用（U09-F1）。sessionToolCalls 等字段每次调用都全量复制，但没有读取方（U09-F8）。explain/executeChildCall 是必需方法却没有调用方，ToolExecutionAdapter 没有实现者，governance 字段没有读取方（U09-F6）。五组 service contract 和 routing seam 都是空的（U09-F7、U10-F4）。allow/deny 辅助函数没有落到生产路径上（U09-F9）。ToolSurface 与 ToolCallSource.kind 重复定义，CapabilitySurface 又是另一组值，三者之间没有映射说明。
- **M6 Handler 执行契约与宿主知识端口**（minor-issues）：estimateTokens（len/4）与 shared/tokenUtils 的口径不同，中文输出上限因此被放宽约一倍（U09-F4）。ToolResultMeta.compression 既没有生产者也没有消费者（U09-F11）。ok 与 resultStatus 的组合规则已由上一轮台账 r03/r04 定为“显式 status 优先、ok 只是旧兼容标记”（U09-F2 已驳回），建议补一句注释。knowledgeRepo 和 noteFinding 的 string 返回属于待决事项③。
- **M7 结果信封与输出投影**（needs-fix）：projectToolResultOrdinaryOutput 同时承担规范化（JSON 安全化）和显示投影两个角色，显示预算渗透到了规范数据（U10-F1）。D23 的声明与实际执行不一致（U10-F2）。严格守卫与生产端的 durationMs 不一致，守卫失败时没有回退和日志（U09-F3）。ActiveContext.ts:1312 另有一个宽松的同名私有守卫，两处判定可能不一致。
- **M8 遗留兼容层与空注册表**（minor-issues）：两者都没有生产消费者，也没有登记兼容层的消费者和移除条件。contextFromToolCall 中 process.cwd() 回落没有日志（U09-F5）。WorkflowRegistry.list() 返回可变引用，register 也不校验 handler（U10-F3）。去留取决于待决事项②；删除 WorkflowRegistry 还需要宿主窗口同步改动（cross-repo）。

### 职责调整建议（responsibilityAdjustments）

1. result.ts 的 projectToolResultOrdinaryOutput 同时用于规范化（ToolRouterAdapter 写回 structuredContent）和显示投影（presenter/runtimeBridge/AgentTaskHandlers），应拆成“无预算的 JSON 安全化”和“带预算、删除 D23 字段的显示投影”两个入口（L3-C01、L3-C02）。
2. 宿主同时持有两个目录：UnifiedToolCatalog（toolRegistry，只写的 Dashboard/Skill manifest 袋子）和 RuntimeCapabilityCatalog（capabilityCatalog，真正的 schema 与 allowedTools 来源，getManifest 恒为 null）。AgentRuntime 从前者取 router 兜底和 duplicateCache 的 manifest（恒为 null），从后者取 schema 和 expandedCount。manifest 的唯一来源需要随①②一起决定；RuntimeConfig.toolRegistry 声明为具体类 UnifiedToolCatalog，而 AgentRuntimeBuilder 只用鸭子类型的 getRouter?，应收窄为最小端口接口。
3. AgentRuntime 的 lazy 展开驱动（expandedCount→firstRound、每轮 markExpanded）与“每次运行只查询一次 schema”相互矛盾，RuntimeCapabilityCatalog 的 #expandedTools 也只服务于 expandedCount。lazy 职责应当要么删除，要么改成运行作用域（L3-C04）。
4. ToolRuntimeCallContext 中约一半字段只有写入方没有读取方，应与 toolPipeline 单元（runtimeBridge）按写入方和读取方逐字段对账后统一收缩（L3-C05）。
5. 三组 surface 枚举（context.ToolSurface、ToolCallSource.kind、manifest.CapabilitySurface）之间没有对应关系说明，前两者的字面量完全相同却重复定义。建议 ToolCallSource.kind 直接引用 ToolSurface，并注释 CapabilitySurface 与调用 surface 的映射。
6. 公开出口分散在三个 barrel（src/tools/index.ts、kernel/index.ts、tools/runtime/index.ts），toolSchema 类型有四条再导出路径，kernel/index 头注释自称单一来源但不导出 knowledge/toolSelection。应在②中统一“哪个 barrel 拥有哪个契约”；CapabilityCatalog/UnifiedToolCatalog 的 default 导出在包外不可达，可以删除。
7. presenter.isToolResultEnvelope 与 src/agent/memory/ActiveContext.ts:1312 的宽松私有守卫同名但语义不同，同一个信封在两处可能得到不同判定。建议在 L3-P03 之后把宽松守卫改名（例如 looksLikeToolEnvelope）以区分语义，或在有测试保护的前提下统一。
8. schemaQuery.ts 自称“新查询端口的唯一消费入口”，但宿主 ../Alembic/lib/http/routes/ai.ts:719-729 自己实现了一份探测逻辑，绕过了同步性、形状校验和 selection 快照；旧方法探测分支在唯一生产宿主下不可达。两者都属于待决事项③（cross-repo）。
9. EvidenceLedgerLike.searchByFile 被标为可选，但唯一实现 EvidenceLedgerStore 已经提供该方法，submitEvidenceExpansion.ts:449 的静默跳过分支在生产中不可达。可以改为必需方法并删除这个无日志的分支（属于③或 handler 单元）。
10. kernel/manifest.ts 中的执行和治理字段应明确为描述性元数据，执行责任归宿主或 router，不归契约本身（L3-C13）。

## 确认问题清单

| ID | 严重度 | 发现 | 标题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| L3-C01 | medium | U10-F1 | 4096 节点显示预算被 adapter 用来改写规范 structuredContent，大结果被静默掏空成 {}，status 仍为 success | visible | 是 |
| L3-C02 | medium | U10-F2 | D23 普通输出禁用字段在结构化生产路径上不执行，在纯文本路径上按任意深度误删 message/success 等业务字段 | visible | 是 |
| L3-C03 | medium | U09-F3 | 严格信封守卫要求 durationMs≥0，生产 adapter 用墙钟差值；守卫失败时整份信封被序列化给模型，而且没有日志 | internal | 否 |
| L3-C04 | medium | U08-F01 | lazy 展开状态挂在进程级目录实例上、从不重置，而 AgentRuntime 每次运行只查询一次 schema：运行内无效，跨运行时让未用过的工具丢失参数 schema | public-api | 是 |
| L3-C05 | low | U09-F1, U09-F8 | ToolRuntimeCallContext 中约一半字段只有写入方没有读取方：policyValidator/cache/diagnostics 端口未被使用，recordToolCallEnvelope 从未被调用，sessionToolCalls 每次调用都全量复制 | public-api | 是 |
| L3-C06 | low | U08-F02 | 新端口返回的 unavailable 条目不按调用方 selection 过滤，可能把阶段没有请求的工具写进系统提示和诊断 | internal | 否 |
| L3-C07 | low | U08-F04 | 宿主 schema 结果不校验名称唯一，重名 schema 会一路透传到 provider 请求 | internal | 否 |
| L3-C08 | low | U08-F03, U08-F06, U09-F5 | UnifiedToolCatalog 的 definition/handler/router/InternalToolHandlerStore 表面与遗留 handler 层（contextFromToolCall、InternalToolHandler*）没有生产消费者，注释还描述了不存在的协作方 | public-api | 是 |
| L3-C09 | low | U09-F6, U09-F7, U10-F4, U09-F9 | 路由契约和 service-contract 接缝比实际调用链宽：explain/executeChildCall 是必需方法却没有调用方，ToolExecutionAdapter/governance 没有实现者或读取方，五组 service contract 和 toolRouting seam 都是空的，allow/deny 辅助函数没有落到生产路径 | public-api | 是 |
| L3-C10 | low | U10-F3 | WorkflowRegistry 端到端都没有使用：本仓没有注册者和执行入口，宿主只注册单例、从不解析 | cross-repo | 是 |
| L3-C11 | low | U08-F05 | CapabilityCatalog.list({ lifecycle: 'disabled' }) 永远返回空数组，与 CapabilityListFilter 的类型承诺不符 | public-api | 是 |
| L3-C12 | low | U09-F4 | kernel 的 estimateTokens（len/4）与 shared/tokenUtils.estimateTokens（CJK 每字 0.5）口径不一致，中文工具输出的上限被放宽约一倍 | visible | 是 |
| L3-C13 | low | U09-F10 | 能力清单的执行和治理字段（timeoutMs、abortMode、approvalPolicy、allowedRoles、allowInNonInteractive、requiresHumanConfirmation）看起来会被执行，实际上 Agent 和宿主都不读取 | none | 否 |
| L3-C14 | low | U09-F11 | ToolResultMeta.compression 既没有生产者，也没有消费者 | public-api | 是 |
| L3-C15 | low | U10-F5 | selection 快照与求交的非法输入分支没有直接测试，授权被静默放宽时测试不会失败 | none | 否 |

### L3-C01 4096 节点显示预算被 adapter 用来改写规范 structuredContent，大结果被静默掏空成 {}，status 仍为 success

- 严重度：medium；发现：U10-F1；对外影响：visible
- 涉及文件：`src/tools/kernel/result.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`test/tool-system.test.ts`
- 根因：projectToolResultOrdinaryOutput 同时承担两个角色：一是 JSON 安全化（ToolRouterAdapter.#toEnvelope:261 用它的结果覆盖规范 structuredContent），二是面向显示的 D23 投影，两者共用一个 4096 节点预算。sanitizeOrdinaryNode 先在父层为子容器预留节点，进入子层时如果预算已经耗尽（result.ts:364-366 的 break），就返回空的 {}，不写任何占位符。adapter 的 DISPLAY_LIMIT 警告文案写的是 'outcome retained'，会误导读者。探针复现：400 条 review-queue 记录中有 30 条变成 {}，状态仍为 ok/success。可达路径是宿主 POST /api/v1/ai/agent/tool，以 HTTP 200 返回被掏空的数据。
- 修复：把 JSON 安全化和显示预算拆开：给 ToolResultOrdinaryOutputProjectionOptions 新增可选的节点预算字段（默认 4096），adapter 规范化步骤传入不限，只做循环、accessor、toJSON、BigInt、Date 和原型的安全化；4096 预算只留给显示投影。无论是否保留上限，sanitizeOrdinaryNode 在预算耗尽时都不能返回静默的 {}，要写入 '[unavailable: display limit]' 占位，或在数组末尾追加省略计数。同时修正 adapter 中 DISPLAY_LIMIT 警告的误导文案。如果要把截断时的 status 降为 partial，宿主 HTTP 会从 200 变为 206，这一项需要另行决定。
- 需要决定：adapter 规范化步骤是否取消 4096 节点预算，让宿主 /api/v1/ai/agent/tool 返回完整的大结构化结果（Core listReviewQueue 等默认没有上界，是否需要 handler 另设上限）？如果保留上限，被截断时 status 维持 success（只加带内占位符），还是降为 partial（HTTP 206，宿主可见）？

### L3-C02 D23 普通输出禁用字段在结构化生产路径上不执行，在纯文本路径上按任意深度误删 message/success 等业务字段

- 严重度：medium；发现：U10-F2；对外影响：visible
- 涉及文件：`src/tools/kernel/result.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/tasks/AgentTaskHandlers.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`src/agent/runtime/AgentInterfaceContract.ts`、`test/tool-system.test.ts`、`test/contract-surface.test.ts`
- 根因：D23 列表把秘密字段（apiKey/threadId/reasoning*/raw*）和旧信封顶层字段（success/errorCode/message）混在一起，按键名做任意深度匹配。runtimeBridge.projectPipelineToolResult 和 AgentTaskHandlers.projectTaskToolEnvelope 在 structuredContent 存在时直接返回原始数据，ToolRouterAdapter 又显式传入 forbiddenFields:[]，presentToolResult 没有生产调用方，所以结构化路径上一项都不执行。只有纯文本信封走默认投影，而在这条路径上 error.message 之类的业务字段会被删掉。ToolRouterAdapter.ts:259-260 的注释和 AgentInterfaceContract 的 D23 声明都与实际执行不符。
- 修复：先确定 D23 的语义。建议拆分列表：秘密/私有字段保留任意深度匹配；旧信封顶层字段（success、errorCode、message、data.result）改为只在根路径匹配。然后在 runtimeBridge 与 AgentTaskHandlers 中，对 structuredContent 也执行秘密字段清理，redactedFields 不为空时写诊断。更正 ToolRouterAdapter.ts:259-260 的注释。宿主 HTTP 出口不在本次修复范围内（属于 cross-repo，另行决定）。如果最终决定 D23 只约束纯文本信封，就改 AgentInterfaceContract 的注释和 contract-surface 测试，把这一点固定下来。
- 需要决定：D23 是否同时约束结构化结果（即模型上下文中的 structuredContent 也要清理 apiKey/threadId/reasoning*/raw* 等秘密字段）？旧信封字段 success/errorCode/message 是否改为只在根路径匹配，以免误删工具业务字段 message 和 error.message？宿主 HTTP 响应体是否也要执行 D23（cross-repo）？

### L3-C03 严格信封守卫要求 durationMs≥0，生产 adapter 用墙钟差值；守卫失败时整份信封被序列化给模型，而且没有日志

- 严重度：medium；发现：U09-F3；对外影响：internal
- 涉及文件：`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/runtime/toolReceipt.ts`、`src/agent/runtime/MessageAdapter.ts`、`src/tools/kernel/presenter.ts`
- 根因：ToolRouterAdapter 在 :131、:143、:163、:178 四处用 Date.now()-t0 计算 durationMs，没有钳位，墙钟回拨时会得到负值；runtimeBridge.ts:65 同样如此。presenter.isToolResultEnvelope 要求 durationMs 非负，于是 toolReceipt.projectToolReceipt 和 MessageAdapter.formatToolResult 判定失败，把整个信封对象交给 limitToolResult：knowledge 工具只截取前 500 字符的元数据，真正内容被截掉；其他工具的 trust/diagnostics 等内部字段进入模型上下文。整个过程没有任何诊断。ActiveContext 用的是自己的宽松守卫，不受影响，但两处判定因此不一致。
- 修复：生产端：durationMs 改用 performance.now() 差值（单调时钟），至少写成 Math.max(0, …)，覆盖成功、准入拒绝、可用性查询取消、异常四处，runtimeBridge 的 metadata.durationMs 同步处理。消费端：entry.envelope 存在但守卫失败时，记录诊断 warn（例如 TOOL_ENVELOPE_SHAPE_REJECTED，附工具名），并在 envelope.text 是字符串时回退使用它。守卫契约保持不变，不改公开导出。

### L3-C04 lazy 展开状态挂在进程级目录实例上、从不重置，而 AgentRuntime 每次运行只查询一次 schema：运行内无效，跨运行时让未用过的工具丢失参数 schema

- 严重度：medium；发现：U08-F01；对外影响：public-api
- 涉及文件：`src/agent/runtime/AgentRuntime.ts`、`src/tools/catalog/UnifiedToolCatalog.ts`、`src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts`、`test/tool-schema-projection.test.ts`
- 根因：UnifiedToolCatalog.#expandedToolIds 是实例级状态，resetExpanded 在 src 和宿主中都没有调用方。AgentRuntime.#queryToolSchemas 用 catalog.expandedCount===0 推导 firstRound，但只在 #initLoop 查询一次，之后每轮复用；#markToolsExpanded 在每轮结束后写入目录单例。探针复现：同一个目录跨两次 reactLoop 时，第 2 次运行中未用过的工具 schema 变成 {type:'object',properties:{}}，必填参数丢失，而且没有诊断。生产宿主当前不受影响，因为 capabilityCatalog 是 RuntimeCapabilityCatalog，它忽略 mode 和 firstRound。
- 修复：最小内部修复（不需要等待决定）：AgentRuntime.#queryToolSchemas 不再从目录单例的 expandedCount 推导 firstRound，改为固定传 firstRound:true（每次运行都拿完整 schema，与实际的运行内行为一致），并停用 #markToolsExpanded 对目录单例的写入；补“同一目录跨两次 reactLoop”的回归测试。UnifiedToolCatalog 上 mixed/lightweight 的 lazy 分支与 markExpanded/markExpandedAll/resetExpanded/expandedCount 是删除，还是改造成“每轮重新查询 + 运行作用域的 expandedTools”，属于待决事项②。
- 需要决定：UnifiedToolCatalog 的 lazy 展开公开方法（markExpanded/markExpandedAll/resetExpanded/expandedCount 与 mixed/lightweight 投影）是随公开面收窄删除，还是保留并改为运行作用域（ToolSchemaQuery 新增 expandedTools，由 AgentRuntime 每轮重新查询时传入）？上一轮台账要求“first-round/full/lightweight/mixed behavior must remain”，这条记录是否仍然有效？

### L3-C05 ToolRuntimeCallContext 中约一半字段只有写入方没有读取方：policyValidator/cache/diagnostics 端口未被使用，recordToolCallEnvelope 从未被调用，sessionToolCalls 每次调用都全量复制

- 严重度：low；发现：U09-F1, U09-F8；对外影响：public-api
- 涉及文件：`src/tools/kernel/context.ts`、`src/tools/kernel/handler.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/runtime/DiagnosticsCollector.ts`
- 根因：runtimeBridge 组装 ToolCallRequest.runtime 时，按契约宽度写入所有字段（:97-99 写三个端口，:112 每次 map 整个 loopCtx.toolCalls，:117 写入与 iteration 重复的 currentRound）。但 router、adapter、handler 和宿主只读取 aiProvider、lang、agentId、evidenceLedger 等少数字段。策略实际由 accessGates 经 runtime.policies 执行，缓存只在 duplicateCache 中，DiagnosticsCollector.recordToolCallEnvelope 没有调用点，所以运行诊断中没有 toolCalls。逐调用的轨迹仍可以从 result.toolCalls[].envelope 获得，因此核实后判为 low。另外，长运行会产生 O(N²) 次无用分配，字段名还会误导下一个 ToolRouterContract 的实现方。
- 修复：按写入方和读取方逐字段对账后统一收缩：删除 policyValidator、validator、sessionToolCalls、currentRound 的写入和类型字段（fileCache/dataRoot/logger 在确认没有读取方后一并处理）；cache 端口的去留取决于待决事项①。diagnostics 有两种处理：要么在 runtimeBridge.recordExecutedEnvelope 中直接调用 loopCtx.diagnostics?.recordToolCallEnvelope（运行诊断会新增 toolCalls），然后删除端口；要么连同 recordToolCallEnvelope 一起删除。handler.ts 中对应的投影随 L3-C08 的决定同步处理。
- 需要决定：ToolRuntimeCallContext 中没有读取方的字段（policyValidator、validator、sessionToolCalls、currentRound、fileCache、dataRoot、logger）是否随待决事项②一起删除（.d.ts 变更，不影响运行时绑定数）？cache 端口是否等待①（重复调用缓存去留）再定？运行诊断是否要接线 recordToolCallEnvelope，新增逐调用的 toolCalls 字段（宿主可见的诊断内容新增）？

### L3-C06 新端口返回的 unavailable 条目不按调用方 selection 过滤，可能把阶段没有请求的工具写进系统提示和诊断

- 严重度：low；发现：U08-F02；对外影响：internal
- 涉及文件：`src/tools/catalog/schemaQuery.ts`、`src/tools/kernel/toolSchema.ts`、`test/tool-schema-projection.test.ts`
- 根因：schemaQuery 的新端口分支会按 selection 快照重新收窄 schemas 和 allowedTools（projectQueryResult），但 readModernResult 对 unavailable 只校验形状、原样透传；kernel/toolSchema.ts 也没有写明 unavailable 必须限定在 selection 内。生产 RuntimeCapabilityCatalog 自己做了过滤，所以只有不守约定的第二个端口实现才会触发。
- 修复：在新端口分支用调用前的 selection 快照过滤 unavailable：selection 为 null/undefined 时全部保留；为数组时按 tool 过滤；为 allowlist 时复用 isToolActionAllowed（基于 normalizeToolActions）判断 tool/action，与 RuntimeCapabilityCatalog 保持同一规则。被过滤的条数记一条 info/debug 日志。在 ToolSchemaQueryResult.unavailable 上补注释。

### L3-C07 宿主 schema 结果不校验名称唯一，重名 schema 会一路透传到 provider 请求

- 严重度：low；发现：U08-F04；对外影响：internal
- 涉及文件：`src/tools/catalog/schemaQuery.ts`、`test/tool-schema-projection.test.ts`
- 根因：readSchemas（schemaQuery.ts:59-76）只校验每条 schema 的 name 类型和 parameters 是否为对象；projectQueryResult 和 narrowSchemas 都不去重。这是外部宿主输入进入核心流程前的校验缺口，当前生产宿主的键唯一，所以不会触发。
- 修复：在 readSchemas 中用 Set 记录已出现的 name，遇到重名时抛 new Error(`${error}: duplicate tool schema '${name}'`)，新旧端口共用这一检查，与现有的 fail-closed 语义一致。

### L3-C08 UnifiedToolCatalog 的 definition/handler/router/InternalToolHandlerStore 表面与遗留 handler 层（contextFromToolCall、InternalToolHandler*）没有生产消费者，注释还描述了不存在的协作方

- 严重度：low；发现：U08-F03, U08-F06, U09-F5；对外影响：public-api
- 涉及文件：`src/tools/catalog/UnifiedToolCatalog.ts`、`src/tools/kernel/handler.ts`、`src/agent/runtime/AgentRuntime.ts`、`src/agent/service/AgentRuntimeBuilder.ts`、`src/agent/runtime/toolPipeline/duplicateCache.ts`、`config/agent-public-api-signatures.json`
- 根因：执行已经收敛到 ToolRouterAdapter → ToolRouter → ActionHandler，schema 收敛到 RuntimeCapabilityCatalog，但 UnifiedToolCatalog 仍保留 handler 存储、setRouter（无调用方，getRouter 兜底恒为 null）、getInternalTool（只有测试调用）以及写死 owner='core' 的 definitionToManifest。handler.ts 的 contextFromToolCall 没有调用方，process.cwd() 回落也没有日志，并且没有登记兼容层的消费者和移除条件。UnifiedToolCatalog 的头注释还声称与 ToolRouter/GovernanceEngine 协作，并给出了未经验证的 token 节省比例。duplicateCache 通过 getManifest 判断只读工具，但运行时工具 id 不在这里注册，所以这个判断不可能命中。
- 修复：注释部分现在就可以改（不涉及公开面）：用简体中文写明当前事实，删除 GovernanceEngine/ToolRouter 协作的说法和 token 比例。代码部分取决于待决事项②和①：要么收窄为纯 manifest 存储（删除 router/handler/definition/InternalToolHandlerStore 路径、contextFromToolCall 和 InternalToolHandler* 类型，以及 AgentRuntime/AgentRuntimeBuilder 中恒为 null 的 getRouter 兜底，并更新签名清单）；要么保留，但在文件头登记消费者、原因和移除条件，并把 process.cwd() 回落改为抛 Error 或输出可定位的 warn。duplicateCache 的风险声明来源随①决定。
- 需要决定：UnifiedToolCatalog 是否收窄为纯 manifest 存储（删除 registerDefinition/getHandler/getInternalTool/setRouter/getRouter 等方法，以及 contextFromToolCall 和 InternalToolHandler* 类型，减少根运行时绑定）？duplicateCache 判断只读工具时，应改读 RuntimeCapabilityCatalog/TOOL_REGISTRY 的风险声明，还是随①（重复调用缓存去留）一起删除？

### L3-C09 路由契约和 service-contract 接缝比实际调用链宽：explain/executeChildCall 是必需方法却没有调用方，ToolExecutionAdapter/governance 没有实现者或读取方，五组 service contract 和 toolRouting seam 都是空的，allow/deny 辅助函数没有落到生产路径

- 严重度：low；发现：U09-F6, U09-F7, U10-F4, U09-F9；对外影响：public-api
- 涉及文件：`src/tools/kernel/request.ts`、`src/tools/kernel/context.ts`、`src/tools/kernel/routing.ts`、`src/tools/kernel/decision.ts`、`src/tools/runtime/router.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`config/agent-public-api-signatures.json`
- 根因：kernel 为宿主注入和治理预留了一批接缝，但生产链只用到 ToolRouterContract.execute/releaseScope 和 ToolCallRequest 的基本字段。isToolRouterContract 要求三个方法都存在，所以下一个实现者必须实现两个永远不会被调用的方法。serviceContracts 从未被赋值，resolveToolRouterFromContext 只会返回 null，而且无法区分“未配置”和“形状不符”。router.ts 和 ToolRouterAdapter 都手写 ToolDecision 字面量，allowToolDecision/denyToolDecision 保证的不变量只在测试中验证过。request.ts:3-4 的注释说宿主路由也实现了该契约，与事实不符。
- 修复：request.ts:3-4 的注释现在就可以改为“当前唯一实现是 ToolRouterAdapter”。其余取决于待决事项②：如果收窄，就把 explain/executeChildCall 改为可选（routing.ts 守卫同步只检查 execute），删除 ToolExecutionAdapter、ToolExecutionPreviewRequest、governance 字段、五组 service contract 与 serviceContracts、routing.ts 的两个 helper 和 ToolRoutingServiceContract、allow/deny 辅助函数，并更新签名清单。如果保留，就让 router.ts 和 ToolRouterAdapter 改用 allow/deny 辅助函数构造裁决，给 routing helper 补测试，并让 resolve 能区分 null 的原因。
- 需要决定：路由与 service-contract 接缝（ToolRouterContract.explain/executeChildCall 的必需性、ToolExecutionAdapter、ToolCallRequest.governance、ToolServiceContracts 六组、createToolRoutingServiceContract/resolveToolRouterFromContext、allowToolDecision/denyToolDecision）是随②收窄删除，还是保留并补实现方和测试？宿主 DashboardOperations 只用到 ToolExecutionRequest，不受影响。

### L3-C10 WorkflowRegistry 端到端都没有使用：本仓没有注册者和执行入口，宿主只注册单例、从不解析

- 严重度：low；发现：U10-F3；对外影响：cross-repo
- 涉及文件：`src/tools/workflow/WorkflowRegistry.ts`、`src/tools/index.ts`、`config/agent-public-api-signatures.json`
- 根因：WorkflowRegistry 只有 register/unregister/get/has/list，没有执行方法，src 内唯一的引用是 tools/index.ts 的再导出，test/ 中没有用例。宿主 AgentModule.ts:8/83 注册了 'workflowRegistry' 单例，全仓没有任何地方读取它。list() 返回可变的内部对象，register 不校验 handler，这与“不做空壳接口”的仓库规则冲突。
- 修复：如果待决事项②决定收窄：由宿主窗口先删除 AgentModule.ts 中的 import 和单例注册（cross-repo，必须先于或与 Agent 侧同步进行，否则宿主构建会失败），再在 Agent 侧删除该文件和再导出，并更新签名清单。如果决定保留：补一个经 ToolRouterContract 执行的入口（带取消、超时和诊断事件），list()/get() 返回副本，register 校验 handler 是函数，并补单元测试。
- 需要决定：WorkflowRegistry 是删除（需要宿主窗口同步删除 AgentModule.ts 的单例注册），还是保留并补一个真实的执行入口？

### L3-C11 CapabilityCatalog.list({ lifecycle: 'disabled' }) 永远返回空数组，与 CapabilityListFilter 的类型承诺不符

- 严重度：low；发现：U08-F05；对外影响：public-api
- 涉及文件：`src/tools/catalog/CapabilityCatalog.ts`、`test/tool-schema-projection.test.ts`
- 根因：list 在第 61 行通过 lifecycle 相等检查后，第 67 行仍然以 manifest.lifecycle !== 'disabled' 结尾，所以显式请求 disabled 时也会被排除。目前唯一的调用方是 querySchemas 内部无参调用的 this.list()，宿主和 src 都没有带过滤器调用，list 的过滤器也没有测试。
- 修复：末行改为 `return filter.lifecycle !== undefined || manifest.lifecycle !== 'disabled';`，无参调用仍然排除 disabled。补 surface/lifecycle/ids 及组合的过滤测试。如果②决定删除 list 或收窄 lifecycle 类型，就随收窄一起处理。
- 需要决定：公开方法 CapabilityCatalog.list 显式过滤 disabled 时，是改为返回禁用项（修正行为），还是随②把 lifecycle 过滤类型收窄为 Exclude<CapabilityLifecycle,'disabled'> 或删除 list？

### L3-C12 kernel 的 estimateTokens（len/4）与 shared/tokenUtils.estimateTokens（CJK 每字 0.5）口径不一致，中文工具输出的上限被放宽约一倍

- 严重度：low；发现：U09-F4；对外影响：visible
- 涉及文件：`src/tools/kernel/registry.ts`、`src/tools/runtime/router.ts`、`src/shared/tokenUtils.ts`
- 根因：registry.ts:344-346 用 len/4 估算，router.enforceOutputLimit 用这个估算判断是否超限，并按 maxTokens*4 个 UTF-16 码元截断（可能切断代理对）。shared 层对 CJK 按每字 0.5 token 估算。同一段文本的 _meta.tokensEstimate 与记忆层的估算相差约一倍。
- 修复：kernel 的 estimateTokens 改为委托 #shared/tokenUtils.estimateTokens（符合 tools→shared 分层，导出名和种类不变）。enforceOutputLimit 改用 shared 口径计算头尾预算，按字符而不是码元切分，截断说明本身也计入预算。同步调整 code.search 等依赖截断位置和 tokensEstimate 的测试。
- 需要决定：是否统一为 shared 口径？统一后，中文为主的工具输出（knowledge/code 等）在同样的 maxOutputTokens 下会截得更短，宿主经 /agent/tool 拿到的文本长度和 tokensEstimate 数值都会变化。

### L3-C13 能力清单的执行和治理字段（timeoutMs、abortMode、approvalPolicy、allowedRoles、allowInNonInteractive、requiresHumanConfirmation）看起来会被执行，实际上 Agent 和宿主都不读取

- 严重度：low；发现：U09-F10；对外影响：none
- 涉及文件：`src/tools/kernel/manifest.ts`
- 根因：manifest.ts 把这些字段与实际被消费的字段（risk.*、policyProfile、execution.concurrency/cachePolicy、allowInRemoteMcp）并列定义，却没有标明它们只是描述性的。宿主 dashboard-operation.ts 直接 await handler，没有超时和取消，而 DashboardOperations 声明了 60s/300s 超时和 explain-then-run。
- 修复：Agent 侧只补注释：把这些字段标为“仅描述性，执行方需要自行实现”，并列出当前实际被消费的字段，不改公开面和行为。宿主 dashboard 操作是否落实 timeoutMs/abortMode 属于跨仓问题，需要用户授权由 Alembic 宿主窗口处理。

### L3-C14 ToolResultMeta.compression 既没有生产者，也没有消费者

- 严重度：low；发现：U09-F11；对外影响：public-api
- 涉及文件：`src/tools/kernel/registry.ts`、`src/tools/runtime/handlers/terminal.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`
- 根因：compression 只出现在 registry.ts:68 的类型定义里，terminal 的压缩路径没有填写它，adapter 也不读取，所以压缩是否发生、压缩比多少都无法通过这个契约观察。
- 修复：二选一：删除该字段（.d.ts 变更，随②处理）；或者在 terminal 的 compressOutput 中填写 parser 和 ratio，并由 ToolRouterAdapter.diagnosticsFromResult 提升为诊断信息（新增可观测字段）。
- 需要决定：ToolResultMeta.compression 是删除，还是由 terminal 实际填写并提升为信封诊断？

### L3-C15 selection 快照与求交的非法输入分支没有直接测试，授权被静默放宽时测试不会失败

- 严重度：low；发现：U10-F5；对外影响：none
- 涉及文件：`test/tool-schema-projection.test.ts`
- 根因：test/ 中没有断言 'Invalid tool selection' 或 'Invalid tool action allowlist' 的用例，snapshotToolSelection 的抛错分支（toolSelection.ts:57）、intersectToolActions 对非法右值的处理、normalizeToolActions 对空注册动作的剔除都只有间接覆盖。
- 修复：只增加测试：querySchemas/toToolSchemas 收到 ['code', 1]、{code:'all'}、带 hole 的稀疏数组时都抛 'Invalid tool selection'，并断言宿主端口没有被调用；intersectToolActions 对非法右值抛 'Invalid tool action allowlist'；normalizeToolActions 不为注册动作为空的工具产出条目。

已驳回、不进入清单：U09-F2（ok 与 resultStatus 组合规则）。上一轮台账 r03/r04 已记录决定“显式 status 优先、ok 只是旧兼容标记”，terminal 测试也锁定了这一点。L3-P05 只补一句注释。

## 修复包顺序

| 顺序 | ID | 标题 | 覆盖问题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| 1 | L3-P01 | 补齐 selection 快照与求交的非法输入测试 | L3-C15 | none | 否 |
| 2 | L3-P02 | schemaQuery 宿主结果加固：拒绝重名 schema、按 selection 过滤 unavailable | L3-C07, L3-C06 | internal | 否 |
| 3 | L3-P03 | 信封 durationMs 改用单调时钟，守卫失败时回执回退到 envelope.text 并发诊断 | L3-C03 | internal | 否 |
| 4 | L3-P04 | AgentRuntime 停止从目录单例推导 firstRound、停止跨运行写入展开状态 | L3-C04 | internal | 否 |
| 5 | L3-P05 | 契约注释纠偏（只改注释，不改公开面） | L3-C08, L3-C09, L3-C13, L3-C02 | none | 否 |
| 6 | L3-P06 | 拆分结果规范化与显示投影，截断必须有带内标记 | L3-C01 | visible | 是 |
| 7 | L3-P07 | 确定并执行 D23 普通输出禁用字段的真实出口 | L3-C02 | visible | 是 |
| 8 | L3-P08 | ToolRuntimeCallContext 按读写对账收缩，运行诊断接线或删除 recordToolCallEnvelope | L3-C05 | public-api | 是 |
| 9 | L3-P09 | UnifiedToolCatalog 收窄或改造（遗留 handler 层、lazy API、list 过滤） | L3-C08, L3-C04, L3-C11 | public-api | 是 |
| 10 | L3-P10 | 路由契约与 service-contract 接缝收窄或补实现 | L3-C09 | public-api | 是 |
| 11 | L3-P11 | WorkflowRegistry 删除或补执行入口 | L3-C10 | cross-repo | 是 |
| 12 | L3-P12 | 统一 token 估算口径与输出截断 | L3-C12 | visible | 是 |
| 13 | L3-P13 | ToolResultMeta.compression 删除或填写 | L3-C14 | public-api | 是 |

### 1. L3-P01 补齐 selection 快照与求交的非法输入测试

- 文件：`test/tool-schema-projection.test.ts`
- 改法：只加测试，不改 src。给后续 schemaQuery 加固（P02）提供授权语义的安全网：querySchemas、toToolSchemas、intersectToolActions、normalizeToolActions 的非法和边界输入都要有直接断言。
- 测试（RED 与需要调整的现有测试）：新增：非法数组、非法动作值、稀疏数组时抛 'Invalid tool selection'，且宿主端口的 querySchemas 调用计数为 0；intersectToolActions(合法 left, {code:'read'} as never) 抛 'Invalid tool action allowlist'；normalizeToolActions 对空注册动作工具不产出键。这些测试在当前代码上应直接通过（属于锁定行为的测试）；可以临时把 snapshotToolSelection 改为返回 null 来确认它们会变红。不需要调整现有测试。
- 风险：极低；只新增测试。
- 对外影响：none

### 2. L3-P02 schemaQuery 宿主结果加固：拒绝重名 schema、按 selection 过滤 unavailable

- 文件：`src/tools/catalog/schemaQuery.ts`、`src/tools/kernel/toolSchema.ts`、`test/tool-schema-projection.test.ts`
- 改法：readSchemas 用 Set 检测重名，重名时抛 Error，新旧端口共用。新端口分支用调用前的 selection 快照过滤 unavailable（null 全保留；数组按 tool 过滤；allowlist 复用 isToolActionAllowed 和 normalizeToolActions，与 RuntimeCapabilityCatalog 同一规则），被过滤的条数记 info 日志。在 ToolSchemaQueryResult.unavailable 上补注释“限定在 query.selection 内”。
- 测试（RED 与需要调整的现有测试）：RED：(1) 新端口 querySchemas 和旧端口 toToolSchemas/toMixedSchemas 返回两条 name='code' 的 schema 时应抛 'duplicate tool schema'，当前不抛；(2) 自定义端口在 selection={code:['read']} 时返回 unavailable:[{tool:'memory'},{tool:'code',action:'write'}]，结果中不应包含这两条，当前原样返回。回归：现有的 unavailable 形状校验、稀疏数组和 querySchemas 优先级用例保持通过。
- 风险：低。生产 RuntimeCapabilityCatalog 的键唯一且已自行过滤，行为不变；只影响不守约定的宿主端口。
- 对外影响：internal

### 3. L3-P03 信封 durationMs 改用单调时钟，守卫失败时回执回退到 envelope.text 并发诊断

- 文件：`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/runtime/toolReceipt.ts`、`src/agent/runtime/MessageAdapter.ts`
- 改法：先改生产者，再加固消费者。ToolRouterAdapter 的四处 durationMs 改用 performance.now() 差值（或 Math.max(0, …)），runtimeBridge 的 metadata.durationMs 同步处理。toolReceipt.projectToolReceipt 和 MessageAdapter.formatToolResult 在 entry.envelope 存在但 isToolResultEnvelope 失败时，记录诊断 warn TOOL_ENVELOPE_SHAPE_REJECTED（附工具名），并在 envelope.text 是字符串时使用它。presenter 的守卫契约不变。改动横跨 tools/runtime 与 agent 层，需要与这两个单元的修复包协调提交顺序。
- 测试（RED 与需要调整的现有测试）：RED：(1) 用 fake timer 让 Date.now 在执行期间回拨，ToolRouterAdapter 产出的信封 durationMs 应 ≥0 且通过 isToolResultEnvelope，当前为负值；(2) 构造 durationMs=-37 的信封，projectToolReceipt 给模型的文本应等于 envelope.text 并产生一条诊断，当前是整份信封 JSON。现有 presenter 守卫测试（拒绝负 durationMs）保持不变。
- 风险：低。durationMs 换成单调时钟后数值精度会变化（带小数），需要确认宿主和测试没有断言整数；如有断言，可用 Math.round。
- 对外影响：internal

### 4. L3-P04 AgentRuntime 停止从目录单例推导 firstRound、停止跨运行写入展开状态

- 文件：`src/agent/runtime/AgentRuntime.ts`、`test/tool-schema-projection.test.ts`
- 改法：最小内部修复，不改 UnifiedToolCatalog 的公开方法：#queryToolSchemas 固定传 firstRound:true（schema 每次运行只查询一次，运行内的 lazy 展开本来就不会生效），停用 #markToolsExpanded 对 container 中 capabilityCatalog 的写入（可以删除这个私有方法及其调用点）。按仓库规则，在注释中用简体中文说明原因。
- 测试（RED 与需要调整的现有测试）：RED：同一个 UnifiedToolCatalog（tool_a、tool_b 各带必填参数 q）作为 container 的 capabilityCatalog，连续执行两次 reactLoop。第 2 次运行发给 provider 的 tool_b schema 应保留 q，当前是 {type:'object',properties:{}}。回归：tool-schema-projection 中 UnifiedToolCatalog 直接调用的 lazy 投影用例保持通过（类方法语义不变）。
- 风险：低。生产 RuntimeCapabilityCatalog 忽略 firstRound；它的 expandedCount 不再增长，但没有任何读取方依赖这个计数。
- 对外影响：internal

### 5. L3-P05 契约注释纠偏（只改注释，不改公开面）

- 文件：`src/tools/catalog/UnifiedToolCatalog.ts`、`src/tools/kernel/request.ts`、`src/tools/kernel/manifest.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`src/tools/kernel/registry.ts`
- 改法：用简体中文写当前事实。UnifiedToolCatalog 头注释：生产中作为 Dashboard/Skill manifest 存储；definition/handler/router 是兼容公开面；lazy 状态是实例级的；删除 GovernanceEngine/ToolRouter 协作的说法和 token 比例；把 toToolSchemasForModel 的注释改为“包装”。request.ts:3-4：当前唯一实现是 ToolRouterAdapter。manifest.ts：执行和治理字段仅描述性，列出实际被消费的字段。ToolRouterAdapter.ts:259-260：presenter 的默认投影没有生产调用方，结构化路径是否执行 D23 待决。registry.ts ToolResultMeta：补一句“ok 是旧兼容标记，消费方以 resultStatus 为准”（与 r03/r04 的台账决定一致）。
- 测试（RED 与需要调整的现有测试）：不需要 RED 测试；运行 npx tsc -p tsconfig.json --noEmit、biome lint，并执行 git diff --check。
- 风险：无运行时风险。注意：如果 P06、P07、P09 先合入，需要按最终决定调整注释，避免重复修改。
- 对外影响：none

### 6. L3-P06 拆分结果规范化与显示投影，截断必须有带内标记

- 文件：`src/tools/kernel/result.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`test/tool-system.test.ts`
- 改法：先改契约（result.ts），再改实现（adapter）。ToolResultOrdinaryOutputProjectionOptions 新增可选的节点预算字段（默认 4096），sanitizeOrdinaryNode 在预算耗尽的子容器处写入 '[unavailable: display limit]' 占位或省略计数，不再返回静默的 {}。adapter 规范化步骤按决定传入“不限”或保留预算，并修正 DISPLAY_LIMIT 警告文案。如果决定降级 status，adapter 在出现 DISPLAY_LIMIT 时把 success 改为 partial。
- 测试（RED 与需要调整的现有测试）：RED：(1) 400 个各含 10 字段的对象经 adapter 归一后，规范 structuredContent 中不应出现 {} 元素（取消预算时应与输入等长且字段完整；保留预算时截断处应有占位符），当前有约 140 项为 {}；(2) 显示投影在超出预算时，数组末尾应有省略计数。需要调整的现有测试：tool-system.test.ts:1179-1184 的超宽（11000 项）用例目前把 success+degraded 固化为预期，需要按决定更新；contract-surface.test.ts:303 的投影用例保持通过。
- 风险：中。取消预算后，宿主 HTTP 响应会携带完整的大结果（例如 Core listReviewQueue 没有上界），响应体积会变大；如果改为 partial，宿主 HTTP 会从 200 变为 206。
- 对外影响：visible
- 需要决定：adapter 规范化是否取消 4096 节点预算（宿主 /agent/tool 返回完整数据）？截断时 status 保持 success，还是降为 partial（HTTP 206）？大结果是否需要由 handler 另设上限？

### 7. L3-P07 确定并执行 D23 普通输出禁用字段的真实出口

- 文件：`src/tools/kernel/result.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/tasks/AgentTaskHandlers.ts`、`src/agent/runtime/AgentInterfaceContract.ts`、`test/tool-system.test.ts`、`test/contract-surface.test.ts`
- 改法：依赖 P06（同一个投影函数）。按决定拆分 D23 列表：秘密字段保留任意深度匹配，旧信封字段只在根路径匹配。在 runtimeBridge.projectPipelineToolResult 与 AgentTaskHandlers.projectTaskToolEnvelope 中，对 structuredContent 也执行秘密字段清理，redactedFields 不为空时写诊断。如果决定 D23 只约束纯文本，就改 AgentInterfaceContract 的注释和测试来固定这一点。TOOL_RESULT_FORBIDDEN_ORDINARY_OUTPUT_FIELDS 的冻结值或匹配语义一旦改变，就属于公开常量语义变更。
- 测试（RED 与需要调整的现有测试）：RED：(1) 假路由返回 structuredContent {threadId, reasoningContent, apiKey, items}，executeRuntimeToolCall 交给模型的结果中不应含这三个键，当前原样透传；(2) 无 structuredContent、text 为 '{"error":{"code":403,"message":"permission denied"}}' 的失败信封，经 runtimeBridge 后应保留 permission denied，当前被删除；(3) memory/graph 工具结果中的业务字段 message 保留。需要调整的现有测试：tool-system.test.ts 的禁用字段递归断言（collectObjectKeys）要按根路径语义更新。
- 风险：中。模型可见内容会变化；如果误把业务字段列入秘密清单，会删掉有用数据。宿主 HTTP 出口不在本包范围内。
- 对外影响：visible
- 需要决定：D23 是否约束结构化结果？success/errorCode/message 是否改为只在根路径匹配？宿主 HTTP 响应体是否执行 D23（cross-repo，另行授权）？

### 8. L3-P08 ToolRuntimeCallContext 按读写对账收缩，运行诊断接线或删除 recordToolCallEnvelope

- 文件：`src/tools/kernel/context.ts`、`src/tools/kernel/handler.ts`、`src/agent/runtime/toolPipeline/runtimeBridge.ts`、`src/agent/runtime/DiagnosticsCollector.ts`、`config/agent-public-api-signatures.json`
- 改法：先改契约，再改装配：从 ToolRuntimeCallContext 中删除没有读取方的字段（policyValidator、validator、sessionToolCalls、currentRound，以及确认无读取方的 fileCache/dataRoot/logger），同步删除 runtimeBridge 的写入和 projectSessionToolCalls。cache 端口等待①。diagnostics 按决定处理：接线时在 runtimeBridge.recordExecutedEnvelope 中调用 loopCtx.diagnostics?.recordToolCallEnvelope，然后删除端口；不接线就连同方法一起删除。handler.ts 的投影随 P09 的决定处理。
- 测试（RED 与需要调整的现有测试）：RED（接线方案）：一次包含 2 个工具调用的运行，DiagnosticsCollector.toJSON().toolCalls 应有 2 条，包含 callId/status/durationMs，当前为 undefined。收缩方案：tsc 通过，现有 runtimeBridge 和 resource-scope 测试保持通过；用 rg 断言 src 中不再写入这些被删除的字段。
- 风险：低。属于 .d.ts 变更，不影响 451 个运行时绑定；第三方读取这些字段的代码会在编译期失败（宿主未读取）。
- 对外影响：public-api
- 需要决定：是否随②删除这些未读字段？cache 端口是否等待①？运行诊断是否新增逐调用的 toolCalls（宿主可见的诊断内容新增）？

### 9. L3-P09 UnifiedToolCatalog 收窄或改造（遗留 handler 层、lazy API、list 过滤）

- 文件：`src/tools/catalog/UnifiedToolCatalog.ts`、`src/tools/catalog/CapabilityCatalog.ts`、`src/tools/kernel/handler.ts`、`src/agent/runtime/AgentRuntime.ts`、`src/agent/service/AgentRuntimeBuilder.ts`、`src/agent/runtime/AgentRuntimeTypes.ts`、`src/agent/runtime/toolPipeline/duplicateCache.ts`、`config/agent-public-api-signatures.json`、`test/tool-system.test.ts`、`test/tool-schema-projection.test.ts`
- 改法：依赖 P04（AgentRuntime 已经不再依赖 lazy 状态）。如果决定收窄：UnifiedToolCatalog 只保留 manifest 存储（或直接让宿主使用 CapabilityCatalog）；删除 definition/handler/router/InternalToolHandlerStore、lazy 方法、contextFromToolCall 和 InternalToolHandler* 类型；删除 AgentRuntime/AgentRuntimeBuilder 中恒为 null 的 getRouter 兜底；RuntimeConfig.toolRegistry 收窄为最小端口类型；duplicateCache 的风险来源按①处理；list 的 disabled 过滤一并修正或收窄。如果决定保留：lazy 改为运行作用域（ToolSchemaQuery.expandedTools），handler.ts 登记消费者、原因和移除条件，process.cwd() 回落改为抛 Error 或输出 warn，list 改为显式请求时返回 disabled。
- 测试（RED 与需要调整的现有测试）：RED（保留方案）：list({lifecycle:'disabled'}) 应返回禁用项，当前为 []；contextFromToolCall 在没有 projectRoot 时应抛错或发出 warn。收窄方案：contract-surface 与签名快照按新清单更新，tool-system.test.ts:874-925 中针对被删方法的用例同步删除；tool-schema-projection.test.ts:289-436 的 lazy 用例按决定删除或改写。
- 风险：中。签名清单减少运行时绑定，宿主 AgentModule.ts 使用的 new UnifiedToolCatalog() 和 register() 必须保留，否则需要宿主同步修改。
- 对外影响：public-api
- 需要决定：UnifiedToolCatalog 收窄为纯 manifest 存储，还是保留完整表面并把 lazy 改为运行作用域？duplicateCache 的风险声明来源怎么定（①）？list 的 disabled 过滤是修正还是收窄类型？

### 10. L3-P10 路由契约与 service-contract 接缝收窄或补实现

- 文件：`src/tools/kernel/request.ts`、`src/tools/kernel/context.ts`、`src/tools/kernel/routing.ts`、`src/tools/kernel/decision.ts`、`src/tools/runtime/router.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`、`src/tools/index.ts`、`config/agent-public-api-signatures.json`、`test/contract-surface.test.ts`
- 改法：依赖 P09（handler.ts 透传 serviceContracts）。如果收窄：explain/executeChildCall 改为可选，routing 守卫只检查 execute（或连同 routing.ts 一起删除）；删除 ToolExecutionAdapter、ToolExecutionPreviewRequest、governance、ToolServiceContracts 及 serviceContracts、allow/deny 辅助函数，并更新签名清单。如果保留：router.ts 和 ToolRouterAdapter 改用 allow/deny 辅助函数构造裁决（行为等价），给 routing helper 补 null/形状不符/合法三种输入的测试，resolve 返回可区分的原因。
- 测试（RED 与需要调整的现有测试）：保留方案的 RED：resolveToolRouterFromContext 对“未配置”和“形状不符”应给出可区分的结果，当前两者都是 null；router.explain 的拒绝裁决经 denyToolDecision 构造（可以用 spy 或快照断言结构不变）。收窄方案：contract-surface.test.ts 中 allow/deny 的用例删除，签名快照更新。
- 风险：低到中。删除运行时绑定（allow/deny/routing helper）属于 public-api 变更，宿主未使用；只改类型不影响运行时。
- 对外影响：public-api
- 需要决定：路由与 service-contract 接缝是随②删除，还是保留并补齐实现方和测试？

### 11. L3-P11 WorkflowRegistry 删除或补执行入口

- 文件：`src/tools/workflow/WorkflowRegistry.ts`、`src/tools/index.ts`、`config/agent-public-api-signatures.json`
- 改法：如果删除：先由宿主窗口删除 ../Alembic/lib/injection/modules/AgentModule.ts:8/83 的 import 和单例注册（cross-repo，需要用户授权），再在 Agent 侧删除文件、再导出和签名条目。如果保留：补经 ToolRouterContract 执行的入口（带取消、超时和诊断事件），list/get 返回副本，register 校验 handler，并补单元测试。
- 测试（RED 与需要调整的现有测试）：保留方案的 RED：register 一个 handler 不是函数的定义时应抛 Error，当前接受；list() 返回值被修改后不应影响 get()，当前会影响。删除方案：签名快照更新，宿主构建通过。
- 风险：删除时如果宿主没有先行修改，宿主构建会失败；保留时需要设计新的执行能力（scope 扩张，需要原始需求授权）。
- 对外影响：cross-repo
- 需要决定：WorkflowRegistry 删除（需要授权宿主窗口同步修改），还是保留并补执行入口（需要明确需求来源）？

### 12. L3-P12 统一 token 估算口径与输出截断

- 文件：`src/tools/kernel/registry.ts`、`src/tools/runtime/router.ts`、`test/tool-runtime-contract.test.ts`
- 改法：kernel 的 estimateTokens 委托 #shared/tokenUtils.estimateTokens（导出名和种类不变）。router.enforceOutputLimit 按 shared 口径计算头尾预算，用 Array.from 按字符切分（避免切断代理对），截断说明本身也计入预算。
- 测试（RED 与需要调整的现有测试）：RED：(1) 12000 个汉字的输出在 maxOutputTokens=3000 时应被截断，当前完整通过；(2) 截断边界不切断代理对（emoji 结尾的文本）。需要调整依赖 code.search 截断位置和 tokensEstimate 的现有测试。
- 风险：低到中。中文输出会截得更短，宿主经 /agent/tool 拿到的文本长度会变化。
- 对外影响：visible
- 需要决定：是否统一为 shared 口径（中文为主的工具输出在同样的上限下会变短）？

### 13. L3-P13 ToolResultMeta.compression 删除或填写

- 文件：`src/tools/kernel/registry.ts`、`src/tools/runtime/handlers/terminal.ts`、`src/tools/runtime/adapter/ToolRouterAdapter.ts`
- 改法：删除：从类型中移除，随②处理。填写：terminal 的 compressOutput 写入 {parser, ratio}，ToolRouterAdapter.diagnosticsFromResult 提升为诊断信息或 warning。
- 测试（RED 与需要调整的现有测试）：填写方案的 RED：terminal 输出触发压缩时，信封诊断中应出现压缩信息，当前没有。删除方案：只需 tsc 通过。
- 风险：低。
- 对外影响：public-api
- 需要决定：compression 字段是删除，还是由 terminal 填写并提升为诊断？

## 不确定发现（缺证据）

- U09-F2 被驳回后，核实者提出了一个低严重度的候选问题（未核实）：ok:true 但 status 为 timeout/aborted 的部分结果（例如 code.search 在取消时已有匹配），runtimeBridge 只在 !ok 时记录 blocked，DiagnosticsCollector 不会记录取消或超时原因，信封上的 diagnostics.degraded/fallbackUsed/warnings 也不会提升到循环级诊断。还缺少的证据：一个探针，执行可以被取消的 code.search，确认运行诊断中确实没有取消或超时痕迹；以及上一轮台账中是否有意不提升的记录。
- 宿主 ../Alembic/lib/http/utils/dashboard-operation.ts:64-79 构造的 ToolExecutionRequest 缺少 callId/toolId/source，projectRoot 为 ''，并通过强转绕过类型检查（U09 crossFileNotes）。还缺少的证据：宿主的 dashboard handler 是否读取 context.projectRoot 或 callId（需要在宿主仓核实），这属于 cross-repo，需要宿主窗口处理。
- RuntimeCapabilityCatalog.getManifest 恒返回 null（RuntimeCapabilityCatalog.ts:121-123），而宿主 ../Alembic/lib/http/routes/ai.ts:197 的 ensureDirectToolAllowed 依赖 capabilityCatalog.getManifest 做直连工具治理判断（U08 crossFileNotes）。还缺少的证据：ensureDirectToolAllowed 在 manifest 为 null 时是放行还是拒绝，以及是否有其他门禁兜底；需要在 runtime/adapter 单元和宿主中核实。
- result.ts 投影把 NaN/Infinity 变成字符串占位，而不是 JSON 的 null（U10 testCoverage 缺口）。还缺少的证据：是否有消费方依赖数值字段的类型（例如 Dashboard 对 score 字段做数值比较），以及这是否是上一轮台账中有意的显示降级。
- schemaQuery 的旧路径 narrowSchemas 只收窄 action enum，不收窄内置 schema 的 description 和 params 分支，模型看到的描述会比 enum 宽（U08 crossFileNotes）。旧路径在唯一生产宿主下不可达，还缺少一个触发旧路径的宿主场景；去留取决于③。
- toolSelection.intersectToolActions 左侧按 enumerable 读、右侧按 own 读；在 router.#selection 中，capability 的隐藏键在没有 stage 时被准入、有 stage 时被丢弃（U10 crossFileNotes）。现有 capability 都是普通对象，不会触发；还缺少的证据：宿主是否会注入自定义 capability。

## 待决问题

1. 【待决②/公开面】UnifiedToolCatalog 是收窄为纯 manifest 存储（删除 handler/router/InternalToolHandlerStore/lazy 方法、contextFromToolCall 和 InternalToolHandler*），还是保留并把 lazy 改为运行作用域？上一轮台账中“first-round/full/lightweight/mixed behavior must remain”这条保留理由是否仍然有效？（L3-C04、L3-C08、L3-P09）
2. 【待决②/公开面】路由与 service-contract 接缝（explain/executeChildCall 的必需性、ToolExecutionAdapter、governance、六组 ToolServiceContracts、routing helper、allow/deny 辅助函数）以及 ToolResultMeta.compression，是否随公开面收窄一起删除？（L3-C09、L3-C14）
3. 【待决②+cross-repo】WorkflowRegistry 是删除（需要授权 Alembic 宿主窗口同步删除 AgentModule.ts 的单例），还是保留并补执行入口？（L3-C10）
4. 【待决①】ToolRuntimeCallContext.cache 端口和 duplicateCache 的“只读工具”判定来源（目前依赖 toolRegistry.getManifest，恒为 null），是否随重复调用缓存的去留一起决定？（L3-C05、L3-C08）
5. 【宿主可见】adapter 规范化是否取消 4096 节点预算，让 /api/v1/ai/agent/tool 返回完整的大结构化结果？截断时 status 保持 success 还是降为 partial（HTTP 206）？大结果是否需要由 handler 设上限？（L3-C01）
6. 【宿主可见/契约语义】D23 是否约束结构化结果中的秘密字段？success/errorCode/message 是否改为只在根路径匹配？宿主 HTTP 出口是否也执行 D23（cross-repo）？（L3-C02）
7. 【宿主可见】是否把工具层的 token 估算统一为 shared 口径（中文输出会截得更短）？（L3-C12）
8. 【宿主可见】运行诊断是否接线 recordToolCallEnvelope，新增逐调用的 toolCalls 字段？（L3-C05）
9. 【cross-repo】宿主 dashboard 操作是否落实 manifest 声明的 timeoutMs/abortMode/approvalPolicy？这需要授权 Alembic 宿主窗口处理。（L3-C13）
10. 【总控协调】L3-P03（durationMs 与回执回退）和 L3-P04（AgentRuntime lazy）改动的是 tools/runtime 和 agent/runtime 单元的文件，需要与这些层的修复包协调提交顺序，避免与另一窗口的并发提交冲突。
