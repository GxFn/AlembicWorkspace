# 统一脱敏引擎最终设计：单一版本

- **日期**：2026-10-26（第三轮对齐）。归一决定日为 2026-10-23。
- **性质**：实施前的最终设计，供用户确认后拆包实施。本文是总控提交给用户的设计提案，不是用户决定。正文用三种标注区分权威：
  - **【用户决定】**：用户原话，或用户在选项中所选的那一项的原文（以台账记录为准，例如 D1–D14、10-18 决定、10-23 归一决定）。选项之外的扩展一律不标为用户决定；
  - **【总控裁定】**：总控已经做出的裁定，包括第二轮的 R1–R10 与第三轮的 R11–R29（见下），默认按裁定实施，用户可以推翻；
  - **【待确认】**：本设计的提议，正文写作【待确认 QD-xx】并回指第 13 节，第 13 节每项也注明正文位置。用户拍板之前，凡涉及少遮的一律按“维持遮蔽”实现。“总控解读”是对用户原话的理解，同样列入第 13 节待确认。
- **合成来源**：三份候选设计（A 安全取向，B 性能取向，C 可维护取向）和三份评审意见。以评审得分最高的 A 为安全骨架，模块与规则表结构取 C，过渡期守护与移植差分取 B。对照见附录 A。
- **修订历程**：
  - **修订轮**：完整性审查列出 21 处缺口（历史并集覆盖、已批准必遮项、D8 与硬区间、幂等反例、JSON 载体合法性、v3 PEM 覆盖、HEAD 失败即关产物、词典单源泄漏面、RED-P3b、YAML 子集引理、线性与内存论证、悬空键误伤、DA-01 默认、闸门边界、不变量表述、残余漏遮、超线性形态、误伤棘轮、拆包顺序、权威标注、RED-P4f 遗留），逐条修正，对照见附录 D。
  - **第一轮核查**：九名核查者（V1–V9）只读核对修订轮，并用冻结副本与现行门面实测。结论：21 处缺口中 8 处已修、13 处只修了一部分；另报 85 个新问题（严重 18 个、次要 67 个），集中在六处：PEM 块覆盖与幂等、JSON 载体合法性、D8 与缓存、拆包编号与 Gate-0 依赖、少遮的默认恢复被放行抵消、仓内期望带版本维度。
  - **第二轮修订**：总控作出 R1–R10 十项裁定（标【总控裁定】），各节按裁定改写。R1 仓内期望去掉版本维度；R2 补充规则产硬区间；R3 幂等的统一修法；R4 JSON 字面量截断；R5 历史覆盖的文法修补与字符口径；R6 决定项分档；R7 缓存与声明无关、FP-03 落点；R8 见证闸门默认不变；R9 缩短过渡窗口、统一包号；R10 恢复测试要求、改正必遮项计数。第一轮核查的每个条目怎样处理、写在哪里，见附录 E。第 13 节重新编号为 QD 编号，末尾附旧编号对照。
  - **第三轮对齐（本版）**：第二轮由多名负责人分段改写，拼接后发现分段之间的冲突与未落实的配合请求。总控作出 R11–R28 十八项裁定（标【总控裁定】），一致性检查之后又补 R29，本版只按裁定与配合请求对齐，已经正确的内容不重写。要点：R11 D8 第二通道 (e2) 取候选行旁表；R12 占位凭据默认 QD-19 选项 A；R13 DB-17 由四条归属规则承接五个子项；R14 1 字节段元数据并重算内存与输出上界；R15 定界补并只在 `merge.ts` 一处；R16 类型标注赋值的语句终点计入尖括号；R17 `rel.source-ref` 的默认；R18 行终止只有 `isSpace` 与 `physicalLineEnd` 两种原语；R19 转义引号值的层级终止（JSON 层级上与截断同一终点，关键字层在非 JSON 文本上凭实测保留）；R20 悬空键下一行带行号栏时产出一个软区间；R21 回退切换时追加分片的受限删除；R22 RU-03 早删整文件的前提；R23 格式层 D 组的出处；R24 摘要的代码量口径；R25 CI 与夜间工作流；R26 JSON 键的悬空成员值；R27 非候选自身的键字面量也算 R；R28 嵌入片段的转义换行不规范化；R29 来源层 `src.terminal-env` 行首前缀与 `src.secret-bearing-every-value` 的“到行尾”读法沿用 T3 只认 `\n`（对 R18 的局部例外，免于相对 Ht、Hs 少遮）。每项裁定的落点见附录 E“第三轮对齐”。第 13 节现为 QD-01 至 QD-34，开头是 Gate-0 精简清单。
- **代码基线**：AlembicAgent main `a2edf10`，行号按它核实（第 10 节）。`7aefeda` 之后的 `fb8686c`、`a2edf10` 只改 `terminalSafety.ts` 与两个终端安全测试，不涉及脱敏。七份审查报告 U1–U7 基于 `1d03823`。从 `1d03823` 到 HEAD，与脱敏有关的改动有三处：`src/agent/runtime/AgentRuntime.ts` 改了 66 行，4 处 stderr 脱敏调用的行号漂移；`src/agent/runtime/HookSystem.ts` 改了 1 行注释；`src/agent/runtime/toolPipeline/contracts.ts` 改了注释和字段。引用这三个文件时以第 10 节的行号为准，U 报告中其余行号仍有效。
- **输入**：本目录 `redaction-unified-2026-10-23/` 下的 U1（历史规则账）、U2（现行引擎机制）、U3（现行规则）、U4（消费方契约）、U5（需求汇总）、U6（测试资产与历史样本）、U7（性能与线性算法）与 `migration-plan.md`（迁移计划）；`redaction-design-2026-10-19.md`（下称“已批准设计”）、`decisions.md`、`checkpoint-2026-10-12.md`、`redaction-history-notes-2026-10-23.md`、`workflows/run20-args.json`、`workflows/run22-args.json`；第一轮核查结果与核查者的实测脚本、第二轮与第三轮各分段的实测脚本（归档位置见附录 C）。
- **编号口径**：实施包用迁移计划的 RU-01 至 RU-15，用户门写作 Gate-0（实施前裁定）、Gate-1（切换前逐条批准），验收锚点带包号前缀，例如 `RU04-E1`（第 11 节有上一版包号对照）。有意差异沿用第 8 节的 DF、DA、DB、DC、MM、BL 编号，拆分的子项加字母后缀（如 DB-06a）。待确认项用 QD 编号。幂等的残余类写作 IZ-1 至 IZ-5（第 4.6 节）。
- **路径口径**：仓内路径从仓库根写起（`src/…`、`test/…`）；台账路径写作 `<workspace>/wakeflow-ledger/…`。

---

## 0. 一页摘要

### 0.1 用户决定与总控解读

**【用户决定】2026-10-23 原话**：“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么，你没有信心完成一份更完美的版本么，历史信息作为备注和文件保存，不要再代码库里做多版本”。

**【用户决定】2026-10-18 原话**：“误伤也要处理”（`checkpoint-2026-10-12.md` 第 140 行）。同一行台账还记录了两点：用户按推荐选择先堵泄漏；先做完整的代码扫描与设计，确认后再实施。这两点是台账的记录措辞，本文不当作原话引用。

**【总控解读，待确认 QD-01】**：

- 脱敏只保留一个最新版本。代码库里（src 与 test）不再保存或运行任何旧版本。冻结副本 `frozenBaselines`、追踪重放 `trackedReplay`、与旧版本逐字符对齐的 `hiddenSpans` 和 `legacyFloor`、测试目录里的四个历史副本全部退出：test 侧在 RU-03 删除，src 侧在 RU-11 删除。两者之间有一段有限的并存窗口，见【待确认 QD-02】。
- “历史信息作为备注和文件保存”落在台账，包括历史规则备注（`redaction-history-notes-2026-10-23.md`）、推导记录与差异批准记录（附录 C）。
- 一次性从 git 历史推导回归样本，作为测试数据存入仓库。这一点是总控对“文件”一词的解读，需要用户确认。
- **仓内只存当前单一期望，不存版本**（【总控裁定】R1）：
  - 样本只存“输入（或生成器坐标）+ 应遮位置”，应遮位置按 unknown、terminal、secret-bearing 三种上下文分列；
  - 版本归属、逐版本输出、旧提交号、blob id、校准倍数只放在台账；
  - 发布时只往追加分片追加新的应遮位置，不再增加版本位。
- 新版本相对旧版本的每一处有意差异（主要是修误伤）都逐条列出交用户确认（第 8 节）。没有批准的差异一律维持遮蔽。维持遮蔽靠补充规则，补充规则产出硬区间，任何非 D8 放行都扣不掉（【总控裁定】R2）；JSON 字面量截断的五个子项由四条归属规则承接（【总控裁定】R13）。

### 0.2 设计要点

1. **一条流水线，没有底线引擎。**
   ```
   原文 → 输入上限 → 快路径 → 触发扫描 → 词法索引（含 JSON 结构扫描）
        → 载体视图（JSON 多层转义，深度 ≤ 8，子视图先行，同一时刻只保留一条视图链）
        → 规则表在每个视图上产出区间（每条规则只看本视图，彼此不串接；读法统一受 JSON 字面量边界截断，第 4.1 节）
        → 视图内归并、逐层映射回原文、根上一次归并（硬区间、软区间、PEM 正文三层）→ 定界补并 → 非 D8 放行（只扣软区间）
          ══ 以上只依赖 codeSearchGutter 一项声明（缓存路径上恒不设置），结果可以缓存（analyze）══
        → D8 后处理（候选行旁表按当次声明去留；声明放行只扣声明给出的逐字字节）
        → 标记选定 → 渲染一次 → 换行自检 → 失败即关（finish）
   ```
   版本位掩码、不动点多轮、级联触发前缀、重放共享、来源合并路径全部删除。定界补并只在根上归并之后、非 D8 放行之前做一次，渲染阶段不做定界吸附（【总控裁定】R15）。

   代码量（【总控裁定】R24）：按同一口径，现行脱敏源码是 10,089 行（门面加 `src/agent/utils/redaction/` 七个文件），新模块估算约 9,050 行，不含原样移入的 `sourceClass.ts`（342 行）；`witnessGate.ts`（630 行）保留，RU-13 删去其中约 200 行规则表（第 2.2 节，RU-09 回填实测值）。统一版本的收益是单一语义、单一期望和可证明的性质（线性、幂等、载体合法），不是代码量。

2. **规则只有一张表。** 以下各层都写成同一种 `RuleSpec`：
   - 格式层：原 T1 的 14 条加修补；
   - PEM：状态机加块覆盖，块覆盖按自身文法、按逻辑行片产出；
   - 关键字与赋值层：取代 v0–v3 的关键字规则，补上从未开工的 T2；
   - 来源层：原 T3 的 5 条；
   - 见证闸门子集：参数与现行 `witnessGate.ts` 逐字相同（【总控裁定】R8）。

   匹配器只由本规则触发词的命中驱动。每条规则配一个 JSON fixture，写明正反例和来源说明。维持未批准差异的补充规则标 `pendingDifference`（差异子项编号数组），获批时删除对应分支；被否决的子项转为普通规则，仍保持硬区间（`retainedBy` 记决定编号）。DB-17 的四条归属规则本身不扫描：主规则读法给越过 JSON 字面量终点的部分打 `overrun` 标签，引擎按归属表把它作为归属规则的硬区间产出（R13）。

3. **区间分硬、软两类。** 格式层、PEM、来源层和全部补充规则产出硬区间，关键字层产出软区间。减少遮蔽的通道是封闭、可数的，见 INV-04 通道表：
   - 非 D8 放行只能扣软区间；
   - D8 有两条通道：(e1) `releases.ts` 中的三个声明放行，只扣声明给出的逐字字节；(e2) PEM 识别期配合：PEM 经 `PemContext` 取得 `codeSearchGutter` 与按形态标出的标注候选行，候选行的正文判定照常，只在声明缺席时才有的停止行与块覆盖延伸写入候选行旁表，由 D8 后处理按当次声明决定是否并回（【总控裁定】R11，【待确认 QD-30】）；
   - `MatchContext` 不携带声明。分析阶段只依赖 `codeSearchGutter` 这一项声明，它只由不走缓存的台账入口设置、`DeveloperRedactor` 永不设置；缓存路径上的分析与声明无关，所以缓存键不含声明（R7、R11）。`engine.ts` 只读 `codeSearchGutter` 并传进 `PemContext`，其余字段只在 D8 后处理（`releases.ts`）中读取。

   多轮级联中的语法字符与 HEAD 失败即关产物不属于任何通道，单列为“分列位置的确认”（【待确认 QD-29】）。

4. **安全底线从“运行旧代码”改为“数据加锁”**（【总控裁定】R1）。
   - **回归样本**：不少于 169,573 个，仓内只存当前单一期望，分三部分：`mask` 适用全部上下文；`maskTerminal`、`maskSecret` 是推导时由来源表直接得出、超出 unknown 的增量。有效期望 = 基线 ∪ 追加 − 批准清单的 visible 区间。
   - **级联与失败即关**：级联位置默认并入期望。整篇骨架与行级失败即关只有在 QD-05 采纳且属于已知形态时，才在推导时排除。
   - **样本只增**：基线分片一次写入，sha256 写进门禁测试源码的常量；追加分片只追加；跨提交单调由提交把关脚本用 git 检查。唯一允许的删除是回退切换时删去切换之后新增的追加行（【总控裁定】R21，【待确认 QD-32】）。
   - **在仓最小批准清单**：只放差异编号、类型、谓词 id、样本级 visible 区间（含适用上下文与声明条件）、`assertVerbatim` 和 `decisions.md` 条目编号。用户原话只在台账。
   - **精度层强制项**：已批准设计阶段 4 测试要求 8 的 24 个共有缺口（原文写“25 个”，括号内实际列了 24 个），加上 N-L15a、N-L15b、N-RENDER1，格式层 D 组（出处是调研报告 practice.md 附录 A 的 D 组，RU-01 复制进台账，【总控裁定】R23）中四版都漏的 5 条（PR-D1 至 PR-D4、PR-D6），YAML 块、嵌套与序列 3 条，以及按判据选取的差分 PEM（【待确认 QD-04】）。
   - **发布棘轮**：“发布”专指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的那个提交。每次发布按上下文把新增位置写进追加分片，不带版本号；三仓逐行指纹存台账 `derivation/release-<日期>/`。

5. **补上候选设计与上一版的覆盖缺口**：
   - `\'` 转义单引号载体（Python repr、shell `$'..'`）：HEAD 在 unknown、terminal 下原样泄漏；
   - 键与分隔符之间跨换行（`password\n= v`），四个历史版本都遮；`authorization = Basic …`、跨行凭据、键字面量含 JSON 转义（`{"password": "v"}`），v2、v3 与 HEAD 遮，v0、v1 不遮。上一版对这几类都漏了；
   - 第一轮核查补出的历史覆盖：任意前缀的头名（`UPSTREAM_AUTHORIZATION`、`proxyAuthorization` 等，v2、v3、HEAD 遮）；按局部候选判定的键字面量；键后不配对的闭引号（`password' = '…'`，v1–v3、HEAD 遮）；Unicode 空白（历史上按 `\s`）；
   - 三个已批准必遮项：`PASSWORD=="v"`（L12c）、反引号容器（L10a）、引号键 `=>`（L12b）。

6. **线性可证明，内存有界。**
   - 每个阶段有访问次数上界；“已覆盖就跳过”一律按同一读法内的值起点判断，并配子集引理。
   - 视图后序遍历，视图内归并后逐层上映，分段映射只记转义单元。
   - 段元数据每字符 1 字节，引号反斜杠数与定界对放稀疏旁表（【总控裁定】R14）。最坏峰值 ≤ 102 字节/字符，4 Mi 字符时约 428 MB，典型输入约 45–65 MB；输出长度 ≤ 15n + 16 个 UTF-16 码元，可达构造约 11.5n（第 6.3 节）。输入上限 4 Mi 字符，超过即按行骨架失败即关，作为 FP-08 的显式例外（【待确认 QD-08】）。
   - 门禁以确定性步数为主。生产不做确认轮，前提是第 4.6 节的七条构造要素与引理 R、F、K、L、S、P、T 覆盖 R3 列出的全部形态，并有对应的回归用例与性质测试；残余类 IZ-1 至 IZ-5 只会让第二遍多遮，按独立判据归因；保留约 1/64 的确定性抽样观测（【待确认 QD-12】）。

7. **对外契约不变**：
   - 门面四个入口的签名（含 `{tool, file}` 形状）、7 个标记字面量、内容哈希公式、写时脱敏且读路径不重写、见证零变换都不变；
   - 见证闸门的判定、规则 id、策略 id 不变，宿主零影响（R8）；
   - 默认 profile 的 `storeConfigHash` 标签按 D6 不改；
   - 标记选定与 PEM 行片会改变台账内容哈希，在途条目一次性 stale，可自愈；
   - 宿主代码不用改，需要重建 dist。

---

## 1. 需求基线、范围与原则

### 1.1 目标

| # | 目标 | 权威 |
|---|---|---|
| G1 | 代码库里只有一个脱敏版本，不保存、不运行任何旧版本 | 【用户决定】10-23“不要再代码库里做多版本”。以下两点属总控解读：测试目录也包括在内（QD-01）；RU-03 至 RU-10 期间允许有限并存（QD-02） |
| G2 | 历史信息作为文件保存 | 【用户决定】10-23“历史信息作为备注和文件保存”。【总控解读，待确认 QD-01】：具体落为台账里的历史规则备注、推导记录、差异批准记录，以及作为测试数据入仓的回归样本 |
| G3 | 不比历史上任一版本少遮，已批准的差异除外 | D1；L5-P04。台账 10-18 记录：用户按推荐选择先堵泄漏 |
| G4 | 处理误伤，但只经批准的路径：路由（方案 C 回读、见证 profile）或逐条批准的放行 | 【用户决定】10-18“误伤也要处理”；D8、D9 |
| G5 | 覆盖已批准但没有落地的能力：PEM 状态机（4c）、T2 关键字与 YAML（4d）、代理字节、快路径与实例缓存（4f）、`tool_end` 脱敏与 ZE-1（RED-P5）、生产可观测（RED-P1b）、夹具迁出与投影守卫（RED-P3b）、secret-bearing 补修（RED-P4e3）。已批准设计阶段 4 的测试要求 1–9 逐项保留或替代，见下表 | U5 第 0 节；已批准设计阶段 4。替代的部分【待确认 QD-03】，必遮项口径【待确认 QD-04】 |
| G6 | 任意输入线性；内存有界；性能不劣于 D13 的精神 | D13；【总控裁定】“超线性是必须修复的缺陷”；口径改写【待确认 QD-07】 |
| G7 | 对宿主、Core、台账的契约不破；见证闸门判定不变 | U4 K1–K14；【总控裁定】R8 |

**已批准设计阶段 4 测试要求的去向**（R10）：

| 要求 | 原文要点 | 本设计 | 位置 |
|---|---|---|---|
| 1 | 规则表正反例构建期强制校验 | 保留：`validateRuleTable` 共 11 项 | 第 3.7 节；RU09-A1 |
| 2 | 凭据语法生成器 G；基线遮住的秘密不在 G 凭据位置上时报“G 缺维度” | G 保留并扩维度。“缺维度”检查要运行旧版本，冻结副本退出仓库后改由推导期自检 (d) 一次性执行，结果入台账【待确认 QD-03】 | 第 9.2 节第 4 步、第 9.7 节 |
| 3 | PEM 专项生成器，秘密的任何 ≥4 字符 base64 片段都不得出现 | 保留：`pemGrammar` 约 10,000 例 | 第 9.7 节；RU07-P5 |
| 4 | CI 固定种子约 5 万例，夜间轮换种子约 50 万例，失败用例自动最小化后并入固定语料 | 恢复（上一版遗漏）：`test/redaction-fuzz.test.ts`，RU-09 新增夜间工作流，ddmin 最小化后并入 `fuzz-regressions.json`。现行 `ci.yml` 没有定时任务，是否启用夜间工作流【待确认 QD-34】，默认启用；不启用时轮换种子在提交把关时本地运行（【总控裁定】R25） | 第 9.7 节；RU-09 |
| 5 | 误伤棘轮三个方向，新增改写行必须可归因 | 保留。“上一版→new”方向改读台账 `derivation/release-<日期>/` 的三仓指纹 | 第 9.12 节；RU-10 |
| 6 | 追踪重放等价，全部语料与矩阵失配为 0 | 替代：重放实现退出仓库，它的职责（求历史版本的精确遮蔽位置）移到推导期自检 (a)(b)，结果入台账【待确认 QD-03】 | 第 9.2 节、第 9.7 节 |
| 7 | 阶段 1 的全部门禁继续通过 | 替代：四个基线零回退改由基线分片上的历史门禁保证，只覆盖样本，样本之外靠规则正反例与 G；差分语料并入样本；D13 预算由第 6.5 节替代【待确认 QD-03、QD-07】 | 第 9.3 节、第 9.7 节、第 6.5 节 |
| 8 | 各版本共有的缺口、格式层 D 组、YAML 块标量与嵌套映射全部遮住 | 保留并按实测改正：原文写“25 个共有缺口”，括号内实为 24 个；另列入 N-L15a、N-L15b、N-RENDER1；D 组按调研报告 practice.md 附录 A 展开；追加 YAML 序列项（【总控裁定】R10，解读【待确认 QD-04】） | 第 9.3 节；RU09-A3、RU11-W8 |
| 9 | `[evidence]` 标注与 code.search 的 `NN: ` 原样保留 | 保留：DF-02、DF-03 | 第 3.8 节；RU07-P6、RU12-C5 |

### 1.2 非目标

- 模型通道不纳入（D12）。
- 宿主 HTTP 出口里的 `tool_call` args 与 `AgentResult.toolCalls` 属于 D11 的跨仓部分，不在本次范围；Agent 侧的 `tool_end` error 纳入。
- 来源分类表的语义不改。M10“名称优先”误伤另议。
- 宿主切换见证 profile（L7-P11）不在本次范围，本设计只保证契约。
- 见证闸门的扩展（AWS、OpenAI、长度放宽等）默认不做（R8），逐项交用户（QD-21）。
- 不引入无关键字的高熵检测（D10）。
- 不改相邻仓库，不依赖真实 API key。

### 1.3 设计原则（按优先级）

1. **规则只看所在视图，区间取并集，渲染一次。** 规则之间不串接。
2. **减少遮蔽的通道封闭、可数。** 相对期望减少遮蔽，只能经 INV-04 列出的通道：
   - 非 D8 放行（只扣软区间）；
   - 规则参数；
   - 引擎本来不产出的位置（未批准时由补充规则维持遮蔽，补充规则产出硬区间，R2；DB-17 由归属规则承接主规则打了 `overrun` 标签的部分，R13；被否决的子项转为普通规则后仍保持硬区间）；
   - 规则开关；
   - D8 的两条通道：(e1) `releases.ts` 中的三个声明放行；(e2) PEM 识别期配合，即 `codeSearchGutter` 下的透明前缀与标注候选行旁表（【总控裁定】R11，QD-30）。

   `MatchContext` 不携带声明。PEM 只经 `PemContext` 取得 `codeSearchGutter` 布尔量与按形态标出的标注候选行（后者只看文本形态）。分析阶段只依赖 `codeSearchGutter` 这一项声明，它只由不走缓存的台账入口设置、`DeveloperRedactor` 永不设置；缓存路径上的分析与声明无关，所以缓存键不含声明，这是缓存的前提（R7、R11）。`engine.ts` 只读 `codeSearchGutter` 并传进 `PemContext`，声明的其余字段只在 D8 后处理（`releases.ts`）中读取。所有通道都受历史门禁与批准清单约束。多轮级联与失败即关的位置不是通道，单列确认（QD-29）。
3. **窗口有方向。** 识别窗口触顶就“不成为候选”；值窗口触顶就“至少遮到窗口末尾并继续”。
4. **歧义取并集。** 引号归属、撇号、反引号、载体判定等有多种读法时，各读法都遮（`carrier-ambiguous`）。唯一例外是 JSON 字面量边界截断（第 4.1 节，【总控裁定】R4）：截断让 JSON 载体逐层保持合法；由此产生的少遮是差异 DB-17a 至 DB-17e【待确认 QD-27】，未批准时由归属规则把被截部分作为硬区间产出，维持遮蔽（R13）。转义引号值的“层级终止”：关键字层在 JSON 层级里与截断同一终点；在非 JSON 文本上保留层级终止，依据是 14 例实测不比 v0–v3、H 少遮（第 3.5.3 节、BL-22，【总控裁定】R19 允许的“有证据则保留”）；来源层不用它。
5. **数据优先于代码。** 前缀 token、键词典、分隔符、截断说明、放行文法、标记优先级、见证闸门参数都写成数据。
6. **没有模块级可变状态。** 规则表、自动机、指纹是加载时冻结的常量；缓存和声明登记挂在 runtime 实例上。缓存存放与声明无关的分析结果。
7. **失败就多遮，并且局部化。** 局部失败只多遮那一段：深度超限时遮字面量内侧（`literal-interior`，定界保留），引号未闭合时遮到窗口或文末。只有整体失败（内部异常、换行不守恒、输入超限）才输出整篇骨架，这三条都列为 FP-08 的显式例外（QD-08）。
8. **幂等靠构造。** 第 4.6 节的构造要素与逐族引理保证第二遍不产生新遮蔽；已知的残余类 IZ-1 至 IZ-5 只会让第二遍多遮，有独立判据归因，生产期约 1/64 抽样观测（QD-12）。

---

## 2. 架构与模块

本节按第二轮修订的【总控裁定】R1、R2、R3、R7、R8、R9 改写：类型去掉版本维度（`pendingDifference` 取代 `retainsHistoryFor`），视图改为后序遍历并由引擎统一做 JSON 字面量截断，引擎拆成“与声明无关的分析”和“按声明的 D8 后处理与渲染”两段。第三轮按【总控裁定】R11、R13–R16、R18 对齐：声明集合只在 `releases.ts` 中读取；`rules/pem.ts` 经 `PemContext` 只拿到布尔量 `codeSearchGutter` 与按形态标出的标注候选行（QD-30）；元数据为 1 字节加稀疏旁表；定界补并只在 `merge.ts` 一处。包号沿用迁移计划 RU-01 至 RU-15。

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
 │      d V 内归并成局部段（硬、软、PEM 正文三层）→ 两游标上映进根收集器（c_in、c_sp，
 │        进入视图时链帧记下祖先的入口游标，第 4.1 节、第 6.2 节）
 │        → 截断表上交父视图 → 释放 V 的索引与局部收集器
 │   4 根上归并：硬、软极大段；定界补并（第 4.3 节第 3 项；信息来自 SpanInit.delims 与稀疏旁表，
 │      在非 D8 放行之前；全设计只此一处，R15）
 │   5 非 D8 放行 R：只扣软区间（rel.ze1 看 H ∪ S）→ 得到 硬段、S − R、标注候选行旁表、计数
 │
 └─ B 收尾阶段 finish()：按本次声明
     6 D8 后处理：(e1) 三个 D8 谓词扣声明的逐字字节（可扣硬区间）；
       (e2) 末行与登记逐字相等则丢弃候选行旁表，否则并回硬段（第 3.8.3 节）
     7 合成 runs → 原子标记扩展 → 段标记与形态（PEM 族段按逻辑行切片，第 4.3 节第 6 项）
     8 render：一次输出；裸换行放回；结构换行第 d 层写 2^(d−1) 个反斜杠加 n 或 r；
       wrapped 引号按稀疏旁表中的反斜杠数写（`"` 类为键所在层级 d 的 2^d − 1 个，第 4.3 节第 7 项）；
       PEM 分隔记号原样放回；渲染不做定界吸附（R15）；边界吸附只作防御（现行规则表下计数应为 0）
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
| `text/lexer.ts` | 视图词法索引：字符口径原语两个（R18）：`isSpace`（ECMAScript `\s`，含 U+2028、U+2029、U+FEFF，用于跳过与边界）与 `physicalLineEnd`（`\n`、`\r`、`\r\n`，用于一切“到行尾”读法、逻辑行与换行守恒），派生的 `isHorizontalSpace` = `isSpace` 减 `\n`、`\r`，U+2028、U+2029 是行内水平内容；来源层“到行尾”读法沿用 T3 只认 `\n` 的局部例外（第 3.6 节，【待确认 QD-31】）；行起点、裸引号、“反斜杠串 + 引号”记号（按反斜杠数与引号种类分组，附“下一个反斜杠数更少的同种记号”前缀最小表）、标记核、键字面量局部候选（相邻未转义 `"` 之间）；“下一个未配平 `}`”表；类型标注赋值的语句终点表（尖括号计入深度，`=>`、`->`、`<=`、`>=` 不计，惰性构建，【总控裁定】R16，第 3.5.6 节、第 6.2 节）；每个位置所在的最内层 JSON 字面量编号与父链；转义单元识别（奇数反斜杠加任一字符为一个单元） | `types`、`vocabulary`、`text/jsonShape` | 新；吸收 `detectors.ts` 的位置索引、`sourcePolicy.ts` 的切行与闭引号查找 | 780 |
| `text/notices.ts` | 截断说明的固定文法表（从生产者源码逐字抄录）与切点判定，按需构建索引；文末切点跟随 QD-11 | `types` | `detectors.ts:259-326` 改写 | 120 |
| `text/views.ts` | 载体视图：宽松 JSON 字符串解码、转义单元映射表、可续扫的子区域迭代器、后序遍历、视图内归并后两游标上映（链帧保存祖先入口游标）、定界对与 PEM 分隔登记按排序后第三个游标映射、截断事件上交、根上的结构记号表（按需分配，每原文字符 1 字节，含 PEM 分隔记号的保留值） | `types`、`text/lexer`、`text/jsonShape` | `trackedReplay.ts:49-170`、`:254-319`（带 RED-P4a3 修法）、`:1075-1226`（带 RED-P4a4 修法） | 520 |
| `text/jsonShape.ts` | 三类 JSON 子串（整视图、整行、行内从第一个 `{` 或 `[` 起配平的片段，片段扫描每行复位引号状态）；RFC 8259 严格校验（显式栈）；字符串记号的角色；JSON 键的成员值区间；每个裸引号 1 字节结构标志 | 无 | `detectors.ts:1571-1655` 推广 | 260 |
| `text/producerBytes.ts` | 生产者字节的**位置与形态**判定：code.search 行号栏位置（根视图文首或裸 `\n` 之后的 `\d{1,7}: `）；标注候选行形态（末行以 `[evidence] E-` 开头，起点为文首或紧跟 `\n\n`）。只看文本，不读声明 | 无 | 新 | 60 |
| `rules/types.ts` | `RuleSpec`、`Matcher`、`MatchContext`、`PemContext` | `types` | 新 | 120 |
| `rules/keys.ts` | 敏感键词典（数据）、文本键分类器（后缀模式）、元数据键分类器（子串模式）、线性分词 | 无 | v3 `classifyKey`、processEvents 与 PCV 的子串规则，加 T2 | 200 |
| `rules/assignment.ts` | 关键字与赋值层：赋值、键字面量解码、运算符前导值、转义引号载体、悬空键（含语句关键字判据）、YAML 块与嵌套、容器、类型标注赋值、命令行；独立扫描的补充规则 `kv.sep.retain`、`kv.dangling.retain`；归属规则 `kv.retain-literal-overrun`（不扫描，R13） | `rules/keys`、`text/*`、`rules/types` | v0–v3 R5–R12，加 T2 | 940 |
| `rules/format.ts` | 格式层：数据驱动的前缀 token（含 PF-1 词首扩展，【待确认 QD-13】）、JWT、Bearer；闸门参数（`gateParams`，缺省值逐项抄录现行闸门，R8） | `text/*`、`rules/types` | `detectors.ts` 前缀与 JWT 部分；`witnessGate.ts:384-582` 的参数 | 400 |
| `rules/headers.ts` | 认证头（头名以 `authorization` 结尾、`=` 形态、跨行形态 X/Y）、Cookie（含 Set-Cookie 逗号折叠）、URL userinfo、Azure SAS；凭据 `token-run` 含 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>` 占位组（方案词可见、占位硬遮，QD-19 选项 A，【总控裁定】R12）；导出 `authValueLayout`、`authCredentialAt`、`AUTH_SCHEME_WORDS`；归属规则 `hdr.url-userinfo.retain-overrun`、`hdr.authorization.retain-overrun`（不扫描，R13） | `text/*`、`rules/types` | `detectors.ts:1720-2570` 移植并修补 | 1,020 |
| `rules/pem.ts` | PEM 状态机（6 子句）与 `pem.block-cover`（自身文法，按逻辑行片产出；`pendingDifference: ['DB-08','DB-18a','DB-18b','DB-18c']`）；分隔记号经 `PemContext.markSeparator` 登记；(e2) 经 `PemContext`：行号栏透明前缀、标注候选行的“未登记时才有”的区间写入候选行旁表（`emitCandidateOnly`），不读声明集合（QD-30） | `text/*`（含 `text/producerBytes`）、`rules/types` | 暂停补丁 `pemStateMachine.ts` 返工；v3 R13 只作来源备注 | 900 |
| `rules/source.ts` | 来源层五类扫描器（`src.terminal-env` 行首前缀与 `src.secret-bearing-every-value` 的“取到行尾”读法只认 `\n`、孤立 `\r` 在段内照遮，其余按 `physicalLineEnd`，第 3.6 节、R29）；归属规则 `src.retain-literal-overrun` | `text/*`、`rules/types` | `sourcePolicy.ts:116-1423` 移植并补修 | 990 |
| `rules/table.ts` | 唯一规则表：汇总各族，按来源预分子表，计算指纹，`overrun` 标签到补充规则的归属表，`validateRuleTable`（第 3.7 节 11 项中的静态部分） | `rules/*` | 新 | 320 |
| `rules/gate.ts` | 见证闸门判定 `findWitnessFormatHit`：只判定、不渲染；参数与规则 id 逐项等于现行闸门（R8） | `rules/table` | 取代 `witnessGate.ts:384-582` 的规则表 | 140 |
| `releases.ts` | 非 D8 放行谓词（第 3.8.2 节）；D8 后处理（三个 D8 谓词与候选行旁表的去留） | `text/*`（含 `text/producerBytes`）、`types` | ZE-1（D9）、代理字节（D8），加获批条目 | 340 |
| `merge.ts` | 三层收集器（硬、软、PEM 正文）与 1 字节元数据、稀疏旁表；视图内与根上归并；定界补并；原子标记扩展；段标记与形态选择（PEM 族段逻辑行切片） | `types`、`vocabulary` | 新 | 260 |
| `render.ts` | 一次渲染：裸换行放回、结构换行与 wrapped 引号的层级公式、PEM 分隔记号放回、转义单元与代理对保持、边界吸附（防御） | `types`、`vocabulary`、`text/views` | 现 `render.ts` 保留部分 | 340 |
| `report.ts` | 报告累加器（只计数） | `types` | 新 | 100 |
| `meter.ts` | 测试期步数计量接缝（按原语计数；含定界补并与边界吸附计数） | `types` | 新 | 50 |
| `engine.ts` | 编排：`analyze`（缓存边界之前）与 `finish`（D8 之后）、预检、截断与补充区间归属、失败即关、测试接缝（`redactWithOrigin`、故障注入） | 以上全部 | 新 | 360 |

**合计**（按同一口径，第一轮核查 V8）：新目录与门面约 9,050 行，其中门面约 300 行；不含原样移入的 `sourceClass.ts`（342 行）。对比基数为 HEAD 的 `Redaction.ts` 加 `src/agent/utils/redaction/` 七个文件，共 10,089 行。不在两边口径内的文件：`src/agent/evidence/witnessGate.ts`（630 行）保留，RU-13 删去其中约 200 行规则表；`evidenceFileClass.ts` 原样移动。上一版写“约 7,300 行”，与表内各行之和（7,950）不符，口径也不一致；本版各行按第二轮修订新增的职责重估（截断与补充读法、后序视图、行片渲染、字符口径原语、语句关键字判据、D8 后处理），仍是估算，RU-09 回填实测值。第 0.2 节的数字随之改写。按【总控裁定】R24，统一版本的收益是单一语义、单一期望与可证明的性质（线性、幂等、JSON 合法、通道封闭），不是代码量：约 9,050 行对 10,089 行，规模相近。

**依赖方向固定为** `text/* ← rules/* ← engine ← 门面`。`releases`、`merge`、`render` 只依赖 `text/*`、`types`、`vocabulary`。由 `test/redaction-module-boundary.test.ts` 断言（第 3.7 节第 10 项、第 9.10 节）：

- `rules/*` 不导入 `engine`；`text/*` 不导入 `rules/*`；整个目录不导入 `src/agent/evidence/*`；
- **声明读取边界**（R11，与第 9.10 节一致）：目录内只有 `releases.ts`（D8 后处理）读取 `ProducerDeclarations` 的字段；`engine.ts` 只读 `codeSearchGutter` 这一个布尔量并把它传进 `PemContext`，不访问其余字段（可导入该类型以声明签名）；`MatchContext` 类型不含 `declarations`；只有 `rules/pem.ts` 读取 `PemContext`（`codeSearchGutter`、按形态标出的标注候选行、候选行旁表与分隔登记）。其他文件出现对这些字段的属性访问或类型导入即失败。`text/producerBytes.ts` 只判定位置与形态，不接触声明，由 `engine.ts`（构造 `PemContext` 的候选行）、`rules/pem.ts` 与 `releases.ts` 共同导入，保证 PEM 跳过、候选行旁表与 D8 释放的位置逐字相同；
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
  '[redacted-unaligned]',      // 只用于失败即关骨架（【待确认 QD-10】）；已落盘内容里出现时照样按原子标记识别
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
 *   （不论登记在哪一层，R2），含 DB-17 归属规则名下的被截部分（R13）；带 retainedBy 的规则（被用户否决的待决子项
 *   转来的常规规则或分支，第 3.7 节第 8 项）。只有 D8 能扣除其中“声明的逐字字节”。
 * - 'soft'：assignment 层其余规则的产出。releases.ts 中已批准的非 D8 谓词可扣除。
 * 强度由规则表（layer、pendingDifference、retainedBy）决定，emit 不接受强度参数。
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
   * 只遮内侧的引号读法与转义引号读法：开、闭定界记号的视图区间（半开）。emit 时映射后写入稀疏旁表，
   * 区间本身不再携带定界坐标（MappedSpan 无定界字段）。merge.ts 在根上归并之后、非 D8 放行之前，闭定界被
   * 并集覆盖而开定界未被覆盖时，把开定界并入同强度区间（“定界补并”，第 3.5.3 节、第 4.3 节第 3 项）。
   * 这是全设计唯一的定界补并点，渲染阶段不做定界吸附（R15）。
   */
  readonly delims?: { readonly open: readonly [number, number]; readonly close: readonly [number, number] };
}

/**
 * 段元数据：收集器每个起点、每个局部段与极大段各 1 字节（Uint8Array），位布局见第 4.3 节第 1 项：
 *   位 0–2 标记在 MARKERS 中的序号；位 3–4 形态；位 5 引号种类（0 为 `"`，1 为 `'`）；
 *   位 6 “本起点或本段有 PEM 族区间”（按位或累积）；位 7 保留。
 * 稀疏旁表（按原文起点，只为需要的区间建条目）：
 *   - wrapped、wrapped-open 的引号反斜杠数（' 类与非 2 的幂照抄原文）；
 *   - 定界补并用的 (开, 闭) 定界对，定界补并之后释放。
 * 另有根结构记号表（分析阶段按需分配，每原文字符 1 字节）：0 不是记号，1–8 为结构换行层级，另一保留值为 PEM 分隔记号；
 * analyze 结束时压缩成段内结构记号（位置与层级）写入 AnalysisResult.side，根表释放。
 * 规则命中数在 emit 时计入报告，不进元数据，所以不对规则总数设上限（R14）；上一版 MappedSpan 中的
 * keyQuoteRawAt、ruleIndex 删除。内存与输出上界以第 6.3 节为准（峰值 ≤ 102 字节/字符，输出 ≤ 15n + 16）。
 */
export type SegmentMeta = number;

/**
 * 映射到原文坐标后的区间（emit 之后、进入收集器之前）：只有原文坐标、强度与 1 字节元数据。
 * 不带定界坐标与键引号坐标（R14、R15）：定界对与引号反斜杠数在 emit 时已写入稀疏旁表。
 * PEM 正文层另由 pem 规则同时写入（第 3.4.4 节文法第 6 项），不经本类型的 strength 区分。
 */
export interface MappedSpan {
  readonly start: number;            // 原文坐标
  readonly end: number;
  readonly strength: SpanStrength;   // 决定写入硬或软收集器
  readonly meta: SegmentMeta;
}

/** 分析阶段的结果：放行前、D8 前，与声明无关，可按 sha256(text) 缓存（第 6.6 节）。 */
export interface AnalysisResult {
  readonly hard: Int32Array;                   // 硬极大段 [start, end] 序列，按起点有序
  readonly hardMeta: Uint8Array;
  readonly softMinusR: Int32Array;             // S − R：已扣除非 D8 放行的软极大段
  readonly softMeta: Uint8Array;
  readonly pemBody: Int32Array;                // PEM 正文层极大段 [start, end]，按起点有序；渲染据此判断行片是否写 [redacted-private-key]
  /**
   * 标注候选行旁表（QD-30，【总控裁定】R11）：候选行“只在声明缺席时才有”的停止行区间与块覆盖延伸（硬）；
   * 按第 3.4.4 节文法块覆盖不进入候选行，这一部分恒为空。末行不是候选时为 null。
   */
  readonly candidateLine: Int32Array | null;
  readonly annotationCandidate: { readonly start: number; readonly end: number } | null;
  /**
   * 渲染旁表：wrapped 的引号反斜杠数；段内结构记号（位置与层级，段外的不存，渲染只在段内用到）。
   * analyze 结束时由根结构记号表压缩而来，根表随之释放；定界对已在定界补并后释放（与第 6.6 节缓存值同一表示）。
   */
  readonly side: SegmentSideTables;
  readonly counts: ReportCounts;               // 不含 D8 放行计数
}

export type RedactionEventKind =
  | 'fast-path' | 'already-masked' | 'truncated-form'
  | 'unterminated-quote' | 'unclosed-container'
  | 'unclosed-group'     // 配平组在物理行尾前未闭合、凭据串在组前结束（第 3.4.3 节）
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
  readonly layer: RuleLayer;                    // 强度：assignment 产软区间，其余产硬区间；带 pendingDifference 或 retainedBy 的一律硬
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
   * 只出现在补充规则上：三条独立扫描的补充规则（kv.sep.retain、kv.dangling.retain、pem.block-cover）与
   * 四条不扫描的 DB-17 归属规则（覆盖 DB-17a–e 五个子项，R13）。主规则不带此字段，所以
   * RULE_TABLE.filter((r) => !r.pendingDifference) 只去掉补充规则名下的区间、不改主规则读法，
   * 第 9.4 节据此计算“若批准将释放的位置”。
   */
  readonly pendingDifference?: readonly DifferenceId[];
  /**
   * 被用户否决（永久维持遮蔽）的待决子项转为常规规则或分支时填写的决定编号。只允许出现在这类规则上，
   * 强制产硬区间：否则 assignment 层的转来规则会变软，rel.ze1 会放行 DB-04 的 `=` 或 DB-05 的 `>`，
   * 否决反而变成放行（第 3.7 节第 8 项断言）。
   */
  readonly retainedBy?: string;
  readonly provenance: string;                  // 短串，不含提交号或 blob id；详情在 fixture
}

/**
 * 只交给 layer === 'pem' 的匹配器（其他匹配器拿到 undefined），是 INV-04 (e2) 的唯一入口（QD-30）。
 * 它不携带声明集合本身：候选行的正文判定照常进行，标注是否登记由 releases.ts 在 D8 后处理时决定，
 * 所以分析结果与声明集合无关、可缓存。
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
      if (isOverrunOwner(rule)) {
        continue;                                                  // DB-17 归属规则不扫描，区间只经 emitClamped 的归属表产生（R13）
      }
      const hits = index.hitsFor(rule);
      if (hits.length > 0 || rule.triggers.length === 0) {
        rule.matcher(rule, hits, makeMatchContext(
          view, index, ctx, rule.layer === 'pem' ? pem : undefined,
          // 统一截断：起点在 R 闭引号上或之外的读法丢弃；被截部分若带待决 overrun 标签，记到补充规则名下（硬）
          (span) => emitClamped(span, rule, clampTable, local, report), report, opts));
      }
    }
  });                                                              // 视图内归并 → 两游标上映 → 截断事件上交（第 4.1 节）
  const merged = mergeRoot(root, text, report);                   // 硬软极大段；唯一的定界补并点（计 delimiter-absorb，R15）
  return applyNonProducerReleases(text, merged, report);          // R 只扣软区间；rel.ze1 看 H ∪ S
}

/** 缓存边界之后：按本次声明做 D8 后处理，再选标记、渲染、自检。线性。 */
export function finish(
  text: string, analysis: AnalysisResult, decl: ProducerDeclarations, report: ReportAccumulator,
): EngineResult {
  const runs = applyProducerDeclarations(text, analysis, decl, report); // (e1) D8 谓词扣声明字节；(e2) 候选行旁表去留
  const out = render(text, runs, analysis.pemBody, analysis.side, report); // 原子标记扩展、段标记、PEM 行片（按正文层选标记）、层级公式
  if (!sameBareNewlineSequence(text, out)) {
    return failClosed(text, 'newline-mismatch', report);                // 防御：现有规则下恒不触发
  }
  return { text: out, report: report.done(out !== text), annotationEcho: echoAnnotation(runs, out, decl) };
}
```

失败即关骨架沿用 `legacyFloor.ts:506-515` 的语义：每个非空行写 `[redacted-unaligned]`，空行与换行原样，行数守恒。

`emitClamped` 的强度：`rule.layer === 'assignment' && !rule.pendingDifference && !rule.retainedBy` 为软，其余为硬。被截部分归属的补充规则由 `rules/table.ts` 的归属表查得（四条归属规则覆盖 DB-17a–e 五个子项，每个待决子项恰有一条归属规则，`validateRuleTable` 校验）；命中计数按归属规则 id 记，所以第 9.4 节的“去掉补充规则”变体与分支消融都按规则 id 生效，变体只去掉归属规则名下的区间，不去掉主规则。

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

## 3. 规则模型

### 3.1 一张表，四种层，一个契约

| 层 | 强度 | 生效来源 | 内容 | 历史来源 |
|---|---|---|---|---|
| `format` | 硬 | any | 前缀 token（无左边界规则从词中命中时扩到词首，前提 PF-1【待确认 QD-13】）、JWT、Bearer、认证头（头名为任何以 `authorization` 结尾的键，`=` 形态，跨行形态 X/Y）、Cookie、URL 口令段、SAS；闸门子集的参数与规则 id 逐项等于现行 `witnessGate.ts`（R8） | R1–R4、R14；T1 共 14 条 |
| `pem` | 硬 | any | PEM 状态机 6 子句；`pem.block-cover`（自身文法，按逻辑行片产出，第 3.4.4 节）；经 `PemContext` 的 D8 配合（根视图行号栏透明前缀、标注候选行旁表，INV-04 (e2)，QD-30） | 暂停补丁；v3 R13 只作来源备注 |
| `assignment` | 软（补充规则除外，见下） | any | 敏感键 + 分隔符 + 值；键字面量解码（局部候选）；运算符前导值；转义引号载体；悬空键；YAML 块与嵌套；容器；类型标注赋值；命令行 | R5–R12，加 T2 |
| `source` | 硬 | terminal / secret-bearing | 按条目来源追加 | T3 共 5 条 |

**契约**。所有规则用同一个契约：

- 在视图上由触发命中驱动；只经 `emit` 产出区间，并交出读法的锚点；区间在原文坐标上取并集。
- 层只决定强度与元数据。引擎不按层排序，也不让一层的输出喂给另一层；规则之间不串接。
- 强度由规则表决定（`layer`、`pendingDifference` 与 `retainedBy`），匹配器不能自选。
- **JSON 字面量截断由引擎统一执行**（第 4.1 节）：匹配器交出锚点，引擎找锚点所在的最内层 JSON 字符串字面量 R（值字面量与键字面量都算，只排除候选自身的引号键，【总控裁定】R27），把读法截到 R 的内侧；起点落在 R 的闭引号上或之外的读法丢弃。截断对全部规则的全部读法生效，按视图链逐层生效。匹配器可以查询截断终点以提前停止，但带 `overrun` 标签的读法必须照常算出未截断的终点。
- **字符口径全设计统一**（【总控裁定】R18，细化 R5；告知项【待确认 QD-31】）：只有两个原语，由 `text/lexer.ts` 单源提供。`isSpace` = ECMAScript `\s`（含 U+2028、U+2029、U+FEFF），用于跳过与边界；`physicalLineEnd` = `\n`、`\r`、`\r\n`，用于一切“到行尾”读法、逻辑行、悬空与缩进判定、PEM 与渲染的换行守恒。水平空白 = `isSpace` 减 `\n`、`\r`。U+2028、U+2029 是行内水平内容，处在被遮段内时照遮，与历史一致，不相对 Ht、Hs、v3 少遮。唯一的局部例外（【总控裁定】R29）：来源层中 `src.terminal-env` 的行首前缀取到行尾，以及 `src.secret-bearing-every-value` 的键值行、YAML 块与悬空、序列项，终点沿用 T3 只认 `\n`，孤立 `\r` 在段内照遮、由换行守恒放回（第 3.6 节；以 `\r` 为终点会相对 Ht、Hs 少遮）；`src.terminal-verbose-header` 的头行整值按 `physicalLineEnd` 截止（与 T3 同位），`src.netrc` 是记号读法，二者不在例外之内。
- **转义单元**（R3(e)）：凡字符集允许反斜杠的读法，都把“奇数个反斜杠加任一字符”当作一个单元，读法不在单元中间结束；偶数个反斜杠串是一个单元；“反斜杠串 + 引号”记号仍是停止记号。
- **已遮判定**是全局约定：读法起点是输入中既有的完整标记核（含被引号包着的标记核）时不产区间（第 3.5.3 节）。
- **声明集合只在 `releases.ts` 读取**（【总控裁定】R11，QD-30）：`MatchContext` 不携带声明；`rules/pem.ts` 经 `PemContext` 只拿到布尔量 `codeSearchGutter` 与按形态标出的标注候选行，候选行的正文判定照常，只在声明缺席时才有的停止行区间与块覆盖延伸写入候选行旁表，由 D8 后处理按当次声明决定去留；其他匹配器拿不到任何声明相关的上下文（第 2.3 节、第 3.7 节第 10 项）。

**待决差异的补充规则**（R1、R2，取代上一版的 `retainsHistoryFor`）。第 8 节中“引擎本来就不产出”的少遮差异，在获批之前由补充规则维持遮蔽。补充规则按待决差异命名，用自己的文法定义，不按历史版本定义：

| 补充规则 | 所在文件 | `pendingDifference` | 产出 |
|---|---|---|---|
| `kv.sep.retain` | `rules/assignment.ts` | `['DB-04', 'DB-05']` | `:=` 中的 `=`、引号键 `=>` 中的 `>` |
| `kv.dangling.retain` | `rules/assignment.ts` | `['DB-06a', 'DB-06b', 'DB-06c']` | YAML 块指示符、嵌套子键名（只第一行）、序列项 `-`（只第一行） |
| `kv.retain-literal-overrun` | `rules/assignment.ts` | `['DB-17a', 'DB-17b']` | 不扫描；`kv.*` 读法以 `overrun` 标签交出的越过 R 的部分 |
| `hdr.url-userinfo.retain-overrun` | `rules/headers.ts` | `['DB-17c']` | 不扫描；`hdr.url-userinfo` 读法越过 R 的部分（组在 R 外配平，或行尾回退） |
| `hdr.authorization.retain-overrun` | `rules/headers.ts` | `['DB-17d']` | 不扫描；`hdr.authorization` 的 `${…}` 组在 R 外配平的部分 |
| `src.retain-literal-overrun` | `rules/source.ts` | `['DB-17e']` | 不扫描；`src.*` 读法越过 R 的部分 |
| `pem.block-cover` | `rules/pem.ts` | `['DB-08', 'DB-18a', 'DB-18b', 'DB-18c']` | 块覆盖独有的位置，每个行片按所在行的类别唯一归入一个子项（第 3.4.4 节） |

- 补充规则**一律产硬区间**，不论登记在哪一层；任何非 D8 放行都不能扣除（R2，【总控裁定】）。理由见第 3.2 节：若是软区间，`rel.ze1` 会把 DB-04、DB-05 补回的单个 `=`、`>` 放行，“未批准即维持遮蔽”静默失效。
- 四条 DB-17 归属规则（覆盖 DB-17a–e 五个子项）本身不扫描文本（【总控裁定】R13）：主规则的读法在被截断时以 `overrun` 标签交出被截掉的部分，引擎在该子项仍待决时把它作为对应归属规则名下的硬区间产出（`rules/table.ts` 的归属表；`validateRuleTable` 校验每个待决子项恰有一条归属规则）。这样实现上只跑一遍读法，而命中计数、分支消融、“去掉补充规则”的变体（第 9.4 节）、获批即删都按归属规则 id 生效；变体只去掉归属规则名下的区间，不去掉主规则。`kv.sep.retain`、`kv.dangling.retain`、`pem.block-cover` 仍是独立扫描的补充规则。
- 主规则（`kv.assignment`、`hdr.url-userinfo`、`hdr.authorization`、来源层五类扫描器等）不带 `pendingDifference`，所以 `RULE_TABLE.filter((r) => !r.pendingDifference)` 恰好只去掉补充规则。
- DB-01、DB-07、DB-19 这类待决项没有补充规则：它们靠“放行谓词不入表”或“不实现该读法”维持遮蔽，变体看不到其释放位置，由差异报告按第 8 节形态单独列出（第 9.4 节）。
- 某个子项获批时，同一提交删除对应的产出分支并把编号移出数组，部分获批只删对应分支；数组为空时删除整条规则（第 3.7 节第 9 项）。被否决的子项，其分支转为常规产出并保持硬强度（`RuleSpec.retainedBy` 写决定编号，第 3.7 节第 8 项断言），fixture 写明决定编号。
- 不能写成补充规则的少遮（多轮级联中的语法字符 DA-02、HEAD 失败即关产物 DA-04，以及差异报告若在 DB-10、DA-03、DB-13 上出现违例）不走这一机制，属于“分列位置的确认”（【待确认 QD-29】）：未获批时相应位置留在期望里，切换停在 Gate-1 逐样本交用户（第 5 节 INV-04、第 9.4 节）。

### 3.2 硬区间与软区间

- **为什么分。** 关键字层的同形歧义最多，误伤集中在这里（运算符、行号、文件引用、方案词）。格式层、PEM 与来源层的命中要么是高置信格式，要么是“这个来源的每个值都当秘密”的显式策略，不应被“看起来像无害结构”的谓词撤销。
- **强度归属。**
  - 硬区间 H：`format`、`pem`、`source` 三层的全部产出；深度超限的 `[redacted-nested-value]`；以及**所有带 `pendingDifference` 的规则**的产出（第 3.7 节第 9 项），不论它登记在哪一层【总控裁定】。这包括独立扫描的补充规则（`kv.sep.retain`、`kv.dangling.retain`、`pem.block-cover` 的待决分支），也包括 DB-17 的四条归属规则（对应 DB-17a 至 DB-17e 五个子项）：它们本身不扫描，主规则读法被截断时给被截部分打上 `overrun` 标签，引擎按归属表把被截部分作为对应归属规则的硬区间产出（【总控裁定】R13，第 3.1 节）。子项被用户否决后由这些规则转来的常规规则带 `retainedBy`，同样产硬区间（第 3.7 节第 8 项）。
  - 软区间 S：`assignment` 层其余规则的产出。
  - 强度由规则表决定，匹配器不能自选（`emit` 不接受强度参数）。
- **规则。** 记 R 为本文本上全部已批准非 D8 放行谓词的放行位置之并，D 为本次调用的 D8 声明字节（第 3.8 节）。最终遮蔽为

  `M = (H − D) ∪ (S − R − D)`

  - 非 D8 放行即使匹配了某个位置，只要该位置被任一硬区间覆盖，它照样被遮，因为它仍在 `H − D` 中；
  - R 只由文本决定（`rel.ze1` 另看 H ∪ S，见第 3.8.1 节），与声明无关；D 只由声明与文本决定，与区间无关。所以 `S − R` 可以先算好并缓存，D 在每次调用时线性扣除（第 6.6 节）。
  - 公式中的 H 是候选行旁表并入之后的硬段：旁表是否并入由 D8 后处理按当次声明决定（见下文“第二条通道”），也在缓存之后进行。
- **补充规则为什么必须是硬区间**（解决 DB-04、DB-05 被 `rel.ze1` 抵消）。实测 `password := "SYNTHETICq"`：v2、HEAD 输出 `password :[redacted] "SYNTHETICq"`，即 `=` 在底线 m 中。新引擎把 `:=` 识别为分隔符，不再把 `=` 当值；DB-04 未获批前，由 `pendingDifference: ['DB-04']` 的补充分支重新产出 `=`。如果这个区间是软区间，`rel.ze1` 看到的是“只由 `=` 组成、长度 1、两侧未遮”的段，会把它放行，“未批准即维持遮蔽”就静默失效。`'password' => 'SYNTHETICr'` 中 DB-05 的 `>` 同理。改为硬区间后，只有 D8 声明字节能扣除它们，而补充分支产出的位置都不是生产者字节。新引擎在 DB-04 获批前的输出是 `password :[redacted] "[redacted]"`，获批后同一提交删除该分支，输出 `password := "[redacted]"`。
- **D8 可以扣硬区间的理由**（修正上一版把三类声明并列的写法）：
  - **代理字节**只有两类：`EvidenceCapture.ts` 拼接 code.search 内容时写入的 `${m.line}: ` 行首（HEAD 约 `:320`），以及 `appendEvidenceAnnotation`（`:545`）写入的 `[evidence] `、`E-n=`、`:start-end` 与 `; `。D8 所选的结论是“批准代理字节的定义”【用户决定】D8，已批准设计决定表的 D8 行同时记载理由“这些字节由整数和 id 生成，不含外部内容”。已批准设计规定检测仍在拼接后的全文上运行，渲染时清除代理字节区间上的遮蔽；RED-P4f 包说明第 1 条补充“不分是哪条规则产生的遮蔽”。所以 `rel.evidence-annotation` 与 `rel.code-search-gutter` 扣除任意强度的区间，但只扣声明给出的逐字字节。
  - **已解析 sourceRef 的数字后缀不是代理字节**。已批准设计写明：sourceRefs 的 `:10-14` 是从外部文本解析出来的，只能经 D8 批准、作为字段级结构豁免处理。D8 所选的结论是“sourceRefs 豁免只在引用已对项目文件索引解析时才批准，并且只豁免纯数字后缀”【用户决定】D8，该行另记“路径仍然遮”。决定没有说这项豁免能否清除硬区间。本设计让 `rel.source-ref` 也扣硬区间【总控裁定】，理由有三：作用范围限定为字段级（字符串叶子整体等于一条已声明的已解析引用，第 3.8.2 节）；只放行数字与 `-`；它唯一的消费方是 processEvents 对开发者数据的逐叶脱敏，那里的来源是 unknown，不存在来源层硬区间，能盖住纯数字后缀的硬区间实际上不存在。按这一默认，在仓批准清单为 DF-04 写入 `kind: release` 条目（第 9.4 节）。这一条是 DF-04 的附带裁定【待确认 QD-25】。用户若推翻，`rel.source-ref` 改为只扣软区间，并补一条必须仍遮的例子：同一引用字面出现在 terminal、secret-bearing 上下文的自由文本中时照常按规则遮。两种写法的实施都等 Gate-0（R17）。
- **D8 的第二条通道：PEM 的识别期排除**。PEM 对生产者字节有两处特殊处理，都不经过 D8 谓词的逐字扣除。D8 原文只规定渲染时清除代理字节，这两处属于总控对 D8 的实施解读【总控裁定】R11【待确认 QD-30】，单列为 INV-04 的通道 (e2)，细节见第 3.8.3 节。PEM 不读声明集合，只经 `PemContext` 取得下面两项输入（第 2.3 节）：
  1. `codeSearchGutter`：台账入口声明它时，状态机把根视图文首与每个裸 `\n` 之后的 `\d{1,7}: ` 当作透明前缀。跳过的位置与 `rel.code-search-gutter` 释放的位置逐字相同，位置判定函数共用；不在转义换行、数组项界、裸 `\r` 等其他逻辑行起点上跳过。分析结果因此依赖这一项，但它只出现在不走缓存的台账入口上（第 3.8.3 节）。
  2. 按形态标出的标注候选行（末行以 `[evidence] E-` 开头，起点是文首或紧跟 `\n\n`；末行匹配函数与 `rel.evidence-annotation` 共用）：PEM 对它照常做正文判定，所以路径里出现 ≥16 的 base64 段时仍按正文遮住；只有“声明缺席时才有”的停止行区间与块覆盖延伸写进候选行旁表，不进主收集器。D8 后处理按当次声明决定旁表去留：末行与某条登记逐字相等时丢弃，否则并回硬段。分析结果与声明无关，可以缓存。
- **效果。**
  - terminal、secret-bearing 来源下，来源层的遮蔽不会被行号栏、文件引用、方案词等非 D8 放行释放。
  - `deploy/.env` 上下文里的 `lib/x.rb:83920174` 由来源层硬遮，`rel.file-line-ref` 即使获批也不释放（HEAD 实测遮住，新版本保持）。
  - `HTTP_AUTHORIZATION=Basic x` 在 terminal 上下文、任意 Authorization 形态在 secret-bearing 上下文中，方案词由来源层硬遮，`rel.auth-scheme` 不释放。这与 Ht 的等号形态、Hs 的全部形态一致（第 3.8.2 节）。
  - code.search 台账内容里，PEM 正文行的 `NN: ` 在声明下可见，`submitEvidenceExpansion` 的 `/^(\d+):/` 行号派生不受影响（U4 1.3）。
  - DB-04、DB-05、DB-06、DB-08、DB-17、DB-18 各子项在获批之前，补充分支产出的位置不会被任何非 D8 谓词释放。

### 3.3 触发词：必要性由结构保证

- `text/triggers.ts` 在加载时收集全部启用规则的触发词，构造 Aho-Corasick 自动机：小写 ASCII，`Int32Array(状态数 × 128)` 完整转移表，非 ASCII 字符回到初态，每个状态沿输出链记录全部命中。
- **触发词取敏感词或前缀本身**，例如 curl 头规则取 `auth`、`cookie`、`token`、`session` 等，而不是 `> `。匹配器只拿到本规则触发词的命中，所以每个区间必然源自某个触发命中，“预过滤漏判导致整条规则跳过”的路径不存在（L15 一类）。来源层的文档级前提（如 `kind: Secret`）由规则在触发命中后自己判定。
- **命中只给出位置，键的边界由键提取决定**。触发命中可以落在标识符内部任意位置，例如 `UPSTREAM_AUTHORIZATION`、`proxyAuthorization` 里的 `authorization`；规则从命中向回取完整标识符（第 3.5.1 节，A1 去重保证每个标识符只回取一次），再按词典判定。`hdr.authorization` 的头名因此没有左边界（第 3.4.3 节）。
- **不由触发词驱动的候选只有两类**，都由快路径引理覆盖：
  1. 键字面量（第 3.5.1 节）：由词法阶段的局部候选列表驱动，只能借 `\u`、`\/` 转义生成敏感词；
  2. 常开规则（`src.secret-bearing-every-value`）：所在来源下快路径本来就不成立。
- 截断说明不作为引擎级触发词，反斜杠也不作为。截断说明索引只在某条规则需要判断切点时按需构建（第 4.2 节）。
- 命中落在输入既有的标记核内，或落在“反斜杠串+引号”记号内，一律丢弃，计 `already-masked`。这是幂等的前提之一。
- **快路径谓词**：原文没有任何触发命中，原文不含 `\u` 或 `\/` 转义，且本来源没有常开规则，才原样返回。正确性引理见第 6.2 节；由“快路径等价”性质测试兜底。
- **伴随触发词**：`validateRuleTable` 要求含 `"`、`\` 或控制字符的触发词在 fixture 里声明伴随触发词（同一规则在命中后还要求的、只含字母数字的触发词），否则构建失败。**例外**：触发词本身含 `\u` 或 `\/` 时免除这项要求，因为原文出现这类触发词时快路径必然不成立，引理不依赖伴随词。当前只有两条：
  - `"data"`（`src.terminal-kubectl-secret`）：伴随 `secret`；
  - `:\/\/`（`hdr.url-userinfo`）：含 `\/`，按例外免除。
  
  第 3.7 节校验第 5 项与第 6.2 节快路径引理按同一口径书写。
- 剩余缺口要靠测试发现：真实形态不含声明的触发词时，规则不会触发。对策是正例与生成器 G 的维度取自真实格式（第 9.7 节）。

### 3.4 格式层与 PEM

本节与第 3.5、3.6 节共用一套字符口径（第 3.5 节开头，【总控裁定】R18）：空白 = ECMAScript `\s`（`isSpace`，含 U+2028、U+2029、U+FEFF），用于跳过与边界；物理行尾 = `\n`、`\r`、`\r\n`（`physicalLineEnd`），用于一切“到行尾”读法与按行判定；水平空白 = 空白减 `\n`、`\r`，U+2028、U+2029 在行内按水平内容处理。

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
- **词中命中扩到词首**（前提 PF-1，【待确认 QD-13】，MM-22）：没有左边界的规则，即 `fmt.google-api-key`，以及 DB-03 未获批时的 `fmt.openai-key`，命中前一个字符属于 `[A-Za-z0-9_-]`（从词中命中）时，区间向左扩到该词的词首（向左取极大 `[A-Za-z0-9_-]` 串的起点）。例：`task-scheduler-module` 由 `ta[redacted-api-key]` 变为 `[redacted-api-key]`；`ghp_<36 位>AIzaSy_-SYNTH…` 整词一个标记。理由是幂等：不扩时第一遍留下的词首片段在第二遍可能自成候选（第 4.6 节引理 F-b，IR-21）。QD-13 不采纳时不扩，该形态列为残余类 IZ-4。DB-03 获批后 `fmt.openai-key` 有左边界，不从词中命中，本条对它不再适用。
- **闸门参数**【总控裁定】：默认与现行 `witnessGate.ts` 的 `RULE_TABLE` 完全相同，见证闸门行为不变，策略 id 不升级，宿主零影响。
  - 逐字保留的内容：上表最后一列的正文、`LEFT_BOUNDARY`（`(?:(?<![A-Za-z0-9_-])|(?<=\\[nrt]))`）与 `RIGHT_BOUNDARY`（`(?![A-Za-z0-9_-])`）、`fmt.jwt` 的 `isJwtCandidateConfirmed`、PEM 的 `pem-private-key-block`（含 `26a3a2b` 单行列分割形态，第 3.4.4 节）、规则顺序（即报告优先级：github-token、github-fine-grained-pat、gitlab-pat、slack-token、stripe-secret-key、npm-token、anthropic-api-key、google-api-key、jwt、pem-private-key-block）。
  - 闸门的规则 id 与命中种类原样保留，拒绝消息格式不变。
  - `fmt.openai-key`、`fmt.aws-access-key-id` 不进闸门。DB-03 无论是否批准都不影响闸门：闸门里没有 `sk-` 规则，`task-scheduler-module`、`risk-assessment-v2` 不会让整份文件被拒。
  - 投影守卫（第 9.10 节）用与闸门相同的参数。
  - 闸门扩展（`sk-` 带左边界进闸门、AWS、`AIza` 与 `ghp_`、`npm_` 长度放宽到遮蔽参数的范围、fine-grained 与 Anthropic 改为遮蔽参数的形态）一律单列，逐条【待确认 QD-21】，默认不扩展。每一项都会改变闸门的拒绝集合与策略 id，需要知会宿主。
- **闸门的验证**：`witnessGate.ts` 现有的 `examples` 与 `negativeExamples` 迁入 `test/fixtures/redaction-rules/` 对应规则的 `gatePositives`、`gateNegatives`，由第 3.7 节校验第 7 项断言；新旧闸门在三仓语料与上述正反例上的逐例比对是一次性 tmp 脚本，结果记入台账，仓内不保留比对测试（【总控裁定】R1）。锚点 RU13-G4 用闸门参数验证三仓源码零命中。

#### 3.4.2 JWT、Bearer

| id | 触发 | 匹配 | 标记 | 闸门参数（现行逐字） | 来源 |
|---|---|---|---|---|---|
| `fmt.jwt` | `eyj` | 三段 base64url，前两段解码后是 JSON 对象（手写字节级判定，不抛异常）；签名段可为空。只剩两段并接切点时，按截断形态命中（修 L03） | token | `(eyJ[A-Za-z0-9_-]{8,})\.([A-Za-z0-9_-]{8,})\.([A-Za-z0-9_-]{16,})` 加 `isJwtCandidateConfirmed` | T1；L03 |
| `fmt.jwe` | `eyj` | 五段 base64url，首段解码为含 `enc` 的 JSON 对象 | token | 不在闸门 | L17，**候选**（QD-18） |
| `fmt.bearer` | `bearer` | `Bearer`（大小写不敏感）后接空白（ECMAScript `\s`，可跨行，与 v2 R3 的 `Bearer\s+` 相同），再接 `[A-Za-z0-9._~+/=-]+`，没有长度下限 | token | 不在闸门 | U1 R3（v2 起）。散文 “Bearer token” 的误伤保留 |

#### 3.4.3 头部与 URL

`rules/headers.ts` 从 `detectors.ts:1720-2570` 移植，保持 T1 语义，删掉多版本专属部分，补上 backlog 中声明范围内的写法，并吸收 R4。四条规则共同遵守三条全局约定：

- **字面量截断**（第 4.1 节）：每个读法先按本节文法求出未截断的区间，再与锚点所在字面量 R 的内侧求交；文法本身不看 R。被截掉的部分带 `overrun` 标签（DB-17c、DB-17d），子项待决时由归属规则产出（见本节末），相对 v2/v3/H 的越界少遮因此不出现。
- **转义单元**（R3(e)）：字符集允许反斜杠的读法，即 `hdr.url-userinfo` 的口令段、Cookie 值、auth-param 值与凭据串，把“奇数个反斜杠加任一字符”当一个单元，不在单元中间结束；“反斜杠串 + 引号”记号仍是停止记号。
- **已遮判定**（第 3.5.3 节）：读法起点是输入中既有的完整标记核，或被引号包着的完整标记核（`"[redacted-token]"`）时，不产区间。

| id | 触发 | 保持 | 本次修补 | 删除 |
|---|---|---|---|---|
| `hdr.authorization` | `authorization` | 方案名加凭据、裸凭据、auth-param 列表（整段一个标记）、`${…}` 配平吸收、紧贴下一个头名时截断（同一行内） | 见下面的文法。要点：头名不设左边界（任何以 `authorization` 结尾的键）；R4 归并（`=` 形态、跨行凭据）；空白与 `authSchemeEnd` 用统一口径；跨行只限两种形态；凭据文法吸收 `$(…)`、`{{…}}`、`<…>` 占位；L05b、L06；只有方案词、没有凭据时遮方案词；凭据位置已是标记核（含带引号的标记核）时不产区间 | 纯引用占位跳过（`$NAME`、`${NAME}`、`{{x}}`、`{x}`、`%s`）与“无字母数字的值不是凭据”否决：两者都是值形态放行，违反 D9（D9 原文把 `$VAR`、`{name}` 列为一律禁止的开放类）。占位按凭据硬遮是 QD-19 选项 A（【总控裁定】R12），新增遮蔽见第 8.4 节 MM-23 |
| `hdr.cookie` | `cookie` | 列表整段一个标记（M02 取舍不变）；Set-Cookie 每个 cookie 只遮第一对的值（DSP-07） | L05：引号含空白时两种读法都遮；L06：未闭合时遮到物理行尾；L07：值后紧贴头名时截断并把头名留给它自己的候选；**Set-Cookie 逗号折叠**：同一行里，逗号后（可带空格）紧接 `cookie-name=` 且该逗号不在 `Expires=` 属性值的日期内时，视为新 cookie 的开始，新 cookie 的第一对值同样遮。DSP-07 的“只遮第一对”按 cookie 计，不按行计；G 的折叠维度以此为判据 | 同上（`sid=${SID}`、`sid={{sid}}` 改为遮值，计入 MM-23） |
| `hdr.url-userinfo` | `://`、`:\/\/` | 花括号配平（可吸收 `${A:-默认值}`、`${{ secrets.X }}`）；纯数字是端口；截断形态 | L01（切点跨换行）；P1：截断预检改为查说明索引；配平组与“无 `@` 时退回遮到物理行尾”的读法先按本来的文法求值，再与 R 的内侧求交，越过 R 的部分带 DB-17c 标签 | — |
| `hdr.azure-sas` | `sig=` | 前导 `? & ;`，同一片段内有 `sv=<四位数字>` | L04：前导 `%26`；`sv=` 在 `sig=` 之后 | — |

**`hdr.authorization` 文法**（R4 归并与 R5 修补，均为【总控裁定】的落实）：

1. **头名**：键提取（第 3.5.1 节）得到的、小写形式以 `authorization` 结尾的键，前缀为任意 `[\w.$-]*`，大小写不敏感。覆盖 `X-Authorization`、`HTTP_AUTHORIZATION`、`UPSTREAM_AUTHORIZATION`、`HTTP_PROXY_AUTHORIZATION`、`proxy_authorization`、`proxyAuthorization`、`upstream.authorization`、`x_authorization`、`$authorization`，与 `keys.suffixes` 同口径。引号键、键字面量解码后的键、键后带一个不配对闭引号记号的键同样适用。上一版只认 `X-`、`HTTP_` 前缀，实测这 6 例 v2、v3、H 都遮凭据而新引擎会外露。
2. **分隔**：键（及其闭定界）与分隔符之间允许任意空白，含换行与行号栏（第 3.5.2 节）；分隔符取 `:`、`=` 或 `:=`（按第 3.5.2 节最长匹配）；分隔符之后跳过水平空白。值可以带一个开引号（`"`、`'`、`` ` ``，或“反斜杠串+引号”），此时凭据在引号内侧。
3. **同行形态**：值起点是方案词 `[A-Za-z][A-Za-z0-9._~+/-]*`，其后至少一个水平空白，再接下列之一：
   - auth-param 列表 `name=value(, name=value)*`：从第一个凭据值所在对的名字到最后一个凭据值止，整段一个硬区间（`ListCover`，M02）；
   - 凭据串 `credentialRun`（见第 6 条）：硬区间；
   - 带引号的凭据 `"x"`（L05b）：遮引号内侧；引号在物理行尾前未闭合时遮到物理行尾（L06）；
   - 完整标记核，或带引号的完整标记核（`"[redacted-token]"`）：不产区间（幂等）。
4. **只有方案词**：值起点是方案词，其后直到物理行尾或文末只有水平空白：
   - 方案词属于识别表 `AUTH_SCHEME_WORDS`（见下）时，按第 5 条形态 X 到下一非空行取凭据；其后没有非空行（已到文末）时遮方案词本身（MM-17）；
   - 不属于识别表时，该词本身就是裸凭据，硬遮（例如 `Authorization: required`）。
5. **跨行形态**（只有两种，限定理由见 V1 新问题“跨行范围超出 R4”）：
   - **形态 X**（方案词与头名同行，凭据在下一行，即 R4 `Basic\s+` 与 R3 `Bearer\s+` 的形态）：凭据 = 下一非空行（可隔多行空行）的首记号，按第 6 条凭据文法取。起点在新行上时不做“紧贴头名截断”，头名照样作为凭据遮住（`Authorization: Basic\nCookie: sid=…` 遮 `Cookie`，与 v2、v3、H 相同；`Cookie` 的值由 `hdr.cookie` 自己的命中遮）。跨行凭据串遇到“其后紧接空白或行尾的 `:`”时止于冒号之前，所以 `Content-Type: json`、`X-Request-Id: 42` 只遮头名，与历史同位。方案词是 `Basic`、`Bearer` 以外的识别表词时，下一行首记号后紧接 `:` 加空白（YAML 子键、HTTP 头形态）就不取作凭据，改按第 4 条遮方案词，避免 `authorization: key\n  value: x` 一类配置被硬遮子键。形态 X 扩到识别表全部方案词是补漏（MM-24）；对 Basic、Bearer 以外方案词的这条限制是【总控裁定】，告知项 QD-31 第 4 处，代价是 `Authorization: Token\n  value: SYNTH` 外露（BL-20，四版与 H 也外露）。
   - **形态 Y**（分隔符之后跳过水平空白即遇到物理行尾或文末）：看下一非空行的首记号 t：t 属于识别表且其后是水平空白加凭据时，按同行形态处理（`Authorization:\n  Bearer SYNTH…`）；t 属于识别表且其后到行尾为空时，再按形态 X 取下一行；否则 t 满足凭据文法且其后不是 `:` 时，t 是裸凭据。其他情况不产区间，交关键字层的悬空键（第 3.5.5 节）。`## Authorization:\n\nRequests must include…` 只把 `Requests` 硬遮成 `[redacted-token]`，与历史同位（历史写 `[redacted]`）；`securitySchemes:\n  authorization:\n    type: http` 不产硬区间，`type` 由悬空键规则处理，DB-06 的“子键名可见”在这个键上仍然成立。
6. **凭据文法**：`rules/headers.ts` 导出 `authValueLayout(text, headerMatch)`（给出值起点、方案词起止与凭据起点）与 `authCredentialAt(text, credentialStart)`（返回凭据种类 `token-run`、`quoted`、`auth-param`、`marker` 或 `null`），`hdr.authorization` 与 `rel.auth-scheme` 都只经这两个函数判定（第 3.8.2 节）：
   - `token-run`：`credentialRun` 非空。`credentialRun` = 下列单元的极大序列，不跨物理行：凭据字符 `[A-Za-z0-9._~+/=:%@!*$-]`（与 HEAD `isCredentialCode` 相同，比严格 token68 多 `: % @ ! * $`）；紧跟 `$` 的配平组 `${…}`、`$(…)`；配平组 `{{…}}`；
   - 凭据起点是 `<` 时，另接受一个占位组 `<[^\s<>]{1,256}>`；
   - 占位组（`${…}`、`$(…)`、`{{…}}` 与起点 `<…>`）算作凭据，是 QD-19 选项 A 的写法（【总控裁定】R12，正文默认）：方案词由 `rel.auth-scheme` 放行，占位硬遮成 `[redacted-token]`。用户选选项 B 时的写法只在第 13 节 QD-19 记载；
   - 单个 `{` 后面不是 `{`、也不跟在 `$` 之后时是对象字面量，凭据串在此结束（保持 HEAD）；
   - 配平组窗口 4096（第 4.5 节）；组在物理行尾前未闭合时不吸收，凭据串在组前结束，计 `unclosed-group`。组是否闭合按未截断的文本判定，组在 R 之外才配平时照常吸收，越过 R 的部分由截断切掉并带 DB-17d 标签（第 4.1 节“先求值、再求交”）；
   - 完整标记核返回 `marker`；带引号的凭据（内侧以 `token-run` 或完整标记核开头，含 `"[redacted-token]"`）返回 `quoted`；`startsAuthParam` 成立时返回 `auth-param`。`marker` 与内侧是标记核的 `quoted` 不产区间（已遮判定）；返回 `null` 时按第 4 条“只有方案词”处理。
7. **识别表 `AUTH_SCHEME_WORDS`**（只用于识别第 4、5 条的形态，不决定任何放行）：`Basic`、`Bearer`、`Digest`、`Token`、`Bot`、`Negotiate`、`NTLM`、`OAuth`、`HOBA`、`Mutual`、`ApiKey`、`Api-Key`、`Key`、`JWT`、`DPoP`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256`、`vapid`、`PrivateToken`（DA-01 封闭表并上 HEAD `BARE_SCHEME_WORD`），大小写不敏感。放行词表由 `rel.auth-scheme` 自己维护（默认 `{Basic, Bearer}`）。
8. **空白口径**：同行的“方案词后空白”是水平空白（含 U+00A0、U+FEFF、U+2028 等，R18），`authSchemeEnd` 不再只跳空格与制表符；`Authorization:` 与 `Basic` 之后各用一个 U+00A0 代替空格时，新规则与 v2、v3、H 同样遮凭据。

**实测对照**（脚本与输出在 台账 `redaction-unified-2026-10-23/verification/rev2-work/O3/`：`run.ts` 跑四个冻结副本与现行门面三种上下文，`sim.ts` 按本节文法推演，`compare.ts` 逐位比较；台账记录结果）：

| 形态 | 历史 | 新规则 | 相对历史 |
|---|---|---|---|
| `UPSTREAM_AUTHORIZATION=Basic SYNTH…` 等 6 例（第 1 条） | v2、v3、H 遮凭据；v0、v1 外露 | 遮凭据，`Basic` 可见 | 无少遮 |
| `Authorization: Basic\nCookie: sid=SYNTH…`、`Authorization: Basic\nX-Request-Id: 42` | v2、v3、H 遮下一行头名 | 同位 | 无少遮 |
| `Authorization: Token\nSYNTH…`、`Authorization: Digest\n  username="a", response="SYNTH…"` | 四版与 H 都外露下一行 | 形态 X 遮下一行凭据 | 多遮（补漏），MM-24 |
| `Authorization: Bearer {{token}}`、`<YOUR_API_TOKEN>`、`$GITHUB_TOKEN`、`${TOKEN}`、`${{ secrets.TOKEN }}`、`$(cat token.txt)`、`Basic $CREDS`、`Bearer ***` | 四版与 H 全部原样 | 占位作为凭据硬遮，方案词由 `rel.auth-scheme` 放行（QD-19 选项 A） | 多遮，MM-23 |
| `Authorization: Bearer "abc SYNTH…`（引号未闭合） | 四版与 H 都外露 | 遮到物理行尾（L06） | 多遮（补漏），归 MM-17 |

**DB-17 归属规则**（【总控裁定】R2、R13；判据以第 4.1 节 DB-17 表为准，下表是本节两条的摘要）：`hdr.url-userinfo`、`hdr.authorization` 的读法被截断时，被截掉的部分 [end(R), e)（e 是未截断的终点）带 `overrun` 标签交给引擎。两条归属规则本身不扫描文本，`pendingDifference` 各列一个子项；子项待决时，引擎按 `rules/table.ts` 的归属表把带该标签的部分作为归属规则的硬区间产出，命中计数记在归属规则名下；子项获批时删除归属规则，被截部分丢弃（第 3.1 节、第 8.2 节）。`validateRuleTable` 校验每个待决子项恰有一条归属规则。

| 归属规则 id | 子项 | 文法判据（摘要；JSON 合法性性质测试的排除名单由判据独立生成，第 9.6 节） | 产出（被截掉的部分） | 历史实测 |
|---|---|---|---|---|
| `hdr.url-userinfo.retain-overrun` | DB-17c | 候选的 `://` 位于 R 内，口令段含 `${` 或 `{`，且未截断的授权段读法越过 R 的终点：配平组在 R 之外才闭合，或组到物理行尾仍未配平而走“退回遮到物理行尾”读法 | 授权段读法越过 R 的部分 | `["https://u:${X:-y", "b"]` H 遮到行尾；`["https://u:${X", "y}@h"]` H 遮 `${X", "y}`；v0–v3 不遮 |
| `hdr.authorization.retain-overrun` | DB-17d | 头名位于 R 内，凭据串中紧跟 `$` 的 `{` 组在 R 之外才闭合，凭据串因吸收该组越过 R 的终点 | 凭据串越过 R 的部分 | `["Authorization: Bearer ${X", "b}"]` H 遮 `${X", "b}`；v0–v3 不遮 |

`hdr.cookie` 的未闭合引号与 `hdr.authorization` 的 L06 读法在 HEAD 上不越过字面量终点（实测 `["Cookie: a=\"x", "b"]` 原样），截断不造成少遮，这两个读法不带 `overrun` 标签。DB-17a、DB-17b 属于关键字层（第 3.5.3 节），DB-17e 属于来源层（第 3.6 节）。

#### 3.4.4 PEM：状态机加块覆盖

**组成**：`pem.*` 状态机 6 子句与 `pem.block-cover` 取并集，两者都产出硬区间。块覆盖默认启用【待确认 QD-23】，恢复暂停补丁原定的“与 v3 R13 区间取并集”。上一版删掉了这层并集，v3 覆盖的位置因此少遮，却没有列为差异。本节修订轮二稿改了五处：

- 块覆盖改用自身文法定义；
- 块覆盖按逻辑行切成行片产出，标记按行分类分配；
- 块覆盖的补充规则字段改为差异子项数组，子项按产出分支划分；
- D8 跳过的位置与放行谓词逐字对齐；
- 规定标记核在行分类中的计法。

这五处改动都是为了让第 4.6 节的 PEM 再入引理成立。

- **状态机来源**：采纳暂停补丁 `tmp/review-patches/RED-P4c-paused.*`（台账副本 `redaction-unified-2026-10-23/patches/`） 中 `pemStateMachine.ts` 的 6 个子句，常数原样保留：`bodySegmentMin 16`、`ELISION_WINDOW 80`、`gapSegmentMin 32`、`gapLineWindow 128`、`headerlessLineLength 64`、`headerlessLead MII`。下面四个返工点是对补丁的修改，块覆盖自身文法另列于后。

- **返工点 1：线性。** 第一轮复查驳回补丁的原因是：单物理行载体上，每个停止行都向前看 128 条逻辑行，加上换行查找重复扫描，总量超线性。改法：
  - 词法阶段一次收集全部 `-----END <label>-----` 所在的逻辑行号，存成有序数组；
  - “停止后 128 行内有没有同标签 END”用单调指针在数组上查；
  - 逻辑行游标保证每条逻辑行只被访问常数次；
  - 块覆盖从每个 BEGIN 标记起只做一次正向扫描。正文字符类不含 `-`，所以扫描不会越过下一个 BEGIN 或 END 标记，各块的扫描区互不重叠，总量 O(n)；
  - 行片切分沿用同一张分隔记号表，用单调指针。

- **返工点 2：逻辑行与分隔记号。** PEM 在每个视图上用同一套分隔记号切逻辑行，所以同一块私钥在原文视图与各层子视图上的行结构一致。分隔记号如下：

  | 种类 | 文法 | 是否“换行类” |
  |---|---|---|
  | 物理行终止 | `\r\n`（算一个）、`\n`、`\r`，即全稿的 `physicalLineEnd` 原语 | 是 |
  | 转义换行 | 任意长度 k ≥ 1 的反斜杠串后接 `n` 或 `r`；反斜杠串后接 `u000a`、`u000d`（十六进制大小写不敏感）；`\r` 转义后紧接 `\n` 转义时合为一个 | 是 |
  | XML 字符引用 | `&#10;`、`&#13;`（与紧随的物理行终止合为一个） | 是 |
  | JSON 数组项界 | `"…",\s*"…"` 中两个引号之间的 `",\s*"`。在通过校验的 JSON 子串内，只有两个字面量是同一个 JSON 数组的相邻元素（按 `jsonShape` 给出的角色）时才算；对象成员之间的 `","` 不算。JSON 子串之外（例如校验不通过的源码字符串数组）按文法判定 | 否（含引号） |
  | 源码拼接 | `"…"\s*\+\s*"…"` 中的 `"\s*\+\s*"` | 否（含引号） |
  | properties 续行 | 行尾单个反斜杠加物理行终止（分隔记号是那个行终止） | 是 |

  - 转义换行覆盖 SEC-08 形态：单引号串里带 `\n`、没有 END 的截断私钥。反斜杠串在任意层都算，例如原文视图上两层嵌套的 `\\n` 也是分隔记号。这样原文视图不会把嵌套载体里的整段私钥当成一行；如果当成一行，`\\n` 之后的 `n` 会被算进 base64 段，渲染时又会切开转义单元。
  - **行终止口径**（R18【总控裁定】，告知项 QD-31）：PEM 的逻辑行只按上表切分，表中第一行就是全稿统一的 `physicalLineEnd`。U+2028、U+2029、U+FEFF 属于 `isSpace`（ECMAScript `\s`），在行内是水平内容：不切逻辑行，在块覆盖的字符类里按空白处理，处在被遮段内时照遮。v3 R13 同样把它们当正文空白吞掉，所以这里相对 v3、Ht、Hs 不少遮；渲染的换行守恒也只针对 `physicalLineEnd`（INV-06，第 4.6 节）。
  - **截断**（第 4.1 节第 3 项）：PEM 的锚点是每条逻辑行的起点。每条逻辑行上的区间，截断在该行起点所在的最内层 JSON 字面量的终点。分隔记号本身不遮，所以 PEM 可以经数组项界进入下一个数组元素里的逻辑行；对象成员之间不构成分隔，PEM 文本在成员值的终点结束（例如 `{"a":"-----BEGIN …\nMII…","b":"x"}`）。
  - **分隔登记**（R3(a)【总控裁定】）：块覆盖区间 [s, e) 内部的单元 (N)（见下文文法第 2 条），凡不是结构换行记号的（所在文本没有通过 JSON 校验，或只处在行内片段里，第 4.1 节），由 `rules/pem.ts` 调用 `PemContext.markSeparator` 登记。登记用所在视图的坐标，由引擎按转义单元映射回原文，写入根结构记号表的保留值“PEM 分隔记号”。所以第 1 层视图里登记的 `\n`，在原文中可能是 `\\n`，放回时照原文字节写出。渲染把登记的记号当作结构记号：在它处切行片，并原样放回（第 4.4 节第 3 条）。块覆盖的文法在 `&`、`#` 与更长的反斜杠串处终止，所以在同一视图里，[s, e) 内能登记的只有单元 (N)。PEM 检查区内、块覆盖区间之外被其他规则吞掉的换行类分隔记号是否也登记，是差异 DB-19【待确认 QD-27】：未获批时不登记，归残余类 IZ-1（第 4.6 节）。含引号的项界一律不登记。
  - 所有 PEM 区间（状态机子句与块覆盖行片）都不包含分隔记号本身。

- **返工点 3：生产者字节（D8，INV-04 (e2)；QD-30 告知项）。** `MatchContext` 不携带声明。PEM 只经 `PemContext`（第 2.3 节）取得两样与文本形态有关的输入：布尔量 `codeSearchGutter`，与引擎按形态标出的“标注候选行”。两者的位置判定都在 `text/producerBytes.ts`，与 `releases.ts` 共用。除 `codeSearchGutter` 外 PEM 分析与声明无关；`codeSearchGutter` 只由不走缓存的台账入口设置（第 3.8.3 节），所以缓存路径上的分析结果与声明无关，可以缓存（第 6.6 节）。
  - **行号栏透明前缀【总控裁定】**：只在 `codeSearchGutter` 为真时启用，并且只在**根视图**（原文）的文首或紧跟裸 `\n` 之后的位置，把 `\d{1,7}: ` 当作透明前缀。这些位置与 `rel.code-search-gutter` 释放的字节逐字相同。转义换行、数组项界、裸 `\r` 之后，以及任何子视图里，都不启用；code.search 只按 `\n` 切行，`m.content` 里可以有裸 `\r`。透明前缀不构成 base64 段，不计入缩进，也不参与行分类，所以 `11: MII…` 与 `MII…` 分类相同。
    - 块覆盖不读 `codeSearchGutter`，文法与 v3 相同：code.search 文本里，扫描在行号栏的 `:` 处停下。块覆盖与其他规则覆盖到的行号栏字节，一律由 D8 后处理扣除（`rel.code-search-gutter` 可扣硬区间，第 3.8.2 节）。识别期不另做排除。
  - **标注候选行旁表【总控裁定】**：引擎按形态标出候选行，即文本末行以 `[evidence] E-` 开头，并且前面是 `\n\n` 或位于文首。这一步不读声明（第 3.8.3 节第 6 步）。PEM 对候选行照常做正文判定：候选行有 ≥16 的段且处在正文态时，按正文行遮，标记写 private-key。只有在声明缺席时才会有的那部分区间，经 `PemContext.emitCandidateOnly` 写入候选行旁表，不进主收集器：
    - **停止行区间**：候选行若按当前状态是停止行，它的停止行区间写入旁表。候选行是末行，它之后没有行，所以它是否成为停止行不影响任何其他行的分类（续扫要求 END 在停止行之后），旁表只需收这一行自身的停止行区间。
    - **块覆盖延伸**：块覆盖的字符类不含 `[`，扫描在候选行起点之前停下；去掉尾部空白后，[s, e) 也不含前面的 `\n\n`。所以这一部分按文法恒为空，接口仍对块覆盖开放，RU07-P6 断言它为空。
    
    D8 后处理按当次声明决定旁表去留：末行与某条登记逐字相等时丢弃旁表，并扣除该条的 `proxyRanges`；否则把旁表并回硬段（第 3.8.3 节第 6 步）。这是识别期的 D8 排除，列入 INV-04 (e2)，由第 9.6 节的性质 `f(x, decl) ⊇ f(x, ∅) − 声明字节 − 候选行旁表位置` 约束。
  - **读取边界**：只有 `rules/pem.ts` 读 `PemContext`，由静态守护检查（第 3.7 节第 10 项）。未声明时，同形的行首照常参与 PEM 判定；未登记的同形末行，旁表并回硬段。两者都由 RU07-P6 的反例断言。
  - **效果**：
    - code.search 台账里 PEM 正文行的 `NN: ` 可以还原；
    - `head -3 key.pem` 后追加的登记标注行不再被当作停止行遮住，固定字节可见（v0–v3 与 HEAD 都不遮这一行）。路径字节按内容判定：标注紧跟在截断 PEM 的正文之后、路径里有 ≥16 的 base64 段时，这一行按正文行遮路径段，固定字节仍由 D8 扣除，例如 `[evidence] E-1=[redacted-private-key]:1-3`。这是正文判定照常进行的直接结果，QD-30 的方向 B 可推翻它。

- **返工点 4：再入（标记核在行分类中的计法）。** 这是第 4.6 节 PEM 再入引理依赖的规定：
  - `[redacted-private-key]` 标记核在行分类中算作一个 base64 段，同时满足正文门槛（≥16）与续扫门槛（≥32 且含数字）。它只参与分类，本身永不被遮，也不与相邻的段合并。
  - 其他标记核既不是段，也不是载体标点。只含它们与载体标点的行，分类为停止行。
  - `...`、`…` 紧跟标记核时不算省略说明。
  - 无头正文的 64 字符段两侧不得紧贴标记核。理由：第一遍的遮蔽只会把段截短，不会把段加长，截短后恰好剩 64 字符的段不是原文里的整段。
  - END 标记所在行在标记之前的部分：有 ≥16 的段时按正文行处理（正文与 END 同在一行的单行或粘连写法）；否则既不是正文行，也不是停止行，不产区间，也不触发续扫。这个前缀的历史覆盖由块覆盖的 DB-08 分支保持（见下）。暂停补丁原来把这个前缀当停止行；改成现在这样，是为了让 DB-08 独占这些位置。

- **`pem.block-cover` 的文法【总控裁定】**（`rules/pem.ts`；`pendingDifference: ['DB-08', 'DB-18a', 'DB-18b', 'DB-18c']`；硬区间，非 D8 放行一律不能扣除）：
  1. **锚点**：BEGIN 标记 `-----BEGIN ` + L + `PRIVATE KEY` + 可选的 ` BLOCK` + `-----`，其中 L = (`[A-Z0-9]+` 加一个空格)\*。证书标签不匹配。
  2. **正文扫描**：从 BEGIN 标记之后起，反复按下面三种单元的优先顺序取极大前缀，遇到哪种都不匹配的字符就停：
     - (H) 头单元：六个头名之一（`Proc-Type`、`DEK-Info`、`Version`、`Comment`、`Hash`、`Charset`），后接 `: `，再接一串不含 CR、LF、`\` 的字符（取到最长）。头名在任意位置都可以开始，不要求位于行首。
     - (N) 转义单元：单个反斜杠加 `n` 或 `r`。更长的反斜杠串使扫描终止。
     - (C) 一个字符，属于 `[A-Za-z0-9+/=]` 或 `isSpace`（ECMAScript `\s`，含 U+2028、U+2029、U+FEFF）。字符类不含 `#`、`*`、`-`、`_`、`.`、`:`、引号与括号。
  3. **结束标记**：扫描停止处若紧接同 L、同后缀的 `-----END … PRIVATE KEY[ BLOCK]-----`，它是本块的 END。END 标记本身不覆盖。
  4. **区间**：对扫描得到的正文，从两端去掉空白与 (N) 单元，得到 [s, e)。为空就不产出：单独的 BEGIN 常量、正文只有空白与转义换行的块都不遮。
  5. **不读声明**：块覆盖不读 `PemContext` 的 `codeSearchGutter`，覆盖到的行号栏字节由 D8 后处理扣除（返工点 3）。字符类不含 `[`，扫描不会进入标注候选行。
  6. **按行片产出**：[s, e) 在内部的分隔记号处切开，每段称为一个**行片**，各自产出一个区间。分隔记号本身不进行片。只含空白的行片照常产出（遮住），渲染时写空串（第 4.4 节）。行片按所在逻辑行的状态机分类分两类：
     - 正文类行（正文行、标记尾所在的 BEGIN 行、省略行、续扫正文行、无头正文行）上的行片，标记取 `[redacted-private-key]`，同时写入 PEM 正文层（第 4.3 节第 1 项）；
     - 其他行（停止行、停止之后被吞的行、正文态中的载体行与空行、没有长段的头行、END 行前缀）上的行片，标记取 `[redacted]`，只写硬层。
     
     状态机的正文类子句（`pem.body`、`pem.marker-tail`、`pem.elided-line`、`pem.gap-rescan` 的续扫正文行、`pem.headerless-body`）同样同时写入硬层与 PEM 正文层；`pem.stop-line` 只写硬层。段的标记由第 4.3 节第 6 项按“行片是否与 PEM 正文层相交”决定。
  7. **分隔登记**：[s, e) 内部、不是结构换行记号的单元 (N) 经 `PemContext.markSeparator` 写入根结构记号表（见返工点 2“分隔登记”），渲染原样放回【总控裁定】。v3 在 R13 区间内同样逐个放回这些转义换行，所以这一条相对 v3 与 HEAD 没有可见差异。
  8. **来源备注**：这一文法与 v3（`b60a61e`）的 `PEM_PRIVATE_KEY` 正则加 `pemContentBounds` 给出的区间逐例相同。U1 §3.13 记载的 R13 只作来源说明，不作定义。逐例相同的核对用一次性 tmp 脚本完成，结果记入台账，仓内不留新旧对照测试。上一版说块覆盖覆盖 `#`、`*`、` * ` 行前缀，这是错的：实测 `# `、` * ` 前缀的 PEM 在 v0–v3 与 HEAD 下都不遮，这些位置不在 m 里。

- **块覆盖的差异子项与产出分支**：每个行片按下表归入且只归入一个子项。某个子项获批，就删除该子项的产出分支；四个子项全部获批，才删除整条规则（第 3.7 节第 9 项、第 9.4 节）。获批只删除块覆盖独有的位置；状态机对正文段与停止行段的遮蔽不受影响。

  | 子项 | 行片所在的逻辑行 | 典型独有位置 | 获批后仍遮（状态机保证） |
  |---|---|---|---|
  | DB-08 | END 标记所在行、标记之前的部分（不是正文行时） | `// -----END`、`+-----END` 中的 `//`、`+`；`cat -n` 的 `     3` | END 行前缀里 ≥16 的段（按正文行；声明的 code.search 行号栏除外） |
  | DB-18a | 正文类行；正文态中的载体行与空白行；BEGIN 行的标记尾 | 正文行间的缩进；`//`、`+`、`cat -n` 行号与制表符等行前缀；`==` 等载体标点 | 正文行上的全部 base64 段，含行号与路径前缀里的段（声明的 code.search 行号栏除外） |
  | DB-18b | 头行：行片以 (H) 头单元开始的行 | `Proc-Type: 4,ENCRYPTED`、`DEK-Info: AES-128-CBC,` 的头名与标点；`Version`、`Comment` 整行 | 头行上 ≥16 的段（按正文行，例如 DEK-Info 的 IV） |
  | DB-18c | 停止行，以及停止之后、没有被续扫判为正文的行 | 停止行的行前缀；DC-08 中注释 BEGIN 之后被吞的代码行 | 停止行上的 base64 段 |

  DB-08 与 DB-18a 按“是否 END 行”划分，互不重叠；每个块覆盖行片只归入一个子项，批准清单的 visible 区间与分支消融（第 3.7 节第 9 项）不会把同一位置归给两个条目。

- **子句**（正反例放在 `test/fixtures/redaction-rules/pem.json`）：

| 子句 | 语义 | 标记 | 修什么 |
|---|---|---|---|
| `pem.body` | BEGIN 之后的正文行：只要有一段 ≥16 的 base64，该行所有 base64 段都遮，包括行号与路径前缀上的段（声明的 code.search 行号栏除外） | private-key | v3 R13；L07e–h；V4-3、V4-5 |
| `pem.marker-tail` | BEGIN 同一行的剩余部分，短段也遮 | private-key | L07 系列 |
| `pem.elided-line` | 带截断说明的行：残段遮，继续扫描（说明透明） | private-key | L07i；TRN-01、TRN-03 |
| `pem.stop-line` | 第一条非正文行是停止行，行上的 base64 段也遮 | `[redacted]` | L-15 的 PEM 部分：硬遮停止行上的 base64 段（含键名 `password`），关键字层独立遮值，全表并集在 RU-09 断言（第 3.5.7 节；RU07-P1 保留这一部分）；DSN 尾段 |
| `pem.gap-rescan` | 停止后 128 行内有同标签 END 时续扫 | private-key | L09a/b |
| `pem.headerless-body` | 无 BEGIN：连续两行（中间只允许载体行）各有一段恰好 64 字符、以 `MII` 开头、两侧不贴标记核的 base64 | private-key | 无头正文 |
| `pem.block-cover` | 本节自身文法，按行片产出 | 正文类行 private-key，其余 `[redacted]` | v3 覆盖位置（DB-08、DB-18a/b/c） |

- 证书不在范围内，只匹配 `PRIVATE KEY [BLOCK]` 标签。单独的 BEGIN 常量、正文为空时不遮。
- 已知误伤保留：注释里出现 BEGIN 后吞掉代码（PAIR-6、DC-08），由块覆盖的 DB-18c 分支保持。
- 候选（QD-18）：`MIG`、`MHc` 开头与 76 列折行的无头正文、SSH2 与 PuTTY 写法，先在三仓语料上测误伤再定。

### 3.5 关键字与赋值层

这一层同形歧义最集中。设计要点：键由词典判定、不看值；值的边界有统一定义，且 ⊇ 历史并集；不对值形态做任何放行；同一读法内的跳过只按值起点判定，并配子集引理。

**字符口径**（全设计统一，【总控裁定】R5、R18）：只有两种原语，由 `text/lexer.ts` 单源提供。

- **空白** `isSpace` = ECMAScript `\s`：`\t`、`\n`、`\v`、`\f`、`\r`、空格、U+00A0、U+1680、U+2000–U+200A、U+2028、U+2029、U+202F、U+205F、U+3000、U+FEFF。用于跳过与边界判定。`isSpace` 与 `/\s/` 在 65536 个码元上逐个等价（沿用 HEAD `isRegexSpaceCode` 的做法）。
- **物理行尾** `physicalLineEnd` = `\n`、`\r`、`\r\n`（算一个）。用于一切“到行尾”读法，以及全部按行的判定：悬空、缩进、行号栏、行级 JSON 校验、PEM 逻辑行、渲染的换行守恒。
- **水平空白** = 空白减 `\n`、`\r`。U+2028、U+2029 在行内是水平内容：作为空白参与跳过与边界，不开新行；处在被遮段内时照遮，与 v0–v3、H 一致，不相对 Ht、Hs、v3 少遮。
- 理由：历史实现没有一处把 U+2028、U+2029 当行尾。实测 Ht 对 `export TOKEN=abc def` 后接 U+2028 再接 `SYNTH…` 整段遮，若把 U+2028 当行尾就会少遮。上一稿“行结构按四个行终止切行、读法终点按物理行尾”两套口径并存，同一行在不同读法里切法不同；本稿统一为物理行尾，这一细化作为告知项列入 QD-31。
- 孤立 `\r` 的实测（本轮 台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/` 的 `cr.json`、`cr2.json`）：H 的 `hdr.url-userinfo` 回退与 Ht 的 verbose 头行在孤立 `\r` 处停止，关键字层与格式层的“到行尾”读法按物理行尾取终点不少遮；只有 T3 来源层（Ht 的 `src.terminal-env`、Hs 的常开规则）找行尾只认 `\n`，会越过孤立 `\r` 遮到下一个 `\n`（Ht 的 verbose 头行不在此列，见第 3.6 节）。来源层这两类读法沿用 T3 只认 `\n`，是对 R18 字面的局部例外，由【总控裁定】R29 确认（第 3.6 节，告知项 QD-31 第 5 处）。
- 实测 `password` 加 U+00A0 再加 `= SYNTH…`、`token` 加 U+FEFF 再加 `: SYNTH…`、`token:` 加 U+2028 再加 `SYNTH…` 在 v0–v3 与 H 上全部被遮；新规则同样遮住（最后一例中 U+2028 是水平空白，`SYNTH…` 是同一行上的值，由裸值 E 遮）。

#### 3.5.1 键：词典、分类器与键字面量解码（`rules/keys.ts`）

```ts
export const SECRET_KEY_LEXICON = Object.freeze({
  /** 后缀词：键（小写）以这些串结尾即敏感。字符串后缀，不要求词边界，保留 PGPASSWORD、mytoken 等历史覆盖。 */
  suffixes: [
    'password', 'secret', 'token', 'apikey', 'api_key', 'api-key', 'authorization', // K0（v-pre 起）
    'passwd', 'passphrase',                                                       // T2（RED-P4d）
  ],
  /** 待确认的后缀（QD-14）：credential、credentials。 */
  pendingSuffixes: ['credential', 'credentials'],
  /** 整段词：分词后某一段恰好等于它。pwd 只在连接串语境启用（QD-14）。 */
  wholeWords: [{ word: 'pwd', context: 'connection-string' }],
  compoundHeads: ['secret', 'private', 'access'],
  fusedWords: ['secretkey', 'privatekey', 'accesskey'],
  qualifierWords: ['primary', 'secondary', 'old', 'new', 'current', 'backup'],
  qualifierDigits: true,
  /** 元数据模式的子串词（与现行 processEvents、PCV 正则 /api[_-]?key|token|secret|password|authorization|credential/i 逐例相同，另加 T2）。 */
  metadataSubstrings: ['apikey', 'api_key', 'api-key', 'token', 'secret', 'password', 'authorization', 'credential',
                       'passwd', 'passphrase'],
});
```

**键的提取**：下列四种来源取并集，同一键位置只处理一次。

1. **裸标识符**：触发命中所在的完整标识符 `[\w$.-]+`，要求前一个字符不属于 `[\w$.-]`。同一标识符的多个命中只处理一次，按标识符起点去重，不回扫（A1）。
2. **引号键**：引号内的键文本。引号可以是 `"`、`'`，也可以是“反斜杠串+引号”（`\'password\'`、`\"password\"`）。
3. **键字面量**（修正上一版的全局配对）：
   - 词法阶段在每个视图上把**每个未转义 `"` 与下一个未转义 `"` 之间**的串作为一个局部候选，与 v2/v3 `JSON_FIELD` 的局部正则等价；
   - 候选内含至少一个反斜杠、闭引号之后跳过空白紧接 `:` 或 `=` 时，分类器先做宽松 JSON 字符串解码再分类，例如 `{"password": "SYNTHETICesc"}`、`{"password": 1}`；
   - 相邻两个引号之间至多一个候选，每个字符至多属于一个候选，解码总量 O(n)；
   - 上一版用全局正向配对。在 `say "hi\n{"password": …}`、截断片段 `..."}, {"password": …}]`、`echo "start\n{"password": …}` 中，键落在任何一对配好的引号之外，不被解码，原文也没有触发词。实测 v2、v3、H 遮住，上一版外露；
   - 原文触发扫描看不到 `password` 里的 `password`，所以键字面量不由触发词驱动；快路径引理（第 6.2 节）说明这类键只能借 `\u`、`\/` 生成敏感词，而含这两类转义的输入不走快路径。
4. **键后的不配对闭引号**：来源 1、2 得到的键之后，允许一个可选的闭引号记号（`"`、`'`，或“反斜杠串+引号”），然后再接空白与分隔符。
   - 这对应 v1–v3 分隔符规则 S 键后的 `["']?`（U1 第 228 行；v3 `b60a61e.ts:39-49`），覆盖引号错位与截断；
   - 实测 `xpassword": "SYNTH…"`、`password' = 'SYNTH…'`、`say "hi\n{"my/token": "SYNTH…"}`、`user password": "SYNTH…"` 在 v1、v2、v3、H 上都遮，上一版外露，新规则遮住；
   - 有这个记号的键在分隔符判定里按引号键处理（引号键 `=>`、wrapped 形态）。

- **分词**按 `_ - . $` 与大小写边界，线性实现，不用 `([A-Z]+)([A-Z][a-z])` 这类会回溯的正则（Q6、C8）。
- **文本模式分类**：后缀 ∨ 整段词（语境满足）∨ 复合 ∨（去掉末尾限定词后满足前三者之一）。
- **`pwd` 的语境限定**：只在 ODBC/ADO 连接串里启用，即 `pwd` 前一个非空白字符是 `;`，或同一个 `;` 分隔串里出现 `uid=`、`user id=`、`server=`、`database=`、`driver=` 之一。这是对键的语境限定，不看值，不违反 D9。`env` 输出里的 `PWD=/home/…` 不遮；V6-2 `Driver={ODBC Driver 18};Server=db;Uid=sa;Pwd=SYNTHETICpwd;` 遮。
- **复合键对所有值形态生效**：删除 v3 的 E5（复合键的非字面量值不遮）。`SECRET_KEY = this.is.SYNTH`（PAIR-3 的泄漏面）会被遮（QD-17，多遮）。
- 不敏感的键直接丢弃，不回到键后重扫（Q2 消失）。

#### 3.5.2 分隔符

```ts
export const SEPARATORS = Object.freeze([
  { token: '::=', enabled: true,  provenance: 'D10' },
  { token: ':=',  enabled: true,  provenance: 'D10（Go；kv19；L12a）' },
  { token: '??=', enabled: 'pending', provenance: 'RED-P4d 待定（QD-15）' },
  { token: '||=', enabled: 'pending', provenance: 'RED-P4d 待定（QD-15）' },
  { token: '?=',  enabled: true,  provenance: 'D10（Makefile）' },
  { token: '=>',  enabled: 'quoted-key-only',
    provenance: '引号键：已批准设计阶段 4 测试要求 8 的 L12b；裸键 => 待定（QD-15）' },
  { token: '+=',  enabled: false, provenance: 'D10：4 处命中 3 处误伤' },
  { token: '=',   enabled: true,  provenance: 'K0 起' },
  { token: ':',   enabled: true,  provenance: 'K0 起' },
]);
```

- **键（及其闭定界）与分隔符之间允许任意空白，包括换行**。这与 v0–v3 的 `\s*[:=]` 一致：四个版本都遮 `const password\n  = "SYNTHETICmultiline";` 和 `password\n= SYNTHETICvalue123`。实现用“下一个非空白位置”的单调指针，O(1) 摊还。
- **跨行时跳过行号栏**（R5）：键与分隔符之间跨行时，若下一行行首是行号栏，且与键所在行的行号栏形态相同、编号连续，就跳过行号栏再找分隔符（文法见第 3.5.5 节）。`10: const password\n11:   = "SYNTH…";` 在四版与 H 上都外露，新规则遮住（多遮，补漏）；G 的“行前缀 × 键与分隔符间跨行”交叉维度因此成立（第 9.7 节）。
- **前面紧挨奇数长反斜杠串的字符不是分隔符**（如 `token\=x`）。这保证值起点不会落在某个转义单元的被转义字符上，第 6.2 节裸值 E 的子集引理依赖它。
- 分隔符按最长匹配取。**分隔符之后**先跳过水平空白：随即遇到物理行尾或文末（悬空；`token:` 后接 U+2028 再接值不算悬空，U+2028 是水平空白，值在同一行上按第 3.5.3 节求值），或（只在分隔符为 `:` 时）是 YAML 块指示符，就交悬空键规则（第 3.5.5 节），v0–v3 分隔符后 `\s*` 的跨行覆盖由它保留；否则按第 3.5.3 节求值。
- v3 `SEPARATOR` 对 `==`、`=>`、`::` 的排除删除，回到 v0–v2 的“首字符”语义：
  - `token == x` 取 `=`，值为 `=`，再由 ZE-1 放行（D9）；
  - `password::SYNTHETICx`（L12e）取 `:`，值 `:SYNTHETICx` 由裸值 E 遮住；
  - `DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTHETICq"`（L12c）由“运算符前导值”遮住（第 3.5.3 节）。
- 引号键（含带不配对闭引号的键）的 `=>` 默认启用：L12b `'password' => 'SYNTHETICruby'` 是已批准必遮项，所以引号键 `=>` 不再列为待定。若用户就 QD-15 否决裸键 `=>`，不影响引号键。
- **裸键 `=>` 的实际结果**（写入 QD-15、QD-16）：裸键 `=>` 不是分隔符时，`token=>x` 取 `=`，值 `>x` 由 E 遮；无空格的 `token=>"x"` 走运算符前导值，`>` 由 `rel.ze1` 放行（DF-01），`x` 被遮，输出 `token=>"[redacted]"`（v2、H 遮 `>`、露 `x`）。所以即使 QD-15 不启用裸键 `=>`，“`=>` 后紧接引号”的形态也会被遮，这是 MM-20 的一部分。
- **DB-04、DB-05 的补充规则** `kv.sep.retain`（`pendingDifference: ['DB-04', 'DB-05']`，产出**硬区间**，【总控裁定】R2）。它随关键字层的命中独立扫描，不是 DB-17 那样接收 `overrun` 标签的归属规则（R13）：
  - DB-04 分支：分隔符取 `:=` 时，产出其中的 `=`（v2、H 位）；
  - DB-05 分支：引号键分隔符取 `=>` 时，产出其中的 `>`（v2、H 位）。
  - 上一版没有写明软硬。若是软区间，`rel.ze1` 会放行这些单个运算符，DB-04、DB-05 批准与否就不影响输出（V1 新问题）。硬区间不受非 D8 放行扣除，所以未批准时 `password := "S"` 输出 `password :[redacted] "[redacted]"`，`'password' => 'S'` 输出 `'password' =[redacted] '[redacted]'`，与历史同位。子项获批时删除对应分支。

#### 3.5.3 值文法（`kv.assignment`）

值从分隔符后跳过水平空白开始，按第一个字符分派：自上而下取第一个适用的起始类别；同一类别内多种读法取并集。第一行“输入既有标记核”优先于其后全部类别，包括 `[` 开头的容器类别（标记核本身以 `[` 开头）；已遮判定是全设计的全局约定，格式层、头部与来源层同样适用（第 3.1 节）。“反斜杠串+引号”记号在词法阶段整体识别，是原子单位，任何读法都不从记号内部起止。**键层级 k** 指键闭定界引号的反斜杠数（裸键与普通引号键为 0）。

| 起始 | 读法 | 遮什么 | 形态 | 依据 |
|---|---|---|---|---|
| 输入既有标记核 | 已遮判定 | 见下文 | — | 幂等 |
| `"` 或 `'` | **引号值** | 引号内侧，引号保留。闭引号是下一个同种未转义引号。单引号值两种读法：撇号 `\w'\w` 作定界、不作定界，两种都遮（`carrier-ambiguous`）。找不到闭引号时遮到文末（受 JSON 字面量边界截断，第 4.1 节），计 `unterminated-quote`。空值 `""`、未闭合空值 `password="` 写零宽标记（与 HEAD、DSP-08 一致） | bare | v2 R9/R10、v1 KV1 |
| 反斜杠串（长 k′）+ 引号 q | **转义引号值**：从该记号之后到下列最早者之前：下一个“同为 k′ 个反斜杠 + q”的记号；反斜杠数少于 k′ 的 q 记号（含裸 q），即**层级终止**（适用范围与实测见表后）；文末（受字面量截断）。**并上**：从该记号之后起算的裸值 E | 内侧 | bare | 修 HEAD 的 `\'` 泄漏；层级终止不相对 v0–v3、H 少遮（`say {\"password\":\"abc" then …` v0–v3、H 都止于 `"` 或不遮） |
| `[` 或 `{` | **容器** | 感知字符串的括号配对，取各读法的并集：`"` 与 `'` 定界 ×（撇号作定界／不作定界）×（反引号作定界／不作定界）。反引号只在同一物理行内有配对时才作定界，否则当普通字符（R5）。各读法独立配对，取最远的结束位置；任一读法未闭合就遮到文末（受字面量截断），计 `unclosed-container`；键层级 k ≥ 1 时，读法遇到反斜杠数少于 k 的引号记号即视为未闭合，止于该记号之前（层级终止，适用范围同转义引号值）。**容器续串**：从容器结束处起再取一个裸值 E 并入（遇未配平的 `}`、`,`、引号、空白即停），所以 `{"token": [1, 2]}` 的闭合 `}` 不被吞 | 键带 `"` → `wrapped`；带 `'` → `wrapped` 用 `'`；裸键 → bare | v3 R12；v0；L10a |
| 分隔符为 `:`，且 `[\|>][+-]?\d?[+-]?` 之后直到物理行尾或文末只有水平空白（或以空白开头的 `#` 注释，QD-31 第 3 处） | **YAML 块指示符**，交 `kv.dangling`；指示符本身由 DB-06a 补充规则维持遮蔽 | — | — | 第 3.5.5 节；先于运算符前导值判定（R5） |
| `=<>!\|&` 组成的运算符串，**其后紧接**（无空白）非空白字符 | **运算符前导值**：运算符串本身按裸值产出，并在运算符串之后的位置按本表再求一次值（取并集） | 运算符串加后续读法 | 同各分支 | 修 L12c `PASSWORD=="SYNTHETICq"` |
| 其他 | **裸值 E** | 见下 | 键带引号 → `wrapped`；否则 bare | v0/v1 R5 ∪ v2 R11 |

**层级终止的适用范围与实测**（【总控裁定】R19）：层级终止只在关键字层（`kv.*`）的转义引号值与容器读法中使用；来源层的引号读法不用它，按 T3 原读法取终点（第 3.6 节）。在通过校验的 JSON 层级里，标准转义下第一个反斜杠更少的同种引号记号就是 R 的闭定界（第 4.1 节第 4 项），层级终止与截断给出同一终点；在非 JSON 文本里它是否会少遮，本轮做了实测（台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/lt.json`，七种运行：v0–v3、H、Ht、Hs）：

- 14 个非 JSON 探针覆盖 `\"` 值中途出现裸 `"`（含其后有空白、有第二个裸 `"`、在 `echo "…"` 内）、Python repr 与 `$'..'` 的 `\'` 值中途出现裸 `'`、三层 `\\\"` 值中途出现 `\"`、k = 1 的容器中途出现裸引号；
- unknown 上下文下，v2、v3、H 对 `\"` 值都止于裸 `"`（它们经孤立转义区域或字面量区域解码，区域在裸 `"` 处结束，见第 4.1 节“区域”），v0、v1 不遮；`\'` 值、三层值与容器四版与 H 都不遮。层级终止的结果在 14 例上都 ⊇ 历史，没有新增少遮，不列 DB 子项；
- Ht、Hs 在部分探针上遮到文末（例：`password=\"abc"SYNTHz\" rest` 的 Ht，以及全部 14 例的 Hs），来源都是 T3 来源层，由新来源层按 T3 读法维持；
- 代价（如实记录，不构成回退）：`echo {\"password\":\"abc"SYNTHdef\"} tail` 中 `SYNTHdef` 在 unknown 下仍外露，与 v2、v3、H 相同。若不用层级终止、只靠截断，这类非 JSON 形态会遮到下一个 `\"`，属于多遮；本稿不采用，理由是层级终止与历史的区域边界同口径，且让嵌入 JSON 子串在未通过校验时（截断表里没有它）也不吞外层引号。

**裸值 E 的定义**（R3(e)）：从起点向后取极大串，按“单元”前进：

- 奇数长反斜杠串加其后任一字符是一个单元（被转义的字符可以是空白、逗号、`}`、物理行尾；被转义的是 `\r\n` 时两个字符同属这个单元，所以行末反斜杠续行整段遮）；偶数长反斜杠串是一个单元；
- 反斜杠串后紧接引号时构成“反斜杠串+引号”记号，E 在记号之前停止；
- 其余字符各为一个单元：遇到空白、`"`、`'`、`,` 停止；遇到 `}` 时，若它闭合的是串内开启的 `{` 就吸收，否则停止。
- **不做末尾标点剪除**：v0/v1 遮过的末尾 `;`、`)`、`]` 照样遮（剪除列为 DC-05，建议不批准）。结果为空则不产区间。
- 单元化修的是 V3 的“边界吸附”反例：`export PASSWORD=abcSYNTH\ defSYNTH` 上一版 E 停在 `\` 之后、渲染把转义空格吸进段，第二遍又遮 `defSYNTH`。现在 E 越过 `\ `，一次遮到 `defSYNTH` 末尾，渲染不再需要吸附。`\,`、`\` 加制表符同理；`abc\\ def` 中 `\\` 是偶数串，E 在空格处停，与历史相同。相对四版与 H 多遮转义空白、转义逗号之后的部分，计入 MM-25。

**E ⊇ 历史并集**：

- v2 的值串是“到第一个 `;{}[]()`、空白、引号或逗号为止”的前缀，它是 E 的前缀；
- v0/v1 的值串 `[^\s"',}]{8,}` 遇 `}` 必停，也是 E 的前缀（E 只会在配平的 `}` 处更长）；
- v0/v1 的值串可以含反斜杠，E 只在“反斜杠串+引号”记号处停止，而 v0/v1 在引号处也停止，所以停止点不早于 v0/v1；
- 单元化只让 E 在“奇数反斜杠加空白或逗号”处更长，不会更短。

所以 E ⊇ v0 ∪ v1 ∪ v2 串，没有例外。由性质测试对照 U1 附录 C 的生成器验证（锚点 RU06-K4）。第 3.5.2 节保证值起点不落在单元中间，所以从任一值起点起的单元划分与从更早值起点起的划分一致，第 6.2 节 E 的子集引理照常成立。

**定界补并**（R3(e)，修 V3 反例“另一读法吞掉闭定界”）：

- 只遮内侧、保留定界的读法（引号值、转义引号值、`hdr.*` 的带引号值）经 `SpanInit.delims` 登记一对（开定界，闭定界），引擎把它们写进稀疏旁表。
- 定界补并只在一处执行（【总控裁定】R15）：`merge.ts` 中根上归并之后、非 D8 放行之前。若某读法的闭定界被并集覆盖、开定界没有被覆盖，就把开定界并入同一强度的区间。新并入的定界可能覆盖别的读法的闭定界，按工作表处理，每个定界至多并入一次，总量 O(定界数)。`MappedSpan` 不携带定界坐标，渲染阶段不做定界吸附。采用“并入开定界”而不是“补一个遮到文末的未闭合读法”，因为前者遮蔽范围更小。
- 效果：`password="abcSYNTH token='x" rest' tail` 第一遍得到 `password=[redacted]' tail`，第二遍 `password=` 的值只有标记核，判为已遮。上一版输出 `password="[redacted]' tail`，第二遍 `"` 找不到闭引号，遮到文末。转义引号载体 `{\"password\":\"abc token='x\"} rest' tail` 同理，得到 `{\"password\":[redacted]' tail`。
- 相对 v2、v3、H（`password="[redacted]" rest' tail`）多遮开引号与 ` rest`，计入 MM-25。

**运算符前导值与 DF-01 的关系**：`if (token == "x")` 中值是 `=` 后接空格，不满足“其后紧接”，只产出 `=`，由 ZE-1 放行，`"x"` 不遮，DF-01 保持。`PASSWORD=="SYNTHETICq"` 中 `=` 后紧接 `"`，引号值读法遮住 `SYNTHETICq`，`=` 由 ZE-1 放行，输出 `PASSWORD=="[redacted]"`。代价：无空格的压缩代码 `if(token=="x")`、`token==="x"`、`token=>"x"` 与 L12c 字节同构，`x` 会被遮（MM-20）。适用范围是带选项的决定项【待确认 QD-16】：

- 选项 A（本设计默认）：运算符前导值对所有键生效，接受 MM-20；
- 选项 B：只在键为全大写常量名 `[A-Z0-9_]+`、且运算符串后紧接引号或容器开符时生效。覆盖 L12c；`if(token=="x")`、`token=>"x"` 不再被遮；`dbPassword=="x"` 这类混合大小写键的同形值外露（四版与 H 也外露，不构成回退）。

选项 B 的差别只在“运算符后紧接引号或容器开符”的形态上：运算符后紧接其他字符时，E 本来就从运算符起覆盖到值末尾（`DB_PASSWORD==SYNTH`、`JWT_SECRET=!SYNTH` 两个选项下都遮）。

**已遮判定（一般形式）**：一个读法的结果区间若只由输入既有的标记核、空白与结构记号组成，不产区间，计 `already-masked`；否则整段遮（例如输入里写死的 `password=[redacted]SYNTH`）。这保证第二遍处理时 `password=[redacted];`、YAML 块里逐行的 `[redacted]` 都稳定。

**删除的 v3 放行**（D9：值形态放行一律禁止）：E2（`= < > ! |` 开头的值）、E3（case 标签、带空格的三元）、E3′（类型名、类型表达式、`&x`、`X?`、`X|Y`、`X[…]`）、E5（复合键的非字面量值）。结果是 L-01、L-02 与 case、三元的回退被修复；类型注解一类误伤回到 HEAD 的现状（D2、D9 已接受），由路由兜底。

**JSON 原子值**：键带 `"` 时（例如 `"password": 123`、`true`、`null`），E 渲染为带引号的标记，引号层级按第 4.3 节由键引号推出。这与 v2/v3/HEAD 一致，也修了 T3 写出 `"port":[redacted]` 使 JSON 失效的问题。

**认证键**：键的小写形式以 `authorization` 结尾时（任意前缀，含 `=` 形态与解码后的键字面量），值按上表求（首个裸串，例如 `Bearer`），关键字层的区间是软区间；凭据由 `hdr.authorization` 的硬区间遮（第 3.4.3 节）；方案词是否可见只由 `rel.auth-scheme` 决定（第 3.8 节）。

**字面量截断与 DB-17 归属规则**（关键字层部分；【总控裁定】R2、R13、R27）：

- **R 的定义**与第 4.1 节第 1 项一致：R 是包含锚点的最内层 JSON 字符串字面量，值字面量与键字面量都算，只排除候选自身的引号键（键文本恰为该字面量内侧的那个键字面量）。所以 `{"password='x": 1}` 中的赋值不得越出这个键字面量，而 `"password": …` 的值读法与悬空读法不受键自身截断。
- **先求值、再求交**：`kv.assignment` 的每个读法先按本节文法求出未截断的区间，再与 R 的内侧求交。被截掉的部分在下表判据成立时带 `overrun` 标签（DB-17a 或 DB-17b）。
- **归属规则** `kv.retain-literal-overrun`（`pendingDifference: ['DB-17a', 'DB-17b']`）本身不扫描文本。子项待决时，引擎按 `rules/table.ts` 的归属表把带该标签的部分作为它的硬区间产出，命中计数记在它名下；子项获批时删除对应分支，数组为空时删除整条规则。第 9.4 节“去掉 `pendingDifference` 规则的变体”只去掉归属规则名下的区间，`kv.assignment` 主规则照常运行。
- `kv.sep.retain`、`kv.dangling.retain` 不是归属规则，是随关键字层命中独立扫描的补充规则（第 3.5.2、3.5.5 节）。

判据以第 4.1 节 DB-17 表为准，这里列出与本层有关的两条；JSON 合法性性质测试的排除名单由判据独立生成（第 9.6 节）：

| 子项 | 文法判据（摘要） | 产出（被截掉的部分） | 历史实测 |
|---|---|---|---|
| DB-17a | 锚点在 R 内；值起点是不带反斜杠的 `'`；两种单引号读法中至少一种在 R 的终点之前找不到闭引号 | 该读法越过 R 的部分：从 R 的终点到未截断的终点（下一个可配对的 `'` 或文末） | `{"a":"password='abc","b":"x"}`、`["password='abc", "b"]`：v2、v3、H 遮到文末 |
| DB-17b | R 在本视图中以裸 `"` 定界；键是裸标识符或不带反斜杠的引号键；分隔符后跳过水平空白恰好落在 R 的闭 `"` 上。主规则把这个闭引号当作值起点，照常求引号值读法；读法起点不在 R 的内侧，按截断整条丢弃，带 DB-17b 标签 | 该引号值读法：从闭引号之后到下一个同种未转义引号之前，或文末 | `{"a":"token: ","b":"x"}`、`{"a":"password:","b":"z"}`：v2、v3、H 遮 `,`；`["token: ", "xSYNTH"]`：遮 `, ` |

转义引号值与容器读法在 HEAD 上不越过字面量终点（实测 `{"a":"{\"password\":\"abc","b":"x"}` 中 v2、v3、H 只遮 `abc`），截断不造成少遮，这两类读法不带 `overrun` 标签。不在任何 R 内的锚点（非 JSON 文本、键自身就是字面量的 `{"password":"abc`）上，未闭合引号仍遮到文末（DC-09）。

#### 3.5.4 转义引号载体

**现象**（评审在 HEAD 上实测）：unknown 与 terminal 上下文下，`{\'password\': \'hunter2SYNTHETICpw\'}` 和 `$'password=\'…\''` 原样输出。原因有两个：视图只解码 JSON 合法转义，`\'` 是非法转义，宽松解码按原字节保留；值文法遇到“反斜杠串+引号”时选择跳过，交给视图，而视图并不覆盖这个区域。

**修法**：

1. **键识别**：引号键允许“反斜杠串+引号”作为定界。键后的闭定界被整体跳过，然后再找分隔符；键后的不配对闭定界同样适用（第 3.5.1 节第 4 条）。
2. **值读法**：值起点是记号（k′ 个反斜杠加引号 q）时，采用“转义引号值”读法（第 3.5.3 节表，含层级终止），并上从记号之后起算的裸值 E；E 在下一个记号处停止。两种读法都不包含记号本身，所以第二遍处理时两种读法的结果都恰好是标记核，判为已遮（第 4.6 节幂等反例 1 的修正）。
3. **闭定界被别的段吞掉**：按第 3.5.3 节“定界补并”把开定界记号并入同一段，第二遍不会出现缺闭定界的开记号。
4. **不再“跳过交给视图”**：只有当该区域确实被某个子视图覆盖时，视图内的引号值读法才参与；即使如此，原文上的转义引号读法照样运行，两者取并集。
5. **线性**：词法阶段把所有记号按 (k′, q) 分组，存为有序位置数组；“下一个同组记号”用每组的单调指针；“下一个反斜杠数更少的 q 记号”用按 q 分组、按反斜杠数分层的前缀最小表，O(1) 查询。
6. **G 新增维度**：Python repr（`{\'k\': \'v\'}`，嵌在 JSON 字符串里或裸露）、shell `$'..'`、`\\\'` 多层、闭定界被另一读法吞掉的交叠（不同 q 交叠），各取 unknown、terminal、secret-bearing 三种上下文。规则正例写入 `kv.assignment.json`。

#### 3.5.5 悬空键与结构（`kv.dangling`）

分隔符之后跳过水平空白即遇到物理行尾或文末，或分隔符为 `:` 且值是 YAML 块指示符时，按下列规则分派。记 K 为键所在行，L 为 K 之后第一条非空行（可隔空行）。缩进在去掉行号栏之后计算。

**JSON 键的成员值**（【总控裁定】R26，先于分支选择）：

- 条件：候选的键是它自身的引号键字面量，且 `jsonShape`（第 4.1 节“JSON 结构扫描”）在本视图把这个字面量标为键（对象成员名），并给出了它的成员值区间。
- 读法：不走分支 1、2，而在成员值上按第 3.5.3 节值文法求值。成员值是字符串时遮引号内侧，定界照常登记；是数字、`true`、`false`、`null` 或容器（对象、数组）时，整个成员值写成 `wrapped`，引号层级由键引号按第 4.3 节第 7 项推出。成员值之后的 `,`、`}`、`]` 与空白不在区间内。
- 例：`{\n  "password":\n    "SYNTHETICpw",\n  "b": 1\n}` 输出 `{\n  "password":\n    "[redacted]",\n  "b": 1\n}`，与 v1–v3、H 相同，仍是合法 JSON；`{"token":\n  12345678}` 输出 `{"token":\n  "[redacted]"}`，与 v2、v3、H 相同；`{"token":\n  [1, "SYNTHarr"]}` 输出 `{"token":\n  "[redacted]"}`，与 v3、H 相同（本轮 台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/jk.json` 实测）。若按分支 1 或 2，会把 `"SYNTHETICpw",` 整段写成 bare 标记，JSON 失效。这条读法是第 4.1 节 JSON 合法性定理条件 3 与 INV-15 的前提（锚点 RU06-K15）。
- `JSON.stringify` 嵌套时，键在解码后的子视图里是 JSON 键，读法在子视图上执行并按转义单元映射回原文；原文视图上的同一候选，值起点是转义换行，裸值 E 只含结构换行记号，按已遮判定不产区间（第 4.1 节“结构换行”）。
- 条件不成立时（所在文本没有通过 JSON 校验，例如截断的片段，或候选不是 JSON 键），照常按下面的分支选择处理。

**分支选择**（【总控裁定】R5）：

- **分支 1**（YAML 结构）要求同时满足：
  - 分隔符是 `:`；
  - K 上键之前没有语句关键字：K 去掉缩进与行号栏后，键之前的词里不出现 `if`、`elif`、`else`、`while`、`for`、`with`、`class`、`def`、`async`、`except`、`case`、`match`、`lambda`、`try`、`finally`；
  - L 比 K 缩进更深。
- 值是块指示符而 L 不比 K 更深时，块为空，不走任何分支、不产区间（指示符本身由 DB-06a 维持遮蔽）；v2、H 在这种形态上也只遮指示符。
- 其余情况一律走**分支 2**。这包括：分隔符为 `=`、`:=` 等代码赋值；`if token:`、`elif token:`、`while not password:`、`class Token:`、`with open(p) as token:`、`case password:` 一类语句块头。语句关键字是对键所在行的语境限定，不看值，不违反 D9。

**分支 1**：

- **块标量**（值是块指示符）：L 起、比 K 更深的各行，从首个非空白字符（去掉行号栏之后）遮到物理行尾。
- **嵌套映射**：比 K 更深的各行按模式栈处理，每行一次，每层压弹各一次，O(行数)：
  - 处于块标量模式：从首个非空白遮到物理行尾；
  - `子键: 值`：遮值（从 `: ` 之后第一个非空白到物理行尾），子键保留；
  - `子键: |`、`子键: >`（块指示符）：对更深的行压入块标量模式；
  - `子键:` 悬空，且它的下一非空行更深：压入映射模式；
  - `子键:` 悬空，且它的下一非空行不更深：本行不遮任何字节，模式不变；这个子键作为独立候选走分支 2（见下面的跳过判据），它的目标行可能落在外层块内，也可能在外层块之外（修 V6 问题四）；
  - `- 项`：遮项，从 `-` 之后第一个非空白起到物理行尾；`-` 与其后空白保留，第二遍仍识别为序列项（否则空白被吞成 `-[redacted]`，第二遍按“其他行”把 `-` 也遮掉）；
  - 其他行：从首个非空白遮到物理行尾。
- **跳过判据与子集引理**（修 V6 问题一至三）：
  - 外层分支 1 覆盖的行上，内层悬空候选只有在它自己也会走分支 1（它的下一非空行比它更深）时才跳过；
  - 此时它的块全部在外层块内，外层模式栈对这些行的处理与内层分支 1 的处理由同一份“行 → 模式”判定得出，所以内层遮蔽位置 ⊆ 外层遮蔽位置；
  - 会走分支 2 的内层候选一律执行；每条非空行至多是它前一条非空行的分支 2 目标，总量仍为 O(n)；
  - 这一跳过以“候选会走分支 1 且位于外层块内”为条件，不是按键位置跳过，与第 6.2 节 A2“不得按键位置跳过”不冲突。引理的证明写在第 6.2 节。
- **实测**（V6 `yaml-probe.ts` 与本轮 `compare.ts`）：
  - `password:\n  token:\nabcdefgh1234SYNTH`：v0、v1、H 遮第 3 行，v2、v3 不遮。内层 `token:` 的下一行不更深，走分支 2，遮第 3 行，无少遮；
  - `10: password:\n11:   token:\n12: abcdefgh1234SYNTH`：四版与 H 都外露 `abcdefgh1234SYNTH`（v2、v3、H 只遮 `11:`、`12:`）。新规则中外层分支 1 遮 `11:`，内层 `token:` 走分支 2，把 `12: abcdefgh1234SYNTH` 遮成一个软区间（行号栏可见与否随 DB-01），多遮（补漏）；
  - `password:\n  token:\n  hunter2SYNTHkey: x`：v0、v1、H 遮 `hunter2SYNTHkey:`。内层分支 2 遮它，外层另遮 `x`；
  - `password:\n  token:\n  other: SYNTHval`：四版与 H 都外露 `SYNTHval`，新规则遮住。

**分支 2**（下一行首值）：

1. L 没有识别出行号栏：从 L 的首个非空白字符起取裸值 E，即 v0–v2 分隔符后 `\s*` 跨换行的历史读法。
2. L 识别出行号栏时（【总控裁定】R20）：产出**一个**软区间，从行号栏起点（L 的行首，含行号栏前的水平空白）起，到“行号栏之后按第 3.5.3 节值文法求得的值终点”与“从行首首个非空白字符起的裸值 E 的终点”两者中较远者止。读法 1 的历史位（`6:`）包含在内。

例如 `Token:\nabcdefgh1234`、`10: const password =\n11: getPassword();`。代码赋值不走分支 1：`const password =\n    fetch(\n      url,\n    );` 只遮 `fetch(`，与 v2 一致。不做“下一行像兄弟键就不遮”的判定，因为那是值形态放行。

**行号栏文法**（封闭，用于跳过、缩进计算与分支 2 的值起点，不等于放行；与第 3.8.2 节 `rel.line-gutter` 同一张表）：G1 `^[ \t]*\d{1,7}: `；G1′ `^[ \t]*\d{1,7}:` 紧接一个完整标记核（第一遍之后的形态，与 G1 算同一形态，R3(c)）；G2 `^[ \t]*\d{1,7}\|` 后可有一个空格；G3 `^[ \t]*\d{1,7}\t`（`cat -n`）；G4 `^<非空白路径>:\d{1,7}[:-]`（`grep -n`）。识别条件：两行（K 与 L，或第 3.5.2 节键与分隔符跨行的两行）有相同形态的行号栏，并且编号连续（n, n+1）。

**行号栏的可见性只由放行决定**（澄清 DB-07 的归类）：

- 分支 2：行号栏在上面那个软区间之内。`rel.line-gutter`（DB-01）获批时放行行号栏的可见字节（行号栏前的水平空白、编号、`:` 与其后一个空格，第 3.8.2 节），`5: token:\n6: SYNTHv` 输出 `5: token:\n6: [redacted]`；未获批时整段一个标记，第一遍输出 `5: token:\n[redacted]`。两种配置第二遍都不变（第 3.8.2 节“幂等”）。上一稿把行号栏与值拆成两个软区间，未获批时输出 `5: token:\n[redacted] [redacted]`，作废。
- 分支 1：L 识别出行号栏时，把 L 的行号栏（含其前的水平空白，不含其后空白）产出为软区间，维持 v2、v3、H 在 `10: password:\n11:   prod: x` 中遮 `11:` 的历史位。
- 行号栏是否可见由 `rel.line-gutter`（DB-01）与 `rel.code-search-gutter`（D8，DF-03）决定。DB-07 随 DB-01 是否批准而定，不属于“引擎不产出”，不写补充规则（迁移计划 RU-06 第 7 项相应删去 DB-07）。
- “跳过行号栏”只影响缩进计算与值起点，不把行号栏排除在区间之外。

**DB-06 补充规则** `kv.dangling.retain`（`pendingDifference: ['DB-06a', 'DB-06b', 'DB-06c']`，产出硬区间，R2；随关键字层命中独立扫描，R13）：

- **DB-06a**（块指示符）：分隔符为 `:` 且值是块指示符时，产出指示符本身（`|`、`|-`、`>2`、`|2-` 等），与 v2、H 同位。
- **DB-06b**（嵌套子键名）、**DB-06c**（序列项 `-`）：走分支 1 的键，在 L 没有识别出行号栏时，产出 L 去掉缩进后的首个裸值 E。E 以 `:` 结尾（子键名，如 `prod:`）时属 DB-06b，恰为 `-` 时属 DB-06c。这正是 v2、H 在 L 上遮的位置（只有第一行）。L 有行号栏时，历史遮的是行号栏而不是子键名，由上面的软区间维持，本规则不产出区间。
- 子项获批时删除对应分支。

**分支 1 的误伤如实披露**（MM-06，范围按本节修正）：

- 语句关键字之后的键已改走分支 2，Python 一类块头不再整块遮。实测 `if token:`、`class Token:`、`while not password:`、`elif token:`、`with open(p) as token:`、`case password:` 六例，新规则与 H 同位；
- 剩余误伤：JS/TS 对象字面量 `password:\n    getPassword(),` 会把更深缩进的后续行遮到物理行尾，直到缩进回落；TS 多行参数 `token:\n    string,` 遮 `string,`（H 遮 `string`）；
- `while not password:\n    password = prompt()` 第二行是独立的敏感赋值，单趟并集遮 `prompt()`（H 因级联吞掉键而没有遮），属 MM-01 一类。

#### 3.5.6 类型标注赋值、命令行、待定写法

- **类型标注赋值**（`kv.typed-declaration`）：敏感键以 `:` 为分隔符、值不悬空时，在 [分隔符之后, SE) 内找第一个独立的 `=`（任意深度）：前一个字符不属于 `= < > ! + - * / % & | ^ ? :`，后一个字符不是 `=`、`>`。SE 是下面定义的语句终点。找到时，从 `=` 之后第一个非水平空白字符起，**遮到 SE**（SE 是 `;`、`,` 或闭括号时不含 SE 本身，SE 是物理行尾时遮到行尾），区间末尾的水平空白保留；整段是一个区间，不再按值文法分段求值，引号、括号、运算符与语句内后续的 `=` 都在区间内。只取第一个独立的 `=`，后续的 `=` 已落在区间内，不另求值；找不到时本规则不产区间。已遮判定（第 4.6 节引理 S）：区间起点处若是输入既有的完整标记核，跳过它及其后的水平空白，从下一个字符起遮到 SE，跳过后为空则不产区间；所以第一遍输出 `= [redacted];` 在第二遍不再产区间，而 `= [redacted] + SYNTH;` 中标记核之后的部分照遮。例如 `let token: Token | undefined = SYNTH;` 遮 `SYNTH`，`let token: T = getSecret("SYNTH", x);` 遮 `getSecret("SYNTH", x)`，`let token: T = SYNTH, other = 1;` 遮 `SYNTH`（深度 0 的 `,` 是 SE），`let token: string = "SYNTH";` 遮 `"SYNTH"`（引号一并在区间内；v0–v3、H、Ht 都外露）。多遮（MM-08）。
  - **语句终点** SE 取下列最早者（【总控裁定】R5、R16，第 6.2 节按同一口径书写）：与键同深度的 `;` 或 `,`；把深度降到键所在深度以下的闭括号；物理行尾。
  - **深度**（尖括号计入，【总控裁定】R16）：按括号栈计深（与第 6.2 节同一语义）：`(`、`[`、`{`、`<` 入栈；`)`、`]`、`}` 先弹出栈顶连续的未闭合 `<`，再弹出配对的开括号；`>` 只在栈顶是 `<` 时作闭括号弹出，否则是普通字符；`=>`、`->` 中的 `>` 与 `<=`、`>=` 都不计。尖括号计入深度只用于本规则，由第 6.2 节单独一张语句终点表实现，不影响其他规则的括号配对。
  - **理由**：失败即关。计入时，比较或移位运算符里不配对的 `<` 只会让 `;`、`,` 落到更深一层，语句终点退到物理行尾，结果是多遮；不计入时，`let token: Record<string, string> = SYNTH;` 中深度 0 的 `,` 提前结束语句，`SYNTH` 外露。这一口径作为告知项列入第 13 节，用户可推翻；推翻时 `Record<…>` 一类泛型的初值列为已知残余。
  - **实测**：`let token: { a: string; b: number } = SYNTH;`、`let token: Record<string, string> = SYNTH;`、`let token: Token | undefined = SYNTH;`、`function f(token: string = SYNTH) {}` 四例，四版与 H 都外露 `SYNTH`，新规则遮住（`Record<…>` 例中关键字层的裸值 E 另遮 `Record<string`，与 v0–v2、H 同位）。第一例的容器读法还会遮类型字面量 `{ a: string; b: number }`（四版与 H 不遮，归 DC-01 一类误伤）。`token: a < b; x = v` 中不配对的 `<` 让 `;` 处于更深一层而不终止语句，SE 退到物理行尾，第一个独立的 `=` 是 `x = v` 的 `=`，遮 `v`，只会多遮；`let token: T = a < b, c = SYNTH;` 同理 SE 是物理行尾，`a < b, c = SYNTH;` 整段被遮（与第 6.2 节例、第 8.4 节 MM-08、RU06-K14“从值遮到物理行尾”同一输出）。历史各版在这几例上都外露：v2、v3、H、Ht 只遮类型或 `a`，v0、v1 不遮；Hs 由常开规则遮到行尾（台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/td.json`）。
- **命令行**：`--<敏感键> <值>`（仅 `--` 长选项，以空白分隔，下一个记号不以 `-` 开头，覆盖 V6-1）；`curl -u user:pass`、`--user user:pass`（遮第一个 `:` 之后，覆盖 V6-4）。来源：SEC-05、RED-P4d。
- **RED-P4d 待定写法的处置**：

| 写法 | 提议 | 理由 |
|---|---|---|
| `token := v`、`::=`、`?=` | 启用 | D10 已批准；L12a |
| `password ??= v`、`\|\|=` | 待确认（QD-15），倾向启用 | 多遮方向 |
| 引号键 `'password' => '…'` | 启用 | L12b，已批准必遮项 |
| 裸键 `token => "x"`（Perl/Ruby） | 待确认（QD-15），倾向不启用；不启用时带空格的写法进 backlog | 与箭头函数字节同构。无空格的 `token=>"x"` 经运算符前导值实际遮 `x`（第 3.5.2 节，QD-16） |
| 悬空键后带 `NN:`、`NN\|`、`path:N:` 的下一行值 | 遮值 | 第 3.5.5 节 |
| HOCON `${?X}`、`${X}tail`；`password=${DB_PASS}SYNTHETICtail`（L12d） | 按值遮 | 引用一律遮（D9、PAIR-4）；E 配平吸收 |
| YAML `!secret name` | 首个记号 `!secret` 按值遮 | 与 v0–v2 一致 |
| `token: Token \| undefined = SYNTH` | 遮 `Token` 与 `SYNTH` | 类型标注赋值 |
| `password: Hunter{1}SYNTH}` | 遮 `Hunter{1}SYNTH`，末尾未配平的 `}` 可见 | v0/v1 也止于 `}`，不构成少遮 |
| logfmt 载体 | 无需特殊规则 | 并集修 V5-1 |

#### 3.5.7 为什么并集能修 V5-1、L-14、L-15

- **V5-1**（`msg="bad token: " password="SYNTHpw"`）：`token:` 的值从 msg 的闭引号起算，误吞 ` password=`（误伤，与 v2 相同）。`password` 自己的命中独立产出 `SYNTHpw` 区间。跳过只按“同一读法内值起点落在已产区间内”判断。
- **L-14**（`password=postgres://admin:SYNTH@db/SYNTHdb`）：`password` 的裸值 E 是整段 DSN，与 `hdr.url-userinfo` 的口令段取并集。
- **L-15**（截断 PEM 的下一行 `password: SYNTHleak`）：两族取并集。
  - 历史：v3 输出 `…\n: SYNTHETICleak`，键名被 PEM 吞掉、值外露；H 输出 `[redacted-private-key]\n: [redacted]`；v0–v2 不遮正文。
  - 关键字层：`password` 的命中在单趟并集里独立产出值区间（软），不受 PEM 是否把该行判为停止行的影响。
  - PEM：`pem.stop-line` 把停止行上的 base64 段（含键名 `password` 与值）硬遮（第 3.4.4 节）。
  - 锚点：RU06-K1 加入 L-15（只用关键字族，断言值被遮）；RU07-P1 保留 L-15（只用 PEM 族，断言停止行的 base64 段被遮）；RU-09 的全表锚点断言两者的并集。

#### 3.5.8 processEvents 与 PCV 的键规则：单一词典，两种模式（QD-22）

代码库里另有两份子串正则副本：`processEvents.ts:563` 与 `PcvNodeEvidenceRecorder.ts:2569` 的 `isSecretLikeKey`，都是 `/api[_-]?key|token|secret|password|authorization|credential/i`，子串匹配，敏感词出现在键名任意位置都算。

上一版提议两处改用文本模式的后缀分类器，并把差异列为 DB-12。审查指出这会让 `secretValue`、`apiKeyValue`、`passwordPlain`、`tokenString`、`client_secret_value`、`authorizationHeader` 一类键失去整值替换，其字符串叶子只经过不带键上下文的文本脱敏，值本身会外露；DB-12 的泄漏面分析不完整。本版改为：

- 两处都调用 `isSensitiveKeyName(key, 'metadata')`：子串模式，词表取 `metadataSubstrings`，与现行正则逐例相同（大小写不敏感，`api[_-]?key` 对应 `apikey`、`api_key`、`api-key`），只增加 T2 的 `passwd`、`passphrase`（多遮方向）。`isSafeNumericTokenMetric` 例外保留。
- 文本规则用 `'text'` 模式。两种模式共享同一份词表数据，差别只在匹配方式，各自的理由写在 `keys.ts` 注释里。
- 结果：processEvents 与 PCV 行为不变（除 T2 两个词），**不存在少遮**，DB-12 撤回。
- **验证**（【总控裁定】R1：仓内不留新旧判定比对测试）：
  - 仓内只留数据表：`test/fixtures/redaction-rules/keys.metadata.json` 逐条写出键名、期望判定与理由，至少包括 `secretValue`、`apiKeyValue`、`passwordPlain`、`tokenString`、`client_secret_value`、`authorizationHeader`、`credentials`（判敏感），`maxTokens`、`tokenBudget`、`inputTokens`（判敏感，数字值由 `isSafeNumericTokenMetric` 放出），以及 `passwd`、`passphrase`、`PGPASSWORD`、`user`、`path`；
  - 新旧判定在 1,000 个随机键名与现行测试用例上的逐例比对是一次性 tmp 脚本，结果与脚本摘要记入台账，脚本不入仓。

### 3.6 来源层

`rules/source.ts` 从 `sourcePolicy.ts:461-1325` 移植，统一改用词法原语，删除各扫描器自带的切行、闭引号、行尾查找。来源层区间是硬区间，不受非 D8 放行扣除（第 3.2 节）。

| id | scope | 触发 | 保持 | 本次补修（都在规则自身声明的形态内） |
|---|---|---|---|---|
| `src.secret-bearing-every-value` | secret-bearing | 无（常开） | 键值行、YAML 块与悬空、序列项、多行引号续行、JSON 行内字符串与原子值、code.search 的 `NN: ` 前缀跳过 | SEC-15 八种（RED-P4e3）；L13：HCL heredoc、YAML plain 多行续行；JSON 原子值按 `wrapped` 渲染 |
| `src.terminal-env` | terminal | 10 个敏感词（子串，M08 取舍不变） | 行首前缀取到行尾（T3 行尾口径，见下）；行内取到空白；引号值 | L14：csh `setenv K V`；前导 `[ { :`；行内 `$'..'`（与第 3.5.4 节共享原语）；反斜杠续行；引号续行用单调指针遮到闭引号或文末 |
| `src.terminal-verbose-header` | terminal | `auth`、`cookie`、`token`、`api-key`、`secret`、`session`、`password`、`credential` | `>`、`<` 头行整值遮 | L15：由敏感词驱动，`>X-Session-Id:` 无空格也遮；折叠续行 |
| `src.terminal-kubectl-secret` | terminal | `data:`、`stringdata:`、`"data"`（伴随 `secret`，第 3.3 节） | `data:`、`stringData:` 下子键的值；前提 `kind: Secret` 或 Secret 专属 type | L16：flow 映射；`last-applied-configuration` 注解里的 JSON；`-o json` |
| `src.netrc` | terminal、secret-bearing | `machine`、`password` | `password <tok>` 跨行 | netrc `default` 条目 |

**与关键字层共用的口径**：

- **字符口径**与第 3.5 节相同（【总控裁定】R18）：空白 = ECMAScript `\s`，用于跳过与边界；U+2028、U+2029 在行内是水平内容。**行尾**分两类：
  - 沿用 T3 只认 `\n` 的读法只有两类：`src.terminal-env` 的行首前缀取到行尾，`src.secret-bearing-every-value` 的键值行、YAML 块与悬空、序列项。终点取下一个 `\n` 或文末，孤立 `\r` 在段内照遮，由渲染按换行守恒放回。理由是实测（台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/` 的 `cr.json`、`cr2.json`）：Ht 对 `export TOKEN=abc def` 后接孤立 `\r` 再接 `SYNTH…` 遮到文末，Hs 在 10 个孤立 `\r` 探针上都越过 `\r`，遮到下一个 `\n` 或文末；按 `\r` 截止会相对 Ht、Hs 少遮。这是对 R18 字面（`physicalLineEnd` 用于一切“到行尾”读法）的局部例外，按只维持遮蔽由【总控裁定】R29 确认，作为告知项列在 QD-31 第 5 处；用户若要求统一按 `physicalLineEnd`，须另列一条 DB 子项（相对 Ht、Hs 少遮）交用户。
  - 其余读法按 `physicalLineEnd`，与 T3 原读法同位：`src.terminal-verbose-header` 的头行整值在第一个 `\r` 或 `\n` 处截止（HEAD `verboseHeaderMatches` 即 `[^\r\n]*`；实测 Ht 对 `> Authorization: Bearer abc` 后接孤立 `\r` 再接 `SYNTH…` 输出 `> Authorization: [redacted]` 加 `\r` 再加原样的后半行，`< Set-Cookie:`、`> X-Session-Id:` 同形相同，台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/` 的 `cr2.json` CR8、`cr3.json` VH1–VH2），越过 `\r` 会相对 Ht 多遮且没有差异条目，所以不越过；`src.netrc` 的口令是记号读法，`password` 与口令之间跳过任意 `isSpace`（含换行，这是“跨行”的含义），口令本身止于 `isSpace`，与 Ht、Hs 同位（`cr3.json` NR1–NR3），不属于“到行尾”读法。
  - 按行的结构判定（缩进、行号栏、逻辑行）一律按物理行尾。
- `$'..'`、“反斜杠串+引号”记号、定界补并（第 3.5.3、3.5.4 节）由同一套词法原语提供，来源层不另写一份；“行内取到空白”的读法按裸值 E 的单元规则前进，不在转义空白、转义逗号处停（与第 3.5.3 节同一幂等理由）。来源层的引号读法不用关键字层的“层级终止”（第 3.5.3 节），终点按 T3 原读法（同种闭记号或文末），只受第 4.1 节截断；实测 `password=\"abc"SYNTHz\" rest` 在 Ht 下遮到文末，新来源层保持。
- **已遮判定**（全局约定，第 4.6 节引理 S）：各扫描器的值读法起点是输入既有的完整标记核（含被引号包着的标记核）时不产区间；字符集允许反斜杠的值按转义单元前进，不在单元中间结束。
- **字面量边界截断**（第 4.1 节）对来源层的引号值、引号续行、行首前缀取到行尾、头行整值与 netrc 跨行读法同样生效：先按 T3 读法求出未截断的区间，再与 R 的内侧求交。HEAD 的来源层会越过字面量终点（2026-10-26 实测）：terminal 上下文下 `{"stdout":"export MONKEY='abc","exit":0}` 被 Ht 遮到文末（关键字层不认 `MONKEY`，越界只来自 `src.terminal-env`），H 原样；`["export MONKEY='abc", "SYNTHETICnext"]` 在 Ht、Hs 下都遮到文末。截断造成的这部分少遮列为 DB-17e（判据见第 4.1 节 DB-17 表）。
- **DB-17e 归属规则** `src.retain-literal-overrun`（`pendingDifference: ['DB-17e']`，【总控裁定】R2、R13）本身不扫描文本：`src.*` 五条规则的读法被截断时，被截掉的部分带 DB-17e 标签，子项待决时引擎把它作为归属规则的硬区间产出；获批时删除整条归属规则，被截部分丢弃。判据成立时，补充区间在 terminal 与 secret-bearing 下都产出；在 Hs 本身不越界的同形上（例如 `{"stdout":"export MONKEY='abc","exit":0}` 的 Hs 输出 `{"stdout":"[redacted]","exit":[redacted]}`），这只会多遮。

暂停补丁 `tmp/review-patches/RED-P4e3-paused.*`（台账副本 `redaction-unified-2026-10-23/patches/`） 里的三条 T3 修补，在 RU-08 审阅后吸收；不能复用的部分按上表重写。

**移植差分的验证方式**（【总控裁定】R1）：新 T3 区间 ⊇ HEAD `sourcePolicy` 区间的逐例比对（原锚点 S6）改为一次性 tmp 脚本，在 catalog、G 与三仓语料上运行，结果与差异条目记入台账；仓内只留规则 fixture 的正反例（`test/fixtures/redaction-rules/src.*.json`）与 RU08-S3 列出的形态。

**V6-3 与 D10 的冲突**（QD-06）：已批准设计阶段 4 测试要求 8 把 V6-3 `machine api.example.com login bot password SYNTHETICnetrc` 列为必遮，而 D10 规定 `.netrc` 写法“只在终端和 secret-bearing 来源中启用”。两条都是已批准内容，catalog 条目没有写来源。本设计的读法：V6-3 在 terminal 与 secret-bearing 上下文下断言必遮，在 unknown 上下文下按 D10 登记为已知漏遮（`known-leaks.json` 显式断言）。这个读法需用户确认；若用户要求 unknown 下也遮，就把 `src.netrc` 中“同一行有 `machine <host>` 与 `password <tok>`”的完整三元形态扩到 any。

### 3.7 规则 fixture、来源说明与构建期校验

规则文件里只放 `provenance` 短串。完整审计记录放在 `test/fixtures/redaction-rules/<规则 id>.json`：合成的 PEM、token 正文不得出现在会被宿主严格见证投影的 `.ts` 文件里（CON-18、RED-P3b），正反例和说明集中在一处便于审计。

**来源说明不带版本号**【总控裁定】：fixture 的 `provenance` 只写规则名、台账条目与决定编号，例如“T1 github-token（台账 U1 §3.1）”“U1 [f1]”。提交号、blob id、逐版本输出和版本归属只记在台账（`<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/` 下的 U1–U3 与 `derivation/`），仓内不出现。

```json
{
  "rule": "fmt.github-token",
  "provenance": {
    "history": ["T1 github-token（台账 U1 §3.1）", "历史四版不覆盖（U1 [f1]）"],
    "decisions": ["D10"],
    "ledger": "U3 §3.1",
    "knownGaps": ["L01 已修：切点跨换行"],
    "knownFalsePositives": ["M05 ghp_xxxx... 文档占位按截断形态被遮"]
  },
  "positives": [
    { "text": "token ghp_SYNTHETIC…", "secrets": ["ghp_SYNTHETIC…"], "context": "unknown" },
    { "text": "GH=ghp_SYNTH…0123\n\n... [812 chars truncated, exceeded 2000 token limit] ...\n\ntail",
      "secrets": ["ghp_SYNTH…0123"], "context": "unknown", "note": "L01：本仓 router 截断格式" }
  ],
  "negatives": [ { "text": "commit 3f2a9c1d…", "kept": ["3f2a9c1d…"] } ]
}
```

带待决差异的规则另有 `branches` 字段，把每个差异子项对应到规则内一个可单独关闭的产出分支（规则文法本身写在第 3.4.4、3.5 节，这里只示意字段）。独立扫描的补充规则，分支是规则自己的一段读法；DB-17 的归属规则不扫描，分支就是主规则中带对应 `overrun` 标签的那些读法，fixture 的正例写主规则的输入与被截部分（例如 `kv.retain-literal-overrun` 的 `branches` 为 `DB-17a`、`DB-17b` 两项）：

```json
{
  "rule": "pem.block-cover",
  "pendingDifference": ["DB-18a", "DB-18b", "DB-18c", "DB-08"],
  "provenance": { "history": ["暂停补丁原定与 R13 区间取并集（台账 U1 §3.13）"], "decisions": [], "ledger": "U1 §3.13" },
  "branches": [
    { "difference": "DB-18a", "id": "carrier-punctuation",
      "positives": [ { "text": "…", "masked": ["…"], "context": "unknown" } ] },
    { "difference": "DB-18b", "id": "rfc1421-header-line", "positives": [ … ] },
    { "difference": "DB-18c", "id": "after-stop-line", "positives": [ … ] },
    { "difference": "DB-08",  "id": "end-line-prefix", "positives": [ … ] }
  ]
}
```

`test/redaction-rules.test.ts` 的 11 项校验（`validateRuleTable` 在加载时执行第 1、2、5、7、8、9 项中的静态部分，其余在测试中执行）：

1. **一一对应**：表内 id 唯一；每个启用规则和每个放行谓词都有 fixture，每个 fixture 都对应现存规则或谓词。
2. **来源与关闭**：`provenance` 非空，且不含形如提交号的十六进制串（`/\b[0-9a-f]{7,40}\b/`，fixture 的合成正文字段不在此列）；`enabled.disabled` 必须引用决定编号，并且该规则的正例自动转入 `known-leaks.json`，由测试显式断言“当前确实漏遮”，规则重新启用时必须同时移除。
3. **正例**：只启用本规则时，它的区间完整覆盖每个 `secrets`；全表输出里，任何秘密的长度 ≥4 的片段都不出现。
4. **反例**：只启用本规则时，它的区间不与 `kept` 重叠；全表输出里，`kept` 逐字保留。
5. **触发词**：每条规则的每个触发词至少在一个正例里出现。含 `"`、`\` 或控制字符的触发词必须声明伴随触发词（同一规则在命中后还要求的、只含字母数字的触发词），**例外**：触发词本身含子串 `\/` 或 `\u` 时免除。理由是这样的触发词无论出现在哪个视图，原文都含 `\/` 或 `\u`（子视图里的 `\` 只能由原文的 `\\` 解码而来），快路径本来就不成立（第 6.2 节快路径引理）。当前适用的只有 `"data"`（伴随 `secret`）；`hdr.url-userinfo` 的 `:\/\/` 属于免除情形。
6. **参数变异**：对数据驱动规则的数值参数做 ±1，对边界开关做翻转，每个变异体至少要让一个正例、反例或回归样本失败（HIS-07）。
7. **标记与闸门**：标记属于词表；`gate` 规则至少有一个完整形态的正例；`gateParams` 与遮蔽参数分别有正反例。闸门子集的规则集合与 `gateParams` 的缺省值必须与现行 `src/agent/evidence/witnessGate.ts` 的判定参数逐项相同【总控裁定】：RU-05（格式层引入 `gateParams` 的包）把现行闸门的参数一次性抄录为数据表 `test/fixtures/redaction-rules/gate-params.json`（只是数据，不是旧代码 oracle），本项断言规则表的闸门子集与这张表相等。闸门的任何扩展（AWS、OpenAI、`AIza` 长度等）都要先有决定条目，再同一提交修改规则表与这张表。
8. **强度、标记分配与容量**：
   - `assignment` 层只产软区间，其余层只产硬区间。**例外**：带 `pendingDifference` 的规则（独立扫描的补充规则与 DB-17 归属规则）一律产硬区间，不论它登记在哪一层（第 3.2 节）；
   - 某个子项被用户否决（维持遮蔽成为定论）时，对应规则或分支按第 9.4 节转为常规规则，去掉 `pendingDifference`，但它的产出仍须是硬区间：`kv.sep.retain` 的 `=`、`>` 若变成软区间，会被 `rel.ze1` 释放，否决反而变成放行。所以由被否决子项转来的规则显式声明硬强度（`RuleSpec` 的 `retainedBy: 决定编号`，只允许出现在这类规则上），本项断言凡带 `retainedBy` 的规则只产硬区间，且 fixture 写明该否决决定编号；
   - PEM 的标记分配符合第 3.4.4 节返工点 4（静态加运行时断言）；
   - 产出零宽区间的读法（空引号值、未闭合空值）只写 `[redacted]`（第 6.3 节输出上界依赖这一点）；
   - 容量约束（第 6.3 节内存表依赖）：触发词自动机任一状态的输出链长度 L ≤ 2；每个触发词的最小周期 ≥2。超出时构建失败，必须先重算第 6.3 节的内存表与 RU04-E6 门禁阈值。元数据是 1 字节（第 2.3 节、第 4.3 节第 1 项），不含规则序号，所以对规则总数没有容量约束。
9. **待决差异的规则**（`pendingDifference: readonly string[]`，取代上一版的 `retainsHistoryFor`）。数据来源是在仓批准清单 `approved-differences.json` 的 `pendingIds` 与 `entries`（第 9.4 节），不另设名单：
   - 数组里的每个元素是第 8 节的一个差异**子项**编号（如 `DB-04`、`DB-17c`、`DB-18b`），必须在 `pendingIds` 中、不在 `entries` 中；
   - **恰有一条**：`pendingIds` 中凡由规则维持遮蔽的子项，在规则表中恰好出现在一条规则的 `pendingDifference` 里。DB-17 各子项的那一条是归属规则（【总控裁定】R13）：`kv.retain-literal-overrun`（DB-17a、DB-17b）、`hdr.url-userinfo.retain-overrun`（DB-17c）、`hdr.authorization.retain-overrun`（DB-17d）、`src.retain-literal-overrun`（DB-17e）。归属规则 `triggers` 为空、`matcher` 不扫描，只登记归属；主规则（`kv.assignment`、`hdr.url-userinfo`、`hdr.authorization`、`src.*`）不带 `pendingDifference`，被截部分带 `overrun` 标签交给引擎，引擎按归属表查到对应规则后作为硬区间产出，查不到（子项已获批、规则已删）就丢弃。`kv.sep.retain`、`kv.dangling.retain` 仍是独立扫描的补充规则；
   - 每个编号在 fixture 的 `branches` 里至少对应一个产出分支，每个分支只属于一个编号；归属规则的分支就是带该编号 `overrun` 标签的读法。分支消融（只关闭该分支；归属规则即丢弃该标签的被截部分）后，它的正例必须出现历史门禁违例，证明维持遮蔽的正是这个分支；
   - 编号获批（从 `pendingIds` 移入 `entries`）时，同一提交删除该编号对应的分支并把编号移出数组（部分获批只删对应分支，例如只批准 DB-18a 时 `pem.block-cover` 保留 18b、18c 与 DB-08 的分支；只批准 DB-17a 时 `kv.retain-literal-overrun` 只保留 DB-17b）；数组为空时同一提交删除整条规则。编号被否决时转常规规则（第 8 项）；
   - 第 9.4 节差异报告的变体 `RULE_TABLE.filter((r) => !r.pendingDifference)` 只去掉这些规则名下的区间，不去掉主规则；
   - 违反任一条即失败：已在 `entries` 的编号仍在数组里；`pendingIds` 中某个 DB-17 子项没有归属规则或有两条；分支没有对应编号；编号不在 `pendingIds`；数组非空的规则不产硬区间。`validateRuleTable` 在加载时执行其中的静态部分。
10. **声明读取边界**（由 `test/redaction-module-boundary.test.ts` 静态执行，见第 3.8.1 节）：按“文件 × 字段”白名单执行（与第 9.10 节一致）。`src/agent/utils/redactionEngine/` 中：`releases.ts`（D8 后处理）可以读取 `ProducerDeclarations` 的全部字段；`engine.ts` 可以导入 `ProducerDeclarations` 类型，只允许访问 `codeSearchGutter` 一个字段，把它作为布尔量传进分析阶段的 `PemContext`，并把整份声明原样交给 D8 后处理，不访问其余字段；只有 `rules/pem.ts` 可以读取 `PemContext`（`codeSearchGutter`、标注候选行、候选行旁表的写入口与分隔登记），`engine.ts` 只负责构造与传递。`MatchContext` 不携带声明。白名单之外的文件出现对 `ProducerDeclarations` 的类型导入，或出现白名单之外的（文件，字段）属性访问，即失败。
11. **放行名单**：`releases.ts` 导出的谓词集合 ⊆ {已有用户决定的 DF 谓词 `rel.ze1`、`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`} ∪ {`rel.auth-scheme`（默认词表，【总控裁定】）} ∪ {在仓批准清单中 `kind: "release"` 条目引用的谓词}。`rel.auth-scheme` 的词表超出 `{Basic, Bearer}`，或在引号值上放行方案词时（第 3.8.2 节），必须有 DA-01 的批准条目。每个谓词的 fixture 有正例、`mustStillMask` 与泄漏面说明；测试端独立重写的谓词（`test/helpers/redactionReleasePredicates.ts`，当前规格的第二份实现，不是旧版本）在全部样本上与 `src/` 的判定逐例一致。

### 3.8 封闭放行（`releases.ts`）

#### 3.8.1 总则

- **位置与公式**。放行在归并之后作用于极大段。最终遮蔽 `M = (H − D) ∪ (S − R − D)`（第 3.2 节）：
  - **D8 生产者声明放行**（`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`，函数上标 `producer: true`）组成 D，扣除声明字节上的任何区间，但只扣声明给出的逐字字节；
  - **其余放行**组成 R，只扣软区间；扣除的位置若被硬区间覆盖（包括带 `pendingDifference` 的补充规则与 DB-17 归属规则的产出）则无效。
- **求值独立、与顺序无关**。全部非 D8 谓词在同一个放行前状态上求值，各自的放行位置取并集，再一次扣除：
  - 除 `rel.ze1` 外，每个非 D8 谓词只依赖原文（以及原文上一趟预计算的记号属性），不看任何区间；
  - `rel.ze1` 只看放行前的 H ∪ S，对区间反单调（区间越多，放行越少）；
  - 所以 R 与声明无关，`S − R` 可以缓存；D 每次调用按当次声明线性扣除（第 6.6 节）。
- **D8 后处理是一个独立的线性步骤**（`releases.ts`）。输入：放行前硬段、`S − R` 软段、PEM 的标注候选行旁表（第 3.8.3 节）与本次声明；先按声明决定旁表去留（(e2)），再由三个 D8 谓词扣除声明字节（(e1)）；输出：最终 runs，以及供 PF-2 回显登记的 `annotationEcho`（第 3.8.3 节）。缓存只存这一步之前的结果，所以缓存与声明无关。
- **每个谓词**写成数据加不超过 40 行的函数，带正例（应放行）、`mustStillMask` 同形对抗例、泄漏面分析，命中计入 `report.releases`。
- **以其他区间“已被遮住”为正向条件的放行一律不用**。
- **谓词与来源无关**；结合“非 D8 放行只扣软区间”，terminal 与 secret-bearing 来源下来源层的遮蔽不受非 D8 放行影响。
- **名单以批准为准**（第 3.7 节第 11 项）：DF 谓词有用户决定；`rel.auth-scheme` 只以默认词表 `{Basic, Bearer}`、只在非引号值上入表【总控裁定】；DA、DB 中的谓词只在用户批准后（QD-27：Gate-0 可先裁，最迟 Gate-1）、按在仓批准清单入表。没有批准的谓词不进 `releases.ts`。
- **声明的读取边界**（第 3.7 节第 10 项，修正上一版“只有 `releases.ts` 能撤销遮蔽”的说法）：
  - 只有 `releases.ts` 读取 `ProducerDeclarations` 的全部字段（D8 后处理）；唯一例外是 `engine.ts`：它可以导入该类型，只访问 `codeSearchGutter` 一个字段并把它传进 `PemContext`，不访问其余字段（边界测试按“文件 × 字段”白名单执行，第 9.10 节）；
  - 只有 `rules/pem.ts` 读取 `PemContext`：`codeSearchGutter` 布尔量（由引擎从声明抄入，只在根视图为真）、按形态标出的标注候选行（由文本形态得出，不是声明）、候选行旁表的写入口与分隔登记（第 2.3 节）；
  - `MatchContext` 不携带声明，其他匹配器拿不到声明，所以不能依据声明少产区间。
  - 由此，相对历史减少遮蔽的 D8 通道恰好两条：(e1) `releases.ts` 中的三个 D8 谓词；(e2) PEM 的识别期排除，即 `codeSearchGutter` 下的透明前缀与候选行旁表（第 3.2 节、第 3.8.3 节，【总控裁定】R11【待确认 QD-30】）。INV-04 按此拆分。

#### 3.8.2 谓词清单

| id | 状态 | 可扣 | 谓词（封闭文法） | 可见的字节 | 泄漏面 | 必须仍遮（同形对抗例） |
|---|---|---|---|---|---|---|
| `rel.ze1` | 【用户决定】D9 | 软 | H ∪ S 的某个极大段只由 `=<>!\|&` 组成、长度 ≤3、不含任何硬区间位置，且左右相邻字符都不在 H ∪ S 中 | 运算符 | 6 种字符、长度 1–3，共 258 种取值 | `DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTH"`、`token=>SYNTH`、`password=\|SYNTH`、`JWT_SECRET=!SYNTH`、`password=<SYNTH>`；`password := "SYNTH"` 中的 `=`（DB-04 未获批时由硬补充分支产出，不释放） |
| `rel.evidence-annotation` | 【用户决定】D8 | 任意 | 文本末行 L 的起点是文首或紧跟 `\n\n`，且 L 与某条已登记标注的 `text` 逐字相等（末行的定位函数与 PEM 的标注候选行共用，第 3.8.3 节第 6 步） | 该条登记的 `proxyRanges`：`[evidence] `、`E-n`、`=`、`:a-b`、`; `。路径字节不放行 | 只放行运行时生成的整数和 id | 未登记时同形末行 `[evidence] E-1=password:83920174-1` 仍遮；登记过的标注出现在文本中部或只隔一个 `\n` 时不放行；路径 `lib/secret_key.rb` 按内容判定 |
| `rel.code-search-gutter` | 【用户决定】D8（`NN: `） | 任意 | 调用方声明 `codeSearchGutter` 时，原文文首与每个裸 `\n` 之后的 `\d{1,7}: `（位置判定函数与 `rules/pem.ts` 的透明前缀共用） | 行号、`:` 与其后一个空格 | 只有数字；声明只来自台账入口对 `tool === 'code.search'` 的判断 | 未声明时同形行首仍按规则遮；裸 `\r` 之后、JSON 转义换行之后（子视图）的 `12: ` 不放行；`12345678: SYNTH` |
| `rel.source-ref` | 【用户决定】D8（sourceRefs 字段级、已解析、纯数字后缀）；可扣硬区间为【总控裁定】R17【待确认 QD-25】，推翻时只扣软区间 | 任意 | 调用方声明 `sourceRefField`（本次输入整体是 sourceRefs 类字段的一个字符串叶子），且输入整体与 `resolvedSourceRefs` 中某条逐字相等 | 末尾 `:\d+(-\d+)?` 中的数字与 `-`；`:` 与路径按内容处理 | 只有数字 | 同一字面出现在自由文本中（非字段级调用）照常按规则处理；未声明的 `lib/secret_key.rb:10-14`；叶子比声明多一个字符 `lib/a.rb:10-14x` |
| `rel.auth-scheme` | 默认词表（只限非引号值）：【总控裁定】延续 v2/v3 E4 行为；扩展词表与引号值形态：【待确认 QD-27】DA-01 | 软 | 认证头识别与 `hdr.authorization` 同源（第 3.4.3 节：键以 `authorization` 结尾、大小写不敏感，分隔符 `:` 或 `=`，跨行范围相同，含形态 X“方案词与头名同行、凭据在下一非空行”与形态 Y“方案词在下一非空行”）；方案词属于放行词表（大小写不敏感）；`authCredentialAt(凭据起点)` 返回非空（见下）；方案词所在的值不以引号或“反斜杠串+引号”开头（值起点是分隔符之后跳过 `isSpace` 的第一个字符，跨行形态 X、Y 同样取这一点；判定只看原文）。引号值上的方案词放行属于 DA-01 的引号值部分，未批准前不放行 | 方案词，加上方案词之后直到凭据起点的全部空白（形态 X 中含换行与下一行的行首空白） | 封闭词表；凭据条件不成立时不放行 | `Authorization: SYNTHtoken`（无方案名）；`Authorization: Bearer` 位于文末、其后没有非空行；`Authorization: Token`（同，且不在默认词表）；`Authorization: Bearer SYNTHtok` 中的 `SYNTHtok`（由 `hdr.authorization` 硬遮）；`Authorization: Bearer {{token}}` 中的 `{{token}}`（占位作为凭据硬遮）；DA-01 未批准时引号值中的方案词：`{"authorization": "Bearer SYNTHtok"}`、`headers = {'Authorization': 'Basic SYNTHb64'}`、`authorization='Bearer SYNTHtok'`、`Authorization: "Bearer SYNTHtok"` |
| `rel.line-gutter` | 【待确认 QD-27】DB-01（DB-07 随之决定） | 软 | 行号栏连续段：至少两条相邻行带同一形态的行号栏，编号依次加一，均不超过 7 位（文法见下） | 每条行号栏的行首水平空白、行号、定界符，以及 `: `、`\| ` 形态中定界符后的那一个空格；`grep -n` 形态只放行 `:` 行号 `:`/`-`，路径不放行 | 只有数字与定界符 | 单行 `12: SYNTH`；`3: x\n9: SYNTH`；`12345678: SYNTH`；terminal 下 env 行的行号栏仍按来源层遮 |
| `rel.url-query-tail` | 【待确认 QD-27】DB-02 | 软 | 记号含 `://` 与 `?`；其中前面是 `?` 或 `&` 的敏感键参数，从其值起点之后第一个“`&` 紧接 `[A-Za-z0-9_.~-]+=`”的位置到记号末尾；**减去**其后各个敏感键参数的值 | 后续参数（敏感键参数只放行 `&name=`，值不放行） | 查询值内手写的 `&` 后接 `x=` 形态的秘密 | `https://h/?password=ab&cd`；`https://h/cb?password=abSYNTH&cdSYNTH`；`password=abc&def`（不在 URL 中）；`https://h/cb?code=1&client_secret=SYNTH` 中的 `SYNTH` |
| `rel.file-line-ref` | 【待确认 QD-27】DB-09（需用户明确推翻 D8 的解析前提） | 软 | 记号 `<非空白串>.<ext>:\d{1,7}(-\d{1,7})?`，后接 `:`、`-`、空白、`;`、`,`、物理行终止或文末；`ext` 属于源码与配置扩展名封闭表 | 冒号后的数字、`-` 与尾随 `:` | 数字口令赋给形如 `x/y.rb` 的键 | `secret_key: 1234-5678`、`secret_key=1234`、`SECRET_KEY.txt:abc`、`secret_key.rb:SYNTH`；`deploy/.env` 上下文中的 `lib/x.rb:83920174` |

**`rel.auth-scheme` 的凭据条件**（与 `hdr.authorization` 同源，修 R3(d)）。RU-05 在 `rules/headers.ts` 导出两个函数，`hdr.authorization` 与 `rel.auth-scheme` 都只经它们判定：

- `authValueLayout(text, headerMatch)` 返回 `{ valueStart, schemeStart, schemeEnd, credentialStart }`。`credentialStart` 由 `authSchemeEnd` 求得：方案词之后跳过空白，空白口径与第 3.4.3 节相同（同行是水平空白 `isSpace` 减去物理行终止，R18；跨行只在第 3.4.3 节的形态 X、Y 内）。
- `authCredentialAt(text, credentialStart)` 返回凭据种类，或 `null`：
  - `token-run`：`credentialRun` 非空。按第 3.4.3 节第 6 条：凭据字符 `[A-Za-z0-9._~+/=:%@!*$-]`，配平组 `${…}`、`$(…)`、`{{…}}` 整组吸收，凭据起点是 `<` 时另接受一个占位组 `<[^\s<>]{1,256}>`（QD-19 选项 A，【总控裁定】R12）；凭据起点在同一行紧贴下一个头名时为空；跨行时下一行起点即使是头名也照样作为凭据（第 3.4.3 节）；
  - `marker`：凭据起点是一个完整标记核；
  - `quoted`：凭据起点是 k 个反斜杠加 `"` 或 `'`，引号内侧以 `token-run` 或完整标记核开头（L05b 第一遍之后的 `"[redacted-token]"` 也算）；
  - `auth-param`：`startsAuthParam` 成立（DA-01 的 `Digest` 等）。
- `hdr.authorization` 在 `token-run`、`quoted`、`auth-param` 三种情形下产出覆盖凭据的硬区间；`marker` 情形不产区间（已遮判定）；返回 `null` 时，按“只有方案词”遮方案词。`rel.auth-scheme` 只在返回非空时放行。两者用同一个函数，所以 INV-14（放行时凭据必被硬遮或本身是标记核）由构造保证，不靠两份文法保持一致。
- 由此带来的可见变化如实列出（第 8.4 节 MM-17、MM-23，【待确认 QD-19】，默认选项 A）。以下写法在 v0–v3、H、Ht 下整行原样输出：
  - `Authorization: Bearer {{token}}`、`Authorization: Bearer <YOUR_API_TOKEN>`：占位组属于 `token-run`，凭据条件成立，方案词由 `rel.auth-scheme` 放行、保持可见；占位本身被 `hdr.authorization` 硬遮，输出 `Authorization: Bearer [redacted-token]`，属于新增遮蔽；
  - `Authorization: Bearer $GITHUB_TOKEN`、`Bearer ${TOKEN}`、`Basic $CREDS`：同样满足 `token-run`，方案词可见；删除“纯引用占位跳过”之后，引用本身被硬遮，也是新增遮蔽（第 3.4.3 节）。
  - 推翻时的写法见第 13 节 QD-19 选项 B。

**`rel.auth-scheme` 的默认词表与论据**（修正上一版“四版与 HEAD 都不遮”的说法）。默认词表为 `{Basic, Bearer}`，大小写不敏感，只在非引号值上放行。用历史版本对 `Authorization: <方案词> SYNTHETICcred123` 与 `authorization=<方案词> SYNTHETICcred123` 实测，结果如下（前三行是非引号值；第 4 行是引号值，2026-10-26 复测）：

| 方案词 | 冒号形态遮方案词的位 | 等号形态遮方案词的位 |
|---|---|---|
| `Basic`、`Bearer`（含 `bearer`、`BEARER`） | Hs | Ht、Hs |
| `Token`、`Digest`、`NTLM`、`HOBA`、`Mutual`、`vapid`、`DPoP` | v2、v3、H、Ht、Hs | v2、v3、H、Ht、Hs |
| `Negotiate`、`PrivateToken`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256` | v0–v3、H、Ht、Hs | v0–v3、H、Ht、Hs |
| 引号值形态中的 `Basic`、`Bearer`（值以引号或“反斜杠串+引号”开头） | 键带引号（JSON 键）：v1–v3、H、Ht、Hs；键不带引号：v2、v3、H、Ht、Hs | 键不带引号：v2、v3、H、Ht、Hs |

- 非引号值上，默认词表在 v0–v3、H 的两种形态和 Ht 的冒号形态下都不遮，所以默认放行不触及这些运行上的任何历史应遮位置。
- 引号值上，v1–v3、H、Ht 都遮方案词（上表第 4 行）。例：`{"authorization": "Bearer SYNTHETICtok12345"}` 在 v1–v3、H、Ht 下输出 `"[redacted]"`；`headers = {'Authorization': 'Basic SYNTHETICb64abc'}`、`authorization='Bearer SYNTHETICtok12345'`、`Authorization: "Bearer SYNTHETICtok12345"` 在 v2、v3、H、Ht 下都把方案词遮掉（v0、v1 在 `authorization='…'`、`Authorization: "…"` 两例遮凭据、留方案词，在 `headers = {…}` 一例整行外露）。所以默认词表不在引号值上放行；引号值上的方案词放行并入 DA-01 的引号值部分，【待确认 QD-27】，未批准前方案词随关键字层软区间遮蔽。上一版断言“默认词表释放的历史应遮位置为零”漏了这一形态。
- Ht 的等号形态与 Hs 的全部形态由来源层遮住（`src.terminal-env`、`src.secret-bearing-every-value`），在新引擎里是硬区间，非 D8 放行不能扣除。加上引号值限制，默认词表释放的历史应遮位置为零。
- 这一点不需要批准条目，由历史门禁按上下文判定直接保证：门禁在上下文 c、声明 d 下判 E(s, c, d)（第 9.1 节），默认放行若释放了其中任何位置就是违例。锚点 RU06-K12 同时覆盖 unknown、terminal、secret-bearing 三种上下文的样本，并含上面四个引号值例（第 9.1 节探针同列）。
- DA-01 的逐词历史位按上表第 2、3 行，引号值部分按第 4 行（第 8.2 节同步）。HEAD 另把 `Bot`、`OAuth`、`JWT`、`ApiKey`、`Key` 当方案词遮，它们不在 DA-01 的封闭表内，不放行。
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
  - 第一遍：悬空键分支 2 的单个软区间从第 2 行行号栏起点（含行首水平空白）覆盖到值末尾；放行 `6: `（含冒号后的一个空格）；输出 `5: token:\n6: [redacted]`。
  - 第二遍：第 2 行按 G1 认出行号栏，与第 1 行连续；值是标记核，判为已遮；行号栏起点起的软区间扣除放行字节后只剩标记核，原样输出。两遍相同。
- 同一输入，DB-01、DB-07 未获批：分支 2 产出的仍是从行号栏起点到值末尾的**单个**软区间（【总控裁定】R20），行号栏后的空格在区间内，不另成一段；第一遍输出 `5: token:\n[redacted]`；第二遍第 2 行没有行号栏，分支 2 的值是标记核，判为已遮，输出不变。v2、v3、H、Ht 的输出是 `5: token:\n[redacted] SYNTHETICv`（遮行号栏、值外露），新输出遮住这两处位置。
- `10: const password =\n11: getPassword();`，DB-01 获批：第一遍输出 `10: const password =\n11: [redacted]`，第二遍不变。
- `Authorization:\n  Bearer SYNTHETICtok123`：
  - 第一遍：分支 1 的软区间覆盖 `Bearer SYNTHETICtok123`，`hdr.authorization` 硬遮凭据；`rel.auth-scheme` 放行 `Bearer ` 及其后的空格；输出 `Authorization:\n  Bearer [redacted-token]`，与 v0–v3、H、Ht 相同。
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
6. 引擎在分析阶段只按**形态**标出“标注候选行”：末行以 `[evidence] E-` 开头，且起点是文首或紧跟 `\n\n`（定位函数与 `rel.evidence-annotation` 共用）。这一步不读声明，也不放行任何字节。PEM 经 `PemContext` 拿到候选行，对它照常做正文判定；若这一行在声明缺席时会成为停止行，或会被块覆盖延伸进来，这部分区间经 `emitCandidateOnly` 写入“候选行旁表”，不进主收集器（【总控裁定】R11【待确认 QD-30】）。D8 后处理时：
   - 末行与登记集合中的某条逐字相等：丢弃旁表，并扣除该条的 `proxyRanges`（`rel.evidence-annotation`）；
   - 否则把旁表并回硬段，不放行。
   
   这样 PEM 的 (e2) 排除与 D8 放行都落在后处理里，分析结果与声明无关，可以缓存。标注行不作“内容结束”处理，也不整行退出 PEM 判定：那样分析结果就要依赖声明，缓存不再透明。
7. **回显登记（前提 PF-2）**。第一遍的输出里，末行已被渲染（路径中的长段可能被遮），与登记的 `text` 不再逐字相等；第二遍若不认它，PEM 会把它当停止行，放行也失效（第 4.6 节残余类 IZ-3）。做法：
   - D8 后处理判定末行已登记时，引擎在内部结果 `EngineResult.annotationEcho`（第 2.3 节）中给出渲染后的末行 `text` 与代理字节在输出中的 `proxyRanges`。渲染只改被遮段，代理字节都已放行、逐字保留，所以输出中的代理字节区间由原区间按其前方各段的长度差平移得到，一趟算出；
   - `annotationEcho` 取自输出文本，不进 report（INV-12 不变）；`DeveloperRedactor.redact` 收到非空的回显时，把它与原条目一并登记进标注 LRU；
   - 字段级 sourceRef 同理：`redactSourceRefField(leaf)` 在 `rel.source-ref` 生效时，把输出叶子（路径按内容处理后、数字后缀可见）登记进 sourceRef LRU；
   - 于是 f(f(x, decl), decl ∪ 回显) = f(x, decl)（INV-05）。锚点 RU12-C9：登记标注的文本连跑两遍，第二遍末行仍被认作已声明，输出相同；字段叶子同样两遍相同。
8. 缺少声明时不放行：跨进程续跑、登记被淘汰、其他 runtime 的消息，标注照常按规则处理，只会多遮。
9. 台账内容在追加标注之前采集（`captureEvidenceFromEnvelope` 先于 `appendEvidenceAnnotation`），所以台账入口不需要这项声明。

**code.search 行号栏**：

1. 台账入口 `ProductionEvidenceLedgerAuthority.redactLedgerContent` 改调内部入口 `redactEvidenceContent(text, {tool, file}, { codeSearchGutter: tool === 'code.search' })`。代理字节来自 `EvidenceCapture.ts` 拼接内容时的 `${m.line}: `（HEAD 约 `:320`，以 `\n` 连接）。
2. `rel.code-search-gutter` 只在原文文首与裸 `\n` 之后放行 `\d{1,7}: `。`rg` 只按 `\n` 切行，`m.content` 里可以有裸 `\r`，所以不在 `\r` 之后放行。
3. PEM 的 (e2) 跳过只在同一组位置上进行（第 3.4.4 节返工点 3），位置判定函数与 `rel.code-search-gutter` 共用；PEM 只经 `PemContext.codeSearchGutter` 拿到这一项，引擎在子视图里恒传 false。分析结果因此依赖这一项声明，但台账入口不经 `DeveloperRedactor`、不进缓存，`DeveloperRedactor` 也永不设置它，所以缓存与声明无关的性质不受影响。

**已解析 sourceRef**（FP-03 的落点，修正上一版指向 `collectSourceRefs` 的行号）：

1. **落点**：`src/agent/runtime/PcvNodeEvidenceRecorder.ts` 的 `normalizeSourceRefsForEvidence`（HEAD `:1941`）。成功分支是 `:1957` 的 `normalized.status === 'active' && normalized.normalizedRef`，该分支在 `:1962` 把 `` `${normalized.normalizedRef}${parsed.lineSuffix}` `` 推入结果，声明的字面就是这个串，也就是进入 summary 的规范化引用加行号后缀。
   - 上一版指向的 `:2352` 位于 `collectSourceRefs`，只做递归收集并跳过敏感键，没有任何解析。按上一版“核实无解析就不启用”的写法执行，会得出错误的否定结论，把 DF-04 误关。本版删除这条条件分支。
   - 调用链：`buildPcvNodeEvidenceSummary`（`:765`）→ `normalizePcvEvidenceSourceRefs`（`:2009`）→ `normalizeSourceRefsForEvidence`。另有 `:463`、`:602`、`:668`、`:710`、`:882`、`:902`、`:1541`、`:1576` 等调用点，都经同一函数，所以一处接线覆盖全部。
2. **回调怎样到达**：`createPcvNodeEvidence(ctx: LoopContext)`（`:366`）把 `ctx.declareResolvedSourceRef` 存进一个以 evidence 为键的 `WeakMap`，做法与 `PCV_SOURCE_REF_INDEX`（`:335`，在 `:462` 经 `attachPcvSourceRefIndex` 挂上）相同。克隆 evidence 时一并复制，做法同 `:2454`–`:2457`。成功分支取出回调并调用。
   - 阶段节点路径（`:833`，没有 LoopContext）没有回调，不声明，只会多遮。
3. **作用范围是字段级**：processEvents 的 `sanitizeDeveloperData` 递归到键名属于封闭集合 `SOURCE_REF_FIELD_NAMES = {sourceRefs, evidencePaths, outputSourceRefs}` 的字段时，其下每个字符串叶子改走 `redactor.redactSourceRefField(leaf)`，引擎以 `{ resolvedSourceRefs, sourceRefField: true }` 处理。
   - 这三个字段名就是 `normalizeSourceRefsForEvidence` 结果写入的全部 summary 字段（`evidence.sourceRefs`、`finding.sourceRefs`、`repair.evidencePaths`、`groundingLedger[].outputSourceRefs`；`referencedFiles` 只经 `addSourceRefs` 并入 `sourceRefs`）。RU-12 用源码扫描测试断言这一对应关系，今后新增字段而集合未同步时只会多遮。
   - `rel.source-ref` 不对任意文本中的子串生效。这符合 D8“字段级豁免”的范围；上一版的“片段与已声明引用逐字相等”会对该 runtime 的任何文本生效。
4. 登记集合同样是实例级 LRU（缺省 4096 条）；字段级入口的输出叶子按上文“`[evidence]` 标注”第 7 步（PF-2）回显登记。
5. **锚点** RU12-C7：给定一个解析成功的引用，断言回调收到 `${normalizedRef}${lineSuffix}`，且字段级叶子中的数字后缀可见；同一字面放在自由文本里、或未解析（`status !== 'active'`）时，仍按规则处理。

**缓存与声明无关**（R7，详见第 6.6 节）：缓存键只有 `sha256(text)`。缓存值是 D8 后处理之前的结果（定界补并与非 D8 放行已经完成）：硬段、`S − R` 软段、渲染所需的旁表、候选行旁表与报告计数。每次调用按当次声明做线性的 D8 后处理再渲染；回显登记（PF-2）在渲染之后进行，同样不改缓存。登记、淘汰声明都不使缓存失效，也不会让缓存返回与无缓存不同的结果。上一版的 `declarationEpoch` 删除：生产中几乎每轮都会登记新标注，按 epoch 失效会让整份历史的缓存逐轮清空。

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
| R1 `sk-` | `fmt.openai-key` | 保留（遮蔽不加左边界；不进闸门） | DB-03；从词中命中扩到词首（PF-1，QD-13）；闸门扩展另列（QD-21） |
| R2 `AIza` | `fmt.google-api-key` | 保留 | 零差异 |
| R3 Bearer（`Bearer\s+`，大小写不敏感，可跨行） | `fmt.bearer` | 保留（v2 形态） | 误伤保留 |
| R4 `authorization\s*[:=]\s*Basic\s+`（关键字前无左边界） | `hdr.authorization`（头名不设左边界；`=` 形态；跨行形态 X、Y） | 合并 | 任何以 `authorization` 结尾的键都适用；跨行限定为方案词与头名同行（R3、R4 形态）或下一行首记号是凭据且其后不是冒号 |
| R5 KV0/KV1 | `kv.assignment` | 合并 | — |
| R6 v1 JSON 精确键 | `kv.assignment`（引号键） | 合并后删除 | 被 R7 包含 |
| R7 JSON 字段 | `kv.assignment` + `wrapped` | 合并 | 数字与布尔写带引号的标记 |
| v1–v3、H 对跨行 JSON 成员值（`"password":\n  "x"`）的遮法 | `kv.dangling` 的 JSON 成员值读法（第 3.5.5 节） | 保留 | 字符串遮内侧，原子值与容器写 `wrapped`，JSON 保持合法（R26） |
| R8 载体解码 `JSON_LITERALS` | `text/views` | 改为引擎能力 | 起点限制（修 Q1 平方级）；深度 8；修 RED-P4a3；逐字面量的合法性由字面量边界截断保持 |
| R9 未闭合引号值 | 引号值未闭合分支 | 保留 | 遮到文末，受字面量边界截断；被截部分带 `overrun` 标签，子项待决时由归属规则 `kv.retain-literal-overrun`（DB-17a、DB-17b）产出 |
| R10 引号值 | 引号值 | 保留、修正 | 撇号两读并集修 kv39；并集修 V5-1；定界补并修幂等 |
| R11 裸值 | 裸值 E；运算符前导值 | 修正 | E2、E3、E3′、E5 删除（D9）；E1 改为不产候选；E4 改为 `rel.auth-scheme` |
| R11 “反斜杠串+引号 → 跳过” | 转义引号值读法（含层级终止） | 修正 | 修 `\'` 泄漏；层级终止只用于关键字层，非 JSON 文本实测不相对 v0–v3、H 少遮（第 3.5.3 节，R19） |
| R12 敏感容器 | 容器分支 | 保留、修正 | 撇号、反引号（同行配对）多读并集；裸键也适用；续串按 E 取 |
| R13 PEM | `pem.*` 状态机；`pem.block-cover`（自身文法，按行片产出，`pendingDifference: ['DB-08', 'DB-18a', 'DB-18b', 'DB-18c']`） | 状态机补强；块覆盖用自身文法定义 | v3 R13 只作 `pem.block-cover` 的来源备注（第 3.4.4 节）；修 L-15、L-09 等 9 种写法 |
| R14 URL userinfo | `hdr.url-userinfo` | 由 T1 版本取代 | 花括号配平；并集修 L-14 |
| T1 14 条（`e6ce049`） | `fmt.*`、`hdr.*` | 移植 | 修 L01、L03–L08、P1；删除纯引用占位跳过与“无字母数字”否决（D9 开放类）、`trigger-kept`、`floor-covered`、“历史缺口优先”标记 |
| T1 `ListCover`（Cookie、auth-param 整段） | 保留 | 保留 | M02 取舍不变 |
| T1 `BARE_SCHEME_WORD` | `AUTH_SCHEME_WORDS`（识别表，并上 DA-01 封闭表） | 改为形态识别 | 只用于识别“只有方案词”与跨行形态，不决定放行 |
| T1 `authSchemeEnd`（只跳空格与制表符） | 水平空白（ECMAScript `\s` 减 `\n`、`\r`） | 修正 | 与全设计统一口径（R18） |
| T1 HEAD url-userinfo 越过字面量终点的配平组与行尾回退；`hdr.authorization` `${…}` 越界 | 归属规则 `hdr.url-userinfo.retain-overrun`（DB-17c）、`hdr.authorization.retain-overrun`（DB-17d），本身不扫描，接收主规则带 `overrun` 标签的被截部分 | 未批准时保留 | 获批的子项删除对应归属规则 |
| PEM 6 子句（暂停补丁） | `pem` | 采纳并返工 | 线性；逻辑行分隔；D8 字节；再入 |
| T2（RED-P4d，未开工） | `kv.*`、`keys` | 新增 | 第 3.5 节 |
| T3 5 条（`bf72957`） | `src.*` | 移植并补修 | 第 3.6 节；`src.terminal-env` 行首前缀与 `src.secret-bearing-every-value` 的“取到行尾”沿用 T3 只认 `\n`，是对 R18 字面的局部例外（【总控裁定】R29，告知项 QD-31 第 5 处）；头行整值与 netrc 按 `physicalLineEnd`、与 T3 同位 |
| T3 来源层读法越过字面量终点（Ht、Hs） | 归属规则 `src.retain-literal-overrun`（DB-17e） | 未批准时保留 | 获批时删除 |
| T3 编排（种子、两遍底线、快路径、`provenanceRerun`、重放共享） | — | 删除 | 单趟并集直接满足来源单调 |
| RED-P4e3 `isMaskedRemainder` | — | 删除 | 只为多轮不动点存在 |
| 来源分类表 | `redactionEngine/sourceClass.ts` | 移动（切换提交），语义不变 | 第 2.2 节 |
| `witnessGate.ts` 的 `RULE_TABLE`（`b4ace47`、`26a3a2b`） | `rules/gate.ts`（`gate` 子集，`gateParams`） | 合并（QD-20），参数逐字不变 | 消除第二份实现；闸门参数默认与现行完全相同（【总控裁定】R8），含 `26a3a2b` 的单行 PEM 列分割形态；扩展逐条待确认（QD-21） |
| processEvents、PCV 的 `isSecretLikeKey` | `isSensitiveKeyName(key, 'metadata')` | 合并，行为不变 | 词典单源；仓内只留数据表，新旧比对是一次性 tmp 脚本 |
| ZE-1（D9） | `rel.ze1` | 新增 | — |
| D8 代理字节 | `rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`；PEM 经 `PemContext` 取行号栏与按形态标出的标注候选行 | 新增 | 生产者声明、逐字匹配；前两者可扣任意强度的区间，`rel.source-ref` 字段级可扣硬区间为【总控裁定】（QD-25，推翻时只扣软区间）；PEM 只把声明缺席时才有的停止行与块覆盖延伸写进候选行旁表，D8 后处理决定去留（【总控裁定】R11，QD-30） |
| `[redacted-unaligned]` | 骨架失败即关 | 保留 | 已落盘内容也会带它 |
| v2/H 悬空键下一行首记号（YAML 块指示符、嵌套子键名、序列项 `-`） | `kv.dangling.retain`（`pendingDifference: ['DB-06a', 'DB-06b', 'DB-06c']`，硬区间） | 未批准时保留 | 行号栏的历史位改由悬空读法的软区间维持，可见性随 DB-01（DB-07） |
| 多版本机制（冻结副本、追踪重放、hiddenSpans 对齐、版本位、不动点多轮、级联触发前缀、重放共享、来源合并路径） | — | 删除 | 第 10 节；test 侧四个冻结副本、追踪重放夹具与 `legacyRegressionOracle` 在 RU-01 推导完成、RU-02 当前门面历史门禁就位后即删除（【总控裁定】R9） |

## 4. 载体与渲染

### 4.1 载体视图

**区域与解码**

- **区域**：在视图 V 上一遍正向扫描，配对未转义的 `"`（前面有奇数长反斜杠串的 `"` 不参与配对；未闭合就延伸到视图末尾）。
  - 字面量区域：一对 `"` 的内侧，且含至少一个反斜杠。
  - 孤立转义区域：字面量之外、同一行内含 `\"` 记号的极大段，处理截断后缺开引号的片段（j6）。
- **解码**：宽松 JSON 字符串解码，支持 `\" \\ \/ \b \f \n \r \t \uXXXX`；非法转义（含 `\'`）保留原字节，计 `decode-lenient`。
- **转义单元映射表**：子视图只为“转义单元”（一个解码字符对应父视图里一个完整转义序列）记一条 `(viewPos, parentPos)`，两个 Int32；两条记录之间是逐字符对应的直通段，不另记。区间映射回父视图时，起点取所在单元的父起点，终点取所在单元的父终点，绝不切开转义序列。
- **深度**：≤8（同 v2/v3 的 `MAX_ENCODED_DEPTH`）。深度为 8 的视图里，本该解码成第 9 层的区域不再解码，按**深度超限形态**处理：
  - 产出一个硬区间，标记 `[redacted-nested-value]`，形态 `literal-interior`（第 2.3 节新增的第四种形态）；
  - 区间恰为该字面量区域的内侧，两端的定界记号不在区间内，原样保留；孤立转义区域没有定界，区间就是区域本身；
  - 渲染直接写标记，不加引号、不带层级（标记字符不含任何需要转义的字符，放在任何层级的字符串内侧都合法）；区间端点落在定界记号的边界上，第 4.3 节第 5 项的记号扩展与第 4.4 节的边界吸附都不会扩展它；
  - 区域内不再识别结构记号（第 9 层没有解码），区域内的裸换行由渲染照常放回；
  - 计 `depth-exceeded`，`report.maxViewDepth` 记 9。
  
  这与 v2/v3 的行为一致（第 9 层字面量整体换成 `JSON.stringify('[redacted-nested-value]')`，引号保留），输出仍是合法 JSON（RU04-E2）。上一版写成 `wrapped` 形态，而 `wrapped` 要求键闭定界引号并以它推出引号层级，深度超限的区域没有键，渲染无定义。
- **不设全局视图预算**：全局预算（Σ视图 ≤ 2n，按深度优先顺序消耗）会在三重 `JSON.stringify` 一类自然嵌套上（总量约 3n）必然超额，并让后面无关的区域整段变成 `[redacted-nested-value]`，与 FP-08“失败局部化”冲突。删除后，同一深度的视图互不重叠、解码不变长，所以每层总长 ≤ n，全部视图总长 ≤ (D+1)·n（第 6.2、6.3 节）。
- **原文视图始终运行**：规则在每个视图上都跑，所以视图只会增加遮蔽。

**遍历顺序：子视图先行**【总控裁定】

截断（见下）需要知道锚点所在的最内层 JSON 字面量，而这个字面量可能在后代视图里才看得出来；上一版“先跑完 V 的规则再下降”拿不到这一信息。本版把每个视图的处理改为后序：

1. **进入 V**：对 V 做 JSON 结构扫描（见下），为 V 的每个裸 `"` 记 1 字节结构标志（是否某个 JSON 字符串的开、闭引号，角色是键还是值，所在 JSON 子串是整个视图、一行还是行内片段）。
2. **子树**：可续扫的子区域迭代器（O(1) 状态，对 V 的文本做一遍正向扫描）逐个取出子区域，解码成子视图并递归处理整棵子树。子树结束时：
   - 子树里各视图的局部段已经逐层映射进根收集器（见“映射回原文”）；
   - 子树把自己的**截断表**（子树内全部 JSON 字符串字面量的起止，事件序列形式）映射到 V 的坐标，交给 V；
   - 子视图的文本、映射表与索引全部释放。
3. **V 的规则**：建 V 的词法索引，跑触发扫描与全部规则；截断表 = V 自身的 JSON 字符串字面量 ∪ 各子树交上来的截断事件。
4. **V 内归并与上交**：V 的区间先在 V 内归并成局部段（第 4.3 节），局部段沿视图链映射进根收集器；V 的截断表映射到父视图坐标交给父视图；释放 V 的索引与局部收集器。

同一时刻存活的是根到当前视图的一条链（每层的视图文本、转义单元映射表、结构标志、已完成子树交上来的截断事件），加当前视图的一份词法索引与一个局部收集器，以及根收集器。各项的上界见“视图侧存储”与第 6.3 节。

**映射回原文**

- 视图内先归并：V 的区间先在 V 内归并成局部段（硬、软与 PEM 正文层各一组，第 4.3 节）。局部段互不相交、按起点有序，所以**起点与终点合在一起严格单调**，一个游标同时映射两端。上一版按起点顺序逐区间映射，终点并不单调（容器区间包含内层键值区间），“指针从不回退”不成立，本版删除这一说法。
- **逐层上映：每层两个游标**（第 6.2 节的方案）。局部段经 V 的映射表到父视图，再逐层到原文。对视图链上的每一层 j 持有入口游标 c_in[j] 与区间游标 c_sp[j]，都走在 V_j 的转义单元映射表上：
  - 子区域迭代器按坐标递增取出子区域，所以各后代视图在 V_j 中的区域起点按**进入顺序**（先序）单调不减，c_in[j] 在 V_j 存活期间只前进。进入更深的视图 W 时，把此刻各祖先层的 c_in[j] 记在 W 的链帧里（每帧至多 D 个 Int32）。
  - W 的局部段在它的后代之后才上映（后序）。上映时 c_sp[j] 从 W 记下的入口游标复制，再在 W 的段序列上单调前进。
  - 代价：c_in[j] 的移动 ≤ V_j 的转义单元数；c_sp[j] 为每个更深的视图各走一遍它在 V_j 中的区域，同一深度的区域互不重叠，所以对每个深度至多走遍 V_j 一次。总成本 O(Σ|V| + D_eff·U)，U 为转义单元总数，证明见第 6.2 节。
- **不随段单调的位置**：引号层级在产出时算好（第 4.3 节第 7 项），区间不携带键引号坐标。仍需映射到原文、但不随段单调的位置只有两类：定界对（`SpanInit.delims`，供第 4.3 节第 3 项的定界补并）与 PEM 分隔登记。它们在本视图内按位置两趟基数排序，用第三个游标单独映射一趟，O(记号数)，写进根上的稀疏旁表与结构记号表（第 6.2 节对“不随段单调的位置”的同一做法）。结构换行记号由正向扫描产生，本身按位置有序，随段游标一起映射。截断事件序列按位置有序，同样用一个游标上交。
- **对标记选择的影响**：局部段携带“恰好覆盖它的区间中的最佳元数据”（第 4.3 节第 2 项）。一个最终段若被某个原始区间 σ 恰好覆盖，σ 所在视图里包含 σ 的局部段 ρ 满足 σ ⊆ ρ ⊆ 最终段，于是 ρ 也恰好覆盖最终段，且 ρ 的元数据候选里含 σ；反之 ρ 恰好覆盖最终段时，ρ 的元数据只来自恰好覆盖 ρ 的原始区间。所以先在视图内归并、再在原文归并，选出的标记、形态与层级，与在原文上对全部原始区间直接选择相同。映射方案（两游标加排序映射）只决定坐标换算的次序，不改变这一结论。

**视图侧存储**（第 6.3 节内存表的视图侧口径）

- 词法索引里的**位置类有序数组**（行起点、裸引号、“反斜杠串 + 引号”记号、标记核起点、`-----END` 行号）每个元素对应 V 中一个不同的字符：换行、引号（一个引号要么是裸引号，要么是某个记号的末字符，二者互斥）、标记核的首字符 `[`、END 行的首字符 `-`。所以元素数合计 ≤ |V|，4 字节/字符。
- **配对、字面量区域、键字面量、JSON 角色不另存位置**：它们以“第 i 个裸引号”为下标，存在每个裸引号 1 字节的标志里（开或闭、是否含反斜杠、是否键字面量、JSON 角色与所在 JSON 子串种类）。上一版把“字面量起止”“键字面量起止”另记为位置元素，`"\\"` 重复时每 4 个字符就有 5 个元素，“≤|V|”不成立；按本口径，它们不占位置元素。
- 稠密表两张：“下一个未配平 `}`”表与语句终点表，各 4 字节/字符。
- 截断查询表：当前视图每个位置所在的最内层 JSON 字面量编号，4 字节/字符；字面量表每条记起点、终点、父字面量与角色。
- 沿链的结构标志合计 ≤ 1 字节/原文字符：第 d 层的一个裸引号在原文中对应一个至少 2^d 个字符的记号，不同层的记号互不重叠，所以 Σ_d（第 d 层裸引号数）· 2^d ≤ n。
- 沿链待上交的截断事件合计 ≤ n 个（每个 JSON 字面量 2 个事件，它的两个定界记号在原文中至少各占 1 个字符，且互不重叠），4 字节/字符。

**结构换行**（D3 阶段 4 子项，RED-P4a2 收紧）

- 只有字面量所在的文本（整个视图，或它所在的那一行）通过线性 JSON 校验，**并且**字面量的两个定界引号被该校验识别为同一个 JSON 字符串的起止时，该字面量才是“结构载体”。行内片段（见下）只用于截断，不扩大结构载体的范围，所以 DA-05（原 DF-05）的范围不变。由此，嵌入片段（`data: {…}`、`resp={…}`）里的字面量不是结构载体，被遮段吞掉的转义换行按内容遮住、不规范化重出，与整行 JSON 的写法不同。这是有意的，不扩大原 DF-05 的范围（【总控裁定】R28；第 8.5 节作为输出风格说明记一行）。
- 结构载体解码出的子视图里，来自 `\n`、`\r`、`\u000a`、`\u000d` 转义的换行记为**结构换行记号**，层级 d = 该换行作为裸字符所在视图的深度（d ≥ 1）。
- 纯文本双引号串中的 `\n`（shell、源码）是内容。逐层判定；结构记号只在区间 `[from, to)` 内收集（修 RED-P4a4 越界扫描）。
- 结构记号按原文位置记入根上的**结构记号表**（每个原文字符 1 字节：0 表示不是结构记号，1–8 表示层级，另一个保留值表示 PEM 逻辑行分隔记号）。PEM 分隔记号由 PEM 规则登记：非 JSON 区域的字面转义换行（第 3.4.4 节返工点 2），渲染原样放回；JSON 数组项与源码拼接分隔的登记方式见第 3.4.4 节。
- 已遮判定把结构记号与标记核、空白同等看待（第 3.5.3 节），所以 JSON 载体里单独的 `\n` 转义不会成为一个裸值读法的结果。

**层级口径**【总控裁定】（第二轮修订；第 4.3 节第 7 项与第 4.4 节共用这一条，与现行 `src/agent/utils/redaction/render.ts:189` 的口径“k 个反斜杠是第 1 + log2(k) 层”一致）

一次 JSON 字符串编码把每个反斜杠写成两个，并给每个 `"` 加一个反斜杠。所以第 d 层（d ≥ 1）的一个裸字符回到原文时：

| 第 d 层的字符 | 原文中的写法 | d = 1 | d = 2 | d = 3 |
|---|---|---|---|---|
| 换行（结构换行记号） | 2^(d−1) 个反斜杠加 `n`（`\r` 写 `r`） | `\n` | `\\n` | `\\\\n` |
| 引号（wrapped 的引号） | 2^d − 1 个反斜杠加 `"` | `\"` | `\\\"` | `\\\\\\\"` |

上一版第 4.4 节把换行也写成 2^d − 1，d ≥ 2 时会写出 `\\\n` 一类在外层字面量中提前闭合或非法的序列。

**JSON 结构扫描**（`text/jsonShape.ts`）

- **JSON 子串**：视图 V 中下列三类子串，凡能通过线性 JSON 校验的都算：
  1. 整个视图；
  2. 每一行；
  3. 行内片段：一趟正向扫描，裸 `"` 切换字符串状态、奇数反斜杠之后的 `"` 不切换、每行开头把字符串状态复位（合法 JSON 的字符串不含裸换行）；在字符串之外按括号深度配对，深度 0 的 `{` 或 `[` 与它配平的闭括号构成一个片段（可跨行，例如日志里缩进打印的对象）；没有配平就不构成片段。外层片段校验不通过时，不在其内部另找片段（只会少截断、多遮）。
  
  三类候选各自互不重叠，每个候选校验一次，总量 ≤ 3·|V|。上一版只认“整个视图或所在行”，`data: {...}`、`resp={...}` 一类嵌入式 JSON 不触发截断，原文视图的未闭合读法会吞掉片段末尾的 `"}`，相对 v3/H 在 FP-09 上倒退。
- **校验器**：RFC 8259 严格文法（不认注释、单引号、尾逗号；字符串内不许裸控制字符；转义只认标准形式），显式栈迭代，不递归（深度 4000 的缩进 JSON 不得栈溢出，PERF-P），线性。
- **输出**：通过校验的候选里，每个字符串记号的开、闭引号与角色（键：对象成员名；值：数组元素、成员值、顶层标量）。同一字面量在不同候选里角色不一致时，只要在任一候选里是键，就记为键（例如缩进打印的对象里，单独一行的 `"k"` 自身也能作为顶层标量通过行校验）。
- 本扫描还给出每个键字面量对应的成员值区间，供第 3.5.5 节的 JSON 成员值读法使用。

**JSON 字面量边界截断**【总控裁定】（第二轮修订；修 FP-09；少遮部分为差异 DB-17a 至 DB-17e【待确认 QD-27】，第 8.2 节）

1. **R 的定义**。候选的锚点 a（见下表）在视图 V 中。R(a) 是包含 a 的最内层 JSON 字符串字面量，在 V 自身以及 V 的全部后代视图中找（后代的字面量按映射换算到 V 的坐标），排除候选自身的引号键：
   - 候选的键是一个 JSON 键字面量、且键文本恰为该字面量的内侧时（`"password": …`、`\"password\": …`），这个键字面量不是 R，键的值读法（含悬空读法）不受它截断，继续向外找；
   - 其余字面量，无论角色是值还是键，都可以是 R：键字面量内出现的赋值（`{"password='x": 1}` 中的 `password`）同样不得越出这个键字面量。【总控裁定】R27：不是候选自身键的键字面量也算 R，这是对 R4 原文“键自身的定界字面量不算 R”的细化；由此产生的少遮按读法分别归入 DB-17a（kv 单引号值）、DB-17b（值起点落在 R 的闭引号上）、DB-17d（`hdr.authorization` 的 `${…}`）、DB-17e（来源层），各子项判据中的 R 都包括非自身键的键字面量（第 8.2 节 DB-17 的共同说明）。
   
   找不到时候选不受截断。“最内层”跨视图链逐层计算，所以原文视图上锚点位于第 1 层字面量里的读法，截断在该字面量映射回原文的终点，而不是外层第 0 层字面量的终点。
2. **截断规则**。锚点在 R 内的候选，它的每一个读法都先按本来的文法求值，再与 R 的内侧求交：区间 [s, e) 变为 [s, min(e, end(R)))；s ≥ end(R) 的读法整条丢弃（含零宽读法），也就是读法起点不得落在 R 的闭定界上或之外。计 `literal-clamp`。
3. **适用范围**：全部规则（格式层、PEM、关键字与赋值层、来源层）的全部读法，不只“遮到文末”的几种。本节的“行尾”“本行”一律按 `physicalLineEnd`（`\n`、`\r`、`\r\n`）取，U+2028、U+2029 是行内水平内容（【总控裁定】R18）。来源层中 `src.terminal-env` 的行首前缀取到行尾，以及 `src.secret-bearing-every-value` 的键值行、YAML 块与悬空、序列项 除外：终点沿用 T3 只认 `\n` 的口径，孤立 `\r` 在段内照遮（第 3.6 节，【总控裁定】R29，告知项 QD-31 第 5 处）；`src.terminal-verbose-header` 的头行整值按 `physicalLineEnd` 截止（与 T3 同位），`src.netrc` 是记号读法，二者不在例外之内；截断在该终点求值之后进行，来源层按行的结构判定仍按 `physicalLineEnd`。逐项列出容易越界的读法：
   - 引号值，含闭引号在 R 之外的闭合读法、从 R 的闭引号起算的读法、未闭合读法、撇号两读；
   - 转义引号值（找到或找不到同组闭记号）与容器的四种读法；
   - `hdr.*` 的 `${…}`、`{…}` 配平吸收、`window-extend` 与不配平回退（第 4.5 节）；`hdr.url-userinfo` 的行尾回退；
   - 悬空键的下一行取值、类型标注赋值的 `=` 之后、命令行选项值；
   - 来源层的行首前缀取到行尾、引号续行、头行整值、netrc 跨行；
   - PEM：每条**逻辑行**的遮蔽截断在该行起点所在的最内层字面量的终点。PEM 可以经第 3.4.4 节列出的分隔记号进入下一条逻辑行（例如 JSON 字符串数组里逐项存放的私钥行），分隔记号本身不遮；JSON 子串内的 `"…",\s*"…"` 只在两个字面量是同一个 JSON 数组的相邻元素时才算分隔，对象成员之间的 `","` 不算（例如 `{"a":"-----BEGIN …\nMII…","b":"x"}` 中 PEM 文本在 `a` 的终点结束）。
   
   格式层前缀 token、JWT、Bearer 的字符类不含 `"` 与 `\`，截断对它们是空操作，照样适用。
4. **等价的记号表述**：在 V 中，第 m 层（相对 V）字面量的定界写成 2^m − 1 个反斜杠加 `"`。所以对标准转义，截断等价于“锚点处于第 m 层字面量内的读法，不得越过反斜杠数 ≤ 2^m − 1 的‘反斜杠串 + 引号’记号”；`\u0022` 一类非标准写法由映射口径统一处理，不依赖反斜杠计数。
5. **锚点**：

   | 规则 | 锚点 |
   |---|---|
   | `kv.*` | 键的首字符（引号键为键文本的首字符） |
   | `hdr.authorization`、`hdr.cookie` | 头名的首字符 |
   | `hdr.url-userinfo` | `://`（或 `:\/\/`）的首字符 |
   | `hdr.azure-sas`、`fmt.*` | 触发命中的首字符 |
   | `pem.*`、`pem.block-cover` | 每条逻辑行的起点（见上第 3 项） |
   | `src.*` | 键、头名或触发命中的首字符；常开规则取所在行的首个非空白字符 |
   
   匹配器经 `emit` 交出 `anchor`（第 2.3 节新增字段），由引擎统一截断；匹配器不能自行决定是否截断。匹配器可以向上下文查询截断终点以提前停止扫描，但带 `overrun` 标签（`SpanInit.overrun`，见下）的读法必须算出未截断的终点。
6. **实现**：截断表在 V 内按起点有序，一趟扫描建成“每个位置所在的最内层 JSON 字面量编号”与父字面量链；查询 O(1)，自身键字面量的排除再取一次父字面量。
7. **同一读法内的跳过**（第 6.2 节 A2）按**截断后**实际产出的区间判断，包括记到 DB-17 归属规则名下的补充区间；同一 R 内两个读法截断到同一终点，子集引理不变。

**推演**（第 1 轮核查 V4 的探针输入；“DB-17 获批”指五个子项全部获批，“未获批”指维持遮蔽）：

| 输入（合成） | R | 新引擎，DB-17 获批 | 新引擎，DB-17 未获批 | 历史 |
|---|---|---|---|---|
| `{"stdout":"cfg = {\"password\": [1, 2"}` | stdout | `{"stdout":"cfg = {\"password\": \"[redacted]"}`，合法 | 同左 | v3、H 同左 |
| `{"a":"password='abc","b":"x"}` | a | `{"a":"password='[redacted]","b":"x"}`，合法 | `{"a":"password='[redacted]`（DB-17a） | v2、v3、H 同右 |
| `{"a":"password='abc","token":"x"}` | a；`token` 是自身键，不截断 | `x` 由 `token` 自己的候选遮住 | 同左，另加 DB-17a | v2、v3、H 遮到文末 |
| `{"a":"password=","b":"x"}` | a | 原样 | `,` 遮住（DB-17b） | v2、v3、H 遮 `,` |
| `{"stdout":"{\"password\": ","b":"x"}` | stdout；键是转义引号键，不满足 DB-17b | 原样 | 原样 | v0–H 原样 |
| `{"a":"Authorization: Bearer ${X","b":"x"}` | a | `${X` 遮住，其后原样 | 遮到文末（DB-17d） | H 遮到文末；v2、v3 原样 |
| `["http://h:${X", "next", "items"]` | 第一个数组元素 | 冒号之后到 R 终点遮住 | 遮到行尾（DB-17c） | H 遮到行尾 |
| `{"stdout":"export API_TOKEN='abc","exit":0}`（terminal） | stdout | `abc` 遮住 | 遮到文末（DB-17a、DB-17e） | H、Ht 遮到文末 |
| `JSON.stringify({o: JSON.stringify({a: 'cfg = {"password": [1, 2', b: 1})})` | 第 1 层的 a | 只遮 `[1, 2`，写 `\\\"[redacted]`，L0、L1 都合法 | 同左 | v3、H 同左 |
| 同上，`a` 为 `{"password": "SYNTHunterm` 或 `x password="SYNTHunterm` | 第 1 层的 a | 只遮 `SYNTHunterm`，L0、L1 都合法 | 同左 | v2、v3、H 同左 |
| `data: {"stdout":"cfg = {\"password\": [1, 2"}` | 行内片段中的 stdout | 与第一行相同，片段合法 | 同左 | v3、H 同左 |
| `resp={"a":"password='abc","b":"x"}` | 行内片段中的 a | 遮 `abc`，片段合法 | 遮到文末（DB-17a） | v2、v3、H 遮到文末 |
| `{"a":"password='abc","b":"x"}\n{"c":1}` | 第 1 行的 a | 第 2 行原样 | 第 2 行也遮（DB-17a） | v2、v3、H 遮到文末 |
| `{\n  "password":\n    "SYNTHETICpw"\n}` 及其 `JSON.stringify` 嵌套 | 无（自身键）；嵌套时为 stdout | 值照常遮住（成员值读法，第 3.5.5 节） | 同左 | v1–H 遮住 |
| `{"password":"{\"a\":\"b\"}","c":"d"}` | 无（自身键） | `{"password":"[redacted]","c":"d"}` | 同左 | v1–H 同左 |

**JSON 合法性定理**（截断的目的；第 9.6 节性质测试的判据）

对原文及每层视图中通过校验的每个 JSON 子串 J，若同时满足：

1. DB-17 的五个子项都已获批，或 J 不满足任何一个子项的判据（见下）；
2. 没有最终段只部分覆盖 J（与 J 相交、又不包含整个 J 的段只可能来自锚点在 J 之外的读法，例如 `password=abc{"a":1}` 中裸值 E 吞进片段的 `{`）；
3. 关键字与赋值层对 JSON 键的成员值按第 3.5.3、3.5.5 节渲染（字符串值遮内侧；原子值与容器写成 wrapped；悬空的成员值同样处理）；来源层的 JSON 原子值写成 wrapped（第 3.6 节）；

则输出逐层解码后，J 的像仍是合法 JSON。理由：J 内的每个段，要么落在某个字符串字面量的内侧（锚点在字面量内的读法由截断保证；JSON 键的字符串值由值文法保证；后代视图的读法本来就在其字面量内侧），要么恰为一个成员值并写成 wrapped，要么是深度超限的 `literal-interior`；标记不含需要转义的字符；结构换行按层级规范化重出；转义单元不被切开；wrapped 引号按第 4.3 节第 7 项的层级写出。相邻字面量之间隔着未遮的定界，不会被并成一段。

性质测试（第 9.6 节）逐层断言这一定理：条件 1 的排除名单由测试端按下列判据**独立**生成，不读引擎的命中；另断言“补充读法只在判据成立时命中”。

**DB-17 未获批时的补充读法**【总控裁定】（第二轮修订，R13；差异本身【待确认 QD-27】）

DB-17 按读法拆成五个子项，由四条**归属规则**承接（第 3.1 节）：

- **主规则只打标签**：`kv.assignment`、`hdr.url-userinfo`、`hdr.authorization`、`src.*` 不带 `pendingDifference`，照常扫描。读法满足某个子项的判据时，经 `emit` 交出未截断的区间并带 `overrun` 标签（子项编号）。
- **引擎按归属表产出**：截断后，被截掉的部分 [max(s, end(R)), e)（e 是未截断的终点）在该子项仍待决时，按 `rules/table.ts` 的归属表记到归属规则名下，作为该规则的硬区间产出。任何非 D8 放行都不能扣除（第 3.8.1 节），计入 `literal-overrun` 事件，命中数记在归属规则名下。
- **归属规则本身不扫描**：`triggers` 为空，`pendingDifference` 列出它承接的子项。`validateRuleTable` 校验每个待决的 DB-17 子项恰有一条归属规则，且每个 `overrun` 标签都能在归属表里找到待决子项（第 3.7 节）。
- **获批与否决**：某个子项获批时，同一提交把编号移出归属规则的 `pendingDifference`、删除该子项的归属分支，并删除主规则上该子项的标签代码；数组为空时删除整条归属规则。其他子项不受影响。被否决的子项，其归属分支转为常规产出（第 3.1 节）。
- **过滤变体**：第 9.4 节“去掉 `pendingDifference` 规则”的变体只去掉归属规则名下的区间，主规则照常运行。
- `kv.sep.retain`、`kv.dangling.retain` 是独立扫描的补充规则，不经归属表（第 3.1 节）。

| 子项 | 归属规则（`pendingDifference`）；打标签的主规则 | 文法判据（全部成立才产出） | 例（合成） | 历史位 |
|---|---|---|---|---|
| DB-17a | `kv.retain-literal-overrun`（`['DB-17a', 'DB-17b']`）；`kv.assignment` | 锚点在 R 内；值起点是单引号 `'`（不带反斜杠）；两种单引号读法中至少一种在 R 的终点之前找不到闭引号（撇号 `\w'\w` 不作定界的读法找不到非撇号形态的 `'`，或作定界的读法找不到任何 `'`） | `{"a":"password='abc","b":"x"}`；第 1 层的同形 | v2、v3、H、Ht、Hs |
| DB-17b | `kv.retain-literal-overrun`；`kv.assignment` | R 在本视图 V 中以裸 `"` 定界；候选的键是裸标识符，或以不带反斜杠的引号定界的引号键；分隔符之后跳过水平空白，恰好到达 R 的闭 `"`；补充读法是从该闭引号起算的引号值读法（到下一个同种未转义引号或文末） | `{"a":"password=","b":"x"}`、`["password=", "x", "y"]`、`{"a":"export TOKEN=","b":"SYNTHETICv"}` | v2、v3、H、Ht、Hs |
| DB-17c | `hdr.url-userinfo.retain-overrun`（`['DB-17c']`）；`hdr.url-userinfo` | 锚点（`://`）在 R 内；口令段含 `${` 或 `{`；不截断求值时，授权段读法越过 R 的终点：花括号组在 R 之外才配平（之后有 `@`），或组在本视图本行内找不到配平的 `}` 而走“冒号之后到行尾”的回退读法 | `["http://h:${X", "next", "items"]`、`["postgres://u:${X", "y@h", "z"]`、`["https://u:${X", "y}@h"]` | H（Ht、Hs 同形） |
| DB-17d | `hdr.authorization.retain-overrun`（`['DB-17d']`）；`hdr.authorization` | 锚点在 R 内；凭据串含 `${`，不截断求值时其配平的 `}` 在 R 的终点之后，凭据串因吸收该组越过 R 的终点 | `{"a":"Authorization: Bearer ${X","b":"x"}` | H（Ht、Hs 同形） |
| DB-17e | `src.retain-literal-overrun`（`['DB-17e']`）；`src.*` 五条 | terminal 或 secret-bearing 来源；锚点在 R 内；来源层读法（引号值、引号续行、行首前缀取到行尾、头行整值、netrc 跨行）越过 R 的终点 | `{"stdout":"export MONKEY='abc","exit":0}`（terminal，关键字层不认 `MONKEY`，越界只来自 `src.terminal-env`）；`["export MONKEY='abc", "SYNTHETICnext"]`（terminal、secret-bearing） | Ht、Hs（2026-10-26 实测：H 原样，Ht、Hs 遮到文末） |

- 补充读法在判据成立时一律产出，可能比历史多遮（例如 HEAD 在某个嵌套视图上并不越界的同形）；这一侧只多不少，随子项获批删除。
- 不在上表的越界形态由差异报告发现，按第 8.1 节默认不批准、修规则恢复遮蔽。
- 上一版只给 `kv.assignment` 写了一条补充读法，判据是“只在 v2/v3/HEAD 会越界的同一形态上产出”，这不是文法谓词，引擎与测试都不能据此实现（不能调用旧代码）；HEAD 的 `hdr.url-userinfo` 行尾回退与 `hdr.authorization` 的 `${…}` 越界也没有归属。排除名单“从补充读法的命中样本自动生成”是自指的，补充读法过宽时测不出来。

**口径**：检测宽（任何含转义的双引号字面量都解码），结构窄（只认 JSON 文档），截断按 JSON 子串（含行内片段）判定。理由写进 `views.ts` 与 `jsonShape.ts` 的注释。

### 4.2 截断输出

- `text/notices.ts` 存一张固定文法表，每条从生产者源码逐字抄录，带 `producer` 字段。不收任何通配体。
- 截断说明只作为切点或 PEM 的透明行使用，**永远不从任何遮蔽区间中扣除**，因此说明本身是否被遮完全由普通规则决定。必须仍遮的例子：`[3 lines omitted; password=SYNTH]` 中的 `SYNTH`（HEAD 实测遮住）。

| id | 形态（逐字） | 生产者 |
|---|---|---|
| `router-token-limit` | `\n\n... [N chars truncated, exceeded M token limit] ...\n\n` | `src/tools/runtime/router.ts`（`truncationNotice`） |
| `code-batch` | `\n\n... [N chars truncated for batch read budget] ...\n\n` | `src/tools/runtime/handlers/code.ts`（U3 记约 :2824） |
| `code-lines-omitted` | `\n... [N lines omitted; <固定说明>]`、`  ... [N lines omitted] ...` | `code.ts`（约 :1568、:1667、:2145）；分号后的文字按源码逐字抄录 |
| `code-structure` | `... [structure truncated at N entries; <固定说明>]` | `code.ts` |
| `compressor` | `\n… [output truncated] …\n` | `src/tools/runtime/compressor/strip.ts:69` |
| `context-window-omitted` | `\n... [TAG: N of M chars omitted] ...\n`（TAG 取源码中的固定集合） | `src/agent/context/ContextWindow.ts`（约 :1622） |
| `context-window-truncated` | `\n... [truncated]` | `ContextWindow.ts`（约 :1782、:1822、:1826） |
| `context-window-snip` | `... [tool-result snip: file content truncated, total N chars] ...\n` | `ContextWindow.ts`（约 :1897） |
| `evidence-cap` | `…[evidence truncated at entry cap]` | `EvidenceLedgerStore.ts:230` |
| `generic-ellipsis` | `...`、`…` 后接行尾或文末 | T1 原有 |

- **切点**：位置 c 之后只隔空白（含换行，至多 2 个），就到达一条说明的起点，则 c 是切点。原来的 `TRUNCATION_WINDOW 96` 删除。
- **文末作为切点**【待确认 QD-11】：前缀 token 位于文末、且前缀后至少 4 个字符时按截断形态遮，属于多遮候选。QD-11 获批后 c 是文末也是切点；获批之前文末不是切点，截断形态只由说明起点判定。JSON 字面量的终点不是文末，也不是切点。
- **说明索引**：按视图构建（说明也可能出现在解码出的子视图里），在该视图第一次需要切点时一趟构建；“下一个非空白位置”用单调指针。
- **引号配对不受说明影响**：开引号在说明之前、闭引号在说明之后时，仍配成一对，整段遮住。
- **测试**：`test/redaction-truncation-producers.test.ts`（RU-04）直接调用 ToolRouter 输出上限、压缩器、批量读取、ContextWindow 的真实截断函数生成输出，断言其中的秘密被遮住；导不出的生产者用源码快照断言。

### 4.3 区间归并与标记选择（`merge.ts`）

1. **收集器**。每个视图一个局部收集器，根视图直接写根收集器。按起点保存，分三层：
   - 硬层、软层：每个起点一个 `maxEnd`（Int32，−1 表示没有区间；等于起点表示零宽区间）与 1 字节元数据；
   - PEM 正文层：只存 `maxEnd`，收 PEM 正文类子句（`pem.body`、`pem.marker-tail`、`pem.elided-line`、`pem.gap-rescan` 续扫行、`pem.headerless-body`）与块覆盖中正文类行的区间，只用于第 6 项的标记选择，本身同时也写入硬层。
   
   元数据位布局：标记在 `MARKERS` 中的序号 3 位；形态 2 位（`bare`、`wrapped`、`wrapped-open`、`literal-interior`）；引号种类 1 位；“本起点有 PEM 族区间” 1 位（与终点无关，按位或累积）；保留 1 位。wrapped 与 wrapped-open 的引号反斜杠数存在按起点的稀疏旁表里，只为这两种形态的区间建条目；带 `delims` 的区间（只遮内侧的引号读法与转义引号读法）把开、闭定界记号区间连同区间强度记进同一组稀疏旁表（映射见第 4.1 节“不随段单调的位置”），只供第 3 项的定界补并使用。布局与第 2.3 节 `SegmentMeta` 相同，不对规则数设上限。规则命中数在 `emit` 时计入报告，不进元数据。上一版每个区间要存标记、形态、引号、原文键引号坐标与规则序号，至少 35 位，“一张 Int32”装不下；本版把键引号坐标换成产出时算好的反斜杠数，元数据压到 1 字节。
   
   同一起点上，新区间终点更大时替换元数据；终点相等时合并：标记取更具体者（`MARKERS` 顺序）；形态按 `literal-interior` > `wrapped` > `wrapped-open` > `bare` 取；两个 wrapped 的引号种类与反斜杠数必须相同（见第 9 项）。
2. **视图内归并**（第 4.1 节“映射回原文”）。硬、软、PEM 正文三层各自扫一遍 maxEnd，得到局部段；相邻（首尾相接）的区间并成一段。局部段的元数据：若收集器在段起点上的 maxEnd 恰为段终点，取该处的元数据；否则记为“无恰好覆盖”。PEM 族位取段内全部起点的按位或。局部段作为区间写入根收集器。能恰好覆盖一个极大段的区间，起点必是段起点、终点必是段终点，也就是该起点上的最大终点，所以每个起点只需保留最大终点那一个区间的元数据。
3. **原文上归并与定界补并**【总控裁定】（R15；`mergeRoot`；语义见第 3.5.3 节）：根收集器的硬层、软层各得极大段，随后做定界补并。这是全设计唯一做定界补并的地方：视图内归并不做，`MappedSpan` 不带定界坐标，渲染阶段也不做定界吸附。
   - 输入：硬、软极大段，以及稀疏旁表中的定界对（来自 `SpanInit.delims`，已映射到原文坐标，带产出区间的强度）。
   - 工作表：初值是闭定界记号落在硬软两层之并内、开定界记号未被覆盖的定界对。每取出一对，把开定界记号整体（单个引号，或“反斜杠串 + 引号”）并入与产出该定界对的区间同强度的一层，与相邻段首尾相接时合并。新并入的记号若覆盖了另一对的闭定界、而那一对的开定界未被覆盖，就把那一对加入工作表。
   - 每个定界对至多并入一次，总量 O(定界数 + 段数)；每次并入计 `delimiter-absorb`。
   - 并入后段的起点左移，原来恰好覆盖它的区间不再恰好覆盖；第 6 项按并入后的段重新判定恰好覆盖，通常写 `[redacted]`。
   - 例：`password="abcSYNTH token='x" rest' tail` 得 `password=[redacted]' tail`（第 3.5.3 节，MM-25）。
4. **放行**（第 3.8 节）：最终遮蔽 M = (H′ − D) ∪ (S − R − D)，分处缓存边界两侧（第 2.4 节）：
   - 分析阶段（`analyze`，可缓存）：在定界补并之后，非 D8 放行 R 只扣软段，得 `S − R`；硬段不动。DB-17 归属规则等 `pendingDifference` 补充规则的区间都在硬层，R 不能扣除。
   - D8 后处理（`finish`，按当次声明）：(e2) 末行与登记逐字相等时丢弃标注候选行旁表，否则把旁表并回硬段，得 H′（第 3.8.3 节）；(e1) 三个 D8 谓词从 H′ 与 `S − R` 中扣除声明的逐字字节 D。结果再合并一次。
   - 一个段被放行切开或削短后，剩下的部分不再被任何区间恰好覆盖。
5. **原子标记**：一段触到输入既有的完整标记核，就扩到覆盖整个标记核；一段的端点落在“反斜杠串 + 引号”记号内部时，扩到覆盖整个记号。扩展后再合并一次。
6. **段的标记**【待确认 QD-09】：
   - **PEM 族段**（段内有 PEM 族区间）：按逻辑行切开，切点是段内的结构记号（裸换行、结构换行记号、PEM 分隔记号），切出的每一片各写一个标记：与 PEM 正文层相交的片写 `[redacted-private-key]`，其余片（停止行、块覆盖吞入的非正文行、没有长段的头行，以及其他规则并入的非 PEM 行）写 `[redacted]`。这一选择优先于下一条，`[redacted-nested-value]` 也不例外；空片（两个分隔记号相邻）不写标记。渲染细节见第 4.4 节。
   - **其他段**：在恰好覆盖整段的区间（含第 2 项的局部段）里取 `MARKERS` 顺序最具体的标记；没有恰好覆盖整段的区间时写 `[redacted]`。
   - **引号留在段外**：段（或行片）首尾是同层同种的引号记号、两端引号留在标记之外时（第 4.4 节第 4 条第 3 项），对引号之间的内侧部分按本项选标记：PEM 族段的行片仍按是否与正文层相交，其他段在恰好覆盖内侧部分的区间里取。
   
   由此有两条供第 4.6 节 PEM 再入引理使用的性质：`[redacted-private-key]` 只出现在 PEM 族段中与正文层相交的逻辑行片上（`MARKERS` 中只有 PEM 产出它，非 PEM 族段的恰好覆盖区间里没有它）；`[redacted-nested-value]` 不会出现在 PEM 族段里，所以它在词表顺序上排在 `[redacted-private-key]` 之前，不影响“正文类行在输出中含 `[redacted-private-key]`”。
7. **段的形态与引号层级**【总控裁定】（第二轮修订）。恰好覆盖整段的区间里有 `wrapped` 时用 `wrapped`（`wrapped-open` 只写开引号；`literal-interior` 不加引号）。引号在区间产出时由引擎算好，写进稀疏旁表：
   - 键的闭定界是 `"` 类记号时：设产出该区间的视图深度为 d_V，键闭定界在该视图中是 k 个反斜杠加 `"`。若 k + 1 是 2 的幂，键引号的逻辑层级 d = d_V + log2(k + 1)，写 2^d − 1 个反斜杠加 `"`（第 4.1 节“层级口径”）；否则（非 JSON 转义得来的记号）照抄原文中该记号的反斜杠数。
   - 键的闭定界是 `'` 类记号时：照抄原文中该记号的反斜杠数加 `'`。单引号在 JSON 中不需要转义，照抄保证所在层级的合法性不变；没有反斜杠的单引号键写 `'`。
   - **层级唯一**：同一个键闭定界在每个能把它看成引号记号的视图里，(k + 1)·2^(d_V) 都相同（下降一层，k + 1 减半，d_V 加一），所以原文视图（看到 `\"password\"`）与子视图（看到 `"password"`）对同一个值产出的两个 wrapped 区间算出同一个反斜杠数。键引号是 `\u0022` 时，只有把它解码成 `"` 的视图能看到这个键，层级由该视图给出。
   - **例**：`{"stdout":"{\"password\": 12345678}"}` 写 `\"[redacted]\"`；`{"stdout":"{\u0022password\u0022: 12345678}"}` 写 `\"[redacted]\"`；`{"o":"{\"i\":\"{\\u0022password\\u0022: 12345678}\"}"}` 写 `\\\"[redacted]\\\"`（L0、L1、L2 都合法，与 H 一致）；`{"stdout":"{'password': 12345678}"}` 写 `'[redacted]'`；`{"stdout":"{\\'password\\': 12345678}"}` 写 `\\'[redacted]\\'`。
   
   上一版按“原文中键闭定界的反斜杠数 k 写 k 个反斜杠”，键引号是 `\u0022`（第 1 层）时 k 没有定义，是 `\\u0022`（第 2 层）时数出 2，写成的 `\\"` 会在外层字面量中提前闭合。
8. **零宽区间**（只有空引号值和未闭合空值会产生）：在该位置写标记，不吞任何字符，与 HEAD 一致（DSP-08）。零宽区间落在非零段的内部或端点上时被该段吸收，不另写标记。
9. **一致性断言**：恰好覆盖同一段的两个 wrapped 区间引号种类或反斜杠数不同时，按 `engine-error` 失败即关。按第 7 项的层级唯一引理这条路径恒不触发；性质测试“wrapped 层级唯一”在测试期发现违例。

### 4.4 渲染（`render.ts`）

渲染接收 D8 后处理之后的最终段（第 4.3 节第 4、5 项），以及三样旁路信息：各段的 1 字节元数据（第 2.3 节 `SegmentMeta`，引号种类在位 5）、稀疏旁表里 wrapped 引号的反斜杠数（第 4.3 节第 7 项），以及 `AnalysisResult.side` 中的段内结构记号（analyze 结束时由根结构记号表压缩而来，根表已释放）。段内结构记号有两种：视图给出的结构换行记号（层级 1–8），以及 PEM 经 `PemContext.markSeparator` 登记的分隔记号（第 3.4.4 节返工点 2）。渲染对每一段按下面的顺序处理，一趟正向扫描完成，查找一律用单调指针。

1. **定界补并不在渲染阶段**（R15【总控裁定】）：引号值与转义引号值读法的闭定界被别的段吞掉、开定界紧贴段起点时，把开定界并入该段。这一步只做一次，位于 `merge.ts` 中根上归并之后、非 D8 放行之前（第 2.4 节 `mergeRoot`，语义见第 3.5.3 节，计 `delimiter-absorb`）。所需信息来自 `SpanInit.delims` 与稀疏旁表的定界对；`MappedSpan` 不带定界坐标。渲染拿到的段已经含有被并入的开定界，本身不做任何定界吸附。
   - 例：`password="abcSYNTHETIC token='x" rest' tail` 的第一遍得到 `password=[redacted]' tail`，而不是 `password="[redacted]' tail`；后者在第二遍会找不到闭引号，于是遮到文末。
2. **边界吸附**（防御性）：若段的起止会切开转义单元（奇数长反斜杠串加被转义字符）或代理对，就向外扩展，计 `boundary-absorb`。
   - 现行规则表下，本步**从不触发**：
     - 凡是字符集允许反斜杠的读法，都把“奇数个反斜杠加任一字符”当作一个单元。这包括裸值 E、`hdr.url-userinfo` 的口令段、Cookie 值、auth-param 值与来源层的值（R3(e)）。
     - 其余读法都在反斜杠之前或记号之外起止。
     - 子视图区间按转义单元映射，不切开转义序列（第 4.1 节）。
     - PEM 段不含反斜杠转义，只把 `\/`、`/` 一类转义整体算作段内字符。
     - `literal-interior` 区间的端点落在定界记号的边界上（第 4.1 节），本步不扩展它。
   - 测试期由 `StepMeter` 计数，在全部样本与模糊语料上断言计数为 0。一旦触发，就说明某条读法违反了单元约定，必须修规则，不能依赖吸附。上一版幂等反例 3（`PASSWORD=abc\ def`）正是吸附把空格吞进段造成的。
3. **PEM 行片切分**（R3(a)【总控裁定】；可见文本的变化见第 8.5 节，QD-09）：元数据的 PEM 族位为真的段（段内有状态机子句或块覆盖的区间），按第 4.3 节第 6 项在下列切点切成行片。切点本身在两个行片之间重出：
   - 物理行终止 `\r\n`、`\n`、`\r`：原样；
   - 结构换行记号：按第 5 条规范化；
   - 登记的 PEM 分隔记号（块覆盖区间内、不是结构换行记号的字面转义换行）：照原文字节原样写出。
   
   不切的分隔记号：含引号的数组项界、拼接项界，以及块覆盖区间之外、被其他规则的段吞掉的换行类分隔记号。见第 4.6 节残余类 IZ-1 与差异 DB-19【待确认 QD-27】。
   
   PEM 族位为假的段不切分，按第 4 条整段写一个标记，再按原顺序追加段内的物理行终止与规范化的结构换行记号。U+2028、U+2029 不是切点，被遮段里的它们与其他内容一样被吞（R18）。
4. **每个段（或行片）写什么**：
   1. PEM 族段中只含空白的行片：写空串。第二遍该行仍是空白行。
   2. 内容全是标记核或结构记号：原样输出。
   3. 首尾是同层同种的引号记号：两端引号留在标记之外，对内侧部分重新应用本条。所以 `"[redacted-token]"` 第二遍原样不变，不会改写成 `"[redacted]"`。
   4. PEM 族段的其他行片：与 PEM 正文层相交时写 `[redacted-private-key]`，否则写 `[redacted]`（第 4.3 节第 6 项）。`[redacted-nested-value]` 不进入 PEM 族段。
   5. 其他段：按第 4.3 节第 6 项，在恰好覆盖该段的区间里取 `MARKERS` 顺序最具体的标记；没有就写 `[redacted]`。深度超限的 `literal-interior` 区间恰好覆盖时写 `[redacted-nested-value]`。
   
   形态按第 4.3 节第 7 项判定：
   - `wrapped`：写成 `q + 标记 + q`，引号种类与反斜杠数直接取稀疏旁表（第 4.3 节第 7 项已按层级口径算好）。被切成行片时，开引号写在第一个行片之前，闭引号写在最后一个行片之后。
   - `wrapped-open`：只写开引号。
   - `literal-interior`：直接写标记，不加引号，不带层级。
   - `bare`：直接写标记。
   
   不做等长占位。零宽区间按第 4.3 节第 8 项处理：只在不落入非零段时，在该位置写一个标记。
5. **层级公式**（第 4.1 节“层级口径”，渲染只执行，不另立口径）：
   - **wrapped 引号**：第 d 层的引号写 2^d − 1 个反斜杠加 `"`。反斜杠数由第 4.3 节第 7 项在产出时算好：键闭定界是 `'` 类记号，或 k + 1 不是 2 的幂的 `"` 类记号时，照抄原文中该记号的反斜杠数。渲染直接写旁表里的数。
   - **结构换行**：第 d 层（d ≥ 1）的结构换行记号写 2^(d−1) 个反斜杠加 `n`（`\r` 写 `r`）。原写法是 `\u000a`、`\u000d` 时也按这条规范化重出，只暴露换行个数，不暴露写法。这是 RED-P4f 包说明“dbc078f 复查遗留”第 2 条的【总控裁定】，对应差异见第 8.2 节 DA 档（原 DF-05）。
   - 只有结构载体（第 4.1 节）里的转义换行才是结构换行记号。行内片段（`data: {…}`、`resp={…}`）只用于截断：片段里被吞的转义换行不规范化重出，与其他被遮内容一起写成标记（R28，第 8.5 节），不扩大原 DF-05 的范围。
   - 上一版把换行写成 (2^d − 1) 个反斜杠，那是引号的公式。d ≥ 2 时会写出 `\\\n`，第 1 层解码后变成“反斜杠加物理行终止”，嵌套 JSON 失效，第二遍还会重遮。用 `JSON.stringify` 嵌套 1–4 层实测：换行转义的反斜杠数是 1、2、4、8，键引号的反斜杠数是 0、1、3、7，与两条公式一致；按公式写出的输出逐层 `JSON.parse` 都合法。
6. **不重编码**：未遮的字节逐字输出，`a\/b` 保持原样（与 HEAD 一致；相对 v2、v3 的差异见 DB-10）。

**输出长度**：上界与可达构造以第 6.3 节为准（R14）：out ≤ 15n + 16 个 UTF-16 码元，已计入 PEM 行片逐片写的标记、重出的切点与 wrapped 引号。最密的可达形态是 PEM 正文行上被引号隔开的单字符段（约 11.5n）；YAML 块标量逐行 ` x\n` 约 4n；块覆盖吞入的短代码行（`a\n` 重复）约 5.5n。上一版写的“总长 ≤ 3n”在这些形态上不成立。

### 4.5 有界窗口

| 窗口 | 位置 | 类型 | 触顶行为 |
|---|---|---|---|
| scheme 长度 40 | `hdr.url-userinfo` | 识别 | 不成为候选（`window-reject`） |
| 配平组 4096 | `hdr.*` 的 `${…}`、`{…}`；`rel.auth-scheme` 的凭据条件（与 `hdr.authorization` 同经 `authCredentialAt` 判定，第 3.4.3 节第 6 条、第 3.8.2 节） | 值 | 遮到窗口末尾，并按不配平读法继续，两种读法取并集（`window-extend`）；`authCredentialAt` 把触顶的组按 `token-run` 非空判定，凭据由 `hdr.authorization` 的硬区间遮住（INV-14） |
| PEM K = 128 行、省略说明 80 | `pem` | 识别 | 超出就不续扫或不当作省略说明；停止行已遮；块覆盖不受影响 |
| 行前缀 256 | `src.terminal-env` | 识别 | 按行内形态处理，并与“取到行尾”的读法取并集；该读法终点按来源层口径只认 `\n` 或文末（第 3.6 节、第 4.1 节第 3 项，R29，告知项 QD-31 第 5 处） |
| 视图深度 8 | 载体视图 | 结构 | 第 9 层区域按深度超限形态整段遮（`literal-interior`，`depth-exceeded`，第 4.1 节） |
| 截断窗口 96 | — | 删除 | 改用说明索引 |
| 引号续行 64 行 | — | 删除 | 改用单调指针 |
| 全局视图预算 | — | 删除 | 每层 ≤ n 自然成立 |
| 引号与容器配对 | 全部 | — | 不设窗口：有序位置数组加单调指针，或 furthest 指针 |
| JSON 校验与行内片段配对 | `text/jsonShape.ts` | — | 不设窗口：每个候选校验一次，显式栈，总量 ≤ 3·\|V\| |

总则：

- 窗口只为性能存在，不定义语义；值窗口不允许向少遮的方向退化。
- 窗口与第 4.1 节的 JSON 字面量边界截断相互独立：值窗口的读法（含 `window-extend` 的续读）先按本表求值，再按截断规则与 R 的内侧求交。`hdr.authorization` 的 `${…}` 组在 R 之外配平、`hdr.url-userinfo` 的不配平回退越过 R 时，主规则给读法打 `overrun` 标签；被截掉的部分只在 DB-17d、DB-17c 待决时，由归属规则 `hdr.authorization.retain-overrun`、`hdr.url-userinfo.retain-overrun` 作为硬区间产出（第 4.1 节）。
- 识别窗口触顶（`window-reject`、PEM 的 K 行）只会让候选不成立或不续扫；相应位置若是秘密，由同一位置上的其他规则或停止行处理兜住，并由第 6.4 节 D、E 族对抗形态覆盖。

### 4.6 换行守恒、幂等、确定性

**换行守恒**

- 守恒对象是 `physicalLineEnd`（`\n`、`\r`、`\r\n`，R18）。渲染在被遮段内放回原有的物理行终止，包括 PEM 行片之间的切点（第 4.4 节第 3 条）；段外原样。输入与输出的物理行终止序列不一致时，按骨架失败即关（`newline-mismatch`）。现有规则下这条恒不触发，只作最后防线。
- U+2028、U+2029 属于 `isSpace`，在行内是水平内容，不在守恒范围内：处在被遮段里时与其他内容一样被遮，与 v0–v3、Ht、Hs 一致，不产生少遮；PEM 也不把它们当作行分隔（第 3.4.4 节返工点 2）。这是全稿统一的行终止口径（R18【总控裁定】，告知项 QD-31），不是局部例外。
- 第二遍依赖的另外两类结构同样守恒：
  - 结构载体里的转义换行，规范化后在同一层级解码出同样的换行（第 4.4 节第 5 条）；
  - 块覆盖区间内经 `markSeparator` 登记的 PEM 分隔记号，照原文字节放回（第 4.4 节第 3 条）。

**幂等靠构造，不靠多轮**

记 y = f(x, decl)。要证明 f(y, decl) = y，只需两点：

- **(I)** 在 y 上，任何规则在任何视图产出的区间，只覆盖标记核、结构记号与重出的切点，或者只覆盖会被同一放行谓词再次扣除的字节；
- **(II)** 渲染时，只由这些字节组成的段原样输出。

另外，f 对任何输入都只增加遮蔽，不会让 y 中的标记核消失：放行只撤销本次运行产出的区间，y 里已有的标记字节是输入的一部分。所以即使某个残余形态违反了幂等（见下文“残余类”），后果也只是第二遍多遮，不会漏出秘密。

**构造要素**

1. **原子**：标记核与“反斜杠串 + 引号”记号是原子。命中落在其内就丢弃；任何读法都不从记号内部起止；渲染时，只由标记核与结构记号组成的段原样输出（第 4.4 节第 4 条第 2 项）。
2. **不串接**：规则只看所在视图，彼此不串接。
3. **已遮判定是全局约定**：一个读法的结果区间只由标记核、空白与结构记号组成时，不产区间（第 3.5.3 节）。这条对关键字层、头部规则（Cookie 值、URL 口令段、auth-param、SAS）与来源层都成立。
4. **可见字节只减不增**：y 的可见字节是 x 中未遮字节的子序列，次序不变；每个被遮段换成标记、空串与重出的切点。放行还原的可见字节以第 3.8.2 节的定义为准：`rel.line-gutter` 含 `: `、`| ` 形态中定界符后的那一个空格，`rel.auth-scheme` 含方案词之后直到凭据起点的全部空白；两者的两遍推演见该节。标记核以 `[` 开头、以 `]` 结尾，不属于任何规则的正文字符类，所以 y 中任一字符类意义上的极大串，都是 x 中某个极大串的子串：只会被截短，不会变长。截短只发生在紧贴标记核的一侧。
5. **放行谓词稳定**：每个谓词只依赖文本与声明，或对区间反单调。第一遍放行的字节及其邻居在 y 中不变，所以第二遍同样满足谓词（引理 L）。
6. **渲染稳定**（第 4.4 节）：
   - 定界补并（`merge.ts`，第 3.5.3 节）保证，y 中不存在“开定界可见而闭定界被吞”的读法；
   - 边界吸附从不触发，所以每段之后的字符在 x、y 中相同；
   - 引号留在段外时，按内侧部分选定标记；
   - 两条层级公式保证，y 的各层视图仍能解码，且解码出的结构与 x 相同。
7. **分隔守恒**：在 PEM 检查区内，y 的逻辑行与 x 的逻辑行一一对应。条件是分隔记号没有被其他规则的段吞掉；被吞的情形见残余类 IZ-1。

**逐族引理**

- **引理 R（渲染层）**
  - (R-a) 第二遍某段只含标记核与结构记号时原样输出。首尾是同层引号、内侧只有标记核时，按第 4.4 节第 4 条第 3 项原样输出。所以 `"[redacted-token]"` 第二遍不会改写成 `"[redacted]"`。
  - (R-b) 键引号不在任何段内，第二遍不变。`wrapped` 的引号按第 4.3 节第 7 项算出的层级 d 写成 2^d − 1 个反斜杠加 `"`（`'` 类与 k + 1 不是 2 的幂的记号照抄原文），y 中键所在层的视图把它解码成合法的字符串 `"[redacted]"`，引号值读法的结果是标记核，判为已遮。
  - (R-c) 深度 d 的结构换行写成 2^(d−1) 个反斜杠加 `n`，在深度 d 视图里解码为裸换行，个数与次序都不变。y 的各层视图与 x 结构相同，JSON 字面量边界截断的位置也相同。
- **引理 F（格式层与头部）**
  - (F-a) 各前缀 token 的正文字符集都不含 `[`、`]`。所以 y 中的候选整体落在 x 的某个可见极大串内，可能在标记核一侧被截短。
  - (F-b) **边界**：y 中的候选能通过左右边界判定，而 x 中通不过，只有一种可能：x 中紧邻候选的那个词字符被一个从词中间起始的段遮住了。从词中间起始的段只来自无左边界的规则：`fmt.google-api-key`，以及 DB-03 未获批时的 `fmt.openai-key`。所以需要前提 **PF-1**：无左边界规则的命中若从 `[A-Za-z0-9_-]` 词的中间起始，区间向左扩到词首（第 3.4.1 节；多遮 MM-22，【待确认 QD-13】）。其他规则的段都在非词字符旁起止，或者覆盖整段（PEM 段两侧是断开元素，即引号、转义、键、说明或标记，都是非词字符）。反例：`ghp_<36 位>AIzaSy_-SYNTH…` 的第一遍只遮 `AIza…`，第二遍 `ghp_<36 位>` 后面紧贴 `[`，右边界成立，于是新遮。HEAD 靠多轮把两段都遮住，见 IR-21。若第 3.4.1 节不采纳 PF-1，这一形态列为残余类 IZ-4。
  - (F-c) `authCredentialAt` 接受标记核与带引号的标记核（返回 `marker`，第 3.8.2 节），这是上一版幂等反例 2 的修正：`hdr.authorization` 在凭据位置是这两种形态时不产区间，“只有方案词、没有凭据”的判定也把它们算作凭据。
  - (F-d) Cookie 值、URL 口令段、SAS `sig`、auth-param 值在 y 上的读法结果都是标记核，按要素 3 判为已遮。`hdr.url-userinfo` 无 `@` 时的行尾回退：第一遍已经遮到行尾（或字面量终点），第二遍回退读法的结果仍只是标记核。
  - (F-e) 截断形态：y 中的切点就是 x 中的切点。说明的文字是固定的，遮蔽不会制造出说明；`...`、`…` 紧贴标记核时不算说明。若 y 中的候选后接切点，x 中它后面原本是被遮的字符，那就必然有一个从词中间起始的段，按 PF-1 不会出现。
- **引理 K（关键字与赋值层）**
  - (K-a) y 中的键要么与 x 相同且可见，要么已被遮住。被遮的键不再产生候选。
  - (K-b) 分隔符字节不在任何段内，所以值起点不变。DB-04、DB-05 的补充规则遮住 `:=` 的 `=`、`=>` 的 `>` 时，y 中值起点是标记核，按已遮判定处理。
  - (K-c) 各读法在 y 上的结果：
    - 引号值：开闭定界都可见（要素 6），内侧是标记核加结构记号；空值与未闭合空值写成的零宽标记同理。
    - 转义引号值：同上；从记号之后起算的 E 只得到标记核。
    - 容器：渲染成 bare 或 wrapped 标记，值起点是标记核或引号。“输入既有标记核”这一分支优先于 `[` 容器分支。
    - 裸值 E：“奇数个反斜杠加任一字符”是一个单元，所以 E 在 x 中终止于空白、引号、逗号、未配平的 `}` 或记号。在 y 中，E 从标记核起，到同一个终止符为止。
    - 运算符前导值：运算符串在 x 中由 `rel.ze1` 放行（两侧未遮），在 y 中文本不变，再次放行；运算符之后是标记核。
    - 悬空键分支 1：逐行从首个非空白遮到行尾，y 中这些行只剩缩进与标记，子键、`-` 与块指示符照旧可见。块覆盖在 DB-18a 未获批时会吞掉正文行间的缩进，y 中 YAML 块因此可能提前结束，但提前结束之后的那些行都已只剩标记，不产区间。
    - 悬空键分支 2 与行号栏：见 (L-c)。
    - JSON 键的悬空成员值（R26，第 3.5.5 节）：候选自身是 JSON 键时，按值文法求值，字符串遮内侧，原子值与容器写 `wrapped`。y 中成员值是 `"[redacted]"` 一类字符串，内侧只有标记核，判为已遮；成员值区间由 `jsonShape` 给出，在 x、y 中起点相同。
    - 类型标注赋值、命令行：值都已是标记核。
- **引理 L（放行）**
  - (L-a) `rel.ze1`：运算符及两侧字符在 y 中不变，且未被遮。
  - (L-b) `rel.auth-scheme`（R3(d)）：可见字节是方案词加上其后直到凭据起点的空白。y 中凭据是标记核，或带引号的标记核，`authCredentialAt` 返回 `marker`（与 `hdr.authorization` 同一个函数），凭据条件照样成立，第二遍放行同样的字节，剩余软段只有标记核。这覆盖了 `Authorization:\n  Bearer SYNTH…`：悬空键分支 1 把整行软遮，而空白在可见字节内，不会被吞成 `Bearer[redacted]`。
  - (L-c) `rel.line-gutter`（R3(c)）：`NN: ` 形态的可见字节包括冒号后的那一个空格；行号栏识别也接受 `NN:` 紧接标记核（G1′）。悬空键下一行带行号栏时（DB-01、DB-07，R20【总控裁定】），分支 2 从行号栏起点（含行首水平空白）到值末尾产出一个软区间。以 `5: token:\n6: v` 为例：
    - DB-01 获批：第一遍放行 `6: `，y 为 `5: token:\n6: [redacted]`。第二遍第 2 行按 G1 认出行号栏，值是标记核，判为已遮；分支 2 的软区间扣掉放行字节后只剩标记核，原样输出。
    - 未获批：行号栏随区间一起遮，y 为 `5: token:\n[redacted]`。第二遍第 2 行没有行号栏，分支 2 的值是标记核，判为已遮。
  - (L-d) `rel.url-query-tail`、`rel.file-line-ref`：依赖的 `&name=`、`x.rb:NN` 文本在 y 中不变。
  - (L-e) D8：
    - 行号栏：判定位置（根视图文首或裸 `\n` 之后）与可见字节 `NN: ` 在 y 中不变；PEM 的透明前缀与 `rel.code-search-gutter` 用同一个位置函数，所以第二遍在同一组位置上透明、在同一组字节上放行。
    - 标注候选行（第 3.4.4 节返工点 3）：候选行的形态判定只看文本。x 中候选行若已登记，旁表被丢弃、固定字节被扣除，y 的末行仍以 `[evidence] E-` 开头、前面仍是 `\n\n`，第二遍同样是候选行；它在 x 中是停止行时，y 中的可见段与 x 相同，仍是停止行，区间仍进旁表；它在 x 中按正文行遮了路径段时，y 中路径段是 `[redacted-private-key]`，仍按正文行处理，可见的只剩固定字节，由同一 D8 谓词再次扣除。x 中候选行未登记、旁表非空时，旁表并回硬段，y 的末行不再是候选形态（`evidence` 段已遮），按 P3 的停止行情形处理；旁表为空时（候选行不是停止行），这一行在 x、y 中相同，两遍处理相同。
    - **声明稳定**（前提 **PF-2**）：上一条要求 y 的末行在第二遍仍被认作已登记。做法是引擎在末行与登记逐字相等时给出 `EngineResult.annotationEcho`（渲染后的末行及其代理字节在输出中的区间），`DeveloperRedactor` 把它一并登记进同一个 LRU；sourceRef 字段叶子同理登记输出叶子（第 2.3、2.5、3.8.3 节）。不满足时归入残余类 IZ-3。
- **引理 S（来源层）**：来源层产出硬区间，值在 y 中都已是标记核，按要素 3 判为已遮。终端 env 行与 netrc 三元的键名、`machine` 等结构字节都不在段内。
- **引理 P（PEM 再入）**：对每个 BEGIN 锚定的块，记 x 中状态机的检查区为：从 BEGIN 行到停止行，加上续扫区与 END 行。按要素 7，检查区内 y 的逻辑行与 x 一一对应。PEM 不读声明，只读 `codeSearchGutter` 与标注候选行，两者在 y 上的取值与 x 相同（L-e），所以下面的论证对有无声明都成立。
  - (P1) **块覆盖在 y 上不产新区间。** 第一遍 [s, e) 去过首尾空白，起点不是空白。y 中 [s, e) 的位置依次是行片的标记（以 `[` 开头），或写成空串的纯空白行片，中间夹着原样放回的登记分隔记号。所以 y 上的正文扫描越过 BEGIN 之后同样的空白与单元 (N)，在第一个 `[` 处停下，去掉首尾后为空。code.search 文本里块覆盖在行号栏的 `:` 处停下，覆盖到的行号栏字节在 x、y 中相同，由同一个 D8 谓词扣除，属于 (I) 的第二种情形。块覆盖的字符类不含 `[`，不会进入标注候选行。
  - (P2) **段只截短。** 按要素 4，y 中可见 base64 段都是 x 中某段的子串。`[redacted-private-key]` 只参与分类，不产区间，也不与可见段合并。
  - (P3) **行分类对应。** 对检查区内的每条逻辑行 ℓ：
    - x 中是正文类行：ℓ 上有写入 PEM 正文层的区间，所在行片与正文层相交，按第 4.4 节第 4 条第 4 项写出 `[redacted-private-key]`，y 中 ℓ 分类为正文。这里用到第 4.3 节第 6 项的两条性质：`[redacted-private-key]` 只出现在 PEM 族段中与正文层相交的行片上；`[redacted-nested-value]` 不进入 PEM 族段。所以正文类行在 y 中必含 `[redacted-private-key]`，其他规则与深度超限都改变不了这一点。
    - x 中是停止行：它的 base64 段都被遮（`[redacted]`）。行片按行切开，停止行的行片不与正文层相交，按同一条性质写不出 `[redacted-private-key]`。由 (P2)，残余部分没有 ≥16 的段；残余部分含标记或非载体字符，所以不是载体行。说明与头行前缀都不会凭空出现。因此 y 中 ℓ 仍是停止行，并且没有可见段。
    - x 中是跳过行（载体行、空行、无长段头行、只剩说明的行）：y 中它要么同类，要么变成“只含标记核与载体标点”的停止行（块覆盖写了 `[redacted]`，或其他规则遮住一部分），这时它没有可见段。
    - END 行前缀：按第 3.4.4 节返工点 4 不产区间，或者在 x 中已作为正文行遮住。
    - 标注候选行：按 (L-e)。已登记时它在 x、y 中同类，旁表在两遍中都被丢弃；未登记时按停止行情形。
  - (P4) **推进不超前。** 沿逻辑行归纳：y 状态机在每一行上的状态，要么与 x 相同，要么“更早停止”（y 的停止行不晚于 x 的停止行）。
    - 更早停止之后，只有续扫会遮蔽。续扫要求 END 在 y 的停止行之后 K 行内；行数守恒，y 的停止行不晚于 x 的，所以这时 END 也在 x 的停止行之后 K 行内。
    - y 续扫只遮“可见段 ≥32 且含数字或 `+`、`/`”的行。这样的行若在 x 的停止行之前，x 中它是正文类行（已全遮），或是没有这种段的跳过行（头行有 ≥16 的段就按正文处理）；若在 x 的停止行之后，x 已经续扫遮过它。
    - y 续扫遇到 `[redacted-private-key]` 行时回到正文态。x 在该行同样处于正文态，从此两者状态相同（P3）。
    - 无头正文锚点：要求两段完整的、两侧不贴标记核的 64 字符 `MII` 段。这样的段在 x 中原样可见，所以 x 在同一位置的处理与 y 相同。
  - (P5) **综合**：由 P1–P4，PEM 在 y 上没有区间覆盖可见字节（除同一 D8 谓词再次扣除的字节），标记选定也就无从改变。暂停补丁所说的“两到三轮收敛”来自两点：标记行即停止行，以及块覆盖整段只写一个标记。本版用两条规定去掉了这两个来源：标记核计数，以及按行片渲染。
- **引理 T（截断再入）**：y 中的 JSON 子串集合可以与 x 不同。
  - (T-a) **y 中新变合法的子串**：例如 `{"k":"v", "token": abc}` 的原子值写成 `wrapped` 后通过校验。截断只把读法与 R 的内侧求交，不产生新读法；截断后的结果是截断前结果的前缀，R 的闭定界是引号记号，不会落在标记核内部。截断前的结果在 y 上按引理 K、F、S 只含标记核、空白、结构记号，或同一放行再扣的字节，前缀也一样。补充读法只产出同一读法被截掉的部分，同样只含这些字节。所以第二遍不产生新遮蔽。
  - (T-b) **x 中合法、y 中不再合法的子串**：典型来源是某个最终段只部分覆盖 J（第 4.1 节 JSON 合法性定理的条件 2 不成立）。例如 `password=abc{"a":"token='q","b":"x"}` 中裸值 E 吞进 `abc{`。这时 x 中锚点在 J 的字面量 R 内的读法被截断，y 中同一读法不再截断，会越过 x 中的截断终点。越过的部分若在 x 中已被补充读法遮住（相应 DB-17 子项待决），第二遍不新遮；否则第二遍新遮。上例 DB-17a 获批之后，y 为 `password=[redacted]"a":"token='[redacted]","b":"x"}`，第二遍把 `","b":"x"}` 遮到文末。没有补充读法的读法（关键字层转义引号值与容器读法的层级终止：在 JSON 层级上与截断同一终点，在非 JSON 文本上按 R19 凭实测保留，第 3.5.3 节）不论子项是否获批都可能如此。这一形态单列为残余类 IZ-5，后果只是第二遍多遮。

**残余类**（引理之外的已知形态。它们都只让第二遍多遮，由性质测试单列语料、生产抽样观测）

| 编号 | 形态 | 机制 | 处置 |
|---|---|---|---|
| IZ-1 | PEM 检查区内，其他规则的段吞掉分隔记号：块覆盖区间之外的字面转义换行或 XML 字符引用，或者含引号的数组项界、拼接项界 | y 中逻辑行合并，停止行并入正文行，第二遍越过原停止行 | 换行类：DB-19【待确认 QD-27】，提议在 PEM 检查区内被吞的换行类分隔记号也经 `markSeparator` 登记、原样放回；未批准之前维持遮蔽，本类保留。含引号的项界：放回会破坏 wrapped 容器的 JSON 合法性，不处理 |
| IZ-2 | 其他规则的段遮住 BEGIN 或 END 标记，而块内其余部分仍可见 | y 的检查区间与 x 不同：没有 BEGIN 时可能在 x 不处于闲置态的位置锚定无头正文；没有 END 时不续扫，或越过原 END 继续 | 生成器单列；抽样观测 |
| IZ-3 | D8 声明在 y 上不再成立 | y 的末行或字段叶子与登记不等，PEM 把标注行当停止行，放行不再生效 | 前提 PF-2（第 3.8.3 节）落地后消失 |
| IZ-4 | 只在 PF-1 不被采纳时存在：无左边界规则从词中间起始 | 引理 F-b | 采纳 PF-1（QD-13）后消失 |
| IZ-5 | x 中通过校验的 JSON 子串 J 在 y 中不再通过校验（典型来源：某个最终段只部分覆盖 J） | 引理 T-b：x 中被截断（或层级终止）的读法在 y 中不再截断，越过原截断终点 | 相应 DB-17 子项待决时，被截部分已由补充读法遮住，本类只剩无补充读法的读法；子项获批后范围扩大。生成器单列；抽样观测 |

**幂等回归用例**（全部写入 `test/redaction-properties.test.ts` 的幂等组，并列入 RU07-P5、RU06-K11、RU04-E10 等锚点；输入都是合成值。“第一遍要点”按本设计推导，PEM 部分已经用模拟器实测）

| ID | 输入形态 | 第一遍要点 | 依据 | 来源 |
|---|---|---|---|---|
| IR-01 | BEGIN RSA / MII 正文 64 / `Done` / `Mon Oct 26 16:47:00 UTC 2026` | 正文行写 private-key；`Done` 与 `Mon Oct 26 16` 写 `[redacted]`（18c）；`:47:00 UTC 2026` 可见 | P1–P4 | V2 S1 |
| IR-02 | 截断 PEM / 两行正文 / `Loaded key from vault` / `Status: ok` | 停止行写 `[redacted]`；`Status` 被块覆盖吞入（18c），写 `[redacted]`，`: ok` 可见 | P3、P4 | V2 S2 |
| IR-03 | `// BEGIN` / `const a = 1` / `let b = 2` / `foo(x)`（DC-08） | 三行各写 `[redacted]`，`(x)` 可见 | P1、P3 | V2 S3 |
| IR-04 | 截断 PEM / 正文 / `INFO: loaded` | 正文行恢复为 private-key（标记选定不再因跨行合并退化） | P3、第 4.4 节第 3 条 | V2 S4 |
| IR-05 | 截断 PEM / 正文 / `DATABASE_URL=postgres://app:SYNTHETICpw@db/x`（L-15 形态） | 正文 private-key；整行 `[redacted]` | P3 | V2 S5 |
| IR-06 | YAML 缩进 PEM | 第二行正文连同缩进写 private-key（18a 未获批时缩进被吞） | P1、K-c | V2 S6 |
| IR-07 | 加密 PEM（Proc-Type、DEK-Info） | `Proc-Type` 行 `[redacted]`（18b）；DEK-Info 行有 32 位段，写 private-key | P3 | V2 S7 |
| IR-08 | `// BEGIN PRIVATE KEY` / `// see below` / `return parse(x1SYNTHETIC);` | `[redacted]` / `[redacted](x1SYNTHETIC);` | P1、P3 | V3 dc08 |
| IR-09 | BEGIN / MIIE 正文 / `see the note below` / `foo(bar1234SYNTHETIC)` | 后两行 `[redacted]`，`(bar1234SYNTHETIC)` 可见且第二遍不遮 | P4 | V3 trunc |
| IR-10 | BEGIN / MIIE 正文 / 空行 / `Next paragraph here.` / `The end of log 42` | `[redacted].`；末行可见且第二遍不遮 | P3、P4 | V3 prose |
| IR-11 | `key = '-----BEGIN…\nMIIE…\nsee note\nfoo(x1SYNTHETIC)'`（单引号串字面 `\n`） | `\n[redacted-private-key]\n[redacted]\n[redacted](x1SYNTHETIC)'`；字面 `\n` 原样放回 | 第 4.4 节第 3 条、P1 | V3 sq |
| IR-12 | 同 IR-11，换成字面 `\r\n` | 同上，`\r\n` 原样 | 同上 | 本轮 |
| IR-13 | 两层嵌套的 `private_key`（`JSON.stringify` 两次，值内含 BEGIN、正文、`Done here`） | 值段按行片写 `[redacted]\\n[redacted-private-key]\\n[redacted]\\n`，换行写 2 个反斜杠；逐层 `JSON.parse` 合法 | R-b、R-c、第 4.4 节第 5 条 | V3 newline-level、head-pem |
| IR-14 | 三层嵌套的同类载体 | 换行写 4 个反斜杠，wrapped 引号写 3 个反斜杠 | R-c | 本轮 |
| IR-15 | `10: const password =\n11: getPassword();`，DB-01 获批与未获批两种配置 | `11: [redacted]` 或 `[redacted]` | L-c | V3（DB-01） |
| IR-16 | `5: token:\n6: v`，两种配置 | `6: [redacted]` 或 `[redacted]` | L-c | V3（DB-07） |
| IR-17 | `Authorization:\n  Bearer SYNTHETICtok123` | `Authorization:\n  Bearer [redacted-token]` | L-b | V3 auth-scheme |
| IR-18 | `Authorization: Bearer "SYNTHETICtok123"`（L05b；v2、v3、HEAD 都不遮） | `Bearer "[redacted-token]"`，第二遍按内侧选标记 | R-a、L-b、F-c | V3 |
| IR-19 | `password="abcSYNTHETIC token='x" rest' tail` | `password=[redacted]' tail`（开定界并入） | 定界补并（第 3.5.3 节）、K-c | V3 修正项 2 |
| IR-20 | `{\"password\":\"abc token='x\"} rest' tail` | `{\"password\":[redacted]' tail` | 同上 | V3 修正项 2 |
| IR-21 | `ghp_<36 位>AIzaSy_-SYNTHETIC…`、`ghp_<36 位>sk-SYNTHETIC…`（HEAD 靠多轮遮成两个标记） | PF-1 下整词一个标记 | F-b | 本轮 |
| IR-22 | `export PASSWORD=abcSYNTHETIC\ defSYNTHETIC`、`password=abcSYNTHETIC\,defSYNTHETIC`、`\<TAB>` | E 吞掉转义单元，整串一个标记 | K-c、第 4.4 节第 2 条 | V3 修正项 3 |
| IR-23 | `{\"password\":\"hunter2SYNTHETIC\"}` | `{\"password\":\"[redacted]\"}` | K-c | 原反例 1 |
| IR-24 | `Authorization: Bearer SYNTHETICtok123` | `Authorization: Bearer [redacted-token]` | L-b、F-c | 原反例 2 |
| IR-25 | 省略说明：正文 / `... [3 lines omitted] ...` / 正文 / END；行中省略 `MII…012345678... [3 lines omitted] ...` | 说明可见，残段 private-key；第二遍 `[redacted-private-key]...` 不算说明 | P3 | 本轮 |
| IR-26 | 停止后续扫：正文 / `INFO: interrupted by logger` / 正文 / `tail` / END | 续扫行 private-key，`tail` `[redacted]` | P4 | 本轮 |
| IR-27 | `//` 前缀 PEM，中间夹一行只有 `//`；`cat -n` 前缀；diff `+` 前缀；YAML 块中的纯缩进行 | `//` 行写 `[redacted]`（第二遍更早停止，不产区间）；纯缩进行写空串 | P3、P4 | 本轮 |
| IR-28 | CRLF 行尾的截断 PEM | 同 IR-04，`\r\n` 守恒 | P1 | 本轮 |
| IR-29 | 无头正文两行加 `Done here`；BEGIN 行尾带短段 `abc`；PGP 私钥（Version、Comment 头行） | 各自按 P3 | P3 | 本轮 |
| IR-30 | 声明 code.search 的 `10: BEGIN / 11: MII… / 14: END`；`head -3 key.pem` 加标注，路径短（`key.pem`）与路径含 ≥16 的段两种，各取登记与未登记；标注前不是 `\n\n` 的同形末行 | `11: ` 可见；登记且路径短：整行可见；登记且路径长：路径段写 private-key、固定字节可见；未登记或不是候选形态：按停止行遮；第二遍不变（PF-2 落地后） | L-e、P1、P3 | V2 probe A、B；本轮 |

**实测**：用核查者的暂停状态机副本加本节块覆盖文法写了模拟器：按行片产出与渲染，第二遍按“private-key 标记核计为段”分类，再查新区间。它只模拟 PEM 族，不含视图与其他规则族。

- 在 IR-01–IR-12、IR-25–IR-29 对应的 23 个 PEM 形态上，第二遍新增遮蔽都为 0，y 中不残留正文片段。上一版的写法在 S1–S3、dc08、trunc、prose、sq 上都有新增遮蔽。
- 候选行旁表版本（第三轮）：在同一模拟器上加了候选行判定、旁表、D8 后处理与 `annotationEcho` 登记，跑 IR-30 的标注形态 6 种 × 登记与未登记共 12 例。带 PF-2 时 12 例两遍全部相同；块覆盖从未进入候选行；路径含 ≥16 段的登记例在不带 PF-2 时第二遍不同，与 IZ-3 的归因一致。原 23 个 PEM 形态改走新流水线后，第二遍新增遮蔽仍为 0。行号栏透明前缀没有进模拟器（暂停状态机副本不支持），按 L-e 与 P1 推导。
- 用 `JSON.stringify` 嵌套 1–4 层核对第 4.4 节第 5 条的两条公式：换行转义的反斜杠数为 1、2、4、8，键引号为 0、1、3、7，按公式写出的输出逐层 `JSON.parse` 合法。
- 关键字层、格式层、放行与 D8 的用例（IR-13 至 IR-24、IR-30 中的行号栏部分）与引理 T 按本节引理逐字推导，对照现行门面与冻结副本的输出。例如 HEAD 对 IR-13 输出 `[redacted]\\n\\n\\n`，对 IR-18 原样输出。这些用例在 RU-09 的全表引擎上实测。
- 模拟脚本归档在台账 `redaction-unified-2026-10-23/verification/`，不入库。

**生产期确认轮（QD-12，R3(f)）**

- `MAX_FLOOR_ROUNDS = 8` 删除。
- 引理覆盖 R3(a)–(e) 的全部形态，配有上表的回归用例。“生产不做确认轮”的前提以此为界。
- 幂等性质对全部样本与模糊语料阻塞。若某个失败能按下面的判据归因到残余类 IZ-1 至 IZ-5，只记入报告、不阻塞；归因不到就阻塞。IZ-1 至 IZ-4 的安排维持到 DB-19（QD-27）、PF-1（QD-13）、PF-2 落定为止；IZ-5 没有消除条件，长期单列。归因判据由测试端按文法独立实现，不调用引擎内部：
  - IZ-1：第二遍新区间所在的逻辑行，在 x 中位于一个被非 PEM 段吞掉、且不在块覆盖区间内（因而没有登记为 PEM 分隔记号）的分隔记号之后；
  - IZ-2：所在块的 BEGIN 或 END 标记在 y 中不可见；
  - IZ-3：y 的末行或字段叶子与登记不等，而 x 中相等；
  - IZ-4：第二遍新区间是前缀 token，紧贴一个从词中间起始的段；
  - IZ-5：第二遍新区间的起点在 x 中位于某个通过校验的 JSON 子串 J 的字符串字面量内或紧随其闭定界，而 J 的像在 y 中不通过校验（测试端用独立的严格 JSON 校验器分别在 x、y 上判定）。
- 生成器为五个残余类各出一组专门形态，计数写入回填。
- **生产期幂等抽样观测**保留：`DeveloperRedactor` 对“有改动的文本”按 sha256 低 6 位为 0 抽样（约 1/64，确定性），做一次确认运行。结果不一致时记 warn，只含计数、规则种类、残余类判定与指纹；输出仍用第一遍的结果。成本约为有改动文本的 1.6%。

**确定性**：没有模块级可变状态。规则表、自动机、标记表、指纹都是加载时冻结的常量；每次调用新建扫描上下文；正则不跨调用共享 `lastIndex`。

### 4.7 封闭词表

- 单源在 `vocabulary.ts`，7 个标记，不新增、不改文字（K12）。`MARKERS` 的顺序就是“具体程度从高到低”，第 4.3 节第 6 项的段标记选择只按这个顺序取；PEM 族段按逻辑行片选标记，不走这个顺序（第 4.3 节第 6 项）。
- 各标记的唯一来源：
  - `[redacted-private-key]` 只由 PEM 族产出（正文类子句与块覆盖中的正文类行），PEM 再入引理依赖这一点（第 4.6 节）；
  - `[redacted-nested-value]` 只由深度超限形态产出（第 4.1 节）；
  - `[redacted-unaligned]` 只由失败即关骨架产出（第 4.8 节）【待确认 QD-10】：建议保留。用户若不保留，骨架改写 `[redacted]`，`[redacted-unaligned]` 不再产出，但已落盘内容里出现时仍按原子标记识别；
  - 其余四个由规则声明（`RuleSpec.marker`），区间可用 `SpanInit.marker` 覆盖，但只能取词表中的值。
- **标记核识别单源**：`markerCoreLengthAt` 是唯一的识别函数，供以下各处共用，取代 `render.ts` 与 `hiddenSpans.ts` 两份副本：
  - 触发扫描丢弃落在标记核内的命中（第 3.3 节）；
  - 词法索引的标记核位置（第 4.1 节“视图侧存储”）；
  - 已遮判定（第 3.5.3 节）；
  - 原子标记扩展（第 4.3 节第 5 项）；
  - PEM 行分类：`[redacted-private-key]` 计为一个不短于 16 的 base64 段，其他标记核不计（第 3.4.4 节返工点 4）。
- `src/tools/runtime/handlers/evidence.ts:383` 的 `\[(redacted(?:-[a-z]+)*)\]` 因层次关系（tools 层不得在运行时导入 agent 层）保持独立。
- **守护测试**（RU-04 交付，见第 11 节）：
  1. 词表 ⊂ `evidence.ts` 该正则的语言：7 个标记逐个被该正则完整匹配，且捕获组等于去掉方括号的标记名；
  2. `redactionEngine/` 源码中出现的 `[redacted…]` 字面量都属于词表；`render.ts`、`merge.ts` 只引用 `MARKERS` 常量，不出现标记字面量；
  3. 全部回归样本的输出中，新出现的 `[redacted…]` 片段都属于词表（INV-08）。

### 4.8 失败即关路径与诊断

| 路径 | 触发 | 输出 | 报告 | 日志 |
|---|---|---|---|---|
| 内部异常（含分配失败 RangeError） | 任何 throw | 整篇按行骨架 | `failClosed: 'engine-error'` 加错误种类名 | warn |
| 内部一致性断言失败 | wrapped 层级不唯一（第 4.3 节第 9 项）、映射越界、截断表不成嵌套 | 整篇按行骨架 | `failClosed: 'engine-error'`，错误种类记断言名 | warn |
| 换行不守恒 | 校验失败 | 整篇按行骨架 | `failClosed: 'newline-mismatch'` | warn |
| 输入超限 | `n > MAX_ENGINE_CHARS`（4 Mi 字符，按第 6.3 节最坏内存推出） | 整篇按行骨架 | `failClosed: 'input-too-large'` | warn |
| 深度超限 | 深度 > 8 | 该区域内侧写 `[redacted-nested-value]`，定界原样保留（`literal-interior`，第 4.1 节） | `depth-exceeded`；`maxViewDepth` 记 9 | debug 计数 |
| 引号或容器未闭合 | — | 遮到文末，锚点在 JSON 字面量内时截断在字面量内侧终点 | `unterminated-quote`、`unclosed-container` | debug 计数 |
| 字面量边界截断 | — | 截断在 R 的内侧终点；起点在 R 终点上或之外的读法丢弃 | `literal-clamp` | debug 计数 |
| DB-17 补充读法 | 对应子项未获批且文法判据成立 | 被截掉的部分照遮（硬区间） | `literal-overrun`；`ruleHits` 记在归属规则名下 | debug 计数 |
| 定界补并 | 闭定界被硬软两层之并覆盖、开定界未覆盖 | 开定界记号并入同强度段（第 4.3 节第 3 项） | `delimiter-absorb` | debug 计数 |
| 边界吸附 | 段端点切开转义单元或代理对 | 向外扩到完整单元（第 4.4 节） | `boundary-absorb`；现行规则表下应恒为 0，测试期断言 | warn |
| 值窗口触顶 | — | 遮到窗口末尾并继续，之后受字面量边界截断 | `window-extend` | debug 计数 |
| 识别窗口触顶 | — | 不成为候选 | `window-reject` | debug 计数 |
| 读法歧义 | — | 各读法都遮 | `carrier-ambiguous` | debug 计数 |
| 非法转义 | — | 原字节参与检测 | `decode-lenient` | 只计数 |
| 生产期幂等抽样不一致 | 抽样运行结果不同 | 输出不变 | — | warn |

- 整篇骨架沿用 `legacyFloor.ts:506-515` 的语义：每个非空行写 `[redacted-unaligned]`（【待确认 QD-10】；不保留时写 `[redacted]`），空行与换行原样，行数守恒（第 2.4 节）。
- 前四行是整篇骨架，都列为 FP-08“失败只能局部化”的显式例外【待确认 QD-08】：
  - `engine-error`、`newline-mismatch` 是防御路径，现有规则下预期 0 次，测试要求 0 次，生产出现即按缺陷处理；一致性断言属于同一类；
  - `input-too-large` 的理由见第 6.3 节；上限数值随第 6.3 节内存表重算，以该节为准。
- 局部失败（深度超限）只多遮该区域，符合 FP-08。字面量边界截断与补充读法不是失败路径，只是读法的边界。
- `RedactionEventKind` 新增 `literal-overrun`（第 2.3 节）；台账入口对 `literal-clamp`、`literal-overrun` 与其他事件同样只记 debug 计数，不记正文（第 7.5 节）。
- V8 堆耗尽是进程级致命错误，try/catch 兜不住。真正的防线是输入上限与第 6.3 节的内存上界；try/catch 只兜类型化数组分配失败之类可捕获的错误。

---

## 5. 不变量

“只增不减”在单一版本下针对以下几件事，**不针对**“与旧版本逐字符输出对齐”，也不针对标记文字或误伤位置。期望的口径按 R1：仓内只存当前单一期望（按上下文分列），记样本 s 在上下文 c、生产者声明 d 下的有效期望为

> E(s, c, d) = mask ∪ A_unknown ∪ inc(c) − visible(s, c, d)

其中 `inc(unknown) = ∅`，`inc(terminal) = maskTerminal ∪ A_terminal`，`inc(secret-bearing) = maskSecret ∪ A_secret`；`visible` 只取在仓批准清单中适用上下文含 c、声明条件 ⊆ d 的样本级区间（第 9.1、9.4 节）。

| 编号 | 定义 | 构造保证 | 测试 |
|---|---|---|---|
| **INV-01 样本底线（①）** | 对每个回归样本 s、每个上下文 c ∈ {unknown, terminal, secret-bearing}、门禁运行的每个声明 d：新引擎遮蔽位置 ⊇ E(s, c, d)。级联位置默认在期望内；整篇骨架与行级失败即关位置只在 QD-05 采纳且属于已知形态时于推导时排除，否则也在期望内（第 9.2 节） | 规则并集；裸值 E 与容器 ⊇ 历史并集；键与分隔符间跨行；键字面量解码；R4 归并；块覆盖；补充规则维持未批准差异 | `redaction-history-gate.test.ts` 按（上下文 × 声明）判定；RU02-H2（当前门面）、RU11-W2（新引擎） |
| **INV-01′ 期望只增** | 基线分片一次写入、不可变；追加分片只追加（回退切换的受限删除除外）；批准清单只按带新 `decisionRef` 的条目放宽 visible；降低期望的唯一途径是新增批准条目 | 基线分片 sha256 写成测试源码常量；manifest 记追加分片与批准清单摘要 | vitest：基线 sha256 等于常量、摘要一致（RU01-H8）；跨提交单调由 `scripts/redaction-expectations-monotonic.mjs` 用 git 检查（CI `fetch-depth: 2`，RU-02 加），不写成 vitest；追加分片唯一放行的删除是“回退切换”（【总控裁定】R21，【待确认 QD-32】，第 9.4 节）；`decisionRef` 是否存在由工作区提交把关者核对 |
| **INV-02 规则只增（②）** | 去掉任意一条规则，遮蔽集合不增加 | 区间取并集、不串接；非 D8 放行除 `rel.ze1` 外只依赖原文，`rel.ze1` 对区间反单调；D8 只依赖声明与原文 | 消融测试（RU09） |
| **INV-03 来源单调（③）** | 在**相同的生产者声明**下，任意来源的遮蔽 ⊇ 未知来源的遮蔽；source、config、no-file 与未知来源逐字相同 | 来源规则集 ⊇ 未知规则集；来源层为硬区间；放行与来源无关 | 全部样本 × 6 种来源，声明取相同值（RU09-A4） |
| | **显式例外**：台账对 code.search 条目声明 `codeSearchGutter`，同一文本在该声明下比无声明的未知来源少遮行号栏（D8 允许）。比较时声明必须相同 | — | 例外由 `rel.code-search-gutter` 与 RU07-P6 的正反例覆盖 |
| **INV-04 减少遮蔽的通道封闭（④）** | 相对期望减少遮蔽，只能经下列通道，每条都有约束（见下表）。“分列位置的确认”不是通道 | 见下表 | 见下表 |
| INV-05 幂等 | f(f(x, decl), decl′) = f(x, decl)，任意来源、任意声明；decl′ 为 decl 加上第一遍的回显登记 `annotationEcho`（前提 PF-2）；不带声明时即 f(f(x)) = f(x) | 第 4.6 节的七条构造要素与引理 R、F、K、L、S、P、T（T 为截断再入）；前提 PF-1（无左边界前缀 token 从词中命中时扩到词首，【待确认 QD-13】）与 PF-2（声明稳定，经 `annotationEcho` 回显登记）。残余类 IZ-1 至 IZ-5 只会让第二遍多遮，不会漏遮；IZ-5 为截断再入：x 中通过校验的 JSON 子串在 y 中失效，被截断的读法在第二遍不再截断，DB-17 子项获批后范围扩大 | 幂等回归用例 IR-01 至 IR-30；全部样本、模糊语料、链式标记、6 种来源、`pemGrammar` 全量两遍相同；能按测试端独立判据归因到 IZ-1 至 IZ-5 的失败只记报告，归因不到即阻塞；边界吸附计数在全部样本与模糊语料上为 0；生产期约 1/64 确定性抽样观测（QD-12） |
| INV-06 裸换行守恒 | 裸 `\r`、`\n` 序列不变；结构换行按层级规范化重出（第 d 层写 2^(d−1) 个反斜杠加 `n` 或 `r`，第 4.4 节） | 渲染放回加运行时自检 | 全部样本；混合换行生成器；RU04-E10 嵌套 1–4 层 |
| | 守恒对象按 `physicalLineEnd`（`\n`、`\r`、`\r\n`）取，全设计统一（【总控裁定】R18，告知项【待确认 QD-31】）。U+2028、U+2029、U+FEFF 属于 `isSpace`，是行内水平内容，处在被遮段内时照遮，与 v3、Ht、Hs 一致，不少遮 | — | 混合换行生成器含 U+2028、U+2029 位置（第 9.7 节） |
| INV-07 确定性与纯函数 | 同输入同输出；无模块级可变状态；不抛出 | 冻结常量；失败即关兜底 | 重复与乱序调用；故障注入（RU04-E3） |
| INV-08 词表封闭与标记来源唯一 | 输出中的新标记 ∈ `MARKERS`；`[redacted-private-key]` 只出现在 PEM 族段中与 PEM 正文层相交的逻辑行片上；`[redacted-nested-value]` 只来自 `literal-interior`，不进入 PEM 族段；`[redacted-unaligned]` 只来自失败即关骨架（【待确认 QD-10】） | 渲染只引用常量；段标记规则（第 4.3 节第 6 项） | 第 4.7 节三条守护测试（RU04-E16）；全部样本输出扫描；RU07-A1 |
| INV-09 见证零变换与闸门不变 | 见证 profile 的 content 等于输入；闸门判定、规则 id、策略 id 与现行 `witnessGate.ts` 逐例相同（R8），扩展另经决定 | 见证路径不调用渲染器；闸门只判定；`gateParams` 缺省值抄录现行参数 | `production-evidence-witness-profile.test.ts`、`witness-gate-rules.test.ts` 不改且通过；`gate-params.json` 数据表相等（第 3.7 节第 7 项）；RU13-G1 至 G5 |
| INV-10 线性 | 步数 ≤ K(D_eff)·n + C，K(D_eff) = (D_eff + 1)·c + D_eff；区间映射 O(Σ\|V\| + D_eff·U) | 第 6.2 节 | 步数门禁（RU04-E1、E9，RU05-F4、RU06-K5、RU07-P2、RU08-S4） |
| INV-11 内存与输出有界 | 峰值 ≤ 102 字节/字符 × n + 常数（最坏，1 字节元数据加稀疏旁表，R14），语料上 ≤ 24 字节/字符；输出长度 ≤ 15n + 16 个 UTF-16 码元（证明值 13.5n + 11；可达构造 E10 约 11.5n、E11 约 5.5n） | 第 6.3 节 | 内存门禁：第 6.4 节载体族、E10、E11 的 16 倍档 ≤ 102 字节/字符；输出计数：E10、E11 ≤ 15n + 16（RU04-E6） |
| INV-12 报告不含正文 | report 只有计数与种类 | 类型上只有数字与枚举；`annotationEcho` 取自输出、不进 report | 报告的 JSON 序列化中不出现长度 ≥4 的输入片段 |
| INV-13 “遮住”的口径 | 字符没有原样出现在输出对应位置即算遮住；原有标记字节、同位置可见的定界引号、结构换行不算泄漏；块覆盖区间内原样放回的非 JSON 字面转义换行与 XML 字符引用视同结构记号（v3 自身也放回这些记号），不计为泄漏 | 推导时固化进期望与豁免口径 | 推导自检（RU-01 第 9.2 节第 4 步）；RU-01 须确认块覆盖区间内的这类记号不在 mask 中 |
| INV-14 放行引理 | `rel.auth-scheme` 生效时，其后的凭据记号必被硬区间覆盖，或本身是完整标记核（含带引号的标记核）；`rel.ze1` 生效的段两侧未遮、且不含任何硬区间位置 | `hdr.authorization` 与 `rel.auth-scheme` 调用同一个函数 `authCredentialAt`（第 3.8.2 节），不靠两份文法保持一致 | 全部样本与 G 上的性质测试（RU06-A2） |
| INV-15 JSON 载体合法性（逐层） | 原文及每层视图中通过线性校验的 JSON 子串 J（整视图、整行、行内片段），在 (1) DB-17 五个子项都已获批或 J 不满足任何子项判据，(2) 没有最终段只部分覆盖 J，(3) JSON 键的成员值（含悬空成员值）按值文法写：字符串遮内侧，原子值与容器写 wrapped 时，输出逐层解码后 J 的像仍合法 | 第 4.1 节“JSON 合法性定理”：统一截断、wrapped 层级公式、结构换行规范化、转义单元不切开 | 第 9.6 节逐层性质（k = 0..8）；排除名单由测试端按 DB-17a–e 判据独立生成；另断言补充读法命中 ⊆ 判据成立的样本 |
| INV-16 缓存透明 | 同一文本在任意声明集合下，缓存命中与不命中的输出逐字相同；缓存键不含声明 | 缓存存 `analyze` 的结果（D8 之前），每次调用按当次声明做线性 `finish`（第 6.6 节） | RU12-C1′、C1″ |

**INV-04 的通道与约束**（修正上一版“运行时只有 `releases.ts` 能撤销遮蔽”“边界测试守得住 (a)(e)”的说法，第一轮核查 V8）：

| 通道 | 内容 | 约束与守护 |
|---|---|---|
| (a) 非 D8 放行 | `releases.ts` 中已批准的非 D8 谓词：`rel.ze1`（D9）、`rel.auth-scheme` 默认词表 `{Basic, Bearer}`（【总控裁定】），以及 Gate-0 或 Gate-1 获批后按批准清单入表的 DA、DB 谓词 | 只扣软区间，被任一硬区间覆盖的位置照样遮；谓词集合 ⊆ DF ∪ 默认词表 ∪ 批准清单 `kind: "release"`（第 3.7 节第 11 项）；每个谓词有 `mustStillMask` 与测试端独立重写；放行位置只能落在批准清单的 visible 区间内，否则历史门禁违例；报告 `releases` 键集合 ⊆ 已批准谓词 |
| (b) 规则参数 | 如 DB-03 的左边界 | 参数变异测试（第 3.7 节第 6 项）；历史门禁；批准清单 `kind: "parameter"` |
| (c) 引擎本来就不产出 | DB-04、DB-05、DB-06a–c、DB-08、DB-17a–e、DB-18a–c；DB-19 | 未获批时由 `pendingDifference` 补充规则维持遮蔽（DB-17a–e 由四条不扫描的归属规则承接主规则的 `overrun` 部分，R13），补充规则一律产硬区间，非 D8 放行不能扣除（R2）；用户否决的子项转为常规规则时以 `retainedBy` 保持硬强度；分支消融证明维持遮蔽的正是该分支；获批与删除同一提交（第 3.7 节第 9 项）；批准清单 `kind: "not-produced"`。DB-19 没有补充规则，靠“不实现”维持遮蔽：未获批时 PEM 检查区内、块覆盖区间之外被其他段吞掉的分隔记号不登记、不放回（残余类 IZ-1 保留）；获批时同一提交让 `rules/pem.ts` 经 `markSeparator` 登记这些记号，渲染在被遮段内原样放回，引擎不再产出这些位置。约束：放回只限换行类分隔记号（字面转义换行与 XML 字符引用），含引号的项界不登记；释放范围由 RU-10 专项样本列出并守护（第 9.4 节），放行位置必须落在该条目的 visible 区间内 |
| (d) 规则开关 | `enabled.disabled` | 必须引用决定；正例转入 `known-leaks.json` 显式断言“当前确实漏遮” |
| (e1) D8 放行 | `releases.ts` 中三个 D8 谓词：`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref` | 只扣声明给出的逐字字节，可扣硬区间（`rel.source-ref` 字段级可扣硬区间属【总控裁定】R17，批准清单默认写入 DF-04 条目；用户推翻时改为只扣软区间，【待确认 QD-25】；实施等 Gate-0）；`ProducerDeclarations` 的字段只在 `releases.ts` 中读取，`engine.ts` 只读 `codeSearchGutter` 并传进 `PemContext`（“文件 × 字段”白名单静态守护，第 3.7 节第 10 项）；未声明的同形字节仍遮（`mustStillMask`） |
| (e2) PEM 识别期 D8 配合 | `MatchContext` 不携带声明；PEM 经 `PemContext` 取得 `codeSearchGutter` 与按形态标出的标注候选行。`codeSearchGutter` 为真时，PEM 状态机只在根视图文首与裸 `\n` 之后把 `\d{1,7}: ` 当透明前缀（块覆盖不读它，覆盖到的行号栏字节由 (e1) 扣除）；标注候选行的正文判定照常，只在声明缺席时才有的停止行区间与块覆盖延伸写入候选行旁表（按第 3.4.4 节文法块覆盖部分恒为空），D8 后处理时末行与登记逐字相等则丢弃，否则并回硬段；除只由不走缓存的台账入口设置的 `codeSearchGutter` 外，分析结果与声明无关，缓存不含声明（【总控裁定】R11，【待确认 QD-30】） | 跳过的位置与 `rel.code-search-gutter` 释放的位置由同一个函数（`text/producerBytes.ts`）判定，逐字相同；只有 `rules/pem.ts` 读 `PemContext`（静态守护，第 3.7 节第 10 项）；性质 f(x, decl) ⊇ f(x, ∅) − 声明字节 − 候选行旁表位置，且 `analyze` 结果与声明无关（第 9.6 节）；RU07-P6 反例：未声明时同形行首与末行照常参与 PEM 判定 |

- **不是通道的事项：分列位置的确认**（R6）。多轮级联中的语法字符（DA-02）与 HEAD 失败即关产物（DA-04）不能用规则“恢复”。按 R1，级联位置默认在期望内，失败即关位置只在 QD-05 采纳时于推导时排除；新引擎不级联、不复现失败即关，所以这些位置在获批之前表现为门禁违例，切换停在 Gate-1，由用户逐样本确认（【待确认 QD-29】；批准清单 `kind: "segregated"`，获批后经 visible 区间释放）。它们不在运行时减少任何遮蔽，不属于 (a)–(e2)。
- 差异报告若在 DB-10（不重编码）、DA-03（四层以上嵌套的定界反斜杠）、DB-13（偶数反斜杠串）上出现违例，这三类同样无法写成补充规则，按“分列位置的确认”处理，停在 Gate-1 逐样本列出【待确认 QD-29】。推导豁免（INV-13）可能已覆盖它们，以 RU-10 差异报告为准。
- DA-05（结构换行规范化重出）不是相对期望的减少遮蔽，所以不占通道：它涉及的位置（JSON 载体中的转义换行）已由 INV-13 的口径与 manifest 的 `exemption`（“JSON 载体中的转义换行”）排除在期望之外，门禁对它既不报违例也看不出它是否获批。因此它的批准与否只在批准清单记决定、不带 visible 区间（条目类型由第 9.4 节指定）。获批时按第 4.4 节第 5 条规范化重出；被否决时渲染改为按原写法放回（与 H 相同，即 D3 字面的“阶段 4 放回”），只去掉 `\u000a`、`\u000d` 改写与层级规范化，遮蔽位置不变；该写法下的逐层合法性（INV-15）与幂等由 RU-04 的渲染性质测试复核。行内片段不在其范围（R28）。
- DB-01 与 DB-07（行号栏可见）属于 (a)：行号栏默认由关键字区间遮住，可见与否只由 `rel.line-gutter` 是否获批决定，不写补充规则。
- 边界测试守 (a)(e1)(e2) 的结构部分；(b)(c)(d) 与全部通道的“放行范围不超过批准”由历史门禁与批准清单守。

---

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
| 词法索引 | 每个视图 ≤5 次/字符；位置类元素 ≤ \|V\| 个 | 正向一趟（行、裸引号及其 1 字节标志、记号、标记核、END 行）；反向一趟（“下一个未配平 `}`”表、“同种引号记号的下一个更少反斜杠”表）；类型标注赋值的语句终点表另需正反各一趟（惰性构建，见下）；JSON 校验对整视图、逐行、行内片段三类子串各一次，总量 ≤ 3\|V\|（第 4.1 节）。元素计数见下 |
| 视图 | Σ\|V\| ≤ (D_eff+1)·n | 同层区域互不重叠、解码不变长；子区域迭代器对父视图再扫一遍 |
| 键字面量解码 | Σ 字面量长 ≤ 每视图 n | 每个字面量解码一次 |
| 规则求值 | 每个视图 Σ_r c_r·\|V\| | 每个匹配器都有登记过的摊还义务（下表），由步数计量按类核对 |
| 区间映射 | O(Σ\|V\| + D_eff·U) | 后序；视图内先归并再上映；每层两个游标，不随段单调的位置另用一个游标（见下） |
| 归并 | O(n) | 按起点表一趟（硬、软、PEM 正文三层各一次）；随后定界补并 O(定界对数 + 段数)，每个定界对至多并入一次（第 4.3 节第 3 项） |
| 非 D8 放行 | O(n) | 除 `rel.ze1` 外只看原文；谓词锚定在段、行或记号上；记号属性（是否含 `://`、是否形如 `<串>.<ext>:<数字>`）在一趟扫描中按记号预计算，放行扫描用单调的记号游标查表 |
| D8 后处理 | O(n + Σ\|proxyRanges\|) | 末行与登记集合逐字比较一次；行号栏位置一趟；字段级入口整体比较一次；候选行旁表一趟并回 |
| 渲染 | O(n + 输出长)，输出 ≤ 15n + 16 | 段与行片一趟；行片切点在段内按单调指针取结构记号表；PEM 块覆盖从每个 BEGIN 起只扫一次，各块互不重叠（第 3.4.4 节）；输出上界见第 6.3 节 |
| 校验 | O(n) | — |

**词法索引的元素计数**（口径与第 4.1 节“视图侧存储”相同）：

- 位置类有序数组（行起点、裸引号、“反斜杠串+引号”记号、标记核起点、`-----END` 行）的每个元素对应 V 中一个不同的字符：行起点记到它前面的物理行终止，裸引号记到它自己，记号记到它的末字符（引号；一个引号要么是裸引号，要么是某个记号的末字符），标记核记到 `[`，END 行记到 `-`。所以元素数 ≤ \|V\|。
- 截断说明起点另成一个数组，在本视图第一次求切点时才建（第 4.2 节）。最短的说明是 `…` 加物理行终止，所以元素 ≤ \|V\|/2。
- 配对、字面量区域、键字面量、JSON 角色不占位置元素，存在以“第 i 个裸引号”为下标的 1 字节标志里（第 4.1 节）。

**匹配器的摊还义务**：

| 义务 | 内容 | 用在 |
|---|---|---|
| A1 命中去重 | 同一标识符的多个命中只处理一次；向后找标识符起点不越过上一个已处理标识符的终点 | `kv.*` 键提取 |
| A2 值起点跳过（同一读法） | 同一读法内，候选的值起点落在本读法已产出的区间内就跳过；配子集引理。不得按键位置跳过，否则重现 V5-1。YAML 外层读法对内层悬空键的跳过另按 A5 的引理，不属于本条 | `kv.*` 各读法、容器、PEM、T3 |
| A3 单调指针查表 | “下一个闭引号”“下一个同组转义引号”“下一个反斜杠数更少的同种引号记号”（转义引号值的层级终止，第 3.5.3 节，见下）“下一个非空白”“下一个物理行终止”“下一个说明起点”“下一个同标签 END”“所在字面量终点”“语句终点”都在有序数组或预计算表上查，每次 O(1) 或沿单调指针摊还；同一规则的候选按位置递增处理 | 引号值、转义引号值、切点、PEM、字面量截断、类型标注赋值 |
| A4 有界窗口加共享记忆 | 窗口内扫描要么候选不重叠，要么用共享记忆（如 `BraceResolver`）保证每个位置只解析一次 | `hdr.*` |
| A5 模式栈与分支 1 嵌套跳过 | 按缩进的模式栈，每条后代行处理一次，每层压弹各一次；落在外层块内、且自身走分支 1 的内层悬空键候选跳过；走分支 2 的内层候选不跳过，各自取下一非空行 | YAML 外层读法、`kv.dangling` |

**子集引理**（A2 的正确性）：

- **值起点不切单元**：分隔符前面不得是奇数长反斜杠串（否则分隔符是被转义的字符，不是分隔符），所以值起点总在一个转义单元的边界上；值起点落在别的读法区间内部时也按单元起点计。下面各条都以此为前提。
- **裸值 E**：设候选 i 的值起点 s_i 产出 E_i = [s_i, e_i)，候选 j 的值起点 s_j ∈ [s_i, e_i)。对任一位置 p，从 s_j 起算的花括号深度 = 从 s_i 起算的深度 − 从 s_i 到 s_j 的深度，后者 ≥0。所以使 E_i 终止的未配平 `}` 对 s_j 也未配平。其余终止条件也与起点无关：空白、引号、逗号，以及“反斜杠串+引号”记号（“奇数个反斜杠加任一字符”作为一个转义单元整体前进，起点落在单元之内时按单元起点计）。于是 e_j ≤ e_i，E_j ⊆ E_i。
- **引号值与转义引号值**：值起点落在同种（同 k、同 q）引号值内部时，两者终于同一个闭记号；层级终止取“下一个反斜杠数少于 k 的 q 记号”，与起点在该值内部的哪一处无关，两者也相同；字面量边界截断对两者给出同一个终点（截断按锚点所在的最内层值字面量 R 求，起点同在 R 内即同一个 R）。
- **层级终止的查表**：按引号种类 q 分组，对全部 q 记号（裸 q 记作反斜杠数 0）做一趟反向单调栈，得到每个记号之后第一个反斜杠数更少的同种记号（“下一个更小值”），O(记号数)。转义引号值从开记号出发查一次表，O(1)。
- **容器**：每种读法内，括号嵌套保证内层容器 ⊆ 外层容器；四种读法各自维护 furthest 指针。
- **`'token:='.repeat(k)`、`'token='.repeat(k)+')'.repeat(m)`**：第一个候选的 E 覆盖到串尾，其后所有候选的值起点都落在它内部，全部跳过，O(n)。
- **`}` 终点**：用一次反向扫描预计算的“下一个未配平 `}`”表（前缀深度的下一个更小值），候选查表 O(1)。

**YAML 嵌套跳过引理**（A5，修正上一版“内层悬空子键一律跳过”）：

设外层候选 O 走分支 1，键所在行缩进为 c_O，其块 B_O 是其后直到第一条缩进 ≤ c_O 的非空行之前的全部行。设内层悬空键候选 I 的键行落在 B_O 内，缩进 c_I > c_O。

- **I 走分支 1**（I 的下一非空行比 c_I 更深）时跳过 I。理由：
  - I 的块 B_I 止于第一条缩进 ≤ c_I 的非空行；B_O 止于第一条缩进 ≤ c_O < c_I 的非空行，不早于前者，所以 B_I ⊆ B_O；
  - 外层模式栈到达 I 的键行时，按同一份“行 → 模式”判定压入 I 的模式（`子键:` 压映射模式，`子键: |`、`子键: >` 进块标量模式），此后对 B_I 中每一行施加的处理与 I 自己的分支 1 读法相同；
  - 所以 I 的遮蔽位置 ⊆ O 的遮蔽位置，跳过不丢遮蔽。
- **I 走分支 2**（I 的下一非空行不比 c_I 更深）时不跳过，按分支 2 遮该行的首个值。这一行可能落在 B_O 之外。实测 `password:\n  token:\nabcdefgh1234SYNTH`：v0、v1、HEAD 都遮第 3 行，而 B_O 只有第 2 行；上一版一律跳过，会在 v0、v1、H、Ht 上回退。行号栏变体 `10: password:\n11:   token:\n12: abcdefgh1234SYNTH` 同理。
- **外层对“`子键:` 悬空、下一行不更深”的行**：外层只把它当作空值的映射行，子键保留，不压栈；该行的值由内层候选的分支 2 负责。
- **线性**：每条行只有最后一个键可能悬空，所以每行至多一个悬空候选；分支 2 的目标是它的下一非空行，所以每条非空行至多是一个候选的分支 2 目标，按“下一非空行”指针 O(1) 取得。外层读法对 B_O 的每行处理一次，被跳过的分支 1 候选不再访问 B_I。总量 O(行数 + n)。
- 第 3.5.5 节与第 9.8 节的变异体按此措辞同步：“内层跳过扩到分支 2 候选”的变异体必须被 `password:\n  token:\nabcdefgh1234SYNTH` 杀死。

**语句终点表**（类型标注赋值 `kv.typed-declaration`，【总控裁定】R16）：

- **定义**：键位置 p 的语句终点 SE(p) = min（p 之后、与 p 同深度的第一个 `;` 或 `,`；p 之后第一个把深度降到 p 所在深度以下的闭括号；p 所在行的物理行尾，R18）。深度按下面的括号栈计。
- **括号栈**（每条物理行一次正向扫描）：
  - `(`、`[`、`{` 压栈；`<` 压栈，但 `<=` 中的 `<` 不算；
  - `>` 只在栈顶是 `<`（即有未闭合的 `<`）时弹出，作为闭括号；`=>`、`->`、`>=` 中的 `>` 不算；栈顶不是 `<` 时 `>` 是普通字符；
  - `)`、`]`、`}` 先弹掉栈顶连续的 `<`（它们是比较运算符，没有闭合），再弹出配对的开括号；本行内没有配对的开括号时（例如开括号在上一行），深度照样减一，它对左侧各键都是“降到键深度以下”的闭括号；栈顶是不配对的开括号时不弹出，这个闭括号不改变深度（只会让终点后移，多遮）。
  - 位置 q 的深度 = 处理 q 之前的压栈数 − 弹出数，可以为负。
- **为什么计入尖括号**：失败即关。计入时，比较运算符留下的未闭合 `<` 只会让 `;`、`,` 处在更深一层，终点退到物理行尾或外层闭括号，结果是多遮；不计入时，`let token: Record<string, string> = SYNTH;` 中深度 0 的逗号会提前结束语句，`SYNTH` 漏遮。
- **例**：
  - `let token: Record<string, string> = SYNTH;`、`const token: Array<Array<string>> = SYNTH;`、`let token: { a: string; b: number } = SYNTH;`：括号内的 `,`、`;` 更深，终点是行末的 `;`，`SYNTH` 被遮（规则正例）。`Record<…>`、`Array<…>` 两例中 v0–v2、H、Ht 遮的是类型（`Record<string`，或整个 `Array<Array<string>>`）；花括号类型例在 v0–v3、H、Ht 下都原样输出，不遮类型的任何部分；三例的 `SYNTH` 在 v0–v3、H、Ht 下都外露，v3 整行不遮（Hs 由来源层遮到行尾）。
  - `let token: T = a < b, c = SYNTH;`：未闭合的 `<` 使 `,`、`;` 都更深，终点退到物理行尾，`a < b, c = SYNTH;` 整段被遮（多遮，第 8.4 节 MM-08；历史各版中 v2、v3、H、Ht 只遮类型 `T`）。
  - `f = (x) => x > 0`、`a >= b`：`=>`、`>=` 不改变深度。
- **线性**：
  - 正向一趟：每个开括号（含 `<`）压栈一次、至多弹出一次，O(行长)；同时把每个字符分类为开括号、闭括号、`;`/`,` 或其他，并记下每次闭括号一共弹出了几层。
  - 反向一趟求 SE：维护“按深度的终点栈”，栈顶是当前深度上最近的终点。行末的初始层数等于正向结束时的深度减去全行最小深度，各层初值都是物理行尾。从右往左遇到闭括号（含作闭括号的 `>`，以及弹掉若干未闭合 `<` 的 `)`、`]`、`}`）时，按它在正向弹出的层数压入同样多层，初值都为该闭括号位置；遇到开括号（含 `<`）时弹出一层；遇到 `;`、`,` 时更新栈顶。SE(p) 取扫到 p 时的栈顶。反向的压、弹与正向的弹、压一一对应，所以总操作数等于正向的压栈数，O(行长)。
  - 只在本视图存在 `kv.typed-declaration` 候选时构建，按行惰性构建。
- 第 3.5.6 节的规则文法、第 8.4 节 MM-08 的范围与第 13 节的告知项按此口径。

**区间映射回原文**（与第 4.1 节“映射回原文”同一方案）：

- **后序**：每个视图先处理完全部子树，再跑本视图的规则（第 4.1 节“遍历顺序”）。
- **视图内先归并**：视图 V_d 跑完本视图规则后，先在 V_d 坐标里按起点表一趟归并出硬、软、PEM 正文三层的局部段。每段带 1 字节元数据（恰好覆盖它的区间中的最佳者，第 4.3 节第 2 项）；引号层级在产出时已算好、写在稀疏旁表里，区间不携带键引号坐标。段两两不交、按起点递增，所以段的起点、终点合在一起严格单调，一个游标同时映射两端。
  - 这不改变第 4.3 节的标记选择：若某个映射后的视图区间恰好覆盖根上的极大段 S，那么包含它的视图段映射后是 S 内的一个连续被遮区域，而 S 是极大段，所以该视图段与这个区间相同。反过来，没有被视图段恰好覆盖的根段，也不会被其中任何单个区间恰好覆盖。
- **每层两个游标**：对视图链上每一层 j，在 V_j 的转义单元映射表上持有入口游标 c_in[j] 与区间游标 c_sp[j]：
  - 子区域迭代器按坐标递增取出子区域，各后代视图在 V_j 中的区域起点按进入顺序（先序）单调不减，所以 c_in[j] 在 V_j 存活期间只前进。进入更深的视图 W 时，把此刻各祖先层的 c_in[j] 记进 W 的链帧（每帧至多 D 个 Int32）。
  - W 的局部段在它的后代之后才上映（后序）。上映时 c_sp[j] 从 W 记下的入口游标复制，再在 W 的段序列上单调前进。这一复制就是第 4.1 节所说的“回卷到该视图区域在祖先中的起点”，回卷距离不超过 W 在 V_j 中的区域长度。
- **不随段单调的位置**：定界对（`SpanInit.delims`，供根上的定界补并）与 PEM 分隔登记。它们在本视图内按位置两趟基数排序（每趟 2^11 个桶），用第三个游标单独映射一趟，O(条目数)，写进根上的稀疏旁表与结构记号表。结构换行记号由正向扫描产生，本身有序，随段游标映射；截断事件序列有序，用一个游标上交父视图。
- **代价**：c_in[j] 的移动 ≤ V_j 的转义单元数。c_sp[j] 为深度 k > j 的每个视图各走一遍它在 V_j 中的区域；同一深度的视图区域互不重叠，所以每个 k 至多走 V_j 的全部单元一次。对 j、k 求和，总移动 ≤ D_eff·U ≤ D_eff·n；第三个游标与排序为 O(条目数) ≤ O(Σ\|V\|)。锚点 RU04-E9：“步数 ≤ c·(Σ\|V\| + D_eff·U)”。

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
- 区间映射时按区间逐个二分，或在两游标方案之外另行回卷游标（必须用上文的方案）。

### 6.3 内存上界、输出上界与输入上限

按 UTF-16 码元计，JS 字符串取 2 字节/字符（纯 Latin-1 文本 V8 用单字节串，实际减半）。最坏情况指 8 层几乎满长的嵌套载体，同时当前视图满长、转义与命中密集。各项按“每原文字符的字节数”的上界相加，不要求它们能同时取到最大，所以合计是保守的上界。

**元数据与旁表**（【总控裁定】R14，与第 2.3 节 `SegmentMeta`、第 4.3 节第 1 项一致）：

- 收集器每个起点、每个局部段与极大段的元数据各 1 字节：标记序号 3 位、形态 2 位、引号种类 1 位、PEM 族标志 1 位、保留 1 位。区间强度不占位：硬、软、PEM 正文三层各用一套收集器。规则命中数在 `emit` 时计入报告，不进元数据，所以规则总数不受元数据容量限制。
- 稀疏旁表按起点建条目，只为需要的区间建：wrapped、wrapped-open 的引号反斜杠数（每条 2 个 Int32）；定界对（每条 3 个 Int32：起点、开定界起点、闭定界起点，记号长度由原文按“反斜杠串＋引号”现场求得）。一个 wrapped 区间至少要有键的闭定界、分隔符与 1 个值字符，一个定界对至少要有键、分隔符与两个引号，两者都占 ≥4 个字符且互不共用，所以每个收集器的旁表 ≤ 12 字节/4 字符 = 3 字节/字符。定界对在根上的定界补并之后释放（第 4.3 节第 3 项），渲染只留引号反斜杠数（≤ 8 字节/4 字符 = 2）。

**分析阶段**（同时存活；后序遍历下，祖先视图的索引与局部收集器要到子树结束后才建，第 4.1 节）：

| 项 | 每原文字符的字节数（最坏） | 说明 |
|---|---|---|
| 原文 | 2 | — |
| 视图链上的子视图文本 | ≤16 | 一条链 ≤ D = 8 层，每层 ≤ n 字符 |
| 视图链上的转义单元映射表 | ≤8 | 每个转义单元 2 个 Int32。沿一条链，第 d 层的单元数 ≤ \|V_{d−1}\| − \|V_d\|，伸缩求和后 ≤ n |
| 视图链上的结构标志 | ≤1 | 每个裸引号 1 字节；第 d 层的一个裸引号在原文中至少占 2^d 个字符（第 4.1 节） |
| 视图链上待上交的截断事件 | ≤4 | 每个 JSON 字面量 2 个事件，合计 ≤ n 个 Int32（第 4.1 节） |
| 链帧 | 常数 | 每帧至多 D 个入口游标 |
| 当前视图的词法索引 | ≤26.4 | 位置类元素 ≤ \|V\| 个 Int32（4）；截断说明起点 ≤ \|V\|/2 个（2）；裸引号标志（1）；“下一个未配平 `}`”表（4）；语句终点表（4，惰性，正向弹出层数暂存在同一张表的闭括号位置上）；层级终止表（每个“反斜杠串＋引号”记号一个 Int32，记号 ≥2 字符，2）；截断查询表（4）；字面量表（每个 JSON 字面量 13 字节，合法 JSON 中相邻两个字符串字面量之间至少隔一个字符，字面量 ≤ \|V\|/3，≤4.4）；JSON 校验栈（≤1，用后即释放）。处理完本视图即释放 |
| 当前视图的触发命中 | ≤8 | 每个命中打包成一个 Int32（22 位位置、10 位触发词序号），命中 ≤ L·\|V\|，L ≤ 2；随视图释放 |
| 当前视图的局部收集器 | ≤17 | 每个起点：硬、软各一个 `maxEnd`（Int32）加 1 字节元数据，PEM 正文层一个 `maxEnd`，共 14；稀疏旁表 ≤3。根视图直接写根收集器，不另占 |
| 根收集器 | 17 | 同上，按原文 |
| 根结构记号表 | 1 | 每原文字符 1 字节（第 4.1 节） |
| 标注候选行旁表 | ≤1 | 只在末行形如标注时存在（第 3.8.3 节）；条目只来自该行上的停止行与块覆盖延伸，每条 2 个 Int32，每条至少对应该行上一个 ≥10 字符的 `-----BEGIN` 或停止行 |
| **合计** | **≤102** | 2 + 16 + 8 + 1 + 4 + 26.4 + 8 + 17 + 17 + 1 + 1 = 101.4 |

**归并、放行与渲染阶段**（分析阶段的视图、索引、命中与局部收集器都已释放）：

- 根上归并时：原文 2、根收集器 17、结构记号表 1、硬软极大段 ≤9（每段 2 个 Int32 加 1 字节元数据，硬、软各 ≤ ⌈n/2⌉ 段）、PEM 正文段 ≤4，合计 ≤33；归并与定界补并完成后释放收集器与定界对。
- 非 D8 放行时：原文 2、极大段 9、PEM 正文段 4、旁表 2、结构记号表 1、记号属性表 2（每记号一个 Int32，记号 ≤ n/2）、`S − R` 软段 ≤4.5，合计 ≤24.5。
- D8 后处理与渲染时：原文 2、最终段 ≤4.5、PEM 正文段 4、旁表 2、段内结构记号 ≤5（根结构记号表已在 analyze 结束时压缩成 `AnalysisResult.side` 中的段内结构记号并释放，每条 5 字节：位置 Int32 加层级 1 字节；PEM 分隔记号可能是单字符，最坏按每字符一条计）、输出 ≤30（2 字节 ×（15n + 16），见下），合计 ≤47.5。

**峰值取各阶段的较大值**：≤ max(102, 33, 24.5, 47.5) = 102 字节/字符，不是各阶段相加。

**输出长度上界**（与第 4.4 节同一个数：输出 ≤ 15n + 16 个 UTF-16 码元）。把输出记到输入字符上：

- **片**：写标记的段，或 PEM 族段切出的行片（第 4.4 节第 3、4 条）。片的输出 = 标记 + 片内原样放回的结构记号 + wrapped 引号。全由标记核或结构记号组成的段原样输出、不写标记，所以写标记的片至少有一个不放回的字符，放回的结构记号 ≤ \|P\| − 1；规范化重出的转义换行不长于原记号。
- **领地**：片 P 的领地 T(P) 是 P 加上紧随其后的一个字符。这个字符可见，或是下一个行片之前切点的首字符（切点整体重出，不长于原记号）；零宽标记落在片的端点上时被片吸收（第 4.3 节第 8 项），所以片之后不会紧接另一个片。领地两两不交，除文末的片以外 \|T(P)\| ≥ 2。
- **标记长度**：片长 <39 时 ≤22 个字符。`[redacted-google-api-key]`（25）只来自 ≥39 字符的 `AIza` 区间，行片按逻辑行裁剪也裁不短它（密钥内没有换行）；`[redacted-nested-value]`（23）只来自第 9 层字面量内侧，含反斜杠，原文 ≥256 字符。片长 ≥39 时 ≤25。
- 于是一个领地（不计 wrapped 引号）的输出 ≤ \|T\| + 21，长片 ≤ \|T\| + 24；按领地字符平均，短片 ≤ (2 + 21)/2 = 11.5，长片 ≤ (40 + 24)/40 = 1.6。文末片没有后随字符，多出至多 10.5。
- **零宽标记**：只来自空引号值与未闭合空值，只写 `[redacted]`（第 3.7 节第 8 项）。把它记到其后的闭引号上：闭引号可见，前面紧挨可见的开引号，所以不是任何片的后随字符，不在任何领地内；每个闭引号只对应一个零宽标记。该字符记账 1 + 10 = 11。
- **wrapped 引号**：写两个引号，每个的长度等于键闭定界记号 C 在原文中的长度（第 4.3 节第 7 项：按层级写的 2^d − 1 个反斜杠加引号，正是该记号的原文写法；照抄的情形也相同）。每个键至多对应一个 wrapped 段，所以把这 2\|C\| 个字符记到 C 的各字符上，每字符 +2。C 是键定界，不是空值的闭引号。
- **合计**：每个输入字符的记账 ≤ 11.5 + 2 = 13.5，再加文末片的 10.5，输出 ≤ 13.5n + 11 ≤ 15n + 16。全设计只用 15n + 16 这一个数（第 4.4 节、INV-11、RU04-E6），推导值 13.5n + 11 是它的证明。
- **可达的构造**：PEM 正文行里被引号隔开的单字符片（第 6.4 节 E10：BEGIN 后一行 `'MII' + 'A'.repeat(13) + '"a'.repeat(k)`），每 2 个输入字符输出 `"[redacted-private-key]` 共 23 个字符，约 11.5n，达到短片领地的上限；块覆盖吞入的短行（E11：`'a\n'.repeat(k)`）每 2 个字符输出 `[redacted]\n` 共 11 个字符，约 5.5n；YAML 块标量逐行 ` x\n` 约 4n。

**典型输入**（少转义、无嵌套）：原文 1–2；索引约 6–10（位置类元素约 0.1\|V\|，`}` 表 4，截断查询表只在视图含 JSON 字面量时构建，记号属性 1–2）；命中不足 1；根收集器在区间数少于 n/16 时用稀疏存储（每区间 9 字节，按起点两趟基数排序后归并），约 1；结构记号表 1（只在有结构记号时分配）；渲染期输出 1–2。合计约 11–16 字节/字符。

**输入上限 `MAX_ENGINE_CHARS = 4 Mi` 字符**【待确认 QD-08】：

- 最坏峰值 102 × 4,194,304 ≈ 428 MB，需要满长 8 层嵌套的对抗输入才会出现；典型约 45–65 MB。若降到 3.5 Mi，最坏约 374 MB；3 Mi 约 321 MB。
- 其中 JS 堆上的字符串（原文、视图文本、输出）分析阶段 ≤ 18n、渲染阶段 ≤ 32n 字节，4 Mi 时分别约 75 MB、134 MB。其余是类型化数组，在 V8 堆外分配，分配失败抛出可捕获的 RangeError，走 `engine-error` 骨架。
- **超限即整篇按行骨架**（保留行数），记 warn。这与 FP-08 冲突，作为显式例外交用户确认（QD-08）。理由：
  - 按行块分片会让跨块的引号值、容器、PEM 在块边界上失去上下文，可能漏遮；
  - 上游的 router 输出上限、批量读取预算、ContextWindow 截断都在此之前起作用；只有台账对整份 code.read 的写时脱敏（TRN-06）可能接近上限。RU-11 在三仓语料上统计超过 4 Mi 字符的文件数，写进提交说明。
- 局部失败（深度超限）只多遮该区域，符合 FP-08。

**门禁**（`test/redaction-engine-memory-performance.test.ts`，隔离进程）：

- 用 `process.memoryUsage().arrayBuffers` 与 `heapUsed` 的差值，对第 6.4 节载体族、E10、E11 的 16 倍档断言 ≤102 字节/字符；对三份语料断言 ≤24 字节/字符（辅助门禁，按 3 次取最小）。锚点 RU04-E6。
- 输出长度用确定性计数断言：E10、E11 的 16 倍档输出 ≤ 15n + 16；同时把两者的输出与 n 之比写进测试报告（预期约 11.5 与 5.5），供 RU-07 核对可达构造，不作阈值。
- 第 3.7 节第 8 项的容量断言（L、触发词周期、零宽区间只写 `[redacted]`）任一失败时，先重算本节再改阈值。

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
| E11 | BEGIN 后接 `'a\n'.repeat(k)` 再接 END（块覆盖吞入大量短行） | 块覆盖单趟、行片单调指针、输出上界（约 5.5n） |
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

### 6.5 门禁口径（D13 重述）【待确认 QD-07】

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
- **值**：引擎在 D8 后处理之前的结果（第 2.3 节 `AnalysisResult`；定界补并与非 D8 放行已完成）：
  - 硬极大段与 `S − R` 软极大段（每段 2 个 Int32 加 1 字节元数据，按起点有序），以及 PEM 正文层的段（行片选标记用）；
  - 渲染所需的旁表：wrapped 的引号反斜杠数；段内的结构记号（位置与层级，段外的不存，渲染只在段内用到它们）；
  - 标注候选行旁表（只在末行形如标注时存在，第 3.8.3 节）；
  - 报告的计数（不含 D8 放行计数）。
  
  可选附带一份“最近一次渲染结果、它的 `annotationEcho` 及其 D8 状态”，D8 状态只有三种：无候选行、候选行已登记、候选行未登记（候选行已登记时，登记条目由末行文本唯一确定）。这是对同一函数的记忆，不改变键，也不影响结果。
- **每次调用**：
  - 命中时，算出本次的 D8 状态（末行与登记集合逐字比较一次）。若与附带结果的状态相同，直接返回；否则对缓存的段做 D8 后处理（第 3.8.1 节），再渲染，并更新附带结果。两步都是 O(n)，与计算 sha256 同阶。
  - 命中与未命中都按返回的 `annotationEcho` 做回显登记（PF-2，第 3.8.3 节）；登记只改声明 LRU，不改缓存。
  - 未命中时，完整运行引擎并存入。
  - observer 回调按缓存的计数加本次的 D8 放行计数重放，保证限流日志口径一致。
  - 生产期幂等抽样只在未命中时进行。
- **为什么不再用 `declarationEpoch`**：每次证据采集都会登记一条新标注（`observations.ts:44`、`:52`），而 processEvents 每次 LLM 调用都会把全部历史重新脱敏（`processEvents.ts:106` 经 `formatDeveloperVisibleMessage`，`:424`–`:431`）。按 epoch 失效时，几乎每轮都会清空整份历史的缓存，热路径的缓存在主要的生产形态下基本无效。已批准 D13 正是以“实例级缓存压低开销”作为阶段 4 的手段。
- **容量**：按权重计，权重单位为 4 字节，权重 = ⌈条目字节数 / 4⌉，条目字节数 = 9 × 硬软段数 + 8 × PEM 正文段数 + 8 × 引号旁表条目数 + 5 × 段内结构记号数 + 8 × 候选行旁表条目数 + 2 × 附带渲染结果长度 + 64（键与计数）。缺省上限 8 Mi 单位（`cacheChars`，第 2.5 节），即 32 MiB，约 34 MB。Map 插入序实现 LRU，命中时删后重插。低于 512 字符的文本不进缓存。文本本身不存。按第 6.3 节的段数与输出上界，单个条目最坏约 50 字节/原文字符（段表与旁表约 20，附带结果 30），通常不足 4 字节/原文字符（附带结果约 2，段表不足 1）。
- **计数**：命中、未命中、淘汰、附带结果命中各自计数，记 debug。
- **门禁**（`test/developer-redactor-cache.test.ts`，锚点 RU12-C1、RU12-C2、RU12-C9）：
  - C1：40 轮模拟，声明集合稳定时，引擎分析累计处理的字符数 ≤ 去重后字符总量的 1.1 倍。
  - C1′：同一模拟中每轮登记一条新标注（生产形态），分析累计字符同样 ≤ 去重总量的 1.1 倍；D8 后处理与渲染的累计步数 ≤ c × Σ每轮投影字符；每一轮的输出与关闭缓存、同一声明下的输出逐字相同。
  - C1″：某条标注被 LRU 淘汰后，含该标注的文本恢复为未声明的遮蔽，与无缓存逐字相同。
  - C2：等长 32,000 字符 800 条建表线性。
  - C9（锚点 RU12-C9）：登记标注的文本连跑两遍（第二遍的声明含第一遍的 `annotationEcho`），命中与不命中两种路径下第二遍输出都与第一遍相同。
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

## 7. 契约与兼容

### 7.1 保持不变

| # | 契约 | 怎么守 |
|---|---|---|
| K1 | `redactDeveloperText(text): string`；文件仍是 `src/agent/utils/Redaction.ts`；14 个调用点不改 | 门面只改内部 |
| K2 | 不进入公开面（签名快照：15 个出口、415 个绑定，HEAD `config/agent-public-api-signatures.json` 实测） | 新模块一律内部；`rules/gate.ts` 只由 `evidence/witnessGate.ts` 使用 |
| K3 | 纯函数、确定、全函数 | 第 4.6、4.8 节 |
| K4 | 幂等，任意来源；seed 重新追加依赖它 | INV-05 |
| K5 | 裸换行数守恒（`sliceEntry`、`evidence.get` 的行号） | INV-06 |
| K6 | 来源单调；source、config、no-file 与未知来源逐字相同（相同声明下） | INV-03 |
| K7 | 台账顺序：先脱敏，再截到 8000，再算哈希 | `EvidenceLedgerStore#transform` 不改 |
| K8 | `contentHash = sha256:` + UTF-8 字节十六进制（与 Core `hashBytes` 同式） | 不改 |
| K9 | 写时脱敏，读路径从不重写；禁止旧台账按新规则重写的迁移 | 不提供迁移 |
| K10 | 见证零变换；闸门只拒绝；闸门判定与现行逐例相同（R8） | `rules/gate.ts` 只用完整形态判定，不渲染；`gateParams` 缺省值抄录现行参数（INV-09） |
| K11 | 来源只能从可信的 tool、file、range 推出 | 门面内分类；`EvidenceRedactor` 类型不变 |
| K12 | 标记形态 `[redacted(-kebab)*]`；完整标记原子 | 词表不变 |
| K13 | 展示通道召回不低于宿主预期 | INV-01 |
| K14 | 默认 profile 的 `storeConfigHash` 标签 `'redact-developer-text-v1'` | 按 D6 不改（【待确认 QD-24(a)】） |
| K15 | `redactDeveloperTextInContext` 的 `{tool, file}` 上下文形状 | 不改 |
| K16 | 见证闸门策略 id `WITNESS_GATE_POLICY_ID = 'evidence-witness-gate-t1-subset-v1'`、拒绝格式 `ALEMBIC_AGENT_EVIDENCE_WITNESS_REJECTED:<reason>:<kind>[ rule=<id>] file=<json>` 与 `rule=` 的取值 | R8：并表后规则 id 逐字沿用现行闸门 id（`github-token`、`pem-private-key-block` 等），策略 id 不升级（第 7.3 节） |

### 7.2 一次性变化与知会

| # | 变化 | 影响与处理 |
|---|---|---|
| B1 | 台账内容哈希随规则变化 | 只影响没有原文摘要的 code.read 条目（seed 条目、跨进程续跑重新载入的条目、其他 runtime 写入的条目），一次性 `EVIDENCE_STALE`，重新采集即自愈。同一 runtime 内有 HMAC 摘要的条目不受影响（`EvidenceLedgerStore.ts:449-458`）。RU-10 在三仓语料上实测“新输出 ≠ HEAD 输出”的文件比例，RU-11 写进提交说明。标记选定与 PEM 行片渲染（【待确认 QD-09】）同样改变哈希，计入同一比例 |
| B1′ | seed 核查 | seed 重新 append 时传入的来源上下文是否与原条目一致。不一致只会多遮、不会泄漏，但影响哈希稳定，RU-11 核实 |
| B2 | 默认 `storeConfigHash` 标签 | 按 D6 不轮换，随宿主切换见证 profile 一次轮换（【待确认 QD-24(a)】）。已知债务：标签不反映规则；引擎指纹写进台账诊断日志供追溯 |
| B3 | 宿主切换见证之前，严格链可用的文件集合 | 多遮会让更多投影文件失配。RU-10 报告三仓投影文件中“输出 ≠ 原文”的文件数，与 HEAD 对比 |
| B4 | 见证闸门 | R8：并入规则表后判定、规则 id、策略 id、拒绝格式都不变，宿主零影响，派发文件第 32 行的组成说明不用改。闸门扩展（AWS、OpenAI、`AIza` 长度、`ghp_` 长度区间等）一律单列【待确认 QD-21】，默认不扩展；若获批，同一提交修改规则表与 `gate-params.json`、升级策略 id，并另行知会宿主 |
| B5 | U+FFFD 规则 | 无先后依赖，按派发行 32 处理 |
| B6 | 开发者事件、stderr、钩子诊断的可见文本 | 宿主与 Dashboard 不解析标记，代码不用改；需要重建 dist。可见文本变化见第 8.4、8.5 节（多遮、标记选定、PEM 按逻辑行片各写一个标记、结构换行规范化重出）；开发者事件中的结构化数据改为紧凑 JSON，超过 64 层写 `[depth-limited]` 占位（不是脱敏标记，不进词表）（RU-12） |
| B7 | 结构化元数据的误伤修正（`[evidence]` 标注、code.search `NN: `、已解析 sourceRefs 的数字后缀） | D8 范围内；`rel.source-ref` 只在 sourceRefs 类字段的字符串叶子上生效（字段级），可扣硬区间（【总控裁定】R17，【待确认 QD-25】；推翻时只扣软区间）。批准的其他放行另行知会 |
| B8 | processEvents 与 PCV 元数据键规则 | 行为不变，只增加 T2 两个词（`passwd`、`passphrase`），期望由 `metadata-keys.json` 数据表断言（第 3.5.8 节） |
| B9 | 报告形状 | `FloorReport`、`SourcePolicyResult` 删除，换成 `RedactionReport`。`ProductionEvidenceLedgerAuthority.ts:179-209` 的日志字段同一提交更新（删 `path`、`seedChars`，加 `rules`、`releases`、`events`、`failClosed`），并修“appended redaction”口径错误 |
| B10 | 内部类型与模块 | `EvidenceRedactionContext` 不变；`RedactionSourceContext` 改名为 `RedactionContext`；`test/EvidenceLedgerBoundary.test.ts:33-36` 写死的三个文件名同一提交改为新模块清单，保留“不得引用 Pcv”的检查 |
| B11 | `LoopContext` 新增可选回调 `declareEvidenceAnnotation`、`declareResolvedSourceRef`，并加入 `ToolLoopPort` 的 `Pick` 列表；PCV 经 `createPcvNodeEvidence` 的 ctx 取得回调；processEvents 对 sourceRefs 类字段叶子走字段级入口 | 内部契约，AgentRuntime 注入；缺席时零行为，只会多遮 |
| B12 | 宿主看到的 dist 早于 4e | 从干净 HEAD 重建 dist（派发行 107） |
| B13 | 超过 4 Mi 字符的台账内容整篇骨架 | RU-10 统计三仓中超限文件数，RU-11 知会 |
| B14 | 输出长度 | 行片渲染与 wrapped 引号使最坏输出 ≤ 15n + 16（第 6.3 节），可达构造约 11.5n（E10）；真实形态中最密的是块覆盖吞入的短代码行，约 5.5n（E11）。台账的 8000 截断在脱敏之后（K7），不受影响 |

### 7.3 读回 HMAC 与见证 profile

- 方案 C 的回读与 HMAC 原文摘要（`2729487`、`78c3e89`）按原文切片计算，不经过脱敏，不受影响。跨进程的假 fresh 边界（D4 已接受）不变。摘要表没有淘汰策略（RED-P2b 遗留），不在本次范围。
- 见证 profile 管线不变（`b4ace47`）。闸门改用规则表的 `gate` 子集与 `gateParams`（RU-13，并表本身为【待确认 QD-20】）。按 R8【总控裁定】，参数默认与现行 `witnessGate.ts` 完全相同：
  - RU-05 把现行 `RULE_TABLE`（`witnessGate.ts:384-582`）的判定参数一次性抄录为数据表 `test/fixtures/redaction-rules/gate-params.json`：各规则正文、`LEFT_BOUNDARY` 与 `RIGHT_BOUNDARY`、JWT 的确认函数、`26a3a2b` 对单行 PEM 累积“列分割 base64 形态”的要求、规则顺序与规则 id。这张表只是数据，不是旧代码 oracle；第 3.7 节第 7 项断言规则表的闸门子集与它相等。
  - 只用完整形态，不用截断形态；`sk-` 在闸门上与现行一致；AWS、OpenAI 不进子集。
  - 拒绝格式不变，`rule=` 的值沿用现行 id；`WITNESS_GATE_POLICY_ID` 不升级；`witness-gate-rules.test.ts` 与 `production-evidence-witness-profile.test.ts` 不改且通过。
  - 附带消除闸门自身 PEM 正则的回溯（PERF-O），是等价改写：判定逐例相同由上述两个测试、数据表与 RU13-G4 的三仓源码零命中保证；全量等价核对（catalog 与三仓源码上新旧判定逐例相同）用一次性 `tmp/` 脚本完成，结论记台账，仓内不留新旧对照测试（R1）。
- **闸门扩展**一律【待确认 QD-21】，默认不扩展：`fmt.openai-key`（带左边界）、`fmt.aws-access-key-id` 进闸门；`AIza` 由恰好 35 放宽；`ghp_`、`npm_` 由恰好 36 放宽到 36–255；fine-grained PAT 与 Anthropic 的形态放宽。每一项都会改变闸门的拒绝集合，获批时同一提交修改规则表与 `gate-params.json`、升级策略 id 并知会宿主；投影守卫因此新增的命中见第 9.10 节。

### 7.4 CON-11：默认 profile 是否继续注入 T3

【待确认 QD-24(b)】：继续注入。会写盘的 profile 不应为了提高严格链的可用性而降低脱敏；严格链的可用性靠宿主切换见证 profile（L7-P11）解决。

### 7.5 诊断接入（RED-P1b 并入）

- **台账**：`redactLedgerContent` 改用带报告的内部入口 `redactEvidenceContent`。`failClosed` 不为 null 记 warn（条目 id、tool、file、来源类别、原因、计数，按条目限流）；有 `window-extend`、`unterminated-*`、`depth-exceeded`、`literal-clamp`、`literal-overrun`、`delimiter-absorb`、`carrier-ambiguous` 事件记 debug。`boundary-absorb` 在现行规则表下应恒为 0，非零记 warn。不记正文。
- **processEvents**：`DeveloperRedactor` 的 observer 由 AgentRuntime 接到 logger，按运行限流：
  - `failClosed` 与幂等抽样不一致记 warn，warn 中带残余类判定（能否归因到 IZ-1 至 IZ-5，第 4.6 节）；
  - 缓存的命中、未命中、淘汰、附带结果命中各自计数，记 debug；缓存命中时 observer 按缓存的计数加本次 D8 放行计数重放，保证限流口径一致；
  - 其余事件记 debug 计数。
- **stderr、HookSystem**：AgentRuntime 自身的 4 处 stderr（HEAD `AgentRuntime.ts:1141`、`:2239`、`:2392`、`:2436`）改用实例 redactor；HookSystem（`:285`）接受可选注入，缺省用门面。骨架失败时输出里带 `[redacted-unaligned]`，诊断在带内可见。

### 7.6 旁路通道

| 通道 | 处理 |
|---|---|
| `tool_end` 的 error | 经实例 redactor（D11 的 Agent 侧，RU-12） |
| `tool_call` 的 args、`AgentResult.toolCalls` 的宿主出口 | 跨仓包，本次不改 |
| 模型通道 | 不纳入（D12） |

### 7.7 宿主知会行草稿（RU-11 发主知会，RU-12 补一行，RU-15 由总控写入派发文件并附提交 hash）

> 脱敏统一版本（提交待填）：
> - 开发者事件、stderr、钩子诊断的可见文本有变化：多遮项见设计第 8.4 节，可见文本变化（标记选定、PEM 按行各写一个标记、结构换行规范化）见第 8.5 节；少遮项只限用户逐条批准的差异；
> - 开发者事件中的结构化数据改为紧凑 JSON，`tool_end` 的 error 已脱敏，超过 64 层的参数写 `[depth-limited]`（RU-12）；
> - 台账在途条目一次性 stale，可自愈，比例见提交说明；超过 4 Mi 字符的内容整篇骨架，文件数见提交说明；
> - 宿主切换见证 profile 之前，严格链可用的文件集合会变化（数字见提交说明）；
> - 默认 `storeConfigHash` 按 D6 不变；见证闸门的判定、规则 id 与策略 id `evidence-witness-gate-t1-subset-v1` 都不变；
> - 需要从干净 HEAD 重建 dist。
>
> 宿主代码不需要改。

---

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
  - 补充规则有两种（【总控裁定】R13）。`kv.sep.retain`、`kv.dangling.retain`、`pem.block-cover` 自己扫描、自己产出；DB-17 的四条归属规则本身不扫描，主规则读法把越过 JSON 字面量终点的部分打上 `overrun` 标签，引擎按归属表把它作为归属规则名下的硬区间产出。`validateRuleTable` 校验每个待决子项恰有一条归属规则或补充分支。
  - 用户否决某个子项（永久维持遮蔽）时，对应分支转为普通规则，但必须保持硬区间：`RuleSpec.retainedBy` 记决定编号，第 3.7 节第 8 项断言。否则 `rel.ze1` 会放掉 DB-04 的 `=` 或 DB-05 的 `>`，否决反而变成放行。
- **分列位置的确认**（R6）：多轮级联中的语法字符（DA-02）与 HEAD 失败即关产物（DA-04）没法用规则“恢复”，它们不属于 INV-04 的任何通道，也不适用“默认维持”。这些位置留在期望里；新引擎不级联、不复现失败即关，所以在获批之前表现为门禁违例，切换停在 Gate-1，由用户逐样本确认【待确认 QD-29】。差异报告若在 DB-10、DA-03、DB-13 上出现违例，这三类同样写不成补充规则，按同一方式处理：DA-03、DB-10 按 QD-27 的批准建议在 Gate-1 逐样本确认，DB-13 默认否决（QD-29 第 (4) 类）。
- **分档**：
  - DF：已有用户决定，且在决定原文的字面范围内。超出原文的部分单独标【总控裁定】，例如 DF-04 的“可扣硬区间”；
  - DA：能从文法上证明被放行的不是秘密，建议批准；
  - DB：需要用户权衡；
  - DC：同形歧义，建议不批准，误伤靠路由解决。
- 精确清单在 RU-10 由差异报告生成。报告跑两遍：全表引擎一遍，去掉补充规则的变体一遍；后者只去掉归属规则与独立补充规则名下的区间，主规则不变，列出“若批准将释放的位置”（第 9.4 节，R13）。DB-01、DB-07、DB-19 这类没有补充规则、靠“不放行”或“不实现”维持遮蔽的待决项，由差异报告按本节形态与 RU-10 专项样本单独列出。差异报告中出现不在下表的类别时，默认不批准，或者修规则恢复遮蔽，或者另行提交用户。第 8.3 节的按版本归纳是基于下表的预期，以差异报告为准。

### 8.2 少遮清单

**DF：已有用户决定**

| ID | 机制 | 形态（合成） | 历史位 | 少遮的位置 | 必须仍遮 | 权威 |
|---|---|---|---|---|---|---|
| DF-01 | 放行 `rel.ze1` | `if (token === null)`、`if (token == "x")` 中的 `==`、`===`；`PASSWORD=="v"` 中的 `=` | v2、H、Ht、Hs | 只由 `=<>!\|&` 组成、≤3 字符、两侧未遮、不含任何硬区间位置的段 | `DB_PASSWORD==SYNTH`、`PASSWORD=="SYNTH"` 中的 `SYNTH`、`token=>SYNTH`、`password=\|SYNTH`、`JWT_SECRET=!SYNTH`、`password=<SYNTH>`；`password := "SYNTH"` 中的 `=`（DB-04 未获批时由硬补充分支产出，不释放） | D9 |
| DF-02 | 放行 `rel.evidence-annotation`（可扣硬区间）；PEM 对按形态标出的标注候选行照常做正文判定，只把声明缺席时才有的停止行与块覆盖延伸写入候选行旁表，D8 后处理在末行与登记逐字相等时丢弃这些位置（(e2)，【总控裁定】R11，QD-30）；第二遍依赖 PF-2 回显登记（`EngineResult.annotationEcho`） | `[evidence] E-1=lib/secret_key.rb:10-14; E-2=a.ts` 中的 `[evidence] `、`E-n=`、`:10-14`、`; ` | v3、H、Ht、Hs | 登记过的标注行（文本末行，前面是 `\n\n` 或位于文首）上声明的固定字节与数字 | 未登记的同形末行仍遮；路径字节按内容判定（含其中 ≥16 的 base64 段：标注紧跟截断 PEM 的正文时输出如 `[evidence] E-1=[redacted-private-key]:1-3`）；登记过的标注出现在文本中部时不放行 | D8 |
| DF-03 | 放行 `rel.code-search-gutter`（可扣硬区间）；声明 `codeSearchGutter` 时 PEM 只在根视图文首与裸 `\n` 之后把 `\d{1,7}: ` 当透明前缀（(e2)）；块覆盖不读声明，覆盖到的行号栏字节由 D8 后处理扣除 | code.search 台账内容的 `12: ` 行首，含 PEM 正文行上的 | v2、v3、H、Ht、Hs（例：`13: MII…` 中的 `13` 由 v3、H、Ht、Hs 遮） | 声明为 code.search 时，原文文首与每个裸 `\n` 之后的 `\d{1,7}: ` | 未声明时的同形行首；裸 `\r` 之后、JSON 转义换行之后（子视图）的同形行首；`12345678: SYNTH` | D8（`NN: `） |
| DF-04 | 放行 `rel.source-ref`，字段级；“可扣硬区间”是【总控裁定】【待确认 QD-25】 | PCV summary 中 sourceRefs 类字段的字符串叶子，整体等于已解析的引用，如 `lib/secret_key.rb:10-14` 中的 `10-14` | 路径含敏感词时为 v3、H、Ht、Hs；Hs 下任意路径 | 纯数字后缀与 `-` | 同一字面出现在自由文本中照常遮；未声明或未解析（`status !== 'active'`）的引用；叶子比声明多一个字符，如 `lib/a.rb:10-14x` | D8（sourceRefs 字段级、已对项目文件索引解析）；声明落点在 `normalizeSourceRefsForEvidence` 的成功分支（第 3.8.3 节）。默认下批准清单写入 DF-04 的 release 条目；推翻时条目保留、谓词只扣软区间；两种形式的实施都等 Gate-0（【总控裁定】R17） |

**DA：建议批准**（【待确认 QD-27】）

| ID | 机制 | 形态 | 历史位 | 少遮的位置 | 论证 | 必须仍遮 |
|---|---|---|---|---|---|---|
| DA-01 | `rel.auth-scheme` 的词表从默认 `{Basic, Bearer}` 扩到完整封闭表 | `Authorization: Token SYNTH`、`Proxy-Authorization: Digest username=…`、`Authorization: Negotiate SYNTH` 中的方案词 | `Token`、`Digest`、`NTLM`、`HOBA`、`Mutual`、`vapid`、`DPoP`：v2、v3、H、Ht、Hs。`Negotiate`、`PrivateToken`、`AWS4-HMAC-SHA256`、`SCRAM-SHA-1`、`SCRAM-SHA-256`：v0–v3、H、Ht、Hs。冒号与等号两种形态相同 | 方案词，以及方案词之后直到凭据起点的空白 | 方案名是协议常量。放行条件是 `authCredentialAt` 返回非空，这时凭据必被硬遮或本身是标记核（INV-14）；占位组 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>` 按 QD-19 选项 A 算凭据（【总控裁定】R12）。Ht 等号形态与 Hs 下的方案词由来源层硬区间遮住，放行扣不掉。默认词表 `{Basic, Bearer}` 只在 Hs 冒号形态与 Ht、Hs 等号形态被历史遮过，这些位置同样由来源层硬区间保持，不需要本条（第 3.8.2 节）。HEAD 另把 `Bot`、`OAuth`、`JWT`、`ApiKey`、`Key` 当方案词遮，它们不在封闭表内，不放行 | `Authorization: SYNTHtoken`；`Authorization: Bearer`（行尾）；`Authorization: Token`；方案词后面的凭据 |
| DA-03 | 引擎不产出 | 四层以上嵌套载体：v0、v1 把 ≥8 个反斜杠当值遮掉，JSON 失效，秘密外露 | v0、v1 | 定界反斜杠 | 新版本在解码视图里遮秘密，载体保持合法；推导豁免可能已覆盖，以差异报告为准。写不成补充规则，若出现违例按分列位置确认处理 | 解码视图中的秘密 |
| DA-05（原 DF-05，R6） | 结构换行规范化重出 | JSON 载体里被遮值内部的转义换行，例如 `{"stdout":"password='abc\ndef' rest"}` 中的 `\n`、嵌套载体中的 `\\n`、PEM 值中的 `\n`；`\u000a`、`\u000d` 也改写为层级 `\n`、`\r` | 单引号值形态：v0–v3。嵌套载体：v2、v3。PEM 值：v3。H、Ht、Hs 按原写法放回，不遮 | 转义换行序列，只暴露换行个数 | 换行个数不是秘密内容；规范化重出让载体逐层保持合法、渲染幂等（第 4.4 节）。D3 原文只说“阶段 4 放回”，“规范化重出（含 `\u000a` 改写）”是 RED-P4f 遗留第 2 条的【总控裁定】，超出了 D3 的字面范围，所以从 DF 移到 DA。行内 JSON 片段（`data: {…}`、`resp={…}`）只用于截断，不是结构载体，片段里被吞的转义换行不规范化重出，不在本条范围（【总控裁定】R28，第 8.5 节） | 被遮值内除换行之外的全部内容 |

**分列位置的确认**（R6；不属于 INV-04 通道，不适用“默认维持”；【待确认 QD-29】）

| ID | 内容 | 形态 | 历史位 | 获批前 | 获批后释放的范围 |
|---|---|---|---|---|---|
| DA-02 | 多轮级联中的语法字符 | RED-P4e2 记录的 4 行：`case` 被吞、`}`、`{` 被遮。第一轮核查实测，AlembicAgent 的 286 个 src 文件在 secret-bearing 下有 96 个级联字符：语法字符 14 个、空白 10 个、其他 72 个（例如 `" view.nameTokens.some((token) ="`、`prompt.includes(`、`\|\|`、`&&`） | H、Ht、Hs | 级联位置全部在期望里；新引擎不级联，遮不到即违例，切换停在 Gate-1，逐样本列出 | 只释放封闭语法集合 `{ } ( ) [ ] ; , :` 与保留字 `case` 中的位置（经批准清单的 visible 区间）。空白与其他字符的级联位置不在本条，逐样本另行确认；差异报告按语法字符、空白、其他三类分别计数 |
| DA-04 | HEAD 失败即关产物 | 单引号代码含字面 `\n` 时 HEAD 整篇写 `[redacted-unaligned]`（U5 FP-08、8c 记录）；HEAD 行级 unaligned、untrusted 遮蔽 | H、Ht、Hs | QD-05 采纳且属已知形态的，推导时已排除，不进期望；其余留在期望里，遮不到即违例，停在 Gate-1 | 逐样本释放。同一样本中 v0–v3 位的全部位置与 G 秘密区间仍然强制 |

上一版 DA-02 举的 8c 例子 `Cookie: sid=api_key=token=…`，第一轮核查推导模拟显示它的级联集合为空（后续关键字前缀已落在单趟并集内），本版删去这个例子。

**DB：用户权衡**（【待确认 QD-27】，逐子项）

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
| DB-07 | 放行 `rel.line-gutter`（悬空键的下一行） | `5: token:\n6: SYNTHETICv`：v2、v3、H、Ht 输出 `5: token:\n[redacted] SYNTHETICv`（遮行号栏、露值）；新版本遮值 | v2、v3、H、Ht、Hs | 下一行的行号栏（含行首水平空白与冒号后的一个空格） | 随 DB-01 一起决定，同属通道 (a)，不写补充规则。悬空读法分支 2 从行号栏起点（含行首水平空白）到值末尾产出**一个**软区间（【总控裁定】R20）：未批准时第一遍输出 `5: token:\n[redacted]`；获批时输出 `5: token:\n6: [redacted]`。两种情况第二遍都不变 | 值 |
| DB-08 | 引擎不产出（块覆盖的 DB-08 分支） | `// -----END RSA PRIVATE KEY-----` 中的 `// ` | v3、H、Ht、Hs | END 标记所在行、标记之前、不是正文行的部分 | 中性。未获批时由 `pem.block-cover` 的 DB-08 分支维持遮蔽 | END 行前缀里 ≥16 的段按正文行遮；正文行上的全部 base64 段，含行号、路径前缀里的段（声明的 code.search 行号栏除外） |
| DB-09 | 放行 `rel.file-line-ref` | `lib/secret_key.rb:10-14`、`lib/secret_key.rb:10: def x`（`grep -n`、未解析的 sourceRefs） | v3、H、Ht、Hs | 文件引用的数字后缀 | 需要用户明确推翻 D8 的“已对项目文件索引解析”前提，默认不批准；批准后也只扣软区间 | `secret_key: 1234-5678`、`secret_key=1234`、`SECRET_KEY.txt:abc`、`secret_key.rb:SYNTH`；`deploy/.env` 上下文中的 `lib/x.rb:83920174` |
| DB-10 | 不重编码 | `{"msg":"a\/b … password=S"}` 中的 `\` | v2、v3（Hs 整值遮） | 未被遮的转义序列写法字节 | 倾向批准：与 H、Ht 一致。写不成补充规则，若出现违例按分列位置确认处理 | 被遮值内的转义 |
| DB-11 | 撇号单读 | `"password": ["a", /* it's */ "b"],\n"normal": 1` 的尾部 | v3、H、Ht、Hs | 容器之后到文末 | 不建议：默认多读并集，与历史一致 | — |
| DB-13 | 偶数反斜杠串 | 引号前偶数长度的反斜杠串 | v0、v1（未逐上下文复测） | 反斜杠 | 不建议：反斜杠可能是值内容 | — |
| DB-14 | 终端 env 子串 | `AUTHOR=`、`MONKEY=`、`TOKEN_LIMIT=` 的值 | Ht（未逐上下文复测） | 值 | 不建议：终端多遮已被接受（M08） | — |
| DB-15 | T1 占位与散文 | `ghp_xxxx...`、`SameSite=Lax`、`ws://server:port...`、`sig=REPLACE…` | H（未逐上下文复测） | 值 | 不建议：零熵占位也可能就是值本身 | — |
| DB-16 | 名称优先 | `PasswordField.tsx`、`.env.example` 每个值都遮 | Hs | 值 | 不建议：分类表语义另议（M10） | — |
| DB-17a | JSON 字面量截断：kv 单引号值越过字面量终点 R（归属规则 `kv.retain-literal-overrun`） | `{"a":"password='abc","b":"x"}` 中的 `","b":"x"}` | v2、v3、H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | `{"a":"password='abc","token":"x"}` 中的 `x`（由 `token` 自己的候选遮）；非 JSON 文本中未闭合的引号仍遮到文末 |
| DB-17b | JSON 字面量截断：kv 值起点恰在 R 的闭引号上（归属规则 `kv.retain-literal-overrun`） | `{"a":"password=","b":"x"}` 中的 `,` | v2、v3、H、Ht、Hs | 从 R 闭引号起算的引号值读法 | 倾向批准。判据要求 R 在本视图以裸 `"` 定界、键不是转义引号键，所以 `{"stdout":"{\"password\": ","b":"x"}`（v0–H 都原样）不受影响 | 同上 |
| DB-17c | JSON 字面量截断：`hdr.url-userinfo` 越界（归属规则 `hdr.url-userinfo.retain-overrun`） | `["http://h:${X", "next", "items"]` 的行尾回退；花括号组在 R 之外才配平 | H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | R 内口令段 |
| DB-17d | JSON 字面量截断：`hdr.authorization` 的 `${…}` 越界（归属规则 `hdr.authorization.retain-overrun`） | `{"a":"Authorization: Bearer ${X","b":"x"}` | H、Ht、Hs | 越过 R 终点的部分 | 倾向批准 | R 内凭据 |
| DB-17e | JSON 字面量截断：来源层读法越界（归属规则 `src.retain-literal-overrun`） | `{"stdout":"export MONKEY='abc","exit":0}`（terminal，关键字层不认 `MONKEY`） | Ht、Hs（H 原样） | 越过 R 终点的部分 | 倾向批准 | R 内的值 |
| DB-18a | 缩小 `pem.block-cover`：18a 分支 | 正文类行、正文态中的载体行与空白行、BEGIN 行标记尾上块覆盖独有的位置：正文行间的缩进；`//`、diff `+`、`cat -n` 行号与制表符等行前缀；`==` 等载体标点。`#`、`*`、` * ` 前缀不在块覆盖字符类里，历史本来就不遮，不属本条 | v3、H、Ht、Hs | 块覆盖独有的位置 | 倾向批准（载体标点不含密钥材料）。未获批时正文行间的缩进照旧被吞，见第 8.5 节 | 正文行上的全部 base64 段，含行号与路径前缀里的段 |
| DB-18b | 缩小 `pem.block-cover`：18b 分支 | RFC 1421、PGP 头行：`Proc-Type`、`DEK-Info`、`Version`、`Comment` | v3、H、Ht、Hs | 头行上块覆盖独有的位置 | 不建议：`DEK-Info` 含 IV，`Comment` 可能含身份信息 | 头行上 ≥16 的段（按正文行） |
| DB-18c | 缩小 `pem.block-cover`：18c 分支 | 停止行，以及停止之后、没有被续扫判为正文的行（即 DC-08：注释里 BEGIN 之后被吞的代码） | v3、H（未逐上下文复测） | 块覆盖独有的位置 | 不建议（即 DC-08，PAIR-6） | 停止行上的 base64 段；截断在行中的私钥正文 |
| DB-19 | PEM 检查区内放回被吞的换行类分隔记号 | BEGIN 锚定块检查区内、块覆盖区间之外的非 JSON 字面转义换行与 XML 字符引用（如 `&#13;`），被关键字层或格式层的段吞掉时 | v2、v3、H（推演，以差异报告为准） | 分隔记号字节，只暴露换行个数 | 倾向批准：第二遍的逻辑行与第一遍一一对应，幂等残余类 IZ-1 的换行类部分随之消失。未批准时维持遮蔽，IZ-1 保留，只会让第二遍多遮 | 分隔记号两侧的秘密内容 |

**DB-17 的共同说明**（第 4.1 节）：

- R 是锚点所在的最内层 JSON 字符串字面量（值或键），在视图链上逐层找，包括行内 JSON 片段（`data: {…}`、`resp={…}`），只排除候选自身的引号键，所以键的值读法和悬空读法不受截断。
- 不是候选自身键的键字面量也算 R，例如 `{"password='x": 1}`（【总控裁定】R27）。这是对 R4 原文“键自身的定界字面量不算 R”的细化。由此产生的少遮按读法分别归入 DB-17a（kv 单引号值）、DB-17b（值起点落在 R 的闭引号上）、DB-17d（`hdr.authorization` 的 `${…}`）、DB-17e（来源层）；各子项判据中的 R 都包括非自身键的键字面量，批准任一子项即同时批准其键字面量形态。
- 未获批时由归属规则维持遮蔽（【总控裁定】R13）。四条归属规则承接五个子项：`kv.retain-literal-overrun`（a、b）、`hdr.url-userinfo.retain-overrun`（c）、`hdr.authorization.retain-overrun`（d）、`src.retain-literal-overrun`（e）。归属规则带 `pendingDifference`，本身不扫描；主规则读法给被截掉的部分打 `overrun` 标签，引擎按归属表把它作为归属规则名下的硬区间产出。第 9.4 节去掉补充规则的变体只去掉归属规则名下的区间，主规则不变。
- 归属分支只要判据成立就一律产出。所以在 HEAD 实际不越界的嵌套同形上，未获批时会比历史多遮；这些位置都在 JSON 合法性性质的排除名单里，子项获批后消失。
- 转义引号值的“层级终止”在 JSON 层级上（JSON 字符串层级，或通过线性校验的嵌入 JSON 子串）与截断给出同一终点；关键字层在非 JSON 文本上保留层级终止，14 例实测不比 v0–v3、H 少遮（第 3.5.3 节，【总控裁定】R19 允许的“有证据则保留”）；来源层不用它；残余外露记 BL-22。
- 子项获批后，幂等残余类 IZ-5（截断再入）的范围随之扩大：x 中通过校验的 JSON 子串在第一遍输出中失效时，被截断的读法在第二遍不再截断，越过原终点多遮。只让第二遍多遮，不会漏遮（第 4.6 节引理 T、QD-12）。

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
- 以下修补都已落地：第 3.4.3、3.5.1、3.5.2 节的修补（键与分隔符间跨行、头名任意前缀与 R4 归并、键字面量按局部候选解码、键后不配对的闭引号、Unicode 空白），`pem.block-cover`，以及来源层“到行尾”沿用 T3 只认 `\n` 的口径（第 3.6 节，QD-31 第 5 处；否则孤立 `\r` 上会相对 Ht、Hs 少遮）；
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
| MM-08 | 类型标注赋值 `name: T = v`；语句终点取最早者：与键同深度的 `;` 或 `,`、把深度降到键深度以下的闭括号、物理行尾。深度计入尖括号：`<` 加一，`>` 只在有未闭合 `<` 时减一，`=>`、`->`、`<=`、`>=` 不计（【总控裁定】R16，告知项【待确认 QD-33】） | `let token: T \| undefined = SYNTH`、`let token: { a: string; b: number } = SYNTH`、`let token: Record<string, string> = SYNTH`、`function f(token: string = SYNTH) {}`，四例 `SYNTH` 都遮（四版与 H 都外露） | 敏感名的初值；花括号类型的容器读法会遮类型字面量（DC-01 一类）。不配对的 `<` 让终点退到物理行尾，只多遮：`let token: T = a < b, c = SYNTH;` 从值遮到物理行尾，`token: a < b; x = v` 遮 `v` | 否（尖括号口径见 QD-33） |
| MM-09 | 转义引号载体 `\'`、`\"` 定界的键与值 | `{\'password\': \'SYNTH\'}`、`$'password=\'SYNTH\''` | 低 | 否（补漏） |
| MM-10 | 引号值与容器的撇号两读、容器的反引号两读；容器续串按裸值 E；反引号只在同一物理行内配对时才作定界 | kv39、L10a；`token: [a, b]tail`、`token={a}tail` 遮 `tail`；`` [`unclosed, "SYNTH"] `` 遮到 `]`，不再遮到文末 | 模板字面量里的 `]`、`}` 让容器读到更远处 | 否 |
| MM-11 | PEM 状态机（含非 JSON 字面转义换行构成的逻辑行） | 9 种写法与无头正文 | 停止行上的 base64 段；无 BEGIN 规则可能遮到非私钥的 64 列 base64 块 | 否；`MIG`、`MHc`、76 列需确认（QD-18） |
| MM-12 | 格式层修补 | L01、L03–L08、L17（JWE 需确认）；`authorization = Basic`、`Authorization: Basic\n  x`；引号未闭合的凭据遮到物理行尾（`Authorization: Bearer "abc SYNTH…`，四版与 H 外露） | 低 | JWE 需确认（QD-18） |
| MM-13 | 来源层修补 | SEC-15、L13–L16 | 只在 terminal、secret-bearing 来源 | 否 |
| MM-14 | 截断说明跨换行、文末截断 | 本仓 4 类截断格式；文末的 `ghp_SYNTH01` | 文档末尾的占位会被遮 | 文末截断需确认（QD-11） |
| MM-15 | 窗口触顶向多遮退化 | 引号续行超过 64 行；认证头配平组触顶；超过 5000 字符的引号值 | 低 | 否 |
| MM-16 | 孤立转义片段 | `...truncated {\"password\":\"SYNTH` | 低 | 否 |
| MM-17 | Authorization 只有方案词、没有凭据时遮方案词；`X-Authorization`；引号内的凭据按 L05b 遮；Cookie 后紧贴的头名；Set-Cookie 逗号折叠后的 cookie 值 | `Authorization: Bearer`（行尾）；`Authorization: Bearer "SYNTHETICtok123"`（历史各版到 H、Ht 都泄漏引号内凭据） | 低。`Bearer {{token}}`、`Bearer <YOUR_API_TOKEN>` 按默认的 QD-19 选项 A 算凭据，输出 `Authorization: Bearer [redacted-token]`（MM-23）；推翻时的写法见 QD-19 | 否 |
| MM-18 | 深度超限 | 第 9 层嵌套：区域内侧写 `[redacted-nested-value]`，定界保留（`literal-interior`） | 只在对抗输入上（全局视图预算已删除，自然嵌套不再触发） | 否 |
| MM-19 | 可选格式扩展：`hf_`、`pypi-`、`dop_v1_`、`SG.`、`AGE-SECRET-KEY-1` | — | 按 D10 的做法用语料评估 | 是（QD-18） |
| MM-20 | 运算符前导值：运算符串后紧接值时继续求值 | L12c `PASSWORD=="SYNTHETICq"` | 选项 A：无空格的压缩代码 `if(token=="x")`、`token==="x"`、`token=>"x"` 中的 `x` 被遮；带空格的 `if (token == "x")` 不受影响。选项 B：只对全大写常量键生效，压缩代码不受影响 | 是（QD-16，L12c 本身是已批准必遮项） |
| MM-21 | 输入超过 4 Mi 字符时整篇骨架 | 台账对超大文件的写时脱敏 | 超大文件的台账内容不可读 | 是（QD-08） |
| MM-22 | 无左边界的前缀 token 从词中命中时，区间向左扩到词首（PF-1） | `fmt.google-api-key`，以及 DB-03 未获批时的 `fmt.openai-key`：`task-scheduler-module` 由 `ta[redacted-api-key]` 变为 `[redacted-api-key]`；`ghp_<36 位>AIza…` 变为一个标记 | 被扩的词首前缀被遮 | 是（QD-13） |
| MM-23 | 认证头与 Cookie 的占位当作凭据硬遮（删除纯引用占位跳过；凭据文法吸收 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>`，正文按 QD-19 选项 A 书写，【总控裁定】R12） | `Authorization: Bearer {{token}}`、`<YOUR_API_TOKEN>`、`$GITHUB_TOKEN`、`${TOKEN}`、`${{ secrets.TOKEN }}`、`$(cat token.txt)`、`Basic $CREDS`、`Bearer ***`、`Cookie: sid=${SID}`、`Set-Cookie: sid={{sid}}`。v0–v3、H、Ht 都原样，Hs 整值遮 | 文档、Postman 集合、CI 配置里的占位被遮成 `[redacted-token]` | 是（QD-19） |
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
| 嵌入片段的转义换行 | 行内 JSON 片段（`data: {…}`、`resp={…}`）只用于截断，不是结构载体。片段里被遮段吞掉的转义换行按内容遮住，不像整行 JSON 那样按层级规范化重出。遮蔽位置不变，与整行 JSON 只是输出风格不同；这是有意的，不扩大 DA-05 的范围（【总控裁定】R28，第 4.1 节“结构换行”） |
| wrapped 引号层级 | 引号由引擎在产出时算好：键引号的逻辑层级为 d（d = d_V + log2(k+1)，第 4.3 节第 7 项）时写 (2^d − 1) 个反斜杠加引号；`'` 类与反斜杠数不合层级的记号照抄原文（第 4.3 节第 7 项） |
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
| BL-16 | （已删除，编号不复用）原为 `let token: Record<string, string> = SYNTH;` 中深度 0 的逗号提前结束语句。按【总控裁定】R16 尖括号计入深度后 `SYNTH` 被遮（MM-08）；QD-33 被推翻时恢复本条 | 第二轮修订；第三轮删除 |
| BL-17 | `Cookie: abcSYNTH`：没有 `=` 的裸 cookie 值（四版与 H 都漏） | 第二轮修订 |
| BL-18 | 容器内跨行的模板字面量 `` [`a\nb]`, "SYNTH"] ``：反引号读法限同一行后 `SYNTH` 外露（四版与 H 都漏） | 第二轮修订 |
| BL-19 | `password = \|\n  SYNTH`：块指示符只在 `:` 之后识别，`=` 后的 `\|` 由 DF-01 放行，块内容外露（四版与 H 都漏） | 第二轮修订 |
| BL-20 | `Authorization: Token\n  value: SYNTH`：非 Basic、Bearer 方案词的下一行是 YAML 子键形态时不取作凭据（四版与 H 都漏） | 第二轮修订 |
| BL-21 | QD-16 选项 B 下，混合大小写键运算符后紧接引号的值，如 `dbPassword=="SYNTH"`（四版与 H 也外露） | 第二轮修订 |
| BL-22 | 转义引号值被同种、反斜杠更少的引号记号打断：层级终止停在那里，余下部分在 unknown 下外露，如 `echo {\"password\":\"abc"SYNTHdef\"} tail`、`{\'password\': \'abc'SYNTHq\'}`。v2、v3、H 同样外露（`\'` 形态四版与 H、Ht 都整段外露）；secret-bearing 下由来源层常开规则遮住；terminal 下与 Ht 相同，同样外露（14 例中 Ht 只遮住 `password=\"abc"SYNTHz\" rest` 一例，这类来源层认得的写法会被遮到文末），新来源层按 T3 读法维持。不构成回退 | 第三轮对齐（R19 实测 14 例） |

---

## 9. 测试策略

本节按【总控裁定】R1（仓内期望去掉版本维度）、R2、R3、R4、R7、R8、R9、R10 重写，第三轮按 R11、R13、R15–R22、R25–R28 对齐（均为【总控裁定】，用户可推翻）。包号沿用迁移计划 RU-01 至 RU-15，锚点带包号前缀（如 `RU02-H2`），用户门写作 Gate-0、Gate-1。

**口径（R1，【总控裁定】，用户可推翻）**：仓内只存“当前单一期望”，按上下文分列，不带版本号。版本归属、逐版本输出、旧提交号、blob id、校准倍数、级联与失败即关的分类，都只存在台账推导记录里。这仍属于 QD-01 的总控解读：从历史推导出的样本入仓，需用户确认。

### 9.1 回归期望：数据格式

目录 `test/fixtures/redaction-history/`，只允许 `.json` 与 `.jsonl`，由守护测试强制。目录分三类文件：

| 文件 | 写入时机 | 可变性 | 守护 |
|---|---|---|---|
| `base-*.jsonl` 基线分片 | RU-01 一次写入 | 不可变；各分片的 sha256 写成 `test/redaction-history-data.test.ts` 源码里的常量 `BASE_SHARD_SHA256`，改动必然出现在测试代码 diff 中 | vitest 比对常量；提交把关脚本断言字节不变 |
| `append-*.jsonl` 追加分片 | 新增样本（RU 包补探针）与发布合并（第 9.4 节） | 只能在文末追加行；文件名不带版本号或日期 | vitest 比对 manifest 摘要；提交把关脚本断言旧内容是新内容的字节前缀 |
| `approved-differences.json` 在仓最小批准清单 | RU-02 建空清单；RU-04 写入 DF 条目骨架；RU-11 物化 Gate-1 结果 | 只按带决定编号的条目增删 | 第 9.3、9.4 节 |

**有效期望**：样本 s 在上下文 c、生产者声明 d 下，

> E(s, c, d) = mask ∪ A_unknown ∪ inc(c) − visible(s, c, d)

- `mask`：基线分片中的全上下文期望（unknown 下推导，所有上下文都适用，与 INV-03 一致）；
- `A_unknown`：追加分片中 `ctx = unknown` 的位置，同样适用于所有上下文；
- `inc(unknown) = ∅`；`inc(terminal) = maskTerminal ∪ A_terminal`；`inc(secret-bearing) = maskSecret ∪ A_secret`；
- `visible(s, c, d)`：批准清单中、适用上下文含 c 且声明条件 ⊆ d 的样本级可见区间（第 9.4 节）。没有声明条件的条目在任何 d 下适用；带声明条件的条目只在门禁以该声明运行时适用，未声明的运行里这些位置仍是义务。

`manifest.json`（schema 名与版本无关）：

```json
{
  "schema": "alembic.redaction-expectations/1",
  "positionUnit": "utf16",
  "gatePhase": "facade",
  "contexts": {
    "unknown": null,
    "terminal": {"tool": "terminal.exec"},
    "secret-bearing": {"tool": "code.read", "file": "deploy/.env"}
  },
  "exemption": "裸 CR/LF；JSON 载体中的转义换行；输入中已有的标记文字；值边界定界引号记号",
  "ledger": {
    "derivationRecord": "wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/derivation/",
    "derivationOutputSha256": "…",
    "projectionScriptSha256": "…",
    "exclusionRuns": [],
    "mergeRuns": []
  },
  "base": [
    {"file": "base-literal-catalog.jsonl", "kind": "literal", "count": 0, "sha256": "…"},
    {"file": "base-literal-required.jsonl", "kind": "literal", "count": 0, "sha256": "…"},
    {"file": "base-gen-grid.jsonl", "kind": "generated", "generator": "grammarGridFor", "args": [], "count": 48000,
     "inputsDigest": "…", "contexts": ["unknown", "terminal", "secret-bearing"], "sha256": "…"}
  ],
  "append": [
    {"file": "append-literal.jsonl", "lines": 0, "sha256": "…"},
    {"file": "append-generated.jsonl", "lines": 0, "sha256": "…"}
  ],
  "approvals": {"file": "approved-differences.json", "sha256": "…"},
  "requiredMask": {"ids": ["…"], "selectors": [], "contexts": {}},
  "syntheticExceptions": [],
  "generators": {
    "modules": ["test/fixtures/redaction-catalog/fuzzCorpus.ts", "test/fixtures/redaction-catalog/credentialGrammar.ts"],
    "inputsDigestAlgorithm": "sha256(全部输入以 \\u0000 连接)",
    "frozenRef": "台账推导记录 generators.json 的 sha256"
  }
}
```

- 不再有 `versions`、`bits`、`calibration`、`headSegregation`、`derivedAtCommit`、`frozenAt` 等字段，也不再有 `head-failclosed.jsonl` 分片。`ledger` 里只有台账相对路径（以工作区根为起点）与摘要：推导输出、投影脚本、每次剔除运行（第 9.4 节第 4 步）、每次发布合并（第 9.4 节“发布棘轮”）各自的 sha256。vitest 只校验仓内数据与这些摘要自洽，读不到台账。
- `gatePhase`：`facade`（RU-01 至 RU-10，被测对象是当前门面）或 `engine`（RU-11 起）。精度层、JSON 合法性、批准清单的“每条至少命中一个样本”与 visible 可见检查，在 `engine` 阶段才阻塞（第 9.3 节）。

**字面样本行**（基线分片与追加分片的 `op: "sample"` 行同形）：

```json
{"id":"catalog/L01a/raw","set":"catalog","class":"mask","input":"…","mask":[[s,e]],"maskTerminal":[[s,e]],"maskSecret":[[s,e]],"secrets":["…"]}
```

- `maskTerminal`、`maskSecret` 只在非空时写；它们是该上下文超出 unknown 的增量，等于 B_c ∖ mask，由三类位置组成：T3 来源位置、c 下的级联位置、c 下未排除的 `fc` 位置（QD-05 未采纳，或形态不在已知清单里）（第 9.2 节第 3 步、自检 (h)）。
- `secrets`：推导脚本按合成值约定提取的秘密串（含 `SYNTH` 的最长凭据字符串；PEM 为各正文行），供必遮项与黑盒校验使用。

**生成器样本行**只存 `[index, mask, maskTerminal?, maskSecret?]`，且只写至少一个字段非空的样本；输入由冻结的生成器重算，`inputsDigest` 不符时整片报错。上下文增量只对网格推导。

**追加行**只有两种：`{"op":"sample", …}`（新增样本，格式同上）；`{"op":"mask","id":"…","ctx":"unknown|terminal|secret-bearing","spans":[[s,e]]}`（为已有样本追加某一上下文的期望位置，发布合并只产这一种）。追加行不得删除或改写既有位置。

**新增样本的期望口径**（【总控裁定】，用户可推翻）：`gatePhase = facade` 期间（切换之前）新增的 `op: "sample"` 行，其 `mask`、`maskTerminal`、`maskSecret` 必须由台账工具按第 9.2 节第 2、3 步的投影规则从历史与当时的 HEAD 推导，推导运行与投影脚本摘要记入 manifest `ledger`（与基线分片同一口径）；不得按新引擎输出或设计期望手写。只有新引擎才遮的期望不进追加分片，改写进规则 fixture 的正例或 `requiredMask`（精度层，`engine` 阶段阻塞）。这样窗口内对旧门面阻塞运行的门禁（第 9.11 节 R22 的前提）在新增样本上仍零违例，第 12.2 节“旧门面零违例”的论证依赖这一条。

**样本来源**：

- catalog 的 151 + 24 条（原文与载体两种形态）；
- 差分凭据 141 条、差分源码 66 条（给样本稳定 id）；
- T1、T3 正反例；两组 `ATTACK_INPUTS` 与 `sourceShapedInputs`；测试中采集到的 3,632 条字面量。采集范围必须覆盖 RU-03 要删除的全部测试文件（第 9.11 节），推导记录逐文件写出采集条数；
- U1 附录 B 的 167 条；第三至八轮审计确认主张与复查用的攻击输入（导入前先做 SYNTHETIC 规范化，见下）；
- 必遮项专用样本（`base-literal-required.jsonl`，第 9.3 节表中 `PR-D*`、`Y-*` 的输入）；
- 生成器：网格 48,000、唯一字符 10,800、对抗 45,230、三明治 3,300、混合换行 3,000、链式 216、G 共 54,500；
- 评审与修订探针：`\'` 转义单引号载体；`?password=abSYNTH&cdSYNTH`；`.env` 上下文下的 `lib/x.rb:83920174`；`[3 lines omitted; password=SYNTH]`；`Token:\nabcdefgh1234`；`>X-Session-Id:` 无空格；`const password\n  = "SYNTHETICmultiline";`；`password\n= SYNTHETICvalue123`；`HTTP_AUTHORIZATION=Basic SYNTHETIC…`；`authorization = Basic SYNTHETIC…`；`Authorization: Basic\n  SYNTHETIC…`；`{"password": "SYNTHETICesc"}`；`{"stdout":"cfg = {\"password\": [1, 2"}`；`{"stdout":"{\"pass\": 1}\npassword: \"unterminated"}`；`{"stdout":"{\"password\": 12345678}"}`；YAML 缩进 PEM 与加密 PEM（`Proc-Type`、`DEK-Info`）；`password:\n  - x`；
- 第一轮核查探针（R3、R4、R5 对应的形态）：
  - 头名后缀：`X-Upstream-Authorization: Basic SYNTHETIC…`、`HTTP_PROXY_AUTHORIZATION=Bearer SYNTHETIC…`、`"proxy.authorization": "Basic SYNTHETIC…"`；
  - 第一轮核查 V1 的全部形态（v2、v3、H 都遮）：头名任意前缀六例 `UPSTREAM_AUTHORIZATION=Basic SYNTHETIC…`、`proxy_authorization = Basic SYNTHETIC…`、`proxyAuthorization: Basic SYNTHETIC…`、`HTTP_PROXY_AUTHORIZATION=Basic SYNTHETIC…`、`upstream.authorization = Basic SYNTHETIC…`、`x_authorization=BASIC SYNTHETIC…`；键字面量局部候选三例 `say "hi\n{"password": "SYNTHETICesc"}`、`..."}, {"password": "SYNTHETICtrunc2"}]`、`echo "start\n{"password": "SYNTHETICesc2"}`；不配对闭引号四例 `xpassword": "SYNTHETICxq12345"`、`password' = 'SYNTHETICsq12345'`、`say "hi\n{"my/token": "SYNTHETICslash1"}`、引号错位的 `"user password": "SYNTHETICmis1"`；Unicode 空白五例 `password = SYNTHETIC…`、`token﻿: SYNTHETIC…`、`password= SYNTHETIC…`、`token: SYNTHETIC…`、`Authorization: Basic SYNTHETIC…`；跨行头名两例 `authorization\n= Basic SYNTHETIC…`、`Authorization:\nBasic SYNTHETIC…`；
  - 第一轮核查 V3 的两类：定界吞并 `password="abcSYNTHETIC token='x" rest' tail` 及其转义引号同形（IR-19、IR-20）；E 转义单元 `export PASSWORD=abcSYNTHETIC\ defSYNTHETIC`、`password=abcSYNTHETIC\,defSYNTHETIC`（IR-22）；
  - 跨行：`Authorization: Basic\nCookie: sid=SYNTHETICcookie1`；`## Authorization:\n\nRequests must include a header.`（多遮披露样本）；
  - YAML：`password: |-\n  SYNTHETICblock1`、`password: >+\n  SYNTHETICblock2`、`password: |2\n  SYNTHETICblock3`；`password:\n  token:\nabcdefgh1234SYNTH` 及行号栏变体 `10: password:\n11:   token:\n12: abcdefgh1234SYNTH`；`password:\n  token:\n  hunter2SYNTHkey: x`；
  - 类型标注赋值：`let token: { a: string; b: number } = SYNTH;`、`let token: Record<string, string> = SYNTH;`（R16：尖括号计入深度，两例都必须遮住）；比较运算符同形 `let token: boolean = a < b, c = SYNTHtail;`（不配对 `<` 让终点退到物理行尾，只会多遮）；
  - 嵌套 JSON 载体三例（第 9.6 节 JSON 合法性，原文见第一轮核查记录，即第 4.1 节推演表中 `JSON.stringify({o: JSON.stringify({a: …})})` 的三种 `a`）；
  - JSON 语料补充（第 4.1 节推演表）：`{"stdout":"{\"password\": 12345678}"}` 及其第 2 层同形（wrapped 引号分别写 1、3 个反斜杠）；行内片段 `data: {"stdout":"cfg = {\"password\": [1, 2"}`、`resp={"a":"password='abc","b":"x"}`；NDJSON `{"a":"password='abc","b":"x"}\n{"c":1}`；terminal 下的 `["export MONKEY='abc", "SYNTHETICnext"]`；JSON 键的悬空成员值 `{\n  "password":\n    "SYNTHETICpw"\n}`、`{\n  "password":\n    12345678\n}` 及其 `JSON.stringify` 嵌套（R26）；非候选自身的键字面量 `{"password='x": 1}`（R27，归入 DB-17a）；
  - 幂等形态：R3 (a)–(e) 各至少一例，及第 4.6 节回归用例 IR-01 至 IR-30 的全部输入（第 9.6 节）；
  - 转义引号值的层级终止（R19）：非 JSON 文本中的 `echo password=\"SYNTHabc def\" tail`、`log(password=\'SYNTHabc\') rest`，断言新引擎不比 v0–v3、H 少遮（关键字层在这类文本上保留层级终止，依据第 3.5.3 节 R19 的 14 例实测；来源层按 T3 读法；第 8.7 节 BL-22 形态如实记录）；该实测的 14 个探针（台账 `redaction-unified-2026-10-23/verification/rev3-work/O3/lt.json`，RU-01 复制进台账 `derivation/`）全部列入这组追加探针；
  - DB-04、DB-05 被 `rel.ze1` 抵消的样本：`'password' => 'SYNTHs'`、`password := "SYNTHs"`；
- backlog 写法的现状记录。

**SYNTHETIC 规范化**（HIS-09）：导入审计攻击输入时，凡是被判定器命中、但不含 `SYNTH` 的 token（例如 8c 证据中的 `ghp_` 随机串），按同前缀、同长度、同字符类改写为含 `SYNTHETIC` 的合成值，再推导。字符类放不下 `SYNTH` 的格式登记到 `syntheticExceptions`。推导期自检 (g)（第 9.2 节）保证改写不改变审计结论。

**合成值守护的判定口径与范围**：

- **范围**：只管夹具数据，即 `test/fixtures/` 下 `redaction-history/`、`redaction-rules/`、`redaction-pem/` 中的 `.json`、`.jsonl` 与 `redaction-catalog/catalog.json`。测试源码由投影守卫管（第 9.10 节），不重复。
- **判定器 A**：与投影守卫同一函数、同一参数（R8：默认与现行 `src/agent/evidence/witnessGate.ts` 的 `WITNESS_GATE_RULES` 逐条相同，含 `confirm`）。每个命中必须含 `SYNTH`；JWT 命中按三段 base64url 解码后任一段或签名段含 `SYNTH` 也算合成。
- **判定器 B**（只用于本守护，不进闸门，不进遮蔽规则）：AWS 访问键 `(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z2-7]{16}(?![A-Za-z0-9])`；带左边界的 OpenAI 形态 `(?<![A-Za-z0-9_-])sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])` 且正文含数字。它们补上闸门子集没有、但审计输入里出现过的前缀；遮蔽参数里无左边界的 `sk-` 不用作判据。
- **豁免**：`syntheticExceptions` 每项写 `{sample, reason, source}`，`reason` 只有两种：`charset`（字符类放不下 `SYNTH`，写明格式）；`misfire-probe`（`class = keep` 的误伤探针被判定器命中，只能用于 keep 样本）。2026-10-26 用现行闸门扫描 catalog 的实测：`M01f`、`M01g`（PEM 头行加散文，keep）被判定器 A 确认命中，登记为 `misfire-probe`；`V3-5`、`V3-6` 只被无左边界的 `sk-` 命中，在上述口径下不命中，不需登记。

**规模**（U6 实测，不含上下文增量）：169,573 个样本；字面片约 0.70 MB（gzip 0.09 MB），生成器片约 5.49 MB（gzip 1.45 MB）。上下文增量只写非空字段，体积在推导时实测并写入台账。

### 9.2 推导（RU-01，一次性，在仓库外）

1. 在 `tmp/redaction-derive/` 下 `git archive <推导提交>` 解包（tmp 已被 git 忽略），软链 `node_modules` 与 `AlembicCore`；用 `git show <rev>:src/agent/utils/Redaction.ts` 取 4 个历史 blob 并核对 blob id（RU01-H1，只在台账自检，不进 vitest）。
2. **台账归属全量**（只写台账）：对每个样本、每个上下文 c ∈ {unknown, terminal, secret-bearing}：
   - V(s) = ⋃ 各历史版本精确遮蔽位置（夹具 `trackedReplay.exactHidden`）减去逐版本豁免；
   - H_c(s) = HEAD 在 c 下的遮蔽位置（`applyRedactionFloorWithProvenance`、`redactDeveloperTextInContextWithProvenance` 的来源表）减去豁免；
   - **先算单趟并集**（R1 与第一轮核查的分列顺序）：U_c(s) = V(s) ∪ HEAD `detectT1Spans` 在原文上的区间 ∪（c ≠ unknown 时）T3 扫描器在原文上的区间；
   - FC_c(s) = H_c 中来源为整篇骨架（`failClosed` 非空，或每个非空行都是 `[redacted-unaligned]`）或行级 unaligned、untrusted 遮蔽的位置；
   - 分类：H_c ∩ U_c 一律记“单趟”；H_c ∖ U_c 中属于 FC_c 的记 `fc`，其余记 `cascade`。整篇骨架样本的 H ∩ U 同样进单趟，骨架与行级失败即关统一落在 `fc` 一类，不再有单独的骨架分片；
   - 另存：逐版本输出（gzip JSONL）、版本归属位、每个 `fc`、`cascade` 位置的形态族与字符类（语法字符、空白、其他）。
3. **仓内投影**（投影脚本存台账，摘要写 manifest `projectionScriptSha256`）：
   - 排除集 K_c(s)：`fc` 中属于已知形态（U5 FP-08、8c 记录、QD-08 的整篇骨架）的位置，**仅当 Gate-0 采纳 QD-05** 时排除；QD-05 未采纳，或 `fc` 形态不在已知清单里，一律不排除。
   - 级联位置默认并入期望（R1-c）：`cascade` 不排除。DA-02 经 QD-29 获批后，由 Gate-1 的批准清单以 visible 区间释放其中的语法字符位置（第 9.4 节），不在推导时剔除。
   - B_c(s) = V(s) ∪ (H_c(s) ∖ K_c(s))；`mask` = B_unknown；`maskTerminal` = B_terminal ∖ mask；`maskSecret` = B_secret-bearing ∖ mask。
   - 自检 (h)：`maskTerminal`、`maskSecret` 的每个位置必属三类之一：带 T3 来源、c 下的级联、c 下未排除的 `fc`（QD-05 未采纳或形态未知时）；三类分别计数，连同“unknown 遮、c 不遮”的位置数（catalog 上实测为 0）写进推导记录。
4. **推导期自检**，任一项失败即停：
   - (a) 冻结副本与 blob 原版在全部样本上输出逐字节相同；
   - (b) 运行时分段重放与夹具逐字符重放给出相同位置；
   - (c) 当前门面在三个上下文下对 E(s, c, ∅) 零违例（即 RU02-H2 的仓外预演）；
   - (d) G 的 mask 全部落在 G 声明的凭据区间内；
   - (e) 跑两遍，分片 sha256 相同（RU01-H4）；
   - (f) 分列统计（`fc`、`cascade` 位置数，按样本族与字符类）写进推导记录，并与 U5 FP-08、8c 记录的已知形态对照。**未知形态不经总控单独放行**：它们按第 3 步留在期望里，并逐样本列入 Gate-1 的差异报告，由用户确认；
   - (g) SYNTHETIC 规范化前后输入等长，逐位置比较“是否在期望内”与“HEAD 是否泄漏”，两者都必须一致；不一致的样本不改写，登记进 `syntheticExceptions`（`reason: charset` 之外另记 `source` 说明），使审计主张不在改写后悄悄失效；
   - (h) 见第 3 步。
5. 推导脚本、投影脚本、运行记录、自检输出存入 `<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/derivation/`，不入仓库。推导提交在 git 历史里，任何时候都能 `git archive <推导提交>` 完整复现。调研报告 practice.md 附录 A（D 组来源，第 9.3 节）目前只是本地暂存件，RU-01 一并复制到该目录。
6. **误伤棘轮的“旧→新”方向**：v3 在三仓语料上的逐行输出指纹在推导时一并算出，存入台账目录，供 RU-10 的棘轮报告使用（第 9.12 节）。

### 9.3 断言方式（`test/redaction-history-gate.test.ts`；辅助模块 `test/helpers/redactionHistory.ts`，纯数据驱动，不含任何旧代码）

每个样本在 (unknown, ∅)、(terminal, ∅)、(secret-bearing, ∅) 三种组合下运行；样本若在批准清单中有带声明条件的 visible 区间，另在 (c, d) 下运行。

1. **底线（主判据）**：用来源表求被测对象的可见位置。凡是 p ∈ E(s, c, d) 且 p 可见，都记为违例，报告样本 id、位置、上下文、声明条件与片段签名（签名只用于聚类，凭据部分按字符类归一），按类别聚合。不再报告版本位；版本归属由仓外联表工具补上（第 9.4 节）。
2. **黑盒交叉校验**（不信任被测对象自报的来源表）：E 的每段连续区间里，取长度 ≥4 且在输入其他位置不出现的子串，它们不得出现在输出里；排除任何是 7 个标记字面量子串的候选。唯一字符网格中被 E 覆盖的字符逐字符判定。
3. **批准清单与默认放行**（RU-04 起运行，`gatePhase = engine` 起全部阻塞）：
   - `releases.ts` 的谓词键集合 ⊆ 批准清单中 `kind = release` 条目的 `predicate`（DF-01 至 DF-04 的条目也在其中）∪ {`rel.auth-scheme`}，与第 3.7 节第 11 项同一判据；
   - `rel.auth-scheme` 的默认词表 `{Basic, Bearer}` 在全部样本、三个上下文上释放的 E 位置为零（它不需要条目；扩展词表属 DA-01，要条目）；
   - 规则的 `pendingDifference` 中每个编号都在清单的 `pendingIds` 中、不在 `entries` 中；`entries` 中 `kind = not-produced` 的编号不再出现在任何规则的 `pendingDifference` 里（第 3.7 节第 9 项）；
   - `pendingIds` 中的每个 DB-17 子项在规则表中恰有一条归属规则（R13：`kv.retain-literal-overrun` 对 DB-17a、DB-17b，`hdr.url-userinfo.retain-overrun` 对 DB-17c，`hdr.authorization.retain-overrun` 对 DB-17d，`src.retain-literal-overrun` 对 DB-17e），已进 `entries` 的子项没有归属规则；`validateRuleTable` 在加载时静态执行，这里在清单上复核；
   - 每条 visible 区间与该样本在对应上下文下的 E（扣除前）相交，否则这条剔除是空操作，判失败；
   - 每个条目至少有一条 visible 区间或一个 `assertVerbatim` 样本（`gatePhase = engine` 起）。
4. **精度层**（只对新引擎；RU-04 至 RU-10 作为覆盖率报告运行，不阻塞；`gatePhase = engine` 起阻塞；对当前门面不运行）：
   - **必遮项**：`requiredMask` 列出的全部条目，在列出的上下文下，`secrets` 中任何长度 ≥4 的片段都不出现在输出里。条目见下表；
   - **误伤回归**：批准清单 visible 区间在其适用的 (c, d) 下必须可见。某次收紧把已批准放行的位置重新遮住，就在这里失败；
   - 获批且列入 `assertVerbatim` 的 keep 样本，输出与输入逐字相同；
   - G 样本中，新引擎遮住的非结构位置必须落在 G 区间内，否则报“越界多遮”，只报告不阻塞（归因要求见第 9.12 节）。
5. **门禁自检**（RU-02 的 RED，写成门禁测试内的用例，用内存中构造的数据，不改真实分片）：故意少遮的适配器必须在底线层与黑盒层各自报出违例；改写任一基线分片的一个字节，sha256 常量比对必须失败；加入一条不属于任何清单条目的 visible 区间必须失败；用一个故意遮住 visible 区间的适配器，误伤回归检查必须报出；m 恰好覆盖 `[redacted]` 字样的构造样本不误报。
6. **结构**：
   - 对当前门面（RU-02 起）：幂等、裸换行序列守恒、新标记属于词表、报告不含正文；
   - **JSON 合法性只对新引擎**，逐层断言（第 9.6 节）。v2、v3 与当前门面对 `{"a":"password=","b":"x"}`、`{"a":"password='abc","b":"x"}` 输出非法 JSON（2026-10-26 实测，H 与 Ht 相同），所以 RU-02 不对当前门面断言。新引擎上 RU-04 起作为报告运行，`gatePhase = engine` 起阻塞；DB-17a–e 中未获批子项的排除名单由第 9.6 节的文法判据独立生成。

**必遮项**（R10，【总控裁定】【待确认 QD-04】）：已批准设计阶段 4 测试要求 8 写作“25 个共有缺口”，但括号内只列了 24 个 id；catalog 在四个冻结副本上实测四版都漏的条目也正好是这 24 个，另有 newFindings 中的 3 条。本版按实测改为 24，并把要求 8 中的“格式层 D 组”逐条展开。“D 组”的出处是调研报告 practice.md 附录 A 的 D 组（已批准设计第 3.2 节“格式层四版都漏”与附录 A 引用其结论，结构化检测器设计 G2 写作“前缀 token（practice.md 的 D 组）”；R23）。该报告目前是本地暂存件，RU-01 复制进台账 `derivation/`（第 9.2 节第 5 步）。D 组样例在原表中被“…”截断，下表输入按原描述重建为合成值。

`manifest.requiredMask`：

```json
{
  "ids": ["L07e","L07f","L07g","L07h","L07i","L09a","L09b","L10a","L11a","L12a","L12b","L12c","L12d","L12f",
          "V2-1","V2-2","V2-3","V4-3","V4-4","V4-5","V6-1","V6-2","V6-3","V6-4",
          "N-L15a","N-L15b","N-RENDER1",
          "PR-D1","PR-D2","PR-D3","PR-D4","PR-D6",
          "Y-BLOCK","Y-NEST","Y-SEQ"],
  "selectors": [
    {"id": "DIFF-PEM", "set": "diff-cred", "inputContains": "-----BEGIN",
     "criterion": "v0–v3 四版在该样本上都有 secrets 片段原样存活", "resolvedIds": []}
  ],
  "contexts": {"V6-3": ["terminal", "secret-bearing"]}
}
```

- catalog 条目对原文与载体两种形态都断言；`resolvedIds` 由推导按判据写入确切 id（不是占位），守护测试断言它非空且每个 id 存在。2026-10-26 在差分凭据的 19 条 PEM 块形态上实测，四版都漏的是 8 条（`# ` 截断与完整、` * ` 截断、`> ` 截断、`N|` 截断与完整、`N:`、diff `-`），已批准设计所说的 12 条以推导结果为准，差数写进推导记录。
- `PR-D5`（`echo sk-ant-api03-SYNTHETIC…`）四版都遮，不是缺口，作为普通样本入库。
- `Y-SEQ` 是本设计在要求 8 之外追加的必遮项（只增遮蔽）。
- `PR-D2` 的合成值必须用 base32 字符：`AKIASYNTHETIC2345672`。调研报告原样例 `AKIASYNTHETIC0000000` 含 `0`，不满足 `fmt.aws-access-key-id` 的 `[A-Z2-7]{16}`，保留为该规则的反例。

**必遮项到规则的对应**：

| 条目 | 形态（合成） | 规则 | 锚点 |
|---|---|---|---|
| L07e、L07f、L07g、L07h | `1\|`、`key.pem:1:`、` * `、`41\|// ` 前缀的 PEM | `pem.body`、`pem.marker-tail` | RU07-P1 |
| L07i | 中间有 `[120 lines omitted]` 的 PEM | `pem.elided-line` | RU07-P1 |
| L09a、L09b | 源码拼接、JSON 数组逐项 | 逻辑行分隔、`pem.gap-rescan` | RU07-P1 |
| V4-3、V4-4、V4-5 | `&#13;` 载体、`\/` 在 base64 内的 JSON 载体、properties 续行 | 逻辑行分隔、视图解码 | RU07-P1 |
| N-L15a、N-L15b | 截断 PEM 后紧接 `password: SYNTHETICleak`、`api_key: SYNTHETICleak` | `pem.body`、`pem.stop-line`（不吞下一行键名）、`kv.assignment` | RU07-P1、RU06-K1 |
| N-RENDER1 | 同一 JSON 载体内 `JWT_SECRET=` 的值是 PEM，另有 `DB_PASSWORD=!SYNTHETICpw` | 视图解码加 `pem.body`；`kv.assignment` 运算符开头值 | RU07-P1、RU06-K1 |
| DIFF-PEM | 差分凭据中带注释符、引用符、行号列、diff 前缀的 PEM | `pem.body`、`pem.marker-tail` | RU07-P1 |
| L10a | 反引号容器 | 容器反引号读法 | RU06-K9 |
| L11a | `SECRET_KEY: SyntheticWelcome` | 复合键 | RU06-K1 |
| L12a | `:=` | 分隔符 | RU06-K1 |
| L12b | 引号键 `=>` | 分隔符 | RU06-K9 |
| L12c | `==` 加引号值 | 运算符前导值 | RU06-K9 |
| L12d | `${DB_PASS}SYNTHETICtail` | 裸值 E 配平吸收 | RU06-K1 |
| L12f | `postgres://u:${pw??…}@db` | `hdr.url-userinfo` 配平 | RU05-F2 |
| V2-1、V2-2、V2-3 | 复合键、句中值、flow 映射 | 复合键、裸值 E | RU06-K1 |
| V6-1、V6-4 | `--password v`、`curl -u` | 命令行 | RU06-K1 |
| V6-2 | ODBC `Pwd=` | `pwd` 连接串语境 | RU06-K1 |
| V6-3 | netrc | `src.netrc`（terminal、secret-bearing；QD-06） | RU08-S3 |
| PR-D1 | `git clone x # ghp_SYNTHETIC0123456789abcdefABCDEF012345`（注释里无关键字） | `fmt.github-token` | RU05-F2 |
| PR-D2 | `aws configure set aws_access_key_id AKIASYNTHETIC2345672` | `fmt.aws-access-key-id`（D10“AKIA 遮”） | RU05-F2 |
| PR-D3 | `curl -d <三段 JWT，载荷含 SYNTHETIC> https://h/x` | `fmt.jwt` | RU05-F2 |
| PR-D4 | `echo xoxb-${slackId}-${slackId}-SYNTHETICabcdefghijkl`（`slackId` 为 12 个 `0`） | `fmt.slack-token` | RU05-F2 |
| PR-D6 | `echo sk_live_SYNTHETIC0123456789abcd` | `fmt.stripe-secret-key` | RU05-F2 |
| Y-BLOCK | `password: \|\n  SYNTHETICblock1\n  SYNTHETICblock2\nnext: 1` | `kv.dangling` 块标量（指示符本身按 DB-06a 处理） | RU06-K7 |
| Y-NEST | `password:\n  prod: SYNTHETICnest\n  dev: SYNTHETICnest2` | `kv.dangling` 嵌套映射 | RU06-K7 |
| Y-SEQ | `password:\n  - SYNTHETICitem` | `kv.dangling` 序列项 | RU06-K7 |

2026-10-26 实测（四个冻结副本、当前门面 H、Ht、Hs）：PR-D1、PR-D3、PR-D4、PR-D6 四版都漏，H 已遮；PR-D2 在七种运行下全漏；Y-BLOCK、Y-NEST、Y-SEQ 在 v0–v3、H、Ht 都漏，只有 Hs 遮住。

### 9.4 批准清单、Gate-1 流程与发布棘轮

**在仓最小批准清单 `approved-differences.json`**（R1，【总控裁定】）：

```json
{
  "schema": "alembic.redaction-approvals/1",
  "pendingIds": ["DA-01", "DA-03", "DA-05", "DB-01", "DB-02", "DB-03", "DB-04", "DB-05", "DB-06b", "DB-06c", "DB-07", "DB-08",
                 "DB-17a", "DB-17b", "DB-17c", "DB-17d", "DB-17e", "DB-18a", "DB-18b", "DB-18c", "DB-19", "…"],
  "entries": [
    { "id": "DF-01", "kind": "release", "predicate": "rel.ze1", "decisionRef": "D9",
      "visible": [ {"sample": "…", "ctx": ["unknown", "terminal", "secret-bearing"], "decl": null, "spans": [[0, 0]]} ] },
    { "id": "DF-02", "kind": "release", "predicate": "rel.evidence-annotation", "decisionRef": "D8",
      "visible": [ {"sample": "…", "ctx": ["unknown"], "decl": {"evidenceAnnotations": ["…"]}, "spans": [[0, 0]]} ] },
    { "id": "DF-03", "kind": "release", "predicate": "rel.code-search-gutter", "decisionRef": "D8",
      "visible": [ {"sample": "…", "ctx": ["unknown"], "decl": {"codeSearchGutter": true}, "spans": [[0, 4]]} ] },
    { "id": "DF-04", "kind": "release", "predicate": "rel.source-ref", "decisionRef": "D8",
      "visible": [ {"sample": "…", "ctx": ["unknown"], "decl": {"resolvedSourceRefs": ["…"], "sourceRefField": true}, "spans": [[0, 0]]} ] },
    { "id": "DB-06a", "kind": "not-produced", "predicate": null, "decisionRef": "G1-07", "visible": [] },
    { "id": "DA-02", "kind": "segregated", "predicate": null, "decisionRef": "G1-03", "visible": [] },
    { "id": "DC-02", "kind": "sample", "predicate": null, "decisionRef": "G1-12", "visible": [],
      "assertVerbatim": ["catalog/M04c/raw", "catalog/M04c/carrier"] }
  ]
}
```

- 字段只有：差异编号、类型（`release`、`not-produced`、`parameter`、`segregated`、`sample`）、谓词 id、样本级 visible 区间（适用上下文、声明条件、区间）、`assertVerbatim`、`decisions.md` 条目编号。不放 versionBits、闭包锁、签名摘要、用户原话；原话只在台账 `decisions.md`。示例中的 `decisionRef` 编号（`G1-…`）只是示意。
- **schema 约束**（支撑第 3.7 节第 9、11 项，由 `test/redaction-history-data.test.ts` 断言）：
  - `pendingIds` 与 `entries[].id` 都是第 8 节的差异子项编号，形如 `DF-01`、`DA-02`、`DB-17c`、`DC-02`（`/^D[FABC]-\d{2}[a-e]?$/`），带子项字母的差异只能按子项登记，不能写 `DB-17`、`DB-18` 这样的总号；两者不相交，`entries` 中 id 唯一；
  - `kind = release` 的条目必须有 `predicate`，取值是 `releases.ts` 导出的谓词 id（`rel.*`）；其余类型的 `predicate` 为 `null`；
  - `kind = not-produced` 的 id 必须是第 5 节 INV-04 (c) 列出的子项；`kind = segregated` 的 id 只能是 DA-02、DA-04 或第 5 节列名的 DB-10、DA-03、DB-13；`kind = sample` 的条目必须有 `assertVerbatim`；
  - `decl` 只能含 `ProducerDeclarations` 的字段名（`evidenceAnnotations`、`codeSearchGutter`、`resolvedSourceRefs`、`sourceRefField`；集合类字段在 JSON 中写成数组），值为合成值。
- `pendingIds`：第 8 节中尚未裁定的 DA、DB 子项编号全集，是第 3.7 节第 9 项“待决清单”的机读形式。它包括两类：有 `pendingDifference` 补充规则的子项（INV-04 (c)：DB-04、DB-05、DB-06a–c、DB-08、DB-17a–e、DB-18a–c），以及没有补充规则、靠“不实现”或“不放行”维持遮蔽的子项（如 DB-19 未获批时 PEM 检查区内不放回被吞的分隔记号，DB-01、DB-07 未获批时 `rel.line-gutter` 不入表）。获批时编号从 `pendingIds` 移到 `entries`，同一提交删除对应补充规则或其产出分支（部分获批只删对应分支），或同一提交加入对应谓词、实现；被否决时补充规则转为常规规则（去掉 `pendingDifference` 标注，以 `RuleSpec.retainedBy` 记决定编号、保持硬区间，第 3.7 节第 8 项；fixture 写明决定编号），编号移出 `pendingIds`。
- DF 条目在 RU-04 写入骨架（`visible` 为空），依据是已有用户决定 D8、D9。DF-04 默认写入条目，`rel.source-ref` 进 `releases.ts`，字段级可扣硬区间（【总控裁定】R17，【待确认 QD-25】）；用户推翻时，条目保留，谓词改为只扣软区间，并补 `mustStillMask`：同一字面出现在 terminal、secret-bearing 的自由文本中照常遮。两种写法的实施都等 Gate-0。
- 与签名闭包锁的关系：签名锁按字符类归一，一个签名会覆盖其他样本里的同形位置；visible 区间按样本位置剔除，变宽的放行只要释放了未列入清单的位置就会违例，更严。原闭包锁承担的“放行没有用户批准就不能变宽”由三件事承接：期望底线、批准清单的谓词键检查、跨提交单调把关（下文）。

**R2：未批准即维持遮蔽真实生效**。`pendingDifference` 补充规则产出硬区间，任何非 D8 放行都不能扣除。实测动机：`'password' => 'S'` 中补充产出的 `>` 两侧是 `=` 与空格，`password := "S"` 中补充产出的 `=` 两侧是 `:` 与空格，若补充规则产软区间，`rel.ze1` 会把 DB-04、DB-05 的默认恢复抵消。对应性质测试与变异体见第 9.6、9.8 节。

**样本集只增与跨提交单调**（INV-01′）：

- vitest 能做的（不调用 git）：基线分片 sha256 等于测试源码常量；manifest 中追加分片、批准清单的摘要与文件一致；样本 id 唯一；区间合法、有序、在输入长度内。
- vitest 做不到的交给提交把关脚本 `scripts/redaction-expectations-monotonic.mjs`（用 git，比较 `HEAD^` 与 `HEAD`；现行 `.github/workflows/ci.yml` 的 checkout 没有 `fetch-depth` 设置，RU-02 在同一包内加上 `fetch-depth: 2` 并调用本脚本，或改为与 `github.event.before` 比较）：基线分片字节不变；每个追加分片的旧内容是新内容的字节前缀；批准清单新增或扩大的 visible 区间必须属于本提交新增的条目或新增的 `decisionRef`；删除 visible 区间（多遮方向）不受限。工作流的提交把关者在工作区内另核对 `decisionRef` 确实存在于台账 `decisions.md`（CI 读不到台账，只做 git 部分）。
- **受限删除：回退切换**（R21，【总控裁定】，【待确认 QD-32】）。脚本只对一种追加分片的删除放行，条件全部成立：
  - 提交说明含 `回退切换 <切换提交>`，`<切换提交>` 是完整或可唯一解析的提交号，且是 `HEAD^` 的祖先；
  - 每个被改动的追加分片，在 `HEAD` 中的内容与它在 `<切换提交>` 中的内容逐字节相同（不存在的分片按空串比较），而 `HEAD^` 的内容以它为字节前缀；即被删除的行恰为切换提交之后新增的行，脚本用 `git show <切换提交>:<分片路径>` 核对；
  - 基线分片不变；批准清单只允许删除条目或收窄 visible（多遮方向），与常规规则相同。
  其他任何对追加分片的删除或改写都失败。回到旧引擎期间暂停发布棘轮；再次切换时由发布合并重新追加。
- 生成器只允许追加函数：已有函数的输出由 `inputsDigest` 永久锁定；需要新形态时追加新函数，样本写入追加分片（`op: sample`，期望按第 9.1 节“新增样本的期望口径”推导）。确实必须改已有输出的，不在本设计范围内，须另提用户决定，不得在仓内重写基线分片（基线分片唯一允许的变化是不变，INV-01′；追加分片唯一允许的删除是 R21 的回退切换）。

**差异报告与 Gate-1 流程**：

1. RU-10（新引擎尚未接线）在临时目录对全部样本运行门禁两遍，再对候选条目逐个运行候选变体：
   - (i) 全表引擎：收集违例，只允许落在第 8 节已列类别；
   - (ii) **去掉 `pendingDifference` 规则的变体**：`createRedactionEngine({ rules: RULE_TABLE.filter((r) => !r.pendingDifference), releases })`。主规则（`kv.assignment`、`hdr.url-userinfo`、`hdr.authorization`、`src.*`）不带 `pendingDifference`，照常运行；五个 DB-17 子项的归属规则本身不扫描，被滤掉后，主规则读法以 `overrun` 标签交出的被截部分在归属表中查不到规则，引擎不产出（R13）。所以这个变体只去掉归属规则名下的区间，以及独立扫描的补充规则（`kv.sep.retain`、`kv.dangling.retain`、`pem.block-cover`）的区间，不改变主规则的截断读法。两遍之差按区间所属的补充规则分支与 `overrun` 标签上的子项编号（DB-17a 与 DB-17b 同属一条归属规则，靠标签区分）列出各差异编号“若批准将释放的位置”。“引擎不产出”类（DB-04、DB-05、DB-06a–c、DB-08、DB-17a–e、DB-18a–c）在 (i) 中没有违例，只能在 (ii) 中看到，所以这些子项的 Gate-1 释放位置以 (ii) 为准。DB-19、DB-01、DB-07 这类靠“不实现”或“不放行”维持遮蔽的子项，以及 DA-01、DB-02、DB-09 这类放行类、参数类条目，在 (ii) 中同样看不到，由下面的变体 (iii) 求出；
   - (iii) **候选变体**（逐编号，一次一个）：对 `kind = release`、`parameter` 的候选条目与 DB-19，在临时目录启用该编号若获批时的谓词、参数或实现，其余与 (i) 相同。语料是差异报告按第 8 节形态整理的专项样本（RU-10 写入追加分片的探针与已有样本中该形态的全部实例）。(iii) 与 (i) 之差即该编号“若批准将释放的位置”，同样按子项列出。
2. 报告工具 `test/helpers/redactionHistoryReport.ts` 按样本族、规则或谓词、违例位置的语法角色（分隔符、键名、行号栏、方案词、末尾标点、定界反斜杠、级联、失败即关等）聚类；每类给出计数、至多 5 个代表例（合成值）、对应的 DF/DA/DB/DC 编号、泄漏面、必须仍遮的对抗例与建议。级联与失败即关两类按“语法字符、空白、其他”分别计数（第一轮核查实测：AlembicAgent src 在 secret-bearing 下的级联位置约 75% 不是语法字符）。仓内工具不按版本聚类。
3. 仓外联表工具 `tmp/redaction-diff-report/join-attribution.mjs` 把违例（样本 id、位置、上下文）与台账归属全量（版本位、`fc`/`cascade` 分类）关联，补上“按版本归纳”的列，供 RU-04 至 RU-10 的实施者判断该向哪一版规则对齐，也供第 8.3 节核对。
4. 总控把报告整理成 `<workspace>/wakeflow-ledger/…/redaction-unified-2026-10-23/differences-<date>.md`，交用户逐条确认（同一条目可涵盖同一机制的多个样本，不允许整档一键批准）。以下内容逐样本列出：推导自检 (f) 中的未知形态；DA-02 范围之外的级联位置；DA-02、DA-04 本身（分列位置的确认，R6，【待确认 QD-29】，不属于“默认恢复”通道）。`decisions.md` 只记用户原话、差异编号与剔除清单摘要；逐位置清单放在 `derivation/`。
5. 剔除脚本（`tmp/redaction-exclusions/`，存台账）读取台账归属与 Gate-1 决定，为每个获批编号生成 visible 区间：位置 = 所取变体下可见 ∩ E ∩ 归属于该机制的位置，按（上下文 × 声明）分列。所取变体按条目类型定：补充规则名下的子项（`kind = not-produced`，如 DB-04、DB-05、DB-06a–c、DB-08、DB-17a–e、DB-18a–c）取变体 (ii)；`kind = release`、`parameter` 的条目与 DB-19 取该编号的候选变体 (iii)；`kind = segregated`、`sample` 的条目（新引擎本就不产出这些位置）取全表变体 (i)。某个获批编号剔除不到任何位置时脚本失败即停。脚本与输入摘要写入 manifest `ledger.exclusionRuns`。
6. RU-11 写入批准清单，删除获批编号的补充规则；DA-02 或 DA-04 未经 QD-29 获批时，相应位置仍在期望里，新引擎遮不到就违例，RU-11 停在 Gate-1，逐样本交用户另行指定。没批准的其余类：修规则恢复遮蔽，或保留补充规则，回到第 1 步。
7. 门禁通过（`gatePhase` 改为 `engine`）才进入切换提交。

**发布棘轮**（R1）：

- “发布”专指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的那个提交（第一次是 RU-15），不是每个规则提交。
- 合并脚本（`tmp/redaction-release-merge/`，直接调用新引擎，不涉及旧代码）在全部样本、三个上下文上求新引擎遮住而 E 中没有的非结构位置，排除批准清单的 visible 区间、整篇骨架输出与输入超限输出，按上下文以 `op: "mask"` 行追加到追加分片。合并只追加，不改基线。
- 台账 `derivation/release-<日期>/` 保存本次新增的位置清单与三仓逐行指纹（供第 9.12 节“上一版→new”方向）；合并记录摘要写 manifest `ledger.mergeRuns`。
- 不设“最新发布必须等于当前引擎输出”的断言：那会让每次规则改动都要合并一次，误伤随之被冻结进底线。

### 9.5 规则正反例与对抗集

- 每条规则至少一个正例、一个反例；涉及来源的规则带上下文。
- U1 列出的四版共有缺口与第 9.3 节必遮项逐条写成正例。
- **PAIR 对抗集**：8 对同形写法里泄漏的一侧必须遮住；即使用户批准某个 DC 条目，这一侧也必须继续遮住。
- **评审与修订实测补充**：第 9.1 节“评审与修订探针”“第一轮核查探针”全部作为规则正例或反例；`PWD=/home/x`（未知来源不遮，反例）；`if (token == "x")` 中的 `"x"`（不遮，反例）；`aws_access_key_id AKIASYNTHETIC0000000`（字符类不符，`fmt.aws-access-key-id` 反例）。
- **`pem.block-cover`**（R1；`pendingDifference: ['DB-08', 'DB-18a', 'DB-18b', 'DB-18c']`）：fixture 用它自己的文法写正反例（起止条件、覆盖范围），每个子项分支的正例取自推导样本中状态机不遮、`mask` 内的位置；v3 R13 只作 `provenance` 备注。
- **占位凭据**（QD-19 选项 A，【总控裁定】R12）：`Authorization: Bearer {{token}}`、`Authorization: Bearer <YOUR_API_TOKEN>`、`Authorization: Bearer $(cat tok)`、`Authorization: Bearer ${TOKEN}`、`Authorization: Basic $CREDS`、`Cookie: sid=${SID}` 写成 `hdr.authorization`、`hdr.cookie` 的正例：方案词可见（`rel.auth-scheme`），占位作为凭据硬遮成 `[redacted-token]`；`<…>` 只在凭据起点吸收。选项 B 的 fixture 写法只在用户推翻时启用（第 13 节）。
- **悬空键下一行带行号栏**（R20，DB-01、DB-07）：`5: token:\n6: SYNTHv` 的分支 2 从下一行行号栏起点（含行首水平空白）到值末尾产出一个软区间；`rel.line-gutter` 获批时 `6: ` 可见（含冒号后一个空格），未获批时第一遍输出 `5: token:\n[redacted]`。两种配置各写一组正例与幂等例（IR-16）。
- **原 oracle 测试数据化**（R1）：仓内不留任何“新旧判定”类测试。
  - 键规则单源：`test/fixtures/redaction-rules/metadata-keys.json` 写显式“键名 → 是否整值替换”的数据表，至少含 `secretValue`、`apiKeyValue`、`passwordPlain`、`tokenString`、`client_secret_value`、`authorizationHeader`、`credentials`、`passwd`、`passphrase`、`PASSWD`（都替换），`maxTokens`、`tokenBudget` 的字符串值与数字值（都替换），`inputTokens` 等 6 个计数键的数字值（放出），`inputTokens` 的字符串值（替换）。与旧正则在 1,000 个随机键名与现行用例上的逐例比对改为 `tmp/` 一次性脚本，结果记台账。
  - `splitNameTokens`：与原正则的逐例等价（2,013 例加 10,000 例）改为一次性脚本，结果记台账；仓内只留代表例数据表与三档线性锚点。
  - F5（新格式族 ⊇ 旧 `detectT1Spans`）、S6（新 T3 ⊇ HEAD）：一次性脚本，结果记台账；仓内只留规则正反例。它们不进仓库，所以 RU-11 不需要为它们删文件。
  - 测试端独立重写的放行谓词（`test/helpers/redactionReleasePredicates.ts`）保留：它是对当前规格的第二份实现，不是旧版本。
- `validateRuleTable` 执行第 3.7 节的全部检查。

### 9.6 性质测试（`test/redaction-properties.test.ts`）

| 性质 | 语料 |
|---|---|
| 幂等、裸换行、确定性 | 幂等按 INV-05 断言 f(f(x, decl), decl ∪ annotationEcho) = f(x, decl)：第一遍的 `annotationEcho` 与字段级 sourceRef 的输出叶子一并登记（PF-2），不带声明时即 f(f(x)) = f(x)。裸换行指物理行终止 `\n`、`\r`、`\r\n`（R18 的 `physicalLineEnd`）；U+2028、U+2029 是行内水平内容，处在被遮段内时照遮，不在守恒对象内。语料：全部字面样本加抽样生成样本，× 6 种来源；随机拼接；审查列出的三个幂等反例；`pemGrammar` 全量与暂停补丁的多轮收敛样本；下面“幂等形态族”与“幂等回归组”全部 |
| 幂等形态族（R3，逐族断言 f(f(x)) = f(x)） | (a) PEM 族硬段混有正文行、停止行、块覆盖吞入的非正文行、无长段头行，以及块覆盖段内非 JSON 区域的字面 `\n`；(b) 1–4 层载体中被吞的转义换行与 wrapped 引号；(c) `NN: ` 行号栏（含冒号后空格）与 `NN:` 紧接标记核；(d) `rel.auth-scheme` 后接完整标记核、带引号的标记核、多个空白；(e) 裸值含“奇数个反斜杠加任一字符”单元，转义引号值的闭定界被别的段吞掉 |
| 幂等回归组（第 4.6 节） | IR-01 至 IR-30 逐条断言两遍相同，并断言第 4.6 节表中的第一遍要点；IR-15、IR-16 在 DB-01、DB-07 获批与未获批两种配置下各跑一遍（未获批时 `5: token:\n6: v` 第一遍为 `5: token:\n[redacted]`，R20）；IR-30 在 PF-2 登记与不登记两种配置下各跑一遍 |
| 残余类归因 | 幂等对全部样本与模糊语料阻塞。失败若能按测试端独立实现的判据（不调用引擎内部）归到残余类 IZ-1 至 IZ-5，只记入报告、不阻塞；归因不到即阻塞。判据：IZ-1 第二遍新区间所在逻辑行在 x 中位于一个被非 PEM 段吞掉、且不在块覆盖区间内（没有经 `markSeparator` 登记为 PEM 分隔记号）的分隔记号之后；IZ-2 所在块的 BEGIN 或 END 标记在 y 中不可见；IZ-3 y 的末行或字段叶子与登记不等而 x 中相等；IZ-4 新区间是前缀 token，紧贴一个从词中间起始的段；IZ-5 第二遍新区间的起点在 x 中位于某个通过校验的 JSON 子串 J 的字符串字面量内或紧随其闭定界，而 J 的像在 y 中不通过校验（测试端用独立的严格 JSON 校验器分别在 x、y 上判定）。IZ-1 至 IZ-4 的安排维持到 DB-19（QD-27）、PF-1（QD-13）、PF-2 落定；落定后对应残余类的归因判据删除，归到该类的失败改为阻塞。IZ-5 没有消除条件，长期单列（第 4.6 节）。每类计数写进回填 |
| 渲染公式 | 第 d 层（d ≥ 1）被吞的转义换行重出为 2^(d−1) 个反斜杠加 `n` 或 `r`；wrapped 引号按键所在视图深度 d 写 (2^d − 1) 个反斜杠加引号；在 d = 1..8 上逐层断言，并与 `render.ts` 的层级口径同一函数求值；另以 `JSON.stringify` 嵌套 d = 2、3、4 的载体样本（IR-13、IR-14 同形）逐层 `JSON.parse`。行内片段（`data: {…}`、`resp={…}`）不是视图层，片段里被吞的转义换行不按此公式重出，保持有意（R28，第 8.5 节输出风格说明）；对片段只断言 JSON 合法性 |
| 渲染不吸附（R15） | 定界补并只在 `merge.ts` 根上归并之后、非 D8 放行之前进行；渲染阶段的边界吸附计数在全部样本与模糊语料上为 0（RU04-E15） |
| INV-02 消融 | 逐条去掉规则，在目录、差分、G 子集上断言遮蔽 ⊆ 全表遮蔽 |
| INV-03 | 相同声明下，任意来源 ⊇ 未知来源；source、config、no-file 与未知来源逐字相同 |
| 放行反单调 | 随机加入额外区间，放行集合不增 |
| 非 D8 放行只扣软区间 | 随机把软区间改为硬区间，非 D8 谓词放行的位置不增 |
| 补充规则不可扣（R2） | `pendingDifference` 规则产出的区间在全部非 D8 放行下一个位置都不减；含 `'password' => 'SYNTHs'`、`password := "SYNTHs"` |
| D8 放行只扣声明字节 | 随机改动声明集合，放行位置 ⊆ 声明字节；`rel.source-ref` 只作用于 sourceRefs 类字段中整体等于已声明引用的字符串叶子（字段级可扣硬区间，【总控裁定】R17、【待确认 QD-25】；推翻时改断言“只扣软区间”，并加同一字面在 terminal、secret-bearing 自由文本中照常遮） |
| 声明单调（R11） | 对任意文本 x 与任意声明 decl：masked(x, decl) ⊇ masked(x, ∅) − 声明字节 − 候选行旁表位置。“声明字节”是 D8 谓词按 decl 可扣的逐字字节；“候选行旁表位置”是 PEM 对按形态标出的标注候选行写进旁表的停止行与块覆盖延伸区间（只在声明缺席时才有，第 3.8.3 节）。另断言 `analyze` 的结果与声明无关：同一文本在 ∅ 与随机 decl 下，D8 后处理之前的硬段、软段、候选行旁表逐项相同。语料：全部样本 × 随机声明集合（含与末行逐字相等、差一个字符、只差行号后缀的登记），`[evidence]` 末行形态与 code.search 行号栏形态 |
| INV-14 放行引理 | `rel.auth-scheme` 生效时，可见字节恰为方案词加其后直到凭据起点的空白；凭据记号被硬区间覆盖或本身是完整标记核（含带引号的标记核）；凭据条件与 `hdr.authorization` 的 credentialRun 同源，含 `$NAME`、`${…}` 配平吸收；`rel.ze1` 生效的段两侧未遮 |
| JSON 合法性（R4，逐层） | 按第 4.1 节定理（INV-15）的三条前提断言：对原文与每层视图中通过线性校验的每个 JSON 子串 J（k = 0..8；整视图、整行、行内片段三类），前提成立则输出逐层解码后 J 的像仍合法。前提 1：DB-17 五个子项都已获批，或 J 不满足任何子项判据；未获批子项的排除名单由测试端按 DB-17a–e 的文法判据独立生成，不读引擎命中（a：`kv` 单引号值两种读法之一在 R 内找不到闭引号；b：R 以裸 `"` 定界、键为裸标识符或不带反斜杠的引号键、分隔符后恰到 R 的闭 `"`；c：`hdr.url-userinfo` 的花括号组在 R 外才配平或走行尾回退；d：`hdr.authorization` 的 `${…}` 在 R 外配平；e：来源层读法越过 R；判据中的 R 包括非候选自身的键字面量，R27）。前提 2：没有最终段只部分覆盖 J；锚点在 J 外、吞进 J 一部分的段（如 `password=abc{"a":1}` 中裸值 E 吞进 `{`）经测试接缝取得最终段表后按此排除。前提 3 由值文法保证（JSON 键的成员值，含悬空成员值，R26），不排除。另断言：引擎报告的 `literal-overrun` 命中 ⊆ 判据成立的样本。语料：`wrapped` 形态、键引号层级、单引号不加反斜杠、来源层、字面量边界截断、悬空键与悬空成员值、配平吸收与 window-extend、来源层引号续行；第一轮核查的三个嵌套例（`{"o":"{\"a\":\"x password=\\\"SYNTHunterm\",\"b\":1}"}` 等）；第 9.1 节“JSON 语料补充”全部；d = 2、3、4 的 `JSON.stringify` 嵌套样本 |
| wrapped 层级唯一 | 原文视图与子视图对同一键产出的 wrapped 区间，渲染层级相同 |
| 快路径等价 | 关闭快路径与正式结果逐例相同；对每个含 `"`、`\` 的触发词构造“只在子视图出现”的输入，断言伴随触发词使快路径失效 |
| 解码策略等价 | 解码全部字面量与只解码含 `\` 的字面量，逐例相同 |
| 缓存透明（R7、INV-16） | 缓存键只有 `sha256(text)`，不含声明；缓存只存 D8 后处理之前的结果（硬段、`S − R` 软段、候选行旁表、报告计数）。对任意声明集合，命中与不命中的输出逐字相同，且都与关闭缓存、在该声明下直接计算的结果逐字相同；登记、淘汰声明不使缓存失效 |
| INV-F 故障注入 | 注入一条会抛异常的测试规则、一个构造出的非幂等测试规则、一个错误渲染的测试钩子、一次模拟的分配失败，断言骨架与报告，且不抛 |
| INV-12 | 报告 JSON 序列化中不出现长度 ≥4 的输入片段 |

- **“生产不做确认轮”的前提**（R3 (f)，【待确认 QD-12】）：只有当上表“幂等形态族”“幂等回归组”全部通过、且第 4.6 节引理逐条覆盖 (a)–(e) 时才成立。在此之前 `DeveloperRedactor` 的约 1/64 确定性抽样确认照常保留（RU12-C 锚点）；之后也保留，作为生产观测。
- **RED 形态**：RU-04 的 JSON 合法性 RED 用当前门面确实输出非法 JSON 的输入 `{"a":"password='abc","b":"x"}`、`{"a":"password=","b":"x"}`（2026-10-26 实测 v2、v3、H、Ht 都输出非法 JSON）；被测的新引擎核心用测试规则、**不带补充读法**（不登记归属规则），断言输出逐层合法。DB-17 未获批时全表引擎会经归属规则恢复越界遮蔽，与历史同样非法，所以 RED 不能在全表配置下断言；全表配置下这两例由排除名单覆盖，并由 RU06-K16 断言“与历史同遮”；`{"stdout":"cfg = {\"password\": [1, 2"}` 在当前门面上输出合法 JSON，只作新引擎的回归锚点（RU04-E11），不作 RED。

### 9.7 生成器、模糊与泵

- **冻结**：`fuzzCorpus.ts`、`credentialGrammar.ts`、`catalog.json` 已有函数的**输出**由 `inputsDigest` 锁定，只允许追加函数。源码可以为满足投影守卫改写字面量写法（例如把 `-----BEGIN` 拆成拼接），只要输出不变。冻结点记在台账推导记录，manifest 只存其摘要（`generators.frozenRef`）。`HEAD_ONLY_SHAPES`、`LEGACY_ONLY_SHAPES` 改名为中性名称，内容不动。
- **G 新增维度**（取自真实格式，不取自实现）：本仓截断说明（换行分隔）；文末截断；`X-`、`HTTP_` 前缀头名与任意以 `authorization` 结尾的键；`authorization =` 与跨行凭据（方案词与头名同行、凭据在下一行；下一行首记号是 token68 且其后不是冒号）；Set-Cookie 逗号折叠（按 cookie 判定第一对值）；Digest 引号未闭合；`%26sig=`；JWT 两段加说明；kubectl flow 与 last-applied；PEM 6 子句（`pemGrammar.ts`，约 10,000 例）与单引号字面 `\n` 载体、加密 PEM 头行；YAML 块（含 `|-`、`>+`、`|2` 指示符）、嵌套、内层块标量、序列、悬空键加行号栏、内层悬空子键走分支 2；键与分隔符间跨行（含行号栏）；行前缀（`# `、`// `、` * `、`> `、`NN: `、`N|`、diff `+`/`-`）× 键与分隔符跨行；键字面量 `\u` 转义；命令行形态；转义引号载体（Python repr、shell `$'..'`，以及两者叠加的多层）；不同引号 q 的值交叠（`"` 值内含 `'` 值的开定界，及转义引号同形）；连接串 `Pwd=`；反引号容器（限同一行）；运算符前导值；类型标注赋值（花括号类型与尖括号泛型，尖括号计入深度，R16）；认证头与 Cookie 的占位凭据（`${…}`、`$(…)`、`{{…}}`、起点 `<…>`，QD-19 选项 A）；Unicode 空白与 U+2028、U+2029 落在键、分隔符、值内的位置（R18）。新维度的样本不进基线分片，由规则正例与 G 的泄漏判据保护。
- **残余类生成器**（第 4.6 节，各一组，计数写进回填）：IZ-1 PEM 检查区内被关键字层或格式层段吞掉的非 JSON 字面 `\n`、`&#13;`，以及含引号的数组项界、拼接项界；IZ-2 其他规则的段遮住 BEGIN 或 END 标记、块内其余部分可见；IZ-3 登记标注末行在渲染后与登记不等、字段叶子被改写（PF-2 不登记的配置）；IZ-4 PF-1 未采纳配置下无左边界规则从词中间起始（`ghp_…AIzaSy…`、`task-…sk-…` 同形）；IZ-5 某个最终段只部分覆盖通过校验的 JSON 子串 J、J 内被截断或层级终止的读法在第二遍越过原终点（如 `password=abc{"a":"token='q","b":"x"}`），在 DB-17 各子项待决与获批两种配置下各跑一遍。这五组只用于第 9.6 节的残余类归因与生产观测口径，不进基线分片。
- **模糊测试（恢复已批准设计阶段 4 测试要求 4）**：
  - **CI 固定种子**：`test/redaction-fuzz.test.ts`，种子 `20261019`，约 5 万例，从第 6.4 节 I 族危险原子与 G 维度随机拼出输入；断言 G 秘密的任何 ≥4 字符片段不出现、幂等（残余类按第 9.6 节归因）、裸换行守恒、逐层 JSON 合法性（按第 9.6 节的三条前提与排除名单）、单例步数 ≤ K(D_eff)·n + C。单文件耗时在 RU-09 实测，超过 60 秒按原子族拆文件。
  - **夜间轮换种子**：同一测试文件在 `REDACTION_FUZZ_SEED=rotate`、`REDACTION_FUZZ_CASES=500000` 下运行，种子取当天日期派生值并打印。现行 `.github/workflows/ci.yml` 没有定时任务；RU-09 新增定时工作流 `.github/workflows/redaction-nightly-fuzz.yml` 触发它。GitHub 侧的容量与权限本地无法核实，是否启用【待确认 QD-34】（默认启用）：
    - 启用：工作流每晚运行，失败时上传最小化构件，不写仓库；
    - 不启用：轮换种子改在提交把关时本地运行（`REDACTION_FUZZ_SEED=rotate`，例数可按机器调低，种子与例数写进提交说明），凡是改动 `src/agent/utils/redactionEngine/` 的提交都要跑一次；固定种子在 CI 照常运行。
    本地可随时手工运行。
  - **自动最小化**：失败时按原子序列做 ddmin，再逐字符收缩，输出最小化输入、失败的性质与种子，写入构件 `tmp/redaction-fuzz-failures/<seed>.json`，测试失败。
  - **并入固定语料**：最小化结果由下一个提交（main 上直接提交，审阅后）追加到 `test/fixtures/redaction-rules/fuzz-regressions.json`（输入、失败的性质、G 秘密区间），CI 固定种子每次都重放这份语料。夜间任务不直接写仓库。
- **泵式模糊**：第 6.4 节 I 族，固定种子、限定时间，失败时输出最小化形态。
- **固定种子**：沿用 `20261019` 等；新维度用新种子，写入台账推导记录。
- **已批准设计阶段 4 测试要求 6、7 的替代**【待确认 QD-03】（总控解读，改变了已批准设计的测试要求；要求 2 的替代见第 9.2 节第 4 步自检 (d)，同属 QD-03）：
  - 要求 6“追踪重放等价：全部语料与矩阵失配为 0”：追踪重放在 RU-03（test 侧）与 RU-11（src 侧）删除，仓内不再有需要等价的重放实现。它在新设计中的职责是求历史版本的精确遮蔽位置，一次性移到推导期自检 (a)、(b)，结果入台账。
  - 要求 7“阶段 1 的全部门禁继续通过”：阶段 1 门禁由三部分组成。对四个基线零回退（`assertNoLegacyRegression`）由基线分片上的底线层替代（RU02-H2 对当前门面、RU11-W2 对新引擎），只覆盖样本，样本之外由规则正反例与 G 保证（INV-01 的口径，QD-01）；差分语料已全部进入样本；D13 性能预算由第 6.5 节替代（QD-07）。运行时不变量 S 的取消来自 2026-10-23 用户决定的总控解读（不在代码库做多版本），同属 QD-01。

### 9.8 变异测试

用 `createRedactionEngine({ rules: mutate(RULE_TABLE), releases: mutate(RELEASES) })` 构造放宽型变异体，每个都必须被至少一个样本或例子杀死：

- JWT、Authorization、Cookie 的左边界；`hdr.authorization` 头名重新加左边界（必须被 `X-Upstream-Authorization: Basic SYNTHETIC…` 杀死）；AWS 的字符集与长度；SAS 的前导字符；Google 的长度；
- 截断形态的最短可见长度、换行间隔容忍；Set-Cookie 只取第一对（按行）；
- PEM 正文、停止行、无 BEGIN 三个常数；非 JSON 字面转义换行逻辑行开关；块覆盖去掉；块覆盖改为整段一个标记、不按逻辑行片渲染（必须被 IR-01 杀死）；停止行标记改为 private-key（必须被幂等测试杀死）；private-key 标记核不计入正文判定与续扫门槛（必须被 IR-07 杀死）；块覆盖段内字面 `\n` 不作结构记号放回（必须被 IR-11、IR-12 杀死）；候选行旁表不论声明一律丢弃（必须被 RU07-P6 的未登记反例杀死）；
- 键后缀表逐词删除；分隔符集合；`pwd` 语境限定去掉；键与分隔符间只允许水平空白（必须被 `password\n= v` 杀死）；去掉键字面量解码；`hdr.authorization` 只认 `:`；
- 宽读法改窄；去掉裸值 E 的转义单元（“奇数个反斜杠加任一字符”拆开，必须被 IR-22 杀死）；删除引号值、未闭合、容器、转义引号读法；撇号两读改单读；去掉反引号读法；去掉运算符前导值；YAML 块指示符不优先于运算符前导值（必须被 `password: |-\n  SYNTHETICblock1` 杀死）；悬空键分支 1 忽略语句关键字（必须被对应 K 锚点样本杀死）；悬空键分支 2 的软区间从值起点而不是行号栏起点开始（DB-01、DB-07 未获批配置下必须被 `5: token:\n6: SYNTHv` 的历史门禁杀死，R20）；类型标注赋值的语句终点不计尖括号（必须被 `let token: Record<string, string> = SYNTH;` 杀死，R16）；JSON 键的悬空成员值不按值文法求值（必须被 `{\n  "password":\n    "SYNTHETICpw"\n}` 的 JSON 合法性或底线杀死，R26）；
- 载体深度减 1；字面量边界截断改为不截断（必须被逐层 JSON 合法性测试杀死）；截断只对闭合引号值生效、不对配平吸收与来源层读法生效；截断不按视图链逐层生效（必须被第一轮核查的三个嵌套例杀死）；非候选自身的键字面量不算 R（必须被 `{"password='x": 1}` 的排除名单一致性检查杀死，R27）；`overrun` 部分不交归属规则（等于子项待决时不产出，必须被 DB-17a–e 例输入的历史门禁杀死，RU06-K16、RU05-F9、RU08-S8）；去掉 `merge.ts` 的定界补并（必须被 IR-19、IR-20 杀死，R15）；
- 渲染公式：转义换行反斜杠数 2^(d−1) 改为 2^d、2^d − 1（必须被 IR-13 杀死）或 1，wrapped 引号 (2^d − 1) 改为 2^d − 2（必须被幂等与逐层 JSON 合法性杀死）；
- 放行：ZE-1 长度放宽到 4、邻接条件去掉；行号栏连续性去掉、位数放到无限；`NN: ` 可见字节不含冒号后空格（必须被幂等杀死）；URL 查询续段去掉 `name=` 要求；方案词去掉凭据条件；非 D8 放行改为可扣硬区间；D8 放行不要求逐字匹配；PF-1 去掉（只在 QD-13 采纳时作为变异体，必须被 IR-21 杀死；未采纳时该形态归残余类 IZ-4）；
- `pendingDifference` 规则改产软区间（必须被 DB-04、DB-05 样本 `'password' => 'SYNTHs'`、`password := "SYNTHs"` 杀死，R2）；
- 跳过判据从“值起点”改为“键位置”（必须被 V5-1 样本杀死）；YAML 外层读法不识别子键块指示符（必须被内层块标量样本杀死）；YAML 内层跳过扩到分支 2 候选，即内层悬空子键一律跳过（必须被 `password:\n  token:\nabcdefgh1234SYNTH` 杀死）。

闸门参数不参与变异：按 R8，`rules/gate.ts` 的参数由一致性测试钉住，与现行 `witnessGate.ts` 的规则逐条判定相同（第 9.10 节）。U3 记录的 10 个存活变异体全部纳入。

### 9.9 性能与内存门禁

- 步数门禁 `test/redaction-engine-linearity.test.ts`，进并行全量测试。
- CPU 门禁 `test/redaction-engine-performance.test.ts`，隔离运行。
- 内存门禁 `test/redaction-engine-memory-performance.test.ts`，隔离运行（文件名以 `-performance` 结尾，快照脚本才会隔离）。阈值取第 6.3 节按 R14（1 字节 `SegmentMeta`、引号反斜杠数与定界对放稀疏旁表）重算后的数：第 6.4 节载体族、E10、E11 的 16 倍档，峰值不超过最坏上界（字节/字符），三份语料不超过辅助门禁值；输出长度用确定性计数断言：E10、E11 的 16 倍档输出 ≤ 15n + 16（第 6.3 节与行片渲染统一后的输出上界），同时把两者的输出与 n 之比写进测试报告（预期约 11.5 与 5.5），供 RU-07 核对可达构造，不作阈值。锚点 RU04-E6。本节不另写数字，第 6.3 节改动时随之生效。
- 缓存门禁 `test/developer-redactor-cache.test.ts`（R7、INV-16；锚点 RU12-C1、C1′、C1″、C2）：
  - C1：40 轮模拟，声明集合稳定时，引擎分析累计处理的字符数 ≤ 去重后字符总量的 1.1 倍；
  - C1′：同一模拟中每轮登记一条新标注（生产形态），分析累计字符同样 ≤ 去重总量的 1.1 倍；D8 后处理与渲染的累计步数 ≤ c × Σ每轮投影字符；每一轮的输出与关闭缓存、同一声明下的输出逐字相同；
  - C1″：某条标注被 LRU 淘汰后，含该标注的文本恢复为未声明的遮蔽，与无缓存逐字相同；
  - C2：等长 32,000 字符的 800 条建表线性；按权重淘汰；
  - 墙钟只作隔离运行的辅助记录。迁移计划 RU-12 原 A12-2（“缓存按 epoch 失效”）由 C1′、C1″ 取代。
- 形态清单见第 6.4 节。

**旧性能测试的迁移表**（与第 6.4 节对齐；“§6.4 补入”指该形态需由第 6.4 节新增）：

| 旧文件与形态 | 新的去向 |
|---|---|
| `redaction-floor-performance`：`closed brace groups before a URL password`、`closed brace groups in a URL without a password`、`one URL with four closed brace groups per line` | D 族，§6.4 补入“闭合 `{}` 组 URL 三种” |
| 同上：`URL password made of many dollar-brace references` | D 族 S11 |
| 同上：`legacy-only value on every line`（每行 `JWT_SECRET=!SYNTH…`） | B 族，§6.4 补入“每行一个运算符开头值” |
| 同上：`mixed carrier`；`JSON stdout with unclosed URL braces` | A 族，§6.4 补入两种 |
| 同上：`truncated PEM followed by a key` | E 族，§6.4 补入“截断 PEM 后接 `password:` × k” |
| 同上：`single long eyJ run`；`chained JWT-like segments that are not JSON` | D 族 S9；后者 §6.4 补入 |
| 同上：`base64 JSON array`、`base64url JSON array`、`JWT-like segments with trailing-comma JSON` | D 族，§6.4 补入 |
| 同上：`dense unclosed :// {` | D 族 S8 |
| 同上：`dense sig= without sv=`、`dense sig= with sv=`、`one sv= and many sig= in one URL` | D 族 SAS 对抗，§6.4 补入后两种确切写法 |
| 同上：`many unclosed dollar-brace groups in Authorization headers`（不换行） | D 族，§6.4 在“每行一个未闭合 `${`”之外补入不换行写法 |
| 同上：`nested URL brace groups sharing one tail` | D 族，§6.4 补入 |
| 同上：`one Cookie header with many short values`、`log lines with 40-pair Cookie headers`、`one short Cookie header per line`、`short Cookie headers glued by commas`、`one short Set-Cookie header per line` | D 族 S12 与 Set-Cookie 折叠；前两种与 `Cookie:a=b,` 写法 §6.4 补入 |
| 同上：`one Digest header with many short parameters` | D 族 S6，§6.4 补入不带引号的短参数写法 |
| 同上：`Digest values opened by varying backslash-quote runs`、`Cookie values opened by varying backslash-quote runs` | A×D，§6.4 补入 |
| 同上：`truncated prefixed tokens, one per line`、`truncated prefixed tokens with an ellipsis` | D 族，§6.4 补入 |
| 同上：`session cookie per line (realistic control)` | 第 6.5 节密集凭据语料 |
| 同上：语料“≤2.5× 当前规则” | 第 6.5 节语料吞吐（QD-07） |
| `redaction-source-policy-performance`：`chained KEY=`、`comma separated`、`minified js` | B 族，§6.4 补入 `A_TOKEN=`、`a_token=x,`、`e.key=t,` 三种 |
| 同上：三个底线形态 × 来源上下文 | 同上表对应行 × F 族上下文 |
| 同上：`curl -v headers`、`kubectl get secret -o yaml`、`secrets.yaml with open quotes`、`.env file`、`env dump`、`mixed carrier` 两种上下文 | F 族；`kubectl` 与 `.env`、env dump §6.4 补入确切写法 |
| 同上：`escaped quote leads`、`netrc quoted passwords`、`spaced env pairs`、`json strings` | A、F 族，§6.4 补入 |
| 同上：“台账入口相对门面的额外开销” | 第 6.5 节“台账入口 ≤1.2× 门面” |

两份旧性能测试在过渡窗口内保留到 RU-11 才删除（R9“性能测试可延后”）；RU-03 删除 test 侧冻结副本时，它们对 `test/fixtures/redaction-baselines/redaction-at-b60a61e.ts` 的导入改为 `src/agent/utils/redaction/frozenBaselines.ts` 的同名导出（2026-10-26 在 catalog 175 条上实测两者输出逐字相同，窗口内 src 侧被 sha256 钉住）。

### 9.10 消费方、投影守卫与其他守护

**以下集成测试不改，必须全部通过**：`EvidenceCapture`、`EvidenceLedgerStore`（除下文列出的断言）、`evidence-ledger-store-content-transformation`、`evidence-ledger-hardening`、`production-evidence-ledger-authority`、`production-evidence-witness-profile`、`witness-gate-rules`、`hook-system`、`hook-system-run-diagnostics`、`llm-input-layering`、`runtime-efficiency`。按 R8，闸门参数默认不变，`witness-gate-rules` 与 `production-evidence-witness-profile` 不因闸门并入规则表（QD-20）而改动。

**以误伤为前提的台账测试**在 RU-11 改为注入确定性 redactor（仓内已有先例）：`evidence-ledger-readback.test.ts` 的 `CLIENT_SOURCE`、`FALSE_FRESH_SAMPLES`；`agent-runtime-internal-cleanup.test.ts` 的 `PEM_BEFORE`。这两个文件因此不在“不改”名单里，但它们没有闸门命中，不属于 RED-P3b 迁移。

**需要更新期望的断言**：`Redaction.test.ts:212-269` 的 D2 组（按批准结果）；`EvidenceLedgerStore.test.ts:541`、`test/helpers/developerRedaction.ts`（若受标记选定或 PEM 标记分配影响）；`EvidenceLedgerBoundary.test.ts:33-36`（新模块清单）。

**RED-P3b：夹具外迁与投影守卫**（RU-03，在 RU-02 之后）：

- **实测命中**（2026-10-26，现行 `WITNESS_GATE_RULES` 逐规则含 `confirm`，扫描 `src/`、`test/`、`scripts/` 下全部 528 个已跟踪的 `.ts`、`.tsx`、`.mts`、`.js`、`.mjs`）：src、scripts 与两个生成器源码零命中；只有 5 个测试文件、共 11 处 `pem-private-key-block` 命中：`test/Redaction.test.ts`（第 327、348、349、430 行）、`test/redaction-render.test.ts`（第 161、391、456 行）、`test/redaction-differential-safety.test.ts`（第 416、426 行）、`test/redaction-legacy-floor.test.ts`（第 113 行）、`test/redaction-source-policy.test.ts`（第 628 行）。
- **迁移名单**：后四个文件在同一包内按 R9 整体删除（第 9.11 节），所以只有 `test/Redaction.test.ts` 的 4 处合成 PEM 移入 `test/fixtures/redaction-pem/*.json`，测试改为读夹具，断言条数与覆盖不变。`agent-runtime-internal-cleanup`、`evidence-ledger-readback`、`production-evidence-witness-profile`、`witness-gate-rules` 四个文件零命中（只有头行字符串，或运行时拼接），不在名单里，保住上文“不改”名单。
- **投影守卫** `test/redaction-fixture-projection-guard.test.ts`：对上述范围断言零命中，**没有豁免清单**。判定函数与参数与见证闸门相同（R8：RU-13 之前直接用现行 `findWitnessGateHit`，RU-13 起用 `rules/gate.ts`，参数默认不变，所以 RU13-G5 与 RU03-H5 的结果相同）。
- **RED**：守卫在 HEAD 上报 5 个文件 11 处命中（闸门命中数，不是 `-----BEGIN` 子串计数）。
- **闸门扩展的命中面**（R8：扩展一律待确认，默认不扩展，【待确认 QD-21】）：若 Gate-0 批准把 OpenAI、AWS 或 Google 的 `≥20` 长度等并入闸门，守卫会新增命中，必须在批准扩展的同一包内处理。按第一轮核查的近似参数实测，RU-03 删除之后仍存在的命中是：`test/Redaction.test.ts:31`、`:32`（`sk-` 占位，OpenAI）、`:36`（24 位 `AIza` 占位，Google ≥20）；`test/evidence-ledger-store-content-transformation.test.ts:33` 与 `test/production-evidence-ledger-authority.test.ts:497`（`sk-proj-` 占位，OpenAI；两者在“不改”名单里，需要用户批准修改或带移除条件的豁免）。AWS 形态零命中。
- **生成器源码**：现行闸门下零命中，不需要改写；闸门扩展时若命中，改写字面量写法，输出由 `inputsDigest` 保证不变（RU03-H7）。
- **合成值守护**：判定口径与范围见第 9.1 节。

**过渡守护**（R9，RU-03 起，RU-11 删除）：

- `test/redaction-transition-pin.test.ts` 用 sha256 钉住 `src/agent/utils/redaction/*.ts`（R9），并钉住门面 `src/agent/utils/Redaction.ts`（规划安排：窗口内没有包需要改门面），常量写在测试源码里，窗口内禁止改动旧生产引擎与门面；
- test 侧不存在 `test/fixtures/redaction-baselines/`、`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；
- `test/redaction-module-boundary.test.ts`（RU-04 起）：`src/` 中除 `redactionEngine/` 自身外没有文件导入它。

**新增守护**：

- `test/redaction-no-legacy.test.ts`（RU-11，结构性守护，不含任何 blob id 或提交号）：
  - `src/` 与 `test/` 中只有 `src/agent/utils/Redaction.ts` 定义 `redactDeveloperText`；
  - `src/`、`test/`、`scripts/` 中没有匹配 `/\bredactAt[0-9A-Fa-f]{7}\b/` 的标识符，也没有 `frozenBaselines`、`trackedReplay`、`hiddenSpans`、`legacyFloor`、`applyRedactionFloor`、`MAX_FLOOR_ROUNDS`、`assertNoLegacyRegression`、`frozenRedact`、`exactHidden`；
  - 不存在 `test/fixtures/redaction-baselines/`、`src/agent/utils/redaction/` 目录，也不存在过渡守护文件；
  - `test/fixtures/redaction-history/`、`test/fixtures/redaction-rules/` 中只有 `.json`、`.jsonl`。
- `test/redaction-truncation-producers.test.ts`：调用真实截断函数（第 4.2 节）。
- `test/redaction-module-boundary.test.ts`：依赖方向；只有 `releases.ts` 能扣除、只有 `producer` 谓词能扣硬区间、`pendingDifference` 规则的区间不可被非 D8 谓词扣除（R2）；禁止写法（白名单 grep）。
  - **声明读取边界**（R11，第 3.7 节第 10 项）：`src/agent/utils/redactionEngine/` 中只有 `releases.ts`（D8 后处理）读取 `ProducerDeclarations` 的字段；`engine.ts` 只把 `codeSearchGutter` 这一个布尔量传进分析阶段，不访问其余字段；`MatchContext` 类型不含 `declarations`；只有 `rules/pem.ts` 读取 `PemContext`（`codeSearchGutter`、按形态标出的标注候选行、候选行旁表与分隔登记）。其他文件出现对这些字段的属性访问或类型导入即失败。
  - **定界补并只有一处**（R15）：定界补并的实现只在 `merge.ts`；`render.ts` 不含定界补并（定界吸附）逻辑；防御性的边界吸附（转义单元、代理对）按第 4.4 节第 2 条保留，计数在全部样本上为 0（RU04-E15）；`MappedSpan` 类型不含 `openDelimAt`、`closeDelimAt`，定界信息只来自 `SpanInit.delims` 与稀疏旁表。
- 闸门一致性（R8）：`rules/gate.ts` 的完整形态判定与现行 `WITNESS_GATE_RULES` 在 `witness-gate-rules` 的全部正反例、catalog 与三仓源码上逐例相同；`WITNESS_GATE_POLICY_ID` 不变。
- 词表一致：agent 层词表与 tools 层正则的识别结果一致（两份现行实现之间的一致性，不是新旧对照）。
- 键规则单源：`isSecretLikeKey` 不再出现在 src 中；元数据键规则由 `metadata-keys.json` 数据表断言（第 9.5 节）。
- 声明接线（R7，`test/developer-redactor-declarations.test.ts`）：`PcvNodeEvidenceRecorder.ts` 中 `normalizeSourceRefsForEvidence` 的成功分支登记声明（规范化引用加行号后缀的字面）；未经该分支的同形字符串仍遮；声明回调经 `LoopContext` 传入（加入 `ToolLoopPort` 的 Pick 列表），PCV 经 `createPcvNodeEvidence` 的 ctx 取得；标注登记经 `observations.ts` 的回调。声明稳定（PF-2）：`redact` 得到 `annotationEcho` 时把渲染后的末行登记进同一个 LRU，字段级入口把输出叶子登记为已解析引用；断言对输出再脱敏一次时末行与叶子仍被认作已声明（IR-30）。

### 9.11 现有测试文件的去向

| 时机 | 处理 | 文件或部分 |
|---|---|---|
| RU-03（RU-01 推导完成、RU-02 门禁就位之后） | 删除 | `test/fixtures/redaction-baselines/` 四个副本；`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；导入它们的测试：`redaction-differential-safety`、`redaction-legacy-floor`、`redaction-tracked-replay`、`redaction-floor-fuzz`、`redaction-floor-properties`、`redaction-detectors`、`redaction-source-policy`、`redaction-render`（规划安排，【总控裁定】R22 采纳，前提见表下：后五个文件里不依赖 oracle 的用例测的是窗口内被钉住、不会再变的旧引擎，整文件删除不损失保护；它们的字面量已由 RU-01 采进样本，规则正反例由 RU-05、RU-08 从 src 侧规则表迁成 JSON fixture，渲染期望由 RU-04 在新引擎测试中重写） |
| RU-03 | 改导入 | `redaction-floor-performance`、`redaction-source-policy-performance`：b60a61e 副本改为 src 侧同名导出 |
| RU-03 | 迁移夹具 | `Redaction.test.ts` 的 4 处合成 PEM |
| RU-04 | 新建（新引擎） | `redaction-views`（原追踪重放“结构位置”一节的要求在此重写）、`redaction-engine-core`（原 `redaction-render` 的原子标记、换行放回、D3、`[evidence]` 与 `NN:` 不劣化） |
| RU-09 | 新建 | `redaction-properties`（取代原 `redaction-floor-properties`、`redaction-floor-fuzz` 的性质部分）、`redaction-fuzz`、`redaction-mutation` |
| RU-11 | 删除 | `redaction-source-policy-replay-share`；两份旧性能测试（由第 9.9 节迁移表与新性能门禁取代）；`test/redaction-transition-pin.test.ts`；src 侧 `src/agent/utils/redaction/` 整个目录 |
| RU-11 | 改写 | `Redaction.test.ts` 的 D2 组；`EvidenceLedgerBoundary.test.ts` 新模块清单；以误伤为前提的两个台账测试改注入 |
| 保留 | — | 边界、载体、截断用例；processEvents 消费方测试；`witness-gate-rules`（R8 下不改） |

**RU-03 早删整文件的前提**（R22，【总控裁定】；属 QD-02 的规划安排）：从 RU-02 起到 RU-11 切换为止，基于样本的历史门禁（`test/redaction-history-gate.test.ts`，三个上下文 × 声明）始终对**生产门面**运行。切换之前生产门面就是旧引擎，它被过渡钉住测试按 sha256 固定，所以被删文件原先覆盖的旧引擎行为，在窗口内仍由样本门禁逐位置守住；被删文件中的字面量已由 RU-01 采进样本（第 9.1 节，推导记录逐文件写出采集条数）。保护不降的条件是：RU-02 的门禁在 RU-03 提交之前已经阻塞运行，且 RU-03 的提交同时通过 RU02-H2（当前门面对 E(s, c, ∅) 零违例）与 RU03-H10（钉住）。任一条件不成立，RU-03 只删除依赖 oracle 的用例，保留其余用例，并为它们写带移除条件（RU-11）的豁免。风险登记见第 12 节。

### 9.12 误伤棘轮与归因（恢复已批准设计测试要求 5）

已批准设计阶段 4 测试要求 5 规定“按指纹统计改写行，同时报告 old→new、HEAD→new、上一版→new 三个方向；新增的改写行必须能归到某个已批准检测器的正例”；RED-P5 要求报告 ZE-1 还原的行数。

- **报告**（RU-10，`test/helpers/redactionMisfireRatchet.ts` 加仓外脚本）：在三仓语料上按行指纹统计改写行，给出三个方向——
  - old→new：old 取 v3，逐行指纹由推导时在仓外算出（第 9.2 节第 6 步），不在仓内运行 v3；
  - HEAD→new：RU-10 在临时目录对当前门面运行；
  - 上一版→new：读台账最近一份 `derivation/release-<日期>/` 的三仓逐行指纹；首次发布之前与 HEAD→new 相同。样本上的追加分片不提供这个方向，它只是位置；
  - 另报告 ZE-1、行号栏、标注等各放行谓词还原的行数。
- **归因**（阻塞）：每一条“新增改写行”（new 改写而 HEAD 不改写的行）必须由覆盖它的区间所属规则归因，且该规则的 fixture 有同一形态族的正例，或该行属于第 8.4 节某个 MM 条目的已列形态。不能归因的新增改写行阻塞 RU-11，处理方式是补正例并说明，或修规则。
- **G 越界多遮**：仍只报告，但报告按规则归因，供用户审阅 MM 条目时参考。
- 每次发布由合并脚本把新引擎的三仓逐行指纹与样本级新增位置写入台账 `derivation/release-<日期>/`（第 9.4 节），归因规则不变。

---

## 10. 与现有代码的映射

行号按 HEAD `a2edf10` 核实（2026-10-26）。七份审查报告 U1–U7 基于 `1d03823`；两者之间 `src/agent/runtime/AgentRuntime.ts` 改了 66 行，4 处 stderr 脱敏调用的行号从 U 报告中的 `1133`、`2184`、`2337`、`2381` 漂到 `1141`、`2239`、`2392`、`2436`；`src/agent/runtime/HookSystem.ts` 改了 1 行注释；`src/agent/runtime/toolPipeline/contracts.ts` 改了注释和字段（13 行，`ToolLoopPort` 的行号以本节 `:24` 为准）。引用这三个文件时以本节行号为准，U 报告中的行号需按 HEAD 重查（第 0 节文首的基线说明随之修改）。

### 10.1 源码文件

| 现有文件（HEAD 行数） | 处置与包 | 去向与说明 |
|---|---|---|
| `src/agent/utils/Redaction.ts`（92） | 改造：RU-11 接线；RU-12 增加实例 redactor | 门面签名不变，内部接新引擎；删除 `…WithProvenance` 出口（不在包公开面）。RU-12 新增 `createDeveloperRedactor`（`redact`、`redactSourceRefField`、两类声明登记，第 2.5 节）与 `isSensitiveKeyName`。RU-03 至 RU-11 期间被过渡钉住测试按 sha256 钉住 |
| `src/agent/utils/redaction/frozenBaselines.ts`（639） | RU-11 删除 | v3 冻结副本；历史行为改由回归期望承载。RU-03 之后 test 侧两份旧性能测试暂时改从这里导入，RU-11 与它们一起删除 |
| `src/agent/utils/redaction/trackedReplay.ts`（1,226） | RU-11 删除 | 载体解码、结构载体判定的有用部分（`:49-170`、`:254-319`、`:1075-1226`）在 RU-04 改写进 `text/views.ts` |
| `src/agent/utils/redaction/hiddenSpans.ts`（1,243） | RU-11 删除 | 标记核识别（`:25-35`）并入 `vocabulary.ts`；对齐逻辑全部删除 |
| `src/agent/utils/redaction/legacyFloor.ts`（1,527） | RU-11 删除 | 骨架语义（`:506-515`）并入 `engine.ts`；多轮、级联、版本位全部删除。`applyRedactionFloorWithProvenance`（`:1522`）在 RU-02 至 RU-10 作为当前门面适配器的未知来源入口 |
| `src/agent/utils/redaction/detectors.ts`（2,774） | RU-11 删除；RU-04、RU-05 移植 | T1 规则移入 `rules/format.ts`、`rules/headers.ts`；位置索引移入 `text/lexer.ts`；截断说明改写进 `text/notices.ts`；JSON 校验推广为 `text/jsonShape.ts`。RU-05 的移植差分（新格式族 ⊇ `detectT1Spans`）用一次性 `tmp/` 脚本核对，结论记台账 |
| `src/agent/utils/redaction/render.ts`（835） | RU-11 删除；RU-04 改写 | 保留部分（U2 5.1）进新 `render.ts`；标记表进 `vocabulary.ts` |
| `src/agent/utils/redaction/sourcePolicy.ts`（1,753） | RU-11 删除；RU-08 移植 | 五类扫描器移入 `rules/source.ts`；编排删除。移植差分（新 T3 ⊇ HEAD）同样用一次性 `tmp/` 脚本，结论记台账 |
| `src/agent/evidence/evidenceFileClass.ts`（342） | RU-08 原地改写 `splitNameTokens`；RU-11 移动（QD-26(a)） | 原样移到 `redactionEngine/sourceClass.ts`；导入方 `EvidenceCapture.ts:27`、`EvidenceLedgerStore.ts:64`、`test/evidence-file-class.test.ts:18`、`test/evidence-file-class-tokenizer.test.ts` 同一提交改路径；注释 `src/tools/runtime/handlers/evidence.ts:423`、`EvidenceLedgerStore.ts:470`、`EvidenceCapture.ts:11` 只改文字。`splitNameTokens` 与原正则的逐例等价核对用一次性 `tmp/` 脚本，结论记台账，仓内只留线性锚点与“输入 → 期望”数据表 |
| `src/agent/evidence/witnessGate.ts`（630） | RU-13 改造 | 规则表（`:384-582`，`RULE_TABLE`）删除，`findWitnessGateHit`（`:587`）改调 `rules/gate.ts` 的 `findWitnessFormatHit`；管线、1 MiB 上限、拒绝格式、规则 id 与 `WITNESS_GATE_POLICY_ID`（`:29`，`'evidence-witness-gate-t1-subset-v1'`）都不变（R8）；消除闸门 PEM 正则回溯（等价改写）。RU-03 的投影守卫在 RU-13 之前直接用现行 `findWitnessGateHit` |
| `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts` | RU-11 改造 | `redactLedgerContent`（`:179`）改调内部入口 `redactEvidenceContent(text, {tool, file}, { codeSearchGutter: tool === 'code.search' })`；日志字段 `:179-209`（B9）。`describeContentTransformation` 的调用点（`:265`）在 RU-14 改为直接使用 `append` 返回的变换事实 |
| `src/agent/evidence/EvidenceCapture.ts`（559） | RU-11 导入路径；RU-12 改造；RU-14 小改 | RU-11：`:27` 改导入路径，`:11` 注释改文字。RU-12：新增导出 `formatEvidenceAnnotation(entries)`，返回 `{ text, proxyRanges }`（结构类型，不导入引擎），`appendEvidenceAnnotation`（`:545`）签名不变、改为拼接其 `text`；code.search 拼接 `${m.line}: `（`:320`）不改。RU-14：`/\n+$/`（`:267`）改手写扫描（Q7） |
| `src/agent/evidence/EvidenceLedgerStore.ts` | RU-11 导入路径；RU-14 小改 | RU-11：`:64` 改导入路径，`:470` 注释改文字。RU-14：`append` 返回变换事实，`describeContentTransformation`（`:489`）不再二次脱敏；`#transform` 顺序不变；`stats()`（`:579`）视核实结果修 |
| `src/agent/evidence/EvidenceCollector.ts` | RU-14 小改 | Q7 两处正则 `SEARCH_OUTPUT_LINE_RE`（`:186`）、`FINDING_REF_RE`（`:198`）改手写；`citedRanges`（`:720` 一带）、`#addCodeSnippet` 视核实结果修 |
| `src/agent/runtime/LoopContext.ts`（310） | RU-12 小改 | `LoopContextConfig`（`:74`）与 `LoopContext` 类（`:101`）各加可选的 `declareEvidenceAnnotation`、`declareResolvedSourceRef`；对 `ProducerAnnotationLine` 只做 `import type`（按 `config/layer-contract.json` 的 `typeOnlyImportsExempt` 不构成运行时边）。上一版漏列此文件 |
| `src/agent/runtime/toolPipeline/contracts.ts`（91） | RU-12 小改 | 两个回调名加进 `ToolLoopPort`（`:24`）的 `Pick` 列表；不新增导入 |
| `src/agent/runtime/toolPipeline/observations.ts`（95） | RU-12 小改 | `:44`、`:52` 两处追加标注后调用 `ctx.loopCtx.declareEvidenceAnnotation?.(formatEvidenceAnnotation(entries))`；`formatEvidenceAnnotation` 与已导入的 `appendEvidenceAnnotation` 同模块，不新增导入边 |
| `src/agent/runtime/processEvents.ts`（575） | RU-12 改造 | 投影函数注入实例 redactor（现调用点 `:90`、`:145`、`:175`、`:393`、`:403`、`:413`、`:431`、`:494`）；`isSecretLikeKey`（`:563`）改为 `isSensitiveKeyName(key, 'metadata')`；`stringifyDeveloperData`（`:485`）紧凑序列化；`sanitizeDeveloperData` 深度上限 64 与字段级分支 `SOURCE_REF_FIELD_NAMES = {sourceRefs, evidencePaths, outputSourceRefs}` 走 `redactSourceRefField`；`tool_end` error 走 redactor（D11） |
| `src/agent/runtime/AgentRuntime.ts`（3,387） | RU-12 小改 | 持有 `DeveloperRedactor`；构造 LoopContext 时注入两个声明回调；4 处 stderr（`:1141`、`:2239`、`:2392`、`:2436`）改用实例 redactor |
| `src/agent/runtime/PcvNodeEvidenceRecorder.ts`（2,571） | RU-12 小改 | `isSecretLikeKey` 副本（`:2569`，调用点 `:2352` 在 `collectSourceRefs` 内，只做递归收集）改为 `isSensitiveKeyName(key, 'metadata')`。sourceRef 声明落点（修正上一版指向 `:2352` 的错误）：`createPcvNodeEvidence(ctx: LoopContext)`（`:366`）把 `ctx.declareResolvedSourceRef` 存入以 evidence 为键的 `WeakMap`，做法同 `PCV_SOURCE_REF_INDEX`（`:335`，`:462` 挂上）；克隆时复制（同 `:2454`–`:2457`）；`normalizeSourceRefsForEvidence`（`:1941`）的成功分支 `:1957`（`normalized.status === 'active' && normalized.normalizedRef`）调用回调，声明字面为 `:1962` 推入的 `${normalized.normalizedRef}${parsed.lineSuffix}`。全部调用点（`:463`、`:602`、`:668`、`:710`、`:882`、`:902`、`:1541`、`:1576` 等）都经这一函数，一处接线覆盖全部。上一版“核实无解析就不启用 `rel.source-ref`”的条件分支删除 |
| `src/agent/runtime/HookSystem.ts`（394） | RU-12 小改 | 可选注入 redactor；缺省仍用门面（`:285`） |
| 新增 `src/agent/utils/redactionEngine/*` | RU-04 至 RU-09、RU-13 新增 | 第 2.2 节；`text/producerBytes.ts` 由 `engine.ts`（构造 `PemContext` 的候选行）、`rules/pem.ts`（行号栏透明前缀）与 `releases.ts`（D8 释放位置）共同导入。按 R11 PEM 不读声明后它仍然需要：PEM 跳过、候选行旁表与 D8 释放的位置必须由同一个只看文本的函数判定，才能逐字相同（INV-04 (e2)）；边界测试允许这一条依赖 |
| 新增 `scripts/redaction-expectations-monotonic.mjs` | RU-02 新增 | 期望跨提交单调的提交把关脚本（用 git，不进 vitest，第 9.4 节） |
| `.github/workflows/ci.yml` | RU-02 小改；RU-09 新增夜间工作流 | 现行 `ci.yml` 没有 `fetch-depth` 设置，也没有定时任务（【总控裁定】R25）。RU-02 调用单调脚本并为 checkout 设 `fetch-depth: 2`；RU-09 新增 `.github/workflows/redaction-nightly-fuzz.yml`（夜间轮换种子约 50 万例，第 9.7 节）。GitHub 侧容量与权限本地无法核实，是否启用夜间工作流【待确认 QD-34】，默认启用；不启用时轮换种子在提交把关时本地运行 |

### 10.2 已落地提交与暂停补丁的吸收

| 提交或补丁 | 内容 | 本设计中的去向 |
|---|---|---|
| `e6ce049`（10-22）T1 格式层接入底线 | `detectors.ts` 2,774 行与 `redaction-detectors.test.ts` 1,763 行；`credentialGrammar.ts`；底线接线 | **规则全部吸收**（RU-05）：14 条移植进 `fmt.*`、`hdr.*`，修 L01、L03–L08、P1，补 `authorization =`、头名任意前缀、跨行形态 X/Y（R4 归并）；正反例迁成 JSON fixture；`credentialGrammar.ts` 冻结输出并作为 G 生成器保留。**底线接线删除**（RU-11）。`redaction-detectors.test.ts` 在 RU-03 删除（第 9.11 节） |
| `bf72957`（10-22）来源策略追加 T3 | `sourcePolicy.ts` 1,753 行；台账 authority 接线；EvidenceLedgerStore 上下文；三个测试文件 | **规则吸收**进 `src.*` 并补修（RU-08）；**台账接线保留**（`redactLedgerContent` 与 `EvidenceRedactionContext` 不变，只换内部实现）；`redaction-source-policy` 的规则表、分类、矩阵迁成 fixture，原测试在 RU-03 删除；`replay-share` 测试与两份性能测试在 RU-11 删除，性能形态按第 9.9 节迁移表并入第 6.4 节清单；编排删除 |
| 暂停补丁 `RED-P4c-paused.*`（`pemStateMachine.ts`、`pemGrammar.ts`） | 单一 PEM 状态机 6 子句，停在第一轮返工 | **采纳并返工**为 `rules/pem.ts`（RU-07）：END 行号索引加单调指针、逻辑行游标；非 JSON 字面转义换行经 `PemContext.markSeparator` 登记为分隔记号、渲染原样放回；(e2) 行号栏跳过与标注候选行旁表；标记分配满足再入引理（行片渲染）；`pem.block-cover` 用自身文法定义，v3 R13 只作来源备注，按 DB-08、DB-18a/b/c 子项分支；`pemGrammar.ts` 并入 G，并作为幂等测试语料 |
| 暂停补丁 `RED-P4e3-paused.*` | T3 三条修补 | RU-08 审阅后吸收进 `src.*` |
| 暂停补丁 `RED-P4a3-paused.*` | 解码限定在字面量区域内 | RU-04 修法并入 `text/views.ts` |
| `2729487`（10-19）fresh 条目回读原文、台账加固 | 方案 C 回读、HMAC 原文摘要、`evidenceFileClass.ts` | **不受影响**：回读与摘要按原文计算；`evidenceFileClass.ts` 移动（QD-26(a)）；`evidence-ledger-readback.test.ts` 中以误伤为前提的样本在 RU-11 改注入确定性 redactor |
| `78c3e89`（10-22）同一 runtime 内共享原文摘要 | 跨 reactloop 共享摘要 | **不受影响**；它决定了 B1 的 stale 范围；`agent-runtime-internal-cleanup.test.ts` 的 `PEM_BEFORE` 在 RU-11 改注入 |
| `b4ace47`（10-20）逐字节见证 profile | `witnessGate.ts`、见证 profile、零变换 | **profile 与零变换保留**；闸门规则表改由 `rules/gate.ts` 提供（RU-13），`gateParams` 缺省值逐项抄录现行参数，策略 id 不变（R8） |
| `26a3a2b`（10-21）单行 PEM 累积要求列分割 base64 形态 | `witnessGate.ts` 加 `witness-gate-rules.test.ts` | **形态要求逐字保留**在 `gateParams` 与 `gate-params.json` 中；`witness-gate-rules.test.ts` 不改且通过（R8） |
| `d0462bf`（10-20）零回退底线、`dbc078f`（10-21）冻结 v3 与追踪重放渲染、`125a125`（10-22）按载体层级计换行 | 多版本机制 | **机制删除**：test 侧四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` 在 RU-03 删除（R9）；src 侧在 RU-11 删除。有用约束吸收：按载体层级计结构换行（`views.ts`，层级公式见第 4.4 节）、D3 阶段 4 子项、RED-P4a2/P4a4 的收紧；`dbc078f` 复查遗留第 1 条（未闭合空值零宽标记）与第 2 条（转义换行规范化重出）按【总控裁定】执行 |

### 10.3 测试与夹具

时机与清单以第 9.11 节为准，这里只列文件层面的进出：

- **RU-03 删除**（R9，在 RU-01 推导完成、RU-02 门禁就位之后；整文件早删按【总控裁定】R22，前提是样本历史门禁在窗口内始终对生产门面运行，见第 9.11 节）：`test/fixtures/redaction-baselines/` 四个副本；`test/fixtures/redaction-catalog/trackedReplay.ts`、`legacyRegressionOracle.ts`；只与它们对照的旧测试（第 9.11 节列名）。两份旧性能测试延到 RU-11 删除，RU-03 起改从 src 侧 `frozenBaselines` 导入。
- **保留并冻结输出**：`test/fixtures/redaction-catalog/catalog.json`、`fuzzCorpus.ts`、`credentialGrammar.ts`（生成输入，不是脱敏行为；由 `inputsDigest` 锁定）。
- **新增**：`test/fixtures/redaction-history/`（`manifest.json`、`base-*.jsonl`、`append-*.jsonl`、`approved-differences.json`）、`test/redaction-history-data.test.ts`（`BASE_SHARD_SHA256` 常量）、`test/redaction-history-gate.test.ts` 与 `test/helpers/redactionHistory.ts`、`test/redaction-transition-pin.test.ts`（RU-03 建、RU-11 删）、`test/redaction-fixture-projection-guard.test.ts`、`test/fixtures/redaction-pem/*.json`（只来自 `test/Redaction.test.ts` 的 4 处）、`test/fixtures/redaction-rules/*.json`（含 `gate-params.json`、`metadata-keys.json`、`fuzz-regressions.json`、`known-leaks.json`）、`test/redaction-engine-memory-performance.test.ts`、`test/redaction-fuzz.test.ts`、`test/redaction-no-legacy.test.ts`（RU-11）。
- **不再创建**：上一版的 `head-failclosed.jsonl` 与 `approved-differences.lock.json`（R1）。
- **仓外，不入库**：推导、剔除、发布合并、联表、移植差分与等价核对脚本放 `tmp/` 下，脚本与运行记录复制到台账 `derivation/`。

---

## 11. 实施拆包

本节改用迁移计划的包编号 RU-01 至 RU-15，用户门写作 Gate-0（实施前裁定）与 Gate-1（切换前逐条批准）（R9）。验收锚点一律带包号前缀，例如 `RU04-E1`，避免与契约 K、风险 RK、历史规则 R、对抗形态 S 等编号混淆。上一版包号的对照：RU-D0 → Gate-0；RU-0 → RU-01、RU-02、RU-03；RU-1 → RU-04；RU-2 → RU-05；RU-3 → RU-06；RU-4 → RU-07；RU-5 → RU-08；新增 RU-09；RU-6 → RU-10 与 RU-11；RU-7 → RU-12；RU-8 → RU-13；RU-10 → RU-14；RU-11 → RU-15。正文其他各节引用包号时一律按本节。

**总前提**：

- 每个包都在 AlembicAgent 主检出的 `main` 上直接开发提交，只改本仓。
- 按仓库规则：TypeScript、Node 24、ESM、Biome；`catch (err: unknown)` 加类型守卫；不用 `as any`；只抛 `Error`；花括号必需；尽量多写简体中文注释；每个分叉、降级、跳过都要有诊断；外部输入、AI 输出、工具结果先验证或归一；不依赖真实 API key；合成秘密一律含 `SYNTHETIC`。
- 每个包开工前读父级与本仓 CLAUDE.md、状态根、本设计与迁移计划对应小节；开工前和提交前核对工作树，不回退其他窗口的改动。
- 回填须写明完成范围、提交 hash、验证命令与结果、遗留风险、下一步建议。
- 验收锚点一律用确定性口径（步数、计数、逐字比对），墙钟只作隔离辅助。每条锚点先写成 RED 测试或探针，并先对现行门面运行同一断言，能在现行门面上失败的写成对照。
- **仓内不留新旧判定类 oracle 测试**（R1）：移植差分（RU05-F5、RU08-S6）、`splitNameTokens` 与原正则逐例等价（RU08-S7）、块覆盖文法与 v3 R13 区间核对（RU07-P7）、闸门新旧判定全量等价（RU13-G6）都用一次性 `tmp/` 脚本完成，结论记台账；仓内只留“输入 → 期望”数据表与规则正反例。测试端独立重写的放行谓词是当前规格的第二份实现，不是旧版本，保留。
- vitest 测试不得调用 git；需要 git 的核对只在仓外脚本或提交把关脚本里做。

**Gate-0 最低依赖**（QD-26(c)；全部裁定最好，下表是各包开工的最低集合。第一轮核查 V8 补了 QD-10、QD-11 与 QD-27 子项，第三轮去重并补 QD-13、QD-19、QD-25、QD-30、QD-31 与新增的 QD-33、QD-34）：

| 包 | 必须先裁定 | 未裁定时的实现 |
|---|---|---|
| RU-01、RU-02 | QD-01（按 R1 的期望口径）、QD-03（测试要求替代）、QD-04（必遮项口径）、QD-05、QD-06 | 不开工。单调把关脚本按【总控裁定】R21 实现“回退切换”受限删除；QD-32 被推翻时同一包去掉这一例外 |
| RU-03 | QD-02（过渡窗口，含 R22 整文件早删的前提） | 不开工 |
| RU-04 | QD-02、QD-07、QD-08、QD-09（含 PEM 族段按逻辑行切片）、QD-10、QD-11；QD-27 中的 DB-17a–e；QD-29 中 DB-10、DA-03 的处理方式 | QD-02、QD-07、QD-08、QD-09 未裁定不开工（QD-02：RU-03 是前置包，且 RU-04 起 src 内并存未接线的新引擎，正是 QD-02 所说的窗口）；QD-10 按保留；QD-11 未裁定时文末不作切点；DB-17 子项按待决（归属规则保留）；DB-10、DA-03 按“分列位置的确认”处理 |
| RU-05 | QD-13（PF-1）、QD-18（JWE）、QD-19（占位凭据）、QD-20（闸门并表）、QD-21（闸门扩展）、QD-31（字符口径）；QD-27 中的 DB-03、DB-17c、DB-17d | `fmt.openai-key` 不加左边界；PF-1 未采纳时该形态列为残余类 IZ-4；占位按 QD-19 选项 A（【总控裁定】R12）；JWE 不启用；QD-20 未裁定时 `gate-params.json` 照抄现行参数、只建数据表，不改 `witnessGate.ts`（并表在 RU-13）；闸门扩展一律不做；字符口径按 R18 |
| RU-06 | QD-14、QD-15、QD-16、QD-17、QD-19、QD-31、QD-33（尖括号计入深度）；QD-27 中的 DA-01、DB-01、DB-02、DB-04、DB-05、DB-06a–c、DB-07、DB-09、DB-17a、DB-17b | 未批准的放行不进表（DB-01、DB-07 未获批时行号栏随悬空值的软区间遮，R20）；未批准的“引擎不产出”项保留补充规则；多遮候选不启用；QD-16 按选项 A；尖括号按 R16 计入深度；字符口径按 R18 |
| RU-07 | QD-18 的 PEM 候选、QD-23、QD-30（(e2) 候选行旁表）、QD-31（PEM 逻辑行按 `physicalLineEnd`）；QD-27 中的 DB-08、DB-18a、DB-18b、DB-18c、DB-19 | `pem.block-cover` 四个分支全保留；候选不启用；(e2) 按 R11 的候选行旁表实现；DB-19 未获批时块覆盖区间之外被吞的分隔记号不放回（残余类 IZ-1 保留） |
| RU-08 | QD-06、QD-31（来源层“到行尾”只认 `\n` 的局部例外）；QD-27 中的 DB-17e | V6-3 只在 terminal、secret-bearing 断言；DB-17e 归属规则保留；`src.terminal-env` 行首前缀与 `src.secret-bearing-every-value` 的“到行尾”按 T3 只认 `\n`，其余按 `physicalLineEnd`（R29） |
| RU-09 | QD-34（夜间工作流，可后裁） | 按默认启用实现定时工作流；推翻时删除该工作流，轮换种子改在提交把关时本地运行 |
| RU-11 | QD-05、QD-24(a)、QD-24(b)、QD-26(a)、QD-28、QD-29，以及 Gate-1 | 不开工 |
| RU-12 | QD-12、QD-22、QD-25、QD-26(b) | QD-12、QD-22、QD-26(b) 未裁定不开工；QD-25 未裁定时 `rel.source-ref` 不实施（只会多遮），其余部分照常；裁定维持时字段级可扣硬区间、批准清单写入 DF-04 条目（【总控裁定】R17），推翻时改为只扣软区间 |
| RU-13 | QD-20（并表）、QD-21 | QD-20 未裁定不开工；QD-21 未裁定时按不扩展实现（R8） |
| RU-14 | QD-26(b) | 不开工 |
| RU-15 | QD-01、QD-32 | 不开工 |

**顺序**：

```
Gate-0 ─► RU-01 ─► RU-02 ─► RU-03 ─► RU-04 ─┬─► RU-05 ─► RU-06 ─┐
                                            ├─► RU-07 ──────────┤
                                            └─► RU-08 ──────────┴─► RU-09 ─► RU-10 ─► Gate-1 ─► RU-11 ─┬─► RU-12 ─► RU-14 ─┐
                                                                                                         └─► RU-13 ───────────┴─► RU-15
```

RU-03 改为在 RU-02 之后串行：它删除的 test 侧冻结副本是 RU-01 推导与 RU-02 门禁自检之前仍要用的。族包不改 `rules/table.ts`，由 RU-09 统一登记（迁移计划 §2.3），所以 RU-05、RU-07、RU-08 可并行；RU-06 依赖 RU-05 导出的凭据文法。

### 各包内容与验收锚点

锚点写法：`编号：声明 → 探针 → 期望`。

**RU-01　一次性推导历史回归期望**（数据入库，脚本在 `tmp/` 不入库）

- 内容：按第 9.2 节推导，产出两份结果——台账归属全量（版本位、`fc`、`cascade`、逐版本输出、提交号与 blob id）与仓内投影（基线分片的 `mask`、`maskTerminal` 增量、`maskSecret` 增量）。投影规则直接按第 9.2 节第 3 步：对每个上下文 c 求 B_c(s) = V(s) ∪ (H_c(s) ∖ K_c(s))（含 T3 来源、c 下的级联位置、未排除的 `fc`；`fc` 只在 QD-05 采纳且属已知形态时排除），`mask` = B_unknown，`maskTerminal` = B_terminal ∖ mask，`maskSecret` = B_secret-bearing ∖ mask。`requiredMask` 按第 9.3 节展开（24 个共有缺口加 N-L15a、N-L15b、N-RENDER1，格式层 D 组 PR-D1 至 PR-D6 中四版不都遮的条目，YAML 的 Y-BLOCK、Y-NEST、Y-SEQ，带前缀 PEM 按判据选取）。确认块覆盖区间内放回的字面转义换行与 XML 字符引用不在 `mask` 中（INV-13）。
- `RU01-H1`：台账中的四个 blob id → 仓外 `git rev-parse` → 逐一相等（推导自检，结果入台账）。
- `RU01-H3`：`test/fixtures/redaction-history/` → 守护测试 → 只有 `.json`、`.jsonl`。
- `RU01-H4`：推导跑两遍 → 分片 sha256 → 相同。
- `RU01-H6`：合成值守护 → 夹具 → 通过。
- `RU01-H8`（本包 RED）：manifest 与分片 → 数据守护 → 三个上下文字段齐全、区间合法有序、基线分片 sha256 等于测试源码常量 `BASE_SHARD_SHA256`、`requiredMask` 每个 id 与 `selectors.resolvedIds` 都存在。
- `RU01-A1`：推导自检 (a)–(h) → 全部样本 → (a)–(e)、(g) 零差异；(f) 分列统计、(h) 增量位置归类无例外，两者计数写台账（输出写台账）。
- `RU01-A2`：(f) 分列统计 → 已知形态对照 → 未知形态留在期望里，并逐样本列入 Gate-1 差异报告。
- `RU01-A3`：样本总数 → 不少于 169,573；体积写回填。

**RU-02　历史门禁（当前门面）与批准清单骨架**

- 内容：门禁按（上下文 × 声明）判定 E(s, c, d)；当前门面适配器用 `applyRedactionFloorWithProvenance`（未知来源）与 `redactDeveloperTextInContextWithProvenance`（带上下文）；建空批准清单与空追加分片；单调把关脚本 `scripts/redaction-expectations-monotonic.mjs` 与 CI 调用（`fetch-depth: 2`）。
- `RU02-H2`：当前门面 → 底线层 → 三个上下文 E(s, c, ∅) 零违例。
- `RU02-H9`：门禁自检五项（故意泄漏的适配器、改写基线字节、清单外的 visible 区间、遮住一个 visible 区间、标记子串不误报）→ 门禁 → 各自报出或不误报。
- `RU02-A2`：当前门面 → 结构层（幂等、换行、词表、报告）→ 全部样本通过。
- `RU02-A3`：单调把关脚本 → 构造的“改基线”“截追加分片”“无 decisionRef 放宽 visible”三种提交 → 全部被拒；构造的“回退切换 <切换提交>”提交（删掉的追加分片行恰为切换之后新增的行）→ 放行，多删或少删一行、`<切换提交>` 不是 `HEAD^` 的祖先 → 被拒（R21，第 9.4 节）。

**RU-03　R9 早删、过渡钉住、投影守卫**

- 内容：删除 test 侧四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` 及只与它们对照的旧测试（清单见第 9.11 节）；两份旧性能测试改从 src 侧导入、延到 RU-11 删除；新增过渡钉住测试；投影守卫用现行 `findWitnessGateHit`，没有豁免清单；只迁移 `test/Redaction.test.ts` 的 4 处合成 PEM。
- `RU03-H5`：投影守卫 → `src/`、`test/`、`scripts/` → 零命中、无豁免；RED 为 HEAD 上 5 个文件 11 处闸门命中。
- `RU03-H7`：生成器 → `inputsDigest` → 不变。
- `RU03-H10`：`test/redaction-transition-pin.test.ts` → `src/agent/utils/redaction/*.ts` 与门面的 sha256 → 等于常量。
- `RU03-H11`：test 侧冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts` → 文件系统 → 不存在；两份旧性能测试的导入指向 src 侧。
- `RU03-A1`：迁移的 `Redaction.test.ts` → 断言条数与覆盖 → 与迁移前相同。
- `RU03-A2`（R22 早删前提）：RU-03 提交 → RU02-H2（当前门面对 E(s, c, ∅) 零违例）与 RU03-H10（钉住）→ 同时通过，且 RU-02 门禁在本提交之前已阻塞运行；不成立时本包只删依赖 oracle 的用例（第 9.11 节）。

**RU-04　新引擎核心（不接线）**

- 内容：`vocabulary`、`types`、`text/*`（含 `jsonShape` 三类子串、`producerBytes`、`notices`）、后序视图与逐层上映、统一截断与 `overrun` 归属机制、`literal-interior`、三层收集器与 1 字节元数据、定界补并、`releases` 框架与 DF 条目、D8 后处理与候选行旁表、`merge`、`render`（行片、两条层级公式、分隔放回、边界吸附）、`report`、`meter`、`engine`（`analyze`/`finish`）、`rules/{types,table}`（只含测试规则）；故障注入接缝；过渡守护；第 4.7 节三条守护测试与 tools 层词表一致性测试。
- 本包 RED：`{"a":"password=","b":"x"}` 在现行门面上输出非法 JSON，新引擎核心（测试规则、不带补充规则）输出合法 JSON；`S1`、`S7` 步数在现行门面上超线性。
- `RU04-E1`：`S1`、`S2`、`S7`（带秘密前缀）、`'"x\\n"'.repeat(k)` → 步数 → 三档线性，`steps/n ≤ K(D_eff)`。
- `RU04-E2`：8 层嵌套 → 渲染 → 换行守恒；L0 至 L8 逐层 JSON 合法；第 9 层区域内侧写 `[redacted-nested-value]`、定界保留（`literal-interior`）；`maxViewDepth = 9`。
- `RU04-E3`：故障注入四项 → 引擎 → 骨架且不抛。
- `RU04-E4`：`markerCoreLengthAt` → 7 个标记 → 全部原子识别。
- `RU04-E5`：单引号键的 wrapped → 渲染 → 照抄原文反斜杠数，无反斜杠时写 `'`。
- `RU04-E6`：第 6.4 节载体族与 E10、E11 形态的 16 倍档 → 内存门禁 → ≤ 102 字节/字符（R14 重算）；E10、E11 → 确定性计数 → 输出长度 ≤ 15n + 16，输出与 n 之比（预期约 11.5、5.5）写进测试报告，不作阈值。
- `RU04-E7`：边界测试 → 依赖方向、过渡守护、声明读取边界（只有 `releases.ts` 读 `ProducerDeclarations`，只有 `rules/pem.ts` 读 `PemContext`）→ 通过。
- `RU04-E8`：三重 `JSON.stringify` 嵌套 → 引擎 → 无 `depth-exceeded`、无整段 nested-value。
- `RU04-E9`：区间映射 → 步数 → ≤ c·(Σ\|V\| + D_eff·U)。
- `RU04-E10`：嵌套 1–4 层载体 → 渲染 → 结构换行写 2^(d−1) 个反斜杠，wrapped 引号写 (2^d − 1) 个反斜杠（d 为键所在层级），逐层 `JSON.parse` 合法（IR-13、IR-14）。
- `RU04-E11`：`{"stdout":"cfg = {\"password\": [1, 2"}`、第一轮核查的三个两层嵌套输入、`data: {…}`、`resp={…}` 嵌入片段 → 新引擎（测试规则，不带补充规则）→ 各层合法，且只遮秘密。
- `RU04-E12`：`{"stdout":"{\"password\": 12345678}"}`、第 2 层同形、`{"stdout":"{\\'password\\': 12345678}"}` → 原文视图与子视图各自产出 → 反斜杠数相同（wrapped 层级唯一）。
- `RU04-E13`：测试规则带 `overrun` 标签 → 子项待决时产出被截掉的部分、获批（删除归属规则）后不产出 → 补充命中 ⊆ 判据成立的样本。
- `RU04-E14`：`'"\\\\"'.repeat(k)` 等形态 → 视图侧存储计数 → 位置元素 ≤ \|V\|，截断事件 ≤ n。
- `RU04-E15`：IR-19、IR-20 → 定界补并 → 两遍相同；全部样本与模糊语料 → 边界吸附计数 → 0。
- `RU04-E16`：第 4.7 节三条守护（词表封闭、标记来源唯一、引擎源码中的标记字面量都属于词表）与 agent 层词表和 tools 层正则的识别一致性 → 通过。
- `RU04-A1`：截断生产者测试 → 第 4.2 节十类说明 → 全部识别为切点；`[3 lines omitted; password=SYNTH]` 中的说明不从任何区间扣除。
- `RU04-A2`：DF 谓词 → 测试端独立谓词 → 全部样本上判定一致。
- `RU04-A3`：签名 smoke → 15 个出口、415 个绑定。
- `RU04-A4`：候选行旁表 → 未登记、已登记两种声明 → 未登记时并回硬段、已登记时丢弃且只放行 `proxyRanges`；同一文本 `analyze` 结果与声明无关；`MatchContext` 上没有任何声明字段（R11）。

**RU-05　格式层**（`rules/format.ts`、`rules/headers.ts`）

- 内容：数据驱动前缀 token（PF-1【待确认 QD-13】）；`fmt.openai-key` 遮蔽不加左边界（DB-03 待决）；`gate-params.json` 从现行 `witnessGate.ts` 一次性抄录（R8）；`hdr.authorization` 头名为任何以 `authorization` 结尾的键、键字面量局部候选、键后可选不配对闭引号、跨行形态 X/Y、凭据 `token-run` 含 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>` 占位组（方案词可见、占位硬遮，QD-19 选项 A，【总控裁定】R12），导出 `authValueLayout`、`authCredentialAt`、`AUTH_SCHEME_WORDS`；`hdr.cookie`、`hdr.url-userinfo`、`hdr.azure-sas`；转义单元；DB-17c、DB-17d 的 `overrun` 标签与归属规则 `hdr.url-userinfo.retain-overrun`、`hdr.authorization.retain-overrun`；fixture 与族内参数变异。
- `RU05-F1`：四类生产方截断 → 生产者测试加本族引擎 → 秘密不存活。
- `RU05-F2`：L03、L04、L05b、L06、L07、L08、L12f；`authorization = Basic`、`HTTP_AUTHORIZATION=Basic`；`UPSTREAM_AUTHORIZATION` 等六个头名前缀；`Authorization:` 后接 U+00A0；`Authorization: Basic\nCookie: sid=…`、`Authorization: Basic\nX-Request-Id: 42`（下一行只遮头名）；`## Authorization:\n\nRequests…`、OpenAPI `securitySchemes` 的 `authorization:` 子键（不硬遮下文）；`Authorization: Token\nSYNTH…`、Digest 跨行参数；`Bearer {{token}}`、`<…>`、`$X`、`${X}`、`$(…)`、`***`；`Bearer "abc` 未闭合 → 本族引擎 → 按第 3.4.3 节遮住或不遮。
- `RU05-F3`：T1 原有正反例 → fixture 校验 → 通过。
- `RU05-F4`：第 6.4 节 D 族（含迁移表中归 D 族的旧性能形态）→ 步数 → 三档线性。
- `RU05-F5`（台账）：一次性 `tmp/` 脚本 → catalog、G、src 语料上本族区间 ⊇ 现行 `detectT1Spans` → 差异只出现在设计列明条目，结论记台账。
- `RU05-F7`：Set-Cookie 逗号折叠 → 本族引擎 → 每个 cookie 第一对值遮住。
- `RU05-F8`：规则表闸门子集 → `gate-params.json` → 逐项相等；`task-scheduler-module`、`risk-assessment-v2` → 闸门 → 不命中。
- `RU05-F9`：DB-17c、DB-17d 的例输入（`["https://u:${X:-y", "b"]`、`["Authorization: Bearer ${X", "b}"]` 等）→ 子项待决时与历史同遮；删除归属规则后输出合法 JSON。
- `RU05-F10`（PF-1 采纳时）：IR-21 → 两遍 → 相同。
- `RU05-F6`（`[3 lines omitted; password=SYNTH]` 全表遮住）移到 RU-09。

**RU-06　关键字与赋值层**（`rules/keys.ts`、`rules/assignment.ts`、`releases.ts`）

- 内容：键词典与键提取（局部候选、不配对闭引号、头名同口径）；分隔符（键与分隔符跨行时跳过编号连续的行号栏）；值文法（转义单元化的裸值 E、YAML 块指示符优先于运算符前导值、容器续串为 E、反引号只在同一行内、定界登记）；悬空键（分支 1 只用于冒号且键前无语句关键字，YAML 内层跳过只限走分支 1 的候选；分支 2 从行号栏起点（含行首水平空白）到值末尾产出一个软区间，R20；JSON 键在成员值上按值文法求值，R26）；类型标注赋值（语句终点尖括号计入深度，【总控裁定】R16，第 3.5.6 节）；命令行；补充规则 `kv.sep.retain`、`kv.dangling.retain`，以及 DB-17a、DB-17b 的 `overrun` 标签与归属规则 `kv.retain-literal-overrun`；`rel.auth-scheme` 默认词表；Gate-0 获批的 DA、DB 谓词入表，批准清单同包写入条目（`decisionRef`，visible 暂空，RU-11 物化）。
- `RU06-K1`：L-01、L-02、L-06、L-13、L-14、L-15（只用关键字族断言值被遮）、V5-1、L11a、L12a、L12d、V2-1..3、V6-1、V6-2、V6-4 → 本族引擎 → 遮住。
- `RU06-K2`：`\'` 载体（unknown、terminal）→ 遮住。
- `RU06-K3`：PAIR 集 → 泄漏一侧（本族）→ 全部遮住；全表复验在 RU-09。
- `RU06-K4`：裸值 E ⊇ v0 ∪ v2 串；`export PASSWORD=abc\ def`、`password=abc\,def`、`abc\<TAB>def`、`\\` 加空格 → 一次遮全且两遍相同。
- `RU06-K5`：第 6.4 节 B 族（含 sweep 确切形态与迁移表中归 B 族的旧性能形态）→ 步数 → 线性。
- `RU06-K6`：跳过判据变异体（键位置）→ V5-1 样本 → 被杀死。
- `RU06-K7`：`Token:\nabcdefgh1234`；YAML 块与嵌套；内层块标量 `k: hello SYNTH`；`password:\n  token:\nabcdefgh1234SYNTH` 及其行号栏变体；`password:\n  token:\n  hunter2SYNTHkey: x`；`other: SYNTHval`；`password: |-`、`>2`、`|2-`、`| # note`；空块指示符 → 本族引擎 → 按第 3.5.5 节遮住（指示符由补充规则维持）。
- `RU06-K8`：`PWD=/home/x`（未知来源）、`if (token == "x")` → 不遮。
- `RU06-K9`：L10a、L12b、L12c → 遮住。
- `RU06-K10`：`const password\n  = "SYNTH"`、`password\n= SYNTH`、`{"password": "SYNTH"}`；键后不配对闭引号四例；键字面量局部候选三例；Unicode 空白四例（含 `token:` 后接 U+2028 再接值：同一行，不算悬空，R18）；`10: const password\n11:   = "x"` → 遮住。
- `RU06-K11`：IR-15 至 IR-24（含 DB-01、DB-07 获批与未获批，`Authorization:\n  Bearer x`，`Bearer "x"`，`password="abc token='x" rest' tail` 及转义引号同形，`- ` 项序列两行，`5: token:\n6: v`：DB-01、DB-07 未获批时第一遍为 `5: token:\n[redacted]`、获批时为 `5: token:\n6: [redacted]`）→ 两遍 → 相同。
- `RU06-K12`：`Authorization: Bearer x` → `Bearer` 可见；`rel.auth-scheme` 默认词表 → 全部样本在 unknown、terminal、secret-bearing 三个上下文下 → 释放的 E(s, c, ∅) 位置为零；引号值探针 `Authorization: Bearer "SYNTHETICtok123"` → 两遍 → 第一遍 `Authorization: Bearer "[redacted-token]"`，第二遍凭据判为 `quoted`、输出不变（第 3.8 节）。
- `RU06-K13`：`const password =\n    fetch(\n      url,\n    );` → 只遮 `fetch(`；`if`、`elif`、`while`、`class`、`with`、`case` 六例 → 走分支 2，与 HEAD 同位。
- `RU06-K14`（R16，【待确认 QD-33】）：`let token: Record<string, string> = SYNTH;`、`Array<Array<string>>` 类型、`{ a: string; b: number }` 类型、`Token | undefined` 联合类型、`function f(token: string = SYNTH)` 默认参数 → 本族引擎 → `SYNTH` 全部遮住；不配对 `<`（`let token: T = a < b, c = SYNTH;`）→ 从值遮到物理行尾；含 `=>`、`->`、`<=`、`>=` 的例 → 不计入深度。
- `RU06-K15`：`{\n  "password":\n    12345678\n}`、`{\n  "password":\n    "SYNTHETICpw"\n}` 及其 `JSON.stringify` 嵌套 → 值遮住且各层合法。
- `RU06-K16`：DB-17a、DB-17b 的例输入 → 子项待决时与历史同遮；删除归属规则后合法。
- `RU06-A2`：INV-14 → 本族与格式族组合引擎、全部样本与 G → `rel.auth-scheme` 生效时其后凭据被硬遮或为标记核。
- `RU06-A3`：每条补充规则的每个子项 → 分支消融 → 出现历史门禁违例；`password := "SYNTHETICq"`、`'password' => 'SYNTHETICr'` 在 `rel.ze1` 在表时仍遮 `=`、`>`（R2）。
- `RU06-A4`：元数据模式 → `metadata-keys.json` 数据表 → 逐例相同。

**RU-07　PEM**（`rules/pem.ts`）

- 内容：暂停补丁状态机 6 子句（常数原样采纳）；返工点 1–4（线性、逻辑行分隔与分隔登记、(e2) 经 `PemContext` 与候选行旁表、private-key 标记核同时计入正文与续扫门槛）；`pem.block-cover` 自身文法，按逻辑行片产出，`pendingDifference: ['DB-08','DB-18a','DB-18b','DB-18c']`，每个行片唯一归入一个子项；END 行前缀不再当停止行；无头正文 64 字符段不得紧贴标记核；`MIG`、`MHc`、76 列、SSH2、PuTTY 只在 QD-18 批准后启用。
- `RU07-P1`：L07e–i、L09a/b、V4-3..5、无头正文、单引号字面 `\n` 载体、L-15 的 PEM 部分（`pem.stop-line` 硬遮停止行上的 base64 段）→ 本族引擎 → 秘密不存活。
- `RU07-P2`：第 6.4 节 E 族（含块覆盖吞入大量短行、第一轮复查驳回的原始形态）→ 步数 → 三档线性。
- `RU07-P3`：证书、单独 BEGIN 常量 → 不遮。
- `RU07-P4`：v3 的 PEM 正例、YAML 缩进 PEM、加密 PEM → 新引擎覆盖率报告 → 三个上下文零违例。
- `RU07-P5`：IR-01 至 IR-12、IR-25 至 IR-30 与 `pemGrammar` 全量 → 两遍 → 相同（残余类按第 4.6 节判据归因）。
- `RU07-P6`：声明 code.search 的 PEM 正文行 → `NN: ` 可见（块覆盖不读声明，覆盖到的行号栏字节由 D8 后处理扣除）；未声明的同形行首、裸 `\r` 之后与子视图里的同形行首 → 照常参与 PEM 判定；`head -3 key.pem` 加登记标注 → 标注行固定字节可见；标注紧跟截断 PEM 正文且路径含 ≥16 的 base64 段 → 已登记时路径段仍写 `[redacted-private-key]`、固定字节可见（QD-30）；未登记的同形末行 → 照常处理；末行为标注候选行、紧跟截断 PEM 的文本 → 候选行旁表中块覆盖延伸部分为空（只可能含停止行区间）。
- `RU07-P7`（台账）：块覆盖文法与 v3 R13 区间 → 一次性 `tmp/` 脚本逐例核对 → 结论记台账，仓内不留对照测试。
- `RU07-P8`：`["-----BEGIN …","MII…",…]`（数组相邻元素续行）与 `{"a":"-----BEGIN …\nMII…","b":"x"}`（对象成员之间不算项界）→ 本族引擎 → 前者正文行全部遮住，后者不遮 `"b":"x"`。
- `RU07-A1`：标记分配 → 静态与运行时断言 → `[redacted-private-key]` 只出现在 PEM 族段中与正文层相交的行片上。
- `RU07-A2`：`pem.block-cover` 的四个子项 → 分支消融 → 各自的正例出现历史门禁违例。

**RU-08　来源层与 `splitNameTokens` 线性化**（`rules/source.ts`、`src/agent/evidence/evidenceFileClass.ts`）

- 内容：五类扫描器改用词法原语、硬区间；`src.terminal-env` 行首前缀与 `src.secret-bearing-every-value` 的“到行尾”读法沿用 T3 只认 `\n`，verbose 头行整值按 `physicalLineEnd`（第 3.6 节，R29，告知项 QD-31 第 5 处）；补修 SEC-15、L13–L16、netrc `default`；JSON 原子值写 wrapped；已遮判定与转义单元；DB-17e 的 `overrun` 标签与归属规则 `src.retain-literal-overrun`；吸收 RED-P4e3 补丁；`splitNameTokens` 手写线性分词。
- `RU08-S2`：terminal、secret-bearing 的期望 → 覆盖率报告（本族加核心）→ 零违例（由关键字层或格式层贡献的部分在 RU-09 复验）。
- `RU08-S3`：SEC-15 八种、L13–L16、`>X-Session-Id:`、V6-3（terminal、secret-bearing）→ 遮住。
- `RU08-S4`：第 6.4 节来源层族与超过 64 行引号续行 → 步数 → 三档线性。
- `RU08-S5`：secret-bearing 的 JSON 输出 → 校验 → 合法。
- `RU08-S6`（台账）：一次性 `tmp/` 脚本 → 新 T3 区间 ⊇ HEAD `sourcePolicy` 区间 → 结论记台账。
- `RU08-S7`：`splitNameTokens` → 仓内线性锚点（`'A'.repeat(k)+'a'`、`'Aa'.repeat(k)`、`'_'.repeat(k)` 三档）与“输入 → 期望”数据表 → 通过；与原正则在 2,013 例加 10,000 例上逐例相同的核对用一次性 `tmp/` 脚本，结论记台账。
- `RU08-S8`：`{"stdout":"export MONKEY='abc","exit":0}`、`["export MONKEY='abc", "SYNTHETICnext"]`（terminal）→ DB-17e 待决时与 Ht、Hs 同遮；删除归属规则后合法。
- `RU08-S9`：`export TOKEN=abc def\rSYNTH`（terminal）→ 本族引擎 → 遮过孤立 `\r` 到行尾（与 Ht、Hs 同遮），裸 `\r` 由换行守恒放回。

**RU-09　规则表汇总与全表门禁**

- 内容：四族登记进 `rules/table.ts`；`overrun` 归属表；`validateRuleTable` 第 3.7 节 11 项；性质测试（第 9.6 节，含逐层 JSON 合法性、幂等与残余类归因、补充规则不可扣、缓存透明的引擎侧部分）；变异测试；模糊测试（CI 固定种子约 5 万例；RU-09 新增 `.github/workflows/redaction-nightly-fuzz.yml` 夜间轮换种子约 50 万例，QD-34 推翻时改在提交把关时本地运行；失败用例最小化后并入固定语料，第 9.7 节）；残余类 IZ-1 至 IZ-5 生成器；语料吞吐门禁。
- `RU09-A1`：`validateRuleTable` → 全表 → 11 项全部通过；每条规则有 fixture，每个 fixture 有规则。
- `RU09-A2`（修正迁移计划原 A9-2 写反的判据）：历史门禁覆盖率报告（全表）→ 三个上下文的期望 → 违例只落在“Gate-0 已批准（因此没有写补充规则）或属于已入表放行谓词”的第 8.2 节编号类别，以及“分列位置的确认”类（DA-02、DA-04）；Gate-0 未批准的“引擎不产出”类别违例数为 0（证明补充规则有效）；出现未列明类别时本包不提交，回到对应族包修规则。
- `RU09-A3`：`requiredMask` → 全表 → 全部遮住（报告，RU-11 转阻塞）。
- `RU09-A4`：INV-03 → 全部样本 × 6 种来源、相同声明 → 零违例。
- `RU09-A5`：变异测试 → 全部变异体被杀死（含第 9.8 节新增的块覆盖整段一个标记、private-key 标记核不计入正文、换行公式改为 2^d − 1、去掉定界补并、去掉 E 转义单元、去掉 PF-1、补充规则改软区间、YAML 内层跳过扩到分支 2、尖括号不计深度、分支 2 起点改为键行行首、`overrun` 不交归属规则、候选行旁表一律丢弃）。
- `RU09-A6`：语料吞吐 → ≤ 9× 校准器（目标 ≤ 5×）；短串无触发 ≤ 1.5×、有触发 ≤ 6×；对抗 16 倍档 ≤ 100 ns/字符（校准折算）。
- `RU09-A7`：PAIR 对抗集 → 全表 → 泄漏一侧全部遮住。
- `RU09-A8`：L-15 → 全表 → 关键字层软值区间与 `pem.stop-line` 硬段的并集遮住值与停止行的 base64 段。
- `RU09-A9`：残余类生成器（IZ-1 至 IZ-5，IZ-5 在 DB-17 各子项待决与获批两种配置下各一组，如 `password=abc{"a":"token='q","b":"x"}`）→ 两遍 → 只多遮不漏遮，计数写回填，不进基线分片。
- `RU09-F6`：`[3 lines omitted; password=SYNTH]` → 全表 → `SYNTH` 遮住。

**RU-10　差异报告与误伤棘轮报告**（交 Gate-1）

- 内容：门禁跑两遍，(i) 全表引擎，(ii) 去掉 `pendingDifference` 规则的变体（只去掉归属规则名下的区间与独立扫描的补充规则，主规则读法不变，R13），按差异编号与 `overrun` 标签上的子项列出“若批准将释放的位置”；DB-01、DB-07、DB-19 由专项样本单独列出；仓内报告工具不按版本聚类，版本归属由仓外联表工具补；误伤棘轮三个方向；B1、B3、B13 实测。
- `RU10-A1`：差异报告 → 全部违例 → 每条归入第 8 节某个编号类别或“分列位置的确认”，未知类别数为 0 才交 Gate-1；(ii) 的释放位置按子项列出。
- `RU10-A2`：误伤棘轮 → 新增改写行 → 全部可归因。
- `RU10-A3`：报告 → 扫描 → 不含长度 ≥ 4 的真实输入片段。
- `RU10-A4`：B1、B3、B13、v3 倍数 → 写入台账 → 有数值且注明语料范围。
- `RU10-A5`：差异报告 → 按三个上下文分别给出 Ht、Hs 历史位 → 核对第 8.2 节中未逐上下文复测的 DB-13、DB-14、DB-15、DB-18c 与推演得出的 DB-19。

**RU-11　切换提交（单个提交）**

- 内容：运行台账剔除脚本、核对摘要后把 Gate-1 结果写入批准清单（visible 区间）；删除获批子项的补充规则分支，数组为空则删整条规则；被否决子项的分支转为常规规则并带 `retainedBy`（保持硬强度）；门面接线；`evidenceFileClass.ts` 移动（QD-26(a)）；删除 `src/agent/utils/redaction/` 与剩余旧测试（`replay-share`、两份旧性能测试、过渡钉住测试）；`redaction-no-legacy`（结构性守护）；台账诊断（第 7.5 节、B9）；以误伤为前提的测试改注入；`gatePhase` 改为 `engine`，精度层与 JSON 合法性转阻塞。
- `RU11-W1`：全量 vitest 与第 9.10 节消费方测试 → 通过；确需修改的断言逐条写明原因。
- `RU11-W2`：历史门禁 → 门面，三个上下文 × 门禁声明 → E(s, c, d) 零违例。
- `RU11-W3`：`redaction-no-legacy` → 通过。
- `RU11-W4`：签名快照 → 15 个出口、415 个绑定不变。
- `RU11-W5`：src 语料吞吐（门面口径）→ ≤ 9× 校准器。
- `RU11-W6`：剔除脚本 → 仓外重跑 → 逐字节一致；批准清单每个条目都命中样本；visible 区间在输出中可见；`gatePhase = engine`。
- `RU11-W7`：误伤棘轮（按切换提交重跑）→ 新增改写行 → 全部可归因（仓外结果附提交说明）。
- `RU11-W8`：`requiredMask` → 门面 → 全部遮住（阻塞）。
- `RU11-A1`：`git show --stat` → 只含本包文件；`src/agent/utils/redaction/` 不存在。
- `RU11-A2`：`config/layer-contract.json` 检查 → 通过，未修改该文件。

**RU-12　DeveloperRedactor、processEvents 与旁路**

- 内容：实例级 `DeveloperRedactor`（摘要 LRU 缓存 `analyze` 结果、声明登记 LRU、回显登记 PF-2、观测、约 1/64 抽样）；`LoopContext.ts`、`toolPipeline/contracts.ts`、`observations.ts` 的标注登记接线；PCV 的 sourceRef 声明接线（`:1957`）；processEvents 字段级 sourceRef 入口、元数据键规则单源、紧凑序列化与深度上限、`tool_end` error；AgentRuntime stderr 与 HookSystem 注入。
- `RU12-C1`：40 轮模拟、声明集合稳定 → 引擎分析累计字符 → ≤ 去重总量 1.1 倍。
- `RU12-C1′`：同一模拟中每轮登记一条新标注 → 分析累计字符 ≤ 去重总量 1.1 倍；D8 后处理与渲染步数 ≤ c × Σ每轮投影字符；每轮输出与关闭缓存时逐字相同（取代迁移计划原 A12-2）。
- `RU12-C1″`：某条标注被 LRU 淘汰 → 含该标注的文本 → 恢复为未声明的遮蔽，与无缓存逐字相同。
- `RU12-C2`：等长 32,000 字符 800 条 → 建表 → 线性。
- `RU12-C3`：深度 2000 参数 → 投影 → 线性且不抛。
- `RU12-C4`：`tool_end` error 含 SYNTHETIC → 事件 → 已遮。
- `RU12-C5`：登记标注的末行 → 固定字节可见；伪造的同形末行 `[evidence] E-1=password:83920174-1`（未登记）→ 仍遮。
- `RU12-C6`：`layer-contract` 检查（`LoopContext.ts` 对 `ProducerAnnotationLine` 只做 `import type`）→ 通过。
- `RU12-C7`：解析成功的引用 → `:1957` 分支的回调 → 收到 `${normalizedRef}${lineSuffix}`；字段级叶子中的数字后缀可见；同一字面在自由文本中、或未解析（`status !== 'active'`）时 → 照常处理。
- `RU12-C8`：`isSecretLikeKey` → 源码扫描 → src 中不再出现；元数据键期望由 `metadata-keys.json` 断言。
- `RU12-C9`：登记标注的文本 → 两遍，缓存命中与未命中两条路径各一次 → 第二遍末行仍被认作已声明，输出相同（PF-2，`annotationEcho` 回显登记；字段级 sourceRef 输出叶子同理）。
- `RU12-C10`：`SOURCE_REF_FIELD_NAMES` → 源码扫描 → 与 `normalizeSourceRefsForEvidence` 结果写入的 summary 字段集合一致。

**RU-13　见证闸门并入规则表**（R8：行为不变）

- 内容：`rules/gate.ts` 只判定、不渲染；`witnessGate.ts` 删除规则表、改调规则表 `gate` 子集与 `gateParams`；规则 id、策略 id、拒绝格式不变；消除闸门 PEM 正则回溯（等价改写）；投影守卫改用 `rules/gate.ts`。
- `RU13-G1`：`production-evidence-witness-profile`、`witness-gate-rules` → 不改 → 通过。
- `RU13-G2`：1 MiB PEM 载体 → 闸门 → 线性。
- `RU13-G3`：storeConfigHash 公式与 `WITNESS_GATE_POLICY_ID` → 测试 → 不变。
- `RU13-G4`：三仓源码 → 闸门（现行参数）→ 零命中。
- `RU13-G5`：投影守卫 → `rules/gate.ts` → 结果与 `RU03-H5` 相同。
- `RU13-G6`（台账）：catalog 与三仓源码 → 一次性 `tmp/` 脚本比较新旧闸门 → 逐例相同，结论记台账。

**RU-14　证据模块尾项**

- `RU14-T1`：`describeContentTransformation` → 调用计数 → 不再二次脱敏。
- `RU14-T2`：Q7 三处形态 → 步数 → 线性，行为逐例等价。
- `RU14-T3`：三个未核实项（`citedRanges`、`#addCodeSnippet`、`stats()`）→ 规模增长探针 → 结论写入回填，成立的修复后线性。

**RU-15　发布棘轮与收尾**

- 内容：“发布”专指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的提交；合并脚本按上下文以 `op: "mask"` 行追加到追加分片，排除 visible 区间、整篇骨架与输入超限输出；台账 `derivation/release-<日期>/` 保存新增位置与三仓逐行指纹；台账历史备注定稿；backlog 文件；知会行；仓内文档中描述多版本机制的段落改写。
- `RU15-R1`：追加分片 → 单调把关脚本与门禁 → 只增且通过；合并记录摘要写入 manifest `ledger.mergeRuns`。
- `RU15-R2`：知会行 → 派发文件 → 已写入，含 RU-11 至 RU-13 的提交 hash。
- `RU15-R3`：台账新增与修改文件 → 扫描 → 不含本机绝对路径、用户名、密钥。
- `RU15-R4`：backlog 文件 → 第 8.7 节全部 BL 条目（以该节最终编号为准；本轮为 BL-01 至 BL-22，BL-16 在 QD-33 维持时删除、编号不复用）→ 全部登记，每项写来源。

**过渡窗口（QD-02，按 R9 缩短）**：

| 时段 | src 中的脱敏实现 | test 中的旧实现 | 守护 |
|---|---|---|---|
| RU-01 至 RU-02 | 现行生产引擎（门面加 `src/agent/utils/redaction/` 七个文件，其中含作为底线组成部分的 v3 冻结副本与追踪重放） | 四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts`（推导与门禁自检仍要用） | RU-02 起历史门禁对当前门面阻塞 |
| RU-03 | 同上 | 无（两份旧性能测试改从 src 侧导入，只测性能） | 过渡钉住测试按 sha256 钉住旧生产引擎与门面，窗口内禁止改动 |
| RU-04 至 RU-10 | 现行生产引擎（被钉住、字节不变）加新引擎（未接线，只由测试调用） | 无 | 过渡钉住；`src/` 中除 `redactionEngine/` 自身外没有文件导入新引擎，任何提交都不会在生产路径上同时运行两套实现 |
| RU-11 起 | 只有新引擎 | 无 | `redaction-no-legacy` 结构性守护 |

- 窗口内 src 至多两套实现（一套生产、字节冻结；一套未接线），test 侧在 RU-03 之后为零。这是“代码库内不做多版本”的有限例外，【待确认 QD-02】；替代方案是把 RU-04 至 RU-11 合成一个大提交。
- `evidenceFileClass.ts` 的移动放在 RU-11，过渡守护不需要登记例外；RU-08 只原地改 `splitNameTokens`，不在钉住范围内。

**Test 窗口**：只在 RU-15 之后、宿主重建 dist 时考虑，用于确认真实环境中严格链与台账的行为。引擎本身的正确性全部由总控自验。

---

## 12. 风险与回退

### 12.1 风险

| # | 风险 | 后果 | 缓解 |
|---|---|---|---|
| RK-01 | 单趟并集没有完全复现历史上串行改写的连锁效果 | 某些历史位置少遮 | 期望底线机械阻塞；级联位置默认并入期望（R1），DA-02 只经 Gate-1 的 visible 区间释放语法字符；每个违例要么修规则，要么走带决定编号的批准条目 |
| RK-02 | 样本覆盖小于“任意输入运行时对照” | 样本外的历史行为可能回退 | 总控建议接受的取舍【待确认 QD-01】。缓解：约 17 万样本；修订轮补入的跨行、R4、键字面量、JSON 载体、PEM 探针与第一轮核查探针；G 与规则正例；泵式模糊（CI 固定种子约 5 万例、夜间轮换种子约 50 万例，失败最小化后并入固定语料）；变异测试；PAIR 集；发布棘轮；推导可随时从 git 重做 |
| RK-03 | 差异清单过大，用户难以审 | 卡在 Gate-1 | 按机制归并成条目，每条附代表例、泄漏面与对抗例；“去掉补充规则”的变体按子项列出释放位置；默认不批准等于维持遮蔽 |
| RK-04 | 放行谓词比批准范围宽 | 少遮 | 批准清单的样本级 visible 区间：放行只要释放了清单外的位置就违例（比上一版按字符类归一的签名锁更严）；谓词名单 ⊆ 批准（第 3.7 节第 11 项）；`mustStillMask`；非 D8 只扣软区间；D8 只扣声明字节；测试端独立重写谓词；跨提交单调把关 |
| RK-05 | 生产者字节被伪造 | 释放伪造字节 | 标注、行号栏、sourceRefs 都要求调用方声明并逐字匹配；未声明不放行；只放行固定字节与数字；sourceRef 限字段级；PEM 的 (e2) 与 D8 释放用同一位置判定函数 |
| RK-06 | 多遮带来新误伤（MM-02、MM-04、MM-05、MM-06、MM-08、MM-10、MM-11、MM-17、MM-20，占位凭据硬遮，幂等修法带来的多遮，PF-1 的词首扩展） | 可读性下降，严格链可用文件减少 | RU-10 在三仓语料上报告改写的行数与文件数并归因；悬空键分支 1 加语句关键字判据（MM-06 范围缩小）；`pwd` 限语境；规则级关闭须走决定并转入已知泄漏清单 |
| RK-07 | 载体视图判错区域，或 DB-17 补充读法在 HEAD 实际不越界的嵌套同形上多遮 | 多遮或漏遮 | 原文视图始终运行；宽松解码；深度局部失败即关（`literal-interior`）；截断按视图链逐层生效；补充读法只在文法判据成立时产出，判据由测试端独立生成排除名单；子项获批后多遮消失 |
| RK-08 | PEM 再入与线性 | 门禁失败，或第二遍多遮 | 行片渲染与引理 P 保证再入不产生新区间；END 索引加行游标；步数门禁；`pemGrammar` 全量幂等测试；残余类 IZ-1 至 IZ-5 单列：只会让第二遍多遮，由测试端判据归因、生产抽样观测。IZ-5 为截断再入：x 中通过校验的 JSON 子串在 y 中失效（典型是某个段只部分覆盖它），被截断的读法在第二遍不再截断；DB-17 子项获批后范围扩大，没有消除条件，长期单列 |
| RK-09 | 超大输入 | 整篇骨架，内容不可读 | 4 Mi 上限（最坏约 102 字节/字符，约 428 MB；3.5 Mi 约 374 MB；第 6.3 节，R14 重算）；上游截断在先；上游放大器同批修；触发时记 warn；三仓超限文件数知会；作为 FP-08 例外交确认（QD-08） |
| RK-10 | 一次性 stale 与严格链文件集合变化 | 在途 job 多一次重采 | B1、B3 实测并知会；根治靠宿主切换见证 |
| RK-11 | 生产无确认轮，幂等缺陷不可见 | 第二遍多遮，seed 或 freshness 再次 stale | “不做确认轮”只在第 4.6 节引理覆盖 R3(a)–(e) 全部形态并有回归用例 IR-01 至 IR-30 时成立（【待确认 QD-12】）；残余类 IZ-1 至 IZ-5 归因；生产约 1/64 确定性抽样观测，warn 中带残余类判定 |
| RK-12 | 推导出的期望有误，或投影规则口径错（级联并入、`fc` 按 QD-05 排除、来源增量、块覆盖区间内放回的分隔记号） | 门禁基准错误 | 推导期自检 (a)–(h)；分列统计与已知形态对照，未知形态逐样本交 Gate-1；可从 git 历史完全复现；投影脚本摘要记入 manifest；RU-01 确认块覆盖区间内的分隔记号不在 `mask` 中（INV-13） |
| RK-13 | processEvents 每轮对全部历史重算摘要、做 D8 后处理与渲染 | 总量随轮数平方增长，常数很小 | 缓存与声明无关，登记新标注不使缓存失效（RU12-C1′）；真正线性需要消息入库时记住可见文本，登记 backlog |
| RK-14 | 主线上其他窗口的并行改动 | 合并冲突 | 每个包开工前与提交前核对工作树；不回退其他窗口改动；编排按文件加锁 |
| RK-15 | 见证闸门判定变化 | 宿主切换后拒绝集合变化 | R8：参数、规则 id、策略 id 默认与现行完全相同，由数据表与不改的闸门测试守住；扩展一律单列【待确认 QD-21】，获批时同一提交改表、升策略 id、处理投影守卫新增命中并知会宿主 |
| RK-16 | `pem.block-cover` 保持 v3 的吞码误伤；DB-18a 获批之前，块覆盖照旧吞掉 YAML 块里正文行间的缩进 | 可读性；第二行起的标记落在第 0 列，输出中的 YAML 块提前结束 | 这是默认维持遮蔽的结果，已证明不产生新区间；DB-18 各子项由用户逐条决定，获批只删对应分支 |
| RK-17 | 已批准项之间的冲突（V6-3 与 D10；L12c 与压缩代码） | 规则口径不一 | QD-06、QD-16（带选项）交用户裁定；裁定前按第 3.6 节、第 3.5.3 节的读法 |
| RK-18 | 行片渲染与 wrapped 引号使输出膨胀 | 内存与下游预算 | 输出 ≤ 15n + 16，可达构造约 11.5n（E10），真实形态中最密的是块覆盖吞入的短代码行，约 5.5n（E11）；第 6.3 节内存表计入渲染阶段；RU04-E6 断言 |
| RK-19 | 后序遍历、视图内归并后两游标上映（链帧保存入口游标）、截断事件上交还没有原型 | 步数常数未知，可能影响语料吞吐门禁 | RU04-E9 在载体形态上计步；回卷总量上界由第 6.2 节证明；超预算先修常数，不放宽线性门禁 |
| RK-20 | 内存表依赖容量假设（触发词自动机输出链 L ≤ 2、触发词最小周期 ≥ 2），且按逐项最坏相加得 102 字节/字符，没有做同时取到最大的联合分析 | 完整触发词表在 RU-09 才确定，假设可能不成立；上界可能偏松 | 第 3.7 节第 8 项构建期断言（规则总数不设上限，R14），失败时先重算第 6.3 节再改阈值；实际峰值由 RU04-E6 实测；用户可在 QD-08 选 3.5 Mi |
| RK-21 | 历史门禁按（上下文 × 声明）运行，运行量约为上一版的 3 倍以上；现行 `.github/workflows/ci.yml` 没有 `fetch-depth` 设置也没有定时任务，跨提交单调检查要求 `fetch-depth: 2`，夜间模糊要新增定时工作流（R25） | 全量 vitest 变慢；GitHub 侧容量或权限不足，本地无法核实 | RU-02 实测并按分片拆文件，`fetch-depth: 2` 归 RU-02；夜间工作流归 RU-09，是否启用【待确认 QD-34】，不启用时轮换种子在提交把关时本地运行；CI 读不到台账，`decisionRef` 是否存在由工作区提交把关者核对 |
| RK-22 | 认证头名不设左边界后，任何以 `authorization` 结尾的键（如 `preauthorization: required`）都产硬区间 | 非 D8 放行不再能释放这些位置，标记种类变化 | 位置与关键字层软区间相同，只影响放行与标记；RU-10 语料复核 |
| RK-23 | 语句关键字表不完备（Ruby `unless`、`elsif`，Kotlin `when` 等） | 这些块头仍走悬空键分支 1，整块多遮 | 只多遮不漏遮；RU-10 三仓语料统计后再决定是否扩表 |
| RK-24 | 实现时混用 `isSpace` 与 `physicalLineEnd`（R18），或在来源层两类“到行尾”读法（R29）误用 `physicalLineEnd` | 把 U+2028、U+2029 当行尾会在行内截断值（少遮），或把 `token:` 加 U+2028 误判为悬空；来源层以孤立 `\r` 为终点会相对 Ht、Hs 少遮 | `text/lexer.ts` 只提供两个原语；规则测试分别钉住（RU06-K10、RU08-S9）；来源层两类读法只认 `\n` 的局部例外（【总控裁定】R29，告知项 QD-31 第 5 处） |
| RK-25 | 字段级 sourceRef 依赖封闭字段名集合 | PCV summary 新增字段而集合未同步时，只会多遮 | RU12-C10 源码扫描测试 |
| RK-26 | RU-03 整文件删除若干旧测试，超出 R9 字面上“只与冻结副本对照的旧测试”（【总控裁定】R22 采纳） | 窗口内对钉住的旧引擎少一层测试 | 保护不降的前提：基于样本的历史门禁从 RU-02 起到切换为止始终对生产门面（切换前即被 sha256 钉住的旧引擎）阻塞运行，RU-03 提交同时通过 RU02-H2 与 RU03-H10（RU03-A2）；被删文件中的字面量已由 RU-01 采进样本，规则正反例由族包从 src 侧规则表迁成 fixture。前提不成立时 RU-03 只删依赖 oracle 的用例，其余用例写带移除条件的豁免（第 9.11 节） |
| RK-27 | DB-17 的五个子项从探针归纳，没有穷举 HEAD 的越界形态（如 Set-Cookie 折叠、netrc 跨行出现在 JSON 字面量里） | 差异报告出现清单外类别 | 按第 8.1 节默认不批准、补规则；每多一类就多一条归属分支并回到 Gate-1 确认 |
| RK-28 | 定界补并把开定界并入同强度的一层；闭定界只被软段覆盖、而该软段随后被非 D8 放行扣掉时，开定界多遮一个记号 | 多遮一个定界记号 | 方向是多遮，符合失败即关；IR-19、IR-20 与 RU04-E15 钉住两遍相同 |
| RK-29 | PEM 跨字面量续行依赖“同一 JSON 数组的相邻元素才算项界” | 判错时对象成员之间的 `","` 被当作 PEM 分隔（多遮其他成员），或数组项私钥行被截断（漏遮） | 按 `jsonShape` 角色判定；RU07-P8 锚定数组与对象两种形态 |
| RK-30 | 类型标注赋值的语句终点把尖括号计入深度（【总控裁定】R16） | 比较运算符（`a < b, c = v`）让终点退到物理行尾，多遮（MM-08 范围内） | 失败即关的取向；推翻（【待确认 QD-33】）时 `Record<string, string> = SYNTH` 回到已知残余（BL-16）；RU06-K14 |
| RK-31 | 被用户否决的待决子项转为常规规则时丢失硬强度 | assignment 层转来的规则变软，`rel.ze1` 放行 DB-04 的 `=` 或 DB-05 的 `>`，否决变成放行 | `RuleSpec.retainedBy` 强制硬区间，第 3.7 节第 8 项断言 |
| RK-32 | 行号栏透明前缀没有进入模拟器，(e2) 的行号栏部分只按引理推导；后序上映、两游标映射与输出可达构造只在纸面推导 | 实现时才暴露的偏差 | RU07-P6 实测行号栏；RU04-E6、E9、E15 实测；归因不到残余类的幂等失败按 QD-12 阻塞 |

### 12.2 回退

- **触发条件**（任一满足）：生产日志中出现非零 `failClosed`（输入超限除外）且无法在一个修复包内定位；发现样本外的回退泄漏且无法快速补成规则；宿主严格链或台账出现阻断性回归。
- **整体回退**：`git revert` RU-11 的切换提交，以及 RU-12、RU-13、RU-14 中依赖它的提交。
  - 旧门面、旧目录 `src/agent/utils/redaction/`、`evidenceFileClass.ts` 的原路径、过渡钉住测试与两份旧性能测试从历史恢复；运行时不设开关。test 侧冻结副本在 RU-03 已删除，回退不恢复它们，也不需要它们：推导早已完成，门禁只读数据。
  - **期望数据**：基线分片不动。若切换之后已有发布合并（RU-15 或之后）向追加分片写入了行，这些行是新引擎的遮蔽位置，旧门面未必遮得到，**在同一个回退提交里把追加分片截回切换前的前缀**；回到旧引擎期间暂停发布棘轮，再次切换时由发布合并重新追加。单调把关脚本对追加分片只放行这一种删除（【总控裁定】R21，【待确认 QD-32】，规格见第 9.4 节）：提交说明含 `回退切换 <切换提交>`，`<切换提交>` 是 `HEAD^` 的祖先，且每个被改动的追加分片在 `HEAD` 中与它在 `<切换提交>` 中逐字节相同（即删掉的行恰为切换提交之后新增的行，脚本用 git 核对）；基线分片不变，批准清单只许收窄。这相当于在回到旧引擎期间暂时放弃新引擎发布后新增的遮蔽义务，是回退的固有代价。切换前追加的行（RU 包补的探针）在追加时已对当时的门面通过（`gatePhase = facade` 期间门禁对门面阻塞），可以保留。
  - **批准清单**：Gate-1 的 visible 区间在 RU-11 物化，随 revert 一起撤回；RU-04、RU-06 写入的 DF 骨架与 Gate-0 条目保留，它们在 `gatePhase = facade` 下不阻塞。
  - **门禁**：`gatePhase` 随 revert 回到 `facade`。底线层与结构层仍对旧门面运行：期望由当时的 HEAD 输出投影而来（H ∩ U 与级联位置都是 HEAD 的输出），所以旧门面在三个上下文上零违例（RU02-H2）。精度层、JSON 合法性阻塞、“条目必须命中”与 visible 可见检查只在 `engine` 阶段阻塞，`redaction-no-legacy` 在 RU-11 引入，都随 revert 退出。回退除上述截断外是纯 `git revert`，不需要手动暂停任何检查。
  - RU-04 至 RU-10 的新引擎代码保留在 main 上、不接线，过渡守护重新生效。
- **数据**：新引擎写下的台账条目在回退后仍然自洽（K9），没有摘要的条目再 stale 一次并自愈；不需要数据迁移，也不允许重写已落盘内容。回退后同样需要重建 dist。
- **规则级修复只能往前修**：误伤只能修规则并配批准条目或新样本；漏遮补规则并追加样本。删规则会被 INV-01、INV-02 拦下。
- **放行回退**：从 `releases.ts` 去掉谓词，同一提交从批准清单删除对应的整个条目（连同其 visible 区间与 `assertVerbatim`），差异编号若属 DA、DB 子项则移回 `pendingIds`，保持 `pendingIds` 与 `entries` 不相交（第 9.3 节）。单调把关脚本允许删除条目（多遮方向，第 9.4 节）；只会多遮，门禁自动通过。不允许只删 visible 区间而留下条目：`engine` 阶段要求每个条目至少有一条 visible 区间或 `assertVerbatim`。
- **补充规则**：没有回退问题。某个差异子项获批后删除了分支，若之后要撤销批准，同一提交：从批准清单删除该子项的整个条目，把编号移回 `pendingIds`，并把分支与 `pendingDifference` 加回规则表（DB-17 子项加回对应归属规则，R13）。这样 `kind = not-produced` 的编号不会同时出现在 `pendingDifference` 中（第 9.3 节）；单调把关脚本允许删除条目（多遮方向，第 9.4 节）。
- **缓存回退**：`createDeveloperRedactor({ cacheChars: 0 })` 关闭缓存，输出不变（INV-16）。
- **闸门回退**：R8 下闸门行为不变，RU-13 可单独 revert，不影响 RU-11。
- **性能回退**：门禁失败时，先用步数门禁定位原语与形态，再修常数；不允许放宽线性门禁。

---

## 13. 待用户确认事项

本节是交给用户逐条拍板的唯一清单，编号 QD-01 至 QD-34（第三轮新增 QD-33、QD-34），旧编号对照在本节末。第 13.1 节是精简清单，供逐条拍板；第 13.2 至 13.4 节逐项写明问题、选项、总控建议和正文位置。正文对应位置标【待确认 QD-xx】回指本节。用户拍板之前，凡涉及少遮的一律按“维持遮蔽”实现；各包开工所需的最低集合见第 11 节 Gate-0 表（QD-26(c)）。

**总控裁定与本节的关系**：R1–R29 已写进正文，标【总控裁定】，默认实施，用户可以推翻。需要用户确认或知悉的部分拆进下列各项：

- 第二轮：R1 → QD-01；R3(f) → QD-12；R5 → QD-31；R6 → QD-25、QD-27、QD-29；R8 → QD-20、QD-21；R9 → QD-02；R10 → QD-03、QD-04。R2、R4、R7 属工程口径，由第 3、4、6 节与不变量保证；R4 中由用户权衡的少遮部分是 DB-17a 至 DB-17e（QD-27）。
- 第三轮：R11 → QD-30；R12 → QD-19；R13 → QD-27（DB-17 的归属规则）；R14 → QD-08；R16 → QD-33；R17 → QD-25；R18 → QD-31；R20 → QD-27（DB-01、DB-07 的输出）；R21 → QD-32；R22 → QD-02；R25 → QD-34；R27 → QD-27（DB-17a、b、d、e 的范围）；R29 → QD-31 第 5 处。R15、R19、R24、R26、R28 属工程口径或输出风格，写在第 0、3、4、8 节，不单设问题；R23 确认了格式层 D 组的出处，并入 QD-04 的说明。

**已被裁定消解、不再询问的事项**（与上一版第 13 节的对照见第 13.5 节）：
- 上一版第 13 节中“每次发布追加新版本位”：R1 取消版本位，改为追加分片（并入 QD-01）；
- 上一版第 13 节中“策略 id 升 v2、AWS 与 OpenAI 进闸门子集”：R8 规定闸门默认不变（并表见 QD-20，扩展见 QD-21）；
- 上一版第 13 节中“级联只有语法字符按 DA-02 批准、其余推导时分列不进底线”：R1 改为级联默认并入期望，确认移到 QD-29；
- 上一版第 13 节的逐条批准项遗漏了 DF-05：R6 把它改列为 DA-05，在 QD-27 中逐条决定；
- 第二轮“(e2) 两种读法二选一”：R11 定为候选行旁表（QD-30 告知）；“登记标注行是内容结束、整行退出 PEM 判定”的写法作废，只作为 QD-30 的推翻方向保留；
- 第二轮“格式层 D 组出处未找到”：R23 确认出处为调研报告 practice.md 附录 A 的 D 组，不再单设问题；
- 第二轮“类型标注赋值的尖括号口径”两段相反：R16 定为计入深度（QD-33 告知）；
- 第二轮“占位凭据两段写法冲突”：R12 定正文按 QD-19 选项 A 书写。

### 13.1 Gate-0 精简清单

“阻塞”一列写的是第 11 节 Gate-0 表中“未裁定不开工”的包；写“不阻塞”的项未裁定时按括号内的默认实现，凡涉及少遮的一律维持遮蔽。告知项是已按【总控裁定】默认实施的口径，用户不表态即视为维持。

| 编号 | 问题（一句话） | 选项 | 总控建议 | 阻塞的包 |
|---|---|---|---|---|
| QD-01 | 历史信息放台账、样本入仓、仓内只存当前单一期望（不带版本位） | A 按 R1；B 样本不入仓；C 保留版本位 | A | RU-01、RU-02、RU-15 |
| QD-02 | RU-03 早删 test 侧旧实现并钉住旧引擎，RU-04 至 RU-10 期间 src 至多两套实现 | A 接受窗口；B 合成一个大提交 | A | RU-03、RU-04 |
| QD-03 | 已批准设计测试要求 2、6、7 改为推导期自检与基线门禁替代 | A 接受替代；B 保留原要求 | A | RU-01、RU-02 |
| QD-04 | 必遮项计 24 个共有缺口，加 N-L15a、N-L15b、N-RENDER1、D 组 5 条、YAML 3 条、按判据选取的差分 PEM | A 按此口径；B 用户另定 | A | RU-01、RU-02 |
| QD-05 | HEAD 失败即关位置中的已知形态是否在推导时排除 | A 已知形态排除；B 一律不排除 | A | RU-01、RU-02、RU-11 |
| QD-06 | V6-3（netrc）只在 terminal、secret-bearing 下断言 | A 是；B 扩到任意来源 | A | RU-01、RU-02 |
| QD-07 | D13 改为步数线性、绝对预算与内存门禁 | A 采纳第 6.5 节；B 保留倍数门禁 | A | RU-04 |
| QD-08 | 输入上限与三条整篇骨架路径（最坏 ≤102 字节/字符） | A 4 Mi（约 428 MB）；B 3.5 Mi（约 374 MB）；C 另定 | A | RU-04 |
| QD-09 | 标记取最具体者，PEM 族段按逻辑行片写标记 | A 两条都采纳；B 只采纳第 1 条 | A | RU-04 |
| QD-10 | `[redacted-unaligned]` 是否保留在词表里 | A 保留；B 不保留 | A | 不阻塞（按保留） |
| QD-11 | 文末的前缀 token 是否按截断形态遮 | A 采纳；B 不采纳 | A | 不阻塞（文末不作切点） |
| QD-12 | 生产不做确认轮，改为约 1/64 抽样观测 | A 采纳；B 生产做确认轮 | A | RU-12 |
| QD-13 | PF-1：无左边界的前缀 token 从词中命中时扩到词首 | A 扩；B 不扩，列为残余类 IZ-4 | A | 不阻塞（不实施 PF-1，列 IZ-4） |
| QD-14 | 词典：`credential(s)`、`pwd` | (a) 采纳与否；(b) 连接串语境、任意语境或不启用 | (a) 采纳；(b) 限连接串语境 | 不阻塞（多遮候选不启用） |
| QD-15 | 分隔符 `??=`、`\|\|=`、裸键 `=>` | 逐项采纳与否 | 前两者采纳，裸键不采纳 | 不阻塞（不启用） |
| QD-16 | 运算符前导值对所有键还是只对全大写常量键生效 | A 所有键；B 全大写常量键 | A | 不阻塞（按 A） |
| QD-17 | 复合键对所有值形态生效（删除 v3 E5） | 采纳与否 | 采纳 | 不阻塞（不启用） |
| QD-18 | JWE、`MIG`、`MHc`、76 列、SSH2、PuTTY、`hf_` 等扩展候选 | 逐条启用与否 | 语料实测后逐条定 | 不阻塞（不启用） |
| QD-19 | 占位凭据 `{{…}}`、`<…>`、`${…}` 等是否当作凭据硬遮 | A 吸收并硬遮；B 不吸收 `{{…}}`、`<…>` | A | 不阻塞（按 A，R12） |
| QD-20 | 见证闸门并入规则表，行为不变 | A 并表；B 不并表 | A | RU-13 |
| QD-21 | 见证闸门扩展 (a)–(f) | 逐项批准与否 | 暂不扩展 | 不阻塞（不扩展） |
| QD-22 | processEvents 与 PCV 的元数据键规则单源 | 采纳与否 | 采纳 | RU-12 |
| QD-23 | `pem.block-cover` 默认启用，按自身文法与行片产出 | A 启用；B 不启用 | A | 不阻塞（四个分支全保留） |
| QD-24 | (a) `storeConfigHash` 不轮换；(b) 默认 profile 继续注入 T3 | 各自是或否 | 不轮换；继续注入 | RU-11 |
| QD-25 | DF-04 `rel.source-ref` 字段级可扣硬区间 | A 可扣硬区间；B 只扣软区间 | A | 不阻塞（RU-12 不实施 `rel.source-ref`，只多遮） |
| QD-26 | 工程安排：(a) 文件移动；(b) 上游放大器归包；(c) 按包最低集合开工 | 采纳与否 | 采纳 | (a) RU-11；(b) RU-12、RU-14 |
| QD-27 | 第 8.2 节 DA、DB 逐条（含 DB-17a–e、DB-18a–c、DB-19、DA-05） | 逐条批准或否决 | 见该项 | 不阻塞 Gate-0 的包（待决子项保留补充规则）；最迟 Gate-1，RU-11 前必须裁定 |
| QD-28 | DC 档维持遮蔽，误伤靠路由 | 维持；或逐条推翻 D9 | 维持 | RU-11 |
| QD-29 | 级联语法字符、失败即关产物等分列位置逐样本确认 | 逐样本批准或否决 | 语法字符批准；DA-03、DB-10 按 QD-27 批准；其余默认否决 | RU-11（Gate-1） |
| QD-30 | 告知：D8 第二通道 (e2) 取候选行旁表（R11） | 维持；B 整行退出 PEM；C 更严 | 维持 | 不阻塞（按 R11） |
| QD-31 | 告知：行终止只有 `isSpace`、`physicalLineEnd` 两种原语（R18）及其细化；第 5 处是来源层两类“到行尾”读法只认 `\n` 的局部例外（R29） | 维持；或逐处推翻 | 维持 | 不阻塞（按 R18、R29） |
| QD-32 | 回退切换时允许删除切换之后新增的追加分片行（R21） | A 接受；B 不允许 | A | RU-15（RU-02 默认实现这一例外） |
| QD-33 | 告知：类型标注赋值的语句终点计入尖括号（R16） | 维持；或不计入 | 维持 | 不阻塞（按 R16） |
| QD-34 | 是否启用夜间模糊工作流（R25） | A 启用；B 不启用，轮换种子在提交把关时本地跑 | A | 不阻塞（按 A，可后裁） |

### 13.2 Gate-0 事项

**QD-01　历史信息的保存方式与仓内期望模型**（R1）
- 问题：用户原话是“历史信息作为备注和文件保存，不要再代码库里做多版本”。总控的解读和裁定如下：
  - 台账保存历史规则备注、推导记录与差异批准记录；
  - 一次性从 git 历史推导的回归样本作为测试数据入仓；
  - 仓内只存当前单一期望（`mask`、`maskTerminal`、`maskSecret`），不带版本位；
  - 基线分片一次写入，sha256 写进测试源码常量；追加分片只追加；跨提交单调由提交把关脚本用 git 检查；
  - 在仓最小批准清单只放机器需要的字段；
  - 用户原话、版本归属、旧提交号、blob id、校准倍数只放台账，规则 fixture 的来源说明也不出现提交号；
  - “发布”指写入 `cross-repo-dispatch` 并知会宿主重建 dist 的提交，发布时往追加分片追加新位置。
- 选项：
  - A：按上述解读与裁定；
  - B：样本不入仓，只靠规则正反例与 G 保护，样本外回退的风险增大（第 12 节 RK-02）；
  - C：仓内期望保留版本位（上一版方案），与“不在代码库里做多版本”的方向相反。
- 总控建议：A。
- 正文：§0.1、§1.1 G1/G2、§9.1–§9.4、INV-01、INV-01′、§12.2；RU-01、RU-02、RU-15。

**QD-02　过渡窗口**（R9）
- 问题：RU-01 推导与 RU-02 门禁就位后，RU-03 做三件事：
  - 删除 test 侧四个冻结副本、`trackedReplay.ts`、`legacyRegressionOracle.ts`，以及只与它们对照的旧测试；
  - 两份旧性能测试改从 src 侧导入，延到 RU-11 删除；
  - 按 sha256 钉住 `src/agent/utils/redaction/*.ts` 与门面，窗口内禁止改动旧生产引擎。

  RU-04 至 RU-10 期间，src 中至多两套实现：一套生产、字节冻结，一套未接线、只由测试调用；test 侧为零。RU-11 用一个提交完成切换与删除。这是“代码库内不做多版本”的有限例外。另外，RU-03 整文件删除 `redaction-detectors`、`source-policy`、`render`、`floor-fuzz`、`floor-properties` 等测试，范围超出 R9 的字面。【总控裁定】R22 采纳这一安排，前提写进第 9.11 节：从 RU-02 起到切换为止，基于样本的历史门禁始终对生产门面（切换前即被 sha256 钉住的旧引擎）运行，保护不降，RU-03 的提交须同时通过 RU02-H2 与 RU03-H10；前提不成立时，RU-03 只删依赖 oracle 的用例，其余用例保留，并写带移除条件的豁免。
- 选项：A 接受上述窗口；B 把 RU-04 至 RU-11 合成一个大提交，没有并存，但单个提交极大，审阅与回退都困难。
- 总控建议：A。
- 正文：§0.1、§11 过渡窗口表、§9.10、§9.11、§12 RK-26；RU-03、RU03-A2、RU-11。

**QD-03　已批准设计阶段 4 测试要求 2、6、7 的替代**（R10）
- 问题：测试要求 4 已经恢复。下面三项需要旧版本在仓内运行，改为替代方案：
  - 要求 2 中“基线遮住的秘密不在 G 凭据位置上时报缺维度”，改由推导期自检 (d) 一次性执行；
  - 要求 6“追踪重放等价”随重放实现一起退出，它的职责移到推导期自检 (a)(b)；
  - 要求 7“阶段 1 门禁继续通过”：四个基线零回退由基线分片上的历史门禁替代，只覆盖样本，样本之外靠规则正反例与 G；差分语料并入样本；D13 由第 6.5 节替代（QD-07）。

  这改变了已批准设计的测试要求。
- 选项：A 接受替代；B 保留原要求，这需要在仓内保留旧实现，与 QD-01 冲突。
- 总控建议：A。
- 正文：§1.1 G5 表、§9.2 第 4 步、§9.7。

**QD-04　必遮项口径**（R10）
- 问题：
  - 已批准设计测试要求 8 写的是“25 个共有缺口”，但括号内实际列了 24 个，catalog 实测四版都漏的也正好是 24 个。本版改为 24，并列入 newFindings 中四版都漏的 N-L15a、N-L15b、N-RENDER1。
  - “格式层 D 组”的出处是调研报告 practice.md 附录 A 的 D 组（【总控裁定】R23，出处已确认，不再单设问题），第 9.3 节展开为 PR-D1 至 PR-D4、PR-D6；PR-D5 四版都遮，不列；PR-D2 改用 base32 合成值。
  - “差分中 12 行带前缀的 PEM”无法复现（19 条中四版都漏的只有 8 条），改为按判据选取，由推导写入确切 id。
  - 另外追加 Y-SEQ（YAML 序列项，只增遮蔽）。
- 选项：A 按上述口径；B 用户另定计数、D 组展开或带前缀 PEM 的范围。
- 总控建议：A。practice.md 目前只是本地暂存件，RU-01 复制进台账 `derivation/`。
- 正文：§0.2 第 4 点、§1.1 G5、§9.3 必遮项；RU-01、RU09-A3、RU11-W8。

**QD-05　HEAD 失败即关位置是否在推导时排除**
- 问题：推导先算单趟并集 U，HEAD 在 U 内的位置一律进期望；HEAD 在 U 外的位置里，级联默认并入期望（R1）。剩下的问题是：失败即关位置（整篇骨架、行级 unaligned 与 untrusted 遮蔽）是否在推导时排除。
- 选项：
  - A：已知形态（U5 FP-08、8c 记录、QD-08 的整篇骨架）在推导时排除；未知形态留在期望里，在 Gate-1 逐样本交用户；
  - B：一律不排除，全部留在期望里，新引擎遮不到就停在 Gate-1 逐样本确认。工作量取决于失败即关的规模，RU-01 统计后才知道。
- 总控建议：A。
- 正文：§8.1、§9.2 第 2–3 步、INV-01；RU-01、RU01-A2。

**QD-06　V6-3 与 D10 的读法**
- 问题：V6-3（netrc）是已批准必遮项，D10 规定 netrc 只在 terminal、secret-bearing 来源启用。
- 选项：A V6-3 只在 terminal、secret-bearing 下断言，unknown 下登记为已知漏遮 BL-02；B 把 `machine … password …` 完整三元形态扩到任意来源。
- 总控建议：A。
- 正文：§3.6、§9.3（`requiredMask.contexts`）、§8.7 BL-02；RU08-S3。

**QD-07　D13 口径**
- 问题：D13 改为“步数线性、校准器折算的绝对预算、内存门禁”三项，v3 倍数只作为台账里的历史记录。
- 选项：A 采纳第 6.5 节；B 保留“语料不超过 HEAD 的 2.5 倍、对抗不超过 4 倍”的倍数门禁，这需要在仓内保留 HEAD 实现作对照，与 QD-01 冲突。
- 总控建议：A。
- 正文：§6.5、§9.9；RU09-A6、RU11-W5。

**QD-08　输入上限与三条整篇骨架路径**
- 问题：
  - 输入上限 4 Mi 字符。按 1 字节段元数据与稀疏旁表重算（【总控裁定】R14，第 6.3 节）：最坏峰值 ≤ 102 字节/字符（分析阶段 101.4，归并 33，非 D8 放行 24.5，D8 后处理与渲染 47.5，取各阶段较大值），4 Mi 时约 428 MB；典型输入约 45–65 MB。上一稿的 90 字节/字符、约 377 MB 作废；增加的部分来自视图侧的截断查询表、字面量表、截断事件、结构标志、层级终止表与稀疏旁表；
  - 输出长度 ≤ 15n + 16 个 UTF-16 码元，第 4.4 节、第 6.3 节、INV-11、RU04-E6 共用这一个数（证明给出 13.5n + 11）。可达构造：引号隔开的单字符 PEM 正文行片（E10）约 11.5n；块覆盖吞入的短行（E11）约 5.5n；
  - 超过上限整篇按行骨架（MM-21）；
  - `engine-error`、`newline-mismatch`、`input-too-large` 三条整篇骨架路径一并作为 FP-08“失败局部化”的显式例外。
- 选项：A 4 Mi（约 428 MB）；B 3.5 Mi（约 374 MB）；C 用户另定（3 Mi 约 321 MB）。
- 总控建议：A。
- 正文：§4.8、§6.3、§8.4 MM-21、INV-11；RU04-E6。

**QD-09　标记选定规则与 PEM 行片**
- 问题：两条规则：
  1. 恰好覆盖整段的区间里取最具体的标记，作为唯一规则，取代“沿用历史缺口”。例如 `GITHUB_TOKEN=ghp_…` 由 `[redacted]` 变为 `[redacted-api-key]`。
  2. 含 PEM 族区间的段按逻辑行切成行片：与 PEM 正文层相交的行片写 `[redacted-private-key]`，其余写 `[redacted]`。这条优先于第 1 条，`[redacted-nested-value]` 也不例外，其他规则的段覆盖 PEM 时同样适用。

  两条都只改变标记文字和标记个数，不改变遮蔽位置；台账内容哈希一次性变化。
- 选项：A 两条都采纳；B 只采纳第 1 条、PEM 段整段一个标记。B 会使第 4.6 节的 PEM 再入引理失效，生产就必须做确认轮（QD-12 不成立）。
- 总控建议：A。
- 正文：§4.3 第 6 项、§4.4、§4.6、§8.5；RU-04、RU07-A1。

**QD-10　`[redacted-unaligned]` 是否保留**
- 问题：`[redacted-unaligned]` 是否保留在词表里，只用于失败即关骨架。
- 选项：A 保留；B 不保留：骨架改写 `[redacted]`，不再产出该标记，已落盘内容里出现时仍按原子标记识别。
- 总控建议：A。
- 正文：§2.3 `MARKERS`、§4.7、§4.8、INV-08；RU-04。

**QD-11　文末截断**
- 问题：前缀 token 位于文末、且前缀后至少 4 个字符时，按截断形态遮（MM-14）。未获批之前，文末不是切点。JSON 字面量的终点在任何情况下都不是切点。
- 选项：A 采纳；B 不采纳。
- 总控建议：A。
- 正文：§3.4.1、§4.2、§8.4 MM-14；RU-04。

**QD-12　生产不做确认轮**（R3(f)）
- 问题：生产不再对输出跑第二遍确认，改为约 1/64 的确定性抽样观测，不改输出，观测结果在 warn 中带残余类判定。这一做法成立有两个前提：
  - 第 4.6 节的七条构造要素与引理 R、F、K、L、S、P、T（T 为截断再入）覆盖 R3 列出的全部形态；
  - 回归用例 IR-01 至 IR-30 与对应性质测试已经就位。

  残余类 IZ-1 至 IZ-5 只会让第二遍多遮；能按测试端独立判据归因的失败只记报告，归因不到的失败阻塞。IZ-1 至 IZ-4 维持到 DB-19、PF-1、PF-2 落定为止。IZ-5 是第三轮新增的截断再入：x 中通过校验的 JSON 子串在第一遍输出中不再通过校验（典型来源是某个段只部分覆盖它，例如 `password=abc{"a":"token='q","b":"x"}`），x 中被截断的读法在第二遍不再截断，越过原终点多遮。相应 DB-17 子项待决时，被截部分已由归属规则遮住；子项获批后范围扩大。IZ-5 没有消除条件，长期按测试端判据归因并抽样观测。
- 选项：A 采纳；B 生产做确认轮，每次输出再处理一遍，耗时约翻倍。
- 总控建议：A。若 RU-09 实测出现无法归因的失败，就回到引理补条件，补好之前不进入 RU-11。
- 正文：§4.6、§6.5、§9.6、§9.7、INV-05、§12 RK-08、RK-11；RU04-E15、RU06-K11、RU07-P5、RU09-A9、RU-12（抽样）。

**QD-13　PF-1：前缀 token 从词中命中时扩到词首**
- 问题：没有左边界的前缀 token（`fmt.google-api-key`，以及 DB-03 未获批时的 `fmt.openai-key`）从 `[A-Za-z0-9_-]` 词的中间命中时，区间是否向左扩到词首（MM-22）。不扩时，`ghp_<36 位>AIzaSy_-…`、`ghp_<36 位>sk-…` 第二遍会产生新遮蔽：v2、v3 只遮后段，HEAD 靠多轮才遮住两段。
- 选项：A 扩到词首（多遮，例如 `task-scheduler-module` 整词被遮）；B 不扩，把该形态列为幂等残余类 IZ-4。
- 总控建议：A。
- 正文：§3.4.1、§4.6、§8.4 MM-22、INV-05；RU05-F10。

**QD-14　词典**
- 问题：(a) `credential(s)` 是否作为文本模式的后缀，代价是误伤 `credentials: 'include'`；(b) `pwd` 是否只在 ODBC/ADO 连接串语境启用。
- 选项：(a) 采纳或不采纳；(b) 限连接串语境、任意语境或不启用。
- 总控建议：(a) 采纳；(b) 限连接串语境。
- 正文：§3.5.1、§8.4 MM-04；RU06-K1（V6-2）。

**QD-15　分隔符**
- 问题：`??=`、`||=` 是否启用；裸键 `=>` 是否启用。引号键 `=>` 已由已批准必遮项 L12b 启用，不在本问。
  - 裸键 `=>` 不启用时，带空格的 `token => "x"` 进 backlog（BL-12）；
  - 无空格的 `token=>"x"` 走运算符前导值，在 QD-16 选项 A 下仍会遮 `x`，`>` 由 DF-01 放行。
- 选项：每一项分别采纳或不采纳。
- 总控建议：`??=`、`||=` 采纳；裸键 `=>` 不采纳。
- 正文：§3.5.2、§3.5.6、§8.4 MM-05、§8.7 BL-12。

**QD-16　运算符前导值的适用范围**
- 问题：L12c `PASSWORD=="SYNTHETICq"` 是已批准必遮项。按“运算符串后紧接值时继续求值”实现时，它与无空格的压缩代码字节同构（MM-20）。
- 选项：
  - A（默认）：对所有键生效。`if(token=="x")`、`token==="x"`、`token=>"x"` 中的 `x` 被遮；带空格的 `if (token == "x")` 不受影响。
  - B：只在键为全大写常量名 `[A-Z0-9_]+`、且运算符串后紧接引号或容器开符时生效。B 仍覆盖 L12c，压缩代码不受影响；但 `dbPassword=="x"` 这类混合大小写键的同形值外露（四版与 H 也外露，不构成回退，BL-21）。

  两个选项下，`DB_PASSWORD==SYNTH`、`JWT_SECRET=!SYNTH` 都由裸值 E 遮住。
- 总控建议：A（安全优先）。
- 正文：§3.5.2、§3.5.3、§8.4 MM-20、§8.7 BL-21；RU06-K9。

**QD-17　复合键对所有值形态生效**
- 问题：删除 v3 的 E5，复合键对所有值形态生效。这会改变 I26 的行为，属于多遮（MM-02）。
- 选项：采纳或不采纳。
- 总控建议：采纳。
- 正文：§3.5.1、§8.4 MM-02。

**QD-18　格式与 PEM 扩展候选**
- 问题：以下候选是否启用：JWE；`MIG`、`MHc`、76 列折行；SSH2、PuTTY；`hf_`、`pypi-`、`dop_v1_`、`SG.`、`AGE-SECRET-KEY-1`（MM-11、MM-12、MM-19）。
- 选项：逐条启用或不启用。
- 总控建议：按 D10 的做法，在三仓语料上测出误伤后逐条决定；决定之前都不启用。
- 正文：§3.4.1、§3.4.2、§3.4.4；RU-05、RU-07。

**QD-19　占位凭据的遮法**
- 问题：`hdr.authorization`、`hdr.cookie` 删除了“纯引用占位跳过”与“无字母数字的值不是凭据”两条否决，因为 D9 把 `$VAR`、`{name}` 列为一律禁止的开放类。由此要决定占位怎样处理（MM-23）。代表例 `Authorization: Bearer {{token}}`、`<YOUR_API_TOKEN>`、`$GITHUB_TOKEN`、`${TOKEN}`、`Basic $CREDS`、`Cookie: sid=${SID}` 在 v0–v3、H、Ht 下都原样输出。
- 选项：
  - A（默认）：凭据文法吸收 `${…}`、`$(…)`、`{{…}}` 与起点处的 `<…>` 占位组，占位作为凭据硬遮成 `[redacted-token]`，方案词由 `rel.auth-scheme` 放行，输出 `Authorization: Bearer [redacted-token]`；
  - B：不吸收 `{{…}}`、`<…>`。这两类不算凭据，按“只有方案词”硬遮方案词，占位可见。`$NAME`、`${…}` 在两个选项下都遮。

  恢复占位跳过与 D9 冲突，不作为选项。正文一律按选项 A 书写（【总控裁定】R12），`hdr.authorization` 与 `rel.auth-scheme` 经同一个 `authCredentialAt` 判定（INV-14）；选项 B 只在本项作为推翻时的写法，推翻时第 3.4.3 节凭据文法第 6 条与第 3.8.2 节 token-run 定义同步去掉 `{{…}}`、`<…>`。
- 总控建议：A。RU-10 在三仓语料（文档、Postman 集合、CI 配置）上实测误伤数。
- 正文：§3.4.3、§3.8.2（`rel.auth-scheme` 的凭据条件）、§8.4 MM-17、MM-23；RU05-F2、RU06-A2。

**QD-20　见证闸门并入规则表**（R8）
- 问题：见证闸门并入规则表，`rules/gate.ts` 只做判定。闸门的判定、规则 id、策略 id `evidence-witness-gate-t1-subset-v1`、拒绝格式全部不变，宿主零影响。闸门参数与遮蔽参数分开存放，`sk-` 的闸门参数不受 DB-03 影响。上一版的“升 v2、AWS 与 OpenAI 进子集”移到 QD-21。
- 选项：A 并表；B 不并表，RU-13 取消，闸门保留自己的规则表，两份前缀数据各自维护。
- 总控建议：A。
- 正文：§3.4.1、§7.2 B4、§7.3、INV-09；RU-13。

**QD-21　见证闸门扩展清单**（R8）
- 问题：闸门默认不扩展。候选逐项列出：
  - (a) `fmt.openai-key`（带左边界）进闸门；
  - (b) `fmt.aws-access-key-id` 进闸门；
  - (c) `AIza` 由恰好 35 位放宽（≥35 或 ≥20）；
  - (d) GitHub token、`npm_` 由恰好 36 位放宽到 36–255；
  - (e) fine-grained PAT 由 `22_59` 结构改为 `[A-Za-z0-9_]{50,255}`；
  - (f) Anthropic 由 `sk-ant-[a-z]{2,10}[0-9]{2}-…` 改为 `sk-ant-[A-Za-z0-9_-]{32,255}`。

  每一项都会改变闸门的拒绝集合与策略 id，需要知会宿主。批准 (a)(b)(c) 时，投影守卫会新增命中：`test/Redaction.test.ts:31、32、36`（可以改写），以及“不改”名单中的 `test/evidence-ledger-store-content-transformation.test.ts:33`、`test/production-evidence-ledger-authority.test.ts:497`（需要批准修改，或写带移除条件的豁免）。AWS 形态当前零命中。
- 选项：逐项批准或不批准。
- 总控建议：全部暂不扩展，有实际需要时逐项提出。
- 正文：§3.4.1、§7.3、§9.10；RU-13。

**QD-22　元数据键规则单源**
- 问题：processEvents 与 PCV 的键规则改为“单一词典、元数据子串模式”，与现行正则逐例相同，只增加 T2 的 `passwd`、`passphrase`（多遮），由 `metadata-keys.json` 数据表断言；DB-12 撤回。
- 选项：采纳或不采纳。
- 总控建议：采纳。
- 正文：§3.5.8、§8.6；RU06-A4、RU12-C8。

**QD-23　`pem.block-cover` 默认启用**
- 问题：`pem.block-cover` 默认启用，用自身的文法定义（v3 R13 只作来源备注），按逻辑行片产出，`pendingDifference: ['DB-08','DB-18a','DB-18b','DB-18c']`，每个行片唯一归入一个子项。子项获批只删除对应分支，四项全部获批才删除整条规则。
- 选项：A 采纳；B 不启用块覆盖。B 下 v3 覆盖的缩进、行前缀、头行、DC-08 吞码等位置都会少遮，必须全部列为获批差异。
- 总控建议：A。
- 正文：§3.4.4、§8.2 DB-08、DB-18a–c；RU-07。

**QD-24　契约两项**
- (a) 默认 profile 的 `storeConfigHash` 标签是否按 D6 不轮换。总控建议：不轮换。正文：§7.1 K14、§7.2 B2。
- (b) CON-11：默认 profile 是否继续注入 T3。总控建议：继续注入。正文：§7.4。

**QD-25　DF-04 可扣硬区间**（R6）
- 问题：D8 放行 sourceRefs 字段中已解析引用的纯数字后缀（DF-04）。sourceRef 后缀不是 D8 所说的代理字节，“可扣硬区间”是【总控裁定】，正文已按默认书写，实施等 Gate-0。理由有三条：
  - 作用范围只限字段级，即 `SOURCE_REF_FIELD_NAMES` 中的字符串叶子整体等于已声明的已解析引用；
  - 只放行数字与 `-`；
  - 唯一的消费方 processEvents 是 unknown 来源，没有来源层硬区间。

  默认（【总控裁定】R17）下，`rel.source-ref` 进 `releases.ts`，字段级可扣硬区间，批准清单写入 DF-04 的 `kind: release` 条目。推翻时条目保留，谓词改为只扣软区间。两种形式的实施都等 Gate-0：QD-25 未裁定时 RU-12 不实施 `rel.source-ref`（只会多遮），RU-12 其余部分照常。
- 选项：A 可扣硬区间（默认）；B 只扣软区间，并补上必须仍遮的例子：同一字面出现在 terminal、secret-bearing 的自由文本中照常遮。
- 总控建议：A。
- 正文：§3.2、§3.8.2、§3.8.3、§8.2 DF-04、INV-04 (e1)；RU-12、RU12-C7。

**QD-26　工程安排三项**
- (a) `evidenceFileClass.ts` 在 RU-11 原样移入 `redactionEngine/sourceClass.ts`，修正反向依赖。总控建议：采纳。正文：§2.2、§10.1。
- (b) PERF-L 并入 RU-12；PERF-M 与三个未核实项（`citedRanges`、`#addCodeSnippet`、`stats()`）并入 RU-14；消息级记忆作为后续可选包。总控建议：采纳。正文：§6.7；RU-12、RU14-T3。
- (c) 各包按第 11 节 Gate-0 最低依赖表开工，不等本节全部裁定。未裁定的项按表中“未裁定时的实现”处理，凡涉及少遮的一律维持遮蔽；QD-07、QD-08、QD-09 未裁定时 RU-04 不开工；QD-25 未裁定时 RU-12 不实施 `rel.source-ref`；QD-32 须在 RU-15 之前裁定。第 13.1 节“阻塞的包”一列与该表一致。总控建议：采纳。正文：§11 Gate-0 表。

### 13.3 Gate-1 事项（RU-10 差异报告之后）

**QD-27　第 8.2 节 DA、DB 逐条**（R6）
- 问题：第 8.2 节 DA、DB 的每个编号（含子项）分别批准或否决，不允许整档一键批准。
  - 可以在 Gate-0 先裁，先裁获批的“引擎不产出”项就不必写补充规则；最迟在 Gate-1 依据 RU-10 差异报告裁定。差异报告以“去掉补充规则的变体”列出各项若批准将释放的位置。
  - DF-05 按 R6 改列为 DA-05。
  - DB-06 拆成 a、b、c；DB-17 拆成 a 至 e；DB-18 拆成 a、b、c；新增 DB-19。
  - DB-07 随 DB-01 一起决定。悬空键下一行带行号栏时，分支 2 从行号栏起点（含行首水平空白）到值末尾产出一个软区间（【总控裁定】R20）：未批准时 `5: token:\n6: SYNTHETICv` 输出 `5: token:\n[redacted]`，获批时输出 `5: token:\n6: [redacted]`；v2、v3、H、Ht 输出 `5: token:\n[redacted] SYNTHETICv`。
  - DB-17 的五个子项由四条归属规则承接（【总控裁定】R13）：`kv.retain-literal-overrun`（a、b）、`hdr.url-userinfo.retain-overrun`（c）、`hdr.authorization.retain-overrun`（d）、`src.retain-literal-overrun`（e）。归属规则本身不扫描，承接主规则打了 `overrun` 标签的部分；子项获批时删除对应归属分支。DB-17 子项获批会扩大幂等残余类 IZ-5（只让第二遍多遮，QD-12）。
  - 否决某个子项即永久维持遮蔽：对应的补充规则或分支转为普通规则，但保持硬区间（`RuleSpec.retainedBy` 记决定编号，第 3.7 节第 8 项断言），否则 `rel.ze1` 会放掉 DB-04 的 `=` 或 DB-05 的 `>`，否决反而变成放行。
  - DB-09 需要用户明确推翻 D8 的“已对项目文件索引解析”前提。
  - DB-17 的 R 包括行内 JSON 片段和非自身键的键字面量（【总控裁定】R27，由此产生的少遮按读法分别归入 DB-17a、DB-17b、DB-17d、DB-17e，见第 8.2 节 DB-17 共同说明）。
- 总控建议：
  - 批准：DA-01、DA-03、DA-05；DB-01（连同 DB-07）、DB-03、DB-04、DB-05、DB-06a、DB-06b、DB-06c、DB-10、DB-17a 至 DB-17e、DB-18a、DB-19；
  - 中性：DB-02、DB-08；
  - 不批准：DB-09、DB-11、DB-13、DB-14、DB-15、DB-16、DB-18b、DB-18c。
- 正文：§8.1、§8.2、§8.3、§9.4；RU-10、RU-11。

**QD-28　DC 档维持遮蔽**
- 问题：DC 档维持遮蔽，误伤靠路由（方案 C 回读、见证 profile）解决，即不推翻 D9。
- 选项：维持；或逐条推翻 D9 的对应部分（即使推翻，PAIR 集里泄漏的一侧也必须继续遮）。
- 总控建议：维持。
- 正文：§8.2 DC、§8.6、§9.5。

**QD-29　分列位置的确认**（R6）
- 问题：多轮级联中的语法字符（DA-02）与 HEAD 失败即关产物（DA-04 中 QD-05 没有排除的部分）不能用规则恢复，也不是 INV-04 的通道。它们留在期望里，新引擎遮不到就是违例，切换停在 Gate-1，按样本列出四类：
  - (1) 级联位置中属于封闭语法集合 `{ } ( ) [ ] ; , :` 或保留字 `case` 的；
  - (2) 级联位置中的空白与其他字符（第一轮核查实测约 75% 不是语法字符）；
  - (3) 失败即关的未知形态；
  - (4) DA-03、DB-10、DB-13 若出现违例，也一并列出：DA-03、DB-10 按 QD-27 的批准建议在 Gate-1 逐样本确认；DB-13 默认否决。
- 选项：逐样本 A 批准，经批准清单的 visible 区间释放；B 否决，相应位置继续是义务，修规则让新引擎遮住，或由用户另行指定处理方式。
- 总控建议：(1) 批准；(2)、(3) 看报告逐样本定，默认否决；(4) 中 DA-03、DB-10 按 QD-27 建议批准，DB-13 默认否决。
- 正文：§8.1、§8.2“分列位置的确认”、INV-04 表下说明、§9.4 第 4、6 步；RU09-A2、RU-10、RU-11。

### 13.4 告知项与其他事项

QD-30、QD-31、QD-33 是已按【总控裁定】默认实施的口径，请用户知悉，可以推翻；QD-32、QD-34 是带选项的决定项。

**QD-30　D8 第二通道 (e2) 的读法**（告知；【总控裁定】R11）
- 内容：D8 原文只说“渲染时清除代理字节上的遮蔽”。本设计的实施解读如下，已按默认实施：
  - `MatchContext` 不携带声明。PEM 只经 `PemContext` 取得两样与文本形态有关的输入：布尔量 `codeSearchGutter`，与引擎按形态标出的“标注候选行”（末行以 `[evidence] E-` 开头，起点是文首或紧跟 `\n\n`）。两者的位置判定都在 `text/producerBytes.ts`，与 `releases.ts` 共用；
  - 声明 `codeSearchGutter` 时，PEM 状态机只在根视图文首与裸 `\n` 之后，把 `\d{1,7}: ` 当作透明前缀。块覆盖不读声明，文法与 v3 相同，覆盖到的行号栏字节由 D8 后处理扣除；
  - 候选行的正文判定照常进行；只有声明缺席时才会有的停止行区间与块覆盖延伸写进候选行旁表（经 `emitCandidateOnly`）。块覆盖的字符类不含 `[`，不会进入候选行，所以旁表里块覆盖那部分按文法恒为空；
  - D8 后处理按当次声明决定旁表去留：末行与登记逐字相等就丢弃这些位置，否则并回硬段。缓存存的是 D8 后处理之前的结果，键只有文本，与声明无关（R7）；
  - 正文判定照常的后果：标注紧跟截断 PEM 的正文、路径里有 ≥16 的 base64 段时，即使已登记，路径段也写 `[redacted-private-key]`，固定字节仍可见，例如 `[evidence] E-1=[redacted-private-key]:1-3`；
  - 第二遍依赖前提 PF-2：第一遍由引擎在 `EngineResult.annotationEcho` 中返回渲染后的末行与其代理区间（不进 report），`DeveloperRedactor` 把它登记进标注 LRU；字段级 sourceRef 的输出叶子同样登记。锚点 RU12-C9，覆盖缓存命中与不命中两条路径。
- 可推翻的方向：
  - B：登记行整行退出 PEM 判定，路径字节也一并退出（第二轮第 3.4.4 节曾这样写，已作废）。分析阶段依赖声明，缓存键必须包含声明；
  - C：更严，标注行照常可以作停止行。代价是 `key.pem` 之类路径中的短段会被遮，而历史各版都不遮。
- 总控建议：维持。
- 正文：§0.2 第 3 点、§1.3 原则 2、§3.4.4 返工点 3、§3.8.1、§3.8.3 第 6、7 步、INV-04 (e2)、§8.2 DF-02、DF-03、§9.6、§9.10；RU04-A4、RU07-P6、RU12-C9。

**QD-31　行终止口径**（告知；【总控裁定】R5、R18、R29）
- 内容：全设计只有两种字符原语，由 `text/lexer.ts` 单源提供：
  - `isSpace` = ECMAScript `\s`（含 U+2028、U+2029、U+FEFF），用于跳过与边界；水平空白 = `isSpace` 减 `\n`、`\r`；
  - `physicalLineEnd` = `\n`、`\r`、`\r\n`（算一个），用于一切“到行尾”读法，以及全部按行的判定：悬空、缩进、行号栏、行级 JSON 校验、PEM 逻辑行、渲染的换行守恒。

  U+2028、U+2029 在行内是水平内容：不开新行，处在被遮段内时照遮，与 v0–v3、H、Ht、Hs 一致，不少遮。例如 `token:` 后接 U+2028 再接值，不再是悬空键，值在同一行上由裸值 E 遮住，与历史各版相同。第二轮“行结构按四个行终止切行、读法终点按物理行尾”与“PEM 守恒不认 U+2028、U+2029 的局部例外”两种写法作废，统一为上述口径。细化共五处：
  1. 统一行终止：如上；
  2. （并入第 1 处）PEM 逻辑行与渲染的换行守恒按 `physicalLineEnd`，不再是 PEM 的局部例外；
  3. YAML 块指示符之后允许跟一个以空白开头的 `#` 注释，只会多遮；
  4. 跨行形态 X 中，Basic、Bearer 以外的方案词，下一行首记号后接“`:` 加空白”时不取作凭据，避免把 YAML 子键硬遮（BL-20）；
  5. 来源层的局部例外（【总控裁定】R29）：`src.terminal-env` 的行首前缀取到行尾，以及 `src.secret-bearing-every-value` 的键值行、YAML 块与悬空、序列项，沿用 T3 只认 `\n` 的口径，孤立 `\r` 在段内照遮，由渲染按换行守恒放回。理由是实测：Ht 对 `export TOKEN=abc def` 后接孤立 `\r` 再接 `SYNTH…` 遮到文末，Hs 在 10 个孤立 `\r` 探针上都越过 `\r`；若按 R18 的字面在 `\r` 截止，会相对 Ht、Hs 少遮，又没有对应的差异条目。按行的结构判定在来源层仍按 `physicalLineEnd`。`src.terminal-verbose-header` 的头行整值按 `physicalLineEnd` 截止（与 T3 同位），`src.netrc` 是记号读法，二者不在例外之内。这一处是对 R18 字面的局部例外，总控按“只维持遮蔽”裁定采纳（R29）；用户若要求统一按 `physicalLineEnd`，须另列一条 DB 子项（相对 Ht、Hs 少遮）交用户。
- 可推翻的方向：把 U+2028、U+2029 当行终止，会在被遮段里放回它们或在那里截止读法，相对 v3、Ht、Hs 少遮，须新增少遮差异交用户确认；第 5 处若改为在孤立 `\r` 截止，同样须列为差异。
- 总控建议：维持。
- 正文：§3.5 字符口径、§3.4.3、§3.4.4 返工点 2、§3.6、§2.2 `text/lexer.ts`、INV-06；RU06-K10、RU08-S9。

**QD-32　回退切换时追加分片的受限删除**（【总控裁定】R21）
- 问题：切换之后若已经有发布合并向追加分片写入了行，回退提交要同时删掉这些行，回到旧引擎期间暂停发布棘轮。单调把关脚本只对这一种删除放行，条件全部成立：
  - 提交说明含“回退切换 <切换提交>”；
  - <切换提交> 是 HEAD^ 的祖先；
  - 每个被改动的追加分片在 HEAD 中与它在 <切换提交> 中逐字节相同，即删去的行恰为该切换提交之后新增的行（用 `git show` 核对）。

  基线分片不变，批准清单只许收窄。这取代上一稿“提交说明引用台账中的回退决定条目”的写法。代价是暂时放弃新引擎发布后新增的遮蔽义务。RU-02 默认实现这一例外，推翻时同一包去掉它。
- 选项：A 接受；B 回退时不删除。B 下旧门面可能遮不到这些新增位置，门禁失败，回退就不再是纯 revert。
- 总控建议：A。
- 正文：§12.2、§9.4、INV-01′；RU02-A3、RU-15。

**QD-33　类型标注赋值的语句终点计入尖括号**（告知；【总控裁定】R16）
- 内容：`kv.typed-declaration` 的语句终点取“与键同深度的 `;` 或 `,`、把深度降到键所在深度以下的闭括号、物理行尾”中最早者。深度计入尖括号：`<` 加一；`>` 只在有未闭合的 `<` 时减一；`=>`、`->`、`<=`、`>=` 不计；闭合 `)`、`]`、`}` 先弹出未闭合的 `<`。尖括号计入只用于本规则，不影响其他规则的括号配对。
- 理由：失败即关。计入时，比较运算符里不配对的 `<` 只会让终点退到物理行尾，多遮；不计入时，`let token: Record<string, string> = SYNTH;` 中深度 0 的 `,` 提前结束语句，`SYNTH` 外露（四版与 H 都外露）。
- 效果：`let token: Record<string, string> = SYNTH;`、`Array<Array<string>>` 类型的初值被遮；`let token: T = a < b, c = SYNTH;` 从值遮到物理行尾（MM-08 范围内）；已知残余 BL-16 删除。
- 可推翻的方向：不计入尖括号，`Record<…>` 一类泛型的初值回到已知残余（恢复 BL-16）。
- 总控建议：维持。
- 正文：§3.5.6、§6.2 语句终点、§8.4 MM-08、§8.7 BL-16、§12 RK-30；RU06-K14。

**QD-34　是否启用夜间模糊工作流**（【总控裁定】R25）
- 问题：已批准设计测试要求 4 要求夜间轮换种子约 50 万例。现行 `.github/workflows/ci.yml` 没有 `fetch-depth` 设置，也没有定时任务；GitHub 侧的容量与权限本地无法核实。`fetch-depth: 2` 归 RU-02，与本项无关。
- 选项：
  - A（默认）：RU-09 新增 `.github/workflows/redaction-nightly-fuzz.yml`，每晚以轮换种子约 50 万例运行，失败时上传最小化构件，不写仓库；
  - B：不启用。轮换种子改在提交把关时本地运行（例数可调低，种子与例数写进提交说明），凡改动 `src/agent/utils/redactionEngine/` 的提交都跑一次；固定种子在 CI 照常运行。
- 总控建议：A。可在 RU-09 之前任意时间裁定。
- 正文：§1.1 G5 表要求 4、§9.7、§10.1 `ci.yml` 一行、§11 Gate-0 表 RU-09 行、§12 RK-21；RU-09。

### 13.5 旧编号对照

| 旧编号 | 新编号 | 说明 |
|---|---|---|
| Q-01 | QD-01 | 并入 R1 |
| Q-02 | QD-27 | DB-06、DB-17、DB-18 按子项；DF-05 改列 DA-05；DA-02、DA-04 移到 QD-29 |
| Q-03 | QD-27 | 作为 DB-09 的说明 |
| Q-04 | QD-28 | |
| Q-05 | QD-07 | |
| Q-06 | QD-24 (a) | |
| Q-07 | QD-24 (b) | |
| Q-08 | QD-10 | 补“不保留”时的处置 |
| Q-09 | QD-01 | “追加版本位”已由 R1 取消 |
| Q-10 | QD-17 | |
| Q-11 | QD-18 | |
| Q-12 | QD-20 | 扩展部分移到 QD-21 |
| Q-13 | QD-14 | |
| Q-14 | QD-15 | |
| Q-15 | QD-22 | |
| Q-16 | QD-12 | 加 R3(f) 的前提 |
| Q-16b | QD-02 | 按 R9 缩短 |
| Q-17 | QD-11 | |
| Q-18 | QD-08 | 数字按第三轮重算改为 ≤102 字节/字符、4 Mi 约 428 MB |
| Q-19 | QD-26 (b) | 未核实项统一为三个 |
| Q-20 | QD-09 | 加 PEM 行片 |
| Q-21 | QD-26 (a) | |
| Q-22 | QD-05 | DA-04 本身的确认在 QD-29 |
| Q-23 | QD-06 | |
| Q-24 | QD-16 | 改为带选项的决定项 |
| Q-25 | QD-23 | 块覆盖改用自身文法、按行片产出 |

第二轮各分段提出的临时编号已全部落到上表各项，或落到第 8 节的正式编号：MM-22 至 MM-26、DB-06a–c、DB-17a–e、DB-19、DA-05、BL-16 至 BL-21。第三轮的变化：新增 QD-33（尖括号，R16）、QD-34（夜间工作流，R25）、BL-22；BL-16 在 QD-33 维持时删除，编号不复用；第二轮“登记标注行是内容结束”的临时条目作废，由 QD-30 取代（R11）；关于 U+2028、U+2029 的两条临时条目并入 QD-31（R18）。临时编号到正式编号的逐条对照表随第二轮实测脚本归档到台账 `verification/`（附录 C），正文不再出现临时编号。

---

## 附录 A　评审必须修正项对照

被【总控裁定】R1 取代的几行在“本设计的处理”一栏写明替代机制，用户可以推翻（QD-01）。

| 评审 | 对象 | 必须修正 | 本设计的处理 |
|---|---|---|---|
| 1 | A | AD-13 降到 B 档或收紧 | DB-02，要求 `&name=`，后续敏感键参数只放行 `&name=`；补 `https://h/?password=ab&cd`、`https://h/cb?code=1&client_secret=SYNTH` 等对抗例 |
| 1 | A | 行号栏要求编号连续、≤7 位、同形前缀；terminal 与 secret-bearing 下不释放来源层遮蔽 | `rel.line-gutter` 条件；非 D8 放行只扣软区间，来源层为硬区间 |
| 1 | A | AD-10 需用户明确推翻 D8 前提；不释放 T3 或格式层硬区间 | DB-09 默认不批准；只扣软区间；`.env` 对抗例 |
| 1 | 全部 | `\'` 转义单引号载体 | 第 3.5.4 节；MM-09；G 维度 |
| 1、2、3 | A、B、C | 内存上界计入视图与源映射；分配失败走骨架 | 转义单元映射、后序视图链、1 字节段元数据与稀疏旁表、最坏 ≤102 字节/字符、4 Mi 上限、RangeError 走骨架（第 4.1、6.3 节；R14；QD-08） |
| 1 | A | 锁签名挂在带 `decision.quote` 的条目下；CI 拒绝没有批准的锁变更 | **【总控裁定】R1 取代签名锁**：在仓最小批准清单只放机器字段（差异编号、类型、谓词 id、样本级 visible 区间、`decisionRef`），用户原话留在台账 `decisions.md`。“没有批准不得放宽”由提交把关脚本 `scripts/redaction-expectations-monotonic.mjs` 用 git 检查：新增或扩大的 visible 区间必须属于本提交新增的条目或新增的 `decisionRef`，CI 设 `fetch-depth: 2`；`decisionRef` 是否真实存在，由工作区提交把关者核对 `decisions.md`（CI 读不到台账）。这一点在提交把关脚本落地后才与原要求等价（第 9.4 节） |
| 1 | A | AD-01 中 `:=`、`=>`、`\|` 单列，不援引 D9 | DB-04、DB-05、DB-06a；补充规则产硬区间（R2） |
| 1、2 | B | 撤回 E5 | MM-02、QD-17 |
| 1 | B | 截断说明改为逐字抄录的固定文法，不扣遮蔽，删通配体 | 第 4.2 节 |
| 1、2 | B | 输入上限降低并保证骨架 | 4 Mi，第 6.3 节，QD-08 |
| 1 | B | 少遮条目逐条附对抗例与片段级批准 | 第 8.2 节逐条写必须仍遮的对抗例；**片段级批准改为样本级 visible 区间**（【总控裁定】R1，第 9.4 节） |
| 1 | B | 来源层由敏感词触发；`>X-Session-Id:` 正例 | 第 3.3、3.6 节 |
| 1、2 | B | “值不跨行”不取消悬空键下一行覆盖 | 第 3.5.5 节；本版进一步恢复键与分隔符间跨行，并跳过编号连续的行号栏 |
| 1 | B | 放行宽度锁或发布棘轮；编号一致 | **【总控裁定】R1 取代宽度锁与版本位**：放行宽度由期望底线按位置约束，放行一旦释放了批准清单 visible 区间以外的任何期望位置就是违例。在样本上，这比按字符类归一的签名锁更严，因为签名会覆盖其他样本里的同形位置。发布棘轮改为只追加的追加分片，不带版本号。编号统一见第 11 节与第 13.5 节 |
| 1 | C | 放行感知区间来源；方案词放行加凭据条件 | 硬软区间；`rel.auth-scheme` 与 `hdr.authorization` 调用同一个 `authCredentialAt`（INV-14）；占位组按 QD-19 选项 A 算凭据（R12） |
| 1、3 | C | `[evidence]` 改为调用方传入、逐字匹配 | 第 3.8.3 节端到端调用链（`LoopContext` 回调、PF-2 经 `EngineResult.annotationEcho` 回显登记）；PEM 不读声明，改用候选行旁表（R11，QD-30） |
| 1 | C | `file-line-ref`、`line-gutter` 限位数与连续性 | 第 3.8.2 节 |
| 1 | C | “跳过交给视图”只在确有视图覆盖时成立 | 第 3.5.4 节第 3 条 |
| 1、3 | C | LD-10 默认不批准 | 不做末尾剪除；DC-05 |
| 1 | C | release 类条目加片段签名锁；新版本位；禁用规则的正例转已知泄漏 | **【总控裁定】R1 取代签名锁与新版本位**：release 条目在批准清单中带谓词 id 与 visible 区间，门禁断言三件事：报告的 `releases` 键集合 ⊆ 清单中的谓词；每个条目至少命中一个样本；visible 区间在输出中可见（误伤回归）。保留 `mustStillMask`，以及测试端独立重写的放行谓词与一致性测试；独立重写是当前规格的第二份实现，不是旧版本。新增遮蔽经发布合并写入追加分片。禁用规则的正例转 `known-leaks.json`，不变（第 3.7 节第 2 项、第 9.4 节） |
| 2 | A | 确认轮与预算二选一 | 生产不做确认轮，改为抽样观测；前提是第 4.6 节的引理覆盖 R3 的全部形态，并有对应性质测试（QD-12） |
| 2 | A | AD-11 改为只依赖文本的条件 | `rel.auth-scheme` 文法条件 |
| 2 | A、C | 读法族跳过判据按值起点，配子集引理 | 第 6.2 节 A2 与子集引理；YAML 内层跳过只限分支 1（A5）；变异体 |
| 2 | 全部 | 黑盒交叉校验排除标记字面量子串 | 第 9.3 节第 2 层 |
| 2 | A、C | 短串与 40 轮门禁改为校准折算或确定性计数 | 第 6.5、6.6 节；RU12-C1、C1′ |
| 2 | C | 裸值线性：值起点跳过、`}` 终点预计算 | 第 6.2 节；不做剪除 |
| 2 | C | wrapped 单引号不加反斜杠 | 第 4.3 节第 7 项、第 4.4 节 |
| 2 | C | 快路径收紧为“无触发词且无 `\u`、`\/`”；说明索引按需构建 | 第 3.3 节（含伴随触发词例外）；第 6.2 节快路径引理 |
| 2 | C | K 按视图深度给公式，步数按原语计数 | `K(D_eff) = (D_eff + 1)·c + D_eff` |
| 2 | C | PEM 保留非 JSON 转义换行的逻辑行切分 | 第 3.4.4 节返工点 2 |
| 2 | B | 行前缀文法加适用条件 | 行号栏要求两行同形且编号连续 |
| 3 | A | 精度层分阶段 | 第 9.3 节 `gatePhase` |
| 3 | A | D8 注解后缀端到端调用链与 layer-contract 影响 | 第 3.8.3 节；B11；RU12-C6 |
| 3 | A | 确认轮默认只在测试期 | QD-12 |
| 3 | A、B | 输入超限与 FP-08 的关系 | QD-08 显式例外 |
| 3 | B、C | 包依赖倒挂 | 引擎核心先行（RU-04）；RU-03 早删排在 RU-02 之后 |
| 3 | B | 守护锚点用精确标识符 | **【总控裁定】R1 改为结构性守护**：src 与 test 中只有 `src/agent/utils/Redaction.ts` 可以定义 `redactDeveloperText`；带提交号的标识符用正则 `/\bredactAt[0-9A-Fa-f]{7}\b/` 拦截；旧目录不存在。守护里不出现任何 blob id（第 9.10 节） |
| 3 | B | DV06 移入少遮清单 | 本版改为行为不变，DB-12 撤回（第 3.5.8 节，QD-22） |
| 3 | C | 门面 `{tool, file}` 形状不变 | K15；第 2.5 节 |
| 3 | C | 词典单源覆盖 `PcvNodeEvidenceRecorder.ts:2569` | 第 3.5.8 节；QD-22 |
| 3 | C | 未闭合空值 `password="` 的输出与 DSP-08 | 零宽标记，与 HEAD 一致 |
| 3 | A | 回退不应要求手动暂停检查 | 检查随 RU-11 引入、随 revert 移除；发布合并之后的回退见 QD-32 |
| 3 | 共性 | 改写 D13、扩展 D8 的条目必须交用户确认 | QD-07；DB-01、DB-09 标为对 D8 的扩展；DF-04 可扣硬区间见 QD-25 |

## 附录 B　触发词表初稿

不区分大小写；带 * 的在命中后逐字核对大小写。最终表由 `rules/table.ts` 汇总生成，并由 `validateRuleTable` 验证每个触发词至少在一个正例中出现（第 3.7 节）。触发命中只给出位置，键的边界由键提取决定：命中可以落在标识符内部，规则从命中处向回取完整标识符（第 3.3、3.5.1 节）。

| 族 | 触发词 |
|---|---|
| 赋值 | `token` `secret` `password` `passwd` `passphrase` `pwd`（只在连接串语境，QD-14） `authorization` `credential`（待定，QD-14） `apikey` `api_key` `api-key` `privatekey` `private_key` `private-key` `private.key` `accesskey` `access_key` `access-key` `access.key`；命令行 `--<敏感键>` 由同一组词驱动 |
| 格式 | `sk-` `sk-ant-` `aiza` `ghp_` `gho_` `ghu_` `ghs_` `ghr_` `github_pat_` `glpat-` `xoxa-` `xoxb-` `xoxp-` `xoxo-` `xoxs-` `xoxr-` `sk_live_` `sk_test_` `rk_live_` `rk_test_` `npm_` `akia`* `asia`* `abia`* `acca`* `a3t`* `eyj`（JWT；JWE 待定，QD-18） `bearer` `curl` `sig=` |
| 头 | `authorization`（与赋值族共用；头名是任何以 `authorization` 结尾的键，不设左边界） `cookie`（含 `Set-Cookie`） |
| URL | `://` `:\/\/`（含 `\/`，按第 3.3 节免除伴随触发词） |
| PEM | `-----begin` `-----end` `mii`*（`mig`、`mhc` 待定，QD-18）；`pem.block-cover` 由 `-----begin` 驱动 |
| 来源层 | `src.terminal-env`：10 个敏感词（子串，M08 取舍不变）与 `setenv`；`src.terminal-verbose-header`：`auth` `cookie` `token` `api-key` `secret` `session` `password` `credential`；`src.terminal-kubectl-secret`：`data:` `stringdata:` `"data"`（伴随 `secret`）；`src.netrc`：`machine` `password`；`src.secret-bearing-every-value` 常开 |
| 不由触发词驱动 | 键字面量（词法阶段的局部候选列表，只能借 `\u`、`\/` 转义生成敏感词）；常开规则。两类都由快路径引理覆盖（第 3.3、6.2 节） |
| 补充规则 | 不另设触发词。`kv.sep.retain`、`kv.dangling.retain` 随关键字层的命中产出；DB-17 的四条归属规则本身不扫描，由主规则读法的 `overrun` 标签归属；`pem.block-cover` 随 `-----begin` |

## 附录 C　台账产出清单

所有文件位于 `<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/`。按 R1，版本归属、旧提交号、blob id、逐版本输出、校准倍数只存在这里；仓内 `test/fixtures/redaction-history/manifest.json` 的 `ledger` 字段只记下列文件的相对路径与 sha256 摘要。

| 文件 | 内容 | 写入时机 |
|---|---|---|
| `redaction-unified-design-2026-10-23.md` | 本文 | 已有，随修订更新 |
| `redaction-history-notes-2026-10-23.md` | 历史规则备注：以 U1 为底稿，记四个历史版本的谱系（提交号、blob id）、规则原文要点、第 3.9 节归宿表、第 10.2 节被删除机制的提交清单（`d0462bf`、`dbc078f`、`125a125` 等）、推导记录摘要与 v3 倍数 | 已有（2026-10-23 起草，2026-10-26 整理）；RU-01 后回填推导数据，RU-15 定稿 |
| `redaction-unified-2026-10-23/` 下的 U1–U7、`migration-plan.md` | 审查报告与迁移计划 | 已有 |
| `redaction-unified-2026-10-23/derivation/` | 推导脚本、投影脚本、运行记录与自检 (a)–(h) 的输出（第 9.2 节）；台账归属全量（版本位、`fc` 与 `cascade` 分类、逐版本输出的 gzip JSONL、提交号与 blob id）；v3 在三仓语料上的逐行指纹；调研报告 practice.md 的副本（D 组出处，QD-04）；剔除脚本及每次运行的输入与输出；仓外联表工具；发布合并脚本；`release-<日期>/`（每次发布的新增位置与三仓逐行指纹）；回退记录（若发生） | RU-01 起，各包按需追加 |
| `redaction-unified-2026-10-23/differences-<日期>.md` | 差异报告（全表引擎与去掉补充规则的变体两遍）、误伤棘轮报告、用户逐条批准的摘要与剔除清单摘要。逐位置清单放在 `derivation/` | RU-10、Gate-1 |
| `redaction-unified-2026-10-23/redaction-backlog.md` | 第 8.7 节 BL-01 至 BL-22（BL-16 在 QD-33 维持时删除，编号不复用）与后续新增的残余项，每项写来源 | RU-15 |
| `redaction-unified-2026-10-23/verification/` | 第一轮核查结果（附录 E 引用其条目）、核查者的实测与模拟脚本、第二轮与第三轮各分段的实测脚本、临时编号到正式编号的对照表 | 2026-10-26 由总控从 AlembicAgent 的 git-ignored 工作目录迁入，已去掉本机路径 |
| `redaction-unified-2026-10-23/patches/` | 暂停补丁 `RED-P4c-paused.*`（PEM 状态机 6 子句，RU-07 采纳）与 `RED-P4e3-paused.*`（T3 三条修补，RU-08 审阅后吸收）的副本；仓内工作副本在 git-ignored 的 `tmp/review-patches/` | 2026-10-26 由总控复制 |
| `decisions.md` | 用户逐条决定的原话、差异编号与剔除清单摘要；批准清单的 `decisionRef` 指向这里的条目 | Gate-0、Gate-1 |

以上文件都不得包含本机绝对路径、用户名或密钥。

## 附录 D　修订轮缺口对照

本表是修订轮的记录，保留原样，只做三处改动：改正第 17 行的计数；第 3 行按现行写法改述（R11）；Q 编号按第 13.5 节换成 QD 编号。表中的包号（RU-1 至 RU-11）是上一版的，对照见第 11 节开头。这 21 处缺口经第一轮核查复核，8 处已修、13 处部分修复，第二轮与第三轮的处理见附录 E。

| # | 缺口 | 处理 | 位置 |
|---|---|---|---|
| 1 | 历史并集覆盖：键与分隔符间跨行、R4 `=` 形态与跨行凭据、键字面量 JSON 转义 | 键后允许任意空白；`hdr.authorization` 接受 `\s*[:=]\s*` 与跨行凭据；键字面量解码；补样本与锚点；第 8.3 节改为以差异报告为准的预期 | 3.4.3、3.5.1、3.5.2、8.3、9.1、RU-2 F2、RU-3 K10 |
| 2 | 已批准必遮项（测试要求 8）：L10a、L12c、L12b | 精度层强制完整集合并给出条目到规则的对应；容器反引号读法；运算符前导值；引号键 `=>` 启用；L12c 与压缩代码的冲突交 QD-16 | 3.5.2、3.5.3、8.4 MM-20、9.3、QD-15、QD-16 |
| 3 | D8 代理字节与硬区间 | D8 声明放行可扣任意区间（只限声明字节）；PEM 在声明的行号栏处取透明前缀，标注行改用标注候选行旁表（QD-30；修订轮原写“登记标注行视为内容结束”，第三轮按 R11 改） | 3.2、3.4.4 返工点 3、3.8、INV-04 |
| 4 | 幂等反例 | 记号原子化、E 从记号后起算；凭据条件接受标记核；PEM 标记分配与再入引理；已遮判定一般化；反例写成回归用例 | 3.4.4 返工点 4、3.5.3、3.5.4、3.8.2、4.6 |
| 5 | JSON 载体合法性与 wrapped 层级 | JSON 字面量边界截断（DB-17 待批）；wrapped 层级由原文键引号反斜杠数决定；JSON 合法性不对当前门面断言 | 4.1、4.3、8.2 DB-17、9.3、9.6 |
| 6 | v3 PEM 覆盖位置未列差异；DB-08 矛盾；YAML 序列 `-` | `pem.block-cover` 恢复与 v3 R13 并集，DB-18 分项；DB-08 改正；DB-06 加 `-` | 3.4.4、8.2 DB-06、DB-08、DB-18 |
| 7 | HEAD 失败即关与级联进入期望；DA-02 口径 | 推导分列 `fc`、`cascade`、`head-failclosed`；DA-02 收窄到语法字符并覆盖位 32；新增 DA-04；不适用默认恢复的类别写明 | 8.1、8.2 DA-02、DA-04、9.1、9.2、QD-05、QD-29 |
| 8 | DB-12 泄漏面 | 元数据子串模式，行为与现行逐例相同；DB-12 撤回 | 3.5.8、QD-22 |
| 9 | RED-P3b 夹具外迁与投影守卫；SYNTHETIC | 投影守卫测试；PEM 夹具迁移名单；生成器源码可改写、输出不变；SYNTHETIC 规范化与守护 | 9.1、9.7、9.10、RU-0 |
| 10 | YAML 子集引理 | 外层模式栈识别子键块指示符并整块遮；引理改为“每行处理相同” | 3.5.5、6.2 |
| 11 | 线性与内存论证漏洞 | 删全局视图预算；转义单元映射与伸缩求和；80 字节/字符、4 Mi；跨兄弟单调映射指针；记号属性预计算；语句终点逆向栈；快路径引理含 `"data"` | 4.1、6.2、6.3、3.3 |
| 12 | 悬空键分支 1 对代码的误伤 | 分支 1 只适用 `:` 与块指示符；MM-06 如实披露 | 3.5.5、8.4 |
| 13 | DA-01 未获批时的默认 | 默认词表 `{Basic, Bearer}`（不触及历史位）；DA-01 只管扩展词表，历史位逐词标注 | 3.8.2、8.2 DA-01 |
| 14 | 见证闸门与 DB-03 | `gateParams` 独立，`sk-` 闸门始终带左边界 | 3.4.1、QD-20、RU-2 F8、RU-8 G4 |
| 15 | 不变量表述 | INV-04 列全五条通道；INV-03 相同声明下比较并列 D8 例外；三条骨架路径都列 FP-08 例外 | 4.8、5、QD-08 |
| 16 | 残余漏遮与 backlog；Set-Cookie 判据 | BL-01 至 BL-15；Set-Cookie 按 cookie 计第一对 | 3.4.3、8.7 |
| 17 | 超线性排查形态 | 补 SAS、底线主导、近似头名、未闭合 `${`、sweep B 族；`splitNameTokens` 线性与等价锚点；三个未核实项（`citedRanges`、`#addCodeSnippet`、`stats()`）在 RU-10 核实（第二轮统一计数；新包号为 RU14-T3） | 6.4、RU-5 S7、RU-10 T3 |
| 18 | 误伤棘轮归因 | 恢复三方向报告与归因阻塞；ZE-1 等还原行数 | 9.12、RU-6 W7 |
| 19 | 拆包顺序与文件事实 | 文件移动放到 RU-6；按 `git grep` 修正导入方；`evidence.ts` 只改注释 | 2.2、10.1、11 |
| 20 | 权威标注 | G2 拆分用户决定与总控解读；10-18 引用改为台账记录措辞 | 0.1、1.1 |
| 21 | RED-P4f 遗留第 2 条与 FP-03 接线 | 转义换行规范化重出；sourceRef 声明落点与核实分支；缓存键改为声明集合 epoch | 3.8.3、4.4、6.6、RU-7 C7 |

## 附录 E　第二轮核查对照

逐条列出第一轮核查（V1–V9）的每个判定与新问题，以及第二轮的处理与位置；第三轮对齐后状态有变化的条目已直接改写并注明“第三轮”，第三轮裁定 R11–R29 的落点见本附录末尾“第三轮对齐”。“已修”指本版对应分段已按核查意见或本轮裁定改写；“部分”指还有分段之间不一致或待补的内容，写明缺口；“交用户”指已写成第 13 节的决定项；“迁移计划”指问题在迁移计划文本里，设计侧已改，计划文本交总控同步；“未处理”写明原因。判定按核查者给出的顺序编号，新问题同样按顺序编号。

**V1（历史并集覆盖、必遮项）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　历史并集覆盖 | 部分 | 已修：头名改为任何以 `authorization` 结尾的键；键字面量改按局部候选；键后允许一个不配对的闭引号；空白、水平空白、行终止统一口径（第三轮按 R18 定为 `isSpace` 与 `physicalLineEnd` 两种原语）；第 8.3 节 v1 行加前提 | §3.4.3 文法第 1 条、§3.5 字符口径、§3.5.1 第 3–4 条、§3.9；§8.3 |
| 判定 2　必遮项 L10a、L12c、L12b | 部分 | 已修：计数改为 24 并列入 N-L15a、N-L15b、N-RENDER1；D 组找到出处并展开，解读交用户；V6-3 的上下文写入 `requiredMask.contexts` | §9.3；QD-04、QD-06 |
| 新问题 1　跨行与紧贴头名截断 | 次要 | 已修：凭据起点在新行上时不做紧贴截断；跨行凭据遇“冒号后接空白或行尾”止于冒号之前 | §3.4.3 第 5 条 |
| 新问题 2　跨行范围超出 R4 | 次要 | 已修：跨行只限形态 X、Y；新增遮蔽列为 MM-24 | §3.4.3 第 4、5、7 条；§8.4 |
| 新问题 3　运算符前导值与块指示符重叠 | 次要 | 已修：块指示符先于运算符前导值判定；指示符由 DB-06a 补充规则维持 | §3.5.3、§3.5.5 |
| 新问题 4　DB-04、DB-05 被 `rel.ze1` 抵消 | 次要 | 已修：补充规则产硬区间（R2） | §3.5.2；§8.1、§8.2；RU06-A3 |
| 新问题 5　Q-24 定性与 Q-14 范围 | 次要 | 交用户：运算符前导值改为带选项的决定项；裸键 `=>` 的实际结果写入分隔符一项 | §3.5.2、§3.5.3；QD-15、QD-16 |
| 新问题 6　容器续串与反引号 | 次要 | 已修：续串按裸值 E；反引号只在同一行内配对 | §3.5.3；MM-10 |
| 新问题 7　键后跨行未跳过行号栏 | 次要 | 已修 | §3.5.2 第 2 条；MM-26 |

**V2（D8、v3 PEM 覆盖）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　D8 代理字节与硬区间 | 已修 | 不再改；带出的残余问题按新问题 3、4 处理 | §3.2、§3.8 |
| 判定 2　v3 PEM 覆盖、DB-08、DB-06 | 部分 | 已修：DB-06 拆成 a、b、c，历史位按实测补 v3 与 Ht、Hs；块覆盖改用自身文法，DB-18a 删去 `#`、`*` 前缀；再入问题见新问题 1 | §3.4.4；§8.2 DB-06a–c、DB-08、DB-18a；§8.3 |
| 新问题 1　块覆盖与 PEM 再入 | 严重 | 已修：按行片渲染；private-key 标记核同时计入正文与续扫门槛；块覆盖区间内的分隔记号放回。模拟器实测 S1–S7 第二遍新增遮蔽为 0 | §3.4.4、§4.4、§4.6 引理 P；IR-01–IR-07 |
| 新问题 2　块覆盖与标记选定 | 次要 | 已修：PEM 段按行片选标记 | §4.3 第 6 项、§4.4、§8.5；QD-09 |
| 新问题 3　PEM 对登记标注行与行号栏的识别期排除 | 次要 | 已修（第三轮）：§3.4.4 返工点 3 已改为候选行旁表，与 §3.8.3、INV-04 一致（R11）；整行退出的写法只作为 QD-30 的推翻方向保留 | §3.4.4 返工点 3、§3.8.3、INV-04 (e2)；QD-30 |
| 新问题 4　`rel.source-ref` 扣硬区间的理由与权威 | 次要 | 已修：“可扣硬区间”标【总控裁定】，交用户 | §3.2、§3.8.2；QD-25 |
| 新问题 5　DB-08 与 DB-18 的划分 | 次要 | 已修：`pendingDifference` 四个子项按行类别唯一归属；END 行前缀由 DB-08 独占 | §3.4.4 子项表；§8.2 |

**V3（幂等）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　“幂等靠构造”的三个反例 | 部分 | 已修：裸值 E 按转义单元前进；定界补并；`authCredentialAt` 接受标记核与带引号的标记核；PEM 再入引理；写明“生产不做确认轮”的前提 | §3.4.3、§3.5.3、§3.8.2、§4.4、§4.6；QD-12 |
| 新问题 1　转义换行公式写成 2^d−1 | 严重 | 已修：换行写 2^(d−1) 个反斜杠，引号写 2^d − 1 个，与 `render.ts` 一致；嵌套 1–4 层实测 | §4.1 层级口径、§4.4 第 5 条；RU04-E10 |
| 新问题 2　返工点 4 与块覆盖叠加 | 严重 | 已修：行片渲染，引理 P3、P4 | §3.4.4、§4.6 |
| 新问题 3　逻辑行分隔与块覆盖渲染 | 严重 | 已修：块覆盖区间内的分隔记号原样放回（R3(a)）。检查区内被其他段吞掉的分隔记号是否放回，列为 DB-19 交用户 | §3.4.4 文法第 7 条、§4.4 第 3 条；§8.2 DB-19；QD-27 |
| 新问题 4　`rel.line-gutter` 不幂等 | 严重 | 已修：可见字节含冒号后的一个空格，接受 `NN:` 紧接标记核（R3(c)）；DB-01、DB-07 改写 | §3.8.2；§8.2；RU06-K11 |
| 新问题 5　`rel.auth-scheme` 吞空白、带引号凭据 | 次要 | 已修：可见字节含方案词后的空白；凭据条件与 `hdr.authorization` 同经 `authCredentialAt` 判定（R3(d)；第三轮统一措辞） | §3.4.3 第 6 条、§3.8.2 |

**V4（JSON 载体合法性）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　JSON 合法性与 wrapped 层级 | 部分 | 已修：截断对全部读法生效，沿视图链逐层；wrapped 层级在产出时计算 | §4.1、§4.3 第 7 项；INV-15 |
| 新问题 1　锚点与键字面量 | 严重 | 已修（第三轮）：截断只排除候选自身的引号键，非自身键的键字面量也算 R（R27）；JSON 键的悬空成员值按值文法求值，字符串遮内侧，原子值与容器写 wrapped，已写入 §3.5.5（R26） | §4.1 第 1 项；§3.5.3、§3.5.5 |
| 新问题 2　截断清单只覆盖五种读法 | 严重 | 已修 | §4.1 第 2、3 项、§4.5 |
| 新问题 3　嵌套内层合法性 | 严重 | 已修：子视图先行，截断事件逐层上交 | §4.1 遍历顺序 |
| 新问题 4　DB-17 补充读法 | 次要 | 已修：DB-17 拆成 a 至 e，各有文法判据，排除名单由测试端独立生成 | §4.1 DB-17 表、§3.4.3、§3.5.3、§3.6、§8.2；QD-27 |
| 新问题 5　wrapped 层级规则 | 次要 | 已修 | §4.3 第 7 项；RU04-E12 |
| 新问题 6　嵌入式 JSON 载体 | 次要 | 已修：JSON 子串包含行内片段；DA-05 的范围不扩 | §4.1 JSON 结构扫描 |
| 新问题 7　RU-01 的 RED 用例前提 | 次要 | 迁移计划：设计侧 RED 改用 `{"a":"password=","b":"x"}` | §9.6、§11 RU-04 |

**V5（HEAD 产物、DA-01、闸门）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　HEAD 失败即关与级联 | 部分 | 已修：级联默认并入期望；失败即关只按 QD-05 排除；DA-02、DA-04 单列为分列位置的确认；未知形态交 Gate-1；骨架落点统一；DA-02 示例改用实测，按三类计数 | §8.1、§8.2、§9.2、§9.4；QD-05、QD-29 |
| 判定 2　DB-12 泄漏面 | 已修 | 保持；守护改为显式列键的 `metadata-keys.json` 数据表 | §3.5.8、§9.5 |
| 判定 3　DA-01 未获批时的默认 | 部分 | 已修：逐词历史位按实测补全；写明默认词表的安全依赖来源层硬区间；RU06-K12 覆盖位 16、32、64 | §3.8.2；§8.2 DA-01 |
| 判定 4　闸门子集与 DB-03 | 已修 | 保持；闸门参数与现行逐字相同（R8） | §3.4.1 |
| 新问题 1　DA-02、DA-04 未获批时的处理 | 严重 | 已修：移出 INV-04(c)，单列确认，未获批停在 Gate-1 | §5 INV-04 表下说明、§8.1；QD-29 |
| 新问题 2　HEAD 位分列顺序 | 次要 | 已修：先算 U | §9.2 第 2 步 |
| 新问题 3　§8.6 数字例外 | 次要 | 已修 | §8.6 |
| 新问题 4　默认词表的凭据条件与占位 | 次要 | 已修；占位的遮法交用户 | §3.4.3、§3.8.2、MM-17、MM-23；QD-19 |
| 新问题 5　闸门 `sk-` 参数 | 次要 | 已修：闸门默认不变，扩展交用户 | §3.4.1；QD-20、QD-21 |

**V6（RED-P3b、YAML、线性与内存）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　RED-P3b 夹具外迁与投影守卫 | 部分 | 已修：按闸门实测复核命中面；守卫无豁免清单；名单矛盾消除；合成值守护的口径与范围 | §9.1、§9.10、§9.11 |
| 判定 2　YAML 子集引理 | 部分 | 已修：只跳过走分支 1 的内层候选，补引理证明 | §3.5.5、§6.2 A5 |
| 判定 3　线性与内存论证的其余漏洞 | 部分 | 已修（第三轮）：映射代价、位置元素计数、E6 与 E9 阈值已修；元数据统一为 1 字节布局加稀疏旁表，删除“规则 ≤127”，§6.3 重算为 ≤102 字节/字符，输出上界统一为 15n + 16 并给出可达构造（R14） | §4.1、§4.3、§6.2、§6.3；QD-08 |
| 新问题 1　投影守卫改用新闸门 | 严重 | 已修：闸门不变时守卫结果等于 RU03-H5；扩展时的命中面写入 QD-21 | §9.10；RU03-H5、RU13-G5；QD-21 |
| 新问题 2　合成值守护的口径与范围 | 次要 | 已修 | §9.1 |
| 新问题 3　迁移名单与“不改”名单 | 次要 | 已修 | §9.10 |
| 新问题 4　类型标注赋值的语句终点 | 次要 | 已修（第三轮）：终点统一为“与键同深度的 `;` 或 `,`、降到键深度以下的闭括号、物理行尾”；尖括号计入深度（R16），§3.5.6 与 §6.2 一致；BL-16 删除，告知项 QD-33 | §3.5.6、§6.2；MM-08、BL-16；QD-33 |

**V7（误伤披露、权威标注、FP-03 与缓存、拆包）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 判定 1　悬空键分支 1 的误伤 | 部分 | 已修：键前有语句关键字时走分支 2；MM-06 改写剩余误伤 | §3.5.5；§8.4 MM-06；RU06-K13 |
| 判定 2　不变量表述 | 已修 | 本版把 INV-04 再改为通道表，(e) 拆成 (e1)、(e2) | §5 |
| 判定 3　残余漏遮与 backlog | 已修 | 第二轮追加 BL-16 至 BL-21；第三轮追加 BL-22，BL-16 在 QD-33 维持时删除 | §8.7 |
| 判定 4　超线性形态覆盖 | 已修 | 本版补 sweep 形态与旧性能用例的迁移表 | §6.4、§9.9 |
| 判定 5　误伤棘轮归因 | 已修 | “上一版→new”方向改读台账里的发布指纹 | §9.12 |
| 判定 6　拆包顺序与文件事实 | 已修 | 本版按 HEAD `a2edf10` 复核行号 | §10 |
| 判定 7　权威标注 | 部分 | 已修：G2 只把原话标为【用户决定】，具体落法标为总控解读；10-18 只引原话“误伤也要处理” | §0.1、§1.1 |
| 判定 8　RED-P4f 遗留与 FP-03 接线 | 部分 | 已修：声明落点改为 `normalizeSourceRefsForEvidence` 的成功分支；DF-05 改列 DA-05 | §3.8.3、§4.4；§8.2 DA-05 |
| 新问题 1　热路径缓存每轮失效 | 严重 | 已修：缓存 D8 之前的分析结果，键不含声明（R7） | §3.8.3、§6.6、INV-16；RU12-C1′、C1″ |
| 新问题 2　sourceRef 声明落点 | 次要 | 已修：限定为字段级 | §3.8.2、§3.8.3；RU12-C7、C10 |
| 新问题 3　`declareEvidenceAnnotation` 的类型落点 | 次要 | 已修：落在 `LoopContext`，并加入 `ToolLoopPort` 的 Pick 列表 | §2.5、§3.8.3、§10.1；RU12-C6 |
| 新问题 4　设计与迁移计划的包编号冲突 | 次要 | 已修：统一用 RU-01 至 RU-15、Gate-0、Gate-1，锚点带包号前缀 | §11、文首编号口径 |
| 新问题 5　超线性形态与旧性能用例迁移 | 次要 | 已修 | §6.4 迁移表、§9.9 |

**V8（全文一致性）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 新问题 1　Gate-0 最低依赖表遗漏 | 严重 | 迁移计划：设计侧 Gate-0 表已补 QD-10、QD-11 与 QD-27 子项；第三轮去重并补 QD-13、QD-19、QD-25、QD-30、QD-31、QD-33、QD-34，第 13.1 节精简清单与之一致 | §11 Gate-0 表；§13.1；QD-26(c) |
| 新问题 2　RU-09 锚点 A9-2 判据写反 | 严重 | 迁移计划：设计侧改为 RU09-A2 | §11 RU-09 |
| 新问题 3　`retainsHistoryFor` 只能填一个编号 | 严重 | 已修：改为 `pendingDifference` 子项数组，只出现在补充规则上 | §2.3、§3.4.4、§3.7、§8.2 |
| 新问题 4　INV-04 与 §8.1 不一致 | 次要 | 已修 | §5、§8.1 |
| 新问题 5　§0.2 第 5 条的事实声明 | 次要 | 已修：区分“四版都遮”与“v2、v3、HEAD 遮” | §0.2 第 5 点 |
| 新问题 6　§8.2 历史位列 | 次要 | 已修：七位按实测逐项标注，DB-06 补 v3，§8.3 改写；§9.4 示例中的 versionBits 随 R1 删除 | §8.2、§8.3 |
| 新问题 7　`rel.auth-scheme` 默认词表的论据 | 次要 | 已修 | §3.8.2 |
| 新问题 8　必遮项计数 25 与 24 | 次要 | 已修 | §0.2、§9.3；QD-04 |
| 新问题 9　代码量估算 | 次要 | 已修：同口径 10,089 行对约 9,050 行 | §0.2、§2.2 |
| 新问题 10　未核实项的个数 | 次要 | 已修：统一为三项 | §6.4、§6.7、RU14-T3、QD-26(b)、附录 D 第 17 行 |
| 新问题 11　值文法表与块指示符 | 次要 | 已修 | §3.5.3、§3.5.5；DB-06a |
| 新问题 12　深度超限写成 wrapped | 次要 | 已修：新增 `literal-interior` 形态 | §2.3、§4.1、§4.3、§4.8；MM-18、§8.5 |
| 新问题 13　PEM 再入引理的措辞 | 次要 | 已修 | §4.3 第 6 项、§4.6 P3 |
| 新问题 14　快路径与伴随触发词 | 次要 | 已修：含 `\u`、`\/` 的触发词免伴随词 | §3.3、§3.7 第 5 项、§6.2 |
| 新问题 15　原则 2、边界测试与 INV-04 | 次要 | 已修（第三轮按 R11 改述）：`MatchContext` 不携带声明；`engine.ts` 只读 `codeSearchGutter` 并传进 `PemContext`（它只由不走缓存的台账入口设置），声明的其余字段只在 `releases.ts` 中读取；PEM 只经 `PemContext` 取得 `codeSearchGutter` 布尔量与按形态标出的标注候选行 | §1.3、§2.2、§2.3、§3.7 第 10 项、§9.10、INV-04 |
| 新问题 16　DF-05 的分档 | 次要 | 已修：改列 DA-05 | §8.2；QD-27 |
| 新问题 17　L-15 的归属 | 次要 | 已修：关键字层与 `pem.stop-line` 取并集 | §3.4.4、§3.5.7；RU06-K1、RU07-P1、RU09-A8 |
| 新问题 18　设计与计划的编号体系 | 次要 | 已修 | §11；§13.5 |
| 新问题 19　G5 与阶段 4 测试要求 | 次要 | 已修：要求 4 恢复；要求 2、6、7 的替代交用户 | §1.1、§9.7；QD-03 |
| 新问题 20　§9.4 差异报告流程 | 次要 | 已修：全表与去掉补充规则的变体各跑一遍 | §9.4；RU-10 |
| 新问题 21　DB-17 与 §4.1 | 次要 | 已修：新增 DB-17c、DB-17d | §3.4.3、§4.1、§8.2 |
| 新问题 22　RU-06 第 7 项与 DB-07 的归类 | 次要 | 迁移计划：设计侧改为 DB-07 随 DB-01、不写补充规则 | §3.5.5、§5 INV-04 表下说明、§8.2 |
| 新问题 23　迁移计划内部的文件归属 | 次要 | 部分：设计 §11 写明 RU-06 依赖 RU-05 导出的凭据文法，Gate-0 表含 RU-14；`known-leaks.json` 的文件归属属于迁移计划，未处理，交总控 | §11 |
| 新问题 24　迁移计划 §5、§6 的完整性 | 次要 | 部分：设计侧把第 4.7 节两条守护分给 RU04-E16，历史备注路径已改正，按包最低集合开工列为 QD-26(c)。迁移计划 §5、§6 两张表不在设计分段内，未处理，交总控 | §11、附录 C |
| 新问题 25　RU-02、RU-11 的事实与 RED | 次要 | 迁移计划：设计侧适配器改为 `applyRedactionFloorWithProvenance`，不再列 RU-11 门面级 RED | §11 RU-02 |
| 新问题 26　文件事实抽查 | 次要 | 已修：sourceRef 落点、AgentRuntime 与 HookSystem 行号漂移、`EvidenceCapture.ts:11`、以 415 个绑定为锚。编排规则 `workflows/parallel-main-fixes.js` 中的 451 不属于本设计，已由总控改为 415（2026-10-26） | 文首、§2.2、§3.8.3、§10；RU04-A3、RU11-W4 |
| 新问题 27　第 13 节的 Q 与正文的对应 | 次要 | 已修（第三轮）：第 13 节每项注明正文位置；各分段的旧 Q 编号已按第 13.5 节对照换成 QD 编号，三处语境相关的替换（闸门扩展 → QD-21，DA-02、DA-04 的确认 → QD-29）已逐处核对 | §13 |

**V9（R1 期望模型）**

| 条目 | 第一轮 | 本版处理 | 位置 |
|---|---|---|---|
| 新问题 1　R1-a：“只增不减”在 vitest 里执行不了 | 严重 | 已修：基线 sha256 常量；跨提交单调用 git 把关脚本检查 | §9.1、§9.4、INV-01′；RU02-A3 |
| 新问题 2　R1-a：删批准表后在仓检查没有数据来源 | 严重 | 已修：在仓最小批准清单 | §9.4 |
| 新问题 3　R1-a：上下文剔除语义未定义 | 严重 | 已修：E(s, c, d) | §5、§9.1 |
| 新问题 4　R1-a：审计与复现 | 次要 | 已修：manifest 记摘要；仓外联表工具 | §9.1、§9.4；附录 C |
| 新问题 5　R1-a：附录 A 的替代关系 | 次要 | 已修 | 附录 A |
| 新问题 6　R1-b：§0.1、§0.2、Q-01、Q-09 的口径 | 次要 | 已修 | §0.1、§0.2；QD-01 |
| 新问题 7　R1-b：Q-16b 窗口偏长 | 次要 | 已修：RU-03 早删并钉住旧引擎；交用户 | §9.10、§9.11、§11；QD-02 |
| 新问题 8　R1-b：`frozenAt` 记提交号 | 次要 | 已修：改为 `frozenRef` 摘要 | §9.1、§9.7 |
| 新问题 9　R1-b：manifest 的版本字段与 schema 名 | 次要 | 已修：`alembic.redaction-expectations/1` | §9.1 |
| 新问题 10　R1-b：`redaction-no-legacy` 用 blob id | 次要 | 已修：结构性守护 | §9.10；附录 A |
| 新问题 11　R1-b：`retainsHistoryFor` 与块覆盖按历史版本定义 | 次要 | 已修 | §2.3、§3.4.4、§3.7 |
| 新问题 12　R1-b：仓内的新旧判定 oracle 测试 | 次要 | 已修：改为一次性 tmp 脚本，结论记台账，仓内只留数据表与正反例 | §3.4.1、§3.5.8、§3.6、§6.4、§9.5、§11 |
| 新问题 13　R1-c：级联位置的默认去向 | 严重 | 已修：级联默认并入期望 | §8.1、§9.2 |
| 新问题 14　R1-c：Gate-1 审批流程 | 次要 | 已修 | §8.1、§9.4 |
| 新问题 15　R1-c：误伤棘轮“上一版→new”的数据来源 | 次要 | 已修 | §9.4、§9.12 |
| 新问题 16　R1-c：回退方案 | 次要 | 已修；截断追加分片交用户 | §12.2；QD-32 |
| 新问题 17　R1-c：RU-01 的改写 | 次要 | 迁移计划：设计侧已改 | §9.2、§11 RU-01 |
| 新问题 18　R1-c：RU-02 的改写 | 次要 | 迁移计划：设计侧已改 | §9.3、§11 RU-02 |
| 新问题 19　R1-c：RU-11 的改写 | 次要 | 迁移计划：设计侧已改 | §9.4、§11 RU-11 |
| 新问题 20　R1-c：RU-15 的改写 | 次要 | 迁移计划：设计侧已改 | §9.4、§11 RU-15 |

**第三轮对齐（R11–R29）**

第二轮由多名负责人分段改写，拼接后发现分段之间的冲突与未落实的配合请求。总控作出 R11–R28 十八项裁定，一致性检查之后补 R29（均标【总控裁定】，用户可推翻），本轮只按裁定与配合请求对齐。下表逐条列出裁定要点与落点。

| 裁定 | 要点 | 落点 |
|---|---|---|
| R11 | (e2) 取候选行旁表：`MatchContext` 不携带声明；PEM 经 `PemContext` 取得 `codeSearchGutter` 与按形态标出的标注候选行；候选行的正文判定照常；只在声明缺席时才有的停止行与块覆盖延伸写入候选行旁表，D8 后处理按当次声明决定去留；缓存与声明无关。删除“登记标注行是内容结束、整行退出 PEM 判定”与“只有 `rules/pem.ts` 与 `releases.ts` 可读 declarations”。引理 P 按此重证幂等，含 PF-2（`EngineResult.annotationEcho` 回显登记） | §0.2 第 1、3 点、§1.3 原则 2、§2.2、§2.3、§3.2、§3.4.4 返工点 3、§3.7 第 10 项、§3.8.1、§3.8.3 第 6、7 步、§3.9 D8 行、§4.3 第 4 项、§4.6 引理 P、INV-04 (e2)、§8.2 DF-02、DF-03、§9.6、§9.8、§9.10、附录 D 第 3 行；QD-30；RU04-A4、RU07-P6、RU12-C9 |
| R12 | 占位凭据：正文默认 QD-19 选项 A（token-run 含 `${…}`、`$(…)`、`{{…}}` 与起点 `<…>`；方案词可见，占位硬遮）；选项 B 只在第 13 节作为推翻时的写法 | §3.4.3 第 6 条、§3.8.2、§8.2 DA-01、§8.4 MM-17、MM-23、§9.5、§9.7；QD-19；RU-05、RU-06 |
| R13 | DB-17 由四条归属规则承接五个子项：`kv.retain-literal-overrun`（a、b）、`hdr.url-userinfo.retain-overrun`（c）、`hdr.authorization.retain-overrun`（d）、`src.retain-literal-overrun`（e）。归属规则本身不扫描，主规则读法给被截部分打 `overrun` 标签，引擎按归属表产出硬区间；`validateRuleTable` 校验每个待决子项恰有一条归属规则；第 9.4 节的变体只去掉归属规则名下的区间。`kv.sep.retain`、`kv.dangling.retain` 仍独立扫描。被否决的子项转为普通规则时保持硬区间（`retainedBy`） | §0.2 第 2 点、§1.3 原则 2、4、§2.2、§2.3、§3.1、§3.4.3、§3.5.3、§3.6、§3.7 第 8、9 项、§3.9、§4.1、§4.5、§4.8、§8.1、§8.2 DB-17a–e 与共同说明、§9.3、§9.4、§9.8、附录 B；QD-27 |
| R14 | 1 字节 `SegmentMeta`，引号反斜杠数与定界对放稀疏旁表，删除“规则 ≤127”；§6.3 重算：峰值 ≤102 字节/字符（4 Mi 约 428 MB），输出 ≤15n + 16，可达构造 E10 约 11.5n、E11 约 5.5n | §0.2 第 6 点、§2.3、§3.7 第 8 项、§4.3 第 1 项、§4.4、§6.2、§6.3、§6.4 E11、§9.9、INV-11、附录 A；QD-08；RU04-E6 |
| R15 | 定界补并只在 `merge.ts` 一处：根上归并之后、非 D8 放行之前，信息来自 `SpanInit.delims` 与稀疏旁表；`MappedSpan` 不带定界坐标；渲染阶段不做定界吸附 | §0.2 第 1 点、§2.1 第 4、8 步、§2.3、§3.5.3、§4.1、§4.3 第 3 项、§4.4 第 1 条、§4.6 要素 6、§6.2、§9.6、§9.8、§9.10；RU04-E15 |
| R16 | 类型标注赋值的语句终点计入尖括号（`<` 加一；`>` 只在有未闭合 `<` 时减一；`=>`、`->`、`<=`、`>=` 不计）。理由：失败即关 | §3.5.6、§6.2 语句终点、§8.4 MM-08、§8.7 BL-16（删除）、§9.1、§9.7、§9.8、§12 RK-30；QD-33；RU06-K14 |
| R17 | `rel.source-ref`：正文按默认写（字段级可扣硬区间，批准清单写入 DF-04 条目）；用户推翻时只扣软区间；实施一律等 Gate-0 | §3.2、§3.8.2、§3.9、INV-04 (e1)、§7.2 B7、§8.2 DF-04、§9.4、§9.6、§11 Gate-0 表 RU-12 行；QD-25 |
| R18 | 行终止只有两种原语：`isSpace`（ECMAScript `\s`）用于跳过与边界；`physicalLineEnd`（`\n`、`\r`、`\r\n`）用于一切“到行尾”读法与按行的判定。U+2028、U+2029 在行内是水平内容，处在被遮段内时照遮。来源层两类“到行尾”读法沿用 T3 只认 `\n` 的局部例外由 R29 确认（QD-31 第 5 处） | §2.2 `text/lexer.ts`、§3.1、§3.4.3、§3.4.4 返工点 2、§3.5 字符口径、§3.5.2、§3.6、§4.1、§4.4、§4.6、INV-06、§8.3 前提、§9.1、§9.6、§9.7；QD-31；RU06-K10、RU08-S9 |
| R19 | 转义引号值的“层级终止”在视图链或转义层级表确定的 JSON 层级上与截断同一终点；关键字层在非 JSON 文本上的层级终止有 14 例实测不比 v0–v3、H 少遮，保留；来源层不用它。由此记入 BL-22 | §1.3 原则 4、§3.5.3、§3.6、§4.6 引理 T-b、§8.2 DB-17 共同说明、§8.7 BL-22、§9.1 |
| R20 | 悬空键下一行带行号栏：分支 2 从行号栏起点（含行首水平空白）到值末尾产出一个软区间；`rel.line-gutter` 获批时放行 `NN: `；未获批时第一遍输出 `5: token:\n[redacted]` | §3.5.5、§3.8.2、§4.6 L-c、§8.2 DB-01、DB-07、§9.5、§9.6 IR-16、§9.8、§11 RU06-K11；QD-27 |
| R21 | 回退切换时追加分片的受限删除：提交说明含“回退切换 <切换提交>”，删去的行恰为该切换提交之后新增的行（git 核对） | §0.2 第 4 点、§9.4、INV-01′、§12.2；QD-32；RU02-A3 |
| R22 | RU-03 早删整文件，前提是基于样本的历史门禁在窗口内始终对生产门面运行 | §9.11、§10.3、§12 RK-26；QD-02；RU03-A2 |
| R23 | 格式层 D 组的出处是调研报告 practice.md 附录 A 的 D 组（RU-01 复制进台账 `derivation/`），第 9.3 节已展开；删除“出处未找到”的说法，不单设问题 | §0.2 第 4 点、§9.3、附录 C；QD-04 |
| R24 | 摘要口径：新模块估算约 9,050 行，对比现行 10,089 行；收益是单一语义、单一期望与可证明的性质，不是代码量 | §0.2 第 1 点、§2.2 |
| R25 | CI：现行 `ci.yml` 没有 `fetch-depth` 也没有定时任务；`fetch-depth: 2` 归 RU-02，夜间模糊工作流归 RU-09；是否启用夜间工作流交用户 | §1.1 G5 表要求 4、§9.4、§9.7、§10.1、§11、§12 RK-21；QD-34 |
| R26 | JSON 键的悬空成员值：候选自身是 JSON 键时，在成员值上按值文法求值，字符串遮内侧，原子值与容器写 wrapped；`jsonShape` 提供成员值区间 | §2.2 `jsonShape`、§3.5.5、§3.9、§4.6 K-c、§9.1、§9.6 JSON 前提 3、§11 RU-06；附录 E V4 新问题 1 |
| R27 | 非候选自身的键字面量也算截断的 R，由此产生的少遮按读法分别归入 DB-17a、DB-17b、DB-17d、DB-17e | §3.1、§3.5.3、§4.1 第 1 项、§8.2 DB-17 共同说明、§9.1、§9.6、§9.8；QD-27 |
| R28 | 嵌入片段（`data: {…}`）里被吞的转义换行不规范化重出，保持有意，不扩大 DA-05 的范围 | §4.1“结构换行”、§4.4 第 5 条、§8.2 DA-05、§8.5、§9.6 |
| R29（第三轮收尾） | 来源层 `src.terminal-env` 的行首前缀取到行尾，以及 `src.secret-bearing-every-value` 的键值行、YAML 块与悬空、序列项，终点沿用 T3 只认 `\n`，孤立 `\r` 在段内照遮、由换行守恒放回；这是对 R18 字面的局部例外，理由是按 `\r` 截止会在 10 个孤立 `\r` 探针上相对 Ht、Hs 少遮且没有 DB 子项；`src.terminal-verbose-header` 的头行整值按 `physicalLineEnd` 截止（与 T3 同位），`src.netrc` 是记号读法，二者不在例外之内。用户可推翻，推翻时须另列 DB 子项 | §2.2 `rules/source.ts`、§3.1、§3.5 字符口径、§3.6、§3.9、§4.1 第 3 项；QD-31 第 5 处；RU-08、RU08-S9 |

第三轮另有几处跨段对齐，不对应单独的裁定：新增残余类 IZ-5（截断再入，第 4.6 节引理 T-b），只让第二遍多遮，QD-12、INV-05、§7.5、§9.6、§9.7、§12 RK-08、RK-11 同步改为 IZ-1 至 IZ-5；第 13 节新增 QD-33、QD-34，并在开头加 Gate-0 精简清单；`RuleSpec.retainedBy` 写入 §2.3、§3.7 第 8 项与 §8.1。

仍未解决的事项（交迁移计划第四轮修订）：
- 迁移计划 `migration-plan.md` 与第 11 节不同步（Gate-0 表、锚点前缀、RU-02 的 `fetch-depth: 2` 与受限删除、RU-03 的早删前提、RU-05、RU-06、RU-08 的 DB-17 归属规则、RU-12 落点、RU04-E6 的 102 字节/字符等），台账文件本轮只读，由总控同步；
- 上表 V8 新问题 23、24 两项交迁移计划第四轮修订；新问题 26 的 451 已由总控改为 415（2026-10-26）。
