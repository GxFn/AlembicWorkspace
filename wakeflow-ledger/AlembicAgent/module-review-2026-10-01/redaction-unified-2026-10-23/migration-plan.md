# 统一脱敏引擎迁移计划：修复包拆分

- **日期**：2026-10-26
- **性质**：实施计划草案，供用户确认设计（第 13 节 Q-01 至 Q-25）后，交本工作区的并行修复编排执行。本文是总控提交的计划，不是用户决定；权威标注沿用设计的三种：【用户决定】、【总控裁定】、【待确认】，本文新增的拆包安排一律标为“规划安排”，用户或总控可以推翻。
- **上位文档**：
  - 最终设计：`../redaction-unified-design-2026-10-23.md`（下称“设计”，节号如“设计 §3.5.3”）。
  - 历史规则备注：`../redaction-history-notes-2026-10-23.md`（本计划 RU-01 回填推导摘要，RU-15 定稿）。该文件取代设计附录 C 中 `redaction-unified-2026-10-23/redaction-history-notes.md` 的位置。
  - 审查报告：本目录 `U1` 至 `U7`。
- **用户决定的依据**：
  - 【用户决定】2026-10-23 原话：“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么，你没有信心完成一份更完美的版本么，历史信息作为备注和文件保存，不要再代码库里做多版本”。
  - 【用户决定】2026-10-18 所选选项（`../checkpoint-2026-10-12.md` 第 140 行）：“按推荐先堵泄漏，误伤也要处理；先做完整代码扫描与全局分析、深入设计方案，确认后再实施”。
  - 【总控解读，待确认 Q-01】“文件”包括台账历史规则备注，以及一次性从 git 历史推导、存为测试数据的回归样本（只存输入与应遮位置，不存旧代码）；有意差异逐条交用户确认。
- **代码基线**：AlembicAgent main `a2edf10`（设计写 `7aefeda`，其后两个提交只改终端安全，不涉及脱敏）。
- **路径口径**：仓内路径从仓库根写起（`src/…`、`test/…`、`tmp/…`）；台账路径写作 `<workspace>/wakeflow-ledger/…`；本目录下的文件用相对路径。

---

## 0. 一页摘要

1. **两道用户门，十五个包。**
   - **G0（实施前）**：用户裁定设计第 13 节 Q-01 至 Q-25。未裁定的项，凡涉及少遮一律按“维持遮蔽”实现。
   - **G1（切换前）**：用户按差异报告逐条批准有意差异。没有 G1 的批准记录，RU-11 不开工。
2. **顺序**：先一次性推导历史回归样本（RU-01，脚本放 `tmp/` 不入库，数据入库），再让当前门面先过历史门禁（RU-02）并清理夹具（RU-03）；然后建新引擎核心（RU-04）、四个规则族（RU-05 至 RU-08）、汇总规则表（RU-09）；新引擎在全部回归样本上只剩已列明差异之后，出差异报告（RU-10）交 G1；**删除多版本代码只在 RU-11 一个提交里完成**；切换之后再做消费方、见证闸门和证据尾项（RU-12 至 RU-14），最后发布棘轮收尾（RU-15）。
3. **并行**：RU-02 与 RU-03 并行；RU-05、RU-07、RU-08 三个规则族并行（规划安排：族包不改 `rules/table.ts`，由 RU-09 统一登记，见 §2.3）；RU-12 与 RU-13 并行，RU-14 与 RU-13 并行。其余串行。并发上限建议 3。
4. **不变的执行纪律**：main 上直接开发；按包声明的文件加锁；每包先写 RED 测试并确认在 HEAD 上失败；独立复查；`tmp/tools/snapshot-check.sh` 快照验证（HEAD 加本包文件）；跨工作流目录锁串行提交，提交正文末段写“审阅包 RU-xx。”。
5. **可见行为变化只出现在 RU-11、RU-12、RU-13**。RU-01 至 RU-10 期间新引擎不接线，生产路径仍是现行门面（设计 Q-16b 的有限并存，需用户确认）。
6. **台账哈希影响只出现在 RU-11**：一次性 stale、可自愈；默认 profile 的 `storeConfigHash` 按 D6 不变。RU-13 只改见证 profile 的 `witnessGatePolicyId`（宿主目前零消费）。
7. **宿主知会**：RU-11 发主知会（设计 §7.7 草稿），RU-12、RU-13 各补一行，RU-15 由总控写入 `../cross-repo-dispatch.md` 并附提交 hash。宿主代码不用改，需从干净 HEAD 重建 dist。

---

## 1. 执行约定

### 1.1 编排方式

- 使用本目录 `workflows/parallel-main-fixes.js` 的同一机制：每包一个实施者、一个独立复查者（最多两轮返工）、一个提交把关者；文件按包加锁；快照验证；跨工作流提交锁。
- 每包的 run args 字段：`key`（RU-01 起）、`title`、`files`、`deps`、`behaviorChange`（`none` 或 `visible`）、`decision`（引用 G0 或 G1 的决定条目）、`note`（写本计划对应小节的“要做的事”“RED 用例”“验收锚点”“可见行为变化”“台账哈希影响”）。
- **编排脚本适配**（规划安排）：现行 `pkgContext` 写死“完整描述见 `layers/<layer>.json`”。RU 包没有对应的层文件，生成 run args 时要么把脚本的描述指针改为本计划与设计的节号，要么在 `note` 第一行写明“完整描述以 `redaction-unified-2026-10-23/migration-plan.md` 第 x 节与设计第 y 节为准，忽略 layers 指针”。二选一在生成第一份 run args 时定下。
- **台账写入**：编排规则 1 只允许实施者改本包文件。RU-01、RU-10、RU-11 需要写台账目录 `redaction-unified-2026-10-23/derivation/` 或报告文件，在这三个包的 `note` 里显式授权，且只限所列台账路径。
- **仓外脚本**：一律放 `tmp/<包名>/`（已被 `.gitignore` 忽略），不进 `files`，不入库。需要留档的脚本与运行记录复制到台账 `derivation/`。

### 1.2 每包共同要求

- 开工前读父级与本仓 `CLAUDE.md`、`.wakeflow-active/` 状态、设计与本计划对应小节；开工前和提交前核对工作树，不回退其他窗口的改动。
- 代码规则：TypeScript、Node 24、ESM、Biome；`catch (err: unknown)` 加类型守卫；不用 `as any`；只抛 `Error`；花括号；尽量多写简体中文注释；每个分叉、降级、跳过、短路都有诊断事件或日志；外部输入先验证或归一；不依赖真实 API key；合成秘密一律带 `SYNTH`。
- **RED 先行**：每包先写失败测试或探针，在 HEAD 上运行确认失败，摘要写进 `redEvidence`；锚点里“设计锚点”编号沿用设计第 11 节（H、E、F、K、P、S、W、C、G、T、R 系列），本计划新增的锚点用包号前缀（如 `A9-1`）。
- **快照验证**：`zsh tmp/tools/snapshot-check.sh quick <本包文件…> -- <本包测试…>`，提交前 `full`。快照目录由 `git archive` 生成、没有 `.git`，所以**任何 vitest 测试都不得调用 git**；需要 git 的核对（blob id、`git show`）只在仓外脚本或推导自检里做。
- **性能与内存门禁的文件名**（规划安排）：快照脚本只把 `*-performance.test.ts` 单线程隔离、失败重试。设计里的内存门禁 `redaction-engine-memory.test.ts` 改名为 `redaction-engine-memory-performance.test.ts`，以便同样隔离运行；步数门禁 `redaction-engine-linearity.test.ts` 是确定性计数，进并行全量。
- **公开面**：签名检查固定为 15 个出口；绑定数设计写 415、编排规则写 451，RU-04 开工前用签名 smoke 当时的输出核实一次，写进回填，此后以核实值为锚。
- **回填**：完成范围、提交 hash、验证命令与结果、遗留风险、下一步建议；涉及台账哈希或可见行为的包另写“可见行为变化”“台账哈希影响”两段，提交把关者照抄进提交正文。

### 1.3 决定的引用规则

- 包的 `decision` 字段只引用用户所选选项的原文；选项之外的扩展写成“总控裁定”或“规划安排”，不得写成用户决定。
- G0 未裁定的问题，包按设计 §13 “用户拍板之前凡涉及少遮一律维持遮蔽”实现；凡是“启用会多遮”的候选（Q-11 的 JWE、`MIG`、`hf_` 等），未裁定时不启用，进 backlog。

---

## 2. 依赖、并行与文件锁

### 2.1 依赖图

```
G0 ─► RU-01 ─┬─► RU-02 ─┐
             └─► RU-03 ─┴─► RU-04 ─┬─► RU-05 ─► RU-06 ─┐
                                   ├─► RU-07 ──────────┤
                                   └─► RU-08 ──────────┴─► RU-09 ─► RU-10 ─► G1 ─► RU-11 ─┬─► RU-12 ─► RU-14 ─┐
                                                                                         └─► RU-13 ───────────┴─► RU-15
```

### 2.2 并行波次

| 波次 | 包 | 可并行的理由 |
|---|---|---|
| 1 | RU-01 | 唯一入口；其余包都读它的数据 |
| 2 | RU-02 ‖ RU-03 | 文件集不相交：RU-02 只新建门禁测试与辅助模块；RU-03 改现有测试与生成器源码，生成器输出由 `inputsDigest` 锁定，不影响 RU-02 读到的样本 |
| 3 | RU-04 | 新引擎核心，所有规则族都依赖它 |
| 4 | RU-05 ‖ RU-07 ‖ RU-08；RU-06 在 RU-05 之后 | 四个族各自一组新文件；RU-06 的 `rel.auth-scheme` 与 INV-14 依赖 RU-05 的 Authorization 凭据文法，且两者都改 `releases.ts`、`test/helpers/redactionReleasePredicates.ts`，必须串行 |
| 5 | RU-09 | 唯一改 `rules/table.ts` 的规则包；全表门禁需要四族齐备 |
| 6 | RU-10，然后 G1 | 报告要在全表上跑 |
| 7 | RU-11 | 单个切换提交 |
| 8 | RU-12 ‖ RU-13；RU-14 在 RU-12 之后，可与 RU-13 并行 | RU-12 与 RU-14 都改 `src/agent/evidence/EvidenceCapture.ts`；RU-13 只改闸门、`witnessGate.ts` 与投影守卫 |
| 9 | RU-15 | 收尾 |

### 2.3 规划安排：族包不改规则表

设计第 11 节因为“三者都改 `rules/table.ts`”把 RU-3、RU-4、RU-5 定为串行。本计划改为：

- RU-04 建 `rules/table.ts` 时只登记测试规则，并提供 `createRedactionEngine({ rules, releases })` 工厂与按族的 fixture 校验函数 `validateRuleFamily(rules, fixtureIds)`。
- RU-05 至 RU-08 各自导出本族规则数组（如 `FORMAT_RULES`），用工厂构造“只含本族”的引擎写本族测试，fixture 校验只覆盖本族 id 前缀；**不改 `rules/table.ts`**，也不建空的占位族文件。
- RU-09 一次把四族登记进 `rules/table.ts`，启用全局双向 fixture 校验（每条规则有 fixture、每个 fixture 有规则）、全表锚点、消融、来源单调、变异测试与语料吞吐门禁。
- 代价：设计中几条“全表”锚点（如 F6、K3 的全表部分）从族包移到 RU-09；族包的锚点改为“本族引擎”口径，全表口径由 RU-09 复验。

如果总控不采纳这项安排，退回设计顺序：RU-05 → RU-06 → RU-07 → RU-08 串行，每包在 `rules/table.ts` 登记本族，RU-09 只做全表门禁。

### 2.4 共享文件归属

| 文件 | 首次建立 | 之后修改的包 |
|---|---|---|
| `src/agent/utils/redactionEngine/releases.ts` | RU-04（框架与 DF 条目） | RU-06（DA、DB 谓词与 `rel.auth-scheme`）；RU-11（按 G1 删改） |
| `test/helpers/redactionReleasePredicates.ts` | RU-04 | RU-06；RU-11 |
| `src/agent/utils/redactionEngine/rules/table.ts` | RU-04 | RU-09；RU-11（删除获批的补充规则引用） |
| `test/redaction-history-gate.test.ts`、`test/helpers/redactionHistory.ts` | RU-02 | RU-04（新引擎覆盖率模式）；RU-11（转阻塞、换门面适配器）；RU-15（位 128） |
| `test/fixtures/redaction-history/manifest.json` | RU-01 | RU-15（追加位 128） |
| `test/fixtures/redaction-history/approved-differences.json`、`.lock.json` | RU-02（空） | RU-11（物化 G1 批准） |
| `test/redaction-fixture-projection-guard.test.ts` | RU-03 | RU-13（改用新闸门） |
| `src/agent/utils/Redaction.ts` | — | RU-11（接线）；RU-12（`createDeveloperRedactor`） |
| `src/agent/evidence/EvidenceCapture.ts` | — | RU-11（导入路径）；RU-12（`formatEvidenceAnnotation`）；RU-14（`/\n+$/`） |
| `src/agent/evidence/EvidenceLedgerStore.ts` | — | RU-11（导入路径）；RU-14（`append` 返回变换事实、`stats()`） |

---

## 3. 用户门

### G0　实施前裁定

- **内容**：设计第 13 节 Q-01 至 Q-25，用户逐条拍板；原话或所选选项原文写入 `../decisions.md`。
- **各包最低依赖**（全部裁定最好，以下是开工的最低集合）：

  | 包 | 必须先裁定 | 未裁定时的实现 |
  |---|---|---|
  | RU-01 | Q-01（样本口径）、Q-09（HEAD 位与分列）、Q-22（失败即关与级联分列）、Q-23（V6-3 的上下文） | 不开工 |
  | RU-04 | Q-05（门禁口径）、Q-16b（过渡期并存）、Q-18（输入上限与整篇骨架例外）、Q-20（标记选定） | 不开工 |
  | RU-05 | Q-12（闸门参数分开）、Q-17（文末截断） | Q-17 未裁定：不启用文末截断形态 |
  | RU-06 | Q-02 中的 DA-01、DB-01、DB-02、DB-04 至 DB-07、DB-17；Q-03、Q-10、Q-13、Q-14、Q-24 | 未批准的放行不进表；未批准的“引擎不产出”项写 `retainsHistoryFor` 补充规则；多遮候选不启用 |
  | RU-07 | Q-02 中的 DB-08、DB-18a/b/c；Q-11 的 PEM 候选；Q-25 | `pem.block-cover` 全量保留；候选不启用 |
  | RU-08 | Q-23 | V6-3 只在 terminal、secret-bearing 断言 |
  | RU-11 | Q-04、Q-06、Q-07、Q-21、Q-22，以及 G1 | 不开工 |
  | RU-12 | Q-15、Q-16、Q-19 | 不开工 |
  | RU-13 | Q-12 | 不开工 |

### G1　切换前逐条批准

- **输入**：RU-10 产出的 `differences-<date>.md`（按机制聚类，每类附计数、至多 5 个合成代表例、对应 DF/DA/DB/DC 编号、泄漏面、必须仍遮的对抗例与建议），以及误伤棘轮报告。
- **规则**：同一条目可以涵盖同一机制的多个样本，不允许整档一键批准；用户原话写入 `../decisions.md`；DA-04 不适用“默认恢复”，用户不确认就停在 G1 等待另行指定。
- **未批准的类**：回到对应规则包往前修（恢复遮蔽），重跑 RU-10，再交 G1。

---

## 4. 修复包

每包按同一格式：文件、依赖、要做的事、RED 用例、验收锚点、可见行为变化、台账哈希影响、宿主知会。

### RU-01　一次性推导历史回归样本数据

- **标题**：从 git 历史一次性推导 v0–v3 与 HEAD 三种上下文的回归样本（脚本放 `tmp/` 不入库，数据入库）
- **behaviorChange**：none
- **依赖**：G0（Q-01、Q-09、Q-22、Q-23）
- **文件（入库）**：
  - `test/fixtures/redaction-history/manifest.json`
  - `test/fixtures/redaction-history/literal-*.jsonl`（按样本族分片：catalog、差分凭据、差分源码、T1 与 T3 正反例、攻击输入、测试字面量、U1 附录 B 探针、审计攻击输入、评审与修订探针、backlog 现状记录）
  - `test/fixtures/redaction-history/head-failclosed.jsonl`
  - `test/fixtures/redaction-history/gen-*.jsonl`（网格、唯一字符、对抗、三明治、混合换行、链式、G）
  - `test/redaction-history-data.test.ts`（数据完整性守护）
- **仓外（不入库）**：`tmp/redaction-derive/`（推导脚本、`git archive` 解包目录、运行日志）。完成后复制到台账 `redaction-unified-2026-10-23/derivation/`：推导脚本、运行记录、自检输出、HEAD 分列统计、历史输出存档（gzip JSONL）、v3 在三仓语料上的逐行输出指纹。
- **要做的事**：
  1. 在 `tmp/redaction-derive/snap/` 下 `git archive HEAD` 解包（推导提交即当时 HEAD），软链 `node_modules` 与相邻 `AlembicCore`；`git show <rev>:src/agent/utils/Redaction.ts` 取四个 blob 并用 `git rev-parse` 核对 blob id（v0 `246055e`/`f0a6f21`、v1 `1b394ce`/`feaa122`、v2 `d113986`/`c3e65b2`、v3 `b60a61e`/`2a8dad0`，全长 id 见设计 §9.1 manifest）。
  2. 汇集样本来源（设计 §9.1）：catalog 151+24 条两种形态；差分凭据 141、差分源码 66（从测试文件读出，赋稳定 id，**不改原测试**）；T1、T3 正反例；两组 `ATTACK_INPUTS` 与 `sourceShapedInputs`；测试中的 3,632 条字面量；U1 附录 B 的 167 条；第三至八轮审计确认主张与复查攻击输入（先做 SYNTHETIC 规范化）；评审与修订探针全部（设计 §9.1 列出的 18 条，含 `\'` 载体、键后跨行、R4 `=` 形态、键字面量 `\u` 转义、JSON 字面量越界三例、YAML 缩进与加密 PEM、`password:\n  - x`）；生成器网格 48,000、唯一字符 10,800、对抗 45,230、三明治 3,300、混合换行 3,000、链式 216、G 54,500。
  3. 对每个样本按设计 §9.2 推导：
     - v0–v3：冻结副本与 blob 原版输出逐字节一致；用夹具 `trackedReplay.exactHidden` 求精确遮蔽位置，减去 `exemptPositions`，按位合成 m（位 1、2、4、8）。
     - HEAD 位（16 unknown、32 terminal、64 secret-bearing）：整篇骨架登记进 `head-failclosed.jsonl`；行级 unaligned、untrusted 位置记入 `fc`；不被单趟并集 U（v0∪v1∪v2∪v3 ∪ HEAD `detectT1Spans` ∪ 带上下文时的 T3 扫描）覆盖的位置记入 `cascade`；其余进 m。
     - 上下文位对全部字面分片推导；生成器分片只对网格推导。
  4. `requiredMask` 逐条展开：已批准设计阶段 4 测试要求 8 的 25 个共有缺口（L07e–i、L09a/b、L10a、L11a、L12a–d/f、V2-1..3、V4-3..5、V6-1..4）、格式层 D 组、YAML 块标量与嵌套映射，加 catalog 中四版都漏的条目与差分中 12 行带前缀的 PEM；V6-3 写 `contexts: ["terminal","secret-bearing"]`（Q-23）。
  5. SYNTHETIC 规范化：格式层能完整命中、但不含 `SYNTH` 的 token 按同前缀、同长度、同字符类改写；放不下的登记 `syntheticExceptions`，写来源与理由。
  6. 推导期六项自检（设计 §9.2 第 3 步 a–f），任一失败即停；(f) 的分列统计与 U5 FP-08、第八轮 8c 已知形态对照，未知形态逐条列出。
  7. 推导跑两遍，分片 sha256 相同才写 manifest；manifest 的 `derivationRecord` 写台账相对路径，`generators.frozenAt` 写推导提交。
  8. 历史输出存档与 v3 三仓逐行指纹只写台账，不入库；三仓源码只读。
  9. 回填 `../redaction-history-notes-2026-10-23.md` 第 8 节：推导提交、样本数、各分片体积、分列统计、未知形态清单、自检结果。
- **RED 用例**：`test/redaction-history-data.test.ts` 在 HEAD 上失败（`manifest.json` 不存在）。断言内容：
  - manifest schema 为 `alembic.redaction-history/v3`，版本位 1–64 齐全，`positionUnit` 为 `utf16`；
  - 每个分片的 sha256 与 `count` 与 manifest 一致；
  - 生成器分片按冻结生成器重算输入，`inputsDigest` 相同；
  - 目录只有 `.json`、`.jsonl`；
  - 所有 m、fc、cascade 区间在输入长度内、互不越界、按起点排序；
  - `requiredMask` 的每个 id 都能在字面分片中找到；
  - 合成值守护：格式层完整命中都含 `SYNTH` 或在 `syntheticExceptions` 中。
- **验收锚点**：
  - H1：manifest 中四个 blob id → 仓外 `git rev-parse <rev>:src/agent/utils/Redaction.ts` → 逐一相等（推导自检，结果入台账；不在 vitest 中调用 git）。
  - H3：`test/fixtures/redaction-history/` → 守护测试 → 只有 `.json`、`.jsonl`。
  - H4：推导跑两遍 → 分片 sha256 → 相同。
  - H6：合成值守护 → 夹具 → 通过。
  - A1-1：推导自检 (a)–(e) → 全部样本 → 零差异（输出写台账 `derivation/selfcheck-*.txt`）。
  - A1-2：(f) 分列统计 → 已知形态对照 → 未知形态清单为空，或逐条列出并交总控审阅后才提交。
  - A1-3：样本总数 → 不少于 169,573（U6 实测，不含位 16–64 的新增探针）；体积写回填。
- **可见行为变化**：无（只加测试数据与数据守护测试）。
- **台账哈希影响**：无。
- **宿主知会**：无。
- **风险**：仓库新增约 6–7 MB 测试数据（字面片约 0.7 MB、生成器片约 5.5 MB，上下文位约再加 10%–20%），写进提交说明；推导依赖现行多版本机制（冻结副本、`trackedReplay`），必须在 RU-11 删除之前完成。

### RU-02　历史门禁（当前门面）与批准表骨架

- **标题**：历史回归门禁的底线层与结构层先对当前门面运行；建立空的批准表与闭包锁
- **behaviorChange**：none
- **依赖**：RU-01
- **文件**：
  - `test/redaction-history-gate.test.ts`（样本多时按分片拆成 `test/redaction-history-gate-<族>.test.ts`，见风险）
  - `test/helpers/redactionHistory.ts`（纯数据驱动：读 manifest 与分片、重算生成器输入、按位判定；被测对象以适配器参数传入，模块本身不含任何旧代码）
  - `test/fixtures/redaction-history/approved-differences.json`（`{"entries":[]}`）
  - `test/fixtures/redaction-history/approved-differences.lock.json`（空锁）
- **要做的事**：
  1. 实现设计 §9.3 第 1、2、4 层：底线（来源表求可见位置，p ∈ m 且可见即违例）、黑盒交叉校验（m 每段取长度 ≥4、在输入其他位置不出现的子串，排除标记字面量子串）、结构（幂等、裸换行序列守恒、新标记属于词表、报告不含正文）。
  2. 当前门面适配器：可见位置取自现行 `redactDeveloperTextWithProvenance` 与 `redactDeveloperTextInContextWithProvenance` 的来源表；适配器写在门禁测试文件里，RU-11 换成新引擎的 `redactWithOrigin`。
  3. unknown 上下文检查位 1–16；terminal、secret-bearing 上下文分别检查位 32、64 及位 1–16。`fc`、`cascade` 不进底线。
  4. **不断言 JSON 合法性**（v2/v3/HEAD 本身对 `{"a":"password='abc","b":"x"}` 输出非法 JSON）；精度层本包不建。
  5. 违例报告带样本 id、位置、版本位、片段签名，按类别聚合，便于 RU-10 复用。
- **RED 用例**：
  - 门禁测试在 HEAD 上失败（测试文件与辅助模块不存在属于平凡失败，不算 RED）；有效 RED 是**变异探针**：用一个故意少遮的适配器（例如把 `password=` 值原样放出）跑门禁，必须报出违例。写成门禁测试内的自检用例 `gate catches a deliberately leaking adapter`。
  - 黑盒层排除标记子串：构造 m 恰好覆盖 `[redacted]` 字样的样本，断言不误报。
- **验收锚点**：
  - H2：当前门面 → 底线层 → 位 1–64 零违例。
  - A2-1：故意泄漏的适配器 → 底线层与黑盒层 → 各自报出违例。
  - A2-2：当前门面 → 结构层（幂等、换行、词表、报告）→ 全部样本通过。
  - A2-3：批准表与锁 → schema 校验 → 合法且为空。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：无。
- **风险**：全量样本在当前门面上（约为 v3 的 2.7 倍耗时）可能使全量 vitest 明显变慢。本包回填实测耗时；单文件超过 60 秒就按分片族拆成多个测试文件以利用 vitest 并行。

### RU-03　夹具外迁与投影守卫（RED-P3b）

- **标题**：带正文的合成 PEM 移出 `.ts` 测试源码；投影守卫断言 src、test、scripts 零命中
- **behaviorChange**：none
- **依赖**：RU-01（生成器输出已由 `inputsDigest` 锁定）
- **文件**：
  - `test/redaction-fixture-projection-guard.test.ts`（新）
  - `test/fixtures/redaction-pem/*.json`（新，迁出的 PEM 夹具）
  - 迁移涉及的现有测试：`test/Redaction.test.ts`、`test/agent-runtime-internal-cleanup.test.ts`、`test/evidence-ledger-readback.test.ts`、`test/production-evidence-witness-profile.test.ts`、`test/witness-gate-rules.test.ts`、`test/redaction-render.test.ts`（保留部分）
  - 生成器源码：`test/fixtures/redaction-catalog/fuzzCorpus.ts`、`test/fixtures/redaction-catalog/credentialGrammar.ts`（只改字面量写法，输出不变）
  - 完整名单以守卫首次运行的命中为准；超出上列的文件按编排规则 1 走 `needs-files`。
- **要做的事**：
  1. 守卫扫描 `src/`、`test/`、`scripts/` 下全部 `.ts`、`.tsx`、`.mts`、`.js`、`.mjs`，用现行 `findWitnessGateHit`（`src/agent/evidence/witnessGate.ts`）断言零命中（W1-11、run22 RED-P3b 包说明）。
  2. 命中文件中的合成 PEM 迁入 `test/fixtures/redaction-pem/*.json`，测试改为读夹具，断言与覆盖不变。
  3. 生成器源码命中时改写字面量写法（拼接或从 JSON 读取），`inputsDigest` 必须不变。
  4. **规划安排，待总控审阅**：RU-11 要整体删除的文件（`redaction-differential-safety`、`redaction-legacy-floor`、`redaction-floor-performance`、`redaction-source-policy-performance`、`redaction-tracked-replay`、`redaction-source-policy-replay-share`、`redaction-source-policy`、`redaction-detectors` 八个测试文件，以及 `test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；`redaction-source-policy` 与 `redaction-detectors` 的正反例将由 RU-05、RU-08 迁成 JSON fixture）不做迁移，登记进守卫内的临时豁免清单。豁免清单按仓库规则写明五项：消费方（这些待删测试）、理由（RU-11 整体删除，迁移是无效工作）、移除条件（RU-11 提交）、清理触发（`redaction-no-legacy` 守护断言豁免清单为空）、责任包（RU-11）。如果总控要求零豁免，就把这些文件一并迁移。
- **RED 用例**：守卫测试在 HEAD 上失败，列出当前命中文件（BEGIN 计数显示 `Redaction.test.ts` 10 处、`witness-gate-rules.test.ts` 15 处、`fuzzCorpus.ts` 11 处等）。
- **验收锚点**：
  - H5：投影守卫 → src、test、scripts（豁免清单除外）→ 零命中。
  - H7：生成器 → `inputsDigest` → 改写前后相同（由 RU-01 的数据守护测试验证）。
  - A3-1：迁移涉及的测试 → 断言条数与覆盖 → 与迁移前相同（回填列出每个文件迁移前后的用例数）。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：无（宿主投影排除 test/ 与否由宿主决定，`../cross-repo-dispatch.md` 第 32 行已有说明）。

### RU-04　新引擎核心（不接线）

- **标题**：新建 `src/agent/utils/redactionEngine/` 的核心层：视图、词法、归并、放行框架、渲染、失败即关、测试接缝；不接线
- **behaviorChange**：none
- **依赖**：RU-02、RU-03；G0（Q-05、Q-16b、Q-18、Q-20）
- **文件**（`redactionEngine/` 下）：`vocabulary.ts`、`types.ts`、`text/triggers.ts`、`text/lexer.ts`、`text/views.ts`、`text/jsonShape.ts`、`text/notices.ts`、`rules/types.ts`、`rules/table.ts`（只含测试规则）、`releases.ts`（框架与 DF 条目：`rel.ze1`、`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`）、`merge.ts`、`render.ts`、`report.ts`、`meter.ts`、`engine.ts`；测试：
  - `test/redaction-engine-core.test.ts`
  - `test/redaction-engine-linearity.test.ts`
  - `test/redaction-engine-memory-performance.test.ts`
  - `test/redaction-views.test.ts`
  - `test/redaction-truncation-producers.test.ts`
  - `test/redaction-rules.test.ts`（按族校验函数与规则表校验，第 2.3 节）
  - `test/redaction-module-boundary.test.ts`
  - `test/helpers/redactionReleasePredicates.ts`（测试端独立重写 DF 谓词，不导入 `src/`）
  - `test/redaction-history-gate.test.ts`（增加新引擎覆盖率报告模式，不阻塞）
- **要做的事**：
  1. 按设计 §2.2–§2.4、§4 实现核心：一次触发扫描（完整转移表 DFA）、视图词法索引（引号、“反斜杠串+引号”记号按 (k, q) 分组、标记核、字面量区域、键字面量、语句终点表、下一个未配平 `}` 表、记号属性表）、深度优先视图链（深度 ≤ 8，第 9 层整段 `[redacted-nested-value]`）、转义单元映射与跨兄弟单调映射指针、JSON 字面量边界查表、硬软两套收集器、归并与标记选定（Q-20）、wrapped 层级由原文键引号反斜杠数决定、渲染（裸换行放回、结构载体转义换行规范化重出、不重编码）、换行自检、三条整篇骨架（`engine-error`、`newline-mismatch`、`input-too-large`，上限 4 Mi 字符）。
  2. `text/notices.ts`（规划安排：从设计 RU-2 前移到核心，因为格式层与 PEM 都要用切点）：逐字抄录生产者截断说明的固定文法表；`redaction-truncation-producers.test.ts` 调用 ToolRouter 输出上限、压缩器、批量读取、ContextWindow 的真实截断函数生成输出，断言“说明前的位置是切点”，导不出的生产者用源码快照断言。
  3. 吸收暂停补丁 `tmp/review-patches/RED-P4a3-paused.*`（解码限定在字面量区域）与 RED-P4a4 的区间内收集结构记号。
  4. `releases.ts` 只放 DF 条目；非 D8 放行只扣软区间、D8 声明放行只扣声明字节，由边界测试强制；`ProducerDeclarations` 只在内部传递。
  5. 故障注入接缝：抛异常规则、非幂等规则、错误渲染钩子、模拟分配失败 RangeError。
  6. 过渡期守护：`src/` 中除 `redactionEngine/` 自身外没有任何文件导入它；`rules/*` 不导入 `engine`；`text/*` 不导入 `rules/*`；目录不导入 `src/agent/evidence/*`；只有 `releases.ts` 能调扣除函数。
  7. 禁止写法的白名单 grep（设计 §6.2）：全文 `indexOf`/`lastIndexOf`、跨区间全局正则、回溯正则、调用内构造 RegExp、不动点迭代、匹配器递归。
  8. 历史门禁新增“新引擎覆盖率报告”模式：用测试规则表跑全部样本，只输出报告不阻塞，确认管线可用。
  9. 开工前核实签名 smoke 的绑定数（第 1.2 节）。
- **RED 用例**（全部先在 HEAD 上失败，失败原因不能只是“模块不存在”：每个用例先对现行门面运行同一断言，能在现行门面上失败的写成对照）：
  - S1 `'"' + '\\"ab'.repeat(k)`、S2 截断嵌套 JSON、S7 带秘密前缀的 `'[1]\n'.repeat(k)`、`'"x\\n"'.repeat(k)` 的步数三档线性（现行门面在 S1 上平方级，作为对照）；
  - 三重 `JSON.stringify` 嵌套不出现 `depth-exceeded`；
  - `{"stdout":"cfg = {\"password\": [1, 2"}` 输出为合法 JSON（现行门面输出非法 JSON，对照失败）；
  - 故障注入四项输出骨架且不抛。
- **验收锚点**：设计 E1–E11 全部；另加：
  - A4-1：`redaction-module-boundary` → 依赖方向与过渡期守护 → 通过。
  - A4-2：截断生产者测试 → 设计 §4.2 表中十类说明 → 全部被识别为切点；`[3 lines omitted; password=SYNTH]` 中的说明不从任何区间扣除（用测试规则验证）。
  - A4-3：`rel.ze1` 等四条 DF 谓词 → 测试端独立谓词 → 在全部样本上判定一致。
  - A4-4：签名 smoke → 出口数 15 → 绑定数与核实值一致。
  - E6 的内存门禁改用文件 `redaction-engine-memory-performance.test.ts`。
- **可见行为变化**：无（生产路径不变）。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-05　格式层（前缀 token、JWT、Bearer、认证头、Cookie、URL、SAS）

- **标题**：`rules/format.ts` 与 `rules/headers.ts`：移植 T1 十四条并修补 L01、L03–L08、P1，归并 R4（`=` 形态与跨行凭据），闸门参数与遮蔽参数分开
- **behaviorChange**：none
- **依赖**：RU-04；G0（Q-12、Q-17）
- **文件**：`src/agent/utils/redactionEngine/rules/format.ts`、`src/agent/utils/redactionEngine/rules/headers.ts`、`test/fixtures/redaction-rules/fmt.*.json`、`test/fixtures/redaction-rules/hdr.*.json`、`test/redaction-rules-format.test.ts`
- **要做的事**：
  1. 数据驱动前缀 token（设计 §3.4.1 表）；`fmt.openai-key` 遮蔽不加左边界（DB-03 未批准前保持 R1），`gateParams.leftBoundary = true`。
  2. `fmt.jwt`（含两段加切点的截断形态，修 L03）、`fmt.bearer`（v2 形态，无下限）；`fmt.jwe` 只在 Q-11 批准后启用。
  3. `hdr.authorization`：头名与值之间 `\s*[:=]\s*`（含换行）；方案词与凭据之间任意空白（含换行）；头名前缀（`X-`、`HTTP_`）；引号键与键字面量解码；参数引号未闭合遮到行尾；只有方案词时遮方案词；凭据为完整标记核时不产区间。删除“纯引用占位跳过”（D9）。导出凭据文法谓词供 RU-06 的 `rel.auth-scheme` 同源使用。
  4. `hdr.cookie`：整列表一个标记；Set-Cookie 按 cookie 计第一对，逗号折叠判据见设计 §3.4.3；L05–L07。
  5. `hdr.url-userinfo`：花括号配平、截断预检查说明索引；无 `@` 时的行尾回退受 JSON 字面量边界截断；DB-17 未批准时保留一条 `retainsHistoryFor: 'DB-17'` 补充读法。
  6. `hdr.azure-sas`：前导 `%26`、`sv=` 在 `sig=` 之后。
  7. 截断形态：切点与说明之间允许空白与换行（修 L01）；文末切点只在 Q-17 批准后启用。
  8. 每条规则一个 fixture（来源说明、正反例），T1 原有正反例从 `test/redaction-detectors.test.ts` 迁成 fixture（原测试文件保留到 RU-11）。
  9. 族内参数变异：数值参数 ±1、边界开关翻转，每个变异体被至少一个正例、反例或样本杀死。
- **RED 用例**（对现行门面运行能失败的作为对照）：
  - L01：本仓 router 截断格式 `GH=ghp_SYNTH…\n\n... [812 chars truncated, exceeded 2000 token limit] ...\n\ntail`；
  - L03、L04（`%26sig=`）、L05b（`Bearer "x"`）、L06、L07、L08（`X-Authorization`、`HTTP_AUTHORIZATION=Basic SYNTH…`）、L12f；
  - `authorization = Basic SYNTH…`、`Authorization: Basic\n  SYNTH…`；
  - Set-Cookie 逗号折叠后第二个 cookie 的第一对值；
  - `task-scheduler-module` 在闸门判定上不命中。
- **验收锚点**：
  - F1：四类生产方截断 → 生产者测试加本族引擎 → 秘密不存活。
  - F2：上列 RED 形态 → 本族引擎 → 遮住。
  - F3：T1 原有正反例 → fixture 校验 → 通过。
  - F4：P1、SAS 对抗、`'x://'+':@'.repeat(n)`、近似头名、每行未闭合 `${`、`'Authorization = Basic\n'.repeat(k)` → 步数 → 三档线性。
  - F5：移植差分 → catalog、G、src 语料上本族区间 ⊇ 现行 `detectT1Spans` 区间 → 差异只出现在设计列明条目（逐条列进回填）。
  - F7：Set-Cookie 逗号折叠 → 本族引擎 → 每个 cookie 第一对值遮住。
  - F8：`gateParams` → `task-scheduler-module`、`risk-assessment-v2` → 闸门不命中。
  - F6（`[3 lines omitted; password=SYNTH]` 全表遮住）移到 RU-09。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-06　关键字与赋值层（键词典、分隔符、值文法、放行谓词）

- **标题**：`rules/keys.ts` 与 `rules/assignment.ts`：取代 v0–v3 的关键字规则并补上 T2；DA、DB 中 G0 已批准的放行谓词与 `rel.auth-scheme` 默认词表
- **behaviorChange**：none
- **依赖**：RU-05（凭据文法同源；两包都改 `releases.ts` 与测试端谓词）；G0（见第 3 节表）
- **文件**：`src/agent/utils/redactionEngine/rules/keys.ts`、`src/agent/utils/redactionEngine/rules/assignment.ts`、`src/agent/utils/redactionEngine/releases.ts`、`test/fixtures/redaction-rules/kv.*.json`、`test/fixtures/redaction-rules/rel.*.json`、`test/helpers/redactionReleasePredicates.ts`、`test/redaction-rules-assignment.test.ts`
- **要做的事**：
  1. 键词典（设计 §3.5.1）：后缀、`passwd`、`passphrase`；`pwd` 限连接串语境；`credential(s)` 按 Q-13；复合键对所有值形态生效（删 v3 E5，Q-10）；键字面量解码（`{"pass\u0077ord": …}`）由词法“键字面量”列表驱动；线性分词；`'text'` 与 `'metadata'` 两种模式共享一份词表（元数据模式供 RU-12 使用）。
  2. 分隔符（设计 §3.5.2）：键与分隔符之间允许任意空白含换行；`::=`、`:=`、`?=`；引号键 `=>` 启用（L12b）；`??=`、`||=`、裸键 `=>` 按 Q-14；删除 v3 对 `==`、`=>`、`::` 的排除。
  3. 值文法（设计 §3.5.3）：引号值（撇号两读）、转义引号值（记号原子化，E 从记号之后起算）、容器（`"`/`'` × 撇号两读 × 反引号两读，取最远）、运算符前导值（L12c）、裸值 E（不做末尾标点剪除）、已遮判定一般形式、JSON 原子值 wrapped、空值零宽标记。
  4. 悬空键（设计 §3.5.5）：分支 1 只适用 `:` 与块指示符，外层模式栈识别子键块指示符；分支 2 取下一非空行首值；行号栏文法只用于跳过与缩进计算。
  5. 类型标注赋值、命令行（`--<键> <值>`、`curl -u`、`--user`）。
  6. 放行谓词：`rel.auth-scheme` 默认词表 `{Basic, Bearer}`，凭据条件与 `hdr.authorization` 凭据文法同源并接受完整标记核；DA-01 扩展词表、DB-01 `rel.line-gutter`、DB-02 `rel.url-query-tail`、DB-09 `rel.file-line-ref` 只在 G0 批准后进表。每个谓词带 `mustStillMask` 对抗例，并在测试端独立重写。
  7. **默认维持遮蔽**：G0 未批准的“引擎不产出”项（DB-04 `:=` 中的 `=`、DB-05 `=>` 中的 `>`、DB-06 YAML 指示符与子键名与 `-`、DB-07 行号栏、DB-17 字面量越界部分）各写一条 `retainsHistoryFor` 补充规则，规则表注明差异编号；G0 已批准的不写。
  8. 吸收设计 §3.5.6 的 RED-P4d 待定写法处置表。
- **RED 用例**（对现行门面运行，凡现行门面漏遮的即为 RED）：
  - `{\'password\': \'hunter2SYNTHETICpw\'}` 与 `$'password=\'SYNTHETICpw\''`，在 unknown、terminal 下（现行门面原样泄漏）；
  - L12c `PASSWORD=="SYNTHETICq"`、L10a 反引号容器、L12b `'password' => 'SYNTHETICruby'`；
  - 内层块标量 `k: hello SYNTH` 在嵌套 YAML 下；
  - 审查列出的三个幂等反例（`{\"password\":\"…\"}` 载体、`Authorization: Bearer [redacted-token]` 二遍、PEM 由 RU-07 负责）；
  - 反例：`PWD=/home/x`（未知来源不遮）、`if (token == "x")` 的 `"x"` 不遮、`Authorization: Bearer x` 的 `Bearer` 可见。
- **验收锚点**：设计 K1–K13 全部（K3 的 PAIR 集泄漏一侧在本族引擎上遮住，全表复验在 RU-09）；另加：
  - A6-1：`rel.auth-scheme` 默认词表 → 全部样本 → 释放的 m 位置为零。
  - A6-2：INV-14 → 本族与格式族组合引擎、全部样本与 G → `rel.auth-scheme` 生效时其后凭据被硬遮或为标记核。
  - A6-3：每条 `retainsHistoryFor` 规则 → 对应差异编号 → 在 G0 未批准清单中（回填列出编号与规则 id）。
  - A6-4：元数据模式 → 1,000 个随机键名与 processEvents、PCV 现行用例 → 与现行正则 `/api[_-]?key|token|secret|password|authorization|credential/i` 逐例相同（T2 两个词除外）。
- **可见行为变化**：无（未接线）。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-07　PEM（状态机加块覆盖）

- **标题**：`rules/pem.ts`：采纳暂停补丁的 6 子句状态机并返工（线性、逻辑行分隔、D8 字节、再入），与 `pem.block-cover`（v3 R13 区间）取并集
- **behaviorChange**：none
- **依赖**：RU-04；G0（DB-08、DB-18a/b/c、Q-11、Q-25）
- **文件**：`src/agent/utils/redactionEngine/rules/pem.ts`、`test/fixtures/redaction-rules/pem.json`、`test/fixtures/redaction-catalog/pemGrammar.ts`（新，取自暂停补丁，作为 G 维度与幂等语料，不进历史样本）、`test/redaction-rules-pem.test.ts`
- **要做的事**：
  1. 读 `tmp/review-patches/RED-P4c-paused.*`，常数原样采纳（`bodySegmentMin 16`、`ELISION_WINDOW 80`、`gapSegmentMin 32`、`gapLineWindow 128`、`headerlessLineLength 64`、`headerlessLead MII`）。
  2. 返工点 1 线性：词法阶段收集全部同标签 END 行号，单调指针查“停止后 128 行内”；逻辑行游标保证每行常数次访问。
  3. 返工点 2 逻辑行分隔：裸换行、视图解码换行、非 JSON 区域奇数反斜杠串后的字面 `\n`、`&#10;`、`&#13;`、JSON 数组项、源码拼接（L-09）、properties 续行。
  4. 返工点 3 D8：声明的 code.search 行号栏当透明前缀；登记的 `[evidence]` 标注行视为内容结束，块覆盖也排除它。
  5. 返工点 4 再入：正文类子句与块覆盖写 `[redacted-private-key]`，停止行写 `[redacted]`；`[redacted-private-key]` 标记核按一个 ≥16 的 base64 段计入正文判定。
  6. `pem.block-cover`（`retainsHistoryFor: 'DB-18'`）：按 U1 §3.13 记录的 v3 R13 区间产出；G0 已批准的 DB-18 子项（倾向 18a）从块覆盖中排除，其余保持。
  7. `MIG`、`MHc`、76 列、SSH2、PuTTY 只在 Q-11 批准后启用。
- **RED 用例**：L07e–i、L09a/b、V4-3..5、无头正文、单引号串字面 `\n` 载体（SEC-08）、L-15 截断 PEM 后的 `password: SYNTHleak`；在现行门面上能失败的作为对照。
- **验收锚点**：
  - P1：上列形态 → 本族引擎 → 秘密不存活。
  - P2：S10 单行 JSON 载体内无 END、BEGIN 后反复停止、END 在 K 行外、`'-----BEGIN PRIVATE KEY-----\n'.repeat(k)` → 步数 → 三档线性（第一轮复查驳回的原始形态全部列入）。
  - P3：证书、单独 BEGIN 常量 → 不遮。
  - P4：v3 的 PEM 正例、YAML 缩进 PEM、加密 PEM（`Proc-Type`、`DEK-Info`）→ 新引擎覆盖率报告（本族加核心）→ 位 8 零违例。
  - P5：`pemGrammar` 全量与暂停补丁自述“两到三轮收敛”的样本 → 两遍 → 相同。
  - P6：声明 code.search 的 PEM 正文行 → `NN: ` 可见；`head -3 key.pem` 加登记标注 → 标注行固定字节可见。
  - A7-1：标记分配 → 静态与运行时断言 → `[redacted-private-key]` 只由正文类子句与块覆盖产出。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-08　来源层与 `splitNameTokens` 线性化

- **标题**：`rules/source.ts`：移植 T3 五类扫描器并补修 SEC-15、L13–L16，吸收 RED-P4e3 暂停补丁；`evidenceFileClass.splitNameTokens` 原地改为手写分词
- **behaviorChange**：none（`splitNameTokens` 与原正则逐例等价）
- **依赖**：RU-04；G0（Q-23）
- **文件**：`src/agent/utils/redactionEngine/rules/source.ts`、`test/fixtures/redaction-rules/src.*.json`、`test/redaction-rules-source.test.ts`、`src/agent/evidence/evidenceFileClass.ts`、`test/evidence-file-class-tokenizer.test.ts`（新，避免与 `test/evidence-file-class.test.ts` 冲突）
- **要做的事**：
  1. 五个扫描器（设计 §3.6 表）统一改用词法原语，删除各自的切行、闭引号、行尾查找；区间为硬区间。
  2. 补修：SEC-15 八种；L13 HCL heredoc 与 YAML plain 多行；L14 csh `setenv`、前导 `[ { :`、行内 `$'..'`、反斜杠续行、引号续行单调指针；L15 由敏感词驱动、`>X-Session-Id:` 无空格、折叠续行；L16 flow 映射、`last-applied-configuration`、`-o json`；netrc `default`。
  3. JSON 原子值按 `wrapped` 渲染（修 `"port":[redacted]`）。
  4. 审阅 `tmp/review-patches/RED-P4e3-paused.*`，可复用的吸收，不能复用的按上表重写，回填写明取舍。
  5. V6-3 只在 terminal、secret-bearing 断言；unknown 下登记 `known-leaks.json`（Q-23 若改判为“unknown 也遮”，把 `machine … password …` 三元形态扩到 any）。
  6. `splitNameTokens` 手写线性分词，行为与原正则逐例相同（Q6）。
- **RED 用例**：
  - SEC-15、L13–L16 各形态与 `>X-Session-Id:SYNTH`，对现行台账入口（terminal、secret-bearing）运行能失败的作为对照；
  - `splitNameTokens` 在 `'A'.repeat(k)+'a'`、`'Aa'.repeat(k)`、`'_'.repeat(k)` 上的步数（现行正则超线性，对照失败）。
- **验收锚点**：
  - S2：位 32、64 → 新引擎覆盖率报告（本族加核心）→ 零违例（位 32、64 中由关键字层或格式层贡献的部分在 RU-09 复验）。
  - S3：SEC-15 八种、L13–L16、`>X-Session-Id:`、V6-3（terminal、secret-bearing）→ 遮住。
  - S4：T3a–T3m 与超过 64 行引号续行 → 步数 → 三档线性。
  - S5：secret-bearing 的 JSON 输出 → 校验 → 合法。
  - S6：移植差分 → 新 T3 区间 ⊇ HEAD `sourcePolicy` 区间。
  - S7：`splitNameTokens` → sweep 的 2,013 例加 10,000 个随机文件名 → 与原正则逐例相同；三档线性。
  - S1（INV-03 来源单调）移到 RU-09（需要全表）。
- **可见行为变化**：无（分词逐例等价；来源层未接线）。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-09　规则表汇总与全表门禁

- **标题**：四个规则族登记进 `rules/table.ts`；全局 fixture 校验、全表锚点、性质测试、变异测试、语料吞吐门禁
- **behaviorChange**：none
- **依赖**：RU-05、RU-06、RU-07、RU-08
- **文件**：`src/agent/utils/redactionEngine/rules/table.ts`、`test/redaction-rules.test.ts`、`test/redaction-properties.test.ts`（新）、`test/redaction-mutation.test.ts`（新）、`test/redaction-engine-performance.test.ts`（新）、`test/fixtures/redaction-rules/known-leaks.json`
- **要做的事**：
  1. 登记四族；按来源预分子表；计算指纹；`validateRuleTable` 执行设计 §3.7 全部九项，fixture 校验改为全局双向。
  2. `redaction-properties.test.ts`：设计 §9.6 全部性质（幂等、换行、确定性 × 6 种来源；INV-02 消融；INV-03 相同声明下来源单调；放行反单调；非 D8 只扣软区间；D8 只扣声明字节；INV-14；载体合法性，DB-17 未批准时排除补充读法覆盖的形态，名单从命中样本自动生成；wrapped 层级唯一；快路径等价；解码策略等价；故障注入；报告不含正文）。旧的 `redaction-floor-fuzz`、`redaction-floor-properties` 此时保留，RU-11 删除。
  3. `redaction-mutation.test.ts`：设计 §9.8 全部放宽型变异体，加 U3 记录的 10 个存活变异体。
  4. `redaction-engine-performance.test.ts`：CPU 增长门禁与三份语料吞吐（按同进程校准器折算，门面口径在 RU-11 复验）；对抗清单设计 §6.4 A–J 族全部形态的步数门禁并入 `redaction-engine-linearity.test.ts`（与 RU-04 同一文件，RU-04 已提交后本包修改；若锁冲突，本包新建 `redaction-engine-linearity-adversarial.test.ts`）。
  5. 历史门禁覆盖率报告在全表上运行：违例按设计 §8.2 编号聚类，回填附统计。精度层（`requiredMask`）在新引擎上作为报告运行。
- **RED 用例**：
  - F6 `[3 lines omitted; password=SYNTH]` 在全表上遮住（现行门面已遮，对照通过；RED 是“族引擎只含格式族时不遮”的组合用例，证明全表并集生效）；
  - 消融测试中的一个故意违反 INV-02 的测试规则（只在测试中构造）必须被检出；
  - 变异体存活检测：至少一个已知存活变异体在加入新样本前存活（U3 记录），本包加入对应样本后被杀死。
- **验收锚点**：
  - A9-1：`validateRuleTable` → 全表 → 九项全部通过；每条规则有 fixture、每个 fixture 有规则。
  - A9-2：历史门禁覆盖率报告（全表）→ 位 1–64 → 违例只落在 G0 未批准、且设计 §8.2 列明的类别（DF、DA、DB 各编号）；出现未列明类别时本包不提交，回到对应族包修规则。
  - A9-3：`requiredMask` → 全表 → 全部遮住（W8 前移验证；仍为报告，RU-11 转阻塞）。
  - A9-4：INV-03（S1）→ 全部样本 × 6 种来源、相同声明 → 零违例。
  - A9-5：变异测试 → 全部变异体被杀死。
  - A9-6：语料吞吐 → ≤9× 校准器（目标 ≤5×）；短串无触发 ≤1.5×、有触发 ≤6×；对抗 16 倍档 ≤100 ns/字符（校准折算）。
  - A9-7：PAIR 对抗集（K3 全表）→ 泄漏一侧全部遮住。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：无。

### RU-10　差异报告与误伤棘轮报告

- **标题**：在全部样本与三仓语料上生成差异报告与误伤棘轮报告，交 G1
- **behaviorChange**：none
- **依赖**：RU-09
- **文件（入库）**：`test/helpers/redactionHistoryReport.ts`、`test/helpers/redactionMisfireRatchet.ts`、`test/redaction-history-report.test.ts`（报告工具自身的单元测试）
- **仓外**：`tmp/redaction-diff-report/`（三仓语料扫描脚本）。产出写台账：`redaction-unified-2026-10-23/differences-<date>.md`（总控整理定稿）、`derivation/misfire-ratchet-<date>.json`、`derivation/b1-b3-b13-<date>.json`。
- **要做的事**：
  1. 报告工具按样本族、规则或谓词、违例位置的语法角色（分隔符、键名、行号栏、方案词、末尾标点、定界反斜杠、级联、失败即关等）、版本位聚类；每类给计数、至多 5 个合成代表例、对应 DF/DA/DB/DC 编号、泄漏面与建议；`fc`、`cascade` 单列。
  2. 误伤棘轮（设计 §9.12）：三仓语料按行指纹统计改写行，三个方向——old→new（old 取 RU-01 存入台账的 v3 逐行指纹，不在仓内运行 v3）、HEAD→new（切换前对现行门面运行）、上一版→new（首次与 HEAD→new 相同）；另报各放行谓词还原的行数。
  3. 归因：每条新增改写行（new 改写而 HEAD 不改写）由覆盖它的区间所属规则归因，且该规则 fixture 有同一形态族正例，或属于设计 §8.4 某个 MM 条目已列形态；不能归因的列出，回族包补正例或修规则。
  4. 同批实测：B1（三仓文件中“新输出 ≠ HEAD 输出”的比例）、B3（投影文件中“输出 ≠ 原文”的文件数与 HEAD 对比）、B13（超过 4 Mi 字符的文件数）、v3 倍数（仓外 `git show b60a61e:src/agent/utils/Redaction.ts` 一次性测，只记录）。
  5. MM 条目的误伤代价（设计 §8.4 “RU-6 在三仓语料上实测”列）填实测数。
- **RED 用例**：报告工具单元测试——给定构造的违例集合，聚类、签名归一（凭据部分按字符类映射）、代表例只含合成值，在实现前失败。
- **验收锚点**：
  - A10-1：差异报告 → 全部违例 → 每条都归入某个编号类别，或单列“未知类别”交总控；“未知类别”数为零才交 G1。
  - A10-2：误伤棘轮 → 新增改写行 → 全部可归因（W7 前移；不能归因的行数为零才交 G1）。
  - A10-3：报告与锁签名 → 扫描 → 不含长度 ≥4 的真实输入片段（凭据部分按字符类归一）。
  - A10-4：B1、B3、B13、v3 倍数 → 写入台账 → 有数值且注明语料范围。
- **可见行为变化**：无。
- **台账哈希影响**：无（只测量）。
- **宿主知会**：无（数字在 RU-11 知会中引用）。

### RU-11　切换提交（单个提交）

- **标题**：门面接到新引擎；删除全部多版本代码、冻结副本、旧测试与旧夹具；物化 G1 批准；`evidenceFileClass.ts` 移动；台账诊断；门禁转阻塞
- **behaviorChange**：visible
- **依赖**：RU-01、RU-09、RU-10、G1；G0（Q-04、Q-06、Q-07、Q-21、Q-22）
- **文件**：
  - 改：`src/agent/utils/Redaction.ts`（门面接线，签名不变；删除 `…WithProvenance` 出口——它不在包公开面，签名 smoke 不变）、`src/agent/utils/redactionEngine/rules/table.ts`（删除获批差异的补充规则引用）、获批补充规则所在的族文件、`src/agent/utils/redactionEngine/releases.ts`（按 G1 增删谓词）、`test/helpers/redactionReleasePredicates.ts`、`src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`（改调内部入口 `redactEvidenceContent` 并传 `codeSearchGutter`；日志字段 B9）、`src/agent/evidence/EvidenceCapture.ts`、`src/agent/evidence/EvidenceLedgerStore.ts`（导入路径；`:470` 注释）、`src/tools/runtime/handlers/evidence.ts`（只改 `:423` 注释，不新增导入）、`test/evidence-file-class.test.ts`、`test/evidence-file-class-tokenizer.test.ts`（导入路径）、`test/EvidenceLedgerBoundary.test.ts`（`:33-36` 新模块清单，保留“不得引用 Pcv”）、`test/redaction-history-gate.test.ts`（适配器换 `redactWithOrigin`；精度层与 JSON 合法性转阻塞；“条目必须被使用”与闭包锁检查）、`test/redaction-fixture-projection-guard.test.ts`（清空 RU-03 豁免清单）、`test/fixtures/redaction-history/approved-differences.json`、`approved-differences.lock.json`、`test/Redaction.test.ts`（D2 组按批准结果）、`test/EvidenceLedgerStore.test.ts`、`test/helpers/developerRedaction.ts`（若受标记选定或 PEM 标记分配影响）、`test/evidence-ledger-readback.test.ts`（`CLIENT_SOURCE`、`FALSE_FRESH_SAMPLES` 改注入确定性 redactor）、`test/agent-runtime-internal-cleanup.test.ts`（`PEM_BEFORE` 改注入）、`test/redaction-render.test.ts`（删除缺口铺排部分）、`test/redaction-module-boundary.test.ts`（过渡期守护翻转为“门面导入引擎”）
  - 移动：`src/agent/evidence/evidenceFileClass.ts` → `src/agent/utils/redactionEngine/sourceClass.ts`（原样，Q-21；Q-21 被否时保留原位并在边界测试登记已知例外）
  - 新增：`test/redaction-no-legacy.test.ts`
  - 删除：`src/agent/utils/redaction/` 整个目录（`frozenBaselines.ts`、`trackedReplay.ts`、`hiddenSpans.ts`、`legacyFloor.ts`、`detectors.ts`、`render.ts`、`sourcePolicy.ts`）；`test/fixtures/redaction-baselines/` 四个副本；`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；测试 `redaction-source-policy-replay-share`、`redaction-tracked-replay`（结构位置一节已在 RU-04 迁到 `redaction-views`）、`redaction-legacy-floor`（已知泄漏 7 条迁成正例）、`redaction-differential-safety`（用例表已在 RU-01 入样本）、`redaction-floor-performance`、`redaction-source-policy-performance`、`redaction-floor-fuzz`、`redaction-floor-properties`、`redaction-detectors`（已迁 fixture）、`redaction-source-policy`（已迁 fixture）
- **要做的事**：
  1. 先确认 G1 批准记录已写入 `../decisions.md`，逐条物化为批准表条目（`decision.quote` 只引用用户所选选项原文）；生成闭包锁（`UPDATE_DIFF_LOCK=1`），每条目记录 `signatureSetDigest` 与 `maxSignatures`。
  2. 获批差异对应的 `retainsHistoryFor` 规则同一提交删除；未获批的保留。
  3. 门面四个入口签名与 `{tool, file}` 上下文形状不变；内部用 `sourceClass.classifyEvidenceSource` 求来源；台账入口不转出。
  4. 台账诊断（设计 §7.5、B9）：`failClosed` 非 null 记 warn（条目 id、tool、file、来源类别、原因、计数，按条目限流），其余事件记 debug；修“appended redaction”口径。
  5. 按清单删除全部多版本代码与旧测试；`redaction-no-legacy` 守护按设计 §9.10 的精确标识符清单断言。
  6. 仓外复核（不进 vitest）：B1、B1′（seed 重新 append 的来源上下文是否与原条目一致）、B3、B13 写进提交说明；v3 倍数写台账。
- **RED 用例**（在 HEAD 上失败）：
  - `redaction-no-legacy.test.ts`：旧目录、冻结副本、标识符 `frozenBaselines`、`trackedReplay`、`hiddenSpans`、`legacyFloor`、`redactAt246055e` 等仍存在；
  - 门面级用例：`redactDeveloperText("{\\'password\\': \\'hunter2SYNTHETICpw\\'}")` 不含 `hunter2SYNTHETICpw`（HEAD 原样泄漏）；`redactDeveloperTextInContext("PASSWORD==\"SYNTHETICq\"")` 遮住；`Authorization: Basic\n  SYNTH…` 遮住；
  - 台账入口：code.search 内容的 PEM 正文行 `NN: ` 可见（HEAD 被遮）。
- **验收锚点**：
  - W1：全量 vitest 与设计 §9.10 消费方测试（`EvidenceCapture`、`EvidenceLedgerStore`、`evidence-ledger-store-content-transformation`、`evidence-ledger-readback`、`evidence-ledger-hardening`、`production-evidence-ledger-authority`、`production-evidence-witness-profile`、`witness-gate-rules`、`hook-system`、`hook-system-run-diagnostics`、`llm-input-layering`、`runtime-efficiency`）→ 通过；确需修改的断言逐条写明原因。
  - W2：历史门禁四层 → 门面 → 零未批准违例。
  - W3：`redaction-no-legacy` → 通过。
  - W4：签名快照 → 15 个出口、绑定数与 RU-04 核实值一致。
  - W5：src 语料吞吐（门面口径）→ ≤9× 校准器。
  - W6：闭包锁 → 每个签名归属带原话的条目、摘要一致、没有未使用条目。
  - W7：误伤棘轮（RU-10 报告按切换提交重跑）→ 新增改写行 → 全部可归因（仓外脚本结果附提交说明）。
  - W8：`requiredMask` → 门面 → 全部遮住（阻塞）。
  - A11-1：`git show --stat` → 只含本包文件；`src/agent/utils/redaction/` 与 `test/fixtures/redaction-baselines/` 不存在。
  - A11-2：`config/layer-contract.json` 检查 → 通过，未修改该文件。
- **可见行为变化**（提交正文单列，按 G1 实际批准结果改写）：
  - 多遮：设计 §8.4 MM-01 至 MM-21 中已启用的项（典型：`JWT_SECRET=!SYNTH`、`password=Pa(ss)word1SYNTH` 等 v3 回退堵上；`\'` 转义单引号载体；YAML 块与嵌套；`authorization = Basic`；Set-Cookie 折叠；PEM 9 种写法；来源层修补；运算符前导值使无空格 `if(token=="x")` 中的字面量被遮）。
  - 少遮：只限 G1 逐条批准的差异，逐条列编号与代表例（例如 DF-01 `if (token === null)` 的运算符可见、DF-02 `[evidence]` 标注固定字节可见、DF-03 code.search `NN: ` 可见）。
  - 可见文本变化：标记选定（`GITHUB_TOKEN=ghp_…` 变为 `[redacted-api-key]`）、PEM 停止行写 `[redacted]`、来源层 JSON 原子值带引号、转义换行规范化重出、超过 4 Mi 字符整篇骨架。
- **台账哈希影响**：
  - 没有原文摘要的 code.read 条目（seed、跨进程续跑、其他 runtime 写入）一次性 `EVIDENCE_STALE`，重新采集自愈；同一 runtime 内有 HMAC 摘要的条目不受影响。比例按 RU-10 的 B1 实测写进提交说明。
  - 默认 profile `storeConfigHash` 标签 `'redact-developer-text-v1'` 按 D6 不变（Q-06）；引擎指纹写进台账诊断日志供追溯。
  - 不提供旧台账重写迁移（K9）。
- **宿主知会**：总控在 RU-11 提交后把设计 §7.7 知会行（填入提交 hash、B1 比例、B13 文件数）写入 `../cross-repo-dispatch.md`；严格链可用文件集合变化（B3）一并知会；需要从干净 HEAD 重建 dist。
- **回退**：纯 `git revert` 本提交（及依赖它的 RU-12 至 RU-14 提交）；RU-01 至 RU-10 的数据、门禁底线层、投影守卫、未接线的新引擎保留，过渡期守护重新生效（设计 §12.2）。

### RU-12　DeveloperRedactor、processEvents 与旁路

- **标题**：实例级 `DeveloperRedactor`（摘要 LRU、声明集合 epoch、观测、抽样确认）；两类 D8 声明接线；键规则单源；紧凑序列化与深度上限；`tool_end` error 脱敏
- **behaviorChange**：visible
- **依赖**：RU-11；G0（Q-15、Q-16、Q-19）
- **文件**：`src/agent/utils/Redaction.ts`（`createDeveloperRedactor`、`isSensitiveKeyName`）、`src/agent/runtime/processEvents.ts`、`src/agent/runtime/AgentRuntime.ts`、`src/agent/runtime/PcvNodeEvidenceRecorder.ts`、`src/agent/runtime/HookSystem.ts`、`src/agent/runtime/toolPipeline/observations.ts`、`src/agent/runtime/toolPipeline/contracts.ts`、`src/agent/evidence/EvidenceCapture.ts`（`formatEvidenceAnnotation`）、`test/developer-redactor-cache.test.ts`、`test/developer-redactor-declarations.test.ts`、`test/process-events-redaction.test.ts`
- **要做的事**：
  1. `DeveloperRedactor` 挂在 AgentRuntime 实例上：缓存键 `sha256(text)` ‖ `declarationEpoch`，容量按字符总量（缺省 8 Mi），低于 512 字符不进缓存；命中、未命中、淘汰计数记 debug；observer 只含计数与种类；约 1/64 确定性抽样确认，不一致记 warn，输出不变（Q-16）。
  2. `formatEvidenceAnnotation(entries)` 新导出，`appendEvidenceAnnotation` 改为调用它；`observations.ts` 追加标注后调用 `ToolPipelineContext` 新增的可选回调 `declareEvidenceAnnotation`；toolPipeline 不新增导入。
  3. sourceRef 声明落点（设计 §3.8.3）：先核实 `PcvNodeEvidenceRecorder.ts` sourceRefs 收集路径（约 `:2352`）是否对项目文件索引做了解析——成立则在解析成功分支调用 `declareResolvedSourceRef`；不成立则 `rel.source-ref` 不进表（从 `releases.ts` 移除需改 RU-11 的文件，本包按编排规则 1 走 `needs-files` 申请 `releases.ts`），回填写明理由。
  4. processEvents 与 PCV 的 `isSecretLikeKey` 改为 `isSensitiveKeyName(key, 'metadata')`（行为逐例相同，只增 T2 两词）。
  5. `stringifyDeveloperData` 改紧凑序列化；`sanitizeDeveloperData` 超过 64 层写 `[depth-limited]` 占位文本并记事件（不是脱敏标记，不进词表）。
  6. `tool_end` 的 error 经实例 redactor（D11 Agent 侧）；AgentRuntime 自身 4 处 stderr 改用实例 redactor；HookSystem 接受可选注入，缺省用门面。
- **RED 用例**：
  - 40 轮模拟中引擎累计处理字符数（HEAD 上远超 1.1 倍去重量）；
  - `tool_end` error 含 `SYNTHETICpw` 时事件中原样出现（HEAD 泄漏）；
  - 深度 2000 的参数投影栈溢出或超线性（HEAD）；
  - 登记标注的末行在 HEAD 上被遮。
- **验收锚点**：设计 C1–C8 全部；另加：
  - A12-1：伪造的同形末行 `[evidence] E-1=password:83920174-1`（未登记）→ 仍遮。
  - A12-2：声明集合变化（每轮登记一条新标注）→ 缓存按 epoch 失效、输出正确。
  - A12-3：`isSecretLikeKey` → `git grep` 等价的源码扫描测试 → src 中不再出现。
- **可见行为变化**：开发者事件中 `[evidence]` 标注行固定字节可见；`tool_end` error 文本被脱敏；开发者事件里的结构化数据从缩进 JSON 变为紧凑 JSON；超过 64 层的参数出现 `[depth-limited]`；元数据键新增 `passwd`、`passphrase` 整值替换。
- **台账哈希影响**：无（台账内容在追加标注之前采集；本包不改台账入口）。
- **宿主知会**：补一行——开发者事件中结构化数据改为紧凑 JSON，`tool_end` error 已脱敏；宿主与 Dashboard 不解析这些文本，代码不用改，需重建 dist。

### RU-13　见证闸门并入规则表（依 Q-12）

- **标题**：`rules/gate.ts` 只判定、不渲染；`witnessGate.ts` 改用规则表 `gate` 子集与 `gateParams`；策略 id 升 v2；投影守卫改用新闸门
- **behaviorChange**：visible（只在宿主切换见证 profile 后可见）
- **依赖**：RU-11；G0（Q-12）
- **文件**：`src/agent/utils/redactionEngine/rules/gate.ts`、`src/agent/evidence/witnessGate.ts`、`test/witness-gate-rules.test.ts`、`test/production-evidence-witness-profile.test.ts`（若 storeConfigHash 公式断言写死策略 id）、`test/redaction-fixture-projection-guard.test.ts`
- **要做的事**：
  1. `findWitnessFormatHit` 只用完整形态，不用截断形态；`sk-` 在闸门上始终带左边界；保留 `26a3a2b` 对单行 PEM 累积“列分割 base64 形态”的要求；AWS、OpenAI 是否进子集按 Q-12。
  2. 删除 `witnessGate.ts:384-582` 的规则表，管线、1 MiB 上限、拒绝格式 `ALEMBIC_AGENT_EVIDENCE_WITNESS_REJECTED:<reason>:<kind>[ rule=<id>] file=<json>` 不变，`rule=` 改为新规则 id；`WITNESS_GATE_POLICY_ID` 改为 `evidence-witness-gate-format-tier-v2`（以 Q-12 的用户决定为准）。
  3. 消除闸门自身 PEM 正则回溯（PERF-O）。
  4. `witness-gate-rules.test.ts` 的正反例逐条复核，判定变化列表写回填，交总控。
  5. 投影守卫改用 `findWitnessFormatHit`。
- **RED 用例**：1 MiB PEM 载体在现行闸门上超线性（对照）；`task-scheduler-module` 在闸门上不命中、`sk-SYNTH…` 完整形态命中；规则 id 断言改为新 id。
- **验收锚点**：设计 G1–G5 全部。
- **可见行为变化**：见证 profile 拒绝信息中的 `rule=` 取值改为新规则 id；判定可能变宽（AWS、OpenAI 进子集时）；宿主目前零消费。
- **台账哈希影响**：见证 profile 的 `storeConfigHash`（含 `witnessGatePolicyId`）随策略 id 改变；宿主尚未切换，零影响。默认 profile 不受影响。
- **宿主知会**：补一行——见证闸门策略 id 改为新值，`../cross-repo-dispatch.md` 第 32 行 storeConfigHash 组成说明中的 `witnessGatePolicyId` 同步更新（总控改台账）。

### RU-14　证据模块尾项

- **标题**：`append` 返回变换事实（省二次脱敏）；Q7 三处正则改手写扫描；`citedRanges`、`#addCodeSnippet`、`stats()` 先探针核实再修
- **behaviorChange**：none
- **依赖**：RU-11、RU-12（`EvidenceCapture.ts` 文件锁）；G0（Q-19）
- **文件**：`src/agent/evidence/EvidenceLedgerStore.ts`、`src/agent/evidence/EvidenceCollector.ts`、`src/agent/evidence/EvidenceCapture.ts`、`src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`（若 `describeContentTransformation` 调用点在此）、`test/evidence-module-linearity.test.ts`（新）
- **要做的事**：
  1. `append` 直接返回变换事实，`describeContentTransformation` 不再二次脱敏；`#transform` 顺序（先脱敏、再截到 8000、再算哈希）不变。
  2. `FINDING_REF_RE`、`SEARCH_OUTPUT_LINE_RE`、`/\n+$/` 改手写线性扫描，行为逐例等价。
  3. 三个未核实项用规模增长探针核实：成立就修并加门禁，不成立就把探针结果写进回填结项。
- **RED 用例**：调用计数探针显示一次采集脱敏两次；Q7 形态步数超线性；三个未核实项的规模增长探针（结论未知时，RED 是“探针本身存在且记录增长比”，修复只在成立时进行）。
- **验收锚点**：设计 T1–T3。
- **可见行为变化**：无。
- **台账哈希影响**：无（内容与哈希顺序不变；`describeContentTransformation` 的结果与此前逐例相同由测试断言）。
- **宿主知会**：无。

### RU-15　发布棘轮与收尾

- **标题**：新引擎追加为历史版本位 128；台账历史备注定稿；backlog；知会；仓内文档
- **behaviorChange**：none
- **依赖**：RU-12、RU-13、RU-14
- **文件**：`test/fixtures/redaction-history/manifest.json`、`test/fixtures/redaction-history/release-128-*.jsonl`（新增位的应遮位置分片）、`test/redaction-history-gate.test.ts`（若需支持位 128 起的发布位）、仓内文档中提到旧多版本机制的段落（实施时 `git grep -n redact -- docs src` 确定名单，走 `needs-files`）
- **仓外**：`tmp/redaction-release-bit/`（推导位 128 的脚本，直接用新引擎 `redactWithOrigin`，不涉及旧代码）。
- **要做的事**：
  1. 在全部样本上用新引擎推导位 128 的 m（带提交 hash），追加进 manifest 与分片；之后的版本相对位 128 同样受底线约束。
  2. 总控（不在编排内）：定稿 `../redaction-history-notes-2026-10-23.md`（补推导摘要、v3 倍数、被删除机制的提交清单与 RU 包提交 hash）；写 `redaction-unified-2026-10-23/redaction-backlog.md`（BL-01 至 BL-15）；把知会行与提交 hash 写入 `../cross-repo-dispatch.md`；三仓语料报告归档。
  3. 仓内文档中描述冻结副本、追踪重放、多版本底线的段落改为描述单一引擎（只改文字）。
- **RED 用例**：门禁测试读到 manifest 中位 128 不存在时失败（断言“最新发布位必须等于当前引擎指纹”）。
- **验收锚点**：
  - R1：manifest 增加位 128 → 历史门禁 → 通过。
  - R2：知会行已写入，含 RU-11 至 RU-13 的提交 hash。
  - R3：台账新增与修改文件 → 扫描 → 不含本机绝对路径、用户名、密钥。
  - R4：backlog 文件 → BL-01 至 BL-15 → 全部登记，每项写来源。
- **可见行为变化**：无。
- **台账哈希影响**：无。
- **宿主知会**：本包即知会落地；提示宿主从干净 HEAD 重建 dist。Test 窗口只在此之后、宿主重建 dist 时考虑，用于确认真实环境的严格链与台账行为（设计第 11 节）。

---

## 5. 锚点到设计的对照

| 设计锚点 | 本计划所在包 | 变化 |
|---|---|---|
| D0-1 | G0 | 不作为编排包 |
| H1–H7 | RU-01（H1、H3、H4、H6）、RU-02（H2）、RU-03（H5、H7） | H1 改为推导自检，不在 vitest 中调 git |
| E1–E11 | RU-04 | E6 文件名改为 `*-memory-performance.test.ts` |
| F1–F5、F7、F8 | RU-05 | 本族引擎口径 |
| F6 | RU-09 | 需要全表 |
| K1–K13 | RU-06 | K3 全表部分在 RU-09 复验（A9-7） |
| P1–P6 | RU-07 | — |
| S2–S7 | RU-08 | S2 本族口径，RU-09 复验 |
| S1 | RU-09（A9-4） | 需要全表 |
| W1–W8 | RU-11 | W7、W8 在 RU-10、RU-09 先以报告口径验证 |
| C1–C8 | RU-12 | — |
| G1–G5 | RU-13 | — |
| T1–T3 | RU-14 | — |
| R1–R4 | RU-15 | — |

## 6. 与设计第 11 节拆包的差异（规划安排，交总控审阅）

| # | 差异 | 理由 |
|---|---|---|
| 1 | 设计 RU-0 拆成 RU-01（数据）、RU-02（当前门面门禁）、RU-03（RED-P3b） | 用户要求第一个包只做一次性推导；拆开后 RU-02 与 RU-03 可并行 |
| 2 | 设计 RU-2/3/4/5 的串行改为族包不改规则表、RU-09 统一登记 | 让格式、PEM、来源三族并行；没有空占位文件 |
| 3 | `text/notices.ts` 与截断生产者测试从格式包前移到核心包 | 格式层与 PEM 都要用切点 |
| 4 | 设计 RU-6 拆成 RU-10（报告，可提交工具代码）与 RU-11（切换） | G1 是用户门，报告必须在切换前独立落地；切换仍是单个提交，保持纯 revert 回退 |
| 5 | 待删测试文件在 RU-03 走临时豁免清单 | 避免迁移即将删除的文件；豁免写明五项并由 RU-11 清空 |
| 6 | 内存门禁文件名改为 `*-memory-performance.test.ts` | 快照脚本只隔离 `*-performance.test.ts` |
| 7 | W7 误伤棘轮与 B1、B3、B13 改为仓外脚本加报告 | 三仓语料不在快照目录里，vitest 读不到 |
| 8 | RU-14 依赖 RU-12 | 两者都改 `EvidenceCapture.ts` |

## 7. 风险

| # | 风险 | 缓解 |
|---|---|---|
| M1 | RU-01 推导量大（约 17 万样本 × 最多 7 个位，多版本重放）耗时长 | 仓外后台运行；按分片断点续推；两遍一致才入库 |
| M2 | 历史门禁使全量 vitest 变慢，拖累每个包的 full 快照验证 | RU-02 实测并按分片拆文件；必要时按样本族分层，生成器分片抽样进并行全量、全量进隔离 `-performance` 文件（需总控批准口径） |
| M3 | RU-09 覆盖率报告出现设计未列明的违例类别 | 不提交，回对应族包修规则；不得为通过门禁扩大放行 |
| M4 | G1 审阅量大 | RU-10 按机制聚类；默认不批准即维持遮蔽，不阻塞安全 |
| M5 | RU-11 文件多、单提交大，复查困难 | 复查者按“接线、删除、批准物化、测试改注入”四组分开审；删除部分只核对清单与 `redaction-no-legacy` |
| M6 | 主线上其他窗口并行改动 | 编排文件锁；`needs-files` 机制；开工前与提交前核对工作树 |
| M7 | 过渡期（RU-04 至 RU-10）新旧实现短暂并存 | 过渡期守护保证无 src 文件导入新引擎；需用户确认 Q-16b，否则把 RU-04 至 RU-11 合成一个大提交 |
