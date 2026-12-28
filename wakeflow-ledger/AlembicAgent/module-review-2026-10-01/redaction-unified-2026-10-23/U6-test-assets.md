# U6 脱敏相关测试资产盘点与“历史回归样本”设计

- 日期：2026-10-23
- 对象：`<workspace>/AlembicAgent/test` 下与脱敏、证据台账、processEvents 有关的测试与夹具。
- 基线：AlembicAgent main `1d03823`。审查开始时工作树与 HEAD 一致，只有一个与本任务无关的未跟踪目录；收尾时的情况见第 7 节。
- 性质：只读审查，没有修改任何受跟踪文件，没有执行 git 写操作，也没有跑 build、check 或 smoke。实测在 `git archive HEAD` 导出的临时目录 `<workspace>/AlembicAgent/tmp/u6-test-assets/` 中进行，vitest 一律加 `--maxWorkers=1`，探针用完后已删除（见第 7 节）。
- 用户决定（2026-10-23，原话）：“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么，你没有信心完成一份更完美的版本么，历史信息作为备注和文件保存，不要再代码库里做多版本”。
- 总控解读，待用户确认：
  - “文件”既包括台账里的历史规则备注，也包括一次性从 git 历史推导出来、存为测试数据的回归样本。样本只存输入和应遮位置，不存旧代码。
  - 新版本与旧版本之间的有意差异（主要是修误伤）要逐条列出，交用户确认。

本文中凡标“建议”的内容都属于 U6 的设计建议，不是用户决定。

---

## 0. 结论摘要

1. **规模。** 盘点范围是 12 个脱敏测试文件、4 个旧版本副本、5 个语料与夹具文件，合计 11,787 行（`wc -l`）。另有 9 个证据台账测试和 6 个 processEvents 消费者测试会用到脱敏输出。

2. **多版本机制的位置。** 它集中在两类东西上：
   - 一个攻击夹具 `legacyRegressionOracle.ts`；
   - 两份旧版本副本：`test/fixtures/redaction-baselines/` 下按 git blob 原样存的 4 个文件（共 590 行），以及 `test/fixtures/redaction-catalog/trackedReplay.ts`，它把 4 个版本逐条转写成逐字符来源重放（878 行）。

   12 个脱敏测试中有 10 个直接导入这两类东西。

3. **单版本下的处置。** 要删除的有：
   - `redaction-source-policy-replay-share.test.ts`；
   - 4 个 blob 副本；
   - 夹具 `trackedReplay.ts` 与 `legacyRegressionOracle.ts`；
   - 以下 3 个文件的主体：`redaction-tracked-replay`（保留结构位置一节）、`redaction-legacy-floor`（保留已知泄漏用例与标记词表）、`redaction-differential-safety` 中“每个基线都参与”的用例。

   其余文件改写或保留，逐文件结论见第 3 节。

4. **可以直接复用的资产。**
   - `catalog.json`：151 条目录与 24 条新发现，其中 `expect` 字段已分为 87 条遮与 64 条保留；
   - `fuzzCorpus.ts` 的 6 个生成器；
   - `credentialGrammar.ts` 的语法生成器 G，它的判据只来自生成器元数据，本来就不依赖旧版本；
   - 差分测试的 141 条凭据用例（自带 `secrets` 字段）和 66 条源码用例；
   - T1、T3 规则表的正反例；
   - 两组攻击输入（每组至少 30 条）。

5. **关键发现一：目录里标为“保留”的条目几乎都被某个旧版本遮过。**
   - `catalog.json` 的 64 条 keep 中有 63 条至少被一个旧版本遮住，各版本命中数为 v0 25、v1 26、v2 45、v3 44；
   - 差分测试的 66 条源码用例中有 55 条被遮。

   所以“修误伤”的差异清单不是零星几条，而是成类出现，见 5.6 节。

6. **关键发现二：对抗模糊里混着源码片段，误伤位置大量出现在其中。**
   - 45,230 个去重后的对抗样本中，有 16,671 个含 8 段源码片段（`fuzzCorpus.ts:207`），其中 13,488 个的应遮位置落在片段上；
   - 改用“字面片段 + 片段内相对位置”的封闭批准表后，13,169 个样本需要用到批准条目；另有 1,779 个样本在片段内还有级联遮蔽，这部分仍属必须遮住。

   这说明批准差异必须能精确到片段内的位置，不能整样本豁免。

7. **关键发现三：台账测试把误伤当成了测试前提。**
   - `evidence-ledger-readback.test.ts` 的 `CLIENT_SOURCE`（`:183-194`）和 `FALSE_FRESH_SAMPLES`（`:273-299`）；
   - `agent-runtime-internal-cleanup.test.ts` 的 `PEM_BEFORE`（`:332-334`）。

   这几处都要求“这段源码一定会被脱敏改写”（`:315`、`:477`、`:204`、`:467`）。修掉误伤后，这些前提会不成立，需要改成注入确定性的 redactor，或改用真凭据行。

8. **关键发现四：性能门禁的分母会消失。** 两个性能测试的分母都是 v3 原版，v3 删除后要换口径。实测当前门面在 `src/agent` 语料上的耗时是 v3 的 2.41–2.47 倍，门禁是 2.5 倍；v3 自身是中性校准器的 9.2–9.6 倍。见 3.1.12 节。

9. **历史回归样本的规模（实测）。**

   | 项目 | 数值 |
   |---|---|
   | 样本数 | 169,573 |
   | 输入字符 | 2,342 万 |
   | 应遮字符 | 735 万 |
   | 应遮区间 | 约 38.4 万 |
   | 字面分片（输入 + 位置） | 0.70 MB，gzip 0.09 MB |
   | 生成器分片（只存位置，输入由冻结的生成器重算） | 5.49 MB，gzip 1.45 MB |
   | 生成器样本也存输入时的分片 | 39.6 MB，gzip 9.8 MB |
   | 推导耗时（单 worker） | 约 38 秒 |

   推导时的三项自检全部通过：
   - 冻结副本与 git blob 原版在全部 169,573 个样本上输出逐字节一致；
   - 当前 main 门面在全部样本集上（大集合按五分之一抽样）对四个版本的 S 违例数为 0；
   - G 的应遮位置全部落在 G 声明的凭据区间内（越界 0）。

---

## 1. 范围与方法

### 1.1 盘点范围

- **脱敏测试**：`test/Redaction.test.ts` 与 11 个 `test/redaction-*.test.ts`。
- **夹具**：`test/fixtures/redaction-baselines/*`、`test/fixtures/redaction-catalog/*`。
- **证据台账测试**：凡是导入 `utils/Redaction` 或注入 redactor 的台账测试都在范围内。用 `grep -l "utils/Redaction\|utils/redaction/\|redaction-baselines\|redaction-catalog" test -r` 查到 21 个文件，其余证据测试（如 `EvidenceCapture.test.ts`、`SubmitEvidenceExpansion.test.ts`）不涉及脱敏，`grep -i redact` 为空。
- **processEvents 消费者测试**：用 `grep -rln -i "redact\|developerRedaction" test` 查到。

### 1.2 实测方法

1. 导出临时目录：
   - `git archive HEAD` 解包到临时目录；
   - `node_modules` 软链到 `<workspace>/AlembicAgent/node_modules`，`AlembicCore` 软链到 `<workspace>/AlembicCore`；
   - 用 `git show <rev>:src/agent/utils/Redaction.ts` 取出 4 个 blob，与 `test/fixtures/redaction-baselines/*` 做 `cmp`，四个都一致；`git rev-parse` 得到的 blob id 与 `redaction-legacy-floor.test.ts` 中的 `BLOB_IDS` 相同。
2. 推导探针 `u6-derive.test.ts`：对每个样本做三件事。
   - 跑四个冻结副本和四个 git blob 原版，要求输出逐字节一致，不一致就抛错。这一步在全部样本上通过。
   - 调用夹具 `trackedReplay.ts` 的 `exactHidden`。它是逐字符来源重放，内部会自检“重放文本与原版输出一致”。
   - 调用 `legacyRegressionOracle.ts` 的 `exemptPositions(x, hidden_v)`，按版本扣除信息等价位置，得到应遮位置 `m`。
3. 字面采集：在临时副本里给门面 `redactDeveloperText` 和 `redactDeveloperTextInContext` 加上写日志的代码，分别跑 6 个以字面量为主的测试文件，采集测试实际喂给门面的输入。
   - 只采长度不超过 20,000 的输入，以排除性能用例的大输入；
   - 去掉生成器已经覆盖的输入和含 `[redacted` 的输入（基本都是幂等复检时回喂的输出），剩下 3,632 条。
4. 补充探针：
   - `u6-v4`：用 `applyRedactionFloorWithProvenance` 求当前 main 门面遮住的位置；
   - `u6-snips`：求 8 段源码片段在三种编码下各自固有的被遮位置；
   - `u6-grid`：统计网格中落在值区间以外的应遮字符；
   - `u6-perf`：测量校准器倍数。

---

## 2. 资产总览

| 文件 | 行数 | 首次引入 | 最后改动 |
|---|---:|---|---|
| `test/Redaction.test.ts` | 468 | `246055e` | `d0462bf` |
| `test/redaction-differential-safety.test.ts` | 980 | `d0462bf` | `d0462bf` |
| `test/redaction-legacy-floor.test.ts` | 656 | `d0462bf` | `125a125` |
| `test/redaction-tracked-replay.test.ts` | 654 | `dbc078f` | `125a125` |
| `test/redaction-floor-fuzz.test.ts` | 381 | `d0462bf` | `125a125` |
| `test/redaction-floor-properties.test.ts` | 634 | `d0462bf` | `125a125` |
| `test/redaction-floor-performance.test.ts` | 393 | `d0462bf` | `e6ce049` |
| `test/redaction-render.test.ts` | 718 | `dbc078f` | `125a125` |
| `test/redaction-detectors.test.ts` | 1,763 | `e6ce049` | `e6ce049` |
| `test/redaction-source-policy.test.ts` | 1,006 | `bf72957` | `bf72957` |
| `test/redaction-source-policy-performance.test.ts` | 293 | `bf72957` | `bf72957` |
| `test/redaction-source-policy-replay-share.test.ts` | 105 | `bf72957` | `bf72957` |
| `test/fixtures/redaction-baselines/redaction-at-{246055e,1b394ce,d113986,b60a61e}.ts` | 17 / 24 / 89 / 460 | `d0462bf` | `d0462bf` |
| `test/fixtures/redaction-catalog/catalog.json` | 906 | `d0462bf` | `dbc078f` |
| `test/fixtures/redaction-catalog/fuzzCorpus.ts` | 530 | `d0462bf` | `125a125` |
| `test/fixtures/redaction-catalog/credentialGrammar.ts` | 498 | `e6ce049` | `e6ce049` |
| `test/fixtures/redaction-catalog/legacyRegressionOracle.ts` | 334 | `d0462bf` | `125a125` |
| `test/fixtures/redaction-catalog/trackedReplay.ts` | 878 | `d0462bf` | `dbc078f` |

首次引入与最后改动来自 `git log --diff-filter=A` 和 `git log -1`。

被测的生产侧多版本机制位于 `src/agent/utils/redaction/`，共 10,089 行：
- `frozenBaselines.ts`（639 行）：四个版本的原样副本，导出点在 `:39`、`:59`、`:105`、`:312`、`:639`；
- `trackedReplay.ts`（1,226 行）：运行时分段重放；
- `hiddenSpans.ts`（1,243 行）：阶段 1 的黑盒对齐；
- `legacyFloor.ts`（1,527 行）：底线编排，`:1513` 是 `applyRedactionFloor`，`:781` 是 `DEFAULT_FLOOR_DETECTORS`。

门面在 `src/agent/utils/Redaction.ts:50-52`（`redactDeveloperText`）和 `:71-76`（`redactDeveloperTextInContext`）。单版本可以沿用的规则表有两张：`detectors.ts:2577` 的 T1 和 `sourcePolicy.ts:210` 的 T3。

---

## 3. 逐文件盘点

记号说明：
- **多版本依赖**指导入 `frozenBaselines`、`trackedReplay`、`hiddenSpans`、`legacyFloor`、`redaction-baselines/*`、夹具 `trackedReplay.ts` 或 `legacyRegressionOracle.ts`，或者断言里写死了某个旧版本的行为；
- **处置**分为保留、改写、删除三种。

### 3.1 脱敏测试

#### 3.1.1 `test/Redaction.test.ts`

钉住的性质：

| 行号 | 内容 |
|---|---|
| `:8-54` | 标量秘密边界：JSON 值、`sk-`、`AIza`、Bearer、键值对、普通文本原样 |
| `:56-192` | 引号值、截断值、JSON 载体、多层载体、CRLF、转义引号、反斜杠尾段，均要求幂等 |
| `:194-210` | I26 第一组：11 条四个版本都不改写的源码，要求逐字保留 |
| `:212-268` | I26 第二组 “masks source shapes that d113986 masked (D2 accepted cost)”：16 条，加一段 code.read 切片 |
| `:272-423` | 补全的凭据形态：AWS、Django、PEM、URL userinfo、敏感 JSON 容器 |
| `:425-457` | 结构保持 |
| `:458-468` | 4 个线性用例，每个限 2 秒 |

多版本依赖：没有导入旧版本。但 `:212-268` 的期望输出是 d113986 的误伤，例如 `'if (token === null) return;'` 期望变成 `'if (token =[redacted] null) return;'`（`:214`）。`:371-374` 的 `git clone https://x-access-token:...` 期望连主机和路径一起遮掉，注释也写明“D2：d113986 把 token 键后的整个 URL 值遮住”。

处置：
- **改写** `:212-268` 和 `:371-374`：这 18 条是“修误伤”差异的直接候选。用户批准后，改为断言逐字保留或新的期望；不批准的，保持遮蔽。
- **保留**其余部分。

可复用：全部输入。采集到 74 条不在生成器里的字面输入，其中 69 条有应遮位置，10 条只被旧版本遮（v3 不遮）。

#### 3.1.2 `test/redaction-differential-safety.test.ts`

钉住的性质：
- `:928-944`：对 141 条凭据用例（`CREDENTIAL_CASES`，`:57-748`）的原文和 JSON 载体两种形态，只要任一基线遮住了某个秘密，新输出也必须遮住；同时调用 `assertNoLegacyRegression`。
- `:945-960`：四个基线都必须参与。
- `:962-980`：66 条源码用例（`SOURCE_CASES`，`:750-909`）只报告代价，不作断言。

多版本依赖：很强。`:16-21` 导入了四个 blob 副本和攻击夹具。

处置：**改写**。
- 凭据用例自带 `secrets` 字段，可以直接改成无条件断言“这些秘密不得出现在输出里”。12 行（6 条用例 × 2 种形态）四个版本都没有遮住：`dc59`–`dc62`、`dc69`、`dc85`，都是带行前缀的 PEM。它们应当作为“新引擎必须遮”的期望保留。当前 main 只比四版并集多遮 2 个样本、56 个字符，这 12 行是否被覆盖没有逐行核对。
- **删除** `:945-960`。
- 源码用例改成精度期望，前提是用户批准对应的差异；66 条中 55 条被旧版本遮过，各版本命中数为 v0 14、v1 14、v2 39、v3 40。

可复用：两张表都可以，建议从测试文件里移到夹具。

#### 3.1.3 `test/redaction-legacy-floor.test.ts`

钉住的性质：

| 行号 | 内容 |
|---|---|
| `:76-106` | 已知回退已被堵住：L-01、L-13 三条、L-14、L-15、V5-1 |
| `:107-119` | 历史版本没有多遮的地方，输出与 v3 逐字相同 |
| `:121-212` | 目录 151 条与新发现 24 条，各取原文和载体形态，交给攻击夹具；`:147` 验证 oracle 不空转 |
| `:214-259` | 证明义务：blob id、冻结副本逐字嵌入、黄金摘要 |
| `:260-300` | 标记词表封闭 |
| `:421-517` | 对齐器变异测试与 R-Q 修剪 |
| `:517-552` | 重放 oracle |
| `:552-594` | RED-P4a2 第 5 项 |
| `:594-656` | 失败即关 |

多版本依赖：全部。导入点在 `:22-51`。

处置：
- **保留并改写** `:76-106`：去掉 `assertNoLegacyRegression`，改为断言秘密不出现。
- **改写**：
  - `:107-119` 改为写死的期望输出；
  - `:260-300` 换成新的源文件清单；
  - `:552-594` 改为期望输出回归；
  - `:595` 的“报告只含计数”换成新报告类型。
- **删除** `:214-259`、`:421-552`，以及 `:609-656` 中针对对齐与不动点的用例。

可复用：
- 已知泄漏的 7 条输入；
- `:438-470` 的 R-Q 族生成循环（`:459`）。采集到 1,546 条，其中 7 条只被旧版本遮。

#### 3.1.4 `test/redaction-tracked-replay.test.ts`

钉住的性质：

| 行号 | 内容 |
|---|---|
| `:106-161` | 运行时分段重放与夹具逐字符重放等价 |
| `:161-302` | 自检失败即关 |
| `:302-499` | 结构位置：裸换行；JSON 载体字面量内的转义换行；只有真正的 JSON 文档才算载体（D3 阶段 4 子项、RED-P4a2 第 2 项） |
| `:499-578` | 对齐 oracle 一致 |
| `:578-633` | 缺口与分段来源 |
| `:633-654` | 检测器挂点 |

多版本依赖：全部。

处置：
- **保留并改写** `:302-499` 的结构口径。它表达的是 D3 决定，与版本无关，新渲染器同样需要；`:358` 的“与独立参照一致”可以对照新引擎的结构分析继续保留。
- 如果新引擎保留带来源的 JSON 字面量解码与编码，`:594-618` 的往返用例可以迁移过去。
- **删除**其余部分。

#### 3.1.5 `test/redaction-floor-fuzz.test.ts`

钉住的性质：
- `:80-131`：4 万例对抗模糊（种子 `20261019`，`:54-55`），全部交给精确 oracle。
- `:131-205`：链式字面标记的幂等，以及“两轮收敛”。
- `:205-243`：同一缺口混合两种换行，3,000 例。
- `:243-294`：3,300 个载体三明治。
- `:294-381`：G 生成 5 万例，检查秘密的 4 字符片段不得泄漏；`:268-287` 的 `missingDimensions` 检查四个基线遮住的位置必须落在 G 声明的凭据区间内。

多版本依赖：有。`:41-52` 导入了攻击夹具和夹具重放。

处置：**改写**。
- 对抗、混合换行、三明治三组改为用历史回归样本断言（第 5 节）。
- 链式标记保留“幂等、不触顶”；“两轮收敛”是底线的实现细节，删除。
- G 的泄漏判据保留。`missingDimensions` 改为**精度检查**：新引擎遮住的非结构位置必须落在 G 区间内。原来“基线只在区间内遮”的事实已在推导时核对，越界 0。

可复用：全部生成器和种子。

#### 3.1.6 `test/redaction-floor-properties.test.ts`

钉住的性质：
- `:92-139`：48,000 例网格，哨兵对四个基线零回退，同时检查幂等、换行守恒、载体合法 JSON、确定性。
- `:140-210`：10,800 例唯一字符精确 oracle，至少 30 万次检查。
- `:210-240`：结构性质。
- `:240-500`：indexOf 词法与 `T_ABS`/`T_SUB` 正则等价。
- `:502-600`：T1 只增（不变量 A：底线加检测器 ⊇ 底线）。
- `:600-634`：分段被遮位置。

多版本依赖：`:45-53` 和 `:73-89` 用 `frozenRedact` 做哨兵。

处置：
- **改写** `:92-210`。哨兵改用存下的 `m`。唯一字符 oracle 不再需要基线：存下的 `m` 加上“字符在输入里唯一”就能做黑盒判定。
- **保留** `:210-240`。
- **删除** `:240-500`（`hiddenSpans` 将被移除）和 `:600-634`。
- `:502-600`：“底线对检测器”这层关系在单版本里不存在，建议改成规则表单调性测试，即删去任意一条规则后遮蔽不增加。`:529` 的“秘密紧贴关键字”级联写法保留为单元用例。

#### 3.1.7 `test/redaction-render.test.ts`

钉住的性质：

| 行号 | 内容 | 是否依赖多版本 |
|---|---|---|
| `:92-136` | 原子标记 | 否 |
| `:136-180` | 被遮区间内的换行 | 否 |
| `:180-256` | D3 转义换行放回 | 否 |
| `:256-283` | 铺满时优先用现行规则（v3）的缺口 | 是 |
| `:283-339` | 历史替换文本只有纯净时才复用 | 是 |
| `:339-388` | 两个版本的缺口铺排 | 是 |
| `:388-417` | 结构、词表、确定性 | 否 |
| `:417-438` | 要求 9：`[evidence]` 标注与 `NN:` 前缀不劣化 | 否 |
| `:438-548` | RED-P4a2 第 1 项：裸换行与转义换行分开计数 | 部分：断言依赖缺口合成文本 |
| `:548-590` | RED-P4a2 第 2 项：只有真载体放回 | 否 |
| `:590-718` | RED-P4a2 第 3 项：转义引号单元 | 否 |

处置：
- **删除** `:256-388` 中与版本缺口有关的用例；
- **改写** `:438-548`，期望改为新引擎的渲染结果；
- **保留**其余部分。这些是渲染契约，与版本数无关。

可复用：`:693` 的转义引号网格，采集到 652 条。

#### 3.1.8 `test/redaction-detectors.test.ts`

钉住的性质：

| 行号 | 内容 |
|---|---|
| `:117-232` | T1 规则表是数据，正反例在 CI 校验，预过滤精确，与见证闸门互不导入（`:212`） |
| `:233-262` | 正例经门面后不泄漏，并通过攻击夹具；反例逐字保留 |
| `:263-338` | 标记沿用封闭词表；历史版本也遮住时沿用历史标记 |
| `:339-366` | 区间在原文上计算，取并集，不串接 |
| `:366-640` | 边界、载体、截断、URL userinfo、认证头与 Cookie |
| `:642-786` | FloorReport 计数 |
| `:715-799` | `ATTACK_INPUTS`，`:800` 断言至少 30 条 |
| `:804-1243` | 有界窗口与重解读诊断 |
| `:1243-1611` | 线性实现与朴素参照逐例等价 |
| `:1611-1763` | 线性 |

多版本依赖：`:45-60` 导入 `legacyFloor`、`hiddenSpans`、攻击夹具和夹具重放；`:263-338` 写死了“历史缺口优先”。例如 `'Proxy-Authorization: [redacted] [redacted-token]'` 中方案名 `Digest` 被遮，是 v2、v3 键值规则的副作用。

处置：
- **保留**规则表、正反例、边界、等价和线性测试（`detectors.ts` 是单版本可以沿用的规则资产）；
- **改写**：
  - `:233-262` 和 `:786-799` 中的攻击夹具换成历史样本断言；
  - `:263-338` 的期望改为新标记，其中“方案名被遮”属于差异候选；
  - `:642-786` 换成新报告类型。

可复用：
- 全部正反例和 `ATTACK_INPUTS`。行数统计约 50 余条，按行计，不精确；
- 采集到 129 条字面输入。

#### 3.1.9 `test/redaction-source-policy.test.ts`

钉住的性质：

| 行号 | 内容 |
|---|---|
| `:161-282` | T3 规则表是数据，每条规则都补上一个真实缺口，词表封闭 |
| `:282-307` | 来源分类复用证据文件分类表 |
| `:307-356` | 来源矩阵 |
| `:356-427` | RED-P4e2 |
| `:427-597` | 报告只含计数 |
| `:597-667` | `ATTACK_INPUTS`（至少 30 条，`:647`）加 `assertNoLegacyRegression`（`:661`） |
| `:668-807` | env 与 HTTP 头匹配器与声明的正则等价 |
| `:807-883` | 线性 |
| `:883-963` | 第一轮重放共享 |
| `:963-1006` | 不变量 A 与 S 的性质测试，`:964-970` 用目录、对抗与 `sourceShapedInputs` 作语料 |

多版本依赖：`:26-44` 导入 `legacyFloor` 共享、攻击夹具和夹具重放。

处置：
- **保留** A（任一来源下的遮蔽 ⊇ 未知来源下的遮蔽），这是单版本的核心契约；
- **改写** S 部分，换成历史样本；历史样本与来源无关，任一来源都要满足；
- **删除** `:883-963`；
- **保留**规则表、分类、矩阵、匹配器等价和线性测试，矩阵的期望字符串按新渲染重算。

可复用：`ATTACK_INPUTS`，以及 `:538` 的 `sourceShapedInputs`，建议移到夹具。采集到 1,231 条，其中 157 条只被旧版本遮。

#### 3.1.10 `test/redaction-source-policy-performance.test.ts`

钉住的性质：
- `:193` 起：台账入口相对 v3 不超过 8 倍；
- 相对门面的额外开销不超过 `EXTRA_GATE = 5` 个 HEAD；
- 4 倍输入时耗时不超过 7 倍（`GROWTH_GATE`）。

多版本依赖：分母是 v3 原版，导入点在 `:24`。

处置：**改写**。“相对门面”和“线性”两项与版本无关，保留；“相对 v3”改成校准器口径，见 3.1.12 节。

#### 3.1.11 `test/redaction-source-policy-replay-share.test.ts`

钉住的性质：在模块边界给 `frozenRedact` 和 `replayTracked` 计数（`:19-37`），断言合并路径不重做第一轮。

处置：**删除**。它测的完全是多版本重放的复用。

#### 3.1.12 `test/redaction-floor-performance.test.ts`

钉住的性质：
- `:306-318`：`src/agent` 语料不超过 v3 的 2.5 倍；
- `ADVERSARIAL`（`:161`，19 种形态）：不超过 v3 的 8 倍，且线性；
- `CLOSED_URL_GROUPS`（`:138`，4 种）：检测器增量有界；
- `FLOOR_DOMINATED`（`:158`）和 `DEFERRED_TO_4F`（`:274`）：只断言线性。

多版本依赖：分母是 v3（`:35`），另外 `:37-41` 用 `applyAlignmentFloor` 报告对齐回退的倍数。

处置：**改写**。
- 线性断言（4 倍输入时耗时不超过 7 倍）与版本无关，全部保留。
- “相对 v3”的分母改为中性校准器。实测口径：`src/agent` 共 157 个文件、2,468,119 个字符，每轮交错取最小值，跑 3 轮。

  | 实现 | 耗时（ms） |
  |---|---|
  | 校准器（`/[A-Za-z_][A-Za-z0-9_]*/g` 全文 `matchAll` 计数） | 9.9–10.2 |
  | v3 | 94.2–95.3 |
  | v0 | 7.1–7.3 |
  | 当前门面 | 229.1–232.5 |

  换算结果：门面 / v3 = 2.41–2.47，v3 / 校准器 = 9.23–9.6，门面 / 校准器 = 22.6–23.1。
- 建议推导时同时测一次“v3 / 校准器”，把 D13 的“≤ 2.5 × v3”换算成“≤ 约 23 × 校准器”，记进 manifest。由于在机器有其他负载时测得，这个数只作参考。
- 当前门面已经贴近 2.5 倍门禁。推测主要开销来自每轮对四个版本的重放与自检（与 `redaction-floor-performance.test.ts` 文件头对阶段 4a 的说明一致），本次没有做剖析，属于推测。
- 对抗形态的分母同样改成校准器，或者只保留线性。这需要另行决定，U6 不替用户定。
- 删除 `applyAlignmentFloor` 的报告。

### 3.2 夹具

| 文件 | 钉住或提供什么 | 多版本依赖 | 单版本处置 | 复用 |
|---|---|---|---|---|
| `redaction-baselines/redaction-at-*.ts`（4 个） | git blob 原样副本 | 本身就是旧代码 | **删除**，推导完成后 | 无；需要时从 git 历史取 |
| `redaction-catalog/catalog.json` | 151 条目录 + 24 条新发现，`expect` 为 mask 87 条、keep 64 条；`description` 写明 `expect` 只是原始分类 | 无 | **保留并升级**：`expect` 改为单版本的主期望；建议给 mask 条目补“必须遮住的秘密片段”，因为 `L02f password: Data` 这类没有哨兵 | 全部 |
| `redaction-catalog/fuzzCorpus.ts` | `seededRandom`（`:11`）、网格（`:30`、`:46`、`:62`、`:93`、`:121`）、唯一字符（`:174`）、对抗（`:321`，含 `SOURCE_SNIPPETS` `:207`、`MARKER_LITERALS` `:231`、`perturbEncoding` `:299`）、`HEAD_ONLY_SHAPES`/`LEGACY_ONLY_SHAPES`（`:360`、`:396`）、三明治（`:436`）、混合换行（`:499`）、链式标记（`:516`） | 无，只有命名带版本含义 | **保留并冻结**：从推导提交起，已有函数不再修改，只允许追加 | 全部 |
| `redaction-catalog/credentialGrammar.ts` | G：`SECRET_KINDS`（`:74`）、`WRITINGS`（`:184`）、`LINE_PREFIXES`（`:282`）、`TRUNCATION_MARKERS`（`:298`）、`CARRIERS`（`:344`）、`credentialGrammarCases`（`:418`）、`leakedFragments`（`:472`） | 无，判据只来自元数据 | **保留并冻结**，规则同上 | 全部 |
| `redaction-catalog/legacyRegressionOracle.ts` | 攻击夹具 `assertNoLegacyRegression`（`:318`）：重放、唯一字符、哨兵、结构四层 oracle；豁免口径在 `exemptPositions`（`:137`）和 `quoteTokens`（`:77`） | 强 | **删除**，由数据驱动的历史 oracle 替代（5.4 节）。豁免口径在推导时已经固化进 `m` | 结构检查（幂等、裸换行序列守恒、新标记在词表内）可以移到新辅助模块 |
| `redaction-catalog/trackedReplay.ts` | 四个版本逐字符来源重放（`:840`、`:860`），导入冻结副本和 v3 blob（`:13-18`） | 本身就是旧代码的转写 | **删除**，推导完成后 | 无 |

### 3.3 证据台账测试

| 文件 | 与脱敏有关的断言 | 多版本或误伤依赖 | 处置 |
|---|---|---|---|
| `EvidenceLedgerStore.test.ts` | `:157-165` 注入 redactor 生效（`echo api_key: verysecretvalue`）；`:507-542` 生产台账遮住 JSON，freshness 为 fresh，secret-bearing 精确输出 `'{\n  "stdout": "[redacted]",\n  "normal": [redacted]\n}'` | 无误伤依赖；`:541` 写死了 T3 的渲染字符串 | **保留**；渲染变化时更新 `:541` |
| `evidence-ledger-readback.test.ts` | `:183-194` 的 `CLIENT_SOURCE` 含 `apiKey: this.apiKey,`，`:204` 和 `:228` 要求落盘被改写，`:702` 要求第 3 行被遮；`:273-299` 的 `FALSE_FRESH_SAMPLES` 4 条（PEM 注释、URL 模板、`typeof`、未闭合容器），`:315` 和 `:477` 要求“样本确实被脱敏改写过” | **依赖误伤**：`apiKey: this.apiKey` 被四个版本都遮（M04c）；PEM 注释（M01a）和 URL 模板（M03a）只被 v3 遮；`typeof`（M04a）被 v2、v3 遮 | **改写**：`:384`、`:655`、`:1099` 已经有确定性 redactor 的先例，建议这些用例同样注入确定性 redactor，或改用真凭据行，这样回读、假 fresh 和标注的性质就不再依赖误伤。`:938-940`（T3 env）和 `:1095-1137`（I26 消费者层）**保留** |
| `agent-runtime-internal-cleanup.test.ts` | `:332-334` 的 `PEM_BEFORE`；`:467` 要求 `not.toContain('def strip')`（PEM 注释吞掉代码，属于 v3 的误伤 M-01）；`:505-540` 跨实例按脱敏哈希比对 | **依赖误伤** | **改写**：换成真凭据样本，或注入 redactor |
| `production-evidence-ledger-authority.test.ts` | `:680-712` 来源矩阵的精确输出；`:714-742` 固定 `storeConfigHash` 中的 `redaction: 'redact-developer-text-v1'`；`:768-800` T3 诊断 | 无误伤依赖 | **保留**。标签是否随归一轮换，属于 D6 的范围，需要另行决定，见第 6 节 |
| `production-evidence-witness-profile.test.ts` | 见证 profile 逐字节，闸门规则是数据（`:632-743`）；`:217-238` 默认 profile 遮住 `"SYNTHETIC-api-key-literal-0001"` | 无 | **保留** |
| `evidence-ledger-store-content-transformation.test.ts` | 用真实的 `sk-proj-` 字面量和普通超长文本检查“脱敏 / 截断”的归类 | 无 | **保留** |
| `evidence-ledger-hardening.test.ts` | 权限、`.gitignore`、摘要不落盘；`:222` 用确定性的 `maskSynthetic` | 无 | **保留** |
| `EvidenceLedgerBoundary.test.ts` | `:34-37` 要求 `utils/redaction/` 下存在 `frozenBaselines.ts`、`hiddenSpans.ts`、`legacyFloor.ts` | 写死了多版本文件名 | **改写**为新模块清单 |
| `evidence-file-class.test.ts` | `:110` 把 `Redaction.ts` 归为 source 类 | 无 | **保留** |

### 3.4 processEvents 消费者测试

| 文件 | 断言 | 处置 |
|---|---|---|
| `test/helpers/developerRedaction.ts` | 4 条合成用例，带精确的 `expected`（`:10-41`） | **保留**；渲染变化时更新 `expected` |
| `llm-input-layering.test.ts:1542` 起 | tool_end 与 llm.output 的 processEvent 已脱敏，业务回执不变 | **保留** |
| `hook-system.test.ts:282-315, 462` 起；`hook-system-run-diagnostics.test.ts:85` | 钩子失败文本已脱敏 | **保留** |
| `runtime-efficiency.test.ts:1768-1802` | `createAgentProcessEvent` 的元数据按键名脱敏，token 计数放行 | **保留**。这里测的是 `processEvents.ts:534-570` 的 `sanitizeDeveloperData` / `isSecretLikeKey`（`:563`），它是独立于 `Redaction.ts` 的第二个规则来源 |
| `AgentRuntime.test.ts:574, 644-647` | stderr 的 nudge 已脱敏，模型请求保留原文 | **保留** |
| `runtime-degrade-diagnostics.test.ts:292` 起 | 开发者数据序列化失败时的退化文本 | **保留** |

`runtime-efficiency` 测的键名规则是否并入统一引擎，不属于 U6 的范围，列入第 6 节。

---

## 4. 可直接复用为统一引擎测试的资产清单

| 资产 | 来源 | 规模 | 单版本用法 |
|---|---|---|---|
| 目录与新发现 | `catalog.json` | 175 条 × 原文与载体 2 种 = 350 | mask 条目必须遮；keep 条目在用户批准后断言逐字保留；全部条目进入历史样本 |
| 差分凭据用例 | `redaction-differential-safety.test.ts:57-748` | 141 × 2 = 282 | 自带 `secrets`，可以无条件断言 |
| 差分源码用例 | 同文件 `:750-909` | 66 × 2 = 132 | 精度期望，以批准差异为前提 |
| I26 用例 | `Redaction.test.ts:194-268` | 11 条逐字保留，16 条加 1 段切片在 D2 下被遮 | 逐字保留组照用；D2 组按批准结果翻转 |
| 已知泄漏 | `redaction-legacy-floor.test.ts:77-99` | 7 条 | 必须遮 |
| 网格 | `fuzzCorpus.grammarGridFor` | 12 键 × 10 分隔符 × 25 值形态 × 16 上下文 = 48,000 | 历史样本、幂等、换行守恒、载体 JSON 合法 |
| 唯一字符网格 | `fuzzCorpus.uniqueCharGrid` | 10,800 | 历史样本加黑盒唯一字符判定 |
| 对抗模糊 | `fuzzCorpus.adversarialInputs`，各测试所用种子去重后 | 45,230 | 历史样本加批准的片段表 |
| 三明治、混合换行、链式标记 | `fuzzCorpus` | 3,300 / 3,000 / 216 | 历史样本、结构性质、幂等 |
| 语法生成器 G | `credentialGrammar.ts` | 50,000 + 3,000 + 1,500 = 54,500 | 泄漏判据（只用元数据）、精度判据（新引擎只在 G 区间内遮）、历史样本 |
| T1 / T3 规则正反例 | `detectors.ts:2577`、`sourcePolicy.ts:210` | 共 131 条 | 规则表数据，构建期校验 |
| 攻击输入 | `redaction-detectors.test.ts:715`、`redaction-source-policy.test.ts:597` | 每组至少 30 条 | 历史样本加结构检查 |
| 测试内生成器 | `redaction-legacy-floor.test.ts:459`（R-Q 族）、`redaction-render.test.ts:693`（转义引号网格）、`redaction-source-policy.test.ts:538`（`sourceShapedInputs`） | 采集到 1,546 / 652 / 1,231 条 | 建议移入夹具，或把采集结果作为字面分片存下 |
| 结构口径 | `redaction-tracked-replay.test.ts:302-499` | — | 新引擎的结构分析测试 |

---

## 5. 历史回归样本设计

### 5.1 目标与边界

- **目标**：代码库里只有一个脱敏版本。“新版本不比任何旧版本少遮”这一安全底线，以数据的形式保留下来：每个样本存输入（或可重算输入的生成器坐标）和每个旧版本应遮的位置。
- **不存的内容**：旧版本代码，包括 blob 副本、冻结副本和转写重放。推导工具只在一次性的临时目录里运行。由于推导提交本身保存在 git 历史中，以后任何时候 `git archive <推导提交>` 都能完整复现推导，数据可以随时重新生成和核对。
- **版本集合**：

  | 位 | 版本 | 说明 |
  |---|---|---|
  | 1 | v0 = `246055e` | blob `f0a6f21a…` |
  | 2 | v1 = `1b394ce` | blob `feaa1229…` |
  | 4 | v2 = `d113986` | blob `c3e65b20…` |
  | 8 | v3 = `b60a61e` | blob `2a8dad0b…` |
  | 16（建议，待定） | v4 = 推导提交上的当前门面 `redactDeveloperText` | 底线加 T1，与来源无关 |

  理由：v4 能把 T1 已经提供的覆盖也钉成底线。抽样实测，v4 在四版并集之外多遮的样本有：G 7,757/10,900（71%）、对抗 2,163/9,046（24%）、采集样本 128/3,632。不收录 v4 时，这部分覆盖只能靠 T1 规则表的正反例和 G 的泄漏判据来保护。
- **位置口径**：
  - 位置用 JS 字符串的 UTF-16 码元下标，与现有测试一致；
  - `m`（应遮位置）= 版本 v 精确遮住的位置减去 `exempt_v`；
  - `exempt_v` 包括：裸 `\r`、`\n`；JSON 载体字面量内解码后是换行的转义序列（D3 阶段 4 子项，只有真正的 JSON 文档才算载体，RED-P4a2 第 2 项）；输入中原有的标记文字；按版本 v 判定处在值边界上的定界引号记号（RED-P4a2 第 3 项）。

  这个口径与当前 `legacyRegressionOracle.exemptPositions` 完全一致，推导时固化进数据，新测试不需要再实现它。

### 5.2 数据格式

建议目录为 `test/fixtures/redaction-history/`。

**`manifest.json`**：

```json
{
  "schema": "alembic.redaction-history/v1",
  "derivedAtCommit": "<推导提交，归一改动之前的 main>",
  "positionUnit": "utf16",
  "versions": [
    { "bit": 1, "id": "v0", "commit": "246055e", "blob": "f0a6f21a523807ec4cd129d94b40899c63520124" },
    { "bit": 2, "id": "v1", "commit": "1b394ce", "blob": "feaa1229ca6eb2d6ce3019f13e74a287777a5551" },
    { "bit": 4, "id": "v2", "commit": "d113986", "blob": "c3e65b20e96c4f86d8ab22ad1bb35cefa1a88f20" },
    { "bit": 8, "id": "v3", "commit": "b60a61e", "blob": "2a8dad0b5fbc6a585e9949d0c71536f96ff36bdb" },
    { "bit": 16, "id": "v4", "commit": "<推导提交>", "entry": "redactDeveloperText（底线+T1，未知来源）", "optional": true }
  ],
  "exemption": "bare CR/LF; JSON-carrier escaped newlines (D3 stage 4, RED-P4a2#2); pre-existing marker text; per-version value-boundary quote tokens (RED-P4a2#3)",
  "shards": [
    { "file": "literal.jsonl", "kind": "literal", "count": 4527, "sha256": "…" },
    { "file": "gen-adversarial-20261019.jsonl", "kind": "generated",
      "generator": "fuzzCorpus.adversarialInputs", "args": [40000, 20261019],
      "count": 40000, "inputsDigest": "sha256(输入以 \\u0000 连接)", "sha256": "…" }
  ],
  "calibration": { "corpus": "src/agent/**/*.ts@<推导提交>", "v3OverCalibrator": 9.4, "calibrator": "matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)" },
  "derivationRecord": "<workspace>/wakeflow-ledger/AlembicAgent/…/U6-test-assets.md 第 5.3 节"
}
```

**字面分片 `literal*.jsonl`**：每行一个样本，输入原样存放。

```json
{"id":"catalog/M05a/raw","class":"keep","input":"interface Auth {\n  token: Token;\n  apiKey: ApiKey;\n  password: Password;\n}","m":[[26,31,12],[43,49,12],[63,71,15],[71,72,3]]}
```

- 上例按本次探针结果给出：`Token`、`ApiKey` 被 v2、v3 遮（位掩码 12），`Password` 被四个版本都遮（15），其后的 `;` 只被 v0、v1 遮（3）。
- `class` 取 `mask`、`keep` 或 `mixed`。
- `m` 是 `[start, end, bits]` 三元组。同一区间内各位置的版本位掩码相同，相邻区间按位掩码切开。
- `id` 必须稳定。目录用 `catalog/<id>/<raw|carrier>`；差分用例用用例名；采集来的输入用 `<测试文件>/<输入 sha256 前 16 位>`。

**生成器分片 `gen-*.jsonl`**：不存输入，由冻结的生成器按 `args` 重算。

```json
[17,[[9,23,7],[24,25,3]]]
```

上例的数值只是示意。每行是 `[index, m]`，只写 `m` 非空的样本。测试先重算全部输入，比对 `inputsDigest`；比对失败就整片报错，提示“生成器被改动”。

**`approved-differences.json`**：封闭的批准表，只列条目，不接受正则。

```json
{
  "entries": [
    {
      "id": "AD-M05-annotation-01",
      "status": "approved",
      "decision": "用户 2026-xx-xx 确认（原话引用）",
      "class": "M-05 类型注解",
      "match": { "kind": "literal", "text": "let token: Token | undefined = undefined;", "encodings": ["raw", "json1", "json2"] },
      "release": [[11, 16]],
      "versions": [4, 8]
    },
    {
      "id": "AD-catalog-M04c",
      "status": "approved",
      "match": { "kind": "sample", "ids": ["catalog/M04c/raw", "catalog/M04c/carrier"] },
      "release": "all-of-m",
      "assertVerbatim": true
    }
  ]
}
```

- `literal` 的 `release` 是片段在**解码后**的相对位置。测试辅助模块按三种编码（原文、JSON 字符串转义一层、两层）在输入中定位片段，并映射位置。映射用纯函数实现，可以复用 `credentialGrammar.ts` 中 `encodeEach` 的位置映射思路。
- 只放行片段**固有**的被遮位置，也就是片段单独出现时旧版本遮住的位置。片段因前文悬空键而整段被级联遮蔽时，其余位置仍然必须遮住。实测见 5.5 节。
- 批准条目必须被至少一个样本用到，否则测试失败，防止批准表里堆积空转条目。

### 5.3 推导流程（一次性，在归一改动之前）

1. 准备临时目录：
   - `git archive <推导提交>` 解包到 `<workspace>/AlembicAgent/tmp/<名字>/AlembicAgent`；
   - 软链 `node_modules` 和 `AlembicCore`；
   - 用 `git show <rev>:src/agent/utils/Redaction.ts` 取出 4 个 blob，核对 `git rev-parse` 得到的 blob id。
2. 确定样本清单：
   - 字面：目录（原文 + 载体）、差分两张表、T1/T3 正反例、两组 `ATTACK_INPUTS`、`Redaction.test.ts` 的字面量、测试内生成器的输出；
   - 生成器：网格 48,000；唯一字符 10,800；对抗，按各测试实际使用的 `(count, seed)` 去重后 45,230；三明治 3,300；混合换行 `(3000, 20261019)`；链式 216；G 共 54,500，`(50000, 20261019)`、`(3000, 4242)`、`(1500, 5)`。

   字面量有两种取法：把测试内的表移到夹具后直接导入，或者像本次探针那样在门面处采集。采集的缺点是会混入幂等复检回喂的输出，需要按“含 `[redacted` 标记”过滤。
3. 对每个样本：
   - 计算 `frozenRedact(v, x)` 和 `blob_v(x)`，二者必须逐字节相等；
   - 用夹具 `trackedReplay.exactHidden(v, x)` 求精确被遮位置，它会自检重放文本与原版输出一致；
   - 用 `exemptPositions(x, hidden_v)` 求豁免；
   - 按位合成 `m`；
   - 选用 v4 时，用 `applyRedactionFloorWithProvenance(x).origin` 求被遮位置，套同一豁免，置第 16 位。
4. 推导期自检，任一项失败都必须停下：
   - (a) 冻结副本与 blob 在全部样本上一致；本次探针为 169,573/169,573；
   - (b) 运行时分段重放与夹具逐字符重放给出相同位置，复用攻击夹具已有的检查；
   - (c) 当前门面在全部样本上对 v0–v3 的 S 违例为 0；本次按大集合五分之一抽样，结果为 0；
   - (d) G 的 `m` 全部落在 `regions` 内；本次越界 0；
   - (e) 跑两遍，分片 sha256 相同。
5. 生成批准表草稿：用推导提交上的数据跑一遍新引擎（在归一开发分支的临时副本里），列出全部“旧版本遮、新引擎露”的位置，按类别聚合（目录 ID、片段、分隔符、方案名等），交用户逐条确认。确认结果写进 `approved-differences.json`，`decision` 字段引用用户原话。
6. 合入：分片、manifest 和批准表与新引擎一起提交。旧代码在同一组改动中删除。推导命令、推导提交、各分片计数和摘要写进台账，作为“历史备注”。推导脚本本身不入库，存进台账目录，或记录完整命令，由总控决定。

### 5.4 新引擎应如何断言

建议新增纯数据驱动的辅助模块 `test/helpers/redactionHistory.ts`，不含任何旧版本代码：

```ts
for (const sample of loadHistoryShards()) {            // 生成器分片先核对 inputsDigest
  const { text, origin } = redactWithProvenance(sample.input); // 新引擎的测试期出口：输出字符 → 输入位置，-1 为合成
  const visible = visibleBitmap(origin, sample.input.length);
  const released = approvals.releasedPositions(sample);  // 批准差异：片段相对位置或样本区间
  for (const [s, e, bits] of sample.m) for (let p = s; p < e; p++) {
    if (visible[p] && !released[p]) violations.push({ id: sample.id, p, bits });
  }
  blackBoxCheck(sample, text, released);                 // 不信任 provenance 的交叉校验
  structural(sample.input, text);                        // 幂等、裸换行序列守恒、新标记都在封闭词表内
}
approvals.assertEveryEntryUsed();
expect(violations).toEqual([]);
```

断言共四层：

1. **底线（主判据）**：`m` 减去批准放行的位置，必须是新引擎被遮位置的子集。违例报告带样本 id、位置和版本位，直接用于生成或复核批准表。
2. **黑盒交叉校验**：不依赖新引擎自报的 provenance。
   - 对 `m` 中每段连续区间，取其中长度不小于 4、且不在输入其他位置出现的子串，这些子串不得出现在输出里。判据与 `credentialGrammar.leakedFragments` 相同。
   - 唯一字符网格中，`m` 覆盖的字符在输入中只出现一次，因此一定不得出现在输出里。
3. **精度**：
   - keep 类样本中，被批准（`assertVerbatim`）的样本要求输出与输入逐字相同；
   - G 样本要求新引擎遮住的非结构位置都在 `regions` 内，它替代原来的 “G 缺维度” 检查；
   - 目录 mask 条目中四个版本都没遮的 14 条（`L12f,L07g,L09a,L09b,L11a,V2-1,V2-2,V2-3,V4-3,V4-5,V6-1,V6-2,V6-3,V6-4`）和差分中带行前缀的 PEM 12 行，按 `expect`/`secrets` 断言必须遮。它们是新引擎的增量要求，不来自历史数据。
4. **来源**：在 `terminal`、`secret-bearing` 等各来源下也跑第 1 层。历史样本与来源无关，再加上 A（任一来源 ⊇ 未知来源），两者一起约束带来源的台账入口。

### 5.5 数据规模（实测，推导提交为 `1d03823`）

| 样本集 | 样本数 | 有 `m` 的样本 | 只被旧版本遮（不含 v3 位）的样本 | 应遮字符 | 输入字符 | 输入 + `m`（字节） | gzip | 只存 `m`（字节） | gzip |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 目录（原文 + 载体） | 350 | 321 | 143 | 8,874 | 24,814 | 53,168 | 12,604 | — | — |
| 差分凭据 | 282 | 270 | 42 | 12,008 | 28,267 | 51,173 | 9,388 | — | — |
| 差分源码 | 132 | 110 | 46 | 1,166 | 8,580 | 18,977 | 4,827 | — | — |
| T1/T3 正反例 | 131 | 21 | 0 | 625 | 6,777 | 17,222 | 5,221 | — | — |
| 采集的测试字面量 | 3,632 | 2,799 | 182 | 46,645 | 274,702 | 676,653 | 111,735 | — | — |
| 链式标记 | 216 | 216 | 216 | 1,512 | 32,938 | 50,611 | 4,813 | 3,777 | 608 |
| 混合换行 | 3,000 | 3,000 | 0 | 159,264 | 293,471 | 637,049 | 106,369 | 142,833 | 25,758 |
| 三明治 | 3,300 | 3,300 | 2,898 | 138,716 | 357,172 | 739,710 | 93,821 | 112,516 | 20,510 |
| 网格 | 48,000 | 45,585 | 31,437 | 1,181,269 | 2,814,140 | 6,659,291 | 1,097,287 | 1,160,020 | 188,861 |
| 唯一字符 | 10,800 | 10,265 | 8,052 | 236,236 | 546,000 | 1,564,610 | 450,832 | 274,704 | 49,884 |
| 对抗 | 45,230 | 44,255 | 37,722 | 4,543,183 | 13,659,993 | 20,388,426 | 5,077,717 | 3,365,007 | 1,054,215 |
| G | 54,500 | 20,126 | 0 | 1,018,120 | 5,372,392 | 9,593,094 | 2,971,440 | 434,567 | 110,551 |
| **合计** | **169,573** | — | — | **7,347,618** | **23,419,246** | — | — | — | — |

“输入 + `m`”一列按 `{id, sha, input, m}` 统计。“只存 `m`”一列按 `[index, m]`、只写非空样本统计。

推荐的组合是“字面分片存输入，生成器分片只存 `m`”：

| 部分 | 大小 | gzip |
|---|---|---|
| 字面分片（4,527 个样本，按紧凑 id 重算） | 0.70 MB | 0.09 MB |
| 生成器分片 | 5.49 MB | 1.45 MB |
| 合计 | 约 6.2 MB 文本 | 约 1.5 MB |

生成器分片也存输入时，体积升到约 39.6 MB 文本、gzip 约 9.8 MB，不推荐。还可以继续缩减：对抗集只保留主种子的 40,000 个样本；或者只存 gzip 后的分片，但那样会失去可读的差异对比。

版本位的分布（应遮字符数）：
- 网格：3 → 125,172；4 → 12,204；7 → 336,647；8 → 320,924；12 → 72,951；15 → 313,371；
- 对抗：3 → 409,898；4 → 105,687；7 → 813,001；8 → 1,983,738；11 → 25,728；12 → 334,134；15 → 870,997；
- G：只有 8、12、15 三种，没有只被旧版本遮的位置，与“G 只覆盖 T1 写法”相符。

v4 位：抽样可知 v4 多遮的位置集中在 G（每 5 个抽 1 个，多遮 359,579 个字符）和对抗（多遮 20,117 个字符）。加入后体积估计增加 10%–20%。**这个数没有实测，不确定。**

推导耗时（单 worker，机器同时有其他负载）：
- 四个版本：合计约 38 秒，其中对抗 21.2 秒、G 8.6 秒、网格 4.3 秒；
- v4 来源追踪：抽样 0.1–0.55 ms/样本，全量估计不超过 1 分钟。

### 5.6 批准差异的候选规模（交用户逐条确认的依据）

| 来源 | 候选 | 涉及版本 | 说明 |
|---|---|---|---|
| 目录 keep 条目 | 63/64（只有 M01f 没被遮），载体形态另 63 | v0 25、v1 26、v2 45、v3 44 | M-01 PEM 注释吞代码（v3）、M-03 URL 模板占位（v3）、M-04 接收者链（全部版本）、M-05 类型注解、M-06 运算符开头、M-07 紧贴比较、M-08 复合键、M-09、M-11、M-12、V1/V3/V4/V5 各类 |
| 差分源码用例 | 55/66 | v0 14、v1 14、v2 39、v3 40 | 联合/交叉类型别名、初始化表达式、模板与 shell 引用、比较、签名、case、三元、PEM 注释 |
| `Redaction.test.ts` D2 组 | 16 条 + 1 段切片 + `x-access-token` URL 1 条 | v2 为主 | 现有期望输出写死了误伤 |
| 对抗模糊里的 8 段源码片段 | 6 段有固有被遮位置，每段 2–11 个字符，3 种编码下位置数基本一致；`const fn = (token) => token;` 和 `secret_key = os.environ[...]` 没有固有被遮位置 | — | 用片段批准后，13,169 个样本需要用到批准条目；1,779 个样本的片段内仍有级联遮蔽，属于必须遮 |
| 网格中值区间以外的应遮位置 | 以 bare 上下文为例：3,000 中 1,375 个样本 | 位 7 或 12 | 典型情形：`password==SYNTH` 中第二个 `=`（L-06 的分隔符字符）、未闭合引号值一直遮到行尾（`\| rotated \|`、`; rotated 2026-10`）、logfmt 引号错位（含 v3）。“after truncated PEM” 上下文中多出来的遮蔽是私钥正文，属于正确的遮蔽 |
| T1 期望 | 例如 `Proxy-Authorization: [redacted] [redacted-token]` 中的方案名 | v2、v3 | 方案名不是秘密 |

精确清单要等新引擎跑完历史样本后生成（5.3 节第 5 步）。上表只说明差异会成类出现，而且数量不小。

---

## 6. 需要总控或用户确认的事项

1. 是否收录 v4，即推导提交上的当前门面，作为第五个版本位（5.1 节）。不收录时，T1 的覆盖只靠规则表和 G 的泄漏判据保护。
2. 生成器分片的取舍：只存 `m` 并冻结生成器（推荐，约 1.5 MB gzip），还是也存输入（约 9.8 MB gzip）。
3. 批准差异的粒度：用“字面片段 + 相对位置”或“样本 id”的封闭表，不接受正则（推荐）。另外，keep 类被批准后，是否同时断言逐字保留（推荐）。
4. 性能门禁的分母：改成中性校准器，D13 换算为“门面 ≤ 约 23 × 校准器”，并在推导时实测；或者只保留线性与相对门面的门禁。
5. `production-evidence-ledger-authority.test.ts:714-742` 固定的 `storeConfigHash` 脱敏标签 `'redact-developer-text-v1'`：归一后规则整体变化，是否轮换（与 D6 相关）。U6 只指出这个依赖，不作建议。
6. `processEvents.ts:563` 的 `isSecretLikeKey` 是第二个规则来源，测试在 `runtime-efficiency.test.ts:1768`。它是否属于“只保留一个版本”的范围，需要另行判断。
7. 以误伤为前提的台账测试（3.3 节）怎么改：注入确定性 redactor（推荐，仓库里已有先例），还是改用真凭据样本。

---

## 7. 实测记录与不确定项

- 临时目录 `<workspace>/AlembicAgent/tmp/u6-test-assets/` 已删除（`ls tmp | grep -c u6` 为 0）。U6 没有改动主仓任何受跟踪文件。探针曾在临时副本的门面里加写日志的代码，只存在于临时副本中。
- 本文行号都按 HEAD `1d03823` 核对。收尾时 `git status --short` 显示，其他并行会话已经改动了工作树中的若干文件，其中与本文相关的有 `src/agent/runtime/HookSystem.ts`、`src/agent/runtime/AgentRuntime.ts` 和 `test/llm-input-layering.test.ts`，这些文件的行号可能已经偏移。脱敏测试和夹具不在改动之列。
- 采集只覆盖 6 个脱敏测试文件，证据和 processEvents 测试的输入没有采集。
- 两组 `ATTACK_INPUTS` 的条数按行粗算（约 40 条、约 50 条），以测试自身的“至少 30 条”断言为准。
- 差分凭据中带行前缀的 PEM 12 行，当前 main 是否已经遮住，没有逐行核对。
- v4 位带来的体积增量和全量耗时是估计值。
- 校准器倍数是在机器有其他负载时测的单轮结果，只作参考。
