# 共享 CodeGraph file analysis 独立复核

复核基线为 `9cf3ca2` 之后本轮未提交接线。本阶段只读产品/diff/SDK源码，未修改产品、正式测试或冻结的五文件，未 build/commit。仅运行一个既有 EndToEnd 单 case 和一个独立公开入口 probe，原 RED 保留。

## 最终结论

发现并实证两项 P2，主代理均已落盘修复，独立静态复核确认修复边界合理。除此之外，在指定的单 RPC、多重集、缓存、错误/取消/关闭链中没有发现新的可确认 P1/P2。最终 SDK + EndToEnd 联合 GREEN 由主代理负责，本复核未重复该组合运行。

### P2-1：旧注入接口泄漏 runtime context

- 新 FileAnalysisSession 曾直接把完整 context 传给 analyzeFile/extractSymbols，包含 analysis/sourceReader；旧接口只接 `{signal}`。
- 复现命令：`node node_modules/vitest/vitest.mjs run test/ProjectContextEndToEnd.test.ts -t 'one async symbol extraction across real symbol'`。
- `analysis-context-compat-red.log`：1 FAIL / 18 skipped。实际 keys 为 `[analysis,sourceReader]`，既有消费者要求 `[signal]`；失败发生在真实 withProjectContextSession 注入入口。
- 影响不只是测试风格：窄 controls 可被自定义 worker bridge 序列化，暴露 reader/analysis 会引入不应有的对象/方法与兼容破坏。
- 已核对修复：两分支共用 `const controls = context ? {signal:context.signal} : undefined`，内部 reader/analysis 继续仅在 Core session 持有。

### P2-2：类型合法的 analyzeFile 省略 flow 导致公开 handler TypeError

- `ProjectContextFileAnalysis.flow` 是 optional。实现 analyzeFile 返回 `{symbols: legacy.symbols}` 不需要 any/cast，类型合法。
- 原缓存把 callSitesPrepared=true 和 flow=undefined 同时保存，file-flow handler 在读取 callSites 时崩溃。
- 独立 source probe：`analysis-boundaries.probe.test.ts` / `.config.mts`，使用真实临时 model.ts 和公开 withProjectContextSession。
- `analysis-missing-flow-red.log`：1 FAIL，`TypeError: Cannot read properties of undefined (reading 'callSites')`，位置 `fileFlow/fileFlow.ts:70`。
- 已核对修复：当 legacy.flow 表明本轮已请求 flow、但 backend 缺输出时，记录 warning，保留可信模块 imports/exports，calls=[] 并显式 unavailable；不回填旧 AST calls 来冒充 SDK 覆盖，也不靠 entry.flow! 产生下游异常。
- 主代理已将该场景落到现有 EndToEnd 正式测试，并断言 new analyzeFile 也只接 narrow controls、真实 import 不丢；本复核只读该实现与测试位置。

## 逐段核对

- `CodeGraphFlow.ts`：SDK references 按完整原始记录 hash、节点、名称、种类、点位组成组，组数量必须等于实际 AST 同点候选重数；used 防止不同组重复消费证据；任何非等价、越界或遗漏的非策略观察转 unavailable，calls 清空。没有按 SDK 遍历顺序臆配，也不靠 SDK ID 证明 caller/callee。
- worker：只投影 calls/instantiates，保留 full reference 的 JSON hash；Process 接收端验证 references 结构/位置/hash，并继续核对 requested sourceHash 与 READY 身份。缺 references 的 flow 不会成为“成功空图”。NORMALIZER_VERSION 已提升到 file-analysis-v2，影响 engineHash。
- `withCodeGraphAnalysis.ts`：一次 active.extract 的同一返回分别投影 symbols 和 flow；旧 extractSymbols 仍作为只符号适配面。非 JS 返回其原 producer；正常 SDK 错误使当前文件明确 unavailable，AbortError 保持控制语义。
- 共享资源逻辑保留 retire→await close→惰性 reopen、共享 opening promise、重开 engineHash 校验。当前请求自身取消不重试；仅被其它请求取消牵连的健康请求可重试一次。callback 原错误、最终 cleanup 失败、close 期间 owner 取消继续通过既有分支处理。
- FileAnalysisSession 保留 reader/facts/sourceVersion identity、pending promise coalescing、throw/取消 evict、独立 clone。仅缓存投影所需紧凑结果，完整 evidence 不留在长批次中。结构化 unavailable 属诊断结果缓存，与 thrown failure evict 是不同语义，未将其误报为新故障。
- 标准 withProjectContextSession 的 includeCallSites=true 仍支持同文件 symbols→flow 一次 SDK；内部 false 模式升级的旧分支没有标准宿主共享消费者，未虚构生产重复 RPC 问题。

## 明确形态补充

只读核对安装的 SDK `extraction/tree-sitter.js`：其 literal receiver 分支明确故意不发调用 ref，避免按裸名误连项目符号。主代理以真实 receiverSyntax 白名单补回旧文件观察，与 JSX 一样是明确语法形态补充；本复核没有将 SDK 的该设计再次报成缺陷。

补充仍应服从原 noise policy 与实际 AST 位置，目标保持由绑定证据决定的 unresolved 状态，不能用“SDK 缺项”作为全量 legacy fallback 的理由。当前所读分支满足这个边界。

## 验证与交接状态

- 两条实证 RED 的命令/耗时/退出码记录在 `checks.jsonl`。
- controls 修复已由主代理报告纳入联合测试；missing-flow 修复的最终联合运行进行中，本报告不冒称独立跑过 GREEN。
- 已读取 CodeGraphFlow、withCodeGraphAnalysis、FileAnalysisSession 全文，worker/Process 新协议 diff 与相关原接收/关闭实现，以及本轮新增真实 SDK 用例；没有扩展到 SourceGraph query API。
- 冻结文件未改，无 build/commit；没有新 P1/P2 阻止主代理进入唯一 Core 组合验证。
