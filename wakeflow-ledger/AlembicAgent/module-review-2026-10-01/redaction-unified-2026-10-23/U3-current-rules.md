# U3 现行检测层与来源策略的规则清单（2026-10-23）

- 性质：只读审查，统一重构前的输入材料。没有修改受跟踪文件，没有 git 写操作，没有 build/check/smoke。
- 基线：AlembicAgent main `1d03823`。T1 格式层来自 `e6ce049`，T3 按来源追加来自 `bf72957`。下文 `detectors.ts`、`sourcePolicy.ts` 的行号都按 HEAD 核对过。
- 暂停件：`AlembicAgent/tmp/review-patches/` 下的 `RED-P4c-paused.*`（PEM 状态机半成品）、`RED-P4e3-paused.*`（secret-bearing 补修与 provenanceRerun）、`RED-P4a3-paused.*`（decodeLiteral 线性化）。行号按补丁应用到临时快照后的文件给出，并注明“补丁”。
- 包说明来源：`AlembicAgent/tmp/ctl/run24-args.json`（RED-P4c、4d、4f、RED-P3b）、`run20-args.json`（RED-P5、RED-P1b）、`run26-args.json`（RED-P4e3、RED-P4a3）、`run27-args.json`（RED-P4a4）。
- 实测方法：
  - `git archive HEAD` 解到 `AlembicAgent/tmp/u3-rules-snap/`，`node_modules` 与 `AlembicCore` 用软链。
  - 写一次性探针 `test/zz-u3-probe*.test.ts`、`test/zz-u3-perf.test.ts`，用 `npx vitest run --maxWorkers=1 <文件>` 单独运行。性能探针用 `process.cpuUsage` 取最小值，测量时 load average 约 7–8。
  - 暂停补丁的 `src/` 部分用 `patch -p1` 打到快照的副本上，对比 HEAD 与补丁的输出。
  - 用后整个目录已删除。
- 所有秘密样本都是合成值（SYNTHETIC）。路径一律写成仓库内相对路径或 `<workspace>/...`。

---

## 0. 结论摘要

1. **现行检测层只承担一小部分覆盖。** T1 有 14 条规则（`detectors.ts:2577-2584`），T3 有 5 条（`sourcePolicy.ts:210-408`），两者都没有“关键字 + 值”规则。`password=`、`token:`、`Bearer`、OpenAI `sk-` 这些写法目前**只靠四个旧版本底线**遮住，见 3.7 节与附录 A 的 `mf-*`、`sk-` 探针。统一成单一版本时，T2 关键字层（RED-P4d，从未开工，`keywordRules.ts` 不存在）必须同时补上，否则会大面积回退。
2. **PEM 在 HEAD 上完全没有新检测器。** 失败目录里四个版本都漏的 PEM 写法，在 HEAD 门面上全部原样输出，实测 9 种（L07e/f/g/i、L09a/b、V4-3、V4-5、无 BEGIN 正文块）。暂停的 `pemStateMachine.ts`（1572 行）在设计上覆盖了它们。我在两种单物理行载体形态上测得它是线性的，但它没有通过任何一轮复查。
3. **第八轮确认的三类问题都能在 HEAD 上复现：**
   - 截断标记与切点之间隔了换行时，前缀 token 与 URL 口令前缀原样输出。本仓自己的四种截断格式都是这种写法，见 `router.ts:495`、`strip.ts:69`、`code.ts:2824`、`ContextWindow.ts:1622`。
   - URL 授权段里有未闭合的 `{` 组时，检测器自身开销让门面到 v3 的约 18 倍，但增长仍是线性的。
   - secret-bearing 每值遮蔽有 8 种写法露出。暂停的 RED-P4e3 补丁补上了这 8 种（附录 B）。HCL heredoc 与 YAML plain 多行续行两种 backlog 写法，补丁上仍然露出。
4. **本次新发现：T3 的预过滤不是必要条件。**
   - 现象：`terminal-curl-verbose-auth-header` 的 triggers 只认 `> `、`< `、`>\t`、`<\t`（`sourcePolicy.ts:324`），而它自己的形态和扫描器允许 `>` 后不跟空白（`:167-168`、`:1183-1186`）。所以全文只有 `>X-Session-Id: v` 一类写法时，整条规则被跳过，值原样露出（附录 A `hdr-nospace*`）。
   - 原因：T1 有“预过滤 = 候选必要条件”的构建期检查和差分测试（`detectors.ts:2719-2733`，`test/redaction-detectors.test.ts:166-185`），T3 没有。
5. **误伤有三个集中来源：**
   - T3 的 secret-bearing 判定是“名称优先”。`PasswordField.tsx`、`lib/secret_key.rb` 这类源码，以及 `.env.example`，每个值都会被遮。这类条目又不回读（`evidenceFileClass.ts:5`），模型拿不到原文。
   - T3 终端 env 规则对敏感词做子串匹配，会遮 `AUTHOR`、`MONKEY`、`PASSTHROUGH`、`TOKEN_LIMIT`、`SSH_AUTH_SOCK` 的值。
   - T1 会遮散文里的 `Set-Cookie: SameSite=Lax`、文档占位 `ghp_xxxx...`、`ws://server:port...`。
6. **有一部分机制只为多版本服务，单一版本后应该随之退出：**
   - 级联触发前缀保留（trigger-kept）、底线已覆盖跳过（floor-covered）；
   - 渲染缺口优先级 v3→v0→检测器；
   - provenanceRerun、replayShare、mergeReason、laterRoundHits；
   - 性能分组 FLOOR_DOMINATED 与 DEFERRED_TO_4F，以及以 v3 为分母的倍数门禁；
   - RED-P4a3、RED-P4a4（追踪重放的线性化）。

   规则本身应当保留，并迁到统一引擎。
7. **规则表达方式的取舍**（第 9 节）：
   - 数据化规则表、正反例自检、合并预过滤、有界扫描、手写线性扫描器加声明形态的差分测试，都值得作为统一引擎的基础，各有一处要改：
     - 预过滤要能证明是必要条件；
     - 有界窗口触顶时一律向多遮的方向退化；
     - 正例生成器的维度要来自真实格式和历史样本，不能来自实现本身；
     - 规则表要统一成一张，现在 T1、PEM、T3、见证闸门各有一份。
   - 不建议沿用的两点：标记由历史版本缺口优先决定；T3 的扫描器各写一套行切分与引号闭合。

---

## 1. 范围与文件

| 文件 | 行数 | 内容 | 状态 |
|---|---|---|---|
| `src/agent/utils/redaction/detectors.ts` | 2774 | T1 格式层：14 条规则、扫描上下文 DetectorScratch、合并预过滤、正反例校验 | 已落地 `e6ce049` |
| `src/agent/utils/redaction/sourcePolicy.ts` | 1753 | T3：5 条规则、5 个扫描器、未知来源底线 + 合并路径编排 | 已落地 `bf72957` |
| `src/agent/evidence/evidenceFileClass.ts` | 342 | T3 来源分类：17 条 secret-bearing 规则与源码扩展名表 | 已落地（阶段 2） |
| `src/agent/evidence/witnessGate.ts` | 630 | 见证闸门：第三份独立规则表（前缀 token 8 条、JWT、PEM） | 已落地（阶段 3） |
| `pemStateMachine.ts`（补丁新文件） | 1572 | 单一 PEM 状态机：6 个规则 id | 暂停：第一轮复查以超线性驳回，返工中 |
| `sourcePolicy.ts`（RED-P4e3 补丁） | 2716 | 在 HEAD 上 +963 行：secret-bearing 追加扫描器与报告字段 | 暂停：实施中 |
| `trackedReplay.ts`（RED-P4a3 补丁） | +13 | decodeLiteral 只在字面量内找反斜杠 | 暂停：卡在提交门，属多版本机制 |
| `keywordRules.ts` | — | T2 关键字层（RED-P4d 计划中的文件） | 不存在，从未开工 |

调用关系：

- `Redaction.ts:50-52`：`redactDeveloperText` 走 `applyRedactionFloor`，默认检测器表是 `[detectT1Spans]`（`legacyFloor.ts:781`）。
- `Redaction.ts:71-76`：台账的 `redactDeveloperTextInContext` 走 `applySourcePolicyFloor`。注入点是 `ProductionEvidenceLedgerAuthority.ts:179-180`。上下文 `{tool, file, range}` 由 `EvidenceLedgerStore.ts:1011-1023` 从条目元数据推出。
- 来源判定：`evidenceFileClass.ts:331-342` 规定 `tool === 'terminal.exec'` 一律按终端处理；其余按文件分类，没有文件的条目为 no-file。

---

## 2. 规则总览

| # | 规则 id | 层 | 位置 | 生效来源 | 标记（检测器声明） | 状态 |
|---|---|---|---|---|---|---|
| 1 | github-token | T1 | `detectors.ts:1241-1273` | 全部 | `[redacted-api-key]` | 落地 |
| 2 | github-fine-grained-pat | T1 | `:1274-1289` | 全部 | 同上 | 落地 |
| 3 | gitlab-pat | T1 | `:1290-1302` | 全部 | 同上 | 落地 |
| 4 | slack-token | T1 | `:1303-1320` | 全部 | 同上 | 落地 |
| 5 | stripe-secret-key | T1 | `:1321-1339` | 全部 | 同上 | 落地 |
| 6 | npm-token | T1 | `:1340-1353` | 全部 | 同上 | 落地 |
| 7 | anthropic-api-key | T1 | `:1354-1363` | 全部 | 同上 | 落地 |
| 8 | google-api-key | T1 | `:1364-1373` | 全部 | 同上（实际输出沿用 v3 的 `[redacted-google-api-key]`，附录 A） | 落地 |
| 9 | aws-access-key-id | T1 | `:1374-1387` | 全部 | 同上 | 落地 |
| 10 | jwt | T1 | `:1666-1717` | 全部 | `[redacted-token]` | 落地 |
| 11 | authorization-header | T1 | `:2161-2230` | 全部 | `[redacted-token]` | 落地 |
| 12 | cookie-header | T1 | `:2258-2350` | 全部 | `[redacted-token]` | 落地 |
| 13 | url-userinfo | T1 | `:2451-2526` | 全部 | `[redacted]` | 落地 |
| 14 | azure-sas-signature | T1 | `:2532-2570` | 全部 | `[redacted-token]` | 落地 |
| 15–20 | pem-body、pem-marker-tail、pem-elided-line、pem-stop-line、pem-gap-rescan、pem-headerless-body | T1（PEM） | 补丁 `pemStateMachine.ts:207-368` | 全部 | `[redacted-private-key]` | 暂停 |
| — | T2 关键字扩展 | T2 | 计划 `keywordRules.ts` | 全部 | — | 未开工 |
| 21 | secret-bearing-every-value | T3 | `sourcePolicy.ts:211-272` | secret-bearing | 不自带标记，由渲染给 `[redacted]` | 落地，补修暂停 |
| 22 | terminal-env-sensitive-key | T3 | `:273-314` | terminal | 同上 | 落地 |
| 23 | terminal-curl-verbose-auth-header | T3 | `:315-351` | terminal | 同上 | 落地 |
| 24 | terminal-kubectl-secret-data | T3 | `:352-378` | terminal | 同上 | 落地 |
| 25 | netrc-password | T3 | `:379-407` | terminal、secret-bearing | 同上 | 落地 |
| 26–42 | env-file … token-config-name（17 条） | 来源分类 | `evidenceFileClass.ts:52-196` | — | — | 落地 |
| 43–52 | 见证闸门 10 条 | 闸门（只拒绝） | `witnessGate.ts:384-575`（RULE_TABLE），`:580-582` 导出 | 见证 profile | — | 落地 |

关于标记：

- T3 区间不带标记（`sourcePolicy.ts:32`：“不写新标记”）。`legacyFloor.ts:757-758` 规定，没有标记的区间由渲染器沿用历史缺口，否则用通用的 `[redacted]`。
- T1 区间也是“历史缺口优先（v3→v0→检测器）”（`detectors.ts:15-17`）。所以同一个秘密最终用哪个标记，取决于旧版本是否也遮了它，例如 AIza 与 AWS 两例（附录 A）。统一引擎需要为每条规则定死标记，并把与旧输出不同的标记列为可见差异。

---

## 3. T1 逐条

### 3.0 共用机制（所有 T1 规则）

| 机制 | 位置 | 语义 | 统一引擎 |
|---|---|---|---|
| gitleaks 式左边界 | `detectors.ts:211-251` | 前一字符不是 `[A-Za-z0-9_-]`。另外三种情况也算边界：紧跟字面 `\n` `\r` `\t` 转义、紧跟 `\uXXXX`、单独的 `-`（diff 删除行与 CLI 短横线） | 保留 |
| 右边界 | `:254-256` | 后一字符不是 `[A-Za-z0-9_-]` | 保留 |
| 截断形态 | `:259-323`、`:326` | 截断标记只认 `...`、`…`、`[truncated…]`、`[N lines/chars … omitted/truncated/elided]`、`(truncated)`，窗口 96 字符。标记前只允许空格或制表符。前缀之后至少 4 个可见字符 | 要改：见漏洞 L01 |
| 纯引用占位 | `:333-338` | `$NAME`、`${NAME}`、`${{ x }}`、`{{ x }}`、`{name}`、`%s`。只用于认证头与 Cookie 的值；`${A:-默认值}` 不算纯引用 | 保留。这是唯一按值形态放行的地方，属于封闭集合 |
| 有界窗口 | `:345`（4096）、`:397`（64）、`:2419`（40） | 引号或花括号组在窗口内找不到闭合时，按降级读法处理，并记 window-exceeded | 要改：见 9.4 节 |
| ListCover | `:2065-2079` | auth-param 与 Cookie 列表从第一个凭据对的名字起，到最后一个凭据值止，整段用一个标记。目的是避免输出膨胀拖慢不动点轮 | 待定：膨胀问题来自多轮不动点，单一版本不再有这个约束；它造成误伤 M02 |
| 合并预过滤 | `:2592-2625` | 尚未出现的规则，把各自的预过滤并成一条正则从左往右扫，全文只扫一遍 | 保留，并补上必要性证明 |
| 每次调用私有的扫描上下文 | `:676-1099` | 花括号配平、授权段读法记忆、截断位置表、引号位置表、分隔符位置表，都按次新建，不是模块状态 | 保留，并提升为引擎级原语 |
| 已有标记跳过 | `:2632-2634`、`:2659-2662` | 区间恰好是一个完整标记时跳过（不动点轮与再脱敏时出现） | 保留：幂等需要“标记是原子” |
| 触发前缀保留、底线已覆盖 | `legacyFloor.ts:1014`、`:1044-1160` | 检测区间不并入 v0/v1 级联要用的“关键字 + 分隔符”。底线已全部遮住时不并入 | 退出：只为多版本服务 |

### 3.1 前缀 token（9 条，数据驱动 `prefixedTokenRule` `:1197-1238`）

意图：遮住带固定厂商前缀的 API token。完整形态按长度和形态确认；行中截断的形态按可见部分遮。

| id | 前缀 | 正文字符 / 长度 | 预过滤 | 备注 |
|---|---|---|---|---|
| github-token | `gh[pousr]_` | `[A-Za-z0-9]` 36–255 | `_(?<=gh[pousr]_)` | |
| github-fine-grained-pat | `github_pat_` | `[A-Za-z0-9_]` 50–255 | `_pat_(?<=github_pat_)` | 见证闸门要求精确的 `22_59` 结构（`witnessGate.ts:401`），两边口径不同 |
| gitlab-pat | `glpat-` | `[A-Za-z0-9_-]` 20–255 | `-(?<=glpat-)` | |
| slack-token | `xox[abposr]-` | `[A-Za-z0-9-]` 10–255，另需形态 `(?:\d{1,13}-){1,3}…` | `-(?<=xox[abposr]-)` | |
| stripe-secret-key | `[sr]k_(live\|test)_` | `[A-Za-z0-9]` 16–255 | 后行断言 | D10：测试 key 也遮 |
| npm-token | `npm_` | `[A-Za-z0-9]` 36–255 | `_(?<=npm_)` | 闸门要求恰好 36 位（`witnessGate.ts:452`） |
| anthropic-api-key | `sk-ant-` | `[A-Za-z0-9_-]` 32–255 | `-(?<=sk-ant-)` | 闸门形态更严（`:463`） |
| google-api-key | `AIza` | 恰好 35 位 | `za(?<=AIza)` | |
| aws-access-key-id | `A3T[A-Z0-9]\|AKIA\|ASIA\|ABIA\|ACCA` | `[A-Z2-7]` 恰好 16 位 | `A(?:3T\|KIA\|SIA\|BIA\|CCA)` | 闸门没有这条。预过滤以 `A` 开头，在每 4 个字符就有一个 `A` 的文本上约 1.2× v3（run24 RED-P4f 包说明转引的 4b3 范围外发现） |

- 已知漏洞：
  - **L01**：截断标记前有换行时，可见前缀原样输出。原因是 `truncationFollows` 只跳过空格和制表符（`:311-323`）。生成器 G 的截断维度只放同一行的标记（`test/fixtures/redaction-catalog/credentialGrammar.ts:298-304`），测试只是复述了实现的口径。实测 `trunc-nl-router`、`trunc-nl-strip` 泄漏，同一行的 `trunc-sameline` 被遮住（附录 A）。第八轮确认，四个版本都漏。
  - **L09**：OpenAI 的 `sk-…`、`sk-proj-…` 不在 T1 表里，HEAD 上只靠旧版本的 `sk-` 规则遮住（附录 A `sk-`）。去掉旧版本时必须移植成 T1 规则。
- 已知误伤：
  - **M05**：文档占位 `ghp_xxxx...` 按截断形态被遮（附录 A `mf-gh-doc`），四个版本都不遮，属于 T1 新增。
  - 旧版本 `sk-` 规则没有左边界，`task-…` 被改写成 `ta[redacted-api-key]`（附录 A，v0 与 v3 都这样）。这条规则移植到 T1 时加上左边界，就修掉了 **M01**，属于需要用户确认的有意差异。
- 复杂度：O(n)。候选正则以字面量开头，正文用贪婪字符类，没有回溯。截断检查有 96 字符的窗口。处理完一个候选后，从它遮住的最远位置继续（`:2665-2666`）。

### 3.2 jwt（`:1666-1717`）

- 意图：遮住三段 base64url 形式、前两段解码后是 JSON 对象的 token。签名段可以为空，也可以被截断。
- 写法：候选只匹配第一段 `eyJ[A-Za-z0-9_-]*`，第二段至少 4 个字符，后两段手工扫描。JSON 判定由手写的字节级判定器完成（`:1571-1655`），不抛异常，用显式栈。
- 漏洞：
  - **L03**：只剩两段、末尾接 `…` 的 JWT 不遮（附录 A `jwt-two-seg-ellipsis`），在 backlog 中。
  - **L17（推断，未实测）**：JWE 的第二段是加密密钥，不是 JSON，按 `:1693-1699` 会被否决，五段式 JWE 整体露出。
- 误伤：没有观察到。
- 复杂度：O(n)。每一段至多作为第一段、第二段各解码一次（`:1692` 注释）。

### 3.3 authorization-header（`:2161-2230`）

- 意图：遮住 `Authorization` 与 `Proxy-Authorization` 头的凭据，覆盖 HTTP 头、JSON 键、字典键三种写法；`=` 写法由底线负责。
- 写法：
  - 方案名加 token68，例如 `Bearer x`、`Basic x`；
  - 没有方案名的裸凭据；
  - auth-param 列表，例如 Digest、AWS4-HMAC-SHA256，整段遮住，方案名保留；
  - `$` 之后配平的 `${…:-默认值}` 被吸收进凭据；
  - 遇到紧贴的下一个头名时截断（`:1827-1933`）。
- 否决：值只有方案名（`:1795-1796`）、纯引用占位、值里没有字母数字。
- 漏洞：
  - **L08**：带前缀的头名，例如 `X-Authorization:`、`HTTP_AUTHORIZATION:`，过不了左边界。旧版本只遮方案词，凭据露出（附录 A）。在 backlog 中。
  - **L05b**：方案名后接带引号的凭据（`Bearer "x"`）不遮。因为 `credentialRunEnd` 遇到引号立即停下，空值在 `isCredentialValue` 的第一行就返回（`:2027-2029`），不记任何诊断计数。在 backlog 中。
  - **L06**：auth-param 的引号到行尾仍未闭合时，值按空处理，后面的参数不再读，记 unclosed-quote（`:1962-1965`）。实测 `response="…` 露出。
- 误伤（**M04**）：
  - 代码里的标识符值 `Authorization: authHeader`、`authorization: getToken(ctx)` 会被遮。四个旧版本也遮（MMMM），所以不是 T1 新增。
  - 散文 `Authorization: required for admin` 中，T1 把 `for` 当凭据遮住，旧版本遮的是 `required`。
- 复杂度：O(n)。凭据串逐字符前进；花括号配平共享一个配平器；紧贴头名的判定每个位置是常数，最多比较 4 个名字、19 个字符；处理完从最远位置继续。

### 3.4 cookie-header（`:2258-2350`）

- 意图：Cookie 头无法判断哪个 cookie 敏感，所以整段 cookie 列表一起遮。Set-Cookie 只遮第一对的值。
- 写法：
  - RFC 6265 的 cookie 名；
  - 值可带双引号，用位置索引闭合；
  - 引号内有空白、`;` 或 `,` 时，把这个引号判为外层载体的引号（carrier-quote，`:2300-2304`）。
- 漏洞：
  - **L05**：引号里带空格的值（`sid="SYNTH abc …"`）按载体处理，值为空，不遮。会记 carrier-quote 计数。backlog 原文写的是“静默跳过”，与代码不符，以代码为准。
  - **L06**：引号未闭合时值为空，不遮，记 unclosed-quote。
  - **L07**：cookie 值与下一个头名紧贴时不截断，例如 `sid=abcAuthorization: Token x`。后面的 Authorization 候选又过不了左边界，凭据露出（附录 A `cookie-glued-auth`）。在 backlog 中，见 run24 中 RED-P4b4 的接手说明。
- 误伤：
  - **M02**：cookie 列表里非敏感的名字和值也被遮，例如 `theme=dark; lang=en`。这是设计上的取舍（`:2058-2064`）。
  - **M03**：散文 `Set-Cookie: SameSite=Lax is the default` 中的 `Lax` 被遮（附录 A），四个版本都不遮。
- 复杂度：O(n log n) 以内。每一对 cookie 线性前进，引号闭合与分隔字符判定在位置表上做二分查找（`:1013-1053`）。

### 3.5 url-userinfo（`:2451-2526`）

- 意图：遮住 `scheme://user:pass@host` 里的口令段。花括号配平，可以吸收 `${DB_PASS:-默认值}` 和 `${{ secrets.X }}`。
- 写法：
  - 载体里的 `:\/\/`；
  - 截断形态：没有 `@`，可见部分后紧跟截断标记；
  - 花括号未配平时，再按不配平读法扫一遍，两种读法的区间取并集；都找不到时，把冒号之后到组末整段遮住（`:2475-2484`）。
  - 纯数字是端口，不遮（`:2411-2414`）。
  - `${…}` 一律遮，不做纯引用跳过，与 v3 的口径一致。
- 漏洞：**L01**，口令被截断、截断标记前有换行（附录 A `trunc-nl-url`）。`\r\n` 后接 `...` 的写法也一样（第八轮证据 5）。
- 误伤：
  - **M06**：`ws://server:port...` 中的 `port` 按截断口令被遮（附录 A），四个版本都不遮。
  - 模板里的 `${password}` 被遮（附录 A `mf-url-template`），v3 也遮。
- 复杂度：
  - O(n)。授权段读法按“组之后的接续位置”用类型数组记忆（`:724-873`）；scheme 回找有 40 字符上限；截断位置建表后二分查找。
  - **性能问题（第八轮确认，本次复测）**：未闭合的 `{` 组里密集出现“`[` + 非 ASCII 字符”时：
    - `truncationStartsAt` 对 `[` 后的任何非 ASCII 字符都放行，再在 96 字符的切片上跑正则（`:300-302`）；
    - `urlGroupBlock` 在组内逐位置调用它（`:384-394`）。
  - 实测形态 `x://u:{` + `'[\u00a0'×4k`：
    - 16 KB 时，T1 单独 1.51 ms，门面 3.24 ms，v3 0.18 ms；
    - 64 KB 时，T1 单独 3.66 ms，门面 12.59 ms，v3 0.70 ms；
    - 门面约为 v3 的 18 倍，4 倍输入耗时涨 3.9 倍，仍是线性的（附录 C）。

### 3.6 azure-sas-signature（`:2532-2570`）

- 意图：遮住没有 userinfo 的 Azure SAS 签名 `sig=`。
- 写法：`sig=` 前一字符必须是 `?`、`&` 或 `;`，同一 URL 片段里要有 `sv=<四位数字>`（`:660`）。
- 漏洞（**L04**）：
  - 前导是编码后的 `%26sig=`；
  - `sig=` 出现在片段开头、`sv=` 在它之后（`token sig=…&sv=…`）。

  两种都在 backlog 中，附录 A 实测露出。
- 误伤：占位 `sig=REPLACE_WITH_SIG` 被遮（**M07**，低）。
- 复杂度：O(n)。按片段缓存是否含 sv=（`:935-952`）。

### 3.7 T1 与旧版本底线的分工（单一版本前必须知道）

附录 A 中，以下输出被遮只是因为旧版本遮了，T1 本身不产生区间：

| 例子 | T1 区间 | 四个版本（v0 v1 v2 v3） |
|---|---|---|
| `headers: { Authorization: authHeader }` | authorization-header（与底线重叠） | M M M M |
| `Authorization: Bearer token is sent…` | 有 | - - M M |
| `aws_access_key_id = AKIA…EXAMPLE` | aws-access-key-id；输出是 v3 的 `[redacted]` | - - - M |
| `const k = "sk-proj-…"` | 无 | v0、v3 都遮 |
| `kubectl` 输出 `data: {password: …}` | 无 | M M M M |
| `password=`、`token:`、`SECRET_KEY:` 一类 | 无 | 按写法不同 |

结论：T1 加 T3 不是现行覆盖的超集。关键字类覆盖全在旧版本里。统一引擎的 T2 必须从旧规则推导，并用 git 历史回归样本校验；这部分由历史规则账一份负责，本文不逐条展开。

---

## 4. PEM 单一状态机（RED-P4c，暂停）

- 状态：第一轮复查驳回。原因是单物理行载体（JSON 转义、字面 `\n`、XML `&#10;`）上，每个停止行都向前看 128 条逻辑行，加上换行查找重复扫描，超过 8 倍且超线性（`checkpoint-2026-10-12.md` 2026-10-22 条）。返工中途暂停。半成品已经加了逐行游标 LineCursor（补丁 `pemStateMachine.ts:1314-1394`）和裸换行前瞻 BareNewlineLookahead（`:1403-1445`）。
- HEAD 现状：失败目录里的 9 种 PEM 写法全部露出（附录 A：L07e、L07f、L07g、L07i、L09a、L09b、V4-3、V4-5、无 BEGIN 正文块）。HEAD 的门面没有 PEM 检测器，只有 v3 的 PEM 区间。

| 规则 id | 意图与写法 | 常数 |
|---|---|---|
| pem-body | BEGIN 进入正文态后，一行里只要有不短于 16 的 base64 段，就是正文行，该行所有段都遮，包括行号、路径前缀上的段（D8：代理字节由 4f 还原） | bodySegmentMin 16 |
| pem-marker-tail | BEGIN 同一行剩余部分里的短段（dump、日志后缀）也遮，但不当作停止行 | — |
| pem-elided-line | 带省略标记的行：残段遮住，继续扫描（省略标记是透明的） | ELISION_WINDOW 80 |
| pem-stop-line | 第一条非正文行是停止行，上面的 base64 段也遮。DSN 尾段与 L-15 的“吞键露值”因此被遮住 | — |
| pem-gap-rescan | 停止后，若同标签的 END 在 K 行以内，就续扫：遇到不短于 32、含数字或 `+` `/` 的段，就回到正文态 | gapSegmentMin 32、gapLineWindow K = 128 |
| pem-headerless-body | 无 BEGIN：连续两行（中间只允许载体行）各有一段恰好 64 字符的 base64，且第一行以 MII 开头 | headerlessLineLength 64、headerlessLead MII |

- 逻辑行：裸换行、转义换行（任意层反斜杠）、XML 的 `&#13;` 与 `&#10;`、JSON 数组“引号 , 引号”的项界都断行。base64 段把 `\/` 与 `\u002f` 一类转义计为段内字符。载体的键（不超过 32 字符）与 XML 标签名不遮（补丁 `:35-44`）。
- 规则数据：`PEM_LIMITS`（`:124-130`）。`PEM_RULES` 的每条都带正例，以及反例的 `kept` 片段（`:207-368`），由 `validatePemRules` 校验（`:1506` 起）。另有专项生成器 `pemGrammar.ts`（633 行）和 10,000 例模糊测试（补丁中的 `test/redaction-floor-fuzz.test.ts` 片段）。
- 复杂度（本次实测返工半成品，只测检测器本身，附录 C）：
  - 单物理行 JSON 载体里，无 BEGIN 块反复停止、END 在 K 行之外：281 KB、1.1 MB、4.5 MB 分别为 3.5、9.7、38.2 ms，每 4 倍输入涨 2.8 和 3.9 倍，是线性的；同输入上 v3 为 18、72、301 ms。
  - 单行 BEGIN 块的停止形态：0.10、0.30、1.12 ms。
  - **不确定**：我没有拿到第一轮复查用的原始形态，XML `&#10;` 载体也没测。半成品的返工是否通过，需要复查重新判定。
- 推断的残余缺口（只读代码，未实测）：
  - **L18**：无 BEGIN 规则只认 MII 开头、恰好 64 列。PKCS#8 的 EC 私钥以 `MIG` 开头，SEC1 以 `MHc` 开头，`base64` 命令默认 76 列折行，这些写法都不命中。
  - BEGIN 路径的标签用 `PRIVATE_LABEL`（`:375`），能覆盖 OPENSSH、ENCRYPTED、PGP … BLOCK。
- 见证闸门另有一套 PEM 判定（`witnessGate.ts` 中 PEM_LOOKAHEAD_CHARS 1024、PEM_MAX_SKIPPED_LINES 8、单行累计 64），口径与状态机不同。

---

## 5. T2 关键字层（RED-P4d，未开工）

包说明要求（run24 RED-P4d）：

- 分隔符：启用 `:=`、`::=`、`?=`；不启用 `+=`。
- 键表按分词匹配：`AUTH_TOKEN_2`、`API_KEY_PRIMARY`、`passwd`、`passphrase`、`client_secret`，以及整键或分段的 `pwd`。
- 命令行与连接串：`--password v`、`curl -u user:pass`、ODBC `Pwd=`。
- YAML：块标量，以及敏感键下的嵌套映射或序列。
- 逐条定夺以下写法：`token := v`、`??=`、悬空键后带 `NN:` 前缀的值、HOCON `${?X}`、YAML `!secret`、类型注解后的赋值、`Hunter{1}…}` 尾段、logfmt 载体。
- 低精度项附语料误伤成本，按 D10 决定是否启用。

这些目标写法在 HEAD 门面上全部露出（附录 A）：L12a `:=`、L12b `=>`、L12c `==`、L12d `${X}tail`、V2-1、V2-2、V2-3、V6-1 `--password`、V6-2 `Pwd=`、V6-4 `curl -u`、YAML 块标量、嵌套映射。L12f 由 T1 url-userinfo 遮住。V6-3 `.netrc` 只在 terminal 和 secret-bearing 来源下由 T3 遮住（D10 的口径）。

---

## 6. T3 按来源追加（`sourcePolicy.ts`）

### 6.0 编排与来源分类

- `sourcePolicyRulesFor`（`:423-430`）：只有 terminal 与 secret-bearing 有规则；source、config、no-file、unknown 与门面逐字相同。
- `runSourcePolicyFloor`（`:1580-1727`）分以下几步：
  1. 跑一遍未知来源底线，也就是门面；
  2. 在原文上算 T3 区间（`detectSourcePolicySpans` `:1395-1423`，触发词检查在 `:1407`，前提检查在 `:1410`）；
  3. 两条快路径：no-span 与 covered；
  4. 其余进入合并路径：未知来源遮住的位置作为种子并入第一轮，再走不动点。

  这一整套是为了在多版本底线下构造性地保证不变量 A。单一版本下 A 变成“区间并集”这一结构性质，种子、快路径、provenanceRerun、replayShare 都可以退出。
- 来源分类表（`evidenceFileClass.ts:52-196`）：
  - basename 12 条、扩展名 1 条、目录段 1 条；
  - name-token 1 条：secret(s)、credential(s)、password(s)、passwd，不论扩展名都归入；
  - config-name-token 1 条：token(s)，只在扩展名不在源码表时生效；
  - 源码扩展名表：`:199-231`。

  判定全按小写，只依据可信元数据。terminal 条目的 file 来自命令 token，不可信，一律按终端处理（`:331-342`）。

### 6.1 secret-bearing-every-value（`:211-272`，扫描器 `:642-807`）

- 意图：secret-bearing 文件里每个取值都遮，键名与结构保留。
- 写法（HEAD）：
  - 键值行：缩进、可选的 `- `，键是引号串或第一个分隔符前的片段，分隔符取 `::=`、`:=`、`=`、`:` 中最先出现的（`parseKeyValueHead` `:562-610`）。值遮引号内侧，引号本身保留。
  - YAML 块标量；悬空键下更深缩进的行。
  - 序列项 `- v`。
  - 多行引号值的续行，包括续行闭引号之后的取值。
  - 同一行 JSON 里的字符串与原子值（`scanJsonLine` `:759-807`）。
  - code.search 的 `NN: ` 前缀跳过。
- 漏洞：
  - **L12**（第八轮确认）：JSON 行内的数字、布尔、null 数组；JSON 行内引号未闭合时的续行；YAML `''` 转义；紧贴闭引号的后缀；同一行先有闭合值、行尾引号未闭合；`"""`；多行 JSON 数组；YAML 多行 flow 序列和映射。成因见 `:541-542`、`:773-776`、`:787`、`:799`、`:717-722`。暂停的 RED-P4e3 补丁上这 8 种全部遮住（附录 B）。
  - **L13**（backlog，补丁上仍露出）：HCL heredoc `<<EOF`；YAML plain 多行标量续行（附录 B）。
- 误伤（**M10**，名称优先的设计取舍）：
  - `app/ui/PasswordField.tsx`、`lib/secret_key.rb` 这类源码，每个值都被遮；`<input type={type} maxLength={64} />` 被遮到行尾（附录 A `mf-sb-tsx`、`mf-sb-rb`）。
  - `.env.example` 的 `PORT`、`NODE_ENV`、`LOG_LEVEL` 都被遮。
  - secret-bearing 条目丢弃 range、不回读（`evidenceFileClass.ts:5`），这些文件的 coreCode 在台账通道里拿不回原文。
- 复杂度：
  - 逐行一遍，引号闭合止于行尾，O(n)。
  - `scanJsonLine` 的 `text.indexOf('"', at)` 会越过行尾（`:768-771`）。它只在本行有引号时调用，越界部分在相邻含引号的行之间分摊，总量线性。这是推断，未做对抗实测。

### 6.2 terminal-env-sensitive-key（`:273-314`，扫描器 `:931-1112`）

- 意图：终端输出里 env 形态的 `KEY=VALUE`，键里任意位置出现敏感词就遮值。敏感词有 10 个：pass、pwd、secret、token、key、auth、cred、private、cookie、session，做子串匹配（`:153-164`）。
- 写法：
  - 行首前缀（缩进、`+ `、export、setenv、set、env、declare -x）时，值取到行尾；
  - 行内形态取到空白或分隔符；
  - 引号值遮引号内侧，未闭合时向后最多 64 行；
  - 键前的前导字符：`[\s;&|(\`'"=,?]`（`:1042`）。
  - `nextEnvAssignment`（`:1055-1073`）是与声明正则逐个等价的线性实现，由模糊测试比对（`test/redaction-source-policy.test.ts:668-737`）。
- 漏洞（**L14**，backlog，附录 A 全部复现）：
  - csh 的 `setenv K V`；
  - `[K=v]`、`{K=v}`、`x:K=v`，前导字符不在集合里，键又不含旧版本关键字时露出；
  - 行内 `$'..'` 只遮 `$`；
  - 反斜杠续行的第二行；
  - 引号值超过 64 行时只遮首行，记 quote-continuation-limit（`:852`、`:868-870`）。这个有界窗口触顶时向少遮的方向退化。
- 误伤：
  - **M08**：`AUTHOR`、`MONKEY`、`PASSTHROUGH`、`TOKEN_LIMIT`、`SSH_AUTH_SOCK` 的值被遮。设计接受终端多遮，但子串匹配误伤面很大。
  - **M09**：在终端里 cat 源码时，`if (a.token==b)` 中的 `=b)` 被遮（附录 A）。
- 复杂度：O(n)，用行内终点缓存和双引号闭合表（`:897-910`）。引号续行最多 64 行，常数倍。

### 6.3 terminal-curl-verbose-auth-header（`:315-351`，扫描器 `:1135-1233`）

- 意图：`curl -v` 一类输出的 `>`、`<` 头行，头名带 auth、cookie、token、api-key、secret、session、password、credential（`:171`）时，整值都遮。
- 漏洞：
  - **L15（本次定位根因）**：triggers `['> ', '< ', '>\t', '<\t']`（`:324`）要求 `>` 后有空白，但形态 `[<>][ \t]?`（`:167-168`）与扫描器 `headerAt`（`:1183-1186`）都允许没有空白。全文只有 `>X-Session-Id: v` 一类写法时，整条规则被跳过，附录 A `hdr-nospace`、`hdr-nospace2` 露出。
  - 折叠续行（`> X: a` 下一行接 `>  b`）的第二行露出（`hdr-folded`）。backlog 写着“已留给 4f”。
- 误伤：名字带 session 或 auth 的非凭据头，例如 `X-Auth-Mode: none`，也被遮。这是推断，属于终端多遮的口径。
- 复杂度：O(n)。按 `<`、`>` 的出现位置向回跳过空白，每段空白只回扫一次。

### 6.4 terminal-kubectl-secret-data（`:352-378`，扫描器 `:1239-1290`）

- 意图：`kubectl get secret -o yaml` 输出中，`data:` 与 `stringData:` 下更深缩进子键的值。
- 前提：文档里有 `kind: Secret`，或 Secret 专有的 type（`:174-178`）。
- 漏洞（**L16**）：
  - flow 映射 `data: {tls.crt: …}` 露出（附录 A `kubectl-flow2`）。
  - `last-applied-configuration` 注解里明文复写的 JSON 值露出（`kubectl-lastapplied2`）。两种都在 backlog 中。
  - `-o json` 输出没有 YAML 的 `data:` 父行（`:181`），整个文档不在覆盖内。这是推断，未实测。
- 复杂度：O(n)，逐行。

### 6.5 netrc-password（`:379-407`，扫描器 `:1297-1325`）

- 意图：`.netrc` 形态里 `password` 记号之后的口令，记号之间可以跨行；password 后面紧跟关键字时口令为空。
- 前提：文档里同时有 `machine <host>` 与 login 或 password 记号（`:187-188`）。拆成两条，是为了避免跨文本的懒惰匹配出现平方级回溯。
- 生效来源：terminal 与 secret-bearing（D10）。未知来源下 V6-3 露出（附录 A），这是设计取舍。
- 复杂度：O(n)。行尾按匹配顺序缓存；逐字符的 `/\s/.test` 是常数。

---

## 7. 暂停补丁 RED-P4e3 的内容

- secret-bearing 追加扫描器 `scanSecretBearingAdditions`（补丁 `sourcePolicy.ts:1518` 起），与旧扫描器取并集，只增不减。
  - JSON/YAML flow 词法 `lexFlowLine`、`lexFlowSegment`（`:1147`、`:1188`）：容器栈可以跨行，但只有开符之后本行再没有内容的容器才带到下一行。
  - 引号读法：YAML 单引号（`:866`）、三引号（`:881`）、紧贴后缀 `gluedSuffix`（`:963`）。
  - `isMaskedRemainder`（`:917`）：把“引号后只剩标记”当作已遮值的渲染痕迹，不当作跨行引号，避免遮蔽随不动点轮次漂移。这一条只因多轮不动点存在，单一版本下可以去掉。
  - INI/TOML 节名不遮（`:1029`）。
  - 新的跳过种类 `flow-unclosed`。
- 编排：未知来源底线一律带来源表（`:2523`），provenanceRerun 去掉；报告新增 mergeReason、laterRoundHits、appendedChars、outputChanged（`:2303-2340`）。`ProductionEvidenceLedgerAuthority` 按“T3 是否实际有贡献”分两条 debug 消息。这些都是多版本编排的产物，单一版本下退出。
- 实测：第八轮的 8 种写法全部遮住，backlog 的两种仍露出（附录 B）。没有跑补丁的全量门禁和性能门禁，补丁是否完整未经复查。
- 线性：`gluedSuffix` 与 `scanAtom` 用 `text.indexOf("'", …)` 找引号，可能越过行尾（补丁 `:963` 起、`:1076` 起）。每行至多一次越界，越界止于下一个同类引号，总量线性。这是推断，未做对抗实测。

---

## 8. 未完成包对规则层的要求，及单一版本下的去向

| 包 | 状态 | 对规则或引擎的要求 | 单一版本下 |
|---|---|---|---|
| RED-P4c | 暂停 | PEM 状态机，见第 4 节 | 规则保留。要重新复查线性，复查口径中的“对四个版本零回退”改为“对历史回归样本零回退” |
| RED-P4d | 未开工 | T2，见第 5 节 | 必做，并且范围扩大：要吸收旧版本里全部的关键字类覆盖（3.7 节） |
| RED-P4f | 未开工 | 代理字节（`NN: `、`[evidence]`、`E-n=`、`:a-b`、`; `）；关键字预过滤快路径（key、token、secret、password、passwd、pwd、authoriz、bearer、cookie、sk-、aiza、begin、`://`、`\u`、ghp_、glpat-、xox、eyj、npm_，大小写不敏感）；processEvents 实例级 LRU；4× 性能门禁 | 代理字节与 LRU 保留。快路径改为“各规则触发词的并集”，自动生成（9.3 节）。4× 的分母原来是 v3，需要重新定义 |
| RED-P3b | 未开工 | 测试里带正文的 PEM 字面量移到 `.json` 夹具；守卫测试用 witnessGate 规则扫描 src、test、scripts | 保留，与版本无关 |
| RED-P5 | 未开工 | `tool_end` 的 error 走门面（D11）；ZE-1 例外：只由 `=<>!\|&` 组成、不超过 3 个字符、不与其他被遮字符相邻的段还原（D9 已批准） | D11 保留。ZE-1 的本意是修旧版本把 `===` 一类运算符遮掉的误伤；单一版本下可以直接让 T2 不产生这类区间，是否等价于 ZE-1 要交用户确认 |
| RED-P1b | 未开工 | FloorReport 的失败即关与降级计数接入台账与 processEvents 日志 | 保留“报告只含计数与种类”。多版本专有的种类（unaligned-line、重放失配、fixpoint-cap）随之消失 |
| RED-P4e3 | 暂停 | 第 7 节 | secret-bearing 的覆盖补齐保留；编排与报告字段退出 |
| RED-P4a3、RED-P4a4 | 暂停或未启动 | 追踪重放线性化 | 随 trackedReplay 退出，只留下教训：在区间循环里不要越过区间去扫描（9.4 节） |

---

## 9. 规则表达方式评估

### 9.1 数据化规则表：**采用，并合并成一张表**

- 现状：有四份结构相近、互不导入的表。
  - T1：`DetectorRule {id, tier, kind, sources, marker, prefilter, pattern, locate, examples, negativeExamples}`（`detectors.ts:152-179`）；
  - PEM：`PemRule {…, limits, negativeExamples: {text, kept[]}}`（补丁 `:146-155`）；
  - T3：`SourcePolicyRule {…, matcher, pattern, gates, triggers}`（`sourcePolicy.ts:93-114`）；
  - 见证闸门：`WitnessGateRule {id, kind, pattern, examples, negativeExamples, confirm?}`（`witnessGate.ts:45-57`）。
- 问题：
  - 同一类秘密在 T1 与闸门里口径不一致：fine-grained PAT、npm、anthropic 的长度和形态都不同，闸门没有 AWS，JWT 的写法也不同（3.1 节表与 `witnessGate.ts:482`）；
  - PEM 有两套判定（第 4 节末）。
  - `locate` 与 `matcher` 是代码，所以“数据化”只到元数据层。
- 建议：一张表，每条规则带：
  - `tier`：format、keyword、source；
  - `scope`：生效来源；
  - `marker`；
  - `trigger`：必须出现的字面量；
  - `matcher`：声明形态加线性实现；
  - `bounds`：每个窗口的上限与触顶时的行为；
  - 正例 `{text, secrets, context?}`；反例 `{text, kept[]}`，沿用 PEM 的写法；
  - `gate`：是否属于见证闸门的子集；
  - `history`：指向台账中历史备注的条目。

  闸门从同一张表里按 `gate` 取子集，不再另写一份。

### 9.2 正反例自检：**采用，并补上独立来源的样本**

- 现有检查：
  - `validateDetectorTable`（`detectors.ts:2698-2774`）检查 id 唯一、候选带 g 标志、预过滤不带标志也没有捕获组、预过滤命中正反例里的每个候选、T1 对全部来源生效、正例秘密被完整覆盖、反例在整张表上不产生区间。由 `test/redaction-detectors.test.ts:119` 强制执行。
  - T3 测试逐来源检查正例与反例，并要求每条规则都补上未知来源底线的真实缺口（`test/redaction-source-policy.test.ts:161-280`）。“补上缺口”的对照对象是旧底线，统一后要改成“与去掉本条规则相比”。
- 局限：正例与生成器 G 都出自同一个作者对实现的理解。第八轮的 L01 就因为 G 的截断维度与实现口径相同而漏掉。backlog 中十几种写法都是复查者在语料之外找到的。
- 建议：
  - 正例的写法维度从真实格式取：本仓工具的截断说明（`router.ts:495`、`strip.ts:69`、`code.ts:2824`、`ContextWindow.ts:1622`）、`curl -v`、kubectl、各语言字面量。
  - 历史回归样本从 git 历史一次性推导，只存输入和应遮位置，作为第二个独立来源。
  - 反例统一用“必须原样保留的片段”，用来度量误伤。

### 9.3 前缀预过滤：**采用，但必须能证明是必要条件**

- T1：合并预过滤（`detectors.ts:2592-2625`）每条规则一个捕获组，全文只扫一遍。必要性靠两件事支撑：构建期在正反例候选上检查（`:2719-2733`），差分测试把“去掉预过滤”与正式结果在正反例、G、模糊语料、仓库源码上比对（`test/redaction-detectors.test.ts:166-185`）。这仍是抽样，不是证明。
- T3：triggers 是区分大小写的子串（`sourcePolicy.ts:1407`），没有任何必要性检查，并且已经出错（L15）。
- RED-P4f 的全局关键字快路径必须逐个证明，四个基线和全部检测器在无关键字文本上都恒等。
- 建议：
  - 每条规则的 `trigger` 取它的 matcher 必然包含的字面量，构建期由形态自动推导，或做机械检查。
  - 全局快路径取各规则 trigger 的并集，由表自动生成，不再手写关键字清单。
  - 多字面量一次扫描，可以是并集正则，也可以是 Aho-Corasick 一类结构，业界做法见 `<workspace>/AlembicAgent/tmp/ctl/redaction-analysis/practice.md` 的 gitleaks keywords 与 trufflehog Aho-Corasick 条目。

### 9.4 有界扫描：**采用，但触顶一律向多遮退化，并统一扫描原语**

| 窗口 | 位置 | 触顶后的行为 | 方向 |
|---|---|---|---|
| MAX_VALUE_SCAN 4096（引号、花括号组） | `detectors.ts:345` | URL 退回不配平读法并遮到组末（`:2475-2484`）；认证头不吸收这个组；引号值按不带引号读，值为空 | URL 多遮；头与 Cookie **少遮** |
| TRUNCATION_WINDOW 96 | `:261` | 窗口外的标记不认 | 少遮（L01 同族） |
| MAX_SCHEME_LENGTH 40 | `:2419` | 不当作 URL 候选 | 少遮 |
| SIMPLE_GROUP_SCAN 64 | `:397` | 交给配平器，结论相同 | 中性 |
| ENV_LINE_PREFIX_MAX 256 | `sourcePolicy.ts:150` | 按行内形态处理，值取到空白 | 少遮 |
| QUOTED_CONTINUATION_MAX_LINES 64 | `:852` | 只遮首行 | **少遮**（L14 实测） |
| PEM ELISION_WINDOW 80、QUOTED_KEY_WINDOW 32、K 128 | 补丁 `pemStateMachine.ts:382`、`:389`、`:127` | 不当作省略标记或载体键；超过 K 行不续扫 | 少遮或多遮各有 |

- 建议：
  - 统一规定：窗口触顶时，至少遮到窗口末或行末，并记诊断计数。
  - 扫描只用引擎提供的原语，例如行表、引号位置表、只在区间内工作的扫描函数，不在规则里直接用全文 `indexOf` 或带 lastIndex 的正则去越过区间。2026-10-22 到 23 日连续出现 4 处超线性（4b 授权段、4c PEM 前瞻、4a decodeLiteral、4a2 collectStructure），都是逐项循环越过区间扫描（`checkpoint-2026-10-12.md` 2026-10-23 条）。
  - 每条规则配线性测试，用 CPU 时间、隔离运行。

### 9.5 其它值得保留的表达方式

- 区间都在原文上计算，取并集后一次渲染，不在别的规则输出上继续匹配。这个结构性质让“只增”成立。
- 手写的线性扫描器保留声明形态的正则作为规格，并用模糊语料做差分（`nextEnvAssignment`、`verboseHeaderMatches`、`simpleGroupEnd`、`isRegexSpaceCode`）。
- 诊断经 sink 只记规则 id 与事件种类，不含正文。
- 每次调用私有的 scratch，没有模块级可变状态。

### 9.6 不建议沿用

- 标记由“历史缺口优先”决定。单一版本下每条规则要声明自己的标记。与旧输出不同的标记属于可见差异，要列出来：AIza 原来沿用 `[redacted-google-api-key]`，AWS 原来沿用 v3 的 `[redacted]`。
- 为不动点设计的规避手段：ListCover 防膨胀、`isMaskedRemainder`、触发前缀保留、`already-masked` 中“由多个标记拼成”的跳过。单一版本做一次渲染，保留“标记是原子”就足以保证幂等，这些可以去掉。是否去掉 ListCover 涉及误伤 M02 的取舍，交用户决定。
- T3 每个扫描器自己切行、自己闭合引号（`splitTextLines` `:461`、`closingQuote` `:505`、`lineEndFrom` `:840` 各写一份）。应当改用共享的词法原语。

---

## 10. 已知漏洞与误伤汇总

“四版”指四个历史版本的输出：`----` 表示四个都漏，`M` 表示该版本遮住。

| 编号 | 规则 | 写法（合成） | 来源 | 四版 | HEAD | 统一引擎建议 |
|---|---|---|---|---|---|---|
| L01 | 前缀 token、URL 口令 | 截断标记与切点之间有换行（本仓四种截断格式） | 第八轮确认 | ---- | 露出 | 截断识别下沉到引擎，接受换行加本仓截断格式 |
| L03 | jwt | 两段加 `…` | backlog | ---- | 露出 | 加截断形态 |
| L04 | azure-sas | `%26sig=`；`sig=` 在 `sv=` 之前 | backlog | ---- | 露出 | 放宽前导与 sv 的位置 |
| L05 | cookie | 引号里带空格的值 | backlog | ---- | 露出（记计数） | 待定：载体引号的判定方向 |
| L05b | authorization | `Bearer "x"` | backlog | ---- | 露出（不记计数） | 引号凭据 |
| L06 | cookie、auth-param | 引号未闭合 | backlog | ---- | 露出（记计数） | 有界扫描触顶时向多遮退化 |
| L07 | cookie | 值后紧贴下一个头名 | backlog | ---- | 露出 | 与认证头共用紧贴头名截断 |
| L08 | authorization | `X-Authorization:`、`HTTP_AUTHORIZATION:` | backlog | ---- | 露出（只遮方案词） | 头名允许前缀 |
| L09 | （缺规则） | OpenAI `sk-`、`sk-proj-` | 本次 | v0、v3 遮 | 由底线遮住 | 移植为 T1，加左边界 |
| L10 | PEM | 9 种写法 | 失败目录 | 大多 ---- | 露出 | RED-P4c |
| L11 | （缺 T2） | `:=`、`=>`、`==`、`${X}tail`、V2-1..3、`--password`、`Pwd=`、`curl -u`、YAML 块与嵌套 | 失败目录 | ---- | 露出 | RED-P4d |
| L12 | secret-bearing | 8 种（第 6.1 节） | 第八轮确认 | ---- | 露出 | RED-P4e3 已修，待复查 |
| L13 | secret-bearing | HCL heredoc、YAML plain 续行 | backlog | ---- | 露出（补丁上也露出） | 新增写法 |
| L14 | terminal env | setenv、`[K=v]`、`{K=v}`、`x:K=v`、`$'..'` 行内、反斜杠续行、超过 64 行 | backlog | ---- | 露出 | 扩展前导与形态，触顶时多遮 |
| L15 | curl 头 | `>` 后无空白；折叠续行 | 本次定位 / backlog | ---- | 露出 | 触发词按必要条件推导 |
| L16 | kubectl | flow 映射；last-applied 注解；`-o json`（推断） | backlog / 推断 | ---- | 露出 | 新增写法 |
| L17 | jwt | JWE 五段（推断） | 推断 | 未测 | 推断露出 | 评估 |
| L18 | PEM | `MIG`、`MHc` 开头的无 BEGIN 正文；76 列折行（推断） | 推断 | 未测 | 推断露出 | 评估 |
| P1 | url-userinfo | 未闭合 `{` 组里密集的“`[` + 非 ASCII” | 第八轮确认 | — | 门面约 18× v3，线性 | 截断预检收紧；不再逐位置跑正则 |
| M01 | （旧 `sk-`） | `task-…` 被改写 | 设计文档 3.2 / 本次复测 | v0、v3 都改 | 被改 | 有意差异：加左边界后不再改写，**需用户确认** |
| M02 | cookie | 列表里非敏感的名字和值 | 设计取舍 | 不改 | 被遮 | 交用户决定是否改成逐值遮 |
| M03 | cookie | `Set-Cookie: SameSite=Lax is…` | 本次 | 不改 | 被遮 | 交用户决定；不得按值形态放行（设计 RC-1） |
| M04 | authorization | 代码里的标识符、`required for` | 本次 | 大多已改 | 被遮 | 与 T2 一并定 |
| M05 | 前缀 token | `ghp_xxxx...` 文档占位 | 本次 | 不改 | 被遮 | 低优先级 |
| M06 | url-userinfo | `ws://server:port...` | 本次 | 不改 | 被遮 | 低优先级 |
| M07 | azure-sas | `sig=REPLACE_WITH_SIG` | 本次 | 不改 | 被遮 | 低优先级 |
| M08 | terminal env | `AUTHOR`、`MONKEY`、`PASSTHROUGH`、`TOKEN_LIMIT`、`SSH_AUTH_SOCK` | 本次 | 不改 | 被遮 | 子串匹配改为分词匹配需评估泄漏面，**需用户确认** |
| M09 | terminal env | 终端里的源码 `a.token==b` | 本次 | 部分已改 | 被遮 | 同上 |
| M10 | 来源分类 + secret-bearing | `PasswordField.tsx`、`lib/secret_key.rb`、`.env.example` | 设计取舍 | 不改 | 每值都遮，且不回读 | 交用户决定名称优先是否只对非源码扩展名生效 |

第八轮确认、尚未在本表列出的两条，属于多版本机制，随多版本退出：

- provenanceRerun 的额外开销 5.2–9.0 个 HEAD；
- “appended redaction” 诊断口径错误。

---

## 11. 复杂度汇总

| 规则或部件 | 时间 | 空间 | 已知超标或风险 |
|---|---|---|---|
| T1 合并预过滤 | O(n·r)，r ≤ 14，常数 | O(r) | AWS 预过滤首字符是 `A`，在密集 `A` 的文本上约 1.2× v3 |
| 前缀 token、jwt、sas | O(n) | O(1) 加字节缓冲 | — |
| authorization、cookie | O(n log n) 以内（引号闭合与分隔符二分） | O(n) 位置表 | — |
| url-userinfo | O(n)，常数可到约 96（逐位置跑截断正则） | O(n) 类型数组 | P1：约 18× v3 |
| PEM（暂停） | 两种自构形态上 O(n) | O(K) 队列 | 复查原始形态未测 |
| T3 各扫描器 | O(n)；引号续行常数 64 | O(n) | — |
| T3 编排（多版本） | 门面加 T3 加一次合并渲染加不动点确认；provenanceRerun 时 +5–9 个 HEAD | O(n) 来源表 | 随多版本退出 |
| 单一版本预期 | 各规则一遍加一次并集加一次渲染 | O(n) | 待统一设计确定性能基准（不再有 v3 分母） |

---

## 12. 不确定项

1. PEM 半成品的返工能否通过复查：我只测了两种形态，没有拿到第一轮复查的原始输入（第 4 节）。
2. L16 的 `-o json`、L17、L18 只来自代码推断，没有实测。
3. RED-P4e3 补丁的 `indexOf` 越过行尾、`scanJsonLine` 越过行尾这两处，按摊销分析是线性的，没有做对抗计时。
4. 我测得的 URL 授权段性能倍数（约 18×）高于第八轮审计的 10–14×。差异可能来自测量方法：本次用 CPU 时间、规模不同。线性的结论两次一致。
5. 关键字类覆盖全在旧版本里这一结论，只按附录 A 的例子和 T1、T3 表内没有关键字规则推出。完整的旧规则清单以历史规则账为准。

---

## 附录 A　HEAD 实测（门面或台账入口；`t1` 为 T1 规则命中；四版按 v0 v1 v2 v3 排列）

| 用例 | 入口与路径 | t1 | 四版 | 秘密露出 | 输出（节选） |
|---|---|---|---|---|---|
| trunc-nl-router | 门面 | — | ---- | 是 | 原样 |
| trunc-nl-strip | 门面 | — | ---- | 是 | 原样 |
| trunc-nl-url | 门面 | — | ---- | 是 | 原样 |
| trunc-sameline | 门面 | github-token | ---- | 否 | `x [redacted-api-key]... [truncated]` |
| jwt-two-seg-ellipsis | 门面 | — | ---- | 是 | 原样 |
| sas-encoded-amp / sas-first-param | 门面 | — | ---- | 是 | 原样 |
| cookie-quoted-space / cookie-unclosed | 门面 | — | ---- | 是 | 原样 |
| auth-scheme-quoted | 门面 | — | ---- | 是 | 原样 |
| authparam-unclosed | 门面 | authorization-header | ---- | 是 | `…[redacted-token], response="SYNTH…` |
| cookie-glued-auth | 门面 | cookie-header | ---- | 是 | `Cookie: [redacted-token]Authorization: [redacted] SYNTH…` |
| prefixed-header-name / -env | 门面 | — | ---- | 是 | `X-Authorization: [redacted] SYNTH…` |
| L07e/L07f/L07g/L07i/L09a/L09b/V4-3/V4-5/headerless | 门面 | — | ---- | 是 | 正文原样（L07e、L07f 只有行号或路径被换成标记） |
| L12a/b/c/d | 门面 | — | ---- | 是 | 例如 `PASSWORD :[redacted] SYNTH…` |
| L12f | 门面 | url-userinfo | ---- | 否 | `postgres://u:[redacted]@db/app` |
| V2-1/2/3、V6-1/2/4 | 门面 | — | ---- | 是 | 原样 |
| V6-3 | 门面 / terminal | — | ---- | 是 / 否 | terminal：`… password [redacted]`（netrc-password） |
| yaml-block / yaml-nested | 门面 | — | ---- | 是 | 只遮第一行或 `prod:` |
| hcl-heredoc | secret-bearing（`prod.tfvars`），covered | — | ---- | 是 | `db_password = [redacted]\nSYNTH…\nEOF` |
| yaml-plain-cont | secret-bearing，merged | — | ---- | 是 | 续行原样 |
| kubectl-flow2 / kubectl-lastapplied2 | terminal | — | ---- | 是 | flow 值与注解 JSON 原样 |
| env-ansi-inline | terminal | — | ---- | 是 | `SVC_CRED=[redacted]'SYNTH… x'` |
| env-backslash-cont | terminal | — | ---- | 是 | 第二行原样 |
| env-bracket2 / env-brace2 / env-colon3 / env-csh-setenv | terminal，no-span | — | ---- | 是 | 原样 |
| env-65-lines | terminal | — | ---- | 是 | 首行之后的 66 行原样 |
| hdr-nospace / hdr-nospace2 | terminal，no-span | — | ---- | 是 | 原样 |
| hdr-folded | terminal | — | ---- | 是 | 第二行原样 |
| mf-auth-identifier | 门面 | authorization-header | MMMM | — | `Authorization: [redacted], Accept: json` |
| mf-auth-prose | 门面 | authorization-header | MMMM | — | `Authorization: [redacted] [redacted-token] admin routes` |
| mf-auth-prose2 | 门面 | authorization-header | --MM | — | `Authorization: Bearer [redacted-token] is sent…` |
| mf-cookie-list | 门面 | cookie-header | ---- | — | `Cookie: [redacted-token]` |
| mf-cookie-prose | 门面 | cookie-header | ---- | — | `Set-Cookie: SameSite=[redacted-token] is the default` |
| mf-url-template | 门面 | url-userinfo | ---M | — | `postgres://${user}:[redacted]@${host}:5432/db` |
| mf-url-trunc-word | 门面 | url-userinfo | ---- | — | `ws://server:[redacted]...` |
| mf-gh-doc | 门面 | github-token | ---- | — | `tokens look like [redacted-api-key]... in the UI` |
| mf-sas-doc | 门面 | azure-sas-signature | ---- | — | `…&sig=[redacted-token]` |
| mf-aws-example | 门面 | aws-access-key-id | ---M | — | `aws_access_key_id = [redacted]` |
| `sk-proj-…`、`sk-…` | 门面 | — | v0、v3 遮 | 否 | `"[redacted-api-key]"` |
| `task-…` | 门面 | — | v0、v3 都改 | — | `ta[redacted-api-key] finished` |
| `AIza…` | 门面 | google-api-key | v0、v3 遮 | 否 | `"[redacted-google-api-key]"`（标记来自旧版本） |
| `glpat-…` | 门面 | gitlab-pat | v0、v3 不遮 | 否 | `[redacted-api-key]` |
| mf-env-author | terminal，merged | — | ---- | — | `AUTHOR=[redacted]`、`MONKEY=[redacted]`、`PASSTHROUGH=[redacted]`、`TOKEN_LIMIT=[redacted]`、`SSH_AUTH_SOCK=[redacted]` |
| mf-env-code | terminal，merged | — | --M- | — | `if (a.token=[redacted] { tokenCount=[redacted]; }` |
| mf-sb-tsx | secret-bearing（`PasswordField.tsx`） | — | ---- | — | `const type = '[redacted]';`、`<input type=[redacted]` |
| mf-sb-envexample | secret-bearing（`.env.example`） | — | ---- | — | `PORT=[redacted]` 等 3 行 |
| mf-sb-rb | secret-bearing（`lib/secret_key.rb`） | — | ---- | — | `LENGTH = [redacted]`、`def self.load = [redacted]` |

“四版”一列在有秘密的用例里表示该版本输出不含秘密的前 8 个字符，在误伤用例里表示该版本改写了输入。

## 附录 B　HEAD 与 RED-P4e3 补丁对比（台账入口，secret-bearing 上下文）

| 用例 | HEAD | 补丁 |
|---|---|---|
| JSON 数字数组 | `"backup_codes":[12345678,87654321]` 露出 | `[[redacted],[redacted]]` |
| JSON 行内未闭合续行 | `"note": "SYNTHn1\nSYNTHn2"` 露出 | `"[redacted]\n[redacted]"` |
| YAML `''` | `'[redacted]''s SYNTHsq1'` | `'[redacted]'` |
| 紧贴后缀 | `"[redacted]"SYNTHglue1` | `"[redacted]"[redacted]` |
| 行尾未闭合加续行 | `"c": "SYNTHjtail1\nSYNTHjtail2"` 露出 | `"[redacted]\n[redacted]"` |
| `"""` | 原样 | `"""[redacted]\n[redacted]` |
| 多行 JSON 数组 | 原样 | 元素都遮 |
| YAML 多行 flow 序列 | 原样 | 元素都遮 |
| HCL heredoc | 正文露出 | 正文露出 |
| YAML plain 续行 | 续行露出 | 续行露出 |

## 附录 C　性能实测（`process.cpuUsage`，先预热，取最小值；load average 约 7–8）

| 形态 | 规模 | v3 | 被测 | 被测 / v3 |
|---|---|---|---|---|
| `x://u:{` + `'[\u00a0'×4k`，T1 单独 | 16 KB / 64 KB | 0.18 / 0.70 ms | 1.51 / 3.66 ms | 8.5× / 5.2× |
| 同上，门面 | 16 KB / 64 KB | 0.18 / 0.70 ms | 3.24 / 12.59 ms | 18.3× / 18.0× |
| PEM 半成品：单行 JSON，无 BEGIN 块反复停止 | 281 KB / 1.1 MB / 4.5 MB | 18 / 72 / 301 ms | 3.5 / 9.7 / 38.2 ms | 远低于 v3，线性 |
| PEM 半成品：单行 BEGIN 后反复停止 | 149 KB / 593 KB / 2.4 MB | 2.0 / 7.8 / 33.6 ms | 0.10 / 0.30 / 1.12 ms | 线性 |
