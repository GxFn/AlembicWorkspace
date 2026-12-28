# 脱敏历史规则备注：四个版本、多版本机制与统一引擎中的归宿

- **日期**：2026-10-23 起草，2026-10-26 整理。RU-01 完成后回填第 8 节的推导数据，RU-15 定稿。
- **为什么有这份文件**：【用户决定】2026-10-23 原话：“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么，你没有信心完成一份更完美的版本么，历史信息作为备注和文件保存，不要再代码库里做多版本”。统一引擎落地后，AlembicAgent 代码库里不再保存或运行 `src/agent/utils/Redaction.ts` 的任何旧版本。旧规则的原文要点、语义、正反例、演变原因和已知问题记在这里；旧行为的“应遮位置”以回归样本数据的形式存在仓库测试夹具里（第 8 节）。旧代码本身只在 git 历史中，随时可以用第 9 节的命令取出。
- **权威说明**：
  - 本文记录的是事实（规则原文、探针输出、提交说明）与总控的分析，不是用户决定。
  - “回归样本作为测试数据保存”是总控对用户“文件”一词的解读，交设计评审时一并确认（设计 Q-01）。
  - 统一引擎对历史行为的每一处有意差异，以用户逐条批准为准（设计第 8 节、迁移计划 G1）；本文第 7 节写的是设计提议的归宿，批准结果在 RU-11 后回填。
- **底稿与配套**：
  - 底稿：`redaction-unified-2026-10-23/U1-history-rule-ledger.md`（下称 U1）。U1 附录 B 有 167 条探针的四版逐字输出，附录 C 是 28,080 组语法模糊的定义，附录 D 是计时数据。本文第 10 节摘录其中的代表探针。
  - 统一引擎设计：`redaction-unified-design-2026-10-23.md`（下称“设计”）。
  - 迁移计划：`redaction-unified-2026-10-23/migration-plan.md`。
  - 2026-10-19 的已批准设计：`redaction-design-2026-10-19.md`；决定记录：`decisions.md`。
- **写法**：
  - `v2:L17` 表示 `git show d113986:src/agent/utils/Redaction.ts` 的第 17 行；`[kv11]` 表示 U1 附录 B 的探针编号。
  - 秘密样本都是合成值，带 `SYNTHETIC` 或明显的假值。
  - 不确定的地方标“（不确定）”，推断标“（推断）”。

---

## 1. 谱系

| 代号 | 提交 | 日期 | blob（短） | 行数 | 来由 |
|---|---|---|---|---|---|
| v-pre | `08f2102` | 2026-05-24 | 无独立文件 | 10 | `AgentRuntime.ts:2164-2173` 的私有函数。提交 “Add agent process progress payloads”：开发者过程事件（LLM 输入输出、工具回执、nudge、元数据）需要 developer-safe 文本 |
| v0 | `246055e` | 2026-07-04 | `f0a6f21` | 17 | Wave A E1：原样迁出为 `utils/Redaction` 单源，“行为字节不变，四规则+顺序逐条钉测”；台账落盘与 LLM 工件共用 |
| v1 | `1b394ce` | 2026-09-19 | `feaa122` | 24 | 大提交 “fix: harden agent runtime and memory boundaries”，正文没有单独说明脱敏；原因见 v1:L11 注释 |
| v2 | `d113986` | 2026-09-26 | `c3e65b2` | 89 | “fix(agent): preserve redaction and diagnostic fidelity”，正文为空；行为说明在 `d113986:docs/execution-lifecycle.md:13` |
| v3 | `b60a61e` | 2026-10-11 | `2a8dad0` | 460 | 审阅包 L5-P4（对应 `layers/L5-agent-execution.json` 的 I26） |

- v-pre 到 v0 函数体没有改动；`b60a61e^` 的 blob 就是 v2。
- 全长 blob id（推导与回归样本 manifest 使用）：v0 `f0a6f21a523807ec4cd129d94b40899c63520124`，v1 `feaa1229ca6eb2d6ce3019f13e74a287777a5551`，v2 `c3e65b20e96c4f86d8ab22ad1bb35cefa1a88f20`，v3 `2a8dad0b5fbc6a585e9949d0c71536f96ff36bdb`。
- v3 之后 `Redaction.ts` 变成 92 行门面，规则本身不再变化，叠加的是多版本底线机制（第 6 节）。

---

## 2. 四个版本各自的规则

四个版本都是“对整段文本做一串正则替换”，规则之间串行，前一条的输出是后一条的输入。这一点决定了它们的很多回退：后执行的规则看到的是已经被改写的文本。

### 2.1 共用部件

- **关键词表 K0**：`api[_-]?key|token|secret|password|authorization`，四版不变。不在表内的词：`passwd`、`pwd`、`pass`、`credential(s)`、`cookie`、`session`、`private_key`（v3 用复合键补上最后一个）。
- **分隔符 S**：v0–v2 是 `\s*[:=]\s*`，任一 `:` 或 `=` 都算，前后空白可以跨行，所以 `==`、`===`、`=>`、`::`、`:=` 的第一个字符也被当成分隔符。v3 改成 `(?<![=!<>])(?:=(?![=>])|:(?!:))`，排除了这些组合。
- **键边界**：v0–v2 的文本规则在关键字前没有左边界，后面必须紧跟分隔符，效果是“以关键字结尾的键”都算（`GITHUB_TOKEN`、`client_secret`、`mytoken`、`PGPASSWORD`），而 `passwordHash`、`tokenizer`、`max_tokens` 不算。v3 改为取完整标识符 `[\w$.-]+` 再由 `classifyKey` 判定后缀或复合（secret/private/access 紧跟 key）。
- **值字符类**：v0/v1 是 `[^\s"',}]{8,}`（至少 8 个字符）；v2/v3 是 `[^\s"',;{}\[\]()]+`（至少 1 个字符）。这一处改动是第 3、4 节多个现象的共同来源。

### 2.2 v0（含 v-pre）

**执行顺序**：R1 sk → R2 AIza → R3 Bearer（12 字符下限）→ R5 键值。

| 规则 | 要点 | 标记 |
|---|---|---|
| R1 `sk-` | `sk-(?:proj-)?[A-Za-z0-9_-]{12,}`，没有左边界；`(?:proj-)?` 冗余 | `[redacted-api-key]` |
| R2 `AIza` | `AIza[0-9A-Za-z_-]{20,}` | `[redacted-google-api-key]` |
| R3 Bearer | `(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}`，不分大小写，`\s+` 可跨行 | 保留 `Bearer `，凭据写 `[redacted-token]` |
| R5 键值（KV0） | `(K0\s*[:=]\s*["']?)[^\s"',}]{8,}` | 保留键、分隔符、开引号，值写 `[redacted]`，闭引号原地保留 |

- **覆盖**：env、YAML、INI、HTTP 头、CLI、日志、查询串中以关键字结尾的键的值；JSON 字符串内部未转义的 `password=…` 片段。sk 规则先于键值规则，所以 `api_key=sk-…` 先变成 `[redacted-api-key]`，再被键值规则整体换成 `[redacted]`（标记 18 个字符，满足下限）。
- **漏遮**：值短于 8 个字符；引号内多词值只遮第一个词（[kv4]）；JSON 键 `"password": …`（键与冒号之间隔着 `"`，[j1][j2][j3]）；Basic 凭据（值 `Basic` 只有 5 个字符，[ba1]）；转义 JSON；4 层及以上嵌套时只遮掉一串不少于 8 个的反斜杠，JSON 失效、秘密外露（[j11]）。
- **误伤**：不少于 8 个字符的源码值被改写，例如 `password: boolean;`（连 `;` 一起吞，[m5]）、`token: undefined,`（[m6]）、`apiKey: this.apiKey`（[m7]）、`use auth::token::Claims;`（[m10]）、`def load(token: Optional[str]) ->`（[optional-py]）；查询串中连同后续参数一起吞（[access_token-qs]）；`sk-` 无左边界（`task-scheduler-module` → `ta[redacted-api-key]`，[sk5]）；散文中 “Bearer” 后接不少于 12 字符的单词（[b4]）。
- **复杂度**：全部线性。

### 2.3 v1

**执行顺序**：R6 JSON 精确键 → R1 → R2 → R3 → R5 键值（KV1）。

| 变化 | 内容 |
|---|---|
| 新增 R6 | `("K0"\s*:\s*)"(?:\\.\|[^"\\])*"` → `$1"[redacted]"`：JSON 字段，键名恰好等于关键字（不分大小写），值是字符串时整值替换，JSON 仍可解析 |
| R5 改为 KV1 | 关键字后多一个可选引号 `["']?`，覆盖 `"password": value`、`'password': 'value'` |

- **原因**：v1:L11 注释“JSON 值可以含空格与转义引号；整值替换才能同时保证脱敏和 JSON 可解析性”；测试 `1b394ce:test/Redaction.test.ts:9-28`。
- **新问题**：`"password": 123456789` 输出成 `"password": [redacted]`，JSON 非法（[j2]）；多行引号值被吞掉换行，行数减少（[kv35]）。
- **漏遮**：带前缀的 JSON 键（`"db_password"`）的多词值只遮第一个词；数字、数组、对象类型的值；转义 JSON。
- **相对 v0**：没有回退（模糊 0 组），改进 3,825 组。

### 2.4 v2

**执行顺序**：深度守卫 → R7 JSON 字段 → R8 载体解码（递归）→ R9 未闭合引号值 → R10 引号值 → R1 → R2 → R3（无下限）→ R4 Basic → R11 裸值。R5、R6 删除。

| 规则 | 要点 |
|---|---|
| R7 JSON 字段 | `(?<!\\)("…")(\s*:\s*)("…"\|数字)`；对键 `JSON.parse` 后做后缀判定；数字值也写成 `"[redacted]"`；值内换行追加在标记后以守恒行数 |
| R8 载体解码 | 对每个 JSON 字符串字面量 `JSON.parse` 后递归脱敏，有改动才 `JSON.stringify` 回填；深度上限 8，超过写 `[redacted-nested-value]` |
| R9 未闭合引号值 | 关键字后的引号到文本末尾都没闭合时，开引号之后全部遮掉，不补闭引号 |
| R10 引号值 | 引号内整个值（多词、转义、跨行）写 `[redacted]`，引号保留；闭引号是下一个同种引号 |
| R3 Bearer | 去掉 12 字符下限（v2:L78 注释：Bearer 的协议语法没有 12 字符下限） |
| R4 Basic | `(authorization\s*[:=]\s*Basic\s+)[A-Za-z0-9+/=_-]+`，凭据写 `[redacted-token]`；R11 对 `authorization` 后紧跟 `Bearer`/`Basic` 放行（E4），避免把方案词当值遮掉 |
| R11 裸值 | `(K0(["']?)\s*[:=]\s*)(?!\\+["'])([^\s"',;{}\[\]()]+)`，没有长度下限；键带引号时替换值也加同种引号 |

- **依据**：提交正文为空。可依据的是 `d113986:docs/execution-lifecycle.md:13` 与测试名（`d113986:test/Redaction.test.ts:56-183` 共 15 组，`test/helpers/developerRedaction.ts` 覆盖三条真实消费链）。
- **扩覆盖**：引号值整段遮蔽、截断的引号值、短值、数字类型的 JSON 值、后缀判定的 JSON 键、多层编码载体、Basic 凭据、短 Bearer 凭据、换行数守恒。
- **回退**：见第 4 节 L-13、V5-1。
- **新误伤**：去掉下限、加上把 `==`、`=>` 的首字符当分隔符以后，大量源码被改写：`if (token =[redacted] null)`（[m1]）、`password: [redacted];`（[m4]）、`token :[redacted] nextToken()`（[m11]）、case 与三元（[m12]）、行号前缀（`10: const password =\n[redacted] getPassword();`，[m15][m16]）、`nextPageToken`（[m21]）、`Unexpected token: '[redacted]'`（[m23]）、`Bearer token` 散文（[b3]）、`Authorization: Token|Digest` 只遮方案词（[ba4][gp9]）、未闭合引号吞掉余文（[unterm-overmask]）、JSON 重新序列化改变转义写法 `a\/b` → `a/b`（[reenc]）。
- **字符级修误伤**：同一处值字符类改动也让 v2 不再吞掉 `password: boolean;` 的 `;`、Cookie 中的 `;`、`Optional[str])` 的 `)`（推断，提交没有说明）。
- **“遮了但没遮住秘密”**：v2 有一批遮蔽只遮了一个运算符字符或方案词，秘密本身外露，例如 `password :[redacted] "SYNTHETICvalue"`（[kv19]）、`'password' ='[redacted]' 'SYNTHETICvalue'`（[kv20]）、`password: [redacted]\n  SYNTHETICblockline`（[kv31]）、`Authorization: [redacted] SYNTHETIC0123456789`（[ba4]）。这类位置不应作为“必须继承”的应遮位置（第 7.3 节）。
- **复杂度**：R8 的 `JSON_STRING` 没有起点限制，平方级（第 5 节 Q1）；其余线性。

### 2.5 v3

**执行顺序**：深度守卫 → R12 敏感容器 → R7 → R8 → R13 PEM → R14 URL userinfo → R9 → R10 → R1 → R2 → R3 → R4 → R11（带 E1–E5 放行）。

| 变化 | 内容 |
|---|---|
| 键判定 | `TEXT_KEY` 取完整标识符；`classifyKey` 判 suffix 或 compound（`SECRET_KEY`、`AWS_SECRET_ACCESS_KEY`、`PRIVATE_KEY`、`secretKey`、`--secret-key`、`X-Access-Key`）；JSON 键先 `JSON.parse` 再判 |
| 分隔符收紧 | 排除 `==`、`===`、`=>`、`::` |
| R11 放行 E1–E5 | E1 键不敏感时放行，从键名之后继续扫描；E2 值以 `= < > ! \|` 开头；E3 case 标签与带空格的三元；E3′ 值像类型注解（`TYPE_NAMES`、`&`/`?` 开头、`X<…`、`X\|Y`、`X?`、后跟 `\|` 或 `[`）；E4 沿用 v2；E5 复合键的非字面量值（代码引用、调用、下标、`$` 变量等） |
| 新增 R12 敏感容器 | 敏感键下的整个数组或对象写 `"[redacted]"`；括号配对时 `"` 与 `'` 都当字符串定界；未闭合写 `"[redacted` 并遮到文末 |
| 新增 R13 PEM | `-----BEGIN …PRIVATE KEY[ BLOCK]-----` 之后的正文（字符类含字母、数字、`+/=`、空白、字面 `\n`/`\r`、RFC 1421/PGP 头行）写 `[redacted-private-key]` 并补回正文内全部换行；没有 END 也遮；证书不在范围；正文为空时原样 |
| 新增 R14 URL userinfo | `scheme://user:password@host` 的口令段写 `[redacted]`，贪婪到授权段内最后一个 `@` |

- **提交说明**（`b60a61e`）三段：分隔符与放行“so source code is no longer mangled”；补复合键、PEM、URL、敏感容器并保留标记、缩进、行数；不敏感候选键从值的位置继续扫描、两个平方级回溯写法改成线性。I26 的根因：误伤被持久化进证据台账，经 `evidence.get` 回到模型，Recipe 片段在下游逐字校验时被拒；复合键、PEM、URL、数组值原样落盘。
- **修误伤**：[m1][m2][m4][m5][m6][m10][m11][m12][m24]、类型注解四例；其中 [m5][m6][m10][optional-py] 也是 v0/v1 的误伤。
- **回退**：见第 4 节 L-01、L-02、L-06、L-14、L-15，以及 case/三元。
- **新误伤**：`lib/secret_key.rb:10-14` → `lib/secret_key.rb:[redacted]`（路径被当复合键，[m14]）；`postgres://u:$DB_PASS@db` 的占位被遮（[m17]）；注释里的 BEGIN 之后吞掉代码（[m18]）；容器中落单的撇号让遮蔽延伸到文末（[m19]）；END 行前的 `//` 被吃掉（[p6]）。
- **复杂度**：R8 平方级（继承 v2）；R11 放行后从键名之后重扫，平方级（第 5 节 Q2）；PEM 尾部、URL 起点、`TEXT_KEY` 已改线性。

---

## 3. 版本间的变化与原因

### 3.1 量化（U1 附录 C 的语法模糊，28,080 组）

口径：输出中残留的 `SYNTHETIC` 片段数，按秘密计。B 版本残留多于 A 版本记为“A → B 回退”。

| 变化 | 回退（后版多漏） | 改进（后版少漏） | 回退来源 |
|---|---|---|---|
| v0 → v1 | 0 | 3,825 | 无 |
| v1 → v2 | 3,492 | 1,548 | L-13 值字符类截断（3,456）；V5-1 引号错配（36） |
| v2 → v3 | 5,094 | 2,235 | L-01、L-06、L-02、case/三元、L-14、L-15 |
| v0 → v3 | 8,586 | — | 合计 |

残留秘密的组数：v0 15,048，v1 11,223，v2 13,167，v3 16,410；四版都残留的 7,824 组。

### 3.2 每一步的动机与代价

| 变化 | 想解决的问题 | 带来的代价 |
|---|---|---|
| v0 → v1 | JSON 值含空格与转义引号时只遮一半，且要保证 JSON 可解析 | 数字值输出非法 JSON；多行值吞换行 |
| v1 → v2 | 短值（`password=p@55`）、短 Bearer、Basic、数字 JSON 值、多层编码载体、行数守恒 | 值字符类收窄造成 L-13；去掉下限与首字符分隔符造成大量源码误伤；引入 R8 平方级 |
| v2 → v3 | I26：源码误伤被持久化进台账并回到模型；复合键、PEM、URL、数组值原样落盘 | 放行与分隔符收紧造成 L-01、L-02、L-06 与 case/三元回退；串行顺序造成 L-14、L-15；E1 放行重扫造成 Q2 平方级 |

### 3.3 同形歧义：为什么 v2 → v3 的修误伤与回退是同一件事

| v3 放行的形态 | 源码读法（v3 想保留） | 凭据读法（v3 因此漏遮） |
|---|---|---|
| `k: TypeName` | `password: string;` | `password: Data` |
| `k: X?`、`k: X\|Y`、`k: X[…]`、`k: &x` | `var token: Token? = nil`、`let token: Token \| undefined` | `password: SYNTHETICpw?`、`password: Secret\|Other`、`password: Welcome[1]` |
| `k==v`、`k=>v`、`k::v`、`k:=v` | `if (token == "x")`、`token := nextToken()` | `DB_PASSWORD==SYNTHETICpw`、`token=>SYNTHETICvalue` |
| 值以 `= < > ! \|` 开头 | `MasterUserPassword: !Ref X`、YAML `: \|` | `JWT_SECRET=!SYNTHETICpw`、`password=\|SYNTHETICpw` |
| case 标签、三元表达式 | `useCache ? token : await fetchToken()` | `case password: SYNTHETICpw` |

单看文本无法区分两种读法。这一结论直接导致 2026-10-19 的决定 D9（不按值形态放行），也是统一引擎第 7.2 节“误伤靠路由兜底”的依据。

---

## 4. 已知回退

“回退”指后来的版本少遮了早先版本遮过的真实秘密。

| 编号 | 首次出现 | 机制 | 代表探针（输入 → 回退版输出） |
|---|---|---|---|
| L-13 | v2 | 裸值字符类从 `[^\s"',}]{8,}` 改为 `[^\s"',;{}\[\]()]+`，值在 `( ; $ { [` 处截断；值以 `[`、`{` 开头时完全不遮 | `password=Pa(ss)word1SYNTHETIC` → `password=[redacted](ss)word1SYNTHETIC`（[kv11]）；`DB_PASSWORD=abcSYNTHETIC;xyz123SYNTHETIC`（[kv12]）；`PASSWORD=${DB_PASS:-SYNTHETICdefault}`（[kv13]） |
| V5-1 | v2 | 引号值按“下一个同种引号”配对，不看引号归属 | `level=info msg="bad token: " password="SYNTHETICpw"` → `SYNTHETICpw` 外露（[kv33]） |
| L-01 | v3 | E2：值以 `= < > ! \|` 开头放行 | `JWT_SECRET=!SYNTHETICpw` 原样（[kv15]）；`password = <SYNTHETICpw>`（[kv25]）；`password=\|SYNTHETICpw`（[kv26]） |
| L-06 | v3 | 分隔符排除 `==`、`=>`、`::`；`:=` 后的值以 `=` 开头又被 E2 放行 | `DB_PASSWORD==SYNTHETICpw`、`token=>SYNTHETICvalue`、`password::SYNTHETICvalue` 原样（[kv16][kv17][kv18]） |
| L-02 | v3 | E3′ 类型判据 | `password: Data`、`password: SYNTHETICpw?`、`password: Welcome[1]`、`password: Secret\|Other`、`password: &SYNTHETIC` 原样（[kv21]–[kv24]） |
| （未编号） | v3 | E3 case 标签与三元 | `case password: SYNTHETICpw`、`ok ? token : SYNTHETICvalue` 原样（[kv29][kv30]） |
| L-14 | v3 | R14 先于 R11，插入的 `[redacted]` 让 R11 的值在 `[` 处截断 | `password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb` → `…[redacted]@db.example.com/SYNTHETICdb`（[kv37]）；`x-access-token:` 同理（[kv38]） |
| L-15 | v3 | R13 正文字符类含字母，截断 PEM 的下一行键名被当正文吞掉 | `…BEGIN…\nMIIE…\npassword: SYNTHETICleak` → `[redacted-private-key]\n: SYNTHETICleak`（[p3][p4]） |

**字符级回退**（秘密在两版中都外露，v3 连 v2 遮的那个运算符字符也不遮）：[kv19][kv20][kv31][gp12]。

---

## 5. 已知误伤、共有缺口与平方级

### 5.1 误伤一览（按出现的版本）

| 类别 | 例子（探针） | v0 | v1 | v2 | v3 |
|---|---|---|---|---|---|
| 比较、箭头、作用域运算 | `if (token === null)`（m1）、`if (token == "x")`（m2）、`token := nextToken()`（m11）、`use auth::token::Claims;`（m10） | m10 | m10 | 全部 | — |
| 类型注解 | `password: string;`（m4）、`password: boolean;`（m5）、`token: undefined,`（m6）、`token: Token`（m29）、四种语言写法 | m5、m6、optional-py | 同 v0 | 全部 | m29 |
| case 与三元 | m12 | — | — | 有 | — |
| 代码引用 | `apiKey: this.apiKey`（m7）、`self.token = token`（m8）、`token = None`（m9） | m7 | m7 | 全部 | 全部 |
| 散文 | `Reset your password: click here`（m13）、`Unexpected token: '}'`（m23）、`Bearer token`（b3）、`Bearer authentication`（b4） | b4 | b4 | 全部 | 全部 |
| 行号前缀 | `10: const password =\n11: …`（m15）、`10\| password:\n11\| …`（m16） | — | — | 有 | 有 |
| 路径 | `lib/secret_key.rb:10-14`（m14） | — | — | — | 有 |
| URL 占位 | `postgres://u:$DB_PASS@db`（m17） | — | — | — | 有 |
| PEM 吞码与吃前缀 | m18、p6 | — | — | — | 有 |
| 容器遮到文末 | m19 | — | — | — | 有 |
| 未闭合引号吞余文 | unterm-overmask | — | — | 有 | 有 |
| 分页游标 | `{"nextPageToken": "abc123"}`（m21） | — | — | 有 | 有 |
| `sk-` 无左边界 | sk5、sk6、sk8 | 有 | 有 | 有 | 有 |
| 查询串连带 | `?access_token=…&state=1`（access_token-qs） | 有 | 有 | 有 | 有 |
| 重新序列化改转义 | reenc | — | — | 有 | 有 |
| 只遮方案词或运算符（误伤与漏遮同时） | ba4、gp9、kv19、kv20、kv31、gp12 | — | — | 有 | ba4、gp9 |

### 5.2 四版共有的缺口（四版输出都残留秘密）

- 无关键字的格式型 token：`ghp_…`、JWT、`xoxb-…`、`AKIA…`、`sk_live_…`；`sk-` 后不足 12 位、`AIza` 后不足 20 位。
- YAML 块标量 `password: |`、`secret: >` 与嵌套映射 `password:\n  prod: …` 的内容。
- `password := "…"`、`'password' => '…'`。
- `Authorization: Token …`、`Authorization: Digest …`、`curl -u user:pass`。
- `.netrc` 的空格分隔写法；`passwd=`、`pwd:`、`credential(s)` 键；`Cookie: sid=…`。
- 不构成完整字面量的转义 JSON 片段（`...truncated {\"password\":\"SYNTHETIC value\"`）。
- 跨字符串拼接的 PEM；撇号截断的引号值（`password: 'it's SYNTHETICsecret value'`）；`password = SYNTHETIC multi word` 空格之后的部分。

### 5.3 平方级

| 编号 | 版本 | 机制 | 实测（长度翻倍的耗时比） |
|---|---|---|---|
| Q1 | v2、v3 | R8 的 `JSON_STRING` 在每个 `"`（包括 `\"` 里的那个）处起步，遇到大量转义引号且无闭引号时每个起点扫到文末 | `'"' + '\\"'.repeat(n)`：约 ×4 |
| Q2 | v3 | R11 放行后从键名之后重扫，裸值字符类每次扫到无空白段末尾 | `'&max_tokens=1'.repeat(n)`、`'&token:=x'.repeat(n)`：约 ×3.5–3.9 |

v0、v1 全部线性。`b60a61e` 说修了“two quadratic backtracking patterns”，指的是 `TEXT_KEY`、URL 起点、PEM 尾部三处；Q1、Q2 不在其中。决定记录待决问题第 18 条（冻结版本的平方级）随 2026-10-23 的用户决定失效。

---

## 6. v3 之后的多版本机制及其退出

v3 之后没有再改规则本身，而是在规则之上叠加“不比任一旧版本少遮”的多版本底线。2026-10-23 的用户决定之后，这些机制全部退出代码库，只在这里留档。

| 提交 | 日期 | 内容 | 统一引擎中的去向 |
|---|---|---|---|
| `d0462bf` | 2026-10-20 | RED-P1：当时的规则保留为 `redactWithCurrentRules`，`redactDeveloperText` 改成门面；三个早期基线的冻结副本作为黑盒，对齐回输入（`hiddenSpans`），补遮当前输出没遮的残差；仍然泄漏的行换成 `[redacted-unaligned]`；迭代到不动点 | 机制删除。`[redacted-unaligned]` 保留为失败即关骨架的标记 |
| `dbc078f` | 2026-10-21 | RED-P4a：v3 从 blob `2a8dad0` 原样冻结进 `frozenBaselines.ts` 的 `namespace B60a61e`；`trackedReplay.ts` 逐段追踪重放 v0–v3 的来源；`render.ts` 按遮蔽位置渲染 | 机制删除。载体解码与结构载体判定改写进新引擎 `text/views.ts`；复查遗留两条（未闭合空值零宽标记、转义换行规范化重出）按总控裁定执行 |
| `125a125` | 2026-10-22 | 按载体层级计换行 | 约束吸收进 `text/views.ts` |
| `e6ce049` | 2026-10-22 | RED-P4b：T1 高置信格式检测器（`detectors.ts`，14 条）以并集方式挂进底线。提交自述误伤棘轮（三仓 1,155 个文件中被改写的行数）：old 74 行、HEAD（v3）100 行、本包 143 行（未复测） | 规则移植进新引擎格式层并修补；底线接线删除 |
| `bf72957` | 2026-10-22 | RED-P4e：证据台账默认 profile 按条目来源在底线之上追加 T3（`sourcePolicy.ts`，5 类） | 规则移植进来源层并补修；台账接线保留、换内部实现；编排删除 |
| `b4ace47` | 2026-10-20 | 逐字节见证 profile 与闸门 | profile 与零变换保留；闸门规则表并入新规则表的 `gate` 子集 |
| `26a3a2b` | 2026-10-21 | 闸门对单行 PEM 累积要求列分割 base64 形态 | 形态要求保留为闸门条件 |
| `2729487`、`78c3e89` | 2026-10-19、2026-10-22 | 方案 C 回读与 HMAC 原文摘要；同一 runtime 内共享摘要 | 不受影响（按原文计算） |

暂停未落地的补丁（仓库 `tmp/review-patches/` 下，不入库）：

- `RED-P4c-paused.*`：单一 PEM 状态机 6 子句，第一轮复查因单物理行载体上平方级被驳回。新引擎采纳其子句与常数，返工线性、逻辑行分隔、生产者字节与再入，并恢复它原定的“与 v3 R13 区间取并集”（`pem.block-cover`）。
- `RED-P4e3-paused.*`：T3 三条修补，迁移计划 RU-08 审阅吸收。
- `RED-P4a3-paused.*`：解码限定在字面量区域内，并入 `text/views.ts`。

退出时一并删除的仓内文件（迁移计划 RU-11）：`src/agent/utils/redaction/` 整个目录（`frozenBaselines.ts`、`trackedReplay.ts`、`hiddenSpans.ts`、`legacyFloor.ts`、`detectors.ts`、`render.ts`、`sourcePolicy.ts`，七个文件合计约 1 万行）、`test/fixtures/redaction-baselines/` 的四个历史副本、夹具 `trackedReplay.ts` 与 `legacyRegressionOracle.ts`，以及依赖它们的测试。

---

## 7. 历史行为在统一引擎中的归宿

本节是设计提议。凡相对历史少遮的位置，以用户在 G1 的逐条批准为准；未批准一律维持遮蔽。

### 7.1 规则归宿

| 历史规则 | 统一引擎中的规则 | 归宿 |
|---|---|---|
| K0 关键词表 | `keys.suffixes`、`keys.metadataSubstrings` | 保留并扩展：加 `passwd`、`passphrase`；`pwd` 只在连接串语境；`credential(s)` 待确认 |
| K1 v0–v2 后缀判定 | 键后缀判定（字符串后缀，保留 `PGPASSWORD`、`mytoken`） | 合并 |
| K1 v3 `TEXT_KEY`、`classifyKey` | 键提取与复合判定（按命中去重） | 合并；复合键对所有值形态生效（删 E5） |
| v2/v3 对 JSON 键 `JSON.parse` | 键字面量解码（`{"password": …}`） | 合并 |
| 分隔符 `\s*[:=]\s*`（v0–v2） | 键后任意空白（含换行）+ 分隔符表 + 悬空键规则 | 保留并扩展：`::=`、`:=`、`?=`、引号键 `=>` |
| v3 分隔符排除 | — | 删除（L-06 根源），可读性由 ZE-1 放行恢复 |
| 值字符类 v0/v1、v2 | 裸值 E（⊇ 两者之并，无例外） | 合并；不剪末尾标点 |
| R1 `sk-` | `fmt.openai-key` | 保留；遮蔽不加左边界（加左边界是待批差异 DB-03）；闸门判定加左边界 |
| R2 `AIza` | `fmt.google-api-key` | 保留，零差异 |
| R3 Bearer | `fmt.bearer`（v2 形态） | 保留，散文误伤保留 |
| R4 Basic | `hdr.authorization`（`=` 形态、跨行凭据） | 合并 |
| R5、R6、R7 | `kv.assignment`（引号键、wrapped 数字与布尔） | 合并 |
| R8 载体解码 | 引擎能力 `text/views`（起点限制、深度 8、转义单元映射、不重编码） | 改为引擎能力，修 Q1 |
| R9 未闭合引号值 | 引号值未闭合分支 | 保留，遮到文末；JSON 文档内受字面量边界截断（待批差异 DB-17） |
| R10 引号值 | 引号值（撇号两读取并集） | 保留并修正（修 kv39；并集修 V5-1） |
| R11 裸值 | 裸值 E、运算符前导值、转义引号值 | 修正：E2、E3、E3′、E5 删除（D9）；E1 改为不产候选（修 Q2）；E4 改为放行谓词 `rel.auth-scheme` |
| R12 敏感容器 | 容器分支（撇号、反引号多读并集，裸键也适用） | 保留并修正 |
| R13 PEM | PEM 状态机 ∪ `pem.block-cover`（v3 R13 区间） | 状态机补强；v3 覆盖位置默认保持（DB-18 逐项决定） |
| R14 URL userinfo | `hdr.url-userinfo`（T1 版本，花括号配平） | 由 T1 取代；并集修 L-14 |
| 多版本机制 | — | 删除（第 6 节） |

### 7.2 回退在统一引擎中的处理

| 回退 | 统一引擎 |
|---|---|
| L-13 | 裸值 E ⊇ v0/v1 值串，`Pa(ss)word1SYNTHETIC`、`${DB_PASS:-…}` 整段遮 |
| V5-1 | 每个键的命中独立产出区间，跳过只按“同一读法内值起点落在已产区间内”判断 |
| L-01 | E2 删除；`JWT_SECRET=!SYNTH` 遮住 |
| L-06 | 分隔符排除删除；`DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTH"` 由运算符前导值遮住 |
| L-02、case/三元 | E3、E3′ 删除（D9） |
| L-14 | 区间取并集，裸值 E 的整段 DSN 与 URL 口令段合并 |
| L-15 | `password` 的命中独立产出值区间，不受 PEM 停止行影响 |
| 字符级回退 [kv19][kv20][kv31][gp12] | `:=`、引号键 `=>`、YAML 块与嵌套规则遮住秘密本身 |
| 四版共有缺口 | 格式层、YAML、D10 分隔符、认证头、命令行、键词典、孤立转义片段、PEM 逻辑行分隔补上；仍不覆盖的写法登记 backlog BL-01 至 BL-15 |

### 7.3 误伤在统一引擎中的处理

| 误伤 | 统一引擎 | 差异编号 |
|---|---|---|
| `==`、`===` 等运算符被遮 | 放行 `rel.ze1`（只由 `=<>!\|&` 组成、≤3 字符、两侧未遮的段） | DF-01（D9） |
| `[evidence]` 标注、code.search `NN: `、已解析 sourceRef 数字后缀 | 生产者声明、逐字匹配的放行 | DF-02、DF-03、DF-04（D8） |
| `Authorization: Bearer x` 的方案词 | `rel.auth-scheme` 默认词表 `{Basic, Bearer}`；扩展词表待批 | DA-01 |
| 行号前缀（悬空键下一行） | `rel.line-gutter` 待批 | DB-01、DB-07 |
| 查询串连带后续参数 | `rel.url-query-tail` 待批 | DB-02 |
| `sk-` 无左边界 | 遮蔽左边界待批；闸门始终带左边界 | DB-03 |
| `:=` 中的 `=`、`=>` 中的 `>`、YAML 指示符与子键名 | 被识别为语法，秘密本身改为遮住；语法字符可见待批 | DB-04、DB-05、DB-06 |
| END 行前缀、PEM 吞码、载体标点 | `pem.block-cover` 默认保持；逐项待批 | DB-08、DB-18 |
| `lib/secret_key.rb:10-14`（未解析的文件引用） | 默认维持遮蔽；需用户明确推翻 D8 的解析前提 | DB-09 |
| 重新序列化改转义 `a\/b` | 新引擎不重编码，未遮字节逐字输出 | DB-10 |
| 类型注解、代码引用、case/三元、散文、分页游标、URL 占位、未闭合引号吞余文、运算符开头的值 | 维持遮蔽，误伤靠方案 C 回读与见证 profile 兜底 | DC-01 至 DC-10 |
| “遮了但没遮住秘密”的历史位置（只遮运算符、方案词、反斜杠串） | 推导时按样本审阅；新引擎遮秘密本身；语法字符可见的部分归入 DB-04/05/06、DA-01、DA-03 | 见左 |

### 7.4 统一引擎相对全部历史版本新增的遮蔽（摘要）

设计第 8.4 节 MM-01 至 MM-21，典型包括：v3 回退全部堵上；复合键对所有值形态生效（`const secretKey = process.env.SECRET_KEY;` 会被遮）；`\'` 转义单引号载体（Python repr、shell `$'..'`，HEAD 在 unknown、terminal 下原样泄漏）；YAML 块标量、嵌套映射、序列；命令行 `--password v`、`curl -u`；PEM 9 种写法与无头正文；来源层修补；运算符前导值（无空格的 `if(token=="x")` 中的字面量会被遮）；输入超过 4 Mi 字符整篇骨架（待确认）。

---

## 8. 回归样本数据

### 8.1 位置

- **仓库内**（AlembicAgent，RU-01 入库）：`test/fixtures/redaction-history/`
  - `manifest.json`：schema `alembic.redaction-history/v3`；版本位 1 v0、2 v1、4 v2、8 v3、16 HEAD 门面（unknown）、32 HEAD 台账 terminal、64 HEAD 台账 secret-bearing；每个分片的条数、sha256、生成器 `inputsDigest`；`requiredMask`；`syntheticExceptions`；推导记录的台账路径。
  - `literal-*.jsonl`：字面样本，每行 `{"id","set","class","ctx","input","m":[[s,e,bits],…],"fc"?,"cascade"?,"secrets"?}`。
  - `head-failclosed.jsonl`：HEAD 在该样本上输出整篇骨架的样本 id、版本位与原因。
  - `gen-*.jsonl`：生成器样本，只存 `[index, m, fc?, cascade?]`，输入由冻结的生成器（`test/fixtures/redaction-catalog/fuzzCorpus.ts`、`credentialGrammar.ts`）重算。
  - `approved-differences.json`、`approved-differences.lock.json`：G1 批准的有意差异与片段签名闭包锁（RU-11 物化）。
  - 只允许 `.json`、`.jsonl`；不存任何旧代码。
- **台账**：`redaction-unified-2026-10-23/derivation/`
  - 推导脚本与运行记录（脚本在仓库 `tmp/redaction-derive/` 运行，不入库，完成后复制到这里）；
  - 推导自检输出、HEAD 分列统计、未知形态清单；
  - 历史输出存档：每个字面样本在各版本位的逐字输出（gzip JSONL），只供审计，测试不读；
  - v3 在三仓语料上的逐行输出指纹，供误伤棘轮的 old→new 方向使用；
  - RU-10 的误伤棘轮与 B1、B3、B13 实测。

### 8.2 推导方法（摘要，完整步骤见设计 §9.2 与迁移计划 RU-01）

1. 在仓库 `tmp/redaction-derive/snap/` 下 `git archive <推导提交>` 解包，软链依赖；`git show <rev>:src/agent/utils/Redaction.ts` 取四个 blob 并核对 blob id。
2. 样本来源：catalog（151+24 条，原文与载体两种形态）；差分凭据 141、差分源码 66；T1、T3 正反例；攻击输入；测试中的 3,632 条字面量；U1 附录 B 的 167 条；第三至八轮审计攻击输入（先做 SYNTHETIC 规范化）；评审与修订探针；生成器网格 48,000、唯一字符 10,800、对抗 45,230、三明治 3,300、混合换行 3,000、链式 216、G 54,500。
3. v0–v3 的应遮位置：冻结副本与 blob 原版逐字节一致前提下，用追踪重放求精确遮蔽位置，减去豁免（裸 CR/LF、JSON 载体中的转义换行、输入原有的标记文字、各版本值边界上的引号记号），按位合成 m。
4. HEAD 位分列：整篇骨架整体登记；行级失败即关位置记 `fc`；不被单趟并集（v0∪v1∪v2∪v3 ∪ HEAD 格式层 ∪ 带上下文时的来源层）覆盖的位置记 `cascade`；`fc`、`cascade` 不进底线。
5. “遮住”的口径：字符没有原样出现在输出对应位置即算遮住；原有标记字节、同位置可见的定界引号、结构换行不算泄漏。
6. 六项自检：冻结副本与 blob 一致；运行时分段重放与夹具逐字符重放一致；当前门面对 v0–v3 零违例；G 的 m 落在 G 声明的凭据区间内；跑两遍分片 sha256 相同；分列统计与已知形态对照。
7. 推导用的追踪重放与冻结副本此后随多版本机制一起删除；需要重做时，从推导提交 `git archive` 即可完全复现。

### 8.3 数据如何使用

- **底线**：对每个样本的每个版本位，新引擎遮蔽位置 ⊇ m − 已批准且在闭包锁内的位置。
- **黑盒交叉校验**：m 的每段连续区间里，取长度 ≥4 且在输入其他位置不出现的子串，不得出现在输出里。
- **精度层**：`requiredMask` 的条目（已批准设计阶段 4 测试要求 8 的完整集合与四版共漏条目）必须遮住。
- **只增**：样本与期望只能追加；降低期望必须新增一条带用户原话的批准条目。
- **发布棘轮**：每次发布把新引擎追加为一个新版本位（首次为位 128），之后的版本相对上一发布同样受底线约束。

### 8.4 推导结果（RU-01 完成后回填）

| 项 | 值 |
|---|---|
| 推导提交 | 待填 |
| 样本总数（字面 / 生成） | 待填（U6 预估 169,573，不含位 16–64 新增探针） |
| 分片体积 | 待填（预估字面约 0.7 MB、生成约 5.5 MB，上下文位约再加 10%–20%） |
| `head-failclosed` 样本数 | 待填 |
| `fc`、`cascade` 位置数（按样本族） | 待填 |
| 未知形态清单 | 待填 |
| 自检 (a)–(f) | 待填 |
| v3 相对校准器倍数 | 待填（RU-10 / RU-11 实测） |

---

## 9. 复现方法

在 AlembicAgent 根目录执行，临时目录放在 `tmp/` 下（已被 `.gitignore` 忽略）。zsh 下 `$b:s…` 会被解释为修饰符，必须写成 `"${b}:…"`。

```sh
git log --follow --format='%h %ad %s' --date=short -- src/agent/utils/Redaction.ts
W=tmp/redaction-history && mkdir -p "$W"
for b in 246055e 1b394ce d113986 b60a61e; do git show "${b}:src/agent/utils/Redaction.ts" > "$W/v_${b}.ts"; done
for b in 246055e 1b394ce d113986 b60a61e; do git rev-parse "${b}:src/agent/utils/Redaction.ts"; done
git rev-parse "b60a61e^:src/agent/utils/Redaction.ts"     # 与 d113986 相同
git show 08f2102:src/agent/runtime/AgentRuntime.ts | sed -n '2164,2173p'   # v-pre
```

Node 24 可以直接运行 `.mts` 探针：

```ts
const vers = ['246055e', '1b394ce', 'd113986', 'b60a61e'];
const mods = await Promise.all(vers.map((v) => import(`./v_${v}.ts`)));
for (const [id, x] of CASES) {
  const ys = mods.map((m) => m.redactDeveloperText(x));
  // 逐版输出；同时检查 f(f(x)) === f(x)
}
```

注意：Node 的类型剥离会改写模板字符串里的 `\uXXXX` 转义（U1 [reenc] 的输入因此实际含字符 `é`），不影响结论。多版本机制（第 6 节）的代码同样在 git 历史中：`git show <提交>:src/agent/utils/redaction/<文件>`，删除提交见迁移计划 RU-11 的回填。

---

## 10. 代表探针（摘自 U1 附录 B）

格式：`编号 输入` 之后一行是四个版本的输出；`=` 表示与输入相同，`^` 表示与前一版本相同。字符串用 JSON 编码。全部 167 条见 U1 附录 B，并以 `catalog`、`u1` 样本族进入回归样本。

```
sk1 "key=sk-xxxxxxxxxxxxxxxx end"
  v0 "key=[redacted-api-key] end" | v1 ^ | v2 ^ | v3 ^
sk5 "run task-scheduler-module now"
  v0 "run ta[redacted-api-key] now" | v1 ^ | v2 ^ | v3 ^
b2 "Authorization: Bearer demo"
  v0 = | v1 ^ | v2 "Authorization: Bearer [redacted-token]" | v3 ^
b3 "use a Bearer token for auth"
  v0 = | v1 ^ | v2 "use a Bearer [redacted-token] for auth" | v3 ^
ba1 "Authorization: Basic U1lOVEhFVElDLURFTU8="
  v0 = | v1 ^ | v2 "Authorization: Basic [redacted-token]" | v3 ^
ba4 "Authorization: Token SYNTHETIC0123456789"
  v0 = | v1 ^ | v2 "Authorization: [redacted] SYNTHETIC0123456789" | v3 ^
kv3 "password=SYNTH01"
  v0 = | v1 ^ | v2 "password=[redacted]" | v3 ^
kv4 "password=\"SYNTHETIC head SYNTHETIC_TAIL\""
  v0 "password=\"[redacted] head SYNTHETIC_TAIL\"" | v1 ^ | v2 "password=\"[redacted]\"" | v3 ^
kv8 "SECRET_KEY=django-insecure-SYNTHETIC"
  v0 = | v1 ^ | v2 ^ | v3 "SECRET_KEY=[redacted]"
kv11 "password=Pa(ss)word1SYNTHETIC"
  v0 "password=[redacted]" | v1 ^ | v2 "password=[redacted](ss)word1SYNTHETIC" | v3 ^
kv13 "PASSWORD=${DB_PASS:-SYNTHETICdefault}"
  v0 "PASSWORD=[redacted]}" | v1 ^ | v2 "PASSWORD=[redacted]{DB_PASS:-SYNTHETICdefault}" | v3 ^
kv15 "JWT_SECRET=!SYNTHETICpw"
  v0 "JWT_SECRET=[redacted]" | v1 ^ | v2 ^ | v3 =
kv16 "DB_PASSWORD==SYNTHETICpw"
  v0 "DB_PASSWORD=[redacted]" | v1 ^ | v2 ^ | v3 =
kv19 "password := \"SYNTHETICvalue\""
  v0 = | v1 ^ | v2 "password :[redacted] \"SYNTHETICvalue\"" | v3 =
kv20 "'password' => 'SYNTHETICvalue'"
  v0 = | v1 ^ | v2 "'password' ='[redacted]' 'SYNTHETICvalue'" | v3 =
kv22 "password: Data"
  v0 = | v1 ^ | v2 "password: [redacted]" | v3 =
kv23 "password: Welcome[1]"
  v0 "password: [redacted]" | v1 ^ | v2 "password: [redacted][1]" | v3 =
kv29 "case password: SYNTHETICpw"
  v0 "case password: [redacted]" | v1 ^ | v2 ^ | v3 =
kv31 "password: |\n  SYNTHETICblockline"
  v0 = | v1 ^ | v2 "password: [redacted]\n  SYNTHETICblockline" | v3 =
kv32 "password:\n  prod: SYNTHETICnested"
  v0 = | v1 ^ | v2 "password:\n  [redacted] SYNTHETICnested" | v3 ^
kv33 "level=info msg=\"bad token: \" password=\"SYNTHETICpw\""
  v0 "level=info msg=\"bad token: \" password=\"[redacted]\"" | v1 ^ | v2 "level=info msg=\"bad token: \"[redacted]\"SYNTHETICpw\"" | v3 ^
kv37 "password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 "password=[redacted][redacted]@db.example.com/SYNTHETICdb"
kv39 "password: 'it's SYNTHETICsecret value'"
  v0 = | v1 ^ | v2 "password: '[redacted]'s SYNTHETICsecret value'" | v3 ^
m1 "if (token === null) return;"
  v0 = | v1 ^ | v2 "if (token =[redacted] null) return;" | v3 =
m4 "password: string;"
  v0 = | v1 ^ | v2 "password: [redacted];" | v3 =
m5 "password: boolean;"
  v0 "password: [redacted]" | v1 ^ | v2 "password: [redacted];" | v3 =
m7 "apiKey: this.apiKey"
  v0 "apiKey: [redacted]" | v1 ^ | v2 ^ | v3 ^
m14 "lib/secret_key.rb:10-14"
  v0 = | v1 ^ | v2 ^ | v3 "lib/secret_key.rb:[redacted]"
m15 "10: const password =\n11: getPassword();"
  v0 = | v1 ^ | v2 "10: const password =\n[redacted] getPassword();" | v3 ^
m17 "postgres://u:$DB_PASS@db"
  v0 = | v1 ^ | v2 ^ | v3 "postgres://u:[redacted]@db"
m18 "// -----BEGIN PRIVATE KEY-----\nconst x = 1;"
  v0 = | v1 ^ | v2 ^ | v3 "// -----BEGIN PRIVATE KEY-----\n[redacted-private-key];"
m19 "\"password\": [\"a\", /* it's */ \"b\"],\n\"normal\": 1"
  v0 = | v1 ^ | v2 ^ | v3 "\"password\": \"[redacted]\n"
m21 "{\"nextPageToken\": \"abc123\"}"
  v0 = | v1 ^ | v2 "{\"nextPageToken\": \"[redacted]\"}" | v3 ^
j2 "{\"password\": 123456789}"
  v0 = | v1 "{\"password\": [redacted]}" | v2 "{\"password\": \"[redacted]\"}" | v3 ^
j4 "{\"stdout\":\"{\\\"password\\\":\\\"SYNTHETIC value\\\"}\"}"
  v0 = | v1 ^ | v2 "{\"stdout\":\"{\\\"password\\\":\\\"[redacted]\\\"}\"}" | v3 ^
j6 "...truncated {\\\"password\\\":\\\"SYNTHETIC value\\\""
  v0 = | v1 ^ | v2 ^ | v3 ^
j8 "{\"password\": [\"SYNTHETIC_A\", \"SYNTHETIC_B\"]}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"password\": \"[redacted]\"}"
p3 "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEASYNTHETICSYNTHETICSYNTHETICSYNTHETICSYNTHETICaaaa\npassword: SYNTHETICleak"
  v0 "…\npassword: [redacted]" | v1 ^ | v2 ^ | v3 "-----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n: SYNTHETICleak"
p6 "// -----BEGIN RSA PRIVATE KEY-----\n// MIIEowSYNTHETIC\n// -----END RSA PRIVATE KEY-----"
  v0 = | v1 ^ | v2 ^ | v3 "// -----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n -----END RSA PRIVATE KEY-----"
u1 "https://user:SYNTHETICpass@host.example/x"
  v0 = | v1 ^ | v2 ^ | v3 "https://user:[redacted]@host.example/x"
f1 "value ghp_SYNTHETIC0123456789abcdefABCDEF012345"
  v0 = | v1 ^ | v2 ^ | v3 ^
reenc "{\"msg\": \"a\\/b é password=SYNTHETICpw\"}"
  v0 "{\"msg\": \"a\\/b é password=[redacted]\"}" | v1 ^ | v2 "{\"msg\": \"a/b é password=[redacted]\"}" | v3 ^
access_token-qs "https://h/cb?access_token=SYNTHETICtok&state=1"
  v0 "https://h/cb?access_token=[redacted]" | v1 ^ | v2 ^ | v3 ^
gp3 "machine h login u password SYNTHETICnetrc"
  v0 = | v1 ^ | v2 ^ | v3 ^
```

---

## 11. 待定稿事项（RU-15 关闭）

- 第 8.4 节推导结果回填（RU-01）。
- 第 7 节各差异编号的批准结果与批准日期（G1、RU-11）。
- 第 6 节补上 RU-11 删除提交的 hash，以及 RU-01 至 RU-15 各包提交清单。
- v3 相对校准器倍数（RU-10 或 RU-11 在仓外一次性实测）。
- backlog 文件 `redaction-unified-2026-10-23/redaction-backlog.md` 的链接（BL-01 至 BL-15）。
