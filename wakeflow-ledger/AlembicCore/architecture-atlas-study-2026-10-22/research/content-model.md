# Wakeflow Atlas 内容模型研究与 AlembicCore 专题建议

研究日期：2026-10-22。角色：有界只读研究辅助；本材料是主代理的审阅输入，不是需求接受、实施授权或控制状态。未修改任何产品仓库、Wakeflow 源码或控制状态，未运行 build、图谱门或产品测试。

## 1. 结论

Wakeflow Atlas 值得借用的是一套“可回到真实代码的审阅文档协议”，并非某种 Mermaid 目录模板：`maps/` 是内容正典；每张图只回答一种问题；每条重要箭头都回到文件/符号/测试；当前事实、历史结果、目标设计、宿主观察分开。阅读器只呈现这些材料，不能生成业务事实。

AlembicCore 适合沿用这套方法，但应以自身 package exports、层约束、知识持久化、源码事实、严格生产证据为主轴。不能复制 Wakeflow 的 Demand、Controller、Pod 或宿主 MCP 分层，也不能把 Core 的完整服务实现压缩成“接口合同层”。

先形成 Core 基线、语义台账与 3 条纵切样板，再扩大专题。AlembicAgent 后续复用方法和证据格式，但它的模型调用、工具执行、回合、评审执行属于另一条责任轴，不宜与 Core 事实混进同一当前代码图。

## 2. 本次实际阅读与证据范围

- Wakeflow 根 `AGENTS.md`、Atlas `AGENTS.md`、Atlas `README.md`、`maps/README.md`、`maps/00-agentic-diagram-standard.md`。
- 17 个专题 README 的责任、边界、当前结论与导航；精选完整深读 `06-implementation-delivery-review/{file-dependencies,runtime-call-flow,state-and-recovery}.md`，以及 `01-overall-architecture/review-evidence.md`。
- `plans/diagram-refresh-register.md` 的历史更新规程；当前入口所指 `plans/review-2026-10-04-diagnostic-bundles/` 中 tooling semantic records、review coverage、import graph、map reconciliation、validation provenance 及其 Markdown 叙述。
- Core 上轮 `code-review-2026-10-22/{README,verification,findings,file-review.json}.md/json`；当前 `package.json`、`config/layer-contract.json` 与相关门面、纵切代码、聚焦测试断言。
- 下游只读样本：Alembic 的 `lib/injection/modules/{KnowledgeModule,InfraModule}.ts`、`lib/project-facts/`、`lib/recipe-pipeline/generate/strict/`；AlembicAgent 的 `src/` 公共 Core import 定位。这里不是三个下游仓库的重新全量审阅。

路径约定：本报告中 `atlas/` 指 Wakeflow 仓库的 `wakeflow-architecture-atlas/`；`Core:` 指 AlembicCore 根；`Main:` 指 Alembic 根；`Agent:` 指 AlembicAgent 根。全部路径都可按这些根复验。

## 3. Atlas 的内容正典与权威顺序

`atlas/AGENTS.md` 明确将 `maps/**/*.md` 的 Markdown/Mermaid 设为内容正典，`src/` 阅读器、FigJam、SVG、截图和 HTML 是派生面。判断当前实现的优先级是生产 TS/Schema/聚焦测试 → 闭合审阅单元和可复验记录 → 活跃设计背景 → 历史图文。任务完成自述不能代替源码、diff 和测试。

这形成三个不同轴：

| 轴 | 回答的问题 | 不能越权证明 |
| --- | --- | --- |
| 源码/合同 | 实现允许哪些行为，谁生产消费 | 某次运行已执行、某项需求被接受 |
| 审阅/图谱 | 人对这批字节理解到了哪里，边的依据是什么 | 运行时状态、Controller 决定 |
| 执行回执 | 哪次、哪组输入、哪种环境实际观察到了什么 | 未来输入、所有分支、来源认证 |

`maps/README.md` 并非按目录让读者机械浏览，而是按问题路由，并提供“理解产品 / 排障 / 维护源码”三条阅读路线。17 个专题横跨总体、Foundation、配置、事件、任务、投递、评审、测试、宿主、业务接力、Kernel、Endpoint、Requirement、Evidence、Pod、Observation、制品合同。其目的不是让目录等同架构层，而是让一个用户问题能沿着入口→流程→失败恢复→边级证据下钻。

## 4. 视图分类与一张图的审阅包

`maps/00-agentic-diagram-standard.md` 定义两个正交维度：合同/执行平面，以及 L0–L5 深度；L0–L2 更关注总体、领域和纵切，L3–L5 进入文件、符号、状态和验证。它没有把“低层越详细”当成唯一质量标准。

| 编号 | 内容 | Core 应用方式 |
| --- | --- | --- |
| A0 | 总体架构 | exports、层约束、稳定门面、宿主边界 |
| A1 | 权威关系 | Markdown、SQLite 业务表、源码索引、向量代际、session/snapshot 的不同事实责任 |
| D0 | 变更影响 | diff→公开入口/消费者/状态/测试/图页，不把 import closure 当全量影响结论 |
| V0 | 纵切 | 一次项目查询、知识创建、严格生产怎样获得可观察结果 |
| F0 | 静态文件导入 | 自动生成完整数据，再精选有界子图；区分 runtime/type-only |
| F1 | 实际符号调用 | 读定义、调用点和注入点，标实参/结果/副作用 |
| S0 | 持久状态 | 生命周期、revision、generation、job/session 变化及守卫 |
| R0 | 恢复 | file-first 分歧、WAL checkpoint、索引重建、取消和幂等重放 |
| E0 | 证据 | 需求/代码/断言/运行/结果，带未覆盖和未运行范围 |

完整流程审阅要求至少 V0+F0+F1；涉及持久状态或外部效果需 S0/R0。真实实现中的失败、降级、未知与恢复要有具体节点；缺生产者/消费者的未来能力只画明确停止点，不通过一堆虚构灰节点补完整。

单张图的最低资料包是：明确问题与非目标、中文标题/节点/边、中文 accTitle/accDescr、紧邻术语表、稳定节点和边 ID、路径/符号/输入/输出/副作用表、状态/计划/投影/观察分责、失败与恢复、正负例证据、未运行项、上下层导航。推荐一图不超过约 15 节点/20 关系；超出时拆分、分区或交互下钻。序列图参与者建议不超过 8 个。

## 5. Edge 证据如何落地，何处仍需人工判断

代表样本 `atlas/maps/06-implementation-delivery-review/` 的三张图故意不互相替代：

- `file-dependencies.md` 只有精选直接 import；边证据明确写“未覆盖：此边仅声明静态 import，由 AST 核验”，并另列被折叠的绑定、worktree、事件仓储、测试 attempt。
- `runtime-call-flow.md` 把 `deriveDeliveryDisposition` 的 resolution/hook/宿主回执优先级、accepted/rejected/indeterminate 分支逐边连接到代码；异常 query 的独立回退另表说明，明确 unavailable 被测不等于 incomplete 的全部交叉组合已测。
- `state-and-recovery.md` 区分原信封 rearm 与结果 callback 重发，写清代际、许可、fence、静默阈值、是否新建 attempt。它没有把“收到许可”画成“实际发送”。

测试证据只有三种合法语义：

1. `test/path.ts#symbol`：测试真实使用该符号。
2. `间接覆盖：test/path.ts#symbol（经某个入口）`：明确间接关系。
3. `未覆盖：原因`：不混挂测试路径暗示通过。

Wakeflow 使用 `tests/`，Core 使用 `test/`；检查器移植必须配置根，不可把所有 Core 测试误判缺失。`testEvidence: anchored` 的强制检查要求符号在测试 AST 中出现，注释不算；这能排除“同名测试文件=覆盖”的错误，仍不能证明符号被调用、断言关联正确、所有分支覆盖，更不能代替运行结果。Core 应额外记录 `caseTitle / assertedBehavior / scenarioKind / evidenceOrigin`，并人工核对断言。

符号定位建议保留“仓库相对路径 + 导出 owner + 内部方法 + 核验提交”，行号仅作为快照辅助。稳定 edge ID 不可在关系变更后悄悄复用；更新须记录保留、退休和替代。

## 6. 语义台账、继承、漂移与验证来源

当前 semantic 样本 `plans/review-2026-10-04-diagnostic-bundles/tooling-files.json` 每条记录有：path、sha256、reviewDepth=semantic、reviewedAt、method、responsibility、branches、effects、consumers、tests、limits。它描述的是对行为的理解，不只是文件库存。

`review-coverage.json` 把本轮新语义复核与同字节继承分开：407 手写文件中 5 条本轮记录、402 条继承；另记 95 Schema、95 generated、314 测试相关 TS。继承记录保存前一覆盖文件和 SHA、recordNumber、原 semantic ledger path/recordNumber/源 SHA；`inheritedLedgerDigests` 继续绑定原材料。generated/schema/tests 不重复包装为手写语义重审。

`import-graph.json` 保存 nodes(path, sha256, symbols) 与 edges(from,to,kind=static-local-import)，并明确“静态本地导入库存，不生成语义或执行结论”。后续 Core 版本应至少再区分 import/export、type-only/runtime、可解析动态 import、资源读取和外部包，避免将 linter 豁免的类型桥误画成运行时耦合。

frontmatter 的 `sourceFingerprint` 覆盖 sourcePaths/schemaPaths/testPaths/refreshTriggers 展开的排序相对路径及字节，用来发现陈旧；基线提交只是已提交基点，dirty 输入要写 `in-progress-worktree` 并交代未提交范围。发现 hash 不符，应读差异→重新核实生产消费与断言→改图/表/状态→再更新 hash；“重新算 hash 后 check 绿”不是复核。

状态合同使用 `current-code / in-progress-worktree / stale / historical / target-design`；目标设计要有 accepted ADR 支撑并物理分图，旧轮次资料保持原始基线。`plans/diagram-refresh-register.md` 已显式标 historical，里面旧工具数、Config 版本与未来方案只能解释当时变更过程，不能被当前 README 链接自动升级为现状。

`validation-provenance.json/md` 绑定 sourceIdentity(commit、dirty、整体 digest、fileCount、lockfileDigest、制品摘要)，分别登记 quick、中断 gate、预算 timeout、最终 gate、artifact、CLI、修前反例、修后回读、Atlas 渲染与视觉观察。它保留先前失败，没有用重跑成功覆盖历史；`local-unsigned-receipt` 明示来源未签名。渲染通过证明图能呈现，结构通过证明路径与证据格式，产品测试通过证明相应路径；三者相互独立。

## 7. 实际局限：应学习方法，不复制“当前”结论

本次只读 SHA 对账发现 Atlas 的“当前”实际上是 2026-10-04 快照，已经明显落后当前 Wakeflow：

| 项目 | 2026-10-22 只读观察 |
| --- | --- |
| Wakeflow HEAD | `98c65c81920ec5dfd99ab4bfa039fddbdfae84c5` |
| latest coverage 基线 | `04769897ea0376112eb1c052223aa546045f5a45` |
| 407 条历史手写记录 | 同字节 65；字节变化 334；路径缺失 8 |
| 当前 tracked src/tooling 手写 TS 新增 | 相比旧清单新增 25；不含 generated |
| 当前 maps 实际库存 | 82 份 Markdown、112 个 Mermaid fenced blocks |
| 文档残留 | README 主段 112 图，尾部仍写 110；17 专题 README 仍写 38 工具，主页写 47 |

方法：逐项读取 latest coverage 的 handwritten.path/sha256，与当前文件 bytes 的 SHA-256 对比；新文件按 `git ls-files src tooling`、`.ts` 后缀、排除 `/generated/` 后作集合差。结果说明文档应被当成历史方法样本，不支持 2026-10-22 的 Wakeflow 全部当前调用结论。本轮没有修改其状态或运行它的检查器。

还有四项需要在 Core 方案中直接避免：

- 计数写在首页、专题、台账和验收多个地方容易过期；应由单一 inventory 汇总生成，手写段落仅解释本轮范围。
- 同字节继承只证明文件没变；消费者、配置、相关测试、依赖预算改变也可能影响语义。因此要跟踪 dependency/context fingerprint，关键消费者变化应触发补审。Wakeflow 本轮已对同字节 I/O 加新消费者做补审，是可借用的例子。
- JSON 内自摘要匹配仅证明自洽。其诊断包真实记录过“diagnosisStatus=passed 却无成功调用”在重算自摘要后仍被接受，后续补必要条件才拒绝；Core 不可把自述 passed/semantic 字段自动视为事实。
- 测试锚点、全量测试通过、单张图可渲染分别只支撑有限结论。没有 coverage instrumentation 时，不能把人工阅读比例或 symbol occurrence 写成断言覆盖率。

## 8. Core 现有资料可怎样继承

本次重新按 SHA-256 核对上轮 `file-review.json` 的 944 条路径：当前 HEAD 仍为 `35302912ac2efaa6a1bc65fdc112a16da75d845f`，944 条全部同字节，无缺失。可作为首轮 Atlas 的 seed inventory 和历史阅读记录，不需要把全部文件重新宣称本轮逐行审阅。

但原记录的 `readLevel=full/partial/asset`、responsibility、flow、risks、testRefs 与 Atlas 的 semantic record 不是同一合同。尤其原测试多数是选读，`testRefs` 没有逐边符号/具体断言。迁移时应保留原始阅读级别和来源，将足够的记录标“继承阅读证据”，在纵切边上补 owner、调用点、状态、失败、具体测试断言；不要机械把 full 全部改名 semantic-complete。

上轮 11 个问题应进入受影响页面的已知限制并回指 findings/probe，而不是被“流程闭环”掩盖。例如 R01 事实内容/authority、R02 symlink 根边界、R05 re-export 遮蔽、R06 提取失败被计 parsed、R09 补丁失败仍 executed、R11 多 manager 持久化丢维度。Atlas 学习不自动授权修复这些产品问题。

## 9. Core 专题目录候选

下面 17 个专题按 Core 实际能力聚合，不按 Wakeflow 目录照搬；编号只作为导航。首轮先做 01、03、06/07、10、15 中的三条样板链，再逐步展开。

| 专题候选 | 回答的问题 | 主要来源 |
| --- | --- | --- |
| 01-overall-package-boundaries | 哪些能力属于 Core，宿主从哪里接入 | package.json、src/index.ts、公共门面、config/layer-contract.json、config/public-api-boundary.json、真实下游 |
| 02-workspace-config-io | 项目身份、配置、路径、读写和取消边界 | src/shared、src/infrastructure/config、src/infrastructure/io、workspace/config/io 门面 |
| 03-database-and-repositories | 哪类数据是权威、索引或缓存，事务/迁移如何恢复 | src/infrastructure/database、src/repository、database/repositories 门面 |
| 04-syntax-facts-linking | 语法、单文件事实、跨文件链接分别保证什么 | src/core/ast、facts、linking、analysis、AstAnalyzer |
| 05-discovery-and-intelligence | 如何识别模块、框架、入口和架构信号 | src/core/discovery、enhancement、capability、project-context-capabilities |
| 06-project-context | 从 space/repo 缩到 source/anchor，如何限预算和冻结读取 | src/domain/project-context、src/service/project-context，排除 foundation/relations 后按共享模块交叉引用 |
| 07-source-graph | generation、incremental、relations、impact 与 freshness | src/domain/source-graph、src/repository/source-graph、src/service/source-graph、project-context/relations |
| 08-certified-project-facts | 哪些输入可被认证、回放与消费 | src/service/project-context/foundation、projectContextFoundation.ts |
| 09-planning-and-host-agent-workflows | intent→plan→briefing→session→coverage/checkpoint | src/service/plan、src/workflows、src/service/bootstrap；宿主模型/工具执行画外边界 |
| 10-knowledge-authoring-and-persistence | candidate/recipe 的门禁、生命周期、file-first 与 sync | src/domain/knowledge、src/service/knowledge、knowledge/repository、SourceRef |
| 11-retrieval-and-recipe-context | 候选召回后如何按 live truth/状态/预算返回 | src/service/search、src/service/recipe-context、search/recipe-context 门面 |
| 12-vector-generations | 文件与 Recipe region 两条索引如何构建和恢复 | src/service/vector、src/infrastructure/vector、vector 门面 |
| 13-guard-and-feedback | 规则如何筛选、执行、记录不确定和反馈 | src/service/guard、Guard repository、guard 门面 |
| 14-sustain-and-proposals | drift/decay/consolidation/proposal 如何改变知识 | src/service/sustain、domain/evolution、proposal/source refs repositories |
| 15-strict-production-authority | 完整事实分母→独立评审→G1/Admission/G2→私有revision→发布证据 | src/service/production、strict plan、knowledge prepared path；外层 runtime 只读佐证 |
| 16-daemon-events-and-lifecycle | job/runtime/resident 与进程内事件、信号、销毁顺序 | src/daemon、src/infrastructure/event、src/infrastructure/signal、src/infrastructure/logging |
| 17-contracts-tooling-and-verification | exports/wire/迁移/边界门如何约束交付 | config、scripts、四道边界测试、契约/预算/兼容测试、产品发布说明 |

每个文件应有一个 owning topic，可有多个 referenced topics。facade、共享基础设施和测试通过多对多链接服务多个纵切，不能重复计入语义覆盖分母。资产/WASM、迁移、生成物、维护脚本、测试分别库存。

## 10. 真实纵切 A：源码 → 关系索引 → ProjectContext 查询

用户问题：某个符号从哪里来、谁调用它，源码变化后旧证据还能否引用？

| 链节 | 已核对的代码/公开接缝 | 状态或证据 |
| --- | --- | --- |
| 公开入口 | `Core:src/project-context.ts` 导出 `ProjectContext`、`withProjectContextSession`、`createProjectRelations`、`openProjectRelationsStore` | `@alembic/core/project-context` 的真实公共入口 |
| 稳定输入 | `ProjectContextService.ts#execute`、`withProjectContextSession` → FileAnalysisSession/sourceReader | 请求串行、owner signal、退出后拒新请求、排空后 assertInputsComplete、finally dispose |
| 关系装配 | `service/project-context/relations/ProjectRelations.ts#openProjectRelationsStore/createProjectRelations` | 打开独立 source-index SQLite 或消费注入 repository；宿主选择位置和关闭 |
| 建索引 | `service/source-graph/SourceGraphLifecycle.ts` → `SourceGraphIndexer.buildFull/buildIncremental` | inventory、内容hash、indexIdentity；引擎/预算变化全重建；目标/配置变化使未改文件重链接 |
| 事实和链接 | `SourceGraphFileAnalyzer.ts#analyzeInventoryFile` → core/facts；`SourceGraphLinker.ts#linkFile` → core/linking | 完整文件/符号/边；外部CodeGraph增强边为可选来源，不能与自身确定性边混为一类 |
| 持久化 | `repository/source-graph/SourceGraphRepository.ts#SourceGraphRepositoryImpl.replaceGeneration` | generation 的 snapshot/files/symbols/edges；真实SQLite事务细节须在样板实现时逐行补证 |
| 查询与证据 | `SourceGraphQueryService.search/relations/callers/impact`；ProjectRelations 投影到协议 ref | 查询时重新核正文hash，stale/unavailable不返回伪“当前正文”；查询不偷偷重建代际 |

当前可直接绑定的测试锚点与断言：

- `test/SourceGraphIndexer.test.ts#SourceGraphIndexer`：全量、增量、同长度且 mtime 保持的内容变化；依赖目标变化/消失/恢复时 importer 仍重连；取消前不发布；解析缺口沿用而不变 fresh。
- `test/SourceGraphQueryService.test.ts#SourceGraphService`（文件真实构造该服务，经该入口间接走查询 owner）：source symlink 出界、stale 正文抑制、后续发现漂移时移除先前 fresh sections、无确定性 test edge 时 validationPlan=unknown。最终落图时确认此符号 AST 定位并列具体 case title。
- `test/ProjectContextStrictSession.test.ts#withCodeGraphProjectContextSession`：离线配置回放、严格 inventory 边界；`test/ProjectContextCancellation.test.ts` 具体符号需按边补核。

失败必须分开：没有代际 / 解析部分失败 / 不支持语言 / 外部引擎失败 / 取消 / 读取时正文漂移。上一轮 R05/R06 作为已知缺陷明确列出，不因主链可运行而省略。

下游定位：`Main:lib/project-facts/ProjectContextConsumerFacts.ts`、`CertifiedProjectFactsRuntime.ts` 真实 import 公共 ProjectContext 门面；更细关系查询外层入口需要样板批次补审，不能由一个 import 推断所有 query kind 均接通。

## 11. 真实纵切 B：知识创建 → file-first / SQLite → 分歧恢复

用户问题：一次创建或更新怎样成为 durable 知识；文件成功而数据库失败后怎样恢复？

| 链节 | 已核对的代码/公开接缝 | 结果与边界 |
| --- | --- | --- |
| 宿主装配 | `Main:lib/injection/modules/KnowledgeModule.ts#register` 注入 repository、fileWriter、eventBus；InfraModule 构造 writer/sync | 是完整真实消费者，不是抽象 port 自证 |
| 公开入口 | `Core:src/knowledge.ts` 导出 KnowledgeService/KnowledgeFileWriter/KnowledgeSyncService/RecipeProductionGateway | `@alembic/core/knowledge` |
| 创作入口 | `RecipeProductionGateway.create` → `KnowledgeService.create` | 统一校验/去重/融合；不是所有 direct create 都强制经过 Gateway，图需分入口 |
| 提交次序 | `KnowledgeService.create` → `commitKnowledgeWrite` → `KnowledgeFileStore.persist` → repository.create | 先文件、后DB、再readback id；fileStore缺失有显式legacy DB-only分支 |
| 文件落地 | `KnowledgeFileWriter` | 临时写、fsync、rename、目录fsync；归属/碰撞/路径规则与生命周期搬移另图 |
| 分歧分类 | `commitKnowledgeWrite` | 文件失败抛 FileWriteError，DB不动；文件已成功但DB失败/读回不符抛 DivergenceError，保留文件真相 |
| 恢复 | `KnowledgeSyncService.sync/syncAll` → RawDbSyncAdapter | 从 candidates/recipes Markdown 重建索引；审计失败抛 PersistenceError，部分读取/解析错误跳过并报告；孤儿deprecate有显式warn路径 |
| 衍生维护 | KnowledgeService events；syncAll 显式 await vector maintenance | 事件/向量失败和主持久化不能画成同一个跨资源原子事务；sync直写不依赖 service event |

真实断言 `test/KnowledgeServicePersistence.test.ts#KnowledgeService` 中 “commits durable truth that survives synchronization”“aborts before DB mutation…” 和参数化 divergence 三故障，明确检查 DB、事件空集、DROP TRIGGER 后 sync 恢复。它是比“文件名匹配”更强的边证据。`test/KnowledgeFileWriter.test.ts#KnowledgeFileWriter` 覆盖文件写入/重命名故障；具体节点仍按case核对。

A1 必须说明：Markdown 是配置 fileStore 时知识内容真相，SQLite 的知识条目是可恢复索引；但 coverage/proposal/session 等表有自己的业务持久化责任，不能把整库宣称缓存。S0 可画 Knowledge lifecycle，R0 单独画 file-before-DB、DB readback mismatch、sync 重建。上一轮 RecipeContext R07/R08 在下一条检索链页面链接，不能把持久化通过当成检索过滤正确。

## 12. 真实纵切 C：严格事实 → 独立评审 → 私有 revision → 发布合同

用户问题：严格生产如何证明完整事实分母与终态守恒，怎样落到独立私有库，哪些发布动作仍属于外层？

| 链节 | 已核对定位 | 当前边界 |
| --- | --- | --- |
| 公共门面 | `Core:src/production.ts`、`src/workspace.ts`、`src/knowledge.ts` | 生产合同、私有revision、prepared Recipe写路径分别有真实导出 |
| 计划/事实执行 | `service/plan/intent/coldStartProductionPlan.ts`；`service/production/StrictFactExecution.ts#executeStrictFactScheduleV1` | 每 frozen subject 真backend执行；witness与冻结字节绑定；失败不得留下看似完整的部分facts |
| 分析/评审 | StrictAnalysisContracts、SemanticDispositionReviewExecution、DurableSemanticDispositionReviewAuthority | population/cluster/归纳/反证/表达/空结果都要终态和独立评审；跨进程durable trust与进程内authority分开 |
| 统一核验 | `StrictProductionAuthority.ts#createStrictProductionAuthorityReceiptV1` | 顺序验证 schedule lineage、facts、population、review、cluster、analysis、expression、fixpoint、candidate/admission/预算，再生成hash |
| 私有落库 | `ProductionPersistenceContracts.ts#initializePrivateCorpusRevisionV1` | 私有路径、scope与migration hash验证后打开真实DB、跑migrations，建立受管handle；失败close；旧handle有撤销边界 |
| 持久准入 | `RecipeProductionGateway` strict prepared path + G1/Admission/G2 receipts | 真实落库和prepared ID/readback；persist-before-consumed可幂等恢复 |
| Final/Serving | `createFinalCoverageBindingReceiptV1`、`createServingSnapshotManifestV1`、`preparePublicKnowledgeRouteV1` | 明确候选覆盖与最终serving绑定不同；canonical bytes与source/hash一致 |
| 外层消费者 | `Main:lib/recipe-pipeline/generate/strict/{StrictFactExecutionRuntime,StrictPrivateCorpusRuntime,StrictFinalizationRuntime}.ts` | 实际调用executeStrictFactSchedule、initialize/rehydrate、preparePublicKnowledgeRoute；外层route安装/切换另作宿主效果 |

必须显著保留一个集成限制：上轮三下游扫描未找到 `createStrictProductionAuthorityReceiptV1` 的直接外层调用；本次 Main rg 也没有命中。该统一入口是已实现且有测试的 Core 能力，不能画成“所有外层生产必经统一入口”。图中应把已有模块消费链与统一入口的接通范围分开，并将“统一收口”作为需验证的外层接线，而非本轮新增需求。

可绑定测试：

- `test/StrictFactExecution.test.ts#executeStrictFactScheduleV1`：真实AST执行覆盖全部 frozen files；伪造/重绑witness拒绝；backend缺失、部分失败、unsupported language区分。
- `test/StrictSemanticEvidenceAuthority.test.ts#createStrictProductionAuthorityReceiptV1`：全链primitives通过一个公开合同消费，拒自述/自审、空执行和错绑；需要标明上轮R01仍为已确认限制，不能只罗列正例。
- `test/ProductionPersistenceContracts.test.ts#initializePrivateCorpusRevisionV1`：路径逃逸/symlink/旧上下文/迁移漂移拒绝，WAL未checkpoint不能签回执；`#classifyPublicKnowledgeRouteRecoveryV1` 精确字节恢复，语义相同字节不同亦拒绝。
- `test/StrictPreparedRecipeGateway.test.ts#RecipeProductionGateway`：完整accepted corpus，G1→Admission→G2错链拒绝，write-before-journal-consumed崩溃重放不生成第二个Recipe。

此纵切至少拆成 V0 总览、F1 事实执行、F1 准入/持久、A1 证据权威、R0 revision/WAL/route恢复；不能把上千行验证器压成一个“校验通过”节点。

## 13. 推荐的维护循环与完成标准

1. 冻结输入：commit、dirty范围、tracked inventory、各源文件SHA、exports、层合同与下游consumer样本。
2. 建立差额：新增/变化/删除/原字节继承；保留原记录和验证来源，不重写历史。
3. 先逐行为学习再绘图：从用户问题定位真实入口、消费者、存储、错误与测试，形成 semantic notes。
4. 自动提取 F0；人工选边并读使用点生成 F1；存在状态/IO再补 S0/R0；每条边填精确证据和未覆盖原因。
5. 对照原始目标、公开入口与边界：不能把服务实施画成薄类型，也不能把宿主能力搬入 Core。
6. 分别检查结构/符号/import/测试锚点/指纹/链接，再实际 Mermaid 渲染与可读性检查；这不是产品测试代跑。
7. 运行最小必要的产品验证或引用已有同字节回执，清楚记录来源、时刻、输入、未运行项；只做文档方案无需 build。
8. 发布阅读入口后，变更触发对应 topic 的差异复核；旧图未复核应标 stale；目录改名要连带重核语义而不是只修链接。

推荐验收单位是“一个纵切审阅包”，不是页数、图数或全仓文件计数：有真实producer/consumer，边证据闭合，状态与恢复真实，正负例范围可解释，已知缺陷不隐藏，源字节绑定明确，图能渲染且在默认视口可读。首轮不要求照搬 Wakeflow 的 82 页/112 图，也不以全自动生成一张大图充当深入理解。

本材料 no-commit 理由：本轮为只读学习及临时研究报告，无产品变更、无 Atlas 实施，因而没有产品提交、构建、发布、vendor或控制状态动作。
