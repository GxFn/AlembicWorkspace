# AlembicAgent 项目理解与代码审阅

日期：2026-10-22。基线提交：`dabfb4faeb59784fa7f421b28eba385118bcf485`。

**已完成293个产品源文件与23个脚本的逐文件实现正文阅读，串起服务入口、运行内核、AI协议、工具执行、分层记忆、领域任务、严格生产和发布验证流程。** 本次确认6项P2代码问题；另有文档漂移和代码已登记的跨仓缺口。没有修改产品代码、创建分支或提交。

审阅开始时已有脱敏改动；过程中同一工作树继续出现脱敏、摘要策略及公开兼容面的修改。原始全面审阅和后来的有界差异审阅分开记录，不能把报告当成会随工作树自动更新的实时验收。

## 阅读入口与覆盖

| 材料 | 内容 |
| --- | --- |
| [文件级索引](file-review.md) | 入场561个文件的职责、流程和实际阅读层级；源文件逐一列出 |
| [机器覆盖清单](coverage.json) | 每文件阅读版本/current SHA、并发变化标记、关联测试 |
| [执行内核](runtime-review.md) | ReAct、退出/预算、输入装配、管道、事件、PCV及R1/R2 |
| [工具与策略](tools-review.md) | 7工具22动作、权限、宿主端口、知识提交、安全、缓存及TOOLS-F1/F2 |
| [AI、记忆、上下文与提示词](ai-memory-review.md) | 五种provider、协议续接、可靠性、三层记忆、压缩、脱敏及AM-01 |
| [编排、领域运行与严格生产](orchestration-review.md) | Profile、两套扇出、六类run、Pipeline、G1/G2、证据authority及ORCH-01 |
| [构建与发布](build-release-review.md) | 本地Core依赖、15出口、构建/CI/发布门、评估与consumer probe |
| [验证记录](verification.md) | 实际运行命令、结果、快照边界和未执行事项 |
| [Runtime差异](delta-runtime-review.md)、[编排差异](delta-orchestration-review.md)、[脱敏差异](delta-ai-memory-note.md) | 审阅期间到达的摘要声明/兼容面收窄，以及Cookie精确输出不一致 |

入场源文件合计106,494行；脚本6,961行。`full`表示完整实现主体、类型和字符串数据已读，长文件允许经TypeScript printer去掉纯注释后分段读取，关键合同注释另读。测试/fixture共212文件、186个测试suite全部建立结构索引，并对关键用例定向或全文阅读；**没有声称12.8万行测试正文都被逐行审完**。源文件coverage中的tests是关联入口，实际测试阅读层级独立记录。

## 项目定位

这是可被产品宿主嵌入的Agent运行时包，不是独立CLI/daemon，也不重新实现Codex。Agent负责非确定性分析与工具编排的确定性边界；Core负责知识/工作流/项目事实/搜索等确定性能力；宿主负责凭据、服务注入、真实进程隔离、UI、后台任务与持久资源位置。

`@alembic/core`通过`file:../AlembicCore`接入，实际node_modules链接已确认指向相邻源码仓库。15个公开包入口是服务、runtime、AI、memory/context、profiles、prompts、tasks、runs、production/evaluation及工具runtime等精确出口，禁止通配深导入。源码是TypeScript + ESM/NodeNext，最低Node22；本次实际验证进程为Node24.19.0。

## 总调用图

```mermaid
flowchart TD
  Host[宿主注入 provider / router / Core ports] --> Service[AgentService.run]
  Domain[plan / scan / evolution / relation / translation / module mining] --> Service
  Profile[ProfileRegistry + preset + StageFactory] --> Compile[ProfileCompiler]
  Service --> Compile
  Compile --> Coord{是否跨单元协调}
  Coord -->|tiered / parallel| Coordinator[AgentRunCoordinator]
  Coordinator -->|独立 child Runtime| Service
  Coord -->|单次运行| Builder[RuntimeBuilder]
  Builder --> Runtime[AgentRuntime.execute]
  Runtime --> Strategy[Single / Pipeline / FanOutStrategy]
  Strategy --> Loop[同一 reactLoop]
  Loop --> Input[退出检查 + 压缩 + 输入装配/计量]
  Input --> Provider[AiProvider → LLMGateway → SDK Transport]
  Provider --> Response{响应}
  Response -->|工具调用| Pipeline[ToolExecutionPipeline]
  Pipeline --> Router[ToolRouterAdapter → ToolRouter → Handler]
  Router --> Core[Core公开端口 / 宿主服务 / 项目文件]
  Router --> Receipt[回执 + Evidence Ledger + 历史]
  Receipt --> Loop
  Response -->|文本| Phase[阶段推进 / 总结]
  Phase --> Loop
  Phase --> Result[Service执行状态 + 业务outcome + 已确认产物]
  Memory[ActiveContext / SessionStore / PersistentMemory] --> Input
```

## 运行时如何做事

Host准备`AgentRunInput`，Service校验与编译profile，Builder装配能力、策略、policy、模型和工具。Runtime本身不按“不同Agent类型”分裂：chat、分析、生产和进化均复用同一ReAct循环，差异由配置、阶段和端口决定。

每轮先处理退出和预算，再压缩/装配输入；模型输出工具调用时，每轮最多8个，按顺序执行。完整默认工具链是：动作白名单→参数大小→SafetyPolicy→阶段门→受snapshot约束的重复缓存→宿主router。after按注册正序执行，含证据采集、Tracker、trace、提交登记；不是反向回卷。

成功、失败、取消、超时、部分结果必须分开。外部写入已开始后，取消不意味着回滚；没有完整写回执时标记unknown/readback，不能重试制造重复。后置处理失败也保留已经确认的工具回执。资源按run/view/revision隔离，有损裁剪会使读取视图失效，结束时释放宿主scope。

AgentState是运行过程的观察投影；Pipeline outcome是业务阶段结果；Service.status是执行分类；知识created/readiness/publication是另外的持久化事实。legacy `abandoned`有可读分析文本时仍可返回Service success，这是已存在的约定，消费者必须读取业务outcome。

## AI和工具的分工

Provider门面不执行工具。Gateway持有模型路由、参数规范化、并发、重试、429冷却和熔断；SDK transport只负责单次原生协议。Runtime持有阶段、预算与工具执行权。DeepSeek文本兼容调用有独立ID/诊断，不能与原生tool call混为一谈。

| 工具 | 动作数 | 实际作用 |
| --- | ---: | --- |
| code | 5 | search/read/outline/structure/write；真实路径边界、批量部分失败、读取指纹与写前新鲜度 |
| terminal | 1 | exec；静态shell检查、可选只读allowlist、宿主sandbox，未接线默认拒绝 |
| knowledge | 5 | prime/search/detail/submit/manage；Core拥有知识生命周期和最终准入 |
| graph | 2 | overview/query；通过真实宿主方法读取，不复制图算法 |
| memory | 4 | save/recall/note_finding/get_previous_evidence；工作记忆与会话能力分别接线 |
| evidence | 2 | 对已采台账get/search；符合条件的源码证据可受控逐字回读 |
| meta | 3 | tools/plan/review；内省受当前权限过滤，缺存储不能假报已记录 |

工具注册表的manifest主要描述能力；timeout/approval等声明不都意味着有执行消费者。真正约束必须追到Policy、Router、Handler和宿主。静态命令过滤也不等同OS隔离；Evolution目前硬关闭执行仓库代码的测试/lint命令，仍有两个retained-rules预期失败钉，不能未经修复恢复开关。

## 记忆、证据和压缩

工作记忆ActiveContext保留当前scope的观察、发现和计划；SessionStore保留跨维度报告/反思/证据索引/检查点；PersistentMemory通过宿主SQLite句柄与Core schema做跨会话召回和固化。embedding sidecar以profile与content hash约束复用，故障回退词法检索。

ContextWindow维护Provider投影，L1缩短旧工具结果，L2合并普通消息，L3折叠旧工具回合，L4通过结构化记忆包调用模型摘要且默认关闭。压缩不是语义无损，更新读取视图、保留工具配对和续接边界是必要保护。

`EvidenceCapture → EvidenceLedgerStore`保存模型真正获得的工具观察并给E-n引用；`EvidenceCollector → AnalysisArtifact`提供有界代码片段与groundedFiles。PCV只观察输入/工具/发现/门控关系，默认不阻断。严格生产authority依靠真实store身份、完整台账/hash/执行绑定；同形对象或同一个hash不能替代完整验证。

## 业务编排与严格生产

普通知识挖掘主线为`analyze → quality_gate → produce → rejection_gate`；可前置进化。门控可要求重新分析、只补note_finding或无工具摘要重写；不能由修复微阶段创造新的事实。

生产generate/module session由AgentRunCoordinator切分并创建独立child Runtime；公开FanOutStrategy则在同一Runtime中执行item strategy。它们对失败的汇总不同，本次ORCH-01就在后者，不能错误归因到前者。

严格链为冻结facts→strict Plan→宿主真实fact queries→population/Analyst提案→独立审查封印→G1/fixpoint→Producer lineage/表达→G2→Core/宿主终态。严格认知阶段没有工具权限，Agent不自行实现事实执行和知识入库裁决。

**严格链仍有代码已登记的跨仓缺口：G2身份坐标不可比较、verdict在Agent/宿主/Core间重复推导，以及模型省略host-sealed字段后的宿主补齐顺序。** 它们有测试/注释证据；5个G2 `it.fails`属于预期失败。公共consumer probe通过证明受控包接线、Core执行器、ledger、签名/负例验证可运行，不证明真实provider冷启动全链已完成。

## 本次确证的6项问题

| 优先级 / 标识 | 位置 | 触发与影响 | 证据 |
| --- | --- | --- | --- |
| P2 · AM-01 | `memory/MemoryConsolidator.ts:300` | clearPreviousBootstrap=true且候选非空但trim后全无效：先删旧bootstrap，再全部skip，事务正常提交 | [内存Store/Episodic probe](ai-memory-probe-results.json) |
| P2 · ORCH-01 | `strategies/FanOutStrategy.ts:209`、`service/AgentService.ts:555` | 所有item抛错仍生成非空摘要，Service丢掉itemResults并返回success | [真实Runtime→Service控制probe](orchestration-review.md) |
| P2 · R1 | `runtime/LLMInputMeasurement.ts:185` | DeepSeek实际回放的独立reasoningContent漏计，超长输入可越过最终预算守卫 | [100k字符本地SDK投影probe](runtime-probes.json) |
| P2 · R2 | `runtime/finalAnswer.ts:62` | MEMORY全局删除先于围栏保护，合法示例代码块被清空 | [反引号/波浪线围栏probe](runtime-probes.json) |
| P2 · TOOLS-F1 | `tools/runtime/handlers/terminal.ts:483` | 显式启用unsandboxed分支的本地timeout被转137并丢失来源，信封变error | [本地短sleep probe](tools-probes.json) |
| P2 · TOOLS-F2 | `tools/runtime/handlers/terminal.ts:140` | 安全/allowlist确实拒绝执行，但回执为error且blockedTools为空，丢失拒绝分类 | [零执行spy probe](tools-probes.json) |

上述位置除tools外省略共同前缀`src/agent/`；tools位置前缀为`src/`。修复建议和触发边界在各子报告中。本次只审阅，没有把建议升级为实施包或修改代码。

另有文档P3：`docs/tool-pipeline.md:25`仍把已退出默认链的memory observation写在after顺序中；`evidence.get`的registry描述也落后于受控源码回读实现。历史census与test-reports应按其记录日期阅读，不能当作当前运行证据。

## 如何继续阅读代码

建议沿一次真实请求读：`AgentService`→`AgentProfileCompiler`→`AgentRuntimeBuilder`→`AgentRuntime`→`ToolExecutionPipeline`→`ToolRouterAdapter/router`→目标handler。随后按业务选择`runs`和`PipelineStrategy`；追证据时从`EvidenceCapture`到ledger/authoring，追模型时从`AiProvider`到Gateway/transport，追记忆时从prompt和Coordinator进入具体store/retriever。

后续修复可先解决记忆替换保护、全失败状态和最终输入预算三个会影响数据/控制判断的问题，再处理答复保真与终端状态分类。严格生产已登记缺口需沿原Core/宿主边界协同完成。本轮没有发送外部消息、派发工作或改变控制器状态。

no-commit理由：研究审阅任务；本次产物仅为ledger报告和复现材料。产品工作树中的其他修改保留，报告中的快照与差异记录用于辨别它们。

最终定向检查153通过、1失败（Cookie输出合同不一致）；原全量与隔离重跑的不同快照结果、workspace config-authority验证阻碍详见verification.md。本次未宣称当前工作树全绿。
