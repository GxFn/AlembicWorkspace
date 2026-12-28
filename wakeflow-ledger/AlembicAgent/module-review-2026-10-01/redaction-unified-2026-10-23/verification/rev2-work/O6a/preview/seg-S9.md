## 9. 测试策略

本节按【总控裁定】R1（仓内期望去掉版本维度）、R2、R3、R4、R7、R8、R9、R10 重写。包号沿用迁移计划 RU-01 至 RU-15，锚点带包号前缀（如 `RU02-H2`），用户门写作 Gate-0、Gate-1。

**口径（R1，【总控裁定】，用户可推翻）**：仓内只存“当前单一期望”，按上下文分列，不带版本号。版本归属、逐版本输出、旧提交号、blob id、校准倍数、级联与失败即关的分类，都只存在台账推导记录里。这仍属于 QD-01 的总控解读：从历史推导出的样本入仓，需用户确认。

### 9.1 回归期望：数据格式

目录 `test/fixtures/redaction-history/`，只允许 `.json` 与 `.jsonl`，由守护测试强制。目录分三类文件：

| 文件 | 写入时机 | 可变性 | 守护 |
|---|---|---|---|
| `base-*.jsonl` 基线分片 | RU-01 一次写入 | 不可变；各分片的 sha256 写成 `test/redaction-history-data.test.ts` 源码里的常量 `BASE_SHARD_SHA256`，改动必然出现在测试代码 diff 中 | vitest 比对常量；提交把关脚本断言字节不变 |
| `append-*.jsonl` 追加分片 | 新增样本（RU 包补探针）与发布合并（第 9.4 节） | 只能在文末追加行；文件名不带版本号或日期 | vitest 比对 manifest 摘要；提交把关脚本断言旧内容是新内容的字节前缀 |
| `approved-differences.json` 在仓最小批准清单 | RU-02 建空清单；RU-04 写入 DF 条目骨架；RU-11 物化 Gate-1 结果 | 只按带决定编号的条目增删 | 第 9.3、9.4 节 |

**有效期望**：样本 s 在上下文 c、生产者声明 d 下，

> E(s, c, d) = mask ∪ A_unknown ∪ inc(c) − visible(s, c, d)

- `mask`：基线分片中的全上下文期望（unknown 下推导，所有上下文都适用，与 INV-03 一致）；
- `A_unknown`：追加分片中 `ctx = unknown` 的位置，同样适用于所有上下文；
- `inc(unknown) = ∅`；`inc(terminal) = maskTerminal ∪ A_terminal`；`inc(secret-bearing) = maskSecret ∪ A_secret`；
- `visible(s, c, d)`：批准清单中、适用上下文含 c 且声明条件 ⊆ d 的样本级可见区间（第 9.4 节）。没有声明条件的条目在任何 d 下适用；带声明条件的条目只在门禁以该声明运行时适用，未声明的运行里这些位置仍是义务。

`manifest.json`（schema 名与版本无关）：

```json
{
  "schema": "alembic.redaction-expectations/1",
  "positionUnit": "utf16",
  "gatePhase": "facade",
  "contexts": {
    "unknown": null,
    "terminal": {"tool": "terminal.exec"},
    "secret-bearing": {"tool": "code.read", "file": "deploy/.env"}
  },
  "exemption": "裸 CR/LF；JSON 载体中的转义换行；输入中已有的标记文字；值边界定界引号记号",
  "ledger": {
    "derivationRecord": "wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/derivation/",
    "derivationOutputSha256": "…",
    "projectionScriptSha256": "…",
    "exclusionRuns": [],
    "mergeRuns": []
  },
  "base": [
    {"file": "base-literal-catalog.jsonl", "kind": "literal", "count": 0, "sha256": "…"},
    {"file": "base-literal-required.jsonl", "kind": "literal", "count": 0, "sha256": "…"},
    {"file": "base-gen-grid.jsonl", "kind": "generated", "generator": "grammarGridFor", "args": [], "count": 48000,
     "inputsDigest": "…", "contexts": ["unknown", "terminal", "secret-bearing"], "sha256": "…"}
  ],
  "append": [
    {"file": "append-literal.jsonl", "lines": 0, "sha256": "…"},
    {"file": "append-generated.jsonl", "lines": 0, "sha256": "…"}
  ],
  "approvals": {"file": "approved-differences.json", "sha256": "…"},
  "requiredMask": {"ids": ["…"], "selectors": [], "contexts": {}},
  "syntheticExceptions": [],
  "generators": {
    "modules": ["test/fixtures/redaction-catalog/fuzzCorpus.ts", "test/fixtures/redaction-catalog/credentialGrammar.ts"],
    "inputsDigestAlgorithm": "sha256(全部输入以 \\u0000 连接)",
    "frozenRef": "台账推导记录 generators.json 的 sha256"
  }
}
```

- 不再有 `versions`、`bits`、`calibration`、`headSegregation`、`derivedAtCommit`、`frozenAt` 等字段，也不再有 `head-failclosed.jsonl` 分片。`ledger` 里只有台账相对路径（以工作区根为起点）与摘要：推导输出、投影脚本、每次剔除运行（第 9.4 节第 4 步）、每次发布合并（第 9.4 节“发布棘轮”）各自的 sha256。vitest 只校验仓内数据与这些摘要自洽，读不到台账。
- `gatePhase`：`facade`（RU-01 至 RU-10，被测对象是当前门面）或 `engine`（RU-11 起）。精度层、JSON 合法性、批准清单的“每条至少命中一个样本”与 visible 可见检查，在 `engine` 阶段才阻塞（第 9.3 节）。

**字面样本行**（基线分片与追加分片的 `op: "sample"` 行同形）：

```json
{"id":"catalog/L01a/raw","set":"catalog","class":"mask","input":"…","mask":[[s,e]],"maskTerminal":[[s,e]],"maskSecret":[[s,e]],"secrets":["…"]}
```

- `maskTerminal`、`maskSecret` 只在非空时写；它们是“该上下文超出 unknown 的增量”，由推导时 HEAD 的 T3 来源表直接得出（第 9.2 节第 2 步），不是任何差集运算的结果。
- `secrets`：推导脚本按合成值约定提取的秘密串（含 `SYNTH` 的最长凭据字符串；PEM 为各正文行），供必遮项与黑盒校验使用。

**生成器样本行**只存 `[index, mask, maskTerminal?, maskSecret?]`，且只写至少一个字段非空的样本；输入由冻结的生成器重算，`inputsDigest` 不符时整片报错。上下文增量只对网格推导。

**追加行**只有两种：`{"op":"sample", …}`（新增样本，格式同上）；`{"op":"mask","id":"…","ctx":"unknown|terminal|secret-bearing","spans":[[s,e]]}`（为已有样本追加某一上下文的期望位置，发布合并只产这一种）。追加行不得删除或改写既有位置。

**样本来源**：

- catalog 的 151 + 24 条（原文与载体两种形态）；
- 差分凭据 141 条、差分源码 66 条（给样本稳定 id）；
- T1、T3 正反例；两组 `ATTACK_INPUTS` 与 `sourceShapedInputs`；测试中采集到的 3,632 条字面量。采集范围必须覆盖 RU-03 要删除的全部测试文件（第 9.11 节），推导记录逐文件写出采集条数；
- U1 附录 B 的 167 条；第三至八轮审计确认主张与复查用的攻击输入（导入前先做 SYNTHETIC 规范化，见下）；
- 必遮项专用样本（`base-literal-required.jsonl`，第 9.3 节表中 `PR-D*`、`Y-*` 的输入）；
- 生成器：网格 48,000、唯一字符 10,800、对抗 45,230、三明治 3,300、混合换行 3,000、链式 216、G 共 54,500；
- 评审与修订探针：`\'` 转义单引号载体；`?password=abSYNTH&cdSYNTH`；`.env` 上下文下的 `lib/x.rb:83920174`；`[3 lines omitted; password=SYNTH]`；`Token:\nabcdefgh1234`；`>X-Session-Id:` 无空格；`const password\n  = "SYNTHETICmultiline";`；`password\n= SYNTHETICvalue123`；`HTTP_AUTHORIZATION=Basic SYNTHETIC…`；`authorization = Basic SYNTHETIC…`；`Authorization: Basic\n  SYNTHETIC…`；`{"password": "SYNTHETICesc"}`；`{"stdout":"cfg = {\"password\": [1, 2"}`；`{"stdout":"{\"pass\": 1}\npassword: \"unterminated"}`；`{"stdout":"{\"password\": 12345678}"}`；YAML 缩进 PEM 与加密 PEM（`Proc-Type`、`DEK-Info`）；`password:\n  - x`；
- 第一轮核查探针（R3、R4、R5 对应的形态）：
  - 头名后缀：`X-Upstream-Authorization: Basic SYNTHETIC…`、`HTTP_PROXY_AUTHORIZATION=Bearer SYNTHETIC…`、`"proxy.authorization": "Basic SYNTHETIC…"`；
  - 跨行：`Authorization: Basic\nCookie: sid=SYNTHETICcookie1`；`## Authorization:\n\nRequests must include a header.`（多遮披露样本）；
  - YAML：`password: |-\n  SYNTHETICblock1`、`password: >+\n  SYNTHETICblock2`、`password: |2\n  SYNTHETICblock3`；`password:\n  token:\nabcdefgh1234SYNTH` 及行号栏变体 `10: password:\n11:   token:\n12: abcdefgh1234SYNTH`；`password:\n  token:\n  hunter2SYNTHkey: x`；
  - 类型标注赋值：`let token: { a: string; b: number } = SYNTH;`、`let token: Record<string, string> = SYNTH;`；
  - 嵌套 JSON 载体三例（第 9.6 节 JSON 合法性，原文见第一轮核查记录）；
  - 幂等形态：R3 (a)–(e) 各至少一例（第 9.6 节）；
  - DB-04、DB-05 被 `rel.ze1` 抵消的样本：`'password' => 'SYNTHs'`、`password := "SYNTHs"`；
- backlog 写法的现状记录。

**SYNTHETIC 规范化**（HIS-09）：导入审计攻击输入时，凡是被判定器命中、但不含 `SYNTH` 的 token（例如 8c 证据中的 `ghp_` 随机串），按同前缀、同长度、同字符类改写为含 `SYNTHETIC` 的合成值，再推导。字符类放不下 `SYNTH` 的格式登记到 `syntheticExceptions`。推导期自检 (g)（第 9.2 节）保证改写不改变审计结论。

**合成值守护的判定口径与范围**：

- **范围**：只管夹具数据，即 `test/fixtures/` 下 `redaction-history/`、`redaction-rules/`、`redaction-pem/` 中的 `.json`、`.jsonl` 与 `redaction-catalog/catalog.json`。测试源码由投影守卫管（第 9.10 节），不重复。
- **判定器 A**：与投影守卫同一函数、同一参数（R8：默认与现行 `src/agent/evidence/witnessGate.ts` 的 `WITNESS_GATE_RULES` 逐条相同，含 `confirm`）。每个命中必须含 `SYNTH`；JWT 命中按三段 base64url 解码后任一段或签名段含 `SYNTH` 也算合成。
- **判定器 B**（只用于本守护，不进闸门，不进遮蔽规则）：AWS 访问键 `(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z2-7]{16}(?![A-Za-z0-9])`；带左边界的 OpenAI 形态 `(?<![A-Za-z0-9_-])sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])` 且正文含数字。它们补上闸门子集没有、但审计输入里出现过的前缀；遮蔽参数里无左边界的 `sk-` 不用作判据。
- **豁免**：`syntheticExceptions` 每项写 `{sample, reason, source}`，`reason` 只有两种：`charset`（字符类放不下 `SYNTH`，写明格式）；`misfire-probe`（`class = keep` 的误伤探针被判定器命中，只能用于 keep 样本）。2026-10-26 用现行闸门扫描 catalog 的实测：`M01f`、`M01g`（PEM 头行加散文，keep）被判定器 A 确认命中，登记为 `misfire-probe`；`V3-5`、`V3-6` 只被无左边界的 `sk-` 命中，在上述口径下不命中，不需登记。

**规模**（U6 实测，不含上下文增量）：169,573 个样本；字面片约 0.70 MB（gzip 0.09 MB），生成器片约 5.49 MB（gzip 1.45 MB）。上下文增量只写非空字段，体积在推导时实测并写入台账。

### 9.2 推导（RU-01，一次性，在仓库外）

1. 在 `tmp/redaction-derive/` 下 `git archive <推导提交>` 解包（tmp 已被 git 忽略），软链 `node_modules` 与 `AlembicCore`；用 `git show <rev>:src/agent/utils/Redaction.ts` 取 4 个历史 blob 并核对 blob id（RU01-H1，只在台账自检，不进 vitest）。
2. **台账归属全量**（只写台账）：对每个样本、每个上下文 c ∈ {unknown, terminal, secret-bearing}：
   - V(s) = ⋃ 各历史版本精确遮蔽位置（夹具 `trackedReplay.exactHidden`）减去逐版本豁免；
   - H_c(s) = HEAD 在 c 下的遮蔽位置（`applyRedactionFloorWithProvenance`、`redactDeveloperTextInContextWithProvenance` 的来源表）减去豁免；
   - **先算单趟并集**（R1 与第一轮核查的分列顺序）：U_c(s) = V(s) ∪ HEAD `detectT1Spans` 在原文上的区间 ∪（c ≠ unknown 时）T3 扫描器在原文上的区间；
   - FC_c(s) = H_c 中来源为整篇骨架（`failClosed` 非空，或每个非空行都是 `[redacted-unaligned]`）或行级 unaligned、untrusted 遮蔽的位置；
   - 分类：H_c ∩ U_c 一律记“单趟”；H_c ∖ U_c 中属于 FC_c 的记 `fc`，其余记 `cascade`。整篇骨架样本的 H ∩ U 同样进单趟，骨架与行级失败即关统一落在 `fc` 一类，不再有单独的骨架分片；
   - 另存：逐版本输出（gzip JSONL）、版本归属位、每个 `fc`、`cascade` 位置的形态族与字符类（语法字符、空白、其他）。
3. **仓内投影**（投影脚本存台账，摘要写 manifest `projectionScriptSha256`）：
   - 排除集 K_c(s)：`fc` 中属于已知形态（U5 FP-08、8c 记录、QD-08 的整篇骨架）的位置，**仅当 Gate-0 采纳 QD-05** 时排除；QD-05 未采纳，或 `fc` 形态不在已知清单里，一律不排除。
   - 级联位置默认并入期望（R1-c）：`cascade` 不排除。DA-02 获批后，由 Gate-1 的批准清单以 visible 区间释放其中的语法字符位置（第 9.4 节），不在推导时剔除。
   - B_c(s) = V(s) ∪ (H_c(s) ∖ K_c(s))；`mask` = B_unknown；`maskTerminal` = B_terminal ∖ mask；`maskSecret` = B_secret-bearing ∖ mask。
   - 自检 (h)：`maskTerminal`、`maskSecret` 的每个位置要么带 T3 来源，要么是 c 下的级联；两类计数与“unknown 遮、c 不遮”的位置数（catalog 上实测为 0）写进推导记录。
4. **推导期自检**，任一项失败即停：
   - (a) 冻结副本与 blob 原版在全部样本上输出逐字节相同；
   - (b) 运行时分段重放与夹具逐字符重放给出相同位置；
   - (c) 当前门面在三个上下文下对 E(s, c, ∅) 零违例（即 RU02-H2 的仓外预演）；
   - (d) G 的 mask 全部落在 G 声明的凭据区间内；
   - (e) 跑两遍，分片 sha256 相同（RU01-H4）；
   - (f) 分列统计（`fc`、`cascade` 位置数，按样本族与字符类）写进推导记录，并与 U5 FP-08、8c 记录的已知形态对照。**未知形态不经总控单独放行**：它们按第 3 步留在期望里，并逐样本列入 Gate-1 的差异报告，由用户确认；
   - (g) SYNTHETIC 规范化前后输入等长，逐位置比较“是否在期望内”与“HEAD 是否泄漏”，两者都必须一致；不一致的样本不改写，登记进 `syntheticExceptions`（`reason: charset` 之外另记 `source` 说明），使审计主张不在改写后悄悄失效；
   - (h) 见第 3 步。
5. 推导脚本、投影脚本、运行记录、自检输出存入 `<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/derivation/`，不入仓库。推导提交在 git 历史里，任何时候都能 `git archive <推导提交>` 完整复现。调研报告 practice.md 附录 A（D 组来源，第 9.3 节）目前只是本地暂存件，RU-01 一并复制到该目录。
6. **误伤棘轮的“旧→新”方向**：v3 在三仓语料上的逐行输出指纹在推导时一并算出，存入台账目录，供 RU-10 的棘轮报告使用（第 9.12 节）。

### 9.3 断言方式（`test/redaction-history-gate.test.ts`；辅助模块 `test/helpers/redactionHistory.ts`，纯数据驱动，不含任何旧代码）

每个样本在 (unknown, ∅)、(terminal, ∅)、(secret-bearing, ∅) 三种组合下运行；样本若在批准清单中有带声明条件的 visible 区间，另在 (c, d) 下运行。

1. **底线（主判据）**：用来源表求被测对象的可见位置。凡是 p ∈ E(s, c, d) 且 p 可见，都记为违例，报告样本 id、位置、上下文、声明条件与片段签名（签名只用于聚类，凭据部分按字符类归一），按类别聚合。不再报告版本位；版本归属由仓外联表工具补上（第 9.4 节）。
2. **黑盒交叉校验**（不信任被测对象自报的来源表）：E 的每段连续区间里，取长度 ≥4 且在输入其他位置不出现的子串，它们不得出现在输出里；排除任何是 7 个标记字面量子串的候选。唯一字符网格中被 E 覆盖的字符逐字符判定。
3. **批准清单与默认放行**（RU-04 起运行，`gatePhase = engine` 起全部阻塞）：
   - `releases.ts` 的谓词键集合 ⊆ 批准清单中出现的 `predicate` ∪ {`rel.auth-scheme`}；
   - `rel.auth-scheme` 的默认词表 `{Basic, Bearer}` 在全部样本、三个上下文上释放的 E 位置为零（它不需要条目；扩展词表属 DA-01，要条目）；
   - 规则的 `pendingDifference` 中每个编号都在清单的 `pendingIds` 中、不在 `entries` 中；`entries` 中 `kind = not-produced` 的编号不再出现在任何规则的 `pendingDifference` 里；
   - 每条 visible 区间与该样本在对应上下文下的 E（扣除前）相交，否则这条剔除是空操作，判失败；
   - 每个条目至少有一条 visible 区间或一个 `assertVerbatim` 样本（`gatePhase = engine` 起）。
4. **精度层**（只对新引擎；RU-04 至 RU-10 作为覆盖率报告运行，不阻塞；`gatePhase = engine` 起阻塞；对当前门面不运行）：
   - **必遮项**：`requiredMask` 列出的全部条目，在列出的上下文下，`secrets` 中任何长度 ≥4 的片段都不出现在输出里。条目见下表；
   - **误伤回归**：批准清单 visible 区间在其适用的 (c, d) 下必须可见。某次收紧把已批准放行的位置重新遮住，就在这里失败；
   - 获批且列入 `assertVerbatim` 的 keep 样本，输出与输入逐字相同；
   - G 样本中，新引擎遮住的非结构位置必须落在 G 区间内，否则报“越界多遮”，只报告不阻塞（归因要求见第 9.12 节）。
5. **门禁自检**（RU-02 的 RED，写成门禁测试内的用例，用内存中构造的数据，不改真实分片）：故意少遮的适配器必须在底线层与黑盒层各自报出违例；改写任一基线分片的一个字节，sha256 常量比对必须失败；加入一条不属于任何清单条目的 visible 区间必须失败；用一个故意遮住 visible 区间的适配器，误伤回归检查必须报出；m 恰好覆盖 `[redacted]` 字样的构造样本不误报。
6. **结构**：
   - 对当前门面（RU-02 起）：幂等、裸换行序列守恒、新标记属于词表、报告不含正文；
   - **JSON 合法性只对新引擎**，逐层断言（第 9.6 节）。v2、v3 与当前门面对 `{"a":"password=","b":"x"}`、`{"a":"password='abc","b":"x"}` 输出非法 JSON（2026-10-26 实测，H 与 Ht 相同），所以 RU-02 不对当前门面断言。新引擎上 RU-04 起作为报告运行，`gatePhase = engine` 起阻塞；DB-17 未获批时的排除名单由第 9.6 节的文法判据独立生成。

**必遮项**（R10，【总控裁定】）：已批准设计阶段 4 测试要求 8 写作“25 个共有缺口”，但括号内只列了 24 个 id；catalog 在四个冻结副本上实测四版都漏的条目也正好是这 24 个，另有 newFindings 中的 3 条。本版按实测改为 24，并把要求 8 中的“格式层 D 组”逐条展开。“D 组”的出处是调研报告 practice.md 附录 A 的 D 组（已批准设计第 3.2 节“格式层四版都漏”与附录 A 引用其结论，结构化检测器设计 G2 写作“前缀 token（practice.md 的 D 组）”）。

`manifest.requiredMask`：

```json
{
  "ids": ["L07e","L07f","L07g","L07h","L07i","L09a","L09b","L10a","L11a","L12a","L12b","L12c","L12d","L12f",
          "V2-1","V2-2","V2-3","V4-3","V4-4","V4-5","V6-1","V6-2","V6-3","V6-4",
          "N-L15a","N-L15b","N-RENDER1",
          "PR-D1","PR-D2","PR-D3","PR-D4","PR-D6",
          "Y-BLOCK","Y-NEST","Y-SEQ"],
  "selectors": [
    {"id": "DIFF-PEM", "set": "diff-cred", "inputContains": "-----BEGIN",
     "criterion": "v0–v3 四版在该样本上都有 secrets 片段原样存活", "resolvedIds": []}
  ],
  "contexts": {"V6-3": ["terminal", "secret-bearing"]}
}
```

- catalog 条目对原文与载体两种形态都断言；`resolvedIds` 由推导按判据写入确切 id（不是占位），守护测试断言它非空且每个 id 存在。2026-10-26 在差分凭据的 19 条 PEM 块形态上实测，四版都漏的是 8 条（`# ` 截断与完整、` * ` 截断、`> ` 截断、`N|` 截断与完整、`N:`、diff `-`），已批准设计所说的 12 条以推导结果为准，差数写进推导记录。
- `PR-D5`（`echo sk-ant-api03-SYNTHETIC…`）四版都遮，不是缺口，作为普通样本入库。
- `Y-SEQ` 是本设计在要求 8 之外追加的必遮项（只增遮蔽）。
- `PR-D2` 的合成值必须用 base32 字符：`AKIASYNTHETIC2345672`。调研报告原样例 `AKIASYNTHETIC0000000` 含 `0`，不满足 `fmt.aws-access-key-id` 的 `[A-Z2-7]{16}`，保留为该规则的反例。

**必遮项到规则的对应**：

| 条目 | 形态（合成） | 规则 | 锚点 |
|---|---|---|---|
| L07e、L07f、L07g、L07h | `1\|`、`key.pem:1:`、` * `、`41\|// ` 前缀的 PEM | `pem.body`、`pem.marker-tail` | RU07-P1 |
| L07i | 中间有 `[120 lines omitted]` 的 PEM | `pem.elided-line` | RU07-P1 |
| L09a、L09b | 源码拼接、JSON 数组逐项 | 逻辑行分隔、`pem.gap-rescan` | RU07-P1 |
| V4-3、V4-4、V4-5 | `&#13;` 载体、`\/` 在 base64 内的 JSON 载体、properties 续行 | 逻辑行分隔、视图解码 | RU07-P1 |
| N-L15a、N-L15b | 截断 PEM 后紧接 `password: SYNTHETICleak`、`api_key: SYNTHETICleak` | `pem.body`、`pem.stop-line`（不吞下一行键名）、`kv.assignment` | RU07-P1、RU06-K1 |
| N-RENDER1 | 同一 JSON 载体内 `JWT_SECRET=` 的值是 PEM，另有 `DB_PASSWORD=!SYNTHETICpw` | 视图解码加 `pem.body`；`kv.assignment` 运算符开头值 | RU07-P1、RU06-K1 |
| DIFF-PEM | 差分凭据中带注释符、引用符、行号列、diff 前缀的 PEM | `pem.body`、`pem.marker-tail` | RU07-P1 |
| L10a | 反引号容器 | 容器反引号读法 | RU06-K9 |
| L11a | `SECRET_KEY: SyntheticWelcome` | 复合键 | RU06-K1 |
| L12a | `:=` | 分隔符 | RU06-K1 |
| L12b | 引号键 `=>` | 分隔符 | RU06-K9 |
| L12c | `==` 加引号值 | 运算符前导值 | RU06-K9 |
| L12d | `${DB_PASS}SYNTHETICtail` | 裸值 E 配平吸收 | RU06-K1 |
| L12f | `postgres://u:${pw??…}@db` | `hdr.url-userinfo` 配平 | RU05-F2 |
| V2-1、V2-2、V2-3 | 复合键、句中值、flow 映射 | 复合键、裸值 E | RU06-K1 |
| V6-1、V6-4 | `--password v`、`curl -u` | 命令行 | RU06-K1 |
| V6-2 | ODBC `Pwd=` | `pwd` 连接串语境 | RU06-K1 |
| V6-3 | netrc | `src.netrc`（terminal、secret-bearing；QD-06） | RU08-S3 |
| PR-D1 | `git clone x # ghp_SYNTHETIC0123456789abcdefABCDEF012345`（注释里无关键字） | `fmt.github-token` | RU05-F2 |
| PR-D2 | `aws configure set aws_access_key_id AKIASYNTHETIC2345672` | `fmt.aws-access-key-id`（D10“AKIA 遮”） | RU05-F2 |
| PR-D3 | `curl -d <三段 JWT，载荷含 SYNTHETIC> https://h/x` | `fmt.jwt` | RU05-F2 |
| PR-D4 | `echo xoxb-${slackId}-${slackId}-SYNTHETICabcdefghijkl`（`slackId` 为 12 个 `0`） | `fmt.slack-token` | RU05-F2 |
| PR-D6 | `echo sk_live_SYNTHETIC0123456789abcd` | `fmt.stripe-secret-key` | RU05-F2 |
| Y-BLOCK | `password: \|\n  SYNTHETICblock1\n  SYNTHETICblock2\nnext: 1` | `kv.dangling` 块标量（指示符本身按 DB-06 处理） | RU06-K7 |
| Y-NEST | `password:\n  prod: SYNTHETICnest\n  dev: SYNTHETICnest2` | `kv.dangling` 嵌套映射 | RU06-K7 |
| Y-SEQ | `password:\n  - SYNTHETICitem` | `kv.dangling` 序列项 | RU06-K7 |

2026-10-26 实测（四个冻结副本、当前门面 H、Ht、Hs）：PR-D1、PR-D3、PR-D4、PR-D6 四版都漏，H 已遮；PR-D2 在七种运行下全漏；Y-BLOCK、Y-NEST、Y-SEQ 在 v0–v3、H、Ht 都漏，只有 Hs 遮住。

### 9.4 批准清单、Gate-1 流程与发布棘轮

**在仓最小批准清单 `approved-differences.json`**（R1，【总控裁定】）：

```json
{
  "schema": "alembic.redaction-approvals/1",
  "pendingIds": ["DB-04", "DB-05", "DB-17", "DB-18a"],
  "entries": [
    { "id": "DF-01", "kind": "release", "predicate": "rel.ze1", "decisionRef": "D9",
      "visible": [ {"sample": "…", "ctx": ["unknown", "terminal", "secret-bearing"], "decl": null, "spans": [[0, 0]]} ] },
    { "id": "DF-03", "kind": "release", "predicate": "rel.code-search-gutter", "decisionRef": "D8",
      "visible": [ {"sample": "…", "ctx": ["unknown"], "decl": {"codeSearchGutter": true}, "spans": [[0, 4]]} ] },
    { "id": "DB-06a", "kind": "not-produced", "predicate": null, "decisionRef": "G1-07", "visible": [] },
    { "id": "DA-02", "kind": "segregated", "predicate": null, "decisionRef": "G1-03", "visible": [] },
    { "id": "M04c", "kind": "sample", "predicate": null, "decisionRef": "G1-12", "visible": [],
      "assertVerbatim": ["catalog/M04c/raw", "catalog/M04c/carrier"] }
  ]
}
```

- 字段只有：差异编号、类型（`release`、`not-produced`、`parameter`、`segregated`、`sample`）、谓词 id、样本级 visible 区间（适用上下文、声明条件、区间）、`assertVerbatim`、`decisions.md` 条目编号。不放 versionBits、闭包锁、签名摘要、用户原话；原话只在台账 `decisions.md`。
- `pendingIds`：第 8 节中尚未获批、且有 `pendingDifference` 补充规则的差异子项编号。获批时编号从 `pendingIds` 移到 `entries`，同一提交删除对应补充规则或其产出分支（部分获批只删对应分支）；被否决时补充规则转为常规规则（去掉 `pendingDifference` 标注，fixture 写明决定编号），编号移出 `pendingIds`。
- DF 条目在 RU-04 写入骨架（`visible` 为空），依据是已有用户决定 D8、D9；DF-04 的“可扣硬区间”属【总控裁定】并交第 13 节，未确认前不写入 DF-04 条目，`rel.source-ref` 不进 `releases.ts`。
- 与签名闭包锁的关系：签名锁按字符类归一，一个签名会覆盖其他样本里的同形位置；visible 区间按样本位置剔除，变宽的放行只要释放了未列入清单的位置就会违例，更严。原闭包锁承担的“放行没有用户批准就不能变宽”由三件事承接：期望底线、批准清单的谓词键检查、跨提交单调把关（下文）。

**R2：未批准即维持遮蔽真实生效**。`pendingDifference` 补充规则产出硬区间，任何非 D8 放行都不能扣除。实测动机：`'password' => 'S'` 中补充产出的 `>` 两侧是 `=` 与空格，`password := "S"` 中补充产出的 `=` 两侧是 `:` 与空格，若补充规则产软区间，`rel.ze1` 会把 DB-04、DB-05 的默认恢复抵消。对应性质测试与变异体见第 9.6、9.8 节。

**样本集只增与跨提交单调**（INV-01′）：

- vitest 能做的（不调用 git）：基线分片 sha256 等于测试源码常量；manifest 中追加分片、批准清单的摘要与文件一致；样本 id 唯一；区间合法、有序、在输入长度内。
- vitest 做不到的交给提交把关脚本 `scripts/redaction-expectations-monotonic.mjs`（用 git，比较 `HEAD^` 与 `HEAD`；CI 中 checkout 设 `fetch-depth: 2`，或与 `github.event.before` 比较）：基线分片字节不变；每个追加分片的旧内容是新内容的字节前缀；批准清单新增或扩大的 visible 区间必须属于本提交新增的条目或新增的 `decisionRef`；删除 visible 区间（多遮方向）不受限。工作流的提交把关者在工作区内另核对 `decisionRef` 确实存在于台账 `decisions.md`（CI 读不到台账，只做 git 部分）。
- 生成器若必须改输出（只允许追加函数，已有函数的输出由 `inputsDigest` 锁定）：按“台账重推导 → 剔除重放 → 合并重放”整链执行，基线分片随之重写，必须有用户决定并在同一提交更新测试常量；仓内不保留旧生成器。

**差异报告与 Gate-1 流程**：

1. RU-10（新引擎尚未接线）在临时目录对全部样本运行门禁两遍：
   - (i) 全表引擎：收集违例，只允许落在第 8 节已列类别；
   - (ii) **去掉 `pendingDifference` 规则的变体**：`createRedactionEngine({ rules: RULE_TABLE.filter((r) => !r.pendingDifference), releases })`。两遍之差按差异编号列出“若批准将释放的位置”。“引擎不产出”类（DB-04/05/06/08/17/18）在 (i) 中没有违例，只能在 (ii) 中看到，所以 Gate-1 以 (ii) 为准。
2. 报告工具 `test/helpers/redactionHistoryReport.ts` 按样本族、规则或谓词、违例位置的语法角色（分隔符、键名、行号栏、方案词、末尾标点、定界反斜杠、级联、失败即关等）聚类；每类给出计数、至多 5 个代表例（合成值）、对应的 DF/DA/DB/DC 编号、泄漏面、必须仍遮的对抗例与建议。级联与失败即关两类按“语法字符、空白、其他”分别计数（第一轮核查实测：AlembicAgent src 在 secret-bearing 下的级联位置约 75% 不是语法字符）。仓内工具不按版本聚类。
3. 仓外联表工具 `tmp/redaction-diff-report/join-attribution.mjs` 把违例（样本 id、位置、上下文）与台账归属全量（版本位、`fc`/`cascade` 分类）关联，补上“按版本归纳”的列，供 RU-04 至 RU-10 的实施者判断该向哪一版规则对齐，也供第 8.3 节核对。
4. 总控把报告整理成 `<workspace>/wakeflow-ledger/…/redaction-unified-2026-10-23/differences-<date>.md`，交用户逐条确认（同一条目可涵盖同一机制的多个样本，不允许整档一键批准）。以下内容逐样本列出：推导自检 (f) 中的未知形态；DA-02 范围之外的级联位置；DA-02、DA-04 本身（分列位置的确认，R6，不属于“默认恢复”通道）。`decisions.md` 只记用户原话、差异编号与剔除清单摘要；逐位置清单放在 `derivation/`。
5. 剔除脚本（`tmp/redaction-exclusions/`，存台账）读取台账归属与 Gate-1 决定，为每个获批编号生成 visible 区间：位置 = 变体 (ii) 下可见 ∩ E ∩ 归属于该机制的位置，按（上下文 × 声明）分列。某个获批编号剔除不到任何位置时脚本失败即停。脚本与输入摘要写入 manifest `ledger.exclusionRuns`。
6. RU-11 写入批准清单，删除获批编号的补充规则；DA-02 或 DA-04 未获批时，相应位置仍在期望里，新引擎遮不到就违例，RU-11 停在 Gate-1，逐样本交用户另行指定。没批准的其余类：修规则恢复遮蔽，或保留补充规则，回到第 1 步。
7. 门禁通过（`gatePhase` 改为 `engine`）才进入切换提交。

**发布棘轮**（R1）：

- “发布”专指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的那个提交（第一次是 RU-15），不是每个规则提交。
- 合并脚本（`tmp/redaction-release-merge/`，直接调用新引擎，不涉及旧代码）在全部样本、三个上下文上求新引擎遮住而 E 中没有的非结构位置，排除批准清单的 visible 区间、整篇骨架输出与输入超限输出，按上下文以 `op: "mask"` 行追加到追加分片。合并只追加，不改基线。
- 台账 `derivation/release-<日期>/` 保存本次新增的位置清单与三仓逐行指纹（供第 9.12 节“上一版→new”方向）；合并记录摘要写 manifest `ledger.mergeRuns`。
- 不设“最新发布必须等于当前引擎输出”的断言：那会让每次规则改动都要合并一次，误伤随之被冻结进底线。

### 9.5 规则正反例与对抗集

- 每条规则至少一个正例、一个反例；涉及来源的规则带上下文。
- U1 列出的四版共有缺口与第 9.3 节必遮项逐条写成正例。
- **PAIR 对抗集**：8 对同形写法里泄漏的一侧必须遮住；即使用户批准某个 DC 条目，这一侧也必须继续遮住。
- **评审与修订实测补充**：第 9.1 节“评审与修订探针”“第一轮核查探针”全部作为规则正例或反例；`PWD=/home/x`（未知来源不遮，反例）；`if (token == "x")` 中的 `"x"`（不遮，反例）；`aws_access_key_id AKIASYNTHETIC0000000`（字符类不符，`fmt.aws-access-key-id` 反例）。
- **`pem.block-cover`**（R1）：fixture 用它自己的文法写正反例（起止条件、覆盖范围），正例取自推导样本中状态机不遮、`mask` 内的位置；v3 R13 只作 `provenance` 备注。
- **原 oracle 测试数据化**（R1）：仓内不留任何“新旧判定”类测试。
  - 键规则单源：`test/fixtures/redaction-rules/metadata-keys.json` 写显式“键名 → 是否整值替换”的数据表，至少含 `secretValue`、`apiKeyValue`、`passwordPlain`、`tokenString`、`client_secret_value`、`authorizationHeader`、`credentials`、`passwd`、`passphrase`、`PASSWD`（都替换），`maxTokens`、`tokenBudget` 的字符串值与数字值（都替换），`inputTokens` 等 6 个计数键的数字值（放出），`inputTokens` 的字符串值（替换）。与旧正则在 1,000 个随机键名与现行用例上的逐例比对改为 `tmp/` 一次性脚本，结果记台账。
  - `splitNameTokens`：与原正则的逐例等价（2,013 例加 10,000 例）改为一次性脚本，结果记台账；仓内只留代表例数据表与三档线性锚点。
  - F5（新格式族 ⊇ 旧 `detectT1Spans`）、S6（新 T3 ⊇ HEAD）：一次性脚本，结果记台账；仓内只留规则正反例。它们不进仓库，所以 RU-11 不需要为它们删文件。
  - 测试端独立重写的放行谓词（`test/helpers/redactionReleasePredicates.ts`）保留：它是对当前规格的第二份实现，不是旧版本。
- `validateRuleTable` 执行第 3.7 节的全部检查。

### 9.6 性质测试（`test/redaction-properties.test.ts`）

| 性质 | 语料 |
|---|---|
| 幂等、裸换行、确定性 | 全部字面样本加抽样生成样本，× 6 种来源；随机拼接；审查列出的三个幂等反例；`pemGrammar` 全量与暂停补丁的多轮收敛样本；下面“幂等形态族”全部 |
| 幂等形态族（R3，逐族断言 f(f(x)) = f(x)） | (a) PEM 族硬段混有正文行、停止行、块覆盖吞入的非正文行、无长段头行，以及块覆盖段内非 JSON 区域的字面 `\n`；(b) 1–4 层载体中被吞的转义换行与 wrapped 引号；(c) `NN: ` 行号栏（含冒号后空格）与 `NN:` 紧接标记核；(d) `rel.auth-scheme` 后接完整标记核、带引号的标记核、多个空白；(e) 裸值含“奇数个反斜杠加任一字符”单元，转义引号值的闭定界被别的段吞掉 |
| 渲染公式 | 第 d 层（d ≥ 1）被吞的转义换行重出为 2^(d−1) 个反斜杠加 `n` 或 `r`；wrapped 引号按键所在视图深度 d 写 (2^d − 1) 个反斜杠加引号；在 d = 1..8 上逐层断言，并与 `render.ts` 的层级口径同一函数求值 |
| INV-02 消融 | 逐条去掉规则，在目录、差分、G 子集上断言遮蔽 ⊆ 全表遮蔽 |
| INV-03 | 相同声明下，任意来源 ⊇ 未知来源；source、config、no-file 与未知来源逐字相同 |
| 放行反单调 | 随机加入额外区间，放行集合不增 |
| 非 D8 放行只扣软区间 | 随机把软区间改为硬区间，非 D8 谓词放行的位置不增 |
| 补充规则不可扣（R2） | `pendingDifference` 规则产出的区间在全部非 D8 放行下一个位置都不减；含 `'password' => 'SYNTHs'`、`password := "SYNTHs"` |
| D8 放行只扣声明字节 | 随机改动声明集合，放行位置 ⊆ 声明字节；`rel.source-ref` 只作用于 sourceRefs 类字段中整体等于已声明引用的字符串叶子 |
| INV-14 放行引理 | `rel.auth-scheme` 生效时，可见字节恰为方案词加其后直到凭据起点的空白；凭据记号被硬区间覆盖或本身是完整标记核（含带引号的标记核）；凭据条件与 `hdr.authorization` 的 credentialRun 同源，含 `$NAME`、`${…}` 配平吸收；`rel.ze1` 生效的段两侧未遮 |
| JSON 合法性（R4，逐层） | 输入的第 k 层视图（k = 0..8；含行内从第一个 `{` 或 `[` 起配平、能通过线性校验的 JSON 子串）合法，则输出的同一层也合法。语料：`wrapped` 形态、键引号层级、单引号不加反斜杠、来源层、字面量边界截断、悬空键读法、配平吸收与 window-extend、来源层引号续行；第一轮核查的三个嵌套例（`{"o":"{\"a\":\"x password=\\\"SYNTHunterm\",\"b\":1}"}` 等）逐层断言。DB-17 未获批时的排除名单由测试端按文法判据独立生成：`kv` 未闭合引号值、`kv` 从字面量闭引号起算的闭合引号值、`hdr.url-userinfo` 未配平组的行尾回退、`hdr.authorization` 的 `${…}` 越界；另断言引擎报告的补充读法命中 ⊆ 判据成立的位置 |
| wrapped 层级唯一 | 原文视图与子视图对同一键产出的 wrapped 区间，渲染层级相同 |
| 快路径等价 | 关闭快路径与正式结果逐例相同；对每个含 `"`、`\` 的触发词构造“只在子视图出现”的输入，断言伴随触发词使快路径失效 |
| 解码策略等价 | 解码全部字面量与只解码含 `\` 的字面量，逐例相同 |
| 缓存透明（R7） | 缓存只存 D8 放行之前的结果；同一文本在不同声明下命中同一缓存项，输出与不经缓存、在该声明下直接计算的结果逐字相同 |
| INV-F 故障注入 | 注入一条会抛异常的测试规则、一个构造出的非幂等测试规则、一个错误渲染的测试钩子、一次模拟的分配失败，断言骨架与报告，且不抛 |
| INV-12 | 报告 JSON 序列化中不出现长度 ≥4 的输入片段 |

- **“生产不做确认轮”的前提**（R3 (f)）：只有当上表“幂等形态族”全部通过、且第 4.6 节引理逐条覆盖 (a)–(e) 时才成立。在此之前 `DeveloperRedactor` 的约 1/64 确定性抽样确认照常保留（RU12-C 锚点）；之后也保留，作为生产观测。
- **RED 形态**：RU-04 的 JSON 合法性 RED 用当前门面确实输出非法 JSON 的输入，例如 `{"a":"password=","b":"x"}`（不依赖 DB-17）；`{"stdout":"cfg = {\"password\": [1, 2"}` 在当前门面上输出合法 JSON，只作新引擎的回归锚点（RU04-E11），不作 RED。

### 9.7 生成器、模糊与泵

- **冻结**：`fuzzCorpus.ts`、`credentialGrammar.ts`、`catalog.json` 已有函数的**输出**由 `inputsDigest` 锁定，只允许追加函数。源码可以为满足投影守卫改写字面量写法（例如把 `-----BEGIN` 拆成拼接），只要输出不变。冻结点记在台账推导记录，manifest 只存其摘要（`generators.frozenRef`）。`HEAD_ONLY_SHAPES`、`LEGACY_ONLY_SHAPES` 改名为中性名称，内容不动。
- **G 新增维度**（取自真实格式，不取自实现）：本仓截断说明（换行分隔）；文末截断；`X-`、`HTTP_` 前缀头名与任意以 `authorization` 结尾的键；`authorization =` 与跨行凭据（方案词与头名同行、凭据在下一行；下一行首记号是 token68 且其后不是冒号）；Set-Cookie 逗号折叠（按 cookie 判定第一对值）；Digest 引号未闭合；`%26sig=`；JWT 两段加说明；kubectl flow 与 last-applied；PEM 6 子句（`pemGrammar.ts`，约 10,000 例）与单引号字面 `\n` 载体、加密 PEM 头行；YAML 块（含 `|-`、`>+`、`|2` 指示符）、嵌套、内层块标量、序列、悬空键加行号栏、内层悬空子键走分支 2；键与分隔符间跨行（含行号栏）；键字面量 `\u` 转义；命令行形态；转义引号载体（Python repr、shell `$'..'`、多层）；连接串 `Pwd=`；反引号容器（限同一行）；运算符前导值；类型标注赋值（花括号类型与尖括号泛型）。新维度的样本不进基线分片，由规则正例与 G 的泄漏判据保护。
- **模糊测试（恢复已批准设计阶段 4 测试要求 4）**：
  - **CI 固定种子**：`test/redaction-fuzz.test.ts`，种子 `20261019`，约 5 万例，从第 6.4 节 I 族危险原子与 G 维度随机拼出输入；断言 G 秘密的任何 ≥4 字符片段不出现、幂等、裸换行守恒、逐层 JSON 合法性、单例步数 ≤ K(D_eff)·n + C。单文件耗时在 RU-09 实测，超过 60 秒按原子族拆文件。
  - **夜间轮换种子**：同一测试文件在 `REDACTION_FUZZ_SEED=rotate`、`REDACTION_FUZZ_CASES=500000` 下运行，种子取当天日期派生值并打印。由仓库 CI 新增的定时工作流 `.github/workflows/redaction-nightly-fuzz.yml` 触发；本地可手工运行。
  - **自动最小化**：失败时按原子序列做 ddmin，再逐字符收缩，输出最小化输入、失败的性质与种子，写入构件 `tmp/redaction-fuzz-failures/<seed>.json`，测试失败。
  - **并入固定语料**：最小化结果由下一个提交（main 上直接提交，审阅后）追加到 `test/fixtures/redaction-rules/fuzz-regressions.json`（输入、失败的性质、G 秘密区间），CI 固定种子每次都重放这份语料。夜间任务不直接写仓库。
- **泵式模糊**：第 6.4 节 I 族，固定种子、限定时间，失败时输出最小化形态。
- **固定种子**：沿用 `20261019` 等；新维度用新种子，写入台账推导记录。
- **已批准设计阶段 4 测试要求 6、7 的替代**【待确认】（总控解读，改变了已批准设计的测试要求，随 QD-01、QD-07 交用户确认）：
  - 要求 6“追踪重放等价：全部语料与矩阵失配为 0”：追踪重放在 RU-03（test 侧）与 RU-11（src 侧）删除，仓内不再有需要等价的重放实现。它在新设计中的职责是求历史版本的精确遮蔽位置，一次性移到推导期自检 (a)、(b)，结果入台账。
  - 要求 7“阶段 1 的全部门禁继续通过”：阶段 1 门禁由三部分组成。对四个基线零回退（`assertNoLegacyRegression`）由基线分片上的底线层替代（RU02-H2 对当前门面、RU11-W2 对新引擎），只覆盖样本，样本之外由规则正反例与 G 保证（INV-01 的口径，QD-01）；差分语料已全部进入样本；D13 性能预算由第 6.5 节替代（QD-07）。运行时不变量 S 的取消来自 2026-10-23 用户决定的总控解读（不在代码库做多版本），同属 QD-01。

### 9.8 变异测试

用 `createRedactionEngine({ rules: mutate(RULE_TABLE), releases: mutate(RELEASES) })` 构造放宽型变异体，每个都必须被至少一个样本或例子杀死：

- JWT、Authorization、Cookie 的左边界；`hdr.authorization` 头名重新加左边界（必须被 `X-Upstream-Authorization: Basic SYNTHETIC…` 杀死）；AWS 的字符集与长度；SAS 的前导字符；Google 的长度；
- 截断形态的最短可见长度、换行间隔容忍；Set-Cookie 只取第一对（按行）；
- PEM 正文、停止行、无 BEGIN 三个常数；非 JSON 字面转义换行逻辑行开关；块覆盖去掉；停止行标记改为 private-key（必须被幂等测试杀死）；块覆盖段内字面 `\n` 不作结构记号放回（必须被幂等测试杀死）；
- 键后缀表逐词删除；分隔符集合；`pwd` 语境限定去掉；键与分隔符间只允许水平空白（必须被 `password\n= v` 杀死）；去掉键字面量解码；`hdr.authorization` 只认 `:`；
- 宽读法改窄；删除引号值、未闭合、容器、转义引号读法；撇号两读改单读；去掉反引号读法；去掉运算符前导值；YAML 块指示符不优先于运算符前导值（必须被 `password: |-\n  SYNTHETICblock1` 杀死）；悬空键分支 1 忽略语句关键字（必须被对应 K 锚点样本杀死）；
- 载体深度减 1；字面量边界截断改为不截断（必须被逐层 JSON 合法性测试杀死）；截断只对闭合引号值生效、不对配平吸收与来源层读法生效；截断不按视图链逐层生效（必须被第一轮核查的三个嵌套例杀死）；
- 渲染公式：转义换行反斜杠数 2^(d−1) 改为 2^d 或 1，wrapped 引号 (2^d − 1) 改为 2^d − 2（必须被幂等与逐层 JSON 合法性杀死）；
- 放行：ZE-1 长度放宽到 4、邻接条件去掉；行号栏连续性去掉、位数放到无限；`NN: ` 可见字节不含冒号后空格（必须被幂等杀死）；URL 查询续段去掉 `name=` 要求；方案词去掉凭据条件；非 D8 放行改为可扣硬区间；D8 放行不要求逐字匹配；
- `pendingDifference` 规则改产软区间（必须被 DB-04、DB-05 样本 `'password' => 'SYNTHs'`、`password := "SYNTHs"` 杀死，R2）；
- 跳过判据从“值起点”改为“键位置”（必须被 V5-1 样本杀死）；YAML 外层读法不识别子键块指示符（必须被内层块标量样本杀死）；内层悬空子键一律跳过（必须被 `password:\n  token:\nabcdefgh1234SYNTH` 杀死）。

闸门参数不参与变异：按 R8，`rules/gate.ts` 的参数由一致性测试钉住，与现行 `witnessGate.ts` 的规则逐条判定相同（第 9.10 节）。U3 记录的 10 个存活变异体全部纳入。

### 9.9 性能与内存门禁

- 步数门禁 `test/redaction-engine-linearity.test.ts`，进并行全量测试。
- CPU 门禁 `test/redaction-engine-performance.test.ts`，隔离运行。
- 内存门禁 `test/redaction-engine-memory-performance.test.ts`，隔离运行（文件名以 `-performance` 结尾，快照脚本才会隔离）。
- 缓存门禁 `test/developer-redactor-cache.test.ts`（R7）：
  - C1 确定性计数：40 轮模拟中引擎累计处理的字符数 ≤ 去重后字符总量的 1.1 倍；**另一组模拟每轮登记一条新标注，引擎累计处理字符数同样 ≤ 1.1 倍**（缓存与声明无关，每次调用只做线性的 D8 后处理），且每轮输出与不经缓存的结果逐字相同；
  - 等长 32,000 字符的 800 条建表线性；按字符总量淘汰；
  - 声明集合变化不使缓存失效，D8 后处理的步数随该次文本长度线性。
- 形态清单见第 6.4 节。

**旧性能测试的迁移表**（与第 6.4 节对齐；“§6.4 补入”指该形态需由第 6.4 节新增）：

| 旧文件与形态 | 新的去向 |
|---|---|
| `redaction-floor-performance`：`closed brace groups before a URL password`、`closed brace groups in a URL without a password`、`one URL with four closed brace groups per line` | D 族，§6.4 补入“闭合 `{}` 组 URL 三种” |
| 同上：`URL password made of many dollar-brace references` | D 族 S11 |
| 同上：`legacy-only value on every line`（每行 `JWT_SECRET=!SYNTH…`） | B 族，§6.4 补入“每行一个运算符开头值” |
| 同上：`mixed carrier`；`JSON stdout with unclosed URL braces` | A 族，§6.4 补入两种 |
| 同上：`truncated PEM followed by a key` | E 族，§6.4 补入“截断 PEM 后接 `password:` × k” |
| 同上：`single long eyJ run`；`chained JWT-like segments that are not JSON` | D 族 S9；后者 §6.4 补入 |
| 同上：`base64 JSON array`、`base64url JSON array`、`JWT-like segments with trailing-comma JSON` | D 族，§6.4 补入 |
| 同上：`dense unclosed :// {` | D 族 S8 |
| 同上：`dense sig= without sv=`、`dense sig= with sv=`、`one sv= and many sig= in one URL` | D 族 SAS 对抗，§6.4 补入后两种确切写法 |
| 同上：`many unclosed dollar-brace groups in Authorization headers`（不换行） | D 族，§6.4 在“每行一个未闭合 `${`”之外补入不换行写法 |
| 同上：`nested URL brace groups sharing one tail` | D 族，§6.4 补入 |
| 同上：`one Cookie header with many short values`、`log lines with 40-pair Cookie headers`、`one short Cookie header per line`、`short Cookie headers glued by commas`、`one short Set-Cookie header per line` | D 族 S12 与 Set-Cookie 折叠；前两种与 `Cookie:a=b,` 写法 §6.4 补入 |
| 同上：`one Digest header with many short parameters` | D 族 S6，§6.4 补入不带引号的短参数写法 |
| 同上：`Digest values opened by varying backslash-quote runs`、`Cookie values opened by varying backslash-quote runs` | A×D，§6.4 补入 |
| 同上：`truncated prefixed tokens, one per line`、`truncated prefixed tokens with an ellipsis` | D 族，§6.4 补入 |
| 同上：`session cookie per line (realistic control)` | 第 6.5 节密集凭据语料 |
| 同上：语料“≤2.5× 当前规则” | 第 6.5 节语料吞吐（QD-07） |
| `redaction-source-policy-performance`：`chained KEY=`、`comma separated`、`minified js` | B 族，§6.4 补入 `A_TOKEN=`、`a_token=x,`、`e.key=t,` 三种 |
| 同上：三个底线形态 × 来源上下文 | 同上表对应行 × F 族上下文 |
| 同上：`curl -v headers`、`kubectl get secret -o yaml`、`secrets.yaml with open quotes`、`.env file`、`env dump`、`mixed carrier` 两种上下文 | F 族；`kubectl` 与 `.env`、env dump §6.4 补入确切写法 |
| 同上：`escaped quote leads`、`netrc quoted passwords`、`spaced env pairs`、`json strings` | A、F 族，§6.4 补入 |
| 同上：“台账入口相对门面的额外开销” | 第 6.5 节“台账入口 ≤1.2× 门面” |

两份旧性能测试在过渡窗口内保留到 RU-11 才删除（R9“性能测试可延后”）；RU-03 删除 test 侧冻结副本时，它们对 `test/fixtures/redaction-baselines/redaction-at-b60a61e.ts` 的导入改为 `src/agent/utils/redaction/frozenBaselines.ts` 的同名导出（2026-10-26 在 catalog 175 条上实测两者输出逐字相同，窗口内 src 侧被 sha256 钉住）。

### 9.10 消费方、投影守卫与其他守护

**以下集成测试不改，必须全部通过**：`EvidenceCapture`、`EvidenceLedgerStore`（除下文列出的断言）、`evidence-ledger-store-content-transformation`、`evidence-ledger-hardening`、`production-evidence-ledger-authority`、`production-evidence-witness-profile`、`witness-gate-rules`、`hook-system`、`hook-system-run-diagnostics`、`llm-input-layering`、`runtime-efficiency`。按 R8，闸门参数默认不变，`witness-gate-rules` 与 `production-evidence-witness-profile` 不因闸门并入规则表而改动。

**以误伤为前提的台账测试**在 RU-11 改为注入确定性 redactor（仓内已有先例）：`evidence-ledger-readback.test.ts` 的 `CLIENT_SOURCE`、`FALSE_FRESH_SAMPLES`；`agent-runtime-internal-cleanup.test.ts` 的 `PEM_BEFORE`。这两个文件因此不在“不改”名单里，但它们没有闸门命中，不属于 RED-P3b 迁移。

**需要更新期望的断言**：`Redaction.test.ts:212-269` 的 D2 组（按批准结果）；`EvidenceLedgerStore.test.ts:541`、`test/helpers/developerRedaction.ts`（若受标记选定或 PEM 标记分配影响）；`EvidenceLedgerBoundary.test.ts:33-36`（新模块清单）。

**RED-P3b：夹具外迁与投影守卫**（RU-03，在 RU-02 之后）：

- **实测命中**（2026-10-26，现行 `WITNESS_GATE_RULES` 逐规则含 `confirm`，扫描 `src/`、`test/`、`scripts/` 下全部 528 个已跟踪的 `.ts`、`.tsx`、`.mts`、`.js`、`.mjs`）：src、scripts 与两个生成器源码零命中；只有 5 个测试文件、共 11 处 `pem-private-key-block` 命中：`test/Redaction.test.ts`（第 327、348、349、430 行）、`test/redaction-render.test.ts`（第 161、391、456 行）、`test/redaction-differential-safety.test.ts`（第 416、426 行）、`test/redaction-legacy-floor.test.ts`（第 113 行）、`test/redaction-source-policy.test.ts`（第 628 行）。
- **迁移名单**：后四个文件在同一包内按 R9 整体删除（第 9.11 节），所以只有 `test/Redaction.test.ts` 的 4 处合成 PEM 移入 `test/fixtures/redaction-pem/*.json`，测试改为读夹具，断言条数与覆盖不变。`agent-runtime-internal-cleanup`、`evidence-ledger-readback`、`production-evidence-witness-profile`、`witness-gate-rules` 四个文件零命中（只有头行字符串，或运行时拼接），不在名单里，保住上文“不改”名单。
- **投影守卫** `test/redaction-fixture-projection-guard.test.ts`：对上述范围断言零命中，**没有豁免清单**。判定函数与参数与见证闸门相同（R8：RU-13 之前直接用现行 `findWitnessGateHit`，RU-13 起用 `rules/gate.ts`，参数默认不变，所以 RU13-G5 与 RU03-H5 的结果相同）。
- **RED**：守卫在 HEAD 上报 5 个文件 11 处命中（闸门命中数，不是 `-----BEGIN` 子串计数）。
- **闸门扩展的命中面**（R8：扩展一律待确认，默认不扩展）：若 Gate-0 批准把 OpenAI、AWS 或 Google 的 `≥20` 长度等并入闸门，守卫会新增命中，必须在批准扩展的同一包内处理。按第一轮核查的近似参数实测，RU-03 删除之后仍存在的命中是：`test/Redaction.test.ts:31`、`:32`（`sk-` 占位，OpenAI）、`:36`（24 位 `AIza` 占位，Google ≥20）；`test/evidence-ledger-store-content-transformation.test.ts:33` 与 `test/production-evidence-ledger-authority.test.ts:497`（`sk-proj-` 占位，OpenAI；两者在“不改”名单里，需要用户批准修改或带移除条件的豁免）。AWS 形态零命中。
- **生成器源码**：现行闸门下零命中，不需要改写；闸门扩展时若命中，改写字面量写法，输出由 `inputsDigest` 保证不变（RU03-H7）。
- **合成值守护**：判定口径与范围见第 9.1 节。

**过渡守护**（R9，RU-03 起，RU-11 删除）：

- `test/redaction-transition-pin.test.ts` 用 sha256 钉住 `src/agent/utils/redaction/*.ts`（R9），并钉住门面 `src/agent/utils/Redaction.ts`（规划安排：窗口内没有包需要改门面），常量写在测试源码里，窗口内禁止改动旧生产引擎与门面；
- test 侧不存在 `test/fixtures/redaction-baselines/`、`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；
- `test/redaction-module-boundary.test.ts`（RU-04 起）：`src/` 中除 `redactionEngine/` 自身外没有文件导入它。

**新增守护**：

- `test/redaction-no-legacy.test.ts`（RU-11，结构性守护，不含任何 blob id 或提交号）：
  - `src/` 与 `test/` 中只有 `src/agent/utils/Redaction.ts` 定义 `redactDeveloperText`；
  - `src/`、`test/`、`scripts/` 中没有匹配 `/\bredactAt[0-9A-Fa-f]{7}\b/` 的标识符，也没有 `frozenBaselines`、`trackedReplay`、`hiddenSpans`、`legacyFloor`、`applyRedactionFloor`、`MAX_FLOOR_ROUNDS`、`assertNoLegacyRegression`、`frozenRedact`、`exactHidden`；
  - 不存在 `test/fixtures/redaction-baselines/`、`src/agent/utils/redaction/` 目录，也不存在过渡守护文件；
  - `test/fixtures/redaction-history/`、`test/fixtures/redaction-rules/` 中只有 `.json`、`.jsonl`。
- `test/redaction-truncation-producers.test.ts`：调用真实截断函数（第 4.2 节）。
- `test/redaction-module-boundary.test.ts`：依赖方向；只有 `releases.ts` 能扣除、只有 `producer` 谓词能扣硬区间、`pendingDifference` 规则的区间不可被非 D8 谓词扣除（R2）；禁止写法（白名单 grep）。
- 闸门一致性（R8）：`rules/gate.ts` 的完整形态判定与现行 `WITNESS_GATE_RULES` 在 `witness-gate-rules` 的全部正反例、catalog 与三仓源码上逐例相同；`WITNESS_GATE_POLICY_ID` 不变。
- 词表一致：agent 层词表与 tools 层正则的识别结果一致（两份现行实现之间的一致性，不是新旧对照）。
- 键规则单源：`isSecretLikeKey` 不再出现在 src 中；元数据键规则由 `metadata-keys.json` 数据表断言（第 9.5 节）。
- 声明接线（R7，`test/developer-redactor-declarations.test.ts`）：`PcvNodeEvidenceRecorder.ts` 中 `normalizeSourceRefsForEvidence` 的成功分支登记声明（规范化引用加行号后缀的字面）；未经该分支的同形字符串仍遮；声明回调经 `LoopContext` 传入（加入 `ToolLoopPort` 的 Pick 列表），PCV 经 `createPcvNodeEvidence` 的 ctx 取得；标注登记经 `observations.ts` 的回调。

### 9.11 现有测试文件的去向

| 时机 | 处理 | 文件或部分 |
|---|---|---|
| RU-03（RU-01 推导完成、RU-02 门禁就位之后） | 删除 | `test/fixtures/redaction-baselines/` 四个副本；`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；导入它们的测试：`redaction-differential-safety`、`redaction-legacy-floor`、`redaction-tracked-replay`、`redaction-floor-fuzz`、`redaction-floor-properties`、`redaction-detectors`、`redaction-source-policy`、`redaction-render`（规划安排，交总控审阅：后五个文件里不依赖 oracle 的用例测的是窗口内被钉住、不会再变的旧引擎，整文件删除不损失保护；它们的字面量已由 RU-01 采进样本，规则正反例由 RU-05、RU-08 从 src 侧规则表迁成 JSON fixture，渲染期望由 RU-04 在新引擎测试中重写） |
| RU-03 | 改导入 | `redaction-floor-performance`、`redaction-source-policy-performance`：b60a61e 副本改为 src 侧同名导出 |
| RU-03 | 迁移夹具 | `Redaction.test.ts` 的 4 处合成 PEM |
| RU-04 | 新建（新引擎） | `redaction-views`（原追踪重放“结构位置”一节的要求在此重写）、`redaction-engine-core`（原 `redaction-render` 的原子标记、换行放回、D3、`[evidence]` 与 `NN:` 不劣化） |
| RU-09 | 新建 | `redaction-properties`（取代原 `redaction-floor-properties`、`redaction-floor-fuzz` 的性质部分）、`redaction-fuzz`、`redaction-mutation` |
| RU-11 | 删除 | `redaction-source-policy-replay-share`；两份旧性能测试（由第 9.9 节迁移表与新性能门禁取代）；`test/redaction-transition-pin.test.ts`；src 侧 `src/agent/utils/redaction/` 整个目录 |
| RU-11 | 改写 | `Redaction.test.ts` 的 D2 组；`EvidenceLedgerBoundary.test.ts` 新模块清单；以误伤为前提的两个台账测试改注入 |
| 保留 | — | 边界、载体、截断用例；processEvents 消费方测试；`witness-gate-rules`（R8 下不改） |

### 9.12 误伤棘轮与归因（恢复已批准设计测试要求 5）

已批准设计阶段 4 测试要求 5 规定“按指纹统计改写行，同时报告 old→new、HEAD→new、上一版→new 三个方向；新增的改写行必须能归到某个已批准检测器的正例”；RED-P5 要求报告 ZE-1 还原的行数。

- **报告**（RU-10，`test/helpers/redactionMisfireRatchet.ts` 加仓外脚本）：在三仓语料上按行指纹统计改写行，给出三个方向——
  - old→new：old 取 v3，逐行指纹由推导时在仓外算出（第 9.2 节第 6 步），不在仓内运行 v3；
  - HEAD→new：RU-10 在临时目录对当前门面运行；
  - 上一版→new：读台账最近一份 `derivation/release-<日期>/` 的三仓逐行指纹；首次发布之前与 HEAD→new 相同。样本上的追加分片不提供这个方向，它只是位置；
  - 另报告 ZE-1、行号栏、标注等各放行谓词还原的行数。
- **归因**（阻塞）：每一条“新增改写行”（new 改写而 HEAD 不改写的行）必须由覆盖它的区间所属规则归因，且该规则的 fixture 有同一形态族的正例，或该行属于第 8.4 节某个 MM 条目的已列形态。不能归因的新增改写行阻塞 RU-11，处理方式是补正例并说明，或修规则。
- **G 越界多遮**：仍只报告，但报告按规则归因，供用户审阅 MM 条目时参考。
- 每次发布由合并脚本把新引擎的三仓逐行指纹与样本级新增位置写入台账 `derivation/release-<日期>/`（第 9.4 节），归因规则不变。

---

