# 输入闭包独立集成审查

只读审查 Core 当前工作树及 Main/Plugin 真实包装。未修改产品文件、运行构建或提交。仅新增本 ledger 内 probe/日志；主线程及其它 agent 的并行修改保持原状。

## 已复现、已移交的两个 P2

主线程已将 IIC-1/IIC-2 移交 reader 实现负责人，统一处理父 signal、调用方 signal、configuration 检查及 bound reader 出口。以下保留独立复现证据；本报告没有把尚未独立复验的修复标为通过。

### IIC-1：reader 自身的取消被 source-slice 误报为 scope 不存在

位置：`src/service/project-context/sourceSlice/fileAccess.ts:240`，`readRealpath` 的 catch 返回 undefined，未保留 reader 抛出的 AbortError。外层只检查 `input.signal`，无法观察 reader 自身绑定的 signal。

真实入口：`withProjectContextSession(session => session.execute(sourceSliceRequest), { sourceReader: bindProjectSourceReader(nodeProjectSourceReader, abortedSignal) })`。源码文件和项目目录真实存在，reader 使用正式 Node 实现，未注入伪造事实。

实际：没有抛错；返回 `errors[0].code = invalid-scope`、`data.available = false`。预期保留 AbortError。影响是在只通过 reader 绑定取消、没有重复把相同 signal 放入 execute controls 时，取消被解释成错误的项目状态。

最小建议：readRealpath 等吞读错 helper 应先重抛 reader 的 AbortError，再保留既有不存在/权限等普通错误整形。SourceSlice 主读取 catch 与 fileFlow isFile 有相同控制错误语义需要核对；本 probe 直接证实的是 readRealpath 路径，不把其它路径写成已复现。

### IIC-2：可选 signal 的 undefined 覆盖 reader 已绑定的取消

位置：`src/infrastructure/io/ProjectSourceReader.ts:107`，四个方法使用 `{ signal, ...options }`。

真实入口：对已绑定 abortedSignal 的正式 reader 执行 `readFile(realPath, { signal: undefined })`。

实际：读取到 24 字节，没有 AbortError。调用方通常把可选变量写成 `{ signal: input.signal }`，undefined 不应清除 reader 的既有绑定。

最小建议：保留明确提供的新 signal；缺省或 undefined 时沿用绑定 signal。四个方法应使用相同合并规则，不只修 readFile。

## 已验证为正常的链路

独立 probe 的两个正向控制：

- 首次 recording read 在途取消后，同一公开 analysis session 的后续未取消查询正常读取文件，真实 read 调用次数为 2，snapshot 可以完成。原先怀疑的取消缓存污染在运行时版本没有复现，不列为缺陷。
- 同一 analysis session 依次使用 record A、record B、replay A，真实 AST 输出分别为 `ViewA`、`ViewB`、`ViewA`。说明当前 FileAnalysisSession 没有拿 record 的缓存替代 replay，也没有跨 reader 串用源码/提取结果。

静态调用链复核：

- capture 先捕获 inventory 字节，再通过 createInputCapture seed；request 执行与全量 replay 均传入指定 reader。replay outcome hash 必须与记录结果一致，并保留末端支持输入 verify 和原 source fence。
- inputClosureHash 同时进入 facts/manifest/source vector 绑定；verifier 检查这些可选平面原子存在、hash 对应及 replayOutputHash 与 requestOutcomes 一致；closure 的字节由原 chunk 池恢复验证。
- ProjectContextService 只给实际内置装配授予 reader-aware 标记。旧自定义 HostPorts 无新 hook，或 NodePorts 的自定义 executor 未声明能力，继续使用 legacy capture，而不是自动宣称闭包。
- sourceSlice、fileSymbols、fileFlow、module、moduleLayers、map/anchorRange 内嵌调用继续传同一执行 context。检查的叶子/组合路径没有残留直接 fs 读取；fileFlow 的导入存在性、module 目录枚举也已走 reader。
- repo/space 的 scope 读取使用配置 reader helper；全局 WorkspaceResolver/preference 的 live loader 被放在 readConfiguration 内。

以上是对当前改动的限定审查，不等于全库、所有外部自定义 port 或完整平台语法验收。

## Main / Plugin 真实接线

- Main `lib/project-facts/CertifiedProjectFactsRuntime.ts:228` 已使用 withProjectContextSession，并在 239 行直接创建 NodePorts(projectContext)。没有再封装端口对象，能消费类上的 createInputCapture。
- Plugin `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:96/107` 也已建立 session/NodePorts，但 235 行 createPluginFoundationPorts 的返回对象只转发旧五个方法，缺少 createInputCapture；executeRequest 原样传 input，所以 sourceReader 参数本身不会在该层丢失。
- Plugin `lib/project-facts/PluginCertifiedProjectFactsRuntime.ts:421` 的 live probe 仍只用 entries 重算 source vector；新 artifact 的 vector 包含 inputClosureHash。补 hook 时必须一起处理新鲜度协议，否则未改源码也会 source-vector-mismatch。

这两处已通知主线程，主线程已安排 Core observeInputClosureHash + Plugin 转发/新鲜度重算，不重复归为新待分派范围。不能只复制 artifact 的旧 closureHash 到 observed vector；需先重读支持输入和配置，避免掩盖 manifest/目录变化。

主线程另已对 withProjectContextSession finally 覆盖原 capture drift 异常完成正式 RED → GREEN（主线程报告）；本轮没有重复探针或把它算作自己的新发现。live probe 的软链接 root 统一 realpath 也由主线程继续验证。

## 可运行证据

Node 22.23.2，cwd Core：

```sh
node --disable-warning=ExperimentalWarning ../wakeflow-ledger/AlembicCore/source-input-closure-2026-09-21/independent-cancellation-probe.mjs
```

- `independent-cancellation-red.log`：最初三个场景，两项失败、一项正常。
- `independent-reader-review.log`：增加 reader/AST 身份隔离正向控制后，两项失败、两项正常。
- probe 只用临时源码目录，最终删除；首次在途取消场景仅控制 delegate 的第一次等待/取消，后继及其它读取都委托正式 Node reader。

当前审查结论：两个 P2 已有明确实现负责人；本次所读其余 Core 集成部分未发现新的 P1/P2。独立审查范围已冻结，没有等待外层接线完成或扩展新范围；最终修复验证、全量门禁及提交由主线程负责。
