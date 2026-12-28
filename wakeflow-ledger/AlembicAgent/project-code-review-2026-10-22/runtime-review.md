# AlembicAgent 执行内核审阅（2026-10-22）

基线：`dabfb4faeb59784fa7f421b28eba385118bcf485` 加入场时现有的脱敏工作树改动。当前目录为 Agent 产品仓库；本次只读审阅，未修改产品源码、未提交。报告按 workspace 约定存于 Agent ledger。

审阅覆盖 39 个 runtime 源文件（17,634 行）。所有实现主体与类型均逐文件读取；长文件部分使用 TypeScript printer 仅移除注释/空行，关键注释和疑点重新读原文。测试使用全文阅读、定向断言核对及逐文件结构索引三种深度；运行通过不等于人工全文审阅。

## 执行主线

1. 宿主创建 AgentRunInput，AgentService 校验输入、编译 Profile、处理 shouldAbort/剩余期限；装配失败仍抛异常。Builder 构造 provider/catalog/router/capabilities/strategy/policy。
2. AgentRuntime.execute 创建工具 run scope，复位状态/计数，执行 validateBefore，再用 runOperation 包围 Strategy。Pipeline 的每个阶段或 SingleStrategy 都调用同一个 reactLoop。
3. initLoop 收集 capability 动作并集，建立历史适配器，解析模型输入上限，打开 evidence ledger，再根据同一真实资源快照查询 schema。schema和执行白名单一致，缺宿主能力会明确提示。
4. 每轮先检查取消、期限、Tracker 和 Policy。随后注入 nudge、压缩上下文、选择工具，再装配六节输入，记录PCV、计量输入、触发观察回调，最后复查取消后调用 provider。
5. 工具轮最多执行8次调用，顺序执行。先等待可否决的 before Hook，再跑默认管道。回执先进入 loop/runtime 历史，再通知、记PCV、裁剪模型文本、更新read-view、发送事件、回写工具历史。
6. 文本轮按Tracker推进验证/记录/总结，普通无Tracker回复直接结束。没有正常回复时，finalize 根据停止原因与 summaryMode 决定抑制、Scan确定性汇总或一次有界强制摘要。
7. 运行返回后 Policy 可给质量警告；Service 将执行状态投影到 success/blocked/aborted/timeout/error。Pipeline outcome、知识created/readiness和执行status分别解释，不能用一个success推断已发布。

## 状态与资源边界

- Runtime持有run总账，LoopContext持有单loop轮数/消息/引用；BudgetController以构造时总账为阶段基线。外部共享集合由宿主明确注入。
- resourceScope为runId/viewId/revision；有损压缩与结果裁剪更新revision，防止模型没看见全文却复用旧delta或写前基线。loop和run的finally分别释放资源。
- 错误后部分回执只从本Runtime拥有的WeakMap读取，不采信任意Error上的partialResult。工具已成功而after失败时保留其原回执，不重放写入。
- 取消/超时结束等待，不承诺回滚已经开始的外部写入；未知在途结果需要宿主读回。
- EventBus、Hook、onProgress/onToolCall隔离观察失败。tool:execute:before明确返回false才否决，异常按现有测试约定继续；不能把这个Hook单独当作失败关闭的权限系统。
- replyFn无额外期限，挂起仍可阻塞execute；这是原文已注明的待决兼容边界。释放端口同样由宿主履约，不把本次mock测试外推成所有宿主都及时结束。
- PCV默认observe-only；groundingEnforcement=guard才使AnalyzeGroundingGuard影响文本轮。PCV缺链/分类不是Core生产准入的替代。

## 确证问题

### R1 · P2 · 输入上限漏计仍会回放的 reasoningContent

位置：`src/agent/runtime/LLMInputMeasurement.ts:185`。formatMessageForMeasurement计入content、continuation、toolCalls，却没有独立reasoningContent。`src/ai/transport/sdkProtocol.ts:222`在DeepSeek且无可重放continuation时实际发送此字段。Runtime工具调用截断、ContextWindow参数压缩都会主动丢弃continuation并保留reasoningContent，因而是有真实生产触发链的组合缺口。

最小纯本地probe（无模型调用）：包含100,000字符合成reasoning的完整工具回合，measurement=50 tokens，ContextWindow同历史估算=28,605；输入上限1000仍返回ok，SDK prompt确实包含100,000字符reasoning。此缺口限于实际仍被DeepSeek回放的独立reasoning；不完整工具回合会先删除它，不能泛化到所有provider。影响是超窗请求可越过最终输入守卫，并把本地预算问题推给provider错误/重试处理。

建议修复方向：最终measurement和实际SDK回放/ContextWindow采用同一计量语义，区分有/无content-replay-v1，避免遗漏和重复计数。补充普通独立reasoning、超过8个工具截断、knowledge参数压缩三种回归。本次仅建议，未实施。

### R2 · P2 · 最终文本清理误删代码围栏中的 MEMORY 示例

位置：`src/agent/runtime/finalAnswer.ts:62`。围栏感知的逐行清理之前，MEMORY_BLOCK_RE已全局删除`[MEMORY:...]...[/MEMORY]`。给出text围栏中的合成MEMORY示例时，函数输出空代码块。源码注释承诺围栏内部不动；现有`test/final-answer-nudge-echo.test.ts`只分别覆盖围栏中nudge与围栏外MEMORY，缺少交叉用例。

影响：用户要求说明/引用MEMORY格式时，模型已给出的示例被静默改写。建议将该删除规则放入围栏感知扫描；全局空行规整也应明确是否允许改写代码块。未实施。

### D1 · P3 · 工具管道文档仍把 memory observation 写入默认 after 顺序

位置：`docs/tool-pipeline.md:25`。文档写snapshot cache→evidence→memory observation→tracker→trace→submission；当前`createToolPipeline()`已去掉observationRecord，注释和`tool-pipeline-dead-links`测试明确其未接线。阅读架构时应以真实工厂为准，不能误认为每次工具调用都进入SessionStore工具观察缓存。

## 兼容面和已知限制

- ExitController的checkAfterAiError/checkAfterTextResponse/checkToolChoiceViolation保留公开兼容，但主循环使用AgentRuntime内的实际分支；不能按方法名误定位修复点。
- Capability.onBeforeStep/onAfterStep不被循环驱动；外部逐轮观察用运行时Hook。
- 三个manifest是声明/验证材料，不能证明每一真实业务链已经端到端接通。
- new ToolExecutionPipeline()为空注册表；需要默认完整门禁时使用createToolPipeline()，公开单个中间件列表并非完整安全链。
- simple数组历史没有压缩实现，超预算有降级诊断；真实长期运行应接好ContextWindow。
- 目前没有实现SSE/多模态的全链；保留原生续接不等同支持所有provider协议能力。

## 文件级记录

| 文件 | 职责 | 调用/边界 |
| --- | --- | --- |
| `src/agent/runtime/AgentEventBus.ts` | 事件发布、订阅与有界 request/reply | 隔离观察者错误；reset 取消待响应请求 |
| `src/agent/runtime/AgentExecutionTimeoutError.ts` | 运行超时错误与 owner 绑定的失败快照 | Runtime→Service；WeakMap 防止其他运行回执被误采信 |
| `src/agent/runtime/AgentInterfaceContract.ts` | 冻结的分支/普通输出/失败分类 manifest | 从 Core taxonomy 投影 Agent 合同并检查清单一致性 |
| `src/agent/runtime/AgentMessage.ts` | 统一消息及历史渠道工厂 | Service 构造消息；replyFn 投递与已完成运行结论分离 |
| `src/agent/runtime/AgentRuntime.ts` | 唯一 ReAct 执行内核 | execute→Strategy→reactLoop→LLM→ToolPipeline→finalize；保留部分回执 |
| `src/agent/runtime/AgentRuntimeBoundary.ts` | Agent/Core/Host 所有权与不支持路由 | manifest 公开说明；不实现 Codex host agent |
| `src/agent/runtime/AgentRuntimeResponsibility.ts` | 职责 seam、词汇表和配置旗标声明 | 静态约束材料；不自动执行其中声明的能力 |
| `src/agent/runtime/AgentRuntimeTypes.ts` | Runtime/Loop/LLM/事件/诊断类型 | 统一公开 DTO；部分兼容字段仍为宽 Record |
| `src/agent/runtime/AgentState.ts` | 运行状态机与快照 | idle→planning→executing↔reflecting→终态；观察投影不驱动业务重试 |
| `src/agent/runtime/AnalyzeGroundingGuard.ts` | 可选 analyze 文本 grounding 阻断 | 仅 enforcement=guard；连续阻断上限2，默认off |
| `src/agent/runtime/BudgetController.ts` | 运行用量、阶段增量、压缩压力与工具配额 | 75%/90%压力→压缩；L4显式开关、冷却和失败停止 |
| `src/agent/runtime/DiagnosticsCollector.ts` | 诊断、工具回执和计数聚合 | 有限非负数校验、阶段隔离合并、复制公开快照 |
| `src/agent/runtime/ExitController.ts` | 退出优先级及预算/空响应判断 | 已接线 before/afterLLM/afterTools；其他公开方法需区分未接线兼容面 |
| `src/agent/runtime/HookSystem.ts` | 优先级/once Hook 与观察故障隔离 | tool:execute:before 的 false 可阻断；抛错按既有合同诊断后继续 |
| `src/agent/runtime/LLMInputAssembly.ts` | 六节输入装配和阶段投影 | 身份/阶段/工具/任务/证据/动态上下文；预算裁剪与可见refs |
| `src/agent/runtime/LLMInputMeasurement.ts` | 完整请求的本地 token/重复块估算 | system+messages+tools；R1：遗漏独立 reasoningContent |
| `src/agent/runtime/LLMResultType.ts` | LLM循环控制标识 | continueResult 驱动内部重试，不是提供商业务响应 |
| `src/agent/runtime/LoopContext.ts` | 单 loop 可变状态与 read-view identity | runId/viewId/revision；消息、台账、Tracker、诊断与控制器 |
| `src/agent/runtime/MessageAdapter.ts` | ContextWindow/简单数组两种历史接口 | 续接保留、裁剪、读取视图失效；简单数组无压缩有诊断 |
| `src/agent/runtime/PcvNodeEvidenceRecorder.ts` | PCV证据观察快照 | input→output→tool→finding→gate；有界sourceRefs与缺链诊断 |
| `src/agent/runtime/ProviderToolChoicePolicy.ts` | provider差异下的工具可见性决策 | 注册quirks驱动，DeepSeek analyze首轮例外；不授予工具权限 |
| `src/agent/runtime/SystemPromptBuilder.ts` | 静态身份与能力提示、预算/不可用工具说明 | 从capability/host availability生成；权限仍在执行门 |
| `src/agent/runtime/SystemRunContext.ts` | 系统运行资源的共同投影 | 同scope trace/activeContext一致性；共享资源保持身份 |
| `src/agent/runtime/ToolExecutionPipeline.ts` | 公开兼容入口与默认中间件装配 | createToolPipeline 是完整安全链；单独具名导出并非全集 |
| `src/agent/runtime/finalAnswer.ts` | 清除已登记nudge回显 | R2：全局 MEMORY_BLOCK_RE 在围栏保护之前执行 |
| `src/agent/runtime/forcedSummary.ts` | 统一有界回执摘要 | 模式选择、取消/迟到丢弃、失败降级；无工具重新执行 |
| `src/agent/runtime/index.ts` | runtime公开桶出口 | 兼容面仍导出，不能把可导入当作已接入主循环 |
| `src/agent/runtime/llmInput.ts` | 工具策略与provider输入预算 | 显式上限→模型窗口扣输出→128k；size守卫消费measurement |
| `src/agent/runtime/processEvents.ts` | 开发者可见过程事件纯投影 | 正文/metadata脱敏、隐藏reasoning原文；不持有运行状态 |
| `src/agent/runtime/toolPipeline/accessGates.ts` | 动作白名单、参数大小与安全策略 | 所有准入先于缓存；code路径按projectRoot规范化 |
| `src/agent/runtime/toolPipeline/callNormalization.ts` | 工具字段与note_finding兼容翻译 | record-only阶段触发条件单源 |
| `src/agent/runtime/toolPipeline/contracts.ts` | 管道最小Runtime/Loop端口及生命周期类型 | 类型依赖不拥有真实执行 |
| `src/agent/runtime/toolPipeline/duplicateCache.ts` | 确定性只读重复缓存 | 要求snapshot与manifest；可变code/memory/knowledge/evidence排除 |
| `src/agent/runtime/toolPipeline/engine.ts` | 正序before/executor/after驱动 | 短路仍跑after；后置失败回执按Error/context/call身份留存 |
| `src/agent/runtime/toolPipeline/observations.ts` | 证据、Tracker、trace与可选通知 | 默认装配含证据/Tracker/trace；observationRecord不在默认链 |
| `src/agent/runtime/toolPipeline/phaseGates.ts` | Evolution/RECORD/VERIFY/Producer阶段限制 | 在运行时限制动作，不依赖prompt约束 |
| `src/agent/runtime/toolPipeline/runtimeBridge.ts` | 唯一宿主router调用桥 | 请求组装→取消复查→execute→私有字段清理→回执/诊断 |
| `src/agent/runtime/toolPipeline/submissionLedger.ts` | 已持久化提交的去重与Producer台账 | 只依据真实created回执登记；不创建候选 |
| `src/agent/runtime/toolReceipt.ts` | 回执身份保存与模型显示配额 | 畸形信封仅text降级；code.read显示丢失使read-view失效 |

## 验证

已运行build、12个静态/验证门禁、public imports/signatures以及整个Vitest suite；完整结果由总报告统一记录。R1/R2是独立的纯本地函数链probe，没有修改源码或真实provider请求。已全文阅读entrypoint-effects、final-answer-nudge-echo、agent-message-reply-delivery、llm-input-correctness；其余测试覆盖深度以coverage JSON为准。

本报告不是修复任务派发，也不是Wakeflow验收回填。no-commit理由：用户要求理解和审阅，产品工作树保持原样。

后续工作树摘要/公开面变化见 [delta-runtime-review.md](delta-runtime-review.md)，其中的窗口拒绝与summaryMode规则覆盖本报告入场快照对应描述。
