## 8. 有意差异逐条清单（交用户确认）

### 8.1 口径

- **历史位**：v0 `246055e`、v1 `1b394ce`、v2 `d113986`、v3 `b60a61e`；H、Ht、Hs 分别是 HEAD 门面在未知来源、terminal、secret-bearing 下的输出。提交号只出现在台账文件里，仓内期望不带版本（R1）。
  - 下表“历史位”一列按 2026-10-26 实测，逐项写出七种运行中哪些遮住了“少遮的位置”。实测脚本存台账（附录 C）。
  - 标“未逐上下文复测”的条目只写了已知的位，Ht、Hs 以 RU-10 的差异报告为准，报告按三个上下文分别列出。
  - Hs 一栏多数来自来源层“每个值都遮”。新引擎中这些位置由来源层硬区间保持，非 D8 放行扣不掉，所以对 secret-bearing 上下文，放行类差异基本不会发生，以差异报告为准。
- **期望口径**（R1）：历史位只用于本节说明，以及仓外联表工具对差异报告的版本归纳。仓内期望没有版本位。推导时先算单趟并集 U，HEAD 在 U 内的位置一律进期望。HEAD 在 U 外的位置分两类：
  - 级联位置默认并入期望；
  - 失败即关位置（整篇骨架、行级 unaligned 与 untrusted 遮蔽）只有在 QD-05 采纳且属于已知形态时，才在推导时排除，否则也留在期望里（第 9.2 节）。
- **少遮**：期望中有、新版本不遮的非结构位置。每一条必须同时满足四件事：
  1. 由 INV-04 的某个通道产生：放行谓词、规则参数，或“引擎本来就不产出”；
  2. 在仓最小批准清单里有条目，`decisionRef` 指向 `decisions.md` 中带用户原话的记录，并有样本级 visible 区间；
  3. 有必须仍遮的同形对抗例（`mustStillMask`）；
  4. 释放的位置不超出 visible 区间。门禁按样本位置判定，放行一旦变宽、释放了清单外的位置就是违例。这取代了上一版的差异闭包锁（R1，附录 A）。
- **没有批准的条目，默认维持遮蔽**（【总控裁定】R2）：
  - 放行谓词不进表；
  - 规则参数保持历史值；
  - “引擎本来就不产出”的条目由一条补充规则维持遮蔽，规则表里用 `pendingDifference` 写明对应的差异子项编号。补充规则一律产出硬区间，任何非 D8 放行都扣不掉；否则 DB-04、DB-05 补出的单个运算符会被 `rel.ze1` 放掉，“默认维持遮蔽”就形同虚设（第一轮核查实测）。某个子项获批时删除对应的产出分支，全部子项获批才删除整条规则。
- **分列位置的确认**（R6）：多轮级联中的语法字符（DA-02）与 HEAD 失败即关产物（DA-04）没法用规则“恢复”，它们不属于 INV-04 的任何通道，也不适用“默认维持”。这些位置留在期望里；新引擎不级联、不复现失败即关，所以在获批之前表现为门禁违例，切换停在 Gate-1，由用户逐样本确认（QD-29）。差异报告若在 DB-10、DA-03、DB-13 上出现违例，这三类同样写不成补充规则，按同一方式处理。
- **分档**：
  - DF：已有用户决定，且在决定原文的字面范围内。超出原文的部分单独标【总控裁定】，例如 DF-04 的“可扣硬区间”；
  - DA：能从文法上证明被放行的不是秘密，建议批准；
  - DB：需要用户权衡；
  - DC：同形歧义，建议不批准，误伤靠路由解决。
- 精确清单在 RU-10 由差异报告生成。报告跑两遍：全表引擎一遍，去掉 `pendingDifference` 规则的变体一遍；后者列出“若批准将释放的位置”（第 9.4 节）。差异报告中出现不在下表的类别时，默认不批准，或者修规则恢复遮蔽，或者另行提交用户。第 8.3 节的按版本归纳是基于下表的预期，以差异报告为准。

### 8.2 少遮清单

**DF：已有用户决定**

| ID | 机制 | 形态（合成） | 历史位 | 少遮的位置 | 必须仍遮 | 权威 |
|---|---|---|---|---|---|---|
| DF-01 | 放行 `rel.ze1` | `if (token === null)`、`if (token == "x")` 中的 `==`、`===`；`PASSWORD=="v"` 中的 `=` | v2、H、Ht、Hs | 只由 `=<>!\|&` 组成、≤3 字符、两侧未遮、不含任何硬区间位置的段 | `DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTH"` 中的 `SYNTH`、`token=>SYNTH`、`password=\|SYNTH`、`JWT_SECRET=!SYNTH`、`password=<SYNTH>`；`password := "SYNTH"` 中的 `=`（DB-04 未获批时由硬补充分支产出，不释放） | D9 |
| DF-02 | 放行 `rel.evidence-annotation`（可扣硬区间）；PEM 识别期不把登记行当停止行、不让块覆盖延伸进来（(e2)，QD-30） | `[evidence] E-1=lib/secret_key.rb:10-14; E-2=a.ts` 中的 `[evidence] `、`E-n=`、`:10-14`、`; ` | v3、H、Ht、Hs | 登记过的标注行（文本末行，前面是 `\n\n` 或位于文首）上声明的固定字节与数字 | 未登记的同形末行仍遮；路径字节按内容判定（含其中 ≥16 的 base64 段）；登记过的标注出现在文本中部时不放行 | D8 |
| DF-03 | 放行 `rel.code-search-gutter`（可扣硬区间）；PEM 识别期跳过声明的行号栏（(e2)） | code.search 台账内容的 `12: ` 行首，含 PEM 正文行上的 | v2、v3、H、Ht、Hs（例：`13: MII…` 中的 `13` 由 v3、H、Ht、Hs 遮） | 声明为 code.search 时，原文文首与每个裸 `\n` 之后的 `\d{1,7}: ` | 未声明时的同形行首；裸 `\r` 之后、JSON 转义换行之后（子视图）的同形行首；`12345678: SYNTH` | D8（`NN: `） |
| DF-04 | 放行 `rel.source-ref`，字段级；“可扣硬区间”是【总控裁定】【待确认 QD-25】 | PCV summary 中 sourceRefs 类字段的字符串叶子，整体等于已解析的引用，如 `lib/secret_key.rb:10-14` 中的 `10-14` | 路径含敏感词时为 v3、H、Ht、Hs；Hs 下任意路径 | 纯数字后缀与 `-` | 同一字面出现在自由文本中照常遮；未声明或未解析（`status !== 'active'`）的引用；叶子比声明多一个字符，如 `lib/a.rb:10-14x` | D8（sourceRefs 字段级、已对项目文件索引解析）；声明落点在 `normalizeSourceRefsForEvidence` 的成功分支（第 3.8.3 节） |

**DA：建议批准**

| ID | 机制 | 形态 | 历史位 | 少遮的位置 | 论证 | 必须仍遮 |
|---|---|---|---|---|---|---|
| DA-01 | `rel.auth-scheme` 的词表从默认 `{Basic, Bearer}` 扩到完整封闭表 | `Authorization: Token SYNTH`、`Proxy-Authorization: Digest username=…`、`Authorization: Negotiate SYNTH` 中的方案词 | `Token`、`Digest`、`NTLM`、`HOBA`、`Mutual`、`vapid`、`DPoP`：v2、v3、H、Ht、Hs。`Negotiate`、`PrivateToken`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256`：v0–v3、H、Ht、Hs。冒号与等号两种形态相同 | 方案词，以及方案词之后直到凭据起点的空白 | 方案名是协议常量。放行条件是 `authCredentialAt` 返回非空，这时凭据必被硬遮或本身是标记核（INV-14）。Ht 等号形态与 Hs 下的方案词由来源层硬区间遮住，放行扣不掉。默认词表 `{Basic, Bearer}` 只在 Hs 冒号形态与 Ht、Hs 等号形态被历史遮过，这些位置同样由来源层硬区间保持，不需要本条（第 3.8.2 节）。HEAD 另把 `Bot`、`OAuth`、`JWT`、`ApiKey`、`Key` 当方案词遮，它们不在封闭表内，不放行 | `Authorization: SYNTHtoken`；`Authorization: Bearer`（行尾）；`Authorization: Token`；方案词后面的凭据 |
| DA-03 | 引擎不产出 | 四层以上嵌套载体：v0、v1 把 ≥8 个反斜杠当值遮掉，JSON 失效，秘密外露 | v0、v1 | 定界反斜杠 | 新版本在解码视图里遮秘密，载体保持合法；推导豁免可能已覆盖，以差异报告为准。写不成补充规则，若出现违例按分列位置确认处理 | 解码视图中的秘密 |
| DA-05（原 DF-05，R6） | 结构换行规范化重出 | JSON 载体里被遮值内部的转义换行，例如 `{"stdout":"password='abc\ndef' rest"}` 中的 `\n`、嵌套载体中的 `\\n`、PEM 值中的 `\n`；`\u000a`、`\u000d` 也改写为层级 `\n`、`\r` | 单引号值形态：v0–v3。嵌套载体：v2、v3。PEM 值：v3。H、Ht、Hs 按原写法放回，不遮 | 转义换行序列，只暴露换行个数 | 换行个数不是秘密内容；规范化重出让载体逐层保持合法、渲染幂等（第 4.4 节）。D3 原文只说“阶段 4 放回”，“规范化重出（含 `\u000a` 改写）”是 RED-P4f 遗留第 2 条的【总控裁定】，超出了 D3 的字面范围，所以从 DF 移到 DA | 被遮值内除换行之外的全部内容 |

**分列位置的确认**（R6；不属于 INV-04 通道，不适用“默认维持”；QD-29）

| ID | 内容 | 形态 | 历史位 | 获批前 | 获批后释放的范围 |
|---|---|---|---|---|---|
| DA-02 | 多轮级联中的语法字符 | RED-P4e2 记录的 4 行：`case` 被吞、`}`、`{` 被遮。第一轮核查实测，AlembicAgent 的 286 个 src 文件在 secret-bearing 下有 96 个级联字符：语法字符 14 个、空白 10 个、其他 72 个（例如 `" view.nameTokens.some((token) ="`、`prompt.includes(`、`\|\|`、`&&`） | H、Ht、Hs | 级联位置全部在期望里；新引擎不级联，遮不到即违例，切换停在 Gate-1，逐样本列出 | 只释放封闭语法集合 `{ } ( ) [ ] ; , :` 与保留字 `case` 中的位置（经批准清单的 visible 区间）。空白与其他字符的级联位置不在本条，逐样本另行确认；差异报告按语法字符、空白、其他三类分别计数 |
| DA-04 | HEAD 失败即关产物 | 单引号代码含字面 `\n` 时 HEAD 整篇写 `[redacted-unaligned]`（U5 FP-08、8c 记录）；HEAD 行级 unaligned、untrusted 遮蔽 | H、Ht、Hs | QD-05 采纳且属已知形态的，推导时已排除，不进期望；其余留在期望里，遮不到即违例，停在 Gate-1 | 逐样本释放。同一样本中 v0–v3 位的全部位置与 G 秘密区间仍然强制 |

上一版 DA-02 举的 8c 例子 `Cookie: sid=api_key=token=…`，第一轮核查推导模拟显示它的级联集合为空（后续关键字前缀已落在单趟并集内），本版删去这个例子。

**DB：用户权衡**

| ID | 机制 | 形态 | 历史位 | 少遮的位置 | 本设计倾向 | 必须仍遮 |
|---|---|---|---|---|---|---|
| DB-01 | 放行 `rel.line-gutter` | `10: const password =\n11: getPassword();` 中的 `11: `；`10\| password:\n11\| x` 中的 `11\| ` | v2、v3、H、Ht、Hs | 连续编号行号栏的行首水平空白、行号、定界符；`: `、`\| ` 形态再加定界符之后的那一个空格（不含这个空格时示例不幂等，第 3.8.2 节）。`grep -n` 形态只放行 `:N:`，路径不放行 | 倾向批准。D8 只覆盖 code.search 的 `NN: `，本条是对 D8 的扩展；只扣软区间 | 单行 `12: SYNTH`；`3: x\n9: SYNTH`；`12345678: SYNTH`；terminal 下 env 行的行号栏仍按来源层遮 |
| DB-02 | 放行 `rel.url-query-tail` | `https://h/cb?access_token=SYNTH&state=1` 中的 `&state=1` | v0–v3、H、Ht、Hs | 敏感键参数的值之后，从第一个“`&` 紧接 `name=`”起的后续参数。其后若还有敏感键参数，只放行它的 `&name=`，值不放行（规则只看原文，第 3.8.2 节） | 中性 | `https://h/?password=ab&cd`；`https://h/cb?password=abSYNTH&cdSYNTH`；`password=abc&def`；`https://h/cb?code=1&client_secret=SYNTH` 中的 `SYNTH` |
| DB-03 | `fmt.openai-key` 的遮蔽左边界（规则参数） | `task-scheduler-module` → `ta[redacted-api-key]` | v0–v3、H、Ht、Hs | `sk-` 前紧贴单词字符时的整段 | 倾向批准（gitleaks 口径）。闸门参数不受影响，保持现行（R8）。未获批时该形态还受 PF-1 影响（QD-13） | `key=sk-SYNTH…`、`"sk-SYNTH…"`、` sk-SYNTH…` |
| DB-04 | 引擎不产出 | `password := "S"`、`token := nextToken()` 中的 `=` | v2、H、Ht、Hs | `:=` 被识别为分隔符后，其中的 `=` 不再作为值 | 倾向批准：历史只遮语法字符，秘密反而外露。未获批时由 `kv.sep.retain` 的 DB-04 分支产出硬区间，输出 `password :[redacted] "[redacted]"`，与历史同位，`rel.ze1` 扣不掉（R2） | `password :=S` 中的 `S`；`password:=` 后接下一行的值 |
| DB-05 | 引擎不产出 | `'password' => 'S'` 中的 `>` | v2、H、Ht、Hs | 引号键 `=>` 被识别为分隔符后，其中的 `>` | 倾向批准（引号键 `=>` 已由 L12b 启用）。未获批时由 DB-05 分支硬遮：`'password' =[redacted] '[redacted]'` | `password=>SYNTH`（裸键，值 `>SYNTH` 仍遮） |
| DB-06a | 引擎不产出 | `password: \|\n  SYNTH` 中的块指示符（含 `\|-`、`>2`、`\|2-`） | v2、H、Ht、Hs | 块指示符 | 倾向批准：历史遮指示符、露块内容；新版本遮块内容。未获批时由 `kv.dangling.retain` 硬遮指示符 | 块内容 |
| DB-06b | 引擎不产出 | `password:\n  prod: SYNTH` 中的 `prod:` | v2、v3、H、Ht、Hs | 嵌套子键名（只第一行） | 倾向批准：新版本遮子值 | 子值 |
| DB-06c | 引擎不产出 | `password:\n  - x` 中的 `-` | v2、v3、H、Ht、Hs | 序列项指示符（只第一行） | 倾向批准：新版本遮序列项 | 序列项 |
| DB-07 | 放行 `rel.line-gutter`（悬空键的下一行） | `5: token:\n6: v`：历史遮 `6:`、露 `v`；新版本遮 `v` | v2、v3、H、Ht、Hs | 下一行的行号栏 | 随 DB-01 一起决定，同属通道 (a)，不写补充规则。未批准时 `6:` 与 `v` 都遮 | `v` |
| DB-08 | 引擎不产出（块覆盖的 DB-08 分支） | `// -----END RSA PRIVATE KEY-----` 中的 `// ` | v3、H、Ht、Hs | END 标记所在行、标记之前、不是正文行的部分 | 中性。未获批时由 `pem.block-cover` 的 DB-08 分支维持遮蔽 | END 行前缀里 ≥16 的段按正文行遮；正文行上的全部 base64 段，含行号、路径前缀里的段（声明的 code.search 行号栏除外） |
| DB-09 | 放行 `rel.file-line-ref` | `lib/secret_key.rb:10-14`、`lib/secret_key.rb:10: def x`（`grep -n`、未解析的 sourceRefs） | v3、H、Ht、Hs | 文件引用的数字后缀 | 需要用户明确推翻 D8 的“已对项目文件索引解析”前提，默认不批准；批准后也只扣软区间 | `secret_key: 1234-5678`、`secret_key=1234`、`SECRET_KEY.txt:abc`、`secret_key.rb:SYNTH`；`deploy/.env` 上下文中的 `lib/x.rb:83920174` |
| DB-10 | 不重编码 | `{"msg":"a\/b … password=S"}` 中的 `\` | v2、v3（Hs 整值遮） | 未被遮的转义序列写法字节 | 倾向批准：与 H、Ht 一致。写不成补充规则，若出现违例按分列位置确认处理 | 被遮值内的转义 |
| DB-11 | 撇号单读 | `"password": ["a", /* it's */ "b"],\n"normal": 1` 的尾部 | v3、H、Ht、Hs | 容器之后到文末 | 不建议：默认多读并集，与历史一致 | — |
| DB-13 | 偶数反斜杠串 | 引号前偶数长度的反斜杠串 | v0、v1（未逐上下文复测） | 反斜杠 | 不建议：反斜杠可能是值内容 | — |
| DB-14 | 终端 env 子串 | `AUTHOR=`、`MONKEY=`、`TOKEN_LIMIT=` 的值 | Ht（未逐上下文复测） | 值 | 不建议：终端多遮已被接受（M08） | — |
| DB-15 | T1 占位与散文 | `ghp_xxxx...`、`SameSite=Lax`、`ws://server:port...`、`sig=REPLACE…` | H（未逐上下文复测） | 值 | 不建议：零熵占位也可能就是值本身 | — |
| DB-16 | 名称优先 | `PasswordField.tsx`、`.env.example` 每个值都遮 | Hs | 值 | 不建议：分类表语义另议（M10） | — |
| DB-17a | JSON 字面量截断：kv 单引号值越过字面量终点 R | `{"a":"password='abc","b":"x"}` 中的 `","b":"x"}` | v2、v3、H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | `{"a":"password='abc","token":"x"}` 中的 `x`（由 `token` 自己的候选遮）；非 JSON 文本中未闭合的引号仍遮到文末 |
| DB-17b | JSON 字面量截断：kv 值起点恰在 R 的闭引号上 | `{"a":"password=","b":"x"}` 中的 `,` | v2、v3、H、Ht、Hs | 从 R 闭引号起算的引号值读法 | 倾向批准。判据要求 R 在本视图以裸 `"` 定界、键不是转义引号键，所以 `{"stdout":"{\"password\": ","b":"x"}`（v0–H 都原样）不受影响 | 同上 |
| DB-17c | JSON 字面量截断：`hdr.url-userinfo` 越界 | `["http://h:${X", "next", "items"]` 的行尾回退；花括号组在 R 之外才配平 | H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | R 内口令段 |
| DB-17d | JSON 字面量截断：`hdr.authorization` 的 `${…}` 越界 | `{"a":"Authorization: Bearer ${X","b":"x"}` | H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | R 内凭据 |
| DB-17e | JSON 字面量截断：来源层读法越界 | `{"stdout":"export MONKEY='abc","exit":0}`（terminal，关键字层不认 `MONKEY`） | Ht、Hs（H 原样） | 越过 R 终点的部分 | 倾向批准 | R 内的值 |
| DB-18a | 缩小 `pem.block-cover`：18a 分支 | 正文类行、正文态中的载体行与空白行、BEGIN 行标记尾上块覆盖独有的位置：正文行间的缩进；`//`、diff `+`、`cat -n` 行号与制表符等行前缀；`==` 等载体标点。`#`、`*`、` * ` 前缀不在块覆盖字符类里，历史本来就不遮，不属本条 | v3、H、Ht、Hs | 块覆盖独有的位置 | 倾向批准（载体标点不含密钥材料）。未获批时正文行间的缩进照旧被吞，见第 8.5 节 | 正文行上的全部 base64 段，含行号与路径前缀里的段 |
| DB-18b | 缩小 `pem.block-cover`：18b 分支 | RFC 1421、PGP 头行：`Proc-Type`、`DEK-Info`、`Version`、`Comment` | v3、H、Ht、Hs | 头行上块覆盖独有的位置 | 不建议：`DEK-Info` 含 IV，`Comment` 可能含身份信息 | 头行上 ≥16 的段（按正文行） |
| DB-18c | 缩小 `pem.block-cover`：18c 分支 | 停止行，以及停止之后、没有被续扫判为正文的行（即 DC-08：注释里 BEGIN 之后被吞的代码） | v3、H（未逐上下文复测） | 块覆盖独有的位置 | 不建议（即 DC-08，PAIR-6） | 停止行上的 base64 段；截断在行中的私钥正文 |
| DB-19 | PEM 检查区内放回被吞的换行类分隔记号 | BEGIN 锚定块检查区内、块覆盖区间之外的非 JSON 字面转义换行与 XML 字符引用（如 `&#13;`），被关键字层或格式层的段吞掉时 | v2、v3、H（推演，以差异报告为准） | 分隔记号字节，只暴露换行个数 | 倾向批准：第二遍的逻辑行与第一遍一一对应，幂等残余类 IZ-1 的换行类部分随之消失。未批准时维持遮蔽，IZ-1 保留，只会让第二遍多遮 | 分隔记号两侧的秘密内容 |

**DB-17 的共同说明**（第 4.1 节）：

- R 是锚点所在的最内层 JSON 字符串字面量，在视图链上逐层找，包括行内 JSON 片段（`data: {…}`、`resp={…}`），并排除候选自身的引号键，所以键的值读法和悬空读法不受截断。
- 不是候选自身键的键字面量也算 R，例如 `{"password='x": 1}`。这是对 R4 原文“键自身的定界字面量不算 R”的细化，属【总控裁定】，由此产生的少遮归入 DB-17a。
- 未获批时，补充读法恢复被截掉的部分，产出硬区间。补充读法按子项挂在四条归属规则上：`kv.retain-literal-overrun`（a、b）、`hdr.url-userinfo.retain-overrun`（c）、`hdr.authorization.retain-overrun`（d）、`src.retain-literal-overrun`（e）。
- 补充读法只要判据成立就一律产出。所以在 HEAD 实际不越界的嵌套同形上，未获批时会比历史多遮；这些位置都在 JSON 合法性性质的排除名单里，子项获批后消失。

DB-12 撤回：processEvents 与 PCV 的键规则改为“单一词典、元数据子串模式”，行为与现行逐例相同，由 `metadata-keys.json` 数据表断言（第 3.5.8 节，QD-22），不再有少遮。

**DC：建议不批准，维持遮蔽，靠路由解决**（QD-28）

| ID | 形态 | 历史位 | 同形泄漏 | 依据 |
|---|---|---|---|---|
| DC-01 | 类型注解 `password: string;`、`token: Token`、`def f(token: Optional[str])`；类型标注赋值中容器读法遮住的类型字面量 `{ a: string; b: number }` | v0（≥8 字符）、v1、v2、H | `password: Data`、`password: Welcome[1]`（PAIR-2） | D9 拒绝 TK-1 |
| DC-02 | 代码引用 `apiKey: this.apiKey`、`self.token = token`、`token = None` | 各版本 | `PASSWORD=this.is.SYNTH`（PAIR-3） | D9 |
| DC-03 | case 与三元 `case password: x`、`a ? token : b` | v0–v2、H | 同上 | D9 |
| DC-04 | 散文 `Reset your password: click here`、`Unexpected token: '}'`、`Bearer token` | v2、v3、H | 短的真实 Bearer 凭据 | — |
| DC-05 | 宽字符类吞末尾标点：`password: boolean;` 中的 `;`、`Optional[str])` 中的 `)` | v0、v1 | 以 `;`、`)`、`]` 结尾的口令 | SEC-02 |
| DC-06 | 分页游标与结构化键 `"nextPageToken": "x"` | v2、v3、H | 可作能力凭证的 token | — |
| DC-07 | URL 占位 `postgres://u:$DB_PASS@db` | v3、H | `postgres://u:$SYNTH@db`（PAIR-4） | 已批准遮 |
| DC-08 | PEM 吞码：注释里 BEGIN 之后的代码 | v3、H | 截断在行中的私钥正文（PAIR-6） | 已批准遮；由 `pem.block-cover` 的 DB-18c 分支保持 |
| DC-09 | 未闭合引号遮到文末 `say token: "hello…` | v2、v3、H | 截断的引号值 | 失败即关；JSON 字面量内的情形由截断处理（DB-17） |
| DC-10 | 运算符开头的值 `MasterUserPassword: !Ref X` | v0–v2、H | `JWT_SECRET=!SYNTH`（PAIR-1） | 已批准遮 |

DC 条目对模型的影响已由方案 C 的回读解决，对宿主严格链的影响由见证 profile 解决。用户若批准某个 DC 条目，就等于推翻 D9 的对应部分，需要另作明确决定；即使批准，PAIR 集里泄漏的一侧也必须继续遮住（第 9.5 节）。

### 8.3 按版本归纳少遮（预期，以差异报告为准）

**假设**：DA-01、DA-03、DA-05 获批；DB 批准 DB-01（连同 DB-07）、DB-03、DB-04、DB-05、DB-06a、DB-06b、DB-06c、DB-10、DB-17a 至 DB-17e、DB-18a、DB-19；DB-02 单独注明“若获批”。

**前提**：
- 以下修补都已落地：第 3.4.3、3.5.1、3.5.2 节的修补（键与分隔符间跨行、头名任意前缀与 R4 归并、键字面量按局部候选解码、键后不配对的闭引号、Unicode 空白），以及 `pem.block-cover`；
- RU-10 的差异报告没有发现下表之外的类别。

第一轮核查实测，`password' = 'SYNTH…'`、`xpassword": "SYNTH…"` 这类键后不配对闭引号的形态是 v1 位上的反例，上一版“v1 同 v0”不成立。本版由第 3.5.1 节第 4 条恢复覆盖，“v1 同 v0”只在上述前提下成立。

| 相对 | 少遮的位置 |
|---|---|
| v0 | DB-03（`sk-` 左边界）、DA-03、DA-05（单引号值形态里的转义换行）；DA-01 中 `Negotiate` 等 ≥8 字符的方案词；DB-02 若获批。v0 遮过的其余位置预期全部保留，包括宽字符类吞掉的末尾标点 |
| v1 | 同 v0（在上述前提下） |
| v2 | DF-01、DF-03、DA-01、DA-05、DB-01、DB-03、DB-04、DB-05、DB-06a、DB-06b、DB-06c、DB-07、DB-10、DB-17a、DB-17b、DB-19；DB-02 若获批 |
| v3 | DF-02、DF-03、DF-04、DA-01、DA-05、DB-01、DB-03、DB-06b、DB-06c、DB-07、DB-10、DB-17a、DB-17b、DB-18a、DB-19；DB-02 若获批 |
| H | v3 一行中除 DA-05、DB-10 以外的各项，加 DF-01、DB-04、DB-05、DB-06a、DB-17c、DB-17d；DB-02 若获批；经 QD-29 确认的 DA-02、DA-04 位置 |
| Ht | 同 H，加 DB-17e |
| Hs | 同 Ht。其中放行类条目（DF-01、DA-01、DB-01、DB-07 等）在 secret-bearing 下多被来源层硬区间覆盖，实际不释放；以差异报告为准 |

### 8.4 多遮清单（四版都没遮，或相对 HEAD 新增）

“是否需确认”为“否”的条目是如实披露，不需要单独批准；用户若有异议，按 QD-27 的方式提出。

| ID | 内容 | 代表例 | 误伤代价（RU-10 在三仓语料上实测，写入差异报告） | 是否需确认 |
|---|---|---|---|---|
| MM-01 | v3 回退由并集堵上：L-01、L-02、L-06、L-13、L-14、L-15、V5-1 | `JWT_SECRET=!SYNTH`、`password=Pa(ss)word1SYNTH`；`while not password:\n    password = prompt()` 第二行的 `prompt()` | HEAD 已承担 | 否 |
| MM-02 | 复合键对所有值形态生效（删除 v3 E5） | `SECRET_KEY = this.is.SYNTH`、`self.secret_key = SYNTH;` | `const secretKey = process.env.SECRET_KEY;` 被遮 | 是（QD-17） |
| MM-03 | D10 分隔符 | `token := nextToken()` 遮 `nextToken()` | 已批准 | 否 |
| MM-04 | 词典扩展：`passwd`、`passphrase`、限定尾词；`pwd`（连接串语境）；`credential(s)` | `passwd=…`、`AUTH_TOKEN_2=…`、`Server=x;Pwd=…` | `credentials: 'include'` 被遮 | `pwd`、`credential(s)` 需确认（QD-14） |
| MM-05 | 引号键 `=>`（已由 L12b 启用）；`??=`、`\|\|=` | `'password' => 'SYNTH'`、`token ??= x` | 代码初值 | `??=`、`\|\|=` 需确认（QD-15） |
| MM-06 | YAML 块标量、嵌套映射与序列（冒号分隔符的分支 1，且键所在行键前没有语句关键字）；悬空键下一行的首值（分支 2，含行号栏跳过） | SEC-06；Y-BLOCK、Y-NEST、Y-SEQ | 分支 1：JS/TS 对象字面量 `password:\n    getPassword(),` 会把更深缩进的后续行遮到物理行尾，直到缩进回落；TS 多行参数 `token:\n    string,` 遮 `string,`（H 遮 `string`）。语句关键字之后的键（`if token:`、`elif token:`、`while not password:`、`class Token:`、`with open(p) as token:`、`case password:`）改走分支 2，实测与 H 同位。关键字表没收 Ruby `unless`、`elsif`、Kotlin `when` 等，这些块头仍走分支 1，只多遮；RU-10 统计后再定是否扩表 | 否（如实披露） |
| MM-07 | 命令行 `--password v`、`curl -u` | V6-1、V6-4 | 低 | 否 |
| MM-08 | 类型标注赋值 `name: T = v`；语句终点为“与键同深度的 `;` 或 `,`、降到键深度以下的闭括号、物理行尾” | `let token: T \| undefined = SYNTH`、`let token: { a: string; b: number } = SYNTH`、`function f(token: string = SYNTH) {}`（四版与 H 都外露） | 敏感名的初值；花括号类型的容器读法会遮类型字面量（DC-01 一类）。尖括号是否计入深度，第 3.5.6 节（计入）与第 6.2 节（不计）写法相反，待统一：计入时 `Record<string, string> = SYNTH` 也遮，不计入时它是已知残余 BL-16 | 否 |
| MM-09 | 转义引号载体 `\'`、`\"` 定界的键与值 | `{\'password\': \'SYNTH\'}`、`$'password=\'SYNTH\''` | 低 | 否（补漏） |
| MM-10 | 引号值与容器的撇号两读、容器的反引号两读；容器续串按裸值 E；反引号只在同一物理行内配对时才作定界 | kv39、L10a；`token: [a, b]tail`、`token={a}tail` 遮 `tail`；`` [`unclosed, "SYNTH"] `` 遮到 `]`，不再遮到文末 | 模板字面量里的 `]`、`}` 让容器读到更远处 | 否 |
| MM-11 | PEM 状态机（含非 JSON 字面转义换行构成的逻辑行） | 9 种写法与无头正文 | 停止行上的 base64 段；无 BEGIN 规则可能遮到非私钥的 64 列 base64 块 | 否；`MIG`、`MHc`、76 列需确认（QD-18） |
| MM-12 | 格式层修补 | L01、L03–L08、L17（JWE 需确认）；`authorization = Basic`、`Authorization: Basic\n  x`；引号未闭合的凭据遮到物理行尾（`Authorization: Bearer "abc SYNTH…`，四版与 H 外露） | 低 | JWE 需确认（QD-18） |
| MM-13 | 来源层修补 | SEC-15、L13–L16 | 只在 terminal、secret-bearing 来源 | 否 |
| MM-14 | 截断说明跨换行、文末截断 | 本仓 4 类截断格式；文末的 `ghp_SYNTH01` | 文档末尾的占位会被遮 | 文末截断需确认（QD-11） |
| MM-15 | 窗口触顶向多遮退化 | 引号续行超过 64 行；认证头配平组触顶；超过 5000 字符的引号值 | 低 | 否 |
| MM-16 | 孤立转义片段 | `...truncated {\"password\":\"SYNTH` | 低 | 否 |
| MM-17 | Authorization 只有方案词、没有凭据时遮方案词；`X-Authorization`；引号内的凭据按 L05b 遮；Cookie 后紧贴的头名；Set-Cookie 逗号折叠后的 cookie 值 | `Authorization: Bearer`（行尾）；`Authorization: Bearer "SYNTHETICtok123"`（历史各版到 H、Ht 都泄漏引号内凭据） | 低。`Bearer {{token}}`、`Bearer <YOUR_API_TOKEN>` 的结果取决于 QD-19 | 否 |
| MM-18 | 深度超限 | 第 9 层嵌套：区域内侧写 `[redacted-nested-value]`，定界保留（`literal-interior`） | 只在对抗输入上（全局视图预算已删除，自然嵌套不再触发） | 否 |
| MM-19 | 可选格式扩展：`hf_`、`pypi-`、`dop_v1_`、`SG.`、`AGE-SECRET-KEY-1` | — | 按 D10 的做法用语料评估 | 是（QD-18） |
| MM-20 | 运算符前导值：运算符串后紧接值时继续求值 | L12c `PASSWORD=="SYNTHETICq"` | 选项 A：无空格的压缩代码 `if(token=="x")`、`token==="x"`、`token=>"x"` 中的 `x` 被遮；带空格的 `if (token == "x")` 不受影响。选项 B：只对全大写常量键生效，压缩代码不受影响 | 是（QD-16，L12c 本身是已批准必遮项） |
| MM-21 | 输入超过 4 Mi 字符时整篇骨架 | 台账对超大文件的写时脱敏 | 超大文件的台账内容不可读 | 是（QD-08） |
| MM-22 | 无左边界的前缀 token 从词中命中时，区间向左扩到词首（PF-1） | `fmt.google-api-key`，以及 DB-03 未获批时的 `fmt.openai-key`：`task-scheduler-module` 由 `ta[redacted-api-key]` 变为 `[redacted-api-key]`；`ghp_<36 位>AIza…` 变为一个标记 | 被扩的词首前缀被遮 | 是（QD-13） |
| MM-23 | 认证头与 Cookie 的占位当作凭据硬遮（删除纯引用占位跳过） | `Authorization: Bearer {{token}}`、`<YOUR_API_TOKEN>`、`$GITHUB_TOKEN`、`${TOKEN}`、`${{ secrets.TOKEN }}`、`$(cat token.txt)`、`Basic $CREDS`、`Bearer ***`、`Cookie: sid=${SID}`、`Set-Cookie: sid={{sid}}`。v0–v3、H、Ht 都原样，Hs 整值遮 | 文档、Postman 集合、CI 配置里的占位被遮成 `[redacted-token]` | 是（QD-19） |
| MM-24 | 跨行凭据扩到识别表的全部方案词（形态 X） | `Authorization: Token\nSYNTH…`、`Authorization: Digest\n  username="a", response="SYNTH…"` 的下一行凭据，七种运行都外露 | 低。Basic、Bearer 的跨行与 v2、v3、H 同位；其他方案词在下一行首记号后接“`:` 加空白”时不取作凭据，避免把 YAML 子键硬遮 | 否（补漏） |
| MM-25 | 幂等修法带来的多遮（R3） | 裸值 E 把“奇数个反斜杠加任一字符”当一个单元：`export PASSWORD=abc\ def`、`password=abc\,def`、`abc\` 加制表符加 `def`、行末反斜杠续行整段遮。定界补并：`password="abc token='x" rest' tail` → `password=[redacted]' tail` | 低 | 否 |
| MM-26 | 关键字层补漏 | 键与分隔符跨行时跳过编号连续的行号栏：`10: const password\n11:   = "x"`；嵌套悬空 `password:\n  token:\n  other: v` 中的 `other:` 与 `v`（四版与 H 外露） | 低 | 否 |

### 8.5 遮蔽位置不变、但可见文本变化

| 变化 | 说明 |
|---|---|
| 标记选定 | 恰好覆盖整段的区间里取最具体的标记。`GITHUB_TOKEN=ghp_…`、`aws_access_key_id = AKIA…` 从 HEAD 的 `[redacted]` 变为 `[redacted-api-key]`；`AIza` 仍写 `[redacted-google-api-key]`。影响台账哈希与按种类计数（QD-09） |
| PEM 段按逻辑行片写标记 | 含 PEM 族区间的段按逻辑行切成行片：与 PEM 正文层相交的行片写 `[redacted-private-key]`，停止行、块覆盖吞入的非正文行、没有长段的头行写 `[redacted]`。这条优先于“取最具体者”，`[redacted-nested-value]` 也不例外；其他规则的段覆盖 PEM 时同样适用。例：两层嵌套的 `private_key` 值，HEAD 输出 `[redacted]\\n\\n\\n`，新输出 `[redacted]\\n[redacted-private-key]\\n[redacted]\\n`；块覆盖吞入的代码行各写一个 `[redacted]`。幂等需要（第 4.4、4.6 节，QD-09） |
| DB-18a 未获批时的排版 | 块覆盖照旧吞掉正文行间的缩进，YAML 块里第二行起的标记落在第 0 列，输出中的 YAML 块会提前结束。遮蔽位置与 v3、H 相同，只是可读性变差 |
| 来源层 JSON 原子值 | 写带引号的标记 `"port":"[redacted]"`，JSON 恢复合法 |
| 结构换行 | 结构载体里被吞的转义换行规范化重出：第 d 层（d ≥ 1）写 2^(d−1) 个反斜杠加 `n` 或 `r`；`\u000a`、`\u000d` 也写成这种形态（DA-05） |
| wrapped 引号层级 | 引号由引擎在产出时算好：键所在视图深度为 d 时写 (2^d − 1) 个反斜杠加引号；`'` 类与反斜杠数不合层级的记号照抄原文（第 4.3 节第 7 项） |
| 深度超限 | 第 9 层区域只遮字面量内侧，写 `[redacted-nested-value]`，开闭定界留在原处（`literal-interior`） |
| 块覆盖区间内的分隔记号 | 区间内的非 JSON 字面转义换行与 XML 字符引用原样放回。v3、H 也放回，没有可见差异 |
| 空引号值与未闭合空值 | 与 HEAD 一致，继续写零宽标记（DSP-08），无变化 |
| 骨架 | 只在失败即关时出现，测试要求 0 次（输入超限除外）。QD-10 选“不保留”时，骨架改写 `[redacted]` |

### 8.6 明确保留的误伤（由路由兜底，不改规则）

| 误伤 | 为什么不改 | 兜底 |
|---|---|---|
| DC-01 至 DC-10 | 同形歧义，D9 | 方案 C 回读；见证 profile |
| Cookie 整列表（M02）、名称优先每值遮（M10）、终端 env 子串（M08）、`nextPageToken`（M21） | 本次不改语义 | 另议 |
| 散文中的 “Bearer token” | 四版都有 | 展示通道只影响可读性 |
| processEvents 元数据模式下，键名含 `token` 子串（如 `tokenBudget`、`maxTokens`）的字符串值与数字值都整值替换 | 与现行一致（第 3.5.8 节）。只有 `inputTokens`、`outputTokens`、`totalTokens`、`reasoningTokens`、`cacheHitTokens`、`cacheWriteTokens` 六个计数键的数字值由 `isSafeNumericTokenMetric` 放出；PCV 一侧没有数字例外 | — |

### 8.7 已知残余漏遮（不构成回退，记入台账 backlog）

按 OLD-12 的口径，规则声明范围之外的写法进 backlog。每项写明来源，RU-15 写入台账 backlog 文件：

| # | 写法 | 来源 |
|---|---|---|
| BL-01 | `password = SYNTH multi word`：空格之后的部分（四版都漏；值文法止于空白） | U1 |
| BL-02 | netrc 写法在未知来源下不遮（D10；V6-3 的来源读法见 QD-06） | D10 |
| BL-03 | 跨行字符串拼接的 PEM，拼接间隔超过逻辑行规则时 | U3 |
| BL-04 | 不带键、也不带格式前缀的高熵串（D10 规定不启用） | D10 |
| BL-05 | TOML `"""`、`'''` 多行串里的值（只覆盖了 HCL heredoc 与 YAML plain） | U5 §3.4 |
| BL-06 | properties 文件以空白分隔的 `password secret` | U5 §3.4 |
| BL-07 | HTTPie 头格式（`Authorization:token`、`X-API-Key:v` 不带空格的 `名:值` 作为命令行参数） | U5 §3.4 |
| BL-08 | kubectl 输出中引号未闭合的子值跨行续写 | 第八轮 8c |
| BL-09 | terminal env 的 `KEY=abc".."` 紧贴引号，以及 `/` 前导的值 | 第八轮 8c |
| BL-10 | 见证闸门：PGP 多词头值；以 U+2028、NEL、零宽空格、` \| ` 分隔的 PEM 正文；去掉全部换行的 PKCS#1 | 第八轮 8e2、第六轮 `audit-round6-votes.json:112,127` |
| BL-11 | 没有数字段的 `xoxa-`、`xoxr-` | 第八轮 |
| BL-12 | 裸键 `token => "x"`（Perl/Ruby，带空格），若 QD-15 不启用 | RED-P4d |
| BL-13 | 前缀 token 后接 `-word`（gitleaks 右边界取舍：`ghp_…-suffix` 中 `-` 视为边界，token 本身已遮，`-suffix` 不遮） | 第八轮 |
| BL-14 | SAS 的 `sig=` 出现在片段开头（无前导 `? & ;`） | 第八轮 |
| BL-15 | 被关闭的规则（若有）的正例，由 `known-leaks.json` 显式断言 | 第 3.7 节 |
| BL-16 | `let token: Record<string, string> = SYNTH;`：深度 0 的逗号提前结束语句（尖括号不计入深度时；历史各版都不遮） | 第二轮修订 |
| BL-17 | `Cookie: abcSYNTH`：没有 `=` 的裸 cookie 值（四版与 H 都漏） | 第二轮修订 |
| BL-18 | 容器内跨行的模板字面量 `` [`a\nb]`, "SYNTH"] ``：反引号读法限同一行后 `SYNTH` 外露（四版与 H 都漏） | 第二轮修订 |
| BL-19 | `password = \|\n  SYNTH`：块指示符只在 `:` 之后识别，`=` 后的 `\|` 由 DF-01 放行，块内容外露（四版与 H 都漏） | 第二轮修订 |
| BL-20 | `Authorization: Token\n  value: SYNTH`：非 Basic、Bearer 方案词的下一行是 YAML 子键形态时不取作凭据（四版与 H 都漏） | 第二轮修订 |
| BL-21 | QD-16 选项 B 下，混合大小写键运算符后紧接引号的值，如 `dbPassword=="SYNTH"`（四版与 H 也外露） | 第二轮修订 |

---
