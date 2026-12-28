# AlembicAgent 逐文件审阅与分层修复：交接记录（2026-10-02）

本文件记录本轮工作的完成情况、用户决定和剩余工作，供下一次会话直接接续。本轮因额度用尽暂停，没有任何工作处于“已开始但无记录”的状态。

> 2026-10-27 检查点（用户要求暂停）：HEAD `a2edf10`，代码未动。统一脱敏设计第四轮停在第 6 次核查的复核阶段（确认的严重问题逐次为 39、36、28、27、20，第 6 次有 19 条待复核）；未装回台账，Gate-0 未交用户；RU 包未开工。剩余任务、工作副本位置、峰值内存上升到 191 字节/字符与核查未收敛两个趋势、接续步骤见 [checkpoint-2026-10-12.md](checkpoint-2026-10-12.md) 第 12 节。
>
> 2026-10-22 检查点（用户要求暂停）：HEAD `34c62ed`。剩余 24 个修复包（W1/W2a 14、脱敏阶段 4 与 RED-P3b 7、RED-P2b/P5/P1b 3），之后是两轮审计、跨仓派发与 W4 收尾。在途半成品、备份位置和接续步骤见 [checkpoint-2026-10-12.md](checkpoint-2026-10-12.md) 第 11 节；W1/W2 规划见 [w1-w2-plan-2026-10-21.md](w1-w2-plan-2026-10-21.md)。
>
> 2026-10-20 推进计划草案：待确认事项（六个全局事项、跨仓授权、产品取舍、外部条件、本轮追认项）与四个波次的推进计划见 [plan-2026-10-20.md](plan-2026-10-20.md)。
>
> 2026-10-19 检查点（用户要求中断）：HEAD `d33b500`，剩余 12 项任务、在途半成品与备份位置见 [checkpoint-2026-10-12.md](checkpoint-2026-10-12.md) 第 10 节；脱敏设计见 [redaction-design-2026-10-19.md](redaction-design-2026-10-19.md)。
>
> 2026-10-12 检查点：进度、剩余 47 个包与审计状态见 [checkpoint-2026-10-12.md](checkpoint-2026-10-12.md)。
>
> 2026-10-09 复核：仓库状态、遗留改动复查结论、包计数修正和修订后的执行顺序见 [plan-2026-10-09.md](plan-2026-10-09.md)。本文件其余内容保持 2026-10-02 的记录原样。

## 1. 目标与授权

用户原话：“逐个文件的 review 审阅和分析，检查代码实现逻辑和存在的问题，整理文件与模块的职责和接口，逐层分模块进行调优和修复”。

用户已做的决定（2026-10-02）：

| 范围 | 包数 | 决定 |
| --- | --- | --- |
| 安全收紧 | 7 | 按推荐全部实施 |
| 纠正可见错误、可见诊断、产品取舍 | 84 | 全部按推荐实施 |
| 公开面收窄（待决事项②） | 26 | 现在只做不改签名的部分；真正删除绑定另开阶段，先迁移宿主测试 |
| 跨仓 | 13 | 先做 Agent 侧能独立完成的部分，再整理成按顺序的派发说明交给总控 |

尚未回答：

- 是否允许本轮临时用隔离工作树并行实施。用户关闭了这个问题并要求等待指示。仓库规则仍是“只在 main 串行开发”，下次开工前需要再问一次，或者按串行执行。
- [decisions.md](decisions.md) 第 4 节列出的 17 个问题中，全局事项①③④⑤⑥、L7-P11（见证台账保存未脱敏源码）以及需要外部样本的几项（L2-P12、L7-P08、L7-P28、L8-P12）都没有答复。涉及这些问题的包只做“现在可做”的部分。

## 2. 已完成

### 审阅（全部完成）

- 281 个源文件分成 55 个审阅单元，每个文件都完整读过，记录了职责、接口、消费者、依赖、失败处理和测试覆盖。
- 每条发现都经过对抗核实：高严重度用三个视角（调用链追踪、探针复现、设计意图），中严重度由一人对抗核实，低严重度按单元批量核实。11 个核实智能体因接口中断失败，相关发现在各层汇总里标为未核实或不确定，没有进入修复清单。
- 确认问题 307 个：高 16、中 124、低 167，没有致命级。修复包 208 个，其中 78 个可直接实施、130 个需要决定。

| 层 | 确认问题 | 高 | 修复包 | 可直接实施 | 需决定 |
| --- | --- | --- | --- | --- | --- |
| L1 共享 | 9 | 0 | 9 | 5 | 4 |
| L2 AI | 40 | 0 | 23 | 11 | 12 |
| L3 工具契约 | 15 | 0 | 13 | 5 | 8 |
| L4 工具运行时 | 47 | 4 | 38 | 9 | 29 |
| L5 Agent 执行 | 51 | 3 | 49 | 16 | 33 |
| L6 上下文与记忆 | 66 | 3 | 28 | 11 | 17 |
| L7 证据与生产 | 58 | 5 | 28 | 11 | 17 |
| L8 入口与公开出口 | 21 | 1 | 17 | 7 | 10 |

产物都在本目录：

- `layers/<层>.md`：中文报告，含模块地图（职责、接口、消费者、健康度）、问题清单、修复包顺序和待决问题。`layers/<层>.json` 是结构化版本，`layers/<层>-decisions.json` 是各待决包的推荐。
- `units/U01.json`–`units/U55.json`：逐文件审阅记录。
- `verify/<发现id>--<视角>.json`：核实投票。`verify/U30-F3--combined.json` 在生成时就是非法 JSON，内容可读，但不能被程序解析。
- `decisions.md`：130 个待决包的分组清单与推荐。

### 修复（AlembicAgent main；2026-10-02 03:23 已推送，见 2026-10-09 复核）

（2026-10-09 复核：这 29 个提交已推送到 origin/main。）main 比 origin/main 领先 29 个提交，均未推送：本会话 27 个，另外 2 个（`42b0c7e`、`d08f8f6`，图谱证据收集）是另一个窗口在 2026-10-01 提交的，不在下表内。

审阅前的修复（2026-10-01，上一阶段）：

`d43ff44` `be847e5` `2c8ad74` `9309958` `793c3cd` `1cfe23a` `18dba34` `d7f58e3` `8a059de` `0af7e8c` `b600d9b` `001241e` `158f9b1` `52f1fc3`

本轮按修复包提交：

| 提交 | 包 | 内容 |
| --- | --- | --- |
| `3f16737` | L1-P1 | 共享原语特征测试 |
| `1bb2b21` | L1-P3 | extractJSON 失败与回收原因诊断 |
| `a135a5e` | L1-P4 | 截断数组正则回退加预算，去除平方开销 |
| `1f0ddf4` | L1-P6 | 截断标记保底，非法预算按 0 处理并诊断 |
| `81b6ab8` | L1-P8（含 L4-P31） | 包根查找保留原因，SOUL 与来源读取失败打日志 |
| `be3f244` | L2-P01 | 注册表不变量测试，GPT-5 temperature 声明修正 |
| `d4954bf` | L2-P05 | createLlmAbortError 的 code 类型如实声明 |
| `f4a717d` | L2-P07 | 可靠性终态诊断 |
| `316d6f7` | L2-P17 | 废弃模型、能力不符告警，无关配置告警收敛 |
| `cbf92c8` | L2-P19 | Provider 层降级日志与注释修正 |
| `61dde3b` | — | 去掉 L1-P4 测试里负载下会抖动的耗时断言 |
| `c7f4c41` | L2-P09 | schema 校验器缓存，坏的工具 schema 在发送前拒绝 |
| `e5cf269` | L3-P03 | 信封耗时改用单调时钟，守卫拒绝时回退 envelope.text |

最后一次在主检出的验证（`e5cf269` 提交前）：类型检查通过；Biome 0 错误、17 条既有警告；全量测试中只有 `test/memory-context.test.ts` 的 28 条因 better-sqlite3 环境问题失败；公开面 15 个出口、451 个绑定未变。

## 3. 当前工作区（未提交，需要先处理）

修复工作流在 L2-P02 接手实施中途被手动停止。工作区里有两组未提交改动，都属于本工作流；停止后已确认它们能通过类型检查，相关的 4 个测试文件 160 条测试全部通过。

| 归属 | 文件 | 状态 |
| --- | --- | --- |
| L2-P02 模型特化单源 | `src/ai/registry/ModelQuirks.ts`、`src/ai/deepseekToolCallCompat.ts`、`src/ai/transport/DeepSeekTransport.ts`、`src/ai/guard/ParameterGuard.ts`（头注释）、`config/layer-contract.json`、`test/ai-provider.test.ts`、`test/llm-input-correctness.test.ts`、`test/transport-protocols.test.ts` | 实施基本完成，未经独立复查 |
| L3-P01 selection 非法输入测试 | `test/tool-schema-projection.test.ts` | 只有测试，未经复查 |

下一次先做：对这两组各跑一次独立复查，再分别提交。不要用 stash 或 reset 丢弃它们。

## 4. 剩余工作（按执行顺序）

### 4.1 第一批剩余的可直接实施包

L2-P02（接手）、L2-P10、L2-P13、L2-P14、L2-P16、L3-P01（接手）、L3-P02、L3-P04、L3-P05、L4-P01、L4-P02、L4-P06、L4-P19、L4-P20、L4-P23（高严重度：风格修复截断正文）、L4-P25、L4-P28。

各包的范围注意事项见 `workflows/fixes.js` 的参数写法与各层报告；第一批的参数说明（note 字段）记录在本次会话中，要点如下：

- L2-P02：删除 `usesTextToolCallCompat` 前用 rg 确认 ../Alembic、../AlembicPlugin 没有读取。
- L2-P14：兼容桥现有的有意不转译行为保持不变，只补诊断。
- L3-P04：只做最小内部修复，不删除 UnifiedToolCatalog 的公开方法。
- L4-P01：会进入模型提示或工具 schema 的文案变化算可见行为，归入已批准的可见纠错批次。
- L4-P19：kernel `EvidenceLedgerLike` 增加可选 `tool` 字段，必须用签名检查证明运行时绑定不变。
- L4-P25：同标题硬止损与必填项拒绝计入 total。
- L4-P28：只补日志与 `confidenceDefaulted`，不改默认值。

### 4.2 第二波（L5–L8）的可直接实施包

45 个，清单在 `workflows/remaining-direct-agent-layers.json`。注意几处重叠，同一处改动只做一次：

- L5-P30 与 L8-P04：快速重试复用阶段提示，是同一个问题。
- L5-P23 与 L3-P04：懒加载 schema 退出运行时，是同一处改动。
- L6-P07（高严重度）：SessionStore 构造函数注册全局清理定时器，宿主从不释放，长驻进程每次生成都会泄漏一份会话存储。

### 4.3 已批准的待决包

按 `decisions.md` 的推荐，在 `layers/<层>-decisions.json` 中 `agentSideImplementableNow=true` 的包里实施 `agentSidePart`，按层自底向上：

- 安全收紧 7 个：先做两个高严重度，即 L4-P07（进化阶段只读命令白名单的绕过）和 L4-P29（knowledge.manage 操作级权限，先用内部常量拦截）。
- 纠正可见错误、可见诊断、产品取舍 84 个。
- 公开面 26 个：只做诊断、注释、弃用标注，不改导出名和种类。
- 跨仓 13 个：只做不会让当前宿主出错的 Agent 侧部分；其余写进派发说明。

不在本次批准范围、需要先问用户的：L7-P11、全局事项①③④⑤⑥的删除与迁移部分，以及依赖外部样本的包。

### 4.4 交给总控的跨仓派发说明（尚未编写）

按 `decisions.md` 第 3 节（跨仓分组与目标仓库汇总）整理成派发说明，交给 AlembicWorkspace 总控。重点是严格链的 5 个高严重度问题：

- L7-C01：G2 裁决不可编码，单条模型输出就能让宿主构造 G2 时抛错。
- L7-C02：严格链提示词缺输出契约，真实 provider 下 G1/G2 必然失败关闭。
- L7-C03：capture 静默脱敏并截断到 8000 字符，与逐字节一致的要求冲突。
- L7-C05：生产者与评审者身份坐标格式不同，独立性检查永远不会命中。
- L8-C01：取消和期限信号进不了 run helper，宿主取消后 fan-out 和 LLM 调用继续。

其中 G2 一组需要 Agent、Alembic、AlembicCore 三仓同批。本窗口不修改相邻仓库。

## 5. 如何接续

1. 读本文件、[decisions.md](decisions.md) 和要修复那一层的 `layers/<层>.md`。
2. `git status`：确认第 3 节的两组遗留改动仍在，并先把它们复查后提交。
3. 用 `workflows/fixes.js` 跑修复工作流，把脚本中的 `<workspace>` 换回工作区绝对路径。参数是 `{ packages: [{ layer, id, title, issueIds, note?, commitOnly? }] }`。它对每个包串行执行：先写失败测试再修复，接着独立复查（两轮不过就撤回），然后跑全量验证，最后只提交本包文件。
4. 辅助文件需要放回仓库的 `tmp/`（tmp 已被 git 忽略）：
   - `workflows/signature-smoke.sh` → `AlembicAgent/tmp/tools/signature-smoke.sh`：在临时目录构建并做公开面签名检查，不碰仓库 `dist/`。
   - `workflows/vitest.probe.config.mts` → `AlembicAgent/tmp/review-probes/vitest.probe.config.mts`：探针测试配置，用 `npx vitest run --config tmp/review-probes/vitest.probe.config.mts <过滤词>` 运行。

## 6. 本轮得到的执行经验

- **工作流会重试智能体**：接口中断或安全分类器超时时，引擎会重跑同一个智能体。第一次尝试留下的半成品会被重试者当成“来源不明的改动”而停下，第一批修复因此有 7 个包被挡。`fixes.js` 现在的约束是：与本包描述一致的半成品由本包接手；提交步骤先检查本包是否已经提交过，避免重复提交。
- **全量测试会被别的包的失败测试拦住**：某个包写下失败测试后中断，会让后续所有包的全量验证失败。顺序上要先完成那个包。
- **不要用墙钟耗时做断言**：在全量测试负载下会抖动（`61dde3b` 已修）。
- **环境**：本机 Node 24，`AlembicAgent/node_modules` 中的 better-sqlite3 是为 Node 22 编译的，`test/memory-context.test.ts` 的 28 条失败与代码无关。在 Node 22 环境或执行 `npm rebuild better-sqlite3` 后才能完整回归。
- **不要随意运行 `npm run build` 或 `smoke:*`**：宿主 ../Alembic 通过 `file:../AlembicAgent` 使用本仓 `dist/`。`dist/` 目前是另一个窗口在 2026-10-01 17:24 构建的版本，不含本轮修复；重建时机需要和宿主协调。
- **时间成本**：串行执行时每个包约 25 分钟。剩余约 180 个包，串行要一到两天。

## 7. 2026-10-09 起的接续方式（并行 main）

- 执行方式改为 main 主线并行（用户决定），脚本是 [workflows/parallel-main-fixes.js](workflows/parallel-main-fixes.js)：按包声明文件集加锁调度、最多 4 个实施者、独立复查、单一串行提交门。参数形如 `{ packages: [{ key, layer, id, title, severity, category, behaviorChange, issueIds, files, deps, decision, note }], maxRunning }`，`<workspace>` 要换回工作区绝对路径。
- 提交门与复查者依赖 `AlembicAgent/tmp/tools/snapshot-check.sh`（归档副本 [workflows/snapshot-check.sh](workflows/snapshot-check.sh)），以及同目录的 `known-env-failures.txt`（2026-10-09 起为空文件）。
- 下一轮参数（L2、L3、L4 剩余加 5 个可选入参包，58 个）在 [workflows/run2-args.json](workflows/run2-args.json)。
- 2026-10-10 教训：`parallel-main-fixes.js` 的调度顺序由 `Promise.race` 决定，不可复现，**不能用 `resumeFromRunId` 续跑**。工作流缓存按调用顺序前缀命中，前缀一分叉，后面的智能体全部实跑，已提交的包会被重新实施一遍（10-10 上午的续跑在 `ExitController.ts`、`test/ActiveContext.test.ts` 上留下了多余改动，已用 `git checkout --` 丢弃）。中断后的正确做法：核对工作树里合法的在途改动，用只含剩余包的新运行接手（实施者按规则 6 接手半成品）。提交门的幂等检查窗口已从 `git log -5` 改为 `-80`。

## 8. 2026-10-10 状态（额度再次中断时）

- 阶段 1 全部 18 个包已落地（提交清单见 [plan-2026-10-09.md](plan-2026-10-09.md) “阶段 1 结果”），工作树干净，HEAD `b68b1c0`。
- 对已落地 13 个提交的对抗审计跑到推翻投票阶段时因额度停止：10 个判定 sound（L6-P5、L5-P1、L4-P13、L5-P5、L6-P7、L5-P32、L6-P10、L7-P19、L7-P21，另 L5-P6/L4-P23/L4-P29 的结论在会话日志里）；L4-P7 报了 8 条主张（tsc/biome/rg/jest 的写类参数漏登、node 子命令、vitest blob/html reporter、提交说明口径），L6-P10 报了 4 条，L5-P6 报了 1 条，各有两票推翻投票，部分已返回。审计结果未汇总成文；本会话的工作流日志里有每条主张与每票的原文，下次先把它汇总为 `audit-2026-10-10.md`，确认的缺陷作为补修包排进第二轮。
- 下一步顺序：汇总审计 → 补修包（如有）→ 重建 `dist/`（阶段 1 提交尚未进入 dist）→ 用 `workflows/parallel-main-fixes.js` 加 `workflows/run2-args.json`（60 个包）启动第二轮 → 第三轮 `workflows/run3-args.json`（103 个包）。

## 9. 2026-10-11 接续（模型切换为 Opus 5.5）

- 审计已汇总为 [audit-2026-10-10.md](audit-2026-10-10.md)：L4-P7 确认 5 高 2 中，L6-P10 确认 1 中 3 低，L5-P6 的一条主张分歧未确认，其余 10 个提交 sound。确认的缺陷做成补修包 L4-P7a、L6-P10a，放在第二轮队首。
- `dist/` 于 10-11 16:58 从 `b68b1c0` 重建（daemon 0 个），阶段 1 的修复已进入 dist。
- 提交门幂等检查改为匹配带句号的完整标记（`审阅包 <key>。`），避免 L4-P1 被 L4-P13 误判为已提交。
- 第二轮（62 个包：2 个补修包 + L1 到 L4 剩余 + 5 个可选入参包）用内嵌参数脚本启动，`maxRunning` 5。脚本归档为 `workflows/parallel-main-fixes.js`，参数在 `workflows/run2-combined-args.json`；第三轮参数 `workflows/run3-args.json`（103 个包）。
- 2026-10-11 19:05：第二轮的 L4-P7a 三轮复查未过被撤回，改动存为 `AlembicAgent/tmp/review-patches/L4-P7a.patch`（完整、可干净应用）。已作为 L4-P7b 放在第三轮队首：从补丁恢复，再修三轮复查的阻塞项（`.?` 通配段逃逸、未加引号 `#` 注释、eslint formatter 取值、vitest 不存在的 `basic` reporter 会被当模块执行）。
- 2026-10-11 19:14：第二轮 L4-P22 返回 needs-review（必须等 L4-P17 落地后才能提交），撤回者在 zsh 循环里把整串文件名当成一个路径，9 个已跟踪文件的改动没进补丁就被 checkout，**这部分工作丢失**；只有新文件保存在 `tmp/review-patches/L4-P22.patch`。已在第三轮第二位排入 L4-P22b 重做，说明里附上上一轮的设计要点。
- 防护措施：基础脚本的撤回步骤改为内联文件清单的确定性命令，撤回前校验补丁覆盖了每个已跟踪改动、能反向应用、新文件打包数量一致，任一不成立就不撤回；会话里另起后台循环，每 60 秒把整个工作树的未提交改动存到 scratchpad 的 `tree-backups/`（只在本会话存活期间有效）。第二轮仍在用旧的撤回提示，剩余撤回如再出错可从该备份恢复。
- 2026-10-11 晚：第二轮剩 11 个包卡在热点文件锁上，为利用空闲槽位把第三轮拆为 run3a（95 个，与第二轮剩余包的声明文件不重叠，并发 3，已启动）与 run3b（10 个：L4-P7b、L4-P22b、L5-P28、L6-P22、L7-P1、L7-P12 至 L7-P16，与第二轮剩余文件重叠或依赖它们，等第二轮结束再跑）。参数在 `workflows/run3a-args.json`、`workflows/run3b-args.json`。两个工作流的锁表不共享，安全性靠声明文件集不相交加实施者改未声明文件前查 git status。
- 2026-10-11 20:50：第二轮 L4-P17 因 CRLF 子锚点与 Core 证据契约冲突返回 needs-review 并撤回，补丁完整（`tmp/review-patches/L4-P17.patch`，7 个文件）。总控决定：保留 CR（锚点改为与 Core selectFrozenEvidenceBytes 和 checkFreshness 的字节口径一致）；批量读取与 code.structure 的期限取消回执对齐 L1-P2 改为 timeout。已作为 L4-P17b 排入 run3b，L4-P22b 依赖它。run3b 的跨运行依赖改为开工前 git log 检查。
- 2026-10-11 晚：run3a 的 L5-P8 被撤回（复查发现宿主 `test/unit/ExitController.test.ts` 的策略夹具不带 `code`，按 code 分类会让 3 个宿主用例失败；返工者坚持不加兼容并返回 needs-review）。补丁完整（新撤回校验生效：9 个已跟踪文件加新文件包）。总控决定：Agent 侧保留兼容回退，`code` 缺省时按旧的 reason 判定并打 `policy_decision_without_code` 诊断，代码旁写明消费者（宿主 ExitController 单测夹具）、移除条件（事项②落地且宿主迁移该单测）和负责方；不需要改宿主。L5-P8 及依赖它的 L5-P9、L5-P40 放到 run3a 结束后的收尾批次。
- 2026-10-11 夜：第二轮结束，62 个包落地 58 个；L4-P7a、L4-P17、L4-P22 撤回（补丁在 `tmp/review-patches/`，L4-P22 只剩新文件），L4-P36 因依赖 L4-P17 未开始。run3b 改为只含现在不与 run3a 重叠的 6 个包（L4-P7b、L4-P17b、L4-P22b、L4-P36b、L7-P12、L7-P13）并立即启动；L5-P28、L6-P22、L7-P1、L7-P14、L7-P15、L7-P16 与 run3a 未完成包重叠，连同 run3a 跳过的 L5-P8（决定见上）、L5-P9、L5-P40 放进 run3a 结束后的收尾批次 run3c。
- 2026-10-12：run3a 只开 3 并发、剩 64 个包，瓶颈是并发数；在没有提交步骤进行时停掉 run3a（已落地 31 个），改用合并运行 run4（run3a 剩余 + 收尾批次 6 个重叠包 + L5-P8b，统一锁表，并发 5）。在途的 L5-P49、L5-P26、L6-P2 按接手规则继续。run3b 的 6 个包已全部落地（L4-P7b `9394e32`、L4-P17b `5d63cbf`、L4-P22b `aa29060`、L4-P36b `294c05e`、L7-P12 `8054a75`、L7-P13 `36e9cbc`），L1 到 L4 全部完成。参数在 `workflows/run4-args.json`。
- 2026-10-12 00:20：run4 启动后发现接手漏洞：被停运行的遗留改动不在新锁表里，排在前面的包（L6-P1）拿到了别人遗留文件的锁；L5-P8b 从补丁恢复时又与 L5-P26 的遗留在 `AgentRuntime.ts` 交叉。处理：停掉 run4（L5-P49 的提交步骤被中断但未落地，暂存区为空）；把 L5-P8 在 `AgentRuntime.ts` 的两处改动精确剥离，使该文件只含 L5-P26 的改动（单独在 HEAD 上验证通过）；36 个遗留文件逐一归属到 L5-P26、L5-P49、L5-P8b、L6-P1、L6-P6、L6-P11；调度脚本新增“预锁”（启动时把遗留文件锁给归属包），needs-files 放弃时保留锁不再留下无主改动；检查等待关系无环后以 run5（70 个包，接手包在前，并发 5）重启。剥离前的完整工作树 diff 存在 scratchpad 的 `untangle/`。
