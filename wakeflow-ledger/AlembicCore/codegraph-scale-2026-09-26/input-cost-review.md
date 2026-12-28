# 大仓输入闭包成本与最小优化

审查基线：Core `main@a83c269`。开始时工作树干净；结束时根代理已在正式 SDK 测试中新增本轮回归，本报告未修改该文件。本报告只读产品，写 ledger 探针和建议；没有产品/正式测试修改、构建或提交。

建议先做两处局部优化：**调用图命中时只用稳定的 catalog/root 元数据，不重新导出完整 snapshot；一次 freshness 检查中的 Git 项共享一个 Replay 实例。** 两者不需要新增公共 API、改变 snapshot 格式或共享外部可变对象。根映射预计算和 alias 自比较可作为同文件小优化，优先级低于前两项。

## 实际读过的链路与成本

本轮全文复核 `ProjectInputSnapshot.ts`，复核 `CapturedCodeGraphCalls.ts` 的 resolver/prepare/fulfill、NodePorts capture/reobserve/root-binding、`inputClosure.ts` freeze/hydrate、`FileAnalysisSession.flow` 以及其 source-version 审计消费。下表行号基于审查基线。

| 位置 | 真实行为 | 重复成本与保留边界 |
| --- | --- | --- |
| `src/service/project-context/analysis/FileAnalysisSession.ts:105` | 即便单文件 extraction 已缓存，每次 flow 仍调 project resolver | 这是为了当前查询投影/审计；不能直接返回先前完整 DTO |
| `src/service/code-analysis/CapturedCodeGraphCalls.ts:63` | 在取得 `projects.get(readerIdentity)` 前导出完整 snapshot | 真实 prepared 命中仍执行一次全量导出，SDK 项目分析为 0 次 |
| `src/infrastructure/io/ProjectInputSnapshot.ts:249` | Recording 每次重建 observations、计算 root location、排序；将全部 bytes 重新转 Base64；算 snapshotHash；最后 structuredClone | 不只是 clone；成本随全部观察和 blob 大小增长，源码字节即使未变化仍编码 |
| 同文件 `:468` | Replay 构造时保存一份 snapshot clone，每次 view 再 clone snapshot 与 roots | 校验过的不可变输入仍发生整份 Base64 字符串/对象复制；外部副本隔离确实必要 |
| `CapturedCodeGraphCalls.ts:239` | 每轮 needs-input 后重新取 snapshot，最多 64 轮 | 此处重新取值有必要：刚完成的支持读取必须进入下一轮 SDK 输入，不能套用命中优化省掉 |
| `src/service/project-context/foundation/nodePorts.ts:272` | 每个 Git observation 都构造新 Replay，只为解码一个已记录请求 | 每次重做完整 hash/blob 解码/结构校验、records 建表及 snapshot clone |
| `src/service/project-context/foundation/inputClosure.ts:94` | hydrate 使用虚拟 roots 的 Replay 验证输入；freeze 又统一调 hydrate 验证输出 | 两处是输入 artifact 与新输出的独立边界，本片保留，不能为了减少计数删除 |
| `ProjectInputSnapshot.ts:450` | alias promotion 对普通 canonical key 也比较两个 outcome hash | 通常 `previous === observation`，对同一对象哈希两遍属于确定冗余 |
| 同文件 `:562`、`:624` | 每次 normalizeBoundPath 都 flatten/sort 全 aliases；resolveLocation 每次 roots.find | roots 在实例构造后不变，排序表/按 id 查询表可私有预计算 |
| 同文件 `:339` | 每个 location 都计算所有根的 relativePath 并排序选优 | 当前排序规则是最少 `..`、最短 relativePath、rootId；不能偷偷改成普通最长前缀 |

令 B 为 blob 总字节、O 为 observations、R 为 roots、A 为 aliases、G 为 Git observations、Q 为 prepared 查询次数。当前命中路径额外约为 `Q × [Base64(B) + clone(B+O) + sort(O) + O × root选择]`。freshness 中 Git 循环额外为 `G × 全Replay初始化`。这不是额外磁盘读取，但会增加 CPU、分配与峰值堆。

## 真实 probe 证据

使用 Node 22.23.2 + 源码 Vitest；没有 build、没有读取 dist、没有执行全套。探针及配置：`input-cost.probe.test.mjs`、`input-cost.probe.config.mts`。

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/input-cost.probe.config.mts --reporter=verbose
```

结果 **3 PASS**，`input-cost-baseline.log`：

1. 两个真实 TS 文件，经原生 NodePorts capture 与真实 SDK，首次解析到 `dep.ts:target`；同请求再次执行输出严格相等，`analyzeProject=0`，但 `Recording.snapshot=1`。第二次约 1.9 ms，只用于说明此小 fixture 的实际路径。
2. 真实 Git repo 的 4 个允许命令，经实际 capture→freeze→`observeInputClosureHash`。旧/新 closure hash 相等，但 Replay 构造 **6 次**：输入 hydrate 1 + Git 项 4 + 输出 freeze/hydrate 1。拟局部复用后应为 3；没有 Git 时不应新增实例。
3. 256 个互异真实文件，共 8 MiB 原字节、11,185,152 字节 Base64；每类连续读取 5 次 view。Recording 为 15.2–18.3 ms（中位约 15.8），Replay 为 5.8–10.2 ms（中位约 6.5）。本探针还确认修改返回 catalog/roots 不污染下一份 view，且漏读锁存后再取 view 会拒绝。

微基准只量化 reader 在这台本地运行环境的成本，不代表完整大仓吞吐、SDK 耗时或内存峰值。真实 SDK case 仅两个源文件，8 MiB case 没有运行 SDK。

第一版 Git probe 直接创建了非 canonical-root Recorder，而 reobserve 使用 NodePorts canonical 规则，fixture 不等价导致 hash 不等；修正为实际 NodePorts capture 后通过。该初版保存在 `input-cost-harness.log`，不作为产品缺陷证据。

## 最小实施方案

### A. resolver 的稳定元数据与增长读集分开

无需扩展 ProjectSourceReader 或更改 view 返回可变副本的约定。修改 `CapturedCodeGraphCalls.ts` 内部 WeakMap 项：

- key 仍为 `projectSourceReaderIdentity(reader)`，保持 record/replay 实例隔离。
- 首次得到已声明 catalog 后，只保留 `roots` 与 `sourceFiles` 的私有副本及 `projects: Map<rootId, Promise<PreparedProject>>`，不长期保留完整 snapshot/blobs。
- 内置 roots 在 constructor 固定；sourceFiles 一旦声明只能重新声明等价集合，不同集合会 invalidate，所以这两项可以作为稳定 descriptor。
- 每次 prepared 命中先执行原 reader 的 `assertComplete()`，并保持当前 request cancellation 检查；再以当前 canonical root/repoId 精确找 rootId。不得因命中跳过失败锁存。
- **catalog 为 undefined 时不要永久缓存 absence。** Recording 允许首次 view 后再 declareSourceFiles；只有已声明的 catalog 可持久复用。空数组 `[]` 是明确已声明的空范围，不等于 undefined。
- prepare 只需要 descriptor 选择目录与源文件；每轮实际 `run()` 前仍取新的完整 snapshot。新支持 file/directory/stat/negative/Git observation 必须可见。
- 并发首次 descriptor 读取可共享 Promise；被拒绝的初始化移除，沿用目前 prepare Promise 的失败/取消驱逐逻辑。不要缓存 unavailable 为永久 ready。
- 当前命中仍逐源调用 `onSourceFileVersion`（`CapturedCodeGraphCalls.ts:94`）是每次 Foundation request 的消费证据；NodePorts `:626` 为该请求建立新 Map，不能以“重复”删除这段。
- 返回 `resolvedTarget` 仍按当前 facts 的 repo/root/sourceFolder 投影，不缓存前次 DTO。保留同一 reader 多 repo 的 rootId 分隔和无 repoId 时的歧义拒绝。

这条切片消除热路径的整份副本，`readProjectInputSnapshotView` 本身保持既有 clone/兼容性。若以后还要消除首次 descriptor 的全量导出，可在同一私有注册点提供轻量 metadata 读取；不需要在本片先增一个新公共 facade。

### B. freshness 的 prior Replay 只建一次

在 `observeInputClosureHash` 当前调用内放 `let priorReplay`，首次遇到 Git observation 时 `priorReplay ??= new ReplayProjectSourceReader(snapshot, roots)`，后续复用其 `readConfiguration`。没有 Git 时保持不构造。

不能跨 freshness 调用缓存：closure/chunks、root 绑定和本次 signal 都可能改变。初始 hydrate 与新 freeze 校验照旧；readConfiguration 不执行 live loader，真正 Git 重观察仍携带本次 signal。不能直接拆 PortableValue 跳过 Replay 校验，也不能返回旧 hash 代替新鲜度检查。

这一改动不合并真实 Git 命令、不改变其顺序/退出状态/取消语义，单纯避免为每条已有事实重新解码整仓。

### C. 私有 root 预计算和自比较短路

可与 B 同文件小改，或等 A/B 验证后再做：

1. alias promotion 仅在 `previous && previous !== observation` 时比较 outcome hashes。不同旧 alias 记录仍必须完整比较；相冲突仍抛原 TypeError。
2. 每个 reader 私有保存 `rootsById` 和一次排序的 alias candidates。避免每次 flatten/sort 或 linear id lookup。保留原 rootId 排序以及 alias 长度相同时的稳定顺序，不新增重复 alias 的策略性拒绝。
3. location 可用单次扫描选同一 comparator 的最小项，避免创建/排序候选数组。更保守也可按规范绝对路径缓存 location；返回/使用时不得暴露会被外部修改的缓存对象。
4. 支持路径允许 `..`，`resolveLocation` 原有格式校验不等于 source catalog 的 containment 校验。不要在加 map 时把支持路径一概 clamp 到 root。

这部分减少 `O(R log R)` 分配和 alias 排序，但单仓小 R 时收益远小于 A/B。无需为了此优化提炼新的通用缓存框架。

## 暂不建议的“更快”做法

- 不把 `readProjectInputSnapshotView` 改成返回同一 mutable snapshot；TypeScript readonly 也不能代替运行时副本隔离。
- 不缓存首次完整 snapshot 并在 needs-input 之后继续复用；Recording 的读集合法增长。
- 不以 records.size 单独判断快照没变：记录取消驱逐/重试、sourceFiles 首次声明、blob 完成时序都要考虑。完整 snapshot memoization 比 A/B 更复杂，当前无需引入。
- 不直接对 frozen snapshot 使用 `Object.freeze` 然后假定完全等价：这会把原来可编辑副本的调用约定改成抛错。
- 可以后续评估按内容 hash 缓存 Base64 编码，但这会延长约 4/3 B 的字符串驻留，需要同时测堆占用；本片先避开多余 snapshot 调用，比新增永久 Base64 cache 更稳妥。
- 不删除入站 JSON/hash/blob 校验，也不批量并发 Git 命令改变失败顺序。真正信任边界的验证保留；只消除同一调用内部的重复实例。

## 正式回归建议与已有覆盖归属

| 优化 | 最适合现有位置 | 必须证明 |
| --- | --- | --- |
| prepared hit 不导出全 snapshot | `test/CodeGraphProjectContext.test.ts` 的真实 captured import/offline 用例 | 第二次同 reader 请求目标/ref/完整结果相等；SDK 0 次、snapshot 0 次；每次 source-version 审计仍完整 |
| metadata 缓存不隐藏错误/增长 | 同文件或 `test/ProjectInputSnapshot.test.ts` 已有 catalog/锁存例 | 命中后 invalidate/漏读不能返回成功；首次无 catalog 后再 declare 可以启用；needs-input 新观察进入下轮 |
| 一次 freshness 共享 Replay | `test/ProjectContextFoundation.test.ts` 的 reobserve 用例 | 多条真实 Git 的新 hash仍相等；输入漂移时不等；中途 abort 仍 AbortError；构造计数不随 G 增长 |
| 输出副本与旧快照 | `test/ProjectInputSnapshot.test.ts` 原复制/alias/无sourceFiles例 | 外部 mutation不污染记录；旧 V1 hash 不加默认字段；alias冲突仍拒绝 |
| root 预计算 | 同文件多根同路径、alias、外部支持路径例 | 相同 relativePath 不串仓；最长alias匹配与旧location选根规则不变；普通不存在与未捕获继续区分 |

已有真实 offline SDK 用例同时证明 record/replay 分别执行 SDK，不能用跨 reader 结果缓存让它虚假通过。本轮不建议删除这些独有断言或为了计数新建 mock-only 业务套件；probe 中的两个计数断言可融入现有真实入口测试。

## TencentDB-Agent-Memory 的限定对照

实际读取本地仓库版本 `5017e2bb927c65bd8302af2d984b04db46303f1b`，工作树干净。下列路径相对该仓库。只读局部实现/调用方，没有运行它、安装依赖或调用 provider。

- `MemoryCore/src/utils/pipeline-factory.ts:255` 用按 dataDir 的 Promise Map 避免重复初始化；`:1167` 的 createPipeline 真实消费，`:1203` 销毁后 reset。可借的是“稳定 owner 身份下把初始化放到命中之后”，与本轮 resolver WeakMap+Promise相似。不能照搬其 `_doInitStores :360` 吞错返回 undefined 且被缓存的策略；Alembic 必须保留取消/失败驱逐和锁存。
- `MemoryCore/src/core/store/store-pool.ts:194` 命中且配置 fingerprint相同后直接返回现有资源，重构只发生 miss/config变化。这个资源池不做 snapshot clone；它返回可变长期资源，不能当成 Alembic 对外可变快照返回值共享的依据。它在 init 前放入 Map且捕获 init错误（`:219`、`:234`），也不能视为严格 ready 的参考实现。
- `MemoryProxy/src/instance-upstream-cache.ts:90` 先查 TTL cache再请求，`handler.ts:599` 为真实消费者。但缓存直接返回 items，并允许 stale-if-error/初次失败空数组（`:113`）；这种业务策略不适用于认证输入闭包，更不能用 TTL 或旧值掩盖新鲜度差异。
- `MemoryCore/src/core/store/embedding.ts:481` 单条 embed委托 batch，`:495` 超预算按有序 chunk串行处理，是有生产输入/输出的批处理实现。本轮可以借“已存在角色内集中工作、保持顺序/预算”的习惯，不能因此把 Git/文件验证改为无界并发，也不向 Core引入 provider。

上述只是实际局部实现对照，不将腾讯缓存概括为完整、线程安全或对本任务直接可复用的框架。

## 本次完成边界

已产出可重跑计数/成本证据与具体最小改法。实施与正式 RED/GREEN 归根代理；本报告没有宣称优化已经生效。根代理正在独占产品实现，不运行构建或全量，以免混入进行中结果。提交理由为 no-commit：本任务为只读研究，产物在仓库外 ledger；结束执行 `git diff --check` 作为材料工作后的空白检查。
