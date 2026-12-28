# 原生分析会话异步符号注入

此切片已完成并冻结，由主代理统一复核、构建和提交。只改六个分配文件：新增 `analysis/SymbolExtractor.ts`；修改 `analysis/FileAnalysisSession.ts`、`ProjectContextService.ts`、`fileSymbols/fileSymbols.ts`、`fileFlow/fileFlow.ts` 与 `test/ProjectContextEndToEnd.test.ts`。未改 SDK、normalizer、公共 package 入口、Foundation 身份、scope DTO、SourceGraph 或宿主；无独立 commit，原因是主代理统一整合。

`ProjectContextSymbolExtractor.extractSymbols(input, legacy, context?)` 返回 `Promise<FileSymbolsExtractionResult>`。input 只投影 text/filePath/language/lineCount，context 只投影 signal；不把 reader、analysis、绝对路径等运行时对象顺便带给后端。legacy 来自同次原生 AST，flow 继续消费该 AST，默认未注入时结果不变。

withProjectContextSession 增加可选 symbolExtractor，并固定到本次 FileAnalysisSession。提取缓存改为按原 facts 版本保存进行中的 Promise，保留 calls 模式扩展和 sourceFolder 别名关联；成功只缓存紧凑结果。注入生产方返回值先 clone，消费者取得结果也独立 clone，防止任一方的后续修改污染本次版本事实。失败/取消从缓存移除；输入读视图分隔、reader 完整性检查、串行批次排空与 WeakSet 品牌均未变化。symbols/flow 和 handler 在 await 前后检查 signal，取消不转成空符号成功。

## 真实验证

命令与退出码记于 `symbols-checks.jsonl`，使用 Node 22.23.2。旧临时 runner 已不存在，因此先重建本次临时 runner；该环境问题没有被记为产品 RED。

| 日志 | 结果 / 意义 |
| --- | --- |
| `symbols-async-baseline.log` | 原 EndToEnd 13 项 PASS；通过 name filter 排除尚未接通的新 5 项。 |
| `symbols-async-red.log` | 新 5 项全部 RED：旧 session 忽略 extractor，真实查询未消费异步结果。 |
| `symbols-async-green.log` | EndToEnd 18 PASS。 |
| `symbols-async-boundary-red.log` | 同组两条回归增加独有边界后 RED：整个内部 context 被传给后端、后端保留并修改返回对象能污染 cache。 |
| `symbols-async-final.log` | EndToEnd / FileSymbols / FileFlow / FileFlowGuards / Cancellation 共 5 文件、45 PASS；包含两项边界修复。 |
| `symbols-async-signal-final.log` | 补足最外层 symbols/flow await 后 signal 检查，再跑 EndToEnd + Cancellation，25 PASS。 |
| `symbols-async-biome.log` | 六文件 Biome check 通过；限定 git diff --check 通过。 |

新增 5 项没有复制原排序/预算矩阵：它们通过真实临时源文件和真实查询验证 producer 接入、nested module/flow 共享、一次失败和一次 await 后取消的重试、真正并发查询的 Promise 合并、生产方/消费者结果隔离，以及 branded session 的录制/JSON/删源树/replay 二次提取。SDK 提取是否准确仍由主代理的实际 SDK 测试证明，未用这里的注入测试冒充 SDK 功能验收。

不构建、不跑全量检查、不提交；公开 wrapper/类型导出、实际 engine/config 身份和两宿主入口由主代理接入。SourceGraph 后续边界及复用/退休建议见 `ast-project-context-review.md`。
