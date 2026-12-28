# AlembicAgent 编排、领域运行、严格生产与证据审阅

审阅日期：2026-10-22。读取时 Git HEAD：`dabfb4faeb59784fa7f421b28eba385118bcf485`。

本轮是用户直接授权的只读项目理解与代码审阅，不是 Wakeflow 实施包，也不产生接单、验收或派送。产品代码未修改、未提交；no-commit 原因是研究任务。工作区既有 Redaction 相关修改及未跟踪文件均保留。本报告只记本仓代码事实，宿主行为若仅来自本仓注释或模拟映射，会明确标注证据边界。

## 阅读覆盖与主要结论

逐文件读完 `src/agent/{service,profiles,strategies,coordination,runs,tasks,domain,production,evidence,evaluation}/` 及 `src/index.ts`、`src/agent/index.ts`、`src/runs.ts`、`src/production.ts`、`src/evaluation.ts`：共 **76 个源文件、25,669 行**。长文件分连续区间读取，工具输出截断处另行补读；不是仅按符号或标题推断。逐文件职责、进入哪条调用链、关联测试与发现列在 `orchestration-coverage.json`。另外核对 `AgentRuntime.ts:405–550` 的跨边界行为；Runtime 的其余正文由主审负责。

代码已形成真实的 `Service → ProfileCompiler → RuntimeBuilder → Strategy → reactLoop` 执行链，领域 run 会对结果再做业务投影。严格生产链与 legacy insight 链共享执行框架，但证据与授权语义明显不同；不能用 legacy 的质量分或 `status=success` 代替严格持久化验收。

本轮新确认一个 P2 缺陷：公开 `FanOutStrategy` 的所有 item 都抛错时，经真实 Runtime 和 Service 返回 `status=success`。另外确认多项代码已登记的跨仓缺口：G2 身份不可比、G2 verdict 映射漂移、严格模型提案与宿主封印尚未完全衔接。这些不是本轮新造的实现范围。

## 从入口到执行的调用链

```mermaid
flowchart TD
  Host[宿主 provider / router / container / Core ports] --> Runs[六类领域 run helper]
  Runs --> Input[AgentRunInput]
  Input --> Service[AgentService.run]
  Service --> Compiler[AgentProfileCompiler]
  Registry[AgentProfileRegistry 的 JSON 声明快照] --> Compiler
  Compiler --> Factories[AgentStageFactoryRegistry]
  Factories --> Presets[chat / insight / evolution 运行时默认块]
  Compiler --> Choice{concurrency mode}
  Choice -->|tiered / parallel| Coordinator[AgentRunCoordinator]
  Coordinator -->|child RunInput| Service
  Choice -->|none| Builder[AgentRuntimeBuilder]
  Host --> Builder
  Presets --> Builder
  Builder --> Runtime[AgentRuntime.execute]
  Runtime --> Strategy[Single / Pipeline / FanOut]
  Strategy --> Loop[reactLoop]
  Loop --> Tools[工具执行与 provider]
  Tools --> Evidence[EvidenceCapture / Ledger]
  Strategy --> Result[阶段结果 / diagnostics / usage]
  Result --> ServiceResult[AgentRunResult]
  ServiceResult --> Projection[领域投影或带 partialResult 的错误]
```

### Service 的三种失败表面

- **运行前失败会 reject**：输入缺失、profile 编译、runtime 构建、fileCache 注入、消息构造、`shouldAbort` 自身抛错。编译/构建失败有独立日志；并不伪装成“已经运行但 status=error”。
- **非协调运行的执行失败通常转结果**：只有运行级结构化 timeout 错误算 `timeout`；`AbortError` 算 `aborted`；策略拒绝诊断算 `blocked`。普通错误文案含 timeout/abort 不再误分类。Runtime 的部分结果快照受 owner 绑定约束，外部包装不能凭同形对象伪造。
- **协调层消费失败会 reject 并保留 partialResult**：`onChildResult`/`onTierComplete`/取消探针故障，须停止新派发、等待已开工兄弟结算，再抛协调错误；普通 child 抛错只是该 child 的 `error` 回执。

`shouldAbort` 是开工/派发检查，不是 Service 的运行中轮询；运行中取消靠 `AbortSignal`。单 Runtime 预检耗时从调用方期限中扣除。协调模式的 `timeoutMs` 是每个 child 的期限和单次取消探针期限，不是整个 fan-out 的总期限。

### Profile 与 preset 为什么有两层

`AgentProfileRegistry` 只保存 JSON 声明，并在 register/get/list 复制快照，禁止函数、Set/Map、RegExp、Date、Policy 实例、非有限数字等进入声明。`preset` 才拥有闭包、policy 工厂与 stage promptBuilder，提供运行时默认块；`AgentProfileCompiler` 把两层合并成 `CompiledAgentProfile`。

显式未知 profile id 会 fail-fast；`{id:'chat'}` 是带警告的兼容写法，推荐明确 `{preset:'chat'}`。声明词汇 `fanout` 与运行时词汇 `fan_out` 不同：前者要求有同字段一致的 concurrency 计划，后者实例化 `FanOutStrategy`。

有几组字段不能误读成控制开关：

| 字段 | 实际意义 |
| --- | --- |
| `serviceKind`、`projection`、大部分 `lifecycle` | 描述性元数据；deprecated 编译时告警，但不禁用 |
| `memory.enabled` / `tiers` | 当前无行为读取者；是否注入记忆取决于运行上下文的 MemoryCoordinator |
| `persona` | 运行时主要读取 `description`；不是所有自定义键都进系统提示 |
| `actionSpace.mode=listed` | 投影 additionalTools；`none/all` 不等于一个独立的 capability 权限防火墙 |
| `presentation.responseShape` | 不改变 Service 固定返回 DTO；业务形状由 run helper 投影 |
| module-mining 的宿主 `budget` | 当前只是提示数据，且阶段 prompt 未消费；真实预算来自 stage 与 `_computedBudget` |

## 两套扇出必须区分

`AgentRunCoordinator` 是生产 generate/module session 的协调层。它按 dimensions 或 Core ProjectContext modules 分区，每个 child 递归调用 Service 并创建自己的 Runtime。重复单元 ID 在任何 child 开始前被拒绝。取消的实际策略只有 `stop-new`：tier 边界、派发前、懒构造后都重读停止事实；不由协调器强行打断已启动 child。未实现的 `cancel-running`/`finish-tier` 声明只告警并按 stop-new 调度。

它按输入顺序构造 `childResults`、`dimensionResults`/`moduleResults`，并提取 `abandonedDimensions`/`abandonedModules`。父 status 取 `error > aborted > timeout > blocked > success`；父耗时是墙钟，child 累计耗时另放 `phases.childDurationMsTotal`；tokens/iterations 是累加量。父回调不传给 child，防止嵌套 fan-out 的孙级误写父检查点。继承父级的 shouldAbort 首次检查复用 post-lazy 结论，避免重复调用坏探针，但后续检查仍保留。

`FanOutStrategy` 则是在同一个 Runtime 下执行 item strategy。它会按 tier 限流、给 item 独立 diagnostics；检测到共享 contextWindow/tracker/trace/activeContext 时串行，防止并发修改同一循环资源。默认合并为文本摘要、工具/成本和 `itemResults`。它不是内置 generate/module session 的协调入口，其错误聚合存在 ORCH-01。

## 六类领域运行

| 领域入口 | 输入与执行流程 | 输出与完成判据 |
| --- | --- | --- |
| `runScanAgentTask` | extract/summarize → fileCache → 独立系统scope → analyze/quality_gate/produce/rejection_gate | 只认真实 `knowledge.submit` created 回执；无回执返回任务 fallback 并报告 `persistenceOutcome`，不解析模型文本冒充 Recipe |
| `runRelationDiscovery` | 只读 knowledge/code/graph explore → 无工具 synthesize JSON | 非 success 抛带 partialResult 的错误；JSON 不可解析按既有决定返回零关系和 usedFallback/parseError，宿主负责写图 |
| `runEvolutionAudit` | 已有 recipe + project overview → evolve → 逐ID决策门，重试时只补决策 | 按唯一 expected ID 判是否每条已成功 proposal/deprecate/verified；计数按成功工具回执，缺任一ID不能算完整 |
| `runPlanAgent` / `runStrictPlanAgent` | legacy PlanSelection 与 strict 冻结全量 ProjectContext 两路径；都禁工具 | legacy 交 Core stage requirements；strict 0..2次因果修复，父输出进入下轮prompt与lineage，只有白名单模型可修复码重试，宿主事实/配置错立即失败 |
| `runModuleMining` | scaleCap 选模块 → 超过60文件按共同父目录分组 → 40文件展示上限导航图谱 → 每模块动态预算 → coordinator | 非 success 保留 partialResult 抛错；业务 abandonment 仍需读 phases。单目录大模块不硬拆；派生ID与真实模块ID冲突会消歧 |
| `runTranslationJson` | 空输入直接返回空；否则 single 无工具英文JSON | 非 success 回原文/error；解析失败整体回退，缺字段局部回退；观察者抛错不改变既定投影 |

legacy Plan 的模块提示候选会取前20项，但完整 facts 仍在 prompt；strict Plan 明确全量、禁止 top-N、固定补数或静默缩范围，两条路径不可混述。strict Plan 每次认知调用拥有同一组单次信号/期限，并非总修复链共享一个 deadline。

## Pipeline 的实际状态机

legacy 主线通常是 `analyze → quality_gate → produce → rejection_gate`；generate 在有待进化知识时可前置 `evolve → evolution_gate`；`needsCandidates=false` 只分析。

| 门动作 | 后果 |
| --- | --- |
| pass | 进入下一阶段 |
| analysis_retry / retry | 回到最近执行阶段；有次数上限、阶段内输入预算压制；producer 累计保留前次工具回执 |
| record_repair | 仅 evidence/memory 的小预算补记录微阶段，重评失败后显式降级 |
| summary_rewrite | 零工具单次重组已验证发现；不能制造新证据；未救回转重挖 |
| degrade / 次数耗尽 / reject | `abandoned` 及原因；默认跳过下游，显式 skipOnFail=false 只改变执行是否继续，不抹掉非通过事实 |
| strict 非通过 | 首个门即 fail-closed；只允许带真实 typed transition 的严格 analysis epoch 重试 |

最终回执超时与历史超时区别很关键。非 producer 上游的最终 `timedOut` 不能通过 pass/微阶段重写“恢复”；必须整段重跑并覆盖回执，否则终止下游。成功恢复所有超时阶段且 outcome=completed 后，Service 才把历史 `timedOutStages` 搬到 `recoveredTimedOutStages`，清掉派生取消原因，保留审计历史。producer 可以边执行边持久化，超时是否仍有可救回成果交给宿主按真实 submitted 回执判断，不能把它当未发生。

fast retry 仅在硬超时、明确零工具、没有未决副作用的条件下启用，复用完整阶段提示并附超时说明；不会误用面向拒绝的 retryPromptBuilder。`runStageAttempt` 把 prompt 准备和 reactLoop 纳入同一截止时间，汇合返回回执与实际观察，以 `startedToolCalls=null` 表示不知道，`requiresReadback=true` 表示需要宿主核对副作用。

冷启动 producer 可按 findings 放大提交与时间预算；rescan 的 `hardSubmitCap` 约束所有尝试累计持久化数，重试只能用剩余额度。`maxSessionInputTokens` 按阶段内消耗判断，不把前序阶段累计成本误算成当前重试耗尽。

`status=success` 与业务 `completed`/已持久化是不同层次：legacy `abandoned` 有非空分析回复时仍可为 success，这是代码明确保留的约定；调用方必须同时看 `_pipelineOutcome`、abandoned 单元和持久化回执，不能只看 status。

## 严格生产与 Core 边界

```mermaid
flowchart LR
  Facts[Core 冻结 facts / catalog] --> Plan[strict Plan cognition]
  Plan --> Receipt[Core 验证 Plan receipt]
  Receipt --> Host[宿主执行计划 fact queries]
  Host --> Pop[population + execution authority]
  Pop --> Analyst[strict Analyst 提案]
  Analyst --> Seal[宿主独立语义审查与封印]
  Seal --> G1[epoch / expansion / fixpoint G1]
  G1 -->|追加已登记且已执行查询| Analyst
  G1 --> Lineage[不可变 Producer lineage]
  Lineage --> Producer[strict Producer 0/1/N expressions]
  Producer --> G2[独立价值审查 G2]
  G2 --> Terminal[宿主/Core 准入、持久化、durable/public终态]
```

Agent 的严格阶段没有工具权限：`capabilities=[]`、`additionalTools=[]`、`toolChoice='none'`，并带不可混用的 role marker。宿主注入端口提供 `readAnalysisEpoch`、`validateAnalystResult`、`buildProducerInput`、`reviewProducerResult`，阶段不直接实现 Core repository、事实引擎或持久化。

`analysisLoop.ts` 将上下文、population snapshot、typed outcome 与 transition 绑定哈希；retry 必须 epoch+1，新增 obligation 刚好等于新增 terminal 集，原有集合 append-only，不能偷偷缩小待分析范围。G1 从实际 before/after 差集检查扩展 port 授权，完整 transition 验过之后才 seal。每次 retry 都有 maxEpochs/maxObligations 边界。

`analyst.ts` 区分三种输入：模型处置提案；宿主事实/已登记obligation/真实执行回执；宿主独立review封印。Core 验证 population、clusters、induction、falsification，Agent 增加事实子集、review ledger 守恒、可生产假设和完整性重建。epochHash 不能代替 Core 结构重验，也不能重新证明首次校验时宿主外部 authority。

`lineage.ts` 将 epoch、fixpoint、源修订、冻结 evidence、hypothesis 与 disposition review 绑定到 knowledgeRootId；`expressions.ts` 只允许当前 lineage 的 0/1/N表达和最多两次因果修复，完整 authored projection 派生 fingerprint；终态 receipt 必须保留每条 expression identity，Agent 不自行授予 admission/persistence。

`IndependentValueReviewer` 是六轴价值评审；`DurableSemanticReviewRuntime` 则是另一条带真实 ledger authority、模型加载回执、Ed25519 key custody 与 Core V5 gateway 的独立语义审查执行链，两者不能当成同一个功能。后者拒绝调用者结构替身 ledger、禁止额外 execute 字段、校验物理见证和全部 harvest binding、拒绝partial/tool-bearing输出，取消/超时不产部分 attestation。

## 证据从工具结果到可信读回

legacy 有两个互补的证据表示：

1. `EvidenceCapture → EvidenceLedgerStore` 是可寻址持久化台账，E-n 给模型引用、note_finding、evidence.get/search 和提交前展开。连续 N| 读展示可还原原文+range；派生/截断展示只给file，partial搜索只收真实命中，不能把漏搜解释为不存在；空读不落账。
2. `EvidenceCollector → AnalysisArtifact` 是给门控/Producer 的有限片段视图，32k字符总预算、每文件最多3片、每片30行，真实graph引用轮流取至8条。搜索零命中按glob范围记录；没有memory finding时派生的文本finding不获得与正式记录同等分数。可注入受项目根约束的只读补读端口，围绕findings锚点补齐窗口，避免模型靠记忆重造源码。

production factory 的 capture/read facet 绑定同一个真实 store，WeakMap 阻止同形adapter冒充。身份包括存储坐标的哈希；严格snapshot拒绝坏JSON行、错hash、foreign session/dimension、重复/缺失E-n与已观察历史改写。普通读视图允许保留部分有效行，但不能据此宣称strict完整快照。

默认profile会脱敏、截断至8000字符，内容hash按实际存储字节算。strict逐字见证必须明确选 `verbatim-witness`，存放独立目录，1MiB上限、UTF-8往返与高置信secret子集只拒绝不改写。`evidenceFileClass` 控制legacy回读：secret-bearing丢range，不回读原文；terminal/no-file同样不能当成可重切源码。

本实例append的文件范围另保存随机密钥HMAC原文摘要，freshness能看见被脱敏遮掉的字节变化；跨进程、seed、他实例写入条目没有该摘要，回退脱敏hash。因此“fresh”强度依赖basis，应读诊断。store明确要求单进程写入；磁盘revision刷新不是跨进程锁，也不能证明进程重启之前从未有人对尾部做过完整截断。

## 确证缺陷

### ORCH-01 · P2 · 全部 fan_out item 失败仍返回 Service success

位置：`src/agent/strategies/FanOutStrategy.ts:209–227`，以及 `src/agent/service/AgentService.ts:555–590`；执行错误收集在 `FanOutStrategy.ts:163–179`。

触发条件：公开 runtime `fan_out` strategy 的 item strategy 全部抛出普通 Error（非父取消/硬超时）；使用默认merge。每个item已经标failed且diagnostics标degraded，但merge只生成非空摘要和itemResults，没有总outcome。真实Runtime把这个结果正常返回；Service构造DTO时没有保留itemResults，inferRunStatus也没有识别fanout全失败，最终凭摘要非空判success。

只读控制probe通过真实 `AgentRuntime` 和 `AgentService` 复现，无API key、网络或工具调用：两item均抛 `Error('controlled child failure')`，结果为：

```json
{
  "status": "success",
  "reply": "## 执行总结\n完成: 0, 失败: 2\n\n\n### A ❌\ncontrolled child failure\n\n### B ❌\ncontrolled child failure",
  "phases": null,
  "diagnosticWarnings": ["fan_out_item_failed", "fan_out_item_failed"],
  "degraded": true,
  "iterations": 0
}
```

复现命令为仓根 `node --input-type=module`，导入已构建dist的 AgentRuntime/AgentService/FanOutStrategy/Strategy；定义 execute恒抛错的itemStrategy，创建无能力Runtime，builder adapter仅向runtime.execute追加两条items。provider与toolRouter均为“被调用即抛错”的fixture，且未被调用。首次probe漏传必需toolRouter被构造器拒绝，补齐端口后上述probe exit 0，确认的是业务结果误判。

影响边界：内置generate-session/module-mining-session走独立 `AgentRunCoordinator`，它会聚合child非成功状态，因此不受此缺陷影响。修复建议来自代码审阅，不是本轮已授权实现：给FanOut保留可消费的汇总失败状态及item回执，建立“全部失败经Service不能success”的端到端回归；部分成功的策略需保持或明确其既有约定，不应顺便改业务范围。

## 已登记缺口与未确认风险

| 标识 | 代码证据与含义 | 本轮判断 |
| --- | --- | --- |
| KNOWN-G2-IDENTITY | `IndependentValueReviewer.ts:288–313`，producer/sha256 与 provider/model 坐标不可比较仅告警；测试 `independent-value-reviewer-core-g2-contract.test.ts:460` 确认同模型可被编码为pass | 已知跨仓独立性缺口，不是本轮新发现；结构化统一身份需宿主/Core同批接入 |
| KNOWN-G2-VERDICT | 同文件 `380–388` 的narrow优先顺序与宿主/Core再次推导不同；测试 `367–403` 有5个it.fails | 单测绿包含预期失败，不等于这些目标契约已实现 |
| KNOWN-STRICT-SEALING | `StrictProductionPrompts.ts:258–264`，`strict/expressions.ts:88–93` | 源注释明确记录跨仓中间态：模型按约定省略host-sealed字段，但宿主尚需完成注入/顺序衔接；真实provider不能据fixture通过宣称全链可用。本轮未重新运行宿主实境 |
| KNOWN-TASKS-RETIREMENT | `tasks/AgentTaskHandlers.ts` 文件头与各入口：4类旧工具不存在，关系发现有run替代 | 公开兼容面待宿主先下线DAG与广告后才能删除；不补假工具 |
| KNOWN-HOST-BUDGET-HINT | `ScopedModuleMiningAgentRun.ts` 的budget说明与warn | 预算提示目前不控制child，不是总token/候选硬上限；已记录不执行告警 |
| KNOWN-CANONICAL-MIRROR | `strict/primitives.ts` 的hashCoreCanonical镜像与 `analyst.ts` 完整性复核长注释 | 非有限数可坍缩为null；现有部分嵌套null叶子重建仍可能哈希相等。已登记受控风险，不能把hash相等当逐值类型正确 |
| R-01 | IndependentValueReviewer.review接收结构化frozen projection，但主要入口校验依赖创建者合同；strict lineage重建是另一处 | 对任意JS调用方的畸形输入/重算hash越权未做穷举，不宣称所有边界均不可伪造 |
| R-02 | strict causalParent只拒绝自身、未知、不可用父，注释明确不检测h1→h2→h1 | 多跳假设环的业务影响未实证；若后续消费者依赖DAG性质须单独验证，不能在本轮扩实现 |
| R-03 | JSONL同步I/O、无跨进程写锁；同一文件只有dimension路径，session靠hydrate对账 | 宿主必须维持单写者及稳定job/session坐标；大台账开销与跨进程并发未做压测 |

## 测试阅读与验证限制

完整阅读了 `test/agent-run-coordinator-duration.test.ts`（281行）、`test/agent-run-coordinator-abort-policy.test.ts`（324行）、`test/independent-value-reviewer-core-g2-contract.test.ts`（485行）。另外定向阅读：

| 测试 | 实际正文范围 | 核对目的 |
| --- | --- | --- |
| agent-lifecycle | 1310–1630、1730–1785 | 真Runtime扇出、共享资源串行、独立诊断、item超时状态；没有断言全失败经过Service的状态 |
| pipeline-outcome-abandoned | 1–300 | 微阶段后最终主回复、成本累计、取消与degrade/outcome |
| production-evidence-ledger-authority | 1–160、350–481 | 真实factory身份、输入验证部分、不同session拒绝、坏行/删行/错hash拒绝 |
| durable-semantic-review-runtime | 110–192、863–1016 | ledger+Core V5新进程验证链、取消超时、不产partial attestation及取消原因规范化 |
| strict-production-prompts-output-contract | 277–430 | 真实Core lineage fixture与模型字段/host标记镜像校验helper |

其余关联测试通过文件名与用例标题定位，没有声称逐行读完。`orchestration-coverage.json` 的source `tests` 字段表示关联测试位置，不自动意味着本分审完整阅读或单独执行该测试；实际阅读级别另有test条目。

验证执行由主审统一跑build/lint/typecheck/full suite，本分审不重复全suite。独立执行仅ORCH-01控制probe，无API key、无真实provider、无外部服务，也没有端到端宿主生产验证。FrozenStrictProductionFixtureEvaluation是源码fixture与固定provider驱动的wiring回归，候选本身由fixture标记预先决定；不证明模型推理质量、真实G1/G2封印接线或production上线完成。

下一步若用户授权修复，先处理ORCH-01的公开strategy→Service状态闭环；已登记的G2与严格封印缺口应沿原跨仓决定由宿主/Core/Agent协同完成。本轮不改代码、不把发现自动升级成需求或实施包。

## 审阅过程中的外部工作树增量

原始76文件全量阅读基线及结论保留。另一项外部工作在审阅期间修改了摘要模式声明与公开面；本分审另作一次有界采样，结果见 `delta-orchestration-review.md` 和 `delta-orchestration-coverage.json`：6个源文件diff及1个测试diff，均记录实际补读区间与文件SHA-256。该补充只说明采样变化，不是外部实施验收，也不把尚未重跑的验证外推到新工作树。后续修改须按其自身采样/验证证据解释。
