# L1-shared 层审阅汇总（2026-10-01）

范围：`src/shared/` 共 8 个文件（审阅单元 U01）。只读审阅，结论以当前工作区代码为准。

## 概述

L1-shared 是 AlembicAgent 最底层的厂商无关叶子层（src/shared/ 下 8 个文件约 517 行），被 agent/ai/tools 三层共同依赖，自身只依赖 node:fs/node:path 与本层 observers，无反向依赖，分层契约正确；本层导出均不在 config/agent-public-api-signatures.json 冻结清单内（ai 层 AiProvider.extractJSON 方法与 ai/shared/structuredOutput 兼容再导出是唯一对外延伸）。生命周期原语（operation/concurrency/observers）总体稳健，上一轮修复均已生效。核实后确认 10 条发现（F6 被驳回），按根因合并为 9 个问题：最重要的是 runOperation 期限超时不带 TimeoutError 原因，使仓内所有运行/阶段期限下的工具回执被记为 aborted（中）；extractJSON 所有失败与“完整但坏”的数组回收都没有可区分的诊断（中）；SOUL.md 人格在生产中永远静默缺失（中，跨仓待决）。其余为正则回退的平方复杂度、symlink 根误拒、无标记截断、注释漂移、裸 catch 与共享原语测试缺口（低）。修复组织为 9 个可独立提交的包：先补共享原语特征测试，再修取消原因契约，再修结构化输出诊断与性能，最后处理路径、截断与人格资源；其中 4 个包涉及宿主可见行为或跨仓，需要用户决定。

## 模块地图

| 模块 | 文件 | 职责 | 对外接口 | 消费者 | 依赖 | 健康度 |
|---|---|---|---|---|---|---|
| 异步生命周期原语（期限/取消/并发/观察隔离） | `src/shared/operation.ts`<br>`src/shared/concurrency.ts`<br>`src/shared/observers.ts` | 为单次异步操作确定唯一终态（ok/timeout/aborted/error）并向内传播取消；提供进程内 FIFO 并发闸门；隔离观察者/诊断回调的同步抛错与异步拒绝。不拥有默认期限、重试、熔断、排队诊断与结果解释策略。 | runOperation(operation(signal), {abortSignal?, timeoutMs?}) → Promise<OperationResult<T>>（从不拒绝）；OperationOptions/OperationResult 类型；createLimit(concurrency) → LimitFunction（非正整数抛 RangeError）；observeSafely(operation, onFailure)；isThenable(value)。 | ai：LLMTransport.runRequest、AiProvider、LLMGateway、reliability/concurrency/schemaValidation、ProviderUsageTracker、AiProviderManager；agent：AgentRuntime（整次执行期限）、PipelineStrategy 与 pipeline/attempt（阶段期限）、AgentEventBus、AgentService、MemoryReadPolicy、FanOutStrategy 与 AgentRunCoordinator（并发闸门）、memory/context/evidence/evaluation 诊断隔离；tools：graph、submitEvidenceExpansion、knowledge/*、code、schemaQuery、OutputCompressor；本层 structuredOutput。宿主 ../Alembic 不直接使用。 | 无（纯语言原语） | minor-issues |
| LLM 结构化输出容错解析 | `src/shared/structuredOutput.ts` | 从模型自由文本中定位 JSON 外层边界、做字符串感知的尾逗号修复，并在数组模式下回收截断前已完成的条目（字符深度追踪 + 正则回退）。不做 schema 校验（由 ai/shared/schemaValidation 负责）。 | extractJSON(text, openChar='{', closeChar='}', onLog?) → unknown（失败返回 null）；repairTruncatedArray(text, onLog?) → unknown[] \| null；StructuredLogFn 类型。经 src/ai/shared/structuredOutput.ts 兼容再导出，并由公开方法 AiProvider.extractJSON 间接暴露。 | src/ai/gateway/LLMGateway.ts:220（chatStructured 无 schema 路径）、src/ai/AiProvider.ts:566（extractJSON/chatWithStructuredOutput/summarize）、src/agent/tasks/AgentTaskHandlers.ts:278（Guard 修复建议，数组模式）、src/tools/runtime/handlers/submitEvidenceExpansion.ts:335（风格修复）。宿主 ../Alembic/lib/http/routes/candidates.ts 与 recipe-pipeline GenerateRefine 经 chatWithStructuredOutput 间接到达。 | src/shared/observers.ts（onLog 隔离） | needs-fix |
| 项目根路径约束 | `src/shared/projectPath.ts` | Agent 文件端口的根目录约束：词法包含预检查 + realpath（含最近已存在祖先）包含检查，拒绝悬空 symlink；不提供原子 TOCTOU 防护。 | resolveProjectPath(projectRoot, filePath, allowMissing=false) → {absolute(realpath 后), relative(相对 realRoot)}；越界抛 'Access denied: path is outside project root'，悬空 symlink 抛 'unresolved symbolic link'，其他 fs 错误原样抛出。 | tools：code.ts（读/搜/结构/写）、terminal.ts:340（cwd）、submitEvidenceExpansion.ts:92、recipeAuthoringGate.ts:98、knowledge/sources.ts:41；agent：evaluation/MiningJudge.ts:99、evaluation/analysisArtifact.ts:296。 | node:fs、node:path | minor-issues |
| Token 近似估算与预算裁剪 | `src/shared/tokenUtils.ts` | 提供 CJK 加权的逐码点 token 估算、长度/3.5 快速估算，以及按加权口径、Unicode 安全、后缀计入预算的截断。不拥有真实 tokenizer。 | estimateTokens(text) → number；estimateTokensFast(text) → number；truncateToTokenBudget(text, tokenBudget, suffix?) → string。 | agent/memory（MemoryPrompt、MemoryCoordinator、SessionStore、MemoryRetriever、ActiveContext）、agent/context（ConversationStore:329/378、ContextWindow:856-865 用 Fast 版）、agent/runtime/LLMInputMeasurement.ts:50。 | 无 | minor-issues |
| 稳定序列化键 | `src/shared/serialization.ts` | 为会话缓存/比较生成稳定字符串键（对象键排序、数组保序、Set/Map 支持）；文件头明确不用于 Core 权威收据哈希。 | stableStringify(value: unknown) → string（undefined/函数/symbol 原语实际返回 undefined；循环引用栈溢出、BigInt 抛 TypeError）。 | agent/memory/SessionStore.ts:651/697、agent/runtime/toolPipeline/duplicateCache.ts:135 与 accessGates.ts:29、agent/context/exploration/SignalDetector.ts:205、agent/strategies/pipeline/attempt.ts:46、ai/transport/sdkContext.ts:39（先 JSON 往返）。 | 无 | healthy |
| 包资源定位（人格资源） | `src/shared/packageAssets.ts` | 模块加载时向上查找 name 为 @alembic/agent 的 package.json，导出 Agent 包根 PACKAGE_ROOT，供包内提示/人格资源定位。 | PACKAGE_ROOT: string（import 期同步计算，最多上溯 10 级，找不到在 import 期抛 Error）。 | 仅 src/tools/runtime/toolsets/Conversation.ts:37（拼接 SOUL.md 默认路径）。宿主 ../Alembic/lib/shared/package-assets.ts 是独立实现，不消费本文件。 | node:fs、node:path | needs-fix |

### 模块备注

- **异步生命周期原语（期限/取消/并发/观察隔离）**：operation.ts:57 超时分支 abort 不带原因，内层 signal.reason 为 AbortError，而 terminal.ts:231/code.ts:299 以 reason.name==='TimeoutError' 识别期限，全仓没有 TimeoutError 生产者（U01-F1）。concurrency/observers 健康，但 FIFO、峰值、失败释放与 observeSafely 各分支无直接单测（U01-F11）。命名上与 src/ai/shared/concurrency.ts（resolveConcurrency）及 AgentRunCoordinator.ts:274 私有 resolveConcurrency 同名不同职责。
- **LLM 结构化输出容错解析**：所有 null 出口无日志（U01-F3）；结构完整但含坏元素的数组被当作截断回收、静默丢尾且日志误称截断（U01-F5）；正则回退对每个候选整段重扫并 JSON.parse，平方复杂度同步阻塞（U01-F4，核实降为 low）；文件头仍称“去 markdown 围栏”“逐字迁移、不改策略”（U01-F9）；两处裸 catch（U01-F10 的一部分）。
- **项目根路径约束**：词法预检查先于 realpath 权威检查，projectRoot 为 symlink 时拒绝指向根内真实位置的绝对路径，包括本函数自己返回的 absolute（U01-F7，安全方向的误拒）。terminal.ts:335-338 另有一份重复的词法检查。悬空 symlink 分支无测试（U01-F11）。
- **Token 近似估算与预算裁剪**：预算小于截断说明时静默去掉标记，返回无标记残片；NaN 预算静默清空（U01-F8）。仓内并存三套估算口径（本文件两套 + tools/kernel/registry.ts:344 的 length/4 且属公开面），对 CJK 内容工具输出上限与压缩阈值系统性低估；上一轮台账记为有意的不同近似，本轮不作为缺陷。
- **稳定序列化键**：U01-F6（Date/类实例折叠为 {}、Map 用 localeCompare）经核实被驳回：全部调用方输入来自模型 JSON 或已先做 JSON 往返，作用域由文件头限定。遗留：src/agent/runtime/PcvNodeEvidenceRecorder.ts:1600-1612 有一份私有重复实现用于 shortHash；直接单测缺失（U01-F11）。
- **包资源定位（人格资源）**：唯一用途是定位 SOUL.md，但 Agent 包根没有 SOUL.md、package.json files 只含 dist/README，AgentRuntimeBuilder 也不传 soulPath，Conversation 人格在生产中永远静默缺失（U01-F2，跨仓待决）。裸 catch {} 吞掉 package.json 读取/解析错误（U01-F10）。一个可选资源的定位失败会在 import 期阻断整个 tools/runtime 导入链。

## 职责调整建议

- 取消原因约定应以 src/shared/operation.ts 为唯一来源：期限→TimeoutError、父取消→原 reason；terminal.ts:227-234 与 code.ts:298-302 两份相同的 TimeoutError 判断建议改为复用 operation.ts 导出的内部辅助函数（如 isDeadlineAbort），避免约定再次分裂。
- packageAssets.ts 放在 shared 但唯一消费者是 tools 层 Conversation，且它定位的资源在本包不存在；人格资源归属决定后，应要么由宿主注入路径（PACKAGE_ROOT 可删除），要么让资源真正随包发布，不应保留“为一个不存在的文件在 import 期强制定位包根”的现状。
- 项目根约束逻辑在 terminal.ts resolveTerminalCwd 中重复了一份词法检查，应完全委托 shared/projectPath.resolveProjectPath，保证所有文件端口只有一份边界语义。
- src/ai/shared/structuredOutput.ts 只是兼容再导出，LLMGateway/AiProvider 经它导入而 submitEvidenceExpansion 直接用 #shared；若待决事项②公开面收窄确认没有外部消费者依赖 ai 子路径下的 extractJSON/repairTruncatedArray，可让 ai 层直接导入 #shared 并按删除规则移除再导出。
- src/agent/runtime/PcvNodeEvidenceRecorder.ts:1600-1612 有私有 stableStringify 重复实现（用于 sha1 shortHash）；评估改为复用 shared/serialization 前需确认 shortHash 是否被持久化或跨进程比较（输出可能变化）。
- Token 估算三套口径并存（shared estimateTokens、estimateTokensFast、tools/kernel/registry.ts:344 的 length/4 且属公开面），对 CJK 内容工具输出上限与压缩阈值系统性低估；上一轮台账记为有意近似，统一需兼容证据并依赖待决事项②。
- 命名：src/shared/concurrency.ts（createLimit）、src/ai/shared/concurrency.ts（resolveConcurrency）与 AgentRunCoordinator.ts:274 私有 resolveConcurrency 同名不同职责，建议后者改名为 resolveChildConcurrency 或加注释。
- 导入写法不一致：多数用 '#shared/xxx.js'，少数（FanOutStrategy、AgentRunCoordinator、LLMTransport、MiningJudge、Conversation、ConversationStore、ContextWindow）用相对路径；建议统一为 #shared 子路径以减少 layer-contract 维护面（纯内部整理，可随相关包顺带）。

## 已确认问题清单

| ID | 严重度 | 标题 | 发现 | 对外影响 | 需决定 |
|---|---|---|---|---|---|
| L1-I1 | medium | runOperation 期限超时不携带 TimeoutError 原因，工具层把运行/阶段期限一律记为 aborted | U01-F1 | visible | 是 |
| L1-I2 | medium | extractJSON 不区分也不记录失败/降级原因：失败一律静默返回 null，完整但含坏元素的数组被当作截断回收并静默丢尾 | U01-F3, U01-F5 | internal | 是 |
| L1-I3 | low | 截断数组正则回退对每个候选位置整段重做尾逗号修复与 JSON.parse，平方复杂度同步阻塞事件循环 | U01-F4 | internal | 否 |
| L1-I4 | medium | SOUL.md 人格资源在 Agent 包内不存在，Conversation 人格段在生产中永远静默缺失 | U01-F2 | cross-repo | 是 |
| L1-I5 | low | projectRoot 为 symlink 时词法预检查误拒指向根内真实位置的绝对路径（包括函数自身返回的 absolute） | U01-F7 | visible | 是 |
| L1-I6 | low | truncateToTokenBudget 在预算小于截断说明时静默去掉标记，NaN 预算静默清空 | U01-F8 | internal | 否 |
| L1-I7 | low | structuredOutput 文件头与 LLMGateway 注释仍声称“去 markdown 围栏”“逐字迁移、不改策略”，与实现相反 | U01-F9 | none | 否 |
| L1-I8 | low | packageAssets 用裸 catch {} 吞掉 package.json 读取/解析失败，违反 catch (err: unknown) 规则且最终错误无原因 | U01-F10 | internal | 否 |
| L1-I9 | low | 共享原语缺少直接单测：createLimit 峰值/FIFO/失败释放、observeSafely 各分支、stableStringify 语义、悬空 symlink 分支 | U01-F11 | none | 否 |

### L1-I1　runOperation 期限超时不携带 TimeoutError 原因，工具层把运行/阶段期限一律记为 aborted

- 严重度：medium；发现：U01-F1；对外影响：visible
- 涉及文件：`src/shared/operation.ts`, `src/tools/runtime/handlers/terminal.ts`, `src/tools/runtime/handlers/code.ts`
- 根因：取消原因约定没有单一来源：src/shared/operation.ts:57 超时分支调用 finish({status:'timeout'}, true) 不传 reason，:44 controller.abort(undefined) 使内层 signal.reason 成为 DOMException AbortError；而 src/tools/runtime/handlers/terminal.ts:231 与 code.ts:299 依赖 AbortSignal.timeout 的约定（reason.name==='TimeoutError'）区分超时。全仓 src 没有任何 TimeoutError 生产者，AgentRuntime.ts:369 整次执行期限与 pipeline/attempt.ts:105、PipelineStrategy.ts:734 阶段期限经 reactLoop → toolPipeline/runtimeBridge.ts:83 传入工具 ctx.abortSignal 时，工具回执与运行层给出相互矛盾的终态。
- 修复：在 operation.ts 超时分支传入与 AbortSignal.timeout 同名的原因：finish({ status: 'timeout' }, true, new DOMException('Operation deadline exceeded', 'TimeoutError'))；OperationResult 形状不变，父取消仍原样透传父 reason。terminal/code 的判断不需要改（Node 中 DOMException instanceof Error 为 true）。已核对 LLM 链：LLMTransport.runRequest 在 aborted 时用 createLlmAbortError(TimeoutError) 包成 name=AbortError、cause=TimeoutError 的错误，errorClassify:64 与 AgentRuntime#handleAiError（按 signal.aborted 判断）均不受影响。可选：在 operation.ts 导出 isDeadlineAbort(signal) 供 terminal/code 复用，消除两处重复判断（shared 内部导出，不入公开面）。
- 待决问题：运行/阶段期限到达时，正在执行的 terminal 命令与 code.search 回执 status 将由 'aborted' 改为 'timeout'（runtime 层已记录 runtime_timeout，此改动使两层一致）。宿主或 Dashboard 是否有按工具回执 'aborted' 统计期限取消的消费方？可以接受这一宿主可见的状态更正吗？

### L1-I2　extractJSON 不区分也不记录失败/降级原因：失败一律静默返回 null，完整但含坏元素的数组被当作截断回收并静默丢尾

- 严重度：medium；发现：U01-F3, U01-F5；对外影响：internal
- 涉及文件：`src/shared/structuredOutput.ts`
- 根因：src/shared/structuredOutput.ts 的 extractJSON 没有“失败原因”概念：:38-45 空文本/无起始符、:61 常规解析失败（裸 catch）、:70 对象模式最终 null、:122 修复失败都不调用 onLog；数组模式下 :67 无论 end>start（结构完整但内容坏）还是真正截断都进入 repairTruncatedArray，tryRepairAt:201 日志固定写“from truncated response”，不带原因、回收条数之外的丢弃信息。上层 LLMGateway.chatStructured、AiProvider.chatWithStructuredOutput/summarize、AgentTaskHandlers Guard 建议（|| []）把 null 或部分数组当作正常结果，违反“降级必须有可定位诊断”规则，并把排查方向误导到调大 maxTokens。
- 修复：最小修复（不改返回值与 AiProvider.extractJSON 公开签名）：在 extractJSON 内记录失败原因 empty | no_open_char | boundary_invalid | malformed_complete | truncated | repair_failed，在每个 null 出口经 observeSafely 调用 onLog('warn', '[extractJSON] parse_failed reason=… open=… length=…')，不输出模型原文；把 end>start 作为内部参数传给修复路径（用内部函数承接，不改 repairTruncatedArray 导出签名），回收成功日志带 reason、recoveredItems、droppedChars。两处裸 catch 改为 catch (err: unknown) 并把错误类别计入 reason。是否在 malformed_complete 时继续返回部分数组属于解析策略变更，单列为待决包。
- 待决问题：日志部分可直接实施。另需决定：当模型返回结构完整（有闭合 ]）但某元素格式错误的数组时，extractJSON 应继续回收坏元素之前的部分条目（现状，调用方无法感知结果不完整），还是返回 null 让调用方按失败处理，或改为跳过坏元素回收其后的有效条目？

### L1-I3　截断数组正则回退对每个候选位置整段重做尾逗号修复与 JSON.parse，平方复杂度同步阻塞事件循环

- 严重度：low；发现：U01-F4；对外影响：internal
- 涉及文件：`src/shared/structuredOutput.ts`
- 根因：src/shared/structuredOutput.ts:171-188 repairByRegexFallback 收集全部 `}` 候选并从后往前逐个 tryRepairAt，每次对整段前缀运行逐字符 result+= 与逐逗号正则的 stripTrailingCommas 再 JSON.parse，成本 O(候选数 × 文本长度)；首个元素含未转义引号时所有候选都失败，最终仍返回 null 且无日志。核实探针：250 元素/116KB 约 158ms，1500 元素/130KB 约 1.9s（单元记录），核实将严重度降为 low。
- 修复：给回退设预算（例如只尝试最后 32 个候选或累计解析字节上限），超出时经 onLog 打 '[extractJSON] repair_budget_exhausted candidates=<n> length=<len>' 后返回 null；stripTrailingCommas 改为片段 slice + join、用字符比较代替 /\s/u，或先对全文做一次逗号修复再按候选位置切片。成功路径回收结果保持不变。

### L1-I4　SOUL.md 人格资源在 Agent 包内不存在，Conversation 人格段在生产中永远静默缺失

- 严重度：medium；发现：U01-F2；对外影响：cross-repo
- 涉及文件：`src/shared/packageAssets.ts`, `src/tools/runtime/toolsets/Conversation.ts`, `src/agent/service/AgentRuntimeBuilder.ts`
- 根因：Conversation 从宿主仓库抽取到 AlembicAgent 时（6abf132），PACKAGE_ROOT 的含义从“Alembic 宿主根”变成“@alembic/agent 包根”，但 SOUL.md 留在 ../Alembic 根；AlembicAgent 根没有 SOUL.md，package.json files 只含 dist/README，AgentRuntimeBuilder.#getCapabilityOpts（:116-121）不传 soulPath，宿主 lib/bin 也无 soulPath 引用。Conversation.ts:37-44 对缺失与读取失败都静默置 null（且是裸 catch），无日志或诊断；同时 packageAssets 在 import 期找不到包根会抛错，使一个可选资源能阻断 tools/runtime 导入链。
- 修复：分两步：（a）Agent 内部可先做：Conversation 在 SOUL 缺失/读取失败时输出一条可定位诊断（soulPath 来源 default|option、exists、错误类别，不含内容），catch 改为 catch (err: unknown)；PACKAGE_ROOT 可选改为惰性求值（不在冻结清单内）。（b）资源归属依赖用户决定：方案 A 宿主经 AgentRuntimeBuilder sharedOpts 传入 soulPath、Agent 在 #getCapabilityOpts 透传（新增可选字段，需 ../Alembic 配合）；方案 B 把 SOUL.md 纳入 Agent 包并加入 package.json files（内容归属迁到 Agent，注意 Core isOwnDevRepo 以 SOUL.md 作为开发仓标记）。
- 待决问题：Conversation 的 SOUL.md 人格资源归属哪里：A）继续由宿主 ../Alembic 维护，由宿主经 AgentRuntimeBuilder 传入 soulPath；B）迁入 AlembicAgent 包随包发布；C）确认生产对话不需要人格段，删除 SOUL 加载与 PACKAGE_ROOT？该决定与待决事项③（单宿主假设）相关。

### L1-I5　projectRoot 为 symlink 时词法预检查误拒指向根内真实位置的绝对路径（包括函数自身返回的 absolute）

- 严重度：low；发现：U01-F7；对外影响：visible
- 涉及文件：`src/shared/projectPath.ts`, `src/tools/runtime/handlers/terminal.ts`
- 根因：src/shared/projectPath.ts:13-15 在 realpath 权威检查（:21-22）之前用词法根做包含检查，而成功时返回 realpath 后的 absolute；src/tools/runtime/handlers/terminal.ts:335-338 resolveTerminalCwd 在调用 resolveProjectPath 之前还有一份同样的词法检查，:340 返回 realpath 后的 cwd。模型回传该 cwd 或真实绝对路径时被判为越界并反复重试。方向是误拒，不放行越界；macOS /var→/private/var、/tmp→/private/tmp 是现实场景。
- 修复：resolveProjectPath 中词法检查失败时不立即抛错，继续走 realpath（含最近存在祖先）分支，以 realRoot 包含检查为唯一权威（词法检查仅作为成功的快速路径或直接移除）；terminal.ts resolveTerminalCwd 删除重复的词法检查，直接委托 resolveProjectPath 并保留错误文本格式。
- 待决问题：是否同意把项目根约束改为“realpath 包含检查为唯一权威、词法预检查不再单独拒绝”？效果是 symlink 根下传入真实绝对路径（含工具自己返回的 cwd）不再被误拒，越界路径仍被拒；这会放宽一处安全边界的前置检查，属宿主可见行为变化。

### L1-I6　truncateToTokenBudget 在预算小于截断说明时静默去掉标记，NaN 预算静默清空

- 严重度：low；发现：U01-F8；对外影响：internal
- 涉及文件：`src/shared/tokenUtils.ts`
- 根因：src/shared/tokenUtils.ts:29 后缀估算（默认约 7 token）超过预算时直接用空 footer，返回无标记残片；:28 非有限且非 Infinity 的预算（NaN/-Infinity）按 0 处理返回空串，无任何信号。ConversationStore.ts:374-379 在 remaining 只剩几 token 时会对最近一条消息截断，模型看到半句无标记内容。
- 修复：后缀放不下时退化为最短标记 '…'（1 token），连 1 token 都不够时返回空串而不是无标记残片；NaN 预算视为编程错误抛 RangeError（实施前先审计 ConversationStore/MemoryPrompt/MemoryCoordinator/SessionStore 的预算来源，确认不会产生 NaN；若可能产生，在调用方修正并记录诊断）。函数签名不变。

### L1-I7　structuredOutput 文件头与 LLMGateway 注释仍声称“去 markdown 围栏”“逐字迁移、不改策略”，与实现相反

- 严重度：low；发现：U01-F9；对外影响：none
- 涉及文件：`src/shared/structuredOutput.ts`, `src/ai/gateway/LLMGateway.ts`
- 根因：注释未随字符串感知尾逗号修复与“只截取外层边界、不全局去围栏”的策略更新：structuredOutput.ts:8、:13-14 与 src/ai/gateway/LLMGateway.ts:202。
- 修复：文件头改为当前策略：定位首个开符与最后闭符边界 → 字符串感知尾逗号修复 → 失败时（仅数组）回收截断前已完成条目；删除“逐字迁移、不改变策略”；onLog 参数注释改为“修复与失败都会打 warn”（随 L1-I2）；同步修改 LLMGateway.ts:202。纯注释。

### L1-I8　packageAssets 用裸 catch {} 吞掉 package.json 读取/解析失败，违反 catch (err: unknown) 规则且最终错误无原因

- 严重度：low；发现：U01-F10；对外影响：internal
- 涉及文件：`src/shared/packageAssets.ts`
- 根因：src/shared/packageAssets.ts:22-24 无绑定 catch 静默跳过损坏或无权限（EACCES）的祖先 package.json，最终只抛 'Could not locate package root'，丢失失败层级与原因。structuredOutput.ts:61/:207 的两处裸 catch 在 L1-I2 中一并处理。
- 修复：改为 catch (err: unknown)，记录最后一次失败的路径与错误，在最终 throw new Error('…', { cause }) 中携带；因在模块加载期执行，不引入 logger 依赖。成功路径行为不变。

### L1-I9　共享原语缺少直接单测：createLimit 峰值/FIFO/失败释放、observeSafely 各分支、stableStringify 语义、悬空 symlink 分支

- 严重度：low；发现：U01-F11；对外影响：none
- 涉及文件：`test/shared-ai-utils.test.ts`
- 根因：test/shared-ai-utils.test.ts:96-107 只测 createLimit 非法参数；test/ 中无 observeSafely/isThenable/stableStringify 直接引用；projectPath.ts:28-30 悬空 symlink 分支无断言。这些原语被 40+ 文件依赖，回归（如任务拒绝不释放槽位导致 FanOut 挂起、onFailure 抛错逃逸、悬空 symlink 放行写到项目外）不会被现有测试捕获。
- 修复：新增特征测试（对当前代码应为 GREEN）：createLimit 峰值并发等于 limit、FIFO 顺序、任务同步抛错/异步拒绝后槽位释放且队列继续；observeSafely 的 then getter 抛错、onFailure 同步抛错与异步拒绝不产生 unhandledRejection；stableStringify 键序无关、数组保序；resolveProjectPath(root, 'dangling', true) 对悬空 symlink 抛 'unresolved symbolic link'。

## 未纳入的发现

- U01-F6（stableStringify 对 Date/类实例/toJSON 折叠、Map 用 localeCompare）：核实为 **refuted**——机制属实但全部 6 个调用方输入来自模型 JSON 或已先 JSON 往返，文件头已把契约限定为会话缓存键，不可达。不进入问题清单。
- uncertain：无。
- U01-F4 核实后由 medium 降为 low（250 元素/116KB 约 158ms，仅极端大输入才达秒级）。

## 修复包顺序

| 顺序 | 包 | 问题 | 对外影响 | 需决定 |
|---|---|---|---|---|
| 1 | L1-P1 共享原语特征测试基线 | L1-I9 | none | 否 |
| 2 | L1-P2 runOperation 期限超时携带 TimeoutError 原因 | L1-I1 | visible | 是 |
| 3 | L1-P3 extractJSON 失败与修复原因诊断、裸 catch 与注释更正 | L1-I2, L1-I7 | internal | 否 |
| 4 | L1-P4 截断数组正则回退加预算并去除平方开销 | L1-I3 | internal | 否 |
| 5 | L1-P5 结构完整但含坏元素数组的回收策略（待决） | L1-I2 | visible | 是 |
| 6 | L1-P6 truncateToTokenBudget 截断标记保底与非法预算 | L1-I6 | internal | 否 |
| 7 | L1-P7 项目根约束以 realpath 为唯一权威（symlink 根误拒） | L1-I5 | visible | 是 |
| 8 | L1-P8 packageAssets 错误原因保留与 Conversation SOUL 缺失诊断（Agent 内部部分） | L1-I8, L1-I4 | internal | 否 |
| 9 | L1-P9 SOUL.md 人格资源归属接线（跨仓待决） | L1-I4 | cross-repo | 是 |

### 1. L1-P1　共享原语特征测试基线

- 问题：L1-I9；对外影响：none
- 文件：`test/shared-ai-utils.test.ts`
- 改法：仅新增测试，锁定后续包要修改的原语的现有契约：createLimit（峰值=limit、FIFO、同步抛错/异步拒绝释放槽位）、observeSafely/isThenable（then getter 抛错、onFailure 同步抛错与异步拒绝被吞、无 unhandledRejection）、stableStringify（键序无关、数组保序）、resolveProjectPath 悬空 symlink + allowMissing 分支。不改 src。
- 测试（RED 与同步调整）：这些是特征测试，对当前代码应全部 GREEN；用 process.on('unhandledRejection') 计数断言 observeSafely 无逃逸。运行 npx vitest run test/shared-ai-utils.test.ts。无需调整现有测试。
- 风险：极低；symlink 用例需用临时目录并在 afterEach 清理，Windows 以外平台运行。

### 2. L1-P2　runOperation 期限超时携带 TimeoutError 原因

- 问题：L1-I1；对外影响：visible
- 文件：`src/shared/operation.ts`, `test/shared-ai-utils.test.ts`, `test/runtime-terminal-safety.test.ts`
- 改法：operation.ts:57 改为 finish({ status: 'timeout' }, true, new DOMException('Operation deadline exceeded', 'TimeoutError'))，并补简体中文注释说明与 AbortSignal.timeout 对齐、供工具层区分期限与用户取消。:28 timeout<=0 早返回不创建 signal，无需改。可选：导出 isDeadlineAbort(signal) 并让 terminal.ts:227-234、code.ts:298-302 复用（同一提交或后续小提交）。
- 测试（RED 与同步调整）：RED：shared-ai-utils 新增“超时后内层 signal.reason.name === 'TimeoutError'”与“父取消仍原样透传父 reason”（后者已有 :42 用例）；runtime-terminal-safety 新增一条经 runOperation 期限（而非手工 fixture reason，现有 :103/:223 用手工 TimeoutError）运行 terminal，断言 resultStatus==='timeout'。回归：npx vitest run test/shared-ai-utils.test.ts test/runtime-terminal-safety.test.ts test/tool-system.test.ts test/agent-lifecycle.test.ts test/LLMGateway.test.ts test/pipeline-outcome-abandoned.test.ts test/ExplorationStrategies.test.ts；若有用例在期限场景下断言工具回执 'aborted'，按新语义改为 'timeout'。
- 风险：低。已核对 LLM 链：createLlmAbortError 对非 AbortError 原因包装为 name=AbortError、cause=TimeoutError，errorClassify 与 AgentRuntime#handleAiError 以 signal.aborted 为准，不会把期限当作可重试错误。剩余风险是未经 throwIfLlmCancelled 的原始 fetch 拒绝（name=TimeoutError）在不传 signal 的路径上不被识别为 abort，实施时需 grep 确认。
- 待决问题：运行/阶段期限触发的工具回执 status 由 'aborted' 更正为 'timeout'，宿主/Dashboard 是否有依赖旧值的统计或展示？是否接受这一宿主可见更正？

### 3. L1-P3　extractJSON 失败与修复原因诊断、裸 catch 与注释更正

- 问题：L1-I2, L1-I7；对外影响：internal
- 文件：`src/shared/structuredOutput.ts`, `src/ai/gateway/LLMGateway.ts`, `test/shared-ai-utils.test.ts`
- 改法：引入内部失败原因（empty/no_open_char/boundary_invalid/malformed_complete/truncated/repair_failed），每个 null 出口经 observeSafely 打 warn（只含 reason/open/length，不含模型原文）；end>start 作为内部参数传入修复路径，成功回收日志改为带 reason、recoveredItems、droppedChars；:61/:207 两处 catch 改为 catch (err: unknown)。返回值不变（malformed_complete 仍回收部分数组，策略变更见 L1-P5）。同一提交更新文件头、onLog 参数注释与 LLMGateway.ts:202 注释。
- 测试（RED 与同步调整）：RED：`{"a":1}\n说明：字段 {a}` 与 `建议如下 [见下]:\n[{"a":1}]` 返回 null 且 onLog 收到 reason=boundary_invalid 的 warn；无起始符文本收到 reason=no_open_char；结构完整含坏元素数组日志含 reason=malformed_complete、recoveredItems=1；真实截断数组日志含 reason=truncated；日志不含输入原文。同步调整：shared-ai-utils.test.ts:109-190 中若断言旧日志文本“from truncated response”需更新；SubmitEvidenceExpansion.test.ts 若统计 onLog 次数需复核（submitEvidenceExpansion.ts:401 已有 [style-repair] 日志，会多一条 warn）。
- 风险：低；仅新增日志，若宿主把 warn 计入告警，噪声会增加（失败本身就应可见）。

### 4. L1-P4　截断数组正则回退加预算并去除平方开销

- 问题：L1-I3；对外影响：internal
- 文件：`src/shared/structuredOutput.ts`, `test/shared-ai-utils.test.ts`
- 改法：repairByRegexFallback 只尝试最后 N（建议 32）个候选或设累计解析字节上限，超出时打 '[extractJSON] repair_budget_exhausted candidates=<n> length=<len>'（复用 L1-P3 的原因通道）后返回 null；stripTrailingCommas 改为片段 slice + join 并用字符比较判断空白；或先对全文一次性修复逗号再按候选切片。
- 测试（RED 与同步调整）：RED：构造 1500 元素、首元素含未转义引号、末尾截断的约 130KB 数组，断言 extractJSON 在宽松上限（如 300ms）内返回 null 并收到 repair_budget_exhausted 日志；现有截断回收与尾逗号用例（shared-ai-utils.test.ts:109-190）保持 GREEN，证明成功路径结果不变。
- 风险：低；预算过小可能让“坏元素在最后 N 个之前、可回收前缀很长”的极端输入从部分回收变成 null，需在注释说明取舍并记录日志。

### 5. L1-P5　结构完整但含坏元素数组的回收策略（待决）

- 问题：L1-I2；对外影响：visible
- 文件：`src/shared/structuredOutput.ts`, `src/agent/tasks/AgentTaskHandlers.ts`, `test/shared-ai-utils.test.ts`
- 改法：依赖用户决定：选项 1 保持部分回收（仅靠 L1-P3 日志可见）；选项 2 malformed_complete 时返回 null，由调用方（Guard 建议等）按失败处理；选项 3 跳过坏元素、回收其后仍可解析的条目。选定后只改 extractJSON 的 malformed_complete 分支，并在调用方补“部分结果/失败”的诊断。
- 测试（RED 与同步调整）：RED 按所选策略编写：例如选项 2 断言 `[{"v":"1"},{"v":"say "hi""},{"v":"3"}]` 返回 null；选项 3 断言返回第 1、3 项。同步复核 test/structured-output-validation.test.ts 与 Guard 建议相关测试。
- 风险：中；改变 Guard 修复建议等调用方可见的条目数量。
- 待决问题：模型返回结构完整但某元素格式错误的 JSON 数组时，应部分回收（现状）、整体视为失败返回 null，还是跳过坏元素回收其余条目？

### 6. L1-P6　truncateToTokenBudget 截断标记保底与非法预算

- 问题：L1-I6；对外影响：internal
- 文件：`src/shared/tokenUtils.ts`, `test/shared-ai-utils.test.ts`, `test/ActiveContext.test.ts`
- 改法：后缀放不下时退化为 '…'，连 1 token 都放不下时返回空串；NaN 预算抛 RangeError（实施前审计 ConversationStore/MemoryPrompt/MemoryCoordinator/SessionStore 的预算计算，确认均为有限数或 Infinity）。补简体中文注释说明“无标记残片会被模型当作完整消息”的理由。
- 测试（RED 与同步调整）：RED：truncateToTokenBudget('a'.repeat(100), 3) 结果以 '…' 结尾或为空串、绝不返回无标记残片；truncateToTokenBudget('x', NaN) 抛 RangeError；预算 Infinity 原样返回。同步调整 ActiveContext.test.ts:348/439 等对极小预算输出的期望；memory-context.test.ts 在本机因 better-sqlite3 ABI 不可运行，需在 Node 22 环境复核。
- 风险：低；极小预算下输出更短。若审计发现某调用方可能产生 NaN，抛错会把静默清空变成运行失败，需先修调用方。

### 7. L1-P7　项目根约束以 realpath 为唯一权威（symlink 根误拒）

- 问题：L1-I5；对外影响：visible
- 文件：`src/shared/projectPath.ts`, `src/tools/runtime/handlers/terminal.ts`, `test/tool-runtime-contract.test.ts`, `test/runtime-terminal-safety.test.ts`
- 改法：resolveProjectPath 词法检查不再单独拒绝，继续走 realpath（含最近存在祖先）分支，以 realRoot 包含检查为权威；terminal.ts resolveTerminalCwd 删除 :335-338 的重复词法检查，直接委托 resolveProjectPath 并保持 'cwd must be within project root' 错误文本。
- 测试（RED 与同步调整）：RED：symlink 根（root=link→real）下传入 real/src/a.ts 的绝对路径成功并返回 realpath；terminal 以上一次返回的 realpath cwd 再次调用成功。安全回归：指向根外的有效 symlink、../ 越界、悬空 symlink（L1-P1 已加）仍被拒；现有 tool-runtime-contract.test.ts:1071-1160、runtime-terminal-safety.test.ts:257 保持 GREEN。
- 风险：中低；放宽的是前置检查，权威检查不变，但属于安全边界改动，需重点评审 allowMissing 分支对词法越界但缺失路径的处理（应在最近存在祖先 realpath 落在根外时拒绝）。
- 待决问题：是否同意项目根约束改为 realpath 包含检查为唯一权威、删除 terminal 的重复词法检查？这会让 symlink 根下真实绝对路径不再被误拒，越界仍被拒。

### 8. L1-P8　packageAssets 错误原因保留与 Conversation SOUL 缺失诊断（Agent 内部部分）

- 问题：L1-I8, L1-I4；对外影响：internal
- 文件：`src/shared/packageAssets.ts`, `src/tools/runtime/toolsets/Conversation.ts`
- 改法：packageAssets：catch (err: unknown)，记录最后失败路径与错误，最终 throw new Error(..., { cause })。Conversation：读取 SOUL 的 catch 改为 catch (err: unknown)；缺失或读取失败时产生一条可定位诊断（soulPath 来源 default|option、exists、错误类别，不含内容）。Conversation 目前没有 logger，需在实施时核实 builder 传入的 container 是否能解析 logger；若不能，把 soul 状态作为能力诊断字段暴露，避免为此新增公开参数。PACKAGE_ROOT 惰性求值为可选项。
- 测试（RED 与同步调整）：RED：模拟祖先 package.json 无法解析时最终 Error 带 cause；Conversation 以不存在的 soulPath 构造时诊断记录 source=option、exists=false；默认路径（Agent 包根无 SOUL.md）记录 source=default、exists=false。回归 test/llm-input-layering.test.ts。
- 风险：低；仅新增诊断，若 logger 注入方式需改 ConversationOpts，属内部类型变化。

### 9. L1-P9　SOUL.md 人格资源归属接线（跨仓待决）

- 问题：L1-I4；对外影响：cross-repo
- 文件：`src/agent/service/AgentRuntimeBuilder.ts`, `src/tools/runtime/toolsets/Conversation.ts`, `src/shared/packageAssets.ts`, `package.json`
- 改法：按用户决定实施：A）AgentRuntimeBuilder #getCapabilityOpts 透传宿主提供的 soulPath（新增可选字段，宿主 ../Alembic 另行改动，跨仓需授权）；B）SOUL.md 迁入 Agent 包并加入 package.json files；C）删除 SOUL 加载与 PACKAGE_ROOT（按删除规则先给扫描、替代入口与测试证据）。
- 测试（RED 与同步调整）：RED：按所选方案断言 Conversation.buildContext 输出包含（A/B）或明确不包含（C）人格段；A 方案需宿主侧集成验证，在宿主窗口执行。
- 风险：中；跨仓协调，B 方案需确认 Core isOwnDevRepo 以 SOUL.md 作为开发仓标记的副作用。
- 待决问题：SOUL.md 人格资源归属宿主（A，宿主传 soulPath）、Agent 包（B），还是确认不需要（C，删除）？

排序依据：先用特征测试锁定共享原语（P1），再修最底层的取消原因契约（P2），之后按“诊断通道 → 性能 → 策略”修结构化输出（P3→P4→P5），再处理相互独立的 tokenUtils（P6）与路径约束（P7），最后处理包资源定位的内部诊断（P8）与跨仓归属（P9）。P5、P9 必须等用户决定；P2、P7 需用户确认宿主可见变化后实施；P1、P3、P4、P6、P8 可直接实施。

## 待决问题

- 【L1-P2】运行/阶段期限触发时工具回执由 'aborted' 改为 'timeout'：宿主/Dashboard 是否有依赖旧值的统计或展示？是否接受这一宿主可见更正？
- 【L1-P5】模型返回结构完整但某元素格式错误的 JSON 数组时，extractJSON 应部分回收（现状）、整体返回 null，还是跳过坏元素回收其余条目？
- 【L1-P7】是否同意项目根约束改为 realpath 包含检查为唯一权威，并删除 terminal 中重复的词法检查（放宽前置检查，越界仍拒绝）？
- 【L1-P9，关联待决事项③】SOUL.md 人格资源归属宿主（宿主传 soulPath，需跨仓改 ../Alembic）、迁入 Agent 包，还是确认生产对话不需要人格段并删除相关加载？
- 【关联待决事项②】若公开面收窄，ai/shared/structuredOutput 兼容再导出与 tools/kernel 的 length/4 estimateTokens 是否保留？这决定 token 估算口径能否统一。
- U01-F6（stableStringify 对 Date/类实例/toJSON 折叠为 {}）已被驳回为不可达；是否仍希望做防御性改动（对非普通原型抛 TypeError），以免未来调用方误用？默认不做。

## 环境与边界说明

- 本层导出均不在 `config/agent-public-api-signatures.json` 冻结清单内；所有修复包均不改冻结公开面的导出名或种类。
- `test/memory-context.test.ts` 在本机因 better-sqlite3 为 Node 22 编译而失败，属环境问题；P6 需在 Node 22 环境复核。
- 本汇总未修改 src/、test/、config/、scripts/、docs/ 下任何文件，未运行 build 或 smoke 脚本。
