# CodeGraph 同步读取桥接运输调查 — 2026-09-29

本记录是根代理实现前的有界技术建议；未修改 Core 产品、正式测试、SDK、构建产物或 Git。No-commit 原因：本子任务只允许临时 probe 与审查证据。范围限本地 Node 22.23.2、macOS arm64、合成输入，不索引用户项目。

## 结论

推荐先采用现有独立 child 加额外 `stdio[4] = 'pipe'`，用 `fs.readSync` / `fs.writeSync` 双向同步字节分帧；父进程继续异步调用 `ProjectSourceReader`。它保留当前 SDK 运行环境与进程 flags，无需把 SDK 移入另一线程。Node 22 源码显示 pipe 双向可读写，Unix 使用 socketpair，Windows 为 child 建立可继承 CRT fd 的 pipe pair。Windows 支持是源码推断，本机没有 Windows/Linux 实机结果。[Node process_wrap](https://github.com/nodejs/node/blob/v22.15.0/src/process_wrap.cc#L151-L160)、[Unix stdio](https://github.com/nodejs/node/blob/v22.15.0/deps/uv/src/unix/process.c#L188-L203)、[Windows stdio](https://github.com/nodejs/node/blob/v22.15.0/deps/uv/src/win/process-stdio.c#L231-L252)。

普通 pipe 的 child 端可同步阻塞。本机所有读写 `EAGAIN = 0`；Windows 源码仅在 overlapped / IPC 配置下给 child handle 设置异步 flag。因此短 `Atomics.wait` 只能作为遇到 EAGAIN 的防御分支，不能承担主要等待与超时语义；父进程的现有 watchdog、取消 kill、exit 等待必须保留。[Windows pipe flags](https://github.com/nodejs/node/blob/v22.15.0/deps/uv/src/win/pipe.c#L394-L429)。

备选 child 内 SDK Worker + MessagePort/SAB 也成功：child 主线程负责父子 IPC，SDK Worker 用 `receiveMessageOnPort` 和原子序列号同步等待响应。它能在等待中准确接收取消/父 IPC 断开，但引入 SDK 线程上下文迁移及另一层调度；本任务没有验证真实 SDK 在线程内的兼容性。Worker 默认继承 child flags，不能显式把 V8 flags 写入 Worker `execArgv`。[Node Worker 选项](https://nodejs.org/download/release/v22.15.0/docs/api/worker_threads.html#new-workerfilename-options)、[继承实现](https://github.com/nodejs/node/blob/v22.15.0/src/node_worker.cc#L650-L668)。

## 已运行证据

执行：在 Node 22.23.2 环境运行 `node transport-probe/run.mjs`，退出码 0，9 项检查通过。可复制整个 `transport-probe` 到任意临时目录重跑，不依赖 npm 包。原始结果在 `transport-probe/results.json`。

| 运输 | 实际检查 | 结果 |
| --- | --- | --- |
| 额外 fd | 5,500,082 字节请求 + 8,500,058 字节响应；Unicode、换行、NUL；524 次不等长分片；父端 35 次 backpressure | 两次内容 hash 完全一致 |
| 额外 fd | 截断 header、截断 body、干净 EOF、超过最大帧 | 明确 BRIDGE_EOF / BRIDGE_TOO_LARGE，无成功值 |
| 额外 fd | 同步等待中父进程取消 | SIGTERM 退出 |
| child 内 Worker | 同一大包及 Unicode/NUL 输入 | 内容 hash 一致，继承 max-old-space-size=512 / liftoff-only |
| child 内 Worker | 父 IPC 断开、取消通知 | 明确 BRIDGE_EOF / BRIDGE_ABORTED |

耗时只能证明探针及时退出；两条通路都有人工 20ms reader 延迟，而 fd 路主动制造碎片，不能据此宣布性能胜负。

## 接入要求

- 请求、响应都走额外 fd；不要向 Node IPC fd 直接 read/write，也不要依赖 `process.send` 大请求排队后立即阻塞 child event loop。官方只支持通过 send API 使用 IPC fd。[child_process stdio](https://nodejs.org/download/release/v22.15.0/docs/api/child_process.html#optionsstdio)。
- 帧头按字节数计、最大值先检查、分片读写循环、单条在途请求，并验证 project/request id。正式最大值应按现有 source/IPC 预算制定，probe 的 16 MiB 只是探针边界，不是产品建议。
- 父进程取消/close 同时结束 bridge stream，保留 kill 与真实 exit 等待；child 阻塞期间无法执行普通 disconnect / AbortSignal 回调。EOF、短帧、JSON 损坏、id 错配必须终止当前分析，不得变为 ENOENT。已捕获的真实负观察才可还原 ENOENT/ENOTDIR。
- bridge 初始化时在 `installFrozenIO` 之前把原始 readSync/writeSync 保存为普通局部函数。ESM named import 是 live binding，现有 `syncBuiltinESMExports` 会更新它；必须另存函数值，不能为了桥接而把任意 numeric fd 加入 SDK 读写白名单。
- 父端数据解析应使用有上限的增量队列，避免每个 chunk 全量 Buffer.concat；大消息等待 drain 时处理 stream error / close，不能遗留 pending promise。
- Reader 支持记录/重放、root 归一化、源/控制输入边界与 sticky failure；运输只传 request/observation，不能引入真实文件系统旁路。SDK 即使捕获异常，父/child 仍需记录 fatal，最终不得返回成功图。

## 未证明事项

未运行真实 SDK、Windows/Linux、reader 记录重放、SDK 吞错后的 sticky failure、父进程意外崩溃清理；这些属于根实现后的针对性验证。纯运输层没有业务成功结论。建议根保持同步 fd 窄实现，先跑一条 SDK captured → reader → response → 同轮继续 → 删除源码离线重放，再扩到取消/大输入。
