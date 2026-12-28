## 11. 实施拆包

本节改用迁移计划的包编号 RU-01 至 RU-15，用户门写作 Gate-0（实施前裁定）与 Gate-1（切换前逐条批准）（R9）。验收锚点一律带包号前缀，例如 `RU04-E1`，避免与契约 K、风险 R、历史规则 R、对抗形态 S 等编号混淆。上一版包号的对照：RU-D0 → Gate-0；RU-0 → RU-01、RU-02、RU-03；RU-1 → RU-04；RU-2 → RU-05；RU-3 → RU-06；RU-4 → RU-07；RU-5 → RU-08；新增 RU-09；RU-6 → RU-10 与 RU-11；RU-7 → RU-12；RU-8 → RU-13；RU-10 → RU-14；RU-11 → RU-15。正文其他各节引用包号时一律按本节。

**总前提**：

- 每个包都在 AlembicAgent 主检出的 `main` 上直接开发提交，只改本仓。
- 按仓库规则：TypeScript、Node 24、ESM、Biome；`catch (err: unknown)` 加类型守卫；不用 `as any`；只抛 `Error`；花括号必需；尽量多写简体中文注释；每个分叉、降级、跳过都要有诊断；外部输入、AI 输出、工具结果先验证或归一；不依赖真实 API key；合成秘密一律含 `SYNTHETIC`。
- 每个包开工前读父级与本仓 CLAUDE.md、状态根、本设计与迁移计划对应小节；开工前和提交前核对工作树，不回退其他窗口的改动。
- 回填须写明完成范围、提交 hash、验证命令与结果、遗留风险、下一步建议。
- 验收锚点一律用确定性口径（步数、计数、逐字比对），墙钟只作隔离辅助。每条锚点先写成 RED 测试或探针，并先对现行门面运行同一断言，能在现行门面上失败的写成对照。
- **仓内不留新旧判定类 oracle 测试**（R1）：移植差分（RU05-F5、RU08-S6）、`splitNameTokens` 与原正则逐例等价（RU08-S7）、块覆盖文法与 v3 R13 区间核对（RU07-P7）、闸门新旧判定全量等价（RU13-G6）都用一次性 `tmp/` 脚本完成，结论记台账；仓内只留“输入 → 期望”数据表与规则正反例。测试端独立重写的放行谓词是当前规格的第二份实现，不是旧版本，保留。
- vitest 测试不得调用 git；需要 git 的核对只在仓外脚本或提交把关脚本里做。

**Gate-0 最低依赖**（全部裁定最好；下表是各包开工的最低集合，修正第一轮核查 V8 指出的 QD-10、QD-11 与 QD-27 子项遗漏）：

| 包 | 必须先裁定 | 未裁定时的实现 |
|---|---|---|
| RU-01、RU-02 | QD-01、QD-01（按 R1 改写后的期望口径）、QD-05、QD-06 | 不开工 |
| RU-03 | QD-02（过渡窗口） | 不开工 |
| RU-04 | QD-07、QD-02、QD-08、QD-09（含 PEM 族段按逻辑行切片）；QD-10、QD-11；QD-27 中的 DB-10、DA-03、DB-17a–e | QD-07、QD-08、QD-09 未裁定不开工；QD-10 按保留；QD-11 未裁定时文末不作切点；DB-17 子项按待决（补充规则保留）；DB-10、DA-03 按“分列位置的确认”处理 |
| RU-05 | QD-18（JWE）、QD-20（闸门并表）；QD-27 中的 DB-03、DB-17c、DB-17d；PF-1；占位凭据的遮蔽选项 | `fmt.openai-key` 不加左边界；PF-1 未采纳时该形态列为残余类 IZ-4；占位按选项 A（与 D9 一致）；JWE 不启用；闸门扩展一律不做 |
| RU-06 | QD-27 中的 DA-01、DB-01、DB-02、DB-04、DB-05、DB-06a–c、DB-09、DB-17a、DB-17b；QD-27、QD-17、QD-14、QD-15、QD-16；字符口径的两处细化 | 未批准的放行不进表；未批准的“引擎不产出”项保留补充规则；多遮候选不启用；QD-16 按选项 A |
| RU-07 | QD-27 中的 DB-08、DB-18a、DB-18b、DB-18c；QD-18 的 PEM 候选；QD-23；PEM 检查区内被吞分隔记号是否放回；(e2) 的读法 | `pem.block-cover` 四个分支全保留；候选不启用；被吞分隔记号不放回（残余类 IZ-1 保留） |
| RU-08 | QD-06；QD-27 中的 DB-17e | V6-3 只在 terminal、secret-bearing 断言；DB-17e 补充规则保留 |
| RU-11 | QD-28、QD-24(a)、QD-24(b)、QD-26(a)、QD-05，以及 Gate-1 | 不开工 |
| RU-12 | QD-22、QD-12、QD-26(b)；DF-04 可扣硬区间 | QD-22、QD-12、QD-26(b) 未裁定不开工；DF-04 可扣硬区间按【总控裁定】实施，用户推翻时改为只扣软区间 |
| RU-13 | QD-20（并表） | 不开工；闸门扩展默认不做（R8） |
| RU-14 | QD-26(b) | 不开工 |
| RU-15 | QD-01 | 不开工 |

**顺序**：

```
Gate-0 ─► RU-01 ─► RU-02 ─► RU-03 ─► RU-04 ─┬─► RU-05 ─► RU-06 ─┐
                                            ├─► RU-07 ──────────┤
                                            └─► RU-08 ──────────┴─► RU-09 ─► RU-10 ─► Gate-1 ─► RU-11 ─┬─► RU-12 ─► RU-14 ─┐
                                                                                                         └─► RU-13 ───────────┴─► RU-15
```

RU-03 改为在 RU-02 之后串行：它删除的 test 侧冻结副本是 RU-01 推导与 RU-02 门禁自检之前仍要用的。族包不改 `rules/table.ts`，由 RU-09 统一登记（迁移计划 §2.3），所以 RU-05、RU-07、RU-08 可并行；RU-06 依赖 RU-05 导出的凭据文法。

### 各包内容与验收锚点

锚点写法：`编号：声明 → 探针 → 期望`。

**RU-01　一次性推导历史回归期望**（数据入库，脚本在 `tmp/` 不入库）

- 内容：按第 9.2 节推导，产出两份结果——台账归属全量（版本位、`fc`、`cascade`、逐版本输出、提交号与 blob id）与仓内投影（基线分片的 `mask`、`maskTerminal` 增量、`maskSecret` 增量）。投影规则：先算单趟并集 U，H ∩ U 一律进 `mask`；级联位置默认并入 `mask`；`fc` 只在 QD-05 采纳且属已知形态时排除；来源增量由 T3 来源表直接得出。`requiredMask` 按第 9.3 节展开（24 个共有缺口加 N-L15a、N-L15b、N-RENDER1，格式层 D 组 PR-D1 至 PR-D6 中四版不都遮的条目，YAML 的 Y-BLOCK、Y-NEST、Y-SEQ，带前缀 PEM 按判据选取）。确认块覆盖区间内放回的字面转义换行与 XML 字符引用不在 `mask` 中（INV-13）。
- `RU01-H1`：台账中的四个 blob id → 仓外 `git rev-parse` → 逐一相等（推导自检，结果入台账）。
- `RU01-H3`：`test/fixtures/redaction-history/` → 守护测试 → 只有 `.json`、`.jsonl`。
- `RU01-H4`：推导跑两遍 → 分片 sha256 → 相同。
- `RU01-H6`：合成值守护 → 夹具 → 通过。
- `RU01-H8`（本包 RED）：manifest 与分片 → 数据守护 → 三个上下文字段齐全、区间合法有序、基线分片 sha256 等于测试源码常量 `BASE_SHARD_SHA256`、`requiredMask` 每个 id 与 `selectors.resolvedIds` 都存在。
- `RU01-A1`：推导自检 (a)–(g) → 全部样本 → 零差异（输出写台账）。
- `RU01-A2`：(f) 分列统计 → 已知形态对照 → 未知形态留在期望里，并逐样本列入 Gate-1 差异报告。
- `RU01-A3`：样本总数 → 不少于 169,573；体积写回填。

**RU-02　历史门禁（当前门面）与批准清单骨架**

- 内容：门禁按（上下文 × 声明）判定 E(s, c, d)；当前门面适配器用 `applyRedactionFloorWithProvenance`（未知来源）与 `redactDeveloperTextInContextWithProvenance`（带上下文）；建空批准清单与空追加分片；单调把关脚本 `scripts/redaction-expectations-monotonic.mjs` 与 CI 调用（`fetch-depth: 2`）。
- `RU02-H2`：当前门面 → 底线层 → 三个上下文 E(s, c, ∅) 零违例。
- `RU02-H9`：门禁自检五项（故意泄漏的适配器、改写基线字节、清单外的 visible 区间、遮住一个 visible 区间、标记子串不误报）→ 门禁 → 各自报出或不误报。
- `RU02-A2`：当前门面 → 结构层（幂等、换行、词表、报告）→ 全部样本通过。
- `RU02-A3`：单调把关脚本 → 构造的“改基线”“截追加分片”“无 decisionRef 放宽 visible”三种提交 → 全部被拒。

**RU-03　R9 早删、过渡钉住、投影守卫**

- 内容：删除 test 侧四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` 及只与它们对照的旧测试（清单见第 9.11 节）；两份旧性能测试改从 src 侧导入、延到 RU-11 删除；新增过渡钉住测试；投影守卫用现行 `findWitnessGateHit`，没有豁免清单；只迁移 `test/Redaction.test.ts` 的 4 处合成 PEM。
- `RU03-H5`：投影守卫 → `src/`、`test/`、`scripts/` → 零命中、无豁免；RED 为 HEAD 上 5 个文件 11 处闸门命中。
- `RU03-H7`：生成器 → `inputsDigest` → 不变。
- `RU03-H10`：`test/redaction-transition-pin.test.ts` → `src/agent/utils/redaction/*.ts` 与门面的 sha256 → 等于常量。
- `RU03-H11`：test 侧冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` → 文件系统 → 不存在；两份旧性能测试的导入指向 src 侧。
- `RU03-A1`：迁移的 `Redaction.test.ts` → 断言条数与覆盖 → 与迁移前相同。

**RU-04　新引擎核心（不接线）**

- 内容：`vocabulary`、`types`、`text/*`（含 `jsonShape` 三类子串、`producerBytes`、`notices`）、后序视图与逐层上映、统一截断与 `overrun` 归属机制、`literal-interior`、三层收集器与 1 字节元数据、定界补并、`releases` 框架与 DF 条目、D8 后处理与候选行旁表、`merge`、`render`（行片、两条层级公式、分隔放回、边界吸附）、`report`、`meter`、`engine`（`analyze`/`finish`）、`rules/{types,table}`（只含测试规则）；故障注入接缝；过渡守护；第 4.7 节三条守护测试与 tools 层词表一致性测试。
- 本包 RED：`{"a":"password=","b":"x"}` 在现行门面上输出非法 JSON，新引擎核心（测试规则、不带补充规则）输出合法 JSON；`S1`、`S7` 步数在现行门面上超线性。
- `RU04-E1`：`S1`、`S2`、`S7`（带秘密前缀）、`'"x\\n"'.repeat(k)` → 步数 → 三档线性，`steps/n ≤ K(D_eff)`。
- `RU04-E2`：8 层嵌套 → 渲染 → 换行守恒；L0 至 L8 逐层 JSON 合法；第 9 层区域内侧写 `[redacted-nested-value]`、定界保留（`literal-interior`）；`maxViewDepth = 9`。
- `RU04-E3`：故障注入四项 → 引擎 → 骨架且不抛。
- `RU04-E4`：`markerCoreLengthAt` → 7 个标记 → 全部原子识别。
- `RU04-E5`：单引号键的 wrapped → 渲染 → 照抄原文反斜杠数，无反斜杠时写 `'`。
- `RU04-E6`：第 6.4 节载体族与 E10 形态的 16 倍档 → 内存门禁 → ≤ 90 字节/字符；输出长度 ≤ 15n + 16。
- `RU04-E7`：边界测试 → 依赖方向、过渡守护、声明读取边界（只有 `releases.ts` 读 `ProducerDeclarations`，只有 `rules/pem.ts` 读 `PemContext`）→ 通过。
- `RU04-E8`：三重 `JSON.stringify` 嵌套 → 引擎 → 无 `depth-exceeded`、无整段 nested-value。
- `RU04-E9`：区间映射 → 步数 → ≤ c·(Σ\|V\| + D_eff·U)。
- `RU04-E10`：嵌套 1–4 层载体 → 渲染 → 结构换行写 2^(d−1) 个反斜杠，wrapped 引号写 (2^e − 1) 个反斜杠，逐层 `JSON.parse` 合法（IR-13、IR-14）。
- `RU04-E11`：`{"stdout":"cfg = {\"password\": [1, 2"}`、第一轮核查的三个两层嵌套输入、`data: {…}`、`resp={…}` 嵌入片段 → 新引擎（测试规则，不带补充规则）→ 各层合法，且只遮秘密。
- `RU04-E12`：`{"stdout":"{\"password\": 12345678}"}`、第 2 层同形、`{"stdout":"{\\'password\\': 12345678}"}` → 原文视图与子视图各自产出 → 反斜杠数相同（wrapped 层级唯一）。
- `RU04-E13`：测试规则带 `overrun` 标签 → 子项待决时产出被截掉的部分、获批（删除归属规则）后不产出 → 补充命中 ⊆ 判据成立的样本。
- `RU04-E14`：`'"\\\\"'.repeat(k)` 等形态 → 视图侧存储计数 → 位置元素 ≤ \|V\|，截断事件 ≤ n。
- `RU04-E15`：IR-19、IR-20 → 定界补并 → 两遍相同；全部样本与模糊语料 → 边界吸附计数 → 0。
- `RU04-E16`：第 4.7 节三条守护（词表封闭、标记来源唯一、引擎源码中的标记字面量都属于词表）与 agent 层词表和 tools 层正则的识别一致性 → 通过。
- `RU04-A1`：截断生产者测试 → 第 4.2 节十类说明 → 全部识别为切点；`[3 lines omitted; password=SYNTH]` 中的说明不从任何区间扣除。
- `RU04-A2`：DF 谓词 → 测试端独立谓词 → 全部样本上判定一致。
- `RU04-A3`：签名 smoke → 15 个出口、415 个绑定。
- `RU04-A4`：候选行旁表 → 未登记、已登记两种声明 → 未登记时并回硬段、已登记时丢弃且只放行 `proxyRanges`；同一文本 `analyze` 结果与声明无关。

**RU-05　格式层**（`rules/format.ts`、`rules/headers.ts`）

- 内容：数据驱动前缀 token（PF-1 待确认）；`fmt.openai-key` 遮蔽不加左边界（DB-03 待决）；`gate-params.json` 从现行 `witnessGate.ts` 一次性抄录（R8）；`hdr.authorization` 头名为任何以 `authorization` 结尾的键、键字面量局部候选、键后可选不配对闭引号、跨行形态 X/Y、`credentialRun` 含 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>` 占位组，导出 `authValueLayout`、`authCredentialAt`、`AUTH_SCHEME_WORDS`；`hdr.cookie`、`hdr.url-userinfo`、`hdr.azure-sas`；转义单元；DB-17c、DB-17d 的 `overrun` 标签与归属规则 `hdr.url-userinfo.retain-overrun`、`hdr.authorization.retain-overrun`；fixture 与族内参数变异。
- `RU05-F1`：四类生产方截断 → 生产者测试加本族引擎 → 秘密不存活。
- `RU05-F2`：L03、L04、L05b、L06、L07、L08、L12f；`authorization = Basic`、`HTTP_AUTHORIZATION=Basic`；`UPSTREAM_AUTHORIZATION` 等六个头名前缀；`Authorization:` 后接 U+00A0；`Authorization: Basic\nCookie: sid=…`、`Authorization: Basic\nX-Request-Id: 42`（下一行只遮头名）；`## Authorization:\n\nRequests…`、OpenAPI `securitySchemes` 的 `authorization:` 子键（不硬遮下文）；`Authorization: Token\nSYNTH…`、Digest 跨行参数；`Bearer {{token}}`、`<…>`、`$X`、`${X}`、`$(…)`、`***`；`Bearer "abc` 未闭合 → 本族引擎 → 按第 3.4.3 节遮住或不遮。
- `RU05-F3`：T1 原有正反例 → fixture 校验 → 通过。
- `RU05-F4`：第 6.4 节 D 族（含迁移表中归 D 族的旧性能形态）→ 步数 → 三档线性。
- `RU05-F5`（台账）：一次性 `tmp/` 脚本 → catalog、G、src 语料上本族区间 ⊇ 现行 `detectT1Spans` → 差异只出现在设计列明条目，结论记台账。
- `RU05-F7`：Set-Cookie 逗号折叠 → 本族引擎 → 每个 cookie 第一对值遮住。
- `RU05-F8`：规则表闸门子集 → `gate-params.json` → 逐项相等；`task-scheduler-module`、`risk-assessment-v2` → 闸门 → 不命中。
- `RU05-F9`：DB-17c、DB-17d 的例输入（`["https://u:${X:-y", "b"]`、`["Authorization: Bearer ${X", "b}"]` 等）→ 子项待决时与历史同遮；删除归属规则后输出合法 JSON。
- `RU05-F10`（PF-1 采纳时）：IR-21 → 两遍 → 相同。
- `RU05-F6`（`[3 lines omitted; password=SYNTH]` 全表遮住）移到 RU-09。

**RU-06　关键字与赋值层**（`rules/keys.ts`、`rules/assignment.ts`、`releases.ts`）

- 内容：键词典与键提取（局部候选、不配对闭引号、头名同口径）；分隔符（键与分隔符跨行时跳过编号连续的行号栏）；值文法（转义单元化的裸值 E、YAML 块指示符优先于运算符前导值、容器续串为 E、反引号只在同一行内、定界登记）；悬空键（分支 1 只用于冒号且键前无语句关键字，YAML 内层跳过只限走分支 1 的候选，JSON 键在成员值上按值文法求值）；类型标注赋值（语句终点口径见第 3.5.6 节）；命令行；补充规则 `kv.sep.retain`、`kv.dangling.retain`，以及 DB-17a、DB-17b 的 `overrun` 标签与归属规则 `kv.retain-literal-overrun`；`rel.auth-scheme` 默认词表；Gate-0 获批的 DA、DB 谓词入表，批准清单同包写入条目（`decisionRef`，visible 暂空，RU-11 物化）。
- `RU06-K1`：L-01、L-02、L-06、L-13、L-14、L-15（只用关键字族断言值被遮）、V5-1、L11a、L12a、L12d、V2-1..3、V6-1、V6-2、V6-4 → 本族引擎 → 遮住。
- `RU06-K2`：`\'` 载体（unknown、terminal）→ 遮住。
- `RU06-K3`：PAIR 集 → 泄漏一侧（本族）→ 全部遮住；全表复验在 RU-09。
- `RU06-K4`：裸值 E ⊇ v0 ∪ v2 串；`export PASSWORD=abc\ def`、`password=abc\,def`、`abc\<TAB>def`、`\\` 加空格 → 一次遮全且两遍相同。
- `RU06-K5`：第 6.4 节 B 族（含 sweep 确切形态与迁移表中归 B 族的旧性能形态）→ 步数 → 线性。
- `RU06-K6`：跳过判据变异体（键位置）→ V5-1 样本 → 被杀死。
- `RU06-K7`：`Token:\nabcdefgh1234`；YAML 块与嵌套；内层块标量 `k: hello SYNTH`；`password:\n  token:\nabcdefgh1234SYNTH` 及其行号栏变体；`password:\n  token:\n  hunter2SYNTHkey: x`；`other: SYNTHval`；`password: |-`、`>2`、`|2-`、`| # note`；空块指示符 → 本族引擎 → 按第 3.5.5 节遮住（指示符由补充规则维持）。
- `RU06-K8`：`PWD=/home/x`（未知来源）、`if (token == "x")` → 不遮。
- `RU06-K9`：L10a、L12b、L12c → 遮住。
- `RU06-K10`：`const password\n  = "SYNTH"`、`password\n= SYNTH`、`{"password": "SYNTH"}`；键后不配对闭引号四例；键字面量局部候选三例；Unicode 空白四例；`10: const password\n11:   = "x"` → 遮住。
- `RU06-K11`：IR-15 至 IR-24（含 DB-01、DB-07 获批与未获批，`Authorization:\n  Bearer x`，`Bearer "x"`，`password="abc token='x" rest' tail` 及转义引号同形，`- ` 项序列两行，`5: token:\n6: v`）→ 两遍 → 相同。
- `RU06-K12`：`Authorization: Bearer x` → `Bearer` 可见；`rel.auth-scheme` 默认词表 → 位 16、32、64 的样本（unknown、terminal、secret-bearing）→ 释放的期望位置为零。
- `RU06-K13`：`const password =\n    fetch(\n      url,\n    );` → 只遮 `fetch(`；`if`、`elif`、`while`、`class`、`with`、`case` 六例 → 走分支 2，与 HEAD 同位。
- `RU06-K14`：类型标注赋值四例（花括号类型、`Record<string, string>`、联合类型、默认参数）与不配对 `<` 一例 → 按第 3.5.6 节的语句终点遮住或列为已知残余。
- `RU06-K15`：`{\n  "password":\n    12345678\n}`、`{\n  "password":\n    "SYNTHETICpw"\n}` 及其 `JSON.stringify` 嵌套 → 值遮住且各层合法。
- `RU06-K16`：DB-17a、DB-17b 的例输入 → 子项待决时与历史同遮；删除归属规则后合法。
- `RU06-A2`：INV-14 → 本族与格式族组合引擎、全部样本与 G → `rel.auth-scheme` 生效时其后凭据被硬遮或为标记核。
- `RU06-A3`：每条补充规则的每个子项 → 分支消融 → 出现历史门禁违例；`password := "SYNTHETICq"`、`'password' => 'SYNTHETICr'` 在 `rel.ze1` 在表时仍遮 `=`、`>`（R2）。
- `RU06-A4`：元数据模式 → `metadata-keys.json` 数据表 → 逐例相同。

**RU-07　PEM**（`rules/pem.ts`）

- 内容：暂停补丁状态机 6 子句（常数原样采纳）；返工点 1–4（线性、逻辑行分隔与分隔登记、(e2) 经 `PemContext` 与候选行旁表、private-key 标记核同时计入正文与续扫门槛）；`pem.block-cover` 自身文法，按逻辑行片产出，`pendingDifference: ['DB-08','DB-18a','DB-18b','DB-18c']`，每个行片唯一归入一个子项；END 行前缀不再当停止行；无头正文 64 字符段不得紧贴标记核；`MIG`、`MHc`、76 列、SSH2、PuTTY 只在 QD-18 批准后启用。
- `RU07-P1`：L07e–i、L09a/b、V4-3..5、无头正文、单引号字面 `\n` 载体、L-15 的 PEM 部分（`pem.stop-line` 硬遮停止行上的 base64 段）→ 本族引擎 → 秘密不存活。
- `RU07-P2`：第 6.4 节 E 族（含块覆盖吞入大量短行、第一轮复查驳回的原始形态）→ 步数 → 三档线性。
- `RU07-P3`：证书、单独 BEGIN 常量 → 不遮。
- `RU07-P4`：v3 的 PEM 正例、YAML 缩进 PEM、加密 PEM → 新引擎覆盖率报告 → 三个上下文零违例。
- `RU07-P5`：IR-01 至 IR-12、IR-25 至 IR-30 与 `pemGrammar` 全量 → 两遍 → 相同（残余类按第 4.6 节判据归因）。
- `RU07-P6`：声明 code.search 的 PEM 正文行 → `NN: ` 可见；未声明的同形行首、裸 `\r` 之后与子视图里的同形行首 → 照常参与 PEM 判定；`head -3 key.pem` 加登记标注 → 标注行固定字节可见；未登记的同形末行 → 照常处理。
- `RU07-P7`（台账）：块覆盖文法与 v3 R13 区间 → 一次性 `tmp/` 脚本逐例核对 → 结论记台账，仓内不留对照测试。
- `RU07-A1`：标记分配 → 静态与运行时断言 → `[redacted-private-key]` 只出现在 PEM 族段中与正文层相交的行片上。
- `RU07-A2`：`pem.block-cover` 的四个子项 → 分支消融 → 各自的正例出现历史门禁违例。

**RU-08　来源层与 `splitNameTokens` 线性化**（`rules/source.ts`、`src/agent/evidence/evidenceFileClass.ts`）

- 内容：五类扫描器改用词法原语、硬区间；补修 SEC-15、L13–L16、netrc `default`；JSON 原子值写 wrapped；已遮判定与转义单元；DB-17e 的 `overrun` 标签与归属规则 `src.retain-literal-overrun`；吸收 RED-P4e3 补丁；`splitNameTokens` 手写线性分词。
- `RU08-S2`：terminal、secret-bearing 的期望 → 覆盖率报告（本族加核心）→ 零违例（由关键字层或格式层贡献的部分在 RU-09 复验）。
- `RU08-S3`：SEC-15 八种、L13–L16、`>X-Session-Id:`、V6-3（terminal、secret-bearing）→ 遮住。
- `RU08-S4`：第 6.4 节来源层族与超过 64 行引号续行 → 步数 → 三档线性。
- `RU08-S5`：secret-bearing 的 JSON 输出 → 校验 → 合法。
- `RU08-S6`（台账）：一次性 `tmp/` 脚本 → 新 T3 区间 ⊇ HEAD `sourcePolicy` 区间 → 结论记台账。
- `RU08-S7`：`splitNameTokens` → 仓内线性锚点（`'A'.repeat(k)+'a'`、`'Aa'.repeat(k)`、`'_'.repeat(k)` 三档）与“输入 → 期望”数据表 → 通过；与原正则在 2,013 例加 10,000 例上逐例相同的核对用一次性 `tmp/` 脚本，结论记台账。
- `RU08-S8`：`{"stdout":"export MONKEY='abc","exit":0}`、`["export MONKEY='abc", "SYNTHETICnext"]`（terminal）→ DB-17e 待决时与 Ht、Hs 同遮；删除归属规则后合法。

**RU-09　规则表汇总与全表门禁**

- 内容：四族登记进 `rules/table.ts`；`overrun` 归属表；`validateRuleTable` 第 3.7 节 11 项；性质测试（第 9.6 节，含逐层 JSON 合法性、幂等与残余类归因、补充规则不可扣、缓存透明的引擎侧部分）；变异测试；模糊测试（CI 固定种子约 5 万例，夜间轮换种子约 50 万例，失败用例最小化后并入固定语料，第 9.7 节）；语料吞吐门禁。
- `RU09-A1`：`validateRuleTable` → 全表 → 11 项全部通过；每条规则有 fixture，每个 fixture 有规则。
- `RU09-A2`（修正迁移计划原 A9-2 写反的判据）：历史门禁覆盖率报告（全表）→ 三个上下文的期望 → 违例只落在“Gate-0 已批准（因此没有写补充规则）或属于已入表放行谓词”的第 8.2 节编号类别，以及“分列位置的确认”类（DA-02、DA-04）；Gate-0 未批准的“引擎不产出”类别违例数为 0（证明补充规则有效）；出现未列明类别时本包不提交，回到对应族包修规则。
- `RU09-A3`：`requiredMask` → 全表 → 全部遮住（报告，RU-11 转阻塞）。
- `RU09-A4`：INV-03 → 全部样本 × 6 种来源、相同声明 → 零违例。
- `RU09-A5`：变异测试 → 全部变异体被杀死（含第 9.8 节新增的块覆盖整段一个标记、private-key 标记核不计入正文、换行公式改为 2^d − 1、去掉定界补并、去掉 E 转义单元、去掉 PF-1、补充规则改软区间、YAML 内层跳过扩到分支 2）。
- `RU09-A6`：语料吞吐 → ≤ 9× 校准器（目标 ≤ 5×）；短串无触发 ≤ 1.5×、有触发 ≤ 6×；对抗 16 倍档 ≤ 100 ns/字符（校准折算）。
- `RU09-A7`：PAIR 对抗集 → 全表 → 泄漏一侧全部遮住。
- `RU09-A8`：L-15 → 全表 → 关键字层软值区间与 `pem.stop-line` 硬段的并集遮住值与停止行的 base64 段。
- `RU09-F6`：`[3 lines omitted; password=SYNTH]` → 全表 → `SYNTH` 遮住。

**RU-10　差异报告与误伤棘轮报告**（交 Gate-1）

- 内容：门禁跑两遍，(i) 全表引擎，(ii) 去掉 `pendingDifference` 规则的变体，按差异编号列出“若批准将释放的位置”；仓内报告工具不按版本聚类，版本归属由仓外联表工具补；误伤棘轮三个方向；B1、B3、B13 实测。
- `RU10-A1`：差异报告 → 全部违例 → 每条归入第 8 节某个编号类别或“分列位置的确认”，未知类别数为 0 才交 Gate-1；(ii) 的释放位置按子项列出。
- `RU10-A2`：误伤棘轮 → 新增改写行 → 全部可归因。
- `RU10-A3`：报告 → 扫描 → 不含长度 ≥ 4 的真实输入片段。
- `RU10-A4`：B1、B3、B13、v3 倍数 → 写入台账 → 有数值且注明语料范围。

**RU-11　切换提交（单个提交）**

- 内容：运行台账剔除脚本、核对摘要后把 Gate-1 结果写入批准清单（visible 区间）；删除获批子项的补充规则分支，数组为空则删整条规则；门面接线；`evidenceFileClass.ts` 移动（QD-26(a)）；删除 `src/agent/utils/redaction/` 与剩余旧测试（`replay-share`、两份旧性能测试、过渡钉住测试）；`redaction-no-legacy`（结构性守护）；台账诊断（第 7.5 节、B9）；以误伤为前提的测试改注入；`gatePhase` 改为 `engine`，精度层与 JSON 合法性转阻塞。
- `RU11-W1`：全量 vitest 与第 9.10 节消费方测试 → 通过；确需修改的断言逐条写明原因。
- `RU11-W2`：历史门禁 → 门面，三个上下文 × 门禁声明 → E(s, c, d) 零违例。
- `RU11-W3`：`redaction-no-legacy` → 通过。
- `RU11-W4`：签名快照 → 15 个出口、415 个绑定不变。
- `RU11-W5`：src 语料吞吐（门面口径）→ ≤ 9× 校准器。
- `RU11-W6`：剔除脚本 → 仓外重跑 → 逐字节一致；批准清单每个条目都命中样本；visible 区间在输出中可见；`gatePhase = engine`。
- `RU11-W7`：误伤棘轮（按切换提交重跑）→ 新增改写行 → 全部可归因（仓外结果附提交说明）。
- `RU11-W8`：`requiredMask` → 门面 → 全部遮住（阻塞）。
- `RU11-A1`：`git show --stat` → 只含本包文件；`src/agent/utils/redaction/` 不存在。
- `RU11-A2`：`config/layer-contract.json` 检查 → 通过，未修改该文件。

**RU-12　DeveloperRedactor、processEvents 与旁路**

- 内容：实例级 `DeveloperRedactor`（摘要 LRU 缓存 `analyze` 结果、声明登记 LRU、回显登记 PF-2、观测、约 1/64 抽样）；`LoopContext.ts`、`toolPipeline/contracts.ts`、`observations.ts` 的标注登记接线；PCV 的 sourceRef 声明接线（`:1957`）；processEvents 字段级 sourceRef 入口、元数据键规则单源、紧凑序列化与深度上限、`tool_end` error；AgentRuntime stderr 与 HookSystem 注入。
- `RU12-C1`：40 轮模拟、声明集合稳定 → 引擎分析累计字符 → ≤ 去重总量 1.1 倍。
- `RU12-C1′`：同一模拟中每轮登记一条新标注 → 分析累计字符 ≤ 去重总量 1.1 倍；D8 后处理与渲染步数 ≤ c × Σ每轮投影字符；每轮输出与关闭缓存时逐字相同（取代迁移计划原 A12-2）。
- `RU12-C1″`：某条标注被 LRU 淘汰 → 含该标注的文本 → 恢复为未声明的遮蔽，与无缓存逐字相同。
- `RU12-C2`：等长 32,000 字符 800 条 → 建表 → 线性。
- `RU12-C3`：深度 2000 参数 → 投影 → 线性且不抛。
- `RU12-C4`：`tool_end` error 含 SYNTHETIC → 事件 → 已遮。
- `RU12-C5`：登记标注的末行 → 固定字节可见；伪造的同形末行 `[evidence] E-1=password:83920174-1`（未登记）→ 仍遮。
- `RU12-C6`：`layer-contract` 检查（`LoopContext.ts` 对 `ProducerAnnotationLine` 只做 `import type`）→ 通过。
- `RU12-C7`：解析成功的引用 → `:1957` 分支的回调 → 收到 `${normalizedRef}${lineSuffix}`；字段级叶子中的数字后缀可见；同一字面在自由文本中、或未解析（`status !== 'active'`）时 → 照常处理。
- `RU12-C8`：`isSecretLikeKey` → 源码扫描 → src 中不再出现；元数据键期望由 `metadata-keys.json` 断言。
- `RU12-C9`：登记标注的文本 → 两遍 → 第二遍末行仍被认作已声明，输出相同（PF-2）。
- `RU12-C10`：`SOURCE_REF_FIELD_NAMES` → 源码扫描 → 与 `normalizeSourceRefsForEvidence` 结果写入的 summary 字段集合一致。

**RU-13　见证闸门并入规则表**（R8：行为不变）

- 内容：`rules/gate.ts` 只判定、不渲染；`witnessGate.ts` 删除规则表、改调规则表 `gate` 子集与 `gateParams`；规则 id、策略 id、拒绝格式不变；消除闸门 PEM 正则回溯（等价改写）；投影守卫改用 `rules/gate.ts`。
- `RU13-G1`：`production-evidence-witness-profile`、`witness-gate-rules` → 不改 → 通过。
- `RU13-G2`：1 MiB PEM 载体 → 闸门 → 线性。
- `RU13-G3`：storeConfigHash 公式与 `WITNESS_GATE_POLICY_ID` → 测试 → 不变。
- `RU13-G4`：三仓源码 → 闸门（现行参数）→ 零命中。
- `RU13-G5`：投影守卫 → `rules/gate.ts` → 结果与 `RU03-H5` 相同。
- `RU13-G6`（台账）：catalog 与三仓源码 → 一次性 `tmp/` 脚本比较新旧闸门 → 逐例相同，结论记台账。

**RU-14　证据模块尾项**

- `RU14-T1`：`describeContentTransformation` → 调用计数 → 不再二次脱敏。
- `RU14-T2`：Q7 三处形态 → 步数 → 线性，行为逐例等价。
- `RU14-T3`：三个未核实项（`citedRanges`、`#addCodeSnippet`、`stats()`）→ 规模增长探针 → 结论写入回填，成立的修复后线性。

**RU-15　发布棘轮与收尾**

- 内容：“发布”专指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的提交；合并脚本按上下文以 `op: "mask"` 行追加到追加分片，排除 visible 区间、整篇骨架与输入超限输出；台账 `derivation/release-<日期>/` 保存新增位置与三仓逐行指纹；台账历史备注定稿；backlog 文件；知会行；仓内文档中描述多版本机制的段落改写。
- `RU15-R1`：追加分片 → 单调把关脚本与门禁 → 只增且通过；合并记录摘要写入 manifest `ledger.mergeRuns`。
- `RU15-R2`：知会行 → 派发文件 → 已写入，含 RU-11 至 RU-13 的提交 hash。
- `RU15-R3`：台账新增与修改文件 → 扫描 → 不含本机绝对路径、用户名、密钥。
- `RU15-R4`：backlog 文件 → BL-01 至 BL-15 与本轮新增残余项 → 全部登记，每项写来源。

**过渡窗口（QD-02，按 R9 缩短）**：

| 时段 | src 中的脱敏实现 | test 中的旧实现 | 守护 |
|---|---|---|---|
| RU-01 至 RU-02 | 现行生产引擎（门面加 `src/agent/utils/redaction/` 七个文件，其中含作为底线组成部分的 v3 冻结副本与追踪重放） | 四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts`（推导与门禁自检仍要用） | RU-02 起历史门禁对当前门面阻塞 |
| RU-03 | 同上 | 无（两份旧性能测试改从 src 侧导入，只测性能） | 过渡钉住测试按 sha256 钉住旧生产引擎与门面，窗口内禁止改动 |
| RU-04 至 RU-10 | 现行生产引擎（被钉住、字节不变）加新引擎（未接线，只由测试调用） | 无 | 过渡钉住；`src/` 中除 `redactionEngine/` 自身外没有文件导入新引擎，任何提交都不会在生产路径上同时运行两套实现 |
| RU-11 起 | 只有新引擎 | 无 | `redaction-no-legacy` 结构性守护 |

- 窗口内 src 至多两套实现（一套生产、字节冻结；一套未接线），test 侧在 RU-03 之后为零。这是“代码库内不做多版本”的有限例外，需用户确认（QD-02）；替代方案是把 RU-04 至 RU-11 合成一个大提交。
- `evidenceFileClass.ts` 的移动放在 RU-11，过渡守护不需要登记例外；RU-08 只原地改 `splitNameTokens`，不在钉住范围内。

**Test 窗口**：只在 RU-15 之后、宿主重建 dist 时考虑，用于确认真实环境中严格链与台账的行为。引擎本身的正确性全部由总控自验。

---

