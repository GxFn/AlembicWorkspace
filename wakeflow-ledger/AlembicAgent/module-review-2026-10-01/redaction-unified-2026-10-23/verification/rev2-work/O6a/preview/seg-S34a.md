### 3.4 格式层与 PEM

本节与第 3.5、3.6 节共用一套字符口径（第 3.5 节开头）：空白 = ECMAScript `\s`；行终止 = `\n`、`\r`、U+2028、U+2029；水平空白 = 空白减行终止；“遮到行尾”的读法止于物理行尾（下一个 `\n`、`\r` 或文末）。

#### 3.4.1 数据驱动的前缀 token

通用匹配器 `prefixedToken` 加数据表，参数全部是数据。遮蔽参数与闸门参数分开存放：遮蔽参数决定 `redact` 遮什么，闸门参数决定见证闸门（`rules/gate.ts`）拒绝什么。

| id | 触发 | 前缀 | 正文字符 | 长度 | 左边界（遮蔽） | 标记 | 闸门参数（与现行 `witnessGate.ts` 逐字相同） | 来源 |
|---|---|---|---|---|---|---|---|---|
| `fmt.openai-key` | `sk-` | `sk-` | `[A-Za-z0-9_-]` | ≥12 | **无**（保持 R1；见 DB-03） | api-key | 不在闸门（现行无此条） | U1 R1；吸收 `sk-proj-`、`sk-ant-` |
| `fmt.anthropic-key` | `sk-ant-` | `sk-ant-` | `[A-Za-z0-9_-]` | 32–255 | 是 | api-key | `sk-ant-[a-z]{2,10}[0-9]{2}-[A-Za-z0-9_-]{32,}` | T1 |
| `fmt.google-api-key` | `aiza` | `AIza` | `[0-9A-Za-z_-]` | ≥20 | 否（保持 R2） | google-api-key | `AIza[A-Za-z0-9_-]{35}` | U1 R2；T1 的“恰好 35 位”只留在闸门 |
| `fmt.github-token` | `ghp_` `gho_` `ghu_` `ghs_` `ghr_` | `gh[pousr]_` | `[A-Za-z0-9]` | 36–255 | 是 | api-key | `gh[pousr]_[A-Za-z0-9]{36}` | T1 |
| `fmt.github-fine-grained-pat` | `github_pat_` | `github_pat_` | `[A-Za-z0-9_]` | 50–255 | 是 | api-key | `github_pat_[A-Za-z0-9]{22}_[A-Za-z0-9]{59}` | T1 |
| `fmt.gitlab-pat` | `glpat-` | `glpat-` | `[A-Za-z0-9_-]` | 20–255 | 是 | api-key | `glpat-[A-Za-z0-9_-]{20,}` | T1 |
| `fmt.slack-token` | `xoxa-` 等 6 个 | `xox[abposr]-` | `[A-Za-z0-9-]` | 10–255，另需 `(\d{1,13}-){1,3}` | 是 | api-key | `xox[abposr]-(?:[0-9]{1,13}-){1,3}[A-Za-z0-9][A-Za-z0-9-]{7,}` | T1 |
| `fmt.stripe-secret-key` | `sk_live_` 等 4 个 | `[sr]k_(live\|test)_` | `[A-Za-z0-9]` | 16–255 | 是 | api-key | `(?:sk\|rk)_(?:live\|test)_[A-Za-z0-9]{16,}` | T1；D10“测试 key 也遮” |
| `fmt.npm-token` | `npm_` | `npm_` | `[A-Za-z0-9]` | 36–255 | 是 | api-key | `npm_[A-Za-z0-9]{36}` | T1 |
| `fmt.aws-access-key-id` | `akia` `asia` `abia` `acca` `a3t` | `A3T[A-Z0-9]\|AKIA\|ASIA\|ABIA\|ACCA` | `[A-Z2-7]` | 恰好 16 | 是 | api-key | 不在闸门（现行无此条） | T1；D10“AKIA 遮” |

- **边界**沿用 gitleaks 式：前后字符不属于 `[A-Za-z0-9_-]`。紧跟字面 `\n`、`\r`、`\t`、`\uXXXX` 转义，或单独的 `-`，也算边界。
- **截断形态**：可见部分在前缀之后至少 4 个字符，并且紧接一个切点（第 4.2 节），就按截断形态命中，计 `truncated-form`。切点与截断说明之间允许空白和换行（修 L01）。文末也是切点（QD-11）。
- **`sk-` 遮蔽不加左边界**是默认：HEAD 与四版都在 `task-scheduler-module` 里遮 `sk-scheduler-module`。加左边界属于少遮，列为 DB-03。
- **闸门参数**【总控裁定】：默认与现行 `witnessGate.ts` 的 `RULE_TABLE` 完全相同，见证闸门行为不变，策略 id 不升级，宿主零影响。
  - 逐字保留的内容：上表最后一列的正文、`LEFT_BOUNDARY`（`(?:(?<![A-Za-z0-9_-])|(?<=\\[nrt]))`）与 `RIGHT_BOUNDARY`（`(?![A-Za-z0-9_-])`）、`fmt.jwt` 的 `isJwtCandidateConfirmed`、PEM 的 `pem-private-key-block`（含 `26a3a2b` 单行列分割形态，第 3.4.4 节）、规则顺序（即报告优先级：github-token、github-fine-grained-pat、gitlab-pat、slack-token、stripe-secret-key、npm-token、anthropic-api-key、google-api-key、jwt、pem-private-key-block）。
  - 闸门的规则 id 与命中种类原样保留，拒绝消息格式不变。
  - `fmt.openai-key`、`fmt.aws-access-key-id` 不进闸门。DB-03 无论是否批准都不影响闸门：闸门里没有 `sk-` 规则，`task-scheduler-module`、`risk-assessment-v2` 不会让整份文件被拒。
  - 投影守卫（第 9.10 节）用与闸门相同的参数。
  - 闸门扩展（`sk-` 带左边界进闸门、AWS、`AIza` 与 `ghp_`、`npm_` 长度放宽到遮蔽参数的范围、fine-grained 与 Anthropic 改为遮蔽参数的形态）一律单列为【待确认】，默认不扩展（第 13 节，临时编号 QD-21）。
- **闸门的验证**：`witnessGate.ts` 现有的 `examples` 与 `negativeExamples` 迁入 `test/fixtures/redaction-rules/` 对应规则的 `gatePositives`、`gateNegatives`，由第 3.7 节校验第 7 项断言；新旧闸门在三仓语料与上述正反例上的逐例比对是一次性 tmp 脚本，结果记入台账，仓内不保留比对测试（【总控裁定】R1）。锚点 RU13-G4 用闸门参数验证三仓源码零命中。

#### 3.4.2 JWT、Bearer

| id | 触发 | 匹配 | 标记 | 闸门参数（现行逐字） | 来源 |
|---|---|---|---|---|---|
| `fmt.jwt` | `eyj` | 三段 base64url，前两段解码后是 JSON 对象（手写字节级判定，不抛异常）；签名段可为空。只剩两段并接切点时，按截断形态命中（修 L03） | token | `(eyJ[A-Za-z0-9_-]{8,})\.([A-Za-z0-9_-]{8,})\.([A-Za-z0-9_-]{16,})` 加 `isJwtCandidateConfirmed` | T1；L03 |
| `fmt.jwe` | `eyj` | 五段 base64url，首段解码为含 `enc` 的 JSON 对象 | token | 不在闸门 | L17，**候选**（QD-18） |
| `fmt.bearer` | `bearer` | `Bearer`（大小写不敏感）后接空白（ECMAScript `\s`，可跨行，与 v2 R3 的 `Bearer\s+` 相同），再接 `[A-Za-z0-9._~+/=-]+`，没有长度下限 | token | 不在闸门 | U1 R3（v2 起）。散文 “Bearer token” 的误伤保留 |

#### 3.4.3 头部与 URL

`rules/headers.ts` 从 `detectors.ts:1720-2570` 移植，保持 T1 语义，删掉多版本专属部分，补上 backlog 中声明范围内的写法，并吸收 R4。四条规则的全部读法都受 JSON 字面量边界截断（第 4.1 节）；截断造成的、相对 v2/v3/H 的越界少遮由下文的 DB-17 补充读法维持遮蔽。

| id | 触发 | 保持 | 本次修补 | 删除 |
|---|---|---|---|---|
| `hdr.authorization` | `authorization` | 方案名加凭据、裸凭据、auth-param 列表（整段一个标记）、`${…}` 配平吸收、紧贴下一个头名时截断（同一行内） | 见下面的文法。要点：头名不设左边界（任何以 `authorization` 结尾的键）；R4 归并（`=` 形态、跨行凭据）；空白与 `authSchemeEnd` 用统一口径；跨行只限两种形态；凭据文法吸收 `$(…)`、`{{…}}`、`<…>` 占位；L05b、L06；只有方案词、没有凭据时遮方案词；凭据位置已是标记核（含带引号的标记核）时不产区间 | 纯引用占位跳过（`$NAME`、`${NAME}`、`{{x}}`、`{x}`、`%s`）与“无字母数字的值不是凭据”否决：两者都是值形态放行，违反 D9（D9 原文把 `$VAR`、`{name}` 列为一律禁止的开放类）。新增遮蔽见第 8.4 节新增条目（临时编号 MM-23） |
| `hdr.cookie` | `cookie` | 列表整段一个标记（M02 取舍不变）；Set-Cookie 每个 cookie 只遮第一对的值（DSP-07） | L05：引号含空白时两种读法都遮；L06：未闭合时遮到物理行尾；L07：值后紧贴头名时截断并把头名留给它自己的候选；**Set-Cookie 逗号折叠**：同一行里，逗号后（可带空格）紧接 `cookie-name=` 且该逗号不在 `Expires=` 属性值的日期内时，视为新 cookie 的开始，新 cookie 的第一对值同样遮。DSP-07 的“只遮第一对”按 cookie 计，不按行计；G 的折叠维度以此为判据 | 同上（`sid=${SID}`、`sid={{sid}}` 改为遮值，计入 MM-23） |
| `hdr.url-userinfo` | `://`、`:\/\/` | 花括号配平（可吸收 `${A:-默认值}`、`${{ secrets.X }}`）；纯数字是端口；截断形态 | L01（切点跨换行）；P1：截断预检改为查说明索引；配平组与“无 `@` 时退回遮到行尾”的读法受字面量截断约束 | — |
| `hdr.azure-sas` | `sig=` | 前导 `? & ;`，同一片段内有 `sv=<四位数字>` | L04：前导 `%26`；`sv=` 在 `sig=` 之后 | — |

**`hdr.authorization` 文法**（R4 归并与 R5 修补，均为【总控裁定】的落实）：

1. **头名**：键提取（第 3.5.1 节）得到的、小写形式以 `authorization` 结尾的键，前缀为任意 `[\w.$-]*`，大小写不敏感。覆盖 `X-Authorization`、`HTTP_AUTHORIZATION`、`UPSTREAM_AUTHORIZATION`、`HTTP_PROXY_AUTHORIZATION`、`proxy_authorization`、`proxyAuthorization`、`upstream.authorization`、`x_authorization`、`$authorization`，与 `keys.suffixes` 同口径。引号键、键字面量解码后的键、键后带一个不配对闭引号记号的键同样适用。上一版只认 `X-`、`HTTP_` 前缀，实测这 6 例 v2、v3、H 都遮凭据而新引擎会外露。
2. **分隔**：键（及其闭定界）与分隔符之间允许任意空白，含换行与行号栏（第 3.5.2 节）；分隔符取 `:`、`=` 或 `:=`（按第 3.5.2 节最长匹配）；分隔符之后跳过水平空白。值可以带一个开引号（`"`、`'`、`` ` ``，或“反斜杠串+引号”），此时凭据在引号内侧。
3. **同行形态**：值起点是方案词 `[A-Za-z][A-Za-z0-9._~+/-]*`，其后至少一个水平空白，再接下列之一：
   - auth-param 列表 `name=value(, name=value)*`：从第一个凭据值所在对的名字到最后一个凭据值止，整段一个硬区间（`ListCover`，M02）；
   - 凭据串 `credentialRun`（见第 6 条）：硬区间；
   - 带引号的凭据 `"x"`（L05b）：遮引号内侧；引号在物理行尾前未闭合时遮到物理行尾（L06）；
   - 完整标记核，或带引号的完整标记核（`"[redacted-token]"`）：不产区间（幂等）。
4. **只有方案词**：值起点是方案词，其后直到行终止或文末只有水平空白：
   - 方案词属于识别表 `AUTH_SCHEME_WORDS`（见下）时，按第 5 条形态 X 到下一非空行取凭据；其后没有非空行（已到文末）时遮方案词本身（MM-17）；
   - 不属于识别表时，该词本身就是裸凭据，硬遮（例如 `Authorization: required`）。
5. **跨行形态**（只有两种，限定理由见 V1 新问题“跨行范围超出 R4”）：
   - **形态 X**（方案词与头名同行，凭据在下一行，即 R4 `Basic\s+` 与 R3 `Bearer\s+` 的形态）：凭据 = 下一非空行（可隔多行空行）的首记号，按第 6 条凭据文法取。起点在新行上时不做“紧贴头名截断”，头名照样作为凭据遮住（`Authorization: Basic\nCookie: sid=…` 遮 `Cookie`，与 v2、v3、H 相同；`Cookie` 的值由 `hdr.cookie` 自己的命中遮）。跨行凭据串遇到“其后紧接空白或行尾的 `:`”时止于冒号之前，所以 `Content-Type: json`、`X-Request-Id: 42` 只遮头名，与历史同位。方案词是 `Basic`、`Bearer` 以外的识别表词时，下一行首记号后紧接 `:` 加空白（YAML 子键、HTTP 头形态）就不取作凭据，改按第 4 条遮方案词，避免 `authorization: key\n  value: x` 一类配置被硬遮子键。
   - **形态 Y**（分隔符之后跳过水平空白即遇到行终止或文末）：看下一非空行的首记号 t：t 属于识别表且其后是水平空白加凭据时，按同行形态处理（`Authorization:\n  Bearer SYNTH…`）；t 属于识别表且其后到行尾为空时，再按形态 X 取下一行；否则 t 满足凭据文法且其后不是 `:` 时，t 是裸凭据。其他情况不产区间，交关键字层的悬空键（第 3.5.5 节）。`## Authorization:\n\nRequests must include…` 只把 `Requests` 硬遮成 `[redacted-token]`，与历史同位（历史写 `[redacted]`）；`securitySchemes:\n  authorization:\n    type: http` 不产硬区间，`type` 由悬空键规则处理，DB-06 的“子键名可见”在这个键上仍然成立。
6. **凭据文法**：`rules/headers.ts` 导出 `authValueLayout(text, headerMatch)`（给出值起点、方案词起止与凭据起点）与 `authCredentialAt(text, credentialStart)`（返回凭据种类 `token-run`、`quoted`、`auth-param`、`marker` 或 `null`），`hdr.authorization` 与 `rel.auth-scheme` 都只经这两个函数判定（第 3.8.2 节）：
   - `token-run`：`credentialRun` 非空。`credentialRun` = 下列单元的极大序列，不跨物理行：凭据字符 `[A-Za-z0-9._~+/=:%@!*$-]`（与 HEAD `isCredentialCode` 相同，比严格 token68 多 `: % @ ! * $`）；紧跟 `$` 的配平组 `${…}`、`$(…)`；配平组 `{{…}}`；
   - 凭据起点是 `<` 时，另接受一个占位组 `<[^\s<>]{1,256}>`；
   - 单个 `{` 后面不是 `{`、也不跟在 `$` 之后时是对象字面量，凭据串在此结束（保持 HEAD）；
   - 配平组窗口 4096（第 4.5 节）；组在物理行尾或字面量终点前未闭合时不吸收，凭据串在组前结束，计 `unclosed-group`；
   - 完整标记核返回 `marker`；带引号的凭据（内侧以 `token-run` 或完整标记核开头，含 `"[redacted-token]"`）返回 `quoted`；`startsAuthParam` 成立时返回 `auth-param`。`marker` 与内侧是标记核的 `quoted` 不产区间（已遮判定）；返回 `null` 时按第 4 条“只有方案词”处理。
7. **识别表 `AUTH_SCHEME_WORDS`**（只用于识别第 4、5 条的形态，不决定任何放行）：`Basic`、`Bearer`、`Digest`、`Token`、`Bot`、`Negotiate`、`NTLM`、`OAuth`、`HOBA`、`Mutual`、`ApiKey`、`Api-Key`、`Key`、`JWT`、`DPoP`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256`、`vapid`、`PrivateToken`（DA-01 封闭表并上 HEAD `BARE_SCHEME_WORD`），大小写不敏感。放行词表由 `rel.auth-scheme` 自己维护（默认 `{Basic, Bearer}`）。
8. **空白口径**：同行的“方案词后空白”是水平空白（含 U+00A0、U+FEFF 等），`authSchemeEnd` 不再只跳空格与制表符；`Authorization:` 与 `Basic` 之后各用一个 U+00A0 代替空格时，新规则与 v2、v3、H 同样遮凭据。

**实测对照**（脚本与输出在 `tmp/verify-redesign/rev2-work/O3/`：`run.ts` 跑四个冻结副本与现行门面三种上下文，`sim.ts` 按本节文法推演，`compare.ts` 逐位比较；台账记录结果）：

| 形态 | 历史 | 新规则 | 相对历史 |
|---|---|---|---|
| `UPSTREAM_AUTHORIZATION=Basic SYNTH…` 等 6 例（第 1 条） | v2、v3、H 遮凭据；v0、v1 外露 | 遮凭据，`Basic` 可见 | 无少遮 |
| `Authorization: Basic\nCookie: sid=SYNTH…`、`Authorization: Basic\nX-Request-Id: 42` | v2、v3、H 遮下一行头名 | 同位 | 无少遮 |
| `Authorization: Token\nSYNTH…`、`Authorization: Digest\n  username="a", response="SYNTH…"` | 四版与 H 都外露下一行 | 形态 X 遮下一行凭据 | 多遮（补漏），MM-24 |
| `Authorization: Bearer {{token}}`、`<YOUR_API_TOKEN>`、`$GITHUB_TOKEN`、`${TOKEN}`、`${{ secrets.TOKEN }}`、`$(cat token.txt)`、`Basic $CREDS`、`Bearer ***` | 四版与 H 全部原样 | 占位作为凭据硬遮，方案词由 `rel.auth-scheme` 放行 | 多遮，MM-23 |
| `Authorization: Bearer "abc SYNTH…`（引号未闭合） | 四版与 H 都外露 | 遮到物理行尾（L06） | 多遮（补漏），归 MM-17 |

**DB-17 补充读法**（独立的补充规则，`pendingDifference` 非空，产出硬区间，【总控裁定】R2；子项获批时删除对应规则，第 8.2 节；判据以第 4.1 节 DB-17 表为准，下表是本节两条规则的摘要）：

| 规则 id | 子项 | 文法判据（摘要；JSON 合法性性质测试的排除名单由判据独立生成，第 9.6 节） | 产出（被截掉的部分） | 历史实测 |
|---|---|---|---|---|
| `hdr.url-userinfo.retain-overrun` | DB-17c | 候选的 `://` 位于字面量 R 内，且不受截断的授权段读法越过 R 的闭引号：配平组越过 R 的闭引号后闭合，或组到行尾仍未配平而走“退回遮到行尾”读法 | 不受截断时 HEAD 读法给出的口令区间 | `["https://u:${X:-y", "b"]` H 遮到行尾；`["https://u:${X", "y}@h"]` H 遮 `${X", "y}`；v0–v3 不遮 |
| `hdr.authorization.retain-overrun` | DB-17d | 头名位于 R 内，凭据串中紧跟 `$` 的 `{` 组越过 R 的闭引号后闭合 | 不受截断时的凭据串 | `["Authorization: Bearer ${X", "b}"]` H 遮 `${X", "b}`；v0–v3 不遮 |

`hdr.cookie` 的未闭合引号与 `hdr.authorization` 的 L06 读法在 HEAD 上不越过字面量终点（实测 `["Cookie: a=\"x", "b"]` 原样），截断不造成少遮，不需要补充读法。DB-17a、DB-17b 属于关键字层（第 3.5.3 节），DB-17e 属于来源层（第 3.6 节）。
