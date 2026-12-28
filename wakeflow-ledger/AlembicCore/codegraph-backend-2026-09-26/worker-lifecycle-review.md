# CodeGraph 资源链独立审查

本任务只读产品，完整阅读 `CodeGraphProcess.ts`、`resources/codegraph/worker.mjs`、`analysis/codeGraphSession.ts`，并追踪原生 withProjectContextSession 的 owner 取消与排空。仅写 ledger 探针/报告，使用 Node 22.23.2，没有修改产品或 SDK 专家拥有的正式测试，没有 build/commit。

结论：发现两个可复现 P2 取消窗口，均已由主代理修复并经同一探针验证。当前没有遗留的可确认 P1/P2。

后续宿主共享 build 的独立 repo deadline 语义复核新增一个 P2：单请求 active abort 后 worker 失败状态扩散到后续 repo，详见 `worker-recovery-review.md`。它已由主代理补充 owner 惰性恢复，原探针 GREEN，正式 SDK 测试文件在新启动参数下 22 PASS；所有已确认问题现均解决。

## 已解决问题

### P2：collect 正常返回会掩盖 owner 取消

原 `analysis/codeGraphSession.ts` 把 options.signal 只绑定到 worker；collect 内 abort owner 后若正常返回，最外层仍 resolve。`worker-review-probe.test.ts` 第一项通过真实 SDK scope 复现：abort 后返回字符串，期望 AbortError，实际没有 rejection。

主代理将 owner signal 接到原生 withProjectContextSession：execute 合并 owner/request signal，并保留 sourceReader 等运行时字段与 WeakSet 标记；collect 返回后检查 owner。SDK wrapper 传入相同 owner signal。

- RED：`worker-review-probe.log`，1 FAIL + 4 PASS。
- 修复后：原封不动的 `worker-review-green.log`，5 PASS。

### P2：collect 返回之后、accepted-work 排空期间的 owner 取消仍会发布旧结果

首个修复后，`ProjectContextService.ts` 先检查 collect 结果，再在 finally `await tail`；如果一个已接受但调用方未 await 的 source-slice 在该期间取消，query 自身 AbortError，外层却仍返回 collect 先前的值。

`worker-owner-drain-probe.test.ts` 使用真实 CodeGraph scope、真实临时源文件，以及委托 Node reader 的异步读取控制。collect 启动查询后先返回；待真正读完文件、尚未返回 reader 时 abort owner，再释放读取。没有全局 FS monkeypatch。

主代理在 `await tail` 后的 `!failed` 分支再次检查 owner，仍通过 finally dispose；原 callback 已失败时不覆盖其错误。

- RED：`worker-owner-drain-red.log`，Missing expected rejection (AbortError)。
- 修复后：`worker-owner-drain-green.log`，1 PASS。
- 当前关键位置：`ProjectContextService.ts:126–140`、`codeGraphSession.ts:65–89`。

## 通过的真实资源探针与观察限制

冻结的五项 probe 除 owner 场景，还覆盖：

1. 真实启动 timeout=1ms 后，open 拒绝 CODEGRAPH_TIMEOUT，scratch 会话目录已清空。
2. 对真实 worker 发 SIGSTOP，提交提取后取消 query；并发重复 close 返回同一 Promise，关闭完成后 PID 不存在且 scratch 为空。该探针验证 **close 完成后** 的退出与清理，不宣称 extract 的 rejection 本身已等待 cleanup。
3. accepted extraction 与正常 close 并发：提取到真实 Input 类，关闭排空并退出；宿主 CODEGRAPH_KERNEL 值保持原样。
4. collect 抛原 Error，同时对私有 runtime 父目录注入只读权限条件，最外层保留同一 callback Error；最后恢复权限并清理测试目录。这不是所有文件系统清理失败类型的穷举。

静态核对确认：启动 READY 比较实际 sdk/platform/node 版本、route 与 workerHash；结果消息绑定 request id 和输入文本 hash；SDK logger 在子进程设为 silent，stdout/stderr 使用 pipe 并转为有界 debug 诊断；父进程未修改全局环境；新 child env 排除继承的 CODEGRAPH_* 后固定 KERNEL=0。close 共享一次结束 Promise，升级终止等待真实 exit，必要时 SIGKILL，然后删私有 session 目录。

非 JS 在 session adapter 内明确走旧 producer，带诊断原因；JS 错误不回退成成功 legacy。worker 超时/取消后当前资源终止，后续不能复用未知状态；这不是自动重启策略。callback 原错误与 cleanup 错误按 primary/secondary 分离。上述 READY/IPC 结构审查没有注入伪造 READY 或任意恶意 IPC，也没有进行宿主崩溃恢复/长期 RSS 压力测试；不得把此报告扩大为这些能力已验收。

## 重跑

命令和退出码在 `symbols-checks.jsonl`。两个临时 Vitest config 只包含各自 ledger probe，未运行产品全量测试：

```text
node node_modules/vitest/vitest.mjs run --config /tmp/alembic-codegraph-backend-20260926/worker-review.config.mjs
node node_modules/vitest/vitest.mjs run --config /tmp/alembic-codegraph-backend-20260926/worker-owner-drain.config.mjs
```

最后只读采样的文件 SHA256（用于识别共享工作树期间的版本，不是提交 hash）：

```text
CodeGraphProcess.ts      6f5f208c38d88efb51b3c46d0941284053442c0f50501ac118d8792b9309d406
worker.mjs               93a286fb9da2d5251537133e4f858d5d61a92aaa0ebe4afeefca0aef84e62e9e
codeGraphSession.ts      e75fa63493120a0511c21b22a807c92fceaf4a304270fa090be9fa0c8c6934c7
ProjectContextService.ts 40a93cb13ef9703480204f84d6062dc6d886f589bb0293a51d07576b6becba91
```

限定结束时 `git diff --check` 通过。正式回归迁入和最终组合门禁由主代理 / SDK 测试审查者继续整合，本任务不再编辑。
