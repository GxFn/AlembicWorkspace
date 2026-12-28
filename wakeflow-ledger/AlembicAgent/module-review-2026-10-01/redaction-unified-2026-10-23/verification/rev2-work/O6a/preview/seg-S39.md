### 3.9 历史规则归宿表

本表只记规则的去向。规则的版本归属、逐版本输出与旧提交号只在台账（`<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-history-notes-2026-10-23.md` 与 U1）中保存，仓内代码与测试不出现版本维度（【总控裁定】R1）。

| 历史或现行规则 | 新规则 | 归宿 | 理由 |
|---|---|---|---|
| K0 关键词表 | `keys.suffixes`、`keys.metadataSubstrings` | 保留并扩展 | 加 T2 的 passwd、passphrase；pwd 限连接串语境；credential 待定 |
| K1 v0/v1 后缀判定（无左边界） | `keys` 后缀判定 | 合并 | 字符串后缀语义保留 |
| K1 v3 `TEXT_KEY` 与 `classifyKey` | 键提取与复合判定 | 合并 | 以命中去重代替前瞻正则 |
| v2 `SECRET_KEY`（JSON 键后缀）；v2/v3 `JSON_FIELD` 对键做 `JSON.parse` | 同一分类器加键字面量解码（局部候选） | 合并 | 文本键与 JSON 键同一把尺；键字面量取“相邻两个未转义 `"` 之间”的局部候选，与 `JSON_FIELD` 的局部正则等价，引号错位与截断片段中的 `{"password": …}` 保持覆盖 |
| S 分隔符 `\s*[:=]\s*`（v0–v2） | 键后任意空白（ECMAScript `\s`，跨行时跳过连续编号的行号栏）+ `SEPARATORS` + `kv.dangling` | 保留并扩展 | 键与分隔符间跨行保留；分隔符后跨行由悬空键保留；Unicode 空白与历史 `\s` 同口径；加 D10 三种与引号键 `=>` |
| S v1–v3 键后的 `["']?`（不要求开引号） | 键后的不配对闭引号记号 | 保留 | 引号错位与截断形态（`xpassword": "…"`、`password' = '…'`）保持覆盖 |
| S v3 排除 `==`、`=>`、`::` | 删除 | 删除 | L-06 回退的根源；可读性改由 ZE-1 恢复 |
| v2/H 把 `:=` 的 `=`、引号键 `=>` 的 `>` 当值遮 | `kv.sep.retain`（`pendingDifference: ['DB-04', 'DB-05']`，硬区间） | 未批准时保留 | 获批的子项删除对应分支 |
| 值字符类 v0/v1、v2 | 裸值 E（按单元前进） | 合并 | E ⊇ 两者之并，无例外；奇数反斜杠加任一字符为一个单元 |
| R1 `sk-` | `fmt.openai-key` | 保留（遮蔽不加左边界；不进闸门） | DB-03；闸门扩展另列待确认 |
| R2 `AIza` | `fmt.google-api-key` | 保留 | 零差异 |
| R3 Bearer（`Bearer\s+`，大小写不敏感，可跨行） | `fmt.bearer` | 保留（v2 形态） | 误伤保留 |
| R4 `authorization\s*[:=]\s*Basic\s+`（关键字前无左边界） | `hdr.authorization`（头名不设左边界；`=` 形态；跨行形态 X、Y） | 合并 | 任何以 `authorization` 结尾的键都适用；跨行限定为方案词与头名同行（R3、R4 形态）或下一行首记号是凭据且其后不是冒号 |
| R5 KV0/KV1 | `kv.assignment` | 合并 | — |
| R6 v1 JSON 精确键 | `kv.assignment`（引号键） | 合并后删除 | 被 R7 包含 |
| R7 JSON 字段 | `kv.assignment` + `wrapped` | 合并 | 数字与布尔写带引号的标记 |
| R8 载体解码 `JSON_LITERALS` | `text/views` | 改为引擎能力 | 起点限制（修 Q1 平方级）；深度 8；修 RED-P4a3；逐字面量的合法性由字面量边界截断保持 |
| R9 未闭合引号值 | 引号值未闭合分支 | 保留 | 遮到文末，受字面量边界截断；越界部分未批准时由 `kv.retain-literal-overrun`（DB-17a、DB-17b）维持 |
| R10 引号值 | 引号值 | 保留、修正 | 撇号两读并集修 kv39；并集修 V5-1；定界补并修幂等 |
| R11 裸值 | 裸值 E；运算符前导值 | 修正 | E2、E3、E3′、E5 删除（D9）；E1 改为不产候选；E4 改为 `rel.auth-scheme` |
| R11 “反斜杠串+引号 → 跳过” | 转义引号值读法（含层级终止） | 修正 | 修 `\'` 泄漏；层级终止与 v2/v3/H 相同 |
| R12 敏感容器 | 容器分支 | 保留、修正 | 撇号、反引号（同行配对）多读并集；裸键也适用；续串按 E 取 |
| R13 PEM | `pem.*` 状态机 ∪ `pem.block-cover` | 状态机补强；块覆盖用自身文法定义 | v3 R13 只作 `pem.block-cover` 的来源备注（第 3.4.4 节）；修 L-15、L-09 等 9 种写法 |
| R14 URL userinfo | `hdr.url-userinfo` | 由 T1 版本取代 | 花括号配平；并集修 L-14 |
| T1 14 条（`e6ce049`） | `fmt.*`、`hdr.*` | 移植 | 修 L01、L03–L08、P1；删除纯引用占位跳过与“无字母数字”否决（D9 开放类）、`trigger-kept`、`floor-covered`、“历史缺口优先”标记 |
| T1 `ListCover`（Cookie、auth-param 整段） | 保留 | 保留 | M02 取舍不变 |
| T1 `BARE_SCHEME_WORD` | `AUTH_SCHEME_WORDS`（识别表，并上 DA-01 封闭表） | 改为形态识别 | 只用于识别“只有方案词”与跨行形态，不决定放行 |
| T1 `authSchemeEnd`（只跳空格与制表符） | 水平空白（ECMAScript `\s` 减行终止） | 修正 | 与全设计统一口径 |
| T1 HEAD url-userinfo 越过字面量终点的配平组与行尾回退；`hdr.authorization` `${…}` 越界 | `hdr.url-userinfo.retain-overrun`（DB-17c）、`hdr.authorization.retain-overrun`（DB-17d） | 未批准时保留 | 获批的子项删除对应规则 |
| PEM 6 子句（暂停补丁） | `pem` | 采纳并返工 | 线性；逻辑行分隔；D8 字节；再入 |
| T2（RED-P4d，未开工） | `kv.*`、`keys` | 新增 | 第 3.5 节 |
| T3 5 条（`bf72957`） | `src.*` | 移植并补修 | 第 3.6 节 |
| T3 来源层读法越过字面量终点（Ht、Hs） | `src.retain-literal-overrun`（DB-17e） | 未批准时保留 | 获批时删除 |
| T3 编排（种子、两遍底线、快路径、`provenanceRerun`、重放共享） | — | 删除 | 单趟并集直接满足来源单调 |
| RED-P4e3 `isMaskedRemainder` | — | 删除 | 只为多轮不动点存在 |
| 来源分类表 | `redactionEngine/sourceClass.ts` | 移动（切换提交），语义不变 | 第 2.2 节 |
| `witnessGate.ts` 的 `RULE_TABLE`（`b4ace47`、`26a3a2b`） | `rules/gate.ts`（`gate` 子集，`gateParams`） | 合并（QD-20），参数逐字不变 | 消除第二份实现；闸门参数默认与现行完全相同（【总控裁定】R8），含 `26a3a2b` 的单行 PEM 列分割形态；扩展单列待确认 |
| processEvents、PCV 的 `isSecretLikeKey` | `isSensitiveKeyName(key, 'metadata')` | 合并，行为不变 | 词典单源；仓内只留数据表，新旧比对是一次性 tmp 脚本 |
| ZE-1（D9） | `rel.ze1` | 新增 | — |
| D8 代理字节 | `rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`；PEM 跳过声明字节 | 新增 | 生产者声明、逐字匹配、可扣任意区间 |
| `[redacted-unaligned]` | 骨架失败即关 | 保留 | 已落盘内容也会带它 |
| v2/H 悬空键下一行首记号（YAML 块指示符、嵌套子键名、序列项 `-`） | `kv.dangling.retain`（`pendingDifference: ['DB-06a', 'DB-06b', 'DB-06c']`，硬区间） | 未批准时保留 | 行号栏的历史位改由悬空读法的软区间维持，可见性随 DB-01（DB-07） |
| 多版本机制（冻结副本、追踪重放、hiddenSpans 对齐、版本位、不动点多轮、级联触发前缀、重放共享、来源合并路径） | — | 删除 | 第 10 节；test 侧四个冻结副本、追踪重放夹具与 `legacyRegressionOracle` 在 RU-01 推导完成、RU-02 当前门面历史门禁就位后即删除（【总控裁定】R9） |
