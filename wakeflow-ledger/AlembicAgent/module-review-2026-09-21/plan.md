# Agent 分区域维护计划

日期：2026-09-21。用户已授权继续逐文件审阅、目录整理、实现及接口优化，并按长期区域任务推进。基线：`447b625`，272 个源码文件、72 个测试文件，最近一次完整检查为 1316 项通过。

当前状态：**R01–R09首轮审阅及R10–R14 Runtime/工具接口职责收敛已完成**。最新提交 `819f71a`，完整检查2035项通过（68测试文件）。当前281源码均有当前内容审阅记录，0局部、0待审；Agent提交与410文件验证快照一致。各轮历史证据及验证限制保留在下文。

本计划是本窗口的直接用户任务清单，不是新的 Wakeflow demand、dispatch 或跨仓授权。代码和提交仅在 Agent 现有 `main`；长期审阅记录在本台账，原始验证输出在 Agent ignored `tmp/agent-module-review-2026-09-21/`。相邻产品仅作只读消费证据；不改控制器状态、不创建分支或 worktree、不调用真实模型。

## 完成定义

所有源码文件均有基于当前内容的职责、调用者/依赖、接口输入输出、错误/取消/部分结果和测试结论。仅扫描文件名不算审阅完成；局部阅读明确标为 partial。每项变更须保留真实能力、公共包出口与宿主兼容，缺陷先复现、同入口回归；文件搬迁须有消费者扫描和替代入口。测试按行为所有者整理，保留独有场景。受保护工具兼容层的退役仍按既有决策门执行。

完成一个区域再推进下一区域；遇到跨区依赖，只修改本项闭环必须涉及的消费者。发现的问题记录 owner、证据、修复路径和优先级，不用目录重命名代替修复。`files.json` 保存逐文件状态、基线摘要及验证记录；源码变化后重新核对已审阅结论。

## 区域与次序

| 区域 | 归属 | 基线文件数 | 重点 | 当前状态 |
| --- | --- | ---: | --- | --- |
| R01 | shared | 7 | 取消、期限、并发、序列化、路径/资源和文本工具的单一职责 | complete（当前8文件） |
| R02 | ai | 45 | DTO/错误、配置、model registry、provider、gateway、transport 与管理层 | complete（当前43文件） |
| R03 | tools/kernel + catalog | 17 | 合同、schema、选择、权限及查询入口 | complete（当前18文件） |
| R04 | tools/runtime + workflow | 58 | adapter、准入、执行、handler、cache、compressor 的真实宿主链 | complete（当前60文件，含tools/index） |
| R05 | runtime + strategies + policies + coordination | 49 | 运行生命周期、事件/hook、循环拆分、策略及跨任务状态 | complete（当前53文件，含R10/R11内部模块） |
| R06 | context + memory + prompts | 29 | 上下文预算、压缩、记忆读写和提示装配 | complete（当前30文件） |
| R07 | evidence + production + evaluation | 24 | 证据真值、严格生产、评估及可恢复性 | complete（当前25文件，含R12内部资源模块） |
| R08 | service + profiles + runs + tasks | 34 | 对外用例装配、配置编译和各执行入口 | complete（当前36文件） |
| R09 | root exports + agent/domain/utils 等 | 8 | 包出口、薄封装、内部边界；收尾审查 scripts/config/docs/test 归属 | complete（含R04的tools/index收口） |

原执行顺序：R01 → R05 的生命周期与通知切片 → R02 → R03/R04 → R05 剩余循环与策略 → R06 → R07 → R08 → R09。推进期间只局部核对的消费接口曾标记 partial；现已在对应区域及 R09 全部回收。

## 首项闭环：基础生命周期与观察通知

1. 审閱 shared 全部文件、事件/hook/诊断文件，以及 AgentRuntime.execute 和 AgentService 的终态接入。
2. 已定位的疑点逐项复现：超长 timer 溢出；取消后仍等待不合作策略；超时回调中的同步完成覆盖超时；通知观察者异常中断执行；订阅列表变更与 request/reply 清理。
3. 优先复用现有 `runOperation`；纯观察者辅助若跨 AI/runtime 使用，迁入 shared，并更新显式内部依赖约束。避免新增业务包装层或顶层目录。
4. 在现有 lifecycle、hook、runtime、AI manager 和资源作用域测试中增加行为回归；只有拥有清晰新责任时才新建测试文件。
5. 定向验证后独立复查，运行完整 `npm run check`，按可独立审阅的修复主题提交，回填文件结论、风险和下一区域入口。

## 审阅状态含义

- queued：尚未完整阅读。
- partial：只核对当前修改所需片段/消费链，仍需完整审阅。
- reviewed：当前文件已完整阅读，有明确保留或变更结论。
- fixed：已完成修改及对应验证；提交号在本次结果记录中。
- moved：有精确替代路径、消费者迁移和验证证据。

记录不等于证明整个仓库无缺陷。完整检查、独立复查及真实消费链证据仍是每项完成条件。

## 首批结果（R01 与 R05 切片）

R01 基础层完成逐文件审阅；R05 的生命周期、EventBus、Hook、诊断切片完成。当前 273 个源码文件中，14 个有完整审阅结论，6 个仅完成所需消费片段核对，其余 253 个仍为 queued。新增的内部超时错误叶子合同仅在 Runtime/Service 间保存已确认事实，公共包出口保持 15 个。

- `37ce797`：通用操作/观察者归位及边界修复。
- `054818f`：取消/超时确认回执保留、通知和清理隔离。
- `0ed8149`：事件/Hook 调用、诊断计数与快照修复。

`npm run check` 在上述最终内容上通过：72 个测试文件、1373 项测试，新增 57 项回归；17 条已有 lint 警告没有增加。类型、构建、边界、15 个公开出口/451 个绑定、真实相邻宿主消费和验证下限均通过。Agent main 工作区干净，未 push。

审阅详情见 `files.json`、`shared-review.json`、`events-review.json`、`diagnostics-review.json`、`runtime-independent-review.json` 和 `root-review.json`。日志保存在 Agent 的 `tmp/agent-module-review-2026-09-21/`，报告包含命令和摘要/哈希。本台账是本窗口的维护记录；Workspace 文档提交仍由总控按规则处理。

Hook 异常仍沿既有诊断语义，明确 false 才否决执行；首批没有另行改写权限策略。非 JSON 缓存键风险先验证可达输入，不能直接更换算法。原计划的 R02 后续已完成，见下节。

## R02 完成结果（2026-09-21，后续批次）

已全文审阅该批基线的 44 个 AI 文件，新增 SDK 身份叶子，退役两个无生产消费者的内部文件；当前 AI 43 文件均有结论。全仓当前 272 个源码文件，57 个已完整审阅、3 个局部核对、212 个仍待审阅。`files.json` 的逐文件摘要与当前 hash 为继续任务入口。

- `a91f8b8`：共同 DTO、用量通知与 SDK 续接绑定。
- `297e783`：参数、fallback、工具文本与历史边界。
- `53a4323`：代理借用生命周期和安全 HTTP 错误投影。
- `d1646f0`：清理旧用量 helper、镜像测试及同步产品文档。

最终 `npm run check` 通过：72 文件、1449 项测试；新增 81 项回归、删除 5 项无消费者镜像，净增 76。15 个公共出口与 451 个绑定保持，真实相邻宿主消费通过；17 条已有 lint 警告未增加。首次检查发现的缓存全局计数器与宿主 TS lib 兼容问题均已修复，原始失败证据保留。代理缓存使用既有 Map 的生命周期身份，并移除过时豁免，未新增豁免。

详细结果见 `r02-ai.md`、`r02-root-review.json`、三个分区审阅报告及独立复核。旧无摘要 continuation 保留明确 `legacy_projection_unverified` 兼容；普通 SDK 400 若无可靠的限制事实，不猜测切换厂商。生产固定 Qwen embedding 装配没有改变。Agent main 干净，仅本仓代码已提交；workspace 台账仍由总控处理文档提交。

**下一项为 R03**：先读 `tools/kernel` 与 `tools/catalog` 的 17 个基线文件，沿真实调用链核对 CapabilityManifest、请求/结果/selection/availability 合同归属，保留公开重导出与两种 catalog 的不同职责。仅类型依赖结不当作运行时循环；不触发未经独立决策的工具兼容层退役。

## R03 完成结果（2026-09-21，后续批次）

已全文审阅本批17个基线文件；新增中性 manifest 类型叶子后，本区18个当前文件均有结论。全仓273个源码文件中，75个已完整审阅，10个局部核对，188个仍待审阅。R04 只完成本次缺陷闭环需要的准入、回执及终端中断切片，不宣告整区完成。

- `7fe7c7a`：类型归属、授权快照、非法动作/参数枚举拒绝、回调取消复查、schema 所有权及明确模型身份。
- `5410711`：有界结果显示、逐调用 metadata、完整信封验证和中断终态；测试按输出/执行职责归档。

最终 `npm run check` 通过：72文件、1528项测试，较前批净增79；15公开出口/451绑定及真实宿主严格消费保持通过，17条已有lint警告未增加。旧/新15类型入口等价的独立TS编译通过。源码行文本镜像测试删除1项，普通结果用例集中到 tool-system，旧 tool-v2-contract 更名 tool-runtime-contract；两条终端用例收敛为三种明确中断原因的参数矩阵，未降低验证下限。

独立复核发现的裸模型冒号误拆已 RED→GREEN：Runtime 显式提供 apiModelId，catalog 不猜 provider，旧 wrapper 保持原字符串语义。最终提交的已跟踪内容与完整检查输入的diff hash一致；工作区干净，未 push。Core 的并行在途源码变更仅作只读依赖事实记录，未提交相邻仓或workspace文档。

后续需带入R04/R09的低优先兼容发现：未找到执行消费的 allow/deny extras 覆写及 executeChildCall parentCallId 缺失，以及实际Runtime尚未采用的 legacy full-mode 方法选择。它们是代码审阅发现，不是新增产品需求；详见 `r03-root-review.json`。本区关键已授权修复均有真实入口证据，完成并不表示全仓审阅结束。

继续入口：[R03结果与范围](r03-tools-contract.md)、`files.json`、`r03-final-verification.json`、三个分区报告及独立交叉复核。**下一项R04**按 registry → availability/admission → router → handler → cache/compressor → workflow 逐文件推进，保留现有 Core/host 边界和真实能力。

## R04 完成结果（2026-09-21，后续批次）

全文审阅58个基线文件（10206行）；新增有效参数schema叶子后，本区59个当前文件均有结论。当前全仓274源码文件：134已全文审阅、5局部核对、135待审。产物保持Agent原有runtime、工具、宿主端口和Core边界，公开出口未增删。

- `3415b8d`：共用参数合同、调用快照/父身份、只读取消、知识已确认回执与来源硬门。
- `c8e57cd`：图谱读取等待/原始事实/备用路径，真实计划持久化与会话保存。
- `7262a09`：文件边界、新鲜度与搜索缓存、搜索预算/上下文/子进程终态、终端安全及已确认写回执。
- `2ca6f0a`：输出摘要保真与截断，压缩测试归属，产品文档和确定性的取消测试时钟。

最终完整 `npm run check` 退出0：73文件/1702测试，净增174；15公开出口/451绑定与真实宿主严格消费通过，17条已有lint警告未增加。已提交文件与最终检查输入逐文件hash一致，Agent main干净，未push。首轮全检暴露的旧100ms取消测试竞态没有通过增大生产期限掩盖，改为受控时钟保留原断言；初始失败证据留存。

测试收敛：把既有12项压缩/解析器回归从runtime-contract迁入唯一output-compression owner，与新增输出保真回归合并为61项；不重复分散到多个小测试文件。嵌套参数、权限、读写、知识生产、宿主结果分别保留对应行为owner。旧要求绕过Core来源违规的fixture已改为实际零写拒绝，合法来源和真实ledger推导控制仍通过。

独立复查纠正了本轮引入的scope别名误拒和普通路径被当可执行文件的误拒，并补上取消日志的未处理拒绝与写后缓存维护抹掉回执。未关闭的低优先项是已定位到R09的公开旧cache key/非法构造参数及旧helper兼容语义；Main现行有效配置不走这些路径。详细完成范围、保留理由、真实链路和RED/GREEN见 `r04-root-review.json`、各分区报告、交叉报告和 `r04-final-verification.json`。

**下一项R05**从现有生命周期切片以外的大循环、预算/退出、policy、策略与协调器开始。取消/通知和本轮工具合同已经完成，不倒回重做；先核对实际调用与状态所有权，再判断拆分/收敛点。仍只在Agent main工作，相邻仓只读。


## R05 完成结果（2026-09-21，后续批次）

本区50个当前源码文件均有全文结论，本轮完成44个原待审/局部文件；基线共15833行，既有生命周期切片按hash复核。没有新增源码层或包出口，14个源码文件完成修复。全仓274源码文件当前178已全文审阅、2局部核对、94待审。

- `9b0d8d2`：主循环轮数/取消、唯一强制摘要与真实回执/预算、输入保真、PCV来源和逐条记账。
- `c0a70e4`：多安全策略和质量结果翻译、Pipeline负gate/超时真值、FanOut资源/成本隔离、Coordinator失败回执与派发边界。
- `b222113`：公共接口测试归入contract-surface，更新产品生命周期说明。

最终 `npm run check` 退出0：72测试文件、1754项测试；较R04增加52项行为回归，公共接口9项既有用例完整迁移，测试文件净减1，未降低验证下限。15公开出口、451绑定、真实相邻宿主严格消费均通过；17条既有lint警告未增加。已提交内容与404文件的最终检查快照逐文件hash一致，Agent main干净，未push。

独立复核分别11/11输入/策略、9/9协调/并发和12/12摘要/证据探针通过。过程中定位并修复了摘要遗漏正文/预算、await期间取消竞态、批次取消丢证据、负gate覆盖显式清理以及最终超时误报完成，所有RED及纠正后的GREEN日志保留。首轮全检仅因一处新测试字符串格式失败，修复后完整重跑通过。

Alembic Prime仍报旧检查点；Work start遇内部输出schema错误，没有usable workRef，不伪造finish。显式Guard核对14文件：0错误、30条AST长度/复杂度提示。这些提示保留为后续职责拆分依据，不等于本轮有未解决P1/P2，也不说明架构债务已经清零。大型Runtime输入/事件组装与Pipeline严格gate拆分需结合R06/R07依赖审阅推进；公开旧方法/字段留到R09消费扫描处理。

详见 `r05-root-review.json`、三个分区与三个最终交叉报告、`r05-final-verification.json`、`r05-knowledge-workflow.json`。原始日志在Agent ignored `tmp/agent-runtime-review-2026-09-21/`。相邻仓保持只读；本台账未由产品窗口提交到workspace Git。


## R06 完成结果（2026-09-26）

全文审阅29个基线文件、13048行；新增内部producerFindings叶子后，本区30个当前文件都有结论。必要接缝同时复核了Runtime三文件、全文审阅toolOutcomes，stageBuilders仅标记Producer渲染切片完成。全仓275源码文件中，209已全文审阅、3局部核对、63待审。

- `4748db2`：bootstrap记忆原子替换/顺序冲突、会话快照与索引归属、检查点原子写入、ConversationStore数据区与预算。
- `cf74e85`：L4并发保真和回执metadata、工作记忆预算/蒸馏/快照、真实探索与计划进度、日志观察隔离；note_finding测试并入ActiveContext。
- `1312e59`：确认/未确认发现共享投影，保护源码片段与不同事实，接通Core evidenceStarter map，对齐Scan/Producer权限与证据字段，更新产品文档。

最终 `npm run check` 退出0：71测试文件/1838测试，较R05增加84项行为回归。5项既有note_finding引用测试完整迁移，测试文件72→71，未降低验证下限。15公开出口/451绑定、真实相邻宿主消费、类型/构建/所有边界检查通过，17条既有lint警告没有增加。404文件冻结快照与最终提交逐文件hash一致；Agent main干净，未push。

独立复核为工作记忆/上下文20项、探索/提示26项、持久化12项，另有ConversationStore3项及legacy索引恢复回归。根审阅补充scope通知失败、特殊字典键和L4回执来源回归。首次全检发现一个无台账reasoning.sources字段说明遗漏：恢复条件式说明并保留既有断言后，定向63项及全量1838项通过；原失败日志留存。

局部参考TencentDB-Agent-Memory `5017e2b` 的同事务元数据/向量写入和独立embedding身份；没有搬入其实现，也未复制COMMIT后日志可抹掉回执的错误路径。联网核对Anthropic上下文保真与LangChain短期记忆/工具消息边界，修复结论以本仓真实链和回归为准。

Prime仍旧检查点，Work start内部输出schema错误，无usable workRef，不伪造finish。Guard核对25个修改文件：0错误、37条AST大小/复杂度提示。保留这些架构债务用于R07/R08后续职责拆分，不按阈值机械增加层级。自定义semantic memory端口须实现clearPreviousBootstrap原子语义；默认Main真实端口已通过验证。检查点是同目录原子替换，不宣称跨进程事务或断电持久性。

完整职责、消费方、hash、修复和风险见`r06-root-review.json`、四个分区报告、三个最终交叉报告、`r06-final-verification.json`和`r06-knowledge-workflow.json`。原始日志位于Agent ignored `tmp/agent-context-review-2026-09-26/`。相邻仓只读，本窗口不提交workspace台账。

## R07 完成结果（2026-09-26）

全文审阅 evidence / production / evaluation 的24个文件、8510行基线源码；R06只局部核对的stageBuilders已完成全文审阅。全仓275个当前源码文件中，233已全文审阅、2局部核对、40待审；没有新增源码层或公开出口。

- `c632e88`：采集只认成功成员，保留部分落账回执；read/search共用片段预算，失败/省略/outline不伪造源码或负证据；台账编号、刷新、历史完整性、截断子区间及跨维度导入修复。
- `9bdcf42`：严格Producer输入形状验证，六轴/四轴review输出校验，正常completed状态与超长timer修复；真实Winston观察者失败不覆盖G2确认结果。
- `84349ee`：报告与工件共用采集投影，groundedFiles区分文本提及，旧V1输入保持兼容；清除跨轮旧引用、修复Scan重试合同、收拢历史测试并更新产品文档。

完整 `npm run check` 退出0：69个测试文件、1886项测试通过，比上一轮净增48项。summary/depth原15案例全部合入analysis-quality-gates；历史evidence baseline的独有行为迁回ActiveContext/EvidenceToolAndQuota/ExplorationStrategies，配额重复用例折叠但两条断言保留。测试文件71→69，验证下限未降低；15公开出口/451绑定、Core/source导入边界、主仓真实strict消费均通过，仍为17条既有lint警告。403文件冻结快照与最终提交逐文件hash一致，Agent main干净，未push。

独立复核：证据14原始探针+6恢复/完整性边界+2跨session控制全通过；production合同/严格流程74项及真实日志观察者异常通过；review原8探针、4个analysis控制及4文件101项通过。根审阅额外复现V1接地门、部分落账回执和真实宿主跨session接线。修复过程中保留全部RED与测试移植语法错误日志，未弱化断言。跨维度source session等于target的早期建议经Main/Agent真实调用链证伪，已更正为来源文件内部session一致，并验证合法独立Runtime session可导入。

只读参考TencentDB-Agent-Memory `5017e2b` generation-log的status/input_refs/output_refs/provenance职责，联网核对Anthropic的真实结果与轨迹分别验证、LangChain persistence边界；未搬入其实现或框架。Core/Main最终依赖分别为`a0e4660`/`d055441`，完整检查前后未改变；相邻产品不修改、不提交。

Guard核对16个修改源码文件：0错误、14条复杂度/长度提示（不同于上一轮范围，不作数量趋势比较）。Prime仍是旧checkpoint；Work start输出schema错误，无workRef，不伪造finish。台账明确为单写进程，未承诺跨进程锁或断电durability；当前authority已观察到历史改写后需宿主修复并重新打开。普通历史读取与严格authority边界保留，无真实LLM/API key调用。

证据入口：`r07-root-review.json`、三个分区报告、三个最终交叉报告、`r07-final-verification.json`和`r07-knowledge-workflow.json`。原始输出在Agent ignored `tmp/agent-evidence-review-2026-09-26/`。本窗口不提交workspace台账。

## R08 完成结果（2026-09-26）

service / profiles / runs / tasks 的34个文件、4082行基线已全文审阅。新增producerRetry和runs/result两个有真实消费者的内部共用叶子后，本区36个当前文件都有结论；同时修复Runtime错误快照与已有Scan阶段接缝。全仓277源码文件中，269已全文审阅、1局部核对、7待审。

- `7f53f6b`：扫描/关系/进化/翻译投影保真、失败回执携带确认部分；严格Plan冻结query校验接回既有因果修复；模块内部目录拆分、分组标签及真实输入ID的全局去冲突。
- `13cc130`：Service/直接Builder共用profile编译，预算参数和policy不再丢失；声明与配置快照隔离，统一prompt context优先级与提交重试；日志不覆盖结果，异步开工检查可取消/超时，普通异常按Runtime owner保留可信回执。Task成功测试迁回相应owner，共用原有回执fixture。
- `d0a6f8c`：诊断计数子进程测试将转译准备移出3秒执行watchdog，保留原断言及强制终止限制，增加退出诊断；同步产品运行边界文档。

最终 `npm run check` 退出0：69测试文件/1926项通过，比R07新增40项。15公开出口/451绑定、Core导入边界、真实Main strict消费、全部架构规则和退役符号检查通过，17条既有lint警告不增加。405文件冻结快照与最终提交逐项hash一致；相邻Core/Main分别为`a0e4660`/`d055441`，完整检查前后不变。Agent main干净、未push；邻仓只读。

首次完整检查为1925通过/1失败：诊断计数子进程未输出before标记，原输出未记录process.error/signal，不能声称确诊ETIMEDOUT或收集器产品缺陷。原样隔离探针921.9ms成功，DiagnosticsCollector源码未改。转译移到父进程准备后，3000ms/SIGKILL、Infinity与1e12计数断言全部保留；定向49项通过，独立只读harness审查通过，随后完整1926项通过。两次全检日志均保留。

独立复核：service原8+cross4、Plan/module及profile兼容15、task/runs17探针全部通过；任务侧4个owner文件117项通过。根审阅增加preset及scan任务继承键拒绝，修复显式undefined strategy的兼容回归；四个Task成功场景按owner迁移，没有删除独有断言。类型清理扫描确认旧presets.ToolCallRecord只有insightPreset一个内部消费者，已改为共享观察验证入口，公开绑定不变。

参考LangChain官方静态runtime context边界及Node AbortSignal文档；只读核对TencentDB-Agent-Memory `5017e2b` 的请求上下文与宿主runtime注入入口。未引入框架、具体交付壳、数据库复制或新的向量/LLM耦合。

Guard核对21修改源码文件：0错误、18条复杂度/长度建议；不与其他区域按条数比较。Prime仍旧checkpoint，Work start输出schema错误，无workRef/finish冒充。旧Task名称在默认Router中仍失败关闭，等价替代接口未明确前不造别名；持续取消用signal而非新增shouldAbort轮询。单目录超阈值保留内聚性，模块导航不能冒充证据。Core authority与所有既有公开facade保留。

详见`r08-root-review.json`、三个分区报告、三个最终交叉报告、`r08-diagnostics-harness-review.json`、`r08-final-verification.json`及`r08-knowledge-workflow.json`。原始日志在Agent ignored `tmp/agent-service-review-2026-09-26/`；本窗口不提交workspace台账。


## R09 完成结果（2026-09-26）

剩余8个源码文件、254行基线已全文审阅；同步回收四项此前明确留到R09的公开兼容问题。全仓277个当前源码文件均有当前内容的完整审阅记录，0局部、0待审，没有新增生产源码层或包出口。

- `d113986`：完整敏感纯量、数字JSON、多层编码和截断文本脱敏；开发者用量保留cacheWriteTokens；四路终端Nudge显示副本脱敏，模型原始消息与业务回执不变。真实Runtime/Hook/Production Ledger验证归各自现有测试owner，共用合成夹具。
- `6178e0b`：SearchCache键去碰撞、两种缓存容量构造边界、allow/deny显式裁决优先级、legacy full投影与可观察mixed降级；清除过时导出说明和重复默认值表，strict facade三项测试完整并入contract-surface。

最终完整 `npm run check` 退出0：68测试文件、1973项通过，较R08净增47项。strict facade原三测试体/fixture迁移保持逐字一致，测试文件69→68；原两项Nudge测试增补终端输出与真实模型请求双重断言，不新增文件或降低验证下限。15公开出口/451绑定、真实Main strict消费、Core导入与全部架构规则通过，17条既有lint警告不增加。406文件冻结快照与提交逐项hash一致，Agent main干净、未push。

首轮全检也是1973通过，但输出检查发现四条stderr Nudge打印旁路；增强原测试后2RED/26pass，再经原owner28GREEN、独立28GREEN，最终完整重跑1973通过。其余RED、转入测试拼写/格式错误、探针数组顺序纠正均保留。没有把测试数量增长当作行为完整的替代证据。

独立复核：脱敏5原始+13交叉探针、Runtime/Hook13项、公开面37项、固定HEAD兼容18RED/5控制→当前23GREEN、终端28项全部通过。约0.995MB合成普通JSON有一次162ms且字节不变的观察，仅是有界烟测，不承诺性能。主仓AST扫描77引用点/44文件/14种公开specifier/0非法导入，说明facade复用同一实现，不凭零本地引用删除外部API。ContextWindow原始view与真实PlanTracker mutable-plan接缝保留。

最终冻结依赖为Core `9cf3ca2`、Main `3ff21a0`，两仓clean且验证前后状态/hash不变。本轮期间观察到邻仓提交推进，第一次全检曾基于Main在途工作；两次依赖快照分别保留，不宣称整轮依赖始终未变。相邻仓只读，不提交其他窗口工作。

Guard显式8源码为0错误、15条复杂度/长度提示；终端接线后再核Runtime为0错误、13条同类提示。Prime仍旧checkpoint，Work start内部输出schema错误，无usable workRef/finish冒充。已修复的四项兼容问题不再推迟；保护中的V1退役、旧Task端口语义和没有真实消费者的trace helper观察仍不能自动升级为删除/新功能授权。

这是当前源码的首轮区域审阅完成，不等于所有潜在缺陷或复杂度债务清零。记录见 `r09-root-review.json`、各独立报告、`r09-final-verification.json` 与 `r09-validated-file-snapshot.json`；原始日志保留在Agent ignored `tmp/agent-public-review-2026-09-26/`。本窗口不提交workspace台账。


## R10 Runtime 职责收敛（2026-09-26）

用户确认继续既有架构整理。提交 `4ac13c8` 将输入策略和纯开发者事件投影移入两个内聚内部模块，AgentRuntime由3024行降至2599行；Runtime继续持有执行状态、PCV/时间、Hook/Bus/进度顺序、provider调用、用量和stderr。公开15出口/451绑定不变，两个新模块都由Runtime真实调用，分层规则拒绝反向依赖。

同时修复两项同链P2：最后一个宿主观察回调取消后仍进入注入provider；Scan Producer的stagePolicy允许code.read补证而toolContract随后禁止。新增回归覆盖Hook/进度/start日志三处取消、Scan允许/拒绝补读与普通Producer控制，未增加权限或更改预算。输入过大继续先保留PCV观察，再按原语义拒绝并抑制摘要。

最终 `npm run check` 退出0：68测试文件/1983项通过，较R09新增10案例，17条既有lint警告不增加。8owner268项和harness3owner124项通过；真实Main严格消费、构建/类型/边界/退役符号全部通过。408个Agent输入文件与提交hash一致，main干净、未push。当前279源码全部有当前内容审阅记录。

固定6178e0b独立验证：输入原3RED→3GREEN，43cross覆盖300工具策略、260预算及5阶段配额对照；事件19项覆盖160Nudge变体及完整事件/PCV/时间/Hook-progress-bus顺序。23组迁移声明中22组规范化AST一致，一组仅catch显式unknown/void且返回路径不变。普通provider业务消息/回执、两个tool-choice mode、getMetrics receiver、Hook metadata可写及R09stderr边界保留。

保留两轮全检失败：第一轮1982pass/1fail是清理成功用例100ms期限在268ms先触发，原样隔离通过；第二轮1980pass/3fail是资源身份/失败用例1000/150ms先触发及测试内dynamic import超过30秒，原样隔离三例通过。仅将这些非计时/终态用例改用受控时钟，timeout分支仍显式推进150ms并触发真实runOperation；pure snippet模块在测试准备阶段静态导入。100/1000/150ms与30秒、真实文件IO/adapter、全部原断言和验证下限均未降低。独立harness静态对照通过，随后完整重跑1983通过。

Core/Main保持只读。全检期间Core存在并行在途修改，起止Git状态差异包含其随后提交造成的dirty项消失；逐字节复核确认最初脏文件中实际变化的是fileFlow/normalize.ts与CodeGraphProjectContext测试，不能把整个dirty状态列表称作新增内容变更。Core提交为`cda3842`后，补跑`npm run smoke:strict-consumer`退出0，类型、17 runtime绑定、7负向导入、continuity和真实Main→Core connectedChain通过；Main为`3ff21a0`。补验时两邻仓clean。保留完整前后依赖快照，不将本轮结果冒充Core整仓验收。

Alembic Prime仍旧checkpoint，已读MCP输出/daemon规则作为范围外背景；Work start内部输出schema错误，无usable workRef/finish。Guard第6轮超过上限5直接force-pass，没有实际发现明细，本轮不计为有效Guard通过；质量证据来自原始代码对照、独立复核及本地完整检查。参考OpenTelemetry事件字段/时间语义、TypeScript readonly文档和本地TencentDB-Agent-Memory 5017e2b纯prompt composer，未引入框架或复制实现。

这是已授权维护方向的一个职责切片，尚不意味着Runtime所有大型方法已拆完。下一项可沿工具回执到PCV/诊断/追踪更新的真实链继续收敛；不删除受保护兼容入口或增加交付壳。详见 `r10-root-review.json`、各独立报告、`r10-final-verification.json` 和两个验证快照；原始日志在Agent ignored `tmp/agent-runtime-boundaries-2026-09-26/`。本窗口不提交workspace台账。


## R11 工具回执与取消边界（2026-09-26）

用户确认继续Runtime工具回执职责收敛。提交 `99ee141` 保持原调用身份和正常顺序，将回执条目/配额呈现放入内部toolReceipt，工具start/end数据继续归processEvents；Runtime持有history、PCV、预算、Hook/通道和轮次状态。新内部formatter只在本模块调用后撤销多余export；所有15公开出口/451绑定保留。

两个真实链P2已修复：SafetyPolicy/请求装配触发取消后，真实host router入口前新增检查，不调用注入端口；host已返回结果但默认memory/tracker/trace后置步骤抛错时，engine以原Error+调用context+call私有绑定结果，Runtime只取自己的记录一次并补回真实部分history，再抛原错。运行仍error、不重放工具、不发成功事件、不推进未完成PCV/轮次，也不信任任意Error自带partial字段。原通知args/result/envelope身份有实际attempt/Main消费，保持兼容而不盲目clone/freeze。

验证：基线7owner236项通过；正式RED为3文件6失败/146通过（4行为缺陷及2新架构约束）；修复后6owner273项、ownership owner52项通过。独立原取消2/2、固定4ac13c8回执17/17（256 envelope+24legacy数据，8种正常Runtime模式）、失败保全14/14全通过，包含真实Pipeline→Service消费及诊断再失败不覆盖主错误。旧基线probe误用当前已收回的formatter导出导致2次失败，固定旧processEvents后同入口全绿，保留为probe修正证据。

最终 `npm run check` 退出0：68测试文件/1993项通过，比R10增加10项，未新增或删除测试文件、未减少原断言或验证下限。17条既有lint警告不增加；构建、类型、全部边界、真实Main严格消费和退役符号通过。409个Agent输入与提交hash一致，main干净、未push；当前280源码全部有完整审阅记录。

本轮Guard返回实际明细：5文件0错误、13条Runtime长度/复杂度建议，不等于全部架构债清零。R10次数上限记录保留为历史，未回写成有效通过。Prime仍旧checkpoint，MCP输出schema规则只作Plugin边界背景；Work start输出schema错误，无workRef/finish冒充。参考Temporal已完成副作用与重试边界、本地TencentDB-Agent-Memory 5017e2b callback通知分离；未引入框架或照搬抑制异常/重试策略。

冻结依赖Core `4cf801f`、Main `fa95c26`；全检期间Main由3ff21a0推进至fa95c26，故起止Git依赖状态不一致；随后以已提交Main fa95c26 / Core4cf801f补跑真实strict-consumer退出0，类型、continuity、17绑定和7负向导入通过，补验前后HEAD稳定。邻仓仅只读，不将本轮当作Core/Main整仓验收。dedupMessage无当前生产赋值，原兼容顺序保留；MessageAdapter.formatToolResult使用自身配额，不冒充Runtime的本轮剩余配额。后置错误不自动补齐未完成观察链或修复复用中的模型历史；保留部分回执供现有调用方处理。

证据见 `r11-root-review.json`、四份独立报告、`r11-final-verification.json` 和起止快照；原始输出在Agent ignored `tmp/agent-tool-round-review-2026-09-26/`。本窗口不提交workspace台账。下一步可围绕Runtime初始化/工具轮次收尾的明确所有权继续收敛，仍需实际消费者、行为基线和同链验证，不能仅凭复杂度阈值增加壳层。


## R12 初始化资源与轮次终态（2026-09-26）

用户确认继续初始化与收尾整理。提交 `c27fae3` 只抽取内部 `evidence/loopLedger.ts`，汇集宿主job/维度选择、唯一生产authority/store及合成seed；正常坐标、hydrate及seed规则不变。Runtime保留历史、预算、权限catalog、共享资源和controller/L4延迟闭包，避免整体初始化搬成新大类。

修复三个问题组：初始化三处日志异常不再掩盖authority错误或阻断有效台账；每个成功start的trace轮次关闭一次，正常关闭仍在原Hook/Capability位置，提前退出/空重试/异常由finally补关且不掩盖原错；Scan先处理取消/超时等既有抑制，再生成完成文案，Runtime按既有StageResult标志传递终态，实际Pipeline→Service不再把内层timeout当恢复成功。已确认工具回执保留，不补发失败链上的成功事件或Tracker业务收尾。

基线6owner268项通过；正式修正夹具后的RED为3文件14失败/149通过，GREEN为163项；另在既有lifecycle增加2个关闭异常回归。测试总数净增13，仍68文件，参数矩阵和现有partial测试归同一owner，未降低断言/下限。独立原初始化4/4、固定99ee141初始化8/8（32次真实循环）、轮次与终态15/15、指定旧宿主兼容3项全通过。既有resolved timedOut+零toolCalls的旧宿主快重试是已登记合同，审阅中一度提出的相反status变更已撤回，错误探针不计缺陷。

最终 `npm run check` 退出0：68文件/2006项，类型、构建、全部边界、15出口/451绑定、真实Main严格消费及退役扫描均通过。17条既有lint警告不增加；Guard实际5文件0错误/13条Runtime复杂度建议。410个Agent输入与提交逐文件hash一致；依赖Core `4cf801f`、Main `fa95c26` 起止HEAD/工作树一致，source-first保持；main干净、未push。台账整理时相邻Core开始修改test/ProjectInputSnapshot.test.ts，HEAD与运行时源码未变；单独保存提交后观察，不把后来的邻仓工作冒充全检输入。当前281源码审阅记录均与实际hash一致。

引用OpenTelemetry异常finally关闭示例和本地TencentDB-Agent-Memory 5017e2b通知分离原则，不引入框架或复制重试策略。知识Prime仍陈旧；Work输出schema故障无有效workRef，不冒充finish；Guard实际结果独立保存。未验证真实LLM/key或线上宿主，不能把累计审阅等同全仓无缺陷；自定义trace关闭自身失败时只保证不重试、不覆盖原错。

原始日志、初始夹具错误和搬移修复记录保留在Agent ignored `tmp/agent-loop-lifecycle-2026-09-26/`；正式证据为 `r12-root-review.json`、两组初审/终审、`r12-final-verification.json` 和起止快照。本窗口只维护自己的ledger，不提交workspace Git。下一轮转向schemaQuery现代合同/legacy适配接线，按真实消费选择必要收敛点；工具权限收集可作后续候选，不为降低行数机械拆层。


## R13 schema查询与旧适配收敛（2026-09-27 UTC）

用户确认继续接口整理，提交 `5ba9612`。只在既有schemaQuery.ts内区分现代结果读取校验、legacy方法选择与共同权限投影；泛型catalog的model/lazy职责、内置catalog的action envelope/availability独立保留，没有增加文件层或public API。已修复重复读取变化getter使合法参数变非法值、空动作变全开放，以及稀疏schema成员被every跳过的问题；unavailable稀疏成员也在边界报原合同错误。

本地声明先读后验再消费，不深克隆metadata或runtime资源；只展开入选工具扩展字段。旧full优先级、mixed降级、this、同步拒绝、flat工具和缺description保持。查询model/firstRound固定入口值、选中扩展getter在投影时取值，是明确记录并写入接入文档的快照语义变化，不能宣称全部动态accessor观察与旧版等价。未选getter不调用，无方法空返回可变性保持。

测试基线3owner166项通过；正式初始RED6失败/51通过，unavailable固定基线另1失败/1通过，修复后3owner180全绿。2个catalog用例原断言迁到schema owner，保留public barrel；新增14项，总文件数仍68。独立输入22/22，固定矩阵17/17（6144legacy+192modern普通组合零差异），getter兼容9/9；另1条只记录accessor差异，不计成兼容等价断言。中间引入的空结果freeze及未选getter读取已在独立审阅中纠正，失败日志保留。

最终 `npm run check` 退出0：68文件/2020项、17条既有lint警告，15公开出口/451绑定、实际Main消费、全部边界和退役扫描通过。Guard实际3文件0错误/1条legacy条件选择复杂度警告；不为阈值新增壳层。410个Agent输入与提交一致，main干净、未push；281源码审阅hash全部一致。

Core检查期间由a83c269提交为991b1f6，8个提交路径逐个hash均与全检前在途快照一致；Main固定25a3d52。随后 `npm run smoke:strict-consumer` 在Core991b1f6/Main25a3d52下再次通过，前后依赖状态稳定。保存真实起止/提交观察，不冒充隔离checkout或邻仓全功能验收。没有真实LLM/key调用或完整JSON Schema语义验证。Prime陈旧与Work输出schema失败单独记录，没有虚构workRef/finish。

参考TypeScript官方类型收窄/this合同与本地TencentDB-Agent-Memory的声明/调用职责分离，未复制其MCP交付壳。证据见r13-root-review、两组独占初审/终审、final-verification、依赖提交内容对照与冻结快照；原始日志保存在Agent ignored tmp/agent-schema-query-2026-09-27。本窗口不提交workspace台账。下一项可核对Runtime工具权限声明收集和catalog装配的重复规则，以真实消费决定是否进一步合并。


## R14 权限声明与宿主约束统一（2026-09-29）

用户确认继续Runtime权限声明与catalog装配整理，提交 `819f71a`。沿Capability→Runtime→schema→准入和Adapter→Router→宿主保存的真实链确认两组问题：声明在校验后重复读取，使[]变通配、read变write；可用性动作/参数枚举在先校验后再读取时把原拒绝改成放行。现复用kernel完整动作快照，并将runtime/selection的错误校验改为返回已验证宿主约束，目录和执行消费同一事实。移除无剩余消费的内部旧predicate/error-only helper，无公开接口或旧tool退役。

保留多capability权限并集、null/undefined通配、空项初始位置、运行级/阶段级额外工具追加，以及加载/传入实例身份。Compiler/Builder/Registry职责已有真实消费者，不另造装配框架；没有证实Registry fallback缺Builder opts影响真实调用，本轮不改。每次explain和获得slot后仍重新获取权限，快照不跨等待缓存。

中间版本仅复制Object.keys时丢失隐藏动作限制及继承/非枚举tool/action参数，独立真实host探针捕获5个错误放行。已修复为按消费者区分enumerable声明与own准入，并保留枚举性；参数末层仍只枚举own参数。失败记录保留，未通过改旧断言掩盖。静态252kernel、840schema、22参数结构与固定5ba基线零差异；96普通装配组合和resolver/实例身份保持。

基线3owner180通过；正式权限RED4失败/64通过，可用性补充RED2失败/2通过；最终3owner195全绿。独立输入32项+4排队检查、装配19项+3排队检查全通过。新增15项回归集中在既有schema/availability owner，测试仍68文件；没有降低下限、延长期限或新建测试/源码文件。

完整 `npm run check` 退出0：68文件/2035项、17条既有lint警告；15出口/451绑定、实际Main严格消费、全部导入/分层/退役检查通过。Guard返回8文件0错误/15条Runtime/legacy/router复杂度建议，保留为维护建议。410个Agent输入与提交一致，main干净、未push。Core991b1f6存在预先在途源码/资源/测试修改，起止全部hash相同；Main25a3d52稳定。保存真实依赖状态，不称Core干净或已全功能验收。

参考OWASP逐次权限校验及本地TencentDB-Agent-Memory声明/调用分工；不引入MCP交付壳。Prime仍陈旧，Work输出schema失败，无workRef/finish冒充；未调用真实LLM/API key。当前281源码审阅hash全部一致，但不据此保证全仓零缺陷。证据见r14-root-review、两组独占初审/终审、静态差异表及final-verification；日志保留在Agent ignored tmp/agent-tool-access-2026-09-29，workspace台账由本窗口维护但不提交。

后续以真实宿主adapter/context factory的异常与取消调用链为优先审阅入口；没有新确证问题时，不为复杂度阈值继续拆层。
