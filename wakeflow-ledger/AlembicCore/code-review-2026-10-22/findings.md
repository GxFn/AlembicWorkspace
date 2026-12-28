# 已复现的审查发现

所有条目都以当前 `src/` 加载或纯函数源码复现，并由主审复跑关键probe。严重度统一为P2：有明确输入条件的正确性/完整性问题，建议修复；没有据此声称真实外层生产环境已发生攻击、数据丢失或发布事故。测试通过与这些未覆盖的边界同时成立。

## R01 · P2 · 序列化事实内容改变未使严格authority失效

位置：[StrictAnalysisContracts.ts](../../../AlembicCore/src/service/production/StrictAnalysisContracts.ts):982；关联StrictFactExecution:1224、StrictProductionAuthority:443。

`validateFactRecordGraphV1`验证ID唯一、premise存在及无环，却不从实际value/witness重建factId/valueHash。完整正常authority输入经过structuredClone后，仅把一个direct fact.value改成相反内容，保留原ID、witness、schedule、population、fixpoint与准入回执，`createStrictProductionAuthorityReceiptV1`仍通过且authorityHash不变。

主审结果：`baselinePassed=true; tamperedPassed=true; unchangedAuthorityHash=true`，重算value哈希与保留值不同。[证据](evidence/verified-fact-authority.log)。建议在公开重验边界重建并比较事实权威字段，再执行图/manifest校验。

边界：冻结的原内存对象不在本复现修改范围；未证明完整外层发布可以被利用。外层确实消费manifest重验，但本次未找到统一authority入口的直接外层调用。

## R02 · P2 · 根路径检查没有覆盖符号链接真实目标

位置：[PathGuard.ts](../../../AlembicCore/src/shared/PathGuard.ts):219；[WriteZone.ts](../../../AlembicCore/src/infrastructure/io/WriteZone.ts):132；读侧：[FsSourceRefResolver.ts](../../../AlembicCore/src/service/knowledge/FsSourceRefResolver.ts):39。

写侧只对path.resolve后的字符串判断前缀。临时project内`.asd`指向兄弟outside目录时，guard允许写入，WriteZone实际在outside创建文件。读侧类似：项目内linked.ts指向根外文件，来源resolver接受其字节作为项目证据。

主审结果：`guardPermitted=true; wroteOutside=true`；读侧`accepted=true; symlinkEscapesRoot=true`。[写侧证据](evidence/pathguard-probe.log)、[读侧证据](evidence/verified-knowledge.log)。建议区分有意允许的跨根路径与隐式软链接逃逸，校验真实父链/目标；新文件需处理尚不存在的叶节点。不要只增加一次lexical startsWith。

边界：只证明本地根约束失效，不推断攻击者权限、敏感文件或外传。私有corpus初始化已有独立lstat/realpath校验，不能把此结论推广到所有写入口。

## R03 · P2 · Guard批量报告把跳过检查显示为100%覆盖

位置：[GuardCheckEngine.ts](../../../AlembicCore/src/service/guard/GuardCheckEngine.ts):1723。

单文件collector能记录invalid regex/AST缺席，但auditFiles创建新collector时只复制uncertainResults，丢失层统计和skippedChecks。buildReport见total=0便返回100%，boundaries也变空。

主审注入无效regex后，结果为`uncertain=1; checkCoverage=100; skippedChecks=0; boundaries=0`。[证据](evidence/guard-probe.log)。建议聚合真实每层计数与skip事件，保留“未执行”的原因，并用无效regex/AST不可用的批量场景回归。没有violations不能被解读为完整通过。

## R04 · P2 · 外部global正则在相邻行间漏报

位置：[GuardCheckEngine.ts](../../../AlembicCore/src/service/guard/GuardCheckEngine.ts):953；[GuardPatternUtils.ts](../../../AlembicCore/src/service/guard/GuardPatternUtils.ts):18。

compilePattern原样返回RegExp实例，逐行re.test未重置lastIndex。通过公开注入接口传`/unsafe/g`检查三行`unsafe`，只返回第1和3行。

[证据](evidence/guard-probe.log)。建议定义正则flags的检查语义并隔离每次测试的游标状态，覆盖连续行和重复审计。当前内置字符串规则不触发本例；影响已支持的RegExp注入扩展面。

## R05 · P2 · 未导出声明遮蔽合法re-export

位置：[exportTable.ts](../../../AlembicCore/src/core/linking/exportTable.ts):142。

localNameFor在没有本地导出证据时仍回退到exportedName，uniqueTopLevelDeclaration也不验exported。本模块有私有helper，另`export * from './public'`正式转发同名helper时，链接器错误返回私有helper。

主审结果：期望`public.ts#helper`，实际`barrel.ts#helper, exported:false, viaReexport:false`。[证据](evidence/verified-analysis.log)。这可污染跨文件call/heritage关系。建议只有导出记录或exported事实证明可见时才走本地声明，再跟随星号转发；保留重导出歧义与重载规则。

## R06 · P2 · 调用提取失败在索引边界被包装为parsed

位置：[SourceGraphFileAnalyzer.ts](../../../AlembicCore/src/service/source-graph/SourceGraphFileAnalyzer.ts):186。

分析器只检查flow是否缺失及unavailableReason，忽略callSitesComplete=false。让真实插件extractCallSites抛错后，底层报告调用提取不完整，SourceGraph文件结果却为`parseStatus:'parsed', diagnostics:[], hasLinkFacts:true, calls:[]`。

[证据](evidence/verified-analysis.log)。建议索引持久化边界保留完整性状态，避免将“调用关系未知”与“确无调用”合并。直接probe证明文件分析投影失真；其对完整freshness/impact结果的影响还应通过真实Indexer集成用例固定。

## R07 · P2 · RecipeContext再次过滤时丢弃带范围的源码引用

位置：[sourceRefs.ts](../../../AlembicCore/src/service/recipe-context/handlers/sourceRefs.ts):53。

仓储允许裸文件`src/main.ts`匹配`src/main.ts:3-9`，handler随后用严格字符串相等过滤，将合法行范围引用删掉并返回unresolved。仓储范围测试存在，handler测试只用无范围路径。

主审结果：repositoryRows有active引用，returnedRefs为空。[证据](evidence/verified-knowledge.log)。建议共享文件身份归一，明确sourcePath/file/basename各参数语义，并补真实仓储→adapter→handler测试。

## R08 · P2 · RecipeContext list的模块和多标签过滤丢失

位置：[knowledgeReadPort.ts](../../../AlembicCore/src/service/recipe-context/adapters/knowledgeReadPort.ts):63。

请求层接受moduleName与tags，adapter没有透传moduleName，tags只取第一项；handler没有后续补偿。`{moduleName:'payments', tags:['safe','reviewed']}`实际传给KnowledgeService.list的是`{tag:'safe'}`。

[证据](evidence/verified-knowledge.log)。建议先对齐仓储与门面的真实过滤契约，在分页之前实现正确过滤与total；只对一页做后过滤仍不正确。

## R09 · P2 · Proposal补丁持久化失败仍被标记executed

位置：[ProposalExecutor.ts](../../../AlembicCore/src/service/sustain/ProposalExecutor.ts):765，关联485–537。

#tryApplyPatch把ContentPatcher异常吞成null。普通update随后按合法no-op回落active并markExecuted，用户要求的内容未持久化却被报告执行完成。consolidation空补丁已有单独拒绝分支，普通update未区分无补丁与写入失败。

主审注入FileWriteError后，得到`transitions=[evolving,active]; executed=[p1]; rejected=[]`。[证据](evidence/verified-sustain.log)。建议保留合法aging/no-op语义，但使真正持久化错误进入失败/可重试路径，避免完成提案。

## R10 · P2 · 并发初始化重复注册框架增强包

位置：[enhancement/index.ts](../../../AlembicCore/src/core/enhancement/index.ts):37。

首次init无in-flight promise，两次并发调用都重设共享_instance并向同一个实例register。主审`Promise.all`复现`packCount=30, distinctCount=15`。

[证据](evidence/verified-analysis.log)。registry.all/resolve及同步Guard helper会看到重复；异步resolveEnhancementGuardRulesForProject自身按pack.id去重，因此它返回的rules不直接重复。建议单次初始化promise加明确失败/重试语义，验证多caller并发。

## R11 · P2 · 双会话manager交错持久化会丢失完成维度

位置：[GenerateSession.ts](../../../AlembicCore/src/workflows/surfaces/host-agent/session/GenerateSession.ts):723。

A创建session，B从同dataRoot恢复并完成architecture，A持旧live对象随后完成quality；#persist把A内存中的整份index覆盖回磁盘，architecture完成记录消失。rename只能防止半写，不能解决丢更新。

主审结果：before.completedDimIds=[architecture]，after=[quality]，lostCompletedDimension=true。[证据](evidence/verified-session.log)。建议明确单writer约束或加入revision/CAS/锁，不在每次回调简单覆盖整个缓存。

边界：触发需要两个manager/进程针对同一dataRoot、同一session交错写；本次未证明每个宿主都会允许这种并发，单manager不受该复现影响。

## 非确认缺陷的观察

- GuardService规则搜索先通用分页再过滤，pagination语义需要真实调用回归。
- RecipePathRewriter存在DB先写、文件后写旁路，需故障注入验证分歧与修复路径。
- KnowledgeSyncService对暂时不可读文件与orphan清理的组合需要专项测试。
- 维护脚本`probe-private-revision-rehydrate.mjs`仍按旧合同传参：initialize缺runtimeReceiptHash，rehydrate缺expectedCurrentContext；这是静态核对结果，本轮未执行该脚本，不能把它当作现版恢复通过的证据。
- 部分日志/降级静默、JSONL全量读取后分页、桥接订阅缺少显式dispose，需按宿主寿命与数据量确定优先级。
- 文档仍有已移除ConfigWatcher、无filesystem导入/脚本均只读的过强表述，以及旧compat命名；以源码和当前测试为准。

这些观察与修复建议来自本轮代码事实，没有自动升级为用户需求、计划或TODO。
