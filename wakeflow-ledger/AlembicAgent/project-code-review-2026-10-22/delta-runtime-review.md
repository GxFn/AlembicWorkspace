# 审阅期间的 Runtime 工作树差异

原始全面审阅以 inventory.json 为入场快照。期间其他执行者在同一工作树更新了摘要策略与公开兼容面；本审阅只读取这些变化，没有参与实现，也不把它们自动视为已验收。

以下6文件原始实现已全文读过，随后完整补读其git diff；新阅读SHA见delta-runtime-coverage.json。Pipeline及阶段声明的补读由delta-orchestration-review.md记录。与本轮发现R1/R2有关的LLMInputMeasurement/finalAnswer正文没有变化，因此两项问题仍独立成立。

| 文件 | 变化 |
| --- | --- |
| `src/agent/runtime/AgentRuntime.ts` | summaryMode改由阶段context声明；有Tracker但缺声明时固定dimension-digest并诊断，移除pipelineType/recordRepair推断；continueResult类型收窄 |
| `src/agent/runtime/AgentRuntimeTypes.ts` | LLMResult.type收窄为CONTINUE字面量 |
| `src/agent/runtime/LLMResultType.ts` | 删除无运行分派消费者的TEXT/TOOL_CALLS/ERROR/FATAL常量 |
| `src/agent/runtime/MessageAdapter.ts` | 抽象基类；删除未接线format/quota/compact方法与contextWindow getter；无合法readViewRevision窗口改为构造期拒绝 |
| `src/agent/runtime/SystemRunContext.ts` | 移除allowDistinctActiveContext，trace与activeContext必须同一对象 |
| `src/agent/runtime/forcedSummary.ts` | summaryMode必填且校验失败即抛错、不再本地推断；删除两个兼容入参与default export |

这会改变原报告“旧窗口仍降级继续”的描述：此新快照中旧窗口改为失败关闭；summaryMode也成为直接produceForcedSummary调用方的必填合同。原始运行主链、资源scope、回执保留和R1/R2观察不变。报告原文保留作为入场版本事实，本补充优先解释这些字段的后续形态。

验证与补读并发发生，因此新增测试先于实现时的失败不能归到原始HEAD，也不能用原始全量测试覆盖后续改动。verification.md将记录各次命令对应的快照限制。
