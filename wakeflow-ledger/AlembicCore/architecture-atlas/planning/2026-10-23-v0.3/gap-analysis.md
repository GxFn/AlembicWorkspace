# 缺口证据与候选场景

依据：Core/Atlas提交`6ea8203`；以下是只读源码和既有case审阅，没有执行这些新增候选。行号用于该提交定位。表内“缺口”指说明/关联/运行证据尚需补充；已知产品问题与待验证推断分别标注。

## 1. 模块与调用表达

- [ModuleDetail](../../../../../AlembicCore/alembic-core-architecture-atlas/schemas/model.ts)第96–108行：单入口及自由文本calls/sideEffects/limits。适于能力概览，但某些入口的多操作分支需独立说明。
- [导航投影](../../../../../AlembicCore/alembic-core-architecture-atlas/src/book-model.ts)第5行刻意声明不从路径/符号推断调用；第196–256行核验引用存在和字段，不证明整组运行覆盖每个失败。
- [RunRecord](../../../../../AlembicCore/alembic-core-architecture-atlas/schemas/book.ts)第50–79行：run级journeyRefs/failureRefs及case列表，没有case到具体恢复断言映射。
- [图检查](../../../../../AlembicCore/alembic-core-architecture-atlas/scripts/contracts.mjs)第96–125行：检查节点/边/来源/测试关系，但edge.kind尚未约束。当前实际289边为call136、data61、state58、recovery22、binding7、boundary5；这些类型无需合并成调用。
- [失败列表](../../../../../AlembicCore/alembic-core-architecture-atlas/src/book-content.ts)第61–64行：全文搜索、断言标签和runbook提示已存在；缺少未关联/无分步恢复/无case映射的派生筛选。
- [runbook](../../../../../AlembicCore/alembic-core-architecture-atlas/schemas/model.ts)第115–121行：已有检查顺序和完成条件，但观察来源仍是自由文本；建议只给优先案例补精确观测锚点。

## 2. 知识写入、删除和同步

### Delete：明确可以立即补齐的证据链

现有：J01与M01-05/M10-03解释文件先行；V01覆盖create/update/quality/deprecate，明确排除delete。现有source与test可直接用于新说明与选定执行。

- [KnowledgeService.delete](../../../../../AlembicCore/src/service/knowledge/KnowledgeService.ts)第454–499行：remove→逆向引用持久化→repository delete→旧adapter衍生清理→audit→EventBus。第465行reconcileVia明确为KnowledgeService.delete。
- [commitKnowledgeWrite](../../../../../AlembicCore/src/service/knowledge/commitKnowledgeWrite.ts)第44–65行：remove=false可继续索引清理；文件失败为FileWriteError；第79–91行携带operation/entryIds/fileOpsCompleted/reconcileVia的分歧错误。
- [KnowledgeServicePersistence](../../../../../AlembicCore/test/KnowledgeServicePersistence.test.ts)第306、330、336、373行分别覆盖文件拒绝/归属不清、文件已无、FK事务、ABORT/IGNORE之后同ID重试。

建议状态证据：文件存在性/原hash、主行/依赖行、逆向引用、事件次数，分别记录文件失败、DB失败、重试完成。审计/事件是后置边界，不随以上case自动获得原子性证明。

### syncAll：有runbook，缺同fixture负例

现有K3-SYNC-SKIP与K3-SYNC-VECTOR已经说明检查顺序；两者断言均为none。

- [KnowledgeSyncService](../../../../../AlembicCore/src/service/knowledge/KnowledgeSyncService.ts)第101–119行先sync再await维护；第228–242行逐文件非PersistenceError跳过后仍进行孤儿判断。
- [KnowledgeProductizationLifecycle](../../../../../AlembicCore/test/KnowledgeProductizationLifecycle.test.ts)第633–678行证明等待维护和deprecated状态，但维护端口是受控Promise，不能证明实际向量store已恢复。

建议：真实Markdown/SQLite同步后让维护端口拒绝，核对DB已改变；恢复时分别核对DB与真实store。若只注入Promise，只标维护调用合同。一次性文件读取失败与dryRun/重扫构成另一个对照；文件存在但被孤儿处理目前列待验证风险，不提前声称新缺陷已复现。

### UoW：公开合同不等于普通创建必经链

[KnowledgeUnitOfWork](../../../../../AlembicCore/src/repository/knowledge/KnowledgeUnitOfWork.ts)第94、127、205行分别处理部分文件效果、SQLite事务、有限补偿。Core生产src未发现new KnowledgeUnitOfWork，实例化在[FailureSemanticsCO3](../../../../../AlembicCore/test/FailureSemanticsCO3.test.ts)第109、160、187行等测试。部分测试有真实文件但DB为spy/mock。

建议先补真实消费出处或标公开能力合同样本；后续真实文件＋SQLite验证write/delete/move的不同补偿，不承诺旧字节批次回滚，也不能把reset后的再次commit当作重放。

## 3. 严格持久化：现有内容丰富，恢复证据仍可补强

当前专题15为16模块、18失败，但无分步runbook。V05仅关联host-execution-reused与durable-tamper，不能替代prepared、WAL、coverage或公开route合同的实际运行。

- `stf-prepared-after-write`：[RecipeProductionGateway](../../../../../AlembicCore/src/service/knowledge/RecipeProductionGateway.ts)与[StrictPreparedRecipeGateway](../../../../../AlembicCore/test/StrictPreparedRecipeGateway.test.ts)第516–547行的“replays a persist-before-journal-consumed crash without a second Recipe”。该case用内存stored变量模拟create后的存储，authorize/inspect为vi.fn；第711–724行的dbHash/fileHash来自预先准备的身份，不是读取磁盘计算。它能证明同identity不重复create的端口合同，不能证明真实SQLite/文件/journal或进程恢复。新增说明须明确这层边界，真实落盘另接Core实现并另存证据。
- `stf-prepared-authority-mismatch`：同测试“rejects a mismatched G1 → Admission → G2 chain before recovery inspection or write”。作为恢复前拒绝对照，说明新输入不能复用旧授权。
- `stf-wal-not-sealed`：[ProductionPersistenceContracts](../../../../../AlembicCore/src/service/production/ProductionPersistenceContracts.ts)的createPrivateCorpusRevisionCheckpointV1；[对应测试](../../../../../AlembicCore/test/ProductionPersistenceContracts.test.ts)“refuses a checkpoint receipt while a reader prevents committed WAL pages from reaching the database file”。建议保存reader释放前后checkpoint状态及主文件/revision材料。
- `stf-current-request-mismatch`：consumeMainSemanticDispositionReviewDurableAttestationV5是Core合同，V05尚无当前消费请求错配的独立负例。可后续补离线合同对照，函数名含Main不授权改Main。

population/cluster/induction/falsification已在0.2完成详细模块与断言来源；本轮不建议再次扩大量概念图。R01保持产品风险，不在Atlas中修改事实验证器。

## 4. 向量事件、代际与检索

现有M12-01～06、代际图、J01-07、V04都保留。新价值集中在事件维护接缝。

- [SyncCoordinator](../../../../../AlembicCore/src/service/vector/SyncCoordinator.ts)第185行bindEventBus，第240行flush，第442行destroy先解绑后drain；第556–603行终态删除失败把identity放回队列并抛错，下一次显式flush/destroy才重试。缺provider可延期upsert，但删除仍可执行。
- [SyncCoordinator测试](../../../../../AlembicCore/test/SyncCoordinator.test.ts)第483、510、586、632行可优先审阅；[VectorService](../../../../../AlembicCore/src/service/vector/VectorService.ts)第590、799行分别是完整代际构建与对账。
- 最小样本：删除事件→真实存储移除故障→flush拒绝且identity保留→排故→再次flush→真相与reader核验。若generation storage为stub，标明合同范围；不由此声称宿主已绑定事件。

RecipeContext现有M11-01～04、J01检索链和Q3失败卡较完整；补非search入口及字段投影更有价值：

- [prime](../../../../../AlembicCore/src/service/recipe-context/handlers/prime.ts)第19行、[list](../../../../../AlembicCore/src/service/recipe-context/handlers/list.ts)第11行、[sourceRefs](../../../../../AlembicCore/src/service/recipe-context/handlers/sourceRefs.ts)第27/42/54行。
- [knowledgeReadPort](../../../../../AlembicCore/src/service/recipe-context/adapters/knowledgeReadPort.ts)第48/63/86行及[KnowledgeRetrieval](../../../../../AlembicCore/src/service/search/KnowledgeRetrieval.ts)第451/491行。R07/R08已记录的范围过滤、moduleName/多tag丢失应以同输入对照解释；live truth不可用时不得直接放出raw hits。

## 5. Guard与维护执行

### Guard：空违规集合有多种原因

现有M13-01～04、六条G3失败和两张图；六条失败目前全部none，五条尚无moduleRefs。这并不表示该能力没有测试，而是当前卡未关联可证明其断言的case。

- [GuardService](../../../../../AlembicCore/src/service/guard/GuardService.ts)第289/332行：checkCode与engine错误后的DB-only分支；后者跳过无regex规则。
- [GuardCheckEngine](../../../../../AlembicCore/src/service/guard/GuardCheckEngine.ts)第1652/1682/1724行：单文件、批次、聚合层计数接缝。R03/R04保留。
- [GuardFeedbackLoop](../../../../../AlembicCore/src/service/guard/GuardFeedbackLoop.ts)第61/101/136行：违规差分引发usage；不是人工采纳证明。
- [GuardServicePersistence](../../../../../AlembicCore/test/GuardServicePersistence.test.ts)第54/121/134/153行：真实规则持久化与缓存基线。

建议同规则/源码对照修复、disable和AST未执行；记录规则集身份、层执行/未知、violations与反馈。实际可观察字段不足时写不可用，不增加虚构产品日志。

### Proposal与staging：返回状态不等于所有效果完成

现有M14-01～05及两张状态/失败图已指出R09与两段发布。

- [ProposalExecutor](../../../../../AlembicCore/src/service/sustain/ProposalExecutor.ts)第100/240/292行是三入口；第412行门禁，第465行evolving，第489/535行null fallback与ordinary update，第765–775行catch→null。
- [ContentPatcher](../../../../../AlembicCore/src/service/sustain/ContentPatcher.ts)第151/426行是补丁真实持久化；[ProposalExecutorBounding](../../../../../AlembicCore/test/ProposalExecutorBounding.test.ts)第72行未注入fileStore，第171行允许active或staging，不能作为真实文件写失败恢复证明。
- [StagingManager](../../../../../AlembicCore/src/service/sustain/StagingManager.ts)第348行先active、第366行再写发布元数据；[LifecycleStateMachine](../../../../../AlembicCore/src/service/sustain/LifecycleStateMachine.ts)第202/211/223行分别持久化、审计、signal。

建议真实writer/SQLite分别注入content-patch和staging-publish-metadata故障，保存文件/DB正文hash、proposal status、lifecycle、metadata、日志。R09只标已知缺陷复现，不能归为恢复成功。active之后再扫staging可能不再选中；未发现可靠公开补齐入口前不发明直接SQL修复。

## 6. 普通会话、checkpoint与关闭

现有M09-01～08和M16-01～06已各有说明/图，缺少跨持久对象的同输入观察。

- [GenerateSession](../../../../../AlembicCore/src/workflows/surfaces/host-agent/session/GenerateSession.ts)第298行context替换有内存回退；第317行维度完成修改后emit；第675行加载损坏JSON返回；第718行临时文件rename。R11旧writer仍可能覆盖。
- [GenerateSessionManager测试](../../../../../AlembicCore/test/GenerateSessionManager.test.ts)第121/174–190行是写失败基线；第379行在写前触发reload，不证明普通onChange并发安全。
- [WorkflowResultPersistence](../../../../../AlembicCore/src/workflows/surfaces/persistence/WorkflowResultPersistence.ts)第54、69、90–101行：snapshot→report→只有两者耐久才清理checkpoint，否则保留并输出诊断。
- [shutdown](../../../../../AlembicCore/src/shared/shutdown.ts)第64/73/79/86/94行：防重入、超时、LIFO、拒绝后继续、退出码。文件头提到checkpoint，执行器本身只运行已注册hooks。

建议session使用真实临时dataRoot，保存故障后内存与磁盘差异、新实例恢复和两个旧实例交错写的对照。shutdown只在独立子进程执行；超时场景需保留活跃句柄，单纯pending Promise配unref timer可能自然退出，不能拿它证明超时。父进程另设兜底，记录stdout/stderr/exit/signal及持久标记。

## 7. 后续事实生产对照

- [AST index](../../../../../AlembicCore/src/core/ast/index.ts)第103/209/221行处理显式资源准备、合流与partial pass；[fileFlow](../../../../../AlembicCore/src/core/facts/fileFlow.ts)第142–148行保留completeness；[strict backend](../../../../../AlembicCore/src/service/project-context/analysis/strictAnalysisBackend.ts)第55行拒绝不完整flow；[SourceGraphFileAnalyzer](../../../../../AlembicCore/src/service/source-graph/SourceGraphFileAnalyzer.ts)第186–198行仍有R06差异。候选是同文件、同extractor故障前后的三消费者对照，不以AST ready替代call完整。
- [repo投影](../../../../../AlembicCore/src/service/project-context/repo/repo.ts)第227/659/687/713行覆盖session、ambiguity、load和截断；[architecture intelligence](../../../../../AlembicCore/src/service/project-context/architectureIntelligence/architectureIntelligence.ts)第579/599/608行消费启发式证据。候选是完整/坏成员清单/ambiguity/Generic fallback对照，不能推出真实运行架构。

上述后续候选尚未成为下一轮必做范围，优先级低于已经存在持久化后果和明确恢复动作的四个样板。
