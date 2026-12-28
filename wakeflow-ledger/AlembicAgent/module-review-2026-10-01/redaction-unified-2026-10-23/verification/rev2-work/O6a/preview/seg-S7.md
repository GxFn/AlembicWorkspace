## 7. 契约与兼容

### 7.1 保持不变

| # | 契约 | 怎么守 |
|---|---|---|
| K1 | `redactDeveloperText(text): string`；文件仍是 `src/agent/utils/Redaction.ts`；14 个调用点不改 | 门面只改内部 |
| K2 | 不进入公开面（签名快照：15 个出口、415 个绑定，HEAD `config/agent-public-api-signatures.json` 实测） | 新模块一律内部；`rules/gate.ts` 只由 `evidence/witnessGate.ts` 使用 |
| K3 | 纯函数、确定、全函数 | 第 4.6、4.8 节 |
| K4 | 幂等，任意来源；seed 重新追加依赖它 | INV-05 |
| K5 | 裸换行数守恒（`sliceEntry`、`evidence.get` 的行号） | INV-06 |
| K6 | 来源单调；source、config、no-file 与未知来源逐字相同（相同声明下） | INV-03 |
| K7 | 台账顺序：先脱敏，再截到 8000，再算哈希 | `EvidenceLedgerStore#transform` 不改 |
| K8 | `contentHash = sha256:` + UTF-8 字节十六进制（与 Core `hashBytes` 同式） | 不改 |
| K9 | 写时脱敏，读路径从不重写；禁止旧台账按新规则重写的迁移 | 不提供迁移 |
| K10 | 见证零变换；闸门只拒绝；闸门判定与现行逐例相同（R8） | `rules/gate.ts` 只用完整形态判定，不渲染；`gateParams` 缺省值抄录现行参数（INV-09） |
| K11 | 来源只能从可信的 tool、file、range 推出 | 门面内分类；`EvidenceRedactor` 类型不变 |
| K12 | 标记形态 `[redacted(-kebab)*]`；完整标记原子 | 词表不变 |
| K13 | 展示通道召回不低于宿主预期 | INV-01 |
| K14 | 默认 profile 的 `storeConfigHash` 标签 `'redact-developer-text-v1'` | 按 D6 不改（QD-24(a)） |
| K15 | `redactDeveloperTextInContext` 的 `{tool, file}` 上下文形状 | 不改 |
| K16 | 见证闸门策略 id `WITNESS_GATE_POLICY_ID = 'evidence-witness-gate-t1-subset-v1'`、拒绝格式 `ALEMBIC_AGENT_EVIDENCE_WITNESS_REJECTED:<reason>:<kind>[ rule=<id>] file=<json>` 与 `rule=` 的取值 | R8：并表后规则 id 逐字沿用现行闸门 id（`github-token`、`pem-private-key-block` 等），策略 id 不升级（第 7.3 节） |

### 7.2 一次性变化与知会

| # | 变化 | 影响与处理 |
|---|---|---|
| B1 | 台账内容哈希随规则变化 | 只影响没有原文摘要的 code.read 条目（seed 条目、跨进程续跑重新载入的条目、其他 runtime 写入的条目），一次性 `EVIDENCE_STALE`，重新采集即自愈。同一 runtime 内有 HMAC 摘要的条目不受影响（`EvidenceLedgerStore.ts:449-458`）。RU-10 在三仓语料上实测“新输出 ≠ HEAD 输出”的文件比例，RU-11 写进提交说明。标记选定与 PEM 行片渲染（QD-09）同样改变哈希，计入同一比例 |
| B1′ | seed 核查 | seed 重新 append 时传入的来源上下文是否与原条目一致。不一致只会多遮、不会泄漏，但影响哈希稳定，RU-11 核实 |
| B2 | 默认 `storeConfigHash` 标签 | 按 D6 不轮换，随宿主切换见证 profile 一次轮换（QD-24(a)）。已知债务：标签不反映规则；引擎指纹写进台账诊断日志供追溯 |
| B3 | 宿主切换见证之前，严格链可用的文件集合 | 多遮会让更多投影文件失配。RU-10 报告三仓投影文件中“输出 ≠ 原文”的文件数，与 HEAD 对比 |
| B4 | 见证闸门 | R8：并入规则表后判定、规则 id、策略 id、拒绝格式都不变，宿主零影响，派发文件第 32 行的组成说明不用改。闸门扩展（AWS、OpenAI、`AIza` 长度、`ghp_` 长度区间等）一律单列待确认（第 13 节），默认不扩展；若获批，同一提交修改规则表与 `gate-params.json`、升级策略 id，并另行知会宿主 |
| B5 | U+FFFD 规则 | 无先后依赖，按派发行 32 处理 |
| B6 | 开发者事件、stderr、钩子诊断的可见文本 | 宿主与 Dashboard 不解析标记，代码不用改；需要重建 dist。可见文本变化见第 8.4、8.5 节（多遮、标记选定、PEM 按逻辑行片各写一个标记、结构换行规范化重出）；开发者事件中的结构化数据改为紧凑 JSON，超过 64 层写 `[depth-limited]` 占位（不是脱敏标记，不进词表）（RU-12） |
| B7 | 结构化元数据的误伤修正（`[evidence]` 标注、code.search `NN: `、已解析 sourceRefs 的数字后缀） | D8 范围内；`rel.source-ref` 只在 sourceRefs 类字段的字符串叶子上生效（字段级）。批准的其他放行另行知会 |
| B8 | processEvents 与 PCV 元数据键规则 | 行为不变，只增加 T2 两个词（`passwd`、`passphrase`），期望由 `metadata-keys.json` 数据表断言（第 3.5.8 节） |
| B9 | 报告形状 | `FloorReport`、`SourcePolicyResult` 删除，换成 `RedactionReport`。`ProductionEvidenceLedgerAuthority.ts:179-209` 的日志字段同一提交更新（删 `path`、`seedChars`，加 `rules`、`releases`、`events`、`failClosed`），并修“appended redaction”口径错误 |
| B10 | 内部类型与模块 | `EvidenceRedactionContext` 不变；`RedactionSourceContext` 改名为 `RedactionContext`；`test/EvidenceLedgerBoundary.test.ts:33-36` 写死的三个文件名同一提交改为新模块清单，保留“不得引用 Pcv”的检查 |
| B11 | `LoopContext` 新增可选回调 `declareEvidenceAnnotation`、`declareResolvedSourceRef`，并加入 `ToolLoopPort` 的 `Pick` 列表；PCV 经 `createPcvNodeEvidence` 的 ctx 取得回调；processEvents 对 sourceRefs 类字段叶子走字段级入口 | 内部契约，AgentRuntime 注入；缺席时零行为，只会多遮 |
| B12 | 宿主看到的 dist 早于 4e | 从干净 HEAD 重建 dist（派发行 107） |
| B13 | 超过 4 Mi 字符的台账内容整篇骨架 | RU-10 统计三仓中超限文件数，RU-11 知会 |
| B14 | 输出长度 | 行片渲染与 wrapped 引号使最坏输出 ≤ 15n + 16（第 6.3 节），可达构造约 11.5n；真实形态中最密的是块覆盖吞入的短代码行。台账的 8000 截断在脱敏之后（K7），不受影响 |

### 7.3 读回 HMAC 与见证 profile

- 方案 C 的回读与 HMAC 原文摘要（`2729487`、`78c3e89`）按原文切片计算，不经过脱敏，不受影响。跨进程的假 fresh 边界（D4 已接受）不变。摘要表没有淘汰策略（RED-P2b 遗留），不在本次范围。
- 见证 profile 管线不变（`b4ace47`）。闸门改用规则表的 `gate` 子集与 `gateParams`（RU-13，并表本身为【待确认】QD-20）。按 R8【总控裁定】，参数默认与现行 `witnessGate.ts` 完全相同：
  - RU-05 把现行 `RULE_TABLE`（`witnessGate.ts:384-582`）的判定参数一次性抄录为数据表 `test/fixtures/redaction-rules/gate-params.json`：各规则正文、`LEFT_BOUNDARY` 与 `RIGHT_BOUNDARY`、JWT 的确认函数、`26a3a2b` 对单行 PEM 累积“列分割 base64 形态”的要求、规则顺序与规则 id。这张表只是数据，不是旧代码 oracle；第 3.7 节第 7 项断言规则表的闸门子集与它相等。
  - 只用完整形态，不用截断形态；`sk-` 在闸门上与现行一致；AWS、OpenAI 不进子集。
  - 拒绝格式不变，`rule=` 的值沿用现行 id；`WITNESS_GATE_POLICY_ID` 不升级；`witness-gate-rules.test.ts` 与 `production-evidence-witness-profile.test.ts` 不改且通过。
  - 附带消除闸门自身 PEM 正则的回溯（PERF-O），是等价改写：判定逐例相同由上述两个测试、数据表与 RU13-G4 的三仓源码零命中保证；全量等价核对（catalog 与三仓源码上新旧判定逐例相同）用一次性 `tmp/` 脚本完成，结论记台账，仓内不留新旧对照测试（R1）。
- **闸门扩展**一律【待确认】，默认不扩展：`fmt.openai-key`（带左边界）、`fmt.aws-access-key-id` 进闸门；`AIza` 由恰好 35 放宽；`ghp_`、`npm_` 由恰好 36 放宽到 36–255；fine-grained PAT 与 Anthropic 的形态放宽。每一项都会改变闸门的拒绝集合，获批时同一提交修改规则表与 `gate-params.json`、升级策略 id 并知会宿主；投影守卫因此新增的命中见第 9.10 节。

### 7.4 CON-11：默认 profile 是否继续注入 T3

【待确认 QD-24(b)】：继续注入。会写盘的 profile 不应为了提高严格链的可用性而降低脱敏；严格链的可用性靠宿主切换见证 profile（L7-P11）解决。

### 7.5 诊断接入（RED-P1b 并入）

- **台账**：`redactLedgerContent` 改用带报告的内部入口 `redactEvidenceContent`。`failClosed` 不为 null 记 warn（条目 id、tool、file、来源类别、原因、计数，按条目限流）；有 `window-extend`、`unterminated-*`、`depth-exceeded`、`literal-clamp`、`literal-overrun`、`delimiter-absorb`、`carrier-ambiguous` 事件记 debug。`boundary-absorb` 在现行规则表下应恒为 0，非零记 warn。不记正文。
- **processEvents**：`DeveloperRedactor` 的 observer 由 AgentRuntime 接到 logger，按运行限流：
  - `failClosed` 与幂等抽样不一致记 warn，warn 中带残余类判定（能否归因到 IZ-1 至 IZ-4，第 4.6 节）；
  - 缓存的命中、未命中、淘汰、附带结果命中各自计数，记 debug；缓存命中时 observer 按缓存的计数加本次 D8 放行计数重放，保证限流口径一致；
  - 其余事件记 debug 计数。
- **stderr、HookSystem**：AgentRuntime 自身的 4 处 stderr（HEAD `AgentRuntime.ts:1141`、`:2239`、`:2392`、`:2436`）改用实例 redactor；HookSystem（`:285`）接受可选注入，缺省用门面。骨架失败时输出里带 `[redacted-unaligned]`，诊断在带内可见。

### 7.6 旁路通道

| 通道 | 处理 |
|---|---|
| `tool_end` 的 error | 经实例 redactor（D11 的 Agent 侧，RU-12） |
| `tool_call` 的 args、`AgentResult.toolCalls` 的宿主出口 | 跨仓包，本次不改 |
| 模型通道 | 不纳入（D12） |

### 7.7 宿主知会行草稿（RU-11 发主知会，RU-12 补一行，RU-15 由总控写入派发文件并附提交 hash）

> 脱敏统一版本（提交待填）：
> - 开发者事件、stderr、钩子诊断的可见文本有变化：多遮项见设计第 8.4 节，可见文本变化（标记选定、PEM 按行各写一个标记、结构换行规范化）见第 8.5 节；少遮项只限用户逐条批准的差异；
> - 开发者事件中的结构化数据改为紧凑 JSON，`tool_end` 的 error 已脱敏，超过 64 层的参数写 `[depth-limited]`（RU-12）；
> - 台账在途条目一次性 stale，可自愈，比例见提交说明；超过 4 Mi 字符的内容整篇骨架，文件数见提交说明；
> - 宿主切换见证 profile 之前，严格链可用的文件集合会变化（数字见提交说明）；
> - 默认 `storeConfigHash` 按 D6 不变；见证闸门的判定、规则 id 与策略 id `evidence-witness-gate-t1-subset-v1` 都不变；
> - 需要从干净 HEAD 重建 dist。
>
> 宿主代码不需要改。

---

