# Plugin transport 取消接线补修（2026-09-26）

基于 Plugin `main@00d1668` 上尚未提交的 CodeGraph 接线 diff，消费 Core `a0e4660` 的稳定产物。本补修已冻结：没有 build、commit、Core 修改或 gitlink / vendor / release 更新。独立审查原文 `plugin-wiring-review.md` 保留不动；本记录说明其取消 P2 的修复与新增 transport 证据。

## 实际问题与最小处理

1. `AlembicPlugin/lib/host-runtime/mcp/HostMcpServer.ts#registerHandlers` 的 SDK CallTool callback 原来忽略 `extra.signal`，只把内部 deadline signal 传给执行器。SDK `notifications/cancelled` 使用字符串 reason 时，真实 CodeGraph worker 继续执行到内部 deadline，最后归类为 `TOOL_TIMEOUT`。
2. `AlembicPlugin/lib/host-runtime/mcp/McpServer.ts#_registerHandlers` 同样漏掉 `extra.signal`；该类 `start()` 真正连接 stdio，不能只修 Host 外壳。
3. 独立审查确认 `HostMcpServer.handleToolCall` 的 read-only Graph 直接入口即使收到 DOMException AbortError，也因绕过 wrapHandler 而变成 `INTERNAL_ERROR`。

改动范围只有五个文件：

| 文件（Plugin 相对路径） | 处理 |
| --- | --- |
| `lib/host-runtime/mcp/tool-call-deadline.ts` | 内部 `withMcpRequestSignal` 将 sender reason 归一为具备原 message 的 AbortError，结束时解除 listener；不改写 work 的其它错误，也不改变既有 deadline 实现。 |
| `lib/host-runtime/mcp/HostMcpServer.ts` | 读取实际 SDK `extra.signal`；将归一 sender 与原 deadline signal 用 `AbortSignal.any` 合并传下游；最外 catch 明确区分 CANCELLED / TOOL_TIMEOUT / INTERNAL_ERROR。 |
| `lib/host-runtime/mcp/McpServer.ts` | 真实 SDK callback 同样归一并透传 sender；最外取消 catch 使用 CANCELLED，其余 TOOL_ERROR 分支保留。 |
| `lib/host-runtime/mcp/host/embedded-executor.ts` | 保留 Continuation / StrictPublication 既有业务码优先级；read-only Graph 等路径的 AbortError 明确分类为 CANCELLED，其余未知错误保留 INTERNAL_ERROR。 |
| `test/unit/HostNeutralMcpErrors.test.ts` | 新增真实 SDK transport string cancellation、真实 CodeGraph worker 清理、嵌入式 sender 与业务错误并发、public direct Graph 回归；复用现有传输 fixture。 |

三个取消出口均有工具名、cancelled / CANCELLED 分类和原始原因诊断。字符串 reason 只在 sender transport 边界归一；不会把数字 DOMException.code 当作合法 MCP 字符串码，也不会仅凭 signal.aborted 把同时发生的业务错误改成取消。内部 ToolCallDeadlineError 保持原类型，原 TOOL_TIMEOUT / retryable 行为继续由 deadline 分支拥有。

## RED / GREEN

使用 Node 22.23.2，从 Plugin 根目录运行：

```sh
node node_modules/vitest/vitest.mjs run test/unit/HostNeutralMcpErrors.test.ts test/unit/mcp-hang-guards.test.ts
node node_modules/vitest/vitest.mjs run test/unit/HostNeutralMcpErrors.test.ts -t 'sender|string sender'
node node_modules/vitest/vitest.mjs run test/unit/HostNeutralMcpErrors.test.ts -t 'public direct Graph'
node node_modules/vitest/vitest.mjs run test/unit/HostNeutralMcpErrors.test.ts test/unit/mcp-hang-guards.test.ts test/unit/PluginCertifiedEmptyStartLoadedEntrypoint.test.ts test/integration/WrapHandler.test.ts
node node_modules/typescript/bin/tsc --noEmit
git diff --check
```

| 日志 | 观察 |
| --- | --- |
| `plugin/transport-baseline.log` | 2 suites / 11 passed。 |
| `plugin/transport-red.log` | 3 个真实行为 RED：Host sender cancel 未传入 worker、embedded cancel 无 signal、embedded 业务分支因缺 signal 被提前变成 INTERNAL_ERROR。 |
| `plugin/direct-graph-cancel-red.log` | 真实 public Host Graph：期待 CANCELLED，实际 INTERNAL_ERROR，原 message 保留。 |
| `plugin/transport-green.log` | 初轮 2 suites / 14 passed，实际 SDK string cancellation 已修。 |
| `plugin/transport-green-final.log` | 最终 4 suites / 34 passed；含完整 Plan capture / native root+4 五消费者链、两个原 SDK timeout 用例、直接 Graph CANCELLED。 |
| `plugin/transport-typecheck.log` | `tsc --noEmit` exit 0。 |
| `plugin/transport-biome-check.log` | 五个改动文件检查通过；没有新增 lint 抑制。 |

SDK 证据边界：请求、字符串 cancellation notification 和 `extra.signal` 均通过真正 Client / InMemoryTransport / Protocol；不是再次直接调用 handleToolCall(options.signal)。SDK 接到 cancellation 后本来就抑制该响应的网络发送，因此测试只旁观真正注册 callback 的最终值，未声称已取消客户端会收到这个 MCP 错误响应。Host 用例的工具 body 受控装配一个真实 Core CodeGraph session：等待 SDK 实际产出普通变量符号后才由 Client abort，观察 callback 返回 CANCELLED 时私有 worker 目录已清空。嵌入式用例控制具体 handler 的失败来源，以确认同一次取消下业务 NOT_FOUND 仍原样保留。

## 收尾复核

逐一复核了全部补修 diff：sender listener 有 finally 清理；预取消不会开始 work；sender 与 deadline 的错误来源独立；没有全局 signal 或 worker 单例；业务错误优先级和 SDK timeout 分类保持。所有上述测试进程已经退出。独立 plugin shell 子仓仍干净。当前没有此补修内未解决的 P1/P2；最终 Plugin-only build、完整门禁、提交及 packed stdio smoke 由主审统一完成，因此这里不声明发布或最终打包验收完成。
