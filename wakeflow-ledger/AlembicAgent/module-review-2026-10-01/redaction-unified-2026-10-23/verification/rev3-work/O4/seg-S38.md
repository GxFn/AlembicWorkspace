### 3.8 封闭放行（`releases.ts`）

#### 3.8.1 总则

- **位置与公式**。放行在归并之后作用于极大段。最终遮蔽 `M = (H − D) ∪ (S − R − D)`（第 3.2 节）：
  - **D8 生产者声明放行**（`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`，函数上标 `producer: true`）组成 D，扣除声明字节上的任何区间，但只扣声明给出的逐字字节；
  - **其余放行**组成 R，只扣软区间；扣除的位置若被硬区间覆盖（包括 `pendingDifference` 补充规则的产出）则无效。
- **求值独立、与顺序无关**。全部非 D8 谓词在同一个放行前状态上求值，各自的放行位置取并集，再一次扣除：
  - 除 `rel.ze1` 外，每个非 D8 谓词只依赖原文（以及原文上一趟预计算的记号属性），不看任何区间；
  - `rel.ze1` 只看放行前的 H ∪ S，对区间反单调（区间越多，放行越少）；
  - 所以 R 与声明无关，`S − R` 可以缓存；D 每次调用按当次声明线性扣除（第 6.6 节）。
- **D8 后处理是一个独立的线性步骤**。输入：放行前硬段、`S − R` 软段、PEM 的标注候选行旁表（第 3.8.3 节）与本次声明；输出：最终 runs。缓存只存这一步之前的结果，所以缓存与声明无关。
- **每个谓词**写成数据加不超过 40 行的函数，带正例（应放行）、`mustStillMask` 同形对抗例、泄漏面分析，命中计入 `report.releases`。
- **以其他区间“已被遮住”为正向条件的放行一律不用**。
- **谓词与来源无关**；结合“非 D8 放行只扣软区间”，terminal 与 secret-bearing 来源下来源层的遮蔽不受非 D8 放行影响。
- **名单以批准为准**（第 3.7 节第 11 项）：DF 谓词有用户决定；`rel.auth-scheme` 只以默认词表 `{Basic, Bearer}` 入表【总控裁定】；DA、DB 中的谓词只在 Gate-1 批准后、按在仓批准清单入表。没有批准的谓词不进 `releases.ts`。
- **声明的读取边界**（第 3.7 节第 10 项，修正上一版“只有 `releases.ts` 能撤销遮蔽”的说法）：
  - 只有 `releases.ts` 读取 `ProducerDeclarations`；
  - 只有 `rules/pem.ts` 读取匹配上下文中的 `codeSearchGutter` 布尔量与“标注候选行”位置（由文本形态得出，不是声明）；
  - 其他匹配器拿不到声明，所以不能依据声明少产区间。`MatchContext` 不再携带整个 `declarations` 对象（第 2.3 节随之修改）。
  - 由此，相对历史减少遮蔽的 D8 通道恰好两条：(e1) `releases.ts` 中的三个 D8 谓词；(e2) PEM 的识别期排除（第 3.2 节、第 3.8.3 节）。INV-04 按此拆分。

#### 3.8.2 谓词清单

| id | 状态 | 可扣 | 谓词（封闭文法） | 可见的字节 | 泄漏面 | 必须仍遮（同形对抗例） |
|---|---|---|---|---|---|---|
| `rel.ze1` | 【用户决定】D9 | 软 | H ∪ S 的某个极大段只由 `=<>!\|&` 组成、长度 ≤3、不含任何硬区间位置，且左右相邻字符都不在 H ∪ S 中 | 运算符 | 6 种字符、长度 1–3，共 258 种取值 | `DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTH"`、`token=>SYNTH`、`password=\|SYNTH`、`JWT_SECRET=!SYNTH`、`password=<SYNTH>`；`password := "SYNTH"` 中的 `=`（DB-04 未获批时由硬补充分支产出，不释放） |
| `rel.evidence-annotation` | 【用户决定】D8 | 任意 | 文本末行 L 的起点是文首或紧跟 `\n\n`，且 L 与某条已登记标注的 `text` 逐字相等 | 该条登记的 `proxyRanges`：`[evidence] `、`E-n`、`=`、`:a-b`、`; `。路径字节不放行 | 只放行运行时生成的整数和 id | 未登记时同形末行 `[evidence] E-1=password:83920174-1` 仍遮；登记过的标注出现在文本中部或只隔一个 `\n` 时不放行；路径 `lib/secret_key.rb` 按内容判定 |
| `rel.code-search-gutter` | 【用户决定】D8（`NN: `） | 任意 | 调用方声明 `codeSearchGutter` 时，原文文首与每个裸 `\n` 之后的 `\d{1,7}: ` | 行号、`:` 与其后一个空格 | 只有数字；声明只来自台账入口对 `tool === 'code.search'` 的判断 | 未声明时同形行首仍按规则遮；裸 `\r` 之后、JSON 转义换行之后（子视图）的 `12: ` 不放行；`12345678: SYNTH` |
| `rel.source-ref` | 【用户决定】D8（sourceRefs 字段级、已解析、纯数字后缀）；可扣硬区间为【总控裁定】 | 任意 | 调用方声明 `sourceRefField`（本次输入整体是 sourceRefs 类字段的一个字符串叶子），且输入整体与 `resolvedSourceRefs` 中某条逐字相等 | 末尾 `:\d+(-\d+)?` 中的数字与 `-`；`:` 与路径按内容处理 | 只有数字 | 同一字面出现在自由文本中（非字段级调用）照常按规则处理；未声明的 `lib/secret_key.rb:10-14`；叶子比声明多一个字符 `lib/a.rb:10-14x` |
| `rel.auth-scheme` | 默认词表：【总控裁定】延续 v2/v3 E4 行为；扩展词表：【待确认】DA-01 | 软 | 认证头识别与 `hdr.authorization` 同源（第 3.4.3 节：键以 `authorization` 结尾、大小写不敏感，分隔符 `:` 或 `=`，跨行范围相同）；值的首词属于方案词表（大小写不敏感）；`authCredentialAt(凭据起点)` 返回非空（见下） | 方案词，加上方案词之后直到凭据起点的全部空白 | 封闭词表；凭据条件不成立时不放行 | `Authorization: SYNTHtoken`（无方案名）；`Authorization: Bearer`（行尾）；`Authorization: Token`（同）；`Authorization: Bearer SYNTHtok` 中的 `SYNTHtok`（由 `hdr.authorization` 硬遮） |
| `rel.line-gutter` | 【待确认】DB-01 | 软 | 行号栏连续段：至少两条相邻行带同一形态的行号栏，编号依次加一，均不超过 7 位（文法见下） | 每条行号栏的行首水平空白、行号、定界符，以及 `: `、`\| ` 形态中定界符后的那一个空格；`grep -n` 形态只放行 `:` 行号 `:`/`-`，路径不放行 | 只有数字与定界符 | 单行 `12: SYNTH`；`3: x\n9: SYNTH`；`12345678: SYNTH`；terminal 下 env 行的行号栏仍按来源层遮 |
| `rel.url-query-tail` | 【待确认】DB-02 | 软 | 记号含 `://` 与 `?`；其中前面是 `?` 或 `&` 的敏感键参数，从其值起点之后第一个“`&` 紧接 `[A-Za-z0-9_.~-]+=`”的位置到记号末尾；**减去**其后各个敏感键参数的值 | 后续参数（敏感键参数只放行 `&name=`，值不放行） | 查询值内手写的 `&` 后接 `x=` 形态的秘密 | `https://h/?password=ab&cd`；`https://h/cb?password=abSYNTH&cdSYNTH`；`password=abc&def`（不在 URL 中）；`https://h/cb?code=1&client_secret=SYNTH` 中的 `SYNTH` |
| `rel.file-line-ref` | 【待确认】DB-09（需用户明确推翻 D8 的解析前提） | 软 | 记号 `<非空白串>.<ext>:\d{1,7}(-\d{1,7})?`，后接 `:`、`-`、空白、`;`、`,` 或行尾；`ext` 属于源码与配置扩展名封闭表 | 冒号后的数字、`-` 与尾随 `:` | 数字口令赋给形如 `x/y.rb` 的键 | `secret_key: 1234-5678`、`secret_key=1234`、`SECRET_KEY.txt:abc`、`secret_key.rb:SYNTH`；`deploy/.env` 上下文中的 `lib/x.rb:83920174` |

**`rel.auth-scheme` 的凭据条件**（与 `hdr.authorization` 同源，修 R3(d)）。RU-05 在 `rules/headers.ts` 导出两个函数，`hdr.authorization` 与 `rel.auth-scheme` 都只经它们判定：

- `authValueLayout(text, headerMatch)` 返回 `{ valueStart, schemeStart, schemeEnd, credentialStart }`。`credentialStart` 由 `authSchemeEnd` 求得：方案词之后跳过空白，空白口径与第 3.4.3 节相同（水平空白；跨行只在第 3.4.3 节允许的形态内）。
- `authCredentialAt(text, credentialStart)` 返回凭据种类，或 `null`：
  - `token-run`：`credentialRun` 非空。字符集 `[A-Za-z0-9._~+/=:%@!*$-]`，`$` 之后配平的 `{…}` 整组吸收；凭据起点在同一行紧贴下一个头名时为空；跨行时下一行起点即使是头名也照样作为凭据（第 3.4.3 节）；
  - `marker`：凭据起点是一个完整标记核；
  - `quoted`：凭据起点是 k 个反斜杠加 `"` 或 `'`，引号内侧以 `token-run` 或完整标记核开头（L05b 第一遍之后的 `"[redacted-token]"` 也算）；
  - `auth-param`：`startsAuthParam` 成立（DA-01 的 `Digest` 等）。
- `hdr.authorization` 在 `token-run`、`quoted`、`auth-param` 三种情形下产出覆盖凭据的硬区间；`marker` 情形不产区间（已遮判定）；返回 `null` 时，按“只有方案词”遮方案词。`rel.auth-scheme` 只在返回非空时放行。两者用同一个函数，所以 INV-14（放行时凭据必被硬遮或本身是标记核）由构造保证，不靠两份文法保持一致。
- 由此带来的可见变化如实列出（第 8.4 节 MM-17）。以下写法在 v0–v3、H16、H32 下方案词都可见：
  - `Authorization: Bearer {{token}}`、`Authorization: Bearer <YOUR_API_TOKEN>`：凭据条件不成立，方案词被 `hdr.authorization` 硬遮，属于新增遮蔽；
  - `Authorization: Bearer $GITHUB_TOKEN`、`Bearer ${TOKEN}`：`$` 记号满足 `token-run`，方案词可见；但删除“纯引用占位跳过”之后，`$GITHUB_TOKEN` 本身会被硬遮，这也是新增遮蔽（第 3.4.3 节）。

**`rel.auth-scheme` 的默认词表与论据**（修正上一版“四版与 HEAD 都不遮”的说法）。默认词表为 `{Basic, Bearer}`，大小写不敏感。用历史版本对 `Authorization: <方案词> SYNTHETICcred123` 与 `authorization=<方案词> SYNTHETICcred123` 实测，结果如下：

| 方案词 | 冒号形态遮方案词的位 | 等号形态遮方案词的位 |
|---|---|---|
| `Basic`、`Bearer`（含 `bearer`、`BEARER`） | Hs | Ht、Hs |
| `Token`、`Digest`、`NTLM`、`HOBA`、`Mutual`、`vapid`、`DPoP` | v2、v3、H、Ht、Hs | v2、v3、H、Ht、Hs |
| `Negotiate`、`PrivateToken`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256` | v0–v3、H、Ht、Hs | v0–v3、H、Ht、Hs |

- 默认词表在 v0–v3、H 的两种形态和 Ht 的冒号形态下都不遮，所以默认放行不触及这些位上的任何历史应遮位置。
- Ht 的等号形态与 Hs 的全部形态由来源层遮住（`src.terminal-env`、`src.secret-bearing-every-value`），在新引擎里是硬区间，非 D8 放行不能扣除。所以默认词表释放的历史应遮位置为零。
- 这一点不需要批准条目，由历史门禁按上下文判定直接保证：门禁在 terminal 下判 `mask ∪ maskTerminal`，在 secret-bearing 下判 `mask ∪ maskSecret`（第 9.3 节），默认放行若释放了其中任何位置就是违例。锚点 RU06-K12 同时覆盖位 16、32、64 的样本。
- DA-01 的逐词历史位按上表第 2、3 行（第 8.2 节同步）。HEAD 另把 `Bot`、`OAuth`、`JWT`、`ApiKey`、`Key` 当方案词遮，它们不在 DA-01 的封闭表内，不放行。
- 如果默认不放行，最常见的 `Authorization: Bearer x`、`Authorization: Basic x` 会被关键字层软区间遮成 `[redacted]`，成为对最常见认证头的新增误伤，这是保留默认词表的理由。

**`rel.line-gutter` 的文法与可见字节**（修 R3(c)）：

- 行号栏形态（与第 3.5.5 节同一张表，行首可有水平空白 `[ \t]*`）：
  - G1 `\d{1,7}: `；
  - G1′ `\d{1,7}:` 紧接一个完整标记核（第一遍之后已被 HEAD 一类实现写成 `6:[redacted]` 的输入）；
  - G2 `\d{1,7}\|`，其后可有一个空格；
  - G3 `\d{1,7}\t`（`cat -n`）；
  - G4 `<非空白路径>:\d{1,7}[:-]`（`grep -n`）。
- 连续段：相邻两条行（中间不隔其他行）都带同一形态的行号栏，编号为 n、n+1；G1 与 G1′ 算同一形态。连续段长度 ≥2 时，段内每一行的行号栏都可放行。
- 判定只看原文，不看是哪条规则产出的区间。
- 可见字节包含 `: `、`| ` 形态中定界符后的那一个空格。上一版只放行“行号与 `:`”，空格留在被遮段内并被渲染吞掉，得到 `6:[redacted]`；第二遍要求 `NN: ` 带空格，认不出行号栏，就把 `6:` 也遮掉，DB-01、DB-07 自己的示例因此不幂等。

**幂等**（第 4.6 节构造要素 4 的具体化；这些用例写入 RU06-K11）：

- `5: token:\n6: SYNTHETICv`，DB-01、DB-07 获批：
  - 第一遍：悬空键分支 2 的软区间从第 2 行行号栏起点覆盖到值末尾；放行 `6: `；输出 `5: token:\n6: [redacted]`。
  - 第二遍：第 2 行按 G1 认出行号栏，与第 1 行连续；值是标记核，判为已遮；行号栏起点起的软区间扣除放行字节后只剩标记核，原样输出。两遍相同。
- 同一输入，DB-01、DB-07 未获批：第一遍输出 `5: token:\n[redacted]`；第二遍第 2 行没有行号栏，分支 2 的值是标记核，判为已遮，输出不变。
- `10: const password =\n11: getPassword();`，DB-01 获批：第一遍输出 `10: const password =\n11: [redacted]`，第二遍不变。
- `Authorization:\n  Bearer SYNTHETICtok123`：
  - 第一遍：分支 1 的软区间覆盖 `Bearer SYNTHETICtok123`，`hdr.authorization` 硬遮凭据；`rel.auth-scheme` 放行 `Bearer ` 及其后的空格；输出 `Authorization:\n  Bearer [redacted-token]`，与 v0–v3、H16、H32 相同。
  - 第二遍：凭据是标记核，`authCredentialAt` 返回 `marker`，仍放行，输出不变。
- `Authorization: Bearer "SYNTHETICtok123"`：第一遍按 L05b 输出 `Authorization: Bearer "[redacted-token]"`（历史各版都不遮这个凭据，属 MM-17）；第二遍凭据是带引号的标记核，返回 `quoted`，输出不变。

#### 3.8.3 D8 声明的端到端调用链

**类型**（第 2.3、2.5 节同步修改）：

```ts
// redactionEngine/types.ts
/** 生产者生成的标注行：text 为整行（不含前导 \n\n），proxyRanges 为行内代理字节的半开区间。 */
export interface ProducerAnnotationLine {
  readonly text: string;
  readonly proxyRanges: readonly (readonly [number, number])[];
}
export interface ProducerDeclarations {
  /** 已登记的 `[evidence]` 标注行，键为 text。 */
  readonly evidenceAnnotations?: ReadonlyMap<string, ProducerAnnotationLine>;
  /** 只由台账入口对 code.search 条目设置；DeveloperRedactor 永不设置。 */
  readonly codeSearchGutter?: boolean;
  /** 已对项目文件索引解析成功的 sourceRef 字面（规范化引用加行号后缀）。 */
  readonly resolvedSourceRefs?: ReadonlySet<string>;
  /** 本次输入整体是 sourceRefs 类字段的一个字符串叶子（字段级调用）。 */
  readonly sourceRefField?: boolean;
}
```

`DeveloperRedactor` 的声明接口改为 `declareEvidenceAnnotation(annotation: ProducerAnnotationLine)`、`declareResolvedSourceRef(ref: string)`，另加字段级入口 `redactSourceRefField(leaf: string): string`。字段级入口不走缓存（叶子短于 512 字符的缓存下限）。

**`[evidence]` 标注**：

1. `src/agent/evidence/EvidenceCapture.ts` 新增导出 `formatEvidenceAnnotation(entries)`，返回 `{ text, proxyRanges }`（与 `ProducerAnnotationLine` 结构相同，在本文件内以结构类型声明，不导入引擎）。`proxyRanges` 在拼接时直接记下：`[evidence] `、每个 `E-n`、`=`、`:start-end`、`; `。`appendEvidenceAnnotation(text, entries)`（`:545`）签名不变，改为拼接 `formatEvidenceAnnotation(entries).text`，保证两者逐字一致。不再靠解析标注行来区分固定字节与路径：路径里出现 `; E-2=` 一类字节时，解析会产生歧义。
2. `src/agent/runtime/toolPipeline/observations.ts:44`、`:52` 两处追加标注后，调用 `ctx.loopCtx.declareEvidenceAnnotation?.(annotation)`，其中 `annotation = formatEvidenceAnnotation(entries)`。
   - 这里的 `ctx` 是 `ToolExecContext`，`ctx.loopCtx` 的类型是 `LoopContext`。所以新字段加在 `src/agent/runtime/LoopContext.ts`：`LoopContextConfig` 与类上各加可选的 `declareEvidenceAnnotation`、`declareResolvedSourceRef`；同时把这两个名字加进 `src/agent/runtime/toolPipeline/contracts.ts` 中 `ToolLoopPort` 的 `Pick` 列表，保证经 `ToolPipelineContext` 访问的代码类型一致。上一版写成“`ToolPipelineContext` 上新增的字段”，类型落点不对。
   - `observations.ts` 已从 EvidenceCapture 导入 `appendEvidenceAnnotation`，新增的 `formatEvidenceAnnotation` 来自同一模块，不新增导入边；`LoopContext.ts` 对 `ProducerAnnotationLine` 只做 `import type`，按 `config/layer-contract.json` 的 `typeOnlyImportsExempt` 不构成运行时边（RU12-C6 核对）。
3. AgentRuntime 构造 LoopContext 时注入 `declareEvidenceAnnotation: (a) => developerRedactor.declareEvidenceAnnotation(a)`。没有注入的 LoopContext（例如别处构造的子上下文）不登记，只会多遮。
4. `DeveloperRedactor` 用按条数上限（缺省 4096）的 LRU 保存登记过的标注，挂在 runtime 实例上，不放模块级。
5. processEvents 的投影函数（`processEvents.ts:90、431` 等）改用实例 redactor。`redact(text)` 时把登记集合作为 `ProducerDeclarations.evidenceAnnotations` 传入。
6. 引擎在分析阶段只按**形态**标出“标注候选行”：末行以 `[evidence] E-` 开头，且起点是文首或紧跟 `\n\n`。这一步不读声明，也不放行任何字节。PEM 对候选行照常做正文判定；若这一行在声明缺席时会成为停止行，或会被块覆盖延伸进来，这部分区间写入“候选行旁表”，不进主收集器。D8 后处理时：
   - 末行与登记集合中的某条逐字相等：丢弃旁表，并扣除该条的 `proxyRanges`（`rel.evidence-annotation`）；
   - 否则把旁表并回硬段，不放行。
   
   这样 PEM 的 (e2) 排除与 D8 放行都落在后处理里，分析结果与声明无关，可以缓存。
7. 缺少声明时不放行：跨进程续跑、登记被淘汰、其他 runtime 的消息，标注照常按规则处理，只会多遮。
8. 台账内容在追加标注之前采集（`captureEvidenceFromEnvelope` 先于 `appendEvidenceAnnotation`），所以台账入口不需要这项声明。

**code.search 行号栏**：

1. 台账入口 `ProductionEvidenceLedgerAuthority.redactLedgerContent` 改调内部入口 `redactEvidenceContent(text, {tool, file}, { codeSearchGutter: tool === 'code.search' })`。代理字节来自 `EvidenceCapture.ts` 拼接内容时的 `${m.line}: `（HEAD 约 `:320`，以 `\n` 连接）。
2. `rel.code-search-gutter` 只在原文文首与裸 `\n` 之后放行 `\d{1,7}: `。`rg` 只按 `\n` 切行，`m.content` 里可以有裸 `\r`，所以不在 `\r` 之后放行。
3. PEM 的 (e2) 跳过只在同一组位置上进行（第 3.4.4 节返工点 3），这是 PEM 唯一读取 `codeSearchGutter` 的地方。台账入口不经 `DeveloperRedactor`，不进缓存。

**已解析 sourceRef**（FP-03 的落点，修正上一版指向 `collectSourceRefs` 的行号）：

1. **落点**：`src/agent/runtime/PcvNodeEvidenceRecorder.ts` 的 `normalizeSourceRefsForEvidence`（HEAD `:1941`）。成功分支是 `:1957` 的 `normalized.status === 'active' && normalized.normalizedRef`，该分支在 `:1962` 把 `` `${normalized.normalizedRef}${parsed.lineSuffix}` `` 推入结果，声明的字面就是这个串，也就是进入 summary 的规范化引用加行号后缀。
   - 上一版指向的 `:2352` 位于 `collectSourceRefs`，只做递归收集并跳过敏感键，没有任何解析。按上一版“核实无解析就不启用”的写法执行，会得出错误的否定结论，把 DF-04 误关。本版删除这条条件分支。
   - 调用链：`buildPcvNodeEvidenceSummary`（`:765`）→ `normalizePcvEvidenceSourceRefs`（`:2009`）→ `normalizeSourceRefsForEvidence`。另有 `:463`、`:602`、`:668`、`:710`、`:882`、`:902`、`:1541`、`:1576` 等调用点，都经同一函数，所以一处接线覆盖全部。
2. **回调怎样到达**：`createPcvNodeEvidence(ctx: LoopContext)`（`:366`）把 `ctx.declareResolvedSourceRef` 存进一个以 evidence 为键的 `WeakMap`，做法与 `PCV_SOURCE_REF_INDEX`（`:335`，在 `:462` 经 `attachPcvSourceRefIndex` 挂上）相同。克隆 evidence 时一并复制，做法同 `:2454`–`:2457`。成功分支取出回调并调用。
   - 阶段节点路径（`:833`，没有 LoopContext）没有回调，不声明，只会多遮。
3. **作用范围是字段级**：processEvents 的 `sanitizeDeveloperData` 递归到键名属于封闭集合 `SOURCE_REF_FIELD_NAMES = {sourceRefs, evidencePaths, outputSourceRefs}` 的字段时，其下每个字符串叶子改走 `redactor.redactSourceRefField(leaf)`，引擎以 `{ resolvedSourceRefs, sourceRefField: true }` 处理。
   - 这三个字段名就是 `normalizeSourceRefsForEvidence` 结果写入的全部 summary 字段（`evidence.sourceRefs`、`finding.sourceRefs`、`repair.evidencePaths`、`groundingLedger[].outputSourceRefs`；`referencedFiles` 只经 `addSourceRefs` 并入 `sourceRefs`）。RU-12 用源码扫描测试断言这一对应关系，今后新增字段而集合未同步时只会多遮。
   - `rel.source-ref` 不对任意文本中的子串生效。这符合 D8“字段级豁免”的范围；上一版的“片段与已声明引用逐字相等”会对该 runtime 的任何文本生效。
4. 登记集合同样是实例级 LRU（缺省 4096 条）。
5. **锚点** RU12-C7：给定一个解析成功的引用，断言回调收到 `${normalizedRef}${lineSuffix}`，且字段级叶子中的数字后缀可见；同一字面放在自由文本里、或未解析（`status !== 'active'`）时，仍按规则处理。

**缓存与声明无关**（R7，详见第 6.6 节）：缓存键只有 `sha256(text)`。缓存值是 D8 后处理之前的结果：硬段、`S − R` 软段、候选行旁表与报告计数。每次调用按当次声明做线性的 D8 后处理再渲染。登记、淘汰声明都不使缓存失效，也不会让缓存返回与无缓存不同的结果。上一版的 `declarationEpoch` 删除：生产中几乎每轮都会登记新标注，按 epoch 失效会让整份历史的缓存逐轮清空。

