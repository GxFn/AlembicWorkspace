# AlembicCore workflows / plan / production / daemon 审阅笔记

审阅基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。用户任务是只读理解与 review，不是实施修复；未修改产品源码、外层源码、Git 状态或 Wakeflow 控制状态，不产生产品 commit。下述路径均相对 AlembicCore，外层消费者单独注明。源文件逐项记录在 [统一逐文件记录](../file-review.json)。

## 当前架构判断

这里同时承载两条演进历史不同的路径：普通 host-agent 的“维度任务 / 会话 / 覆盖建议”工作流，以及严格生产的“完整冻结事实 / 归纳反证 / 独立评审 / 私有 corpus / 发布证明”工作流。前者的 target、coverage grade、completeness critic 都是 advisory；不能拿它们替代后者的 production authority。旧 `ProjectSnapshot` 已退出生产构建，新主链以 `ProjectContext` 为事实来源，旧 snapshot 类型与 session cache 仅为兼容留下。

Core 实际提供了可运行部分：事实 backend、SQLite private revision 初始化/恢复、会话文件持久化、checkpoint/report/snapshot、覆盖账本写入、状态机与演进算法；模型调用、daemon server、文件监控、终端工具、MCP handler、Skill 安装、public route 真正切换等仍由外层拥有。很多 `Contracts.ts` 含有大量校验和确定性派生逻辑，不能仅凭名字把它们当类型占位。

### 1. 计划事实与严格计划编译

- `service/plan/facts/collectProjectContext.ts:86` 是三宿主共享采集入口。一次 ProjectContext session 中依次请求 `space → repo → map`，map 可携带模块 details；再对选中的少数文件请求 `file-flow / file-symbols / source-slice / anchor-range`。模块来源是 repo 的 canonical partition，不由宿主重猜。maxFiles 限源码库存，不截断用于模块划分的 repo 自有清单。
- `collectContracts.ts` 把 scope、budgets、sourceTag 和真实 collection receipt 显式建模，记录 dropped/filtered seeds、partition 与 source inventory 的不同截断事实。
- `projectSourceFacts.ts` 收集语言/大小/路径事实，排除构建目录；模块文件归属与真正 code file 判断共用。`projectInfoTree.ts:153` 按模块→文件→符号顺序填入字节预算，遗漏写入 meta；完整树经 `transientTransport.ts` 写 `.asd/tmp` 并给引用，不丢失细节。
- `projectInfoTree.ts:1066` 的维度 evidence density 是规划线索：横切维度根据模块规模，语言维度根据真实语言文件份额，框架维度根据检测信号。它不证明知识完整。
- `planIntent.ts` 保留普通 PlanSelection 兼容路线（维度、module binding、预算投影）。严格路线在 `coldStartProductionPlan.ts:701`：验证 certified planning facts、26 维 catalog、10 个 anatomy lenses、cognition lineage、runtime config hard caps 和真实 fact-query catalog，构造完整 module×dimension universe、scope×lens applicability、完整 fact harvest schedule 与 lens bindings。缺所需 backend 或完整基线超 cap 时 fail closed，不用 first-N 裁掉义务。模块/维度数量与语义证据视角分离。

### 2. 严格事实执行与分析收敛

- `service/production/StrictFactExecution.ts:623` 接收 certified frozen artifact、catalog、schedule、subject bindings、witness bindings/authority 与真实 backend registry。
- Subject binding 从认证 inventory 派生 repository/owner-module 的完整文件分母；witness factory 核对 Evidence Ledger 的实际 `code.read` 内容与 frozen bytes、行范围、blob 和 ProjectContext file-ref。Backend 和 witness authority 的进程内身份在私有 WeakMap 中登记，复制对象或自报 `executeFile` 不能获取执行权限。
- AST backend 使用真正 Tree-sitter runtime 与 fixture 校验；ProjectContext backend 使用认证的 request outcome；config backend 调用现有 Nx/React Native/Flutter 解析器并先做 JSON 语法门。未知语言、缺绑定、backend失败和截断都产生明确非成功回执。
- 一个完整 subject 逐文件执行；同一 harvest 可跨 scale 重用，文件事实之外再产出明确 premise-backed aggregate fact。一文件失败时不发布该 harvest 的部分事实，但每文件 staged / discarded / emitted 数组保留守恒，避免把局部结果装成完整结果。
- `StrictAnalysisContracts.ts` 建模 FactRecord、ObservationPopulation、KnowledgeCluster、induction、falsification、typed gate return、expression-set lineage、schedule expansion 和 fixpoint。Population 包含 duplicate/excluded/error/no-pattern 等处置分母；cluster 保留 observation 与 fact 归属；零假说、无模式、合并/去重等不能只靠一个字符串标记获得授权。
- `createAnalysisFixpointReceiptV1:2613` 要求最终 schedule 每义务都有终态，没有 failed/unknown，cluster 无 unresolved，并绑定 population、cluster、induction、falsification。Producer expression-set 必须完整版本链、唯一 terminal head；历史 rejected/superseded 表达式仍消耗 candidate attempt 预算。

### 3. 独立语义评审与统一 authority

- `SemanticDispositionReviewExecution.ts` 有 V1–V4 兼容面。当前 V4 的路径从真实 Evidence Ledger snapshot、witness、完整执行回执生成 evidence authority，按 harvest group 保存同一证据跨义务/scale 的完整关系。
- `createAgentSemanticDispositionReviewHostGatewayV4:1883` 保存真正 host adapter 的 WeakMap authority；执行前核对已加载 reviewer 模型回执，调用固定 compiled prompt；只接受成功、无工具调用的 JSON decision，核对 request/prompt/context/decision/output hash，要求 evaluator 与 Producer 的 run/invocation/output 独立，拒绝重复调用坐标和重复输出。
- `DurableSemanticDispositionReviewAuthority.ts:453` 的 V5 gateway 通过 evidenceStore.load 真取证据、每次 load 唯一，生成 host execution 后用 Ed25519 签名。Main 端 `assert...V5:765` 不依赖原进程 WeakMap，而依赖预先批准的 trust policy，核对 signer、模型配置、证据加载 receipt、harvest-group覆盖、签名与完整 request。不能以任务 payload 自带的 key root 充当 Main 信任配置。
- `StrictProductionAuthority.ts:319` 是统一公共验收函数：重放 schedule lineage → fact execution → population → disposition review / durable attestation → cluster / transitions → induction / falsification / empty decision → expression closure → fixpoint → candidate batch / serial admission / terminal evidence 逐条守恒。重复、缺失、孤立、跨 run/fixpoint/revision 的证据被拒绝。
- 外层搜索事实：`Alembic/lib/recipe-pipeline/generate/strict/StrictFactExecutionRuntime.ts:167` 和 `StrictAnalysisRuntime.ts:619` 实际消费 fact manifest 校验。当前未在 `Alembic/lib`、`AlembicPlugin/lib`、`AlembicAgent/src` 找到 `createStrictProductionAuthorityReceiptV1` 的直接调用，因此“统一入口可用”与“外层所有路径均已接入统一入口”不能划等号。

### 4. 私有 corpus、落库、发布与恢复

- `ProductionPersistenceContracts.ts:198` 真正创建新私有 revision：固定 run/revision namespace、leaf 原先必须不存在、逐层 lstat/realpath 禁 symlink、绑定 projectScope/config/runtime/credential symbol，运行真实 migration 并检查 migration artifact 哈希集合、017、SQLite integrity/FK、空 corpus。
- 活跃 revision handle 由私有 Symbol/WeakSet 授权。replace 要求同 run、新 revision、新 fixpoint，封旧 root 后 revoke，关闭全部已注册 DB runtime。`rehydrate...:398` 只打开已有 revision，不新建不 migration；校验 sealed init receipt、当前 context、root identity、migration bundle/ledger 与 SQLite。
- 准入链为 G1 硬轴 → 完整 accepted corpus inspection → dedup/consolidation Admission → 独立 G2 六轴/novelty/duplicate 决策。`prepareRecipePersistenceV1:967` 用 run/fixpoint/revision/admission/fingerprint 派生 deterministic Recipe ID，同时绑定期望 DB/file hash 和 journal step；真正 Gateway 写入后 receipt 要求实际 ID、fingerprint、hash、lifecycle 均一致。
- SourceRef/reasoning/bridge 的 reconciliation 必须有非空且一致的 ref 集合；随后生成 run/manifest/plan/cell/module production binding。Candidate attempt batch 排序、cap 和 serial admission ledger 确保每条只观察已实际 accepted 的 predecessor。
- Candidate coverage 与 final coverage 分开，不能拿 pending/content-ready 冒充 ready。Serving snapshot manifest 绑定 candidate data、final coverage、validation、vector generation、certified facts、source revision 和 fixpoint。Public route 只含消费者中立身份；Core 的恢复判定使用 exact canonical bytes 区分未写、rename已成功和冲突，真实 route 的磁盘切换在外层。
- `createPrivateCorpusRevisionCheckpointV1:2330` 做 FULL WAL checkpoint 并检查 busy/log/checkpointed，只有 committed WAL 全入主 DB 才签数据库 hash。

### 5. 宿主任务、会话与普通rescan

- `workflows/project-index/ProjectIndexPlan.ts:63` 是 full/incremental 两种入口计划的合流点。冷启动固定 full-reset；host-agent full 的清理根是 dataRoot，扫描根可提升到 ProjectScope controlRoot 并受成员 sourceFolders 限定；内部 full-reset 指向成员根会拒绝。旧 `cold-start/` 与 `knowledge-rescan/` 文件只是兼容 re-export。
- `HostAgentAnalysisPacketBuilder.ts:121` 把 ProjectContext refs 变为稳定 unit、requiredReadSet、结构证据、completion contract、degraded flags 和进度 seed。稳定键含 scope/folder/qualifiedPath/fqn/entity/line/symbol，短 alias 仅展示。默认最多12个维度unit，每维度最多8 refs；这是提示投影预算，不是事实总体完整度。
- `MissionBriefingBuilder.ts:893` 把 ProjectContext 映射为架构、技术栈、依赖、维度SOP、submission schema、tier顺序和session；`ProjectContextBriefingFacts.ts` 明确每段来自哪类真实事实。旧AST/callGraph缺席字段返回空/null，不另造数据。
- `GenerateSession.ts` 负责每项目阻塞lease、维度完成、submission tracker、hints、2h TTL 与 active-sessions.json 原子rename保存；`MiningSessionStore` 保存维度报告并保留历史序列化字段；`HostAgentSubmissionTracker` 保存候选/引用/拒绝/负空间和四轴启发式质量分。
- `KnowledgeRescanPlanner.ts:202` 对现有Recipe按 diff impact → sourceRef健康 → lifecycle 依次分类；真正drift产update提案，dead产metabolism deprecate提案，Gateway通常进入观察窗口而非直接删除。`KnowledgeRescanPlanBuilder` 按确认目标和ledger覆盖算gap：gap>0 produce；无gap但衰退或文件变更 verify-only；否则skip。per-module×dimension cellPlans是额外坐标。
- `CoverageLedgerBuilder / Write / Advisor` 计算与写入覆盖格、deferred格和deepMining轮次；收敛/边际收益/轮数上限只给建议，不自动派工。`CompletenessCritic` 一直 `shouldBlockCompletion:false`，无真实grounding不给候选hint，noPadding+reason可返回exhausted。
- `persistWorkflowResult` 先写SQLite snapshot与JSON report，只有两者都成功才清理所属session checkpoint；失败/skip保留恢复点。报告history保留100条索引，文件快照按项目保留5份。

### 6. Daemon / resident contract 层

`DaemonState` 持久运行状态和独立entrypoint registry，后者跨优雅退出保留以供外层重启；`JobStore` 实现queued/running到终态的单向状态机，终态不被迟到worker覆盖。Runtime/Resident/ProjectRuntimeContracts 统一 route、feature owner、health/readiness、错误taxonomy和项目身份；不实现HTTP server。JobProcessEvent区分developer-facing/machine-only/raw-provider/secret/hidden-reasoning，developer view默认只投影允许显示事件；JobDisplaySnapshot用JSON wire规范化后sha256保证落盘读回 checksum 一致，并显式保存 evidenceIncomplete。

## 已验证的发现

### P2：序列化 FactRecord 的内容改变不使生产 authority 失效

定位：`src/service/production/StrictAnalysisContracts.ts:982`，关联 `StrictFactExecution.ts:1224` 与 `StrictProductionAuthority.ts:443`。

`validateFactRecordGraphV1` 检查重复 factId、premise 存在、derived witness 与无环，但不重建每条 fact 的 valueHash/factId。manifest校验绑定的是保留的factId集合而非实际value。复现使用仓库现有完整正常authority fixture：baseline公开入口通过；`structuredClone(authorityInput)` 后只把 direct fact.value 改成矛盾内容，保留全部witness/receipts/population/fixpoint/G1/Admission/G2/hash，再调用同一公开统一authority，仍通过且authorityHash完全相同。

证据：`workflows-fact-authority-probe.ts` + `workflows-source-loader.mjs`。结果 `baselinePassed=true, tamperedPassed=true, unchangedAuthorityHash=true`，新value的真实SHA与保留valueHash不同。直接加载当前 `src/`，不是陈旧dist。

界限：未声称普通冻结的内存对象可直接修改，也未证明完整外层发布能够被利用；触发需要序列化/结构复制后事实内容变化。Core公开重验入口及外层当前的manifest重验均无法检测该变化，是完整性校验缺口。建议在公共重验边界由原始witness/value重新派生FactRecord并比较全部权威字段，再做图/manifest守恒。

### P2：同dataRoot双manager交错更新会丢维度完成状态

定位：`src/workflows/surfaces/host-agent/session/GenerateSession.ts:723`。

`#persist` 把当前manager内存中的整个sessionsByProject写回磁盘；普通session onChange前没有读最新磁盘、revision CAS或共享写锁。A创建session，B恢复同一session完成architecture后，A的旧live对象完成quality，磁盘最终只剩quality完成记录。该问题不要求真正同时写，仅两个合法manager顺序交错即可。lease无法防止同一session恢复后两个writer并存。

证据：`workflows-session-probe.ts` 直接加载src，结果 before.completedDimIds=[architecture]，after.completedDimIds=[quality]，lostCompletedDimension=true。临时dataRoot已清理。现有测试`GenerateSessionManager.test.ts:379`在第二次写之前额外createSession触发load，所以未覆盖普通onChange情形。

界限：单manager顺序操作不受该复现影响。建议明确单writer约束或引入持久revision/锁及按session的并发更新策略；仅rename保证文件不半写，不能解决丢更新。

## 其他观察（未升为确认bug）

- Briefing压缩使用字符串.length而非UTF-8 bytes，而且ProjectContext段在压缩后附加；现有limitBytes应视为尽力压缩，不能宣称硬预算。真实MCP是否再做外层budget需要下游核验。
- Source snapshot读取失败回落空内容hash、SessionSupport解析dataRoot失败退内存、若干兼容normalize路径缺少日志；属于观测与降级一致性检查点。
- `StrictFactExecution` registry factory 使用localeCompare排序，而输入重验使用默认sort。当前内置family ID正常；扩展ID字符集需补针对性验证。
- 私有revision初始化失败会留下已创建leaf；同revision重试拒绝。这是fail-closed行为，宿主恢复/重试协议应有明确处理，不能自动删除证据。
- 未把仅contract可调用等同于所有外层真实消费均已接通；消费者扫描结果如上。建议后续单独做外层strict全路径接入核验，属于本次代码事实观察，不自动扩张为实施需求。

## 验证与审阅覆盖

主agent报告的基线验证：TypeScript `npm run build:check` 通过；低并发全量tests为213文件通过、1跳过，2605测试通过、1跳过，273.69s。本分组没有重复跑全套，只运行以上两个最小源码probe；本分组执行的 `git diff --check` 通过，HEAD保持基线。

本agent清单151条：111条full、40条partial；其中110个生产源文件全部按缺失区间补齐并全文审阅，另1个测试文件全文；13个sustain生产文件由另一agent接手，合并前不计入本agent覆盖。full表示文件全部实现已实际阅读，源文件readRanges现均为1至文件末尾。测试大多只审查测试用例定义/覆盖主题，不能宣称全文审查fixture与每条assertion。其中`GenerateSessionManager.test.ts`全文；`StrictSemanticEvidenceAuthority.test.ts`额外实读完整公开authority正常链fixture并用于复现。

生产源码补读覆盖了所有legacy版本、类型声明、辅助投影、路径归一化与预算分支。没有把自动索引、符号扫描或测试通过等同于全文代码审查。测试的40条partial状态保留，供最终总报告准确区分“生产代码逐文件全文review”与“测试套件运行/覆盖主题检查”。
