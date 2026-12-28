# 消费点优化落盘后的只读复核

范围为基线 `a83c269` 之上的 `CapturedCodeGraphCalls` catalog/root descriptor缓存，以及 `NodeProjectContextFoundationHostPorts.observeInputClosureHash` 的 prior Replay复用。只读产品 diff与新增正式回归；复用 ledger真实探针。并行新增的 `CapturedCodeGraphIndex` / `FileSyntaxEvidence` 全部行为不属于本次独立审查结论。

结论：本切片没有发现 P1/P2。已实现的边界符合前一份审查建议：

- descriptor按原 reader identity隔离，只保留roots和已声明sourceFiles，未保存完整snapshot或blobs；record/replay身份仍分开。
- 无catalog时直接返回且不写缓存，Recording之后首次声明仍可启用；`[]`为已声明空清单，不被当成缺省。
- 命中前检查当前context取消并执行原reader的assertComplete；非法变更catalog会锁存失败，不能凭命中返回成功。
- prepare保留每轮fresh snapshot；支持读取增长没有被descriptor缓存封住。失败/取消仍删除该rootId的prepared Promise。
- 每次请求仍通知所有实际source版本，返回目标仍按当前root/repo/sourceFolder投影。
- prior Replay仅在本次freshness第一次Git分支惰性建立，后续Git共用。无Git不新增实例，不跨调用保存closure/root绑定。输入hydrate与输出freeze两个验证边界保留，真实Git执行仍使用本次signal。
- 本轮未改ProjectInputSnapshot原有clone、hash、alias、location规则，不引入全reader root索引。

读取的正式回归包括：命中不再export blobs且source receipts完整；首次无catalog后晚声明可用；缓存就绪后catalog非法变更仍拒绝。这些正式测试由主线程运行，本报告不将其运行结果计入自己的probe数量。

## 独立复验

保留 `input-cost.probe.test.mjs` 与 `input-cost-baseline.log` 原样；另复制为 `input-cost-optimized.probe.test.mjs`，仅将snapshot命中计数从1改为0、Replay计数从G+2改为3。原业务输出/目标和closure hash断言未改。

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-scale-2026-09-26/input-cost-optimized.probe.config.mts -t counts --reporter=verbose
```

结果 **2 PASS**；未运行的8MiB微基准被测试名称过滤，Vitest显示为1 skipped（不是产品skip）。日志 `input-cost-optimized.log`：

| 实际入口 | 基线 | 优化后 | 保留的语义断言 |
| --- | --- | --- | --- |
| 真实SDK + 同reader第二次file-flow | snapshot 1、SDK项目分析0 | snapshot **0**、SDK项目分析**0** | 输出严格相等，目标仍为dep.ts的target |
| NodePorts实际capture + 4条真实Git + freshness | Replay构造6 | Replay构造**3** | 新旧closure hash严格相等 |

计数是确定证据；本次Git总耗时反而受进程调度等噪声影响更高，因此不据两次小样本时间宣称总体加速百分比。

未修改产品/正式测试，未构建、未提交。只写ledger复验材料并执行 `git diff --check`；最终正式组合验证由主线程负责。
