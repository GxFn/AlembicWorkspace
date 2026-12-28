# U2 现有脱敏引擎的机制与它们解决的问题（2026-10-23）

- 对象：AlembicAgent HEAD `1d03823`。脱敏源码最后一次改动是 `125a125`，此后 HEAD 没有再动 `src/agent/utils/Redaction.ts` 与 `src/agent/utils/redaction/`（`git log -- src/agent/utils/Redaction.ts src/agent/utils/redaction/`）。
- 性质：统一重构前的只读审查。没有改动 AlembicAgent 中任何受 git 跟踪的文件，没有做 git 写操作，也没有运行 build/check/smoke。
- 实测方式：用 `git archive HEAD` 解到 `<workspace>/AlembicAgent/tmp/u2-engine-probe-20261023`（另有一次 `…-20261023b`），`node_modules` 软链到主检出，`AlembicCore` 经 `tmp/AlembicCore` 软链解析。一次性探针用 `npx vitest run <探针> --maxWorkers=1 --silent=false` 运行（Node v24.19.0，vitest 4.1.6），两个快照目录用完都已删除。探针输出摘录见附录。
- 路径口径：`src/…`、`test/…` 相对 `<workspace>/AlembicAgent`；台账文件用 `<workspace>/wakeflow-ledger/…`。
- 用户决定（2026-10-23，原话）：“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么，你没有信心完成一份更完美的版本么，历史信息作为备注和文件保存，不要再代码库里做多版本”。总控解读（待用户确认）：代码库内不再保存或运行旧版本；“文件”指台账里的历史规则备注，以及一次性从 git 历史推导、存为测试数据的回归样本（只存输入和应遮位置，不存旧代码）；新版本相对旧版本的有意差异（主要是修误伤）逐条列出，交用户确认。
- 输入材料：
  - 源码 `src/agent/utils/Redaction.ts` 与 `src/agent/utils/redaction/` 下 7 个文件，以及全部脱敏测试与夹具；
  - 设计 `<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-design-2026-10-19.md`；
  - 审计 `audit-round3-votes.json` 至 `audit-round8c-votes.json`，其中含脱敏条目的是第 4 轮 RED-P2、第 5 轮 RED-P1/P3a/P4a、第 6 轮 RED-P3a2、第 8c 轮 RED-P4b4 与 RED-P4e2，第 3 轮只注明“脱敏另由脱敏设计处理”；
  - 超线性排查 `<workspace>/AlembicAgent/tmp/ctl/sweep-partial.json`，基于 HEAD `3726766`，与 `1d03823` 的脱敏文件相同；
  - `checkpoint-2026-10-12.md` 第 312–328 行与 `decisions.md` 第 4 节第 18 问，用来核对哪些已知问题还没有修。

分类口径，全文统一：

- **【对齐专属】**：只因“不得比任一旧版本少遮”或“与旧版本逐字符对齐”才存在。单一版本下，问题本身消失。
- **【固有】**：脱敏本身就有的问题，单一版本下仍须解决。
- **【混合】**：解决的是固有问题，但实现方式被多版本机制绑住，需要改造后保留。

---

## 1. 结论摘要

1. **规模。** 脱敏源码共 10,089 行（`wc -l`）。按函数行区间累加估算，约 4,300 行（±10%）只为多版本对齐存在，见第 6 节。测试与夹具共 10,291 行，其中约一半以“四个历史版本”为判据。
2. **生产路径。** 现在每次调用都走同一条路径：
   - 四个冻结版本各跑一次；
   - 输出与原文不同的版本，再各做一次带来源的追踪重放和自检；
   - 跑 T1 检测器，按位置渲染；
   - 整轮重跑来确认不动点。

   阶段 1 的黑盒对齐（`hiddenSpans.ts` 全部，加上 `legacyFloor.ts:260-750`）在 src 中没有调用者，生产路径不可达（见 3.4）。
3. **多版本并集真正提供的是“补 v3 的泄漏”，同时也带来误伤。**
   - 补漏：探针显示，L-01（`JWT_SECRET=!…`）、L-13（`Pa(ss)word`、`${DB_PASS:-…}`）、L-14（DSN 尾段）、L-15（PEM 吞键名）这几类，冻结 v3 漏掉，门面靠 v0/v1/v2 遮住。失败目录 151 行中，有 59 行含“只有早期版本遮住”的字符，共 624 个。
   - 误伤：本仓库自己的 src 语料（290 个文件，没有真实凭据）中，门面与冻结 v3 不同的有 18 个文件、58 行。已查看的 40 行里，38 行来自早期版本并集，例如 `const validationToken = [redacted]});`、`function f(token: [redacted] boolean {`。
   - 所以“归一为最新版本”不能等于“冻结 v3 + T1 + T3”。补漏那一侧必须改写成显式规则，否则就是泄漏回退；误伤那一侧正是要交用户确认的有意差异（见第 4 节）。
4. **底层病根是“规则串行改写、组合不单调”**（设计 3.4 第 4 条）。追踪重放、缺口铺排、级联触发前缀、来源路径的种子与两遍底线、重放共享，都是在补偿这个病根。
   - 现有 T1 检测器（`detectors.ts`）和 T3 扫描器（`sourcePolicy.ts`）已经是正确的形态：所有规则在同一份原文上产出区间，取并集，只渲染一次。
   - v3 的关键字与 JSON 规则只以“替换链”的形式存在（冻结副本与重放副本各一份），需要改写成同一种区间检测器。
5. **固有问题的现有实现里，值得留下的不少**：
   - 载体解码并保留来源：`decodeLiteral`、`sourceRangeOf`；
   - 载体内的换行结构：`analyzeStructure`；
   - 原子标记：`markerCores`、`expandAtomicMarkers`；
   - 转义单元与定界引号：`expandEscapedQuotes`、`lexQuoteTokens`；
   - 整篇骨架失败即关；
   - T1 表与线性扫描技术：`DetectorScratch`、`BraceResolver`、引号位置索引、合并预过滤；
   - T3 扫描器。
6. **本次复核或新发现、在 HEAD 上仍然存在的缺陷**（详见第 7 节）：
   - 工具截断说明前有换行时，截断前缀 token 与 URL 口令原样输出（RED-P4b4 中，探针在 HEAD 复现）。
   - T1 遇到未闭合引号、或超过 4096 字符窗口的值时“失败即开”，值原样输出（探针新证据）。
   - T3 secret-bearing 遮 JSON 数字或布尔值时写出不带引号的 `[redacted]`，JSON 失效（本次新发现，未经第二票）。
   - 门面在 14 个调用点丢弃报告，失败即关事件在生产中不记日志（本次发现，未经第二票）。
   - 已知的平方级扫描（冻结 v2/v3 的 `JSON_STRING`、v3 裸赋值放行重扫、`decodeLiteral` 全文 `indexOf`、`collectStructure` 越界扫描）：前两项随冻结副本删除，后两项的修法要带进新实现。
7. **性能**（负载机，只看量级）：src 语料上，门面 415 ms，冻结 v3 单跑 150 ms，T1 单跑 8 ms。无检测器的底线（四版冻结、重放、渲染、确认轮）为 399 ms，约占门面时间的 96%；冻结 v3 单跑只占约 36%。

---

## 2. 机制总表

| # | 机制 | 位置 | 解决什么问题 | 分类 | 现有缺陷（证据） | 去向 |
|---|---|---|---|---|---|---|
| M1 | 门面与按来源入口 | `Redaction.ts:45-92` | 14 个调用点的签名不变；台账带来源上下文 | 【固有】 | 报告被丢弃（3.1） | 保留，改造报告出口 |
| M2 | 四个冻结副本 | `frozenBaselines.ts:31-639` | 定义“历史版本遮住了什么”（不变量 S） | 【对齐专属】 | v2/v3 `JSON_LITERALS` 平方级（`:102`、`:237`）；v3 放行重扫平方级（`:384`）（sweep，两票确认） | 删除；v3 规则语义改写为检测器 |
| M3 | 追踪重放与运行时自检 | `trackedReplay.ts:36-43`、`:62-67`、`:172-252`、`:380-1039` | 求每个版本精确遮住的输入位置 | 【对齐专属】 | 照抄 M2 的两处平方级（`:380/388`、`:784`）；`decodeLiteral` 全文 `indexOf`（`:296`，RED-P4a3，修法暂存未落地） | 删除 |
| M4 | 载体解码并保留来源 | `trackedReplay.ts:49-60`、`:69-170`、`:254-319` | 把载体内层的检测位置映射回原文 | 【混合】 | `:296` 同上 | 改造保留，作为“解码视图” |
| M5 | 载体重编码 | `trackedReplay.ts:321-378` | 逐字节复现版本的 `JSON.stringify` | 【对齐专属】 | — | 删除 |
| M6 | 缺口（版本合成文本） | `trackedReplay.ts:1041-1073` | 渲染时沿用历史替换文本 | 【对齐专属】 | — | 删除 |
| M7 | 载体换行结构 | `trackedReplay.ts:1075-1226` | 载体内转义换行算结构（D3 子项），保证行数 | 【固有】 | `collectStructure` 越过行区间找引号，平方级（`:1150-1156`，RED-P4a4，未修） | 改造保留 |
| M8 | 阶段 1 黑盒对齐 | `hiddenSpans.ts` 全部；`legacyFloor.ts:260-750` | 从版本输出反推被遮位置 | 【对齐专属】 | 生产不可达；`placePieces` 两处与 `markRange` 超线性（sweep render，低） | 删除 |
| M9 | 版本位掩码并集 | `legacyFloor.ts:817-823`、`:868-878`、`:974-980`、`:1161-1315` | Floor = 四版本位置之并 | 【对齐专属】 | — | 删除 |
| M10 | 重放失配时整行遮蔽 | `legacyFloor.ts:893-972` | 重放与冻结输出不一致时失败即关 | 【对齐专属】 | — | 删除 |
| M11 | 检测器挂点 | `legacyFloor.ts:1026-1159` | 检测区间在原文上与底线取并、不串接 | 【混合】 | 其中“底线已覆盖”跳过与“保留触发前缀”是对齐专属 | 改造为纯并集 |
| M12 | 级联触发前缀 | `legacyFloor.ts:1003-1024` | 让 v0/v1 的跨轮级联照常发生，A 在门面层成立 | 【对齐专属】 | 级联是误伤来源之一（RED-P4e2 记录的 4 行） | 删除 |
| M13 | 不动点多轮 | `legacyFloor.ts:94`、`:1483-1510` | 幂等 | 【混合】 | 每个被改写的文本至少整跑 2 轮，探针显示有的要 3 轮 | 改为构造性幂等，确认轮去留待定 |
| M14 | 整篇骨架回退 | `legacyFloor.ts:505-515`、`:880-891`、`:1452-1464` | 换行数不守恒时失败即关 | 【固有】 | — | 保留 |
| M15 | FloorReport | `legacyFloor.ts:101-252` | 只含计数与种类的诊断 | 【混合】 | 30 个字段约 20 个只与版本或对齐有关；门面丢弃报告 | 精简改造 |
| M16 | 重放共享 | `legacyFloor.ts:813-861`、`:1326-1340` | 来源路径两遍底线共用第一轮 | 【对齐专属】 | 计数测试只钉原文上的重放（RED-P4e2） | 删除 |
| M17 | 原子标记与词表识别 | `render.ts:72-129` | 幂等；输入里已有的标记原样保留 | 【固有】 | 词表识别有 4 处副本（3.9） | 保留，单源化 |
| M18 | 换行结构记号的扩展与放回 | `render.ts:131-151`、`:273-288`、`:812-828` | 被遮区间内按原序放回换行，只暴露个数 | 【固有】 | — | 保留 |
| M19 | 转义单元与定界引号 | `render.ts:153-178`、`:489-572`、`:684-737` | 载体 JSON 仍然合法、引号不错位 | 【混合】 | “值内部引号”按历史版本遮蔽判定（`:684-692`） | 改造：边界由检测器给出 |
| M20 | 缺口铺排 | `render.ts:39-46`、`:180-477`、`:655-680`、`:775-811` | 版本一致处与 HEAD 逐字相同（台账哈希稳定）；复用纯合成文本 | 【对齐专属】 | 顺带承担一项固有需求：JSON 非字符串值要写带引号的标记 | 删除，把这项需求移交检测器 |
| M21 | 新标记回退渲染 | `render.ts:812-828` | 写 `[redacted]`、保留首尾定界引号、放回换行 | 【固有】 | — | 保留，成为主路径 |
| M22 | T1 检测器表 | `detectors.ts` | 高置信格式层 | 【固有】 | 截断换行、失败即开、性能等（第 7 节） | 保留，修缺陷 |
| M23 | T3 规则与扫描器 | `sourcePolicy.ts:116-1423` | 按来源追加 | 【固有】 | 覆盖残缺；JSON 失效（第 7 节） | 保留，修缺陷 |
| M24 | 按来源合并路径 | `sourcePolicy.ts:1425-1727` | 在不单调的底线上构造性地保证 A | 【对齐专属】 | `provenanceRerun` 额外开销 5.2–9.0 个 HEAD；日志口径错（RED-P4e2） | 删除，改为单趟并集 |
| M25 | `[redacted-unaligned]` | `legacyFloor.ts:97` | 失败即关的整行标记 | 【固有】 | — | 保留：骨架回退要用，已落盘的内容也会带它 |
| M26 | 测试期 oracle 与基线夹具 | `test/fixtures/redaction-baselines/*`、`test/fixtures/redaction-catalog/{trackedReplay,legacyRegressionOracle}.ts` 等 | 机械判定 S | 【对齐专属】 | RED-P1 曾指出 oracle 豁免过宽，后已收窄 | 替换为回归样本 |

---

## 3. 逐机制分析

### 3.1 门面（M1）`src/agent/utils/Redaction.ts`

- **做什么。**
  - `redactDeveloperText`（`:50-52`）走未知来源底线。
  - `redactDeveloperTextInContext*`（`:71-92`）在未知来源底线之上按来源追加 T3。
  - 两者共用 `unknownSourceFloorOptions()`（`:45-47`，恒为 `{}`），所以 A 的比较对象一致。
- **为什么是固有需求。**
  - `config/layer-contract.json:80` 把 `processEvents.ts` 的运行时导入限定为只有 `Redaction.ts`。
  - 台账哈希规范经 `EvidenceLedgerStore.ts:369`（append）与 `:460`（freshness 重算）都走注入的 redactor。门面签名与来源上下文是消费端契约。
- **缺陷：报告被丢弃。**
  - `redactDeveloperTextWithReport`（`:60`）在 src 中没有调用者。grep 结果：src 里只有 `ProductionEvidenceLedgerAuthority.ts` 用带报告的入口。
  - 门面的 14 个直接调用点（`processEvents.ts` 9 处、`AgentRuntime.ts` 4 处、`HookSystem.ts` 1 处）都只拿文本。`Redaction.ts:21` 注释写的“16 个调用点”已过时。
  - 台账侧只在 `path==='merged'` 或有跳过时记 debug，而且只记 `report.kinds`（`ProductionEvidenceLedgerAuthority.ts:179-205`）。
  - 结果是 `render-skeleton`、`fixpoint-cap`、`detector-window-exceeded` 这些失败即关或降级事件，在开发者事件通道上从不进日志，与仓库规则“任何运行时分叉、fallback、降级……都必须打印……诊断事件”不符。
  - 本次发现，中，未经第二票。
- **其他。**
  - `redactDeveloperTextInContextWithProvenance`（`:87-92`）只给测试 oracle 用。单一版本下渲染只有一轮，渲染器自己就能给出来源表，这个入口可以保留为测试接缝，也可以并入测试工具。
  - 门面与底线路径都没有 try/catch（`Redaction.ts:50-92`、`legacyFloor.ts:1483-1510`）。规则实现若抛出异常，会直接抛给 `processEvents` 与台账。现在看不到能抛出的路径（正则都是常量，`JSON.parse` 都有守卫），所以只记为设计点：单一版本是否加一层“整篇骨架失败即关”的外壳，待定。

### 3.2 冻结副本（M2）`frozenBaselines.ts`

- **做什么。** v0 `246055e`（`:39-48`）、v1 `1b394ce`（`:59-75`）、v2 `d113986`（`:83-167`）、v3 `b60a61e`（`:173-634`，放在 namespace 里，`:639` 取别名）的逐字节副本。文件头 `:1-29` 写明“禁止修改”，`test/redaction-legacy-floor.test.ts:214-258` 用黄金摘要与 git blob 比对。
- **问题本质。** 它定义了不变量 S 里“历史版本遮住了什么”，属于【对齐专属】。单一版本下不再运行旧版本，这份定义随之退出；历史语义按总控解读改存为“输入 + 应遮位置”的样本。
- **但 v3 的规则语义就是“最新版本”的主体，必须改写后保留**（逐项见第 5 节）：
  - 键分类：`classifyKey`（`:462-467`）、`hasCompoundSecretWords`（`:449-456`）；
  - 分隔符排除 `==`、`=>`、`::`（`SEPARATOR`，`:203`）；
  - 标识符键的线性写法（`TEXT_KEY`，`:198`）；
  - 类型注解、case 标签、三元表达式的判定（`:585-604`）；
  - 复合键的字面量判定（`:611-629`）；
  - 敏感键下的 JSON 容器（`:484-527`）；
  - PEM（`:228-229`、`:529-575`）；
  - URL userinfo（`:235-236`）；
  - 截断引号值（`UNTERMINATED_ASSIGNMENT`，`:219-222`）。
- **不得带进新实现的写法**（sweep 两票确认）：
  - `JSON_LITERALS` 没有 `(?<!\\)` 起点限制（`:102`、`:237`，在 `:131`、`:333` 使用）。大量 `\"` 且没有闭引号时平方级，门面 16 倍输入约 1 秒，每 4 倍增长 15–17 倍。
  - v3 的 `replaceAssignments` 在放行时只跳过键名、回头重扫（`:384`）。长的无空白段上平方级，每 4 倍增长约 14.4 倍。
  - 这两处在旧 HEAD 上就已存在（`decisions.md` 第 18 问），用户决定后第 18 问已失效。
- **v3 自身的已知泄漏面，单一版本必须修掉，不能照抄**（设计 3.1、3.2；第 4 节有探针）：
  - 守卫 `/^[=<>!|]/`（`:408`）放过 `JWT_SECRET=!…`（L-01）；
  - 值字符类 `[^\s"',;{}\[\]()]+`（`:216`）遇到括号就截断（L-13）；
  - URL 规则先于裸值规则执行（`:345-346` 早于 `:365`），DSN 尾段露出（L-14）；
  - PEM 正文字符类吞掉下一行的键名（L-15）；
  - logfmt 中的引号错位（V5-1）。

### 3.3 追踪重放（M3–M7）`trackedReplay.ts`

拆成四部分看。

**(a) 重放与自检（M3，【对齐专属】）**

- 内容：
  - `replay246055e`、`replay1b394ce`、`replayD113986`、`replayB60a61e`（`:415-952`）把规则逐条抄成带来源的拼接；
  - `trackedReplace`、`trackedReplaceAssignments`（`:202-230`、`:771-801`）；
  - `replayTracked` 自检“重放文本 === 冻结输出”（`:988-1005`）；
  - `visibleFromTracked`、`hiddenFromTracked`、`exactHidden`（`:1008-1039`）。
- 只为求“某个版本遮了哪些输入位置”而存在。单一版本的规则直接产出区间，位置是第一手结果，不需要从替换链里反推。
- 缺陷：
  - 照抄了 M2 的两处平方级（`:380/388`、`:784`，sweep 两票确认）；
  - `decodeLiteral` 的全文 `indexOf`（`:296`）让密集短字面量的重放平方级（RED-P4a3）。修法在 `tmp/review-patches/RED-P4a3-paused.patch`：改为只在字面量内部逐字符查找。没有落地。
- 去向：删除。

**(b) 载体解码并保留来源（M4，【混合】）**

- `Segment`、`Tracked`、`TrackedBuilder`（`:49-170`），`segmentIndexAt`（`:80-93`），`sourceRangeOf`（`:255-276`），`ESCAPE_TABLE` 与 `decodeLiteral`（`:278-319`）。
- 解决的是固有问题：工具结果常被 JSON 甚至二次 JSON 包裹，例如 `{"stdout":"…"}`。在内层解码后的文本上识别凭据，再把命中位置映射回外层原文。
- 解码字符继承整个转义序列的来源区间，所以 `\u0041` 这类非规范编码解码后仍按“可见”处理，映射回去时会覆盖整个转义序列，不会切开它。
- 单一版本下，这正是“解码视图 + 偏移映射”的现成实现：
  - 留下 `decodeLiteral`，换上 RED-P4a3 的有界查找；
  - 留下分段表示与 `sourceRangeOf`；
  - 去掉 `Emitter`、替换回调等只为重放服务的部分。

**(c) 重编码与缺口（M5、M6，【对齐专属】）**

- `escapedForm`、`ESCAPE_SCAN`、`encodeLiteral`（`:321-378`）只为逐字节复现 v2/v3 的 `JSON.stringify`。
- `Gap`、`gapsFromTracked`（`:1045-1073`）只为让渲染器复用版本写过的替换文本。
- 按位置渲染不重编码：标记文字不含需要转义的字符，定界引号取自原文。所以两者都删除。

**(d) 载体换行结构（M7，【固有】）**

- `analyzeStructure`、`collectStructure`、`jsonDocumentRanges`、`StructureToken.level`（`:1075-1226`）。
- 只在真正的 JSON 载体里，把解码后是换行的转义序列当作结构；纯文本里双引号串中的 `\n` 是内容。被遮区间内按原序放回这些换行，只暴露换行个数（D3 子项，修 M-12 的行数漂移；RED-P4a2 把范围收紧到真正的 JSON 文档）。
- 单一版本仍需要它：台账切片按行定位，解码后的行数也被消费。
- 缺陷：
  - `collectStructure` 在行区间内用全局正则从 `from` 起 `exec`，失败时越过 `to` 找下一个双引号（`:1150-1156`）。`'[1]\n'×N` 后接带引号的文本时，门面约为 v3 的 460–707 倍（RED-P4a4，`checkpoint-2026-10-12.md:318`）。未修。新实现要把扫描限定在 `[from, to)` 内。
- 设计待定：检测用的载体口径与结构口径不一致。
  - v2/v3 对任何可被 `JSON.parse` 的双引号串都解码检测（`frozenBaselines.ts:131-140`、`:333-342`）；
  - 结构只认 JSON 文档或整行（`:1202-1226`）。
  - 单一版本要明确两者是否统一，见第 8 节。

### 3.4 阶段 1 黑盒对齐（M8）`hiddenSpans.ts` 与 `legacyFloor.ts:260-750`

- **做什么。**
  - 用 `T_ABS`/`T_SUB` 两种标记词法（`hiddenSpans.ts:37-39`、`:229-289`）把版本输出切成保留段与合成段；
  - 夹逼放置（`placePieces`，`:532-611`）；
  - 求超集与子集（`:1076-1230`），带边界修剪 R-Q（`:977-995`）和非规范载体守卫（`:736-741`、`:1062-1073`）；
  - `floorOnce`、`patchOnto`、后置自检（`legacyFloor.ts:320-709`）。
- **可达性。** `applyAlignmentFloor`（`legacyFloor.ts:715-750`）在 src 里没有调用者（grep `applyAlignmentFloor|floorOnce|hiddenSuperset|alignToInput`，命中只在 `legacyFloor.ts` 内部）。文件头 `:30-32` 也写明它“不再被门面调用”，只作回退与测试对照。
- **分类。** 【对齐专属】，整体删除。
- **缺陷。** `placePieces` 的 `lastIndexOf`（`:589`）、`indexOf`（`:562`），以及 `supersetFromAlignment` 的重叠 `markRange`（`:1103-1105`）都超线性。sweep render 已确认，判低，因为生产不可达；删除后不再存在。历史缺陷 RED-P1 指出 R-Q 修剪与 D3 冲突，同样随删除消失。
- **可移出的通用件。**
  - `REDACTION_MARKERS`（`:25-33`）是封闭词表数据；
  - `splitLines`（`:169-181`）按每个 `\r`、`\n` 字符分行（`\r\n` 算两次），`legacyFloor` 的骨架回退要用。

### 3.5 底线编排 `legacyFloor.ts`

**M9 版本位掩码并集（【对齐专属】）**

- `REPLAY_PRIORITY`（`:869`）、`REVISION_BIT`（`:975-980`）、`RevisionReplay`、`replayRevision`（`:817-823`、`:1235-1253`）、`versionRoundBase`（`:1260-1315`）、`markHiddenByTracked`（`:1178-1232`）。
- 位掩码低 4 位是版本，第 16 位是检测器；`hidden` 由位掩码派生（`:1384-1416`）。
- 单一版本下只剩“检测器区间的并集”，不需要按版本分位。删除。

**M10 重放失配时失败即关（【对齐专属】）**

- `mismatchLines`、`differingLines`、`maskLinesWithOrigin`（`:893-972`），以及 `replay-mismatch`、`replay-skeleton` 两种事件。
- 前提是重放可能与冻结版本不一致。没有重放，这条失败即关路径就没有触发源。删除。

**M11 检测器挂点 `applyDetectors`（`:1026-1159`，【混合】）**

- 固有部分，保留：
  - 区间在本轮原文上计算、取并集、不串接；
  - 区间完全落在已有标记上时精确跳过（`:1082-1102`，计 `already-masked`）；
  - 按规则 id 计命中数（`:1103-1106`）；
  - sink 只收计数事件（`:1055-1062`）。
- 对齐专属部分，删除：
  - “底线已覆盖”的跳过（`:1107-1127`，只看低 4 位）：目的是在底线已经遮住时让输出与上一包逐字相同，避免台账哈希无谓变化；
  - 保留级联触发前缀、把区间切成多段（`:1063-1072`、`:1128-1153`）；
  - `keepTriggers` 参数（`:1050`）。

**M12 级联触发前缀（`:1003-1024`，【对齐专属】）**

- v0/v1 的值字符类包含 `[`、`]`，所以上一轮写出的 `[redacted]` 加上紧跟的短尾，会在下一轮凑够 8 个字符被继续遮住。
- 检测区间若吞掉“关键字 + 分隔符”，下一轮的级联就会丢失，有检测器的门面反而少遮。为了让 A 在多轮门面上成立，才要保留触发前缀。
- 单一版本只渲染一次，A 由“同一原文上的区间并集”直接成立，这层补丁可以去掉。
- 级联本身还是误伤来源：RED-P4e2 复算的 4 行“无法归因”，就是冻结版本在后续轮里压在 T3 标记上的级联多遮，`case` 被吞，`}`、`{` 被遮成 `[redacted]`。

**M13 不动点（`MAX_FLOOR_ROUNDS = 8`，`:94`；`runReplayFloor`，`:1483-1510`，【混合】）**

- 幂等是固有需求：台账 seed 与 freshness 会对已脱敏内容再脱敏，必须是空操作。
- 现在靠“整轮重跑到不再变化”来保证，因为 v0/v1 在标记上会级联，单趟不幂等。
- 探针：src 语料 290 个文件里，轮数分布是 1 轮 263 个、2 轮 19 个、3 轮 8 个；失败目录 151 行里，1 轮 14 行、2 轮 133 行、3 轮 4 行。凡是有改动的文本至少整跑 2 轮，3 轮的就是级联。
- 历史缺陷：RED-P1 曾在 `d0462bf` 触顶失去幂等，已在 `dbc078f` 修好。
- 单一版本做法：
  - 用原子标记加“标记内不起新值”保证构造性幂等；
  - 性质测试覆盖全部语料与模糊；
  - 运行时是否保留一轮确认（代价约为被改写文本的 1 倍，收益是兜住任何检测器的非幂等缺陷），待定，见第 8 节。

**M14 整篇骨架回退（【固有】）**

- `countLines`（`:880-891`）、`skeleton`（`:506-515`）、`maskLines`（`:466-503`）、`render-skeleton`（`:1452-1464`）。
- 渲染后换行数与输入不同时，按行定位已不可能，整篇退回输入的换行骨架，每个非空行写 `[redacted-unaligned]`。
- 现在的正常规则下恒为 0：测试 `redaction-legacy-floor.test.ts:589`、`redaction-render.test.ts:474` 断言过；探针中两份语料的 `renderSkeletons` 也都是 0。
- 单一版本要留作防御性失败即关。

**M15 FloorReport（`:101-252`，【混合】）**

- 共 30 个字段。
- 只属于对齐路径：`patchedRuns`、`wholePieceMasks`、`absorbedMasks`、`untrustedLineMasks`、`wildLineMasks`、`guardedLines`、`newlineMismatches`、`unalignedLines`、`skeletonFallbacks`，以及 `alignment-fallback` 等事件种类。
- 只属于版本：`residualChars`、`residualByBaseline`、`hiddenByBaseline`、`floorChars`、`replayMismatches`、`replayMismatchLines`、`tiledRuns`、`impureSynths`。
- 固有可观测项，保留：`rounds`、`fixpointReached`（若保留确认轮）、`detectorChars`、`detectorSpans`、`detectorHits`、`detectorEvents`、`renderSkeletons`、`restoredTokens`、`fallbackRuns`（改名为写标记的段数）、`verbatimRuns`、`kinds`。
- 缺陷：门面丢弃报告（3.1）。

**M16 重放共享（`FloorReplayShare`、`FloorRoundBase`、`createFloorReplayShare`，`:813-861`、`:1326-1340`，【对齐专属】）**

- 只为 `sourcePolicy` 合并路径在同一原文上跑两遍底线时省掉一轮四版本重放。
- RED-P4e2 指出计数测试只钉住原文上的重放，没有钉住 `FloorRoundBase`。
- 随 M24 一起删除。

### 3.6 渲染 `render.ts`

- **M17 原子标记（【固有】）**
  - `CORE_SUFFIXES`（`:72-80`）、`coreMarkerLengthAt`（`:83-94`）、`markerCores`（`:97-110`）、`expandAtomicMarkers`（`:113-129`）。
  - 被遮区间触到原有的完整标记时，把整个标记并入；只由标记组成的区间原样输出（`:770-774`）；原样步不跨过标记（`:738-741`）。
  - 这是幂等与“再脱敏已脱敏内容”的基础，原样保留。
- **M18 换行结构（【固有】）**
  - `expandStructureTokens`（`:131-151`）保证区间边界不切开转义序列。
  - `structureTokensIn`（`:273-288`）与新标记路径按原序放回换行（`:824-827`）。
  - 保留。
- **M19 引号与转义单元（【混合】）**
  - 固有部分，保留：
    - `expandEscapedQuotes`（`:157-178`）保证奇数长度反斜杠串加引号这个转义单元不被切开，否则载体 JSON 失效；
    - `lexQuoteTokens`（`:489-556`）与首尾定界引号保留（`:558-572`、`:813-828`）。
  - 对齐专属部分：`isInteriorQuote`（`:684-692`）用“某个历史版本把引号簇两侧都遮住”来判定引号在值内部，依赖 `baselineMaskOf`（`:658-680`）。单一版本下，值的边界由检测器给出（区间本来就不含定界引号），这一判定应改为由区间边界决定。
- **M20 缺口铺排（【对齐专属】）**
  - `GapSet`（`:43-46`）、`SynthShape`、`escapeLevel`、`analyzeSynth`（`:182-256`）、`missingTokens`（`:297-315`）、`candidatesByStart`、`tile`（`:334-477`），以及主循环的铺排分支（`:775-811`）。
  - 作用：被遮区间若能用某个版本自己写过的“纯”替换文本精确铺满，就沿用它。这样版本一致处与 HEAD 逐字相同，台账哈希不动，`"[redacted]"` 的合成引号也得以保留。
  - 历史缺陷：RED-P4a 的高级别缺陷，混合换行的多重集差把整篇推向骨架，由 `125a125` 按层级分槽修好，就出在这里。删除后不复存在。
  - **它顺带承担了一项固有需求：标记形态要跟随语法位置。** 探针：`{"password": 12345678}` 经门面得到 `{"password": "[redacted]"}`，二层载体得到 `\"[redacted]\"`，引号都是 v3 合成后经铺排复用的。删掉铺排后，这项需求必须移交检测器：JSON 非字符串值与容器值的标记带引号，并按载体深度转义。`escapeLevel`（`:196-205`）里“每深一层反斜杠翻倍”的知识可以复用。
- **M21 新标记回退（`:812-828`，【固有】）**
  - 写 `[redacted]`，保留首尾定界引号，放回结构换行，不做等长占位。
  - 单一版本下这就是主路径；标记文字改为来自检测器的区间。
- **来源表 `Output.origin`（`:574-605`）**：测试 oracle 用，可保留为测试接缝。

### 3.7 T1 检测器（M22）`detectors.ts`，【固有】

- **结构合理，可以整体保留**：
  - 规则写成数据，带正反例，构建期校验（`validateDetectorTable`，`:2698-2774`）；
  - 合并预过滤只扫一遍全文（`presentRules`，`:2592-2625`）；
  - 每次调用私有的扫描上下文（`DetectorScratch`，`:676-1099`）：花括号配平器（`BraceResolver`，`:454-607`）、URL 授权段读法记忆（`authorityChain`，`:724-873`）、引号与换行位置索引（`:1013-1098`）；
  - 不抛异常的 JWT JSON 判定（`isJsonObjectBytes`，`:1571-1655`）；
  - gitleaks 式边界（`:186-256`）；
  - auth-param 与 Cookie 列表整段一个标记（`ListCover`，`:2065-2079`）；
  - 纯引用占位跳过（`:333-338`）。
- **与多版本耦合、需要改动的地方**：
  - 事件种类 `trigger-kept`、`floor-covered`（`:111-116`）及文件头 `:5-20` 中关于底线的口径，随 M11、M12 删除。
  - `google-api-key` 规则写 `[redacted-api-key]`（`:1364-1373`、`:1203`），而 v0–v3 对 `AIza…` 写 `[redacted-google-api-key]`；现在因为缺口优先级 v3 先于检测器，输出的是后者。单一版本选哪一个，会影响台账哈希与 `evidence.get` 按种类的计数，待定。
- **缺陷**（第 7 节）：
  - 换行分隔的截断说明不识别（`truncationFollows`，`:311-323`）；
  - 未闭合引号或窗口触顶时失败即开（`quotedValue`，`:1941-1966`，调用方在 `:2122-2138`、`:2296-2317`）；
  - Cookie 后紧贴头名的方向没有截断；
  - 未闭合 URL 组内密集的“`[` + 非 ASCII”超过 8×；
  - URL 未闭合组回退遮到行尾（`:2480-2484`）；
  - 校验器用默认表核对反例（`:2764-2771`）；
  - 有 10 个放宽变异体存活。

### 3.8 T3 与按来源合并（M23、M24）`sourcePolicy.ts`

- **M23 规则与扫描器（【固有】）**
  - 规则表 `SOURCE_POLICY_RULES`（`:210-408`）；
  - 来源分类复用 `evidenceFileClass`（`:415-430`）；
  - 五个线性扫描器（`:461-1325`）：secret-bearing 每值、env 敏感键、curl -v 认证头、kubectl Secret 数据、netrc；
  - `mergeSpans`、`detectSourcePolicySpans`（`:1351-1423`）。
  - 这些都只产出值区间，不依赖版本，保留。
- **M24 合并路径（`runSourcePolicyFloor`，`:1580-1727`，【对齐专属】）**
  - 先跑一遍未知来源底线并取逐字符来源（`:1617-1623`），从中推出“种子”，即未知来源遮住的输入位置（`:1665-1666`、`:1689-1704`）；
  - 种子与 T3 区间在第一轮整段并入第二遍底线（`:1695-1712`），以此构造性地保证 A。原因是多轮底线对检测器集合不单调（级联）。
  - 另有两条快路径与稳定判定（`:1624-1684`）、`provenanceRerun`（`:1658-1663`）和重放共享。
  - 单一版本中，各规则在同一原文上产出区间、取并集、渲染一次：有来源时的区间 = 未知来源区间 ∪ T3 区间，A 直接成立。整段编排可以缩成一次并集。
  - `SourcePolicyPath` 的 `no-span`、`covered`、`merged`（`:1437-1442`）与 `seedChars`（`:1455-1456`）随之失去意义；保留 `sourceClass`、`ruleIds`、`ruleHits`、`skips`、`sourceChars` 即可。
- **缺陷**（RED-P4e2，两票确认）：
  - `provenanceRerun` 让台账入口额外开销 5.2–9.0 个 HEAD（中）；
  - `merged` 路径的日志一律写“appended redaction”，补跑条目也这样写（`ProductionEvidenceLedgerAuthority.ts:182-188`，低）；
  - secret-bearing 在自己声明的形态上仍露出取值（两条，低）。
  - 本次新发现：secret-bearing 的 JSON 一行扫描把数字或布尔值作为区间（`scanJsonLine`，`:786-797`），渲染写出不带引号的 `[redacted]`，JSON 失效。探针：`{"client_id":"[redacted]","port":[redacted],"enabled":[redacted],…}`，`validJSON=false`。低，未经第二票。
- **引擎外**：默认 profile 注入带来源的 redactor 后，宿主严格链的公开 capture 也随之改变（`ProductionEvidenceLedgerAuthority.ts:225-226`，RED-P4e2 中级）。这属于路由问题，在 HEAD 上仍然存在。

### 3.9 跨文件的封闭词表副本

| 位置 | 内容 |
|---|---|
| `hiddenSpans.ts:25-35` | `REDACTION_MARKERS` 与 `CORE_SOURCE` |
| `hiddenSpans.ts:200-208` | `CORE_SUFFIXES` |
| `render.ts:72-80` | `CORE_SUFFIXES`（同一份数据的第二个副本） |
| `detectors.ts:94` | `DetectorMarker`（子集） |
| `src/tools/runtime/handlers/evidence.ts:383` | `REDACTION_MARKER_SOURCE`，比词表宽，是 `\[(redacted(?:-[a-z]+)*)\]`。tools 层不能依赖 agent 层，`:380` 写明了理由 |

- 单一版本：agent 内收成一份；tools 层的副本保持独立，但要由测试钉住与词表一致。
- 守护：`test/redaction-legacy-floor.test.ts:260` 断言“脱敏源码里的标记字面量都属于封闭词表”。这条是固有要求，应迁到新测试。

### 3.10 固有问题与现有实现对照

下面这些问题在单一版本下仍要解决。

**1. JSON 与转义 JSON 载体内的识别**

- 现有实现：
  - v2/v3 对可解析的双引号串递归解码，深度不超过 8，超深时写 `[redacted-nested-value]`（`frozenBaselines.ts:316-342`）；
  - 运行时用解码时保留的来源把位置映射回原文（`trackedReplay.ts:290-319`）；
  - T1 用词法方式容忍载体（`detectors.ts:211-251`、`:2170`、`:2457-2459`、`:1941-1966`）；
  - T3 用 `scanJsonLine`（`sourcePolicy.ts:759-807`）。
- 缺陷：`decodeLiteral` 平方级；检测用的载体口径与结构口径不一致（第 8 节第 2 条）。
- 单一版本必须：在解码视图上检测、映射回原文；深度上限超出时失败即关。

**2. 载体内的渲染**

- 现有实现：
  - 转义单元不切开（`render.ts:157-178`），首尾定界引号保留（`:558-572`、`:813-828`）；
  - 由 v3 合成、经铺排复用的 `"[redacted]"`（`render.ts:775-811`）。
- 缺陷：T3 遮 JSON 原子值后 JSON 失效（探针 4）。
- 单一版本必须：标记形态跟随语法位置，JSON 非字符串值写带引号、按深度转义的标记；不重编码。

**3. 裸换行守恒**

- 现有实现：
  - 按字符计 `\r`、`\n`（`hiddenSpans.ts:169-181`、`legacyFloor.ts:880-891`）；
  - 被遮区间内按原序放回（`render.ts:824-827`）；
  - 不守恒时整篇骨架回退（`legacyFloor.ts:1452-1464`）。
- 缺陷：现有语料上为 0；历史缺陷 RED-P4a 已由 `125a125` 修好。
- 单一版本必须：保留“放回 + 自检 + 骨架”三件套。

**4. 载体内转义换行**

- 现有实现：`analyzeStructure`（`trackedReplay.ts:1103-1226`），放回时按载体层级分槽（`render.ts:297-315`）。
- 缺陷：RED-P4a4 越界扫描。
- 单一版本必须：保留，限定在区间内扫描。没有合成文本之后，按层级分槽这件事可以简化，只放回结构记号即可。

**5. 幂等**

- 现有实现：
  - 原子标记（`render.ts:113-129`、`:738-741`、`:770-774`）；
  - 跳过已在标记内的区间（`detectors.ts:2632-2634`、`legacyFloor.ts:1082-1102`、`sourcePolicy.ts:1504-1536`）；
  - 不动点多轮（`legacyFloor.ts:1483-1510`）。
- 缺陷：每个被改写的文本至少整跑 2 轮。
- 单一版本必须：构造性幂等，再加性质测试；确认轮去留待定。

**6. 确定性**

- 现有实现：
  - 没有模块级可变状态，每次调用新建扫描上下文（`detectors.ts:676-701`），全局正则每次另建实例（`:2651`）；
  - 输出就是台账哈希规范（`EvidenceLedgerStore.ts:369`、`:460`）。
- 缺陷：无。
- 单一版本必须：保持；规则一变即一次性 stale，这是预期行为。

**7. 封闭标记词表**

- 现有实现：`REDACTION_MARKERS` 与 4 处识别副本（3.9），词表闭合测试（`test/redaction-legacy-floor.test.ts:260`）。
- 缺陷：副本分散。
- 单一版本必须：单源化；继续识别已落盘内容里出现的全部 7 种标记。

**8. 失败即关**

- 现有实现：
  - 骨架回退（`legacyFloor.ts:1452-1464`）；
  - 截断值遮到文末（`frozenBaselines.ts:219-222`、`:480-499`）；
  - 超深载体（`:317-320`）；
  - 重放失配（M10，对齐专属）。
- 缺陷：T1 在未闭合引号、窗口触顶时失败即开（探针 3）；门面与底线没有异常兜底（3.1）。
- 单一版本必须：统一成失败即关，并计数；是否加外层异常兜底待定。

**9. FloorReport 可观测性**

- 现有实现：`legacyFloor.ts:101-252`；台账在 `ProductionEvidenceLedgerAuthority.ts:179-205` 只记 `kinds`。
- 缺陷：30 个字段约 20 个只与版本或对齐有关；门面丢弃报告。
- 单一版本必须：精简字段，给门面接上诊断出口。

**10. 截断输出**

- 现有实现：
  - T1 截断标记（`detectors.ts:259-326`、`:1222-1231`、`:2377-2388`）；
  - v3 的未闭合引号与容器（见第 8 项）；
  - PEM 缺少 END（`frozenBaselines.ts:228-229`）。
- 缺陷：换行分隔的截断说明不识别；未闭合的 Cookie 与 Digest 值失败即开。
- 单一版本必须：识别本仓库真实的截断说明格式（RED-P4b4 列出了 `router.ts:500`、`strip.ts:69`、`code.ts:2824`、`ContextWindow.ts:1621/1825`，本次没有逐个复核这些行号）；未闭合的值遮到行尾。

**11. 超长行**

- 现有实现，有界窗口：
  - `CONTEXT_WINDOW` 256（`frozenBaselines.ts:240`）、`MAX_ENCODED_DEPTH` 8（`:238`）；
  - `MAX_VALUE_SCAN` 4096（`detectors.ts:345`）、`TRUNCATION_WINDOW` 96（`:261`）、`SIMPLE_GROUP_SCAN` 64（`:397`）、`MAX_SCHEME_LENGTH` 40（`:2419`）；
  - `ENV_LINE_PREFIX_MAX` 256（`sourcePolicy.ts:150`）、`QUOTED_CONTINUATION_MAX_LINES` 64（`:852`）。
- 现有实现，记忆化：`BraceResolver`、`authorityChain`、引号与分隔字符位置索引。
- 缺陷：
  - 平方级：`JSON_STRING` 起点、放行重扫、`decodeLiteral`、`collectStructure`；
  - URL 组内密集“`[` + 非 ASCII”超过 8×；
  - 窗口触顶时失败即开。
- 单一版本必须：沿用“有界窗口或记忆化”的写法，用线性测试断言；窗口触顶时失败即关。

---

## 4. 多版本并集实际承担的安全覆盖，以及它的误伤

### 4.1 补 v3 漏洞的一侧：删除旧版本后必须用显式规则接住

探针输出，节选自附录 A：

| 输入（合成） | 冻结 v3 | 门面 | 遮住它的版本 |
|---|---|---|---|
| `JWT_SECRET=!SYNTHETICpw` | 原样 | `JWT_SECRET=[redacted]` | v0、v1、v2（L-01） |
| `password=Pa(ss)word1SYNTHETIC` | `password=[redacted](ss)word1SYNTHETIC` | `password=[redacted]` | v0、v1（L-13） |
| `PASSWORD=${DB_PASS:-SYNTHETICdefault}` | `PASSWORD=[redacted]{DB_PASS:-SYNTHETICdefault}` | `PASSWORD=[redacted]}` | v0、v1（L-13） |
| `password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb` | `password=[redacted][redacted]@db.example.com/SYNTHETICdb` | `password=[redacted]` | v0、v1、v2（L-14） |
| 截断 PEM 正文，下一行接 `password: SYNTHETICleak` | `[redacted-private-key]\n: SYNTHETICleak` | `[redacted-private-key]\n: [redacted]` | v0、v1、v2（L-15）；键名 `password` 仍被 v3 吞掉 |

- 失败目录 `test/fixtures/redaction-catalog/catalog.json` 共 151 行，其中 59 行有“只有早期版本遮住”的字符，共 624 个（`residualByBaseline`：v0 576、v1 588、v2 516）。
- 这是“最新版本”必须显式覆盖的范围。总控解读里的“一次性从 git 历史推导回归样本”，第一用途就是钉住这一侧。

### 4.2 误伤的一侧：交用户确认的有意差异来源

- 本仓库 src 语料 290 个文件、3,622,649 个字符。门面与冻结 v3 不同的有 18 个文件、58 行。
- 探针只打印了前 40 行。这 40 行中，2 行（`sourcePolicy.ts:326`、`:328` 的合成示例）来自 T1，其余 38 行来自早期版本并集；另外 18 行没有逐行查看。例如：
  - `function classifyFileTargetCandidate(token: [redacted] 'file' | …`（`PlanTracker.ts:927`，v2 类型注解）；
  - `const validationToken = [redacted]});`（`ProductionEvidenceLedgerAuthority.ts:331`，v0/v1 值字符类吞掉 `({`，括号失配）；
  - `'[redacted]' view.nameTokens…`（`evidenceFileClass.ts:296`，`return` 关键字被替换）；
  - `if (token =[redacted] undefined …`（`hiddenSpans.ts:371`，v2 把 `==` 当分隔符）。
- src 里没有真实凭据，所以这 58 行可视为误伤。这是推断，没有逐行核对每一处是否另有凭据含义。
- 这些属于 D2 接受过的代价。`test/Redaction.test.ts:212-269` 把其中一部分钉成了期望输出，单一版本落地时这些期望要改，并列入交用户确认的差异清单。

### 4.3 结论

单一版本的规则集应当是：

- v3 的语义（含它的误伤修复）；
- 加上对 L-01、L-13、L-14、L-15、V5-1 这几族的显式规则；
- 加上 T1 与 T3。

这几族规则的写法要避开 v0/v1“宽字符类、无条件遮蔽”的偶然覆盖，否则误伤会一起回来，例如 `Object.freeze({})` 被吞。哪些采用宽口径、哪些采用窄口径，是交用户逐条确认的取舍，属于 U3/U4 的范围，不在本文裁定。

---

## 5. 保留清单

### 5.1 原样或接近原样保留

| 文件 | 函数或数据 | 理由 |
|---|---|---|
| `render.ts` | `CORE_SUFFIXES`、`coreMarkerLengthAt`、`markerCores`、`expandAtomicMarkers`（`:72-129`） | 原子标记、幂等、再脱敏是空操作 |
| `render.ts` | `expandStructureTokens`（`:131-151`）、`firstTokenFrom`、`structureTokensIn`（`:258-288`） | 换行结构不被切开、按原序放回 |
| `render.ts` | `expandEscapedQuotes`（`:157-178`）、`lexQuoteTokens`、`leadingQuoteLength`、`trailingQuoteLength`（`:489-572`） | 载体合法性；引号转义单元不被切开 |
| `render.ts` | `Output`（`:574-605`）、`hasStructureIn`（`:611-618`） | 渲染输出与测试来源表 |
| `trackedReplay.ts` | `analyzeStructure`、`structurePositions`、`jsonDocumentRanges`、`parsesAsJsonDocument`、`StructureToken`（`:1075-1226`） | 载体换行结构；要带上 RED-P4a4 的区间限定修法 |
| `legacyFloor.ts` | `countLines`（`:880-891`）、`skeleton`（`:506-515`）、`UNALIGNED_MARKER`（`:97`） | 换行守恒自检与失败即关 |
| `hiddenSpans.ts` | `REDACTION_MARKERS`（`:25-33`）、`splitLines`（`:169-181`） | 词表数据、行表；迁到新模块 |
| `detectors.ts` | 规则表、`DetectorScratch`、`BraceResolver`、`isJsonObjectBytes`、边界与截断辅助、`presentRules`、`detectT1Spans`、`detectWithRule`、`validateDetectorTable` | T1 是固有能力，线性技术已经过三轮复查 |
| `sourcePolicy.ts` | `SOURCE_POLICY_RULES`、全部扫描器、`mergeSpans`、`detectSourcePolicySpans`、`classifyRedactionSource`、`sourcePolicyRulesFor`、`spansOutsideMarkers`、`countSourceChars`（`:116-1423`、`:1504-1578`） | T3 是固有能力 |
| `Redaction.ts` | `redactDeveloperText`、`redactDeveloperTextInContext` 的签名 | 消费端契约，以及 `layer-contract.json:80` 的约束 |

### 5.2 改造后保留

| 文件 | 函数 | 改造 |
|---|---|---|
| `trackedReplay.ts` | `Segment`、`Tracked`、`TrackedBuilder`、`segmentIndexAt`、`sourceRangeOf`、`ESCAPE_TABLE`、`decodeLiteral`（`:49-170`、`:254-319`） | 去掉 `Emitter` 与替换回调；`decodeLiteral` 采用 RED-P4a3 的字面量内有界查找；作为“解码视图 → 原文区间”的映射层，供检测器在载体内层运行 |
| `frozenBaselines.ts` 中的 v3 规则语义 | `classifyKey`、`keyWords`、`hasCompoundSecretWords`、`TEXT_KEY`、`SEPARATOR`、`isColonCodeContext`、`looksLikeTypeAnnotation`、`isLiteralBareValue`、`CODE_REFERENCE`、`CONFIG_LINE_*`、`TYPE_NAMES`、`findContainerEnd`、`pemContentBounds`、`URL_USERINFO`、`JSON_FIELD`、`JSON_CONTAINER_FIELD`、`UNTERMINATED_ASSIGNMENT`（`:186-633`） | 从替换链改写为“在原文或解码视图上产出区间与标记”的检测器。不照抄 `JSON_LITERALS` 无起点限制与放行重扫这两处平方级；补上第 4.1 节的几族泄漏；放行判定是否保留，要逐条交用户确认（误伤与泄漏是同一段文本的两种读法，见设计 3.3） |
| `legacyFloor.ts` | `applyDetectors`（`:1044-1159`） | 只保留“原文上并集、已在标记内则跳过、计数”；删掉“底线已覆盖”、触发前缀与 `keepTriggers` |
| `legacyFloor.ts` | `runReplayFloor`、`replayFloorOnce`（`:1318-1510`） | 缩成：检测器区间并集 → `expandAtomicMarkers` → 渲染 → 换行自检 → 骨架回退；确认轮去留待定 |
| `legacyFloor.ts` | `FloorReport`、`emptyReport`、`note`、`DETECTOR_EVENT_KINDS`（`:101-258`、`:986-1001`） | 删掉对齐与版本字段（见 M15）；新增“失败即开降级”的计数（见第 7 节）；补上门面的诊断出口 |
| `render.ts` | `renderByPositions`（`:625-835`） | 删掉铺排、`baselineMaskOf`、`isInteriorQuote`；标记取自检测器区间；定界引号由区间边界决定；JSON 非字符串位置写带引号、按深度转义的标记 |
| `Redaction.ts` | `redactDeveloperTextWithReport`、`…InContextWithReport`、`…WithProvenance` | 报告精简；门面调用方要能把失败即关事件送进日志（例如由 `processEvents` 侧接收报告） |
| `sourcePolicy.ts` | `SourcePolicyReport`、`applySourcePolicyFloor`（`:1437-1753`） | 合并路径改为单趟并集，路径枚举与 `seedChars` 删除 |

---

## 6. 删除清单

### 6.1 源码

| 文件 | 删除范围 | 约行数（估算） |
|---|---|---|
| `frozenBaselines.ts` | 整个文件 | 639 |
| `hiddenSpans.ts` | 除 `REDACTION_MARKERS`、`splitLines` 之外的全部：`T_ABS`/`T_SUB`、`lexMarkers*`、`buildYLines`、`placePieces`、`alignToInput`、`groupSuperset/SubsetRange`、`hiddenSuperset/Subset`、`hasNonCanonicalMarker`、`isGuardedLine`、`AlignerMutation` 等 | 约 1,220 |
| `trackedReplay.ts` | `BaselineRevision`、`BASELINE_REVISIONS`（`:36-43`）、`ReplayDivergence`（`:62-67`）、`Emitter`/`SourceEmitter`/`trackedReplace`/`keepGroupThenSynth`/`wholeSynth`/`keepWhole`/`breaksOf`（`:172-252`）、`escapedForm`/`ESCAPE_SCAN`/`encodeLiteral`（`:321-378`）、`JSON_STRING`/`replayLiterals`（`:380-413`）、四个 `replay*` 与 v2/v3 常量（`:415-952`）、`FROZEN`/`REPLAYS`/`frozenRedact`/`ReplayResult`/`replayTracked`/`visibleFromTracked`/`hiddenFromTracked`/`exactHidden`（`:954-1039`）、`Gap`/`gapsFromTracked`（`:1041-1073`） | 约 840 |
| `legacyFloor.ts` | `CurrentRules`、`LegacyBaseline*`（`:76-91`）、`PATCH_MARKER`（`:99`）、整条对齐路径（`:260-750`）、`RevisionReplay`/`FloorReplayShare`/`FloorRoundBase`/`createFloorReplayShare`/`ProvenanceResult` 中的版本部分（`:813-866`）、`REPLAY_PRIORITY`/`ALL_LINES`/`ReplayRound`（`:868-878`）、`differingLines`/`mismatchLines`/`maskLinesWithOrigin`/`REVISION_BIT`（`:893-980`）、`CASCADE_TRIGGER`/`cascadeTriggerMarks`（`:1003-1024`）、`markHiddenByTracked`/`replayRevision`/`versionRoundBase`（`:1161-1315`），以及 `replayFloorOnce` 中的版本统计 | 约 1,000 |
| `render.ts` | `GapSet`（`:39-46`）、`SynthShape`/`escapeLevel`/`analyzeSynth`（`:180-256`）、`missingTokens`/`Candidate*`/`candidatesByStart`/`candidateAt`/`Step`/`TileFrame`/`tile`/`containsCore`（`:290-487`）、`baselineMaskOf`/`isInteriorQuote`（`:655-692`）、铺排分支（`:775-811`） | 约 350 |
| `sourcePolicy.ts` | `runSourcePolicyFloor` 的种子、两遍底线、快路径、`provenanceRerun`、`hiddenFromOrigin`、`maskToSpans`（`:1469-1496`、`:1609-1727` 的大部分） | 约 260 |
| `detectors.ts` | `trigger-kept`、`floor-covered` 事件种类，以及文件头中关于底线的口径 | 约 20 |

合计约 4,300 行，按函数行区间累加，误差约 ±10%。

### 6.2 测试与夹具（逐文件去向）

| 文件 | 去向 |
|---|---|
| `test/fixtures/redaction-baselines/*`（4 个文件，590 行） | 删除。历史语义改存为回归样本和台账备注 |
| `test/fixtures/redaction-catalog/trackedReplay.ts`（878 行） | 一次性生成“应遮位置”样本时可以最后用一次，之后删除（见第 8 节） |
| `test/fixtures/redaction-catalog/legacyRegressionOracle.ts`（334 行） | 替换为基于样本的 oracle。保留信息等价豁免的口径：`quoteTokens`（`:77`）、`exemptPositions`（`:137`），以及结构位置与原有标记 |
| `test/fixtures/redaction-catalog/catalog.json` | 保留为语料，补上派生的应遮位置 |
| `test/fixtures/redaction-catalog/fuzzCorpus.ts` | 保留生成器；`HEAD_ONLY_SHAPES`、`LEGACY_ONLY_SHAPES`、`carrierSandwiches`（`:360-497`）失去意义 |
| `test/fixtures/redaction-catalog/credentialGrammar.ts` | 保留 G；“G 缺维度”检查改为对照样本，不再对照四个版本（文件头 `:7-8`） |
| `test/redaction-legacy-floor.test.ts` | 删除；`:260` 的词表闭合检查迁走 |
| `test/redaction-tracked-replay.test.ts` | 删除；`:302-498` 的结构位置部分迁走 |
| `test/redaction-source-policy-replay-share.test.ts` | 删除 |
| `test/redaction-differential-safety.test.ts` | (A) 单调门禁（`:928`）改用样本；(B) 代价报告（`:962`）可作为 U3 差异清单的输入，用完删除 |
| `test/redaction-floor-properties.test.ts` | 网格零回退（`:92`）与唯一字符 oracle（`:140`）改对照样本；结构性质（`:210`）保留；词法等价（`:240-500`）与 `markHiddenByTracked`（`:600`）删除；A 的门面多轮性质（`:502`）简化 |
| `test/redaction-floor-fuzz.test.ts` | 链式标记幂等（`:131`）与混合换行（`:205`）保留；三明治（`:243`）删除；G（`:294`）改造 |
| `test/redaction-render.test.ts` | 原子标记、换行、D3、载体与引号相关段落保留；铺排与合成文本纯度（`:256-338`）删除；`:339` 起的回退段改造 |
| `test/redaction-detectors.test.ts` | 大部分保留；“基线缺口优先”与“等于无检测器底线”（`:263-330`）删除或改写；报告计数（`:642`）改造 |
| `test/redaction-source-policy.test.ts` | 规则表、分类、矩阵、扫描器、线性部分保留；路径报告（`:427`）与重放共享（`:883`）改造或删除 |
| `test/redaction-floor-performance.test.ts`、`test/redaction-source-policy-performance.test.ts` | 现在以 v3 夹具为基准算倍数（`:36`、`:25`）。基准要另定，例如以单一版本自身做线性断言 |
| `test/Redaction.test.ts` | 保留；`:212-269` 的“D2 代价”期望随有意差异更新 |
| `test/EvidenceLedgerBoundary.test.ts:35-36` | 断言 `frozenBaselines.ts`、`hiddenSpans.ts`、`legacyFloor.ts` 必须存在，删除时要同步改 |

### 6.3 联动面

- `config/layer-contract.json:80`：门面文件不变时不用改。
- `src/tools/runtime/handlers/evidence.ts:378-383`：词表副本。标记种类若变化，要同步更新。
- `ProductionEvidenceLedgerAuthority.ts:179-205`：日志字段（`path`、`seedChars`）随 M24 改。
- 台账：输出一变就会一次性判 stale（`EvidenceLedgerStore.ts:460`，经脱敏哈希路径），这是预期行为、可自愈。`storeConfigHash` 是否轮换按 D6 另议。

---

## 7. 缺陷汇总（在 HEAD 上的状态）

| 缺陷 | 级别 | 证据 | HEAD 状态 | 单一版本下 |
|---|---|---|---|---|
| 冻结 v2/v3 `JSON_LITERALS` 平方级，重放照抄 | 高 | sweep legacyFloor 与 trackedReplay 第 1 条，两票确认；`frozenBaselines.ts:102/131/237/333`、`trackedReplay.ts:380/388` | 未修 | 随删除消失；新载体扫描必须有起点限制 |
| v3 放行重扫平方级，重放照抄 | 中 | sweep 第 2 条，两票确认；`frozenBaselines.ts:384`、`trackedReplay.ts:784` | 未修 | 随删除消失；新关键字检测器放行后要从值末尾继续，不回头重扫 |
| `decodeLiteral` 全文 `indexOf` | 中 | RED-P4a3（`checkpoint-2026-10-12.md:312`、`:317`）；`trackedReplay.ts:296` | 修法暂存未落地 | 保留解码时带上修法 |
| `collectStructure` 越界扫描 | 中（门禁意义上必修） | RED-P4a4（`checkpoint-2026-10-12.md:318`）；`trackedReplay.ts:1150-1156` | 未修 | 保留时必修 |
| 换行分隔的工具截断说明不识别 | 中 | RED-P4b4 两票确认；本次探针：`GH=ghp_SYNTHETICabcdef0123\n\n... [812 chars truncated, …] ...` 原样输出 | 未修 | 固有，必修 |
| T1 未闭合引号与窗口触顶时失败即开 | 中（本次定级） | 本次探针：未闭合的 Digest `response="SYNTHETIC…` 与 Cookie `sid="SYNTHETIC…` 原样输出；5000 字符的带引号 response 原样输出，只记 `window-exceeded`；代码 `detectors.ts:1958-1965`、`:2128-2137`、`:2308-2317` | 未修；RED-P4b4 把前两种列为“四版共漏”的范围外 | 固有；与失败即关原则冲突，应遮到行尾或窗口末尾并计数 |
| Cookie 后紧贴头名的方向没有截断 | 低 | RED-P4b4 两票确认 | 未修 | 固有 |
| 未闭合 URL 组内密集“`[` + 非 ASCII”超过 8× | 中 | RED-P4b4 性能视角两票确认；`truncationStartsAt` 预检（`detectors.ts:299-301`）与 4096 窗口 | 未修 | 固有，必修 |
| URL 未闭合组回退遮到行尾 | 低（误伤） | RED-P4b4 误伤视角；`detectors.ts:2480-2484` | 未修 | 固有，交差异清单 |
| `validateDetectorTable` 用默认表核对反例；10 个放宽变异体存活 | 低 | RED-P4b4 误伤视角；`detectors.ts:2764-2771` | 未修 | 测试面，保留时修 |
| T3 secret-bearing 遮 JSON 原子值后 JSON 失效 | 低（本次新发现，未经第二票） | 本次探针 4；`sourcePolicy.ts:786-797` | 未修 | 固有；由“标记形态跟随语法位置”统一解决 |
| secret-bearing 在声明的形态上仍露出取值 | 低 | RED-P4e2 两票确认 | 未修 | 固有 |
| `provenanceRerun` 额外开销 | 中 | RED-P4e2 两票确认；`sourcePolicy.ts:1658-1663` | 未修 | 随 M24 删除消失 |
| `merged` 日志口径错 | 低 | RED-P4e2 两票确认；`ProductionEvidenceLedgerAuthority.ts:186-188` | 未修 | 随 M24 改写 |
| 门面丢弃报告，失败即关不进日志 | 中（本次发现，未经第二票） | 第 3.1 节的 grep 证据 | 未修 | 固有，必修 |
| 默认 profile 改变宿主严格链的 capture | 中（引擎外） | RED-P4e2；`ProductionEvidenceLedgerAuthority.ts:225-226` | 未修 | 路由问题，另议 |
| 对齐路径 `placePieces` 与 `markRange` 超线性 | 低 | sweep render 三条 | 生产不可达 | 随删除消失 |
| 级联在 T3 标记上多遮（4 行） | 低（误伤） | RED-P4e2 | 存在 | 随 M12、M13 删除消失 |

---

## 8. 不确定项与待定设计点

1. **运行时确认轮的去留。** 构造性幂等能否覆盖全部检测器，要等新规则写完后用性质测试与模糊测试验证。保留一轮确认，代价约为被改写文本的 1 倍，收益是兜住检测器的非幂等缺陷。待设计裁定。
2. **载体口径统一。** v2/v3 对任何可解析的双引号串都解码检测，结构换行只认 JSON 文档或整行。单一版本可以二选一，也可以保持两者分开但写明理由。前者影响召回，后者影响换行放回的范围。RED-P4a 审计也建议总控确认 shell 语义下的范围。
3. **T1 在解码视图上运行，还是保留现在的“词法容忍载体”写法。** 现有写法包括 `leftBoundaryAt` 认转义换行、URL 认 `:\/\/`、头名认 `\\*["']`。改到解码视图上会改变部分输出，需要差分评估；本次没有实测。
4. **标记种类的选择。** 例如 `AIza…` 写 `[redacted-api-key]` 还是 `[redacted-google-api-key]`；`Bearer`、Basic、认证头、JWT 统一写 `[redacted-token]`。这会影响台账哈希与 `evidence.get` 的按种类计数。另外，已落盘的内容可能含有 `[redacted-nested-value]`、`[redacted-unaligned]`，新版本即使不再写出它们，也必须继续把它们识别为原子标记，否则再脱敏时不幂等。
5. **回归样本的生成。** 用当前的追踪重放（运行时 `exactHidden`，或夹具 `trackedReplay.ts` 的逐字符版本）在 catalog、fuzz、G 等语料上一次性生成“输入 + 应遮位置 + 豁免位置”，存为测试数据，之后删除生成代码。这样做可行，因为四个提交都在 git 历史里（`checkpoint-2026-10-12.md:327`）。但样本只覆盖生成时的语料，覆盖面小于现在的“任意输入运行时对照”。这是用户决定所接受的取舍，应在设计里写明。
6. **未实现的设计项，与多版本无关。** 代理字节（D8：`NN: `、`[evidence] ` 等）、全局关键字预过滤快路径、`processEvents` 的实例级缓存，在 src 中都 grep 不到。单一版本下，预过滤可以直接复用 `presentRules` 的写法，而且不再需要证明“四个版本在这类文本上恒等”。
7. **暂存补丁的复用价值。**
   - `tmp/review-patches/RED-P4c-paused.*` 含 `pemStateMachine.ts`（设计 T1 的单一 PEM 状态机），停在第一轮返工中；
   - `RED-P4e3-paused.*` 含 T3 的三条修补。
   - 本次没有审阅这两份的内容，是否可复用不确定。
8. **性能数字只是量级。** 机器上同时有其他运行，每项取 3 次中的最小值，没有交错重复。

---

## 附录 A　探针输出摘录

**探针 1：行为示例**（`test/zz-u2-probe.test.ts`，在快照中运行，已删除）。格式为“输入 → v0 / v1 / v2 / v3 / 门面”：

```
{"password": 12345678}
  246055e  {"password": 12345678}
  1b394ce  {"password": [redacted]}
  d113986  {"password": "[redacted]"}
  b60a61e  {"password": "[redacted]"}
  facade   {"password": "[redacted]"}      rounds=2 kinds=[tiled-run]
{"stdout":"{\"password\": 12345678}"}
  facade   {"stdout":"{\"password\": \"[redacted]\"}"}
JWT_SECRET=!SYNTHETICpw
  b60a61e  JWT_SECRET=!SYNTHETICpw
  facade   JWT_SECRET=[redacted]           residualByBaseline={246055e:12,1b394ce:12,d113986:12}
password=Pa(ss)word1SYNTHETIC
  b60a61e  password=[redacted](ss)word1SYNTHETIC
  facade   password=[redacted]
if (token === null) return;
  d113986  if (token =[redacted] null) return;
  b60a61e  if (token === null) return;
  facade   if (token =[redacted] null) return;
deploy ghp_SYNTHETIC… rotated
  v0–v3    原样
  facade   deploy [redacted-api-key] rotated   detectorChars=41
```

**探针 1：语料统计**

```
CORPUS src-files {"texts":290,"totalChars":3622649,"changedVsInput":27,"differsFromV3":18,
  "residualTexts":18,"residualChars":413,"residualBy":{"246055e":358,"1b394ce":360,"d113986":163},
  "rounds":{"1":263,"2":19,"3":8},"replayMismatch":0,"renderSkeletons":0}
CORPUS catalog {"texts":151,"changedVsInput":137,"differsFromV3":60,"residualTexts":59,"residualChars":624,
  "residualBy":{"246055e":576,"1b394ce":588,"d113986":516},"rounds":{"1":14,"2":133,"3":4},
  "replayMismatch":0,"renderSkeletons":0}
```

src 统计里的 `unaligned: 5` 来自源码里本来就有的 `[redacted-unaligned]` 字面量，不是失败即关事件（`replayMismatch` 与 `renderSkeletons` 都是 0）。

**探针 1：开销**（src 语料 290 个文件，CPU 毫秒，3 次中取最小值，负载机，只看量级）

```
{"v3":149.8,"allFrozen":224.2,"t1":8.2,"floorOnly":399.4,"facade":415.3,"ledgerTerminal":526.8}
```

**探针 1：代理对**。6000 个随机组合输入，没有一例产生孤立代理项（`created: 0`）。HEAD 的按位置渲染不做代理对扩展（`render.ts` 没有相关代码，对齐路径的 `legacyFloor.ts:407-417` 有）。现有检测器的字符类不会把代理对切开，所以没有构造出触发输入。单一版本的规则写法应保持“区间边界落在码点边界”这一约束。

**探针 2：src 中门面与 v3 的差异行**（`DIFF-LINES 58`）。节选见第 4.2 节。

**探针 3：截断与窗口**

```
IN  "GH=ghp_SYNTHETICabcdef0123\n\n... [812 chars truncated, exceeded 2000 token limit] ...\n\ntail"
OUT 与输入相同   kinds=[detector-rejected]
IN  "GH=ghp_SYNTHETICabcdef0123... [truncated]"
OUT "GH=[redacted-api-key]... [truncated]"   kinds=[detector-truncated,detector-span,tiled-run]
IN  "Authorization: Digest username=\"svc\", response=\"SYNTHETICresp0123456789"
OUT "Authorization: [redacted] [redacted-token], response=\"SYNTHETICresp0123456789"   kinds 含 detector-unclosed-quote
IN  "Cookie: sid=\"SYNTHETICcookie0123456789"
OUT 与输入相同   kinds=[detector-unclosed-quote]
IN  Digest response="S…"（5000 个 S）
OUT S 串 5000 字符全部保留   kinds 含 detector-window-exceeded
```

**探针 4：T3 的 JSON 合法性与嵌套深度**

```
IN  {"client_id":"SYNTHETICcid9","port":5432,"enabled":true,"scopes":["SYNTHETICsc0pe"]}
    （上下文 code.read + config/credentials.json）
OUT {"client_id":"[redacted]","port":[redacted],"enabled":[redacted],"scopes":["[redacted]"]}
    validJSON=false path=merged class=secret-bearing
十层 JSON 嵌套：输出含 [redacted-nested-value]，合成秘密不可见
```
