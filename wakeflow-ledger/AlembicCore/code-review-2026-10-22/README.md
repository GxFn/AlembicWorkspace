# AlembicCore 架构与逐文件审阅

审阅日期：2026-10-22。源码基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`，包 `@alembic/core@0.3.0`。本轮以本地源码、实际下游调用与运行验证为依据，没有修改产品代码。

AlembicCore 的中心是**把项目事实转成可验证、可持久化、可检索、可维护的知识**。它同时提供真实的解析、数据库、搜索、向量、规则检查和工作流实现。宿主负责模型调用、用户交互、工具执行和传输；Core负责共享的数据身份、确定性规则、状态与证据边界。

阅读入口：

- [逐文件审阅清单](file-review.md)：每个跟踪文件的职责、数据流、风险、阅读级别和测试导航。
- [审查发现](findings.md)：已复现问题、触发条件、影响范围与建议验证。
- [验证记录](verification.md)：实际执行命令、结果与未覆盖范围。
- [机器可读清单](file-review.json)：含文件 SHA-256、行数和阅读状态。
- 分模块详解：[项目分析](sections/analysis.md)、[知识与检索](sections/knowledge.md)、[工作流与严格生产](sections/workflows.md)、[基础设施与Guard](sections/foundation.md)、[持续维护](sections/sustain.md)。

本轮为944个Git跟踪文件建立记录：644个生产源码文件、228个测试/fixture文件、20个维护脚本，以及52个配置、文档与资源文件。生产源码共168,818行，测试/fixture共74,813行。

| 范围 | 全文阅读 | 选读/结构核查 | 资产检查 |
| --- | ---: | ---: | ---: |
| 生产源码 | 644 | 0 | 0 |
| 测试/fixtures | 17 | 208 | 3 |
| 脚本 | 20 | 0 | 0 |
| 全部跟踪文件 | 694 | 235 | 15 |

`full`表示实现/声明全文已被实际阅读；`partial`表示关键方法、用例定义或配置结构的选读，不能解释为逐行审计；`asset`是WASM、锁文件、fixture数据的资产检查。测试执行结果另见验证记录。文件清单不含node_modules、dist、Git对象及已有未跟踪的自指符号链接。

## 1. 先区分四组容易混淆的概念

1. **Core 与 core/**：整个包是共享内核；`src/core/` 只是解析、发现和链接的分析叶子。它不是所有层的总控。
2. **ProjectContext 与 RecipeContext**：前者回答项目结构、源码、符号和关系；后者回答已经持久化的知识、来源、检索与关联。它们通过引用身份接合，不能互相替代。
3. **Candidate 与 Recipe**：是同一个 `KnowledgeEntry` 在生命周期中的视图。`kind` 是rule/pattern/fact类别；`dimensionId` 是分析维度；三者不是同一个分类轴。
4. **普通工作流与严格生产**：普通维度任务、提示预算、覆盖建议和CompletenessCritic为执行提供帮助；严格生产另外证明完整事实分母、评审独立性、准入、持久化与发布，不能用“建议覆盖率高”代替严格链的证据。

## 2. 源码分层与真实消费者

| 区域 | 文件 | 行数 | 主要责任 |
| --- | ---: | ---: | --- |
| shared | 47 | 10,013 | 路径/身份/错误与字段分类、语言画像、预算与工具 |
| types | 13 | 1,565 | 跨层DTO与持久化/展示类型桥 |
| domain | 56 | 13,016 | 知识实体、生命周期、维度、项目与Recipe契约 |
| core | 88 | 25,716 | 语法、文件事实、纯链接、发现和框架增强 |
| infrastructure | 68 | 11,695 | 数据库、IO、日志、信号、缓存、向量存储 |
| repository | 37 | 7,569 | 真实SQLite/文件持久化适配与查询 |
| service | 231 | 80,809 | 知识、检索、Guard、项目事实、严格生产与维护编排 |
| workflows | 69 | 12,442 | 计划、briefing、session、coverage、快照与恢复 |
| daemon | 8 | 3,587 | job/runtime/resident状态与持久契约 |
| 公共门面 | 27 | 2,406 | 稳定package入口、兼容别名和装配工厂 |

层方向由 [layer-contract.json](../../../AlembicCore/config/layer-contract.json) 强制执行。`shared → types/domain → repository/service → workflows` 表示常见的能力组合次序；实际运行时import是上层指向依赖下层，`core`分析叶子与`infrastructure`另有批准的边界。类型桥与AST分块/维度迁移的例外被明确登记。

三个真实消费者：Alembic的`lib/`装配进程、HTTP和生成链；AlembicPlugin的`lib/`装配宿主工具与交付；AlembicAgent的`src/`提供模型、工具与评审执行。三者当前均通过`file:../AlembicCore`消费本地包。下游实际import扫描通过，证明当前门面有真实消费者；这不等同于每个新公开入口已在每个外层路径接通。

ContractSpine、FieldTaxonomy与FailureTaxonomy登记接口责任、错误与公开字段政策，并提供元数据校验；它们本身不等于对每份实际payload自动脱敏或拦截。

包有68个export，31 stable、8 provisional、29 transitional。新增/收缩公共入口须同时考虑package.json、barrel、导出预算与下游引用。旧`IDEAgent*`、bootstrap事件/表名、`evolution`门面等有持久化或外层兼容意义，不能全局字符串重命名。

## 3. 项目分析链

```mermaid
flowchart LR
  A[源码目录与项目配置] --> B[ProjectSourceReader / 输入快照]
  B --> C[Discoverer 模块与清单发现]
  B --> D[Tree-sitter 语法解析]
  D --> E[文件事实: 声明 / 引用 / 调用]
  E --> F[纯链接器: module / import / export / heritage]
  C --> G[ProjectContext]
  F --> G
  F --> H[SourceGraph 持久索引]
  H --> I[关系 / callers / impact 查询]
  G --> J[认证事实 Foundation]
  J --> K[计划与严格事实执行]
```

- 语法层负责parser/WASM/plugin和语法容错；文件事实层把单文件转成稳定声明、range与occurrence；链接器通过 `ModuleGraphAccess` 获取事实，不直接读磁盘，歧义时返回未解析。
- Discoverer从Node、SPM、Gradle/JVM、Python、Go、Rust、Dart等清单识别模块和入口；Framework Enhancement把实际依赖事实投射为框架补充与Guard规则。
- ProjectContext沿`space → repo → map → module-layers → module → file-flow/file-symbols → source-slice/anchor-range`逐步缩小范围，携带source refs、partial/freshness/errors和预算。实时查询与冻结回放有不同的输入边界。
- SourceGraph负责持久符号和关系、全量/增量刷新、freshness与reverse traversal。它与ProjectContext共享分析事实，但索引不能反向依赖上层查询协议。
- Foundation负责冻结输入、内容哈希、owner/依赖归属、consumer receipt与readiness。严格计划消费这些认证事实。旧`CodeGraph`命名仍存在，不能据名认定实时严格会话仍由外部SDK执行；当前解析/事实主链已经使用自身实现，native worker主要提供索引增强边。

主要阅读入口：[AstAnalyzer](../../../AlembicCore/src/core/AstAnalyzer.ts)、[文件事实](../../../AlembicCore/src/core/facts/fileFlow.ts)、[导出链接](../../../AlembicCore/src/core/linking/exportTable.ts)、[ProjectContextService](../../../AlembicCore/src/service/project-context/ProjectContextService.ts)、[SourceGraphIndexer](../../../AlembicCore/src/service/source-graph/SourceGraphIndexer.ts)。

## 4. 知识创建、持久化与读取

```mermaid
flowchart LR
  A[候选与来源证据] --> B[统一校验 / 去重 / 融合判断]
  B --> C[KnowledgeService]
  C --> D[commitKnowledgeWrite]
  D --> E[Markdown 文件真相]
  E --> F[SQLite 查询与状态索引]
  F --> G[知识变更事件]
  G --> H[向量代际 / 稀疏索引]
  F --> I[RecipeContext / 检索truth回读]
  H --> I
  I --> J[宿主消费与Guard]
  J --> K[反馈 / 漂移 / 衰退 / 提案]
  K --> C
```

`FieldSpec`、authoring gates和guidance从同一规则来源派生。结构验证、质量评分、来源接地与发布readiness有不同责任。候选通过`RecipeProductionGateway`进入`KnowledgeService`；低质量或待评审内容保持pending/staging，发布active还须满足检索readiness。

配置file store时，单条修改先落Markdown，再写SQLite。文件失败不写DB；文件成功而DB失败抛`DivergenceError`并保留可恢复文件真相，交给sync重建索引。同步批次UoW与单条异步协调器不是同一个事务机制；跨多个文件和DB不承诺整体原子回滚。

来源由`reasoning.sources`与`recipe_source_refs`关联，支持文件/行范围、内容指纹、重命名、漂移。SQLite中的coverage、proposal、session等运行数据有各自持久化责任，不能概括为所有数据库内容都只是Markdown缓存。

主要入口：[KnowledgeEntry](../../../AlembicCore/src/domain/knowledge/KnowledgeEntry.ts)、[KnowledgeService](../../../AlembicCore/src/service/knowledge/KnowledgeService.ts)、[提交协调](../../../AlembicCore/src/service/knowledge/commitKnowledgeWrite.ts)、[文件写入器](../../../AlembicCore/src/service/knowledge/KnowledgeFileWriter.ts)、[RecipeProductionGateway](../../../AlembicCore/src/service/knowledge/RecipeProductionGateway.ts)。

## 5. 搜索与向量的两条演进路径

新检索链是`canonical document set → sparse/dense候选 → Recipe聚合 → live truth回读 → 去孤儿/状态和过滤 → 排序与预算`。每个Recipe每条lane只贡献一次RRF，必要时扩大候选窗口，直到Top-K足够可靠或达到预算。返回向量/语义使用与fallback证据，不能把embedding不可用解释成知识不存在。

`SearchEngine`仍兼容keyword/weighted/semantic/auto、粗排/多信号/会话context boost等既有接口；`KnowledgeRetrievalPort`是统一truth与预算政策的注入入口。RecipeContext的search与prime复用候选身份，prime把已存在的region证据投成内容块。

向量有文件索引和Recipe region两条通路。前者scan→chunk→embed→store；后者从规范Recipe文档生成带来源/代际身份的region。JSON/HNSW是存储实现，SQ8是粗排表示；二进制快照、WAL/CRC与shadow generation支持恢复和原子代际切换。查询接口不应隐式修改region真相。embedding调用由port接入，当前仍有Ollama HTTP兼容实现，不能把“宿主拥有provider运行时”理解为Core完全没有任何网络适配类。

主要入口：[KnowledgeRetrieval](../../../AlembicCore/src/service/search/KnowledgeRetrieval.ts)、[SearchEngine](../../../AlembicCore/src/service/search/SearchEngine.ts)、[VectorService](../../../AlembicCore/src/service/vector/VectorService.ts)、[RecipeVectorGeneration](../../../AlembicCore/src/service/vector/RecipeVectorGeneration.ts)。

## 6. 宿主工作流与严格生产

普通路径：确认的intent/plan→MissionBriefing→稳定analysis units→GenerateSession跟踪维度与候选→dimension completion→coverage/report/snapshot→成功后清所属checkpoint。session是活动状态，snapshot是持久投影；失败或未完成保留恢复点。CompletenessCritic的hint必须来自grounded facts，不能通过补齐数量编造知识。

严格路径：

```mermaid
flowchart TD
  A[认证项目事实 + 确认计划] --> B[完整scope/lens/fact schedule]
  B --> C[真实backend执行 + witness绑定]
  C --> D[Population / Cluster / 归纳 / 反证]
  D --> E[独立语义评审与durable签名]
  E --> F[Fixpoint与Expression闭合]
  F --> G[G1 / 全库Admission / 独立G2]
  G --> H[私有corpus revision真实落库]
  H --> I[来源对账 + Final coverage]
  I --> J[Serving snapshot]
  J --> K[外层发布route切换]
```

这里最重要的是完整性：不能以first-N截掉事实义务；零产出/无模式/去重/合并也要终态证据；被拒或被替代的expression仍消耗attempt预算；文件执行失败时不能把部分harvest包装为完整结果。进程内用WeakMap/私有handle证明真正执行能力，跨进程用批准的trust policy和Ed25519 attestation重验。private revision初始化、恢复、撤销和WAL checkpoint都有真实IO与校验。

需要注意一个当前集成事实：公开统一`createStrictProductionAuthorityReceiptV1`有完整实现与测试，但在本次扫描的三处外层源码中未找到直接调用；外层实际消费了部分fact manifest和严格链模块。不要把“公开入口存在”视作所有外层路径已统一收口。

主要入口：[计划编译](../../../AlembicCore/src/service/plan/intent/coldStartProductionPlan.ts)、[事实执行](../../../AlembicCore/src/service/production/StrictFactExecution.ts)、[严格分析契约](../../../AlembicCore/src/service/production/StrictAnalysisContracts.ts)、[统一authority](../../../AlembicCore/src/service/production/StrictProductionAuthority.ts)、[私有revision与发布契约](../../../AlembicCore/src/service/production/ProductionPersistenceContracts.ts)。

## 7. Guard、持续维护与运行时契约

Guard先合并内置/DB/框架规则，再按language/path/test/scope筛选；regex、跨行启发式、AST与跨文件检查分层执行。结果写入历史，修复消失触发使用反馈，用户反馈驱动规则精度与衰退建议。`uncertain`应让消费者知道规则没能执行，不能等同pass。

Sustain由diff/source health、decay、consolidation、proposal和LifecycleStateMachine组成。proposal有观察/决策/执行阶段；ContentPatcher只操作允许的结构化字段，结果应区分“合法无内容变化”和“写入失败”。本次已证实一个失败被当作合法no-op并markExecuted的问题，详见发现清单。

`daemon/`包含状态持久化、JobStore状态机、resident/runtime/事件展示契约，未实现宿主daemon server。EventBus是进程内at-most-once，SignalBus与JSONL为观测；没有持久消息队列的交付保证。宿主应明确资源生命周期，先flush再dispose。

## 8. 建议的阅读顺序与后续修改边界

先读`package.json`与稳定门面，确定消费接口；然后按一次真实用户链路读实现和测试：项目分析→知识创建/存储→检索→Guard反馈→Sustain；最后读严格生产链、兼容wire及基础设施恢复边界。逐文件清单提供每一步的定位，不必按目录字母顺序反复跳层。

本轮确认问题及风险来自源码审阅，不自动创建TODO、实施派发或新需求。若进入修复，应在Core先补失败场景、保持公开入口/排序/预算/状态机/错误/wire兼容，再验证三个下游消费者；不在外层复制共享算法，也不将完整能力压缩成接口占位。

no-commit：本次没有产品变更，只新增ledger审阅材料；没有提交、分支切换、vendor或release更新。未对真实用户项目进行冷启动、重扫、外部模型调用或发布测试。
