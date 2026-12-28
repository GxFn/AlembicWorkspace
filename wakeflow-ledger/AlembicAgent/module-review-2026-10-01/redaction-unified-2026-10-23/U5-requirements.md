# U5 统一脱敏引擎需求清单：用户决定、设计、裁定与审计发现汇总（2026-10-23）

- 性质：只读汇总，不是设计。没有修改 AlembicAgent 的受跟踪文件，没有执行 git 写操作，也没有运行 build/check/smoke/vitest。代码事实来自 `git grep`、`git log`、`sed -n` 的只读输出。
- 基线：AlembicAgent main `1d03823`；宿主 Alembic `16f3d90`（只读核对）。
- 路径写法：台账文件写本目录下的相对路径（例如 `decisions.md:328`）；代码写 `<workspace>/AlembicAgent/...` 或仓内相对路径；`<workspace>/AlembicAgent/tmp/ctl/sweep-partial.json` 是被 git 忽略的本地暂存件。
- 来源标签（按权威从高到低）：
  - 【用户决定】：只认用户所选选项的原文。“按推荐批准”时，被批准的推荐原文算用户决定；推荐之外的扩展不算。
  - 【设计已批准】：`redaction-design-2026-10-19.md` 正文，随 D1–D14 一并批准。它不是用户逐字选项，被新的用户决定覆盖时以新决定为准。
  - 【总控裁定】：checkpoint 中标为“总控判定/裁定/决定”的条目，以及总控撰写的包说明里的要求。
  - 【审计确认】：两票以上确认（confirmed）的审计主张，或超线性排查中两票确认的发现。
  - 【backlog】：审计记为 out-of-scope-real，或总控记入 backlog 的项。
  - 【总控解读·待确认】：2026-10-23 用户决定的总控解读，用户尚未确认。
  - 【本文建议·待确认】：本文为单一版本提出的口径，没有任何权威，只供设计评审使用。
  - 【HEAD 事实】：在 `1d03823` 上用只读命令核实的事实。

---

## 0. 结论摘要

1. **最高权威是 2026-10-23 的用户决定**：脱敏只保留一个最新版本，代码库内不再保存或运行旧版本，历史信息作为备注和文件保存（`decisions.md:328`、`checkpoint-2026-10-12.md:328`）。原设计骨架“四版本零回退不变量 S”的运行时形态（冻结副本、追踪重放、对齐补遮）随之退出，待决问题第 18 条失效（`decisions.md:311`、`:328`）。
2. **安全底线需要换一种承载方式，但不能放松。** 原设计的核心教训是：按值形态放行会反复引入泄漏，6 轮复查中有 5 条阻塞属于这一类（`redaction-design-2026-10-19.md:30`、`:162-176`）。用户 2026-10-18 的决定是“先堵泄漏，误伤也要处理”（`checkpoint-2026-10-12.md:140`）。单一版本下，S 只能改由“从 git 历史一次性推导的回归样本数据 + 逐条批准的有意差异清单”承载。这是总控解读，待用户确认（`decisions.md:328`）。
3. **误伤处理的已批准路径没有变。** 只能通过路由（回读、见证）、代理字节（D8）、封闭集合例外 ZE-1（D9）减少遮蔽。D9 明确拒绝 TK-1（精确类型关键字），开放类一律禁止（`redaction-design-2026-10-19.md:578`）。因此 `password: string;` 一类类型注解在展示通道仍按已批准决定遮蔽。若要在新版本中放行，需要用户重新决定（见第 4.3、11 节）。
4. **许多已批准的需求在 HEAD 上还没有实现。** 包括 PEM 单一状态机（4c）、T2 关键字与 YAML（4d）、代理字节、预过滤与 LRU（4f）、tool_end 脱敏与 ZE-1（RED-P5）、生产可观测（RED-P1b）、夹具迁出（RED-P3b）（`checkpoint-2026-10-12.md:328`）。统一引擎必须一次覆盖这些需求，不能只做“去掉旧版本”的瘦身。
5. **性能**：D13 已批准的最终口径是语料 ≤2.5×、对抗输入 ≤4× 且线性（`redaction-design-2026-10-19.md:582`）。各轮审计显示，超标几乎全部来自冻结版本的重跑与重放（“底线主导”）。冻结 v2/v3 自身还有两处平方级扫描（`sweep-partial.json:8`、`:19`，两票确认）。单一版本下这些成本来源消失，但比较对象 b60a61e 也不能留在仓库里，性能参照物必须重新定义（第 6.4 节）。
6. **有一处需求冲突需要裁决**：设计 4.5 节规定宿主严格链所用的默认 capture“不变（T0）”（`redaction-design-2026-10-19.md:308`），而 RED-P4e2 的包说明要求给默认 profile 注入带来源的 redactor。结果是，名称被归类为 secret-bearing 的源码文件在宿主严格链上逐字节失配（`audit-round8c-votes.json:520`、`:624`）。
7. 统一引擎需要同时满足的硬约束：签名不变、标记词表不变、幂等、裸换行守恒、确定性、无模块级可变状态、来源单调（不变量 A）、规则只增（在原文上求并集，不串接）、报告不含正文、失败路径可观测、台账哈希影响写进提交说明。

---

## 1. 权威来源清单

### 1.1 用户决定（按时间）

| 日期 | 决定（原文或被批准的推荐原文） | 证据 |
|---|---|---|
| 2026-10-02 | L5-P04 按推荐批准：“采纳：两项一起改，接受在途 job 的部分旧条目被判 stale，不引入 redactor 版本字段；提交说明写明台账哈希兼容影响。”两项指 I26 的“收紧误伤”和“补全 AWS/PEM/URL 凭据形态” | `decisions.md:45`；`layers/L5-agent-execution-decisions.json` P04；批准日期见 `plan-2026-10-09.md:26` |
| 2026-10-18 | “按推荐先堵泄漏，误伤也要处理；先做完整代码扫描与全局分析、深入设计方案，确认后再实施。” | `checkpoint-2026-10-12.md:140` |
| 2026-10-19 | D1–D14 全部按推荐：D1 四基线；D2 接受阶段 1 误伤回升；D3 裸换行视为结构，JSON 转义换行阶段 1 严格、阶段 4 放回；D4 方案 C；D7 加固（含旧文件 chmod）；D5 逐字节见证 + T1 子集闸门 + 接受 Q2；D6 storeConfigHash 只在阶段 3 轮换一次；D8–D14 按第 8 节推荐 | `redaction-design-2026-10-19.md:739-746`、`:570-583`；`checkpoint-2026-10-12.md:145`；`decisions.md:290-291` |
| 2026-10-20 | plan-2026-10-20 第 1 节全部按推荐（与脱敏相关的是：脱敏阶段 4 在 RED-P1 落地后与审计并行开工） | `decisions.md:313-322`；`checkpoint-2026-10-12.md:198` |
| 2026-10-23 | “可以深度 review 代码本身……归一为最新版本么……历史信息作为备注和文件保存，不要再代码库里做多版本”：脱敏只保留一个最新版本，冻结副本、追踪重放等多版本机制退出；待决第 18 条失效 | `decisions.md:328`；`checkpoint-2026-10-12.md:327-328` |

### 1.2 总控解读·待确认（2026-10-23）

- “文件”包括两类：工作区台账里的历史规则备注；一次性从 git 历史推导、存为测试数据的回归样本。样本只存输入与应遮位置，不存旧代码。
- 新版本相对旧版本的有意差异（主要是修误伤）逐条列出，交用户确认（`decisions.md:328`）。
- 本文补充一处需要确认的范围：测试目录里的旧版本副本也属于“代码库里的多版本”，同样退出。证据见第 10 节 OLD-05。

### 1.3 引用的审计与排查文件

- `audit-round3-votes.json:822-936`：L5-P4 共 7 条确认主张。按 `checkpoint-2026-10-12.md:141`，这 7 条移交脱敏设计处理。
- `audit-round4-votes.json:2089` 起：RED-P2 `2729487`。
- `audit-round5-votes.json:675`（RED-P1 `d0462bf`）、`:877`（RED-P3a `b4ace47`）、`:987`（RED-P4a `dbc078f`）。
- `audit-round6-votes.json:103`：RED-P3a2 `26a3a2b`。
- 第七轮、第八轮第一和第二批没有脱敏主张，只有提及（`audit-round7-votes.json`、`audit-round8a/8b-votes.json` 中的 leadsTriage）。
- `audit-round8c-votes.json:4-131`：确认 6 条。审计记录在 `:132` 之后，涉及 RED-P4b4 `e6ce049` 与 RED-P4e2 `bf72957`。
- `<workspace>/AlembicAgent/tmp/ctl/sweep-partial.json`：脱敏与证据模块的超线性排查。两票确认 6 条（`:241` 起的 verifies），其余未核实，sourcePolicy 组没有扫描（`checkpoint-2026-10-12.md:321-324`）。

---

## 2. HEAD 现状（`1d03823`）

| 事实 | 证据 |
|---|---|
| 门面 `redactDeveloperText(text): string` 有 14 个直接调用点：processEvents 9 个（`:90,145,175,393,403,413,431,494,536`）、AgentRuntime stderr 4 个（`:1133,2184,2337,2381`）、HookSystem 1 个（`:285`）。台账经 `ProductionEvidenceLedgerAuthority.ts:180` 调 `redactDeveloperTextInContextWithReport`。设计里写的 16 个调用点已过时：原 C 组（`AgentRuntime.ts:613`，replyFn 错误消息）由 `c1e44e0` 删除 | `git grep -n redactDeveloperText -- src`；对 `b3dbe90..HEAD` 逐提交统计 AgentRuntime.ts 中删除的 `redactDeveloperText` 行，只有 `c1e44e0` 删除 1 行 |
| 门面内部仍是多版本机制：`legacyFloor.ts` 的 Floor 是四版本追踪重放并集加检测器，`render.ts` 按位置渲染，不动点上限 `MAX_FLOOR_ROUNDS = 8` | `src/agent/utils/Redaction.ts:8-24`、`:50-52`；`src/agent/utils/redaction/legacyFloor.ts:94` |
| 多版本相关源码：`frozenBaselines.ts` 639 行、`trackedReplay.ts` 1226 行、`hiddenSpans.ts` 1243 行、`legacyFloor.ts` 1527 行。其余：`render.ts` 835 行、`detectors.ts` 2774 行、`sourcePolicy.ts` 1753 行 | `git ls-files ... \| xargs wc -l` |
| 已有的 T1 规则：github-token、github-fine-grained-pat、gitlab-pat、slack-token、stripe-secret-key、npm-token、anthropic-api-key、google-api-key、aws-access-key-id、jwt、authorization-header、cookie-header、url-userinfo、azure-sas-signature | `detectors.ts:1242-2533` |
| 已有的 T3 规则：secret-bearing-every-value、terminal-env-sensitive-key、terminal-curl-verbose-auth-header、terminal-kubectl-secret-data、netrc-password | `sourcePolicy.ts:212-380` |
| 没有落地的：T2、PEM 状态机、代理字节、关键字预过滤快路径、LRU、tool_end 脱敏、ZE-1、FloorReport 生产日志 | `checkpoint-2026-10-12.md:328`；`git log -- src/agent/utils/redaction` 最新一条为 `125a125` |
| 标记词表：`[redacted]`、`[redacted-nested-value]`、`[redacted-private-key]`、`[redacted-google-api-key]`、`[redacted-api-key]`、`[redacted-token]`、`[redacted-unaligned]` | `render.ts:72-80`；`hiddenSpans.ts:35` |
| 台账管线：先脱敏，再截断到 8000，再算 hash；见证 profile 是恒等管线 | `src/agent/evidence/EvidenceLedgerStore.ts:513-531`、`:74-79` |
| storeConfigHash 的脱敏标签仍是常量 `'redact-developer-text-v1'` | `ProductionEvidenceLedgerAuthority.ts:505` |
| 宿主严格链仍用默认 profile，没有传 `contentProfile` | Alembic `lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts:151` |
| 宿主自己只补遮 `sk-`/`AIza`/`Bearer` 与敏感键，用自己的 `[redacted-secret]`，不解析 Agent 标记 | Alembic `lib/recipe-pipeline/generate/execution/AgentRunProcessEvents.ts:25-27`、`:1076`、`:1106` |
| 四个历史版本都在 main 历史中：`246055e`、`1b394ce`、`d113986`、`b60a61e` | `git log --oneline -- src/agent/utils/Redaction.ts src/agent/utils/redaction` |
| 测试侧也有旧版本：`test/fixtures/redaction-baselines/redaction-at-{246055e,1b394ce,d113986,b60a61e}.ts`；测试侧追踪重放 `test/fixtures/redaction-catalog/trackedReplay.ts`（878 行）；blob 校验与黄金摘要 `test/redaction-legacy-floor.test.ts:186-230` | `git ls-files test \| grep redact` |
| 已数据化的语料：`test/fixtures/redaction-catalog/catalog.json` 有 catalog 151 条、newFindings 24 条，字段为 `id/expect/input`，`expect` 是整段的 mask/keep，不是位置 | 用 node 读取该 JSON |
| 公开面现值为 15 个出口、415 个绑定。设计与各包说明里的“15/451”已过时 | `checkpoint-2026-10-12.md:325` |

---

## 3. 安全目标（必须遮）

### 3.1 秘密类别与写法

| ID | 要求 | 来源 | HEAD 状态 |
|---|---|---|---|
| SEC-01 | 敏感键赋值的值必须遮。键名按分词判断：含 `secret_key/private_key/access_key/secret_access_key`，或以 `secret/token/password/api_key/authorization` 结尾；驼峰按大小写边界分词；允许前缀标识符 | 【用户决定】L5-P04（I26 修法原文见 `layers/L5-agent-execution.json` I26）；`decisions.md:45` | 由冻结版本并集提供 |
| SEC-02 | **不得按值形态放行**：运算符开头（`=!x`、`=\|x`、`= <x>`）、类型名形态（`Data`、`x?`、`X[1]`）、PascalCase、`this.x` 接收者链、`${VAR:-默认}`、含 `()[]{};` 的值、DSN 值，都按值遮。审计确认的真实泄漏是 `.env` 写法 `JWT_SECRET=!SYNTHETICpw` | 【设计已批准】`redaction-design-2026-10-19.md:31`、`:195`、`:116`、`:136-143`；【审计确认】`audit-round3-votes.json:860` | 并集提供，属 L-01/L-02/L-13/L-14 一族 |
| SEC-03 | 分隔符：`=`、`:`；T2 新增 `:=`、`::=`、`?=`；**不启用** `+=`（4 处命中中 3 处误伤） | 【用户决定】D10（`redaction-design-2026-10-19.md:579`）；`:281` | T2 未落地 |
| SEC-04 | T2 键表扩展：`passwd`、`passphrase`、`client_secret`、`pwd`（整键或分段）、`AUTH_TOKEN_2`、`API_KEY_PRIMARY` | 【设计已批准】`:281`；D10 | 未落地 |
| SEC-05 | 命令行形态：`--password v`、`curl -u user:pass`、ODBC `Pwd=` | 【设计已批准】`:281` | 未落地 |
| SEC-06 | YAML 块标量（`password: \|` 下缩进更深的整块），以及敏感键下的嵌套映射或序列（四版都漏） | 【设计已批准】`:151`、`:281`；【backlog】`audit-round8c-votes.json:170` | 未落地 |
| SEC-07 | 敏感键的数组或对象值整体替换，标记为 `[redacted-nested-value]` | 【用户决定】L5-P04（I26 修法“敏感键的数组或对象值整体替换”） | 并集提供 |
| SEC-08 | PEM 私钥：完整块；截断无 END；正文行带前缀（`//`、`#`、`N\|`、`path:N:`、`cat -n`）；字符串拼接、JSON 数组逐项、XML `&#13;`、properties `\` 续行、空格连接的单行、转义 `\n`；省略标记透明；停止行也遮，所以 L-15 的“吞键露值”不得出现；无 BEGIN 的正文行（连续多行 64 字符 base64，以 `MII` 开头）；截断残段（<16 字符）不得露出。**秘密中任何不短于 4 字符的 base64 片段都不得出现在输出里** | 【用户决定】L5-P04（补全 PEM）；【设计已批准】`:280`、`:285-295`、`:499`、`:142`、`:171`；【总控裁定】RED-P4c 包说明第 3 条（`workflows/run24-args.json`）；【backlog】`audit-round5-votes.json:701`（带 `11\|` 前缀的正文；PEM 吞掉 `DATABASE_URL` 后 DSN 尾段露出） | 只有 v3 的 PEM 规则；状态机未落地，半成品已暂存（`checkpoint-2026-10-12.md:316`、`:328`） |
| SEC-09 | T1 前缀 token，统一加 gitleaks 式左右边界：`ghp_/gho_/ghu_/ghs_/ghr_`、`github_pat_`、`glpat-`、`xox[abposr]-`、`(sk\|rk)_(live\|test)_`、`npm_`、`sk-ant-`、`sk-`（v0 起即有）、`AIza`、AWS `AKIA`（D10：遮）、Stripe 测试 key（D10：遮） | 【设计已批准】`:280`；【用户决定】D10；v0 规则见 `test/fixtures/redaction-baselines/redaction-at-246055e.ts:9-16` | 已落地（`detectors.ts:1242-1375`）；AWS 另含 ASIA/ABIA/ACCA/A3T（`audit-round8c-votes.json:377` 观察） |
| SEC-10 | JWT：三段 base64url，前两段解码后是 JSON | 【设计已批准】`:280` | 已落地（`detectors.ts:1667`） |
| SEC-11 | `Authorization`/`Proxy-Authorization`/`Cookie`/`Set-Cookie` 头的凭据；`Bearer` 后的 token（v0 起） | 【设计已批准】`:280` | 已落地（`detectors.ts:2162`、`:2259`） |
| SEC-12 | URL userinfo 口令段：花括号配平，能吸收 `${…:-…}`；DSN 尾段不得露出（L-14） | 【设计已批准】`:280`、`:141`；【用户决定】L5-P04（补全 URL 凭据） | 已落地（`detectors.ts:2452`） |
| SEC-13 | Azure SAS `sig=` 段 | 【设计已批准】`:421`（阶段 1 回归语料列入） | 已落地（`detectors.ts:2533`） |
| SEC-14 | T3 按来源追加：secret-bearing 文件**每个取值都遮**；terminal 输出中键名任意位置含敏感词的 `KEY=VALUE`；`curl -v` 的 `> Authorization:`；`kubectl get secret -o yaml` 中 `data:` 下的值；`.netrc` 的 `password v`（只在 terminal 和 secret-bearing 来源中生效，D10） | 【设计已批准】`:282`；【用户决定】D10 | 已落地（`sourcePolicy.ts:212-380`），但有确认缺口，见 SEC-15 |
| SEC-15 | secret-bearing 每值遮蔽在自身声明的形态上仍漏，必须补齐：一行 JSON 中第一个键之后的数字、布尔数组元素；同一行后续键的未闭合引号值及其续行；YAML 单引号的 `''` 转义；首行闭引号后紧贴的后缀；多行 JSON 数组的数字元素；YAML 多行 flow 序列；同行先闭合再未闭合；以 `"""` 开头的值 | 【审计确认·low】`audit-round8c-votes.json:51`、`:115`；【总控裁定】属“本包承诺的覆盖”（`checkpoint-2026-10-12.md:311-312`，RED-P4e3 已暂停） | 未修 |
| SEC-16 | logfmt 消息中出现 `token: ` 时的引号错位（V5-1）不得露出。这是相对 v0/v1 的回退 | 【设计已批准】`:144-146` | 并集提供 |
| SEC-17 | **不启用**没有关键字的高熵段检测，避免遮掉 git 哈希 | 【用户决定】D10 | — |
| SEC-18 | 文件分类表（数据化）。secret-bearing 包括：基名 `.env`、`.env.*`、`.npmrc`、`.pypirc`、`.netrc`/`_netrc`、`.pgpass`、`.htpasswd`、`.git-credentials`、`credentials*`、`id_rsa*` 等，`kubeconfig`、`*.tfstate*`、`*.tfvars`；扩展名 `.pem/.key/.p8/.p12/.pfx/.jks/.keystore/.ppk`；路径段 `.ssh/`、`.aws/`、`secrets/`、`.secrets/`；名称优先规则。terminal 条目一律按终端处理 | 【设计已批准】`:313-321` | 已落地（`src/agent/evidence/evidenceFileClass.ts:52` 起） |

### 3.2 截断形态

| ID | 要求 | 来源 |
|---|---|---|
| TRN-01 | `... [N lines omitted] ...`、`…`、`[truncated]` 在 PEM 扫描中视为透明；生成器 G 要覆盖“截断在行中，后接 `...`、`…`、`[truncated]`、`[N lines omitted]`”这一维度 | 【设计已批准】`:290`、`:498` |
| TRN-02 | **本仓工具的真实截断格式是换行后接标记**：`ToolRouter.enforceOutputLimit` 的 `\n\n... [N chars truncated, exceeded M token limit] ...\n\n`（router.ts:500）、压缩器的 `\n… [output truncated] …\n`（strip.ts:69）、批量读取（code.ts:2824）、ContextWindow（`ContextWindow.ts:1621`、`:1825`）。截断后的前缀 token 与 URL 口令前缀必须遮。四版都漏，不违反 S，但 `e6ce049` 声称已修好 | 【审计确认·medium】`audit-round8c-votes.json:11` |
| TRN-03 | 截断 PEM 的短残段不得露出。P4d 在下界上加可信度过滤，正是这样漏出残段（L-08） | 【设计已批准】`:171`、`:287` |
| TRN-04 | JWT 只剩 `header.payload` 并以 `…` 结尾时不遮。四版都漏，规则把它列为反例 | 【backlog】`audit-round8c-votes.json:160`；`checkpoint-2026-10-12.md:313` |
| TRN-05 | Cookie 与 auth-param 的引号未闭合（多半是截断输出）时按空值不遮，整段露出（有诊断计数） | 【backlog】`audit-round8c-votes.json:190` |
| TRN-06 | 台账是先脱敏后截断（`EvidenceLedgerStore.ts:524-528`），所以脱敏的输入是未截断的整份 code.read 或终端内容，规模不受工具预算约束。这一点影响第 6 节的性能要求 | 【HEAD 事实】；`sweep-partial.json:205` 附近的 reachability 说明 |

### 3.3 载体与行前缀

| ID | 要求 | 来源 |
|---|---|---|
| CAR-01 | 载体：原文；`{"stdout":…}` 单层与双层；`\u`、`\/` 重编码；CRLF；`\n` 转义；非规范 JSON 字面量（`JSON.stringify(JSON.parse(lit)) !== lit`） | 【设计已批准】`:416`、`:428-430`、`:498` |
| CAR-02 | 行前缀：`N\|`、`cat -n`、`path:N:`、`NN: `、diff 的 `+`/`-`、`//`、`#`、`*`、`>`、`INFO `、pytest 的 `E   ` | 【设计已批准】`:498` |
| CAR-03 | 上下文：行号、`grep -n`、Markdown 表格、悬空键、PEM 后接敏感键、heredoc、HOCON | 【设计已批准】`:428`、`:166` |
| CAR-04 | 同一内容裸露时与包进 JSON 后的判定要一致（L-11/M-12） | 【设计已批准】`:116-117`、`:189` |

### 3.4 已登记、未覆盖的写法（backlog，四版都漏、此前没有包声称覆盖）

- **头部类**：
  - Cookie/Set-Cookie 值后紧贴 `Cookie:`、`Set-Cookie:`、`Authorization:`、`Proxy-Authorization:` 时，后一个头的凭据整段泄漏。审计对“不违反 S”判推翻（refuted），但泄漏属实（`audit-round8c-votes.json:237`、`:152`）。
  - `X-` 前缀头名配非 Bearer 方案时整段泄漏（`:155`）。
  - Cookie 值引号内含空格；方案名后接带引号凭据，这一种静默跳过、没有诊断计数（`:195`）。
  - `Set-Cookie` 用逗号折叠时只遮第一个值（`:377`）。
  - `>X-Session-Id:` 无空格写法、折叠续行、HTTPie 格式（`:607`）。
- **URL 类**：SAS 的 `sig=` 前导字符是编码后的 `&`、`%26`，或 `sig=` 出现在片段开头（`:200`）。
- **T3 类**：
  - kubectl 的 `last-applied-configuration` 注解会把 Secret 值以明文复写一遍，审计建议优先处理（`:597`）。
  - kubectl 的 flow 映射 `data: {k: v}`（`:597`）。
  - terminal env 规则的绕过：`$'..'`、行内紧贴引号、反斜杠续行、`:`/`[`/`/`/`{` 前导、csh 的 `setenv`、超过 64 行；netrc 的 default 条目（`:612`）。
  - TOML 多行串、HCL heredoc、YAML plain 多行标量（`:532`）。
  - properties 空白分隔（`audit-round8c-votes.json` RED-P4e2 泄漏视角 summary）。
- **T2 待定写法**（RED-P4d 包说明第 2 条，要求逐条定夺）：
  - `token := v`、`password ??= v`；
  - 悬空键后带 `NN:`/`NN|`/`path:N:` 的下一行值；
  - HOCON `${?X}`、YAML `!secret`、`token: Token | undefined = SYNTH`、`password: Hunter{1}SYNTH}`；
  - logfmt 载体形态。
- **见证闸门类**（只涉及 witnessGate）：
  - PGP armor 带多词头值；以 U+2028/NEL/零宽空格/` | ` 分隔；传统加密 PKCS#1 去掉全部换行（`audit-round6-votes.json:112`、`:127`）。
  - 没有数字段的 `xoxa-`/`xoxr-` 令牌放行（`audit-round5-votes.json:963`；detectors 的 slack-token 是否有同样问题**不确定**，本文没有核实）。
- **规则原则**：
  - 原规则（【设计已批准】`:525`）：各版本都漏的新写法不阻塞，但必须落成生成器 G 的一个维度，或一条带正反例的追加规则。
  - 单一版本下的改写见 OLD-12：落在规则自身声明范围内的写法露出，算缺陷；超出声明范围的进 backlog。这与第八轮的处理口径一致（`checkpoint-2026-10-12.md:311`）。

---

## 4. 误伤目标（必须不遮）与展示要求

### 4.1 已批准的“必须不遮”

| ID | 要求 | 来源 | HEAD 状态 |
|---|---|---|---|
| FP-01 | **代理字节**原样保留：`EvidenceCapture.ts:320` 拼出的 `NN: ` 前缀；`EvidenceCapture.ts:544-557` 生成的 `[evidence] `、`E-n=`、`:start-end` 与分隔符 `; `。路径字节仍按内容处理。检测仍在拼接后的全文上运行，只在渲染时清除这些区间上的遮蔽 | 【用户决定】D8；【设计已批准】`:332-336`；阶段 4 测试要求 9（`:505`） | 未落地（4f） |
| FP-02 | `lib/secret_key.rb:10-14` 一类的 `[evidence]` 标注保持原样（HEAD 把它改写成 `:[redacted]`，前三个版本不改） | 【设计已批准】`:152`、`:505` | 未落地 |
| FP-03 | PCV sourceRefs 的行号后缀：只在引用已对项目文件索引解析时，才对纯数字后缀做字段级豁免，路径仍然遮 | 【用户决定】D8 | 未落地，4f 明确不含此项 |
| FP-04 | ZE-1：整段被遮内容只由 `=<>!\|&` 组成、不超过 3 个字符、并且不与其他被遮字符相邻时还原原文（例如恢复 `if (token === null)` 的可读性）。必须附生成的攻击样本 | 【用户决定】D9；RED-P5 包说明（`workflows/run20-args.json`） | 未落地 |
| FP-05 | 循环台账中带 range 的 code.read 条目判为 fresh 时，evidence.get 回读文件原文，`password: string;`、`if (token === null)` 等与文件逐字节一致；coreCode 不再因脱敏被剥除 | 【用户决定】D4（方案 C）；【设计已批准】`:343-349`、`:462` | 已落地（`2729487`、`78c3e89`，`checkpoint-2026-10-12.md:148`、`:305`） |
| FP-06 | 宿主严格链改走逐字节见证 profile，不经脱敏 | 【用户决定】D5 | Agent 侧已落地（`b4ace47`、`26a3a2b`）；宿主没有切换（Alembic `StrictSemanticReviewRuntimeFactory.ts:151`） |
| FP-07 | 只在 JSON 载体字面量里把转义换行当作结构放回；纯文本双引号串（shell、源码）里的 `\n` 按内容处理 | 【用户决定】D3 阶段 4 子项；【总控裁定】安全收紧（`checkpoint-2026-10-12.md:209`） | `125a125` 已落地 |
| FP-08 | 不得出现“整篇文档变成 `[redacted-unaligned]`”：无关行、`[evidence]` 标注、`NN:` 前缀都要保留，失败只能局部化。已知触发：裸换行与转义换行混在同一缺口；单引号代码里的字面 `\n` | 【审计确认·high】`audit-round5-votes.json:1082`；【总控裁定】4a 包要求 9“不劣化”；【backlog】`audit-round8c-votes.json:552` | 前者已由 `125a125` 修（`checkpoint-2026-10-12.md:304`）；后者仍存在 |
| FP-09 | 渲染时，原本合法的 JSON 载体在脱敏后仍然合法（“缺口铺满保 JSON 合法”） | 【总控裁定】并入 4a2（`checkpoint-2026-10-12.md:205`）；反例：url-userinfo 未闭合组回退一直遮到行尾，破坏 JSON 结构（`audit-round8c-votes.json:495`，审计判推翻，理由是“不阻塞的展示误伤”） | 部分 |

### 4.2 展示要求

| ID | 要求 | 来源 |
|---|---|---|
| DSP-01 | **不换标记文字**，词表封闭并由测试锁定：`[redacted]`、`"[redacted]"`、`[redacted-private-key]`、`[redacted-api-key]`、`[redacted-google-api-key]`、`[redacted-token]`、`[redacted-nested-value]`；`[redacted-unaligned]` 只用于失败即关 | 【设计已批准】`:325`、`:433`；【HEAD 事实】`render.ts:72-80` |
| DSP-02 | 不采用 `[redacted <kind>]` 一类带空格的标记 | 【设计已批准】`:326` |
| DSP-03 | 新检测器复用现有标记：前缀 token 用 `[redacted-api-key]`，JWT 和认证头用 `[redacted-token]`，PEM 用 `[redacted-private-key]` | 【设计已批准】`:327` |
| DSP-04 | 原子标记：被遮区间触到输入里已有的完整标记，就扩展到整个标记；被遮区间只由标记组成时原样输出 | 【设计已批准】`:328` |
| DSP-05 | 只依据原文和遮蔽位置渲染。历史替换文本只有在完全由标记、引号、换行组成时才可以沿用 | 【设计已批准】`:219`、`:329`；反例：按来源分流原型把私钥正文重新输出（`:159`） |
| DSP-06 | 不做等长占位，避免泄漏长度 | 【设计已批准】`:331` |
| DSP-07 | Cookie 与 auth-param 列表整段只出一个标记；Set-Cookie 只遮第一对的值。这是 HEAD 上宿主可见的现状 | 【HEAD 事实】`audit-round8c-votes.json:380` |
| DSP-08 | 未闭合的空值 `password="` 输出与 HEAD/v2 一致的 `password="[redacted]`（零宽缺口重出标记） | 【总控裁定】RED-P4f 包说明“dbc078f 复查遗留”第 1 条 |
| DSP-09 | 新出现的展示误伤不阻塞，只影响可读性。如需处理，走 D9 例外流程 | 【设计已批准】`:526` |

### 4.3 泄漏与误伤互为两面的写法对（单一版本下需逐对确认）

原设计的结论：这 8 对写法字节同形，单看文本无法区分，每次补修只是换边（`redaction-design-2026-10-19.md:178-189`）；它们只能靠路由处理（`:33`）。单一版本没有改变这一事实。若新版本对其中任何一对的“误伤面”放行，就构成相对历史的有意差异，并且直接重开对应的泄漏面。

| 对 | 泄漏面（必须遮的那一读） | 误伤面 | 已批准的处理 |
|---|---|---|---|
| PAIR-1 | L-01 `password=!SYNTHETIC…` | M-06 `MasterUserPassword: !Ref X` | 遮。误伤面靠路由处理；`!` 单字符不在 ZE-1 的适用范围内，因为 ZE-1 要求不与其他被遮字符相邻 |
| PAIR-2 | L-02/L-03 `password: Welcome` | M-05 `token: Token` | 遮。D9 拒绝 TK-1 |
| PAIR-3 | L-04 `PASSWORD=this.is.SYNTHETIC` | M-04 `apiKey: this.apiKey` | 遮。开放类禁止（D9） |
| PAIR-4 | L-05 `postgres://u:$SYNTHETIC@db` | M-03 `postgres://u:$DB_PASS@db`（只有 v3 遮，`audit-round3-votes.json:841`） | 遮。T1 URL 口令段“吸收 `${…:-…}`”（`:280`） |
| PAIR-5 | L-06 `DB_PASSWORD==SYNTHETIC` | M-07 `if token==None:` | 遮。ZE-1 只还原纯运算符段 |
| PAIR-6 | L-07/L-08 截断在行中的私钥正文 | M-01 注释里 BEGIN 之后的代码（只有 v3 遮，`audit-round3-votes.json:822`） | 遮。PEM 状态机取并集，不加可信度过滤（`:287`） |
| PAIR-7 | L-10 注释、撇号、反引号中的括号 | M-10 容器遮到文末（只有 v3 遮，`audit-round3-votes.json:917`） | 原设计未单独裁定 |
| PAIR-8 | L-11 载体内外判定不一致 | M-12 载体吞掉 `\n` 转义 | D3 阶段 4 放回（只限 JSON 载体） |

### 4.4 相对历史并集的有意差异候选（总控解读要求逐条交用户确认）

按 1.2 节，回归样本的期望是“任一历史版本遮住的位置”。新版本少遮的任何位置，都必须出现在差异清单里并获批准。下表按“是否已有用户决定”分组。各版本行为来自所引的审计与设计；标“不确定”的没有逐版核实。

| ID | 差异 | 历史上遮蔽它的版本 | 权威状态 |
|---|---|---|---|
| DIFF-01 | 代理字节（`NN: `、`[evidence]` 标注字节）不遮 | `lib/secret_key.rb:10-14` 只有 v3 遮（`:152`）；悬空键后的 `NN:` 前缀 old 与 HEAD 都遮（`:153`） | 已批准（D8） |
| DIFF-02 | ZE-1 还原纯运算符段 | `if (token === null)` 只有 d113986 遮（`:659`） | 已批准（D9） |
| DIFF-03 | JSON 载体内被遮值里的转义换行放回为结构，只暴露个数 | d113986/b60a61e 重编码时遮住（`audit-round5-votes.json:771`） | 已批准（D3 阶段 4 子项）；总控把范围收紧到 JSON 载体 |
| DIFF-04 | 引号前偶数长度的反斜杠串当作内容输出 | v0/v1 遮住（`audit-round5-votes.json:1133`） | **未决**：审计判 low，指出口径比设计 4.2 节的信息等价宽 |
| DIFF-05 | I26 其余形态：类型注解 `password: string;`、TS 接口成员 `token: Token`、三元、`apiKey: this.apiKey`、`const token = typeof …`、`` Authorization: `Bearer ${this.apiKey}` `` 等 | `password: string;` 只有 d113986 遮（`:660`）；其余由 v3 或 v2 遮（`audit-round3-votes.json:879`；RED-P1 翻转的 19 条期望值即 d113986 并集，`audit-round5-votes.json:711`） | **与已批准决定冲突**：D9 拒绝 TK-1，开放类禁止。放行需要用户重新决定 |
| DIFF-06 | `sk-` 没有左边界时改写 `task-…`；散文里的 “Bearer token” 被改写 | 四版都遮（`:154`） | **未决**。T1 要求加 gitleaks 式边界（`:280`），但 v0 的 `sk-` 规则本身就会遮这些位置 |
| DIFF-07 | 注释或 docstring 里提到 `-----BEGIN … PRIVATE KEY-----` 后，后续代码被吞（M-01/M-02） | 只有 v3（`audit-round3-votes.json:822`） | **未决**；与 PAIR-6 冲突 |
| DIFF-08 | URL 占位符 `${user}:${password}@`、f-string `{password}`、`$DB_PASS` 被改写（M-03） | 只有 v3（`audit-round3-votes.json:841`） | **未决**；与 PAIR-4 冲突 |
| DIFF-09 | 容器内的撇号导致一直遮到文末（M-10）；反引号里的 `]` 破坏结构 | 只有 v3（`audit-round3-votes.json:917`） | **未决** |
| DIFF-10 | 复合键误伤：k8s `secretKeyRef:` 下的 `name: aws`、`privateKey: CryptoKey`、`PRIVATE_KEY_FILE = 'signing-key.pk8'` | 只有 v3（`audit-round3-votes.json:898`） | **未决** |
| DIFF-11 | 不动点级联多遮：`case` 被吞，`}`、`{` 被遮成 `[redacted]`（secret-bearing 假设通道的 4 行） | 多版本级联，具体版本不确定 | **未决**，记为“待脱敏线终审核对”（`checkpoint-2026-10-12.md:298`；`audit-round8c-votes.json:537`） |
| DIFF-12 | terminal `grep -n` 输出里的 `path:NN:` 前缀 | v3（`:152`），但它不是代理字节（D8 只限 `EvidenceCapture` 生成的字节） | **未决**：D8 没有覆盖 |

说明：
- 多遮方向的差异（T1–T3 新检测器、名称优先分类）不减少安全性，但改变宿主可见文本与台账哈希。它们按 CON-04 写进提交说明。
- 其中会改变宿主严格链行为的一项单独列为 CON-11。

---

## 5. 不变量（单一版本下的含义）

| ID | 不变量 | 原口径与来源 | 单一版本下的含义 |
|---|---|---|---|
| INV-01 | 安全底线 | 原 S：对任一输入，四版本任一遮住的非换行字符，新输出都必须遮住；运行时用对齐或重放保证（【用户决定】D1；`:232`） | 运行时不再执行 S。改为：对回归样本，新版本的遮蔽位置 ⊇ 历史并集位置减去已批准的差异（第 4.4 节）。该测试期门禁是机械判定的阻塞项【总控解读·待确认】。样本之外的覆盖由规则正反例与生成器 G 保证（第 9 节） |
| INV-02 | 规则只增 | 新检测器在原文上产出区间后取并集，不串接。串行流水线里“只加规则”不保证不回退（【设计已批准】`:196`、`:224`；4c/4d 包说明写明“禁止串接”） | 原样保留，并成为统一引擎的结构前提：检测全部在原文上进行，渲染一次 |
| INV-03 | 来源单调（A） | 任何来源上下文下的遮蔽 ⊇ 未知来源下的遮蔽（【设计已批准】`:233`；HEAD `Redaction.ts:21-24`；`bf72957` 在 58,900 次调用上 0 违例，`audit-round8c-votes.json` 泄漏视角 summary） | 原样保留 |
| INV-04 | 只能经批准的路径减少遮蔽 | 减少遮蔽只有两条路：已批准的路由；用户逐条批准的封闭集合例外与代理字节定义。默认为空（【设计已批准】`:234`） | 保留，并新增第三条：用户逐条确认的有意差异（第 4.4 节）。三者都是数据，进入测试与评审 |
| INV-05 | 幂等 | `f(f(x)) = f(x)`，用有界不动点（≤8 轮）保证；台账 seed 依赖幂等（`:235`、`:355`）；含字面标记且引号交替的输入曾经触顶（【审计确认·high】`audit-round5-votes.json:788`） | 应由构造保证：标记是原子的，第二遍不再产生新区间。用性质测试证明；不应依赖多轮不动点。若保留迭代，触顶必须记诊断【本文建议·待确认】 |
| INV-06 | 裸换行守恒 | 裸 `\r`、`\n` 的个数与顺序不变，台账切片依赖行数守恒（`:235`、`:330`；【用户决定】D3）。换行放回按载体层级、按形态分别计数（`125a125`；`audit-round5-votes.json:1082`） | 原样保留 |
| INV-07 | 确定性，无模块级可变状态 | `:235`；`config/side-effect-doctrine.json`；HEAD 规则表冻结，正则每次新建（`audit-round8c-votes.json` RED-P4b4 泄漏视角 summary） | 原样保留；缓存只能挂在调用方实例上（4f） |
| INV-08 | 标记词表封闭 | `:325`、`:433` | 保留。`[redacted-unaligned]` 原本只服务于对齐或重放失败即关，单一版本下是否保留需要决定（Q-07） |
| INV-09 | 见证通道字节保真（W） | `content === 输入`，`contentHash === sha256(输入)`，见证路径不调用任何渲染器（`:236`） | 原样保留 |
| INV-10 | 检测与渲染分离 | 检测在拼接后的全文上运行，渲染时只清除代理字节区间（`:332`） | 原样保留 |
| INV-11 | “遮住”的口径 | 字符没有原样出现在输出的对应位置即算遮住；信息等价的情形不算泄漏，例如原文已有的标记字节、同一位置可见的分隔引号（`:238`）；偶数长度的反斜杠串是内容（`audit-round5-votes.json:1133`） | 用于推导回归样本的“应遮位置”；DIFF-04 待定 |
| INV-12 | 纯函数，报告不含正文 | `:265`、`:273`；HEAD `Redaction.ts:54-58` | 原样保留 |

---

## 6. 性能目标

### 6.1 D13 原口径（用户决定）

- 阶段 1：语料不超过 HEAD 的 2.5 倍；对抗输入不超过 8 倍，并且随输入线性增长。
- 阶段 4：对抗输入不超过 4 倍。
- 理由：热路径每一轮都会对全部历史重新脱敏（`processEvents.ts:390-431`）。阶段 4 用预过滤和实例级缓存压低开销。
- 来源：`redaction-design-2026-10-19.md:582`、`:440`、`:506`。这里的“HEAD”指 `b60a61e` 规则，即 v3（`test/redaction-floor-performance.test.ts:2`）。

### 6.2 各轮裁定（总控，均声明在 D13 范围内）

| 日期 | 裁定 | 证据 |
|---|---|---|
| 10-21 | “对抗 ≤4×”是阶段 4 的整体验收口径，在 4f 验收；4a–4e 沿用阶段 1 硬门禁（≤2.5×、≤8× 且线性），4× 只报告 | `checkpoint-2026-10-12.md:205` |
| 10-21 | 性能门禁隔离运行，失败最多重试 2 次；阈值不变 | `:211` |
| 10-22 | 4× 的验收范围扩到台账入口；台账入口断言线性、相对门面的额外开销 ≤5 个 HEAD（EXTRA_GATE），第一轮版本部分复用 | `:225`；`test/redaction-source-policy-performance.test.ts:28-40`（ADVERSARIAL_GATE=8、GROWTH_GATE=7、EXTRA_GATE=5） |
| 10-22 | 密集短凭据一类在 4b 只报告、断言线性，≤4× 在 4f 验收；不改用 `[redacted]`，不按密度合并区间 | `:228` |
| 10-22 | 底线主导形态（FLOOR_DOMINATED）在 4b 只断言线性；断言“有检测器的门面 ≤ 无检测器底线的 2 倍”；≤8× 与 ≤4× 在 4f 一并验收，结构上做不到时回报 needs-review，**不得放宽断言** | `:291` |
| 10-22 | 追踪重放在密集凭据代码行、多引号 Digest 头上超线性，“属于必须修复的缺陷，不是推迟到 4f 的倍数问题” | `:312` |
| 10-22 | `collectStructure` 越界扫描（460–707×）违反已生效的线性硬门禁，必须在 4f 前修 | `:318` |
| 10-23 | 门禁对负载敏感：计时类失败单线程隔离重跑，最多 3 次，阈值不变 | `:320` |
| 线性的量化口径 | 输入放大 4 倍，耗时放大 ≤7 倍（GROWTH_GATE） | `test/redaction-source-policy-performance.test.ts:9`、`:30` |
| 测量方法 | 改为抗负载：交错执行、best-of-N ≥5，或用 `process.cpuUsage` 计时 | RED-P4f 包说明；审计实测墙钟漂移、CPU 时间稳定（`audit-round5-votes.json:1116`） |

### 6.3 已确认的超线性与常数问题（单一版本必须不再出现）

| ID | 形态 | 结论 | 来源 |
|---|---|---|---|
| PERF-A | 冻结 v2/v3 的 `JSON_STRING`（`JSON_LITERALS`）没有起点限制：大量转义引号、又没有闭引号时平方级（每 4 倍输入耗时涨约 16 倍）；追踪重放照抄。可经截断的 JSON 工具结果载体触发 | 两票确认·high；根源在 v3 自身 | `sweep-partial.json:8`、`:205`、`:241` 起；`checkpoint-2026-10-12.md:322` |
| PERF-B | 冻结 v3 裸赋值规则放行后只跳过键名就重扫，在很长的无空白段（查询串、压缩数据）上平方级（每 4 倍约 14–17 倍） | 两票确认·medium；继承自 v3 | `sweep-partial.json:19`、`:216` |
| PERF-C | 追踪重放 `decodeLiteral` 用全文 indexOf；密集凭据代码行 4000→16000 行时从 245ms 涨到 4938ms | 总控开包 RED-P4a3（已暂停） | `checkpoint-2026-10-12.md:312`、`:317`；`audit-round8c-votes.json:750` |
| PERF-D | 单行 Digest 头带大量带引号参数时底线超线性（每翻倍涨 2.5–2.8 倍） | 范围外真实，来源是重放 | `audit-round8c-votes.json:318` |
| PERF-E | `collectStructure` 越过 JSON 行区间找引号，`'[1]\n'×N` 后接带引号文本时 460–707× | 总控判定必须修（RED-P4a4，作废） | `checkpoint-2026-10-12.md:318` |
| PERF-F | 检测器：URL 授权段未闭合的 `{` 组内密集出现“`[` + 非 ASCII 字符”时 10–14× v3（线性）；不配平回退只遮到窗口末尾，于是第 2 轮整趟重跑 | 审计确认·medium | `audit-round8c-votes.json:31` |
| PERF-G | 台账入口 provenanceRerun 路径：T3 零贡献时整轮重算，额外开销 5.2–9.0 个 HEAD；三仓 11 个真实文件按 terminal 入账走这条路径 | 审计确认·medium | `audit-round8c-votes.json:71` |
| PERF-H | 密集短凭据、`${A}` 构成的 URL 口令、mixed carrier（7–8×）：超出来自冻结版本在带标记的输出上重跑 | 裁定推迟到 4f | `checkpoint-2026-10-12.md:228`、`:291`；`audit-round8c-votes.json` RED-P4b4 性能视角 summary |
| PERF-I | I26 形态 TS 代码行（每行都有只被旧版遮住的残差，需要 3 轮）约 9–10×；链式标记行 | 审计确认·medium | `audit-round5-votes.json:805`；RED-P4f 包说明 |
| PERF-J | PEM 状态机在单物理行载体上每个停止行向前看 128 条逻辑行，超线性 | 复查驳回（4c 返工中暂停） | `checkpoint-2026-10-12.md:316` |
| PERF-K | 以前的检测器超线性：JWT 正则在无点号长串上平方回溯；url-userinfo 反复重扫 4096 字符窗口；SAS 与认证头；T3 env 在同一行连续 `KEY=` 上；URL 授权段已闭合的 `{…}` 组 | 已在 4b2–4b4、4e2 修复，形态必须进入回归 | `checkpoint-2026-10-12.md:214`、`:223`、`:290` |
| PERF-L | processEvents 对嵌套工具参数做 `JSON.stringify(…, null, 2)`，输出随深度平方增长，然后整段送进门面 | 两票确认·medium；不在引擎内，但在门面热路径上 | `sweep-partial.json:50`；`checkpoint-2026-10-12.md:323` |
| PERF-M | 证据模块三处正则回溯：`EvidenceCollector.ts` 的 FINDING_REF_RE、`evidenceFileClass.ts` 的 splitNameTokens、`EvidenceCapture.ts` 的 `/\n+$/` | 两票确认·low | `sweep-partial.json:61`、`:71`、`:82` |
| PERF-N | 未核实：`EvidenceCollector` 的 citedRanges 挤名额循环、`SEARCH_OUTPUT_LINE_RE`；`hiddenSpans` 的 placePieces 与 supersetFromAlignment（只在对齐路径上，统一后随之退出）；sourcePolicy 组没有扫描 | 未核实 | `sweep-partial.json:93`、`:103`、`:130`；`checkpoint-2026-10-12.md:324` |
| PERF-O | 见证闸门：PEM 确认路径的两个辅助正则在 1024 字符窗口内二次回溯，1 MiB 文件 6–11 s；`PEM_TRAILING_CARRIER` 线性但常数极高，约 14.6 s CPU/MiB | 审计确认·low（`b4ace47`）；排查观察 | `audit-round5-votes.json:958`；`sweep-partial.json:114` |
| PERF-P | 深度 4000 的缩进 JSON 让门面与 v3 都在冻结代码处栈溢出（RangeError），继承自 v3 | 排查附带观察，未单独投票 | `sweep-partial.json:122` |

### 6.4 单一版本下应有的目标【本文建议·待确认】

1. **线性是硬门禁**，覆盖第 6.3 节全部形态族以及原阶段 1 的三族：输入放大 4 倍，CPU 时间放大 ≤7 倍。门面、台账入口、见证闸门三个入口都要满足。理由：线性门禁已由用户决定 D13 规定，总控两次裁定“超线性是必须修复的缺陷”。
2. **倍数上限沿用 D13 的最终值**：语料 ≤2.5×、对抗 ≤4×，台账入口同口径。理由：
   - 各轮实测中，检测器自身只占 v3 的 0.06–0.9×，超出部分来自底线（`audit-round8c-votes.json` RED-P4b4 两份审计 summary；`:155`）；
   - 单一版本没有四版重跑，没有结构性理由超过 4×；
   - 原 EXTRA_GATE=5 是为多版本复用设的。单一版本下，台账入口只比门面多 T3 扫描，额外开销应当更小。具体数值待定。
3. **比较对象需要重新定义**（Q-04）。D13 的“×HEAD”指的是 `b60a61e`，而 b60a61e 不能再留在仓库里。可选做法：
   - (a) 一次性测出 v3 与某个仓内参照工作量（例如对同一文本做一遍线性扫描）的比值，记在台账历史备注里，门禁对参照工作量断言；
   - (b) 只断言线性，加上对固定语料的绝对 CPU 预算（受机器差异影响）；
   - (c) 只在设计期于仓外对 git 历史做一次性对比报告，仓内只断言线性。
   
   三者都不需要在仓库里保留旧代码。
4. **热路径**：processEvents 的 LLM 输入事件做实例级 LRU 缓存，键为 sha256(文本) 加引擎策略 id，容量有上限，记命中与淘汰的 debug 计数。另有关键字预过滤快路径，并需要性质测试证明它不改变输出。这两项是【设计已批准】`:491-492` 与 RED-P4f 包说明第 2、3 条。单一版本下，“预过滤在四个基线上恒等”的证明义务改为“在本引擎与回归样本上恒等”。
5. **不递归到栈溢出**（PERF-P）；超长输入可以降级为保守遮蔽，但必须线性并记诊断（参考【设计已批准】`:595` 的“超长文本退化为行级底线，并记诊断”）。
6. 证据模块与 processEvents 的超线性（PERF-L、PERF-M）不属于脱敏引擎本身。它们是否并入统一重构的范围需要确认（Q-09）。在 HEAD 上，它们与 4f、RED-P1b 的文件冲突，原定排在 4f 之后（`checkpoint-2026-10-12.md:323`）。

---

## 7. 可观测性

| ID | 要求 | 来源 |
|---|---|---|
| OBS-01 | 引擎是纯函数，诊断通过 report 返回，只含计数与种类，不含正文 | 【设计已批准】`:265`、`:273`；`Redaction.ts:54-58` |
| OBS-02 | 失败即关、降级、跳过的路径必须在生产中产生日志或诊断事件，并能区分触发条件与所选路径。目前门面丢弃 report，这些路径在生产中没有日志 | 仓库规则（`AlembicAgent/CLAUDE.md` 技术与代码规则）；【审计确认】lead（`audit-round5-votes.json:736`）；【总控裁定】RED-P1b 包说明 |
| OBS-03 | 接入点：台账 `#transform`（经 Authority 注入带 report 的 redactor；失败即关类记 warn，补遮类记 debug，带条目 id、tool、file、计数，限流）；processEvents 投影（按运行限流） | 【总控裁定】RED-P1b 包说明（`workflows/run20-args.json`） |
| OBS-04 | 诊断结果状态必须真实：provenanceRerun 没有追加任何遮蔽，却被记成 “appended redaction”，这是确认的缺陷；报告需要能区分“补跑无贡献” | 【审计确认·low】`audit-round8c-votes.json:91` |
| OBS-05 | 不允许静默跳过：方案名后接带引号的凭据时 `credentialRunEnd` 返回空，没有任何诊断计数 | 【backlog】`audit-round8c-votes.json:195` |
| OBS-06 | 循环台账路径的内容变换诊断：条目 id、file、tool、原长度、存储长度、规则种类，限流，不含正文 | 【设计已批准】`:351`；已落地（`audit-round4-votes.json:2089` summary） |
| OBS-07 | 见证闸门拒绝时记 warn，只带 reason、kind、ruleId、文件路径、字节数，不含正文；最好能区分单行判定与按行判定 | `audit-round5-votes.json` RED-P3a summary；`audit-round6-votes.json` RED-P3a2 leadsTriage |
| OBS-08 | 诊断可以带 terminal 条目的 `context.file`（来自命令 token），已接受；877 条诊断中原文出现 0 次 | `audit-round8c-votes.json:517` 附近；RED-P4e2 性能视角 leadsTriage |
| OBS-09 | 提交说明必须写明：可见行为变化（逐条）、台账哈希影响、在途条目一次性 stale 的比例与自愈路径、storeConfigHash 的处理、可见证文件数的变化。审计已反复确认“提交说明缺项”（P-01：`d0462bf`、`dbc078f`、`e6ce049`、`bf72957`、`26a3a2b`） | 【用户决定】L5-P04“提交说明写明台账哈希兼容影响”；【设计已批准】`:407`；【总控裁定】`checkpoint-2026-10-12.md:215`；`audit-round5-votes.json:822`、`audit-round6-votes.json:171` |
| OBS-10 | 诊断事件种类会变：单一版本下，对齐与重放类事件（unaligned-line、replay mismatch、skeleton-fallback、fixpoint-cap 等）大部分消失；检测器类事件（unbalanced-fallback、truncated、quote-continuation-limit、prefilter-skip 等）保留 | 【HEAD 事实】`Redaction.ts:54-58`；`detectors.ts:117-132` |

---

## 8. 台账与宿主契约

| ID | 要求 | 来源 |
|---|---|---|
| CON-01 | `redactDeveloperText(text: string): string` 签名不变；HEAD 上有 14 个调用点（第 2 节） | 【设计已批准】`:376` |
| CON-02 | 不从任何 index 或 package exports 转出；`config/layer-contract.json:80` 把 processEvents 的运行时导入限定为 `Redaction.ts`；公开面保持签名快照的当前值（15/415），不得改变 | 【设计已批准】`:376-377`；【HEAD 事实】；`checkpoint-2026-10-12.md:302` 把“15/451”改为“以签名快照当前值为准” |
| CON-03 | 内部入口保留：带 report、带来源上下文、测试期的逐字符来源（provenance）。provenance 是回归样本位置 oracle 的必要接口 | 【HEAD 事实】`Redaction.ts:60-92`；【本文建议】 |
| CON-04 | 脱敏输出就是台账哈希规范：`#transform` 依次做脱敏、截断到 8000、sha256。输出一变，在途的带 range 条目就会一次性判 stale，经 `EVIDENCE_STALE` 自愈；提交说明写明比例 | 【用户决定】L5-P04；【设计已批准】`:198`、`:340`、`:534-540`；`EvidenceLedgerStore.ts:513-531` |
| CON-05 | 不新增 `EvidenceEntryDraft`/`EvidenceEntry` 字段，不加 redactor 版本字段 | 【用户决定】L5-P04“不引入 redactor 版本字段”；【设计已批准】`:354` |
| CON-06 | storeConfigHash 的标签保持 `'redact-developer-text-v1'`，只在阶段 3 与宿主信任登记一起轮换一次。续跑的严格会话被 `expectedPolicyHash` 固定。已知债务：默认 capture 的实际策略已经变了，标签没变 | 【用户决定】D6；`ProductionEvidenceLedgerAuthority.ts:505`；`audit-round8c-votes.json:521` |
| CON-07 | freshness：同一 runtime 内用 HMAC 原文摘要；跨 runtime、跨进程与 seed 条目退回脱敏哈希（D4 已接受这一边界）。摘要表没有淘汰策略，长寿 runtime 会持续增长，交终审判定 | 【用户决定】D4；`78c3e89`（`checkpoint-2026-10-12.md:305`） |
| CON-08 | evidence.get 对非 secret-bearing、带 range、fresh 的 code.read 条目回读原文并标 `verbatim: true`；否则返回存储内容并附 `redaction` 标注。secret-bearing 不回读、丢弃 range。遗留问题：丢掉 range 的 secret-bearing 条目没有标注；registry 描述仍写 “never touches the file system” | 【用户决定】D4；【设计已批准】`:343-349`；`audit-round4-votes.json:2165`；`checkpoint-2026-10-12.md:305`(c) |
| CON-09 | `recipeProductionAdapter`：coreCode 含 `[redacted` 标记时记 `copied-redacted-evidence` 诊断，不扩充公开枚举 | 【设计已批准】`:350`；已落地 |
| CON-10 | 见证 profile：不脱敏、不截断，单文件 1 MiB 上限，UTF-8 往返校验，闸门只用 T1 子集（前缀 token、JWT、带正文的 PEM），只拒绝不改写；路径 `.asd/evidence-witness/<runId>/` | 【用户决定】D5；`b4ace47`、`26a3a2b` |
| CON-11 | **需求冲突，待裁决**：设计 4.5 节规定“W 默认 capture（不带 profile）：不变（宿主切换到见证 profile 之前沿用现状）”。RED-P4e2 的包说明要求“为默认 profile 注入带上下文的 redactor”。结果是 `ForgotPassword.tsx`、`credentials.ts` 一类按名称归为 secret-bearing 的源码文件，在宿主严格链上被每值遮蔽，抛 `STRICT_SEMANTIC_REVIEW_LEDGER_PROJECTION_MISMATCH`。审计以“包说明要求如此”判推翻，但跨仓影响属实 | 【设计已批准】`:308`；【总控裁定】RED-P4e2 包说明（`workflows/run24-args.json`）；`audit-round8c-votes.json:520`、`:624` |
| CON-12 | U+FFFD 规则会误拒合法 UTF-8 文件（AlembicCore 有 2 个）。推荐做法：宿主在字节层用 fatal TextDecoder 预检之后，Agent 去掉 U+FFFD 近似规则，与宿主切换同批 | 【待用户/总控决定】`checkpoint-2026-10-12.md:202`、`:266` |
| CON-13 | 宿主经 `file:` 链接加载 dist，改动要重新构建才生效；宿主与 Dashboard 不解析 `[redacted` 标记，宿主代码不用改 | 【设计已批准】`:552-554`；【HEAD 事实】Alembic `AgentRunProcessEvents.ts:25-27` |
| CON-14 | Core 不改代码；阶段 3 时更新 `EvidenceLedgerContract.ts:40` 的注释。跨仓阻塞：Core 快照按字典序排列 E-n，有 10 个及以上文件时严格会话必然失配，与用哪个 profile 无关 | 【设计已批准】`:555`；【审计确认·跨仓】`audit-round5-votes.json:882` |
| CON-15 | 台账加固：目录 0700、文件 0600、自忽略的 `.gitignore`、打开旧文件时 chmod | 【用户决定】D7；`EvidenceLedgerStore.ts:216-218` |
| CON-16 | 旁路通道：Agent 侧 `tool_end` 的 error 字符串经同一门面脱敏（RED-P5，未落地）；`tool_call` 的 args 与 `AgentResult.toolCalls` 的宿主出口属跨仓包。注意：fresh 时 evidence.get 回读的原文会出现在 `AgentResult.toolCalls` 里 | 【用户决定】D11；`audit-round4-votes.json:2177` |
| CON-17 | 模型通道不纳入脱敏 | 【用户决定】D12 |
| CON-18 | 带正文的合成 PEM 等夹具不得放在宿主严格见证投影会收的扩展名里（.ts/.mts/.js），改放 `.json`；新增守卫测试扫描 src/test/scripts，用见证闸门规则断言零命中 | 【总控裁定】RED-P3b 包说明；`checkpoint-2026-10-12.md:202` |
| CON-19 | 见证闸门（`witnessGate.ts`）是 T1 子集的第二份独立实现（PEM、JWT、前缀 token），与 `detectors.ts` 并存。单一版本原则是否要求两者共用一份规则数据，**不确定**，没有任何决定覆盖这一点（Q-08） | 【HEAD 事实】 |

---

## 9. 历史回归要求（回归样本数据化）【总控解读·待确认】

| ID | 要求 | 来源与说明 |
|---|---|---|
| HIS-01 | 仓库内（src 与 test）不保存、不运行任何旧版本脱敏代码 | 【用户决定】2026-10-23；测试侧的范围属总控解读（OLD-05） |
| HIS-02 | 在仓库外（`tmp/` 或台账）一次性推导回归样本：用 `git show <rev>:src/agent/utils/Redaction.ts` 取 `246055e`、`1b394ce`、`d113986`、`b60a61e` 四个版本，对样本输入计算每版遮住的位置，按 INV-11 的口径取并集。只存“输入 + 应遮位置（或区间）”，可以附各版本标签供备注使用，不存旧代码。推导脚本是否存入台账，待确认 | 【总控解读】`decisions.md:328`；四个版本都在 git 历史中（第 2 节） |
| HIS-03 | 样本来源（建议全部纳入）：①`catalog.json` 的 151 + 24 条；②设计 3.2 节的新发现与阶段 1 回归清单（`:421`）；③第三至八轮审计确认主张中的全部输入，以及复查里的攻击输入；④第 3.4 节 backlog 写法的现状记录；⑤第 6.3 节各性能形态族（作为性能回归，不需要位置）；⑥模糊语料（语法网格 ≥48,000、对抗 ≥40,000、载体三明治约 3,300，固定种子，`:427-430`）。⑥ 是全量存位置还是只存固定子集，**不确定**：体积与审阅成本都要评估 | 【设计已批准】`:420-438`；【本文建议】 |
| HIS-04 | 差异清单是数据：每条包含 id、样本、少遮或多遮的位置、理由、批准依据（决定编号或用户确认记录）。机械门禁：新版本遮蔽 ⊇ 样本期望 − 已批准差异，否则阻塞 | 【总控解读】；对应原“门禁与复查口径”的第一行（`:520`） |
| HIS-05 | 规则表正反例在构建期强制校验：正例中秘密的任何不短于 4 字符的片段都不得出现在输出里；反例逐字保留。校验必须针对传入的规则本身（审计发现反例分支实际跑的是默认表，以推翻结案，但属实） | 【设计已批准】`:297`、`:497`；`audit-round8c-votes.json` RED-P4b4 误伤视角（validateDetectorTable） |
| HIS-06 | 生成器 G 的判据来自生成器自身的元数据，不调用被测实现，也不再调用旧版本。原要求“若某个基线遮住的秘密不在 G 的凭据位置上，报 G 缺维度”，改为在 HIS-02 推导时一次性核对 | 【设计已批准】`:498`；单一版本下的改写见 OLD-09 |
| HIS-07 | 变异测试：放宽型变异体必须被杀死。审计发现 10 个放宽变异体（JWT 左边界、AWS 字符集与长度、SAS 前导字符、截断最短长度、Google 长度、Authorization/Cookie 左边界、Set-Cookie 只取第一对）能通过全部测试。按推翻结案，原因是这属于测试强度，不是行为缺陷。但统一引擎的测试应当覆盖这些边界 | `audit-round8c-votes.json:377`；【本文建议】 |
| HIS-08 | 误伤棘轮：原口径是按指纹统计改写行，报告 old→new、HEAD→new、上一版→new 三个方向，新增的改写行必须能归到某条已批准规则的正例（`:501`）。单一版本下改为：相对样本期望、相对上一发布快照（存为数据）两个方向 | 【设计已批准】；【本文建议】 |
| HIS-09 | 全部秘密示例都是带 `SYNTHETIC` 标记的合成值；夹具用 `.json`（CON-18）；台账文件不得包含本机绝对路径、用户名或密钥 | 【设计已批准】`:19`；工作区规则 |
| HIS-10 | 历史规则备注存入台账：每个版本的规则、合成标记（附录 C）、各版本已知的泄漏与误伤、各轮复查的结论 | 【用户决定】“历史信息作为备注和文件保存”；按 `checkpoint-2026-10-12.md:329`，计划产出 `redaction-history-notes-2026-10-23.md` |
| HIS-11 | 三仓真实语料报告：改写的文件数和行数、与上一发布不同的文件数、在途 stale 比例、可见证文件数、耗时。原参考值：1,154 个文件，改写 47 个文件/114 行，与 HEAD 不同 34 个，可见证文件 759→757 | 【设计已批准】`:438`；`d0462bf` 实测（`checkpoint-2026-10-12.md:200`；`audit-round5-votes.json:701` 附近） |

---

## 10. 在单一版本下自然失效或需要重新解释的旧要求

| ID | 旧要求 | 来源 | 单一版本下的处理 |
|---|---|---|---|
| OLD-01 | 不变量 S 的运行时形态（对齐并集补遮、追踪重放位置并集、运行时自检“重放文本 === 冻结原版输出”、失败时按行 `[redacted-unaligned]`） | D1；`:232`、`:251`、`:488` | 失效，改由 INV-01 与 HIS 承载 |
| OLD-02 | 冻结副本 `frozenBaselines.ts`（v0–v3，“禁止修改”）、`trackedReplay.ts`、`hiddenSpans.ts`、legacyFloor 对齐路径与 `applyAlignmentFloor`（运行时本就不可达） | `:266-271`；`sweep-partial.json:12` | 退出代码库 |
| OLD-03 | 待决问题第 18 条（冻结版本的平方级扫描，选项 A/B/C） | `decisions.md:311` | 已由用户决定宣布失效（`decisions.md:328`）；PERF-A、PERF-B 的形态转为新引擎的线性回归族 |
| OLD-04 | RED-P4a4（重放线性化）、RED-P4a3 的重放部分、RED-P4c/RED-P4e3 的半成品、run20 的剩余包 | `checkpoint-2026-10-12.md:327-328` | 不再启动；其中的需求（PEM 状态机、SEC-15、RED-P5、RED-P1b）并入统一设计 |
| OLD-05 | 测试期的旧版本：`test/fixtures/redaction-baselines/*.ts`（与 git blob 逐字节相同）、`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`、`assertNoLegacyRegression`、blob 校验与黄金摘要（`test/redaction-legacy-floor.test.ts:186-230`）、`redaction-differential-safety.test.ts`、唯一字符精确 oracle、对齐器变异测试 | `:424-435` | 按总控解读同样属于“代码库里的多版本”，应当退出，由 HIS 数据代替。**待用户确认** |
| OLD-06 | D2“接受阶段 1 在仍走脱敏的出口里恢复历史误伤” | D2；`:571` | 阶段划分消失。D2 的实质是“按 S 不存在既不回退、又不恢复误伤的纯规则方案”，它在单一版本下仍然成立（第 4.3 节）。哪些历史误伤可以修，按第 4.4 节逐条确认 |
| OLD-07 | D3 的阶段口径（阶段 1 严格、阶段 4 放回） | D3 | 取最终态：JSON 载体内放回，并收紧到真正的 JSON 载体（FP-07） |
| OLD-08 | ZE-1 作为“渲染时对 S 的已批准例外”（R(2)），需要在 oracle 中登记豁免位置 | D9；RED-P5 包说明 | 保留批准；形式改为规则的一部分，并进入差异清单（DIFF-02） |
| OLD-09 | 生成器 G 的“基线遮住、G 无此位置则报缺维度”；预过滤要证明“四个基线在这类文本上恒等” | `:491`、`:498` | 改为推导时一次性核对（HIS-06）；预过滤的证明对象换成本引擎与样本（6.4 第 4 条） |
| OLD-10 | 门面层不变量 A 的“保留级联触发前缀”取舍 | `checkpoint-2026-10-12.md:225`、`:291`；`audit-round8c-votes.json:165` | 失效：级联来自冻结版本在标记上的再匹配。单一版本应直接满足 A |
| OLD-11 | 性能“×HEAD（b60a61e）”的参照对象；FLOOR_DOMINATED、DEFERRED_TO_4F、EXTRA_GATE=5 等为多版本设的分组与额度 | 第 6.2 节 | 参照物重新定义（Q-04）；这些分组失去存在理由，相关形态并入统一的线性与倍数门禁 |
| OLD-12 | 复查口径：“任一基线遮住、新版没遮住的字符出现在出口里 → 阻塞”；“各版本都漏的新写法 → 不阻塞，进 backlog” | `:520`、`:525` | 第一条改为对样本的机械判定（HIS-04）；第二条改为：规则声明范围内的写法露出算缺陷，范围外进 backlog |
| OLD-13 | 阶段与发布节奏（D14：阶段 1 单独、立即发布）；阶段 4 拆 6 个小包 | D14；`:495` | 阶段失效，由迁移计划重新规划；D14“先堵泄漏”的方向保留 |
| OLD-14 | “Redaction.ts 规则代码一行不改”“现有实现改为内部函数 redactWithCurrentRules” | `:265`、`:413` | 失效 |
| OLD-15 | `[redacted-unaligned]` 的用途（对齐或重放失败即关） | `:325` | 用途消失；保留与否是可见文本与哈希问题（Q-07） |
| OLD-16 | 设计中的“16 个调用点”“15/451” | `:58`、`:377` | 已过时：14 个调用点，15/415（第 2 节） |
| OLD-17 | `EvidenceLedgerBoundary` 测试扩到 `utils/redaction/`（禁止引用 Pcv） | `:379`；`test/EvidenceLedgerBoundary.test.ts:32` | 保留，目录随新结构调整 |

---

## 11. 待用户或总控确认的问题

| # | 问题 | 依据 |
|---|---|---|
| Q-01 | 确认总控解读：历史 = 台账备注 + 只含输入与应遮位置的回归样本；测试目录里的旧版本副本也退出（OLD-05）；推导脚本放在台账还是用后删除 | `decisions.md:328` |
| Q-02 | 第 4.4 节的差异逐条裁定，尤其是 DIFF-05：I26 类型注解等形态是否放行。这与 D9 已拒绝的 TK-1 冲突，需要用户明确是否推翻 D9 的这一部分 | D9；L5-P04；用户 10-18“误伤也要处理” |
| Q-03 | 第 4.3 节的 8 对写法：维持“泄漏面优先”，还是对其中某些对改变取舍 | `:178-189` |
| Q-04 | 性能参照物：6.4 节的 (a)、(b)、(c) 三选一，以及台账入口的额外开销额度 | D13 |
| Q-05 | CON-11：默认 profile 是否继续注入 T3（宿主严格链失败面扩大），还是只给循环台账注入，或者把宿主切换到见证 profile 列为前置 | `:308`；`audit-round8c-votes.json:520`、`:624` |
| Q-06 | storeConfigHash：统一引擎的输出变化是否仍按 D6 不轮换，标签保持 `'redact-developer-text-v1'` 直到阶段 3 | D6；`audit-round8c-votes.json:521` |
| Q-07 | `[redacted-unaligned]` 是否保留在封闭词表中；单一版本下还剩哪些失败即关场景 | OLD-15 |
| Q-08 | 见证闸门与脱敏检测器是否共用一份规则数据（CON-19） | 没有决定覆盖 |
| Q-09 | PERF-L、PERF-M（processEvents 的缩进 stringify 与证据模块的三处正则）是否纳入本次统一重构 | `checkpoint-2026-10-12.md:323` |
| Q-10 | CON-12：U+FFFD 规则的去留，以及宿主预检的批次 | `checkpoint-2026-10-12.md:202` |
| Q-11 | DIFF-04：偶数反斜杠串，以及 DIFF-12：terminal `grep -n` 的 `path:NN:` 前缀 | `audit-round5-votes.json:1133`；D8 的范围 |

---

## 附：本文使用的只读命令

```sh
git -C <workspace>/AlembicAgent rev-parse --short HEAD          # 1d03823
git -C <workspace>/AlembicAgent grep -n "redactDeveloperText" -- src
git -C <workspace>/AlembicAgent log --oneline -- src/agent/utils/Redaction.ts src/agent/utils/redaction
git -C <workspace>/AlembicAgent show b3dbe90:src/agent/runtime/AgentRuntime.ts | grep -n redactDeveloperText
git -C <workspace>/AlembicAgent grep -n -E "id: '[a-z0-9-]+'" -- src/agent/utils/redaction/detectors.ts src/agent/utils/redaction/sourcePolicy.ts
sed -n 505,531p <workspace>/AlembicAgent/src/agent/evidence/EvidenceLedgerStore.ts
grep -n "contentProfile\|createProductionEvidenceLedgerAuthority" <workspace>/Alembic/lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts
```

审计投票与排查文件按“文件:行号”引用，行号用 `grep -n -F '<主张原文片段>' <文件>` 定位。
