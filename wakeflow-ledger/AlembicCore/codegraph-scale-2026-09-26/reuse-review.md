# Captured CodeGraph 源码事实复用：只读设计复核

日期：2026-09-26。基线：Core `main@a83c269`。范围限 Core，未修改产品、正式测试或外层仓库，未 build/commit。Root 负责实现与基准；本报告是实现前审查输入，后续 diff 另行复核。

全文定向读取：`src/service/code-analysis/CapturedCodeGraphCalls.ts`、`src/service/project-context/analysis/FileAnalysisSession.ts`、`src/service/project-context/analysis/codeGraphSymbols.ts`；补读 AST producer、file-symbols 提取/归一化、公开 envelope/ref 投影与相关已有测试。除一个 ledger 临时公共入口 probe 外未运行测试或基准。

## 当前重复工作及可保持行为的优化位置

| 当前路径 | 实际重复 | 最小可行收敛 | 必须保留 |
| --- | --- | --- | --- |
| `CapturedCodeGraphCalls.ts:354–406` 的 buildTargets | SDK 项目已准备后，遍历每个目标文件，再做一次 AST 声明提取与完整 symbol normalization，即使本次调用没有命中该文件 | 先建立只读 SDK 文件/node 索引，第一次实际需要某个目标时才校验该目标**整文件**；保存成功或稳定不可用结果 | file.ambiguous、contentHash、完整 coverage、supplement、default 声明证据；不能只截取一个 node 当完整文件 |
| `FileAnalysisSession.ts:162–185` 与 buildTargets | 同一 source version 的声明可能先随公开 symbols/flow 提取，再被目标验证重复提取 | 会话内保存紧凑 AST 证据，以既有 sourceVersions 身份复用；目标验证调用内部 declarations 入口 | 声明来自同一 reader/源码版本，不缓存 Tree-sitter tree，不暴露完整 AST 对象 |
| `CapturedCodeGraphCalls.ts:101,111–123` | 每次 query 查找文件；每个 call site 都过滤全部 project bindings | 一次建立 filePath→record，以及 `(filePath,line,column,kind)`→候选数组；查询后再保留原 referenceName/resolvedBy 筛选 | 真实列、call/new 分类、候选顺序/多重性、唯一 targetNodeId 判定；不能 first/last-wins |
| `normalizeCodeGraphSymbols.ts:53–68,106–107,247–292` | 对每个 SDK node 扫 legacy symbols 和容器；后续补充验证也扫描 nodes | 可建立候选桶/容器桶，但桶内仍执行现有等价性、位置和 kind 判定 | placeholder 路径、method/property 兼容、get/set 等价候选、已用对象身份、未映射声明拒绝、真实同行碰撞 |

这是 **AST/候选查找成本** 的优化，不会把冻结输入或 SDK 全项目 index 变成常数成本。当前 prepare 仍会读取并审计全部当前 repo catalog，再运行 SDK 项目解析；不能以 lazy target 为由删掉全量 source version 审计，或只把“本次查到的文件”作为完整项目输入。2000 文件、32 MiB 等现有 admission 不属于本建议的调整范围。

## 已复现 P2：公开 refs 可以改写缓存的目标范围

当前 `CapturedCodeGraphCalls.ts:145–155` 将缓存里的 `target.symbol` 直接交给 `normalizeFileSymbols`。

- `src/service/project-context/fileSymbols/normalize.ts:33,46,60` 复用传入 symbol.range。
- `shared/fileSymbols-fileFlow/contracts.ts:49` 将该 range 直接放入 ref.scope。
- `interface/response.ts` 中 data 经过递归 redaction 投影，但 envelope.refs 只经过 `interface/pruning.ts` 的排序/切片，未取得独立的 range。

真实公开入口 probe：同一 CodeGraph session + Foundation capture reader，第一次 file-flow 成功解析 `sample.ts → dep.ts`。改动 `result.data.callers[0].to.ref.scope.range` 不污染后续结果，作为对照通过；改动 `result.refs` 中 dep.ts 的 file-symbol ref 的 `scope.range.startLine=99` 后，下一次查询 targetRef 从 `L1-L1` 变成 `L99-L1`，源码 hash 未变。

证据：`target-range-mutation-probe.log/json`、`target-range-mutation.probe.test.ts`、`target-range-mutation.probe.config.mts`。结果为 1 probe FAIL，失败在重复查询应等于未修改快照的断言，非 setup/harness 失败。

Root 已认领，拟在内部缓存→每查询投影边界 clone 缓存目标，并将该反例落正式测试。最小修复不要求更改整个 envelope 协议，也不能用冻结公开返回值代替既有“可变但互相独立”的兼容契约。

后续状态：首片已在投影前 clone 目标声明，本窗口同一公开 SDK probe 已转 GREEN，详情见 `first-slice-independent-review.md`。保留上述 RED 作为发现记录，不再将此项列为未修复风险。

## 建议的紧凑事实缓存

Root 已选择内部 compact syntax evidence：legacy symbols、可选 legacy flow、defaultExportNames。该方向合适，需保持以下不变量。

### 身份与导航

- 缓存键沿用 `FileAnalysisSession.ts:63–90,132`：reader identity 对应已读 facts；sourceFolder 展示别名经 sourceVersions 回到同一源码版本。不使用 filePath、短 hash 或全局 currentProject 单独作 key。
- recording/replay 必须拥有不同证据对象和实际 AST 计算。不要因为内容 hash 相同，把重放变成命中上次已计算结果。
- 默认仍按原文件 root/repo 身份隔离；不为性能把相同内容的两个文件合并。sourceFolder 别名不需要另一份声明，公开 ref 仍按当前 query 的 root/repo/sourceFolder 重投影。
- target cache 保存源声明事实和文件身份，不保存导航投影后的 SymbolSummary/ref。上一轮已验证的 root 别名和 sourceFolder 控制仍需通过。

### 模式扩展

- **flow 已准备 → declarations**：复用同一次 AST 得到的声明，应没有新增 AST 提取。
- **declarations/symbols-only → flow**：必须真正提取调用证据，不能把空 callSites 当作已准备；升级后再服务重复 flow。
- **没有调用点预算的病态内容**：保留 `getFileFlowUnavailableReason` 的现有防线，不能为了缓存“全模式”而无条件提取大行/生成内容的调用点。
- legacy flow 若用于 `normalizeCodeGraphFlow`，必须保留 `callSiteEvidence` 与 `callSitesComplete`；最终 compact 公共 flow 不需要的字段，不代表内部 AST 证据也可删掉。
- `defaultExportNames` 保留 multiplicity：当前要求整文件恰有一个本地 default 声明。Set 去重后把多个相同名字变成唯一，会改变 false default 的拒绝语义。
- 保存 detached compact 数据即可；不长期持有 parser tree 或完整 AstFileSummary/指标对象。`readProjectContextAst` 产出的 summary 应及时转换并释放引用。

### 可变性

- `ProjectContextSymbolExtractor` 的旧接口允许可变 legacy 参数。缓存不能把自己的 legacy 直接交给注入后端；Root 拟给后端独立 clone，保持正确。
- 公共 symbols、flow、refs 和同一目标的多次返回都应互相独立。修复目标 range 外泄后，新 declarations getter 也不能重新暴露原对象。
- `normalizeCodeGraphSymbols` 使用 `used:Set<ExtractedFileSymbol>` 追踪对象身份；如果把持久候选索引建在一份 symbols 上，再把另一份 deep-clone 的 symbols 传入 coverage 校验，可能全部变成“未用”。候选桶须与本次 legacy symbols 保持同一身份集合，或明确转换逻辑。
- 该 normalizer 对 previous/supplement 的复制有部分浅拷贝，`matchingRange` 等内部字段不都被深拷贝。若证据被多方共享，应在拥有权边界复制整个紧凑证据，而非假设所有 helper 已提供深隔离。

### 取消、失败和缓存发布

- 保留 await 前后取消检查。取消请求不能发布成功 flow/ref，也不能给稍后的健康请求留下 rejected Promise 或 partial 证据。
- 参照 `FileAnalysisSession.ts:142–158`：只有 cache 仍指向同一 pending 时才移除失败项，不能删掉后来成功升级的结果。
- lazy 整文件目标校验可以缓存稳定 unavailable/miss，避免每个 call site 重复失败解析；取消和 reader 未捕获/漂移异常不应被缓存成普通 miss。
- getter 为异步时，用顺序循环或显式等待保持 callSites 原顺序；不能返回 Promise 数组，或由完成顺序决定输出。
- Dispose 清理新 evidence cache；旧 source reader assertComplete、会话串行与尾部 drain 仍是正式边界，不因减少 AST 次数而省掉。

## normalizeCodeGraphSymbols 的具体兼容风险

1. 不按 SDK id 建唯一 Map；同行 A.run/B.run 已有真实碰撞。容器与声明匹配基于完整名、kind 和位置。
2. `findContainer` 当前只认 class/interface/enum；不把 import/module node 当容器。
3. `nameIsPlaceholder` 走 container+真实位置分支，不能被普通“按名字建桶”遗漏。
4. getter/setter 的完全等价旧投影允许复用兼容信息；不等价候选仍拒绝猜选。保持 `selectEquivalentLegacy` 的完整语义。
5. 正常 range 不加列，仅真实碰撞才用实际列；优化不能改变普通 ref 字节。
6. 按需的是目标文件，不是校验范围。整个文件的遗漏声明、verified supplement、default 证明和 symbol coverage 都必须继续检查。

## 后续 diff 复核 / 基准建议

以下是建议检查项，本轮没有执行性能基准：

- 一个 caller、一个被调用目标、许多不相关合法文件：目标端 AST normalization 应只发生于命中的文件；SDK 全清单和 sourceFileReads 仍守恒。
- 多调用点指向同目标：只做一次目标文件验证；bindings 候选索引只缩小遍历量，输出与基线逐字一致。
- flow→declarations、declarations→flow 两种顺序分别计数，不把必要模式升级误报成重复工作。
- 同 reader、不同 sourceFolder 与 root 别名；不同 reader 的相同 bytes；相同路径的不同 repo：检查复用及隔离。
- 修改已返回 data、refs 和注入后端保存的 legacy：下一次查询与原始结果一致；P2 的公开 refs 反例必须转 GREEN。
- 取消一个在途解析再执行健康查询、后端失败后重试、删源离线 replay：保留终态与真实重新计算证据。
- 对 `normalizeCodeGraphSymbols` 保留现有 class/constructor、arrow property、placeholder、get/set、同行碰撞、非等价缺失声明回归。

已有可复用行为套件：`test/CodeGraphProjectContext.test.ts`、`test/ProjectContextEndToEnd.test.ts`（含独立可变返回值、取消、reader replay）、`test/ProjectContextFileFlow.test.ts`。Root 负责正式测试与基准；本窗口等待最终 diff 后再做独立审查。

临时 RED 命令（Core 目录，Node 22）：

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/target-range-mutation.probe.config.mts
```

不运行构建的原因：本轮仅授权只读设计验证与 ledger 证据，未修改产品。未提交，原因相同。
