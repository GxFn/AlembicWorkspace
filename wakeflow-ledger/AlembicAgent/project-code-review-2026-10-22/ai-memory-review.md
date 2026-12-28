# AlembicAgent：AI、记忆、上下文与提示词逐文件审阅

审阅日期：2026-10-22。基准提交：`dabfb4faeb59784fa7f421b28eba385118bcf485`。

本分支阅读了 `src/ai/`、`src/shared/`、`src/agent/memory/`、`src/agent/context/`、`src/agent/utils/`、`src/agent/prompts/` 的全部 91 个源文件。逐项职责、调用关系、对应测试、观察与内容 SHA-256 见 [ai-memory-coverage.json](ai-memory-coverage.json)。首轮为 35,517 行；阅读中外部工作树把 `redaction/detectors.ts` 从 2,142 行扩为 2,597 行，补读后合计 35,972 行。

`reading=full` 表示完整阅读实现主体、类型和字符串数据；部分长文件通过 TypeScript printer 去注释后分段阅读，重要契约注释另读，不能解释为每段历史注释都逐字审计。测试按下文实际阅读范围记录，源文件覆盖率不等于测试正文覆盖率，也不代表形式化正确性证明。

本次只读研究，没有修改产品文件、修复问题、创建提交或改变 Wakeflow 状态。No-commit 原因：用户授权的是理解与审阅；用户已有修改完整保留。工作树新增 T1 脱敏能力与 HEAD 已有底线分开判断。

## 主要结论

架构并非几个 Provider 的薄封装：本仓库拥有模型调用可靠性、原生协议续接、工具调用校验、探索阶段机、上下文压缩、三层记忆和知识生产提示词。Core 供给日志、维度 SOP、知识字段规范、semantic memory schema、相似度及通用端口；Agent 决定如何编排、降级、压缩和解释结果。

确证发现 1 个边界缺陷：**AM-01，非空但全部无效的固化候选仍会删除上一代 bootstrap 记忆**。已用当前源代码和内存事务替身复现；没有接触真实数据库。另协助主审阅确认 DeepSeek reasoning 会回传而某最终输入计量路径未统计，详见主报告。

## AI 调用链

| 环节 | 所有者及实际行为 |
| --- | --- |
| 身份与连接 | `configuration.ts` 统一 provider 别名、显式配置、环境变量、默认值；key 去首尾空白；模型不会从另一 provider 的全局设置串入；Gateway 在构造时冻结连接。`AiFactory` 负责构造、自动发现和受限 fallback。 |
| 公开门面 | 五种 Provider 固定身份后委托 `AiProvider`；首次请求延迟创建同一个 Gateway。自定义子类若只实现 `chat`，基类 `chatWithTools` 的旧路径会丢弃工具声明和 tool 消息，只返回文本并告警一次。内置五种 Provider 都覆写为原生路径。 |
| 路由与约束 | `LLMGateway` 解析显式 `provider:model`，查询 `ModelRegistry`，经 `ParameterGuard` 过滤/钳制参数，再选 transport。未登记模型使用 128k context、8192 output 的保守定义并告警。退役/不支持 toolCalling 的声明仅诊断，不是权限拒绝机制。 |
| 可靠性 | `ReliabilityController` 按 provider 隔离并发、429 冷却和 CLOSED/OPEN/HALF_OPEN 熔断；每次尝试重新检查门禁，退避等待不占并发槽，半开探活由一个逻辑请求持有，epoch 防止旧请求迟到结果重置新熔断。取消不重试，408/429/5xx/网络失败可重试，本地输入和模型坏工具输出不污染服务熔断。 |
| 原生协议 | 四类 transport 使用 Vercel provider SDK 的低层 `doGenerate`，重试由 Gateway 持有。OpenAI 同时支持 Chat 与 Responses，Ollama复用该transport；Claude、Google、DeepSeek 分别保留自己的原生协议。 |
| SDK 边界 | `sdkProtocol` 在发送前编译工具参数 schema；结果回来后验证工具名属于本次工具表、call id 唯一、参数是对象且符合 schema、不是 provider 已执行工具。坏结果抛 `LlmResponseError` 并保留已知 usage。 |
| 原生续接 | `sdkContinuation` 保存 Responses reasoning item id，或 Claude/Google/DeepSeek 的有序 reasoning/text/tool parts。作用域绑定 provider、model、连接摘要及消息投影 hash；篡改/跨连接续接被过滤。Google thought signature、Claude签名不作为可见文本。 |
| DeepSeek 兼容 | 工具历史先检查闭环；不完整回合转为文本。V4 工具调用启用 thinking 并抬高推理预算，不依赖强制 tool_choice。仅在没有原生调用时解析明确的 `<function_calls>` 块，跳过围栏、嵌套和未知工具；翻译结果仍必须过统一参数校验。 |
| HTTP与代理 | `LLMTransport` 用 `runOperation` 固定超时/取消终态；不合作 fetch 的迟到结果不能改回成功。代理遵守 provider 显式 direct 与 NO_PROXY，dispatcher 使用容量8的缓存和借用/退休机制。HTTP/SDK错误投影避免传递响应正文和凭据。 |
| 热切换与计量 | `AiProviderManager` 顺序执行 prepare/wire/sync/invalidate/notify，失败补偿路由，无法补偿的宿主副作用标记 recovery required。旧 provider hook 保留以记录在途请求真实模型。切换生成模型不替换独立 embedding。 |

Embedding 与生成逻辑分离：transport 校验数量、索引、维度和有限数值；Google 每批100，OpenAI使用SDK批次上限。Gateway重试只包含失败批次，已完成批次不会重放；跨批维度必须一致。Provider 门面仍有“失败返回空向量”的兼容降级，但取消必须穿透。Claude明示不支持embedding。

结构化输出有两个不同契约：有 schema 时编译 Ajv 并验证完整 JSON，禁止把部分回收误作完整输出；无 schema 时 `shared/structuredOutput` 可剥离外层说明、修复字符串外尾逗号、回收被截断数组中的完整对象，回退候选最多32个。`jsonReply` 则仅接受对象，按围栏块→完整文本→首个括号配平对象的顺序解析。

## 记忆与上下文的职责分工

1. **ActiveContext：一个 scope 的工作记忆。** 记录轮次、动作、观察、结构化发现和计划。工具回执区分成功、失败及批量部分失败；近期观察保留，旧观察形成 evidence/readSet/searchSet/failureSet/nextHints。预算不足时优先保留高重要性发现。计划可变更需要一次性授权，普通答案中的列表不能覆盖已有计划。
2. **SessionStore：会话内跨维度记忆。** 报告替换会同步重建该维度的证据索引和 crossRefs，提供复制后的读视图。prompt依次优先 crossRefs、tier反思、按相关性排序的维度发现、已读文件。快照有严格验证，恢复成功后清缓存；checkpoint使用同目录临时文件替换。工具读缓存是保留的兼容面，源码注释和调用扫描均表明默认生产管道已移除写入。
3. **PersistentMemory：跨会话记忆门面。** 组合 MemoryStore、Retriever、Consolidator。Store通过Core提供的schema建立/核验SQLite表，不另建迁移体系。Consolidator在事务中做矛盾替换、UPDATE、MERGE、ADD及容量淘汰；相关文本合并超过500字符时降级为新增，避免截断吞掉候选。韩文否定和Core未覆盖脚本的相似度补充是已存在的明确策略。

Retriever 的排名为 recency 0.2 + importance 0.3 + relevance 0.5；有有效同维向量时，relevance内部再融合向量0.6和词法0.4。向量读取失败会诊断并回退词法；embedding sidecar必须匹配profile和content hash，后台回填在写入前再次核验正文版本。提示词真正选中的记忆才更新访问热度。

`MemoryCoordinator` 负责模式预算和scope，不是所有记忆访问的唯一路径。其静态prompt读取user持久记忆及session，动态prompt读取ActiveContext；Analyst prompt另外通过 `readPersistentMemorySection` 读取bootstrap持久记忆。默认读取期限5秒、失败有诊断且可降级空段。`SystemRunContextFactory` 当前直接构造的是 bootstrap coordinator+ActiveContext；跨会话服务依赖宿主注入，不能从本包有类就推断所有宿主已启用。

`ConversationStore` 是单独的JSONL对话日志，索引最多100条。按预算保留摘要和最近消息；摘要前保留最近4条，只把能放进4000字符输入的待压缩消息送模型，不能涵盖的旧消息原文保留。异步摘要返回后重新读取原文件，发现并发变化就放弃覆盖。

### Provider 历史压缩

`ContextWindow` 保持完整历史和Provider可见投影两种概念。模型注册表窗口只是上限依据，实际Agent窗口预算会按档位缩到最多48k(system)/36k(user)。默认压缩为：L1 55%时缩短旧工具结果并保护证据尾标；L2 70%时合并相邻普通消息，保护continuation与运行时记忆边界；L3 82%时折叠旧回合，只投影最近两个工具回合及固定记忆。L4在92%触发，默认关闭，需要明确开关。

L4输入是结构化记忆包，包含目标/阶段、发现、证据、工具摘要、计划、失败、未决问题和最近消息。模型摘要需通过最低覆盖检查；生成期间历史变化或取消则不提交替换。该校验是词项/路径存在性检查，不是摘要语义等价证明；这是有损压缩的现有能力边界。

`ExplorationTracker` 是系统任务阶段机，普通user任务不会自动启用。Analyst按 SCAN→EXPLORE→VERIFY→RECORD→SUMMARIZE；Producer从PRODUCE开始；bootstrap按输出类型决定是否有PRODUCE。SignalDetector只给成功回执新信息信用，PlanTracker只统计成功的code/graph/terminal探索。NudgeGenerator负责预算提醒、停滞反思、阶段切换和最终输出提示，bootstrap另有数量/TTL限制。

## 提示词边界

- Analyst使用Core维度SOP、项目上下文、记忆、增量变更和全景线索，要求返回到真实代码取证并通过 `note_finding` 留结构化发现。
- Producer的候选义务只来自结构化发现；Markdown是解释背景。它收到有界代码引用/可复制coreCode、graph背书及Core字段合同，默认不补探索；扫描专用produce路径允许补读已经定位的文件。
- Evolver验证现有Recipe，通过 `knowledge.manage` 明确记录 evolve/deprecate/skip；auditHint与impactEvidence只用于导航。计数缺失显示“未知”，不伪造成比例。
- Gate失败后分别走重新分析、结构化记录修复或纯摘要重写；已读groundedFiles与仅提及路径区分。Producer retry共享硬门及非阻断风格建议，遵循STOP后不第三次重提。
- `insightAnalyst` 的直接 `generateContextForAgent` 段、Conversation自动摘要和多个checkpoint/缓存接口在源码中明确标为无当前生产消费者/待决兼容面。此次扫描没有发现对应新的生产接线；保留这些声明不等于应该擅自删除。

## 脱敏：HEAD 底线与工作树扩展

HEAD已存在四个冻结版本 `246055e`、`1b394ce`、`d113986`、`b60a61e`，其中早期规则的误伤也是“不允许回退”的底线。`trackedReplay`对每次替换、JSON解码/重编码记录原始位置，回放输出必须等于冻结实现；`legacyFloor`合并所有隐藏位置，`render`按原位置铺排旧标记或新标记并保护换行。自检不一致走不可信行遮蔽，最多8轮达到不动点，报告只含计数和事件类型。

用户工作树新加 `detectors.ts`，通过默认hook追加T1前缀token、JWT、Authorization/Cookie、URL userinfo和Azure SAS区间，与底线取并集。它保留底线级联触发前缀，避免新增遮蔽反而阻止下一轮旧规则命中。源码包含正反例规则表、语法边界、纯引用跳过、截断识别、配平与共享扫描缓存。

阅读期间该未跟踪文件又增加455行；已补读最新实现：JWT采用base64url字节解码+JSON状态机；引号、换行及Cookie分隔符构建索引；Digest/Cookie列表采用 `ListCover` 连同中间键名/分隔符合并遮蔽。后一项是遮蔽范围扩大的行为变化，不能只称性能优化。因工作仍在并发演进，覆盖JSON内hash才是本报告具体阅读版本；本报告不替该用户工作作验收。

## AM-01：非空但全部无效候选会清空上一代 bootstrap（P2）

定位：`src/agent/memory/MemoryConsolidator.ts:300`、`:326`、`:335`；上游 `src/agent/memory/EpisodicConsolidator.ts:227`、`:311`。实际删除 SQL 在 `src/agent/memory/MemoryStore.ts:565`，条件为 `source='bootstrap'`。

触发条件：显式整代替换时，候选数组非空，但每条content在trim后为空或不足5字符。例如 `[{content:'   '}]` 或 `[{content:'abcd'}]`。replacePrevious只看原数组条数，在过滤候选之前删除旧bootstrap；循环随后全部skipped，不抛异常，所以事务正常提交，原bootstrap丢失。

这也可沿Episodic入口触发：它按未trim的finding长度≥10提取，10个空格、importance=8会产生一条候选；最终回执为 extracted=1、added=0、skipped=1、clearSkipped=false，旧bootstrap已经清掉，user记忆保留。现有代码注释明确保护范围仅为0条，不检查内容有效性；本观察是该已知边界的实际数据丢失后果，不宣称本轮引入了回归。

复现见 [ai-memory-probes.mjs](ai-memory-probes.mjs) 和 [ai-memory-probe-results.json](ai-memory-probe-results.json)。脚本用TypeScript transpile当前两类源代码，模拟事务及Store方法；没有网络、真实key或真实SQLite写入。空数组对照保留旧行；空白/短候选和Episodic空白finding都删除旧bootstrap。脚本exit 0表示“成功复现此现状”，不表示缺陷已修复。

建议后续修复（由本次审阅发现，尚未授权实施）：在决定代际替换前按实际写入规则归一化/过滤候选；有效候选为0时保留旧代并返回明确skip原因。回归用例应同时覆盖直接公开API和Episodic提取链，不能只覆盖 `[]`。不应顺便改变“部分维度成功是否整代替换”的产品决策。

## 验证与阅读边界

| 材料/命令 | 实际范围与结论 |
| --- | --- |
| `test/memory-consolidation-empty-candidate-guard.test.ts` | 全文463行；现有0候选保护、正常替换、日志隔离、反思/文本提取及矛盾替换。缺少非空但全无效候选。 |
| `test/insight-analyst-graph-diagnostics.test.ts` | 阅读1–100行；确认图谱prompt端口无当前生产实现的现状及错误/无端口诊断测试；其余未逐行审阅。 |
| `test/redaction-detectors.test.ts` | 阅读1–185、960–1225行的当时版本，尤其规则表/预过滤等价、fast-path参照和性能断言；随后外部代码可能继续演进。 |
| `test/redaction-floor-performance.test.ts` | 全文183行当时版本，门禁定义与计时方法均已读。 |
| AI/记忆/上下文其他测试 | 通过文件名、imports/用例标题定位关联；覆盖JSON的tests是关联测试索引，不声称全部测试正文已读。 |
| 全量 `npm test`（主审阅执行） | 当时186文件中183通过、3失败；7562通过、13失败、7预期失败、1跳过。13失败均为脱敏性能倍率或超时；日志中“truncation fast path equals regex”失败实际是30秒超时，没有出现不等断言。 |
| `npm test -- --maxWorkers=1 --no-file-parallelism test/redaction-floor-performance.test.ts test/redaction-floor-properties.test.ts test/redaction-render.test.ts` | 主审阅回执与日志复核：3文件、97测试通过，23.15秒。 |
| `npm test -- --maxWorkers=1 --no-file-parallelism test/redaction-detectors.test.ts` | 主审阅回执与日志复核：1文件、214测试通过，6.73秒。 |
| 新增缺陷probe | 当前源代码+mock Store两次执行一致；可复现AM-01，不依赖SQLite ABI。 |

单worker结果说明当时的全量失败具有并发/环境敏感性，不能据此宣称发现脱敏泄漏。上述测试发生于某一工作树快照，新增455行的最新detectors补读不能自动沿用前一快照的测试结论；最终验证快照由主报告记录。

未执行真实供应商API或安装/变更凭据；本次不确认注册表里的供应商产品状态是否仍与外部服务一致。source review可确认本地路由与校验实现，不能替代真实host装配、网络代理环境与模型输出的运行验收。
