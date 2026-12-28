### 3.6 来源层

`rules/source.ts` 从 `sourcePolicy.ts:461-1325` 移植，统一改用词法原语，删除各扫描器自带的切行、闭引号、行尾查找。来源层区间是硬区间，不受非 D8 放行扣除（第 3.2 节）。

| id | scope | 触发 | 保持 | 本次补修（都在规则自身声明的形态内） |
|---|---|---|---|---|
| `src.secret-bearing-every-value` | secret-bearing | 无（常开） | 键值行、YAML 块与悬空、序列项、多行引号续行、JSON 行内字符串与原子值、code.search 的 `NN: ` 前缀跳过 | SEC-15 八种（RED-P4e3）；L13：HCL heredoc、YAML plain 多行续行；JSON 原子值按 `wrapped` 渲染 |
| `src.terminal-env` | terminal | 10 个敏感词（子串，M08 取舍不变） | 行首前缀取到物理行尾；行内取到空白；引号值 | L14：csh `setenv K V`；前导 `[ { :`；行内 `$'..'`（与第 3.5.4 节共享原语）；反斜杠续行；引号续行用单调指针遮到闭引号或文末 |
| `src.terminal-verbose-header` | terminal | `auth`、`cookie`、`token`、`api-key`、`secret`、`session`、`password`、`credential` | `>`、`<` 头行整值遮 | L15：由敏感词驱动，`>X-Session-Id:` 无空格也遮；折叠续行 |
| `src.terminal-kubectl-secret` | terminal | `data:`、`stringdata:`、`"data"`（伴随 `secret`，第 3.3 节） | `data:`、`stringData:` 下子键的值；前提 `kind: Secret` 或 Secret 专属 type | L16：flow 映射；`last-applied-configuration` 注解里的 JSON；`-o json` |
| `src.netrc` | terminal、secret-bearing | `machine`、`password` | `password <tok>` 跨行 | netrc `default` 条目 |

**与关键字层共用的口径**：

- 字符口径与第 3.5 节相同：空白 = ECMAScript `\s`，行终止含 U+2028、U+2029，“取到行尾”的读法止于物理行尾（下一个 `\n`、`\r` 或文末）。HEAD 的 T3 扫描器按 `\n` 切行，物理行尾保证终点不早于 Ht、Hs（实测 Ht 对 `export TOKEN=abc def` 后接 U+2028 再接 `SYNTH…` 整段遮）。
- `$'..'`、“反斜杠串+引号”记号、定界补并（第 3.5.3、3.5.4 节）由同一套词法原语提供，来源层不另写一份；“行内取到空白”的读法按裸值 E 的单元规则前进，不在转义空白、转义逗号处停（与第 3.5.3 节同一幂等理由）。
- **字面量边界截断**（第 4.1 节）对来源层的引号值、引号续行、行首前缀取到行尾、头行整值与 netrc 跨行读法同样生效。HEAD 的来源层会越过字面量终点：实测 terminal 上下文下 `{"stdout":"export MONKEY='abc","exit":0}` 被 Ht 遮到文末（关键字层不认 `MONKEY`，越界只来自 `src.terminal-env`），H 原样。截断造成的这部分少遮列为 DB-17e（判据见第 4.1 节 DB-17 表），未获批时由补充规则 `src.retain-literal-overrun`（`pendingDifference: ['DB-17e']`，硬区间，【总控裁定】R2）产出被截掉的部分，获批时删除整条规则。同一输入在 Hs 上保持合法 JSON（`{"stdout":"[redacted]","exit":[redacted]}`），说明 secret-bearing 的 JSON 行内处理本身不越界；判据成立时补充规则在 secret-bearing 下同样产出，只会多遮。

暂停补丁 `tmp/review-patches/RED-P4e3-paused.*` 里的三条 T3 修补，在 RU-08 审阅后吸收；不能复用的部分按上表重写。

**移植差分的验证方式**（【总控裁定】R1）：新 T3 区间 ⊇ HEAD `sourcePolicy` 区间的逐例比对（原锚点 S6）改为一次性 tmp 脚本，在 catalog、G 与三仓语料上运行，结果与差异条目记入台账；仓内只留规则 fixture 的正反例（`test/fixtures/redaction-rules/src.*.json`）与 RU08-S3 列出的形态。

**V6-3 与 D10 的冲突**（QD-06）：已批准设计阶段 4 测试要求 8 把 V6-3 `machine api.example.com login bot password SYNTHETICnetrc` 列为必遮，而 D10 规定 `.netrc` 写法“只在终端和 secret-bearing 来源中启用”。两条都是已批准内容，catalog 条目没有写来源。本设计的读法：V6-3 在 terminal 与 secret-bearing 上下文下断言必遮，在 unknown 上下文下按 D10 登记为已知漏遮（`known-leaks.json` 显式断言）。这个读法需用户确认；若用户要求 unknown 下也遮，就把 `src.netrc` 中“同一行有 `machine <host>` 与 `password <tok>`”的完整三元形态扩到 any。
