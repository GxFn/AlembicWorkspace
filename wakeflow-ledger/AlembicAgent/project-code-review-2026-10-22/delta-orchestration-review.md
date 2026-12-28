# 编排代码增量采样审阅（2026-10-22）

本文件补充 `orchestration-review.md`，不替换原始基线。原全量审阅基线仍为 `dabfb4faeb59784fa7f421b28eba385118bcf485`；这次只读观察另一个工作流正在修改的未提交代码，不实施修复、不验收该工作。

采样时间：2026-10-22 02:18:31（America/Los_Angeles）。选定当时本分审范围内的 **6个源文件diff**，另读 **1个关联测试diff**。完整保存每个采样文件的SHA-256、基线文件SHA-256、带8行上下文的diff及实际补读区间于 `delta-orchestration-coverage.json`。这次阅读级别均为 partial：完整阅读采样diff，但没有声称重新全文审阅变更后的整个文件。

一次末尾SHA核对中，7个采样文件均与首次采样匹配；这只说明两个观测点之间未看到这些文件漂移，不能证明外部工作已经稳定或完成。本报告不继续追踪之后的新修改。redaction和runtime源文件改动由其他审阅范围负责，此处没有补读或验收。

## 变化的实际含义

变化把“阶段应该产出哪种强制摘要”的声明从Runtime推断逐步移到stage配置，Pipeline决定本次是否转发；它没有在本次diff中改变profile编译、Coordinator派发、六类run投影或strict G1/G2业务门。

| 采样文件 | 变化 | 采样SHA-256 |
| --- | --- | --- |
| `src/agent/evaluation/stageBuilders.ts` | Scan analyze声明`analyst-report`、produce声明`dimension-digest`；relations explore/synthesize声明`dimension-digest` | `24cb029199518808fd1db0589c766d7972a4d0a71181baca2772ae3a20fc663f` |
| `src/agent/production/StrictProductionStages.ts` | strict analyze/produce声明`dimension-digest`，仍然无工具、禁tracker | `b0890ffc74cfce12b7222c896530a1d61e4a89a4cc59f04bf0fee856922ab6f5` |
| `src/agent/profiles/AgentStageFactoryRegistry.ts` | generateDimensionPipeline的前置evolve副本声明`analyst-report`，不修改preset本体 | `275dfe44cd40e0db53ef44ecafc5d611bb4a2f6e099e420ae9f6c5092cb56219` |
| `src/agent/profiles/presets/evolutionPreset.ts` | evolve默认声明`dimension-digest`；decision-only重试沿用非none | `64c9c728b3c86da274faece030366d6ab2197a50cf585fcc686864893c272d26` |
| `src/agent/profiles/presets/insightPreset.ts` | analyze声明`analyst-report`，produce声明`producer-summary` | `f74e1bdfcd88e581c208497a5aaeace23399a6bd5c2e25c47d0bcbbd6b6ff93c` |
| `src/agent/strategies/PipelineStrategy.ts` | PipelineStage增加可选summaryMode；取消微阶段WeakMap登记；两种修复微阶段直接声明none；新增校验与条件转发 | `87226b1ff5d3ea592a4d7f019464d0e6a27650e260a3e6621867911ca77ff65e` |
| `test/pipeline-context-projection.test.ts` | 新增trace/activeContext必须同对象且旧opt-out不能绕过的测试；这属于Runtime侧变化的证据 | `56ec4a2c3b118329e8f9e2afc0773e4a48bba9937d740d5c5d29f8cdcfbf796c` |

## Pipeline不是无条件转发summaryMode

采样版 `PipelineStrategy.ts:2577–2617` 的 `#summaryModeForAttempt` 分四路：

1. 阶段未声明：记info，不转发，不在Pipeline抛错。
2. JS/工厂给出非法值：记warn，不转发，按未声明处理。
3. 声明为`none`：无论是否有tracker都转发，保证record_repair/summary_rewrite不会获得兜底digest。
4. 其余合法声明：只有本次存在tracker才转发；没有tracker则记info，交Runtime保留分支处理。

`#runPreparedStage` 将得到的summaryMode写在context展开末尾，因此有效阶段声明覆盖宿主message context同名键。没有转发时，宿主原键仍透传；不能把“stage声明了一个mode”等同于“Runtime一定收到这个mode”。

这意味着strict、relations、evolution-audit等无tracker主路径的新增`dimension-digest`字段在当前Pipeline中并不转发，而是作为显式声明与对等表的意图记录，实际摘要行为仍依赖Runtime保留分支。Runtime这一轮如何实现该保留分支，须由主审的Runtime增量核对证明，本分审未跨范围重复读取。

两类修复微阶段原先用私有WeakMap标注none，现在改为阶段字段。它们是门内联调用、正文不是最终主阶段回复；保留none的目的仍是避免空输出时补成dimensionDigest并误覆盖分析正文。进化decision-only补写仍是主阶段，声明非none，不能与修复微阶段混为一类。

## 对原报告的修订边界

- 原报告关于Service/Coordinator、领域投影、strict证据authority、结果status与业务outcome的解释不因本次采样diff而改写。
- 讲解摘要模式时应补充上面的“stage声明→按tracker条件转发→Runtime”链。原始基线的“微阶段私有WeakMap标注”若被引用，只能描述旧基线。
- ORCH-01涉及FanOutStrategy与AgentService；本次采样没有修改这两个文件，因此没有源代码证据显示该问题已修复。本分审没有复用旧dist去测试这批外部改动。
- 原报告列出的G2身份/裁决映射及strict封印跨仓缺口，在本次6文件diff中没有修复；不能把summaryMode声明化当成strict全链完成。

## 风险与验证限制

本次未新增确证缺陷，也没有给出外部变更“通过验收”的结论。显式mode与旧推断的行为对等只在注释所述主路径有依据：如果外部调用方给insight阶段注入不同种类的tracker，仅检查tracker是否存在并不能证明与旧推断结果相同。这个边界需要Runtime增量及对应对等用例核对；本分审不把它升级为新实施需求。

采样的测试新增内容检查SystemRunContext身份，不验证summaryMode声明/转发。主审应根据其实际读取和执行结果说明摘要模式测试覆盖；本分审没有运行build、typecheck或测试，没有修改产品文件，也未确认外部源码注释中所称controller ruling的任务验收状态。

no-commit原因：只读增量采样报告。下一步仅由主审把该快照与其Runtime增量合并解释；后续工作树变化不在本次快照结论内。
