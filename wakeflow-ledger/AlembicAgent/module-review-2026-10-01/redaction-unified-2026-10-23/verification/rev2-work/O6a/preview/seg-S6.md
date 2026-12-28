## 6. 性能与线性论证

### 6.1 现状与目标

| 场景 | 现行门面（U7 实测，相对 `b60a61e`） | 目标 |
|---|---|---|
| src 语料 | 2.68–2.74 倍（约 101–106 ns/字符） | ≤9 倍校准器（约 1.0 倍 v3），目标 ≤5 倍 |
| 终端语料 | 2.59–2.82 倍 | 同上 |
| 密集凭据语料 | 7.2–9.1 倍 | 同上 |
| 台账入口（terminal、secret-bearing） | 3.6–5.6 倍（语料），12–13 倍（密集） | ≤1.2 倍同输入门面 |
| v3 自身平方级的形态（Q1、Q2） | 平方级 | 线性，16 倍档 ≤100 ns/字符（校准折算后） |
| v3 几乎不做事的形态（S11） | 20–25 倍 | 绝对值 ≤100 ns/字符（校准折算后） |
| 短串（24 字符） | 5.81 µs/次 | 无触发 ≤1.5 倍、有触发 ≤6 倍同输入校准器耗时 |
| processEvents 40 轮模拟 | 260 ms | 确定性计数门禁（第 6.6 节） |

### 6.2 线性的构造性论证

记 n 为输入长度，D ≤ 8 为视图深度上限，D_eff 为实际出现的最大深度，U 为全部视图的转义单元总数（U ≤ n，第 6.3 节）。

| 阶段 | 访问次数上界 | 论证 |
|---|---|---|
| 预检、快路径 | n | 一趟 |
| 触发扫描 | 每个视图 1 次/字符；命中数 ≤ L·\|V\| | 完整转移表的 DFA；L 为自动机任一状态的输出链长度，第 3.7 节第 8 项断言 L ≤ 2 |
| 词法索引 | 每个视图 ≤4 次/字符；位置类元素 ≤ 2\|V\| 个 | 正向一趟（行、引号、记号、标记核、字面量、键字面量）；反向一趟（“下一个未配平 `}`”表、语句终点表）；JSON 校验整体一次、逐行一次（含行内从第一个 `{` 或 `[` 起配平的片段）。元素计数见下 |
| 视图 | Σ\|V\| ≤ (D_eff+1)·n | 同层区域互不重叠、解码不变长；子区域迭代器对父视图再扫一遍 |
| 键字面量解码 | Σ 字面量长 ≤ 每视图 n | 每个字面量解码一次 |
| 规则求值 | 每个视图 Σ_r c_r·\|V\| | 每个匹配器都有登记过的摊还义务（下表），由步数计量按类核对 |
| 区间映射 | O(Σ\|V\| + D_eff·U) | 视图内先归并再映射；每层两个游标（见下）。上一版写“指针从不回退”，不成立 |
| 归并 | O(n) | 按起点表一趟（硬软各一次） |
| 非 D8 放行 | O(n) | 除 `rel.ze1` 外只看原文；谓词锚定在段、行或记号上；记号属性（是否含 `://`、是否形如 `<串>.<ext>:<数字>`）在一趟扫描中按记号预计算，放行扫描用单调的记号游标查表 |
| D8 后处理 | O(n + Σ\|proxyRanges\|) | 末行与登记集合逐字比较一次；行号栏位置一趟；字段级入口整体比较一次；候选行旁表一趟并回 |
| 渲染 | O(n + 输出长)，输出 ≤ 15n + 16 | 第 6.3 节 |
| 校验 | O(n) | — |

**词法索引的元素计数**（修正上一版“合计 ≤ \|V\|”的无证断言）。把每个位置类元素记到一个字符上，每个字符至多记两次：

- 行起点记到它前面的 `\n`；标记核记到它的 `[`；END 行记到 `E`；截断说明起点记到说明的首字符；
- 未转义引号记到该引号本身；字面量的起点、终点记到开、闭引号。配对使一个引号至多是一个字面量的边界，所以一个引号字符至多记两次；
- “反斜杠串+引号”记号记到串的第一个反斜杠；键字面量记到字面量内第一个反斜杠，孤立转义区域的起点记到区域内第一个反斜杠。键字面量只在字面量内、孤立转义区域只在字面量外，所以一个反斜杠至多记两次。

上一版的反例 `"\\"` 重复，每 4 个字符产生 2 个引号、1 个记号、2 个字面量边界，共 5 个元素，在 2\|V\| 之内。

**匹配器的摊还义务**：

| 义务 | 内容 | 用在 |
|---|---|---|
| A1 命中去重 | 同一标识符的多个命中只处理一次；向后找标识符起点不越过上一个已处理标识符的终点 | `kv.*` 键提取 |
| A2 值起点跳过（同一读法） | 同一读法内，候选的值起点落在本读法已产出的区间内就跳过；配子集引理。不得按键位置跳过，否则重现 V5-1。YAML 外层读法对内层悬空键的跳过另按 A5 的引理，不属于本条 | `kv.*` 各读法、容器、PEM、T3 |
| A3 单调指针查表 | “下一个闭引号”“下一个同组转义引号”“下一个非空白”“下一个说明起点”“下一个同标签 END”“所在字面量终点”“语句终点”都在有序数组或预计算表上查；同一规则的候选按位置递增处理 | 引号值、转义引号值、切点、PEM、字面量截断、类型标注赋值 |
| A4 有界窗口加共享记忆 | 窗口内扫描要么候选不重叠，要么用共享记忆（如 `BraceResolver`）保证每个位置只解析一次 | `hdr.*` |
| A5 模式栈与分支 1 嵌套跳过 | 按缩进的模式栈，每条后代行处理一次，每层压弹各一次；落在外层块内、且自身走分支 1 的内层悬空键候选跳过；走分支 2 的内层候选不跳过，各自取下一非空行 | YAML 外层读法、`kv.dangling` |

**子集引理**（A2 的正确性）：

- **裸值 E**：设候选 i 的值起点 s_i 产出 E_i = [s_i, e_i)，候选 j 的值起点 s_j ∈ [s_i, e_i)。对任一位置 p，从 s_j 起算的花括号深度 = 从 s_i 起算的深度 − 从 s_i 到 s_j 的深度，后者 ≥0。所以使 E_i 终止的未配平 `}` 对 s_j 也未配平。其余终止条件也与起点无关：空白、引号、逗号，以及“反斜杠串+引号”记号（“奇数个反斜杠加任一字符”作为一个转义单元整体前进，起点落在单元之内时按单元起点计）。于是 e_j ≤ e_i，E_j ⊆ E_i。
- **引号值与转义引号值**：值起点落在同种（同 k、同 q）引号值内部时，两者终于同一个闭记号；字面量边界截断对两者给出同一个终点（截断按锚点所在的最内层值字面量 R 求，起点同在 R 内即同一个 R）。
- **容器**：每种读法内，括号嵌套保证内层容器 ⊆ 外层容器；四种读法各自维护 furthest 指针。
- **`'token:='.repeat(k)`、`'token='.repeat(k)+')'.repeat(m)`**：第一个候选的 E 覆盖到串尾，其后所有候选的值起点都落在它内部，全部跳过，O(n)。
- **`}` 终点**：用一次反向扫描预计算的“下一个未配平 `}`”表（前缀深度的下一个更小值），候选查表 O(1)。

**YAML 嵌套跳过引理**（A5，修正上一版“内层悬空子键一律跳过”）：

设外层候选 O 走分支 1，键所在行缩进为 c_O，其块 B_O 是其后直到第一条缩进 ≤ c_O 的非空行之前的全部行。设内层悬空键候选 I 的键行落在 B_O 内，缩进 c_I > c_O。

- **I 走分支 1**（I 的下一非空行比 c_I 更深）时跳过 I。理由：
  - I 的块 B_I 止于第一条缩进 ≤ c_I 的非空行；B_O 止于第一条缩进 ≤ c_O < c_I 的非空行，不早于前者，所以 B_I ⊆ B_O；
  - 外层模式栈到达 I 的键行时，按同一份“行 → 模式”判定压入 I 的模式（`子键:` 压映射模式，`子键: |`、`子键: >` 进块标量模式），此后对 B_I 中每一行施加的处理与 I 自己的分支 1 读法相同；
  - 所以 I 的遮蔽位置 ⊆ O 的遮蔽位置，跳过不丢遮蔽。
- **I 走分支 2**（I 的下一非空行不比 c_I 更深）时不跳过，按分支 2 遮该行的首个值。这一行可能落在 B_O 之外。实测 `password:\n  token:\nabcdefgh1234SYNTH`：v0、v1、HEAD 都遮第 3 行，而 B_O 只有第 2 行；上一版一律跳过，会在位 1、2、16、32 上回退。行号栏变体 `10: password:\n11:   token:\n12: abcdefgh1234SYNTH` 同理。
- **外层对“`子键:` 悬空、下一行不更深”的行**：外层只把它当作空值的映射行，子键保留，不压栈；该行的值由内层候选的分支 2 负责。
- **线性**：每条行只有最后一个键可能悬空，所以每行至多一个悬空候选；分支 2 的目标是它的下一非空行，所以每条非空行至多是一个候选的分支 2 目标，按“下一非空行”指针 O(1) 取得。外层读法对 B_O 的每行处理一次，被跳过的分支 1 候选不再访问 B_I。总量 O(行数 + n)。
- 第 3.5.5 节与第 9.8 节的变异体按此措辞同步：“内层跳过扩到分支 2 候选”的变异体必须被 `password:\n  token:\nabcdefgh1234SYNTH` 杀死。

**语句终点表**（类型标注赋值，按 R5 统一口径）：

- 定义：键位置 p 的语句终点 SE(p) = min（p 之后、与 p 同一括号深度的第一个 `;` 或 `,`；p 之后第一个把深度降到 p 所在深度以下的闭括号；行尾）。括号只计 `()`、`[]`、`{}`。
- **尖括号不计入深度**【总控裁定】：`<`、`>` 与比较、移位、箭头运算符同形，计入会让 `a < b` 一类表达式吞掉后文。代价是 `let token: Record<string, string> = SYNTH;` 中深度 0 的逗号结束语句，`SYNTH` 不遮。历史各版都不遮这个 `SYNTH`，所以不构成少遮，登记为已知残余（第 8.7 节）。
- 对照：`let token: { a: string; b: number } = SYNTH;` 中花括号内的 `;` 深度更深，不是终点，`SYNTH` 被遮（规则正例）。
- 算法：每行一次反向扫描，维护一个按括号深度的栈，栈顶记录“当前深度上最近的终点”。从右往左遇到闭括号时压入一层，初值为该闭括号位置；遇到开括号时弹出一层，栈空时以行尾为初值重开；遇到 `;`、`,` 时更新栈顶。SE(p) 取扫到 p 时的栈顶。每个字符入栈出栈各常数次，O(行长)。只在本视图存在 `kv.typed-declaration` 候选时构建。

**区间映射回原文**（修正第 4.1 节的单调指针写法）：

- **视图内先归并**：视图 V_d 跑完本视图规则后，先在 V_d 坐标里按起点表一趟归并出硬、软极大段。每段保留恰好覆盖它的区间中最具体的标记、是否 wrapped 与键引号位置。段两两不交、按起点递增，所以段的起点、终点合在一起严格单调。
  - 这不改变第 4.3 节的标记选择：若某个映射后的视图区间恰好覆盖根上的极大段 S，那么包含它的视图段映射后是 S 内的一个连续被遮区域，而 S 是极大段，所以该视图段与这个区间相同。反过来，没有被视图段恰好覆盖的根段，也不会被其中任何单个区间恰好覆盖。
- **每层两个游标**：对视图链上每一层 j，持有转义单元表上的入口游标 c_in[j] 与区间游标 c_sp[j]：
  - 深度优先按先序访问视图，各视图在 V_j 中的区域起点随访问顺序单调不减，所以 c_in[j] 在 V_j 的整个处理期间只前进；
  - 进入一个更深的视图时，c_sp[j] 从 c_in[j] 复制，然后在该视图的段序列上单调前进。
- **键引号位置**：wrapped 段的键引号位置不随段单调，例如一个键的值是容器、容器内又有键，内层值段的键引号可能落在前一段之前。做法是把它们按位置两趟基数排序（每趟 2^11 个桶），用第三个游标单独映射一趟，O(段数)。
- **代价**：c_in[j] 的移动 ≤ V_j 的转义单元数。c_sp[j] 为深度 k > j 的每个视图各走一遍它在 V_j 中的区域；同一深度的视图区域互不重叠，所以每个 k 至多走 V_j 的全部单元一次。对 j、k 求和，总移动 ≤ D_eff·U ≤ D_eff·n。锚点 RU04-E9 改为“步数 ≤ c·(Σ\|V\| + D_eff·U)”。

**快路径引理**：若原文无触发命中且不含 `\u`、`\/`，则任何视图都不会产生触发命中，且键字面量解码不会产生敏感键。证明：

- 子视图的字符来自原文的直通字符，或来自转义解码。可解码的转义里，`\b \f \n \r \t` 只产生控制字符，`\\` 只产生 `\`，`\"` 只产生 `"`；`\u`、`\/` 已被排除。所以子视图里相对原文新出现的字符只有控制字符、`\`、`"`。非法转义按原字节保留，不产生新字符。
- 不含这三类字符的触发词，若出现在子视图中，必然由直通字符组成，因而也出现在原文中，矛盾。
- 含这三类字符的触发词分两种：
  - 含子串 `\/` 或 `\u` 的（当前只有 `hdr.url-userinfo` 的 `:\/\/`）：子视图里的 `\` 只能来自原文的 `\\`，所以无论它出现在哪个视图，原文都含 `\/` 或 `\u`，快路径本来就不成立。第 3.7 节第 5 项据此免除它的伴随词要求。
  - 其余的（当前只有 `"data"`，只被 `src.terminal-kubectl-secret` 使用）必须声明只含字母数字的伴随触发词：该规则在命中后还要求同一文档里有 `secret`（`kind: Secret` 或 Secret 专属 type）。`secret` 只含字母，若出现在子视图中必然也出现在原文中，原文就有触发命中，不走快路径。
- 键字面量解码同理：不借 `\u`、`\/`，解码不会生成字母。
- `validateRuleTable` 按第 3.7 节第 5 项执行这两种区分，防止日后新增规则破坏这条引理。

**禁止的写法**（违反即判为缺陷，由引擎目录的静态检查测试与代码审查执行）：

- 规则代码调用全文 `indexOf`、`lastIndexOf`，或带 `lastIndex`、会越过当前区间的全局正则；只能用 `text/lexer` 提供的区间原语；
- 没有起点限制的字面量正则；
- 放行后回到键后重扫；
- 按键位置跳过候选（A5 的分支 1 嵌套跳过除外）；
- 有重叠量词、需要回溯的正则（如 `([A-Z]+)([A-Z][a-z])`、`\n+$`、`^(.+?):(\d+):`）；
- 在调用内构造 RegExp 或 DFA；
- 不动点迭代；
- 在匹配器里递归（栈深与输入相关）；
- 对同一长记号内的多个段逐个回扫整个记号（必须查预计算的记号属性表）；
- 区间映射时按区间逐个二分或回卷游标（必须用上文的两游标方案）。

### 6.3 内存上界、输出上界与输入上限

按 UTF-16 码元计，JS 字符串取 2 字节/字符（纯 Latin-1 文本 V8 用单字节串，实际减半）。最坏情况指 8 层几乎满长的嵌套载体，同时当前视图满长、转义与命中密集。

**元数据位布局**（每个起点一个 Int32，取代上一版装不下的“一张元数据 Int32”）：

| 位 | 字段 | 取值 |
|---|---|---|
| 0–2 | 标记序号 | 7 个标记 |
| 3–4 | 形态 | `bare`、`wrapped`、`wrapped-open` |
| 5 | 引号 | `"`、`'` |
| 6–12 | 规则序号 | ≤127 条规则（第 3.7 节第 8 项断言） |
| 13 | 键引号溢出标志 | — |
| 14–31 | Δ = 段起点 − 键引号原文位置 | 0 至 2^18 − 1，只对 wrapped 有意义 |

- Δ ≥ 2^18 时置溢出标志，键引号位置写入一个以起点为键的旁表。键的闭定界与值起点之间只有空白与分隔符，不同键的这段间隔互不重叠，每个键至多对应两个值起点（运算符前导值多一个），所以旁表条目 ≤ 2n/2^18，4 Mi 字符时 ≤32 条。
- 同一起点、同一最大终点上有多个区间时：标记取更具体者；wrapped 取“或”，键引号取原文位置较小者；规则序号随所取标记。全部是确定性的。
- 区间强度不占位：硬、软各用一套收集器。

**分析阶段**（同时存活）：

| 项 | 每原文字符的字节数（最坏） | 说明 |
|---|---|---|
| 原文 | 2 | — |
| 视图链上的子视图文本 | ≤16 | 一条链 ≤ D = 8 层，每层 ≤ n 字符 |
| 视图链上的转义单元映射表 | ≤8 | 每个转义单元 2 个 Int32。沿一条链，第 d 层的单元数 ≤ \|V_{d−1}\| − \|V_d\|，伸缩求和后 ≤ n |
| 当前视图的词法索引 | ≤20 | 位置类元素 ≤2\|V\| 个 Int32（8）；“下一个未配平 `}`”表（4）；语句终点表（4，惰性构建）；记号属性表（每记号一个 Int32，记号 ≤ \|V\|/2，2）；逐行 JSON 状态（每行一个 Int32，记到行内首个括号与行尾换行两个字符上，2）。处理完本视图即释放 |
| 当前视图的触发命中 | ≤8 | 每个命中打包成一个 Int32（22 位位置、10 位触发词序号），命中 ≤ L·\|V\|，L ≤ 2；随视图释放 |
| 当前子视图的区间表 | ≤16 | 按起点的最大终点与元数据，硬、软各两张 Int32；根视图直接写根收集器，不另占 |
| 根收集器 | 16 | 同上，按原文 |
| 标注候选行旁表 | ≤4 | 只在末行形如标注时存在（第 3.8.3 节），每段两个 Int32，段数 ≤ 行长/2 |
| **合计** | **≤90** | — |

**渲染阶段**（分析阶段的视图、索引、命中都已释放）：原文 2；归并时根收集器 16 加硬软极大段 ≤12（每段 3 个 Int32，硬、软各 ≤ ⌈n/2⌉ 段），归并完释放收集器；D8 后处理后的最终段 ≤6；输出 ≤30（见下）。峰值为 2 + 6 + 30 = 38，归并时为 2 + 16 + 12 = 30。

**峰值取两阶段的较大值**：≤ max(90, 38) = 90 字节/字符，不是两者相加。

**输出长度上界**（修正第 4.4 节的“≤3n”）。记 a 为被遮字符数，s 为写标记的段数，z 为零宽标记数：

`out ≤ (n − a) + Σ_seg (|标记| + q_seg + t_seg) + 10·z`

- t_seg 是段内放回的结构记号字符数。全由结构记号与标记核组成的段原样输出、不写标记，所以写标记的段里 t_seg ≤ \|seg\| − 1。规范化重出的转义换行不长于它替代的原转义序列。
- q_seg 是 wrapped 段补写的引号。键在第 d 层时补写 2·2^d 个字符，等于该键两个定界引号在原文中的字符数；每个键至多对应一个 wrapped 段，所以 Σq_seg ≤ n。
- 段两两之间至少隔一个可见字符，且每段至少 1 个字符，所以 s ≤ ⌈n/2⌉。
- 段长 <39 时，恰好覆盖它的区间不可能来自 `AIza` 规则（其区间 ≥39 字符）或深度超限（第 9 层区域在原文中远长于 25 字符），所以标记 ≤22 字符（`[redacted-private-key]`）；段长 ≥39 时标记 ≤25 字符。
- 零宽标记只出现在空引号值，每个至少占键、分隔符与两个引号共 6 个可见字符，z ≤ n/6。

合计 out ≤ n + 21·⌈n/2⌉ + 3n/39 + n + 10n/6 ≤ 15n + 16。可达的构造：PEM 正文行里被引号隔开的单字符段（第 6.4 节 E10）每 2 个输入字符输出 23 个字符，约 11.5n；YAML 块标量逐行 ` x\n` 约 4n。上一版的“≤3n”在这两种形态上都不成立。第 4.4 节同步。

**典型输入**（少转义、无嵌套）：原文 1–2；索引约 6–9（位置类元素约 0.1\|V\|，`}` 表 4，记号属性 1–2）；命中不足 1；根收集器在区间数少于 n/16 时用稀疏存储（每区间 12 字节，按起点两趟基数排序后归并），约 1；渲染期输出 1–2。合计约 10–14 字节/字符。

**输入上限 `MAX_ENGINE_CHARS = 4 Mi` 字符**：

- 最坏峰值 90 × 4,194,304 ≈ 377 MB，需要满长 8 层嵌套的对抗输入才会出现；典型约 40–60 MB。上一版按 80 字节/字符推出约 340 MB，第 13 节 QD-08 的数字同步改为 90 字节/字符、约 377 MB。
- 其中 JS 堆上的字符串（原文、视图文本、输出）分析阶段 ≤ 18n、渲染阶段 ≤ 32n 字节，4 Mi 时分别约 75 MB、134 MB。其余是类型化数组，在 V8 堆外分配，分配失败抛出可捕获的 RangeError，走 `engine-error` 骨架。
- **超限即整篇按行骨架**（保留行数），记 warn。这与 FP-08 冲突，作为显式例外交用户确认（QD-08）。理由：
  - 按行块分片会让跨块的引号值、容器、PEM 在块边界上失去上下文，可能漏遮；
  - 上游的 router 输出上限、批量读取预算、ContextWindow 截断都在此之前起作用；只有台账对整份 code.read 的写时脱敏（TRN-06）可能接近上限。RU-11 在三仓语料上统计超过 4 Mi 字符的文件数，写进提交说明。
- 局部失败（深度超限）只多遮该区域，符合 FP-08。

**门禁**（`test/redaction-engine-memory-performance.test.ts`，隔离进程）：

- 用 `process.memoryUsage().arrayBuffers` 与 `heapUsed` 的差值，对第 6.4 节载体族与 E10 的 16 倍档断言 ≤90 字节/字符；对三份语料断言 ≤24 字节/字符（辅助门禁，按 3 次取最小）。锚点 RU04-E6。
- 输出长度用确定性计数断言：E10 的 16 倍档输出 ≤ 15n + 16。
- 第 3.7 节第 8 项的容量断言（规则数、L、触发词周期）任一失败时，先重算本节再改阈值。

### 6.4 对抗测试清单

每种形态取三档规模（1×、4×、16×），并且每种都有“前面加一行会被遮的秘密”的变体，强制走渲染、结构与视图路径（S7 的教训）。形态按族编号，旧性能测试的具名形态与 sweep 记录的确切形态都映射到编号上（见本节末的迁移表）。

| 编号 | 形态（生成式） | 针对 |
|---|---|---|
| **A 载体** | | |
| A1 | S1 `'"' + '\\"ab'.repeat(k)` | Q1 |
| A2 | S2 截断的嵌套 JSON（多层 `JSON.stringify` 后截去头部） | Q3 |
| A3 | `'\\'.repeat(k)+'"'` | 起点限制 |
| A4 | 8 层嵌套中每层大量短字面量 | 深度、映射游标 |
| A5 | `'"x\\n"'.repeat(k)` | 结构换行 |
| A6 | 孤立转义片段 × k | 孤立转义区域 |
| A7 | 满长 8 层嵌套（三重、八重 `JSON.stringify`） | 深度、内存 |
| A8 | 大量含 `\u` 的键字面量 | 键字面量解码 |
| A9 | `JSON.stringify({stdout: 每行 'DB_PASSWORD=abc;x<i> token: Data<i>[1] https://u:p<i>@h/x'})` | 载体混合 |
| A10 | `JSON.stringify({stdout: 'u<i>=http://{h<i>' 以 ', ' 连接})` | 载体内未闭合 URL 花括号 |
| A11 | `'{' + '"k":"v",'.repeat(k) + '}'` | JSON 字符串密集 |
| **B 关键字** | | |
| B1 | S3 `'token:='.repeat(k)` | Q2、值起点跳过 |
| B2 | S4 长查询串 `'https://h/?' + 'a=b&'.repeat(k) + 'token=x'` | 记号属性表 |
| B3 | S5 `'&secret_key=$A'.repeat(k/2)` | 复合键 |
| B4 | S15 `'token'.repeat(k)+'=x'` | 键提取 A1 |
| B5 | `'token='.repeat(k)`、`'tokens='.repeat(k)` | 键不敏感的长串 |
| B6 | `'token=\|'.repeat(k)`、`'token:!'.repeat(k)`、`'token:\|'.repeat(k)` | 运算符开头的值 |
| B7 | `'token:x<'.repeat(k)`、`'token:A<'.repeat(k)` | 类型注解同形 |
| B8 | `'https://h/cb?'+'token_type=bearer&'.repeat(k)` | 长查询串 |
| B9 | `'https://h/usage?'+'prompt_tokens=12&completion_tokens=34&total_tokens=46&'.repeat(k)` | `*_tokens` 键 |
| B10 | `'curl https://h/x?'` + `'access_key=$AK<i>&secret_key=$SK<i>&'`（i = 0…k−1） | 复合键加引用 |
| B11 | `'secret_key=$x&'.repeat(k)` | 复合键非字面量值 |
| B12 | `'token='.repeat(k)+')'.repeat(m)`、`'token="'.repeat(k)` | E 终点、未闭合引号 |
| B13 | `'"password": ['.repeat(k)`、`` '"password": [`'.repeat(k) ``（反引号读法） | 容器读法 |
| B14 | `'a'.repeat(k)+'token=1'` | 键提取回扫 |
| B15 | `'password:\n'.repeat(k)`、`'password\n'.repeat(k)+'= x'`（键后跨行）、`'1: password:\n'.repeat(k)` | 悬空键、行号栏 |
| B16 | `"\\'password\\': \\'".repeat(k)` | 转义引号载体 |
| B17 | `'PASSWORD=='.repeat(k)` | 运算符前导值 |
| B18 | `'A_TOKEN='.repeat(k)`、`'a_token=x,'.repeat(k)`、`'e.key=t,'.repeat(k)` | 链式、逗号分隔、压缩代码 |
| B19 | `'\\"a_token=x'.repeat(k)`、`'X ' + 'TOKEN=v '.repeat(k)` | 转义引号开头、空格分隔 |
| B20 | 每行 `'JWT_SECRET=!SYNTHETIC<i>pw'` | 运算符前导值逐行 |
| B21 | `'password=SYNTHETIChunter2 ' + 'token:='.repeat(k)` | sweep 的“同行前置秘密”形态 |
| **C 结构** | | |
| C1 | S7 `'[1]\n'.repeat(k)` 后接引号文本 | Q4 |
| C2 | S14 长换行串 | 换行守恒 |
| C3 | 长行号列表块 | 行号栏 |
| C4 | `'{"a":"\\n'.repeat(k)` | D3 |
| C5 | YAML 块嵌套 k 层；YAML 内层块标量链 | 模式栈 |
| C6 | `'password:\n' + '  token:\n'.repeat(k)` | A5 分支 2 内层候选 |
| C7 | 未闭合容器 | furthest 指针 |
| C8 | 每行一个 `let token: T, a = (b, c) = d;` | 语句终点表 |
| **D 格式与头部** | | |
| D1 | S6 Digest 加大量带引号参数；`'Authorization: Digest ' + 'a=b,'.repeat(k)` | auth-param |
| D2 | S8 `'a://{'.repeat(k)` | 4b 系列 |
| D3 | `'x://'+':@'.repeat(n)` | 底线主导形态 |
| D4 | S9 `'eyJ'.repeat(k)` | JWT 判定 |
| D5 | S11 `'x://u:'+'${A}'.repeat(k)+'@h'` | 配平组 |
| D6 | S12 `'Cookie: a=b\n'.repeat(k)`；`'Cookie: ' + 'a=b; '.repeat(k)`；每行 40 对的 Cookie 头 | Cookie 列表 |
| D7 | Set-Cookie 逗号折叠 × k；`'Set-Cookie: a=b\n'.repeat(k)`；`'Cookie:a=b,'.repeat(k)` | 折叠判据 |
| D8 | P1 `x://u:{` + `'[\u00a0'.repeat(k)` | P1 |
| D9 | `'sk-'.repeat(k)`、`'AIza'.repeat(k)`、`'A'.repeat(4k)` | 前缀 token |
| D10 | `Bearer` 后接长空白；`'Authorization: Bearer [redacted-token]\n'.repeat(k)` | 方案词、凭据条件 |
| D11 | 认证头近似头名：`'Authorizatio: x\n'.repeat(k)`、`'X-Authorization-Foo: '.repeat(k)` | 头名识别 |
| D12 | `'Authorization = Basic\n'.repeat(k)`；每行一个未闭合 `${`（`'Authorization: Bearer ${\n'.repeat(k)`）；同一行 `'Authorization: Bearer x${'.repeat(k)` | R4、配平组 |
| D13 | SAS：`'?sig=a&'.repeat(k)` 无 `sv`；`'sv=2020&'.repeat(k)+'sig='`；`'%26sig='.repeat(k)`；`'?sig=abcdefgh'.repeat(k)`；`'&sv=2020&sig=abcdefgh'.repeat(k)`；`'?sv=2020' + '&sig=abcdefgh'.repeat(k)` | SAS（PERF-K） |
| D14 | base64 与 base64url 的 JSON 数组（旧测试的 `base64JsonArray` 生成器） | JWT 与前缀 token 候选 |
| D15 | 链式 JWT 形段：`b64u('{"xx}')+'.'` × k；`b64u('{"a":1,}')+'.'+b64u('{"b":2,}')+'.sig '` × k | JWT 的 JSON 判定 |
| D16 | 不同反斜杠数开头的引号值：`'Authorization:Digest a=' + '\\'.repeat(i%80) + '" '`、`'Cookie:a=' + '\\'.repeat(i%80) + '" '`（i = 0…k−1） | 同组转义引号查表 |
| D17 | URL 花括号组：`'x://'+'{}'.repeat(k)+':pw@h'`、`'x://'+'{}'.repeat(k)`、`'x://{}{}{}{}:pw@h\n'.repeat(k)`、`'x://{'.repeat(k)+'}'.repeat(k)+':'+'SYNTHETIC'.repeat(k/8)` | `BraceResolver` |
| D18 | 截断的前缀 token：`'ghp_abcd...\n'.repeat(k)`、`'ghp_abcd…\n'.repeat(k)`（源码以拼接写出，避开投影守卫） | 切点 |
| D19 | 每行一个 32 位十六进制会话 cookie（真实形态对照） | 常数 |
| **E PEM** | | |
| E1 | S10 单行 JSON 载体内无 END 的 PEM | 4c 驳回原因 |
| E2 | BEGIN 后反复停止；END 在 K 行之外 | END 索引、行游标 |
| E3 | 无 BEGIN 的反复 64 列行 | 无头正文 |
| E4 | `&#10;` 载体；单引号串字面 `\n` 载体 | 逻辑行分隔 |
| E5 | `'-----BEGIN PRIVATE KEY-----\n'.repeat(k)` | 再入 |
| E6 | 块覆盖与状态机并存的长块 | 块覆盖 |
| E7 | 每段 `'// key <i>\n-----BEGIN PRIVATE KEY-----\n<正文行>\npassword: SYNTHETIC<i>'` | L-15 |
| E8 | code.search 声明下的 PEM 内容，k 行 `NN: <正文>` | 行号栏跳过 |
| E9 | 末行为登记标注、紧跟截断 PEM 的文本 × k | 标注候选行旁表 |
| E10 | BEGIN 后一行 `'MII' + 'A'.repeat(13) + '"a'.repeat(k)` | 输出上界（第 6.3 节） |
| **F 来源层** | | |
| F1 | T3a–T3m（U7 7.2） | L14、L15 |
| F2 | 超过 64 行的引号续行；`'>X-Token: v\n'.repeat(k)` | 单调指针 |
| F3 | terminal：交替的 `> Authorization: Bearer t<i>` 与 `< Set-Cookie: s=<i>; Path=/` | verbose 头 |
| F4 | terminal：`kubectl get secret -o yaml`，k 个 `k<i>: <base64>` | kubectl |
| F5 | secret-bearing：`deploy/secrets.yaml` 中 k 个未闭合引号值 | 引号续行 |
| F6 | secret-bearing：`deploy/.env` 中 k 行 `KEY_<i>=value<i>` | 每值皆遮 |
| F7 | terminal：env 输出 k 行 `SVC_TOKEN_<i>=tok<i>x` | terminal-env |
| F8 | terminal：`'machine h login u ' + 'password "x '.repeat(k)` | netrc |
| F9 | A9 在 terminal 与 secret-bearing 上下文 | 来源层叠加载体 |
| **G 标记与放行** | | |
| G1 | `'[redacted]'.repeat(k)`；`'password=[redacted] '.repeat(k)` | 原子识别、已遮判定 |
| G2 | `'if (t === null) '.repeat(k)` | `rel.ze1` |
| G3 | 连续行号栏 k 行；登记标注 × k | 放行、D8 后处理 |
| G4 | 同一长记号含多个软段：`'https://h/?'+'password=a&'.repeat(k)`、`'x.rb:1'+':password=1'.repeat(k)` | 记号属性表 |
| **H 代理对** | 交替出现的代理对与秘密 | 码点对齐 |
| **I 泵式模糊** | 从危险原子（`\"`、`\\`、`\'`、`"`、`'`、`` ` ``、关键字前缀、`=`、`:`、`://`、`{`、`[`、`$`、`-----BEGIN`、`\n`、反斜杠串、`\u0070`、大写串、非 ASCII、标记）随机拼出 u·v^k·w，k = 1/4/16；种子与规模按第 9.7 节 | 系统搜索未知的平方级形态；失败时输出最小化形态 |
| **J 深度** | 深度 4000 的缩进 JSON（不得栈溢出，PERF-P） | Q5 |

**旧性能测试的迁移表**：`test/redaction-floor-performance.test.ts` 与 `test/redaction-source-policy-performance.test.ts` 在 RU-11 删除，其中每个具名形态都迁到上表，断言改为步数线性、CPU 增长与校准折算的绝对值（第 6.5 节）。旧文件中“检测器相对无检测器底线的增量 ≤2 倍”“相对 v3 的倍数”两类断言依赖多版本底线，随底线一起退出，不迁移。

| 旧文件 | 具名形态 | 新编号 |
|---|---|---|
| floor | closed brace groups before a URL password；closed brace groups in a URL without a password；one URL with four closed brace groups per line；nested URL brace groups sharing one tail | D17 |
| floor | URL password made of many dollar-brace references | D5 |
| floor | legacy-only value on every line | B20 |
| floor | mixed carrier | A9 |
| floor | truncated PEM followed by a key | E7 |
| floor | single long eyJ run | D4 |
| floor | base64 JSON array；base64url JSON array | D14 |
| floor | dense unclosed :// { | D2 |
| floor | JSON stdout with unclosed URL braces | A10 |
| floor | dense sig= without sv=；dense sig= with sv=；one sv= and many sig= in one URL | D13 |
| floor | many unclosed dollar-brace groups in Authorization headers | D12 |
| floor | chained JWT-like segments that are not JSON；JWT-like segments with trailing-comma JSON | D15 |
| floor | one Cookie header with many short values；log lines with 40-pair Cookie headers；one short Cookie header per line | D6 |
| floor | one Digest header with many short parameters | D1 |
| floor | Digest values opened by varying backslash-quote runs；Cookie values opened by varying backslash-quote runs | D16 |
| floor | short Cookie headers glued by commas；one short Set-Cookie header per line | D7 |
| floor | truncated prefixed tokens, one per line；truncated prefixed tokens with an ellipsis | D18 |
| floor | session cookie per line (realistic control) | D19 |
| source-policy | chained KEY=；comma separated；minified js | B18 |
| source-policy | legacy-only value on every line；mixed carrier；truncated PEM followed by a key | B20、A9、E7 |
| source-policy | curl -v headers | F3 |
| source-policy | kubectl get secret -o yaml | F4 |
| source-policy | secrets.yaml with open quotes | F5 |
| source-policy | .env file | F6 |
| source-policy | env dump | F7 |
| source-policy | mixed carrier (terminal)；mixed carrier (secret-bearing) | F9 |
| source-policy | escaped quote leads；spaced env pairs | B19 |
| source-policy | netrc quoted passwords | F8 |
| source-policy | json strings | A11 |
| sweep 记录 | `token:=`；`token:A<`；`token:!`、`token:\|`；`&secret_key=$A`；`secret_key=$x&`；`tokens=`；`token=\|`；`token:x<`；`token_type=bearer&` 查询串；`*_tokens` 查询串；`curl …access_key=$AK0&secret_key=$SK0&…`；同行前置 `password=hunter2 ` | B1、B7、B6、B3、B11、B5、B6、B7、B8、B9、B10、B21 |

锚点 RU06-K5（B 族）、RU05-F4（D 族）、RU07-P2（E 族）、RU08-S4（F 族）都按本表编号引用，并要求迁移表中映射到本族的每个旧形态都在本族门禁里出现。

**上游与旁路形态**（RU-08、RU-14）：

- `splitNameTokens` 手写分词：仓内只留线性锚点（`'A'.repeat(k)+'a'`、`'Aa'.repeat(k)`、`'_'.repeat(k)` 三档）和“输入 → 分词结果”的数据表（取自 sweep 复测者的样本，规则正反例口径）。与原正则的逐例等价核对（sweep 复测者的 2,013 例，加 10,000 个随机生成的文件名）是一次性 `tmp/` 脚本，结果记入台账，不作为仓内测试【总控裁定】。锚点 RU08-S7。
- 三个未核实项，RU-14 先用步数与规模增长探针核实：
  - `EvidenceCollector` 的 `citedRanges` 是否 O(A²)；
  - `EvidenceCollector` 的 `#addCodeSnippet` 是否 O(A²)；
  - `EvidenceLedgerStore.stats()` 是否每次落账全量遍历。
  
  核实为超线性就在 RU-14 修，并加对应门禁；核实不成立就把探针结果写进回填并结项，不留未处置的项。锚点 RU14-T3。

### 6.5 门禁口径（D13 重述，QD-07）

D13 的分母 `b60a61e` 以后不留在仓库里，而且它在 Q1、Q2 上自身就是平方级、在 S11 上又几乎什么都不做，所以口径需要改写。**本节是对用户决定 D13 的改写提议，必须由用户确认。**

| 门禁 | 口径 | 阈值 |
|---|---|---|
| 主：步数线性 | 测试期 `StepMeter`，按原语计数（每次转移、每次索引访问、每次游标前进、每次输出写入各 1 步），不逐字符插桩；生产实例为 undefined | 每种形态三档：`steps(4n)/steps(n) ≤ 4.2`；`steps/n ≤ K(D_eff) = (D_eff + 1)·c + D_eff`，c 在 RU-04 标定，上限 8（原型实测 3.0–3.3）；第二项是区间映射的游标移动 |
| 次：CPU 增长 | `process.cpuUsage`，交错执行取最小值，隔离单进程，文件以 `-performance` 结尾 | 每 4 倍输入耗时增长 ≤6 |
| 语料吞吐 | src、terminal、密集凭据三份语料，按同进程测得的中性校准器折算：全文 `matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)` 计数 | 门面 ≤9× 校准器（U6 实测 v3 约为校准器的 9.2–9.6 倍）；目标 ≤5× |
| 台账入口 | 相对同一输入的门面 | ≤1.2× |
| 短串 | 24 字符，按同输入校准器折算 | 无触发 ≤1.5×；有触发 ≤6× |
| 对抗绝对值 | 16 倍档，按校准器折算为 ns/字符 | ≤100 ns/字符 |
| 历史记录 | 迁移验收时在仓外用 `git show b60a61e:src/agent/utils/Redaction.ts` 一次性测相对 v3 的倍数，写进台账历史备注 | 只记录，不进测试 |

- 计时类门禁沿用【总控裁定】2026-10-23：失败时单线程隔离重跑，最多 3 次，阈值不变。
- **生产不做确认轮**（QD-12）只在两件事都成立之后才算数：第 4.6 节的幂等引理覆盖 R3(a)–(e) 列出的全部形态（PEM 族硬段的逐行渲染与块覆盖内的字面转义换行、结构载体转义换行的层级公式、行号栏与方案词的可见字节、裸值 E 的转义单元、转义引号值闭定界被吞时的未闭合读法），并且每种形态都有对应的性质测试与回归用例（RU06-K11、RU07-P5 等）。在此之前和之后，`DeveloperRedactor` 都保留约 1/64 的确定性抽样观测（第 4.6 节）。抽样运行约占有改动文本的 1.6%，计入语料门禁的测量；`DeveloperRedactor` 路径单独测一份。

### 6.6 processEvents 热路径缓存

- **归属**：`DeveloperRedactor` 由 AgentRuntime 实例持有，作为参数注入 processEvents 的投影函数，不放模块级（side-effect doctrine）。processEvents 仍只导入 `Redaction.ts`，`config/layer-contract.json:80` 不用改。台账入口与字段级 sourceRef 入口不走缓存。
- **键**：只有 `sha256(text)` 的十六进制。规则指纹是进程常量，记在报告里，不进键。声明不进键【总控裁定】。不用原文作 Map 键：V8 对长度 ≥16384 的等长字符串哈希退化，按条目数平方增长（U7 5.3）。
- **值**：引擎在 D8 后处理之前的结果：
  - 硬极大段与 `S − R` 软极大段（每段 3 个 Int32，按起点有序）；
  - 标注候选行旁表（只在末行形如标注时存在，第 3.8.3 节）；
  - 报告的计数（不含 D8 放行计数）。
  
  可选附带一份“最近一次渲染结果及其 D8 状态”，D8 状态只有三种：无候选行、候选行已登记、候选行未登记。这是对同一函数的记忆，不改变键，也不影响结果。
- **每次调用**：
  - 命中时，算出本次的 D8 状态（末行与登记集合逐字比较一次）。若与附带结果的状态相同，直接返回；否则对缓存的段做 D8 后处理（第 3.8.1 节），再渲染，并更新附带结果。两步都是 O(n)，与计算 sha256 同阶。
  - 未命中时，完整运行引擎并存入。
  - observer 回调按缓存的计数加本次的 D8 放行计数重放，保证限流日志口径一致。
  - 生产期幂等抽样只在未命中时进行。
- **为什么不再用 `declarationEpoch`**：每次证据采集都会登记一条新标注（`observations.ts:44`、`:52`），而 processEvents 每次 LLM 调用都会把全部历史重新脱敏（`processEvents.ts:106` 经 `formatDeveloperVisibleMessage`，`:424`–`:431`）。按 epoch 失效时，几乎每轮都会清空整份历史的缓存，热路径的缓存在主要的生产形态下基本无效。已批准 D13 正是以“实例级缓存压低开销”作为阶段 4 的手段。
- **容量**：按权重计，权重 = 文本长度 + 附带渲染结果的长度 + 段表的 Int32 个数，缺省 8 Mi。Map 插入序实现 LRU，命中时删后重插。低于 512 字符的文本不进缓存。段表每个 Int32 占 4 字节、附带结果每字符 2 字节，文本本身不存，所以最坏约 4 字节/单位，约 34 MB。
- **计数**：命中、未命中、淘汰、附带结果命中各自计数，记 debug。
- **门禁**（`test/developer-redactor-cache.test.ts`，锚点 RU12-C1、RU12-C2）：
  - C1：40 轮模拟，声明集合稳定时，引擎分析累计处理的字符数 ≤ 去重后字符总量的 1.1 倍。
  - C1′：同一模拟中每轮登记一条新标注（生产形态），分析累计字符同样 ≤ 去重总量的 1.1 倍；D8 后处理与渲染的累计步数 ≤ c × Σ每轮投影字符；每一轮的输出与关闭缓存、同一声明下的输出逐字相同。
  - C1″：某条标注被 LRU 淘汰后，含该标注的文本恢复为未声明的遮蔽，与无缓存逐字相同。
  - C2：等长 32,000 字符 800 条建表线性。
  - 墙钟只作隔离运行的辅助记录。
  - 迁移计划 RU-12 的 A12-2（“缓存按 epoch 失效”）由 C1′、C1″ 取代。
- **真正线性**：摘要缓存下每轮仍要对全部历史算一次哈希、做一次 D8 后处理与渲染，总量随轮数平方增长，只是常数很小。真正线性需要在消息入库时记住开发者可见文本，要改消息存储，不在本次范围，登记 backlog。

### 6.7 上游放大器（同批修，QD-26(b)）

| 项 | 修法 | 包 |
|---|---|---|
| `stringifyDeveloperData` 缩进输出随深度平方增长（Q5） | 改为紧凑序列化（去掉 `null, 2`） | RU-12 |
| `sanitizeDeveloperData` 无深度上限（栈溢出） | 超过 64 层写 `[depth-limited]` 占位文本（不是脱敏标记，不进词表），记事件 | RU-12 |
| `evidenceFileClass.splitNameTokens` 回溯（Q6） | 手写分词，在原文件里改；RU-11 随文件移动。等价核对见第 6.4 节，为一次性 `tmp/` 脚本 | RU-08 |
| `EvidenceCollector` 的 `FINDING_REF_RE`、`SEARCH_OUTPUT_LINE_RE`，`EvidenceCapture` 的 `/\n+$/`（Q7） | 手写线性扫描。与原正则的逐例等价核对是一次性 `tmp/` 脚本，结果记台账；仓内只留“输入 → 期望”的正反例 | RU-14 |
| `citedRanges`、`#addCodeSnippet`、`stats()`（三个未核实项） | 先探针核实，成立则修 | RU-14 |
| 台账一次采集脱敏两次 | `append` 直接返回变换事实，省掉 `describeContentTransformation` 的二次脱敏 | RU-14 |
| `projectLlmOutput` 叶子与整段各脱敏一次 | 引擎幂等，保留；只是常数倍，由缓存吸收 | — |

---

