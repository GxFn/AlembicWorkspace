## 2. 架构与模块

本节按第二轮修订的【总控裁定】R1、R2、R3、R7、R8、R9 改写：类型去掉版本维度（`pendingDifference` 取代 `retainsHistoryFor`），视图改为后序遍历并由引擎统一做 JSON 字面量截断，引擎拆成“与声明无关的分析”和“按声明的 D8 后处理与渲染”两段，声明只在 `releases.ts` 与 `rules/pem.ts` 两处被读取。包号沿用迁移计划 RU-01 至 RU-15。

### 2.1 数据流

```
text, ctx, decl
 │
 ▼ engine.redact(text, ctx, decl)
 │
 ├─ A 分析阶段 analyze()：与声明无关，结果可缓存（第 6.6 节）
 │   0 预检：n > MAX_ENGINE_CHARS（4 Mi）→ 按行骨架（input-too-large）
 │   1 快路径：无触发命中，且无 `\u`、`\/` 转义，且本来源无常开规则 → 原样
 │   2 根视图 V0 = text
 │   3 后序处理视图（深度 ≤ 8；同一时刻只存活根到当前视图的一条链，第 4.1 节）：
 │      a 进入 V：JSON 结构扫描（整视图、每行、行内片段三类 JSON 子串）→ 每个裸 `"` 记 1 字节结构标志
 │      b 子树：可续扫的子区域迭代器 → 解码子视图 → 递归；子树交回截断事件（映射到 V 的坐标）
 │        第 9 层区域 → literal-interior 硬区间 [redacted-nested-value]（定界保留）
 │      c V 的规则：triggers.scan(V) → lexer.index(V) → 截断表 = V 的字面量 ∪ 子树事件
 │        规则子表逐条 matcher(rule, hits, ctx) → emit(区间 + 锚点)
 │        引擎按锚点统一截断（第 4.1 节）；带 overrun 标签的读法被截掉的部分，
 │        在对应差异子项待决时记到补充规则名下，作为硬区间（第 3.1 节）
 │      d V 内归并成局部段（硬、软、PEM 正文三层）→ 逐层上映进根收集器（祖先指针回卷）
 │        → 截断表上交父视图 → 释放 V 的索引与局部收集器
 │   4 根上归并：硬、软极大段；定界补并（第 3.5.3 节、第 4.4 节第 1 条）
 │   5 非 D8 放行 R：只扣软区间（rel.ze1 看 H ∪ S）→ 得到 硬段、S − R、标注候选行旁表、计数
 │
 └─ B 收尾阶段 finish()：按本次声明
     6 D8 后处理：(e1) 三个 D8 谓词扣声明的逐字字节（可扣硬区间）；
       (e2) 末行与登记逐字相等则丢弃候选行旁表，否则并回硬段（第 3.8.3 节）
     7 合成 runs → 原子标记扩展 → 段标记与形态（PEM 族段按逻辑行切片，第 4.3 节第 6 项）
     8 render：一次输出；裸换行放回；结构换行第 d 层写 2^(d−1) 个反斜杠加 n 或 r；
       wrapped 引号按键所在层级 d 写 (2^d − 1) 个反斜杠加引号；PEM 分隔记号原样放回；
       边界吸附只作防御（现行规则表下计数应为 0）
     9 verify：裸换行序列相等，否则骨架（newline-mismatch）
     10 report：只含计数与种类，不含正文
```

- 分析阶段读到的唯一一项“声明”是 `codeSearchGutter`（PEM 识别期的行号栏跳过）。它只由台账入口对 code.search 条目设置，台账入口不经缓存，`DeveloperRedactor` 永不设置它，所以缓存键不必包含它（第 2.5 节）。
- 步骤 3c 中的截断由引擎统一执行，匹配器只交出锚点，不能自行决定是否截断（第 4.1 节第 5 项）。

### 2.2 文件级模块划分

新代码放在新目录 `src/agent/utils/redactionEngine/`，不建 index，不从任何包出口转出（K2）。目录名不带版本号。旧目录 `src/agent/utils/redaction/` 在切换提交 RU-11 里整体删除；RU-03 起由过渡钉住测试按 sha256 钉住（第 9.10 节、第 11 节）。

| 文件 | 职责 | 允许导入 | 来源 | 估算行数 |
|---|---|---|---|---|
| `src/agent/utils/Redaction.ts` | 门面：签名不变的 4 个入口；`createDeveloperRedactor`（摘要 LRU、声明登记、字段级入口、观测、抽样）；`isSensitiveKeyName` | `redactionEngine/{engine,types,sourceClass}`、`redactionEngine/rules/keys` | 现门面改写 | 300 |
| `vocabulary.ts` | 封闭标记词表、标记核识别、标记优先级 | 无 | `render.ts:72-129`、`hiddenSpans.ts:25-35` 合并 | 90 |
| `types.ts` | 公共类型：视图、区间初始化、段元数据、分析结果、规则上下文、声明、报告、事件 | `vocabulary` | 新 | 280 |
| `sourceClass.ts` | 来源分类（纯函数加数据表），RU-11 由 `src/agent/evidence/evidenceFileClass.ts` 原样移入（QD-26(a)） | `node:path` | 移动，不改语义（RU-08 先原地改 `splitNameTokens`） | 342（不计入合计） |
| `text/triggers.ts` | 由规则表触发词生成 Aho-Corasick 自动机（小写 ASCII 完整转移表），一趟扫描；命中打包为 Int32（第 6.3 节） | `types` | U7 原型 | 160 |
| `text/lexer.ts` | 视图词法索引：字符口径原语（`isSpace`、`isLineTerminator`、`isHorizontalSpace`、`physicalLineEnd`，与 ECMAScript `\s` 逐码元等价）；行起点、裸引号、“反斜杠串 + 引号”记号（按反斜杠数与引号种类分组，附“下一个反斜杠数更少的同种记号”前缀最小表）、标记核、键字面量局部候选（相邻未转义 `"` 之间）；“下一个未配平 `}`”表；语句终点表与类型标注赋值的语句终点表（口径见第 3.5.6 节）；每个位置所在的最内层 JSON 字面量编号与父链；转义单元识别（奇数反斜杠加任一字符为一个单元） | `types`、`vocabulary`、`text/jsonShape` | 新；吸收 `detectors.ts` 的位置索引、`sourcePolicy.ts` 的切行与闭引号查找 | 780 |
| `text/notices.ts` | 截断说明的固定文法表（从生产者源码逐字抄录）与切点判定，按需构建索引；文末切点跟随 QD-11 | `types` | `detectors.ts:259-326` 改写 | 120 |
| `text/views.ts` | 载体视图：宽松 JSON 字符串解码、转义单元映射表、可续扫的子区域迭代器、后序遍历、视图内归并后逐层上映（祖先指针回卷）、截断事件上交、根上的结构记号表（每原文字符 1 字节，含 PEM 分隔记号的保留值） | `types`、`text/lexer`、`text/jsonShape` | `trackedReplay.ts:49-170`、`:254-319`（带 RED-P4a3 修法）、`:1075-1226`（带 RED-P4a4 修法） | 520 |
| `text/jsonShape.ts` | 三类 JSON 子串（整视图、整行、行内从第一个 `{` 或 `[` 起配平的片段，片段扫描每行复位引号状态）；RFC 8259 严格校验（显式栈）；字符串记号的角色；JSON 键的成员值区间；每个裸引号 1 字节结构标志 | 无 | `detectors.ts:1571-1655` 推广 | 260 |
| `text/producerBytes.ts` | 生产者字节的**位置与形态**判定：code.search 行号栏位置（根视图文首或裸 `\n` 之后的 `\d{1,7}: `）；标注候选行形态（末行以 `[evidence] E-` 开头，起点为文首或紧跟 `\n\n`）。只看文本，不读声明 | 无 | 新 | 60 |
| `rules/types.ts` | `RuleSpec`、`Matcher`、`MatchContext`、`PemContext` | `types` | 新 | 120 |
| `rules/keys.ts` | 敏感键词典（数据）、文本键分类器（后缀模式）、元数据键分类器（子串模式）、线性分词 | 无 | v3 `classifyKey`、processEvents 与 PCV 的子串规则，加 T2 | 200 |
| `rules/assignment.ts` | 关键字与赋值层：赋值、键字面量解码、运算符前导值、转义引号载体、悬空键（含语句关键字判据）、YAML 块与嵌套、容器、类型标注赋值、命令行；补充规则 `kv.sep.retain`、`kv.dangling.retain`、`kv.retain-literal-overrun` | `rules/keys`、`text/*`、`rules/types` | v0–v3 R5–R12，加 T2 | 940 |
| `rules/format.ts` | 格式层：数据驱动的前缀 token（含 PF-1 词首扩展，【待确认】）、JWT、Bearer；闸门参数（`gateParams`，缺省值逐项抄录现行闸门，R8） | `text/*`、`rules/types` | `detectors.ts` 前缀与 JWT 部分；`witnessGate.ts:384-582` 的参数 | 400 |
| `rules/headers.ts` | 认证头（头名以 `authorization` 结尾、`=` 形态、跨行形态 X/Y）、Cookie（含 Set-Cookie 逗号折叠）、URL userinfo、Azure SAS；导出 `authValueLayout`、`authCredentialAt`、`AUTH_SCHEME_WORDS`；补充规则 `hdr.url-userinfo.retain-overrun`、`hdr.authorization.retain-overrun` | `text/*`、`rules/types` | `detectors.ts:1720-2570` 移植并修补 | 1,020 |
| `rules/pem.ts` | PEM 状态机（6 子句）与 `pem.block-cover`（自身文法，按逻辑行片产出；`pendingDifference: ['DB-08','DB-18a','DB-18b','DB-18c']`）；分隔记号登记；(e2) 识别期排除 | `text/*`（含 `text/producerBytes`）、`rules/types` | 暂停补丁 `pemStateMachine.ts` 返工；v3 R13 只作来源备注 | 900 |
| `rules/source.ts` | 来源层五类扫描器；补充规则 `src.retain-literal-overrun` | `text/*`、`rules/types` | `sourcePolicy.ts:116-1423` 移植并补修 | 990 |
| `rules/table.ts` | 唯一规则表：汇总各族，按来源预分子表，计算指纹，`overrun` 标签到补充规则的归属表，`validateRuleTable`（第 3.7 节 11 项中的静态部分） | `rules/*` | 新 | 320 |
| `rules/gate.ts` | 见证闸门判定 `findWitnessFormatHit`：只判定、不渲染；参数与规则 id 逐项等于现行闸门（R8） | `rules/table` | 取代 `witnessGate.ts:384-582` 的规则表 | 140 |
| `releases.ts` | 非 D8 放行谓词（第 3.8.2 节）；D8 后处理（三个 D8 谓词与候选行旁表的去留） | `text/*`（含 `text/producerBytes`）、`types` | ZE-1（D9）、代理字节（D8），加获批条目 | 340 |
| `merge.ts` | 三层收集器（硬、软、PEM 正文）与 1 字节元数据、稀疏旁表；视图内与根上归并；定界补并；原子标记扩展；段标记与形态选择（PEM 族段逻辑行切片） | `types`、`vocabulary` | 新 | 260 |
| `render.ts` | 一次渲染：裸换行放回、结构换行与 wrapped 引号的层级公式、PEM 分隔记号放回、转义单元与代理对保持、边界吸附（防御） | `types`、`vocabulary`、`text/views` | 现 `render.ts` 保留部分 | 340 |
| `report.ts` | 报告累加器（只计数） | `types` | 新 | 100 |
| `meter.ts` | 测试期步数计量接缝（按原语计数；含定界补并与边界吸附计数） | `types` | 新 | 50 |
| `engine.ts` | 编排：`analyze`（缓存边界之前）与 `finish`（D8 之后）、预检、截断与补充区间归属、失败即关、测试接缝（`redactWithOrigin`、故障注入） | 以上全部 | 新 | 360 |

**合计**（按同一口径，第一轮核查 V8）：新目录与门面约 9,050 行，其中门面约 300 行；不含原样移入的 `sourceClass.ts`（342 行）。对比基数为 HEAD 的 `Redaction.ts` 加 `src/agent/utils/redaction/` 七个文件，共 10,089 行。不在两边口径内的文件：`src/agent/evidence/witnessGate.ts`（630 行）保留，RU-13 删去其中约 200 行规则表；`evidenceFileClass.ts` 原样移动。上一版写“约 7,300 行”，与表内各行之和（7,950）不符，口径也不一致；本版各行按第二轮修订新增的职责重估（截断与补充读法、后序视图、行片渲染、字符口径原语、语句关键字判据、D8 后处理），仍是估算，RU-09 回填实测值。第 0.2 节的数字随之改写。

**依赖方向固定为** `text/* ← rules/* ← engine ← 门面`。`releases`、`merge`、`render` 只依赖 `text/*`、`types`、`vocabulary`。由 `test/redaction-module-boundary.test.ts` 断言（第 3.7 节第 10 项、第 9.10 节）：

- `rules/*` 不导入 `engine`；`text/*` 不导入 `rules/*`；整个目录不导入 `src/agent/evidence/*`；
- **声明读取边界**：目录内只有 `releases.ts` 读取 `ProducerDeclarations`；只有 `rules/pem.ts` 读取 `PemContext`（`codeSearchGutter`、标注候选行、候选行旁表与分隔登记）；`engine.ts` 只负责传递。其他文件出现对这些字段的属性访问或类型导入即失败。`text/producerBytes.ts` 只判定位置与形态，不接触声明，由 `rules/pem.ts` 与 `releases.ts` 共同导入，保证 PEM 跳过的位置与 D8 释放的位置逐字相同；
- 只有 `releases.ts` 能调用区间扣除函数；只有标了 `producer` 的 D8 谓词能扣硬区间；`pendingDifference` 规则的区间不可被任何非 D8 谓词扣除（R2）；
- **过渡守护**（R9）：RU-04 起，`src/` 中除 `redactionEngine/` 自身外没有任何文件导入它；RU-03 起，`test/redaction-transition-pin.test.ts` 用 sha256 钉住 `src/agent/utils/redaction/*.ts` 与门面，窗口内禁止改动旧生产引擎。`evidenceFileClass.ts` 的移动放在 RU-11，过渡守护不需要登记例外。

**层次修正**：现在 `utils/redaction/sourcePolicy.ts` 反向依赖 `agent/evidence/evidenceFileClass.ts`（该文件只依赖 `node:path`）。RU-11 把它原样移到 `redactionEngine/sourceClass.ts`。按 HEAD `a2edf10` 上的 `git grep` 核实，运行时导入方只有 `src/agent/evidence/EvidenceCapture.ts:27`、`src/agent/evidence/EvidenceLedgerStore.ts:64` 与将被删除的 `sourcePolicy.ts:53`，测试导入方是 `test/evidence-file-class.test.ts:18`，以及 RU-08 新建的 `test/evidence-file-class-tokenizer.test.ts`；这些在同一提交里改路径，不留 shim。注释提到该文件的有三处，只改注释文字：`src/tools/runtime/handlers/evidence.ts:423`、`src/agent/evidence/EvidenceLedgerStore.ts:470`、`src/agent/evidence/EvidenceCapture.ts:11`（上一版漏列最后一处）。tools 层按 `config/layer-contract.json` 不得在运行时导入 agent 层，所以 `evidence.ts` 不新增任何导入。如果用户不希望移动文件（QD-26(a)），就保留现状，并在边界测试里登记为已知例外。

### 2.3 核心类型

```ts
// vocabulary.ts —— 封闭标记词表：文字不换（K12），按“具体程度”从高到低排列
export const MARKERS = Object.freeze([
  '[redacted-nested-value]',   // 只由深度超限的 literal-interior 区间产出；不进入 PEM 族段（第 4.3 节第 6 项）
  '[redacted-private-key]',    // 只写在 PEM 族段中与 PEM 正文层相交的逻辑行片上（第 4.3 节第 6 项、第 4.6 节）
  '[redacted-google-api-key]',
  '[redacted-api-key]',
  '[redacted-token]',
  '[redacted]',
  '[redacted-unaligned]',      // 只用于失败即关骨架（【待确认】QD-10）；已落盘内容里出现时照样按原子标记识别
] as const);
export type Marker = (typeof MARKERS)[number];
/** 文本里从 at 开始的完整标记核长度；不是标记时为 0。单源，取代 render.ts 与 hiddenSpans.ts 两份副本。 */
export function markerCoreLengthAt(text: string, at: number): number;
```

```ts
// types.ts
export type SourceClass = 'unknown' | 'terminal' | 'secret-bearing' | 'source' | 'config' | 'no-file';

/**
 * 区间强度（第 3.2 节）：
 * - 'hard'：format、pem、source 三层的产出；深度超限的 literal-interior；全部带 pendingDifference 的补充规则
 *   （不论登记在哪一层，R2）。只有 D8 能扣除其中“声明的逐字字节”。
 * - 'soft'：assignment 层其余规则的产出。releases.ts 中已批准的非 D8 谓词可扣除。
 * 强度由规则表（layer 与 pendingDifference）决定，emit 不接受强度参数。
 */
export type SpanStrength = 'hard' | 'soft';

/**
 * 渲染形态（第 4.3 节第 7 项、第 4.4 节）：
 * - 'bare'：直接写标记；
 * - 'wrapped'：值原本没有引号、但处在需要字符串的语法位置（JSON 数字、布尔、容器），写成 引号+标记+引号；
 * - 'wrapped-open'：同上但只写开引号（未闭合容器，保留截断痕迹）；
 * - 'literal-interior'：区间恰为字面量内侧，定界原样保留，直接写标记，不加引号、不带层级、不做边界吸附扩展
 *   （深度超限，第 4.1 节）。
 */
export type SpanForm = 'bare' | 'wrapped' | 'wrapped-open' | 'literal-interior';

/** 第 8 节的差异子项编号，如 'DB-04'、'DB-17c'、'DB-18b'。只出现在补充规则与 overrun 标签上。 */
export type DifferenceId = string;

export interface SpanInit {
  readonly start: number;            // 所属视图坐标
  readonly end: number;              // start === end 只允许用于空值零宽标记（第 4.3 节第 8 项）
  /** 读法的锚点（视图坐标，第 4.1 节锚点表）。引擎据此找最内层 JSON 字面量 R 并统一截断。 */
  readonly anchor: number;
  /** 候选自身的引号键字面量的起点；该字面量不作为 R，键的值读法与悬空读法不受它截断（第 4.1 节第 1 项）。 */
  readonly ownKeyLiteralAt?: number;
  /**
   * 读法被截断时，被截掉的部分属于哪个待决差异子项（'DB-17a' 至 'DB-17e'）。该子项在规则表中仍待决时，
   * 引擎把被截掉的部分记到对应补充规则名下、作为硬区间产出；子项获批后补充规则删除，被截部分丢弃（第 3.1 节）。
   */
  readonly overrun?: DifferenceId;
  readonly marker?: Marker;          // 缺省取规则声明的标记
  readonly form?: SpanForm;          // 缺省 'bare'
  /**
   * wrapped、wrapped-open 必填：键闭定界记号在本视图中的位置。引擎在 emit 时据此算出引号种类与反斜杠数
   * （第 4.3 节第 7 项），写入稀疏旁表；之后区间不再携带键引号坐标。
   */
  readonly keyQuoteAt?: number;
  /**
   * 只遮内侧的引号读法与转义引号读法：开、闭定界记号的视图区间（半开）。根上归并后，闭定界被并集覆盖
   * 而开定界未被覆盖时，把开定界并入同强度区间（“定界补并”，第 3.5.3 节、第 4.4 节第 1 条）。
   */
  readonly delims?: { readonly open: readonly [number, number]; readonly close: readonly [number, number] };
}

/**
 * 段元数据：收集器每个起点、每个局部段与极大段各 1 字节（Uint8Array），位布局见第 4.3 节第 1 项：
 *   位 0–2 标记在 MARKERS 中的序号；位 3–4 形态；位 5 引号种类（0 为 `"`，1 为 `'`）；
 *   位 6 “本起点或本段有 PEM 族区间”（按位或累积）；位 7 保留。
 * 稀疏旁表（按原文起点，只为需要的区间建条目）：
 *   - wrapped、wrapped-open 的引号反斜杠数；
 *   - 定界补并用的 (开, 闭) 定界区间；
 *   - 根结构记号表：每原文字符 1 字节，0 不是记号，1–8 为结构换行层级，另一保留值为 PEM 分隔记号。
 * 规则命中数在 emit 时计入报告，不进元数据；上一版 MappedSpan 中的 keyQuoteRawAt、ruleIndex 删除。
 * 内存口径以第 6.3 节为准。
 */
export type SegmentMeta = number;

/** 分析阶段的结果：放行前、D8 前，与声明无关，可按 sha256(text) 缓存（第 6.6 节）。 */
export interface AnalysisResult {
  readonly hard: Int32Array;                   // 硬极大段 [start, end] 序列，按起点有序
  readonly hardMeta: Uint8Array;
  readonly softMinusR: Int32Array;             // S − R：已扣除非 D8 放行的软极大段
  readonly softMeta: Uint8Array;
  /** 标注候选行旁表：候选行“未登记时才有”的停止行与块覆盖延伸区间（硬）；末行不是候选时为 null。 */
  readonly candidateLine: Int32Array | null;
  readonly annotationCandidate: { readonly start: number; readonly end: number } | null;
  readonly side: SegmentSideTables;            // 引号反斜杠数、定界对、根结构记号表
  readonly counts: ReportCounts;               // 不含 D8 放行计数
}

export type RedactionEventKind =
  | 'fast-path' | 'already-masked' | 'truncated-form'
  | 'unterminated-quote' | 'unclosed-container'
  | 'window-reject'      // 识别窗口触顶：不成为候选
  | 'window-extend'      // 值窗口触顶：遮到窗口末尾并继续
  | 'decode-lenient'     // 载体解码遇到非法转义，按原字节保留
  | 'depth-exceeded'     // 深度 > 8，产出 literal-interior
  | 'literal-clamp'      // 读法在 JSON 字面量边界处被截断（第 4.1 节）
  | 'literal-overrun'    // 被截掉的部分由待决的 DB-17 子项补充规则产出（硬）
  | 'delimiter-absorb'   // 定界补并生效
  | 'boundary-absorb'    // 渲染的边界吸附生效；现行规则表下应恒为 0，测试期断言
  | 'carrier-ambiguous'; // 多种读法都遮

export type ReleaseId =
  | 'rel.ze1' | 'rel.evidence-annotation' | 'rel.code-search-gutter' | 'rel.source-ref'
  | 'rel.auth-scheme' | 'rel.line-gutter' | 'rel.url-query-tail' | 'rel.file-line-ref';
// 名单以批准为准（第 3.7 节第 11 项）；未批准的谓词不进表。DB-03 的左边界是规则参数，不是放行，不在此列。

export type FailClosedReason = 'engine-error' | 'newline-mismatch' | 'input-too-large';

export interface RedactionReport {
  readonly fingerprint: string;
  readonly sourceClass: SourceClass;
  readonly changed: boolean;
  readonly runs: number;
  readonly maskedChars: number;
  readonly ruleHits: Readonly<Record<string, number>>;
  readonly releases: Readonly<Partial<Record<ReleaseId, number>>>;
  readonly events: Readonly<Partial<Record<RedactionEventKind, number>>>;
  readonly failClosed: FailClosedReason | null;
  readonly maxViewDepth: number;     // 深度超限时为 9
}

export interface RedactionResult { readonly text: string; readonly report: RedactionReport; }

/** 生产者生成的标注行：text 为整行（不含前导 \n\n），proxyRanges 为行内代理字节的半开区间（第 3.8.3 节）。 */
export interface ProducerAnnotationLine {
  readonly text: string;
  readonly proxyRanges: readonly (readonly [number, number])[];
}

/** 调用方声明的“生产者字节”：只在 DeveloperRedactor 与台账入口内部传递，外部输入不能构造。 */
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

/**
 * 引擎内部结果（不转出）。annotationEcho：末行与某条登记标注逐字相等时，给出渲染后的末行及其代理字节在
 * 输出中的区间，供 DeveloperRedactor 一并登记，保证第二遍时该行仍被认作已声明（前提 PF-2，第 4.6 节）。
 * 它取自输出文本，不进入 report（INV-12 不变）。
 */
export interface EngineResult extends RedactionResult {
  readonly annotationEcho: ProducerAnnotationLine | null;
}
```

```ts
// rules/types.ts
export type RuleLayer = 'format' | 'pem' | 'assignment' | 'source';

export interface RuleSpec {
  readonly id: string;                          // 'fmt.github-token'、'kv.assignment'、'kv.sep.retain'、'src.netrc' …
  readonly layer: RuleLayer;                    // 强度：assignment 产软区间，其余产硬区间；带 pendingDifference 的一律硬
  readonly scope: 'any' | readonly Exclude<SourceClass, 'unknown'>[];
  readonly marker: Marker;
  /** 触发词（小写 ASCII）。匹配器只被这些词的命中驱动。空数组只允许单一来源的常开规则与 overrun 归属规则。 */
  readonly triggers: readonly string[];
  readonly matcher: Matcher;
  readonly params?: Readonly<Record<string, unknown>>;
  /**
   * 闸门判定专用参数，与遮蔽参数分开。缺省值（正文、左右边界、JWT 确认、单行 PEM 的列分割形态、规则顺序与
   * 规则 id）逐项等于现行 witnessGate.ts，由 gate-params.json 数据表断言（R8，第 3.7 节第 7 项）；
   * 任何扩展先有决定条目，再同一提交修改。
   */
  readonly gateParams?: Readonly<Record<string, unknown>>;
  /** 规则级开关是数据，不是第二个版本；关闭必须引用决定，并把它的正例转入 known-leaks.json 显式断言。 */
  readonly enabled: true | { readonly disabled: string };
  readonly gate?: 'complete-form';              // 见证闸门子集
  /**
   * 待决差异子项编号（第 8 节），取代上一版按历史版本位命名的 retainsHistoryFor。非空时：
   * - 本规则只产硬区间，任何非 D8 放行都不能扣除（R2）；
   * - 每个编号在 fixture 的 branches 里对应一个可单独关闭的产出分支；overrun 归属规则的分支就是
   *   “被截掉的部分属于该编号”的那些读法；
   * - 某编号获批时，同一提交删除对应分支并把编号移出数组；数组为空时删除整条规则（第 3.7 节第 9 项）。
   * 只出现在补充规则上，主规则不带此字段，所以 RULE_TABLE.filter((r) => !r.pendingDifference) 只去掉补充规则，
   * 第 9.4 节据此计算“若批准将释放的位置”。
   */
  readonly pendingDifference?: readonly DifferenceId[];
  readonly provenance: string;                  // 短串，不含提交号或 blob id；详情在 fixture
}

/**
 * 只交给 layer === 'pem' 的匹配器（其他匹配器拿到 undefined），是 PEM 识别期 D8 排除（INV-04 (e2)）的唯一入口。
 * 它不携带声明集合本身：标注是否登记由 releases.ts 在 D8 后处理时决定。
 */
export interface PemContext {
  /** 台账入口对 code.search 条目声明 codeSearchGutter 时为真；只在根视图有效，子视图恒为 false。 */
  readonly codeSearchGutter: boolean;
  /** 按形态标出的标注候选行（text/producerBytes.ts）；只在根视图且末行形如标注时非空。 */
  readonly annotationCandidate: { readonly start: number; readonly end: number } | null;
  /** 候选行在“未登记”时才有的停止行与块覆盖延伸区间：写入候选行旁表，不进主收集器（第 3.8.3 节第 6 步）。 */
  readonly emitCandidateOnly: (span: SpanInit) => void;
  /** 登记 PEM 逻辑行分隔记号（非 JSON 字面转义换行、XML 字符引用），写入根结构记号表，渲染原样放回。 */
  readonly markSeparator: (start: number, end: number) => void;
}

export interface MatchContext {
  readonly view: TextView;
  readonly index: ViewIndex;
  readonly source: SourceClass;
  readonly pem?: PemContext;                    // 只有 pem 层拿得到；MatchContext 不再携带 declarations
  readonly emit: (span: SpanInit) => void;      // 强度由规则表决定，匹配器不能自选；引擎在此统一截断
  /** 截断终点查询，只用于提前停止扫描；带 overrun 标签的读法必须照常算出未截断的终点（第 4.1 节第 5 项）。 */
  readonly clampEndAt: (anchor: number, ownKeyLiteralAt?: number) => number;
  readonly event: (kind: RedactionEventKind) => void;
  readonly meter?: StepMeter;                   // 测试期；生产为 undefined
}

/** 匹配器：只读视图与索引，只经 emit 产出区间；不返回值、不抛业务异常、不持有跨调用状态。 */
export type Matcher = (rule: RuleSpec, hits: readonly TriggerHit[], ctx: MatchContext) => void;
```

### 2.4 引擎主流程

```ts
// engine.ts（示意，保留关键分支与诊断点）
export function redact(
  text: string, ctx: RedactionContext, decl: ProducerDeclarations, opts?: EngineOptions,
): EngineResult {
  const report = createReportAccumulator(ctx.sourceClass);
  try {
    // codeSearchGutter 是分析阶段唯一用到的声明；只由台账入口设置，台账入口不走缓存
    const analysis = analyze(text, ctx, { codeSearchGutter: decl.codeSearchGutter === true }, report, opts);
    if (analysis.failClosed !== null) {
      return failClosed(text, analysis.failClosed, report);          // input-too-large
    }
    return finish(text, analysis, decl, report);
  } catch (err: unknown) {
    // 纯函数不向消费方抛错（K3）：内部异常（含类型化数组分配失败的 RangeError）一律骨架
    report.errorKind(err instanceof Error ? err.name : 'non-error-throw');
    return failClosed(text, 'engine-error', report);
  }
}

/** 缓存边界之前：放行前、D8 前的分析。结果与声明集合无关（第 6.6 节）。 */
export function analyze(
  text: string, ctx: RedactionContext, pemOpts: { readonly codeSearchGutter: boolean },
  report: ReportAccumulator, opts?: EngineOptions,
): AnalysisResult & { readonly failClosed: FailClosedReason | null } {
  if (text.length > MAX_ENGINE_CHARS) {
    return analysisFailClosed('input-too-large');                  // 超大输入不做规则求值；调用方记 warn
  }
  const rules = RULES_BY_SOURCE[ctx.sourceClass];                  // 加载时冻结的子表
  if (!mayFire(text, rules)) {                                     // 无触发 && 无 \u、\/ && 无常开规则（第 6.2 节引理）
    report.event('fast-path');
    return EMPTY_ANALYSIS;
  }
  const root = createRootCollector(text.length);                   // 硬、软、PEM 正文三层，1 字节元数据，稀疏旁表
  walkViewsPostOrder(text, MAX_VIEW_DEPTH, report, root, (view, index, clampTable, local) => {
    const pem = makePemContext(view, index, pemOpts, local);       // 子视图里 codeSearchGutter 恒假、候选行为 null
    for (const rule of rules) {
      const hits = index.hitsFor(rule);
      if (hits.length > 0 || rule.triggers.length === 0) {
        rule.matcher(rule, hits, makeMatchContext(
          view, index, ctx, rule.layer === 'pem' ? pem : undefined,
          // 统一截断：起点在 R 闭引号上或之外的读法丢弃；被截部分若带待决 overrun 标签，记到补充规则名下（硬）
          (span) => emitClamped(span, rule, clampTable, local, report), report, opts));
      }
    }
  });                                                              // 视图内归并 → 逐层上映 → 截断事件上交（第 4.1 节）
  const merged = mergeRoot(root, text, report);                   // 硬软极大段；定界补并（计 delimiter-absorb）
  return applyNonProducerReleases(text, merged, report);          // R 只扣软区间；rel.ze1 看 H ∪ S
}

/** 缓存边界之后：按本次声明做 D8 后处理，再选标记、渲染、自检。线性。 */
export function finish(
  text: string, analysis: AnalysisResult, decl: ProducerDeclarations, report: ReportAccumulator,
): EngineResult {
  const runs = applyProducerDeclarations(text, analysis, decl, report); // (e1) D8 谓词扣声明字节；(e2) 候选行旁表去留
  const out = render(text, runs, analysis.side, report);               // 原子标记扩展、段标记、PEM 行片、层级公式
  if (!sameBareNewlineSequence(text, out)) {
    return failClosed(text, 'newline-mismatch', report);                // 防御：现有规则下恒不触发
  }
  return { text: out, report: report.done(out !== text), annotationEcho: echoAnnotation(runs, out, decl) };
}
```

失败即关骨架沿用 `legacyFloor.ts:506-515` 的语义：每个非空行写 `[redacted-unaligned]`，空行与换行原样，行数守恒。

`emitClamped` 的强度：`rule.layer === 'assignment' && !rule.pendingDifference` 为软，其余为硬。被截部分归属的补充规则由 `rules/table.ts` 的归属表查得（每个待决的 DB-17 子项恰有一条归属规则，`validateRuleTable` 校验）；命中计数按归属规则 id 记，所以第 9.4 节的“去掉补充规则”变体与分支消融都按规则 id 生效。

### 2.5 门面与消费方

```ts
// src/agent/utils/Redaction.ts —— 签名不变
export function redactDeveloperText(text: string): string;                         // 14 个调用点
export function redactDeveloperTextWithReport(text: string): RedactionResult;      // 报告类型改为 RedactionReport（内部契约）
export function redactDeveloperTextInContext(
  text: string, context?: { readonly tool?: string; readonly file?: string },      // 形状不变
): string;
export function redactDeveloperTextInContextWithReport(
  text: string, context?: { readonly tool?: string; readonly file?: string },
): RedactionResult;

// 新增（内部，不转出）
export interface DeveloperRedactor {
  /** 与 redactDeveloperText 在相同声明下逐字相同；声明取本实例当前登记集合。 */
  redact(text: string): string;
  /** 字段级入口：输入整体是 sourceRefs 类字段的一个字符串叶子；不走缓存（第 3.8.3 节）。 */
  redactSourceRefField(leaf: string): string;
  declareEvidenceAnnotation(annotation: ProducerAnnotationLine): void;  // 第 3.8.3 节
  declareResolvedSourceRef(ref: string): void;                          // 第 3.8.3 节
}
export function createDeveloperRedactor(options: {
  readonly observer?: (event: DeveloperRedactionDiagnostic) => void;  // 只含计数与种类
  readonly cacheChars?: number;        // 缓存权重上限，缺省 8 Mi（第 6.6 节）；0 表示关闭缓存，输出不变
  readonly declarationCapacity?: number; // 缺省 4096 条（标注与 sourceRef 各一份 LRU）
}): DeveloperRedactor;

/**
 * 键名分类，单一词典两种模式（第 3.5.8 节）：
 * - 'text'：文本规则用，后缀与复合判定；
 * - 'metadata'：processEvents 元数据与 PCV sourceRefs 用，子串判定，期望由数据表 metadata-keys.json 断言。
 */
export function isSensitiveKeyName(key: string, mode: 'text' | 'metadata'): boolean;
```

- **缓存**（R7，第 6.6 节）：键只有 `sha256(text)`；值是 `analyze` 的结果。每次调用按当次登记集合做 `finish`。登记、淘汰声明都不使缓存失效，命中与不命中的输出逐字相同（INV-16）。上一版的 `declarationEpoch` 删除。低于 512 字符的文本、台账入口、字段级入口都不走缓存。
- **声明稳定（PF-2）**：`redact` 得到 `annotationEcho` 时，把它一并登记进标注 LRU；字段级 sourceRef 同理登记输出叶子。这样第二遍对输出脱敏时，末行与叶子仍被认作已声明（第 4.6 节残余类 IZ-3）。
- 门面内部用 `sourceClass.classifyEvidenceSource({tool, file})` 求来源类别。`EvidenceRedactor` 的类型 `(text, ctx{tool, file, range}) => string`（`EvidenceLedgerStore.ts:104`）不变，所以 K11 不变。`evidence-ledger-readback.test.ts:938,942,1212` 以 `{tool…}` 直接调用这个入口，不受影响。
- 台账入口 `ProductionEvidenceLedgerAuthority.redactLedgerContent`（`:179`）改调内部的 `redactEvidenceContent(text, {tool, file}, { codeSearchGutter: tool === 'code.search' })`。这个入口不转出，不经缓存。
- **运行时接线**（RU-12，第 3.8.3 节）：
  - AgentRuntime 实例持有一个 `DeveloperRedactor`，注入 processEvents 的投影函数，并替换自身 4 处 stderr 脱敏调用（HEAD `AgentRuntime.ts:1141`、`:2239`、`:2392`、`:2436`）；HookSystem 接受可选注入（HEAD `HookSystem.ts:285`），缺省用门面。
  - `src/agent/runtime/LoopContext.ts` 的 `LoopContextConfig`（`:74`）与类（`:101`）各加可选的 `declareEvidenceAnnotation`、`declareResolvedSourceRef`，两个名字同时加进 `src/agent/runtime/toolPipeline/contracts.ts` 中 `ToolLoopPort`（`:24`）的 `Pick` 列表。AgentRuntime 构造 LoopContext 时注入；没有注入的 LoopContext 不登记，只会多遮。
  - `observations.ts:44`、`:52` 追加标注后调用 `ctx.loopCtx.declareEvidenceAnnotation?.(formatEvidenceAnnotation(entries))`；`formatEvidenceAnnotation` 与已导入的 `appendEvidenceAnnotation` 同属 `EvidenceCapture.ts`，不新增导入边。
  - PCV 经 `createPcvNodeEvidence(ctx: LoopContext)`（`PcvNodeEvidenceRecorder.ts:366`）取得 `declareResolvedSourceRef`，存入以 evidence 为键的 `WeakMap`；`normalizeSourceRefsForEvidence`（`:1941`）的成功分支（`:1957`）调用它，声明字面为 `:1962` 推入的 `${normalizedRef}${lineSuffix}`。
  - processEvents 的 `sanitizeDeveloperData` 在键名属于 `SOURCE_REF_FIELD_NAMES = {sourceRefs, evidencePaths, outputSourceRefs}` 的字段下，对字符串叶子改走 `redactSourceRefField`。
- 逐字符来源表只在 `engine.ts` 提供测试接缝 `redactWithOrigin`；门面不再导出 `…WithProvenance`。

---

