# 验证记录（2026-10-22）

本次验证仅使用本地依赖、mock provider与受控临时fixture。实际Node24.19.0/npm11.17.0；不是CI Node22环境。完整机器结果见[verification.json](verification.json)，入场hash见[inventory.json](inventory.json)。

## 执行结果

| 检查 | 结果与范围 |
| --- | --- |
| `npm run build` | 入场、差异及最终定向检查前均exit 0；写本仓ignored dist，不修改源码 |
| 静态门禁12项 | 全部exit 0：lint、agent-import-boundary、public-api-boundary、core-import-boundary、space-edges、layer-contract、doctrine、naming、implicit-keys、provider-neutral-kernel、retired-symbols、validation-floor |
| public imports | 15入口可导入、11禁止深入口拒绝 |
| public signatures | 15出口、451运行时绑定名/种类一致；不代表完整TS函数签名ABI检查 |
| strict consumer | 相邻Main公共包环境中运行：17绑定、7禁止入口、类型resolved、continuity=true、26非法capture与11fault全拒绝；临时fixture真实Core/ledger/签名验证，无真实模型 |
| 入场`npm test` | 186文件：183通过/3失败；7583实例：7562通过/13失败/7预期失败/1跳过；385.22秒 |
| 原脱敏隔离重跑1 | floor-performance/properties/render：3文件97测试通过，23.15秒 |
| 原脱敏隔离重跑2 | detectors：1文件214测试通过，6.73秒 |
| 并发实现中的差异检查 | 7文件：3通过/4失败；415通过/34失败。源码在测试已加载后仍变化，该次不能解释成最终工作树结果 |
| 最终定向检查 | 4文件：3通过/1失败；153通过/1失败，99.53秒。摘要、公开兼容、资源scope通过；唯一失败为Cookie精确输出差异。该次开始至结束的受检输入hash未漂移 |

12项门禁逐条完整命令、exitCode和耗时在JSON中。没有声称执行并通过了单条`npm run check`：其各检查大部分被分开执行，且上述全量/最终定向测试确实有失败。

## 失败的不同含义

入场全量13失败全部在脱敏文件：2个30秒超时，11个计时比例/增长阈值断言；未出现文本结果不等。降低并发后相应文件通过，证据支持并发/环境敏感，不支持由这些失败推断脱敏泄漏。

随后外部工作树更新了detectors和精确输出测试。最终剩余失败位于`test/redaction-floor-properties.test.ts:526`：Cookie列表整体覆盖把`sid=`也遮掉，与当前断言不一致。单例复核显示合成秘密已遮蔽、trigger-kept仍存在、幂等/不变量A未失败；不能称该例泄漏，也不能未经输出合同判断只改测试。详见[差异说明](delta-ai-memory-note.md)。这是未提交增量内部的实现/断言不一致，不是HEAD既有用例的已证明回归。

原全量结果中7项expected fail有明确含义：5项G2裁决映射、2项当前关闭的Evolution代码执行保留规则。它们不是7项已经实现的通过能力。

## 证据与限制

- 六项代码发现有本地受控probe，结果分见runtime-probes.json、tools-probes.json、ai-memory-probe-results.json、orchestration-review.md。复现脚本exit 0表示确认现状，不代表修复。
- 没有运行真实provider、生产用户项目冷启动、覆盖率任务、release/staging/publish。Strict公共consumer受控链不替代真实模型质量与宿主全生产验收。
- 新旧工作树分别保存指纹；来源于原版本的门禁不能自动担保之后变化。补读的delta报告只对应记录的采样SHA，不自动追踪后续改动。
- 本次没有产品提交。no-commit理由为只读代码研究，其他工作期间进入产品树的修改原样保留。

## Workspace验证边界

按父AGENTS要求调用了只读`wakeflow_verify`，工具在config-authority前置条件返回`precondition-failed`（causeReason=config），未进入完整工作区门禁。没有修复/改写配置，也不能声称工作区文档验证通过。产品代码审阅结论不依赖把该工作区错误修好；它作为未完成的验证项保留。

报告自身另外核对JSON可解析、293/293源码及23/23脚本覆盖、引用路径、文件指纹、无本机用户绝对路径及空白；`git diff --check`结果另记。

最终报告自身检查通过：所有JSON可解析、Markdown本地链接存在、293/293源文件与23/23脚本记录齐全、无本机用户绝对路径、无尾随空白；`git diff --check` exit 0。最后一次源文件指纹核对：无未补读漂移。测试文件后续变化保留在coverage标记中，没有把旧全文/定向阅读伪装成新版本。
