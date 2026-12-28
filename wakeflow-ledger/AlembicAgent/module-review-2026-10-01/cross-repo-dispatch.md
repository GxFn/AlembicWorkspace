# AlembicAgent 审阅修复：跨仓派发说明（草案，2026-10-09）

交给 AlembicWorkspace 总控。来源是逐文件审阅的 [decisions.md](decisions.md) 第 3 节；用户决定（2026-10-02）：跨仓包先做 Agent 侧能独立完成的部分，再整理成按顺序的派发说明。本窗口不修改 `../Alembic`、`../AlembicCore`；下面每一项宿主或 Core 的改动都由总控派发给对应窗口。证据路径、问题根因和核实投票都在本目录 `layers/`、`units/`、`verify/` 下。

状态标记：`待填` 表示 Agent 侧提交尚未落地。2026-10-10 更新：阶段 1 的严格链 Agent 侧部分已全部落地（见第 1 节 hash）。

## 1. Agent 侧先行部分（本仓已做或进行中）

| 包 | Agent 侧内容 | 提交 | 状态 |
| --- | --- | --- | --- |
| L7-P21 | G2 轴 verdict 与 score 配对校验、拒绝分类诊断（失败形态不变） | `fa12ecd` | 已落地 |
| L7-P08 第一步 | 严格链 Analyst envelope 与 Producer 输出的内部 schema 常量，渲染进提示；契约测试 | `df36d6d` | 已落地 |
| L7-P20 过渡 | producer 身份与 reviewer 坐标不可比时的 `reviewer-independence-uncomparable` 诊断；G2 空轴拒绝现状的契约测试 | `3557fc4` | 已落地 |
| L7-P11 过渡 | capture 发生脱敏或截断时的 warn 诊断（内容与返回值不变） | `9781ea5` | 已落地 |
| L8-P15 | run helper 可选 `abortSignal` / `shouldAbort` / `timeoutMs` 入参（向后兼容） | 待填 | 等用户确认签名快照可随之更新 |
| L1-P9、L4-P36、L4-P38、L7-P09 | 可选字段或端口（`soulPath`、`outlineFile`、terminal `intent`、strict 端口 `signal`） | 待填 | 同上，等确认后在阶段 3 做 |
| L6-P06、L6-P07、L6-P08、L6-P19 | L6-P28 宿主改动的 Agent 侧配套（embedding 空 sidecar 跳过、SessionStore 定时器生命周期、维度写入校验、ConversationStore 健壮性） | L6-P07 `a705a2f`；其余阶段 3 | 部分落地 |
| L4-P16 | code.write 保护路径按路径段匹配（Agent 全部） | 阶段 3 | 未开始 |
| L8-P01 | profile 注册与编译 fail-fast（Agent 全部） | 阶段 3 | 未开始 |

## 2. 派发给 Alembic（唯一生产宿主）

| 来源包 | 宿主要做的事 | 顺序约束 | 依赖的 Agent 侧提交 | 验收证据 |
| --- | --- | --- | --- | --- |
| L1-P9、L4-P38 | AgentModule 构造 AgentRuntimeBuilder 时传入 `soulPath`，并把 SOUL.md 加入 package.json files；SandboxExecutorBridge 按 intent 为 Evolution 选择 read-only 文件系统，环境变量从全量透传改为白名单 | Agent 先加可选字段 | L1-P9 `1295398`、L4-P38 `118c063`（intent 已透传） | 宿主单测：Evolution 下写文件被沙箱拒绝；SOUL.md 从传入路径加载 | **2026-10-15 审计确认的关单风险**：Agent 侧已透传 intent，但在宿主按 intent 为 Evolution 启用只读沙箱之前，I47 的根因在系统层面仍未消除，这一项是 L4-P07 安全收紧真正闭环的必要条件。**2026-10-18 用户决定**：在宿主按 intent 为 Evolution 启用只读沙箱之前，Agent 侧已暂时把会执行仓库代码的命令（测试运行器、包管理器脚本、eslint）移出 Evolution 白名单（补修包 L4-P7d）；宿主沙箱落地并验收后，再由 Agent 恢复这些命令，恢复前须先修掉审计确认的 --test-name-pattern 通配展开与 typecheck 透传两条绕过。 已落地为 `72d986d`。宿主沙箱还须处理的残余风险（Agent 白名单无法覆盖）：①项目根本身形似裸仓库且无 .git 时，git 仍会读取仓库提供的 config（建议执行器设置 GIT_CEILING_DIRECTORIES 或 safe.bareRepository=explicit）；②宿主 PATH 若含 ./node_modules/.bin 等相对项，tsc、biome、rg、git 会解析到被分析仓库里的同名脚本（建议固定 PATH）；③`rg -z` 会按 PATH 查找解压程序。另外 `allowlist-git-cwd`（git 只能在项目根运行）在恢复测试运行器后仍须保留，因为只读沙箱挡不住 git config 驱动的程序执行。|
| L4-P16 | HTTP 直通入口 `/api/v1/ai/agent/tool` 对没有 manifest 的副作用工具默认拒绝 | 独立 | 无 | 直通入口调用 code.write 等副作用工具时返回拒绝 |
| L4-P36 | ToolContextFactory 实现 `outlineFile` 适配（读源码、映射语言、调用 Core analyzeFile）并注册 | Agent 先加端口 | L4-P36 端口提交 | code.structure 在宿主返回真实 outline |
| L2-P23 | bin/cli.ts 的 status/health 就绪判定与 provider 实际可用性对齐，'auto' 显示为“自动发现”。**注意（2026-10-15 审计确认）**：原建议的 Core `isAiEnvReady(collectAiEnv(env))` 在部分 provider 环境变量组合下判断不可靠，不要照搬；宿主应改用 Agent 的 `getAiRuntimeStatus` 或 `autoDetectProvider`（返回 null 或抛错即视为未就绪），与运行时实际的 provider 探测同源；见 L2-P23c（`1b7cc9c`）在 aiConfigInfo 与 getAiConfigInfo 上的注释 | L2-P23c 已落地 | `1b7cc9c` | status 输出与 provider 实际就绪一致，并覆盖审计指出的环境组合 |
| L6-P28（high） | generate 结束后 dispose SessionStore（2026-10-21 更正：按用户批准的 decisions.md 原文只 dispose SessionStore；MemoryCoordinator.dispose 不在宿主范围），时机晚于结果消费；CompletionSteps 的兜底 MemoryRetriever 不再传未绑定的 embeddingStore | 在 Agent L6-P06/P07/P08/P19 之后 | 四个 L6 提交 | 长驻 daemon 多次 generate 后定时器数不增长；兜底实例不覆盖已绑定 sidecar 的 profileId |
| L7-P08 第二步（high） | StrictAnalysisRuntime 改用 Agent 的 schema 解析输出，并在封印前经 semanticReviewSession 注入真实审查；StrictPrivateCorpusRuntime 适配；移除伪造审查的夹具 | 宿主先确认不存在真实模型产出的已持久化表达集，再与 Agent 第二步同批 | L7-P08 第一步提交 | 真实 provider 下 G1/G2 不再必然失败关闭；集成测试不再预先伪造审查 |
| L7-P09 | StrictAnalysisRuntime 在 enroll 前检查 signal；finalize 改用 previewExpandedSchedule，不再无参 seal | Agent 先加可选 signal | L7-P09 提交 | 取消后不再 enroll；无参 seal 分支不再触发 |
| L7-P11 补充（2026-10-20，RED-P3a `b4ace47` 复查发现） | 宿主切换前须处理三件事：①见证 profile 的 storeId 与 storeConfigHash 都是新值（storeConfigHash 含 contentProfile、redaction none、truncation none、maxContentBytes 1048576、witnessGatePolicyId evidence-witness-gate-t1-subset-v1），信任登记轮换时两者一并更新；②宿主在字节层做 `new TextDecoder('utf-8',{fatal:true})` 预检与 ≤1 MiB 预检，之后 Agent 去掉 U+FFFD 近似规则（当前它会误拒 AlembicCore 的 scripts/check-output-budgets.mjs 与 test/OutputBudget.test.ts 这类合法含 U+FFFD 的文件）；③capture 抛出的 `ALEMBIC_AGENT_EVIDENCE_WITNESS_REJECTED:<reason>:<kind>[ rule=<id>] file=<路径>` 必须当作显式失败处理（此时同 runId 已写入 E-1..E-k，重开要换 runId）；投影是否排除 test/、scripts/、tmp/ 由宿主决定（AlembicAgent 的 PEM 测试夹具由 Agent 侧 RED-P3b 移出投影） | Agent 已落地 | `b4ace47` | 宿主严格会话在三个仓库的投影上完成见证 |
| L7-P11（high） | openFactEvidenceAuthority 改用逐字节见证 facet，写入前预检文件大小，处理已存在但不匹配的旧台账。**2026-10-19 用户已答复问题 8（随脱敏设计 D5）**：采用 `contentProfile: 'verbatim-witness'` 见证 profile，存储归 Agent，路径 `.asd/evidence-witness/<runId>/`，逐字节、不截断、单文件 1 MiB 上限、UTF-8 往返校验，写盘前以高置信格式（前缀 token、JWT、带正文的 PEM）拒绝；宿主须先预检全部冻结文件，旧台账换 runId 或明确失败，并做一次信任登记轮换（默认 profile 的 storeConfigHash 在宿主切换前保持不变，见脱敏设计 D6） | Agent 先加见证 profile（RED-P3a，进行中） | RED-P3a `b4ace47` | 严格评审逐字节比对对真实源文件可用；宿主在三个仓库的投影上能完成见证 |
| L5-P33（high，C026） | **知会**：2026-10-19 用户决定 Agent 出口修（`d33b500`）。已经由重跑恢复的超时（含经 fast retry、rejection_gate 恢复的 produce 超时）从 `diagnostics.timedOutStages` 移到新的可选字段 `recoveredTimedOutStages`，恢复时清除 `efficiency.cancelReason` 中的 stage_timeout/abort_signal；未恢复的超时照旧。宿主判定代码不需要改：`resolveGenerateDimensionRunIssue` 在恢复场景下不再判 timeout，needsCandidates=false 或重跑后 successCount=0 的维度从“timeout”变为正常完成；`jobs.ts`、SessionExecutionBuilder、AgentRunProcessEvents 不再展示已恢复的超时。可选后续：宿主面板展示 recoveredTimedOutStages 审计记录；workspace 验收时用宿主 AgentRunProjections 做一次只读探针 | Agent 已落地 | `d33b500` | 超时后经重跑恢复的维度，宿主计入有效候选、不判失败 |
| L7-P20、L7-P21（high） | StrictPrivateCorpusRuntime 遇到空轴 reject 时直接终结为 g2-rejected；停止硬编码 `duplicate:'no-match'`；传入结构化的 producer 身份 | 与 Core 导出、Agent 的 verdict 重写三方同批 | L7-P21 配对校验提交；三仓同批时的 Agent verdict 重写提交 | 单条坏输出不再中止整个 strict 运行；同一模型自评不再被当作独立 G2 |
| L8-P15（high） | runDaemonJob 按 jobId 建立 AbortController；ModuleMining/IncrementalRescan 传入 signal，取消后跳过写覆盖台账；/translate 在请求关闭时 abort | Agent 先加入参 | L8-P15 提交 | 取消 job 后 fan-out 与 LLM 调用停止，台账不被覆盖 |
| L3-P11 | 删除 AgentModule 中 WorkflowRegistry 的导入和单例 | 宿主先行，之后 Agent 才删文件与导出 | 无 | 宿主构建与单测通过且无 WorkflowRegistry 引用 |
| L8-P16 | 从 ai.ts 移除 /agent/task 的 DAG 条目和 capabilities 广告，删除或改写 AgentTaskHandlers 单测，更新 boundary json 和 CHANGELOG | 宿主先行（需用户答复事项②③） | 无 | 宿主 rg 扫描 `@alembic/agent/tasks` 为零引用 |
| L8-P17 | 第二步中仍被宿主引用的项（重点是 ai.ts 的 PRESETS 投影）由宿主先移除引用 | 宿主先行（限这些项） | L8-P17 第一步提交 | 零引用扫描 |
| L8-P01 | PcvStageNodeMap 二次编译的 `catch {}` 补 warn | 后续小包，不阻塞 | 无 | 日志出现编译失败告警 |
| L4-P33、L5-P09、L5-P46、L5-P43、L6-P26 | 随事项②迁移或删除宿主测试：V2ToolSystem.test 的 executeParallel、ExitController.test、AgentState.test；复核 GenerateProjection.test 的回放期望；清理 SessionResultConsumer 的 cache 统计日志 | 与 Agent 的②批次配套 | 事项②答复后 | 宿主测试通过 |
| L2-P03（可选后续） | 宿主记录 provider 错误的 code | 后续 | L2-P03 提交 | 日志含 code |

## 3. 派发给 AlembicCore

Core 一周内（10-05 至 10-07）的 12 个提交没有触及下面的目标位置；派发时以当时源码再核对一次。

| 来源包 | Core 要做的事 | 当前 Core 事实（2026-10-09） | 顺序 | Agent 侧 |
| --- | --- | --- | --- | --- |
| L4-P37 | EvolutionResult 增加可选 `code`（RECIPE_NOT_FOUND/UNKNOWN_ACTION）和 `writeState:'not-started'`，在 ProposalGateway 两个写入前的早返回处填写 | Core 源码中尚无 `writeState` | Core 先行，发版后 Agent 跟进 | 字段缺失时保持保守的 true |
| L6-P03 | 修复无 token 文本相似度返回 1.0 的缺陷 | 相似度实现是 `src/shared/similarity.ts` 的 `jaccardSimilarity`，被 `repository/memory/MemoryRepository.ts` 调用 | 独立 | Agent 侧 MemoryStore 的同类修复（L6-P03，阶段 3）不依赖 Core |
| L7-P20 | 导出单一的 G2 verdict 纯函数和身份规范化函数 | 只有 `createStrictG2ReceiptV1`、`assertStrictG2ReceiptV1`，没有 verdict 推导函数 | 与宿主、Agent 同批 | 过渡诊断与契约测试（阶段 1） |
| L5-P21（可选，推荐暂不授权） | `@alembic/core/knowledge` 导出 codeFingerprint | 未核对 | 不阻塞 | 用固定样例向量锁定指纹算法 |
| L7-P09（另记 TODO） | executeStrictFactScheduleV1 支持逐 obligation 检查 signal | 未核对 | 不在本批 | 无 |
| L8-P12（条件） | 如果事项⑤定为 Core 归属，导出可修复的 PLAN_* 码集合 | 取决于⑤ | 取决于⑤ | 先用 Agent 内常量白名单 |

## 4. 顺序约束与同批组

- 宿主先行删除：L3-P11、L8-P16、L8-P17 中宿主仍在引用的项。
- Agent 先行新增可选字段或端口：L1-P9、L4-P36、L4-P38、L7-P09、L7-P11、L8-P15（需用户先确认签名快照可随之更新）。
- Core 先行：L4-P37。
- 三仓同批：严格链 G2 一组，即 L7-P20 + L7-P21 的 verdict 顺序重写 + 宿主终结路径 + Core verdict 导出。任一方先行都会产生不一致。
- L7-P08：宿主先完成“不存在真实模型产出的已持久化表达集”的事实确认，再与 Agent 第二步同批；如存在，需另定 setHash/fingerprint 迁移方案。

## 5. 派发前需要用户答复

- 问题 7：是否授权总控按第 4 节顺序开启 Alembic 与 AlembicCore 的跨仓批次。
- 问题 8：L7-P11 是否接受本地见证台账保存未脱敏源码。
- 问题 9：L7-P08 的宿主事实确认由谁执行。
- 事项②③④⑤：决定 L8-P16、L8-P17、L3-P11 的删除批次与 L7-P20、L8-P12 的归属。
- 签名快照：新增可选字段或入参的 Agent 侧改动是否可同步更新 `config/agent-public-api-signatures.json`。

## 6. 总控验收建议

每个跨仓批次至少要有：目标窗口的提交 hash、验证命令与结果、与上表“验收证据”一栏对应的观测（日志、测试名或运行记录）、以及宿主侧对 Agent `dist/` 重建版本的说明（宿主通过 `file:../AlembicAgent` 使用本仓 `dist/`，Agent 侧提交落地后需要重建一次才会生效）。

## 4. Agent 侧前置提交回填（2026-10-20）

第 1、2 节中写“待填”“阶段 3”或“未开始”的 Agent 侧前置部分均已落地，提交号如下（相邻仓库仍待总控派发）：

| 来源包 | Agent 侧提交 | 说明 |
| --- | --- | --- |
| L8-P15 | `730be28` | run helper 可选 `abortSignal` / `shouldAbort` / `timeoutMs` 入参 |
| L1-P9 / L4-P36 / L4-P38 / L7-P09 | `1295398` / `294c05e` / `118c063` / `54ed986` | `soulPath`、`outlineFile` 端口、terminal `intent`、strict 端口 `signal` |
| L6-P06 / L6-P07 / L6-P08 / L6-P19 | `bf0810d` / `a705a2f` / `cfd2106` / `7e11001` | L6-P28 宿主改动的 Agent 侧配套，全部落地 |
| L4-P16 | `7653f8d`（补修 `c9db30f`） | code.write 保护路径按路径段匹配 |
| L8-P01 | `3034979` | profile 注册与编译 fail-fast |
| L8-P16 / L8-P17 第一步 | `1d7988a` / `1a6975d` | 退役标注与第一步清理；删除仍等宿主先行 |
| L7-P08 第一步 | `df36d6d`（补修 `fcd410a`） | 内部 schema 常量与契约测试 |
| L2-P03 | `0667c2f` | provider 错误 code（宿主记录为可选后续） |
| L5-P21 | `576bd8e` | 固定样例向量锁定指纹算法 |
| L5-P33（C026） | `d33b500` | 见第 2 节知会行 |
| L7-P11 见证 profile | `b4ace47`（RED-P3a） | 默认 profile 不变 |

## 5. 第四轮审计发现的宿主可见影响（2026-10-21，知会）

明细在 `audit-round4-votes.json` 的 `crossRepoImpacts`。需要宿主知道的：

| 来源提交 | 宿主可见影响 | 处理 |
| --- | --- | --- |
| L7-P4r3 `ca6b33b` | `StrictPrivateCorpusRuntime.ts:1021` 的 draft 经 `createStrictProducerExpressionSetV1` 后不再保留 `matchingRepresentativeId`（非法值被丢弃并 warn）；`StrictAnalysisRuntime.validateAnalystResult` 之后模型加的多余字段会被投影丢弃 | 知会；若宿主依赖该字段需另行说明 |
| L7-P8r3 `fcd410a` | G2 真实零处置的 reject reason 由 TypeError 变为契约错误码；G1 的 `executionReceipt` 一律改按 obligationId 绑定宿主权威回执；Analyst 输出契约文本变化 | 知会；按 P08 决策不存在受影响的持久化数据 |
| L5-P27r3 `0cd416c` | `PcvObservabilityLinkage.ts` 读取的 `sourceRefs` 在部分失败批量读取时只含成功成员；边缘场景下宿主日志多出 `[PcvNodeEvidence]` warn/info | 知会 |
| L5-P29r3 `f4f6b76` | 首轮持久化已满额触发跳过时，`phases.rejection_gate` 停在 `{pass:false, action:retry}`，N9 阶段投影与 `diagnostics.gateFailures` 保留该条 retry | 知会；如需区分“满额跳过”与真实 retry，宿主投影另行决定 |
| L4-P22br3 `0175a52` | CRLF 多行 coreCode 现在会原样到达 Core `KnowledgeFileWriter`（`_yamlValue` 只转义 `\n`、不转义 `\r`；`/^".*"$/` 遇 `\r` 不去引号） | 第四轮审计确认为 Agent 侧缺陷，由 L4-P22br4 在写回候选前归一处理；Core 是否也要转义 `\r` 作为观察记录 |
| RED-P2 `2729487` | 宿主 `lib/http/routes/ai.ts:595、1075` 原样返回 `AgentResult.toolCalls`，evidence.get 回执在 fresh 时是原文（与 code.read 同类暴露）；属于设计 D11/阶段 5 的跨仓包 | 并入阶段 5 跨仓条目 |
| L5-P33r3b `d33b500`、RED-P2、RED-P1 等 | 宿主 `node_modules/@alembic/agent` 指向本仓 `dist/`，当前 dist 为 10 月 11 日构建，不含本轮任何修复 | W4 收尾时从干净 HEAD 导出重建 dist 后宿主才能看到 |

## 6. 第八轮审计发现的宿主可见影响（2026-10-22，知会）

明细在 `audit-round8a-votes.json` 的 `crossRepoImpacts`。宿主只在 W4 从干净 HEAD 重建 dist 后才能看到这些变化，宿主侧不需要改代码。

| 来源提交 | 宿主可见影响 | 处理 |
| --- | --- | --- |
| W1-02 `dabfb4f` | 多目录 ProjectScope 运行中，`pcvNodeEvidence.sourceRefs` 收窄为 qualified 路径，`sourceRefDiagnostics` 与 `missingLinkReasons` 从恒为空变为非空。ReportAugmenters 与 PcvObservabilityLinkage 会看到聚合原因 `unresolved-source-refs`、`ambiguous-source-refs`，诊断原因 `absolute-path`、`ambiguous-absolute-path`。未登记的绝对路径从 sourceRefs 移到 `sourceRefDiagnostics[].input`，进程事件里最多 16 条 | 知会 |
| W1-02 `dabfb4f` | 显示名相同的文件夹（宿主用例 sameNameIdentities）下，Agent 把唯一的绝对路径收成有歧义的 qualified 路径，宿主重新规范化时判为 ambiguous-path 并丢弃 | Agent 侧缺陷，由 W1-02r1 按宿主与 Core 口径修正（冲突时保留绝对路径、冲突路径判歧义）；修正后无宿主动作 |
| W1-03 `34c62ed` | 宿主 PipelineStrategy.test.ts 用不带声明的 evolve 阶段和假 runtime，重建后会多一条 info 日志，不抛错；被删的符号与选项在宿主 lib、bin、test 中均为 0 次引用 | 知会，dist 重建后在宿主侧验收 |
| W1-01 `4476c6f` | 宿主 lib 有 5 处 `strictColdStart`（RuntimeConfigLoadReceipt、StrictColdStartOrchestrator、StrictFinalizationRuntime），都是宿主自己的预算配置字段，不是 Agent 被删的选项；本仓 `scripts/eval-strict-production.mjs:448、547` 与 `scripts/fixtures/strict-public-connected-probe` 仍会触发无参 seal 兼容诊断 | 前者无影响；后者随宿主 D18（L7-P09 删除无参 seal 签名）同批迁移 |
| W1-04 `0f97674` | 宿主 `SessionResultConsumer.ts:78-81` 仍读 `getStats().cache` 打印命中率；Agent 改为过渡期固定全零对象（键名不变，旧值在生产中本来就恒为零），宿主日志不变。宿主 `MemoryCoordinator.test.ts:7` 注释提到已删的 cacheToolResult。dist 重建后工具请求不再带 cache 键，Analyst 系统提示去掉 codeEntityGraph 一段 | 字段删除归派发行 D11/W2c，宿主先改；其余知会 |
| W1-05 `685115f` | 宿主 `ToolContextFactory.ts:163` 仍透传 `astAnalyzer`，容器没有注册它，生产值恒为 undefined，Agent 已不读取。宿主 outlineFile 适配派发前，生产 code.outline 继续不可用、超过 500 行的 code.read 继续是头尾预览，与提交前相同。dist 重建后系统提示里“graph.query：以下分支不可用——extensions、overrides”这一行消失，四仓没有对该文案的断言 | `astAnalyzer` 类型成员删除归 W2c，宿主先停止透传；outlineFile 适配按既有派发行；其余知会 |
| W2a-01 `fe1532a` | 被撤回的 10 个管线构件在宿主与三仓代码中引用为 0，宿主只用 `createToolPipeline` | 无宿主动作 |
| W2a-07 至 W2a-11 | 宿主与三仓对全部被删符号引用为 0，宿主代码无需改动；按规划第 1 节第 7 条，Agent 重建 dist 后宿主须跑构建与相关单测（AgentProfileCompiler、computeAnalystBudget、GenerateDimensionRuntimeBuilder、AgentPublicSurfaceSmoke、AiModule、EmbeddingIsolation、LlmRegistryAndGuard 等）完成验收 | W4 重建 dist 后由宿主窗口验收 |
| W2a-10 `3726766` | 派发行 D15（宿主在 generate 结束后 dispose SessionStore）尚未落地，Agent 文档描述的是落地后的状态 | 按 D15 派发；W-CL1 补一句现状说明 |
| 宿主既有问题（审计顺带发现） | 宿主 `lib/http/routes/ai.ts:321` 的 POST /api/v1/ai/probe 忽略 `provider.probe()` 返回的布尔值，probe 为 false 时仍回报 connected；宿主 `test/unit/AgentPublicSurfaceSmoke.test.ts:82-85` 向 `ExplorationTracker.resolve` 传入不存在的字段，断言形同虚设；宿主 ExitController.test 的 policyTokenStop 夹具不带 code（随 W2b 的 D1 迁移） | 知会宿主窗口 |
