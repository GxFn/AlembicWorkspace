# 源码事实复用首片：独立 diff 复核

日期：2026-09-26。审查基于 Core `a83c269` 后的首片 WIP；没有修改产品、正式测试、配置或外层仓库，没有 build/commit。收到 Root 冻结通知后已结束全部 probe，无在途测试进程。

## 结论

所审首片无剩余 P1/P2。先前已实证的公开 target refs 污染缓存问题已独立转 GREEN。紧凑 syntax cache、按目标文件懒验证、候选索引和投影隔离保持原语义；模式升级、自定义后端可变性、导航别名、取消及 reader replay 的定向验证均通过。

本结论不覆盖本窗口未审的 snapshot descriptor/NodePorts 后续优化，也不将 Root 的 193 项结果或规模基准视为本窗口独立运行证据。最终 build/check 由 Root 独占。

## 实读与差分判断

全文读取 `src/service/project-context/analysis/FileAnalysisSession.ts`、新 `analysis/FileSyntaxEvidence.ts`、新 `src/service/code-analysis/CapturedCodeGraphIndex.ts`；复核 `CapturedCodeGraphCalls.ts` 的调用索引、按需 target、clone 投影差分和新增正式测试。旧 `normalizeCodeGraphSymbols` 算法本片未改，仍执行完整覆盖检查。

- **syntax 所有权**：`#syntax` 以既有 sourceVersions key 保存 detached symbols、完整必要 flow 证据和 default 名字数组；不持有 parser tree/完整分析摘要。传给注入后端的 legacy 独立 clone，declarations 返回值也独立 clone。
- **模式升级**：缓存只有在缺失或由不含 calls 升为含 calls 时重算；已有完整 flow 可提供后续 symbols/declarations。`FileSyntaxEvidence` 保留 `callSiteEvidence/callSitesComplete`，default 重数没有去重，病态内容预算防线保留。
- **失败与取消**：旧 pending 身份比较仍在，失败仅清理当前 pending 及其 syntax；await 后继续检查取消。dispose 清理新增 syntax cache。
- **目标按需**：Index 不再启动时验证全部文件；第一次命中目标文件才取声明。仍检查 file.ambiguous、源码 hash、syntax validity/features，并对该文件全部 SDK nodes 执行 `normalizeCodeGraphSymbols`。稳定不可用结果保存为空 Map，避免重复校验。
- **候选语义**：文件与真实行列定位缩小候选集合，保留 import-only、call/new、referenceName 和唯一 target ID 筛选；不是按 first/last 候选猜目标。
- **导航与可变性**：内部保存事实/声明，每次依当前 root/repo/sourceFolder 创建目标 ref；`structuredClone(target.symbol)` 断开缓存 range 与公开 refs 的连接。没有更改普通 call-site ID、DTO、排序或预算。

## 本窗口实际执行证据

| Probe | 结果 | 覆盖内容 |
| --- | --- | --- |
| 原公开目标 range 污染反例 | 1 PASS，exit 0 | 真实 SDK + `withCodeGraphProjectContextSession` + Foundation capture。修改 `data` 对照和公开 `refs` 后，再查结果都等于未修改快照 |
| syntax 模式/后端可变性/取消 | 3 PASS，exit 0 | 真实 AST、ProjectContextService.execute、原生 recording/replay reader；两种 includeCallSites 初始配置，symbols→flow 升级，自定义后端同步/稍后改写 legacy，调用方改写 declarations，sourceFolder 别名，删源 replay，await 后取消再健康重试 |
| 调用优先顺序 | 2 PASS，exit 0 | public file-flow 先执行，再 symbols/declarations；后续声明读取无额外 AST；删源 replay 重新计算并保持结果一致 |

日志与脚本：

- `target-range-mutation-green.log`、`target-range-mutation-probe.green.json`；原始 `target-range-mutation-probe.red.log/json` 保留。
- `syntax-cache-review-probe.log`、`syntax-cache-call-first-probe.log`。
- 临时 `target-range-mutation.probe.test.ts/config.mts`、`syntax-cache-review.probe.test.ts/config.mts` 仅在 ledger，未进入正式套件。

取消 probe 的自定义后端刻意在 await 后取消且返回 legacy，证明 Core 后置检查及缓存淘汰生效；它不是 SDK 取消/进程清理测试。SDK 资源生命周期和大仓成本由 Root 的正式专项/基准负责。

### 一次 probe 预期修正

`syntax-cache-call-first-probe.harness-expectation.log` 保留初次错误预期：把显式 `new FileAnalysisSession(false)` 的 public file-flow 也期望为 1 次 AST。实际 fileFlow handler 原本就先调用 symbols、再调用 flow；这个 symbols-only session 因而需要从 false 升级 true，共 2 次。后续 symbols/declarations 没有再解析。

修正为保留该既有行为后，两种初始配置分别为每 view 2 次 / 1 次，record 与 replay 合计 4 次 / 2 次，均通过。该次失败是 probe 预期不正确，不是产品 RED，也未据此要求改变 fileFlow handler 顺序。

## 实际命令

在 Core 目录使用已配置 Node 22；没有使用 build 脚本：

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/target-range-mutation.probe.config.mts
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/syntax-cache-review.probe.config.mts
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/syntax-cache-review.probe.config.mts -t 'call first'
```

第二条执行时尚未追加调用优先的两个参数化案例；第三条因此只运行新增两例，其余三例的 skipped 是显式 `-t` 筛选。

本轮产物是只读审查材料，不提交。所有实现、正式回归及最终 gate 归 Root 统一验证和提交。
