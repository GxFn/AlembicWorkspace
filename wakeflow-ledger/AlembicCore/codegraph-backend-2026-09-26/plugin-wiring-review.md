# Plugin CodeGraph 接线独立审查

读取 Plugin AGENTS 后，仅审查源码及当前 diff。构建期没有读取任一 dist 或运行 probe；主代理确认 Core `a0e4660` / Plugin build 完成、dist 稳定后，仅运行下面一个短 Node 22.23.2 probe。没有修改 Plugin 产品/测试，没有 build、commit 或长套件。

## 已确认 P2：read-only Graph 取消被改写为 INTERNAL_ERROR

真实入口是 `HostMcpServer.handleToolCall('alembic_graph', {queryKind:'file-symbols', filePath:'lib/index.ts'}, {signal})`，signal 在调用前以 DOMException AbortError 取消。结果为 `success:false` / `errorCode:INTERNAL_ERROR`，message 保留原取消文本。

这与主代理另行发现的 SDK transport 忽略 extra.signal 不同：本 probe 已通过真实 Host API 明确传入 signal，仍发生错误分类丢失。

根因链：

- `lib/host-runtime/mcp/host/embedded-executor.ts:81–86` 的 Graph read-only 分支直接调用 executeReadOnlyGraph，绕过 local McpServer 的 wrapHandler。
- 取消从 Graph build 传播回 `embedded-executor.ts:117–143` 后，只识别 ContinuationError 与 StrictPublicationError，随后使用无 code 的通用 failureResult。
- `host/results.ts` 因此将它定为 INTERNAL_ERROR；普通 errorHandler 中新增的 AbortError→CANCELLED 分支不会在这条路上运行。

证据：`plugin-wiring-probe.mjs`、`plugin-wiring-probe.json`、`plugin-wiring-cancellation.log`。同一 probe 的对照已通过：wrapHandler 对 DOM AbortError 返回 CANCELLED，对普通 Error 的字符串业务 code `PLAN_INVALID_OPERATION` 原样保留。最终唯一失败断言是 Graph 应为 CANCELLED、实际为 INTERNAL_ERROR。

最小修复建议已经交给主代理：在 embedded read-only catch 的已有特殊业务错误判断之后、generic fallback 之前识别 AbortError，返回 CANCELLED；保留现有业务 code/retryable 优先级。正式回归同时覆盖 direct Host API 和实际 transport 请求入口，不能只测 wrapHandler。此处由正在修 transport 的 boundary 审查者统一处理，本任务不改代码。

## 其余冻结接线结论

- `ProjectGraphProvider.ts:332–340/395–482`：只读 engine identity 在 acquire 前进入 scope/cache key；worker 由选中的 build(ownerSignal) 在内部创建，单 waiter signal 不拥有共享 worker。启动后再次核验 runtime.engineHash 与选中键一致。
- `:605–619/847–866`：纯认证投影既不获取新 SDK 身份也不创建 worker；有明确 file/ref 路径的文件查询先于认证投影分支，必须取得 build-owned ProjectContext。所有相关 repo/module/map/file helper 显式传该 context，没有余留全局 ProjectContextCapabilities.execute 旁路。
- `ProjectContextBuildSessionManager.ts:204–207/612–705`：unsettled 集合独立于 cache map，包含已 invalidated 但仍在 finally 的 owner；dispose 先拒绝新构建、取消并等待这些 promise，再删除共享临时目录。失败旧 record 只在仍占有同 key 时删除 cache，避免误删新 record。已读取新增的 invalidation/dispose 与真实 SDK 双 waiter 回归，没有重跑长套件。
- MCP / Plan：McpServer 与 embedded legacy-handler 路径透传 signal；Plan capture 及 draft 返回前检查取消，业务字符串 code 不被 numeric DOM code 污染。实际 SDK transport 的 extra.signal 缺口已由主代理单独发现并分派，不在本任务重复修改或验收。
- `PluginCertifiedProjectFactsProducer.ts:93–116/162/220/392–431`：先验证 accepted source roots，再开 SDK；parserHash 绑定实际 runtime.engineHash；private dataRoot/runtimeRoot 以 realpath 计算排除项，固定父目录进入策略，随机 session 目录不进入语义 hash；dataRoot 恰好是 sourceRoot 时不排除整棵源码。
- `PluginCertifiedProjectFactsRuntime.ts:319–435`：live probe 信号传到 revision、inventory、readFile 和输入闭包重观察；没有复制旧 closure hash 掩盖漂移。
- Node floor：根 package、runtime package 与中英文 README 同为 22.5；root lock 的 Plugin engines 同步，linked Core metadata 更新为 0.3.0 并列出精确 CodeGraph 1.6.0 依赖。Core 自身仍保留 22.0 的旧能力下限，不应把它误判为 Plugin floor 遗漏。

除上面的取消分类问题，以及主代理已分派的 transport signal 问题，未在本次冻结接线中确认其他 P1/P2。没有将此短审查扩展成全部 Graph 旧缓存/continuation 语义或发布版依赖安装验收。

静态命令包括 `git -C ../AlembicPlugin diff`、相关实现/调用方/新增测试读取及 `git -C ../AlembicPlugin diff --check`，后者通过。最小动态命令记录在 `symbols-checks.jsonl`：

```text
node ../wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26/plugin-wiring-probe.mjs
```

## 取消修复后的独立复验（追加，不覆盖 RED）

主代理完成 Plugin-only clean / tsc / postbuild 并确认两仓 dist 稳定后，原探针以 Node 22.23.2 再运行，`plugin-wiring-cancellation-green.log` exit 0。只为探针增加可选 JSON 输出文件参数，所有断言保持不变；原 `plugin-wiring-probe.json` 仍保存 INTERNAL_ERROR 的 RED 结果，GREEN 另存 `plugin-wiring-probe.green.json`。

```text
node ../wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26/plugin-wiring-probe.mjs ./plugin-wiring-probe.green.json
```

独立实值对照结果：

| 入口 | RED 前记录 | 修复后记录 |
| --- | --- | --- |
| wrapHandler / DOM AbortError | CANCELLED | CANCELLED |
| wrapHandler / 字符串业务 code | PLAN_INVALID_OPERATION | PLAN_INVALID_OPERATION |
| Host direct read-only Graph / 已取消 request signal | INTERNAL_ERROR | CANCELLED |

额外只读复核已冻结源码：

- HostMcpServer 与 legacy McpServer 的 SDK handler 均接收 extra.signal；`withMcpRequestSignal` 在 transport 边界把 sender 的字符串等 reason 归一为 AbortError，并在 finally 移除监听器。
- Host 将 sender 与内部 deadline signal 用 AbortSignal.any 组合，但 deadline 仍由原 raceToolCallDeadline 产生 ToolCallDeadlineError；外层先判 TOOL_TIMEOUT，再判 AbortError，不因 sender 已取消便重写独立业务异常。
- embedded-executor 先保留 ContinuationError / StrictPublicationError 的业务 code/retryable，再把真实 AbortError 归 CANCELLED；通用失败继续为 INTERNAL_ERROR。原 read-only Graph 的分类缺口已闭合。
- 新增 HostNeutralMcpErrors 测试实际通过 SDK InMemoryTransport/Protocol 发送取消通知，并让真实 CodeGraph owner 完成退出；观察的是注册 callback 的最终结果（SDK 取消后不会把该响应继续发送到 client），没有将这个观察夸称为取消后 client 收到了响应。另有 NOT_FOUND 业务错误优先与 direct Graph 入口断言。

本任务没有重跑正式 4 suites / 34 用例或 tsc；它们是主代理/边界审查者报告的门禁结果。本次独立验证仅上述原最小 probe，以及只读 `git diff --check`。没有新增 P1/P2；此前本任务确认的 Graph 取消分类 P2 已关闭，可以移交提交。
