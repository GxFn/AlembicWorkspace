# 共享 owner 内的请求取消恢复

状态：P2 已由主代理实现并通过原探针复核，正式回归已按追加授权落盘且冻结。最初任务只读产品；后续仅追加 `test/CodeGraphProjectContext.test.ts` 两项测试，没有修改产品、构建或提交。该问题的业务依据来自宿主实际共享 build：每个 repo 有独立 deadline，单 repo 取消不等于整个 owner 取消。

## P2：一个 active query 的取消会扩散到后续 repo

`CodeGraphProcess.extractAccepted` 在请求 signal abort 时执行 `fail(AbortError)` 并终止 worker，随后 `extract` 每次都会重新抛出锁存的 failure。停止正在同步 SDK 提取的进程是合理资源行为，问题在 `withCodeGraphProjectContextSession` 整个 owner 生命周期只捕获一个 const worker；callback catch 该请求失败后继续处理下一 repo，也仍使用已终止的对象。

独立真实入口 probe：

1. 打开真实 withCodeGraphProjectContextSession，owner signal 保持未取消。
2. 读取真实 first.ts，经原生 AST 检查后进入真实 worker.extract；只在测试时序点对该实际 PID 发 SIGSTOP，使提取确定仍在进行。原 IPC、取消、退出与后续提取代码均未替换。
3. 取消首个 request signal；callback 捕获到 AbortError，并确认 owner.signal.aborted 为 false。
4. callback 立即查询真实 second.ts，期望得到 Second 声明；实际再次抛出相同的 `AbortError: first repo deadline elapsed`。
5. finally 等待所有真实 worker 关闭并清理 fixture；没有遗留停止的进程。

证据：`worker-recovery-probe.test.ts`、`worker-recovery-red.log`，Node 22.23.2，1 FAIL。错误创建栈位于 CodeGraphProcess 的首请求 abort handler，第二次查询复用了这个 Error；探针中的首请求 catch / owner 未取消断言已经通过。

可重跑命令：

```text
node node_modules/vitest/vitest.mjs run --config /tmp/alembic-codegraph-backend-20260926/worker-recovery.config.mjs
```

临时 config 仅包含本 ledger probe，开启 globals、串行执行、20s testTimeout。命令结果记于 `symbols-checks.jsonl`。测试对 CodeGraphProcess.open / extract 的 spy 只是获取真实 PID 和控制首请求时序；仍委托原实现和真实 SDK，不用 fake extraction result 或替代 worker。

## 最小修复意见

同意由 session owner 管理 worker 的退休与惰性重建，不改变低层 active abort 必须终止未知状态进程的政策。

- 当前请求保留原 AbortError / typed unavailable；不能自动重试该文件并把 deadline 或 SDK 错误隐藏成成功。
- owner signal 未取消时，将终止的 worker 退休，等待其 close 完成，下一次需要 JS 提取时惰性 open；非 JS 的明确 legacy 路径无需为了恢复而启动 worker。
- 重建使用最初 owner options，不能把首请求已取消的 signal 当成新 worker owner signal。open 前、等待旧 close 后、新 open 后检查 owner；全 owner 取消绝不重开。
- 共享一个进行中的 reopen Promise，避免未来并行消费者打开多份进程；最终 owner close 排空并关闭当前或正在重建的资源。旧 close 失败不能被当成已安全释放。
- 将新 worker.engineHash 与该 scope 最初接受的 engineHash 严格比较，变更时关闭新实例并明确失败，不能在一次 certified scope 中静默换 engine/config 身份。原 callback runtime identity 不随重建偷偷改写。
- 区分已接受但尚未 IPC 的 queued cancellation 与真正终止的 worker。前者当前低层不锁存失败，必要时可保留健康资源；至少不要让自动重建策略把未失败的并发请求一起杀掉。

建议正式验收沿用本探针的真实时序，检查第二请求成功、旧 PID 已退出、新 PID 不同、engineHash 不变及作用域退出后 scratch 为空；另保留 owner abort 不重开、SDK 失败当前文件明确 unavailable / 后续文件可继续、engineHash 不符拒绝三条边界。相关正式测试由主代理与 SDK 测试维护者实现。

## 已落地与最后验证

主代理已将 worker 改为 owner 管理的可退休资源：等待旧 close，再共享 opening Promise 惰性重开并校验初始 engineHash。当前请求自身取消不重试；只有自身 signal 未取消、被另一请求取消连带失败的请求，允许一次有诊断的重试。

- `worker-recovery-green.log`：原先冻结的真实恢复 probe 1 PASS。
- 正式 `CodeGraphProjectContext.test.ts:455` 起新增健康 owner 恢复 case，复用原 fixture，POSIX SIGSTOP 在 win32 使用 skipIf；断言真实 Second 符号、新旧 PID 不同、旧 PID 退出、新 engineHash 与最初 runtime 一致、作用域关闭后所有 PID 退出且 scratch 为空。
- 同文件 `:541` 起新增 final worker.close 期间的 owner 取消 case；只控制真实 close 的取消时机，callback 已返回也不得发布成功，最后检查 PID 与 scratch。
- `worker-recovery-formal-green.log`：新增两项 2 PASS / 原 20 项 skip。
- `worker-recovery-formal-suite.log`：原 20 项全部保留，SDK 文件 22 PASS。
- 主代理随后按官方 SDK 嵌入要求调整 `--liftoff-only` 与条件 `--experimental-sqlite` 并绑定到 READY 身份；收到冻结通知后，新 Vitest 进程的 `worker-recovery-formal-final.log` 再次 22 PASS。
- `worker-recovery-test-biome.log` 与限定 `git diff --check` 通过。

该测试文件现已冻结并移交主代理。当前已确认 P2 全部解决，无新的未解决 P1/P2；这不代替主代理的完整 Core/宿主组合门禁。
