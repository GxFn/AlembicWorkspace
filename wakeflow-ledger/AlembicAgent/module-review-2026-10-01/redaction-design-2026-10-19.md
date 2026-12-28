# AlembicAgent 凭据脱敏（Redaction）最终设计

- 日期：2026-10-19
- 对象：AlembicAgent `src/agent/utils/Redaction.ts` 及其全部消费者（证据台账、开发者过程事件、诊断与 stderr）。AlembicCore、Alembic 只作只读参考。
- 基线：AlembicAgent main `b3dbe90`。`Redaction.ts` 自 `b60a61e`（审阅包 L5-P04）以来没有变化，可用 `git diff --quiet b60a61e HEAD -- src/agent/utils/Redaction.ts` 核对。本文行号按 `b3dbe90` 核对过。前期分析按 `72d986d` 引行号；本文引用的文件里，只有 `src/tools/runtime/handlers/recipeProductionAdapter.ts` 和 `src/tools/runtime/handlers/evidence.ts` 在此期间有改动，相关行号已更正。
- 性质：设计文档，尚未实施。结论来自只读代码扫描和 `tmp/` 下的一次性探针，探针已删除，复现方法见附录 A。设计期间没有改动受跟踪文件，也没有执行 git 写操作或 build/check/smoke。
- 关联审阅记录（本目录 `layers/`）：
  - `L5-agent-execution.json`：I26
  - `L5-agent-execution-decisions.json`：P04
  - `L7-agent-evidence-production.json`：C03、P11
  - `L7-agent-evidence-production-decisions.json`：P11
- 输入材料：
  - 五份分析：消费者调用图、实现剖析、失败模式目录、业界做法、证据保真。
  - 三份候选设计：安全优先（safety-first）、按来源分流（provenance-aware）、结构化检测器（structured-detectors）。
  - 三位评审的意见：防泄漏、证据保真、可实施性。
  - 审计主张与六轮复查意见，以及 L5-P4c、L5-P4d 两份补丁。

  这些材料都是本地暂存件，没有入库。本文转述了其中作为依据的数据。
- 所有秘密示例都是合成值，带 `SYNTHETIC` 标记。

---

## 1. 结论摘要

1. **问题本质在结构，不在哪一条正则写错了。** `redactDeveloperText(text)`（`src/agent/utils/Redaction.ts:139`）只拿到一个不带类型信息的字符串，却要同时满足三类需求相反的消费者：
   - 宿主严格链要求逐字节原文；
   - 循环台账的 `evidence.get → coreCode` 与 freshness 要求保真；
   - 开发者事件和台账落盘要求高召回。

   而 `password: Welcome` 与 `token: Token` 这类文本字节同形，单看文本无法区分。所以六轮复查的 6 条阻塞意见里，5 条是“为减少误伤放宽判定，结果产生新泄漏”，1 条是“为堵泄漏收紧判定，结果产生新误伤”。
2. **推荐方案以三位评审合计得分最高的安全优先设计为骨架**（合计 20.5，按来源分流 20，结构化检测器 15.5）。核心是把“不回退”写成可执行的不变量 S：对任一输入，main 上 `Redaction.ts` 的四个历史版本（`246055e`、`1b394ce`、`d113986` 即 b60a61e^、`b60a61e` 即 HEAD）中，任一版本遮住的字符，新输出也必须遮住。检测只增不减，全设计不再有任何按值形态的放行。
3. **误伤不再靠放宽规则处理。** 按 S 的推论，只能通过改路由、改替换方式、改消费端来处理误伤：
   - 移植按来源分流设计的分通道路由：循环台账中 code.read 条目在 evidence.get 时回读文件原文；宿主严格链改走独立的逐字节见证 profile。
   - 移植安全优先设计的三项做法：进程内原文摘要 freshness、证据占位标注、Agent 代理字节原样保留。
4. **共五个阶段。**
   - 阶段 1 只改 `Redaction.ts` 内部：把三个早期版本冻结下来，用黑盒对齐算出它们各自遮住的字符，在 HEAD 输出上补遮。这一步一次性堵住审计确认的泄漏和全部已知回退，包括本轮新发现的 L-13、L-14、L-15。约 2–3 人日，可以单独发布、单独回滚。
   - 阶段 2：台账分通道。消除 coreCode 被剥除、假 fresh、`NN:` 行号丢失三类后果。
   - 阶段 3：严格见证，即 L7-P11 方案 b，跨仓。
   - 阶段 4：冻结 HEAD 规则，改为按位置渲染，并追加高置信格式层和单一 PEM 状态机。用来补上四个版本共有的泄漏缺口，并修复展示误伤。
   - 阶段 5：可选，处理旁路通道和封闭集合例外。
5. **阶段 1 有代价，必须讲明。** 在仍走脱敏的出口里，误伤会回到四个版本的并集水平：
   - 三仓语料的改写行数从 70 升到 101；
   - `test/Redaction.test.ts` 中 I26 的 17 条“源码保持原样”用例翻转；
   - 约 2.8% 文件的在途台账条目会一次性判为 stale。

   这些后果由阶段 2、3 在消费端消除，不靠放宽检测。
6. **需要用户决定的事项，按阻塞顺序列在第 8 节。**
   - D1（基线取四个版本）和 D2（接受阶段 1 的误伤回升）是阶段 1 的前置。
   - D4：循环台账的文件型证据是否允许原文落盘。推荐先用不落原文的“回读”方案 C，这样阶段 2 不必等待 L7-P11 的答复。
   - D5：严格见证能否保存未脱敏源码，也就是 L7-P11 的待答问题。推荐采用逐字节见证，并在写盘前用高置信格式层拒绝含秘密的文件。如果不允许保存原文，严格链对三个仓库都不可用，这一点要明确告知。

---

## 2. 全局视图

### 2.1 调用点与数据流

`Redaction.ts` 只导出 `redactDeveloperText`（`:139`），没有任何 index 转出它。`config/layer-contract.json:80` 把 `processEvents.ts` 的运行时导入限定为只有 `Redaction.ts` 一个文件。仓内导入它的有 4 个文件，共 16 个直接调用点：

| 组 | 调用点 | 输入 | 输出去向 |
|---|---|---|---|
| A 台账 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts:87` 固定注入 redactor → `EvidenceLedgerStore#transform`（`src/agent/evidence/EvidenceLedgerStore.ts:285-296`：先脱敏，再截断到 8000，再算 `contentHash`） | code.read 去掉 `N\|` 后的原文切片；code.search 按文件分组的 `NN: 行`（`EvidenceCapture.ts:331`）；terminal/graph/outline/structure 输出；宿主 capture 的整份冻结文件 | `<dataRoot>/.asd/evidence-ledger/<jobId>/<dim>.jsonl`。读者有 evidence.get/search（回到模型）、checkFreshness（`:241-257`）、knowledge.submit 展开（`submitEvidenceExpansion.ts:67-94` 解析 `^NN:`）、seed（`:561-621`），以及宿主严格链 |
| B 开发者事件 | `src/agent/runtime/processEvents.ts:90,145,175,393,403,413,431,494,536` | 工具回执、LLM 输入输出、nudge、元数据与参数 | onProgress、事件总线、钩子。宿主 `AgentRunProcessEvents.ts` 只再补遮 `sk-`、`AIza`、`Bearer` 三种（`:26-27`、`:1106`），然后发往 Dashboard、SSE 和磁盘工件 |
| C 诊断 | `src/agent/runtime/AgentRuntime.ts:613` | replyFn 的错误消息 | `AgentResult.diagnostics`、logger |
| D 钩子 | `src/agent/runtime/HookSystem.ts:303` | 钩子处理器的错误消息 | hookErrors、run diagnostics、logger |
| E stderr | `AgentRuntime.ts:1141,2200,2353,2397` | nudge 文案 | 非 MCP 模式下的终端 |

**不经过 Redaction 的通道：**

- 模型历史：工具结果原文直接进入模型（`AgentRuntime.ts:2107` `messages.appendToolResult`）。
- 旁路：
  - `tool_call` 进度事件带原始 args（`:1890-1893`）；
  - `tool_end` 进度事件带原始 error（`:2069-2075`）；
  - `AgentResult.toolCalls` 带原始结果。

  宿主 HTTP 聊天路由会把这三样原样下发给前端。

```
工具 handler ─► envelope.text ─┬─► 模型历史（原文，非本设计范围）
                               ├─► processEvents（B 组脱敏）─► 宿主事件、Dashboard、磁盘工件
                               └─► EvidenceCapture ─► EvidenceLedgerStore#transform
                                    （脱敏 → 截断 8000 → sha256）─► JSONL（0644，没有清理代码）
                                        ├─ evidence.get/search ─► 模型 ─► coreCode（按 fs 原文比对）
                                        ├─ checkFreshness（对当前文件切片再脱敏后比哈希）
                                        ├─ seed（再脱敏一次，依赖幂等）
                                        └─ 宿主严格链：content === 原文；Core 用 Buffer.equals 比对
```

### 2.2 按消费者的保真与安全要求

| 消费者 | 逐字节保真 | 展示安全 | 证据 | 结论 |
|---|---|---|---|---|
| W 宿主严格链（capture、Core 直接见证、严格分析、语义评审快照） | **必须**，任何变换都会失败，包括正确的脱敏和截断 | 不由本函数负责；能否原文落盘待用户决定 | `Alembic/lib/service/semantic-review/StrictSemanticReviewRuntimeFactory.ts:244-255`（未捕获过时，把投影中每个文件都 capture 一遍），`:315` 抛 `..._PROJECTION_MISMATCH`；`AlembicCore/src/service/production/StrictFactExecution.ts:543-545` | 只能改走见证通道，调规则修不好 |
| L-文件型：循环台账中带 range 的 code.read 切片、code.search 分组 | **需要**：coreCode 要与 fs 原文比对（`recipeProductionAdapter.ts:163` readSourceRange，`:277` includes）；freshness；`NN:` 解析；切片依赖换行守恒 | **需要**（JSONL 静态落盘） | 误伤后 coreCode 被清空（`:290`、`:308` `unbounded-or-unrelated`） | 冲突集中在这里。台账脱敏对模型**没有保密增量**，因为模型已经看过原文 |
| L-派生：terminal、graph、outline、structure | 低：没有 range，freshness 恒为 unknown（`EvidenceLedgerStore.ts:247-249`） | **需要**：`env`、`cat .env` 一类输出里真凭据最集中 | — | 可以宁可多遮 |
| D 展示（B、C、D、E 组） | 不需要；误伤只影响可读性。例外是元数据里的结构化标识（sourceRefs、`[evidence]` 标注） | **需要**：宿主二次脱敏很弱，Dashboard 和磁盘工件实际依赖 Agent 侧 | 宿主 `AgentRunProcessEvents.ts:26-27` | 高召回 |
| M 模型 | 原文 | 非目标 | `AgentRuntime.ts:2107` | 不纳入 |
| B 旁路 | — | 实际用于展示，却不经过脱敏 | `AgentRuntime.ts:1890-1893, 2069-2075` | 不属于回退，由用户决定是否纳入 |

关键事实（附录 A 给出复现方法）：

- **严格链按项目计量。** 宿主一次会话 capture 整个投影里的所有文件，任一文件被改写，整场失败。按四个历史版本中任一版本会改写的文件统计：AlembicAgent/src 有 18/285，AlembicCore/src 有 11/644，Alembic/lib 有 13/220。所以任何“内容需要脱敏就拒绝写入”的闸门，只要用的是全量规则，三个仓库全部不可用。另外，超过 8000 字符的文件分别有 110、185、88 个，截断是严格链失败的主因。
- **静态暴露。** `EvidenceLedgerStore.ts:473-477` 的 `mkdirSync`/`appendFileSync` 没有指定权限位，所以台账文件是 0644、目录是 0755，也找不到任何台账清理代码。宿主 `Alembic/lib/cli/SetupService.ts:25` 的注释说 `.asd/` 已被 gitignore，但 `:347-351` 只在子仓库模式下写 `.gitignore`，内容也不包含 `.asd`。
- **身份。** `storeConfigHash` 里的脱敏标签一直是常量 `'redact-developer-text-v1'`（`ProductionEvidenceLedgerAuthority.ts:350`），规则变化不会反映到它上面。它参与宿主信任登记：续跑的严格会话会在 checkpoint 中固定 `expectedPolicyHash`（`Alembic/lib/recipe-pipeline/generate/strict/StrictColdStartOrchestrator.ts:582`），标签一变就会抛 `STRICT_SEMANTIC_REVIEW_POLICY_ROTATION_FORBIDDEN`（`Alembic/lib/infrastructure/config/SemanticReviewTrustStore.ts:133`）。

---

## 3. 失败模式目录与根因

### 3.1 合并后的类别

7 条审计主张和 12 段实施/复查记录，合并为 28 个失败模式，在材料中共出现 115 次。其中 18 个在 L5-P4c 和 L5-P4d 两次尝试中都出现过。

| 类别 | 模式数 | 出现次数 | 模式 |
|---|---|---|---|
| 泄漏 | 12 | 47 | L-01 前导运算符守卫放行（`=!x`、`=\|x`、`= <x>`）；L-02 类型名/类型表达式放行（`x?`、`Data`、`X[1]`）；L-03 PascalCase 借上下文佐证放行；L-04 关键字、接收者链放行；L-05 URL 占位符白名单；L-06 `KEY==v`、`KEY=>v`、`KEY::v`；L-07 带行前缀的 PEM；L-08 PEM 短残段与阈值；L-09 PEM 跨字符串拼接；L-10 容器提前闭合；L-11 载体内外判定不一致；L-12 `:=`、`${X}tail`、`??` 等覆盖缺口 |
| 误伤 | 12 | 47 | M-01 PEM 吞码；M-02 PEM 吃掉 `//` 前缀；M-03 URL 占位符被改写；M-04 suffix 键的引用值被遮；M-05 类型注解被遮（出现 12 次，最多）；M-06 运算符开头的源码值被遮；M-07 紧贴的比较或箭头被当成赋值；M-08 复合键；M-09 引号错位；M-10 容器遮到文末；M-11 类型名被当成键；M-12 载体吞掉 `\n` 转义 |
| 流程/可观测 | 4 | 21 | P-01 提交说明夸大效果、`storeConfigHash` 不变；P-02 只有 capture 有变换诊断；P-03 门禁是枚举式语料；P-04 测试中嵌入私用区字符 |

按根因归类：

| 根因 | 涉及的模式 | 模式数 | 出现次数 |
|---|---|---|---|
| RC-1 值形态放行或遮蔽（同形歧义，值侧） | L-01、L-02、L-04、L-05、M-03、M-04、M-06 | 7 | 25 |
| RC-2 源码上下文佐证（同形歧义，上下文侧） | L-03、M-05 | 2 | 16 |
| RC-3 分隔符、键名的词法近似 | L-06、M-07、M-08、M-11 | 4 | 17 |
| RC-4 PEM 正文边界没有可靠锚点 | L-07、L-08、M-01、M-02 | 4 | 20 |
| RC-5 字符串、注释、容器、载体扫描不是真正的词法 | L-10、L-11、M-09、M-10、M-12 | 5 | 9 |
| RC-6 覆盖缺口 | L-09、L-12 | 2 | 7 |
| RC-7 流程与门禁 | P-01..P-04 | 4 | 21 |

在 HEAD 上实测，相对 b60a61e^ 回退的输入有 25 个：目录中 17 个，自构造变体中 8 个。审计确认的真实泄漏是 `.env` 典型写法 `JWT_SECRET=!SYNTHETICpw`：b60a61e^ 会遮住，HEAD 原样保留。直接触发点是 `Redaction.ts:235` 的守卫 `/^[=<>!|]/`。

### 3.2 本轮新发现（均已在四个历史版本上复现，见附录 A）

| 编号 | 现象 | 输入（合成） | 246055e / 1b394ce | d113986（b60a61e^） | b60a61e（HEAD） |
|---|---|---|---|---|---|
| L-13 | 从 `d113986` 起，值字符类改成 `[^\s"',;{}\[\]()]+`，遇到 `( ) [ ] { } ;` 就截断，造成回退 | `password=Pa(ss)word1SYNTHETIC` | `password=[redacted]` | `password=[redacted](ss)word1SYNTHETIC` | 同左 |
| | | `DB_PASSWORD=abcSYNTHETIC;xyz123SYNTHETIC` | 整值遮住 | 露出 `;xyz123SYNTHETIC` | 同左 |
| | | `PASSWORD=${DB_PASS:-SYNTHETICdefault}` | `PASSWORD=[redacted]}` | `PASSWORD=[redacted]{DB_PASS:-SYNTHETICdefault}` | 同左 |
| L-14 | URL userinfo 规则（`:173`）先于裸值规则（`:192`）执行，DSN 尾段露出 | `password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb` | `password=[redacted]` | `password=[redacted]` | `password=[redacted][redacted]@db.example.com/SYNTHETICdb` |
| L-15 | HEAD 的截断 PEM 正文字符类（`:55-56`）吞掉下一行的键名，值反而露出 | `-----BEGIN RSA PRIVATE KEY-----\n<64 位合成 base64>\npassword: SYNTHETICleak` | `password: [redacted]`（正文不遮） | 同左 | `[redacted-private-key]\n: SYNTHETICleak` |
| | | 同上，下一行改为 `api_key: SYNTHETICleak` | `api_key: [redacted]` | 同左 | `\n_key: SYNTHETICleak` |
| V5-1 重新归类 | logfmt 消息里出现 `token: ` 时引号错位 | 见失败目录 V5-1 | 遮住 | 泄漏 | 泄漏 |

V5-1 此前被标为“各版本共有的缺口”，实际是相对 v0/v1 的回退。

其他确认项：

- **格式层四版都漏。** 没有关键字时，`ghp_SYNTHETIC…` 在四个版本中都原样保留；JWT、`xoxb-`、`sk_live_` 同样如此。
- **YAML 块标量与嵌套映射四版都漏**，例如 `password: |` 下面的缩进块，以及 `password:` 下的 `prod: …` 子键。
- **新的误伤。** HEAD 把 `lib/secret_key.rb:10-14` 改写成 `lib/secret_key.rb:[redacted]`，前三个版本不改。受影响的有 `[evidence]` 标注、PCV sourceRefs，以及 terminal `grep -n` 输出的 `path:NN:` 回填。
- **行号前缀被遮。** 如果上一行是悬空的敏感键，code.search 分组里的行首 `NN:`、code.read 显示格式里的 `NN|` 会被当作跨行裸值遮掉（old 与 HEAD 都会），`fileOnlyEntryLabels` 因此少派生一个行号。
- **四版共有的误伤。** `sk-` 规则没有左边界，`task-…` 会被改写；Bearer 规则会改写散文里的 “Bearer token”。

候选设计在评审中暴露的缺陷：

- **结构化检测器设计的第一阶段不具备构造性。** 它把 b60a61e^ 的 BARE 规则串接在 HEAD 输出之后。HEAD 先插入了标记，而旧版值字符类不能以 `[` 开头，所以 URL/DSN 形态在 840 个组合中有 216 个相对 b60a61e^ 回退；它还继承了 L-15。
- **按来源分流设计的渲染器复用历史替换文本，会把另一条基线已经遮住的字节重新写出。** 例如一个 JSON 工具结果里，`JWT_SECRET` 的值是 PEM 私钥，同时还有 `DB_PASSWORD=!…`：原型输出了私钥正文明文，而当前 main 能遮住。
- **L5-P4d 的单调门禁只对照了两条基线**（`test/redaction-differential-safety.test.ts:28-31`），所以 L-13 从来没有被任何门禁看到。

### 3.3 反复出现的模式

| 轮次 | 阻塞项 | 方向 |
|---|---|---|
| P4c 复查 1 | PascalCase 靠括号栈佐证，HOCON、日志、heredoc 中的口令泄漏（L-03） | 放宽导致泄漏 |
| P4c 复查 2 | 去掉 `\|` 守卫后，联合类型别名被改写（M-06） | 收紧导致误伤 |
| P4c 复查 3 | 带 `// `、`cat -n` 前缀的截断私钥块泄漏（L-07） | 放宽导致泄漏 |
| P4d 复查 1 | 正文行前缀与 BEGIN 行前导不同形（L-07） | 放宽导致泄漏 |
| P4d 复查 2 | `${DB_PASS:-默认值}` 被当作占位符放行（L-05） | 放宽导致泄漏 |
| P4d 复查 3 | 兜底路径上，截断尾部短于 16 字符的残段泄漏（L-08） | 放宽导致泄漏 |

- 3 条阻塞落在 PEM 正文边界上。每一条都是复查之前不在 RED 用例或差分语料里的组合（P-03）。
- 历史版本的安全性主要来自“宽字符类加无条件遮蔽”的偶然覆盖。例如 HEAD 的 PEM 正文字符类恰好包含 `/`、数字和空白，所以带 `// ` 前缀的私钥行被一起遮住。补丁每把一段宽区间换成精确判据，就漏出一类写法。
- 规模呈补丁叠加式增长：行数 89 → 460 → 1176 → 1694，正则数 13 → 34 → 77 → 104，并且一直没有收敛。
- 差分安全网只在有限语料上成立：P4d 在自己的语料上做到 0/358 泄漏，但在 12,320 组语法模糊中，有 1,655 组相对 HEAD 泄漏、2,036 组相对 b60a61e^ 泄漏。另有 29 个探针输入违反了 P4d 自设的门槛“任一历史版本遮住的，新版必须遮住”。

下面 8 对泄漏与误伤互为两面，每次补修只是在其中一对里换边：

| 泄漏面 | 误伤面 | 同一段文本的两种读法 |
|---|---|---|
| L-01 | M-06 | `password=!SYNTHETIC…`（口令）与 `MasterUserPassword: !Ref X`（源码） |
| L-02/L-03 | M-05 | `password: Welcome` 与 `token: Token` |
| L-04 | M-04 | `PASSWORD=this.is.SYNTHETIC` 与 `apiKey: this.apiKey` |
| L-05 | M-03 | `postgres://u:$SYNTHETIC@db` 与 `postgres://u:$DB_PASS@db` |
| L-06 | M-07 | `DB_PASSWORD==SYNTHETIC` 与 `if token==None:` |
| L-07/L-08 | M-01 | 截断在行中的私钥正文，与注释里 BEGIN 后面的代码 |
| L-10 | M-10 | 注释、撇号、反引号中的括号 |
| L-11 | M-12 | 同一内容裸露时与包进 JSON 后的判定不同 |

### 3.4 结构性根因

1. **判定所需的信息不在输入里。** redactor 签名是 `(text: string) => string`（`EvidenceLedgerStore.ts:52`）。调用点（`:176-190`）手里有 `draft.tool`、`draft.file`、`draft.range`，却没有传入。`  password: Password;` 在 TS 接口和 YAML 中字节完全相同。
2. **一个函数承担三份互斥的契约。** 逐字节见证（Core 契约写明 content 是 verbatim，见 `AlembicCore/src/domain/knowledge/evidence-ledger/EvidenceLedgerContract.ts:40`）、展示高召回、台账哈希规范，三者共用一把尺。L5-P4d 的差分测试同时断言“(A) 单调必遮”与“(B) 源码逐字”，等于要求一个不存在的分类器。
3. **放行按值形态定义，而口令的取值空间是开放的。** b60a61e 的守卫（`:235`）、类型注解判据（`:423-431`）和 `TYPE_NAMES` 在任何上下文中都生效。在 12,320 组模糊中有 2,562 组相对 b60a61e^ 泄漏，14 种上下文的泄漏数基本相同。
4. **没有统一的词法层，规则串行改写，而且组合不单调。** 前一条规则插入的标记会成为后一条规则的输入。串接旧规则，或在内层载体中多遮，都可能让外层规则失去起点，所以“只加规则”在串行流水线里并不保证不回退。
5. **安全底线没有可执行的定义。** 基线集合从未定下来（P4d 只取两版），门禁靠手写语料，复查总能在语料之外找到写法。
6. **脱敏输出同时是台账哈希规范。** 规则一改，在途条目就被判 stale；改写过的字节对 freshness 不可见，形成假 fresh 盲区。`storeConfigHash` 又不随规则变化，台账身份失真。

---

## 4. 推荐方案

### 4.1 骨架与移植来源

| 设计 | 防泄漏 | 证据保真 | 可实施性 | 合计 |
|---|---|---|---|---|
| 安全优先（safety-first） | 8 | 5 | 7.5 | **20.5** |
| 按来源分流（provenance-aware） | 5 | 8 | 7 | 20 |
| 结构化检测器（structured-detectors） | 4.5 | 6 | 5 | 15.5 |

骨架取安全优先设计：四基线不变量 S、阶段 1 的黑盒并集底线，以及“只改替换、路由、消费端”的误伤处理原则。安全优先设计自己的推论就是“减少误伤只能改路由”，所以按来源分流设计的分通道路由并入骨架，不与 S 冲突。

| 组成部分 | 来源 | 本设计的取舍 |
|---|---|---|
| 不变量 S，基线取四个版本 | 安全优先 | 原样采用（D1） |
| 阶段 1：HEAD 主渲染、夹逼对齐补遮、不动点 | 安全优先 | 采用，另加两项防泄漏评审要求：非规范载体守卫、后置条件自检 |
| 追踪重放（每次替换记下删掉的输入位置）加运行时自检 | 按来源分流 | 阶段 1 只作为测试期的独立 oracle；阶段 4 冻结 HEAD 后作为运行时底线 |
| 渲染只依据原文和遮蔽位置 | 防泄漏评审 | 禁止复用含输入字节的历史替换文本 |
| 分通道：循环台账文件型证据的回读或原文、严格见证 profile、内部 opener | 按来源分流 | 循环台账默认用回读方案 C，原文 b2 需批准；严格见证采用 profile，闸门改为只用格式层 |
| secret-bearing 文件表、台账加固（0700/0600、自忽略的 .gitignore） | 按来源分流 | 采用，并修正“名称优先”规则 |
| 进程内 HMAC 原文摘要做 freshness、evidence.get 占位标注、coreCode 可操作原因 | 安全优先 | 采用 |
| 代理字节原样保留 | 安全优先（检测在全文上运行、渲染时还原）与按来源分流（代理字节的定义） | 只覆盖真正由类型化值生成的字节；PCV sourceRefs 走字段级豁免，需要批准 |
| 单一 PEM 状态机、YAML 块标量与嵌套映射、凭据语法生成器、复查契约 | 结构化检测器 | 作为只增的检测器和门禁，在原文上产出区间后取并集，不串接 |
| 规则写成数据，每条带正反例 | 业界做法（gitleaks `utils.Validate`、Nosey Parker `rules check`） | 采用 |
| 不换标记文字，`storeConfigHash` 只轮换一次 | 证据保真评审、可实施性评审 | 采用 |

### 4.2 不变量

| 编号 | 不变量 | 怎样保证 |
|---|---|---|
| S 零回退 | 对任一输入 x、任一 v ∈ {v0=246055e, v1=1b394ce, v2=d113986, v3=b60a61e}：凡 v(x) 遮住的非换行字符，任何仍走脱敏的出口都必须遮住。 | 阶段 1 用对齐并集补遮；阶段 4 改为追踪重放的位置并集。两者都带运行时失败即关和测试期的精确 oracle |
| A 只增 | 新检测器、按来源追加的规则只能扩大遮蔽集合；对同一文本，任何来源上下文下的遮蔽都 ⊇ 未知来源下的遮蔽 | 规则表结构里没有减规则的分支；性质测试 |
| R 路由 | 减少遮蔽只有两条路：(1) 用户批准的路由，即内容不进入脱敏出口，而进入见证通道或原文回读；(2) 用户逐条批准的封闭集合例外，以及代理字节的定义。默认都为空或关闭 | 路由表和例外表是数据，进入测试与评审 |
| I 结构 | 幂等；裸 `\r`、`\n` 守恒；确定性；不使用模块级可变状态 | 有界不动点；渲染只在被遮区间内放回裸换行；`config/side-effect-doctrine.json` |
| W 见证 | 见证通道条目满足 `content === 输入`，`contentHash === sha256(输入)` | 见证路径不调用任何渲染器；超限、非 UTF-8 在写盘前拒绝 |

“遮住”的口径：x 中的某个字符没有以原样出现在输出的对应位置，就算被遮住。信息等价的情形不算泄漏，例如原文里本来就有与标记相同的字节，或者分隔用的引号在同一位置可见。裸换行视为结构（D3）。JSON 字面量里的转义换行（`\n` 两个字符）在阶段 1 仍按内容严格处理，阶段 4 是否放回由 D3 的子项决定。

### 4.3 架构与模块

```
                         ┌── 阶段 1 ───────────────────────────────────────────────┐
调用点（签名不变） ─► Redaction.ts 门面 redactDeveloperText(text): string
                         │  y3 = redactWithCurrentRules(x)   // 现行 HEAD 规则，代码一行不改
                         │  H⁺ = ∪ hiddenSuperset(x, v(x)), v ∈ {v0,v1,v2}（黑盒、冻结副本）
                         │  残差 = H⁺ \ hiddenSubset(x, y3) \ 换行 ─► 在 y3 上补遮
                         │  后置条件自检 ─► 不动点（≤8 轮）
                         └──────────────────────────────────────────────────────────┘
                         ┌── 阶段 4 ───────────────────────────────────────────────┐
                         │  Floor = ∪ 追踪重放位置(v0..v3)，运行时自检：重放文本 === 冻结原版输出
                         │  M = Floor ∪ T1 格式层 ∪ T2 关键字扩展 ∪ T3 按来源追加（区间都在原文上）
                         │  M = M − 代理字节区间 − 已批准的例外
                         │  渲染一次（按位置）─► 不动点
                         └──────────────────────────────────────────────────────────┘
EvidenceLedgerStore：redactor(text, context?)；进程内 HMAC 原文摘要；内容路由（阶段 2）
evidence.get：带 range 的 code.read 条目在 fresh 时回读原文（方案 C），否则返回存储内容并附标注
ProductionEvidenceLedgerAuthority：严格见证 profile（阶段 3）
```

模块落点（文件名遵守 `config/naming-lint.json` 的驼峰规则；全部是内部模块）：

| 阶段 | 文件 | 内容 |
|---|---|---|
| 1 | `src/agent/utils/Redaction.ts` | 现有实现改名为内部函数 `redactWithCurrentRules`，规则代码不动；新的 `redactDeveloperText` 只是门面；另导出内部的 `redactDeveloperTextWithReport(x): {text, report}`，是纯函数，report 只含计数与种类，不含正文 |
| 1 | `src/agent/utils/redaction/frozenBaselines.ts` | v0、v1、v2 的原样副本，导出名改为 `redactAt246055e` 等。文件头记录来源 blob、合成标记词表和“禁止修改” |
| 1 | `src/agent/utils/redaction/hiddenSpans.ts` | 两种标记词法 `T_ABS`/`T_SUB`、`alignToInput`、`hiddenSuperset`（含边界修剪 R-Q）、`hiddenSubset`、非规范载体守卫 |
| 1 | `src/agent/utils/redaction/legacyFloor.ts` | 残差、补遮、后置条件自检、不动点、`FloorReport` |
| 2 | `src/agent/evidence/EvidenceLedgerStore.ts`、`src/tools/runtime/handlers/evidence.ts`、`src/tools/runtime/handlers/recipeProductionAdapter.ts`，新增 `src/agent/evidence/evidenceFileClass.ts` | 原文摘要、回读、标注、诊断、加固、文件分类表 |
| 3 | `src/agent/evidence/ProductionEvidenceLedgerAuthority.ts`、`EvidenceLedgerStore.ts` | 见证 profile |
| 4 | `src/agent/utils/redaction/{trackedReplay,render,detectors,sourcePolicy}.ts`；`frozenBaselines.ts` 追加 v3 | 冻结 HEAD、按位置渲染、检测器表 |

所有失败即关、降级、跳过的路径，都必须产出区分清楚的诊断。Redaction 本身是纯函数，诊断通过 report 返回值交给有日志通道的调用方。代码旁按仓库规则补简体中文注释，说明安全底线、移除条件和每条规则的边界。

### 4.4 规则分层

| 层 | 内容 | 能否放行 | 阶段 |
|---|---|---|---|
| T0 底线 | 四个历史版本遮蔽位置之并 | 不能。只能经 R(2) 的已批准例外 | 1 |
| T1 格式层（高置信） | 带前缀的 token：`ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_`、`github_pat_`、`glpat-`、`xox[abposr]-`、`(sk\|rk)_(live\|test)_`、`npm_`、`sk-ant-`、`AIza`，统一加 gitleaks 式的左右边界；JWT（三段 base64url，前两段解码后是 JSON）；`Authorization`/`Proxy-Authorization`/`Cookie` 头；URL userinfo（口令段花括号配平，能吸收 `${…:-…}`）；单一 PEM 状态机；无 BEGIN 的 PEM 正文行（连续多行 64 字符 base64，以 `MII` 开头） | 不能 | 4 |
| T2 关键字扩展 | 分隔符 `:=`、`::=`、`?=`（`+=` 不加：语料 4 处命中中有 3 处误伤）；键表按分词匹配（`AUTH_TOKEN_2`、`API_KEY_PRIMARY`、`passwd`、`passphrase`、`client_secret`，整键或分段的 `pwd`）；`--password v`、`curl -u user:pass`、ODBC `Pwd=`；YAML 块标量（`password: \|` 下更深缩进的整块）与敏感键下的嵌套映射或序列 | 不能 | 4 |
| T3 按来源追加 | secret-bearing 文件中每个键值都遮；terminal 输出中 env 形态的 `KEY=VALUE`，只要键里任意位置出现敏感词就遮；`curl -v` 的 `> Authorization:`；`kubectl get secret -o yaml` 中 `data:` 下的值；`.netrc` 的 `password v`（只在 terminal 和 secret-bearing 来源中生效） | 不能 | 4 |
| 例外 | 默认为空。候选：ZE-1，整段被遮内容只由 `=<>!\|&` 组成且不超过 3 个字符、并且不与其他被遮字符相邻时还原（D9） | 只能经用户批准 | 5 |

PEM 单一状态机：

- 与 HEAD 的 PEM 区间取并集，不加任何可信度过滤。P4d 正是在下界上加了过滤才漏出残段（d3a）。
- 进入正文态后，一行里只要有长度不少于 16 的 base64 段，就是正文行，该行全部 base64 段都遮，不论长短。
- 第一条非正文行是停止行，它上面的 base64 段也遮。
- `... [N lines omitted] ...`、`…`、`[truncated]` 这类省略标记视为透明，继续扫描。
- 停止后在同标签 END 之前做一次间隙续扫，最多看 K 行，遇到长度不少于 32、且含数字或 `+`、`/` 的 base64 段就遮。
- 字符串拼接、JSON 数组逐项、XML `&#13;`、properties 的 `\` 续行都按“去掉载体后的正文”处理。
- 停止行也遮，所以 L-15 的“吞键露值”在并集下不会出现：底线已经遮住了值，新状态机不会重新露出它。

16、32、K 这几个常数写进规则数据，配专项生成器的正反例。

每条 T1–T3 规则都写成数据记录 `{id, tier, sources, pattern, examples[], negativeExamples[]}`。由一个测试遍历全部规则：正例中秘密的任何不短于 4 字符的片段都不得出现在输出里，反例必须逐字保留。T2 中的低精度项逐项附上语料误伤成本，由 D10 决定是否启用。

### 4.5 按来源与消费者的策略

| 通道 | 来源 | 存储与输出形态 | 规则 | 阶段 |
|---|---|---|---|---|
| D 展示（B、C、D、E 组共 15 个调用点） | 全部 | 脱敏 | T0；阶段 4 起加 T1、T2，代理字节原样保留 | 1 / 4 |
| L 循环台账，文件型（带 range 的 code.read 切片、code.search 分组），类别为 source 或 config | 文件 | **方案 C（默认）**：落盘仍脱敏（T0…），evidence.get 对带 range 的 code.read 条目在 fresh 时回读文件原文。**方案 b2（需批准）**：source 类原文落盘，命中 T1 的切片降级为脱敏；config 类脱敏 | 同左 | 2 |
| L，secret-bearing 文件 | 文件 | 脱敏，丢弃 range，不回读 | T0+T1+T2+T3（全部取值都遮） | 2 / 4 |
| L 派生（terminal、graph、outline、structure、code.read 派生视图） | 工具输出 | 脱敏 | T0+T1+T2+T3（终端追加） | 1 / 4 |
| W 宿主严格见证 profile | 冻结源文件 | 逐字节、不截断、单文件 1 MiB 上限、UTF-8 往返校验；命中见证闸门时在写盘前拒绝（D5） | 见证闸门是 T1 的子集：前缀 token、JWT、带正文的 PEM 私钥块；只用来拒绝，不改写内容 | 3 |
| W 默认 capture（不带 profile） | 同上 | 不变：脱敏加截断（宿主切换到见证 profile 之前沿用现状） | T0 | 1 |
| M 模型 | — | 原文 | 非目标（D12） | — |
| B 旁路 | `tool_end` 的 error 字符串 | Agent 侧按 T0 脱敏 | T0（+T1、T2） | 5（D11） |
| B 旁路 | `tool_call` 的 args、`AgentResult.toolCalls` | 宿主出口改用已脱敏的 processEvent | — | 5，跨仓 |

**文件分类表**是数据，只依据可信元数据：code.read 已在项目根内解析过的路径、code.search 的匹配文件。terminal 条目一律按终端处理，因为它的 file 取自命令 token，不可信（`EvidenceCapture.ts:349-370`）。分类按优先级从高到低：

1. **secret-bearing**：
   - 基名：`.env`、`.env.*`、`.npmrc`、`.pypirc`、`.netrc`/`_netrc`、`.pgpass`、`.htpasswd`、`.git-credentials`、`credentials*`、`id_rsa*`/`id_dsa*`/`id_ecdsa*`/`id_ed25519*`、`kubeconfig`、`*.tfstate*`、`*.tfvars`；
   - 扩展名：`.pem`、`.key`、`.p8`、`.p12`、`.pfx`、`.jks`、`.keystore`、`.ppk`；
   - 路径段：`.ssh/`、`.aws/`、`secrets/`、`.secrets/`；
   - 名称优先：基名按分词含 `secret(s)`、`credential(s)`、`password(s)`、`passwd` 时，不论扩展名都归入这一类。例如 `secrets.ts` 归为 secret-bearing，不归为 source。`token` 只对配置类扩展名生效，避免 `TokenBudget.ts` 这类源码被误归。
2. **source**：`ts tsx mts cts js jsx mjs cjs py pyi java kt kts scala go rs swift m mm c cc cpp h hpp cs rb php dart lua ex exs`。shell、Dockerfile、Makefile、SQL、HTML、Markdown、txt **不**算 source。
3. **config 与其他**：其余全部，包括没有扩展名和无法识别的文件。

### 4.6 替换方式（渲染）

- **不换标记文字。** 沿用现有词表：`[redacted]`、`"[redacted]"`、`[redacted-private-key]`、`[redacted-api-key]`、`[redacted-google-api-key]`、`[redacted-token]`、`[redacted-nested-value]`。阶段 1 只为失败即关新增一个可区分的 `[redacted-unaligned]`，它与词表一起被锁定测试钉住。
  - 不采用带空格的“惰性类型标记” `[redacted <kind>]`。可实施性评审实测，v0/v1 会把 `password=[redacted kv]` 改成 `password=[redacted] kv]`，“惰性”的说法不成立；换标记还会让所有被脱敏条目的哈希、约 10 个测试文件和宿主可见文本一起变化。
  - 阶段 4 的新检测器复用现有标记：前缀 token 用 `[redacted-api-key]`，JWT 和认证头用 `[redacted-token]`，PEM 用 `[redacted-private-key]`。
- **原子标记。** 输入里已有的完整标记视为原子：被遮区间触到标记就扩展到整个标记；被遮区间只由标记组成时原样输出。
- **按位置渲染（阶段 4）。** 只依据原文和遮蔽位置输出。历史版本的替换文本只有在完全由标记、引号、换行组成时才可以沿用，例如 JSON 数值位置的 `"[redacted]"`，引号是合成的；其他情况一律写新标记。这样就不会出现按来源分流原型那种把输入字节带回输出的渲染泄漏。
- **换行。** 被遮区间内的裸换行按原顺序重新输出，台账切片依赖行数守恒（`EvidenceLedgerStore.ts:115-147`）。
- **不做等长占位。** 等长会泄漏秘密的长度，也没有任何硬消费者能从中受益：逐字节比对和 coreCode 包含校验都不会因此通过。
- **代理字节（阶段 4，D8）。** 检测仍在拼接后的全文上运行，看到的输入与历史版本完全相同；渲染时只清除代理字节区间上的遮蔽。代理字节只包括：
  - `EvidenceCapture.ts:331` 拼出的 `NN: ` 前缀；
  - `EvidenceCapture.ts:431-445` 生成的 `[evidence] `、`E-n=`、`:start-end` 和分隔符 `; `。

  路径字节来自工具结果，仍按内容处理。PCV sourceRefs 的 `:10-14` 是 `PcvNodeEvidenceRecorder.ts` 从外部文本解析出来的，不属于代理字节，只能经 D8 批准、作为字段级结构豁免处理。

### 4.7 与证据台账的关系

- **阶段 1。** `#transform` 不改，注入的 redactor 换成新门面，所以哈希规范随之改变：输出与 HEAD 不同的文件约占 2.8%。`storeConfigHash` 不改。
- **阶段 2（方案 C）：**
  - `EvidenceLedgerStore` 在 append 时，对带 file 和 range 的条目记录 `HMAC-SHA256(实例密钥, 原文切片)`。密钥用 `crypto.randomBytes` 生成，属于实例状态，不落盘。checkFreshness 有摘要时按原文比对；没有摘要（seed 进来的条目、跨进程续跑的条目）时退回现有的脱敏哈希比对。
  - `evidence.get` 对带 range、类别不是 secret-bearing 的 code.read 条目，以及 `E-n@a-b` 子区间：
    - 在项目根内解析路径，只读一次文件缓冲区；
    - 在同一份缓冲区上判定 freshness；
    - 判为 fresh 时返回原文切片，并标 `verbatim: true`；
    - 判为 stale 或读取失败时，返回存储内容，并附 `redaction: {markers, lines}` 标注，提示“需要逐字代码请对 file:range 调用 code.read”。

    evidence.get 不属于证据工具（`EvidenceCapture.ts:4` 只认 Core 的 `EVIDENCE_TOOL_IDS`），所以回读的原文不会落盘。它的结果在开发者事件里仍会经 `processEvents.ts:90` 脱敏。模型本来就看过原文（`AgentRuntime.ts:2107`），没有新增暴露。
  - `recipeProductionAdapter.ts`：coreCode 中含 `[redacted` 标记时，记诊断原因 `copied-redacted-evidence` 并给出重试提示。如果原因枚举（`:63`）属于公开类型，就只写诊断，不扩充枚举。
  - 循环路径（`EvidenceCapture.ts:422` 直接 append）补上变换诊断：条目 id、file、tool、原长度、存储长度和规则种类，限流，不含正文。
  - 静态加固（D7）：台账目录 0700、文件 0600；在 `evidence-ledger/` 下写一个内容为 `*` 的自忽略 `.gitignore`。
- **阶段 2（方案 b2，需 D4 批准）：** 增加内部 opener，循环台账使用 `loop-evidence` profile，公开工厂 `createProductionEvidenceLedgerAuthority` 的行为不变。source 类条目以原文落盘，`contentHash = sha256(原文)`；命中 T1 时降级为脱敏并记诊断。`test/production-evidence-ledger-authority.test.ts:47-59` 的断言保持成立。
- **不加字段。** 不给 `EvidenceEntryDraft` 加字段：它经 capture facet 公开，`CAPTURE_ALLOWED_FIELDS`（`ProductionEvidenceLedgerAuthority.ts:16`、`:223`）会拒绝多余字段。也不给 Core 的 `EvidenceEntry` 加字段，因为会进入规范哈希。
- **兼容读取。** hydrate 只校验 `contentHash === sha256(content)`（`EvidenceLedgerStore.ts:436-442`），新旧两种形态可以同处一个 JSONL；seed 依赖幂等，由不动点保证。

### 4.8 与严格链的关系

- 现状：capture 对内容先脱敏再截断，宿主要求 `content === 原文`，并以 `read.get('E-1') === null` 判断是否需要捕获（`StrictSemanticReviewRuntimeFactory.ts:244`），所以同一 runId 永久失配（C03）。
- 阶段 1 的影响：不超过 8000 字符、未被改写的可见证文件从 761 个降到 759 个，失败方式与今天相同。
- **阶段 3 采用 L7-P11 方案 b 的见证 profile：**
  - 内容逐字节写入，不截断；单文件 1 MiB 上限；写盘前做 UTF-8 往返校验，`EvidenceEntry.content` 是 string，非 UTF-8 字节无法逐字节表示。
  - 使用独立路径 `<dataRoot>/.asd/evidence-witness/<runId>/`。旧的脱敏严格台账不再被读取，C03 的永久失配从路径上消失。
  - `storeConfigHash` 纳入 profile、上限和脱敏策略 id，只轮换这一次。
  - **见证闸门只用 T1 中的三类高置信形态：前缀 token、JWT、带正文的 PEM 私钥块。** 冻结文件命中时，在写盘前抛带理由的错误，只附规则种类。
    - URL userinfo 不进闸门，因为源码里的 `${password}` 一类占位符会被大量误拒。
    - 前缀 token 与 JWT：安全优先设计在三仓源码和 AlembicAgent/test 上实测 0 命中。
    - 带正文的 PEM：在三仓源码中 grep `-----BEGIN [A-Z ]*PRIVATE KEY-----`，只命中 `Redaction.ts:52` 注释里的标记本身，下一行不是正文。
    - 因此对可用性几乎没有影响。阶段 3 验收时要在宿主投影上重新实测。
    - 不采用全量规则作闸门（b-safe），原因见 2.2：三个仓库全部不可用。
  - 宿主侧：先对全部冻结文件预检，再写入；已经存在但不匹配的旧台账换 runId 或明确失败；`openFactEvidenceAuthority` 切换到见证 profile。Core 只把 `EvidenceLedgerContract.ts:40` 的注释改成与实现一致。
- 如果用户不允许保存未脱敏源码：严格链对含凭据形态文件的项目仍然不可用（三个仓库都是），只能保持现状，并在宿主侧给出明确的失败理由。

### 4.9 公开面影响

- `Redaction.ts` 没有被任何 index 转出，新模块全部是内部模块。`config/layer-contract.json:80` 允许的导入路径不变，因为门面仍是 `src/agent/utils/Redaction.ts`。`redactDeveloperText` 的签名和 16 个调用点不变。
- 阶段 1、2、4、5 不新增任何包出口或运行时绑定。`config/agent-public-api-signatures.json` 仍是 `packageExportCount = 15`，各出口 `exportCount` 之和为 451。`scripts/smoke-agent-public-signatures.mjs` 只比对运行时绑定的名字与种类，签名哈希不变。
- 阶段 3 只给 `ProductionEvidenceLedgerCoordinatesV1` 增加一个可选类型字段 `contentProfile?: 'redacted-evidence' | 'verbatim-witness'`。运行时绑定的名字与种类不变，15/451 不变；但这是公开类型面的增量，按 P11 需要用户批准。
- `test/EvidenceLedgerBoundary.test.ts` 中“Redaction 不引用 Pcv”的检查要扩展到 `src/agent/utils/redaction/`。

---

## 5. 未采用的方案及原因

| 方案 | 出处 | 不采用的原因 |
|---|---|---|
| 继续在单函数里用值形态、上下文窗口放行来调规则 | L5-P4c、L5-P4d | 六轮复查中 5 条阻塞都是“放宽导致泄漏”；P4d 在模糊测试中相对 HEAD 泄漏 1,655 组、相对 b60a61e^ 泄漏 2,036 组；文件从 460 行涨到 1694 行，没有收敛 |
| 在 HEAD 输出后串接 b60a61e^ 的 BARE 规则作为底线 | 结构化检测器设计的第一阶段 | 不具备构造性：URL/DSN 形态 216/840 回退，继承 L-15；串行组合不单调，内层多遮会让外层规则失去起点 |
| 完整词法引擎和按语言放行代码区裸值（R 策略） | 结构化检测器设计的第三、四阶段 | 重新引入放行面，安全性取决于 5 种语言词法的正确性；“零回退限定在画像内”违反 S；约 20–29 人日，暴露窗口最长 |
| 所有文件型证据都存原文，含配置文件（V），并在共享 store 内按 tool 加 range 推导 | 结构化检测器设计的第二阶段 | 静态暴露最宽；宿主 capture 不带 range（`Factory.ts:246-251`），对严格链无效；改变公开 capture facet 的语义 |
| 底线只取两个版本 | 按来源分流、结构化检测器 | 漏掉 L-13 一族、`${VAR:-默认值}`、V5-1；网格 121,968 例中有 22,932 例相对 v0/v1 回退 |
| 渲染复用历史替换文本（hint） | 按来源分流 | 实测会把另一基线已遮住的私钥正文、SAS 签名重新输出 |
| freshness 同时接受原文、当前策略、冻结 HEAD 三把尺 | 按来源分流 | 要永久运行冻结的 HEAD；配置条目仍有假 fresh。改用 HMAC 原文摘要，并接受一次性 stale |
| 第一阶段就改 `storeConfigHash` | 按来源分流 D2 | 续跑的严格会话会因 `expectedPolicyHash` 抛 `POLICY_ROTATION_FORBIDDEN`；推迟到阶段 3，只轮换一次 |
| 严格见证中探测到高置信秘密也原样存储 | 按来源分流 D5 | 不必要地落盘高置信凭据；改为在写盘前拒绝 |
| 严格见证用全量规则作闸门（b-safe） | 安全优先设计的 3d | 按文件计可见证率 96.3%，按项目计 0/3 可用 |
| 带空格的惰性类型标记 `[redacted <kind>]` | 安全优先设计的第二阶段 | “惰性”不成立；全量哈希、测试、宿主可见文本都会变化 |
| 把 PCV sourceRefs 后缀当作可证明零泄漏的脚手架 | 安全优先设计的 3a | 后缀是从外部文本解析出来的，不是代理字节；改走字段级豁免，并需批准 |
| 照搬报告类工具的放行手段（停用词、占位符模板、熵阈值、行内豁免） | 业界做法 | 报告有人工复核兜底，遮蔽器没有；detect-secrets 的 `${…}` 模板过滤正对应 P4d 第 2 轮发现的泄漏 |
| 把模型通道纳入脱敏 | — | 会与 coreCode 必须逐字的要求重新冲突，等于把同一个矛盾搬到模型这一层；列为非目标（D12） |
| 等长掩码、可逆格式保持加密 | 业界做法 | 等长泄漏长度；可逆加密需要密钥管理，而且没有消费者需要 |

---

## 6. 分阶段实施计划

执行顺序：阶段 1 → 阶段 2；阶段 4 在阶段 1 之后即可并行开工，不依赖 D4、D5；阶段 3 依赖 D5 和宿主排期；阶段 5 可选。每个阶段单独提交，提交说明必须写明对台账哈希的影响、在途条目一次性 stale 的比例、自愈路径和 `storeConfigHash` 的处理。

### 阶段 1：先堵泄漏（最小改动）

- **目标**：在所有仍走脱敏的出口上满足 S，关闭审计确认的泄漏和全部已知回退：L-01、L-02、L-06、L-12e、L-13、L-14、L-15、V5-1、V1-1..V1-5、V3-3。
- **改动**（只在 AlembicAgent 内）：
  - `src/agent/utils/Redaction.ts`：现有实现改为内部函数，规则一行不改；新增门面。
  - 新增 `src/agent/utils/redaction/frozenBaselines.ts`、`hiddenSpans.ts`、`legacyFloor.ts`，算法见附录 B。
  - 两项防泄漏加固：
    - **非规范载体守卫**：对 x 中可解析、但编码不规范的 JSON 字符串字面量（`JSON.stringify(JSON.parse(lit)) !== lit`，向下递归检查），如果 v2 或 v3 的内层脱敏会改变其内容，就把整个字面量内部并入 H⁺。这样补上了对齐引理中“保留段逐字来自 x”的前提空白：v2/v3 只在内层有改动时才重编码（`git show d113986:src/agent/utils/Redaction.ts` 第 53-62 行）。
    - **后置条件自检**：在最终输出上对 v0–v2 重算残差；如果不为空，涉及的行整行遮蔽为 `[redacted-unaligned]`，并写入 report。
  - 测试：新增 `test/redaction-legacy-floor.test.ts`、`test/redaction-floor-properties.test.ts`，以及 `test/fixtures/redaction-catalog/`（全部是合成值）。`test/Redaction.test.ts` 中 18 条断言改为断言 S 下的遮蔽（17 条 I26 用例、1 条 URL 精确输出），注释引用 D2。
  - 不改 `EvidenceLedgerStore`、Authority、processEvents，也不改 `storeConfigHash`。
- **测试要求**：
  1. **回归语料**：失败目录全部用例与变体（151 个，各跑裸文本和 `{"stdout":…}` 载体两种形态），加上本轮新发现。新发现包括 3.2 节各输入、Azure SAS `sig=` 的 URL 尾段、两例渲染泄漏复现输入、结构化 P1 的串行组合反例，以及串行组合的两个方向反例：`password=postgres://u:SYNTHETIC@host/db` 和 `secret: -----BEGIN PRIVATE KEY-----\n<合成正文>`。
  2. **差分基准**：对四个基线零回退，用两种 oracle：
     - 哨兵 oracle：任一基线遮住的 SYNTHETIC 片段不得出现在输出里；
     - 唯一字符精确 oracle：值字符换成互不相同的码点，某字符被基线遮住，当且仅当它不出现在 v(x) 中；至少 30 万次检查，0 漏判。

     复用 L5-P4d 差分测试（`L5-P4d-new.tar` 中的 `test/redaction-differential-safety.test.ts` 与 `test/fixtures/redaction-baselines/*`）：(A) 组单调断言作为门禁，基线扩到四个；(B) 组只作代价报告。
  3. **模糊测试**（固定种子，写进仓库）：
     - 语法网格不少于 48,000 例：键 × 分隔符（含 `==`、`=>`、`::`、`:=`）× 值形态（含 `()[]{};`、`${VAR:-x}`、URL userinfo、运算符开头）× 上下文（行号、`grep -n`、Markdown 表格、单层与双层载体、悬空键、PEM 后接敏感键）。
     - 对抗模糊不少于 40,000 例：同一 JSON 载体内的多键值三明治、`\u`/`\/` 重编码、字面 `[redacted]`、双层载体。
     - 载体三明治约 3,300 例：只有 HEAD 遮住的值与只有旧版遮住的值放在同一个载体里。
  4. **证明义务**：
     - 黄金摘要：冻结副本与 `git show <blob>` 原版在固定语料上的输出摘要相同；
     - 标记词表锁定：扫描冻结副本和现行规则里所有生成标记的字面量，必须属于封闭词表；
     - 对齐器变异测试：对调最早与最晚位置、去掉锚定、忽略通配段等变异体，必须全部被精确 oracle 杀死；
     - 用 v0–v2 的追踪重放作为独立的精确位置 oracle：对齐得到的 H⁺ 必须包含重放得到的位置。
  5. **性质**：幂等、裸换行守恒、确定性。
  6. **消费者集成**：EvidenceLedgerStore、evidence-ledger-store-content-transformation、production-evidence-ledger-authority、hook-system、hook-system-run-diagnostics、agent-message-reply-delivery、llm-input-layering、runtime-efficiency 这 8 个测试文件不改，全部通过。
  7. **真实语料报告**（三仓 1,149 个文件）：可能露出的字符 0；改写的文件和行数（参考值 42 个文件、101 行）；与 HEAD 不同的文件不超过约 32 个；不动点轮数分布；耗时。
- **验收标准**：以上全部通过。另外：
  - 语料耗时不超过 HEAD 的 2.5 倍；对抗输入不超过 8 倍，并且随输入线性增长。
  - typecheck、lint、`lint:naming`、`lint:layer-contract`、`lint:public-api-boundary`、`smoke:public-signatures`（15/451）和全量测试都通过。这些由实施窗口执行。
  - 提交说明写明：约 2.8% 文件的在途 code.read 条目会一次性判 stale 并自愈；`storeConfigHash` 保持不变，作为已知债务；可见证文件从 761 降到 759；I26 的用例按 D2 改为断言遮蔽。
- **工作量**：2–3 人日。安全优先设计的原型约 1 天；加上两项加固和测试固化，按可实施性评审的估计取 2–3 人日。
- **前置决定**：D1、D2、D3。

### 阶段 2：证据台账分通道（处理保真类误伤）

- **目标**：在循环台账上消除误伤的三类后果：coreCode 被剥除、假 fresh、`NN:` 行号丢失。不扩大静态暴露。
- **改动（方案 C）**：
  - `EvidenceLedgerStore.ts`：redactor 签名扩成 `(text, context?) => string`，只有一个参数的旧函数仍然可以赋值；记录 HMAC 原文摘要，按原文判 freshness；补循环路径诊断；0700/0600 权限和自忽略的 `.gitignore`。
  - `handlers/evidence.ts`：fresh 时回读原文，否则返回存储内容并附标注。
  - `recipeProductionAdapter.ts`：`copied-redacted-evidence` 诊断。
  - 新增 `evidenceFileClass.ts`，即 4.5 节的文件分类表。
  - 选择方案 b2 时再加：Authority 的内部 opener 与 `loop-evidence` profile、`loopLedger.ts` 接线、T1 命中时降级。
- **测试要求**：
  1. 证据保真探针 P5 的反例转为正例：临时项目文件中有 `apiKey: this.apiKey,`，按 range 入账后取 `E-1@2-5`，再交给 `prepareRecipeProductionItem`，结果应为 `accepted: true, reason: 'bounded-match'`。
  2. 探针 P3 的 4 个假 fresh 样本在同一进程内判为 stale，例如 `def strip` 改成 `def strap`、`${password}` 改成 `${passwd}`；seed 进来的条目退回脱敏哈希，行为与现状相同。
  3. stale 或文件不可读时，返回存储内容和 `redaction` 标注；secret-bearing 文件（如 `.env`）的条目不回读，并且丢弃 range。
  4. 回读只读一次缓冲区，判定和返回用的是同一份字节，用并发改写的用例验证；路径越出项目根时拒绝。
  5. 新建的台账文件和目录权限分别为 0600、0700，自忽略 `.gitignore` 存在。
  6. `production-evidence-ledger-authority.test.ts` 全部保持通过，宿主 capture 行为不变。
  7. I26 的意图在消费者层重新断言：`password: string;`、`if (token === null)` 等源码经 evidence.get 回读后与文件逐字节一致。
- **验收标准**：以上测试全部通过；宿主 capture 行为不变；15/451 不变；循环路径的变换有诊断；回读原文不出现在开发者事件里，事件仍经 `processEvents.ts:90` 脱敏。
- **工作量**：方案 C 约 3–4 人日；选择 b2 时再加 2–3 人日。
- **前置决定**：D4、D7。方案 C 不依赖 L7-P11 的答复。
- **协调**：在本设计写作期间，`handlers/evidence.ts`、`recipeProductionAdapter.ts`、`AgentRuntime.ts` 都有其他会话尚未提交的改动或新提交。实施前要按最新代码重新定位行号并协调合并。

### 阶段 3：严格见证 profile（跨仓，即 L7-P11 方案 b）

- **改动**：
  - Agent：`ProductionEvidenceLedgerAuthority.ts` 增加 `contentProfile: 'verbatim-witness'`；`EvidenceLedgerStore.ts` 支持见证路径、不截断、1 MiB 上限、UTF-8 往返校验，并加上见证闸门（T1 子集）；`storeConfigHash` 纳入 profile、上限和策略 id。
  - 宿主（由总控派发）：`StrictSemanticReviewRuntimeFactory.openFactEvidenceAuthority` 改用见证 profile，写入前预检全部文件，处理已存在但不匹配的旧台账，处理信任登记轮换。
  - Core：只改契约注释。
- **测试要求**：
  - 9,000 字符、含 `apiKey` 字面量和 PEM 注释（非私钥正文）的文件经见证 capture 后，`content === 原文`，并通过 `Buffer.equals`；
  - 命中 T1 的文件、超过 1 MiB 的文件、非 UTF-8 文件都在写盘前拒绝，台账没有新行；
  - 见证路径与 `storeConfigHash` 都不同于默认 profile；
  - 默认 capture 的行为不变；
  - 宿主侧集成测试由宿主窗口完成。
- **验收标准**：以上测试通过；运行时绑定 15/451 不变（只有类型增量）；宿主严格会话在三个仓库的投影上可以完成见证。
- **工作量**：Agent 侧 2–3 人日，宿主侧 2–4 人日。
- **前置决定**：D5（含 Q2：评审 compiledPrompt 和宿主 checkpoint 会含原文）、D6。

### 阶段 4：冻结 HEAD、按位置渲染、追加检测器（补共有缺口，修展示误伤）

- **改动**：
  - 把 HEAD 规则原样冻结为 v3，`Redaction.ts` 只保留门面。
  - `trackedReplay.ts` 对 v0..v3 逐趟追踪重放，带运行时自检：重放文本必须等于冻结原版输出，否则按行失败即关。如果性能门禁不达标，退回阶段 1 已验证过的对齐 H⁺ 加非规范载体守卫。
  - `render.ts` 实现 4.6 节的规则，包括代理字节。
  - `detectors.ts` 实现 T1、T2 的数据表，`sourcePolicy.ts` 实现 T3。
  - 关键字预过滤快路径：文本不含 `key`、`token`、`secret`、`password`、`passwd`、`pwd`、`authoriz`、`bearer`、`cookie`、`sk-`、`aiza`、`begin`、`://`、`\u`、`ghp_`、`glpat-`、`xox`、`eyj`、`npm_` 时直接返回原文。需要有性质测试证明四个基线在这类文本上都恒等。
  - `processEvents.ts` 中 LLM 输入事件的脱敏结果做实例级 LRU 缓存，键为 sha256 加策略 id，不使用模块级状态。
  - 调用方传入代理字节分段（`EvidenceCapture.ts:331`、`:431-445`；`processEvents.ts:90` 的回执投影）。

  可以拆成若干只增的小包，每个小包单独提交：格式层、PEM 状态机、YAML、T3、代理字节、性能。
- **测试要求**：
  1. 规则表的正反例在构建期强制校验。
  2. **凭据语法生成器 G**：判据来自生成器自身的元数据，不调用被测实现。维度包括秘密 × 写法（含 YAML 块标量、URL basic auth、注释、CSV）× 载体（原文、JSON、二次 JSON、CRLF、`\n` 转义）× 行前缀（`N|`、`cat -n`、`path:N:`、`NN: `、diff `+/-`、`//`、`#`、`*`、`>`、`INFO `、pytest 的 `E   `）× 截断位置（行中，后接 `...`、`…`、`[truncated]`、`[N lines omitted]`）。如果某个基线遮住的秘密不在 G 的凭据位置上，报“G 缺维度”并判测试失败。
  3. PEM 专项生成器：秘密的任何不短于 4 字符的 base64 片段都不得出现在输出里。
  4. 模糊测试：CI 用固定种子跑约 5 万例，夜间轮换种子跑约 50 万例；失败用例自动最小化后并入固定语料。
  5. 误伤棘轮：按指纹统计改写行，同时报告 old→new、HEAD→new、上一版→new 三个方向。新增的改写行必须能归到某个已批准检测器的正例。
  6. 追踪重放等价：在全部语料与矩阵上失配为 0。
  7. 阶段 1 的全部门禁继续通过。
  8. 失败目录中各版本共有的 25 个缺口（L07e–i、L09a/b、L10a、L11a、L12a–d/f、V2-1..3、V4-3..5、V6-1..4），以及格式层 D 组和 YAML 块标量、嵌套映射，全部遮住。
  9. `lib/secret_key.rb:10-14` 一类的 `[evidence]` 标注，以及 code.search 的 `NN: `，原样保留。
- **验收标准**：以上全部通过；语料耗时不超过 HEAD 的 2.5 倍，对抗输入不超过 4 倍且线性；15/451 不变。
- **工作量**：6–10 人日，按小包累计。
- **前置决定**：D3 的子项、D8、D10、D13。

### 阶段 5（可选）：旁路与展示可读性

- `AgentRuntime.ts:2069-2075` 的 `tool_end` error 字符串在 Agent 侧走 T0（+T1、T2）。宿主 HTTP 出口改用已脱敏的 processEvent，属于跨仓改动，需要另行授权。
- 逐条落地已批准的例外（D9）。每一条都附生成的攻击样本和负例测试。
- 工作量：Agent 侧 1–2 人日；每条例外约 0.5 人日；宿主侧另计。

### 门禁与复查口径（防止第七轮）

| 发现 | 是否阻塞 |
|---|---|
| 任一基线遮住、新版没遮住的字符出现在脱敏出口里 | **阻塞**（违反 S）。复查者可以把任何输入交给攻击夹具 `assertNoLegacyRegression(input)`，按精确 oracle 机械判定 |
| 见证通道条目与输入有任何字节差异 | **阻塞** |
| 条目路由与 4.5 节的矩阵或分类表不一致 | **阻塞** |
| 代理字节区间覆盖了外部字节 | **阻塞** |
| 幂等或换行守恒被破坏 | **阻塞** |
| 各版本都漏的新写法 | 不阻塞。必须落成生成器 G 的一个维度，或一条带正反例的追加规则，进入 backlog |
| 脱敏通道里的新误伤 | 不阻塞。只影响展示可读性；如需处理，走 D9 例外流程 |

---

## 7. 兼容与迁移

### 7.1 台账内容哈希

| 阶段 | 哪些条目的哈希会变 | 在途影响 | 处理 |
|---|---|---|---|
| 1 | 输出与 HEAD 不同的文件切片，约 32/1149（2.8%） | 对应的带 range 的 code.read 条目一次性判 stale；模型收到 `EVIDENCE_STALE` 后重新采集即可自愈。这正是 P04 已接受的代价 | 提交说明写明 |
| 2（C） | 落盘内容不变 | HMAC 只存在于进程内；规则变化不再让同一进程内的条目误判 stale | 无需迁移 |
| 2（b2） | source 类条目改为原文，只有原本确实被脱敏改写过的条目哈希会变，约占文件的 3.7% | 一次性 stale | 两种形态可以同处一个 JSONL（hydrate 只校验自洽） |
| 3 | 见证写入新路径 | 旧严格台账不再被读取 | 旧文件成为孤儿，清理另行决定（D7） |
| 4 | 渲染改为按位置，配置类和派生条目可能多遮；代理字节还原会改变 code.search 分组条目的内容 | 只有带 range 的条目可能一次性 stale；派生条目和 code.search 分组没有 range，freshness 恒为 unknown，不会误判 | 提交说明写明 |

不需要数据迁移。不新增 `EvidenceEntryDraft` 或 `EvidenceEntry` 字段，Core 的规范哈希不变。

### 7.2 已持久化的数据

- 已存在的台账文件仍是 0644。阶段 2 只对新建的文件和目录设置权限；是否在打开时对旧文件 chmod，由 D7 决定。
- 阶段 2 选 C 时，不会产生新的原文副本。选 b2，或阶段 3 落地后，`.asd/` 下会出现原文。届时依靠权限、自忽略的 `.gitignore` 和 T1 降级或拒绝来控制。清理策略另立包。
- 同一 dataRoot 下其实已经有一份原文：Core 认证事实库按原字节把冻结文件存成 blob（`AlembicCore/src/service/project-context/foundation/store.ts`），这可以作为评估增量暴露时的参考。

### 7.3 宿主与 Core

- **宿主**通过 `file:` 链接加载 AlembicAgent 的 `dist`。每个阶段落地后都要重新构建，宿主才能看到变化，这一点写进发布说明。
  - 阶段 1、4 会让开发者事件、Dashboard 和磁盘工件里出现更多 `[redacted]`。宿主与 Dashboard 都不解析 `[redacted` 标记，所以宿主代码不用改。
  - 宿主需要配合的只有阶段 3：切换见证 profile、预检、处理旧台账，以及处理信任登记轮换。续跑的严格会话被 `expectedPolicyHash` 固定，要求升级前跑完或重开。阶段 5 的 HTTP 出口改动是另外的跨仓包。
- **Core** 不改代码。阶段 3 时更新 `EvidenceLedgerContract.ts:40` 的注释：内容是 verbatim 原文，或按台账内容策略脱敏的文本，由 `storeConfigHash` 标识。
- **`storeConfigHash`**：阶段 1、2、4 都不改。阶段 3 与 P11“把截断上限与脱敏版本纳入 storeConfigHash”合并，做一次宿主信任登记轮换（D6）。

### 7.4 现有测试

- 阶段 1：`test/Redaction.test.ts` 改 18 条断言，其余测试文件不改。
- 阶段 2：新增消费者层断言。b2 下，`production-evidence-ledger-authority.test.ts` 由于使用内部 opener，仍然成立。
- 阶段 4：精确断言了某个标记文本的测试，不会因为换标记而改动，因为标记文字不变；只有遮蔽范围变化的断言需要更新，增量由误伤棘轮列出。

---

## 8. 需要用户决定的事项

| # | 事项 | 选项 | 推荐与理由 | 阻塞 |
|---|---|---|---|---|
| D1 | 零回退的基线集合 | a 四个版本（246055e、1b394ce、b60a61e^、b60a61e）；b 只取 b60a61e^ 与 b60a61e | **a**。只有 a 能关闭 L-13 一族、`${VAR:-默认值}` 和 V5-1；语料上的改写行数与 b 相同（42 个文件、101 行），v0/v1 只在已经改写的行内多遮几个字符 | 阶段 1 |
| D2 | 是否接受阶段 1 在仍走脱敏的出口里恢复历史误伤 | 接受；不接受（等于放弃 S） | **接受**。代价是改写行 70→101、I26 的 17 条用例翻转、约 2.8% 一次性 stale、可见证文件 761→759。后果由阶段 2、3 在消费端消除。按 S 的推论，不存在既不回退、又不恢复误伤的纯规则方案 | 阶段 1 |
| D3 | 换行口径 | 裸换行视为结构；JSON 字面量中的转义换行，阶段 1 严格按内容处理，阶段 4 是否在可解析的 JSON 字面量内放回 | 裸换行视为结构：**是**，否则台账的行守恒会被破坏。转义换行：阶段 1 **严格**；阶段 4 **放回**，可修复解码后的行数漂移（M-12），代价是暴露被遮值内部的换行个数，不暴露任何字符 | 阶段 1 / 4 |
| D4 | 循环台账文件型证据的形态（扩展 L7-P11 的问题） | C：落盘脱敏，evidence.get 在 fresh 时回读文件原文；b2：source 类原文落盘，命中 T1 时降级，secret-bearing 文件脱敏；维持现状 | **C**。它消除 coreCode 被剥除这一主要后果；不新增静态原文副本，模型本来就看过原文；不依赖 L7-P11 的答复，阶段 2 可以马上做。只有当用户明确允许原文落盘，并且需要跨进程消除假 fresh 盲区时，才升级到 b2 | 阶段 2 |
| D5 | 严格见证（L7-P11 的待答问题与决定⑤） | a 逐字节见证 profile，以 T1 子集（前缀 token、JWT、带正文的 PEM）作写盘前闸门；b 逐字节见证，不设闸门（P11 原推荐）；c b-safe（全量规则闸门）；d 维持现状。另有 Q2：评审 compiledPrompt 与宿主 checkpoint 会含原文 | **a，存储归 Agent**。只有逐字节见证能让严格链可用；见证闸门在三个仓库的源码中命中为 0，却能避免把高置信凭据写进见证台账和评审提示。c 按项目计 0/3 可用。**如果拒绝原文，严格链对含凭据形态文件的项目（三个仓库都是）不可用**，必须明确告知 | 阶段 3 |
| D6 | `storeConfigHash` | 阶段 1/2/4 保持不变，阶段 3 一次性轮换；或现在就改 | **阶段 3 一次性轮换**。现在改会让续跑的严格会话失败，而且规则每改一次就要轮换一次登记 | 阶段 3 |
| D7 | 台账静态加固 | 目录 0700、文件 0600；写自忽略的 `.gitignore`；是否对旧文件 chmod；保留期与清理 | **加固并写 `.gitignore`**，也对旧文件 chmod；保留期与清理另立包。目前有三个问题：权限为 0644；宿主声称 `.asd/` 被 gitignore，但没有任何代码写入；也没有清理代码 | 阶段 2 |
| D8 | 代理字节与结构化标识 | 代理字节限定为 `NN: `、`[evidence] `、`E-n=`、`:a-b`；PCV sourceRefs 的行号后缀是否做字段级豁免 | **批准代理字节的定义**：这些字节由整数和 id 生成，不含外部内容。**sourceRefs 豁免只在引用已对项目文件索引解析时才批准，并且只豁免纯数字后缀**，路径仍然遮 | 阶段 4 |
| D9 | 封闭集合例外 | ZE-1：整段被遮内容只由 `=<>!\|&` 组成且不超过 3 个字符，并且不与其他被遮字符相邻时还原；TK-1：精确的类型关键字；开放类（PascalCase、`$VAR`、`{name}`、`this.x`、标识符） | **批准 ZE-1**：泄漏面有界（6 种字符、长度 1–3，共 258 种取值），都不可能是有意义的凭据，能恢复 `if (token === null)` 一类的展示可读性。**拒绝 TK-1**：口令等于 `String`、`Data` 正是六轮复查中出现过的泄漏。**开放类一律禁止** | 阶段 5 |
| D10 | 低精度覆盖项与格式层范围 | `:=`、`::=`、`?=`；`+=`；`.netrc`；AWS `AKIA…`；Stripe 测试 key；无关键字的高熵段 | `:=`、`::=`、`?=` **启用**；`+=` **不启用**（3/4 误伤）；`.netrc` **只在终端和 secret-bearing 来源中启用**；`AKIA` **遮**（误伤低）；Stripe 测试 key **遮**；无关键字的高熵段**不启用**（会遮掉 git 哈希） | 阶段 4 |
| D11 | 旁路通道 | Agent 侧 `tool_end` error 走 T0；宿主 HTTP 出口改用已脱敏事件 | **Agent 侧纳入阶段 5**；宿主改动另开跨仓包。旁路历史上从未脱敏，不属于回退 | 阶段 5 |
| D12 | 模型通道 | 是否确认不纳入 | **确认不纳入**。纳入会与 coreCode 必须逐字的要求重新冲突 | — |
| D13 | 性能预算 | 阶段 1：语料不超过 2.5 倍，对抗输入不超过 8 倍且线性；阶段 4：对抗输入不超过 4 倍 | **接受**。热路径每一轮都会对全部历史重新脱敏（`processEvents.ts:390`），阶段 4 用预过滤和实例级缓存压低开销 | 阶段 1 / 4 |
| D14 | 发布节奏 | 阶段 1 单独发布；或等阶段 2 一起发布 | **阶段 1 单独、立即发布**（方向是先堵泄漏）。如果合入前 D4 已经答复，阶段 2（C）紧接着发布，缩短误伤回升的窗口 | — |

---

## 9. 风险与回退方案

### 9.1 风险

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | 对齐器或补遮实现有缺陷，少遮就是泄漏 | 高 | 精确 oracle、追踪重放作独立 oracle、变异测试；通配段或放置有歧义时整段补遮；非规范载体守卫；后置条件自检，失败时按行遮蔽 |
| R2 | 第 1 阶段里 HEAD 规则仍会演进，或冻结副本被人改动 | 对齐前提失效 | 标记词表锁定测试；黄金摘要与 git blob 比对；冻结文件头写明“禁止修改”；阶段 4 冻结 HEAD |
| R3 | 性能：语料约 2 倍，极端输入最高约 8 倍 | 延迟 | 门禁 D13；阶段 4 加预过滤和实例级缓存；超长文本退化为行级底线，并记诊断 |
| R4 | 阶段 1 误伤回升 | coreCode 被剥除、严格链多 2 个文件失败、展示可读性下降 | D2；尽快上阶段 2（C）；阶段 5 的 ZE-1 |
| R5 | 一次性 stale | 在途 job 多一次重新采集 | P04 已接受；阶段 2 之后同一进程内不再受规则变化影响 |
| R6 | 方案 C 回读时文件被并发修改，或路径越界 | 返回内容与判定不一致，或读到项目外文件 | 只读一次缓冲区，判定与返回用同一份字节；按 code.read 的方式在项目根内解析路径；secret-bearing 文件不回读 |
| R7 | b2 或见证 profile 落盘原文 | 源码里写死的凭据以原文静态存放 | T1 降级或拒绝；secret-bearing 表；0700/0600；自忽略 `.gitignore`；默认选 C |
| R8 | 分类表误判 | source 类原文落盘范围变化 | 名称优先规则；分类表是数据，带测试；T1 兜底 |
| R9 | `storeConfigHash` 轮换 | 续跑的严格会话失败 | 只在阶段 3 轮换一次；运维要求升级前跑完或重开 |
| R10 | 旁路与模型通道仍是原文 | 展示安全边界不完整 | 写明为非目标，D11、D12 |
| R11 | 工作树中有其他会话的改动（`handlers/evidence.ts`、`recipeProductionAdapter.ts`、`AgentRuntime.ts` 等） | 合并冲突 | 阶段 2、4 开工前按最新代码重新定位并协调 |
| R12 | 宿主仍在用旧的 `dist` | 改动不生效 | 每个阶段落地后重新构建，写进发布说明 |
| R13 | 复查循环重演 | 返工 | 6 节的复查口径；检测器只增；例外只在封闭集合内 |

### 9.2 回退方案

| 阶段 | 回退方法 | 数据后果 |
|---|---|---|
| 1 | 门面改回直接调用 `redactWithCurrentRules`（一行切换），或回退该提交 | 阶段 1 写入的条目在回退后再一次性判 stale，可自愈；不需要数据迁移 |
| 2（C） | 回退 handler 与 store 的改动；回读只在读路径上，HMAC 只在内存里 | 没有持久化影响；权限加固无害，可以保留 |
| 2（b2） | 关闭 `loop-evidence` profile，回到脱敏写入 | 已落盘的原文条目仍能被 hydrate 读回，在脱敏尺下判 stale 并自愈。如果是因为暴露问题而回退，需要经用户批准删除受影响 job 的台账目录 |
| 3 | 宿主切回旧 capture，回到今天的失败模式 | 见证目录成为孤儿，清理需要用户批准；信任登记需要再轮换一次 |
| 4 | 门面切回阶段 1 的路径，冻结的 v3 保留 | 一次性 stale；展示文本恢复到阶段 1 的样子 |
| 5 | 逐条撤销例外，或撤销旁路改动 | 无持久化影响 |

---

## 附录 A　复现命令

在 AlembicAgent 根目录执行。`tmp/` 已被 `.gitignore` 忽略，用完后删除。zsh 下 `$b:s…` 会被解释为修饰符，变量必须写成 `"${b}:…"`。

```sh
# 四个历史版本（main 上 Redaction.ts 的全部 blob）
git log --format='%h %ad %s' --date=short -- src/agent/utils/Redaction.ts
W=tmp/redaction-repro && mkdir -p "$W"
for b in 246055e 1b394ce d113986 b60a61e; do git show "${b}:src/agent/utils/Redaction.ts" > "$W/v_${b}.ts"; done
```

`$W/probe.mts`（Node 24 可以直接运行 .mts）：

```ts
const vers = ['246055e', '1b394ce', 'd113986', 'b60a61e'];
const mods = await Promise.all(vers.map((v) => import(`./v_${v}.ts`)));
const B = 'MIIEowIBAAKCAQEA' + 'SYNTHETIC'.repeat(5) + 'aaaa'; // 合成 base64 行
const inputs = [
  'password=Pa(ss)word1SYNTHETIC',                                   // L-13
  'DB_PASSWORD=abcSYNTHETIC;xyz123SYNTHETIC',                        // L-13
  'PASSWORD=${DB_PASS:-SYNTHETICdefault}',                           // L-13
  'password=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb', // L-14
  `-----BEGIN RSA PRIVATE KEY-----\n${B}\npassword: SYNTHETICleak`,  // L-15
  `-----BEGIN RSA PRIVATE KEY-----\n${B}\napi_key: SYNTHETICleak`,   // L-15
  'JWT_SECRET=!SYNTHETICpw',                                         // L-01（审计确认）
  'DB_PASSWORD==SYNTHETICpw',                                        // L-06
  'lib/secret_key.rb:10-14',                                         // 新误伤 F
  'value ghp_SYNTHETIC0123456789abcdefABCDEF012345',                 // 格式层缺口
  'if (token === null) return;',                                     // I26 原误伤
  'password: string;',                                               // I26 RED 用例
];
for (const x of inputs) {
  console.log('IN :', JSON.stringify(x));
  mods.forEach((m, i) => console.log(`  ${vers[i]}:`, JSON.stringify(m.redactDeveloperText(x))));
}
```

运行：`node --no-warnings "$W/probe.mts"`。2026-10-19 在 `b3dbe90` 上的实测结论如 3.2 节所述。另外两条 I26 用例的结果：

- `if (token === null) return;` 只有 d113986 改写为 `token =[redacted] null`。v0/v1 的值至少要 8 个字符，所以不改写。
- `password: string;` 只有 d113986 遮住。

按 S，这两条在阶段 1 之后都会被遮住（D2）。

严格链按项目的统计：`$W/corpus.mts` 递归读取 `.ts .tsx .js .mjs .cjs .json .md .yml .yaml .swift .py .sh .toml`，跳过 `node_modules`、`dist`、点目录和 2 MB 以上的文件。对每个文件统计四个版本中任一版本 `redactDeveloperText(t) !== t` 的数量，以及 `t.length > 8000` 的数量。运行：

```sh
node --no-warnings "$W/corpus.mts" src ../AlembicCore/src ../Alembic/lib
```

实测结果：任一版本改写的文件为 18/285、11/644、13/220；超过 8000 字符的文件为 110、185、88。AlembicAgent/src 的统计包含当时工作树中其他会话的改动，数字可能有 ±1 的出入。

其余数据的出处：

- 失败目录与变体：`failures-probe-results.json` 的 catalog 与 variants。
- 12,320 组语法模糊：实现剖析报告附录 A 的 `fuzz-kv`。
- 阶段 1 原型与精确 oracle：安全优先设计的附录 A、C。
- 三份候选设计的回退统计：防泄漏评审在 `tmp/leakrisk-probe/` 中重建的原型。

这些都是本地暂存件，按本附录与附录 B 的描述可以重建。

## 附录 B　阶段 1 核心算法

```ts
// 封闭标记词表（附录 C）；T_ABS 宽切分用于超集，T_SUB 窄切分用于子集与补遮定位
const CORE  = String.raw`\[redacted(?:-nested-value|-private-key|-google-api-key|-api-key|-token|-unaligned)?\]`;
const T_ABS = new RegExp(String.raw`(?:\\*["'])?${CORE}(?:\\*["'])?(?:\\+[nr]|\r|\n)*`, 'g');
const T_SUB = new RegExp(String.raw`${CORE}[\r\n]*`, 'g');

// 夹逼对齐：用词法 T 把 y 切成保留段 K0..Km（相邻的合成段合并）；K0 锚定在 x 开头、Km 锚定在 x 结尾；
// 从左往右贪心求最早位置 E_i，从右往左贪心求最晚位置 L_i。找不到的段记为通配段。
// hiddenSuperset(x, y)：用 T_ABS 对齐，区间取 [E_{i-1}+|K_{i-1}|, L_i)，再做边界修剪 R-Q
//   （合成段中标记两侧的引号或换行，若与 x 同一边界上的字符相同、且相邻段放置唯一，就从区间中扣除）；
//   通配段一律并入。另外并入非规范载体守卫给出的区间。
// hiddenSubset(x, y)：用 T_SUB 对齐，只要存在任何通配段就返回空集；否则区间取 [L_{i-1}+|K_{i-1}|, E_i)。

function floorOnce(x: string): { text: string; report: FloorReport } {
  const y3 = redactWithCurrentRules(x);                       // HEAD 规则，代码不改
  const legacy = union(BASELINES_V0_V2.map((v) => hiddenSuperset(x, v(x))));
  const residual = minus(legacy, hiddenSubset(x, y3), NEWLINES);
  let out = residual.isEmpty() ? y3 : patchOnto(y3, x, residual);
  // patchOnto：残差落在放置唯一的保留段里时按偏移补遮；放置有歧义或为通配段时整段补遮；
  // 若 T_SUB 对齐本身出现通配段，退回 T_ABS 对齐，并把 y3 合成段中吸收的非裸换行字符一并遮住。
  const post = minus(legacy, hiddenSubset(x, out), NEWLINES);  // 后置条件自检
  if (!post.isEmpty()) out = maskLines(out, linesOf(post), '[redacted-unaligned]');
  return { text: out, report: { /* 计数与种类，不含正文 */ } as FloorReport };
}

export function redactDeveloperText(x: string): string {     // 签名不变
  let cur = x;
  for (let round = 1; round <= 8; round++) {                  // 每轮只会遮得更多，所以每轮都满足 S
    const next = floorOnce(cur).text;
    if (next === cur) return cur;                             // 不动点，幂等由构造保证
    cur = next;
  }
  return cur;                                                 // 触顶时 S 仍成立，report 中标记
}
```

正确性只依赖三项可审计的前提，都由测试锁定：

- 冻结版本的合成输出都落在 `T_ABS` 词法内（附录 C）；
- 冻结副本与 git blob 行为一致（黄金摘要）；
- 对齐器与补遮代码约 150 行，由精确 oracle、追踪重放 oracle 和变异测试覆盖。

## 附录 C　合成标记词表（证明义务）

行号可以用 `git show <commit>:src/agent/utils/Redaction.ts | grep -n redacted` 核对。

| 版本 | 合成输出 |
|---|---|
| v0 246055e | `[redacted-api-key]`、`[redacted-google-api-key]`、`$1[redacted-token]`、`$1[redacted]` |
| v1 1b394ce | `$1"[redacted]"` 以及 v0 的各种形态 |
| v2 d113986 | `[redacted-nested-value]`（经 `JSON.stringify` 后带引号）；`"[redacted]"` 加原样输出的裸换行；`[redacted]` 加裸换行；`${keyQuote}[redacted]${keyQuote}`；载体重编码：内层标记变成 `\"…\"`，内层换行变成 `\n` 转义，保留字符可能被换成别的编码，这一类由非规范载体守卫兜住 |
| v3 b60a61e | v2 的各种形态；`$1[redacted]@`；`"[redacted]` 或 `"[redacted]"` 加裸换行；`[redacted-private-key]` 加原样输出的换行（裸换行或 `\\n`、`\\r` 字面序列） |
| 新增（阶段 1） | `[redacted-unaligned]`（只用于失败即关） |

---

## 用户决定记录（2026-10-19）

用户通过四个选择题答复，全部采纳推荐：

- 阶段 1：按推荐实施，即 D1 基线取四个版本、D2 接受阶段 1 的误伤回升、D3 裸换行视为结构（JSON 转义换行阶段 1 严格、阶段 4 放回）。
- 阶段 2：D4 采用方案 C（落盘仍脱敏，evidence.get 在 fresh 时回读文件原文）；D7 加固（目录 0700、文件 0600、自忽略 `.gitignore`、旧文件打开时 chmod），保留期与清理另立包。
- 阶段 3：D5 采用逐字节见证 profile，存储归 Agent，以 T1 子集作写盘前闸门，接受 Q2；D6 `storeConfigHash` 只在阶段 3 轮换一次。这同时答复了 L7-P11 的待答问题（[decisions.md](decisions.md) 第 4 节第 8 问）。
- 其余 D8–D14 全部按第 8 节推荐执行。
