# fd4 接线只读复核 — 2026-09-29

审查范围：`resources/codegraph/input-bridge.mjs`、`CodeGraphInputChannel`、`CodeGraphProcess` 输入和进程生命周期，及 `frozen-io` 的 bridge failure 闩锁。相应文件 hash 在 `transport-review-probe/reviewed-hashes.json`。没有修改产品、正式测试、SDK 或构建；没有 commit，本子任务授权范围仅调查及临时 probe。

本轮没有发现需要修复的确定性运输缺陷。请求按项目 id + 单调 sequence 匹配当前 pending，输入同时只可有一条；收到 reader 结果后再次校验 pending 对象身份及 AbortSignal，避免取消后的迟到值回到另一请求。reader 等待暂停 SDK 剩余计时，而非重置；最终 reply 序列化/传输仍计入剩余计时。close(force) 先销毁 fd 再 kill，现有退出等待与目录清理保留。普通 close 会排空已接受工作，故取消必须继续使用 force 路径。

## 实际模块探针

Node 22.23.2 / macOS arm64，共 14 项通过。没有构建 Core；TS channel 直接由 Node 的 transform-types 与临时路径解析 loader 加载。probe 可从 ledger 复制到临时目录再运行，给参数传 Core 对应源码路径。

- `node --experimental-transform-types --experimental-loader ./resolve.mjs ./channel.mjs <Core>/src/infrastructure/analysis/CodeGraphInputChannel.ts`：6 项。逐字节 Unicode 请求、15,000,065 字节响应、空请求帧、超过 1 MiB 请求帧、坏 JSON、截断请求 EOF，以及写 callback 错误被观察。其中正常请求与大响应合为一项。
- `node ./resource.mjs <Core>/resources/codegraph/input-bridge.mjs`：8 项。真实桥接模块 15,000,000 字节响应 hash 一致；错误 project/sequence、空帧、坏 JSON、header/body 截断、请求超限均失败。同一个 bridge 再调用抛出完全同一个 Error 实例，并且没有发第二条请求。
- resource child 在导入实际 bridge 后覆盖 `fs.readSync/writeSync` 并执行 `syncBuiltinESMExports`；正常通信仍成功，证明安装 frozen-io 前保留的普通函数引用有效。

原始输出：`transport-review-probe/channel-results.json`、`resource-results.json`。probe 的 transient loader 警告来自 Node 实验功能，仅用于免构建读取实际 TS 模块，不是产品运行选项。

## 边界判断

write callback 与 stream error 可就同一次写失败通知两次；当前 Process 的 fail/close 是幂等的，因此没有据此建议增加去重层。父端响应无额外固定容量上限，符合本轮保留已有输入预算的决定；不是面向不可信远端的通用协议，不能把 4 字节长度能力宣称为可安全处理 4 GiB 输入。请求缓冲采用 concat，但单帧 1 MiB 上界明确，正常 child 按连续 frame 写入；本轮不建议为理论碎片另加队列抽象。

正式取消、迟到 reader、计算剩余预算、真实 SDK 与离线 replay 仍由根代理运行；本记录不替代这些生产链验证。Windows/Linux 仍仅有上一份运输调查的官方源码依据，没有实机执行结论。
