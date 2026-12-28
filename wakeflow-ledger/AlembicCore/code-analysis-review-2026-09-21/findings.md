# 审查发现与复现证据

状态：未修复，产品源码未变。现有11套相关测试143项通过；新增review probe让9个Core正确性断言失败，另1个观察通过。两个Agent probe给出正反对照。因此基线绿不覆盖以下情形。最终Core探针日志为 review-probes-confirmed.log，结构化观察见 observations.jsonl。

## 已复现

| ID / 严重度 | 触发与观察 | 原因/位置 | 修复约束 |
| --- | --- | --- | --- |
| PC-1 / P1 | 真实NodePorts执行source-slice期间把Old→New→Old；冻结字节Old，结果New，V2 readiness仍passed | foundation/capture.ts:119–139；nodePorts.ts:471；结果源范围仅校验清单成员 | 解析与引用必须绑定捕获字节；终态比较只作补充。不能直接比较短hash与完整blob hash |
| D-1 / P1 | 两个真实repo请求交错，A在load后暂停，B完成，A最后得到project-b target | discovery/index.ts:20–34注册共享实例；repo/repo.ts:623–649；NodeDiscoverer持项目可变字段 | 注册能力与项目分析实例分离，按会话/项目隔离；不能用全局“当前项目”修补 |
| SG-1 / P1 | 60条imports，全量返回只给50；无变化incremental和仅修改目标正文的incremental均只持久化50，仍ready | SourceGraphIndexer.ts:220；SourceGraphRepository.ts:954默认limit50 | 内部换代读取完整generation；对外分页/输出预算不能裁掉待复制事实 |
| SG-2 / P2 | 大文件因预算partial，后续仅改正常文件，partial文件仍在但新generation indexed/ready，diagnostics为空 | Indexer.ts:272只聚合新解析诊断；:977无诊断即indexed | 保留未重解析文件的覆盖状态/诊断，状态由全部保留+新事实推导 |
| SG-3 / P2 | a.ts导入./b.js，真实b.ts存在，imports为0，仍ready且无诊断 | Indexer.ts:996的路径候选未做NodeNext .js→.ts映射 | 统一导入解析；未解析应显式，避免多套resolver继续漂移 |
| SG-4 / P2 | 建库Stable后改为Changed，查询旧symbol返回新文本且fresh | QueryService.ts:1054–1079先信snapshot状态再读实时文件 | 片段与索引hash/版本绑定；新文本不得附旧符号的fresh结论 |
| SG-5 / P2 | 两条无关calls，edgeLimit=1；查询第二来源，已存在callee却返回[]、ready=true，无诊断 | QueryService.ts:473先限制全图边，再筛目标 | 先查询目标邻接，再限制输出；预算不足必须表达partial/continuation |
| PC-2 / P2 | A/B共享shared.ts，C导入它；rollup输入换序，目标由B变A，均无歧义 | shared/module-map/contracts.ts:59/70单值Map覆盖 | 保留owner集合/歧义；排序后仍任取一个owner不算修复。公开map排序也不能证明独占归属正确 |
| PC-3 / P2 | good.ts可读，blocked/hidden.ts的readdir产生EACCES；module只报good且没有errors | shared/moduleLayers-module/contracts.ts:349吞所有读取错误 | 不可读与空目录分开；保留错误/完整性，不能静默遗漏 |
| A-1 / P2 | 真实graph handler产生成功结果，collector证据0条；仅诊断解包result后为1条 | Agent graph.ts:182；EvidenceCollector.ts:549；正式trace保持嵌套 | 修复结果读取契约，覆盖query→trace→evidence→Producer；probe仅stub底层getClassInfo，不证明图引擎准确性 |
| A-2 / P2 | 在graph.ts局部搜索0命中，另文件有4处；collector却输出“未在项目中找到” | Agent EvidenceCollector.ts:537/715；insightProducer.ts:355 | 负事实必须保留搜索域、排除项、错误和截断；局部无命中不升级为项目级不存在 |

SG-1的无变化直接incremental是内部API守恒检查；Main Lifecycle在纯noop时可以绕开它，但正文变更探针同样丢边，覆盖正常增量分支。SG-5为隔离查询预算而手工注入两条合法calls，未声称当前Indexer能从源码产生calls。

PC-1的source-slice只返回所选行，不含末尾换行；最终probe先验证正常Old查询，并按该范围比较，避免把换行差异误算成缺陷。通过真实捕获、冻结读回和readiness评估完成复现，没有mock源码读取/AST/快照校验。D-1只在真实NodeDiscoverer.load之后加调度barrier，不mock发现结果。PC-3仅注入一个真实I/O边界错误。

## 实测设计欠债

O-1：一个文件的module请求调用AST 5次，map请求调用7次；数据来自真实ProjectContext与analyzeFile计数。这不是性能基准，但证明组合层重复读/解析，且会扩大内容漂移窗口。CodeGraph应接同一会话的FileFactsExtractor，不能让每个上层模块各自调用SDK。

其他明确接线限制：

- 顶层handler registry不是全局替换开关，module/map/module-layers内有默认handler直调。
- SourceGraph内置producer仅声明和部分imports，查询测试中的calls/symbol_to_test由测试手工注入；CallGraphAnalyzer尚未连到生产索引。
- Main prepare构建图，但projectGraph默认null，feature flag只改变starter。不得以“表里有实体”宣称工具可查询。
- 两宿主parserHash是固定authority标签的哈希，接CodeGraph必须换成真实引擎/适配/配置身份。
- 当前“架构理解”部分是静态清单、依赖拓扑和规则评分，不能直接称完整编译语义或已验证的业务分层。

## 未复验候选，暂不计入确认数量

1. Plugin显式文件查询在certified live-probe后继续实时读取，而缓存指纹仍用旧artifact/sourceVector；需验证正文/receipt同源。位置：structure.ts:306、ProjectGraphProvider.ts:826、ProjectContextBuildSessionManager.ts:933。
2. Main legacy/rescan默认2000文件上限可能未置truncated；模块详情另有6/3/8窗口。位置：ProjectContextWorkflowFacts.ts:1034/1408。只指该legacy链。
3. NodePorts对module/map内部parser失败的warning可能只记advisory，V2代表文件请求未必证明全部文件覆盖。需正常a.ts与超长行z.ts真实capture对照。
4. V2过滤非权威owner后，兼容planner可能按路径重新补入；需区分advisory module投影与认证owner。
5. 显式generation/scope冲突、generation时间ID碰撞、外部成员根正文、SourceGraph符号同名/注释误识别、SPM隐含扫描上限等，当前仅代码观察，后续逐项复验，不作为已确认缺陷。

## 测试调整方向

保留算法和边界测试，但增加真实入口守恒断言：源内容绑定、无关变更不丢边、partial跨代保留、目标查询后再分页、多项目交错、搜索域与证据传递。手工注入calls的查询测试仍有价值，但须明确只是查询契约，不替代源码→关系→查询的集成测试。模块搬迁/接口委托测试不应重复整套解析算法。
