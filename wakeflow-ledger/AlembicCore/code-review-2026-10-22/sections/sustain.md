# sustain 补充逐文件审阅

基线 `35302912ac2efaa6a1bc65fdc112a16da75d845f`，2026-10-22。完成 `src/service/sustain` 13/13 文件、5,115 行的分段全文阅读。该记录覆盖 workflows-manifest 对应文件，独立JSON为 [统一逐文件记录](../file-review.json)。未改产品代码或控制状态，因此无commit；测试复用主代理已通过的build:check与全套Vitest，另保存 `sustain-probes.mjs`/`sustain-probes.jsonl` 一项定向复现。

## 架构定位与闭环

sustain不是内部Agent。它负责可复用的、确定性的知识维护决策与执行原语，真实语义判断由外层宿主提供。知识生产前的融合、生产后的来源变化、使用反馈、staging复核与proposal执行在这里汇合，持久化仍落KnowledgeEntry/Markdown/SQLite/桥表。两个外层 `KnowledgeEvolutionModule` 确实装配这里的StagingManager、ContentPatcher、LifecycleStateMachine和ProposalGateway；不是无消费者的空接口。

### 生产前：ConsolidationAdvisor

候选先计算内容长度/具体性/coreCode实质性，再与同域、trigger域、跨域及session缓存比较。普通交互路径最多30条；strict入口 `analyzeAgainstAcceptedCorpus` 用调用方认证的完整accepted corpus，不再访问内部repo，也不受30条限制。

决策为create/merge/reorganize/insufficient。高重叠≥0.65，多条重叠给reorganize；0.4–0.65用新增字段和RecipeSimilarity字段分析区分merge、带上下文create、pendingSemanticReview。merge能提供实际StructuredPatch，而非只有文字建议；无新增维度时可以没有patch，执行器对consolidation空patch拒绝“伪成功”。普通分析是启发式建议，不等于真正执行重组。

### 变化入口：RecipeImpactPlanner / ContentImpactAnalyzer / Checkpoint

`RecipeImpactPlanner.plan` 消费hash diff的added/modified/deleted。deleted根据source-ref桥判断全丢还是部分丢失；drifted和已rename但仍存的来源避免误判全丢。modified用Recipe代码token与git diff token交集评估影响，缺diff时全文fallback门槛由0.3提高到0.5。多文件对同Recipe合并，保留最高优先级原因、最大影响及files/tokens并集。

`source-modified-pattern`可确定性提交update；`source-deleted`可提交高置信deprecate；partial/missing仍留给外层语义核验。新增文件计入总变化量但本路径本身不为它自动生成旧Recipe更新。

`GitDiffCheckpointService` 把project/scope/folder键统一。没有baseline时只读HEAD建立；成功routed/catch-up-routed或显式reset才推进。失败、截断、非祖先等保留旧commit并返回未解决范围。持久化字段名仍保留`initialFromPlanCommit`，但当前provider可来自HEAD；应按现实现解释，不机械信任旧字段名/注释。

### 发布复核：StagingManager / LifecycleStateMachine

Staging有deadline和autoApprovable；到期后fail复核→pending，pass或缺复核→既有自动晋级语义。缺复核不是阻断，这是源码和既有测试确认的兼容策略。复核队列只给宿主读取断言与sources；Core不代替宿主LLM判断断言真假。

自动转移统一走`LifecycleStateMachine.transition`：读实体→六态合法表→active readiness→合并出入状态时钟→`persistKnowledgeUpdate`→Markdown先写、DB后写→审计event→lifecycle signal。人工KnowledgeService与此共享领域表和持久化边界，但仍是独立用例入口。

`checkTimeouts(cap)`将预算按evolving、pending、decaying扫描行数共享；staging不在此处理。evolving 7天回active，pending/decaying 30天废弃；时间读取兼容秒/毫秒。active恢复也走readiness，所以timeout并非无条件强改状态。

### 提案入口与执行：ProposalGateway / ProposalExecutor / ContentPatcher

Gateway接收valid/update/deprecate。valid更新lastVerifiedAt并拒绝已有活动提案；update建proposal；高置信非metabolism deprecate可先尝试立即转移，guard拒绝则回proposal。重复proposal只有新evidence提供更丰富suggestedChanges才升级。

Executor有三类入口：SignalBus事件、人工executeOne、有界checkAndExecute兜底。普通update需usage和FP通过；merge及drift修复免usage但保FP；manual执行免usage/decay策略复核，仍受状态合法性和结构化patch约束。inFlight集合防自身转移发信号再入；兜底评估先守观察窗口，pending超过14天可过期。

有效update走`active → evolving → patch → staging`；无patch回active。ContentPatcher只改白名单字段，支持replace/append/replace-section/array item；追加避免重复，创建before/after快照，严格拒绝自然语言整段覆盖。sourceRefs更新先写canonical reasoning，再重建桥表及region指纹；内容-only补丁不把旧桥表来源复活到已清空的canonical reasoning。

### 维护评价：DecayDetector / RedundancyAnalyzer / EnhancementSuggester

DecayDetector对active评分：freshness30%+usage30%+quality20%+authority20%，新条目14天整体豁免；有状态机时decaying/severe/dead统一进入decaying，后续deprecated仍由30天timeout接管。因此`建议15天/0天grace`字段和旧文档注释不是当前执行行为。

RedundancyAnalyzer对consumable两两比较统一五维RecipeSimilarity，≥0.65报告，可注入预计算embedding，但不在线请求模型，也不自己删知识。EnhancementSuggester给缺代码、高搜索零采用、类内低authority、引用废弃Recipe四类建议，写报告而不擅自修改知识。

## 确认发现：P2 持久化失败被普通update提案报为执行完成

`ProposalExecutor.ts:765-777` 的 `#tryApplyPatch` 捕获任何ContentPatcher异常并返回null。`ProposalExecutor.ts:485-489` 把它当作无patch，转回active；对于非consolidation proposal，`ProposalExecutor.ts:535-542` 标记executed并返回成功。

定向probe向真实ProposalExecutor注入抛`FileWriteError`的ContentPatcher，输出：

```json
{"transitions":["evolving","active"],"proposalWrites":[{"kind":"executed","args":["p1","patch skipped, reverted to active"]}],"result":{"executed":[{"id":"p1","type":"update","targetRecipeId":"r1"}],"rejected":[],"expired":[],"skipped":[]}}
```

触发场景是实际有结构化修改，但文件写盘失败。提案被关闭为executed，用户得知完成而内容没有成功更新，后续常规观察不会再处理此提案。这个问题不等同于合法“没有patch”的旧no-op语义；修复应保留后者而让持久化异常有失败/可重试结果。需要加真实fileStore失败穿过ContentPatcher→ProposalExecutor的回归；当前核心持久化测试证明底层抛错，却未覆盖这个上层catch。

## 需要注意的既有边界

以下是读代码观察，未新增独立运行复现或扩展为执行需求：

- Staging cap先限制最旧条目，再检查deadline/autoApprovable；固定waiting项可能持续占满窗口。`listReviewQueue(limit)`同样先limit再去掉已review项，应测试不同状态混合时能否覆盖后续条目。
- `ProposalGateway.#handleValid` 对async `updateStats` 使用void且同步try/catch，无法等待Promise失败；这条verified元数据路径仍直接写DB，与大部分维护字段采用file-first不同。
- LifecycleStateMachine的eventRepo写失败仅warn，返回的event对象不等于已持久化审计证据；health查询容错也会返回零。消费者应理解返回语义。
- ContentPatcher的canonical内容提交和sourceRef桥表重建是先后两段，桥失败时内容可能已更新；来源fingerprint读取容忍失败、512KB上限、允许绝对路径，需要放在上游来源信任边界中理解。
- 多处文件头仍描述旧四维相似度、纯文本patch fallback或“完全信号驱动”，当前实现分别为五维、只接结构化patch、信号+人工+有界兜底；以实现与测试为准。

所有后续修复建议均由代码review发现，尚未升级为用户授权的实施范围。本次已完成这13文件的全文理解与review输入，不做代码修复。
