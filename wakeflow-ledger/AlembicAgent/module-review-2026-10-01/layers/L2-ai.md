# L2-ai 层逐文件审阅汇总（2026-10-01）

> 只读审阅产物。结论以当前工作区代码（HEAD d08f8f6）为准；发现经三视角投票/对抗核实，refuted 的不进入问题清单。

## 概览

L2-ai 共 43 个文件（U02–U07），分层方向正确：只依赖 ai 内部、#shared 与 @alembic/core 子路径，无反向依赖。唯一生产链路为宿主 AiModule/createProvider → AiProviderManager/AiProvider → LLMGateway（ParameterGuard + ReliabilityController）→ 各 Transport → 固定版本 @ai-sdk；宿主不直接使用 Gateway、Transport、Registry、Guard。核心状态机（Manager 热切换、可靠性熔断/半开/世代、续接捕获回放）测试扎实，没有 critical/high 级缺陷。共 60 条发现：56 条 confirmed，4 条 refuted（U02-F04 embed 返回 [] 为有文档的兼容契约；U03-F1 生产 schema 顶层只有 action/params，强转不可达；U03-F3 'provider:model' 前缀严格解析是测试锁定的契约；U06-F4 受影响的 Claude 模型已过退役日期），无 uncertain。confirmed 发现按根因合并为 40 条问题，其中 medium 10 条，集中在五处：(1) 原生续接投影哈希与 Agent 自身历史压缩/截断冲突，DeepSeek/Gemini 推理回放在长扫描中持续丢失并刷屏告警；(2) probe 无独立期限与重试预算，宿主“测试连接”可挂起约二十分钟；(3) 代理忽略 NO_PROXY，本机 Ollama 被强制经企业代理；(4) Gemini 思考耗尽输出预算时用量整体置空，漏记计费；(5) 静默降级缺诊断：ParameterGuard/动态模型定义静默钳制 maxTokens、DeepSeek 文本兼容桥静默丢弃声明、ReliabilityController 不校验 maxRetries/circuitThreshold、未知 provider 抛无 code 错误、GPT-5 注册表声明与 SDK 行为相反导致每次调用 warn。其余 30 条为 low，大部分是公开面遗留（依赖待决事项②③）、注释漂移、重复判定和测试缺口。修复组织为 23 个可独立提交的包，按“注册表数据 → 配置 → 错误/可靠性 → schema → transport → 兼容桥 → guard → gateway → 续接跨层契约 → provider 门面 → 公开面收窄 → 跨仓”排序；其中 11 个包不涉及公开面或宿主可见行为，可直接实施，12 个包需要用户决定。

| 指标 | 数值 |
|---|---|
| 文件数 | 43（U02 4、U03 6、U04 10、U05 8、U06 6、U07 9） |
| 发现 | 60（confirmed 56、refuted 4、uncertain 0） |
| 合并后问题 | 40（medium 10、low 30） |
| 修复包 | 23（可直接实施 11、需用户决定 12） |

被驳回（不进入问题清单）：U02-F04（embed 失败返回 [] 是有文档的兼容契约）、U03-F1（生产工具 schema 顶层只有 action/params，强转不可达）、U03-F3（'provider:model' 前缀严格解析是测试锁定契约）、U06-F4（受影响的 Claude 模型已过退役日期）。

## 1. 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| AI 配置与 provider 身份解析 | `src/ai/configuration.ts`<br>`src/ai/registry/ProviderConfig.ts` | provider 别名归一、默认模型、凭据环境变量名、连接（apiKey/baseUrl/embedModel/apiStyle/reasoningEffort）解析、门面默认值、自动发现、fallback 候选、embedding 选项与 UI 投影；ProviderConfig 是 5 个 provider 的静态描述（显示名、默认模型、凭据/endpoint 变量名、默认 baseUrl）。不创建 Provider，不发请求。 | 内部：canonicalProvider、defaultModel、providerKeyEnv、normalizeOllamaBaseUrl、resolveConnection、resolveProviderSettings、configuredProvider、detectProvider、availableFallbacks、embedProviderOptions、aiConfigInfo；公开：PROVIDER_CONFIGS、getProviderConfig（经 @alembic/agent/ai）。 | AiFactory（构造/发现/fallback/投影）、LLMGateway（构造时为每个 provider 解析连接、#resolveModel 解析前缀）、LLMTransport（构造时解析连接）、全部 Provider 薄壳（resolveProviderSettings）；宿主 bin/cli.ts 经 getAiConfigInfo 读取投影。 | registry/ModelRegistry、registry/ProviderConfig、shared/concurrency、@alembic/core/logging。 | minor-issues |
| Provider 门面、工厂与具体 Provider 薄壳 | `src/ai/AiProvider.ts`<br>`src/ai/AiFactory.ts`<br>`src/ai/providers/ClaudeProvider.ts`<br>`src/ai/providers/DeepSeekProvider.ts`<br>`src/ai/providers/GoogleGeminiProvider.ts`<br>`src/ai/providers/OllamaProvider.ts`<br>`src/ai/providers/OpenAiProvider.ts`<br>`src/ai/index.ts` | 公开 Provider 基类定义 chat/chatWithTools/chatWithStructuredOutput/embed/probe 调用形状，懒建 per-provider LLMGateway 并桥接用量；工厂按身份构造 Provider、自动发现、可选 fallback；5 个薄壳只固定身份、配置与默认值并委托 _gateway* helper；index.ts 是 @alembic/agent/ai 门面。 | 公开：AiProvider 及 5 个子类、createProvider、autoDetectProvider、getProviderWithFallback、getAvailableFallbacks、isGeoOrProviderError、createEmbedProvider（已弃用）、getAiConfigInfo、createMissingApiKeyError（经 AiProvider 再导出）。 | 宿主 AiModule（autoDetectProvider）、lib/http/routes/ai.ts（createProvider + probe）、bin/cli.ts（getAiConfigInfo）、candidates.ts 与 GenerateRefine.ts（chatWithStructuredOutput）；Agent 层 AgentRuntime（chatWithTools）、ContextWindow 压缩。 | configuration、gateway/LLMGateway、shared/structuredOutput、shared/schemaValidation、shared/concurrency、contracts、errors、@alembic/core/logging、@alembic/core/shared（仅 _detectLanguageProfile）。 | needs-fix |
| Provider 路由生命周期与用量计量 | `src/ai/AiProviderManager.ts`<br>`src/ai/management/ProviderUsageTracker.ts`<br>`src/ai/management/contracts.ts` | 宿主可注入的生成模型路由：同步热切换（prepare→wire→sync→invalidate→notify）、失败补偿、异步 hook 违约保护、切换监听；ProviderUsageTracker 为 _onTokenUsage 安装计量包装并写入 TokenRecorder；contracts 定义 ManagedAiProvider/TokenRecorder/ProviderInfo/SwitchResult 最小端口。 | 公开：AiProviderManager（provider/embedProvider/isMock/isReady/info/switchProvider/setEmbedProvider/setTokenRecorder/onSwitch/_bindDiSync/_bindDependentClearer）及合同类型。 | 宿主 AiModule.ts、ServiceContainer.ts（reloadAiProvider→switchProvider）、AiRuntimeStatus.ts（读 isMock）；Agent 层 AgentTaskHandlers（读 isMock）。 | management/contracts、ai/contracts、#shared/observers、@alembic/core/logging。 | healthy |
| AI 底层合同与错误叶子 | `src/ai/contracts.ts`<br>`src/ai/errors.ts` | 统一消息、工具 schema、调用选项/结果、TokenUsage、LlmContinuation 续接回执等 DTO；模型输出不可执行错误（LlmResponseError）、缺 key 错误、HTTP 失败安全投影与取消错误归一化。无运行时依赖。 | 类型 DTO（经 AiProvider 的 export type * 进入公开 d.ts）；LlmResponseError、createMissingApiKeyError、createLlmHttpError、createLlmAbortError、throwIfLlmCancelled。 | 整个 ai 层（Gateway、reliability、Transport、sdkErrors、sdkProtocol）；agent 层以 type 方式引用；宿主 ModuleService 按 code=API_KEY_MISSING 识别。 | 无（叶子）。 | minor-issues |
| 模型注册表与模型特化 | `src/ai/registry/ModelDefs.ts`<br>`src/ai/registry/ModelRegistry.ts`<br>`src/ai/registry/ModelQuirks.ts`<br>`src/ai/registry/models/claude.ts`<br>`src/ai/registry/models/deepseek.ts`<br>`src/ai/registry/models/google.ts`<br>`src/ai/registry/models/ollama.ts`<br>`src/ai/registry/models/openai.ts` | 35 条静态模型声明（容量、能力、推理模式、参数约束、废弃标记）汇总为进程级注册表，供 Gateway 解析 modelRef、ParameterGuard 过滤钳制、ContextWindow 估算预算；ModelQuirks 把模型行为特化投影为布尔旗标供 agent runtime 读取，并持有文本兼容桥 call-id 前缀常量。 | 公开：ModelDef 等类型、ModelRegistry、getModelRegistry；内部：resolveModelQuirks、isTextCompatToolCallId、TEXT_COMPAT_CALL_ID_PREFIX、TEXT_COMPAT_CALL_SOURCE、NATIVE_TOOL_CALL_SOURCE。 | LLMGateway#resolveModel、ParameterGuard、ContextWindow.resolveTokenBudget、ProviderToolChoicePolicy、llmInput、PcvNodeEvidenceRecorder、AnalyzeGroundingGuard、AgentRuntime；宿主 routes/ai.ts 经 getModelRegistry/PROVIDER_CONFIGS 列模型。 | 仅 ModelDefs 类型（无 shared/agent 反向依赖）。 | needs-fix |
| 参数守卫 | `src/ai/guard/ParameterGuard.ts` | Gateway 调用 Transport 之前，按 ModelDef.parameterConstraints 过滤不支持的参数、把数值参数钳到模型允许范围、拒绝非有限数值与非法 maxTokens。 | 公开：ParameterGuard.guard(model, rawParams) → GuardedParams（含 filtered 审计）、GuardedParams、FilteredParam 类型。 | LLMGateway.chatWithTools（唯一生产调用方）；宿主无直接使用。 | registry/ModelDefs（类型）。 | needs-fix |
| LLM 网关 | `src/ai/gateway/LLMGateway.ts`<br>`src/ai/gateway/index.ts` | 解析 modelRef→ModelDef，经 ParameterGuard 得到安全参数，按 provider 惰性创建 Transport 与 ReliabilityController，调用后上报用量并把 TransportResponse 白名单投影为 ChatWithToolsResult；另提供 chat/chatStructured/embed（分批+跨批维度校验）/probe/resolveWithFallback 与进程级单例。 | 公开：LLMGateway（chatWithTools/chat/chatStructured/embed/probe/resolveWithFallback/getModelDef）、getLLMGateway、resetLLMGateway、GatewayRequest/GatewayChatRequest/GatewayConfig。 | AiProvider._getGateway（唯一生产构造点）；宿主不直接使用。 | configuration、registry、guard/ParameterGuard、shared/reliability、shared/concurrency、shared/schemaValidation、shared/structuredOutput、transport/*、errors。 | minor-issues |
| 可靠性控制与错误分类 | `src/ai/shared/reliability.ts`<br>`src/ai/shared/errorClassify.ts`<br>`src/ai/shared/concurrency.ts` | 每个 provider 一个有状态控制器：重试与指数退避、熔断（含世代隔离与半开探活）、并发槽位、429 冷却；errorClassify 是厂商无关的错误分类纯函数；concurrency 解析并发上限及其来源。 | 内部：ReliabilityController.run/acquireSlot/releaseSlot 等、classifyLlmError、resolveConcurrency（均未进入公开面）。 | LLMGateway（#getController、#runWithReliability）、AiFactory.isGeoOrProviderError、configuration.resolveProviderSettings、AiProvider 构造器。 | errors、#shared/observers、@alembic/core/logging、ai/contracts 类型。 | needs-fix |
| 结构化输出与 schema 校验 | `src/ai/shared/schemaValidation.ts`<br>`src/ai/shared/structuredOutput.ts` | 按调用把 JSON Schema 编译成 Ajv 严格校验器并对模型输出做“只接受完整 JSON”的校验；structuredOutput 是 src/shared/structuredOutput 的 AI 侧再导出（宽松 extractJSON）。 | 内部：prepareStructuredValidation、parseSchemaOutput、extractJSON、repairTruncatedArray、StructuredLogFn。 | LLMGateway.chatStructured、AiProvider.chatWithStructuredOutput（基类）、LLMTransport.chatStructured、sdkProtocol.sdkResponse（工具参数校验）。 | ajv、ajv-formats、#shared/observers、src/shared/structuredOutput。 | minor-issues |
| Transport 基础设施（期限、取消、代理、错误投影） | `src/ai/transport/LLMTransport.ts`<br>`src/ai/transport/sdkErrors.ts`<br>`src/ai/transport/index.ts` | 抽象基类拥有连接解析、单次请求期限/取消（runRequest）、代理感知 fetch 与 undici ProxyAgent 借用/退役、兼容 POST 与 HTTP 错误投影、缺 key 错误；sdkErrors 把 AI SDK 错误转换为本仓错误合同；index 为公开桶。 | 公开：LLMTransport、TransportRequest/TransportResponse/TransportConfig/TransportFunctionCall；内部：normalizeSdkError、__testingProxyDispatcherCache。 | LLMGateway#createTransport 与四个具体 Transport；宿主不直接使用。 | configuration、errors、shared/schemaValidation、undici、@ai-sdk/provider、@alembic/core/logging。 | needs-fix |
| SDK 协议投影与原生续接 | `src/ai/transport/sdkProtocol.ts`<br>`src/ai/transport/sdkContinuation.ts`<br>`src/ai/transport/sdkContext.ts` | 统一请求/消息到 SDK V4 调用选项与 prompt 的投影；SDK 结果到 TransportResponse 的投影（工具调用严格校验、续接捕获）；原始用量归一化；原生续接（推理/签名）的捕获、身份与投影哈希绑定、回放校验。 | 内部：sdkCallOptions、sdkResponse、toSdkPrompt、toTokenUsage、isRecord、captureSdkContinuation、replaySdkContinuation、sdkConnection、sdkProjectionHash、SdkCallContext。 | 四个具体 Transport。 | contracts、errors（LlmResponseError）、shared/schemaValidation、#shared/serialization、@ai-sdk/provider 类型、@alembic/core/logging。 | needs-fix |
| 厂商 Transport 适配 | `src/ai/transport/OpenAiTransport.ts`<br>`src/ai/transport/GoogleTransport.ts`<br>`src/ai/transport/ClaudeTransport.ts`<br>`src/ai/transport/DeepSeekTransport.ts` | 把统一 TransportRequest 交给固定版本 @ai-sdk/* 的 doGenerate/doEmbed：OpenAI Chat/Responses 与 Ollama 兼容、Gemini（含 100 条分批 embedding）、Anthropic Messages（固定原生 outputFormat）、DeepSeek（V4 thinking 策略、转录归一化、文本工具兼容、兼容 embedding POST）。 | 公开：OpenAiTransport、GoogleTransport、ClaudeTransport、DeepSeekTransport（chatWithTools/chat/embed/maxEmbeddingBatchSize）。 | LLMGateway#createTransport；宿主不直接使用。 | LLMTransport、sdkContext、sdkErrors、sdkProtocol、deepseekToolCallCompat、toolTranscript、@ai-sdk/*。 | minor-issues |
| DeepSeek 文本工具兼容与转录归一化 | `src/ai/deepseekToolCallCompat.ts`<br>`src/ai/toolTranscript.ts` | 把 DeepSeek V4 的 <function_calls> 文本声明转译为 FunctionCallResult；把不完整/孤立的 Chat Completions 工具轮次转写为纯文本，保证切片后请求合法。只被 DeepSeekTransport 使用。 | 内部：parseDeepSeekTextToolCalls、normalizeToolTranscriptForChatCompletions、ToolTranscriptNormalizationResult。 | DeepSeekTransport；AgentRuntime 经 ModelQuirks.isTextCompatToolCallId 依赖本文件生成的 id 前缀。 | ai/contracts（类型）。 | minor-issues |

### 模块备注

- **AI 配置与 provider 身份解析**（minor-issues）：'auto' 在发现/投影中合法、在 configuredProvider/embedProviderOptions 中抛错（U02-F06）；未知 provider 抛无 code 错误且无诊断（U02-F07）；凭据存在性在发现路径 trim、在请求路径不 trim（U02-F03）；aiConfigInfo 只是声明投影，没有就绪语义，宿主 health 恒报已配置（U02-F02）。凭据存在性判定分散在 configuration 三处、LLMTransport 与宿主路由共四处。timeout 300000 默认值同时在 AiProvider 构造器与 resolveProviderSettings 定义。
- **Provider 门面、工厂与具体 Provider 薄壳**（needs-fix）：probe 继承 300s 超时与 3 次重试（U02-F01，medium）；基类 chatWithTools 默认降级与 gateway helper 语义不一致，supportsNativeToolCalling 无读取方但注释声称被 AgentRuntime 使用（U02-F05/F10、U04-F7）；_log 在无 logger 时静默丢弃，ClaudeProvider.embed 返回 [] 无诊断（U02-F11、U04-F10）；summarize 返回伪造空摘要、_detectLanguageProfile 约 160 行提示模板无消费者且放错层（U02-F08/F09）；Provider 级 fallback 链与 Gateway.resolveWithFallback 重复（U02-F13）；头注释仍描述 SDK 化之前的手写协议（U04-F8）；不可达的兼容导出（U04-F9）。5 个薄壳构造器逐字重复 5 次。
- **Provider 路由生命周期与用量计量**（healthy）：状态机与计量经上一轮审阅与测试较扎实，ProviderUsageTracker 未发现缺陷。仅有公开遗留：ManagedAiProvider 的 apiKey/_fallbackFrom 无读取方，embedding 兼容槽宿主不再使用且 setEmbedProvider 不同步 DI（U02-F12、U04-F12），isMock 仍被宿主读取，去留属于待决事项③。
- **AI 底层合同与错误叶子**（minor-issues）：ApiResponse（Record<string, any>）、FileContentEntry、LanguageProfile 无有效消费者却进入公开 d.ts（U03-F7）；createLlmAbortError 对 DOMException 原样返回，code 为数字 20 而非声明的 'ABORT_ERR'（U03-F8）。
- **模型注册表与模型特化**（needs-fix）：“声明数据是单一事实源”的承诺未兑现：GPT-5 家族声明 temperature 可用而 SDK 强制剥离，默认 OpenAI 模型每次调用 warn（U05-F1，medium）；未注册模型动态兜底静默且钳到 8192 输出（U05-F2，medium）；deprecated/capabilities 声明在请求路由中无人消费（U04-F2/U05-F8）；V4 判定在 ModelQuirks/DeepSeekTransport/注册表三处维护（U05-F3）；兼容桥前缀常量手抄（U05-F4）；usesTextToolCallCompat 无消费者（U05-F5）；provider 不归一化导致 ContextWindow 在 auto 部署下绕过注册表（U05-F6）；一半查询 API 无消费者（U05-F7）；无数据不变量测试（U05-F9）。
- **参数守卫**（needs-fix）：钳制 maxTokens/temperature/topP/topK 不留任何诊断，结构化输出被静默截短（U04-F1，medium）；toolChoice 的 disabledWhen 按静态推理模式判断且无模型声明、topP/topK 分支在生产路径不可达（U04-F3/F4）；toolChoice/reasoningEffort 以 as string 透传未校验（U04-F5）；头注释声称已收敛 DeepSeek V4 规则，实际 DeepSeekTransport 仍另写一份（U04-F6）。
- **LLM 网关**（minor-issues）：probe/resolveWithFallback/getModelDef 与单例无生产调用方，单例重建会拆散熔断/并发状态（U03-F6）；构造时对全部 5 个 provider 预解析连接，产生无关配置告警（U03-F9）；直接构造时并发解析不带 provider（U06-F5）；deprecated/toolCalling 不诊断（U04-F2）；无前缀分支先 registry.get 必然未命中（死调用）；embed 不校验每批返回条数，依赖 Transport 自检。
- **可靠性控制与错误分类**（needs-fix）：maxRetries/circuitThreshold 不校验，非整数会吞掉真实错误、NaN 让请求不执行或熔断失效（U06-F1，medium，已探针复现）；终态分类与半开探活无结论释放没有诊断（U06-F2）；408 既不重试也不计熔断，与 AiFactory/SDK 判定不一致（U06-F7）；errorClassify 头注释仍写“逐字迁移”（U06-F8）；并发在 AiProvider/Gateway/控制器三处重复解析；文件名与 src/shared/concurrency.ts 同名。
- **结构化输出与 schema 校验**（minor-issues）：工具 schema 编译失败时日志写“model request skipped”且被归因为模型输出错误（U06-F3）；每次调用新建 Ajv 并编译，实测约 14ms 同步耗时（U06-F6）。结构化输出有三套入口（AiProvider/Gateway/Transport），容错策略不一致。
- **Transport 基础设施（期限、取消、代理、错误投影）**（needs-fix）：代理解析忽略 NO_PROXY 且无法按 provider 关闭（U07-F02，medium）；SDK 错误归一化不留诊断（U07-F03）；兼容 POST 对 2xx 非 JSON 正文抛原生 SyntaxError，被归为程序员错误且带出正文片段（U07-F04）；dispatcher 关闭失败无诊断（U07-F06）；Transport 级 chat/chatStructured 无生产调用方且语义分叉（U07-F07）。错误分类在 sdkErrors、post、runRequest 三处各自实现。
- **SDK 协议投影与原生续接**（needs-fix）：投影哈希绑定 Transport 捕获时的完整工具参数，而 Agent 运行时会压缩 knowledge submit 参数并截断超过 8 个的工具调用，导致推理/签名在后续每次请求被丢弃并重复告警，DeepSeek 退路也不回传 reasoningContent（U07-F01，medium，跨层）；Gemini 只有 thoughtsTokenCount 时用量整体为 null（U07-F05，medium）；哈希异常被空 catch 吞掉并误报为 projection_binding_changed（U07-F06）。
- **厂商 Transport 适配**（minor-issues）：DeepSeekTransport 用自有 V4_PATTERN 静默丢弃 toolChoice/temperature（U04-F6/U05-F3）；ClaudeTransport 的结构化输出请求体与错误归一化无测试（U06-F9）。四个 chatWithTools 结构几乎相同、8000 字符截断在三处重复，可上移基类模板方法（内部重构）。
- **DeepSeek 文本工具兼容与转录归一化**（minor-issues）：未知工具名、未闭合/嵌套声明被静默丢弃，带 XML 标记的文本作为最终答案流出且无诊断（U03-F2，medium）；兼容调用 id 每个响应从 1 重计（U03-F5）；转文本时保留 continuation，引发误导性 continuation_filtered 告警（U03-F4）；forceToolFree 死参数（U03-F10）。放在 src/ai 根目录而不是 transport/，与其它 SDK 投影文件分组不一致。

### 职责重叠、放错位置与接口不一致

- toolTranscript.ts 与 deepseekToolCallCompat.ts 只被 DeepSeekTransport 使用，建议下次结构调整迁入 src/ai/transport/（内部路径，不涉公开面），与 sdkProtocol/sdkContinuation/sdkContext 同组。
- AiProvider._detectLanguageProfile 约 160 行提示模板属于 Agent 提示词职责，放在 Provider 传输门面层是职责错位，并让 AiProvider 多了一个对 @alembic/core/shared 的依赖；删除或迁到 src/agent/prompts（依赖待决事项②）。
- DeepSeek V4 的身份与参数规则分散在注册表、ParameterGuard、DeepSeekTransport、ModelQuirks 四处；应以注册表为单一声明源，transport 侧剥离读取注册表并打诊断（L2-P02），“thinking+tools 禁 temperature”中期迁为请求级约束。
- 模型上下文窗口数据在注册表与 ContextWindow.MODEL_CONTEXT_WINDOWS 正则表重复；ContextWindow 应改用 findByApiModelId/规范化 provider 后删除正则表（agent/context 单元）。
- 结构化输出有三套入口（AiProvider.chatWithStructuredOutput 基类、LLMGateway.chatStructured、LLMTransport.chatStructured），生产只走 Gateway；Transport 版本无 schema 时用 JSON.parse，容错策略不一致，应收敛到 Gateway（依赖待决事项②）。
- fallback 与探活有两套实现（AiFactory.getProviderWithFallback + AiProvider.probe 对 LLMGateway.resolveWithFallback + LLMGateway.probe），判定语义不同；应保留唯一入口。
- 并发上限在 AiProvider、LLMGateway、ReliabilityController 三处重复解析，只有 configuration.resolveProviderSettings 带 provider；应只在 facade/Gateway 边界按 provider 解析一次，控制器接受已解析数字。
- 门面默认值重复：timeout 300000 同时在 AiProvider 构造器与 resolveProviderSettings 定义，maxRetries/circuitThreshold 默认值分散在基类、configuration 与控制器；基类应只消费已解析设置。
- 五个 Provider 薄壳的四个委托方法与构造器逐字重复 5 次，可在 AiProvider 提供受保护的 initFromSettings 与默认委托实现，子类只保留真实差异（Claude 不支持 embedding、Gemini 8192 默认、Ollama/OpenAI embedModel 字段）；改变原型方法归属，需用公开签名检查确认。
- 四个具体 Transport 的 chatWithTools 结构几乎相同、embedding 8000 字符截断在三处重复，可上移基类模板方法 runSdkGenerate 与截断助手（内部重构）。
- 错误分类在 sdkErrors.normalizeSdkError、LLMTransport.post/createLlmHttpError、LLMTransport.runRequest 三处各自实现；“暂时故障”定义应集中在 errorClassify，AiFactory.isGeoOrProviderError 复用而不是单列 408。
- agent↔ai 边界缺少“谁改写历史投影谁负责处理续接”的合同：ContextWindow 压缩与 AgentRuntime 截断改写投影却保留 continuation（L2-I01），ai 层 toolTranscript 也有同类问题（L2-I16）。
- 用量观察有双层实现：LLMGateway.#emitUsage 与 AiProvider._emitTokenUsage 都做零用量过滤与 observeSafely，Gateway 的 onUsage 又桥接到 _emitTokenUsage；可保留 Gateway 一层过滤、AiProvider 只转发。
- 凭据存在性判定分散在 configuration（trim 三处、不 trim 一处）、LLMTransport.requireApiKey 与宿主 routes/ai.ts 共四处；应集中到 configuration 的一个纯判定。
- ProviderConfig 接口放在 ModelDefs.ts 中，Provider 级配置与模型级定义混在同一文件，可接受但可拆分。
- src/ai/shared/concurrency.ts（resolveConcurrency）与 src/shared/concurrency.ts（createLimit）同名，test/shared-ai-utils.test.ts 的 'shared/concurrency input boundary' 实际测的是后者，容易误判覆盖面；建议重命名其一或在测试标题注明。
- 宿主 ../Alembic/lib/infrastructure/config/RuntimeConfigLoadReceipt.ts:7 另抄一份 DeepSeek 默认 endpoint，与 ProviderConfig.ts 重复（跨仓，依赖待决事项②③）。
- LLMGateway.embed 不校验每批返回条数，依赖各 Transport 自检；LLMTransport 基类 embed 默认返回 []，若出现第三方 Transport 或直接 Gateway 调用方，应在 Gateway 层补 vectors.length === batch.length 断言。

## 2. 问题清单（按根因合并，仅 confirmed）

| ID | 严重度 | 标题 | 发现 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| L2-I01 | medium | 原生续接投影哈希与 Agent 历史改写冲突：knowledge submit 与超过 8 个工具调用的轮次，推理/签名在后续每次请求被丢弃并重复告警 | U07-F01 | visible | 是 |
| L2-I02 | medium | AiProvider.probe 没有独立期限与重试预算，宿主“测试连接”可挂起约二十分钟，用量来源记为 chat | U02-F01 | visible | 是 |
| L2-I03 | medium | 代理解析忽略 NO_PROXY，且无法为单个 provider 关闭代理；本机 Ollama 等目标被强制经代理 | U07-F02 | visible | 是 |
| L2-I04 | medium | Gemini 思考耗尽输出预算时 usageMetadata 缺 candidatesTokenCount，整次用量被置 null，已计费 token 漏记 | U07-F05 | visible | 是 |
| L2-I05 | medium | ReliabilityController 不校验 maxRetries/circuitThreshold：非整数吞掉真实错误，NaN 让请求不执行或熔断失效 | U06-F1 | visible | 是 |
| L2-I06 | medium | 参数静默钳制与未注册模型静默兜底：maxTokens 被截到 4096/8192 时没有任何诊断 | U04-F1, U05-F2 | internal | 否 |
| L2-I07 | medium | GPT-5 家族注册表声明 temperature 可用，而固定版本 SDK 对推理模型强制剥离，OpenAI 默认模型每次调用打 warn 且守卫审计失真 | U05-F1 | internal | 否 |
| L2-I08 | medium | ModelDef.deprecated 与 capabilities 声明在请求路由中无人消费：已退役模型和不支持工具的模型照常发请求且无提示 | U04-F2, U05-F8 | internal | 否 |
| L2-I09 | medium | DeepSeek 文本兼容桥静默丢弃未知工具名、未闭合或被行内提及污染的声明块，带 XML 标记的文本作为最终答案流出且无诊断 | U03-F2 | internal | 否 |
| L2-I10 | medium | provider 身份解析边界不一致：'auto' 在发现/投影中合法却让 createProvider()/createEmbedProvider 抛错；未知 provider 抛无 code 错误且无诊断 | U02-F06, U02-F07 | visible | 是 |
| L2-I11 | low | 凭据存在性在发现路径 trim、在请求路径不 trim，纯空白 key 绕过 API_KEY_MISSING 变成上游 401 | U02-F03 | visible | 是 |
| L2-I12 | low | aiConfigInfo 只是声明投影，没有就绪语义，宿主 health 恒报 AI 已配置、status 的“未配置”分支不可达 | U02-F02 | cross-repo | 是 |
| L2-I13 | low | 错误归一化两条路径语义分叉且不留诊断：SDK 本地拒绝/响应校验失败无法定位；兼容 POST 对 2xx 非 JSON 正文抛原生 SyntaxError/TypeError | U07-F03, U07-F04 | internal | 否 |
| L2-I14 | low | 可靠性终态分类（不可重试、重试耗尽、不计熔断、半开探活无结论释放）没有诊断事件 | U06-F2 | internal | 否 |
| L2-I15 | low | 续接哈希异常被空 catch 吞掉并误报为 projection_binding_changed；代理 dispatcher 关闭失败无诊断 | U07-F06 | internal | 否 |
| L2-I16 | low | toolTranscript 把不完整工具轮次转文本时保留 continuation，后续每次请求产生误导性的 continuation_filtered 告警 | U03-F4 | internal | 否 |
| L2-I17 | low | toolTranscript 的 forceToolFree 选项无任何调用方与测试 | U03-F10 | none | 否 |
| L2-I18 | low | DeepSeek V4 身份与参数规则在注册表、ModelQuirks、DeepSeekTransport 三处各自维护且口径不同 | U04-F6, U05-F3 | internal | 否 |
| L2-I19 | low | 文本兼容桥 call-id 前缀手抄、usesTextToolCallCompat 旗标无消费者且语义与实际 transport 不符 | U05-F4, U05-F5 | internal | 否 |
| L2-I20 | low | 兼容调用 id 每个响应从 call_deepseek_compat_1 重新计数，跨轮次不唯一 | U03-F5 | visible | 是 |
| L2-I21 | low | ParameterGuard 不可达分支：toolChoice 的 disabledWhen 按模型静态推理模式判断且无模型声明；topP/topK 守卫在生产路径不可达 | U04-F3, U04-F4 | public-api | 是 |
| L2-I22 | low | ParameterGuard 对 toolChoice/reasoningEffort 不做运行时类型校验，以 as string 透传给 transport | U04-F5 | internal | 否 |
| L2-I23 | low | 工具 schema 自身编译失败时日志写“model request skipped”，错误被归因为模型输出 | U06-F3 | internal | 否 |
| L2-I24 | low | 每次调用新建 Ajv、加载 formats 并编译 schema，实测约 14ms 同步耗时，工具调用轮次中重复发生 | U06-F6 | none | 否 |
| L2-I25 | low | HTTP 408 既不重试也不计入熔断，与 AiFactory 把 408 视为暂时故障、SDK isRetryable 不一致 | U06-F7 | internal | 是 |
| L2-I26 | low | 注释漂移：Provider 头注释仍描述 SDK 化之前的手写协议（Gemini 前缀描述与实现相反）；errorClassify 头注释仍写“从 AiProvider._withRetry 逐字迁移” | U04-F8, U06-F8 | none | 否 |
| L2-I27 | low | normalizeOllamaBaseUrl 再导出与若干 default export 标称“兼容公开入口”，但任何包子路径都到不了 | U04-F9 | none | 否 |
| L2-I28 | low | Provider 层降级路径缺日志：基类 _log 在无 logger 时静默丢弃告警；ClaudeProvider.embed 以 [] 表示不支持但不打任何诊断 | U02-F11, U04-F10 | internal | 否 |
| L2-I29 | low | AiProvider 作为可扩展基类的工具调用契约失真：默认 chatWithTools 降级与 gateway helper 语义不一致且无日志；supportsNativeToolCalling 无读取方而注释称 AgentRuntime 依赖它 | U02-F05, U02-F10, U04-F7 | public-api | 是 |
| L2-I30 | low | Provider 门面遗留方法与死类型：summarize 失败返回伪造空摘要且无日志；_detectLanguageProfile 约 160 行提示模板无消费者且放错层；ApiResponse（Record<string, any>）/FileContentEntry/LanguageProfile 进入公开 d.ts | U02-F08, U02-F09, U03-F7 | public-api | 是 |
| L2-I31 | low | fallback/探活/单例入口重复且无生产调用方：Provider 级 fallback 链与 LLMGateway.resolveWithFallback 判定语义不同；Gateway probe/getModelDef/getLLMGateway/resetLLMGateway 单例重建会拆散熔断与并发状态 | U02-F13, U03-F6 | public-api | 是 |
| L2-I32 | low | 管理端口多余字段与 embedding 兼容槽：ManagedAiProvider 携带无人读取的 apiKey/_fallbackFrom；rawEmbedProvider/setEmbedProvider 宿主不再使用且不同步 DI | U02-F12, U04-F12 | public-api | 是 |
| L2-I33 | low | DeepSeekProvider 继承 supportsEmbedding()=true，与注册表 embedding:false 及“不宣称官方支持”的说明矛盾 | U04-F11 | public-api | 是 |
| L2-I34 | low | 注册表未成为模型元数据单一事实源：provider 参数不归一化、resolveOrCreate 以 as 强转造出非法 ProviderId；ContextWindow 在 auto 部署下绕过注册表，半数查询 API 无消费者且头注释声称已替代正则表 | U05-F6, U05-F7 | public-api | 是 |
| L2-I35 | low | 直接构造 LLMGateway 时并发解析不带 provider：Google 默认 4 而不是 2，且忽略 ALEMBIC_GEMINI_MAX_CONCURRENCY | U06-F5 | public-api | 是 |
| L2-I36 | low | Transport.chat/chatStructured 在仓内无生产调用方，且与 Gateway 同名方法语义分叉 | U07-F07 | public-api | 是 |
| L2-I37 | low | createLlmAbortError 原样返回 DOMException AbortError，code 为数字 20 而非声明的 'ABORT_ERR' | U03-F8 | internal | 否 |
| L2-I38 | low | LLMGateway 构造时对全部 5 个 provider 预解析连接，产生无关的配置告警 | U03-F9 | internal | 否 |
| L2-I39 | low | 注册表数据不变量与 ModelQuirks 生产形态 modelRef 均无测试 | U05-F9 | none | 否 |
| L2-I40 | low | ClaudeTransport 的结构化输出请求体与错误归一化路径没有测试 | U06-F9 | none | 否 |

### L2-I01 原生续接投影哈希与 Agent 历史改写冲突：knowledge submit 与超过 8 个工具调用的轮次，推理/签名在后续每次请求被丢弃并重复告警

- 严重度：medium；发现：U07-F01；对外影响：visible；需决定：是
- 涉及文件：`src/ai/transport/sdkProtocol.ts`, `src/ai/transport/sdkContinuation.ts`, `src/agent/context/ContextWindow.ts`, `src/agent/runtime/AgentRuntime.ts`
- 根因：ai 层的续接（sdkContinuation/sdkProtocol）假设历史 assistant 消息是捕获时投影的原样副本，projectionHash 由 Transport 捕获时的完整工具参数计算；agent 层 ContextWindow.appendAssistantWithToolCalls 却用 compactToolCallForProviderHistory 改写 knowledge submit 参数，AgentRuntime 截断超过 MAX_TOOL_CALLS_PER_ITER 的调用，同时原样保留 continuation。回放必判 projection_binding_changed；sdkProtocol.ts:187 只在无 continuation 时回传 DeepSeek reasoningContent，于是 DeepSeek 同轮推理被丢、Gemini 签名被丢，且该消息常驻历史，每次请求重复 warn；ContextWindow 仍按 JSON.stringify(continuation) 估算 token。agent↔ai 边界缺少“谁改写投影谁处理续接”的合同。
- 修复：采用方案 (a)，不改公开导出：ContextWindow 在实际改写参数，或 AgentRuntime 显式标记截断时，该条消息不保存 continuation（保留 reasoningContent），并打一次性诊断（原因 compacted_args/truncated_calls、provider/model、callId）；sdkProtocol.ts:187 改为“无 continuation，或回放被拒但 continuation 身份与当前 provider/model/connection 一致”时回传 reasoningContent，保持 native-provider-sdk.test.ts『binds DeepSeek reasoning replay to its producing connection』跨连接不回传的断言。
- 待决问题：是否接受方案 (a)：由 agent 层在压缩/截断时丢弃 continuation、ai 层在身份一致时回退回传 DeepSeek reasoningContent？宿主可见变化是 DeepSeek 在被压缩的轮次重新获得推理回传，Gemini 走无签名历史，告警噪音消失。

### L2-I02 AiProvider.probe 没有独立期限与重试预算，宿主“测试连接”可挂起约二十分钟，用量来源记为 chat

- 严重度：medium；发现：U02-F01；对外影响：visible；需决定：是
- 涉及文件：`src/ai/AiProvider.ts`, `src/ai/gateway/LLMGateway.ts`
- 根因：probe 只是 chat('ping', maxTokens 16)，继承 provider 的 timeout=300000 与 maxRetries=3；ETIMEDOUT 被归为可重试网络错误，黑洞代理下 /api/v1/ai/probe 约 4×300s 才返回，并占用并发槽；用量 usageSource='chat' 而 Gateway 已有 'probe' 通道。
- 修复：probe 内部用 AbortSignal.any 合成调用方 abortSignal 与 AbortSignal.timeout(PROBE_TIMEOUT_MS，建议 15–30s)；本次调用零重试（GatewayRequest 增加可选 retries 覆盖，或改走 Gateway 的 probe 通道并显式 usageSource:'probe'）；期限触发抛带 code 的 Error（如 PROBE_DEADLINE_EXCEEDED）并记录 [provider] probe_deadline_exceeded，与外部取消区分。签名不变。
- 待决问题：探测期限取多少（15s 还是 30s）？是否接受探测零重试、用量来源改记为 probe？GatewayRequest 新增可选 retries 字段属于公开类型扩展，是否允许，还是改为直接走 Gateway.probe？

### L2-I03 代理解析忽略 NO_PROXY，且无法为单个 provider 关闭代理；本机 Ollama 等目标被强制经代理

- 严重度：medium；发现：U07-F02；对外影响：visible；需决定：是
- 涉及文件：`src/ai/transport/LLMTransport.ts`, `test/transport-proxy.test.ts`
- 根因：resolveProxyUrl 只按 provider 专属变量 > ALEMBIC_AI_PROXY > HTTPS_PROXY/HTTP_PROXY/ALL_PROXY 取值，fetchWithProxy 只要 proxyUrl 非空就对任意目标注入 undici ProxyAgent；src 与宿主均无 NO_PROXY 处理。常见的 HTTPS_PROXY+NO_PROXY=localhost 配置下，Ollama 请求被发往企业代理，502 被归为服务端故障并重试、累加熔断。
- 修复：fetchWithProxy 解析出 proxyUrl 后按目标 host/port 匹配 NO_PROXY/no_proxy（*、域名后缀、host:port、IP 字面量，参照 undici EnvHttpProxyAgent 语义），命中时直连并 debug 记录 proxy_bypassed provider/host/reason=no_proxy；provider 专属变量支持显式直连值（如 ALEMBIC_<TAG>_PROXY_HTTPS=direct）。ProxyAgent 缓存与借用/退役逻辑不变。
- 待决问题：是否支持标准 NO_PROXY 语义（命中的请求改为直连）？provider 级直连值用什么字面量（direct 还是 none）？

### L2-I04 Gemini 思考耗尽输出预算时 usageMetadata 缺 candidatesTokenCount，整次用量被置 null，已计费 token 漏记

- 严重度：medium；发现：U07-F05；对外影响：visible；需决定：是
- 涉及文件：`src/ai/transport/sdkProtocol.ts`, `test/native-provider-sdk.test.ts`
- 根因：sdkProtocol.toTokenUsage 在 Google 协议下以 raw.candidatesTokenCount 作为可见输出，缺失即整体返回 null；MAX_TOKENS 且无内容的响应只有 promptTokenCount/thoughtsTokenCount/totalTokenCount，于是 Gateway 不触发 onUsage，预算与成本统计漏记，且该短路没有日志。
- 修复：只改 toTokenUsage 的 Google 分支：promptTokenCount 为数字、candidatesTokenCount 缺失而 thoughtsTokenCount 为数字时把可见输出视为 0，outputTokens 用 SDK outputTokens.total，并记录 [ai-sdk] usage_candidates_missing；其他协议保持“未上报即 null”，input 也缺失时仍为 null 但补日志。先用真实 Gemini 响应样本确认字段形态。
- 待决问题：能否提供（或授权采集）一份真实的 Gemini MAX_TOKENS 空内容响应样本，用于确认 usageMetadata 字段形态？接受此类调用开始产生用量回调吗？

### L2-I05 ReliabilityController 不校验 maxRetries/circuitThreshold：非整数吞掉真实错误，NaN 让请求不执行或熔断失效

- 严重度：medium；发现：U06-F1；对外影响：visible；需决定：是
- 涉及文件：`src/ai/shared/reliability.ts`, `src/ai/AiProvider.ts`, `test/reliability.test.ts`
- 根因：构造函数对 maxConcurrency 经 resolveConcurrency 严格校验，对 maxRetries/circuitThreshold 只做 ??；maxRetries=1.5 时真实 503 被替换为 '[reliability] unexpected retry exhaustion'，NaN 时 fn 一次不调用，circuitThreshold=NaN 熔断永不打开（探针已复现）。AiProvider 用 `|| 5`、Gateway 用 `?? 5`，两条路径对 0 语义不同。
- 修复：构造函数仿照 resolveConcurrency：maxRetries 必须是 >=0 的安全整数、circuitThreshold 必须是 >=1 的安全整数，非法时 warn（只含字段名与来源）并抛 code=LLM_INVALID_REQUEST；run() 的 retries/baseDelay 入参同样守卫；可选给指数退避加 60s 上限；AiProvider.ts:72 改为 `??` 交由控制器统一校验。
- 待决问题：是否接受非法 maxRetries/circuitThreshold 在构造时抛 LLM_INVALID_REQUEST（包括 AiProvider 传入 circuitThreshold=0 不再被静默改成 5）？

### L2-I06 参数静默钳制与未注册模型静默兜底：maxTokens 被截到 4096/8192 时没有任何诊断

- 严重度：medium；发现：U04-F1, U05-F2；对外影响：internal；需决定：否
- 涉及文件：`src/ai/guard/ParameterGuard.ts`, `src/ai/registry/ModelRegistry.ts`, `src/ai/gateway/LLMGateway.ts`, `test/ai-provider.test.ts`, `test/LLMGateway.test.ts`
- 根因：ParameterGuard 的截断分支（maxTokens/temperature/topP/topK）不写 filtered 也不打日志；生产 modelRef 恒为 provider:model，#resolveModel 前缀分支走 ModelRegistry.resolveOrCreate→createDynamicDef，同样不打日志也不标记“动态”，固定 maxOutputTokens=8192。宿主 chatWithStructuredOutput 默认请求 32768，长 JSON 因截断而解析失败，日志只看到解析失败，看不到根因。
- 修复：截断语义不变（前一轮台账已确认合法），只补诊断：LLMGateway.chatWithTools 比较原始 maxTokens 与 guarded.maxTokens，不同则 info 日志（model id、requested、effective、是否动态定义），其他参数截断 debug；ModelRegistry.resolveOrCreate 走 createDynamicDef 时按 id 去重 warn 一次（或在 Gateway 前缀分支未命中时打）。不要把截断写进 filtered（会改变 filtered 含义并破坏 ai-provider.test.ts:247-269）；如需结构化审计再考虑 GuardedParams 可选字段 adjusted。

### L2-I07 GPT-5 家族注册表声明 temperature 可用，而固定版本 SDK 对推理模型强制剥离，OpenAI 默认模型每次调用打 warn 且守卫审计失真

- 严重度：medium；发现：U05-F1；对外影响：internal；需决定：否
- 涉及文件：`src/ai/registry/models/openai.ts`, `src/ai/guard/ParameterGuard.ts`, `test/ai-provider.test.ts`
- 根因：models/openai.ts 对全部 GPT-5 系声明 temperature allowed 0..2；AiProvider 的 _gateway* 固定传 temperature 0.7/0.3 且从不传 reasoningEffort；ParameterGuard 判为合法，@ai-sdk/openai 再剥离并返回 warning，每次调用一条 warn，长扫描淹没真正的 SDK 警告；filtered 审计与实际请求不符。gpt-5/mini/nano 缺 reasoningEffort 规则。
- 修复：只改注册表数据：GPT-5 全家族 temperature（及 topP）改为 { allowed:false, reason:'OpenAI reasoning model: SDK strips temperature' }，由 ParameterGuard 在网关层过滤并 debug 记录；#guardTemperature 改为使用 rule.reason。wire 请求不变。不要现在给 temperature 加 effort=none 的 disabledWhen 语义（无生产调用方传 reasoningEffort）。补测试：GPT-5 家族 temperature 规则为不允许。

### L2-I08 ModelDef.deprecated 与 capabilities 声明在请求路由中无人消费：已退役模型和不支持工具的模型照常发请求且无提示

- 严重度：medium；发现：U04-F2, U05-F8；对外影响：internal；需决定：否
- 涉及文件：`src/ai/gateway/LLMGateway.ts`, `src/ai/registry/ModelDefs.ts`, `test/LLMGateway.test.ts`
- 根因：deprecated/capabilities.toolCalling 只被无消费者的列表方法读取；LLMGateway.chatWithTools/#resolveModel 只把 modelDef 交给 ParameterGuard（只看 parameterConstraints）。沿用 ALEMBIC_AI_MODEL=claude-sonnet-4-20250514/deepseek-chat 时注册表明知已过 retireDate 并有 migrateToId，却不发任何告警；deepseek-reasoner 声明 toolCalling=false 仍收到 tools。effortLevels、requiresContentPassback 也无读取方。
- 修复：只加诊断：#resolveModel 命中 deprecated 定义时按 retireDate 是否已过区分 warn 文案（含 id、retireDate、migrateToId），进程内按模型去重；请求带非空 tools 且 toolChoice!=='none' 而 capabilities.toolCalling===false 时 warn（含 tools 数量、选择路径=照常发送）。在 ModelDefs.ts 对 capabilities/deprecated/effortLevels/requiresContentPassback 标注“描述性元数据，不参与执行”。自动迁移、拒绝请求、剥离 tools 或删除字段另行决定。

### L2-I09 DeepSeek 文本兼容桥静默丢弃未知工具名、未闭合或被行内提及污染的声明块，带 XML 标记的文本作为最终答案流出且无诊断

- 严重度：medium；发现：U03-F2；对外影响：internal；需决定：否
- 涉及文件：`src/ai/deepseekToolCallCompat.ts`, `src/ai/transport/DeepSeekTransport.ts`, `test/llm-input-correctness.test.ts`
- 根因：parseDeepSeekTextToolCalls 对未知工具、未闭合/嵌套声明直接返回 []，DeepSeekTransport 只在转译出调用时 warn；AgentRuntime 把带 <function_calls> 的文本当最终回答，运维无法区分“模型没调工具”与“调了但被丢弃”。DeepSeek 生产可达（宿主 RuntimeConfigLoadReceipt 接入）。
- 修复：保持现有有意行为（未知名、未闭合、围栏、块外 invoke 不转译），只补诊断：解析器额外返回 diagnostics（droppedUnknownNames、unclosedBlock、nestedBlocksSkipped）或内部 onDiagnostic 回调；DeepSeekTransport 在 text 含 '<function_calls' 且转译为空或有丢弃时 warn（原因、丢弃名、finishReason，不记参数正文）。行内反引号提及不计入 depth 属于正确性修复，需先写 RED 用例（行内提及 + 合法块应得 1 个调用）。

### L2-I10 provider 身份解析边界不一致：'auto' 在发现/投影中合法却让 createProvider()/createEmbedProvider 抛错；未知 provider 抛无 code 错误且无诊断

- 严重度：medium；发现：U02-F06, U02-F07；对外影响：visible；需决定：是
- 涉及文件：`src/ai/configuration.ts`, `src/ai/AiFactory.ts`, `test/ai-configuration.test.ts`
- 根因：configuredProvider 对 'auto' 无分支，canonicalProvider 返回 undefined 即抛 Unknown AI provider；embedProviderOptions 对 'auto' 同样抛，而 detectProvider/scopedModel/aiConfigInfo 把 'auto' 视为未指定。未知身份（如拼写错误 openia）抛无 code 的 Error、Agent 侧无 [ai-config] 日志，宿主 AiModule 只记录 errorKind='Error'，生产启动时无法定位原因。
- 修复：不要在 configuredProvider 内全局委托 detectProvider（#resolveModel 解析 'provider:model' 前缀也用它）。在 createProvider 中：options.provider 缺省且 env 为 auto 时走 detectProvider，无 key 抛带 code 的未配置错误；embedProviderOptions 对 'auto' 返回 null 并 debug 记录 embed_provider_auto_ignored；configuredProvider 抛错前 warn '[ai-config] unknown_provider source=config|env'（可带截断值），错误附稳定 code（AI_PROVIDER_UNKNOWN 或复用 LLM_INVALID_REQUEST）并可设置 err.name。
- 待决问题：未知 provider 错误使用新 code AI_PROVIDER_UNKNOWN 还是复用 LLM_INVALID_REQUEST？是否接受 createProvider() 在 ALEMBIC_AI_PROVIDER=auto 时改为自动发现？宿主改为记录 code 属于跨仓后续，是否另行授权？

### L2-I11 凭据存在性在发现路径 trim、在请求路径不 trim，纯空白 key 绕过 API_KEY_MISSING 变成上游 401

- 严重度：low；发现：U02-F03；对外影响：visible；需决定：是
- 涉及文件：`src/ai/configuration.ts`, `test/ai-configuration.test.ts`
- 根因：detectProvider/availableFallbacks/aiConfigInfo 用 env[...]?.trim() 判断 key，resolveConnection 直接取原值，LLMTransport.requireApiKey 只判断 !apiKey。纯空白 key 在发现时被视为缺失，但显式 createProvider({provider:'openai'}) 得到 apiKey='   '，不触发宿主中立指引。Dashboard 已 trim，所以带尾随换行导致 invalid header 的场景被驳倒，真实影响仅限非 Dashboard 来源的纯空白/前导空白 key。
- 修复：resolveConnection 对环境变量来源的 key 统一 trim，trim 后为空视为缺失（落回 ollama 默认或 '' 使 requireApiKey 抛 API_KEY_MISSING）；显式 config.apiKey 同样 trim 但保留“空串=显式禁用”语义；发生 trim 时记录不含值的诊断 [ai-config] api_key_whitespace_trimmed provider=...。
- 待决问题：是否接受纯空白 key 统一报 API_KEY_MISSING、带首尾空白的 key 被 trim 后正常请求？

### L2-I12 aiConfigInfo 只是声明投影，没有就绪语义，宿主 health 恒报 AI 已配置、status 的“未配置”分支不可达

- 严重度：low；发现：U02-F02；对外影响：cross-repo；需决定：是
- 涉及文件：`src/ai/configuration.ts`, `../Alembic/bin/cli.ts`
- 根因：aiConfigInfo 的 provider 默认 'auto'，宿主 bin/cli.ts:1697/1788 以 provider && provider !== 'none' 判断，而 'none' 不是任何合法 provider，因此 health 的 ai 字段恒为 true。根因在宿主误用投影字段，Core 已有 isAiEnvReady、宿主已有 getAiRuntimeStatus。
- 修复：不改 Agent 公开面。Agent 侧只在 configuration.ts:283 补注释“声明投影，不代表就绪；就绪请用 Core isAiEnvReady / 宿主 AiRuntimeStatus”。宿主 bin/cli.ts 的 status/health 改用 Core isAiEnvReady（先 collectAiEnv(process.env)）或已初始化容器的 getAiRuntimeStatus，'auto' 显示为“自动发现”并附就绪结论。若仍希望 Agent 提供与 detectProvider 同源的纯判定，涉及待决事项②。
- 待决问题：是否授权在 ../Alembic 修改 bin/cli.ts 的 status/health 判定（改用 Core isAiEnvReady 或 AiRuntimeStatus）？还是希望 Agent 新增与 detectProvider 同源的 configured 字段（属于待决事项②公开面扩展）？

### L2-I13 错误归一化两条路径语义分叉且不留诊断：SDK 本地拒绝/响应校验失败无法定位；兼容 POST 对 2xx 非 JSON 正文抛原生 SyntaxError/TypeError

- 严重度：low；发现：U07-F03, U07-F04；对外影响：internal；需决定：否
- 涉及文件：`src/ai/transport/sdkErrors.ts`, `src/ai/transport/LLMTransport.ts`, `src/ai/transport/DeepSeekTransport.ts`, `test/native-provider-sdk.test.ts`, `test/transport-protocols.test.ts`
- 根因：sdkErrors.normalizeSdkError 的非 HTTP 分支只保留净化后的错误类名，不打任何日志，也不保留 argument/functionality/校验字段等安全元数据；LLMTransport.post 直接 (await res.json()) as Record，2xx HTML 抛 SyntaxError（消息含约 10 字符正文片段）、null 正文在 DeepSeekTransport.embed 抛 TypeError，code 均为 undefined，被当作程序员错误；同一故障走 SDK 路径是 LLM_INVALID_RESPONSE。
- 修复：sdkErrors 三条非 HTTP 分支各打一条结构化诊断，只记 provider、err.name、InvalidArgumentError.argument、UnsupportedFunctionalityError.functionality、TypeValidationError 的字段路径（不记 value）、2xx APICallError 的 statusCode；不要把原始 SDK 错误挂到 cause（reliability.ts:348 会打印 cause.message）。LLMTransport.post 对 res.json() try/catch，失败或非普通对象抛 code=LLM_INVALID_RESPONSE 的 Error（不拼接原始消息）并 warn（provider、status、content-type）；DeepSeekTransport.embed 在 data.data 不是数组时同样归为 LLM_INVALID_RESPONSE。

### L2-I14 可靠性终态分类（不可重试、重试耗尽、不计熔断、半开探活无结论释放）没有诊断事件

- 严重度：low；发现：U06-F2；对外影响：internal；需决定：否
- 涉及文件：`src/ai/shared/reliability.ts`, `test/reliability.test.ts`
- 根因：reliability.ts:357-369 终态分支只在模型输出错误时写日志；Claude 默认 maxRetries=0 时首个 503 直接终态且无日志；半开探活以 4xx 结束时既不计数也不写日志，排查熔断不闭合无线索。
- 修复：终态 throw 前统一写结构化日志：label、attempt/retries、status、code、retryable、counted、circuitState；不写 message 正文。重试耗尽与服务端错误用 warn，客户端错误用 info；HALF_OPEN 且未计数时注明 probe released without verdict。补单测断言日志。

### L2-I15 续接哈希异常被空 catch 吞掉并误报为 projection_binding_changed；代理 dispatcher 关闭失败无诊断

- 严重度：low；发现：U07-F06；对外影响：internal；需决定：否
- 涉及文件：`src/ai/transport/sdkContinuation.ts`, `src/ai/transport/LLMTransport.ts`, `test/native-provider-sdk.test.ts`
- 根因：sdkContinuation.validateBinding 的 catch 只有 void err，随后统一 reject('projection_binding_changed')，args 含 BigInt/循环引用时排障方向错误；LLMTransport.closeProxyDispatcher 的 onFailure 为 () => undefined。
- 修复：catch 改为 catch (err: unknown)，warn continuation_filtered reason=projection_hash_failed error=<name> 后返回 false；closeProxyDispatcher 的 onFailure 打 [LLMTransport] proxy_dispatcher_close_failed reason=<name>（不带代理 URL/凭据）。补 args 含 BigInt 的用例。

### L2-I16 toolTranscript 把不完整工具轮次转文本时保留 continuation，后续每次请求产生误导性的 continuation_filtered 告警

- 严重度：low；发现：U03-F4；对外影响：internal；需决定：否
- 涉及文件：`src/ai/toolTranscript.ts`, `test/llm-input-correctness.test.ts`
- 根因：cloneWithoutToolCalls 只删 tool_calls/toolCalls/reasoning_content，转写后的消息仍带原 continuation；sdkProtocol 对每条 assistant 消息都尝试回放，必判 tool_projection_changed 等原因并 warn，与 DeepSeekTransport 对转写的 warn 重复且错误归因。与 L2-I01 同属“改写投影者未处理续接”，但改写点在 ai 层内部。
- 修复：cloneWithoutToolCalls 同时 delete clone.continuation；补用例断言带 content-replay-v1 continuation 的不完整轮次转写后不含 continuation。

### L2-I17 toolTranscript 的 forceToolFree 选项无任何调用方与测试

- 严重度：low；发现：U03-F10；对外影响：none；需决定：否
- 涉及文件：`src/ai/toolTranscript.ts`
- 根因：唯一生产调用方 DeepSeekTransport.ts:45 与测试都不传 opts，全仓无其他出现；死分支的计数语义不准确。
- 修复：删除 opts 参数与 !opts.forceToolFree 条件（函数未公开导出）。

### L2-I18 DeepSeek V4 身份与参数规则在注册表、ModelQuirks、DeepSeekTransport 三处各自维护且口径不同

- 严重度：low；发现：U04-F6, U05-F3；对外影响：internal；需决定：否
- 涉及文件：`src/ai/registry/ModelQuirks.ts`, `src/ai/transport/DeepSeekTransport.ts`, `src/ai/guard/ParameterGuard.ts`, `test/ai-provider.test.ts`
- 根因：ParameterGuard 头注释称已收敛 V4 tool_choice 判断，但 DeepSeekTransport.ts:18 V4_PATTERN=/deepseek-(?:v4|flash|pro)/i 仍静默丢弃 toolChoice 与 temperature（注册表声明 temperature 允许），ModelQuirks.ts:40 V4_NAME_RE 第二分支冗余；未登记名 deepseek-pro-xxx 在 quirks 判非 V4、在 transport 判 V4，PCV 证据与实际请求不一致。temperature 丢弃不进入任何审计。
- 修复：在 src/ai 内提供单一 V4 判定（优先注册表 parameterConstraints.toolChoice.allowed===false，未命中再用一条共享名字正则），ModelQuirks 与 DeepSeekTransport 共用；删除 V4_NAME_RE 冗余分支；transport 丢弃 toolChoice/temperature 时 debug 记录；修正 ParameterGuard 头注释如实写明 transport 仍持有按请求的 thinking 调整。已登记模型行为不变，测试覆盖已登记与未登记名两种形态。

### L2-I19 文本兼容桥 call-id 前缀手抄、usesTextToolCallCompat 旗标无消费者且语义与实际 transport 不符

- 严重度：low；发现：U05-F4, U05-F5；对外影响：internal；需决定：否
- 涉及文件：`src/ai/deepseekToolCallCompat.ts`, `src/ai/registry/ModelQuirks.ts`, `test/ai-provider.test.ts`, `test/llm-input-correctness.test.ts`
- 根因：deepseekToolCallCompat.ts:83 手写 call_deepseek_compat_ 字面量，不导入 ModelQuirks.TEXT_COMPAT_CALL_ID_PREFIX，AgentRuntime 依赖 isTextCompatToolCallId 区分来源，任一侧改动会让兼容转译被当作原生 tool_calls 证据；usesTextToolCallCompat 只被测试读取，对 openai:deepseek-v4-flash（走 OpenAiTransport 无兼容桥）仍为 true。
- 修复：deepseekToolCallCompat.ts 从 ./registry/ModelQuirks.js 导入前缀常量（或常量下沉到兼容桥由 ModelQuirks 再导出），修正“同宿”注释；新增测试断言 parseDeepSeekTextToolCalls 产出的 id 满足 isTextCompatToolCallId；删除 usesTextToolCallCompat 字段与 ai-provider.test.ts:296/304 的断言（删除前 rg 确认宿主无读取）。

### L2-I20 兼容调用 id 每个响应从 call_deepseek_compat_1 重新计数，跨轮次不唯一

- 严重度：low；发现：U03-F5；对外影响：visible；需决定：是
- 涉及文件：`src/ai/deepseekToolCallCompat.ts`, `test/provider-facades.test.ts`, `test/transport-protocols.test.ts`, `test/llm-input-correctness.test.ts`, `test/ai-provider.test.ts`
- 根因：id 以 calls.length+1 生成；processEvents correlationId、EvidenceCapture 写入台账的 callId、PcvNodeEvidenceRecorder 的 finding ref（含 callId 短哈希后 dedupeBy ref）在一次运行中重复，无法唯一定位轮次；pipeline/attempt.ts 的 sameObservation 优先按 callId 配对，目前靠顺序避免错配。
- 修复：保留前缀，追加每响应唯一段，例如 `${TEXT_COMPAT_CALL_ID_PREFIX}${randomUUID().slice(0, 8)}_${n}`（或由 DeepSeekTransport 传入响应序号保持可复现）；把测试中对 'call_deepseek_compat_1' 的精确断言改为前缀/模式断言（ai-provider.test.ts:323 的 isTextCompatToolCallId 断言可保留）。
- 待决问题：兼容调用 id 字面值会变化（影响证据台账中兼容调用的 callId 与 finding ref），用随机后缀还是可复现的响应序号？是否接受？

### L2-I21 ParameterGuard 不可达分支：toolChoice 的 disabledWhen 按模型静态推理模式判断且无模型声明；topP/topK 守卫在生产路径不可达

- 严重度：low；发现：U04-F3, U04-F4；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/guard/ParameterGuard.ts`, `src/ai/registry/ModelDefs.ts`, `test/ai-provider.test.ts`
- 根因：#guardToolChoice 以 model.reasoning.mode==='thinking' 静态判断，与 DeepSeek/Claude 按请求切换 thinking 的真实行为不符，全仓模型表无 disabledWhen 声明（仅测试夹具）；GatewayRequest/TransportRequest 都没有 topP/topK 字段，claude.ts 对 Opus 4.7 的 topP/topK 声明从未生效。
- 修复：删除 disabledWhen 分支与 ParameterRule.disabledWhen 字段、#guardTopP/#guardTopK 与 GuardedParams.topP/topK，保留 ParameterConstraints 中的数据声明；同步调整 ai-provider.test.ts 夹具与 223-264 行用例；跑 lint:public-api 确认运行时绑定不变。若要保留则至少注释写明仅按静态模式判断。
- 待决问题：（待决事项②）是否删除公开类型 ParameterRule.disabledWhen 与 GuardedParams.topP/topK？运行时绑定不变，但公开 d.ts 会变化。

### L2-I22 ParameterGuard 对 toolChoice/reasoningEffort 不做运行时类型校验，以 as string 透传给 transport

- 严重度：low；发现：U04-F5；对外影响：internal；需决定：否
- 涉及文件：`src/ai/guard/ParameterGuard.ts`, `test/ai-provider.test.ts`
- 根因：数值参数经 finiteNumericParam 严格校验，字符串参数直接 as string；JS 调用方传 Anthropic 风格对象时 sdkProtocol 构造出 toolName 为对象的请求，表现为厂商请求错误并可能进入重试/熔断，违反“外部输入先校验”规则。
- 修复：#guardToolChoice/#guardReasoningEffort 对 typeof value !== 'string' 或空白字符串抛 code=LLM_INVALID_REQUEST 的 Error（复用 invalidNumericParam 模式，不带原值）并补单测。公开类型已是 string，只有原本非法的输入更早失败。

### L2-I23 工具 schema 自身编译失败时日志写“model request skipped”，错误被归因为模型输出

- 严重度：low；发现：U06-F3；对外影响：internal；需决定：否
- 涉及文件：`src/ai/shared/schemaValidation.ts`, `src/ai/transport/sdkProtocol.ts`, `test/structured-output-validation.test.ts`
- 根因：prepareStructuredValidation 的失败文案只对请求前调用点准确；sdkProtocol.ts:95 在拿到响应后才编译工具参数 schema，失败时抛 LlmResponseError(LLM_INVALID_TOOL_CALL)，reliability 记为“model output rejected; not counted”，本地 schema 缺陷被记成模型问题，token 已消耗且每轮重复。当前目录工具 schema 均可编译，属潜在问题。
- 修复：prepareStructuredValidation 增加可选上下文标签（'response-schema' | 'tool-parameters'）按调用点写准确文案；更彻底地在 sdkCallOptions 构造请求前预编译 request.tools 的 schema，失败抛 code=LLM_INVALID_REQUEST 并写日志，不消耗 token 也不归因给模型。

### L2-I24 每次调用新建 Ajv、加载 formats 并编译 schema，实测约 14ms 同步耗时，工具调用轮次中重复发生

- 严重度：low；发现：U06-F6；对外影响：none；需决定：否
- 涉及文件：`src/ai/shared/schemaValidation.ts`, `test/structured-output-validation.test.ts`
- 根因：为避免共享 $id 注册表与可变 schema，schemaValidation 每次调用新建实例，sdkProtocol 每个响应按工具名各编译一次，跨响应不缓存；多工具轮次每轮阻塞事件循环 40–70ms。
- 修复：以 dialect + JSON.stringify(snapshot) 为键做有界 LRU（如 64 条）缓存 ValidateFunction，每条目独立 Ajv 实例，不破坏隔离语义；与 L2-I23 的预编译合并实施；补测试证明缓存命中时校验结果与错误日志不变、仍不跨调用共享 $id。

### L2-I25 HTTP 408 既不重试也不计入熔断，与 AiFactory 把 408 视为暂时故障、SDK isRetryable 不一致

- 严重度：low；发现：U06-F7；对外影响：internal；需决定：是
- 涉及文件：`src/ai/shared/errorClassify.ts`, `src/ai/AiFactory.ts`, `test/shared-ai-utils.test.ts`
- 根因：errorClassify 的 isRetryable/isServerError 只认 429/5xx/网络错误；AiFactory.isGeoOrProviderError 单列 status===408 视为暂时故障（不 fallback）；SDK retryableNetwork 对 408 为 true 但只在 status 未定义时使用。结果 408 既不重试也不降级。
- 修复：由维护者确认 408 语义：若是暂时故障，在 isRetryable 与 isServerError 中加入 status===408 并补用例，AiFactory 特判改为复用 errorClassify；若有意不重试，在 errorClassify.ts 用中文注释说明并同步 AiFactory 注释。
- 待决问题：HTTP 408（代理/网关请求超时）应视为可重试的暂时故障并计入熔断，还是保持不重试？

### L2-I26 注释漂移：Provider 头注释仍描述 SDK 化之前的手写协议（Gemini 前缀描述与实现相反）；errorClassify 头注释仍写“从 AiProvider._withRetry 逐字迁移”

- 严重度：low；发现：U04-F8, U06-F8；对外影响：none；需决定：否
- 涉及文件：`src/ai/providers/ClaudeProvider.ts`, `src/ai/providers/DeepSeekProvider.ts`, `src/ai/providers/GoogleGeminiProvider.ts`, `src/ai/providers/OllamaProvider.ts`, `src/ai/providers/OpenAiProvider.ts`, `src/ai/shared/errorClassify.ts`
- 根因：GoogleGeminiProvider.ts:13 称 transport 补 'models/' 前缀，实际 GoogleTransport 去前缀、默认值在 configuration；ClaudeProvider 注释描述同角色消息合并而 transport 已交给 @ai-sdk；errorClassify 头注释列错消费者，且让人不敢修正分类阈值。
- 修复：统一改写五个 Provider 头注释：身份/配置/默认值由本类持有，wire 协议由对应 @ai-sdk provider 经 *Transport 维护，重试/熔断/并发在 LLMGateway；Gemini 一行改为“embedModel 默认值由 configuration 解析，GoogleTransport 去掉可选的 'models/' 前缀”。errorClassify 头注释改为当前消费者（ReliabilityController.run、AiFactory.isGeoOrProviderError）与各排除类理由；ClassifiableError.retryAfterMs 注明仅供 reliability 读取。纯注释。

### L2-I27 normalizeOllamaBaseUrl 再导出与若干 default export 标称“兼容公开入口”，但任何包子路径都到不了

- 严重度：low；发现：U04-F9；对外影响：none；需决定：否
- 涉及文件：`src/ai/providers/OllamaProvider.ts`, `src/ai/providers/OpenAiProvider.ts`, `src/ai/AiProvider.ts`, `src/ai/AiFactory.ts`, `test/ai-configuration.test.ts`
- 根因：package.json exports 只有 15 个子路径，无 providers 深路径；src/ai/index.ts 只按名导出类，export * 不转出 default。normalizeOllamaBaseUrl 再导出只被 test/ai-configuration.test.ts:15 使用，OpenAiProvider 的 default export 无 default 导入。
- 修复：删除 OllamaProvider.ts:25-26 再导出（测试改从 ../src/ai/configuration.js 导入）与 OpenAiProvider.ts:67 default export；AiProvider.ts:573、AiFactory.ts:183 的 default export 一并评估（注意 AiFactory default 经深路径 @alembic/agent/ai/AiFactory.js 是否可达需先确认 exports 映射）。提交前跑 lint:public-api 确认 451 个绑定不变。

### L2-I28 Provider 层降级路径缺日志：基类 _log 在无 logger 时静默丢弃告警；ClaudeProvider.embed 以 [] 表示不支持但不打任何诊断

- 严重度：low；发现：U02-F11, U04-F10；对外影响：internal；需决定：否
- 涉及文件：`src/ai/AiProvider.ts`, `src/ai/providers/ClaudeProvider.ts`, `test/provider-facades.test.ts`
- 根因：AiProvider.logger 默认 null，_log 在缺失时进入空 else，直接继承基类的自定义 provider 中 embed 失败、schema 编译失败、用量观察者失败的 warn 全部被吞；ClaudeProvider.embed 对单条/批量都静默返回 []（前轮确认 [] 是有意兼容结果，本条只针对缺诊断）。
- 修复：基类 _log 回落到 Logger.getInstance()（保留子类覆盖），删除空 else，catch 改为 catch (err: unknown)；ClaudeProvider.embed 保留 [] 与预取消检查，返回前 this._log('warn', '[claude] embedding_unsupported; returning empty result for upper-layer degrade')，每实例只记一次；补断言日志的单测。

### L2-I29 AiProvider 作为可扩展基类的工具调用契约失真：默认 chatWithTools 降级与 gateway helper 语义不一致且无日志；supportsNativeToolCalling 无读取方而注释称 AgentRuntime 依赖它

- 严重度：low；发现：U02-F05, U02-F10, U04-F7；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/AiProvider.ts`, `src/ai/providers/ClaudeProvider.ts`, `src/ai/providers/DeepSeekProvider.ts`, `src/ai/providers/GoogleGeminiProvider.ts`, `src/ai/providers/OllamaProvider.ts`, `src/ai/providers/OpenAiProvider.ts`
- 根因：默认 chatWithTools 把 messages 转 history 后再追加 prompt（AgentRuntime 调用形状下用户提示出现两次）、丢弃 tool 消息与 toolSchemas、不返回 usage、不打日志；AgentRuntime.ts:1213 无条件调用 chatWithTools，不读 supportsNativeToolCalling，也不解析文本工具调用（文本兼容只在 DeepSeekTransport）。只实现 chat() 的自定义子类工具调用会静默丢失。5 个内置 provider 全部覆写，生产不可达。
- 修复：不依赖决定的部分：把 AiProvider.ts:165-191 与各 Provider 的 supportsNativeToolCalling 注释改为事实（无运行时消费者，仅作为公开能力标记），补全残缺 @returns，在默认 chatWithTools 降级处首次 warn [provider] chatWithTools_text_degrade tools=N dropped_tool_messages=M。依赖决定②：方案 A 保留可扩展基类，让默认降级与 _gatewayChatWithTools 语义一致；方案 B 收窄，默认实现抛“必须覆写 chatWithTools”的 Error；getter 去留同决定。
- 待决问题：（待决事项②）AiProvider 是否继续作为支持外部子类的扩展基类？保留则修正默认降级语义，收窄则默认实现直接抛错，并决定是否删除 supportsNativeToolCalling getter。

### L2-I30 Provider 门面遗留方法与死类型：summarize 失败返回伪造空摘要且无日志；_detectLanguageProfile 约 160 行提示模板无消费者且放错层；ApiResponse（Record<string, any>）/FileContentEntry/LanguageProfile 进入公开 d.ts

- 严重度：low；发现：U02-F08, U02-F09, U03-F7；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/AiProvider.ts`, `src/ai/contracts.ts`, `config/agent-public-api-signatures.json`
- 根因：summarize 在仓内与宿主均无调用方（宿主 /ai/summarize 已改走 runScanAgentTask）；_detectLanguageProfile 是 AiProvider 对 @alembic/core/shared 的唯一依赖，提示词职责放在传输门面层；ApiResponse 与 AgentRuntimeResponsibility 声明的“不得外泄”矛盾。三者都随公开类/export type * 导出。
- 修复：不依赖决定的最小修复：summarize 回落占位前 this._log('warn','[provider] summarize_parse_failed; returning empty placeholder')。依赖决定②：删除 summarize（或改返回 null）、_detectLanguageProfile 与仅为其存在的 FileContentEntry/LanguageProfile、ApiResponse，删除前留 rg 扫描证据并同步签名清单；若保留 _detectLanguageProfile 则迁到 src/agent/prompts。决定前不新增 ApiResponse 消费者。
- 待决问题：（待决事项②）是否删除 AiProvider.summarize、AiProvider._detectLanguageProfile 及 ApiResponse/FileContentEntry/LanguageProfile 公开类型？

### L2-I31 fallback/探活/单例入口重复且无生产调用方：Provider 级 fallback 链与 LLMGateway.resolveWithFallback 判定语义不同；Gateway probe/getModelDef/getLLMGateway/resetLLMGateway 单例重建会拆散熔断与并发状态

- 严重度：low；发现：U02-F13, U03-F6；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/AiFactory.ts`, `src/ai/gateway/LLMGateway.ts`, `src/ai/gateway/index.ts`, `src/ai/AiProvider.ts`, `src/ai/management/contracts.ts`, `test/LLMGateway.test.ts`, `test/AiFactory.test.ts`, `config/agent-public-api-signatures.json`
- 根因：getProviderWithFallback 忽略 probe 布尔、fallback 不探活、写入无人读取的 _fallbackFrom；Gateway.resolveWithFallback 以 probe 布尔判定，注释自承重复。getLLMGateway 带 config 重建实例会丢弃旧实例的 ReliabilityController（并发上限实际翻倍、熔断清零）；Gateway.probe 用 (err as Error).message 违反类型守卫规则，空文本返回 false 无日志。宿主只用 autoDetectProvider/createProvider/getAiConfigInfo 与 AiProvider.probe。
- 修复：不依赖决定的部分：Gateway.probe 改为 err instanceof Error ? err.message : String(err)，空文本 debug 记录；修正 LLMGateway 注释说明两套 fallback 判定语义不同。依赖决定②：确定唯一 fallback 入口后删除另一套与 _fallbackFrom；删除或保留 Gateway probe/resolveWithFallback/getModelDef 与单例，保留则 getLLMGateway 在已有实例且传入新 config 时 warn 旧实例状态被丢弃。
- 待决问题：（待决事项②）保留哪一套 fallback 入口（Provider 层 getProviderWithFallback 或 Gateway.resolveWithFallback，或都删）？getLLMGateway/resetLLMGateway 单例与 Gateway.probe/getModelDef 是否删除？

### L2-I32 管理端口多余字段与 embedding 兼容槽：ManagedAiProvider 携带无人读取的 apiKey/_fallbackFrom；rawEmbedProvider/setEmbedProvider 宿主不再使用且不同步 DI

- 严重度：low；发现：U02-F12, U04-F12；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/management/contracts.ts`, `src/ai/AiProviderManager.ts`, `config/agent-public-api-signatures.json`
- 根因：最小端口里放凭据字段会诱导下一个调用方经端口读取 apiKey；setEmbedProvider 只更新槽并记录诊断，不调用 #syncToDi 也不通知监听器，但宿主 _bindDiSync 回调已忽略 embed 参数，embedding 由 Core EmbeddingPort 独立管理。isMock 仍被宿主 AiRuntimeStatus 与仓内 AgentTaskHandlers 读取，不能单方面删除。
- 修复：依赖决定②③：收窄则从 ManagedAiProvider 删除 apiKey、_fallbackFrom，移除 rawEmbedProvider/setEmbedProvider/embed 槽并把 _bindDiSync 回调收为单参数；保留则 setEmbedProvider 后调用 #syncToDi(this.#provider, ep)。isMock 去留随决定③与宿主同步修改。
- 待决问题：（待决事项②③）是否删除 ManagedAiProvider.apiKey/_fallbackFrom 与 AiProviderManager 的 embedding 兼容槽？isMock（宿主仍读取）是否随单宿主收敛一起移除？

### L2-I33 DeepSeekProvider 继承 supportsEmbedding()=true，与注册表 embedding:false 及“不宣称官方支持”的说明矛盾

- 严重度：low；发现：U04-F11；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/providers/DeepSeekProvider.ts`
- 根因：DeepSeekTransport.embed 会真实调用可配置的兼容 /embeddings 端点，前轮审阅决定保留该兼容路径；ProviderInfo.supportsEmbedding 在宿主与 Core 零读取，因此只是语义漂移，无当前错误结果。
- 修复：本轮只加注释：true 表示会调用已配置的兼容 embedding 端点，不代表官方支持，并写明与注册表 embedding:false 的区别。是否改为按显式配置返回取值依赖决定③。
- 待决问题：（待决事项③）DeepSeekProvider.supportsEmbedding 是否改为仅在显式配置兼容 baseUrl/embedModel 时返回 true？

### L2-I34 注册表未成为模型元数据单一事实源：provider 参数不归一化、resolveOrCreate 以 as 强转造出非法 ProviderId；ContextWindow 在 auto 部署下绕过注册表，半数查询 API 无消费者且头注释声称已替代正则表

- 严重度：low；发现：U05-F6, U05-F7；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/registry/ModelRegistry.ts`, `src/agent/context/ContextWindow.ts`, `src/agent/service/SystemRunContextFactory.ts`, `config/agent-public-api-signatures.json`
- 根因：ModelRegistry.resolve/resolveOrCreate 不做别名归一；ContextWindow.resolveTokenBudget 唯一调用方 SystemRunContextFactory 不传 provider，只取 ALEMBIC_AI_PROVIDER（默认 'auto'），resolve('auto', model) 必然未命中，预算回退 ContextWindow 自有正则表；listByProvider/listActive/findByCapability/getContextWindow/register/size 零调用；头注释称已替代 ContextWindow 正则表与 Host UI 列表。
- 修复：不依赖决定的部分：修正 ModelRegistry 头注释为真实消费方；ContextWindow 在 providerHint 缺失或为 auto 时改用 findByApiModelId，SystemRunContextFactory 传入 AiProvider.name 作为 providerHint（属 agent/context 单元，可先行）。依赖决定②：resolve/resolveOrCreate 入口用 canonicalProvider 归一、未知时 resolve 返回 undefined/resolveOrCreate 抛 Error、去掉 as 强转；无消费者查询方法是否删除。
- 待决问题：（待决事项②）ModelRegistry 的公开查询 API（listByProvider/listActive/findByCapability/getContextWindow/register/size）是否删除？resolveOrCreate 对非法 provider 由“返回畸形定义”改为抛错是否接受？

### L2-I35 直接构造 LLMGateway 时并发解析不带 provider：Google 默认 4 而不是 2，且忽略 ALEMBIC_GEMINI_MAX_CONCURRENCY

- 严重度：low；发现：U06-F5；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/gateway/LLMGateway.ts`, `src/ai/shared/reliability.ts`, `src/ai/AiProvider.ts`, `test/ai-configuration.test.ts`
- 根因：LLMGateway.ts:122 resolveConcurrency(config.maxConcurrency) 未传 provider，并把同一数值交给每个 provider 的控制器；reliability.ts:79 再解析一次；facade 路径显式传值不受影响，生产未触发。并发解析在 AiProvider/Gateway/控制器重复三次。
- 修复：依赖决定②：若 LLMGateway/getLLMGateway 保留公开，#getController 按 providerId 解析（仅 config.maxConcurrency 显式提供时使用该值，否则 resolveConcurrency(undefined, providerId)），构造函数只校验显式值，ReliabilityController 接受已解析数字；若移出公开面，只做内部去重。
- 待决问题：（待决事项②）LLMGateway 是否保留为公开类？保留则直接构造时 Google 默认并发由 4 改为 2、开始尊重 ALEMBIC_GEMINI_MAX_CONCURRENCY，是否接受？

### L2-I36 Transport.chat/chatStructured 在仓内无生产调用方，且与 Gateway 同名方法语义分叉

- 严重度：low；发现：U07-F07；对外影响：public-api；需决定：是
- 涉及文件：`src/ai/transport/LLMTransport.ts`, `src/ai/transport/ClaudeTransport.ts`, `src/ai/transport/GoogleTransport.ts`, `src/ai/transport/OpenAiTransport.ts`, `src/ai/transport/DeepSeekTransport.ts`, `config/agent-public-api-signatures.json`
- 根因：Gateway.chat/chatStructured 只走 transport.chatWithTools 并用 extractJSON 容错；LLMTransport.chatStructured 无 schema 时直接 JSON.parse；DeepSeekTransport.chat 剥离 tools 并设 toolChoice='none'，Claude/Google/OpenAI 的 chat 原样转发 tools 后只取 text。只有直接使用公开 Transport 类的调用方受影响。
- 修复：依赖决定②：保留公开则基类提供统一 chat（剥离 tools、toolChoice='none'），chatStructured 无 schema 时改用与 Gateway 共用的 extractJSON，补跨 Transport 一致性测试；收窄则删除 Transport 级 chat/chatStructured，相关测试改走 chatWithTools 或 Gateway，同步签名清单。
- 待决问题：（待决事项②）Transport 类及其 chat/chatStructured 是否继续公开？

### L2-I37 createLlmAbortError 原样返回 DOMException AbortError，code 为数字 20 而非声明的 'ABORT_ERR'

- 严重度：low；发现：U03-F8；对外影响：internal；需决定：否
- 涉及文件：`src/ai/errors.ts`, `test/shared-ai-utils.test.ts`
- 根因：返回类型声明 Error & { code?: string }，但 reason 为 DOMException 时原样返回；本仓、宿主与 Core 目前都只按 name 判定，未触发，下一个按 code 判定的调用方会踩。
- 修复：保守方案：返回类型改为 Error & { code?: string | number } 并加中文注释说明取消只能按 name 判定；或对 code!=='ABORT_ERR' 的 AbortError 也包装新 Error（name=AbortError、code='ABORT_ERR'、cause=reason），前提是确认调用方不依赖 err === signal.reason 的同一性。

### L2-I38 LLMGateway 构造时对全部 5 个 provider 预解析连接，产生无关的配置告警

- 严重度：low；发现：U03-F9；对外影响：internal；需决定：否
- 涉及文件：`src/ai/gateway/LLMGateway.ts`, `src/ai/configuration.ts`, `test/ai-configuration.test.ts`
- 根因：LLMGateway.ts:120-126 对全部 PROVIDER_CONFIGS 调用 resolveConnection，而每个 AiProvider 只配置自身 provider；ALEMBIC_OPENAI_API_STYLE 写错会在 DeepSeek/Google Provider 的 Gateway 构造时打印 openai 的 invalid_api_style，AiProviderManager 管理多个 Provider 时告警成倍出现。Transport 二次解析不重复 style/effort 告警（审阅者该部分描述被修正）。
- 修复：保持冻结语义（构造时仍解析全部 provider，避免改变凭据/endpoint 冻结时点），但只对 config.providers 中出现的 provider 输出配置告警，例如给 resolveConnection 增加可选 quiet 开关。

### L2-I39 注册表数据不变量与 ModelQuirks 生产形态 modelRef 均无测试

- 严重度：low；发现：U05-F9；对外影响：none；需决定：否
- 涉及文件：`test/ai-provider.test.ts`
- 根因：ModelRegistry 构造时 Map.set 静默覆盖重复 id，findByApiModelId 取首个匹配；resolveModelQuirks 用例全为裸 ref，未覆盖 AgentRuntime 生产使用的 'provider:apiModelId' 前缀形态。
- 修复：新增不变量用例：id 唯一且等于 provider:apiModelId、apiModelId 全局唯一、ProviderConfig.defaultModelId 与 deprecated.migrateToId 可 get、有规则时 defaultEffort ∈ allowedValues；resolveModelQuirks 增加 'deepseek:deepseek-v4-flash'、'google:gemini-2.5-pro' 前缀用例。仅测试。

### L2-I40 ClaudeTransport 的结构化输出请求体与错误归一化路径没有测试

- 严重度：low；发现：U06-F9；对外影响：none；需决定：否
- 涉及文件：`test/transport-protocols.test.ts`
- 根因：test 目录无 structuredOutputMode/output_format 断言；SDK 升级改变 outputFormat 行为或 normalizeSdkError 分支被改动时，Claude 主 provider 的结构化输出与 429/5xx 映射可能悄悄回归。
- 修复：补用例（mock fetch，不依赖真实 key）：responseFormat='json'+schema 时请求体含 Anthropic 原生 output_format 且无名为 json 的工具；mock 429 + retry-after 断言 {status:429, retryAfterMs, code:'LLM_API_ERROR'}；预先取消的 abortSignal 抛 AbortError。

## 3. 修复包顺序

排序原则：注册表数据与契约 → 配置 → 错误叶子与可靠性 → schema 校验 → transport 基础 → 兼容桥 → 参数守卫 → 网关 → 跨层续接 → provider 门面 → 公开面收窄 → 跨仓。被调用者先于调用者；需决定的包不阻塞其后可直接实施的包，除非注明依赖。

| 顺序 | ID | 标题 | 问题 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| 1 | L2-P01 | 注册表数据修正与不变量测试（GPT-5 temperature 声明、数据不变量、quirks 前缀形态） | L2-I07, L2-I39 | internal | 否 |
| 2 | L2-P02 | 模型特化单源：DeepSeek V4 判定与兼容桥前缀常量收敛，删除无消费者旗标 | L2-I18, L2-I19 | internal | 否 |
| 3 | L2-P03 | provider 身份解析边界：'auto' 处理与未知 provider 诊断 | L2-I10 | visible | 是 |
| 4 | L2-P04 | 凭据 trim 语义统一 | L2-I11 | visible | 是 |
| 5 | L2-P05 | 取消错误 code 契约修正 | L2-I37 | internal | 否 |
| 6 | L2-P06 | 暂时故障定义收敛（HTTP 408）与 errorClassify 注释 | L2-I25 | internal | 是 |
| 7 | L2-P07 | 可靠性终态诊断 | L2-I14 | internal | 否 |
| 8 | L2-P08 | 可靠性配置校验（maxRetries/circuitThreshold） | L2-I05 | visible | 是 |
| 9 | L2-P09 | schema 校验预编译、缓存与准确归因 | L2-I23, L2-I24 | internal | 否 |
| 10 | L2-P10 | Transport 错误归一化诊断与续接哈希异常归类 | L2-I13, L2-I15 | internal | 否 |
| 11 | L2-P11 | 代理 NO_PROXY 与 provider 级直连 | L2-I03 | visible | 是 |
| 12 | L2-P12 | Gemini 思考耗尽预算时的用量归一化 | L2-I04 | visible | 是 |
| 13 | L2-P13 | ClaudeTransport 结构化输出与错误归一化测试 | L2-I40 | none | 否 |
| 14 | L2-P14 | DeepSeek 兼容桥丢弃诊断与转录续接清理 | L2-I09, L2-I16, L2-I17 | internal | 否 |
| 15 | L2-P15 | 兼容调用 id 跨轮唯一 | L2-I20 | visible | 是 |
| 16 | L2-P16 | ParameterGuard 钳制诊断、动态兜底诊断与字符串参数校验 | L2-I06, L2-I22 | internal | 否 |
| 17 | L2-P17 | Gateway 诊断：废弃模型/能力不符告警与无关配置告警收敛 | L2-I08, L2-I38 | internal | 否 |
| 18 | L2-P18 | 续接与 Agent 历史改写的跨层契约 | L2-I01 | visible | 是 |
| 19 | L2-P19 | Provider 层降级日志、注释修正与不可达导出清理 | L2-I28, L2-I26, L2-I27, L2-I29, L2-I33 | internal | 否 |
| 20 | L2-P20 | probe 独立期限与零重试 | L2-I02 | visible | 是 |
| 21 | L2-P21 | 公开面收窄（Provider/Factory/Manager 侧） | L2-I29, L2-I30, L2-I31, L2-I32, L2-I33 | public-api | 是 |
| 22 | L2-P22 | 公开面收窄（Gateway/Transport/Registry/Guard 侧） | L2-I21, L2-I34, L2-I35, L2-I36 | public-api | 是 |
| 23 | L2-P23 | 宿主 AI 就绪判定（跨仓） | L2-I12 | cross-repo | 是 |

### 1. L2-P01 注册表数据修正与不变量测试（GPT-5 temperature 声明、数据不变量、quirks 前缀形态）

- 问题：L2-I07, L2-I39；对外影响：internal；需决定：否
- 文件：`src/ai/registry/models/openai.ts`, `src/ai/guard/ParameterGuard.ts`, `test/ai-provider.test.ts`
- 改法：先写注册表不变量测试与 quirks 前缀用例；再把 GPT-5 全家族 temperature/topP 改为 allowed:false 并附 reason，#guardTemperature 读取 rule.reason 写入 filtered。只改数据与守卫内部，不改公开类型。
- 测试（先 RED）与同步调整：RED：(1) 断言 OPENAI_MODELS 中 gpt-5* 的 temperature 规则为不允许，且 ParameterGuard.guard 对 openai:gpt-5.5 传 temperature 0.7 时 filtered 含 temperature 与原因；(2) 不变量：id 唯一且等于 provider:apiModelId、apiModelId 全局唯一、defaultModelId/migrateToId 可 get、defaultEffort ∈ allowedValues；(3) resolveModelQuirks('deepseek:deepseek-v4-flash')/('google:gemini-2.5-pro')。同步检查：test/openai-sdk.test.ts、test/provider-facades.test.ts 当前无 temperature 断言（已 rg 确认），无需改动；跑 npx vitest run test/ai-provider.test.ts test/openai-sdk.test.ts test/provider-facades.test.ts。
- 风险：低：wire 请求本来就不含 temperature（SDK 剥离），变化只是 warn 噪音消失、filtered 审计变准。不变量测试若发现既有数据冲突需先修数据。

### 2. L2-P02 模型特化单源：DeepSeek V4 判定与兼容桥前缀常量收敛，删除无消费者旗标

- 问题：L2-I18, L2-I19；对外影响：internal；需决定：否
- 文件：`src/ai/registry/ModelQuirks.ts`, `src/ai/transport/DeepSeekTransport.ts`, `src/ai/deepseekToolCallCompat.ts`, `src/ai/guard/ParameterGuard.ts`, `test/ai-provider.test.ts`, `test/llm-input-correctness.test.ts`
- 改法：在 ModelQuirks 增加内部 isDeepSeekV4Family(ref)（优先注册表 toolChoice.allowed===false，未命中用一条共享名字正则），DeepSeekTransport 改用它并在丢弃 toolChoice/temperature 时 debug 记录；删除 V4_NAME_RE 冗余分支；deepseekToolCallCompat 改为导入 TEXT_COMPAT_CALL_ID_PREFIX；删除 usesTextToolCallCompat；修正 ParameterGuard 与 ModelQuirks 头注释。不改 id 字面值（留给 L2-P15）。
- 测试（先 RED）与同步调整：RED：(1) 未登记名 'deepseek-pro-0901' 在 ModelQuirks 与 DeepSeekTransport 中得到相同的 V4 判定；(2) parseDeepSeekTextToolCalls 产出的 id 满足 isTextCompatToolCallId。同步调整：删除 ai-provider.test.ts:296/304 对 usesTextToolCallCompat 的断言；已登记 v4-flash/v4-pro/chat/reasoner 用例结果不变；跑 test/ai-provider.test.ts、test/transport-protocols.test.ts、test/provider-facades.test.ts、test/llm-input-correctness.test.ts。
- 风险：低：对已登记模型行为不变；对未登记的 deepseek-flash/pro 变体，两处判定统一后 PCV tool-choice 证据会与实际请求一致（这是修正）。删除前 rg 再确认宿主不读 usesTextToolCallCompat。

### 3. L2-P03 provider 身份解析边界：'auto' 处理与未知 provider 诊断

- 问题：L2-I10；对外影响：visible；需决定：是
- 文件：`src/ai/configuration.ts`, `src/ai/AiFactory.ts`, `test/ai-configuration.test.ts`
- 改法：configuredProvider 保持严格（#resolveModel 依赖它解析前缀），抛错前 warn '[ai-config] unknown_provider source=config|env' 并附稳定 code；createProvider 在 options.provider 缺省且 env 为 auto 时走 detectProvider，无 key 抛带 code 的未配置错误；embedProviderOptions 对 'auto' 返回 null 并 debug 记录。导出名不变。
- 测试（先 RED）与同步调整：RED：(1) ALEMBIC_AI_PROVIDER=auto 时 createProvider() 不抛 Unknown AI provider（有 key 时返回发现的 provider，无 key 时抛带 code 的未配置错误）；(2) ALEMBIC_EMBED_PROVIDER=auto 时 createEmbedProvider 返回 null；(3) ALEMBIC_AI_PROVIDER=openia 时错误带约定 code 且 Logger 收到 unknown_provider 诊断。同步检查：test/ai-configuration.test.ts:143-145 对 gateway 'unknown:model' 的 /Unknown AI provider/ 断言必须仍匹配（消息文本保留）。
- 风险：中：错误对象新增 code，宿主若按消息匹配不受影响；createProvider()+auto 从抛错变为自动发现，属于宿主可见行为（宿主当前总传显式 provider，未触发）。
- 需要用户回答：未知 provider 错误用新 code AI_PROVIDER_UNKNOWN 还是复用 LLM_INVALID_REQUEST？是否接受 createProvider() 在 ALEMBIC_AI_PROVIDER=auto 时改为自动发现？

### 4. L2-P04 凭据 trim 语义统一

- 问题：L2-I11；对外影响：visible；需决定：是
- 文件：`src/ai/configuration.ts`, `test/ai-configuration.test.ts`
- 改法：resolveConnection 对环境变量来源 key 统一 trim，空白视为缺失；显式 config.apiKey 同样 trim、保留空串=显式禁用；发生 trim 时记录不含值的诊断。
- 测试（先 RED）与同步调整：RED：(1) ALEMBIC_OPENAI_API_KEY='   ' 时 createProvider({provider:'openai'}).chat 抛 code=API_KEY_MISSING 且不发请求；(2) 值为 ' sk-x ' 时请求 Authorization 头为去空白后的值，并记录 api_key_whitespace_trimmed（不含值）；(3) 显式 apiKey='' 仍为显式禁用。同步检查 ai-configuration.test.ts 中 resolveConnection 的现有断言。
- 风险：低：只影响带空白的 key；Dashboard 来源已 trim，不受影响。
- 需要用户回答：是否接受纯空白 key 统一报 API_KEY_MISSING、带首尾空白的 key 被 trim 后正常请求？

### 5. L2-P05 取消错误 code 契约修正

- 问题：L2-I37；对外影响：internal；需决定：否
- 文件：`src/ai/errors.ts`, `test/shared-ai-utils.test.ts`
- 改法：采用保守方案：createLlmAbortError 返回类型改为 Error & { code?: string | number }，加中文注释说明取消只能按 name 判定；若选择包装方案，需先 rg 确认无调用方依赖 err === signal.reason。
- 测试（先 RED）与同步调整：RED（仅包装方案需要）：controller.abort() 默认 reason 下 createLlmAbortError(signal.reason).code === 'ABORT_ERR'。保守方案只需 typecheck（npx tsc -p tsconfig.json --noEmit）。
- 风险：极低：内部函数，不在公开签名清单。

### 6. L2-P06 暂时故障定义收敛（HTTP 408）与 errorClassify 注释

- 问题：L2-I25；对外影响：internal；需决定：是
- 文件：`src/ai/shared/errorClassify.ts`, `src/ai/AiFactory.ts`, `test/shared-ai-utils.test.ts`
- 改法：按用户决定：若 408 视为暂时故障，在 isRetryable/isServerError 加入 status===408，AiFactory.isGeoOrProviderError 改为复用 classifyLlmError 而不再单列 408；若保持不重试，只在 errorClassify 加中文注释说明理由并同步 AiFactory 注释。头注释漂移随 L2-P19 一起改。
- 测试（先 RED）与同步调整：RED（若视为暂时故障）：classifyLlmError({status:408}) 的 isRetryable 与 isServerError 为 true；ReliabilityController 对 408 按 maxRetries 重试。同步检查 test/AiFactory.test.ts 中 408 不 fallback 的断言保持成立。
- 风险：中：408 开始重试并计入熔断，可能延长慢代理下的失败时间。
- 需要用户回答：HTTP 408 应视为可重试的暂时故障（重试并计入熔断），还是保持不重试？

### 7. L2-P07 可靠性终态诊断

- 问题：L2-I14；对外影响：internal；需决定：否
- 文件：`src/ai/shared/reliability.ts`, `test/reliability.test.ts`
- 改法：终态 throw 前统一写一条结构化日志（label、attempt/retries、status、code、retryable、counted、circuitState），HALF_OPEN 且未计数时注明 probe released without verdict；不写 message 正文。纯日志。
- 测试（先 RED）与同步调整：RED：maxRetries=0 时一次 503 → onLog 收到 warn 含 counted=true；半开探活以 400 结束 → 日志含 probe released without verdict；4xx 用 info 级别。现有 reliability.test.ts 对 onLog 的断言如按条数计数需同步。
- 风险：极低：只增加日志。

### 8. L2-P08 可靠性配置校验（maxRetries/circuitThreshold）

- 问题：L2-I05；对外影响：visible；需决定：是
- 文件：`src/ai/shared/reliability.ts`, `src/ai/AiProvider.ts`, `test/reliability.test.ts`, `test/ai-configuration.test.ts`
- 改法：构造函数校验 maxRetries（>=0 安全整数）与 circuitThreshold（>=1 安全整数），非法 warn + 抛 LLM_INVALID_REQUEST；run() 守卫 retries/baseDelay；可选退避上限 60s；AiProvider `||` 改 `??`。在 L2-P07 之后实施，以便非法路径与终态日志一起验证。
- 测试（先 RED）与同步调整：RED：把 tmp/review-probes/U06-F1 的 4 条探针改写为正式用例——maxRetries=1.5/NaN、circuitThreshold=NaN/0 时构造抛 code=LLM_INVALID_REQUEST；合法配置行为不变。同步检查 ai-configuration.test.ts:150-175 的非法并发用例模式保持一致。
- 风险：中：任何当前传入非法值（含 circuitThreshold=0）的调用方会在构造时失败；宿主当前不传这两个字段。
- 需要用户回答：是否接受非法 maxRetries/circuitThreshold 在构造时抛 LLM_INVALID_REQUEST（AiProvider 的 circuitThreshold=0 不再被静默改成 5）？

### 9. L2-P09 schema 校验预编译、缓存与准确归因

- 问题：L2-I23, L2-I24；对外影响：internal；需决定：否
- 文件：`src/ai/shared/schemaValidation.ts`, `src/ai/transport/sdkProtocol.ts`, `test/structured-output-validation.test.ts`, `test/native-provider-sdk.test.ts`
- 改法：prepareStructuredValidation 增加上下文标签；按 dialect+快照 JSON 做有界 LRU 缓存，每条目独立 Ajv；sdkCallOptions 在请求前预编译 request.tools 的 schema，失败抛 LLM_INVALID_REQUEST 并写日志，sdkResponse 复用已编译校验器。
- 测试（先 RED）与同步调整：RED：(1) 工具 parameters 含 Ajv strict 拒绝的关键字时，请求前抛 code=LLM_INVALID_REQUEST、mock fetch 未被调用、日志文案为 tool-parameters 而非 model request skipped；(2) 同一 schema 第二次 prepare 命中缓存且校验结果/日志相同；(3) 不同调用仍不共享 $id（保留现有用例）。
- 风险：中：预编译改变了失败时点（从响应后变为请求前），消耗的 token 减少；缓存键需覆盖方言，避免跨方言误命中。

### 10. L2-P10 Transport 错误归一化诊断与续接哈希异常归类

- 问题：L2-I13, L2-I15；对外影响：internal；需决定：否
- 文件：`src/ai/transport/sdkErrors.ts`, `src/ai/transport/LLMTransport.ts`, `src/ai/transport/DeepSeekTransport.ts`, `src/ai/transport/sdkContinuation.ts`, `test/native-provider-sdk.test.ts`, `test/transport-protocols.test.ts`
- 改法：sdkErrors 非 HTTP 分支打安全字段诊断（不挂原始 cause）；LLMTransport.post 对 res.json() try/catch 并抛 LLM_INVALID_RESPONSE；DeepSeekTransport.embed 对 data.data 非数组归为 LLM_INVALID_RESPONSE；sdkContinuation catch 改为 projection_hash_failed；closeProxyDispatcher 失败打 debug。
- 测试（先 RED）与同步调整：RED：(1) DeepSeek 兼容 embedding 端点 200+HTML → 抛 code=LLM_INVALID_RESPONSE 且消息不含 '<html'；200+null 同样；(2) SDK InvalidArgumentError → Logger 收到含 argument 的诊断、无 prompt 正文；(3) toolCalls.args 含 BigInt → warn reason=projection_hash_failed。同步检查 transport-protocols.test.ts 中“坏 body”用例的期望 code。
- 风险：低：2xx 坏正文从“程序员错误”变为 LLM_INVALID_RESPONSE，会计入熔断（与 SDK 路径一致）；不会引入重试。

### 11. L2-P11 代理 NO_PROXY 与 provider 级直连

- 问题：L2-I03；对外影响：visible；需决定：是
- 文件：`src/ai/transport/LLMTransport.ts`, `test/transport-proxy.test.ts`
- 改法：在 fetchWithProxy 中按目标 host/port 匹配 NO_PROXY/no_proxy，命中直连并 debug 记录；provider 专属变量支持显式直连值；ProxyAgent 缓存、借用与退役不变。
- 测试（先 RED）与同步调整：RED：(1) HTTPS_PROXY=http://proxy:8080、NO_PROXY=localhost,127.0.0.1，Ollama 默认 baseUrl → fetch 不带 dispatcher；(2) NO_PROXY=.example.com 对 api.example.com 直连、对 example.org 走代理；(3) NO_PROXY=* 全部直连；(4) ALEMBIC_OLLAMA_PROXY_HTTPS=direct 时直连。现有 transport-proxy.test.ts 用例不应受影响。
- 风险：中：命中 NO_PROXY 的请求改为直连；依赖代理访问 localhost 的罕见部署会改变行为。
- 需要用户回答：是否支持标准 NO_PROXY 语义？provider 级直连值用 direct 还是 none？

### 12. L2-P12 Gemini 思考耗尽预算时的用量归一化

- 问题：L2-I04；对外影响：visible；需决定：是
- 文件：`src/ai/transport/sdkProtocol.ts`, `test/native-provider-sdk.test.ts`
- 改法：只改 toTokenUsage 的 Google 分支：candidatesTokenCount 缺失而 thoughtsTokenCount 为数字时可见输出视为 0、outputTokens 取 SDK outputTokens.total，并记录 usage_candidates_missing；缺失用量短路补日志。先用真实样本确认字段形态。
- 测试（先 RED）与同步调整：RED：mock Gemini 响应 finishReason=MAX_TOKENS、parts 为空、usageMetadata={promptTokenCount:120, thoughtsTokenCount:16, totalTokenCount:136} → usage={inputTokens:120, outputTokens:16, reasoningTokens:16} 且 _onTokenUsage 触发一次；其他协议缺 output 仍为 null（保留现有“未上报与 0 区分”用例）。
- 风险：中：依赖真实响应形态；若实际样本带 candidatesTokenCount=0 则此修复为防御性。
- 需要用户回答：能否提供或授权采集一份真实的 Gemini MAX_TOKENS 空内容响应样本？接受此类调用开始产生用量回调吗？

### 13. L2-P13 ClaudeTransport 结构化输出与错误归一化测试

- 问题：L2-I40；对外影响：none；需决定：否
- 文件：`test/transport-protocols.test.ts`
- 改法：只加测试，用 mock fetch 覆盖 output_format 请求体、429+retry-after 映射与预取消。
- 测试（先 RED）与同步调整：新增用例即为守护：(1) responseFormat='json'+schema → 请求体含 output_format 且无名为 json 的工具；(2) 429+retry-after:2 → {status:429, retryAfterMs:2000, code:'LLM_API_ERROR'}；(3) 已取消 signal → AbortError。若 (1) 因 SDK 字段名不同失败，应以当前 @ai-sdk/anthropic 4.0.58 实际字段为准修正断言，而不是改实现。
- 风险：无。

### 14. L2-P14 DeepSeek 兼容桥丢弃诊断与转录续接清理

- 问题：L2-I09, L2-I16, L2-I17；对外影响：internal；需决定：否
- 文件：`src/ai/deepseekToolCallCompat.ts`, `src/ai/toolTranscript.ts`, `src/ai/transport/DeepSeekTransport.ts`, `test/llm-input-correctness.test.ts`
- 改法：解析器返回内部 diagnostics（droppedUnknownNames、unclosedBlock、nestedBlocksSkipped），DeepSeekTransport 在含 '<function_calls' 且转译为空或有丢弃时 warn；cloneWithoutToolCalls 删除 continuation；删除 forceToolFree。行内反引号提及的 depth 修正单独写 RED 后再做。
- 测试（先 RED）与同步调整：RED：(1) allowed=['code'] 而声明 read_file → 返回 [] 且 Transport warn 含 droppedUnknownNames=['read_file'] 与 finishReason，不含参数正文；(2) 缺 </function_calls> → warn unclosedBlock；(3) 带 content-replay-v1 continuation 的不完整轮次转写后无 continuation；(4) 可选：行内 `<function_calls>` 提及 + 合法块应得 1 个调用。同步：test/llm-input-correctness.test.ts 'DeepSeek text tool declaration boundary' 现有用例结果不变。
- 风险：低：只加日志与删除转写后不可回放的续接；(4) 是正确性变化，需单独评审。

### 15. L2-P15 兼容调用 id 跨轮唯一

- 问题：L2-I20；对外影响：visible；需决定：是
- 文件：`src/ai/deepseekToolCallCompat.ts`, `src/ai/transport/DeepSeekTransport.ts`, `test/provider-facades.test.ts`, `test/transport-protocols.test.ts`, `test/llm-input-correctness.test.ts`
- 改法：在 L2-P02（前缀单源）之后，id 改为 `${TEXT_COMPAT_CALL_ID_PREFIX}${唯一段}_${n}`，唯一段取随机 8 位或由 DeepSeekTransport 传入的响应序号。
- 测试（先 RED）与同步调整：RED：同一 DeepSeekTransport 连续两次响应各含一个兼容调用，两个 id 不同且都满足 isTextCompatToolCallId。同步：provider-facades.test.ts:451、transport-protocols.test.ts:466、llm-input-correctness.test.ts:89 的精确断言改为前缀/模式断言；ai-provider.test.ts:323 保留。
- 风险：低：证据台账中兼容调用的 callId 与 finding ref 字面值变化；轮内配对不受影响。
- 需要用户回答：兼容调用 id 用随机后缀还是可复现的响应序号？是否接受 callId 字面值变化？

### 16. L2-P16 ParameterGuard 钳制诊断、动态兜底诊断与字符串参数校验

- 问题：L2-I06, L2-I22；对外影响：internal；需决定：否
- 文件：`src/ai/guard/ParameterGuard.ts`, `src/ai/registry/ModelRegistry.ts`, `src/ai/gateway/LLMGateway.ts`, `test/ai-provider.test.ts`, `test/LLMGateway.test.ts`
- 改法：Gateway.chatWithTools 比较原始与 guarded 的 maxTokens，不同则 info 日志（model id、requested、effective、dynamic）；其他数值截断 debug；ModelRegistry.resolveOrCreate 走 createDynamicDef 时按 id 去重 warn；ParameterGuard 对非字符串/空白 toolChoice、reasoningEffort 抛 LLM_INVALID_REQUEST。不改 filtered 含义，不改 GuardedParams 类型。
- 测试（先 RED）与同步调整：RED：(1) modelRef='ollama:llama3' + maxTokens 32768 → Gateway 日志含 requested=32768 effective=4096；(2) modelRef='claude:claude-sonnet-4-5-20250929'（未登记）→ 一次 dynamic_model_def warn，第二次调用不重复；(3) toolChoice={type:'tool',name:'x'} → 抛 code=LLM_INVALID_REQUEST 且不发请求。同步：ai-provider.test.ts:247-269 断言 filtered 不含截断项必须保持通过。
- 风险：低：只增加日志与更早拒绝原本非法的输入。

### 17. L2-P17 Gateway 诊断：废弃模型/能力不符告警与无关配置告警收敛

- 问题：L2-I08, L2-I38；对外影响：internal；需决定：否
- 文件：`src/ai/gateway/LLMGateway.ts`, `src/ai/configuration.ts`, `src/ai/registry/ModelDefs.ts`, `test/LLMGateway.test.ts`, `test/ai-configuration.test.ts`
- 改法：#resolveModel 命中 deprecated 时按 retireDate 区分 warn（进程内按模型去重）；tools 非空且 toolCalling=false 时 warn 但照常发送；ModelDefs.ts 标注描述性字段；resolveConnection 增加可选 quiet，Gateway 构造时只对 config.providers 中的 provider 输出告警。
- 测试（先 RED）与同步调整：RED：(1) modelRef='claude:claude-sonnet-4-20250514' → 一次 warn 含 retireDate 与 migrateToId，请求仍发出，重复调用不重复告警；(2) deepseek:deepseek-reasoner + tools → warn 含 tools 数量；(3) ALEMBIC_OPENAI_API_STYLE=bad 时构造 DeepSeek Provider 的 Gateway 不打印 openai invalid_api_style，构造 OpenAI Provider 时仍打印一次。
- 风险：低：只增加/减少日志，不改请求。

### 18. L2-P18 续接与 Agent 历史改写的跨层契约

- 问题：L2-I01；对外影响：visible；需决定：是
- 文件：`src/ai/transport/sdkProtocol.ts`, `src/agent/context/ContextWindow.ts`, `src/agent/runtime/AgentRuntime.ts`, `test/native-provider-sdk.test.ts`, `test/ContextWindow.test.ts`
- 改法：在 L2-P10、L2-P14 之后实施。ContextWindow.appendAssistantWithToolCalls 在 compactToolCallForProviderHistory 实际改写参数或 AgentRuntime 显式传入 truncated 标志时，不保存 continuation、保留 reasoningContent，并打一次性诊断；sdkProtocol.ts:187 在回放被拒但 continuation 身份与当前 provider/model/connection 一致时回传 reasoningContent。不改公开导出。
- 测试（先 RED）与同步调整：RED：(1) DeepSeek V4 thinking+tools，模型调用 knowledge action=submit，下一轮请求的 assistant 消息带非空 reasoning_content，日志无 projection_binding_changed；(2) 单轮 9 个工具调用被截断后同上；(3) Gemini 同场景不出现重复 warn；(4) ContextWindow token 估算不再计入已丢弃的 continuation。同步：native-provider-sdk.test.ts『binds DeepSeek reasoning replay to its producing connection』跨连接不回传的断言必须保持。
- 风险：中：跨 agent/ai 两层；Gemini 被压缩轮次将以无签名历史发送（依赖 @ai-sdk/google 注入 skip_thought_signature_validator，当前已如此）。
- 需要用户回答：是否接受方案 (a)：agent 层在压缩/截断时丢弃 continuation、ai 层在身份一致时回退回传 DeepSeek reasoningContent？

### 19. L2-P19 Provider 层降级日志、注释修正与不可达导出清理

- 问题：L2-I28, L2-I26, L2-I27, L2-I29, L2-I33；对外影响：internal；需决定：否
- 文件：`src/ai/AiProvider.ts`, `src/ai/providers/ClaudeProvider.ts`, `src/ai/providers/DeepSeekProvider.ts`, `src/ai/providers/GoogleGeminiProvider.ts`, `src/ai/providers/OllamaProvider.ts`, `src/ai/providers/OpenAiProvider.ts`, `src/ai/shared/errorClassify.ts`, `test/provider-facades.test.ts`, `test/ai-configuration.test.ts`
- 改法：只做不依赖决定的部分：_log 回落 Logger.getInstance() 并删除空 else；ClaudeProvider.embed 每实例一次 warn；默认 chatWithTools 降级首次 warn；修正五个 Provider、supportsNativeToolCalling、DeepSeekProvider.supportsEmbedding 与 errorClassify 的注释；删除 normalizeOllamaBaseUrl 再导出与 OpenAiProvider default export（L2-I29、L2-I33 的语义变更留给 L2-P21）。
- 测试（先 RED）与同步调整：RED：(1) 直接继承 AiProvider、未设 logger 的测试子类在 _gatewayEmbed 失败时 Core Logger 收到 warn；(2) ClaudeProvider.embed(['a']) 返回 [] 且 warn 一次，第二次不重复；(3) 只实现 chat() 的子类调用 chatWithTools 时 warn chatWithTools_text_degrade。同步：ai-configuration.test.ts:15 改从 ../src/ai/configuration.js 导入；跑 npm run lint:public-api 等价检查（只读确认 451 绑定不变，不运行 build）。
- 风险：低：只增加日志、修注释、删除包外不可达的导出。

### 20. L2-P20 probe 独立期限与零重试

- 问题：L2-I02；对外影响：visible；需决定：是
- 文件：`src/ai/AiProvider.ts`, `src/ai/gateway/LLMGateway.ts`, `src/ai/shared/reliability.ts`, `test/provider-facades.test.ts`, `test/LLMGateway.test.ts`
- 改法：在 L2-P08 之后实施（run() 的 retries 入参已有守卫）。AiProvider.probe 合成 AbortSignal.any([opts.abortSignal, AbortSignal.timeout(PROBE_TIMEOUT_MS)])，以零重试与 usageSource:'probe' 调用 Gateway（GatewayRequest 增加可选 retries，或改走 Gateway.probe 通道）；期限触发抛 PROBE_DEADLINE_EXCEEDED 并记录日志，外部取消仍抛 AbortError。
- 测试（先 RED）与同步调整：RED：(1) mock fetch 永不响应 → probe 在 PROBE_TIMEOUT_MS 内以 code=PROBE_DEADLINE_EXCEEDED 失败，fetch 只被调用一次；(2) 调用方 abort → AbortError 而非期限错误；(3) 成功探测的 onUsage source 为 'probe'。使用 fake timers，避免真实等待。
- 风险：中：探测失败更快返回；GatewayRequest 新增可选字段属于公开类型扩展。
- 需要用户回答：探测期限取 15s 还是 30s？是否接受零重试与用量来源改为 probe？GatewayRequest 新增可选 retries 字段（公开类型扩展）是否允许，还是改走 Gateway.probe？

### 21. L2-P21 公开面收窄（Provider/Factory/Manager 侧）

- 问题：L2-I29, L2-I30, L2-I31, L2-I32, L2-I33；对外影响：public-api；需决定：是
- 文件：`src/ai/AiProvider.ts`, `src/ai/AiFactory.ts`, `src/ai/AiProviderManager.ts`, `src/ai/management/contracts.ts`, `src/ai/contracts.ts`, `src/ai/gateway/LLMGateway.ts`, `src/ai/gateway/index.ts`, `src/ai/providers/DeepSeekProvider.ts`, `config/agent-public-api-signatures.json`, `test/AiFactory.test.ts`, `test/LLMGateway.test.ts`, `test/ai-provider-manager.test.ts`
- 改法：按待决事项②③的结论一次性处理：AiProvider 扩展基类语义（修正降级或抛错）、summarize/_detectLanguageProfile/ApiResponse/FileContentEntry/LanguageProfile、两套 fallback 入口与 _fallbackFrom、Gateway probe/resolveWithFallback/getModelDef/单例、ManagedAiProvider.apiKey/_fallbackFrom、embedding 兼容槽、isMock、DeepSeekProvider.supportsEmbedding 取值。每项删除前留 rg 扫描证据（src、test、../Alembic/lib、../Alembic/bin、../AlembicCore/src），同步签名清单。
- 测试（先 RED）与同步调整：RED：公开签名冻结检查在删除后先失败，再更新 config/agent-public-api-signatures.json；对保留项补语义用例（如保留 getLLMGateway 时传入新 config 产生 warn）。删除的测试：test/LLMGateway.test.ts 中 probe/resolveWithFallback/单例用例、test/AiFactory.test.ts 中 fallback 用例（视决定）。
- 风险：高：public-api 变更，可能影响未知外部消费者；isMock 删除需宿主同步修改（跨仓）。
- 需要用户回答：（待决事项②③）对 L2-I29–I33 逐项给出保留/删除结论：AiProvider 是否支持外部子类；summarize/_detectLanguageProfile 及三个死类型是否删除；保留哪套 fallback；Gateway 单例与 probe 是否删除；ManagedAiProvider 字段与 embedding 槽、isMock 是否删除；DeepSeekProvider.supportsEmbedding 是否按显式配置取值。

### 22. L2-P22 公开面收窄（Gateway/Transport/Registry/Guard 侧）

- 问题：L2-I21, L2-I34, L2-I35, L2-I36；对外影响：public-api；需决定：是
- 文件：`src/ai/guard/ParameterGuard.ts`, `src/ai/registry/ModelDefs.ts`, `src/ai/registry/ModelRegistry.ts`, `src/ai/gateway/LLMGateway.ts`, `src/ai/shared/reliability.ts`, `src/ai/transport/LLMTransport.ts`, `src/ai/transport/ClaudeTransport.ts`, `src/ai/transport/GoogleTransport.ts`, `src/ai/transport/OpenAiTransport.ts`, `src/ai/transport/DeepSeekTransport.ts`, `src/agent/context/ContextWindow.ts`, `src/agent/service/SystemRunContextFactory.ts`, `config/agent-public-api-signatures.json`, `test/ai-provider.test.ts`, `test/ai-configuration.test.ts`, `test/transport-proxy.test.ts`, `test/structured-output-validation.test.ts`
- 改法：可先行（不依赖决定，可拆成独立小提交）：修正 ModelRegistry 头注释；ContextWindow 在 providerHint 缺失或为 auto 时改用 findByApiModelId，SystemRunContextFactory 传入 AiProvider.name。依赖决定②：删除 ParameterRule.disabledWhen 与 GuardedParams.topP/topK 及对应分支；ModelRegistry 入口归一 provider、删除无消费者查询 API；LLMGateway 并发按 provider 解析或移出公开面；Transport chat/chatStructured 统一语义或删除。
- 测试（先 RED）与同步调整：RED（可先行部分）：ALEMBIC_AI_PROVIDER=auto、模型 gemini-3-flash-preview 时 ContextWindow 预算取注册表 contextWindow 而非正则表。RED（决定后）：直接 new LLMGateway() 时 google 控制器并发为 2；跨 Transport chat 一致性用例（若保留）。同步：ai-provider.test.ts:53 夹具与 223-264 行 topP/topK 用例；transport-proxy、ai-configuration、structured-output-validation、LLMGateway.test 中直接调用 transport.chat/chatStructured 的用例。
- 风险：高：public-api 变更；直接构造 Gateway 时 Google 默认并发变化。
- 需要用户回答：（待决事项②）ParameterRule.disabledWhen 与 GuardedParams.topP/topK 是否删除？ModelRegistry 无消费者查询 API 是否删除、resolveOrCreate 对非法 provider 是否改为抛错？LLMGateway 是否保留公开？Transport 类的 chat/chatStructured 是否保留？

### 23. L2-P23 宿主 AI 就绪判定（跨仓）

- 问题：L2-I12；对外影响：cross-repo；需决定：是
- 文件：`src/ai/configuration.ts`, `../Alembic/bin/cli.ts`
- 改法：Agent 侧只补 configuration.ts:283 注释（声明投影不代表就绪）。宿主侧（需另行授权，在 ../Alembic 窗口执行）：status/health 改用 Core isAiEnvReady（先 collectAiEnv(process.env)）或已初始化容器的 getAiRuntimeStatus，'auto' 显示为“自动发现”并附就绪结论。
- 测试（先 RED）与同步调整：RED（宿主仓）：无任何 key 时 alembic health --json 的 ai 字段为 false，status 打印“未配置”；只设 ALEMBIC_AI_PROVIDER=ollama 时为就绪。Agent 侧仅注释，无测试。
- 风险：低（Agent 侧）；宿主可见输出变化。
- 需要用户回答：是否授权在 ../Alembic 修改 bin/cli.ts 的 status/health 判定？还是希望 Agent 新增与 detectProvider 同源的 configured 字段（属于待决事项②公开面扩展）？

## 4. 待决问题

- 待决事项②（公开面收窄）在本层直接影响 L2-I21、I29–I36：AiProvider 是否继续作为可被外部继承的扩展基类；summarize/_detectLanguageProfile/ApiResponse 等遗留面、两套 fallback、Gateway 单例与 probe、ModelRegistry 查询 API、Transport 类及其 chat/chatStructured、LLMGateway 是否保留公开。请给出逐项结论，L2-P21/P22 才能实施。
- 待决事项③（单宿主假设与旧宿主兼容）影响 L2-I32、I33：isMock（宿主 AiRuntimeStatus 仍读取）与 Manager embedding 兼容槽是否移除；DeepSeekProvider.supportsEmbedding 是否按显式配置取值。
- L2-I01：是否接受“agent 层压缩/截断时丢弃 continuation、ai 层身份一致时回退回传 DeepSeek reasoningContent”的方案 (a)？该包跨 agent 与 ai 两层，需总控确认由同一提交处理。
- L2-I02：probe 期限取 15s 还是 30s？是否允许 GatewayRequest 新增可选 retries 字段（公开类型扩展），还是改走 Gateway.probe 通道？
- L2-I03：是否支持标准 NO_PROXY 语义？provider 级直连值用 direct 还是 none？
- L2-I04：能否提供或授权采集真实 Gemini MAX_TOKENS 空内容响应样本，以确认 usageMetadata 字段形态？
- L2-I05：非法 maxRetries/circuitThreshold 构造期抛错（含 circuitThreshold=0 不再被改成 5）是否接受？
- L2-I10/I11：未知 provider 错误使用新 code AI_PROVIDER_UNKNOWN 还是 LLM_INVALID_REQUEST？createProvider() 在 ALEMBIC_AI_PROVIDER=auto 时改为自动发现是否接受？纯空白 key 统一报 API_KEY_MISSING 是否接受？
- L2-I12（跨仓）：是否授权在 ../Alembic 修改 bin/cli.ts 的 status/health 判定？
- L2-I20：兼容调用 id 用随机后缀还是可复现的响应序号？是否接受证据台账中兼容调用 callId 字面值变化？
- L2-I25：HTTP 408 是否视为可重试的暂时故障？
- L2-I08 的后续：对已过 retireDate 的模型，除告警外是否需要自动迁移到 migrateToId、本地拒绝，或从注册表移除（U06-F4 驳回时也建议清理 claude.ts 中两条已退役条目）？对 capabilities.toolCalling=false 的模型是否剥离 tools？
- U03-F3 已驳回，但可选改进：是否把 GatewayRequest.modelRef 注释改为“冒号前必须是已知 provider，含冒号的 Ollama 标签写成 ollama:<name:tag>”？

## 5. 未确定发现

无。本层所有发现均已核实为 confirmed 或 refuted。

## 6. 输入与证据

- 逐文件记录：`../units/U02.json`–`../units/U07.json`
- 投票记录：`../verify/U02-*`–`../verify/U07-*`（含 `--low-batch.json` 批量核实）
- 探针（审阅时临时创建）：`tmp/review-probes/U02-F01`、`U02-F02`、`U02-F04`、`U02-F05`、`U06-F1` 等，引用见各投票记录
- 机器可读结果：`L2-ai.json`（与本报告同目录）
