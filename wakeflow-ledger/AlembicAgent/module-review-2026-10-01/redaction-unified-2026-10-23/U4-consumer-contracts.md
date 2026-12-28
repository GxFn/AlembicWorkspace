# U4 脱敏的下游消费方与契约（统一重构前审查）

- 日期：2026-10-23
- 任务：脱敏引擎统一重构前的深度审查，方向 U4“下游消费方与契约”。
- 用户决定（2026-10-23）：脱敏只保留一个最新版本，代码库内不再保存或运行旧版本，历史信息作为备注与文件保存。原话与总控解读见 [../decisions.md](../decisions.md) 末尾。本文只回答“统一版本必须对谁守住什么”，不做方案选择。
- 基线：AlembicAgent `1d03823`（工作树只有用户自建的 `alembic-agent-architecture-atlas/`），Alembic `16f3d90`，AlembicCore `3530291`。行号均按这三个 HEAD 核对。
- 性质：只读审查。没有修改任何受跟踪文件，没有 git 写操作，没有执行 build/check/smoke。实测按附录 A 在 `AlembicAgent/tmp/` 下的临时快照里用 vitest（`--maxWorkers=1`）跑探针，用完已删除。
- 路径写法：仓库内路径从仓库名写起（如 `AlembicAgent/src/...`），工作区根写作 `<workspace>`。

---

## 0. 结论摘要

1. **生产代码只经门面消费脱敏，没有任何下游依赖多版本机制本身。** `src/` 里引用 `utils/redaction/` 的只有门面 `Redaction.ts:27-38`。仓内直接调用点是 14 个 `redactDeveloperText` 加 1 个台账入口 `redactDeveloperTextInContextWithReport`。冻结副本、追踪重放、对齐与 legacyFloor 退出时，生产侧只需改门面和 `ProductionEvidenceLedgerAuthority.ts:179-209` 的诊断取值。测试侧要同步改 `test/EvidenceLedgerBoundary.test.ts:33-36` 写死的三个文件名，还有一批钉住确切输出的用例（第 4 节）。
2. **脱敏不在任何公开子路径上。** 15 个包出口都不转出 `Redaction.ts`、`utils/redaction/`、`witnessGate.ts` 或 `EvidenceLedgerStore.ts`。签名快照 `config/agent-public-api-signatures.json` 现为 15 个出口、415 个绑定，里面没有脱敏绑定。和脱敏相关的公开面只有三样：`./production` 的 `createProductionEvidenceLedgerAuthority`、坐标类型里的 `contentProfile?`，以及身份里的 `storeConfigHash`。
3. **跨仓没有任何代码解析 Agent 的 `[redacted*]` 标记。** Alembic、AlembicCore、AlembicDashboard、AlembicPlugin 都用 rg 核对过。宿主有自己的 `[redacted-secret]` 词表，Core 有自己按键名替换的 `[redacted]`，两者都独立于 Agent。标记词表的硬消费者只在 Agent 内部：`tools/runtime/handlers/evidence.ts:383` 的 `\[(redacted(?:-[a-z]+)*)\]`。
4. **跨仓的硬依赖都集中在证据台账上，而且各自独立：**
   - 宿主严格链要求逐字节一致（`StrictSemanticReviewRuntimeFactory.ts:294-317`）。宿主目前**仍在用默认脱敏 profile**（`:151-156`），还没切换到见证 profile。
   - `storeConfigHash` 进入宿主的信任登记。续跑会话会把它固定住（`SemanticReviewTrustStore.ts:132-133`，`StrictColdStartOrchestrator.ts:580-583`）。
   - Core 按 `sha256:` 加原始 UTF-8 字节核对内容哈希（`StrictFactExecution.ts:401-402`、`:542-545`）。
5. **统一版本不能破的结构性不变量：** 纯函数、确定性、全函数（不抛错）；幂等；裸换行数守恒；任何来源上下文下的遮蔽都覆盖未知来源下的遮蔽；先脱敏、再截断、再算哈希；读路径从不重新变换已落盘内容；见证通道零变换。各项的证据和消费者见 3.1 节。
6. **统一后可以变、但要知会或迁移的：**
   - 台账内容哈希规范变化，导致在途条目一次性 stale；
   - 默认 profile 的 `storeConfigHash` 标签是否轮换；
   - 宿主切换见证 profile 之前，严格链能通过的文件集合会变；
   - 见证闸门规则与策略 id 目前没有宿主消费者，现在改是零成本窗口；
   - 开发者事件的可见文本、结构化元数据的误伤修正；
   - dist 重建。

   详见 3.2 节。
7. **消费方视角下的有意差异候选**（实测，3.3 节）：
   - `lib/secret_key.rb:10-14` 一类的结构化引用：只有 v3 和 HEAD 会遮。它会流到宿主的 sourceRefs 消费方。
   - `grep -n` 输出的 `path:NN:`：只有 v3 和 HEAD 会遮。
   - 悬空敏感键下一行的 `NN:`：v2、v3、HEAD 都会遮。
   - `if (token === null)`：只有 v2 和 HEAD 会遮。
   - processEvents 里按键名整值替换的规则（`tokenBudget` 等）：这是第二套独立规则。

   这几项都要按用户解读逐条交确认。

---

## 1. AlembicAgent 内的调用方全景

### 1.1 直接调用点

`rg -n "redactDeveloperText|redactWith" AlembicAgent/src` 加上导入扫描的结果如下：

| 组 | 调用点 | 输入 | 输出去向 |
|---|---|---|---|
| D 开发者事件 | `src/agent/runtime/processEvents.ts:90` | 工具回执 `resultStr`，已含 `[evidence] E-n=file:a-b` 标注（`toolPipeline/observations.ts:42-52` 先追加） | tool_end 过程事件的 `content.text` |
| | `processEvents.ts:145` | LLM 输出文本，或函数调用的渲染 | llm.output 过程事件 |
| | `processEvents.ts:175` | 语义 nudge 文本 | llm.reflection 过程事件 |
| | `processEvents.ts:393`、`:403`、`:413`、`:431` | 每次 LLM 调用时的全部 section、provider 层、**全部工具描述、全部历史消息** | llm.input 过程事件（热路径，见 1.2） |
| | `processEvents.ts:494` | 不可序列化数据的退化文本 | 同上 |
| | `processEvents.ts:536`（`sanitizeDeveloperData`，`:534-561`） | 所有过程事件 metadata 的字符串叶子，含 `pcvNodeEvidence.sourceRefs`、工具调用参数、工具参数 schema；另有按键名整值替换 `[redacted]`（`:563-575`） | 所有过程事件的 metadata 与参数渲染 |
| E stderr | `src/agent/runtime/AgentRuntime.ts:1133`、`:2184`、`:2337`、`:2381` | nudge 文案；只在 `ALEMBIC_MCP_MODE !== '1'` 时输出 | 终端 |
| H 钩子 | `src/agent/runtime/HookSystem.ts:285` | 钩子处理器的错误消息 | hookErrors、运行诊断、logger |
| L 台账 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts:180`（`redactLedgerContent`，`:179-209`），在 `:226` 固定注入默认 profile 的 store | 草稿 content 与来源上下文 `{tool,file,range}` | `EvidenceLedgerStore#transform`（`EvidenceLedgerStore.ts:513-530`） |

与 2026-10-19 设计（[../redaction-design-2026-10-19.md](../redaction-design-2026-10-19.md) 2.1 节“16 个调用点”）相比有四处变化：

- C 组（`AgentRuntime.ts:613` 的 replyFn 错误消息）已随 `c1e44e0`（2026-10-22，退役 replyFn 回写）删除。`git show c1e44e0 -- src/agent/runtime/AgentRuntime.ts` 中可见删去的 `redactDeveloperText(rawMessage)`。
- 台账入口从单参 `redactDeveloperText` 改为带来源上下文的入口（`bf72957`，阶段 4e）。
- 原文摘要表改为由 runtime 持有（`78c3e89`，RED-P2b，`AgentRuntime.ts:256`、`:893`）。
- 见证 profile 已落地（`b4ace47`）。

### 1.2 热路径：每次 LLM 调用都重新脱敏全部历史

- `AgentRuntime.ts:1623-1631` 在每次 LLM 调用前**无条件**构造 llm.input 过程事件，不判断有没有监听者。
- `processEvents.ts:390-423` 对每个 section、每个工具描述、`stringifyDeveloperData(tool.parameters)` 的每个字符串叶子都调用一次门面。
- `processEvents.ts:425-431` 对历史里的**每一条消息**调用一次门面，没有缓存。

结果是：一个工具结果在运行中会被脱敏约“剩余迭代数 + 1”次（tool_end 一次，之后每次 llm.input 各一次）。按全量文本计，总量是迭代数乘以历史长度。

对统一版本的契约要求：

- 输出必须只由输入文本（和来源上下文）决定，才能在 runtime 实例内按内容缓存。2026-10-19 设计 D13 的“实例级 LRU，不用模块级状态”以此为前提，`config/side-effect-doctrine.json` 禁止模块级可变状态。
- 单次调用成本直接乘以历史长度。

粗测（附录 A 探针 5，单次运行，机器负载约 7.7，**只作量级参考**）：8000 字符的源码切片上门面耗时 0.35–0.99 ms，约为冻结 v3 的 1.1–3.3 倍；12.3 万字符的 `AgentRuntime.ts` 全文约 8 ms，约 1.4 倍。

### 1.3 间接消费方：读脱敏后的台账内容或标记

| 消费方 | 位置 | 依赖什么 |
|---|---|---|
| 落盘管线 | `EvidenceLedgerStore.ts:364-380`（append）、`:513-530`（`#transform`） | 先脱敏，超过 `EVIDENCE_ENTRY_MAX_CHARS` 就保头截断并附 `EVIDENCE_TRUNCATION_MARKER`（`:230`），再按落盘内容算 `contentHash = sha256:<hex>`（`:255-257`、`:379`） |
| freshness | `EvidenceLedgerStore.ts:438-466` | 有原文摘要时按 `HMAC(原文切片)` 比对（`:457-458`），与脱敏无关；没有摘要时（seed、跨进程续跑、其它 runtime 写入）按“同区间重切、同截断、**同脱敏、同上下文**”重算哈希（`:459-461`） |
| freshness 的调用方 | `tools/runtime/handlers/submitEvidenceExpansion.ts:139-155`（E5 终检，`EVIDENCE_STALE`）；`tools/runtime/handlers/evidence.ts:560`（evidence.get 回读） | stale 时拒绝提交，或返回存储内容 |
| 子区间切片 | `EvidenceLedgerStore.ts:283-325`（`sliceEntry`） | 按 `\n` 切行，把 `E-n@a-b` 映射到文件行号：**脱敏后行数必须等于原文行数** |
| 变换诊断 | `EvidenceLedgerStore.ts:489-499`（`describeContentTransformation`）；`ProductionEvidenceLedgerAuthority.ts:254-297`（capture warn）；`EvidenceCapture.ts:442-512`（循环台账 info） | 复算的结果必须与 append 逐字相同，否则诊断里会出现 `unknown` 变换。循环诊断里的 `markerKinds` 来自 `summarizeRedactionMarkers`（`EvidenceCapture.ts:486`） |
| seed | `EvidenceLedgerStore.ts:1053-1116`；入口 `loopLedger.ts:72-85` | 合成维度把兄弟台账已落盘的内容**再 append 一次**，会重新脱敏（`:1094-1102`，`contentIsSourceSlice:false`），依赖幂等 |
| evidence.get / search | `handlers/evidence.ts:508-575`（回读）、`:600-645`（get）、`:646-665`（search） | 方案 C：fresh 时回读原文并标 `verbatim:true`；否则返回存储内容，附 `redaction:{markers,lines}`，行号按 `entry.range.start` 起算（`:630`）。回读白名单只含 `source`、`config` 两类（`:441-443`）。search 在脱敏后的内容上做关键词匹配 |
| 标记统计 | `handlers/evidence.ts:383`、`:400-419`（`summarizeRedactionMarkers`） | 标记形态为 `\[(redacted(?:-[a-z]+)*)\]`；被 evidence.get、`recipeProductionAdapter.ts:249-280`（`copied-redacted-evidence` 诊断）和 `EvidenceCapture.ts:486` 共用 |
| search 分组行号 | `EvidenceCapture.ts:320`（拼 `${line}: ${content}`）→ `submitEvidenceExpansion.ts:67-92`（`/^(\d+):/` 派生 `file:NN-NN`） | 行首 `NN:` 不能被遮 |
| 终端 `path:NN:` | `submitEvidenceExpansion.ts:309-320`（`/^(.+?):(\d+):/`） | `grep -n` 输出的路径与行号不能被遮 |
| coreCode 包含校验 | `recipeProductionAdapter.ts:316-318`（按 fs 原文 `readSourceRange` 比对，`:140-185`） | 不读台账内容。模型从台账照抄被遮的片段时会被拒，靠 `copied-redacted-evidence` 提示与 evidence.get 回读兜底 |
| 来源路由 | `EvidenceCapture.ts:403-430`（secret-bearing 丢弃 range）；`EvidenceLedgerStore.ts:475-480`；`utils/redaction/sourcePolicy.ts:50-53`、`:415-430`（T3 的来源分类） | 台账内容同时取决于脱敏规则和 `evidenceFileClass.ts` 分类表。注意层次是反向的：`utils/redaction/sourcePolicy.ts` 依赖 `agent/evidence/evidenceFileClass.ts` |
| 持久评审 | `src/agent/evaluation/DurableSemanticReviewRuntime.ts:202-212`（每次 execute 重建 snapshotHash）、`:291`（`storeConfigHash` 进入 Core gateway）、`:365`（按 id 取条目） | 条目内容进入快照哈希与评审绑定。只读，不重新脱敏 |

### 1.4 不经过脱敏的通道（现状，统一重构不改变）

| 通道 | 位置 | 下游 |
|---|---|---|
| 模型历史 | `AgentRuntime.ts:2099`（`appendToolResult` 原文） | 模型。2026-10-19 设计 D12：不纳入 |
| `tool_call` 进度的 `args` | `AgentRuntime.ts:1882-1886`；钩子 `tool:execute:before` 的 `args`（`:1902-1909`） | 宿主 SSE `tool:start`（`Alembic/lib/http/routes/ai.ts:1038-1039`） |
| `tool_end` 进度的 `error` | `AgentRuntime.ts:2061-2068`（`envelope.text`） | 宿主 SSE `tool:end`（`ai.ts:1040-1049`） |
| `AgentResult.toolCalls` | `AgentRuntime.ts:1932`、`:2583` | 宿主 HTTP JSON（`ai.ts:595`、`:1075`）；evidence.get fresh 时回读的原文也走这条路 |
| 见证 profile | `EvidenceLedgerStore.ts:341-345`、`:521-523` | 宿主严格链（还没切换过去） |

设计 D11（阶段 5）原计划把 Agent 侧的 `tool_end` error 纳入脱敏，宿主出口另开跨仓包。脱敏统一后这些通道仍然存在，需要在统一设计里写明是否继续保持现状。

---

## 2. 跨仓消费方（只读核对）

### 2.1 Alembic（唯一生产宿主）

| 依赖 | 证据 | 依赖的是什么 |
|---|---|---|
| 加载方式 | `package.json` 的 `"@alembic/agent": "file:../AlembicAgent"`；`node_modules/@alembic/agent` 链接到 `../../../AlembicAgent` | 宿主运行的是 Agent 的 `dist/`。当前 `dist/agent/utils/redaction/` 里没有 `sourcePolicy.js`，`dist/agent/utils/Redaction.js` 中 `sourcePolicy` 出现 0 次，说明宿主看到的是早于 4e（`bf72957`）的构建，不是 HEAD |
| 过程事件二次脱敏 | `lib/recipe-pipeline/generate/execution/AgentRunProcessEvents.ts:25-27`（键名模式与 `sk-`/`AIza`/`Bearer` 值模式）、`:1076`、`:1105-1107`、`:785-789` | 只补遮三种值形态和若干键名，替换成自己的 `[redacted-secret]`。**不解析** Agent 标记，也不对脱敏后的文本求哈希（`:822-828` 的产物候选只打 `redactionState` 标签）。所以 Dashboard、SSE 与磁盘产物的召回实际依赖 Agent 侧 |
| sourceRefs | `lib/daemon/observability/JobDisplaySnapshotStore.ts:133`、`:492-507`、`:534-`（从过程事件 metadata 收集）；`lib/daemon/observability/PcvObservabilityLinkage.ts:297-311`、`:352-365`（读 `metadata.pcvNodeEvidence.sourceRefs`） | 读的是 Agent `sanitizeDeveloperData` 处理过的 metadata。实测 `lib/secret_key.rb:10-14` 会变成 `lib/secret_key.rb:[redacted]`（附录 A 探针 1），宿主拿到的是被破坏的引用。归一化后它被丢弃还是保留，**不确定**，未实测宿主 `normalizeSourceRefs` |
| 严格链的台账打开 | `lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts:151-156` | `createProductionEvidenceLedgerAuthority` **不传 `contentProfile`**，所以走默认脱敏 profile。全仓 `rg contentProfile Alembic/lib` 没有命中 |
| 严格链的捕获 | 同文件 `:244-253` | 只在 `read.get('E-1') === null` 时整份投影 capture；已有台账不重写 |
| 严格链的逐字节比对 | 同文件 `:294-317`（`assertExactLedgerProjection`），其中 `:312-313` 是 `entry.content !== decodeFile(file)` 和 `entry.contentHash !== hashBytes(Buffer.from(decodeFile(file)))`；`decodeFile` 在 `:425-427` | 默认 profile 下，**任何一个投影文件被脱敏改写或被截断，整场就失败**（`..._PROJECTION_MISMATCH`）。所以统一版本改写哪些文件，直接决定宿主切换见证 profile 之前，严格链对哪些项目可用 |
| 信任登记 | 同文件 `:166-169`；`lib/infrastructure/config/SemanticReviewTrustStore.ts:113-160`（`openCustody`）、`:132-133`（`POLICY_ROTATION_FORBIDDEN`）、`:136-141`（enrollmentKey 含 `evidenceStoreConfigHash`）、`:603-628`（policy 含 `evidenceStoreConfigHash`）；`lib/recipe-pipeline/generate/strict/StrictColdStartOrchestrator.ts:580-583`（续跑时传入 checkpoint 的 `policyHash`） | `storeConfigHash` 一变，新会话会生成新的 enrollment，续跑会话会抛 `STRICT_SEMANTIC_REVIEW_POLICY_ROTATION_FORBIDDEN` |
| HTTP 旁路 | `lib/http/routes/ai.ts:595`、`:1038-1049`、`:1075` | 见 1.4 |
| 标记解析 | `rg "\[redacted" Alembic/lib Alembic/bin Alembic/test` 只命中宿主自己的 `[redacted-secret]`（`AgentRunProcessEvents.ts:1076`、`:1106`；`test/unit/GenerateProcessEvents.test.ts:82`、`:157`） | 不依赖 Agent 词表 |
| 台账文件 | `rg "evidence-ledger\|evidence-witness" Alembic/lib Alembic/bin Alembic/test` 零命中 | 宿主不直接读 JSONL |

### 2.2 AlembicCore

| 依赖 | 证据 | 含义 |
|---|---|---|
| 条目契约 | `src/domain/knowledge/evidence-ledger/EvidenceLedgerContract.ts:40-42`（注释写着“content 是 verbatim 原文”）、`:63`（`EVIDENCE_ENTRY_MAX_CHARS = 8000`）、`:116-151`（结构守卫只查形状） | 注释与 Agent 默认 profile 的实际行为不一致。2026-10-19 设计计划在阶段 3 只改这条注释 |
| 哈希尺 | `src/shared/canonicalJson.ts:55-57`（`hashBytes` 输出 `sha256:<hex>`） | 与 Agent 的 `hashEvidenceContent`（`EvidenceLedgerStore.ts:255-257`）必须逐字节同式 |
| 快照 | `src/service/production/StrictFactExecution.ts:385-414`，其中 `:401-402` 要求 `hashBytes(Buffer.from(content)) === contentHash`；`snapshotHash` 是对条目（含 content）的规范哈希 | 内容一旦落盘，就被签进快照与评审绑定 |
| 直接见证 | 同文件 `:507-570`，其中 `:545` 是 `Buffer.from(content).equals(冻结字节)` | 只有零变换的内容才能通过 |
| 评审绑定 | `src/service/production/SemanticDispositionReviewExecution.ts:976-990`（`evidenceContentHash`、`evidenceEntryHash` 与 snapshotHash 逐项比对） | 已签名的评审依赖落盘字节**永不被改写** |
| freshness 与标记 | `rg "checkFreshness\|EVIDENCE_STALE" AlembicCore/src` 零命中；`rg "\[redacted" AlembicCore/src` 只命中 Core 自己按键名替换的 `src/service/project-context/interface/redaction.ts:1`、`:18` | Core 不参与 freshness，也不解析 Agent 标记。但 Core 的工具输出里可能本来就带 `[redacted]`，会被 Agent 的标记统计计入；统一版本也必须把它当作原子标记 |

### 2.3 AlembicDashboard 与 AlembicPlugin

- Dashboard：`rg "redacted" AlembicDashboard/src` 只命中界面文案（`JobsView.tsx:237`）和生成的 API 类型（`refPolicy: 'redacted-detailRef'`），不解析 Agent 标记。它读取 `visibleTextChars` 等元数据（`src/utils/JobProcessEvents.ts:319-326`），没有读 `developerContentChars`（脱敏后长度，`processEvents.ts:229`）。
- Plugin：只有 vendor 进来的 Core 副本里有 Core 自己的键名替换，与 Agent 无关。

---

## 3. 契约清单

### 3.1 必须保持

| # | 契约 | 消费者 | 证据 | 统一版本怎么守 |
|---|---|---|---|---|
| K1 | 门面签名 `redactDeveloperText(text: string): string`，入口文件仍是 `src/agent/utils/Redaction.ts` | 14 个调用点；`config/layer-contract.json:80` 把 processEvents 的运行时导入限定为这一个文件 | 1.1 节 | 内部模块可以任意重组，门面路径和签名不变 |
| K2 | 不进入公开面 | 签名快照 15/415；`src/production.ts:14-22` 只转出 authority | `node -e` 读签名快照：没有任何绑定名含 redact 或 witness | 新模块一律内部，不新增包出口或运行时绑定 |
| K3 | 纯函数、确定性、全函数（不抛错，失败时多遮而不是抛错）；没有模块级可变状态 | `describeContentTransformation` 复算必须与 append 一致（`EvidenceLedgerStore.ts:483-499`）；redacted-hash freshness（`:459-461`）；热路径缓存（1.2）；processEvents 投影“绝不抛出”（`processEvents.ts:485-498` 的退化路径、`:519`）；append 抛错会被包成 `EvidenceCaptureError`（`EvidenceCapture.ts:529-540`） | 现状靠 `legacyFloor.ts:506-515`（skeleton）和 `:1450-1462` 失败即关，不向外抛错 | 新引擎保留“内部异常就按行整行遮蔽”的兜底，并为兜底记诊断 |
| K4 | 幂等，任何来源上下文下都满足 `f(f(x)) = f(x)`；输入里已有的完整标记视为原子 | seed 重新 append（`EvidenceLedgerStore.ts:1094-1102`）；processEvents 对已经脱敏的文本再处理（宿主回放、钩子附件） | 探针 1：11 个结构样本全部幂等；`[redacted]`、`password=[redacted]`、`[redacted-unaligned]` 原样保留 | 性质测试覆盖无上下文和 terminal、secret-bearing 上下文 |
| K5 | 裸换行数守恒 | `sliceEntry`（`:283-325`）；evidence.get 的 `redaction.lines`（`evidence.ts:630`）；search 分组的逐行 `NN:`；`checkFreshness` 的同区间重切 | 现状由 `legacyFloor.ts:1450-1462` 的行数自检兜底；探针 1 中各样本的行数都保持 | 渲染只在被遮区间内放回裸换行；行数自检作为最后防线 |
| K6 | 来源单调：任何上下文下的遮蔽 ⊇ 未知来源下的遮蔽；source、config、no-file 与缺省上下文输出和未知来源逐字相同 | 台账同尺（append、freshness、describe 传同一上下文，`EvidenceLedgerStore.ts:88-104`）；方案 C 的回读只放行 source、config 两类 | `Redaction.ts:21-25`；探针 2：`src/a.ts` 上下文与未知来源逐字相同，terminal 下 `MY_TOKEN_X=` 才被遮，`.env` 下每个值都被遮 | 来源层只追加；“source、config 与未知来源相同”若要改变，属于台账哈希规范变化（见 B1） |
| K7 | 台账管线顺序：先脱敏，再截断到 8000，再按落盘内容算哈希 | Core 快照与哈希尺（2.2）；安全上，截断不能把一个还没遮住的秘密切成检测不到的前缀 | `EvidenceLedgerStore.ts:513-530`；Core `EvidenceLedgerContract.ts:63` | 顺序不变；截断常量继续引用 Core 的 `EVIDENCE_ENTRY_MAX_CHARS` |
| K8 | 内容哈希公式是 `sha256:` 加 UTF-8 字节的十六进制，与 Core 的 `hashBytes` 同式 | Core 快照（`StrictFactExecution.ts:401-402`）；宿主严格链（`Factory.ts:313`）；hydrate 自洽校验（`EvidenceLedgerStore.ts:701-707`） | 同左 | 不动 |
| K9 | 写时脱敏，读路径从不重新变换已落盘内容（hydrate 只做自洽校验） | Core 快照、评审绑定、已签名的评审（2.2）；新旧两种内容可以同处一个 JSONL | `#hydrate`（`EvidenceLedgerStore.ts:665-734`）中没有 redactor 调用 | 统一版本**禁止**做“旧台账按新规则重写”的迁移，否则已签名的快照和评审全部失效 |
| K10 | 见证通道零变换：构造时拒绝任何 redactor（`EvidenceLedgerStore.ts:341-345`），`#transform` 恒等（`:521-523`），闸门只拒绝不改写（`witnessGate.ts:1-23`、`:598-618`） | 宿主严格链（切换之后）；Core 直接见证（`:545`） | 探针 3：见证条目 `content === source` | 统一的检测器表如果供见证闸门复用，只能复用“命中判定”，不能复用渲染 |
| K11 | 公开 capture facet 的字段白名单不变（`ProductionEvidenceLedgerAuthority.ts:23`、`:328-391`）；来源上下文只能从 tool、file、range 推出，不能由调用方注入 redactor 或策略（`:112-124`） | 宿主 capture | 同左 | 新的来源信息若需要更多字段，只能在 Agent 内部推导 |
| K12 | 标记形态：方括号内是 `redacted` 加可选的 `-小写kebab` 后缀，不带空格；完整标记原子 | `summarizeRedactionMarkers`（`evidence.ts:383`）及其三个使用方；模型可见的提示（`evidence.ts:576-590`；`recipeProductionAdapter.ts:265`） | 跨仓零解析（0.3）；词表见 `utils/redaction/hiddenSpans.ts:25-33` | 新增标记时沿用 kebab 形态。`[redacted-unaligned]` 只由多版本底线产生，统一后可以退役，消费方的正则不受影响。换成带空格的“类型标记”会让统计和原子性同时失效（2026-10-19 设计 4.6 节已否决） |
| K13 | 展示通道的召回不低于宿主的预期：宿主只补遮三种值形态 | Dashboard、SSE、磁盘产物（2.1） | `AgentRunProcessEvents.ts:25-27`、`:1105-1107` | 统一版本对开发者事件的遮蔽范围若有收窄（修误伤除外），按 3.3 逐条确认 |
| K14 | 默认 profile 的 `storeConfigHash` 公式与标签 `'redact-developer-text-v1'` 保持不变，直到宿主切换见证 profile 时一次性轮换（D6，2026-10-19 用户批准） | 宿主信任登记（2.1） | `ProductionEvidenceLedgerAuthority.ts:491-508`；测试钉住：`test/production-evidence-ledger-authority.test.ts:715-745`、`test/evidence-ledger-readback.test.ts:940-955`、`test/production-evidence-witness-profile.test.ts:447-458` | 统一版本按 D6 不改这个标签。是否借这次统一提前轮换，见 B2，需要用户决定 |

### 3.2 可以变，但需要知会或迁移

| # | 变化 | 影响 | 知会对象与处理 |
|---|---|---|---|
| B1 | 台账内容哈希规范随规则变化（统一版本的输出与 HEAD 不同） | 只影响带 range 的 code.read 条目，并且只影响**没有原文摘要**的那部分：seed 条目、跨进程续跑 hydrate 的条目、其它 runtime 写入的条目。这些条目一次性判 stale（`EVIDENCE_STALE`，重新采集即自愈）。同一 runtime 内有 HMAC 摘要的条目不受影响（`EvidenceLedgerStore.ts:449-458`）。合成维度 seed 后的内容是“新规则作用于旧输出”，旧版本多遮的标记无法撤回，跨升级的 job 内会多出一次 stale | 只知会，不需要数据迁移（K9）。提交说明写明比例和自愈路径。比例由实施方在三仓语料上实测：统一版本相对 HEAD 输出不同的文件数 |
| B2 | 默认 profile 的 `storeConfigHash` 标签 | 标签自 `8284aa7`（2026-07-28，引入 production authority）起一直是常量，此后 `Redaction.ts` 与 `utils/redaction/` 共有 8 个改变输出的提交（`1b394ce`、`d113986`、`b60a61e`、`d0462bf`、`dbc078f`、`e6ce049`、`bf72957`、`125a125`，`git log -- src/agent/utils/Redaction.ts src/agent/utils/redaction`），4e 加入来源规则后也没变，所以台账身份不反映规则（已知债务）。轮换的后果：宿主新会话在 `openCustody` 中新建 enrollment（`TrustStore.ts:141-160`）；带 `expectedPolicyHash` 的续跑会话抛 `POLICY_ROTATION_FORBIDDEN`（`:132-133`） | **待用户决定**：(a) 按 D6，统一时不轮换，随宿主切换见证 profile 一次性轮换（与已批准决定一致）；(b) 统一时轮换一次，宿主要求升级前跑完或重开续跑会话。无论选哪项，都在派发说明里知会宿主 |
| B3 | 宿主切换见证 profile 之前，严格链可用的文件集合 | 宿主现在走默认 profile，统一版本多遮或少遮哪些投影文件，直接改变严格链对哪些项目可用。按 2026-10-19 设计的统计，按项目计本来就基本不可用（任一版本改写的文件：AlembicAgent/src 18 个、AlembicCore/src 11 个、Alembic/lib 13 个；超过 8000 字符的另计） | 知会宿主。统一版本的验收报告增加一项：三仓投影文件中“输出 ≠ 原文”的文件数，对比 HEAD。根治靠派发行 L7-P11（见证 profile 切换） |
| B4 | 见证闸门的规则与 `WITNESS_GATE_POLICY_ID = 'evidence-witness-gate-t1-subset-v1'`（`witnessGate.ts:29`） | `witnessGate.ts` 自带一份与 `detectors.ts` 同名的前缀 token、JWT、PEM 规则（`witnessGate.ts:384-575` 对照 `detectors.ts:1242-1375`、`:1667`），是代码库内的第二份实现。PEM 私钥块判定在 `detectors.ts` 里还没有对应规则（阶段 4c 未落地），目前只存在于闸门里。策略 id 进入见证 profile 的 `storeConfigHash`（`ProductionEvidenceLedgerAuthority.ts:491-500`），拒绝消息格式 `ALEMBIC_AGENT_EVIDENCE_WITNESS_REJECTED:<reason>:<kind>[ rule=<id>] file=<json>`（`witnessGate.ts:624-630`）已写进派发行 | **宿主目前零消费**（没有 `contentProfile` 调用），所以在宿主切换之前合并规则表、改策略 id，都不会影响任何信任登记。切换之后再改闸门语义，就需要轮换。若改动，先同步更新派发行 32 中的 storeConfigHash 组成与错误格式说明 |
| B5 | 见证闸门的 U+FFFD 近似规则（`witnessGate.ts:611-613`） | 会误拒合法含 U+FFFD 的文件 | 按派发行 32：宿主在字节层预检 UTF-8 之后，Agent 再去掉这条规则。与统一重构无先后依赖 |
| B6 | 开发者事件、stderr、钩子诊断的可见文本 | 宿主与 Dashboard 不解析标记，代码不用改，但用户可见；宿主 dist 重建后才生效 | 知会，写进发布说明。同步改钉住确切输出的测试（第 4 节） |
| B7 | 结构化元数据的误伤修正：`sourceRefs`、`[evidence]` 标注、search 分组 `NN:`、终端 `path:NN:` | 宿主 sourceRefs 消费方（2.1）、`submitEvidenceExpansion` 的行号派生（1.3）会看到修正后的值。属于改善，但改变了宿主可见内容 | 2026-10-19 设计 D8 已批准“代理字节”的定义（`NN: `、`[evidence] `、`E-n=`、`:a-b`、`; `）。sourceRefs 的纯数字后缀豁免以“引用已对项目文件索引解析”为前提。按用户 2026-10-23 的解读，这些属于对旧版本的有意差异，逐条列入 3.3 交确认 |
| B8 | processEvents 按键名整值替换的规则（`processEvents.ts:563-575`） | 这是 Agent 内第二套独立规则：键名匹配 `/api[_-]?key\|token\|secret\|password\|authorization\|credential/i` 时整值替换为 `[redacted]`，只有六个数值型 token 计数例外。字符串型的 `outputTokens`、`tokenBudget` 也会被替换（`test/runtime-efficiency.test.ts:1797-1800` 钉住），工具参数 schema 里名为 token 的属性也会被替换 | 统一设计要决定：并入单一引擎，作为结构化键规则；还是保留为投影层策略。无论哪种，都在 3.3 列出它对 HEAD 的差异 |
| B9 | 门面的诊断报告形状（`FloorReport`、`SourcePolicyResult.source.{path,skips,ruleHits,sourceChars,seedChars,sourceClass}`） | 生产侧只有 `ProductionEvidenceLedgerAuthority.ts:179-209` 读取（debug 日志字段）。`redactDeveloperTextInContextWithProvenance` 只供测试 | 内部契约，与调用方同一提交里一起改；日志字段名变化写进提交说明 |
| B10 | 内部类型与模块位置：`EvidenceRedactor`（`EvidenceLedgerStore.ts:104`）、`EvidenceRedactionContext`（`:97-101`）、`RedactionSourceContext`（`sourcePolicy.ts:66-70`）；`sourcePolicy` 依赖 `evidenceFileClass` 的反向层次 | 全是内部接口 | 可以重组。`test/EvidenceLedgerBoundary.test.ts:33-36` 写死了 `frozenBaselines.ts`、`hiddenSpans.ts`、`legacyFloor.ts` 三个文件名，必须同一提交改掉 |
| B11 | `evidenceFileClass.ts` 分类表 | 分类结果决定 T3 规则（台账哈希）、secret-bearing 丢弃 range（`EvidenceCapture.ts:403-430`）和回读白名单。改分类表等于改台账哈希规范 | 与 B1 同口径知会 |
| B12 | 宿主看到的 dist | 当前 dist 早于 4e（2.1），宿主还没见过来源规则 | 统一版本落地后从干净 HEAD 重建 dist，对应派发行 107 |

### 3.3 消费方视角下的有意差异候选（需逐条交用户确认）

附录 A 探针 4 在 HEAD 的冻结副本上实测，每格是该版本的输出。冻结副本与 git 原版的一致性由仓内黄金摘要测试守护，本次没有另行比对。

| 输入（合成） | v0 246055e | v1 1b394ce | v2 d113986 | v3 b60a61e | HEAD 门面 | 受影响的消费方 |
|---|---|---|---|---|---|---|
| `lib/secret_key.rb:10-14` | 原样 | 原样 | 原样 | `lib/secret_key.rb:[redacted]` | 同 v3 | 宿主 sourceRefs（JobDisplaySnapshotStore、PcvObservabilityLinkage）、tool_end 事件里的 `[evidence]` 标注、PCV 元数据 |
| `lib/secret_key.rb:10: def x`（`grep -n` 输出） | 原样 | 原样 | 原样 | `lib/secret_key.rb:[redacted] def x` | 同 v3 | `submitEvidenceExpansion.ts:309-320` 的 `path:NN:` 派生；终端台账条目 |
| `5: token:\n6: value`（search 分组） | 原样 | 原样 | `5: token:\n[redacted] value` | 同 v2 | 同 v2 | `submitEvidenceExpansion.ts:67-92` 少派生一个 `file:6-6` |
| `password:\n12: x\n13: y` | 原样 | 原样 | `password:\n[redacted] x\n13: y` | 同 v2 | 同 v2 | 同上 |
| `if (token === null) return;` | 原样 | 原样 | `if (token =[redacted] null) return;` | 原样 | 同 v2 | 开发者事件可读性；台账 code.read 存储内容（fresh 时由回读兜底） |
| `apiKey: this.apiKey,` | `apiKey: [redacted],` | 同左 | 同左 | 同左 | 同左 | 四个版本一致，不是版本差异；消费端靠方案 C 回读解决，统一时不需要确认 |
| processEvents metadata `tokenBudget: 5000`、`outputTokens: '20'` | — | — | — | — | `[redacted]` | 键名规则（B8），与四个历史版本无关，是 processEvents 自己的规则 |

前五行从消费方看都是误伤：被遮的是行号、路径或运算符，不是秘密。统一版本如果不再遮这些内容，就构成“对某些旧版本少遮”，需要按 2026-10-23 解读逐条列给用户。本表只给出消费方影响；对应的规则或路由方案由统一设计给出。

### 3.4 统一后仍然存在的现状缺口（不属于引擎本身，列出以免被误认为已解决）

| 缺口 | 证据 | 归属 |
|---|---|---|
| 跨进程、seed 条目的假 fresh：被遮字节在文件里改了，按脱敏哈希比对仍判 fresh | 探针 3：在跨进程风格重开的 store 上，把 `this.apiKey` 改成 `this.apiKez` 后仍判 `fresh` | 方案 C 已接受的边界（D4）；统一版本只能在被遮区域更小时减轻，不能消除 |
| 旁路三条通道是原文 | 1.4 | D11（阶段 5，跨仓） |
| `evidence.get` 的模型可见描述仍写着 “never touches the file system” | `src/tools/runtime/registry.ts:732` | RED-P2b 遗留 (c)，收尾清理包 |
| 原文摘要表没有淘汰上限 | `EvidenceLedgerStore.ts:178-213`；RED-P2b 遗留 (b) | 脱敏线终审判定 |

---

## 4. 测试里钉住的消费方契约（统一实施时要同步处理）

这里只列消费方层面的测试。引擎自身的 `test/redaction-*.test.ts` 与 `test/fixtures/redaction-*` 由测试资产方向的审查负责。

| 测试 | 钉住的内容 | 统一时的处理 |
|---|---|---|
| `test/EvidenceLedgerBoundary.test.ts:33-36` | `utils/redaction/` 下必须含 `frozenBaselines.ts`、`hiddenSpans.ts`、`legacyFloor.ts` | 改成新模块名或不写死文件名，同时保留“不得引用 Pcv”的检查 |
| `test/production-evidence-ledger-authority.test.ts:715-745`、`test/evidence-ledger-readback.test.ts:940-955`、`test/production-evidence-witness-profile.test.ts:447-458`、`:465-510` | 默认与见证两种 profile 的 storeId、storeConfigHash 公式 | 按 K14、B2 的决定保持或更新 |
| `test/witness-gate-rules.test.ts:380` | `WITNESS_GATE_POLICY_ID` 的值 | 按 B4 的决定 |
| `test/helpers/developerRedaction.ts:8-40`（被 `test/llm-input-layering.test.ts`、`test/hook-system.test.ts` 共用） | 引号标量、JSON 数值、嵌套 JSON、JSON 字符串数组的整值遮蔽和确切输出 | 这些是展示通道的召回底线（K13），统一版本应保持 |
| `test/hook-system.test.ts:314-316`、`test/hook-system-run-diagnostics.test.ts:85` | `password=[redacted] …` 确切文本 | 同上 |
| `test/runtime-efficiency.test.ts:1768-1801` | processEvents 按键名替换的结果 | 按 B8 的决定 |
| `test/evidence-ledger-readback.test.ts`、`test/evidence-ledger-store-content-transformation.test.ts`、`test/EvidenceLedgerStore.test.ts`、`test/evidence-ledger-hardening.test.ts` | 回读、变换诊断、哈希等于脱敏后内容的哈希、`.env` 在上下文下的输出 | 断言“同尺”的部分保持；断言确切脱敏文本的部分，按统一版本的输出更新，并写明原因 |

建议把“消费方集成测试不改且全部通过”作为统一版本的一项验收：`EvidenceCapture`、`EvidenceLedgerStore`、`evidence-ledger-store-content-transformation`、`evidence-ledger-readback`、`production-evidence-ledger-authority`、`production-evidence-witness-profile`、`hook-system`、`hook-system-run-diagnostics`、`llm-input-layering`、`runtime-efficiency`。确实需要改的断言逐条说明原因。

---

## 5. `cross-repo-dispatch.md` 中的相关派发行

行号按 [../cross-repo-dispatch.md](../cross-repo-dispatch.md) 当前版本。

| 行 | 派发行 | 与统一重构的关系 | 建议 |
|---|---|---|---|
| 14 | §1 L7-P11 过渡：capture 发生变换时的 warn 诊断（`9781ea5`） | 统一版本必须继续让 `describeContentTransformation` 与 append 同尺（K3） | 不变 |
| 32 | §2 L7-P11 补充（RED-P3a `b4ace47` 复查发现）：见证 profile 的 storeId 与 storeConfigHash 组成、U+FFFD 规则去留、拒绝错误格式 | 如果统一时合并见证闸门规则或改策略 id（B4），这一行的组成与格式说明要同步改 | 宿主切换前先定下 B4，再更新此行 |
| 33 | §2 L7-P11（high）：宿主改用见证 profile、预检、旧台账处理、信任登记轮换；默认 profile 的 storeConfigHash 在切换前保持不变（D6） | 宿主切换之前，默认 profile 继续承担严格链，统一版本改写的文件集合会改变严格链的可用范围（B3）；标签是否提前轮换见 B2 | 在此行补一句：统一版本落地后，宿主在切换前看到的严格链可用文件集合会变化 |
| 68 | §5 问题 8（见证台账是否保存未脱敏源码） | 已在 2026-10-19 随 D5 答复（[../decisions.md](../decisions.md) 第 4 节第 8 问），这一行的“需要用户答复”已经过时 | 总控整理时标为已答复 |
| 93 | §4 L7-P11 见证 profile `b4ace47`，默认 profile 不变 | 同 32、33 | 不变 |
| 106 | §5 RED-P2 `2729487`：宿主 `ai.ts:595`、`:1075` 原样返回 `toolCalls`，evidence.get fresh 时回执是原文；归入 D11/阶段 5 跨仓 | 统一重构不改变旁路（1.4） | 不变；统一设计里写明旁路仍是非目标或仍待决 |
| 107 | §5 宿主 `node_modules/@alembic/agent` 指向本仓 `dist/` | 当前 dist 早于 4e（B12） | 统一版本落地后从干净 HEAD 重建 dist |

建议总控在统一设计确认后新增一条知会行。本文不修改派发文件。知会行内容如下：

> 脱敏统一版本（提交待填）：
> - 开发者事件、stderr、钩子诊断的可见文本变化（B6）；
> - sourceRefs、`[evidence]` 标注、`NN:`、`path:NN:` 不再被误遮（B7，按用户逐条确认的差异表）；
> - 台账在途条目一次性 stale，可自愈（B1）；
> - 宿主切换见证 profile 之前，严格链的可用文件集合变化（B3）；
> - 默认 storeConfigHash 是否轮换（B2 的决定）；
> - 需要从干净 HEAD 重建 dist。
>
> 宿主代码不需要改。若 B2 选择轮换，需要在升级前跑完或重开续跑中的严格会话。

---

## 6. 不确定项

- 宿主 `normalizeSourceRefs` 拿到 `lib/secret_key.rb:[redacted]` 后是丢弃还是保留，没有实测（2.1）。
- 用户本机各 dataRoot 的信任登记里，是否已有基于当前默认 storeConfigHash 的 enrollment 和续跑中的 checkpoint，不能静态确认。这决定 B2 选 (b) 时的实际影响面。
- 工作区以外（用户脚本、外部工具）是否直接读 `.asd/evidence-ledger/*.jsonl`，无法确认。工作区四个仓库都没有直接读取。
- 1.2 的耗时是负载约 7.7 时的单次测量，只作量级参考，不能当性能基线。
- 3.3 表依赖冻结副本与 git 原版一致。这一点由仓内黄金摘要测试守护，本次没有另行用 `git show` 比对。

---

## 附录 A　复现方法

在 AlembicAgent 根目录执行。`tmp/` 已被 `.gitignore` 忽略，用完后删除。

```sh
W=tmp/u4-consumer-probe && mkdir -p "$W"
git archive HEAD | tar -x -C "$W"
ln -s <workspace>/AlembicAgent/node_modules "$W/node_modules"
ln -s <workspace>/AlembicCore "$W/AlembicCore"
# 把探针写进 $W/test/ 下，然后：
(cd "$W" && npx vitest run test/<probe>.test.ts --maxWorkers=1 --reporter=verbose)
rm -rf "$W"
```

探针内容与结果（2026-10-23，HEAD `1d03823`）：

1. **门面对结构样本的输出、幂等与行数**：对 `redactDeveloperText` 逐个输入，打印 `f(x)`、`f(f(x)) === f(x)` 和换行数是否相等。11 个样本全部幂等、行数相等；其中结构样本的输出见 3.3 表的 HEAD 列，另有 `JWT_SECRET=!SYNTHETICpw` → `JWT_SECRET=[redacted]`，`[redacted]`、`password=[redacted]`、`value [redacted-unaligned] tail` 原样不变。另外 `createAgentProcessEvent` 的 metadata 输出为 `pcvNodeEvidence.sourceRefs: ["lib/secret_key.rb:[redacted]","src/a.ts:1-2"]`，`apiToken` 变为 `[redacted]`。
2. **来源上下文**：`redactDeveloperTextInContext` 的结果如下：
   - `MY_TOKEN_X=SYNTHETICvalue123`：未知来源原样，terminal 下遮蔽；
   - `.env` 文件：每个值都遮蔽；
   - `src/a.ts` 上下文：与未知来源逐字相同。
3. **台账身份与 freshness**：
   - 默认 profile 的 `storeConfigHash` 可以按 `{authorityKind, persistence, redaction:'redact-developer-text-v1', storeId}` 复算，与见证 profile 不同；
   - capture `apiKey: this.apiKey,` 后存储为 `apiKey: [redacted],`，`contentHash` 等于存储内容的 sha256；
   - 新建不带摘要表的 store 重开同一台账（跨进程形态）：原文判 `fresh`，把被遮字节改掉后仍判 `fresh`（假 fresh）；
   - 见证 profile 下 `content === source`，闸门对普通源码返回 null。
4. **跨版本对照**：对 `frozenBaselines.ts` 的 `redactAt246055e`、`redactAt1b394ce`、`redactAtD113986`、`redactAtB60a61e` 和门面逐个输入，结果即 3.3 表。
5. **粗测耗时**：对三个源码文件的全文和前 8000 字符，各跑 5 次，比较门面与 `redactAtB60a61e` 的平均耗时，结果见 1.2。

跨仓扫描命令（在 `<workspace>` 下执行）：

```sh
rg -n "redactDeveloperText|utils/Redaction|\[redacted" Alembic/lib Alembic/bin Alembic/test AlembicDashboard/src
rg -n "createProductionEvidenceLedgerAuthority|contentProfile|verbatim-witness|EVIDENCE_WITNESS_REJECTED|storeConfigHash|evidence-ledger|evidence-witness" Alembic/lib Alembic/bin Alembic/test
rg -n "\[redacted|checkFreshness|EVIDENCE_STALE" AlembicCore/src
rg -n "\[redacted|redactDeveloperText|evidence-ledger|contentProfile" AlembicPlugin -g '!node_modules' -g '!dist'
grep -c sourcePolicy AlembicAgent/dist/agent/utils/Redaction.js   # 0：dist 早于 4e
```
