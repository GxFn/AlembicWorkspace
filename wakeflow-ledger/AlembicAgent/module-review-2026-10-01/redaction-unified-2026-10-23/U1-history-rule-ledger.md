# U1 历史规则账：`Redaction.ts` 四个历史版本（v0–v3）

- 日期：2026-10-23
- 用途：脱敏统一重构前深度审查的第 U1 项，也是“历史规则备注”的底稿。用户决定（2026-10-23，原话见 [../decisions.md](../decisions.md) 末尾）：脱敏只保留一个最新版本，代码库内不再保存或运行旧版本，历史信息作为备注与文件保存。旧代码不进仓库，旧规则的原文、语义、正反例和演变原因记在本文。
- 对象：AlembicAgent `src/agent/utils/Redaction.ts` 在 main 上的四个历史 blob，以及迁出前的来源提交 `08f2102`。
- 基线：AlembicAgent main `1d03823`。HEAD 的 `Redaction.ts` 已是 92 行门面（与 `bf72957` 相同，`git diff --quiet bf72957 HEAD -- src/agent/utils/Redaction.ts` 为真）。v3 规则自 `dbc078f` 起原样冻结在 `src/agent/utils/redaction/frozenBaselines.ts` 的 `namespace B60a61e` 中。本文只记四个版本的规则本身，v3 之后的多版本机制只在第 8 节交代来历。
- 方法：只读。用 `git log --follow -p` 和 `git show <rev>:src/agent/utils/Redaction.ts` 逐行阅读。四个 blob 导出到会话临时目录，用 Node 24 直接运行，不经过仓库构建，也不跑 vitest。探针用完即删，复现方法见附录 A。全程没有修改受跟踪文件，没有 git 写操作，没有执行 build、check 或 smoke。
- 证据写法：
  - `v2:L17` 表示 `git show d113986:src/agent/utils/Redaction.ts` 的第 17 行，其余版本同理（v0=`246055e`，v1=`1b394ce`，v2=`d113986`，v3=`b60a61e`）。
  - `[kv11]` 表示附录 B 中的探针条目，条目里有输入和四个版本的逐字输出。
  - 所有秘密样本都是合成值，带 `SYNTHETIC` 或明显的假值。
- 不确定的地方标“（不确定）”，推断标“（推断）”。

---

## 0. 结论摘要

1. **谱系。** 规则最早是 `08f2102`（2026-05-24）中 `AgentRuntime.ts` 的私有函数。`246055e` 把它原样迁出为 v0。之后只有三次改动规则：v1 `1b394ce`、v2 `d113986`、v3 `b60a61e`。`b60a61e^` 的 blob 就是 v2（两者都是 `c3e65b2`）。
2. **回退，即后来版本少遮。** 下表来自自建语法模糊，共 28,080 组，定义见附录 C。口径是“输出中残留的 `SYNTHETIC` 片段数”，按秘密计，不按字符计。

   | 变化 | 后版多漏（回退） | 后版少漏（改进） | 回退来源 |
   |---|---|---|---|
   | v0 → v1 | 0 | 3,825 | 无 |
   | v1 → v2 | 3,492 | 1,548 | L-13 值字符类截断（3,456）；V5-1 引号错配（36） |
   | v2 → v3 | 5,094 | 2,235 | L-01 运算符开头守卫；L-06 分隔符收紧；L-02 类型判据；case/三元放行；L-14 URL 先于裸值；L-15 截断 PEM 吞键名 |
   | v0 → v3 | 8,586 | — | 以上合计 |

3. **修误伤。** v3 修掉的误伤几乎都是 v2 自己引入的：v2 去掉了 8 字符下限，又把 `==`、`=>` 的首字符当分隔符（[m1][m2][m4][m11][m12][m24]）。v0/v1 的误伤只是被“值至少 8 个字符”偶然挡住：`password: boolean;`、`token: undefined,`、`use auth::token::Claims;` 这类不少于 8 字符的源码值，v0/v1 同样会改写（[m5][m6][m10]）。
4. **同形歧义。** v2 → v3 的“修误伤”和“回退”是同一批改动的两面，例如 `password: string;` 与 `password: Data` 字节同形（第 4.5 节）。根源在于单看文本无法区分，并不是哪一版写错了某条正则。
5. **四版共有的缺口与误伤**（第 6 节）。
   - 缺口：
     - 无关键字的格式型 token：`ghp_`、JWT、`xoxb-`、`sk_live_`、`AKIA`；
     - YAML 块标量与嵌套映射；
     - `password := "…"`、`'password' => '…'`；
     - `Authorization: Token|Digest`、`curl -u`、`.netrc`；
     - `passwd`、`pwd`、`credential(s)` 等键；
     - 不构成完整字面量的转义 JSON 片段；
     - 跨字符串拼接的 PEM。
   - 误伤：
     - `sk-` 规则没有左边界（`task-scheduler-module`）；
     - “Bearer” 后接不少于 12 字符的英文词；
     - `apiKey: this.apiKey`。
6. **平方级。** v0/v1 全部线性。
   - v2 和 v3 的 `JSON_STRING` 在载体解码（`JSON_LITERALS`）中没有起点限制，实测输入长度翻倍，耗时约 ×4。
   - v3 独有：`replaceAssignments` 放行后从键名之后重扫，裸值字符类每次都扫到无空白段末尾，实测翻倍约 ×3.5–3.9。详见第 5 节和附录 D。
7. **与 2026-10-19 设计文档对照**（第 7 节）。
   - 已复现、结论一致的：L-13、L-14、L-15、V5-1、I26 的两条用例、`lib/secret_key.rb` 误伤、格式层缺口、YAML 缺口、行号前缀被遮。
   - 需要更正或补充的：
     - “Bearer token” 误伤只在 v2/v3 出现，v0/v1 只改写后面跟着不少于 12 字符单词的情形；
     - v0/v1 遇到 4 层及以上的转义 JSON，只遮掉一串反斜杠，JSON 因此失效，秘密原样留下；
     - v2 有一批“遮蔽”只遮了一个运算符字符，比如 `token =[redacted] null`。按字符口径的底线会把这些误伤当成必须继承的内容。

---

## 1. 版本谱系

| 代号 | 提交 | 日期 | blob | 行数 | 与脱敏相关的提交说明 | 同提交的脱敏测试 |
|---|---|---|---|---|---|---|
| v-pre | `08f2102` | 2026-05-24 | 无独立文件，即 `AgentRuntime.ts:2164-2173` 的私有函数 | 10 | “Add agent process progress payloads”：开发者过程事件（LLM 输入输出、工具回执、nudge、元数据）需要 developer-safe 文本 | `test/AgentRuntime.test.ts`：`apiKey=visibleInputSecret12345`、`token=visibleOutputSecret12345`、工具结果里的 `token=…` 不得出现在事件中 |
| v0 | `246055e` | 2026-07-04 | `f0a6f21` | 17 | Wave A E1：`redactDeveloperText` 从 AgentRuntime 私有函数迁出为 `utils/Redaction` 单源，提交说明写明“行为字节不变，四规则+顺序逐条钉测”，台账落盘与 LLM 工件共用 | `test/Redaction.test.ts:9-33` 共 5 例 |
| v1 | `1b394ce` | 2026-09-19 | `feaa122` | 24 | 大提交 “fix: harden agent runtime and memory boundaries”，正文没有单独说明脱敏；原因见代码注释 v1:L11 | `1b394ce:test/Redaction.test.ts:9-28`：5 个键的 JSON 编码值；值含空格、转义引号、反斜杠时 JSON 仍可解析 |
| v2 | `d113986` | 2026-09-26 | `c3e65b2` | 89 | “fix(agent): preserve redaction and diagnostic fidelity”，正文为空；行为说明写在 `d113986:docs/execution-lifecycle.md:13` | `d113986:test/Redaction.test.ts:56-183` 共 15 组；`test/helpers/developerRedaction.ts` 覆盖三条真实消费链 |
| v3 | `b60a61e` | 2026-10-11 | `2a8dad0` | 460 | 审阅包 L5-P4（I26），提交说明三段，见第 4.4 节 | `b60a61e:test/Redaction.test.ts:185-431`，共两组 I26 用例 |

说明：

- blob 编号可以用 `git rev-parse <rev>:src/agent/utils/Redaction.ts` 核对。`frozenBaselines.ts` 文件头登记的四个 blob 与此一致。
- v-pre 到 v0 之间函数体没有改动：`git log -G` 在 `08f2102^..246055e` 范围内只命中这两个提交。

---

## 2. 各版本的执行顺序

| 版本 | 顺序（全部是对整段文本的串行替换） | 位置 |
|---|---|---|
| v0 | R1 sk → R2 AIza → R3 Bearer（12 字符下限）→ R5 键值（KV0） | v0:L9-16 |
| v1 | R6 JSON 精确键 → R1 → R2 → R3 → R5 键值（KV1，键后可带引号） | v1:L10-22 |
| v2 | 深度守卫 → R7 JSON 字段 → R8 载体解码（递归）→ R9 未闭合引号值 → R10 引号值 → R1 → R2 → R3（无下限）→ R4 Basic → R11 裸值 | v2:L31-88 |
| v3 | 深度守卫 → R12 敏感容器 → R7 → R8 → R13 PEM → R14 URL userinfo → R9 → R10 → R1 → R2 → R3 → R4 → R11（带 E1–E5 放行） | v3:L143-193 |

串行改写带来的几个后果：

- **v0/v1 中 sk 规则先于键值规则。** `api_key=sk-…` 先变成 `[redacted-api-key]`，再被键值规则整体换成 `[redacted]`（标记有 18 个字符，满足 8 字符下限）。v0 测试 `246055e:test/Redaction.test.ts:10-11` 钉住的就是这个顺序。
- **v2/v3 中 R9、R10 先于 R11。** 引号值整体遮掉以后，R11 不会再匹配到值：R11 的值字符类不含 `[`，所以 `[redacted]` 不会被二次匹配，这也是 v2/v3 幂等的原因之一。
- **v3 中 R14 先于 R11，造成 L-14；R13 先于 R9–R11，造成 L-15**（第 3 节）。
- **幂等。** 附录 B 的 167 个输入，在四个版本上都满足 f(f(x)) = f(x)：探针逐条比对，没有输出不幂等的条目。

---

## 3. 规则账

### 3.0 共用部件

**K0 关键词表** `api[_-]?key|token|secret|password|authorization`

- 位置：v0:L14 与 v1:L13、L20 内联；v2:L5、v3:L14 定义为 `SECRET_KEY_SOURCE`。
- 四版没有变化。
- 不在表内的词：`passwd`、`pwd`、`pass`、`credential(s)`、`cookie`、`session`、`private_key`（v3 用复合键补上了最后一个）。
- `api[_-]?key` 只接受 `_` 或 `-` 作连接符，或者不带连接符。

**K1 键边界与键判定**

| 版本 | 文本规则的键 | JSON 键 |
|---|---|---|
| v0/v1 | 关键字前没有左边界，后面必须紧跟分隔符（v1 允许中间有一个引号）。效果是“以关键字结尾的键”都算，例如 `GITHUB_TOKEN`、`client_secret`、`X-API-Key`、`mytoken`、`PGPASSWORD`、`MYSQL_ROOT_PASSWORD`。前缀不在匹配范围内，所以原样保留（[kv5][kv6][kv41][gp4]）。`passwordHash`、`tokenizer`、`max_tokens` 不算，因为关键字后面不是分隔符 | v0：没有专门的 JSON 键规则，`"password": …` 不匹配（[j1]）。v1：只认键名恰好等于关键字（R6） |
| v2 | 同 v0/v1，没有左边界 | `SECRET_KEY = /(?:…)$/i`（v2:L6）对整个键名做后缀判定，所以 `nextPageToken` 也被遮（[m21]） |
| v3 | `TEXT_KEY`（v3:L25）取完整标识符 `[\w$.-]+`，要求前一字符不属于 `[\w$.-]`，标识符里必须出现 KEY_HINT（K0 再加 `(?:private\|access)[_.-]?key`，v3:L19）。然后由 `classifyKey`（v3:L289-294）判定：`suffix` 表示以 K0 结尾；`compound` 表示分词后含 secret/private/access 紧跟 key，或含连写词 secretkey/privatekey/accesskey（v3:L266-283）。判定为 null 时放行 | `isSensitiveJsonKey` 先 `JSON.parse`，再走同一个 `classifyKey`（v3:L296-305） |

**S 分隔符**

- v0/v1/v2：`\s*[:=]\s*`。任一 `:` 或 `=` 都算，前后空白可以跨行。`==`、`===`、`=>`、`::`、`:=` 的第一个字符也会被当成分隔符。
- v3：`SEPARATOR = (?<![=!<>])(?:=(?![=>])|:(?!:))`（v3:L30）。

**值字符类**

| 版本 | 规则 | 值字符类 | 最短长度 |
|---|---|---|---|
| v0/v1 | R5 键值 | `[^\s"',}]` | 8 |
| v2/v3 | R11 裸值 | `[^\s"',;{}\[\]()]` | 1 |

### 3.1 R1 `sk-` API key

- **原文**：`.replace(/sk-(?:proj-)?[A-Za-z0-9_-]{12,}/g, '[redacted-api-key]')`
- **位置**：v0:L10、v1:L16、v2:L76、v3:L187；v-pre 为 `08f2102:src/agent/runtime/AgentRuntime.ts:2166`。四版逐字相同。
- **遮什么**：OpenAI 风格的 API key。同一形态也覆盖以 `sk-` 开头的其他厂商密钥，例如 `sk-ant-…`（[sk3]）。`(?:proj-)?` 是冗余写法：`proj-` 的字符本来就在后面的字符类里，有没有这一段，匹配结果相同。
- **标记**：整段换成 `[redacted-api-key]`，不保留 `sk-` 前缀。
- **载体**：任意文本，不看上下文。JSON 字符串内部的字符不需要转义，所以同样生效。
- **正例**：[sk1][sk2][sk3]
- **漏遮**：
  - `sk-` 后不足 12 位（[sk4]）；
  - Stripe 的 `sk_live_…`，前缀是下划线（[sk7]）。
- **误伤**：没有左边界，任何以 `sk-` 结尾的词，只要后面跟着不少于 12 位 `[A-Za-z0-9_-]`，就会被改写：
  - `task-scheduler-module` 变成 `ta[redacted-api-key]`（[sk5]）；
  - `risk-assessment-v2`（[sk6]）；
  - `desk-organizer-component`（[sk8]）。

  这是四版共有的误伤。
- **演变**：四版不变。
- **复杂度**：线性。

### 3.2 R2 Google API key

- **原文**：`.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-google-api-key]')`
- **位置**：v0:L11、v1:L17、v2:L77、v3:L188。四版逐字相同。
- **标记**：`[redacted-google-api-key]`
- **载体**：任意文本。
- **正例**：[g1][g2]
- **漏遮**：`AIza` 后不足 20 位（[g3]）。
- **误伤**：没有左边界，但 `AIza` 前缀很少见，探针中没有出现误伤。
- **演变**：四版不变。
- **复杂度**：线性。

### 3.3 R3 Bearer token

- **原文**：
  - v0/v1：`.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, '$1[redacted-token]')`（v0:L12、v1:L18）
  - v2/v3：`.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[redacted-token]')`（v2:L79、v3:L190）
- **遮什么**：HTTP Bearer 凭据，包括 OAuth access token 和 JWT（[b6]）。
- **标记**：保留 `Bearer` 和后面的空白，凭据换成 `[redacted-token]`。
- **载体**：
  - 头部、散文、日志都适用，大小写不敏感（[b7]）。
  - `\s+` 可以跨行，原换行保留（[b5]）。
  - JSON 中的 `"Authorization": "Bearer …"`：v0 由本规则处理（[j13] v0）；v1 起被 JSON 键规则整值先遮（[j13]）。
  - 转义 JSON 中同样生效（[bearer-json-escaped]）。
- **正例**：[b1][b5][b6][b7]
- **漏遮**：
  - v0/v1 不遮短于 12 字符的凭据（[b2]，`Authorization: Bearer demo`）。
  - 凭据里出现字符类以外的字符时，只遮到该字符之前（推断，未单独探针）。
- **误伤**：散文中 “Bearer” 后面跟着单词时会被改写。v0/v1 只在单词不少于 12 个字符时改写（[b4]，`Bearer authentication`）；v2/v3 不论长度都改写（[b3]，`Bearer token`）。
- **演变**：v2 去掉 12 字符下限。依据是 v2:L78 的注释“Bearer的协议语法没有12字符下限；保留scheme供诊断，但不保留短凭据”，以及测试 `d113986:test/Redaction.test.ts:89-96`（`Authorization: Bearer demo`）。v3 未改。
- **复杂度**：线性（附录 D 的 `bearerSpaces`）。

### 3.4 R4 Basic 凭据（v2 引入）

- **原文**：`.replace(/(authorization\s*[:=]\s*Basic\s+)[A-Za-z0-9+/=_-]+/gi, '$1[redacted-token]')`
- **位置**：v2:L80、v3:L191。
- **遮什么**：HTTP Basic 凭据，即 base64 编码的 `user:pass`。
- **标记**：保留 `Authorization: Basic `，凭据换成 `[redacted-token]`。
- **载体**：
  - 头部文本。关键字前没有左边界，所以 `Proxy-Authorization` 也命中（[ba2]）。
  - JSON 中的 `"Authorization": "Basic …"` 会先被 R7 整值遮成 `"[redacted]"`（[ba3]）。
- **正例**：[ba1][ba2]
- **v0/v1 的情况**：漏遮（[ba1]）。原因是键值规则拿到的值是 `Basic`，只有 5 个字符，不满足 8 字符下限。
- **配套逻辑**：R11 对 `authorization` 后紧跟 `Bearer` 或 `Basic` 的情况放行（v2:L82-84、v3:L254-257），避免把 scheme 当作值遮掉。
- **不覆盖的 scheme**：`Token`、`Digest`。v2/v3 的 R11 只把 scheme 单词遮掉，真正的凭据外露（[ba4][gp9]），误伤和漏遮同时发生。v0/v1 对这两种形态原样输出。
- **演变**：v2 引入，依据是测试 `d113986:test/Redaction.test.ts:121-125`（“keeps authorization scheme and masks the whole Basic credential”）。v3 未改。

### 3.5 R5 键值规则（v0 KV0、v1 KV1；v2 删除）

- **原文**：
  - v0（v0:L13-16）：
    ```ts
    /((?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*["']?)[^\s"',}]{8,}/gi  →  '$1[redacted]'
    ```
  - v1（v1:L19-22）：关键字后多一个可选引号，覆盖 `"password": value`、`'password': 'value'` 这类写法。
    ```ts
    /((?:api[_-]?key|token|secret|password|authorization)["']?\s*[:=]\s*["']?)[^\s"',}]{8,}/gi  →  '$1[redacted]'
    ```
- **遮什么**：以关键字结尾的键所带的通用秘密值，常见于 env、YAML、INI、HTTP 头、CLI 参数、日志和查询串。
- **标记**：保留键、分隔符、空白和开引号，值换成 `[redacted]`。原文有闭引号时，闭引号保留在原处。
- **载体**：
  - 适用：
    - 裸文本赋值 `k=v`、`k: v`、`k = v`；
    - 头部 `X-API-Key: v`；
    - 查询串 `?access_token=v`；
    - JSON 字符串内部的未转义片段，例如 `{"stdout":"password=SYNTHETICpw1"}`。
  - 不适用：
    - v0 遇到 JSON 键形态时不匹配，因为键和冒号之间隔着一个 `"`（[j1][j2][j3] v0）；
    - 转义 JSON 中的引号值不匹配：`password=\"…\"` 里，`\` 后面紧跟 `"`，值只有 1 个字符（[j5]）。
- **正例**：[kv1][kv2][kv5][kv6][kv7b][kv11][kv12][kv13][kv15]–[kv18][kv21][kv23]–[kv27][kv29][kv30][kv34][kv37][kv38][gp4][gp11][header-glued][access_token-qs]
- **漏遮**：
  - 值短于 8 个字符：[kv3][kv7a][kv22][kv44]。
  - 引号内的多词值只遮到第一个空白：[kv4]（`SYNTHETIC_TAIL` 露出）、[kv36]、[gp8]。
  - v0 的 JSON 键：[j1][j2][j3]。
  - v1 中带前缀的 JSON 键（如 `db_password`）的多词值只遮第一个词：[j3] v1、[single-quoted-json-key] v1。
  - Basic 凭据：[ba1]。
  - `:=` 和 `'k' =>`：[kv19][kv20]。
  - 转义 JSON：[j4][j5]。
  - 4 层及以上的嵌套：一串不少于 8 个的反斜杠被当成值遮掉，JSON 随之失效，秘密原样留下（附录 D 第 2 段，以及 [j11]）。
- **误伤**：
  - 源码或散文中不少于 8 个字符的值：`password: boolean;`（连 `;` 一起吞掉，[m5]）、`token: undefined,`（[m6]）、`apiKey: this.apiKey`（[m7]）、`use auth::token::Claims;`（[m10]）、`def load(token: Optional[str]) ->`（[optional-py]）。
  - 值字符类包含 `; ) ] {`，会吞掉代码标点（[m5][m10]），也会吞掉 Cookie 中的 `;`（[gp2]）。
  - 查询串中会连同后面的参数一起吞掉（[access_token-qs]）。
  - `\s*` 可以跨行。
- **v1 独有的问题**：`"password": 123456789` 输出成 `"password": [redacted]`，JSON 不再合法（[j2] v1）。
- **演变**：
  - v-pre 引入（`08f2102:src/agent/runtime/AgentRuntime.ts:2169-2172`）。
  - v1 在键后加 `["']?`（v1:L20），依据是 `1b394ce:test/Redaction.test.ts:9-28`。
  - v2 删除，由 R9、R10、R11 取代。取代后有三处行为变化：
    - 值字符类收窄，形成 L-13 回退；
    - 去掉 8 字符下限，覆盖面扩大，同时带来新的误伤；
    - 引号值改为整段遮蔽，覆盖面扩大。
- **复杂度**：线性。

### 3.6 R6 JSON 精确键规则（仅 v1）

- **原文**（v1:L12-15）：
  ```ts
  /("(?:api[_-]?key|token|secret|password|authorization)"\s*:\s*)"(?:\\.|[^"\\])*"/gi  →  '$1"[redacted]"'
  ```
- **遮什么**：JSON 字段，要求值是字符串，且键名去掉引号后恰好等于某个关键字（不区分大小写，[uppercase-JSON]）。
- **标记**：整个字符串值换成 `"[redacted]"`，JSON 仍可解析。值里的换行会被吞掉，行数因此减少（[kv35] v1）。
- **载体**：
  - 适用：未转义的 JSON 对象文本，包括嵌在散文中的 `"token": "…"`（[json-key-in-text]）。
  - 不适用：
    - 带前缀的键，例如 `"db_password"`（只能由 KV1 部分遮住，[j3]）；
    - 数字、数组、对象类型的值（[j2][j7][j8]）；
    - 转义 JSON（[j4]）。
- **正例**：[j1][ba3][j13][j14][m27][uppercase-JSON][gp10]
- **演变**：v1 引入，依据是 v1:L11 注释“JSON 值可以含空格与转义引号；整值替换才能同时保证脱敏和 JSON 可解析性”。v2 删除，由 R7 取代：键改为后缀判定，支持数字值，并保留换行数。

### 3.7 R7 JSON 字段规则（v2 引入，v3 扩键）

- **原文**（v2:L7-11；v3:L31-35 正则逐字相同）：
  ```ts
  const JSON_STRING = String.raw`"(?:\\[\s\S]|[^"\\])*"`;
  const JSON_FIELD = new RegExp(
    String.raw`(?<!\\)(${JSON_STRING})(\s*:\s*)(${JSON_STRING}|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?=\s|[,}\]]|$)`, 'g');
  ```
  替换逻辑：
  - v2:L36-51：对键做 `JSON.parse`，再用 `SECRET_KEY` 做后缀判定。
  - v3:L149-158：改用 `isSensitiveJsonKey`。

  命中后输出 `${keyText}${separator}"[redacted]"${值内换行}`。
- **遮什么**：JSON 字段中的字符串值或数字值。
- **标记**：`"[redacted]"`。数字值也换成字符串，JSON 仍合法（[j2]）。值内的原始换行追加在标记之后，以保持行数（[kv35]）。
- **载体**：
  - 任意文本中形如 `"键": 值` 的片段，包括 JSON、双引号写法的 Python dict 和散文。
  - `(?<!\\)` 让转义的键（`\"password\"`）不在当前层匹配，留给 R8 解码后的下一层处理。
  - `JSON_STRING` 允许原始换行，所以非 JSON 的多行双引号串也会被当作值。
- **正例**：[j1][j2][j3][ba3][j13][j14][m27][gp10][uppercase-JSON]。v3 新增复合键的正例：[j9]（`private_key`）、[j10]（`secretKey`，以及数字值的 `accessKeyId`）。
- **漏遮**：
  - 值是数组或对象（v2：[j7][j8]），v3 由 R12 补上；
  - `"credential(s)"`（[j12][gp7]）；
  - 不构成完整字面量的转义片段（[j6]）；
  - 值后紧跟不属于 `\s , } ]` 的字符时本规则不匹配，例如 `"password": "x"abc`，但 R10 会兜住（[j14]）。
- **误伤**：后缀判定把分页游标之类的值也当成秘密，例如 `"nextPageToken": "abc123"`（[m21]，v2/v3）。
- **演变**：v2 引入，取代 R6。依据是测试 `d113986:test/Redaction.test.ts:67-72`（数字值、格式与键序不变）和 `d113986:docs/execution-lifecycle.md:13`。v3 把判定扩到复合键。
- **复杂度**：本规则因为有 `(?<!\\)`，不会在转义引号处起步，所以是线性的。同一个 `JSON_STRING` 用在 R8 时没有起点限制，是平方级（第 5 节 Q1）。

### 3.8 R8 载体解码 `JSON_LITERALS`（v2 引入，v3 不变）

- **原文**：
  - v2：L24-25、L31-35、L53-62
  - v3：L64-65、L144-147、L160-169
  ```ts
  const JSON_LITERALS = new RegExp(JSON_STRING, 'g');
  const MAX_ENCODED_DEPTH = 8;
  // 每个字面量先 JSON.parse，再递归 redactText(value, depth + 1)；有变化才 JSON.stringify 回填；解析失败原样保留
  // depth > 8 时整层返回 '[redacted-nested-value]'
  ```
- **作用**：本规则本身不针对某一类秘密，而是把其他规则用到“JSON 编码过的文本”上，例如多次序列化的工具结果、根字符串和数组项。
- **标记**：内层标记经 `JSON.stringify` 后带转义（`\"[redacted]\"`）。嵌套超过深度上限时输出 `"[redacted-nested-value]"`。
- **正例**：
  - [j4][j5]；
  - 附录 D 中 1–9 层嵌套全部遮住，第 9 层起出现 `[redacted-nested-value]`；
  - [j11]；
  - v3 中还有 [url-in-json][j15]。
- **漏遮**：截断输出中不构成完整字面量的转义片段（[j6]）。这一形态四版都漏。
- **保真问题**：字面量一旦有改动就整段重新序列化，同一字面量里无关的转义写法也会被规范化，例如 `a\/b` 变成 `a/b`（[reenc]）。`docs/execution-lifecycle.md:13` 说“未修改的 JSON 片段保持原始格式”，严格说只对没有改动的字面量成立。
- **与 v0/v1 的差别**：v0/v1 没有本规则。4 层及以上的嵌套中，键值规则会把一串不少于 8 个的反斜杠当成值遮掉，JSON 随之失效，秘密外露（附录 D 第 2 段）。
- **演变**：v2 引入。依据是 `d113986:test/Redaction.test.ts:74-87`、`:106-109`、`:127-137`、`:139-155` 和 `docs/execution-lifecycle.md:13`。
- **复杂度**：平方级（第 5 节 Q1）。

### 3.9 R9 未闭合引号值（v2 引入，v3 改键判定）

- **原文**：
  - v2:L20-23：
    ```ts
    ((?:KEYS)["']?\s*[:=]\s*)(["'])((?:\\[\s\S]|(?!\2)[^\\])*)(?:\\)?$
    ```
    标志 `gi`，替换见 v2:L66-70。
  - v3:L46-49：键和分隔符换成 `TEXT_KEY` 与 `SEPARATOR`；`classifyKey` 返回 null 时放行（v3:L174-179）。
- **遮什么**：引号已经打开、直到文本末尾都没有闭合的值，通常是被截断的输出。
- **标记**：开引号保留，其后直到文本末尾全部换成 `[redacted]` 加原有换行。不补闭引号，让截断仍然可见。
- **载体**：只在文本末尾生效。正则没有 `m` 标志，`$` 指整段文本的末尾。
- **正例**：[kv36]；测试 `d113986:test/Redaction.test.ts:111-113`、`:177-183`（末尾带反斜杠的截断）。
- **误伤**：关键字后的引号如果在后文中再也没有同种引号，整段余文都会被吞掉，只剩换行。例如 `say token: "hello…`（[unterm-overmask]）。

### 3.10 R10 引号值（v2 引入，v3 改键判定）

- **原文**：
  - v2:L12-15：
    ```ts
    ((?:KEYS)["']?\s*[:=]\s*)(["'])((?:\\[\s\S]|(?!\2)[^\\])*)\2
    ```
    标志 `gi`，替换见 v2:L71-75，输出 `${prefix}${quote}[redacted]${换行}${quote}`。
  - v3:L38-41：键和分隔符的改动与 R9 相同，替换见 v3:L180-185。
- **遮什么**：引号内的整个值，包括多词、含转义引号和跨行的值。
- **标记**：引号保留，内容换成 `[redacted]` 加原有换行。
- **载体**：赋值语句；YAML、TOML、INI 的引号值；Python/JS 字面量；logfmt；单引号 dict（[single-quoted-json-key]）；R8 解码后的内层文本。
- **正例**：[kv4][kv35][gp8]；v3 中的 [compound-quoted][kv42]；测试 `d113986:test/Redaction.test.ts:56-65`、`:98-104`、`:163-169`。
- **漏遮**：
  - 配对方式是“下一个同种引号”，不看引号归属，于是出现 **V5-1 回退**。例子是 `msg="bad token: "`：本属于 msg 值的闭引号，被当成 `token:` 值的开引号；匹配吞掉 ` password=` 之后，停在下一个值的开引号上，`SYNTHETICpw` 因此露出（[kv33]）。v0/v1 能遮住这个值。
  - 撇号会截断值，例如 `it's`（[kv39]）。v0/v1 同样漏。
- **误伤**：
  - 散文和报错信息，例如 `Unexpected token: '}'`（[m23]）。
  - 空值 `password = ""` 变成 `"[redacted]"`（[m26]），无害。
  - 跨行错配（设计文档的 M-09）。
- **演变**：v2 引入，取代 R5 对引号值“只遮到第一个空白”的做法。v3 只改了键和分隔符的判定，对值的形态没有任何放行，复合键也不检查是否为字面量。

### 3.11 R11 裸值（v2 引入，v3 加放行条件）

- **原文**：
  - v2:L16-19：
    ```ts
    ((?:KEYS)(["']?)\s*[:=]\s*)(?!\\+["'])([^\s"',;{}\[\]()]+)
    ```
    标志 `gi`。替换见 v2:L81-87：`authorization` 后紧跟 `Bearer|Basic` 时放行，其余输出 `${prefix}${keyQuote}[redacted]${keyQuote}`。
  - v3:L42-45：
    ```ts
    ${TEXT_KEY}(["']?)(\s*)(${SEPARATOR})(\s*)(?!\\+["'])([^\s"',;{}\[\]()]+)
    ```
    判定见 v3:L220-264（`redactBareAssignment`），扫描见 v3:L199-218（`replaceAssignments`）。
- **遮什么**：不带引号的值。
- **标记**：值换成 `[redacted]`。键带引号时（如 `"password": abc`），替换值也加上同种引号（v2:L85-86、v3:L262-263）。
- **载体**：env、YAML、INI、HTTP 头、CLI、日志、查询串、源码。
- **v3 的放行条件**（v2 只有 E4）：

  | 编号 | 条件 | 位置 | 修掉的误伤 | 造成的回退或缺口 |
  |---|---|---|---|---|
  | E1 | `classifyKey` 返回 null，即键不敏感；放行后从键名之后继续扫描 | v3:L230-233、L211 | 防止“不敏感键 + 值”整段吞掉后面的真实赋值，例如 `tokenizer:password=…`。v2 本来就能遮住这个写法（[tokenizer]），所以这是对补丁开发中间态的修正（推断） | 引入平方级重扫（第 5 节 Q2） |
  | E2 | 值以 `= < > ! \|` 开头 | v3:L234-237 | YAML `: \|`、`: !tag`、`:=`、`= =`、`: <placeholder>` | L-01：[kv15][kv25][kv26]。YAML `password: \|` 在 v2 下只遮了 `\|` 一个字符，v3 原样保留（[kv31]），块内容在两版中都外露 |
  | E3 | 冒号分隔，且处于 case 标签或带空格的三元表达式中 | v3:L248-253、L411-417 | [m12] | [kv29][kv30] |
  | E3′ | 冒号分隔，且值像类型注解：命中 `TYPE_NAMES`（v3:L69-119），或以 `&`/`?` 开头，或是 `X<…`、`X\|Y`、`X?`，或后面紧跟 `\|`、`[` | v3:L248-253、L419-431 | [m4][m5][m6][m24][type-annot-ts][optional-py][swift-opt][rust-ref] | L-02：[kv21][kv22][kv23][kv24]，以及模糊中的 `password: &SYNTHETIC` |
  | E4 | 键为 authorization，值为 Bearer 或 Basic | v3:L254-257，v2 已有 | — | — |
  | E5 | 复合键，且值不是字面量：代码引用、调用、下标、`$` 变量；或者是标识符形态的值，却不在独占一行的配置项、env 紧贴写法或连字符键中 | v3:L258-261、L433-456 | [compound-env-ref][m25] | [kv28][kv43][compound-ident-code]。复合键是 v3 新增的覆盖面，这些不算相对旧版的回退 |
  | SEPARATOR | 分隔符收紧 | v3:L30 | [m1][m2][m10][m11] | L-06：[kv16][kv17][kv18]。另外 `password :=` 在 v2 下只遮了 `=` 一个字符，v3 原样保留（[kv19]） |

- **正例**：
  - v2：[kv3][kv7a][kv44]，以及 [kv15]–[kv18][kv21]–[kv26]。
  - v3 新增：[kv8][kv9][kv10][compound-yaml][compound-cli][compound-ident-yaml]。
- **漏遮**（v2、v3 共有）：
  - L-13 值字符类截断：[kv11][kv12][kv13]。值以 `[` 或 `{` 开头时完全不遮，例如模糊中的 `password=[SYNTHETIC]`、`password={SYNTHETIC}`。
  - `:=` 后接引号值：[kv19]。
  - `'password' => '…'`：[kv20]。
  - YAML 块标量和嵌套映射：[kv31][kv32][gp12]。
  - `Authorization: Token|Digest`：[ba4][gp9]。
- **误伤**：
  - v2：[m1][m2][m4][m5][m6][m8][m9][m10][m11][m12][m13][m15][m16][m24][m29][type-annot-ts][optional-py][swift-opt][rust-ref]，以及 [ba4][gp9] 的 scheme 单词。
  - v3 仍有：[m7][m8][m9][m13][m15][m16][m29][ba4][gp9]。
  - v3 新增：[m14]（`lib/secret_key.rb:10-14`）。原因是路径中的 `secret_key.rb` 被 `TEXT_KEY` 当成复合键，`10-14` 不是标识符，被判为字面量。
- **演变**：
  - v2 引入，去掉下限的依据是测试 `d113986:test/Redaction.test.ts:89-96`（`password=p@55`）。
  - 值字符类加入 `; { } [ ] ( )`，以及 `(?!\\+["'])`：提交说明和测试都没有说明原因（不确定）。推断目的分别是不吞代码标点、不把转义引号当成值。
  - v3 加入 `TEXT_KEY`、`SEPARATOR` 和 E1–E5，原因见第 4.4 节。
- **复杂度**：v2 线性；v3 平方级（第 5 节 Q2）。

### 3.12 R12 敏感容器（v3 引入）

- **原文**：
  - v3:L37：
    ```ts
    const JSON_CONTAINER_FIELD = new RegExp(String.raw`(?<!\\)(${JSON_STRING})(\s*:\s*)(?=[\[{])`, 'g');
    ```
  - v3:L307-354：`redactSensitiveContainers` 与 `findContainerEnd`。
- **遮什么**：敏感键下的整个数组或对象。
- **标记**：`"[redacted]"` 加容器内的换行。容器没有闭合时，输出 `"[redacted` 并一直遮到文末，故意不补闭引号。
- **载体**：JSON，包括经 R8 解码的多层编码。计算括号配对时，`"` 和 `'` 都被当作字符串定界符。
- **正例**：[j7][j8][container-trunc]；测试 `b60a61e:test/Redaction.test.ts:346-385`。
- **误伤**：容器中出现落单的 `'`（注释或撇号）时永远找不到闭合，一直遮到文末（[m19]，即 M-10）。
- **漏遮**：设计文档的 L-10“容器提前闭合”指字符串外的 `]`、`}`。本账没有单独构造探针，这一形态在 v3 中具体如何触发尚未确认（不确定）。
- **演变**：v3 引入。

### 3.13 R13 PEM 私钥块（v3 引入）

- **原文**：
  - v3:L55-56：
    ```ts
    /(-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY( BLOCK)?-----)((?:(?:Proc-Type|DEK-Info|Version|Comment|Hash|Charset): [^\r\n\\]*|\\[nr]|[A-Za-z0-9+/=\s])*)(-----END \2PRIVATE KEY\3-----)?/g
    ```
  - `redactPemBlock`：v3:L356-372；`pemContentBounds`：v3:L378-402。
- **遮什么**：PEM、OpenSSH、PGP 私钥的正文，包括 RSA、EC、OPENSSH、ENCRYPTED、PGP 等 `… PRIVATE KEY [BLOCK]`。证书不在范围内（[pem-cert]）。
- **标记**：BEGIN、END 两行以及正文前后的空白原样保留。正文换成 `[redacted-private-key]`，后面补上正文内的全部换行，包括字面的 `\n`、`\r` 转义序列。
- **载体**：
  - 裸 PEM；
  - YAML 块中的 PEM；
  - JSON 字符串中的 PEM（换行写作字面 `\n`，[j15]）；
  - 带 `// ` 或 `cat -n` 行前缀的 PEM（`/`、数字、空白都在正文字符类里，[p6]）；
  - 被截断、没有 END 的 PEM（[p2]）；
  - 带加密头的 PEM（[pem-encrypted]）；
  - PGP 私钥（[pem-pgp]）。
- **正例**：[p1][p2][p6][j15][pem-encrypted][pem-pgp]；测试 `b60a61e:test/Redaction.test.ts:288-326`、`:389-410`。
- **漏遮**：
  - **L-15 回退**：截断 PEM 的下一行如果以字母开头，键名会被当作正文吞掉，值反而露出（[p3][p4]）。v0–v2 能遮住这个值。
  - 正文在字符类以外的字符处中止，其后的内容外露（[p7]）。
  - 跨字符串拼接的私钥（L-09，[pem-concat]）四版都漏。
- **误伤**：
  - BEGIN 行之后的代码被当作正文吞掉（M-01，[m18]）。
  - END 行前的 `//` 前缀被吃掉（M-02，[p6]）。
  - 单独出现的 BEGIN 常量不受影响（[p5]）：正文为空时原样保留（v3:L365-368）。
- **演变**：v3 引入。v0–v2 没有 PEM 规则，PEM 正文只在恰好落进键值规则时才被遮。
- **复杂度**：线性。v3:L374-377 注释说明尾部空白改为手写扫描；附录 D 的 `pemPadding` 也印证了这一点。

### 3.14 R14 URL userinfo 口令段（v3 引入）

- **原文**（v3:L62-63，替换在 v3:L173）：
  ```ts
  /(?<![A-Za-z0-9+.-])([A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s:/?#@"'<>]*:)([^\s/?#"'<>]+)@/g  →  '$1[redacted]@'
  ```
- **遮什么**：`scheme://user:password@host` 中的口令段，常见于 DSN、git 远端地址、redis 和 mongodb 连接串。
- **标记**：scheme、用户名、`@` 和主机都保留。口令段贪婪匹配到授权段内最后一个 `@`（[u4]）。
- **载体**：任意文本，包括 JSON 字符串内部（[url-in-json]）和键值对的值内部。
- **正例**：[u1][u2][u3][u4][url-in-json]；测试 `b60a61e:test/Redaction.test.ts:328-344`。
- **L-14 回退**：本规则先于 R11 执行。它插入的 `[redacted]` 让 R11 的值在 `[` 处截断，于是 `@` 之后的主机和库名露出（[kv37][dsn-host-leak]）；`x-access-token:` 的情形类似（[kv38]）。口令本身仍被遮住，露出的是 v0–v2 原本整体遮掉的主机和路径。
- **误伤**：`$DB_PASS` 这类占位引用被遮（M-03，[m17]）。
- **演变**：v3 引入。

---

## 4. 版本间变化

### 4.1 量化结果

见第 0 节表格；生成器定义见附录 C。按上下文拆分如下：

- **v1 → v2 的 3,492 组回退**：除 logfmt 外，8 种上下文各 432 组，全部来自值 `Pa(ss)…`、`a;…`、`${X:-…}`、`[…]`、`{…}`、`Welcome[…]`（每种值 576 组）。logfmt 上下文 36 组，全部来自值 `"SYNTHETIC two"`。logfmt 上下文没有 L-13 回退：这类值在 v2 中被 R9 从错配的引号一路遮到文末。
- **v2 → v3 的 5,094 组回退**：除 `case` 和 logfmt 外，7 种上下文各 630 组；`case` 上下文 684 组，多出的 54 组来自 E3；logfmt 上下文 0 组。按值统计：
  - `!…`、`=…`、`<…>`、`|…`、`postgres://u:…@h/…db` 各 576 组；
  - `SYNTHETIC?`、`SYNTHETIC|x`、`&SYNTHETIC` 各 432 组；
  - `SYNTHETICpw1`、`this.SYNTHETIC`、`SYNTHETIC,more` 各 306 组，主要出现在 `==`、`=>`、`:=`、`::` 分隔符下，以及 `case` 上下文中。

  合计 576×5 + 432×3 + 306×3 = 5,094。

### 4.2 v0 → v1

- **扩覆盖**：
  - JSON 精确键整值遮蔽（[j1][ba3][json-key-in-text][uppercase-JSON]）；
  - 键后可以带引号，`'password': 'x'` 和 `"db_password": "…"` 能部分遮住（[single-quoted-json-key][j3]）。
- **回退**：无。模糊中为 0 组，附录 B 中也没有。
- **新问题**：
  - `"password": 123456789` 输出成非法 JSON（[j2]）；
  - 多行引号值被吞掉换行，行数减少（[kv35]）。
- **原因**：见 v1:L11 注释与 v1 测试。

### 4.3 v1 → v2

- **扩覆盖**：
  - 引号值整段遮蔽（R10）；
  - 截断的引号值（R9）；
  - 短值，去掉了 8 字符下限（[kv3][kv7a][kv44]）；
  - 数字类型的 JSON 值；
  - 后缀判定的 JSON 键（[j3]）；
  - 多层编码载体（[j4][j5][j11]）；
  - Basic 凭据（[ba1]）；
  - 短 Bearer 凭据（[b2]）；
  - 换行数保真。
- **回退（秘密外露）**：
  - **L-13**：裸值字符类从 `[^\s"',}]{8,}` 改成 `[^\s"',;{}\[\]()]+`，见 v0:L14 与 v2:L17 的对比（[kv11][kv12][kv13]）。值以 `[` 或 `{` 开头时，v2 完全不遮。模糊中有 3,456 组。
  - **V5-1**：logfmt 中的引号错配（[kv33]）。模糊中有 36 组。
- **字符级变化**：同一处值字符类的改动，也让 v2 不再吞掉 `password: boolean;` 的 `;`（[m5]）、`use auth::token::Claims;` 的 `;`（[m10]）、Cookie 中的 `;`（[gp2]），以及 `Optional[str])` 的 `)`（[optional-py]）。这本身是修误伤（推断，提交没有说明），与 L-13 是同一处改动的两面。
- **新误伤**：
  - [m1][m2][m4][m8][m9][m11][m12][m13][m15][m16][m21][m23][m24][m26][m29]
  - [b3][ba4][gp9][type-annot-ts][swift-opt][rust-ref]
  - [unterm-overmask][reenc]
- **原因**：提交正文为空。可依据的只有 `docs/execution-lifecycle.md:13` 和测试名，见第 3 节各条。

### 4.4 v2 → v3

- **提交说明**（`b60a61e`，审阅包 L5-P4，对应 `layers/L5-agent-execution.json` 的 I26）分三段：
  1. 分隔符排除 `==`、`===`、`=>`、`::`；以 `= < > ! |` 开头的裸值放行；冒号形式保留类型名、类型表达式、case 标签和带空格的三元表达式，“so source code is no longer mangled”。
  2. 补上复合键、PEM、URL userinfo 和敏感容器，同时保留标记、缩进和行数。
  3. 不敏感候选键从值的位置继续扫描；两个平方级回溯写法改成线性扫描。

  I26 的根因描述是：误伤被持久化进证据台账，并经 `evidence.get` 回到模型，Recipe 片段在下游逐字校验时被拒；复合键、PEM、URL、数组值原样落盘。
- **扩覆盖**：
  - 复合键：[kv8][kv9][kv10][kv42][j9][j10][compound-quoted][compound-cli][compound-yaml][compound-ident-yaml]；
  - PEM：[p1][p2][p6][j15][pem-encrypted][pem-pgp]；
  - URL：[u1]–[u4][url-in-json]；
  - 敏感容器：[j7][j8][container-trunc]。
- **回退（秘密外露）**：

  | 编号 | 机制 | 探针 |
  |---|---|---|
  | L-01 | E2 守卫 `/^[=<>!\|]/`（v3:L235） | [kv15][kv25][kv26] |
  | L-06 | `SEPARATOR` 排除 `==`、`=>`、`::`（v3:L30）；`:=` 后的值以 `=` 开头，同样被 E2 放行 | [kv16][kv17][kv18] |
  | L-02 | E3′ 类型判据（v3:L419-431） | [kv21][kv22][kv23][kv24]，以及模糊中的 `&SYNTHETIC` |
  | （未编号） | E3 中的 case 标签与三元表达式 | [kv29][kv30] |
  | L-14 | R14 先于 R11 执行（v3:L173 与 L192） | [kv37][dsn-host-leak][kv38]，露出的是主机和库名 |
  | L-15 | 截断 PEM 的正文字符类包含字母（v3:L56） | [p3][p4] |

- **字符级回退（秘密在两版中都外露）**：[kv19][kv20][kv31][gp12]。v2 只遮了一个运算符字符（`=`、`>`、`|`、`>`），v3 连这个字符也不遮。
- **修误伤**：
  - [m1][m2][m4][m5][m6][m10][m11][m12][m24][type-annot-ts][optional-py][swift-opt][rust-ref]；
  - 其中 [m5][m6][m10][optional-py] 也是 v0/v1 的误伤。
- **新误伤**：
  - [m14]：路径被当成复合键；
  - [m17]：URL 占位符被遮；
  - [m18]：PEM 吞掉代码；
  - [m19]：容器一直遮到文末；
  - [p6]：PEM 吃掉 `//`；
  - [p3][p4]：键名被吞。
- **未改动的部分**：R1–R4、R7 的正则、R8，以及 R9/R10 对值的处理。

### 4.5 同形歧义：v3 放行的写法与它的两种读法

| v3 放行的形态 | 源码读法（v3 想保留） | 凭据读法（v3 因此漏遮） |
|---|---|---|
| `k: TypeName` | `password: string;`（[m4]） | `password: Data`（[kv22]） |
| `k: X?`、`k: X\|Y`、`k: X[…]`、`k: &x` | [swift-opt][type-annot-ts][optional-py][rust-ref] | [kv21][kv24][kv23]、`password: &SYNTHETIC` |
| `k==v`、`k=>v`、`k::v`、`k:=v` | [m1][m2][m10][m11] | [kv16][kv17][kv18] |
| 值以 `= < > ! \|` 开头 | `MasterUserPassword: !Ref X`（设计文档 3.3 节的例子）、YAML `: \|` | [kv15][kv25][kv26] |
| case 标签、三元表达式 | [m12] | [kv29][kv30] |

---

## 5. 平方级规则

**Q1 `JSON_STRING` 没有起点限制**（v2:L7、L24、L53；v3:L31、L64、L160）

- **机制**：`JSON_LITERALS` 在每个 `"` 处都尝试起步。转义引号 `\"` 中的那个 `"` 本身也是起点。遇到“大量转义引号、没有闭引号”的文本时，每个起点都会一直扫到文末才失败。
- **哪些地方不受影响**：`JSON_FIELD`（v2:L9、v3:L33）和 `JSON_CONTAINER_FIELD`（v3:L37）带有 `(?<!\\)`，不会在转义引号处起步。只有 R8 有这个问题。
- **实测**：输入为 `'"' + '\\"'.repeat(n)`，长度依次为 6,667、13,333、26,667 字符：
  - v2：17.7、69.0、279.8 ms；
  - v3：18.4、70.2、277.6 ms；
  - v0/v1：约 0 ms。

  每翻倍约 ×4。

**Q2 v3 放行后重扫**（v3:L199-218，尤其是 L211；v3:L42-45）

- **机制**：E1–E5 中任一条放行时，`lastIndex` 被设为 `match.index + 键长`。正则从分隔符处重新开始尝试。同一段无空白文本里，后面每个“带关键字的标识符”都会再触发一次值扫描，而值字符类 `[^\s"',;{}\[\]()]+` 每次都扫到这段文本的末尾。
- **注释与代码**：v3:L196-197 的注释写“只跳过键名、从值的位置继续扫描”，代码实际从键名之后（也就是分隔符处）继续，两者意思接近。问题在于被放行的那段值会被再次扫描，而注释没有提到这一代价。
- **实测**：
  - `'&max_tokens=1'.repeat(n)`，长度 9,997、19,994、39,988 字符：v3 依次为 3.7、13.0、44.9 ms；v2 不超过 0.1 ms。
  - `'&token:=x'.repeat(n)`，长度 9,999、19,998、39,996 字符：v3 依次为 4.8、16.1、63.3 ms。

  每翻倍约 ×3.5–3.9。
- **v2 为什么没有这个问题**：v2 的 R11 即使因 Bearer/Basic 放行，也是通过 `String.prototype.replace` 原样返回整段匹配，扫描指针越过了这段匹配，所以仍是线性。

**确认线性的部分**（附录 D）：

- v0、v1 的全部规则；
- v2 除 Q1 以外的规则；
- v3 的 PEM 规则（`pemPadding`）；
- 长时间未闭合的单引号值（`quotedSingleOpen`）；
- `Bearer` 后接长空白（`bearerSpaces`）；
- 大量 JSON 敏感键（`manyJsonKeys`）。

**与测试和决策记录的关系**：

- `b60a61e` 提交说明提到“two quadratic backtracking patterns were rewritten as linear scans”。代码注释中实际有三处防平方级的说明：`TEXT_KEY`（v3:L21-24）、URL 起点（v3:L60）和 PEM 尾部（v3:L374-377）。Q1 继承自 v2，Q2 是 v3 新引入的，两者都不在这三处之内。
- `stays linear` 测试（`b60a61e:test/Redaction.test.ts:421-430`）没有覆盖这两类形态。
- 结论与 [../decisions.md](../decisions.md) 待决问题第 18 条一致。该条已随用户 2026-10-23 的决定失效，但这两个形态仍是新版本必须线性处理的输入。

---

## 6. 四版共有的缺口与误伤

**共有漏遮**（四版输出都残留秘密）：

- 无关键字的格式型 token：`ghp_…`（[f1]）、JWT（[f2]）、`xoxb-…`（[f3]）、`AKIA…`（[f4]）、`sk_live_…`（[sk7]）。
- `sk-` 后不足 12 位（[sk4]），`AIza` 后不足 20 位（[g3]）。
- YAML 块标量 `password: |`、`secret: >`（[kv31][gp12]），以及嵌套映射 `password:\n  prod: …`（[kv32]）。
- Go 与 PHP 写法：`password := "…"`（[kv19]）、`'password' => '…'`（[kv20]）。
- `Authorization: Token …`（[ba4]）、`Authorization: Digest …`（[gp9]）、`curl -u user:pass`（[ba5]）。
- `.netrc` 的空格分隔写法（[gp3]）；`passwd=`（[gp5]）、`pwd:`（[gp6]）；`credential(s)` 键（[j12][gp7]）；`Cookie: sid=…`（[gp1]）。
- 不构成完整字面量的转义 JSON 片段（[j6]）。
- 跨字符串拼接的 PEM（[pem-concat]）。
- 撇号截断的引号值（[kv39]）。
- 在模糊的 28,080 组中，四版都残留秘密的有 7,824 组。

**共有误伤**：

- `sk-` 规则没有左边界（[sk5][sk6][sk8]）。
- “Bearer” 后接不少于 12 字符的英文词（[b4]）。
- `apiKey: this.apiKey`（[m7]）。v0/v1 中是因为值不少于 8 字符；v2/v3 中是因为后缀键不检查值是否为字面量。
- 查询串中一并遮掉后续参数（[access_token-qs]）。

**不是四版共有、但横跨多版的误伤**：

- 行号前缀被遮（[m15][m16]）：只在 v2、v3 出现。v0/v1 因为 8 字符下限，在常见的 `NN: ` 格式下不会改写。
- `nextPageToken` 一类（[m21]）：v2、v3。

---

## 7. 与 `redaction-design-2026-10-19.md` 的对照

| 设计文档条目 | 文档说法 | 本账结论 | 证据 |
|---|---|---|---|
| §1.2 四个基线 | `d113986` 即 `b60a61e^`，`b60a61e` 即当时的 HEAD | 一致。`b60a61e^` 与 `d113986` 的 blob 都是 `c3e65b2`。如今 HEAD 的 `Redaction.ts` 是门面，v3 在 `frozenBaselines.ts` 中 | `git rev-parse` |
| §3.1 审计确认的泄漏 | `JWT_SECRET=!SYNTHETICpw`：b60a61e^ 遮，HEAD 不遮；触发点为 `:235` | 一致 | [kv15]、v3:L235 |
| §3.2 L-13 | 从 d113986 起值字符类截断，三个输入的输出见文档 | 三个输入的输出逐字一致 | [kv11][kv12][kv13] |
| §3.2 L-14 | URL 规则先于裸值规则，DSN 尾段露出 | 一致；`x-access-token` 的情形相同 | [kv37][kv38][dsn-host-leak] |
| §3.2 L-15 | 截断 PEM 吞掉下一行键名 | 两条输出逐字一致 | [p3][p4] |
| §3.2 V5-1 | 相对 v0/v1 回退 | 一致。本账用的是自行构造的等价输入；失败目录中的原始输入没有入库，本账未见 | [kv33] |
| §3.2 格式层 | 四版都漏 `ghp_`、JWT、`xoxb-`、`sk_live_` | 一致，另外 `AKIA` 也漏 | [f1]–[f4][sk7] |
| §3.2 YAML | 块标量与嵌套映射四版都漏 | 一致。补充：v2 遮掉了 `\|` 或子键名，但块内容照样外露 | [kv31][kv32] |
| §3.2 新误伤 | HEAD 把 `lib/secret_key.rb:10-14` 改写 | 一致，原因是复合键判定加字面量判定 | [m14] |
| §3.2 行号前缀被遮 | “old 与 HEAD 都会” | 只有 v2、v3 会；v0/v1 在常见格式下不会 | [m15][m16] |
| §3.2 四版共有误伤 | `sk-` 无左边界；Bearer 改写散文中的 “Bearer token” | 前半句一致。后半句需更正：字面的 “Bearer token” 只有 v2/v3 改写；v0/v1 只在后面单词不少于 12 字符时改写 | [sk5][b3][b4] |
| 附录 A 两条 I26 用例 | `if (token === null) return;` 与 `password: string;` 只有 d113986 改写 | 一致 | [m1][m4] |
| 附录 C 标记词表 | v0–v3 各版本的合成输出 | 一致。补充：v2 的 Basic 规则也输出 `[redacted-token]`，与 v0 的 Bearer 标记相同，词表本身不变 | v2:L80 |
| §3.3 规模 | 89 → 460 → 1176 → 1694 行 | 89、460 与 v2、v3 的行数一致；1176、1694 是 P4c、P4d 补丁，不在 git 历史中，本账无法核对 | `wc -l` |
| （设计文档没有提到） | — | v0/v1 遇到 4 层及以上的转义 JSON，只遮掉一串反斜杠，JSON 失效，秘密外露 | 附录 D 第 2 段、[j11] |
| （设计文档没有提到） | — | v2 有一批“遮蔽”只遮了一个运算符或 scheme 单词，秘密本身并未遮住（[m1][m2][kv19][kv20][kv31][ba4][gp9]）。按字符口径的不变量 S，会把这些误伤当成“必须继承”的内容 | 附录 B |
| （设计文档没有提到） | — | 平方级 Q1 继承自 v2，Q2 是 v3 新引入的 | 第 5 节 |

---

## 8. v3 之后的提交（仅交代多版本机制的来历）

这些提交没有改动 v0–v3 的规则，而是在规则之上叠加了多版本底线。按 2026-10-23 的用户决定，这些机制将退出，下表作为历史备注保留。

| 提交 | 日期 | 内容（摘自提交说明） |
|---|---|---|
| `d0462bf` | 2026-10-20 | RED-P1。把当时的规则逐字保留为 `redactWithCurrentRules`，`redactDeveloperText` 改成门面。三个早期基线的冻结副本作为黑盒，对齐回输入（hiddenSpans），把它们遮过、当前输出没遮的残差补遮上去；仍然泄漏的行换成 `[redacted-unaligned]`；迭代到不动点 |
| `dbc078f` | 2026-10-21 | RED-P4a。v3 从 blob `2a8dad0` 原样冻结进 `namespace B60a61e`；`trackedReplay.ts` 逐段追踪重放 v0..v3 的来源；`render.ts` 按遮蔽位置渲染；H+ 对齐只保留为测试期 oracle 和回退路径 |
| `e6ce049` | 2026-10-22 | RED-P4b。T1 高置信格式检测器（`detectors.ts`）以并集方式挂进底线。提交说明自述的误伤棘轮（三仓 1,155 个文件中被改写的行数）：old（246055e）74 行，HEAD（b60a61e）100 行，本包 143 行。本账未复测 |
| `bf72957` | 2026-10-22 | RED-P4e。证据台账默认 profile 按条目来源在底线之上追加 T3（`sourcePolicy.ts`） |

---

## 9. 给统一版本设计的输入（建议，待用户确认）

本节是总控对历史数据的整理，供后续设计使用，不是决定。用户只确认了“只保留一个最新版本、历史作备注与文件”。其余内容都是总控解读，交设计评审时一并确认，包括：用回归样本代替旧代码，以及有意差异要逐条列出。

1. **历史上任一版本遮住过的真实秘密形态**，即附录 B 中各版本正例的并集，按类别整理如下：
   - `sk-`、`AIza`、Bearer（含短凭据）、Basic；
   - 以关键字结尾的键所带的值：任意长度，包含 `; ( ) [ ] { }`，以运算符开头，紧贴 `==`、`=>`、`::`；
   - 引号内的整个值（含多词、截断、多行）；
   - JSON 的字符串值与数字值、多层编码中的值；
   - 复合键（`SECRET_KEY`、`AWS_SECRET_ACCESS_KEY`、`PRIVATE_KEY`、`secretKey`、`--secret-key`、`X-Access-Key`）；
   - 敏感键下的整个数组或对象；
   - PEM 私钥正文；
   - URL userinfo 口令段，以及 v0–v2 曾一并遮住的 DSN 主机和库名（L-14）。

   新版本如果对其中某一类不再遮，就构成对旧版本的回退，必须单独列出，交用户决定。
2. **历史上遮过、但属于误伤的形态**。新版本如果不遮，就是“对旧版本的有意差异”，需要用户逐条确认：
   - 比较、箭头与作用域运算：[m1][m2][m10][m11]；
   - 类型注解：[m4][m5][m6][m24][m29][type-annot-ts][optional-py][swift-opt][rust-ref]；
   - case 标签与三元表达式：[m12]；
   - 代码引用：[m7][m8][m9]；
   - 散文：[m13][b3][b4][m23]；
   - 行号前缀：[m15][m16]；
   - 路径：[m14]；
   - URL 占位符：[m17]；
   - PEM 吞码与吃前缀：[m18][p6]；
   - 容器遮到文末：[m19]；
   - 未闭合引号吞掉余文：[unterm-overmask]；
   - 分页游标：[m21]；
   - `sk-` 无左边界：[sk5][sk6][sk8]；
   - 查询串连带遮蔽：[access_token-qs]；
   - JSON 重新序列化改变转义写法：[reenc]。
3. **“遮了但没遮住秘密”的历史行为**，不应作为回归样本中的“应遮位置”：
   - v2 只遮运算符字符：[m1][m2][kv19][kv20][kv31][gp12]；
   - v2/v3 只遮 scheme 单词：[ba4][gp9]；
   - v0/v1 只遮反斜杠串：附录 D 第 2 段。

   如果按字符级并集做底线，这些都会被当成必须继承。
4. **同形歧义**（第 4.5 节），需要在设计层面取舍，无法靠历史数据决定。
5. **回归样本格式**：只存“输入 + 秘密本体所在区间 + 预期不改写的区间”，不存旧代码。样本来源可以是附录 B 的 167 条输入和附录 C 的生成器。四个版本的历史输出可以一次性从 git 历史推导出来，作为对照存档。

---

## 附录 A　复现方法

在 AlembicAgent 根目录执行。临时目录放在 `tmp/` 下（已被 `.gitignore` 忽略），用完删除。zsh 下 `$b:s…` 会被解释为修饰符，所以必须写成 `"${b}:…"`。

```sh
git log --follow --format='%h %ad %s' --date=short -- src/agent/utils/Redaction.ts
W=tmp/redaction-u1 && mkdir -p "$W"
for b in 246055e 1b394ce d113986 b60a61e; do git show "${b}:src/agent/utils/Redaction.ts" > "$W/v_${b}.ts"; done
for b in 246055e 1b394ce d113986 b60a61e; do git rev-parse "${b}:src/agent/utils/Redaction.ts"; done
git rev-parse "b60a61e^:src/agent/utils/Redaction.ts"   # 与 d113986 相同
git show 08f2102:src/agent/runtime/AgentRuntime.ts | sed -n '2164,2173p'   # v-pre
```

探针脚本放在 `$W/probe.mts`，Node 24 可以直接运行 `.mts`：

```ts
const vers = ['246055e', '1b394ce', 'd113986', 'b60a61e'];
const mods = await Promise.all(vers.map((v) => import(`./v_${v}.ts`)));
for (const [id, x] of CASES) {               // CASES 取附录 B 的输入
  const ys = mods.map((m) => m.redactDeveloperText(x));
  // 逐版输出；同时检查 f(f(x)) === f(x)
}
```

运行：`node --no-warnings "$W/probe.mts"`。附录 C 的模糊脚本和附录 D 的计时脚本放在同一目录，计时要单进程顺序运行，每个尺寸取两次中的最小值。本账的数据在 2026-10-23 采集，当时机器负载约 10，绝对耗时有噪声，结论只看翻倍比。

注意：Node 的类型剥离会改写模板字符串里的 `\uXXXX` 转义，[reenc] 的输入因此实际包含字符 `é`。这不影响结论。

---

## 附录 B　探针输入与四版逐字输出

格式：

- 第一行是 `编号 in <输入>`，第二行是四个版本的输出。
- `=` 表示输出与输入完全相同，`^` 表示与前一版本的输出相同。
- 字符串用 JSON 编码，`\n` 表示换行。

[j11] 原文 6,270 字符，这里只给结论。

```
sk1 in "key=sk-xxxxxxxxxxxxxxxx end"
  v0 "key=[redacted-api-key] end" | v1 ^ | v2 ^ | v3 ^
sk2 in "sk-proj-xxxxxxxxxxxxxxxx"
  v0 "[redacted-api-key]" | v1 ^ | v2 ^ | v3 ^
sk3 in "ANTHROPIC sk-ant-api03-SYNTHETICabcdef0123"
  v0 "ANTHROPIC [redacted-api-key]" | v1 ^ | v2 ^ | v3 ^
sk4 in "value sk-SYNTHETIC1"
  v0 = | v1 ^ | v2 ^ | v3 ^
sk5 in "run task-scheduler-module now"
  v0 "run ta[redacted-api-key] now" | v1 ^ | v2 ^ | v3 ^
sk6 in "risk-assessment-v2 doc"
  v0 "ri[redacted-api-key] doc" | v1 ^ | v2 ^ | v3 ^
sk7 in "stripe sk_live_SYNTHETIC0123456789abcd"
  v0 = | v1 ^ | v2 ^ | v3 ^
sk8 in "const desk-organizer-component = 1"
  v0 "const de[redacted-api-key] = 1" | v1 ^ | v2 ^ | v3 ^
g1 in "AIzaxxxxxxxxxxxxxxxxxxxx"
  v0 "[redacted-google-api-key]" | v1 ^ | v2 ^ | v3 ^
g2 in "key AIzaSyA-SYNTHETIC_0123456789abcdefghi"
  v0 "key [redacted-google-api-key]" | v1 ^ | v2 ^ | v3 ^
g3 in "AIzaSYNTHETIC012"
  v0 = | v1 ^ | v2 ^ | v3 ^
b1 in "Authorization: Bearer abcdefghijkl"
  v0 "Authorization: Bearer [redacted-token]" | v1 ^ | v2 ^ | v3 ^
b2 in "Authorization: Bearer demo"
  v0 = | v1 ^ | v2 "Authorization: Bearer [redacted-token]" | v3 ^
b3 in "use a Bearer token for auth"
  v0 = | v1 ^ | v2 "use a Bearer [redacted-token] for auth" | v3 ^
b4 in "the Bearer authentication scheme"
  v0 "the Bearer [redacted-token] scheme" | v1 ^ | v2 ^ | v3 ^
b5 in "Authorization: Bearer\r\nSYNTHETIC_DEMO_TOKEN_NEVER_REAL"
  v0 "Authorization: Bearer\r\n[redacted-token]" | v1 ^ | v2 ^ | v3 ^
b6 in "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJTWU5USEVUSUMifQ.SYNTHETICsig"
  v0 "Authorization: Bearer [redacted-token]" | v1 ^ | v2 ^ | v3 ^
b7 in "bearer SYNTHETICtoken123"
  v0 "bearer [redacted-token]" | v1 ^ | v2 ^ | v3 ^
ba1 in "Authorization: Basic U1lOVEhFVElDLURFTU8="
  v0 = | v1 ^ | v2 "Authorization: Basic [redacted-token]" | v3 ^
ba2 in "Proxy-Authorization: Basic U1lOVEhFVElDLURFTU8="
  v0 = | v1 ^ | v2 "Proxy-Authorization: Basic [redacted-token]" | v3 ^
ba3 in "{\"Authorization\": \"Basic U1lOVEhFVElDLURFTU8=\"}"
  v0 = | v1 "{\"Authorization\": \"[redacted]\"}" | v2 ^ | v3 ^
ba4 in "Authorization: Token SYNTHETIC0123456789"
  v0 = | v1 ^ | v2 "Authorization: [redacted] SYNTHETIC0123456789" | v3 ^
ba5 in "curl -u admin:SYNTHETICpw https://x.example"
  v0 = | v1 ^ | v2 ^ | v3 ^
kv1 in "api_key: verysecretvalue"
  v0 "api_key: [redacted]" | v1 ^ | v2 ^ | v3 ^
kv2 in "password=hunter2hunter2"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv3 in "password=SYNTH01"
  v0 = | v1 ^ | v2 "password=[redacted]" | v3 ^
kv4 in "password=\"SYNTHETIC head SYNTHETIC_TAIL\""
  v0 "password=\"[redacted] head SYNTHETIC_TAIL\"" | v1 ^ | v2 "password=\"[redacted]\"" | v3 ^
kv5 in "GITHUB_TOKEN=ghp_SYNTHETIC0123456789abcdef"
  v0 "GITHUB_TOKEN=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv6 in "client_secret=SYNTHETICvalue"
  v0 "client_secret=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv7a in "X-API-Key: SYNTH12"
  v0 = | v1 ^ | v2 "X-API-Key: [redacted]" | v3 ^
kv7b in "X-API-Key: SYNTHETIC123"
  v0 "X-API-Key: [redacted]" | v1 ^ | v2 ^ | v3 ^
kv8 in "SECRET_KEY=django-insecure-SYNTHETIC"
  v0 = | v1 ^ | v2 ^ | v3 "SECRET_KEY=[redacted]"
kv9 in "AWS_SECRET_ACCESS_KEY=wJalrXUtnSYNTHETICbPxRfiCYEXAMPLEKEY"
  v0 = | v1 ^ | v2 ^ | v3 "AWS_SECRET_ACCESS_KEY=[redacted]"
kv10 in "PRIVATE_KEY=abcdef123456SYNTHETIC"
  v0 = | v1 ^ | v2 ^ | v3 "PRIVATE_KEY=[redacted]"
kv11 in "password=Pa(ss)word1SYNTHETIC"
  v0 "password=[redacted]" | v1 ^ | v2 "password=[redacted](ss)word1SYNTHETIC" | v3 ^
kv12 in "DB_PASSWORD=abcSYNTHETIC;xyz123SYNTHETIC"
  v0 "DB_PASSWORD=[redacted]" | v1 ^ | v2 "DB_PASSWORD=[redacted];xyz123SYNTHETIC" | v3 ^
kv13 in "PASSWORD=${DB_PASS:-SYNTHETICdefault}"
  v0 "PASSWORD=[redacted]}" | v1 ^ | v2 "PASSWORD=[redacted]{DB_PASS:-SYNTHETICdefault}" | v3 ^
kv15 in "JWT_SECRET=!SYNTHETICpw"
  v0 "JWT_SECRET=[redacted]" | v1 ^ | v2 ^ | v3 =
kv16 in "DB_PASSWORD==SYNTHETICpw"
  v0 "DB_PASSWORD=[redacted]" | v1 ^ | v2 ^ | v3 =
kv17 in "token=>SYNTHETICvalue"
  v0 "token=[redacted]" | v1 ^ | v2 ^ | v3 =
kv18 in "password::SYNTHETICvalue"
  v0 "password:[redacted]" | v1 ^ | v2 ^ | v3 =
kv19 in "password := \"SYNTHETICvalue\""
  v0 = | v1 ^ | v2 "password :[redacted] \"SYNTHETICvalue\"" | v3 =
kv20 in "'password' => 'SYNTHETICvalue'"
  v0 = | v1 ^ | v2 "'password' ='[redacted]' 'SYNTHETICvalue'" | v3 =
kv21 in "password: SYNTHETICpw?"
  v0 "password: [redacted]" | v1 ^ | v2 ^ | v3 =
kv22 in "password: Data"
  v0 = | v1 ^ | v2 "password: [redacted]" | v3 =
kv23 in "password: Welcome[1]"
  v0 "password: [redacted]" | v1 ^ | v2 "password: [redacted][1]" | v3 =
kv24 in "password: Secret|Other"
  v0 "password: [redacted]" | v1 ^ | v2 ^ | v3 =
kv25 in "password = <SYNTHETICpw>"
  v0 "password = [redacted]" | v1 ^ | v2 ^ | v3 =
kv26 in "password=|SYNTHETICpw"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 =
kv27 in "PASSWORD=this.is.SYNTHETIC"
  v0 "PASSWORD=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv28 in "SECRET_KEY = this.is.SYNTHETIC"
  v0 = | v1 ^ | v2 ^ | v3 ^
kv29 in "case password: SYNTHETICpw"
  v0 "case password: [redacted]" | v1 ^ | v2 ^ | v3 =
kv30 in "ok ? token : SYNTHETICvalue"
  v0 "ok ? token : [redacted]" | v1 ^ | v2 ^ | v3 =
kv31 in "password: |\n  SYNTHETICblockline"
  v0 = | v1 ^ | v2 "password: [redacted]\n  SYNTHETICblockline" | v3 =
kv32 in "password:\n  prod: SYNTHETICnested"
  v0 = | v1 ^ | v2 "password:\n  [redacted] SYNTHETICnested" | v3 ^
kv33 in "level=info msg=\"bad token: \" password=\"SYNTHETICpw\""
  v0 "level=info msg=\"bad token: \" password=\"[redacted]\"" | v1 ^ | v2 "level=info msg=\"bad token: \"[redacted]\"SYNTHETICpw\"" | v3 ^
kv34 in "password=SYNTHETIC\\SYNTHETIC_TAIL"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv35 in "\"password\": \"SYNTHETIC first\nSYNTHETIC last\"\nordinary: kept"
  v0 = | v1 "\"password\": \"[redacted]\"\nordinary: kept" | v2 "\"password\": \"[redacted]\"\n\nordinary: kept" | v3 ^
kv36 in "password=\"SYNTHETIC partial"
  v0 "password=\"[redacted] partial" | v1 ^ | v2 "password=\"[redacted]" | v3 ^
kv37 in "password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 "password=[redacted][redacted]@db.example.com/SYNTHETICdb"
kv38 in "git clone https://x-access-token:SYNTHETICghp@github.com/o/r.git"
  v0 "git clone https://x-access-token:[redacted]" | v1 ^ | v2 ^ | v3 "git clone https://x-access-token:[redacted]@github.com/o/r.git"
kv39 in "password: 'it's SYNTHETICsecret value'"
  v0 = | v1 ^ | v2 "password: '[redacted]'s SYNTHETICsecret value'" | v3 ^
kv40 in "password = SYNTHETIC multi word"
  v0 "password = [redacted] multi word" | v1 ^ | v2 ^ | v3 ^
kv41 in "mytoken=SYNTHETICvalue"
  v0 "mytoken=[redacted]" | v1 ^ | v2 ^ | v3 ^
kv42 in "export ACCESS_KEY=\"SYNTHETIC_ACCESS\""
  v0 = | v1 ^ | v2 ^ | v3 "export ACCESS_KEY=\"[redacted]\""
kv43 in "self.secret_key = SYNTHETICvalue;"
  v0 = | v1 ^ | v2 ^ | v3 ^
kv44 in "password=p"
  v0 = | v1 ^ | v2 "password=[redacted]" | v3 ^
m1 in "if (token === null) return;"
  v0 = | v1 ^ | v2 "if (token =[redacted] null) return;" | v3 =
m2 in "if (token == \"x\") {"
  v0 = | v1 ^ | v2 "if (token =[redacted] \"x\") {" | v3 =
m3 in "const fn = (token) => token;"
  v0 = | v1 ^ | v2 ^ | v3 ^
m4 in "password: string;"
  v0 = | v1 ^ | v2 "password: [redacted];" | v3 =
m5 in "password: boolean;"
  v0 "password: [redacted]" | v1 ^ | v2 "password: [redacted];" | v3 =
m6 in "token: undefined,"
  v0 "token: [redacted]," | v1 ^ | v2 ^ | v3 =
m7 in "apiKey: this.apiKey"
  v0 "apiKey: [redacted]" | v1 ^ | v2 ^ | v3 ^
m8 in "self.token = token"
  v0 = | v1 ^ | v2 "self.token = [redacted]" | v3 ^
m9 in "token = None"
  v0 = | v1 ^ | v2 "token = [redacted]" | v3 ^
m10 in "use auth::token::Claims;"
  v0 "use auth::token:[redacted]" | v1 ^ | v2 "use auth::token:[redacted];" | v3 =
m11 in "token := nextToken()"
  v0 = | v1 ^ | v2 "token :[redacted] nextToken()" | v3 =
m12 in "const value = useCache ? token : await fetchToken();"
  v0 = | v1 ^ | v2 "const value = useCache ? token : [redacted] fetchToken();" | v3 =
m13 in "Reset your password: click here"
  v0 = | v1 ^ | v2 "Reset your password: [redacted] here" | v3 ^
m14 in "lib/secret_key.rb:10-14"
  v0 = | v1 ^ | v2 ^ | v3 "lib/secret_key.rb:[redacted]"
m15 in "10: const password =\n11: getPassword();"
  v0 = | v1 ^ | v2 "10: const password =\n[redacted] getPassword();" | v3 ^
m16 in "10| password:\n11| x = 1"
  v0 = | v1 ^ | v2 "10| password:\n[redacted] x = 1" | v3 ^
m17 in "postgres://u:$DB_PASS@db"
  v0 = | v1 ^ | v2 ^ | v3 "postgres://u:[redacted]@db"
m18 in "// -----BEGIN PRIVATE KEY-----\nconst x = 1;"
  v0 = | v1 ^ | v2 ^ | v3 "// -----BEGIN PRIVATE KEY-----\n[redacted-private-key];"
m19 in "\"password\": [\"a\", /* it's */ \"b\"],\n\"normal\": 1"
  v0 = | v1 ^ | v2 ^ | v3 "\"password\": \"[redacted]\n"
m20 in "{\"passwordHash\": \"kept\", \"tokenCount\": 7, \"publicKey\": \"kept\"}"
  v0 = | v1 ^ | v2 ^ | v3 ^
m21 in "{\"nextPageToken\": \"abc123\"}"
  v0 = | v1 ^ | v2 "{\"nextPageToken\": \"[redacted]\"}" | v3 ^
m22 in "max_tokens=4096"
  v0 = | v1 ^ | v2 ^ | v3 ^
m23 in "Unexpected token: '}'"
  v0 = | v1 ^ | v2 "Unexpected token: '[redacted]'" | v3 ^
m24 in "interface Creds {\n  password: string;\n  token?: string;\n}"
  v0 = | v1 ^ | v2 "interface Creds {\n  password: [redacted];\n  token?: string;\n}" | v3 =
m25 in "secret_key = os.environ[\"SECRET_KEY\"]"
  v0 = | v1 ^ | v2 ^ | v3 ^
m26 in "password = \"\""
  v0 = | v1 ^ | v2 "password = \"[redacted]\"" | v3 ^
m27 in "{\"normal\": \"a\\/b\", \"password\": \"x\"}"
  v0 = | v1 "{\"normal\": \"a\\/b\", \"password\": \"[redacted]\"}" | v2 ^ | v3 ^
m28 in "const passwordInput = document.getElementById(\"pw\");"
  v0 = | v1 ^ | v2 ^ | v3 ^
m29 in "token: Token"
  v0 = | v1 ^ | v2 "token: [redacted]" | v3 ^
j1 in "{\"password\":\"with space\"}"
  v0 = | v1 "{\"password\":\"[redacted]\"}" | v2 ^ | v3 ^
j2 in "{\"password\": 123456789}"
  v0 = | v1 "{\"password\": [redacted]}" | v2 "{\"password\": \"[redacted]\"}" | v3 ^
j3 in "{\"db_password\": \"SYNTHETIC value\"}"
  v0 = | v1 "{\"db_password\": \"[redacted] value\"}" | v2 "{\"db_password\": \"[redacted]\"}" | v3 ^
j4 in "{\"stdout\":\"{\\\"password\\\":\\\"SYNTHETIC value\\\"}\"}"
  v0 = | v1 ^ | v2 "{\"stdout\":\"{\\\"password\\\":\\\"[redacted]\\\"}\"}" | v3 ^
j5 in "{\"stdout\":\"password=\\\"SYNTHETIC head SYNTHETIC_TAIL\\\"\"}"
  v0 = | v1 ^ | v2 "{\"stdout\":\"password=\\\"[redacted]\\\"\"}" | v3 ^
j6 in "...truncated {\\\"password\\\":\\\"SYNTHETIC value\\\""
  v0 = | v1 ^ | v2 ^ | v3 ^
j7 in "{\"token\": {\"value\": \"SYNTHETIC\"}}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"token\": \"[redacted]\"}"
j8 in "{\"password\": [\"SYNTHETIC_A\", \"SYNTHETIC_B\"]}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"password\": \"[redacted]\"}"
j9 in "{\"private_key\":\"-----BEGIN PRIVATE KEY-----\\nMIIESYNTHETIC\\n-----END PRIVATE KEY-----\"}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"private_key\":\"[redacted]\"}"
j10 in "{\"secretKey\": \"SYNTHETIC_A\", \"accessKeyId\": 12345}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"secretKey\": \"[redacted]\", \"accessKeyId\": \"[redacted]\"}"
j11 in <10 层 JSON.stringify 嵌套的 password="SYNTHETIC nested tail"，6270 字符，略>
  v0 漏（输出被改写但仍含 SYNTHETIC，JSON 失效） | v1 ^ | v2 遮（含 [redacted-nested-value]，JSON 有效） | v3 ^
j12 in "{\"credential\": \"SYNTHETICcred\"}"
  v0 = | v1 ^ | v2 ^ | v3 ^
j13 in "{\"Authorization\": \"Bearer SYNTHETICtok\"}"
  v0 "{\"Authorization\": \"Bearer [redacted-token]\"}" | v1 "{\"Authorization\": \"[redacted]\"}" | v2 ^ | v3 ^
j14 in "{\"password\": \"SYNTHETIC\"}abc"
  v0 = | v1 "{\"password\": \"[redacted]\"}abc" | v2 ^ | v3 ^
j15 in "{\"key\":\"-----BEGIN PRIVATE KEY-----\\nMIIESYNTHETIC\\n-----END PRIVATE KEY-----\"}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"key\":\"-----BEGIN PRIVATE KEY-----\\n[redacted-private-key]\\n-----END PRIVATE KEY-----\"}"
p1 in "-----BEGIN RSA PRIVATE KEY-----\nMIIEpSYNTHETICbodyLINEone+/=\nSYNTHETICbodyLINEtwo\n-----END RSA PRIVATE KEY-----"
  v0 = | v1 ^ | v2 ^ | v3 "-----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n\n-----END RSA PRIVATE KEY-----"
p2 in "log: -----BEGIN PRIVATE KEY-----\nMIIEvSYNTHETICtruncated"
  v0 = | v1 ^ | v2 ^ | v3 "log: -----BEGIN PRIVATE KEY-----\n[redacted-private-key]"
p3 in "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEASYNTHETICSYNTHETICSYNTHETICSYNTHETICSYNTHETICaaaa\npassword: SYNTHETICleak"
  v0 "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEASYNTHETICSYNTHETICSYNTHETICSYNTHETICSYNTHETICaaaa\npassword: [redacted]" | v1 ^ | v2 ^ | v3 "-----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n: SYNTHETICleak"
p4 in "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEASYNTHETICSYNTHETICSYNTHETICSYNTHETICSYNTHETICaaaa\napi_key: SYNTHETICleak"
  v0 "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEASYNTHETICSYNTHETICSYNTHETICSYNTHETICSYNTHETICaaaa\napi_key: [redacted]" | v1 ^ | v2 ^ | v3 "-----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n_key: SYNTHETICleak"
p5 in "const header = '-----BEGIN PRIVATE KEY-----';"
  v0 = | v1 ^ | v2 ^ | v3 ^
p6 in "// -----BEGIN RSA PRIVATE KEY-----\n// MIIEowSYNTHETIC\n// -----END RSA PRIVATE KEY-----"
  v0 = | v1 ^ | v2 ^ | v3 "// -----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n -----END RSA PRIVATE KEY-----"
p7 in "-----BEGIN PRIVATE KEY-----\nMIIE SYNTHETIC; tail\n-----END PRIVATE KEY-----"
  v0 = | v1 ^ | v2 ^ | v3 "-----BEGIN PRIVATE KEY-----\n[redacted-private-key]; tail\n-----END PRIVATE KEY-----"
u1 in "https://user:SYNTHETICpass@host.example/x"
  v0 = | v1 ^ | v2 ^ | v3 "https://user:[redacted]@host.example/x"
u2 in "DATABASE_URL=postgres://app:SYNTHETICpw@db:5432/x"
  v0 = | v1 ^ | v2 ^ | v3 "DATABASE_URL=postgres://app:[redacted]@db:5432/x"
u3 in "redis://:SYNTHETICpass@cache:6379"
  v0 = | v1 ^ | v2 ^ | v3 "redis://:[redacted]@cache:6379"
u4 in "mongodb://u:p@ssSYNTHETIC@mongo/db"
  v0 = | v1 ^ | v2 ^ | v3 "mongodb://u:[redacted]@mongo/db"
f1 in "value ghp_SYNTHETIC0123456789abcdefABCDEF012345"
  v0 = | v1 ^ | v2 ^ | v3 ^
f2 in "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJTWU5USEVUSUMifQ.SYNTHETICsig"
  v0 = | v1 ^ | v2 ^ | v3 ^
f3 in "xoxb-SYNTHETIC-0123456789"
  v0 = | v1 ^ | v2 ^ | v3 ^
f4 in "AKIASYNTHETIC0123456"
  v0 = | v1 ^ | v2 ^ | v3 ^
reenc in "{\"msg\": \"a\\/b é password=SYNTHETICpw\"}"
  v0 "{\"msg\": \"a\\/b é password=[redacted]\"}" | v1 ^ | v2 "{\"msg\": \"a/b é password=[redacted]\"}" | v3 ^
unterm-overmask in "say token: \"hello\nmore text here\nand more"
  v0 = | v1 ^ | v2 "say token: \"[redacted]\n\n" | v3 ^
m12-raw-escaped-nl in "log: password=SYNTHETIC\\nnextline"
  v0 "log: password=[redacted]" | v1 ^ | v2 ^ | v3 ^
container-trunc in "{\"normal\": 1, \"password\": [\"SYNTHETIC_A\", \"SYNTH"
  v0 = | v1 ^ | v2 ^ | v3 "{\"normal\": 1, \"password\": \"[redacted]"
compound-quoted in "secretKey: 'SYNTHETIC_SECRET_KEY'"
  v0 = | v1 ^ | v2 ^ | v3 "secretKey: '[redacted]'"
compound-env-ref in "const secretKey = process.env.SECRET_KEY;"
  v0 = | v1 ^ | v2 ^ | v3 ^
compound-cli in "--secret-key=SYNTHETIC"
  v0 = | v1 ^ | v2 ^ | v3 "--secret-key=[redacted]"
compound-yaml in "aws:\n  secret_access_key: SYNTHETICyaml\n  region: us-east-1"
  v0 = | v1 ^ | v2 ^ | v3 "aws:\n  secret_access_key: [redacted]\n  region: us-east-1"
compound-ident-yaml in "secret_key: SYNTHETICyaml"
  v0 = | v1 ^ | v2 ^ | v3 "secret_key: [redacted]"
compound-ident-code in "secret_key: SYNTHETICyaml,"
  v0 = | v1 ^ | v2 ^ | v3 ^
suffix-ident-code in "password: SYNTHETICyaml,"
  v0 "password: [redacted]," | v1 ^ | v2 ^ | v3 ^
json-key-in-text in "He said \"token\": \"SYNTHETIC value\" ok"
  v0 = | v1 "He said \"token\": \"[redacted]\" ok" | v2 ^ | v3 ^
tokenizer in "tokenizer:password=SYNTHETIC_TAIL"
  v0 "tokenizer:password=[redacted]" | v1 ^ | v2 ^ | v3 ^
secretKeyword in "secretKeyword: \"password=SYNTHETIC_TAIL\""
  v0 "secretKeyword: \"password=[redacted]\"" | v1 ^ | v2 ^ | v3 ^
pem-encrypted in "-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,SYNTHETICIV\n\nSYNTHETICbody\n-----END RSA PRIVATE KEY-----"
  v0 = | v1 ^ | v2 ^ | v3 "-----BEGIN RSA PRIVATE KEY-----\n[redacted-private-key]\n\n\n\n-----END RSA PRIVATE KEY-----"
pem-pgp in "-----BEGIN PGP PRIVATE KEY BLOCK-----\nVersion: x\n\nlQSYNTHETIC\n-----END PGP PRIVATE KEY BLOCK-----"
  v0 = | v1 ^ | v2 ^ | v3 "-----BEGIN PGP PRIVATE KEY BLOCK-----\n[redacted-private-key]\n\n\n-----END PGP PRIVATE KEY BLOCK-----"
pem-cert in "-----BEGIN CERTIFICATE-----\nMIISYNTHETIC\n-----END CERTIFICATE-----"
  v0 = | v1 ^ | v2 ^ | v3 ^
pem-concat in "\"-----BEGIN PRIVATE KEY-----\\n\" +\n  \"MIIESYNTHETIC\\n\" +\n  \"-----END PRIVATE KEY-----\""
  v0 = | v1 ^ | v2 ^ | v3 ^
bearer-json-escaped in "{\\\"Authorization\\\":\\\"Bearer SYNTHETICtok123\\\"}"
  v0 "{\\\"Authorization\\\":\\\"Bearer [redacted-token]\\\"}" | v1 ^ | v2 ^ | v3 ^
url-in-json in "{\"url\":\"https://u:SYNTHETICpw@h/x\"}"
  v0 = | v1 ^ | v2 ^ | v3 "{\"url\":\"https://u:[redacted]@h/x\"}"
type-annot-ts in "let token: Token | undefined = undefined;"
  v0 = | v1 ^ | v2 "let token: [redacted] | undefined = undefined;" | v3 =
optional-py in "def load(token: Optional[str]) -> None:"
  v0 "def load(token: [redacted] -> None:" | v1 ^ | v2 "def load(token: [redacted][str]) -> None:" | v3 =
swift-opt in "var token: Token? = nil"
  v0 = | v1 ^ | v2 "var token: [redacted] = nil" | v3 =
rust-ref in "fn check(password: &str) -> bool"
  v0 = | v1 ^ | v2 "fn check(password: [redacted]) -> bool" | v3 =
dsn-host-leak in "password=mysql://root:SYNTHETICpw@10.0.0.1:3306/SYNTHETICdb"
  v0 "password=[redacted]" | v1 ^ | v2 ^ | v3 "password=[redacted][redacted]@10.0.0.1:3306/SYNTHETICdb"
header-glued in "X-Api-Key:SYNTHETICkey"
  v0 "X-Api-Key:[redacted]" | v1 ^ | v2 ^ | v3 ^
access_token-qs in "https://h/cb?access_token=SYNTHETICtok&state=1"
  v0 "https://h/cb?access_token=[redacted]" | v1 ^ | v2 ^ | v3 ^
uppercase-JSON in "{\"PASSWORD\":\"SYNTHETIC v\"}"
  v0 = | v1 "{\"PASSWORD\":\"[redacted]\"}" | v2 ^ | v3 ^
single-quoted-json-key in "{'password': 'SYNTHETIC v'}"
  v0 = | v1 "{'password': '[redacted] v'}" | v2 "{'password': '[redacted]'}" | v3 ^
gp1 in "Cookie: sid=SYNTHETICsess; theme=dark"
  v0 = | v1 ^ | v2 ^ | v3 ^
gp2 in "Cookie: token=SYNTHETICsess; theme=dark"
  v0 "Cookie: token=[redacted] theme=dark" | v1 ^ | v2 "Cookie: token=[redacted]; theme=dark" | v3 ^
gp3 in "machine h login u password SYNTHETICnetrc"
  v0 = | v1 ^ | v2 ^ | v3 ^
gp4 in "PGPASSWORD=SYNTHETICpg psql"
  v0 "PGPASSWORD=[redacted] psql" | v1 ^ | v2 ^ | v3 ^
gp5 in "passwd=SYNTHETICpw"
  v0 = | v1 ^ | v2 ^ | v3 ^
gp6 in "pwd: SYNTHETICpw"
  v0 = | v1 ^ | v2 ^ | v3 ^
gp7 in "{\"credentials\": {\"SYNTHETIC\": 1}}"
  v0 = | v1 ^ | v2 ^ | v3 ^
gp8 in "MYSQL_ROOT_PASSWORD: \"SYNTHETIC pw\""
  v0 "MYSQL_ROOT_PASSWORD: \"[redacted] pw\"" | v1 ^ | v2 "MYSQL_ROOT_PASSWORD: \"[redacted]\"" | v3 ^
gp9 in "Authorization: Digest username=\"u\", response=\"SYNTHETICresp\""
  v0 = | v1 ^ | v2 "Authorization: [redacted] username=\"u\", response=\"SYNTHETICresp\"" | v3 ^
gp10 in "\"api-key\": \"SYNTHETIC v\""
  v0 = | v1 "\"api-key\": \"[redacted]\"" | v2 ^ | v3 ^
gp11 in "apikey=SYNTHETICvalue1"
  v0 "apikey=[redacted]" | v1 ^ | v2 ^ | v3 ^
gp12 in "secret: >\n  SYNTHETICfolded"
  v0 = | v1 ^ | v2 "secret: [redacted]\n  SYNTHETICfolded" | v3 =
```

---

## 附录 C　语法模糊生成器与结果

输入构造为 `ctx(key + sep + val)`，共 12 × 13 × 20 × 9 = 28,080 组：

- **key**（12 个）：`password`、`api_key`、`token`、`secret`、`authorization`、`DB_PASSWORD`、`client_secret`、`apiKey`、`x-api-key`、`SECRET_KEY`、`private_key`、`accessKey`
- **sep**（13 个）：`=`、`: `、` = `、`:`、`==`、`=>`、`:=`、` := `、`::`、`"="`、`": "`、`': '`、` => `
- **val**（20 个）：`SYNTHETICpw1`、`SYNT1`、`!SYNTHETIC`、`=SYNTHETIC`、`Pa(ss)SYNTHETIC`、`a;SYNTHETIC`、`${X:-SYNTHETIC}`、`"SYNTHETIC two"`、`'SYNTHETIC two'`、`SYNTHETIC?`、`<SYNTHETIC>`、`|SYNTHETIC`、`this.SYNTHETIC`、`postgres://u:SYNTHETIC@h/SYNTHETICdb`、`[SYNTHETIC]`、`{SYNTHETIC}`、`SYNTHETIC,more`、`Welcome[SYNTHETIC]`、`SYNTHETIC|x`、`&SYNTHETIC`
- **ctx**（9 种）：
  - `bare`：原样；
  - `export`：`export ` 前缀；
  - `yaml-indent`：`db:\n  …\nnext: 1`；
  - `json-carrier`：`JSON.stringify({ stdout: … })`；
  - `case`：`case ` 前缀；
  - `ternary`：`x ? ` 前缀；
  - `comment`：`// ` 前缀；
  - `semicolon`：末尾加 `;`；
  - `logfmt`：`level=info msg="bad token: " ` 前缀。

**度量**：输出中残留的 `SYNTHETIC` 片段数。若 B 版本的残留数大于 A 版本，记为“A → B 回退”。

**结果**：

- 残留秘密的组数：v0 15,048，v1 11,223，v2 13,167，v3 16,410。四版都残留的有 7,824 组。
- 回退（A → B 中 B 多漏）：v0→v1 0，v1→v2 3,492，v2→v3 5,094，v0→v2 3,492，v0→v3 8,586，v1→v3 8,586。
- 改进（A → B 中 A 多漏）：v0→v1 3,825，v1→v2 1,548，v2→v3 2,235。

本生成器与设计文档附录 A 的 12,320 组 `fuzz-kv` 不是同一套，数字不能直接比较。

---

## 附录 D　性能与嵌套实测

**计时**（单进程顺序运行，每个尺寸取两次中的最小值，机器负载约 10）：

| 形态 | 长度 | v0 | v1 | v2 | v3 |
|---|---|---|---|---|---|
| `'"' + '\\"'.repeat(n)` | 6,667 / 13,333 / 26,667 | ≈0 | ≈0 | 17.7 / 69.0 / 279.8 ms | 18.4 / 70.2 / 277.6 ms |
| `'&max_tokens=1'.repeat(n)` | 9,997 / 19,994 / 39,988 | ≈0 | ≈0 | ≤0.1 ms | 3.7 / 13.0 / 44.9 ms |
| `'&token:=x'.repeat(n)` | 9,999 / 19,998 / 39,996 | ≈0 | ≈0 | ≤0.2 ms | 4.8 / 16.1 / 63.3 ms |
| PEM 后接 `'A \n'.repeat(n)` 再接 `!` | 15,029 / 30,029 / 60,029 | ≤0.3 | ≤0.3 | 0.2 / 0.3 / 0.6 ms | 0.3 / 0.7 / 1.1 ms |
| `token: '` 后接 `'a\\'.repeat(n)` | 10,008 / 20,008 / 40,008 | ≤0.1 | ≤0.1 | ≤0.1 | 0.1 / 0.2 / 0.3 ms |
| `Bearer` 后接 n 个空格再接 `!` | 5,007 / 10,007 / 20,007 | ≤0.1 | ≤0.1 | ≤0.1 | 0.1 / 0.2 / 0.4 ms |
| `{` 后接 `'"password": "x", '.repeat(n)` | 85,008 / 170,008 / 340,008 | 0.3 / 1.0 / 1.0 | 0.7 / 2.3 / 2.7 | 11.6 / 22.2 / 42.9 ms | 26.2 / 49.5 / 102.8 ms |

**嵌套转义**：输入为 `password="SYNTHETIC x"`，套 k 层 `JSON.stringify({ m: … })`。

- k = 1、2、3 时，v0/v1 原样输出：秘密外露，JSON 仍有效。
- k = 4 时，v0/v1 输出 `…\"password=[redacted]\"SYNTHETIC x\…`：被遮的只是 15 个反斜杠，JSON 失效，秘密外露。
- v2/v3 在 k = 1 到 9 时全部遮住，JSON 有效；k ≥ 9 时出现 `[redacted-nested-value]`。
- 10 层的 [j11]：v0/v1 输出长度从 6,270 变为 5,257，含 `SYNTHETIC`，JSON 无效；v2/v3 输出长度 2,173，不含 `SYNTHETIC`，JSON 有效。
