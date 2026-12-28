# Core Atlas 第三轮内容语义复核

日期：2026-10-22。产品基线：35302912ac2efaa6a1bc65fdc112a16da75d845f。

本轮授权：继续深化 AlembicCore 架构图谱的模块功能、调用链与失败恢复；AlembicAgent 由独立窗口维护。范围限 Core Atlas 与本 ledger。未修改 Core 产品源码、产品配置、exports、发布流程或外层仓库。第二轮的性能、懒加载与证据门保持有效，不能用这些门代替本轮内容复核。

## 复核对象与方法

17 个专题补充 110 个功能单元、103 条失败/降级/停止记录与 17 张关系图。每个功能单元列实际 owner、输入输出、后续调用、状态副作用和边界；每条失败记录列触发条件、残留状态、自动动作、显式恢复责任及停止条件。正典在各页 frontmatter；阅读器和 Git Markdown 从同一字段生成。

本轮 309 个源码摘录锚点按真实 owner AST 核对；199 项测试关系按 case literal、符号绑定与实际 expect/assert 中的断言核对，none 保留具体未覆盖理由。精确计数与结果见 ../../validation/2026-10-22-r3/deep-anchor-check.json。该静态核验不运行产品测试，也不能证明自然语言的全部语义，因此另行人工核对控制流与持久化次序。

辅助代理只提供有界源码阅读建议；主窗口审阅全部新增功能/失败说明并执行统一来源核验、整合、生成与阅读检查。建议不构成需求扩展、验收或跨窗状态写入。

## 关键语义决策

- 01/02/03：公开门面不代表自动启动，repository factory不连接或迁移数据库。settings读取容错不能授权损坏原文件覆盖。EXDEV复制后删除不是原子移动。单条file-first与批次UnitOfWork补偿能力不同；文件/DB分歧中的sync是提示而非自动调用。
- 04/05：AST runtime unavailable、shape预算、ready但callSite不完整分别说明。grammar合流不同于增强registry的R10。严格discoverer必须绑定本次reader；取消后需排空旧共享worker，不能提前交给下一项目。
- 06/07：路径检查先于缓存，reader输入闭包是总门。索引文件状态、代际状态与正文hash证明分开；partial仍可返回独立验证的正文。文件大小检查在readFile后。unsupported-language单独不阻塞ready；外部引擎失败与取消不同。R06保留。
- 08：artifact、certification binding、preparation与run lease是不同身份。immutable put重放由调用者显式触发；文件存在不代表回执链完整；adapter失败不自动complete lease或fallback live。
- 09：计划不是清理执行；full和force-rescan的incremental字段按实际构造说明。docs-only空模块可以complete；确有代码却无partition才产生gap。snapshot与report都耐久才清理本session检查点。R11保留。
- 10/11：candidate批次不是整体事务；融合建议失败可继续普通创建。sync单文件跳过后仍有孤儿扫描；审计持久化失败中断；syncAll的向量维护在DB变更之后。召回lane降级必须经过live truth，truth失败不能沿用raw候选。
- 12/13：不完整文件扫描不得清理stale。HNSW当前先变更内存再append WAL，recover不是快照确认；后台重试与显式flush拒绝分开。Guard空违规、被筛选、执行不确定是不同结论，Layer1与Layer2记录强度不同。R03/R04保留。
- 14/16：staging晋级先active后发布metadata，第二段失败不自动回退；只重扫staging可能遗漏已active项。审计event对象不证明落盘。关闭hook由宿主注册；TimerRegistry不代替排空，event history不代表所有listener成功。R09保留。
- 15：V5实际load、V4实际invoke、独立reviewer与预批准信任根分别约束；重复结果检查在invoke之后，不保证模型只调用一次。durable签名不是跨进程一次消费账本；消费时还要对完整expected请求。WAL封存前须完全checkpoint。R01保留，未发明统一authority的外层调用者。
- 17：smoke/预算门消费dist，release-readiness消费pack dry-run；不等于发布。wildcard逐实例未检查，dirty状态仅报告。overflow/非空archiveRef只是合同字段，函数不保存全量内容或验证归档实际存在。

R01–R11作为既有未修复问题保留。新增图和说明不能被解释为修复产品。所有没有实际反例/断言的路径明确none；没有把mock、模块可见性或相近测试升级为跨资源恢复证明。

## Figma 辅助图

[知识写入与显式恢复](https://www.figma.com/board/NFOhWgtow19Hss7laEFzpC)只画创建/更新协调路径：可选fileStore、文件端口、DB回调/身份读回、DivergenceError与显式sync。它不是删除或UnitOfWork事务图，仓库正典与源码仍为维护依据。未使用第三方项目内容作为新Core实现要求。

## 证据与剩余限制

本轮不执行产品全量测试：产品源与合同未改；重点是文档、图模型及独立阅读器。此前2605通过/1跳过属于既有产品运行回执，不升级为本轮结果。独立Atlas helper测试、来源/结构/隔离门、实际SVG渲染和代表视口交互结果应从本轮验证目录读取。no-commit：保留既有未提交Atlas实现供用户统一审阅，本轮未要求提交或发布。
