# AlembicCore knowledge / storage / search / vector review

- 日期：2026-10-22。
- 基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。
- 范围：273文件，约71,039行；197个生产源码文件已全文审阅，73个测试文件选读，3个fixture资产检查。测试setup/全部断言与fixture不属于逐行全文审计。
- 交付：[统一逐文件记录](../file-review.json) 逐文件记录职责、流程、阅读等级、风险、直接 import 测试导航；`knowledge-probes.mjs` 与 `knowledge-probes.jsonl` 保存三项确认问题的复现。testRefs 是导航，不代表覆盖率。
- 未修改产品源代码；no-commit 理由：任务是只读架构理解与 review，临时报告交主代理整理到 ledger。未写 Wakeflow 控制状态、未处理其他窗口派发。

## 总体结构

这里的主对象是 `KnowledgeEntry`。candidate 与 recipe 是同一实体的不同生命周期；`kind` 描述 rule/pattern/fact，而 `knowledgeType` 和 `dimensionId` 是分类/所属维度。`Content / Relations / Constraints / Reasoning / Quality / Stats` 值对象负责 JSON 归一和兼容字段，六态表由 `Lifecycle.ts` 拥有。文档头还残留“三态简化版”等历史说明，实际行为应以六态表和测试为准。

持久化有明确主次：Markdown 是知识完整真相，SQLite 是查询/状态索引；vector store 又是可再生成的派生索引。源码图、coverage、generation快照、proposal等运行数据则各有专用 SQLite 表。外层通过 stable package facade 与注入 ports 装配 Core；Core 本身提供实际数据库、算法和工作流原语，而非只有类型接口。

## 关键链路

### 1. 维度和创作标准

`DimensionRegistry → BaseDimensions / DimensionCatalogPayload → 宿主 briefing/plan`。目录只提供全量维度事实与语言/框架适用性，不替宿主选择维度。运行时维度归属由 `RecipeDimension` 集中解旧 category/tags/agentNotes，同时影响存储 bucket。

`FieldSpec + gateRules + contentContract + depthContract → UnifiedValidator / validateAgainst / renderGuidance`。结构、内容、唯一性是分阶段诊断；来源解析、graph hash验证、session scope 都由 typed port 注入，domain 不读磁盘。opportunistic profile 只移除来源文件数下限和冷启动session要求，其他规则不因此整体放宽。深度分属于价值评价与生成反馈，不是新的硬准入门；style waiver 仅豁免明确软规则。

重要入口：`src/domain/knowledge/UnifiedValidator.ts:94`、`recipe-authoring-spec/gateRules.ts:607`、`DimensionCatalogPayload.ts:98`。门禁/指引的“同源”是数据来源约束，不能误解成所有执行入口自动执行三阶段：Gateway 常规 create 调用 UnifiedValidator；宿主另外注入来源/图/session规则。

### 2. 生产、发布与文件优先写入

常规流程为 `RecipeProductionGateway.createOrStage → create → schema validation → 会话去重 → 磁盘相似度 → consolidation → KnowledgeService.create → ConfidenceRouter → commitKnowledgeWrite → 文件 → repository → 关系/审计/事件`。consolidation 可以产生 proposal/blocked；quality评分是创建后的补充。批量结果逐项区分 created/rejected/merged/blocked/duplicates，不是批量事务。

`KnowledgeService.update` 白名单拒绝 lifecycle 管理字段；`publish/restore` 在进入 active 前执行相同 retrieval readiness。对已 active 条目的普通内容/profile编辑不自动执行新的发布转移，这是既有测试明确允许的行为。

`commitKnowledgeWrite` 处理异步单条 repository，`KnowledgeUnitOfWork` 处理同步事务批次。二者文件先成功；DB失败保留文件真相并抛 `DivergenceError`，通过 sync 修复。文件批次不宣称可原子回滚：已经覆盖的旧真相不可贸然删除。`KnowledgeFileWriter` 有所有权核对、碰撞拒绝、temp-write/fsync/rename/dir-fsync，生命周期搬移复用该路径。

strict 生产另走 `admitCandidate / persistPreparedReviewedCandidate`：G1 receipt、authoring fingerprint、accepted corpus、admission/G2、journal授权与prepared ID一一绑定，成功后再检查持久化读回。第二轮已补齐该文件全部辅助谓词：corpus完整性及hash由契约再验证，structural失败与exact重复分开，semantic match留receipt证据，pendingSemanticReview严格路径不接受为终态；写后核对各receipt hash、DB/file hash与prepared身份。全文理解不等于形式化安全证明。

关键位置：`KnowledgeService.ts:152,298,454,854,966`；`commitKnowledgeWrite.ts:13`；`KnowledgeUnitOfWork.ts:94`；`RecipeProductionGateway.ts:602,633,693,766`。

### 3. 同步、来源与漂移

`KnowledgeSyncService.sync` 扫描 candidates/recipes，解析完整wire，记录手改hash审计，upsert DB，再检测没有同步ID的孤儿。`syncAll` 在直接DB变动后 await canonical vector maintenance，不依靠不存在的 KnowledgeService事件。

`SourceRefReconciler` 从 `reasoning.sources` 维护 `recipe_source_refs`，保存文件/region指纹、stale/renamed/drifted状态，支持project-scope身份与git基线。首次填空指纹不误判漂移；region内变才变drifted。`driftClassifier` 区分整块代码换了行号与内容实变。`RecipeFreshnessService` 把一次Recipe的来源刷新、bridge状态与region向量刷新组合起来。

关键位置：`KnowledgeSyncService.ts:101,151,446`；`RecipeSourceRefRepository.ts:62`；`SourceRefReconciler.ts:145,217,931`。注意公开文档中“source refs只有文件粒度”的旧说明已与支持范围后缀的仓储实现不完全一致，见下面确认缺陷。

### 4. 检索候选的权威来源

`RecipeRetrieval` 把 native profile 或旧知识已有字段投影为 intent/guidance/implementation/rationale 文档集，sparse/dense都用这份内容身份。不会为旧中文条目编造技术英文事实。readiness查真实profile/语义/来源身份，embedding是否在线仅产生warning，不改变知识真相是否可发布。

`HybridCandidateRetriever → KnowledgeTruthProjector → KnowledgeRetrievalPolicy` 才是新的统一检索路径：query embedding与sparse并发召回；region按Recipe聚合；回读SQLite剔除孤儿/废弃和不匹配过滤；每Recipe每lane只贡献一次RRF；窗口逐步扩大直至Top-K顺序有充分界限、候选耗尽或预算达到。原始dense similarity与稀疏分数作证据保留。缺provider/circuit open/lane错误显式返回fallback，truth回读失败不泄出未经核验候选。

`SearchEngine` 仍保留 keyword/weighted/semantic/auto兼容接口、结构字段scorer、粗排/七信号排序、缓存、详情补齐和source drift降权；新 wiring 应优先传 `KnowledgeRetrievalPort`。`RecipeContext.search/prime` 共用canonical candidate IDs，prime只是把region证据投影成块，缺region不改写候选真相。

关键位置：`RecipeRetrieval.ts:218,365`；`KnowledgeRetrieval.ts:136,257,451`；`SearchEngine.ts:216`。

### 5. 向量与查询/写入边界

文件通路是 `IndexingPipeline scan → Chunker(AST/section/fixed) → sourceHash增量 → BatchEmbedder → store`。query/doc embedding目的有独立port；旧单API provider通过适配层诚实报告对称能力。`OllamaEmbedProvider` 是HTTP客户端，不负责安装/下载模型。

Recipe通路是 `canonical document set → RecipeRegionVectorIndex → region chunks + identity metadata → explicit sync`。完整集合删除要求显式authoritative Recipe IDs，子集刷新不删其他Recipe；活条目的旧chunk要等replacement写后读回成功才删。

`RecipeVectorGenerationManager` 构建shadow→manifest/完整inspection→router CAS原子激活，失败仍保旧generation。`VectorLifecycleCoordinator` 用事件队列增量维护，删除Recipe不依赖embedding在线，flush/destroy等待终态清理。读接口与写接口以 `VectorIndexReader/Writer` 拆开；普通搜索不会现场生成region。

HNSW实现是纯JS多层近邻图，SQ8是粗排编码而非替代原始向量；ASVEC保存图/向量/metadata，WAL有CRC32及并发flush恢复。第二轮已全文阅读这些基础算法及恢复交错代码；这提供实现理解，不代表所有并发/崩溃场景已逐项运行复现。HNSW层级采样有随机性、L0使用M0=2M，删节点保留slot，快照压缩重编号。SQ8用于近邻遍历粗排，最终返回候选用原始向量余弦重排。

## 确认发现

### P2：RecipeContext裸文件查询会丢掉有界引用

`src/service/recipe-context/handlers/sourceRefs.ts:53-55` 对源路径再做字符串严格相等。仓储 `RecipeSourceRefRepository.ts:62-86` 已有意让查询 `src/main.ts` 返回 `src/main.ts:3-9`，handler又把它过滤掉，返回空并产生unresolved。file/basename路径也存在同类范围后缀语义需要一起核对。

复现 `knowledge-probes.mjs` 第二条：repositoryRows有一个active引用，returnedRefs为空。既有仓储测试 `RecipeSourceRefRepositoryFloor.test.ts:82` 明确保裸文件覆盖range；`RecipeContextService.test.ts:342` 的handler用例只有不带范围的路径，因此遗漏这个集成边界。建议由Core在该handler复用共享source-path归一，并增加真实仓储→adapter→handler回归。

### P2：RecipeContext list过滤语义在adapter中丢失

`src/service/recipe-context/adapters/knowledgeReadPort.ts:63-89` 没有透传moduleName，tags只取第一项。入口 `payload.ts:43-70` 接受它们，list handler没有后过滤。请求限定payments模块可以收到全部模块；多标签OR查询会静默缩为首标签，缺少应返回的记录。

第一条probe收到 `{moduleName:'payments',tags:['safe','reviewed']}`，下游仅获得 `{tag:'safe'}`。现有adapter测试覆盖get投影/NotFound，没有list过滤契约；service测试的fake read port不暴露真实适配器丢字段。建议先明确真实KnowledgeService/repository支持面，再实现准确过滤和分页总数，不能简单对一页结果后过滤冒充正确分页。

### P2：来源resolver将根外symlink内容认作项目内证据

`src/service/knowledge/FsSourceRefResolver.ts:39-79` 只验证lexical路径，随后stat/read跟随symlink。第三条probe在临时project内建立linked.ts指向兄弟目录文本，得到 `{accepted:true,externalBytes:'outside project evidence',symlinkEscapesRoot:true}`。这直接影响接地事实边界；是否允许特定项目外路径应有明确策略，不能由symlink隐式扩大。

真实消费方：`AlembicPlugin/lib/injection/modules/KnowledgeModule.ts:54` 和 `Alembic/lib/injection/modules/KnowledgeModule.ts:55` 将此resolver用于深度接地。`FsGraphRefVerifier.ts:30-51` 同样使用lexical containment；本次未单独运行graph版probe。主代理另核验写边界，可按真实影响合并汇报，勿推断不存在的攻击者权限/外传链路。

## 未确认为缺陷的观察与覆盖空白

- `RecipePathRewriter.ts:115-134` 仍先改DB再直接writeFileSync，绕过已统一的file-first协调。需要注入写盘失败验证是否形成可观察分歧，以及sync是否覆盖回旧文本；本次不把静态观察标为运行复现结论。
- `KnowledgeSyncService` 的per-file read/parse失败不加入syncedIds，随后orphan判断不再确认文件是否仍存在；应补“文件存在但暂时不可读”的同步用例。向量IndexingPipeline测试已经有扫描失败不能推断删除的相邻原则。
- `DatabaseConnection` 的撤销根marker检查沿lexical路径，而active handle登记使用canonical根；symlink别名新连接是否绕过私有corpus撤销，需结合私有corpus调用链由主代理核验。
- migration 007删除旧proposal类型与migration 006的proposal FK兼容，以及旧Drizzle singleton多连接fallback，值得专项迁移/多实例测试；这里只读到了定义，不追加未经证实的严重度。
- 重点测试证据横跨真实SQLite、Markdown往返、UoW失败、检索truth、向量WAL。它们显著强于仅mock接口测试，但 passing suite 不代表上述adapter集成边界已被覆盖。

## 验证与下游接入

本组独立运行三项read-only逻辑probe（仅创建并移除自有临时fixture），成功复现上述行为。全量验证由主代理执行并告知：`npm run build:check`通过；低并发Vitest为213 passed / 1 skipped文件、2605 passed / 1 skipped测试、273.69秒。本组未重复跑全套，也未运行真实Ollama/外部AI端点。

下游应从`@alembic/core/knowledge`、`/database`、`/repositories`、`/search`、`/vector`、`/recipe-context`等稳定入口接入（具体exports由主代理最终核验），显式注入数据库与source/vector ports，优先canonical retrieval并保留fallback和source drift诊断。任何修复都应先落在Core源仓库；本次review不授权修改外层仓库或发布快照。

## 第二轮补读补充的运行语义

- SourceRefReconciler本轮发现变化后保存新的contentFp并标drifted；下一轮若文件不再变化，会回active。它追踪相邻核对轮次的文件变化，不是把drifted永久锁到知识修复完成。这是目前源码行为，报告不把它简化为永久待修状态。
- SearchEngine兼容层的auto/semantic可走canonical检索，canonical结果跳过旧Coarse/MultiSignal重排；keyword始终合并canonical sparse文档facts补足SQL LIKE遗漏的profile字段。缓存有context时绕过，普通缓存key纳入type/limit/mode/rank/group/metadata；incremental refresh用秒级含边界水位。
- KnowledgeService自动关系发现只取最多3条，先把relations写回Markdown/DB，再投射边；删除期间通过任务token与计数撤销后台回写，防止删后复活。
- SyncCoordinator的terminal删除失败会把未完成identity重放回待处理队列，并让flush抛错；普通upsert失败/缺provider则记录后等待后续权威reconcile。这两种失败语义不能混同。
- VectorService.incrementalUpdate当前对非空changedFiles仍调用全量pipeline force模式，并未按文件过滤；batchSync仍是旧entry_竞争向量路径，canonicalRecipe更新使用region生成；validate()的legacy entry检查主要统计，不等于完整generation inspection。
- JSON vector adapter为旧小规模后端，load/save仍best-effort silent catch；HNSW显式flush则传播快照失败并保dirty/WAL，destroy的同步兼容void入口只记录保存错误。调用方对持久化承诺必须选正确入口。
- IndexingPipeline对所有权、完整扫描和确证ENOENT后才删旧块；文件来源ID用base64url避免斜杠/下划线碰撞，并保留既有已核实sourcePath绑定。分块→enrich→embedding发生在dryRun写入门之前，dryRun仅不做store upsert/delete/clear。
- ASVEC布局校验覆盖header、vector/graph计数和引用、可选metadata区，snapshot使用同目录temp→rename并继承既有mode；元数据JSON损坏容忍与完整二进制布局校验是不同边界。
