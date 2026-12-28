# CodeGraph 同步读取桥接：输入与生命周期边界

本调查承接用户确认的主线优化，仅审查 Core `991b1f6` 的真实捕获与 Replay 链。子代理未修改产品、正式测试、SDK、build 或提交。当前 Wakeflow 活动索引仍为旧 August demand，本次不接管其状态。调查对象是 `CapturedCodeGraphCalls`、`CodeGraphProjectContract`、`CodeGraphProcess`、`ProjectInputSnapshot`、`CodeGraphGitInput`、`resources/codegraph/{worker,project-analysis,frozen-io}.mjs`，以及上一轮 `codegraph-scale-2026-09-26/closure-cost-review.md`。

## 结论

同步 SDK 调用必须在真实 reader 观察完成前停在调用点。这样同一有效图可以继续使用，首次 `stat/readFile` 就得到实际事实或已记录的实际不存在；不会把缺口异常塞入 SDK 的配置缓存、框架探测或 unresolved queue。它比“吞掉未知输入，完成一图，再补齐重建”更接近 SDK 原本的同步文件读取语义。

无需修改公共 `ProjectSourceReader`、V1 snapshot、DTO 或文件流接口。一次项目请求仍带入一份完整初始读集，随后只传新增读取的单项结果。持久化、闭包 hash、终态 freshness、Replay 的记录校验仍归现有 reader。

## 最小私有协议

现有父进程的 `project` 请求 id 作为桥会话身份。每个同步输入请求增加严格递增的序号，并携带已有 `CodeGraphInputRequest`：operation、相对于 logicalRoot 的路径、Git 参数。一个项目只有一个在途输入请求；序号/请求 id 不匹配、重复终态响应、响应无所属 project、上一项目的迟到响应均为协议错误。

推荐成功响应只包含与 operation 对应的值：

| operation | 通过既有 reader 得到 | 桥上发送 | child 中应用 |
| --- | --- | --- | --- |
| file | `readFile` 的字节副本 | 单项 bytes 或 Base64 | 缓存 bytes/hash，再返回指定 encoding |
| directory | `readDirectory` 的有序条目 | `name/kind` 数组，顺序不变 | 构造现有 Dirent 形状 |
| stat | `stat` | `kind/mode/size` | 现有 kind predicates、mtime=0 |
| realpath | `realpath` | 接受 roots 内的位置或仅本协议的 logical 路径 | 按 physicalRoot 重投影，不能返回宿主路径给 SDK |
| git | `readCodeGraphGitInput` | 原有解码观察 | 保持 status/stdout/stderr/root 语义，root 重投影 |

父 handler 先检查 relativePath 对应的绝对路径处于捕获 roots 且不属于 CodeGraph runtime，再执行 reader。Git 仍走原有精确只读白名单。不能直接用父 fs、worker fs、全局 Git 或新建 live reader 兜底，也不能靠 child 猜测 config、目录、realpath 或不存在。

直接序列化 reader 的返回值足够；reader 内部已经记录同一事实，后续 `snapshot()` 会取得它。不要为了单项响应再次导出、排序、hash、Base64 或 clone 全 snapshot。若增加“已记录单项导出”能力，应仍是内置 reader 的私有 capability，而非扩大公共 reader contract。源清单始终来自 Foundation 声明，不由桥读取结果推导。

同步等待不能依赖同一 child JS event loop 的 `message` callback，否则 SDK 阻塞会造成死锁。可采用独立的有帧界的请求/响应通道；具体传输必须验证分片、长响应、channel EOF、父进程退出和取消。协议有界即可，无需给每个事实附加一套平行公共认证 API。

## 普通不存在与控制错误

仅 `ENOENT/ENOTDIR` 可以成为普通 negative 响应，且必须是在真实 reader 调用后、取消检查和 `reader.assertComplete()` 都通过时。这样 `existsSync` 可以返回 false，read/stat 可抛对应 captured 错误，SDK 按原逻辑处理。

`PROJECT_SOURCE_INPUT_UNCAPTURED`、`PROJECT_SOURCE_INPUT_DRIFT`、取消、EACCES、UNKNOWN、越界、未知操作、读取预算、传输损坏或 reader incomplete 都不是“文件不存在”。父端保存原错误并使整个项目请求失败；child 也须锁存 terminal 状态，即使 SDK catch 该错误仍禁止返回 ready。不要把任意 Error 的 code 串当可接受 negative。

已有 Recording 在非 missing outcome 上锁存失败，Replay 在未捕获读取上锁存失败。这两层仍是最终权威；桥不能解除它们。`unavailable` 与 AbortError 的区别也应保持：owner/request 取消向外传播，普通分析故障可走原 file-flow unavailable。

## 生命周期与完整性

1. handler 只绑定当前 pending 项目的 reader、roots、rootId、runtimeRoot 和 signal。不能使用“当前项目”全局变量，也不能把上一个项目的 handler 留给单文件 extract。
2. 输入读取受当前项目及 worker 生命周期 signal 约束。超时、owner abort、request abort、channel failure、force close 时，终止 child，并取消在途父读取。读取不能取消的 delegate 即使稍后返回，也不得向已结束会话发响应或恢复完成状态。
3. 父 handler await 后再次检查 pending 身份、信号和 reader 完整性；只在仍属于同一项目时发响应。这样真实 Git/FS 延迟结果不会串给下一个重开的 worker。
4. 成功结果只能在没有在途输入处理、child audit 没有 terminal failure、父 reader 完整性检查通过时接受。初始 sourceHash 仍绑定该项目输入；动态事实通过同 reader 进入最终 artifact 的完整输入闭包，不能只用最初 hash 冒充最终闭包 hash。
5. 任何 bridge 错误都不能复用当前部分图；统一 close，等待真实 exit，再删私有目录。下一次健康请求可按已有 sibling cancellation 规则重开一次，不能继续已失败图。
6. `io.finish()` 必须在所有结束路径执行并解除 active；SDK close 失败、协议异常、索引异常也不能让下一次请求继承读集。父进程强制 kill 后仍由父目录清理兜底。

Replay 的独立重算要求不变：新 Replay reader / 新 project cache / 新真实 SDK 图。Replay 缺少一项记录时 bridge 只能调用 Replay 并失败；不能拿此前 Recording 的 pending graph、host fs、磁盘 SDK cache 或旧结果完成。删源后完整 Replay 成功与删掉一条 negative 后失败应都由真正 SDK 路径证明。

## 预算语义：不能声称完全等价

旧实现是最多 64 次完整 SDK 尝试，每次尝试缺口集合最多 4096，且每次 worker 请求有 30 秒 deadline；父 reader 补齐处于 worker deadline 之外。它不是一个平坦的 262144 请求预算，也不是最大 64 个支持输入。

桥接后一次完整尝试即可完成，64 次重建的上限自然不再消耗；不能给同步调用虚构 64 个逻辑批次，也不能把 `64 × 4096` 作为新单图的无限放大许可。最简单的保守方案是保留每图 4096 个去重 support request 的上限，超过即明确 unavailable；这相对于旧多轮总容量是收紧，审查和产品文档应明确，而不能写“容量完全相同”。同一个 operation/path/Git args 的重复 SDK 读取应命中已返回事实，不重复耗用动态请求预算。

source catalog 2000 文件、32 MiB 仍在原位置执行。桥的帧大小或累计输入字节上限若新增，也是新的保守限制，需说明对应目的，不能静默丢内容、截断目录或输出。

新桥如果仍保留整项 30 秒 deadline，父 reader IO 也会计入，较旧版本更严格。推荐保留有限 deadline 并明确此变化；若要区分 SDK 计算与等待，必须定义独立有限的总时限/读取时限，不能收到一条输入请求就重置期限从而无界延长。

## 建议验证问题

- 原 extends/alias fixture：真实 SDK `indexFiles` 从多轮重建降为一次，输出与前版一致，snapshot/输入传输不再随缺口轮次反复复制。
- 正常 negative 与 Replay 缺口：完整捕获后删源 Replay 成功；删除一条曾经返回 ENOENT 的记录后失败，SDK 吞错也不能 ready。
- 同步 transport：响应分片、多于 socket 缓冲区的配置内容、EOF、错 id、迟到响应、reader reject 都不会死锁或假完成。
- 在真实 parent reader 等待期间 abort/timeout：真实 child 退出、runtime scratch 清理；下一健康项目重新计算且不接受前一 callback。
- source roots/aliases、同路径多 repo、父级 tsconfig、Git root 重绑定、runtimeRoot 位于源码树内仍遵守原边界。
- 4096 限制用可控 probe 证明在 SDK catch 情况下仍终止；不要为这个上限生成昂贵正式整仓测试。保留现有关键真实 SDK 集成，不建立仅镜像实现的重复测试文件。

本文件是设计输入，尚不是产品完成或验收结论。根线程实现后需复核实际代码与测量结果；后续审查应明确哪些限制因保守协议改变，以及外层 Main/Plugin 是否继续从原 capture 入口获得结果。
