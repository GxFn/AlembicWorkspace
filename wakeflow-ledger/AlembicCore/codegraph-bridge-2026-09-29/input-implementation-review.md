# 按需输入桥实现独立复核

复核对象为 Core `991b1f6` 上当前工作树的 `CodeGraphProcess`、`CodeGraphInputChannel`、`CodeGraphProjectContract`、`CapturedCodeGraphCalls`、`withCodeGraphAnalysis`，以及 worker/frozen-io/project-analysis/input-bridge 资源。子代理只读产品和正式测试；独立探针只写本 ledger、自建临时项目和 Node runtime scratch，未 build、修改产品或提交。

## 结论

本次输入边界复核没有发现阻断级的 reader 完整性、普通 negative 分类或取消后迟到回调缺陷。实现真正挂起 SDK 当前同步读取，父端完成已绑定 reader 观察后才送回；只发送单项事实，不因补齐一个输入重新导出全 snapshot。初始成功读集与新增结果在 child 的查找逻辑有明确区分：初始 file 是 blob hash，新增 file 是 Base64；初始 realpath 是 portable location，新增 realpath 是当前 logical 路径，两者均转换为私有 physical 路径。

以上不是整个特性验收结论；SDK 规模收益、完整 Core/外层/安装包验证由根线程完成。Windows 运输行为未在本机实测，不据此宣称平台覆盖完成。

## 已检查的控制链

- 当前项目 id、严格递增序号和 `active` 状态共同约束输入处理；另一个项目、重复序号、已有在途输入时的新请求均终止 worker。
- `CapturedCodeGraphCalls.readInput` 从同一 reader 执行读取；catch 先检查取消和 `assertComplete`，只把文件操作的 ENOENT/ENOTDIR 交给 SDK。Git 程序自身缺失不是普通 negative。
- `CodeGraphProcess.receiveInput` 在父读取 await 后再次确认 pending 身份与 controller；取消或 worker 故障后到达的值只丢弃，不发送到重开的 worker。reader 抛出的控制错误保留原 Error，而非重新包装为 ENOENT。
- `cleanup` 取消在途读取 controller；stop 先 reject pending，再破坏通道、终止 child，close 等待真实 exit 后删除 scratch。
- ready 不能在父读取 active 时被接受；`prepare` 完成后仍执行 reader 完整性检查，项目结果进入缓存前保持原信任边界。
- 父端计时 pause 从 remaining 减去已耗时间，resume 使用剩余值，没有每项读取重置 30 秒；专用 fd 的原生读写在安装 frozen-io 前捕获，没有开放 SDK 的一般 fd 能力。
- 新 input-bridge 纳入双方 projectWorkerHash，策略版本为 v6。Replay 仍新建真实图，没有复用 Recording 图或持久化结果。

## 独立真实生产链探针

命令记录在 `checks.jsonl`，脚本为 `input-lifecycle-review.mjs`，结果为 `input-lifecycle-review.json`。使用 Node 22.23.2、当前源码经 Vite 内存转译、真实 Foundation capture、原 CodeGraphProcess/worker/SDK；只在 analyzeProject 的父输入回调外侧延迟已经读到的真实 outcome。两个自建项目各含真实 entry 导入 dep 调用。所有临时源码、runtime 及转译缓存均在 finally 删除，正常 session 结束时也断言 CodeGraph session 目录为空。

1. **父 IO 暂停不会误耗 SDK deadline。** timeout 设为 1200 ms，第一次真实 outcome 延迟 1800 ms 后返回。查询实际约 1925 ms，仍无错误并正确绑定 dep.ts。它证明这个具体等待不计入 SDK deadline；没有把一次 wall-clock 观察当稳定性能指标。
2. **已取得 outcome 的迟到回调不会污染下一图。** 先取得一次真实 reader outcome，再故意延后返回；取消 query 后确认 AbortError、真实 child PID 已退出。随后在相同健康 session、相同 frozen reader 上重新查询成功绑定，再释放旧回调，重复结果保持相等，reader 完整。项目请求总计 2 次，不发生额外重建。

这两个探针均 PASS，日志见 `input-lifecycle-review.log`。正式回归中的负向记录删除、完整离线 Replay 等由根线程提供；本子代理没有重复跑全部测试或构建。

## 预算兼容判断

根线程实施计划已明确采用每图 `64 × 4096 = 262144` 个去重动态请求作为旧最大累计上界，取消旧“最多 64 轮且每轮最多 4096”的两维准入。这个决定取代前一份设计输入中的保守 4096 单图建议。

当前代码与该计划一致：请求以完整 CodeGraphInputRequest 的 JSON 身份去重，超出累计上限终止进程；没有把总容量描述为精确等价的旧预算。部分以前单批缺口超过 4096 的输入现在可能继续执行，这是需要在最终产品说明中保留的行为差异。源码 2000 文件/32 MiB、公开查询预算保持原值。SDK 的剩余计算时限暂停父 IO，不重置；父 reader 的不可取消挂起仍需要 owner/request 取消打断进程，与旧 reader 补齐阶段的无单独 FS deadline 行为一致。

一处非阻断文案清理已通知根线程：`CapturedCodeGraphCalls` 元数据缓存注释仍写“prepare 每轮重新 snapshot”，应改为当前单次初始视图和按需 reader 补齐的实际职责。
