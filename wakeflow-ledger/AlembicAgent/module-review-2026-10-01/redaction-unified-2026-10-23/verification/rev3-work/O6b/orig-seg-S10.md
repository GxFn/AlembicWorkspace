## 10. 与现有代码的映射

行号按 HEAD `a2edf10` 核实（2026-10-26）。七份审查报告 U1–U7 基于 `1d03823`；两者之间 `src/agent/runtime/AgentRuntime.ts` 改了 66 行，4 处 stderr 脱敏调用的行号从 U 报告中的 `1133`、`2184`、`2337`、`2381` 漂到 `1141`、`2239`、`2392`、`2436`；`src/agent/runtime/HookSystem.ts` 改了 1 行注释。引用这两个文件时以本节行号为准，U 报告中的行号需按 HEAD 重查（第 0 节文首的基线说明随之修改）。

### 10.1 源码文件

| 现有文件（HEAD 行数） | 处置与包 | 去向与说明 |
|---|---|---|
| `src/agent/utils/Redaction.ts`（92） | 改造：RU-11 接线；RU-12 增加实例 redactor | 门面签名不变，内部接新引擎；删除 `…WithProvenance` 出口（不在包公开面）。RU-12 新增 `createDeveloperRedactor`（`redact`、`redactSourceRefField`、两类声明登记，第 2.5 节）与 `isSensitiveKeyName`。RU-03 至 RU-11 期间被过渡钉住测试按 sha256 钉住 |
| `src/agent/utils/redaction/frozenBaselines.ts`（639） | RU-11 删除 | v3 冻结副本；历史行为改由回归期望承载。RU-03 之后 test 侧两份旧性能测试暂时改从这里导入，RU-11 与它们一起删除 |
| `src/agent/utils/redaction/trackedReplay.ts`（1,226） | RU-11 删除 | 载体解码、结构载体判定的有用部分（`:49-170`、`:254-319`、`:1075-1226`）在 RU-04 改写进 `text/views.ts` |
| `src/agent/utils/redaction/hiddenSpans.ts`（1,243） | RU-11 删除 | 标记核识别（`:25-35`）并入 `vocabulary.ts`；对齐逻辑全部删除 |
| `src/agent/utils/redaction/legacyFloor.ts`（1,527） | RU-11 删除 | 骨架语义（`:506-515`）并入 `engine.ts`；多轮、级联、版本位全部删除。`applyRedactionFloorWithProvenance`（`:1522`）在 RU-02 至 RU-10 作为当前门面适配器的未知来源入口 |
| `src/agent/utils/redaction/detectors.ts`（2,774） | RU-11 删除；RU-04、RU-05 移植 | T1 规则移入 `rules/format.ts`、`rules/headers.ts`；位置索引移入 `text/lexer.ts`；截断说明改写进 `text/notices.ts`；JSON 校验推广为 `text/jsonShape.ts`。RU-05 的移植差分（新格式族 ⊇ `detectT1Spans`）用一次性 `tmp/` 脚本核对，结论记台账 |
| `src/agent/utils/redaction/render.ts`（835） | RU-11 删除；RU-04 改写 | 保留部分（U2 5.1）进新 `render.ts`；标记表进 `vocabulary.ts` |
| `src/agent/utils/redaction/sourcePolicy.ts`（1,753） | RU-11 删除；RU-08 移植 | 五类扫描器移入 `rules/source.ts`；编排删除。移植差分（新 T3 ⊇ HEAD）同样用一次性 `tmp/` 脚本，结论记台账 |
| `src/agent/evidence/evidenceFileClass.ts`（342） | RU-08 原地改写 `splitNameTokens`；RU-11 移动（QD-26(a)） | 原样移到 `redactionEngine/sourceClass.ts`；导入方 `EvidenceCapture.ts:27`、`EvidenceLedgerStore.ts:64`、`test/evidence-file-class.test.ts:18`、`test/evidence-file-class-tokenizer.test.ts` 同一提交改路径；注释 `src/tools/runtime/handlers/evidence.ts:423`、`EvidenceLedgerStore.ts:470`、`EvidenceCapture.ts:11` 只改文字。`splitNameTokens` 与原正则的逐例等价核对用一次性 `tmp/` 脚本，结论记台账，仓内只留线性锚点与“输入 → 期望”数据表 |
| `src/agent/evidence/witnessGate.ts`（630） | RU-13 改造 | 规则表（`:384-582`，`RULE_TABLE`）删除，`findWitnessGateHit`（`:587`）改调 `rules/gate.ts` 的 `findWitnessFormatHit`；管线、1 MiB 上限、拒绝格式、规则 id 与 `WITNESS_GATE_POLICY_ID`（`:29`，`'evidence-witness-gate-t1-subset-v1'`）都不变（R8）；消除闸门 PEM 正则回溯（等价改写）。RU-03 的投影守卫在 RU-13 之前直接用现行 `findWitnessGateHit` |
| `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` | RU-11 改造 | `redactLedgerContent`（`:179`）改调内部入口 `redactEvidenceContent(text, {tool, file}, { codeSearchGutter: tool === 'code.search' })`；日志字段 `:179-209`（B9）。`describeContentTransformation` 的调用点（`:265`）在 RU-14 改为直接使用 `append` 返回的变换事实 |
| `src/agent/evidence/EvidenceCapture.ts`（559） | RU-11 导入路径；RU-12 改造；RU-14 小改 | RU-11：`:27` 改导入路径，`:11` 注释改文字。RU-12：新增导出 `formatEvidenceAnnotation(entries)`，返回 `{ text, proxyRanges }`（结构类型，不导入引擎），`appendEvidenceAnnotation`（`:545`）签名不变、改为拼接其 `text`；code.search 拼接 `${m.line}: `（`:320`）不改。RU-14：`/\n+$/`（`:267`）改手写扫描（Q7） |
| `src/agent/evidence/EvidenceLedgerStore.ts` | RU-11 导入路径；RU-14 小改 | RU-11：`:64` 改导入路径，`:470` 注释改文字。RU-14：`append` 返回变换事实，`describeContentTransformation`（`:489`）不再二次脱敏；`#transform` 顺序不变；`stats()`（`:579`）视核实结果修 |
| `src/agent/evidence/EvidenceCollector.ts` | RU-14 小改 | Q7 两处正则 `SEARCH_OUTPUT_LINE_RE`（`:186`）、`FINDING_REF_RE`（`:198`）改手写；`citedRanges`（`:720` 一带）、`#addCodeSnippet` 视核实结果修 |
| `src/agent/runtime/LoopContext.ts`（310） | RU-12 小改 | `LoopContextConfig`（`:74`）与 `LoopContext` 类（`:101`）各加可选的 `declareEvidenceAnnotation`、`declareResolvedSourceRef`；对 `ProducerAnnotationLine` 只做 `import type`（按 `config/layer-contract.json` 的 `typeOnlyImportsExempt` 不构成运行时边）。上一版漏列此文件 |
| `src/agent/runtime/toolPipeline/contracts.ts`（91） | RU-12 小改 | 两个回调名加进 `ToolLoopPort`（`:24`）的 `Pick` 列表；不新增导入 |
| `src/agent/runtime/toolPipeline/observations.ts`（95） | RU-12 小改 | `:44`、`:52` 两处追加标注后调用 `ctx.loopCtx.declareEvidenceAnnotation?.(formatEvidenceAnnotation(entries))`；`formatEvidenceAnnotation` 与已导入的 `appendEvidenceAnnotation` 同模块，不新增导入边 |
| `src/agent/runtime/processEvents.ts`（575） | RU-12 改造 | 投影函数注入实例 redactor（现调用点 `:90`、`:145`、`:175`、`:393`、`:403`、`:413`、`:431`、`:494`）；`isSecretLikeKey`（`:563`）改为 `isSensitiveKeyName(key, 'metadata')`；`stringifyDeveloperData`（`:485`）紧凑序列化；`sanitizeDeveloperData` 深度上限 64 与字段级分支 `SOURCE_REF_FIELD_NAMES = {sourceRefs, evidencePaths, outputSourceRefs}` 走 `redactSourceRefField`；`tool_end` error 走 redactor（D11） |
| `src/agent/runtime/AgentRuntime.ts`（3,387） | RU-12 小改 | 持有 `DeveloperRedactor`；构造 LoopContext 时注入两个声明回调；4 处 stderr（`:1141`、`:2239`、`:2392`、`:2436`）改用实例 redactor |
| `src/agent/runtime/PcvNodeEvidenceRecorder.ts`（2,571） | RU-12 小改 | `isSecretLikeKey` 副本（`:2569`，调用点 `:2352` 在 `collectSourceRefs` 内，只做递归收集）改为 `isSensitiveKeyName(key, 'metadata')`。sourceRef 声明落点（修正上一版指向 `:2352` 的错误）：`createPcvNodeEvidence(ctx: LoopContext)`（`:366`）把 `ctx.declareResolvedSourceRef` 存入以 evidence 为键的 `WeakMap`，做法同 `PCV_SOURCE_REF_INDEX`（`:335`，`:462` 挂上）；克隆时复制（同 `:2454`–`:2457`）；`normalizeSourceRefsForEvidence`（`:1941`）的成功分支 `:1957`（`normalized.status === 'active' && normalized.normalizedRef`）调用回调，声明字面为 `:1962` 推入的 `${normalized.normalizedRef}${parsed.lineSuffix}`。全部调用点（`:463`、`:602`、`:668`、`:710`、`:882`、`:902`、`:1541`、`:1576` 等）都经这一函数，一处接线覆盖全部。上一版“核实无解析就不启用 `rel.source-ref`”的条件分支删除 |
| `src/agent/runtime/HookSystem.ts`（394） | RU-12 小改 | 可选注入 redactor；缺省仍用门面（`:285`） |
| 新增 `src/agent/utils/redactionEngine/*` | RU-04 至 RU-09、RU-13 新增 | 第 2.2 节；`text/producerBytes.ts` 由 `rules/pem.ts` 与 `releases.ts` 共同导入，边界测试允许这一条依赖 |
| 新增 `scripts/redaction-expectations-monotonic.mjs` | RU-02 新增 | 期望跨提交单调的提交把关脚本（用 git，不进 vitest，第 9.4 节） |
| `.github/workflows/ci.yml` | RU-02 小改；RU-09 新增夜间工作流 | 调用单调脚本，checkout 设 `fetch-depth: 2`；RU-09 新增 `.github/workflows/redaction-nightly-fuzz.yml`（夜间轮换种子约 50 万例，第 9.7 节）。CI 容量与权限待 RU-02 核实 |

### 10.2 已落地提交与暂停补丁的吸收

| 提交或补丁 | 内容 | 本设计中的去向 |
|---|---|---|
| `e6ce049`（10-22）T1 格式层接入底线 | `detectors.ts` 2,774 行与 `redaction-detectors.test.ts` 1,763 行；`credentialGrammar.ts`；底线接线 | **规则全部吸收**（RU-05）：14 条移植进 `fmt.*`、`hdr.*`，修 L01、L03–L08、P1，补 `authorization =`、头名任意前缀、跨行形态 X/Y（R4 归并）；正反例迁成 JSON fixture；`credentialGrammar.ts` 冻结输出并作为 G 生成器保留。**底线接线删除**（RU-11）。`redaction-detectors.test.ts` 在 RU-03 删除（第 9.11 节） |
| `bf72957`（10-22）来源策略追加 T3 | `sourcePolicy.ts` 1,753 行；台账 authority 接线；EvidenceLedgerStore 上下文；三个测试文件 | **规则吸收**进 `src.*` 并补修（RU-08）；**台账接线保留**（`redactLedgerContent` 与 `EvidenceRedactionContext` 不变，只换内部实现）；`redaction-source-policy` 的规则表、分类、矩阵迁成 fixture，原测试在 RU-03 删除；`replay-share` 测试与两份性能测试在 RU-11 删除，性能形态按第 9.9 节迁移表并入第 6.4 节清单；编排删除 |
| 暂停补丁 `RED-P4c-paused.*`（`pemStateMachine.ts`、`pemGrammar.ts`） | 单一 PEM 状态机 6 子句，停在第一轮返工 | **采纳并返工**为 `rules/pem.ts`（RU-07）：END 行号索引加单调指针、逻辑行游标；非 JSON 字面转义换行登记为分隔记号、渲染原样放回；(e2) 行号栏跳过与标注候选行旁表；标记分配满足再入引理（行片渲染）；`pem.block-cover` 用自身文法定义，v3 R13 只作来源备注，按 DB-08、DB-18a/b/c 子项分支；`pemGrammar.ts` 并入 G，并作为幂等测试语料 |
| 暂停补丁 `RED-P4e3-paused.*` | T3 三条修补 | RU-08 审阅后吸收进 `src.*` |
| 暂停补丁 `RED-P4a3-paused.*` | 解码限定在字面量区域内 | RU-04 修法并入 `text/views.ts` |
| `2729487`（10-19）fresh 条目回读原文、台账加固 | 方案 C 回读、HMAC 原文摘要、`evidenceFileClass.ts` | **不受影响**：回读与摘要按原文计算；`evidenceFileClass.ts` 移动（QD-26(a)）；`evidence-ledger-readback.test.ts` 中以误伤为前提的样本在 RU-11 改注入确定性 redactor |
| `78c3e89`（10-22）同一 runtime 内共享原文摘要 | 跨 reactloop 共享摘要 | **不受影响**；它决定了 B1 的 stale 范围；`agent-runtime-internal-cleanup.test.ts` 的 `PEM_BEFORE` 在 RU-11 改注入 |
| `b4ace47`（10-20）逐字节见证 profile | `witnessGate.ts`、见证 profile、零变换 | **profile 与零变换保留**；闸门规则表改由 `rules/gate.ts` 提供（RU-13），`gateParams` 缺省值逐项抄录现行参数，策略 id 不变（R8） |
| `26a3a2b`（10-21）单行 PEM 累积要求列分割 base64 形态 | `witnessGate.ts` 加 `witness-gate-rules.test.ts` | **形态要求逐字保留**在 `gateParams` 与 `gate-params.json` 中；`witness-gate-rules.test.ts` 不改且通过（R8） |
| `d0462bf`（10-20）零回退底线、`dbc078f`（10-21）冻结 v3 与追踪重放渲染、`125a125`（10-22）按载体层级计换行 | 多版本机制 | **机制删除**：test 侧四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` 在 RU-03 删除（R9）；src 侧在 RU-11 删除。有用约束吸收：按载体层级计结构换行（`views.ts`，层级公式见第 4.4 节）、D3 阶段 4 子项、RED-P4a2/P4a4 的收紧；`dbc078f` 复查遗留第 1 条（未闭合空值零宽标记）与第 2 条（转义换行规范化重出）按【总控裁定】执行 |

### 10.3 测试与夹具

时机与清单以第 9.11 节为准，这里只列文件层面的进出：

- **RU-03 删除**（R9，在 RU-01 推导完成、RU-02 门禁就位之后）：`test/fixtures/redaction-baselines/` 四个副本；`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；只与它们对照的旧测试（第 9.11 节列名）。两份旧性能测试延到 RU-11 删除，RU-03 起改从 src 侧 `frozenBaselines` 导入。
- **保留并冻结输出**：`test/fixtures/redaction-catalog/catalog.json`、`fuzzCorpus.ts`、`credentialGrammar.ts`（生成输入，不是脱敏行为；由 `inputsDigest` 锁定）。
- **新增**：`test/fixtures/redaction-history/`（`manifest.json`、`base-*.jsonl`、`append-*.jsonl`、`approved-differences.json`）、`test/redaction-history-data.test.ts`（`BASE_SHARD_SHA256` 常量）、`test/redaction-history-gate.test.ts` 与 `test/helpers/redactionHistory.ts`、`test/redaction-transition-pin.test.ts`（RU-03 建、RU-11 删）、`test/redaction-fixture-projection-guard.test.ts`、`test/fixtures/redaction-pem/*.json`（只来自 `test/Redaction.test.ts` 的 4 处）、`test/fixtures/redaction-rules/*.json`（含 `gate-params.json`、`metadata-keys.json`、`fuzz-regressions.json`、`known-leaks.json`）、`test/redaction-engine-memory-performance.test.ts`、`test/redaction-fuzz.test.ts`、`test/redaction-no-legacy.test.ts`（RU-11）。
- **不再创建**：上一版的 `head-failclosed.jsonl` 与 `approved-differences.lock.json`（R1）。
- **仓外，不入库**：推导、剔除、发布合并、联表、移植差分与等价核对脚本放 `tmp/` 下，脚本与运行记录复制到台账 `derivation/`。

---

