# AlembicAgent 逐文件审阅：待决修复包决定清单（2026-10-02）

## 1. 总览

本轮逐文件审阅覆盖 8 层，共有 **130 个修复包需要用户决定**。按层分布：L1-shared 4、L2-ai 12、L3-tools-contract 8、L4-tools-runtime 29、L5-agent-execution 33、L6-agent-context-memory 17、L7-agent-evidence-production 17、L8-agent-entry-and-root 10。各层另有一批不涉及公开面、也不改变宿主可见行为的包，可以直接实施，不在本清单内。

按类别与严重度计数如下：

| 类别 | high | medium | low | 合计 |
|---|---|---|---|---|
| 安全收紧 | 2 | 5 | 0 | 7 |
| 纠正可见错误 | 7 | 52 | 12 | 71 |
| 可见诊断 | 0 | 3 | 4 | 7 |
| 产品取舍 | 1 | 2 | 3 | 6 |
| 公开面 | 0 | 8 | 18 | 26 |
| 跨仓 | 5 | 3 | 5 | 13 |
| **合计** | **15** | **73** | **42** | **130** |

**如果“按推荐批准”，会发生以下事情：**

- **AlembicAgent 本仓（121 个包）**：这些包都有 Agent 侧可以立即实施的部分。按各层既定顺序逐包独立提交，每个包先写 RED 用例。宿主会看到一批纯纠错引起的输出变化，例如：期限场景的工具回执从 `aborted` 改为 `timeout`；可用性快照不再广告必然失败的工具；Evolution 不能再执行越权的终端命令，也不能再做 approve/publish；code.search 多 pattern 的结果顺序和 total 发生变化；增量重扫的提交数量回到 createBudget 以内；超时阶段不再白跑 produce；relations 探索阶段改为只读。
- **依赖全局事项①–⑥的 44 个包**：只做其中“现在可做”的部分，包括诊断、注释、`@deprecated` 标注和内部常量拦截。删除、类型收窄和归属迁移要等第 4 节对应问题有了答复再执行。“按推荐批准”不替代①–⑥的答复。
- **9 个包现在没有 Agent 侧工作**：
  - L1-P5、L7-P28 按推荐直接关闭，不改代码；
  - L2-P21、L3-P13、L4-P35、L6-P27 要等②③④；
  - L3-P11 要等宿主先删除；
  - L4-P37 要等 Core 先改；
  - L6-P28 全部是宿主改动。
- **涉及相邻仓库的 24 个包**（13 个跨仓包，以及 11 个附带宿主或 Core 配套的包，例如 L4-P16、L6-P03、L7-P21、L8-P01 和 7 个需要迁移宿主测试的公开面包）：批准只确定方向。本窗口不会修改 `../Alembic` 或 `../AlembicCore`，需要总控按第 3 节的顺序派发。
- **会变化的公开类型**：新增可选字段，例如 `parameterAllowlist`、`soulPath`、`outlineFile`、`options.signal`、run helper 的 `abortSignal`。这类变化会同步更新 `config/agent-public-api-signatures.json` 和 contract-surface 测试。

## 2. 按类别分组

依赖列说明：“—”表示无前置。Lx-Pyy 指同层或他层的修复包，其中不在本清单内的是可直接实施的包。①–⑥ 指全局待决事项。

### 2.1 安全收紧（7）

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L4-P07 | Evolution 只读 allowlist 收紧 | high | node 选项按白名单放行，只允许 `--test` 系列只读选项；补齐 find/eslint/jest/tsc/biome 的写类参数黑名单；拒绝带路径的可执行文件；保留 npm test/vitest/jest，真正的只读由 L4-P38 的宿主只读沙箱保证 | — |
| L4-P29 | knowledge.manage 操作级 allowlist | high | Evolution 只允许 evolve/deprecate/skip_evolution；新增可选 `parameterAllowlist`，在 router.explain 和 accessGates 两处执行，并与 enum 投影求交；公开字段批准前，先用内部常量拦截 | — |
| L3-P07 | D23 普通输出禁用字段的真实出口 | medium | 秘密/私有字段在任意深度匹配，structuredContent 也要清理；旧信封字段只在根路径匹配；宿主 HTTP 出口不执行 D23 | L3-P06 |
| L4-P08 | 危险命令黑名单 wrapper 解包与反引号 | medium | 补上 wrapper 解包和 find -exec 递归；未加引号的反引号按命令替换递归检查，无法切分时 fail-closed；sudo/su/dd 改为按 token 判定 | — |
| L4-P16 | code.write 保护路径按段匹配 | medium | 路径任一段为 .git、node_modules 或 .env 族即拒绝，放行 .env.example 和 .env.sample；宿主 HTTP 直通入口默认拒绝的部分单独跨仓派发 | —（宿主部分见第 3 节） |
| L5-P04 | Redaction 收紧误伤并补全凭据形态 | medium | 修正对源码的误伤，同时补全 AWS/PEM/URL 凭据形态；接受升级当下在途 job 的部分旧台账条目被判 stale（可自愈）；不加 redactor 版本字段 | — |
| L5-P18 | SafetyPolicy fileScope 覆盖 directory | medium | directory 参数纳入 fileScope 检查，拒绝时返回带规则码的原因；删除 write_project_file 和 bin/args 两个假形状分支 | — |

**L4-P07（high）**：已核实的绕过包括 `--import data:`、`--require`、`-fls`、`-o`、`--outputFile` 和 `./scripts/git`，都能让模型执行任意代码或写文件。宿主 SandboxExecutorBridge 固定使用 project-write，所以这份 allowlist 目前是 Evolution 唯一的只读屏障。推荐的方案只收紧绕过点，不移除测试命令，误拦风险靠补充放行对照用例来控制。

**L4-P29（high）**：探针证实，在 evolution_analysis 能力下，approve/publish 会直接触发 gateway.publish，update 会直接写入，绕过了提案观察窗口和人工复核。生产宿主构造 Adapter 时不传 capability，只在 router 拦截挡不住生产路径，所以必须同时覆盖 accessGates。可以先用内部常量在 Agent 内堵住漏洞，再迁移到公开字段。

### 2.2 纠正可见错误（71）

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L4-P13 | code.search 多 pattern 完整性与计数语义 | high | 收满 maxResults 视为请求已满足，只有 timeout/aborted 才中断循环；多个 pattern 轮流分配名额；计数改用 matched_lines；不新增字段，注明 total 是已观察到的下界 | — |
| L5-P06 | sessionPressure 生命周期修复 | high | 在 resetForNewStage 和无会话预算分支清零压力，并在日志中记下原值；不改公开签名 | — |
| L5-P29 | produce 提交上限：rescan 硬上限、重试预算不放大 | high | 工厂写入 hardSubmitCap，放大后按 min(findings, cap) 封顶，重试轮不再放大；bootstrap 冷启动没有 cap 时仍保留放大 | L5-P01、L5-P05 |
| L6-P05 | EpisodicConsolidator 空候选保护 | high | 0 个候选时跳过 clearPrevious，记 warn 并返回 clearSkipped；“部分维度成功时是否整代替换”另行作为产品问题决定 | — |
| L6-P10 | ActiveContext 观察压缩先拆 envelope | high | 改用 kernel 的 isToolResultEnvelope 先拆包再压缩；失败结果加 [status] 前缀，部分失败计入 failureSet，去掉完整序列化 | — |
| L7-P19 | relations explore 阶段只读能力 | high | 新增 relation_exploration 能力（knowledge.search/detail、code read/search/outline、graph.query），替换默认的 knowledge_production，去掉 submit 权限 | — |
| L7-P21 | G2 评审裁决按 Core 顺序推导与轴配对 | high | merge/duplicate 一律 reject；轴的 verdict 与 score 强制配对；配对校验和拒绝诊断现在提交，verdict 顺序重写与 L7-P20 的宿主改动同批提交 | L7-P20 |
| L1-P2 | runOperation 期限超时携带 TimeoutError | medium | 超时分支以 TimeoutError 结束，terminal/code.search 回执从 aborted 改为 timeout，宿主映射随之从 499 变为 504 | — |
| L2-P03 | provider 身份解析：'auto' 与未知 provider | medium | 未知 provider 先 warn，再抛 LLM_INVALID_REQUEST；env 为 auto 时走自动发现，找不到 key 抛 API_KEY_MISSING；embed 遇到 auto 返回 null | — |
| L2-P08 | 可靠性配置校验 | medium | 构造时校验 maxRetries 和 circuitThreshold，非法值先 warn 再抛 LLM_INVALID_REQUEST；指数退避上限 60 秒；`\|\| 5` 改为 `?? 5` | L2-P07（已提交 f4a717d） |
| L2-P11 | 代理 NO_PROXY 与 provider 级直连 | medium | 按 undici 的语义匹配 NO_PROXY，命中时直连；provider 专属代理变量取值为 direct 时直连；两种情况都记 debug | — |
| L2-P12 | Gemini 思考耗尽预算时的用量归一化 | medium | 只改 Google 分支：candidates 缺失而 thoughts 有值时，可见输出记 0，outputTokens 取 total 并 warn；用 mock fixture 测试 | — |
| L2-P18 | 续接与 Agent 历史改写的跨层契约 | medium | 参数被压缩或截断时不保存 continuation，保留 reasoningContent 并打一次诊断；回传条件放宽为“没有 continuation，或身份一致” | L2-P10、L2-P14 |
| L2-P20 | probe 独立期限与零重试 | medium | probe 期限 30 秒，使用私有的 maxRetries=0 网关；超时抛 PROBE_DEADLINE_EXCEEDED | L2-P08 |
| L3-P06 | 拆分规范化与显示投影，截断带内标记 | medium | 规范化不设节点预算，4096 预算只用于显示投影并写入带内占位；status 保持 success；宿主 /agent/tool 的响应体会变大 | — |
| L4-P03 | 可用性快照与 handler 拒绝条件对齐 | medium | 无沙箱且未许可时隐藏 terminal.exec；无 sessionStore 时隐藏 meta.review；knowledge.search 按被剔除的 kind 推出 operation 级 unavailable | — |
| L4-P05 | envelope trust 元数据按来源派生 | medium | 在 adapter 内用常量表派生 trust，terminal、代码、知识类结果标为 untrusted；containsSecrets 的注释改为“未检测到” | — |
| L4-P09 | git 系 parser 事实纠错 | medium | 按包内方案修正；有行无法分桶或结果为空时回退原文 | — |
| L4-P10 | lint/test/tree/package parser 纠错 | medium | 移除 Biome 专用解析；修正 ESLint/pytest/mocha/npm 漏洞解析；failed>0 却没有明细时回退原文；被过滤的条目给出计数 | — |
| L4-P11 | 压缩流水线策略与 fallback 可观测 | medium | 只有 git-diff 在预算内保留原文；摘要首行标注 parser 名和原文长度；generic 路径在预算内只去 ANSI；parser 异常要记录 | — |
| L4-P12 | terminal handler 预算、参数归一、审计分类 | medium | 预算取 min(tokenBudget, maxOutputTokens)；审计 error 统一为规则 id/状态码格式；timeout 非法时回落 30000 并诊断 | L4-P07、L4-P08、L4-P11 |
| L4-P14 | code.search fallback 语义对齐 | medium | 按包内方案；触发文件上限时返回 partial 的 incomplete | — |
| L4-P15 | code.search 缓存失效与命中可观测 | medium | 每次调用执行器后递增 generation 并诊断；全部 pattern 命中时标 cached；不引入 TTL/mtime | L4-P12；①（仅 TTL 部分） |
| L4-P17 | code.read/structure 降级与部分结果 | medium | 有失败或截断时 resultStatus 为 partial；头尾预览增加 outlineSource 和降级诊断；补行号与取消的边界校验 | — |
| L4-P22 | 有界来源读取单源化与 profile 证据一致 | medium | 抽出 readBoundedSourceRange 统一切行；evidenceRefs 写声明原文；被丢弃的引用返回原因并 warn | — |
| L4-P26 | 提交结果映射完整化 | medium | 新增 merged_into_proposal 状态；兜底分支改为 warn + degraded，不判 fail；取消时合并已完成的写入元数据 | — |
| L5-P07 | 统一阶段会话预算口径 | medium | 方案 A：以阶段构造时的 baselineInput 为基线计算阶段内消耗，重试判定和退出屏蔽用同一口径 | L5-P06 |
| L5-P08 | 策略决策结构化 code 与限额单一执行者 | medium | validateDuring 增加可选 code，ExitController 按 code 分类；有效超时取阶段与策略中较小的值；maxSessionTokens 随②删除 | L5-P07、② |
| L5-P12 | analyze ref 可见性与 PCV 台账新增字段 | medium | grounding 政策行移入 stagePolicy 章节；台账字段只增不改 | L5-P11 |
| L5-P16 | record-only 阶段判定单源 | medium | 执行门、schema、toolChoice 和提示四处共用同一谓词；toolChoice 为 none 时不注入 note_finding 指令 | L5-P11 |
| L5-P21 | submitted* Set 所有权 | medium | 方案 A：只有 submitDedup 在确认创建后才登记；用固定样例向量锁定指纹算法；暂不要求 Core 导出 codeFingerprint | — |
| L5-P22 | #callLLM 收窄 try | medium | try 只包 chatWithTools；本地装配异常记为 runtime_defect，与 provider 错误分开 | L5-P11、L5-P13 |
| L5-P25 | cleanFinalAnswer 只清真实 nudge 回显 | medium | 注入文本改为常量并精确匹配；blockquote 只在 digest 回显块之后删除，删除时记 debug | — |
| L5-P26 | 强制摘要显式 summaryMode 与兜底统一 | medium | 新增可选 summaryMode，不传时保持现有推断；④落地后改由阶段策略提供，并删除推断逻辑 | L5-P25、④ |
| L5-P28 | PCV 来源身份 | medium | 方案 a 分两步：先做诊断上限和原因聚合；再按③接线宿主的真实形状，并删除别名 | ③、⑤、L5-P27 |
| L5-P36 | 协调器取消检查竞速与错误归类 | medium | timeoutMs 作为单次检查的期限；shouldAbort 抛异常时写 aborted；父 run 抛出带 partialResult 的协调错误 | L5-P34、L5-P35 |
| L6-P03 | MemoryStore 去重相似度、候选窗口与计数 | medium | 无 token 文本改为精确比较；固化时候选窗口扩到 500 并缓存分词；归档只计 importance>1 的行；Core 的同一缺陷另行派发 | —（Core 部分见第 3 节） |
| L6-P04 | MemoryConsolidator 写入路径正确性 | medium | 矛盾判定要求同维度或主题交集达到门槛；MERGE 超长时降级为 ADD；合并 tags 等字段；replaced 计入汇总 | L6-P03 |
| L6-P06 | MemoryRetriever/EmbeddingStore 读侧修正 | medium | 方案 B：sidecar 为空时跳过 embedding 并诊断；未绑定实例不覆盖已绑定的 sidecar；是否真正启用向量召回另行决定 | — |
| L6-P08 | SessionStore 维度写入契约与快照校验 | medium | Agent 写入口做全部归一化和校验；宿主 parseDimensionDigest 不改 | — |
| L6-P12 | MemoryCoordinator scope 守卫与诊断 | medium | 缺少 ActiveContext 时返回 recorded:false 并 warn；单 scope 回退记 debug；公开的无参语义不变 | — |
| L6-P16 | PlanTracker 偏差度量与步骤匹配 | medium | 方案 (b)：偏差只看连续 3 次计划外的探索动作；deviationScore 只用于诊断；收紧语义回退匹配 | ④（仅 VERIFY 阶段是否 replan 一项） |
| L6-P17 | 探索策略配额出口与 nudge 单源 | medium | 出口条件为“没有文件台账且 finding 数达标”；digestNudge 改为调用单源 | AlembicAgent 工作区中 AgentRuntime.ts 的未提交改动先落地 |
| L6-P18 | ExplorationTracker 文本轮转换与回退 | medium | 防止连续二次转换；文本路径补发转换 nudge；rollbackTick 能感知转换；未知 strategy 记 warn | L6-P17 |
| L6-P19 | ConversationStore 持久化健壮性 | medium | 按活跃度淘汰；索引损坏记 warn；改为原子写；未知 id 自动登记；归属问题另行决定 | — |
| L6-P24 | fast-retry 复用原阶段提示 | medium | 硬超时且零工具调用的快速重试复用首轮 stagePrompt，并在前面加一句提示；stagePrompt 为空时回退重建并记 info | — |
| L7-P05 | 严格 Analyst epoch 输入收紧 | medium | 方案 (a)：前提事实必须属于 population；narrowed 的父假设必须在本 epoch 内且不是 refuted；survived 带父 ID 时抛新错误码 | L7-P04 |
| L7-P07 | Analyst 提示只内联当前 population | medium | 末项全量内联，历史份只列哈希并标为 superseded；快照结构不变 | 与 L7-P08 同文件，顺序提交 |
| L7-P12 | EvidenceCapture 空读不落账 | medium | 内容为空时不落账并记 debug；③确认后删除无 mode 的推断分支 | ③（仅删除部分） |
| L7-P13 | 共享严格展示剥离器 | medium | 抽出 parseNumberedReadDisplay，Collector、sanitize 和 #isEffective 用同一口径，残片不进入片段 | L7-P12 |
| L7-P15 | EvidenceCollector 片段名额、锚点覆盖与负信号 | medium | 用覆盖判定去重，连续片段替换被覆盖的单行，锚点只补缺失的尾段；glob 零命中保留为限定范围的负信号 | L7-P14 |
| L7-P16 | analysisArtifact 清理正则与派生接地 | medium | 正则终止条件改为文本结尾；派生 findings 只基于已接地的文件，且不计入 evidenceScore | L7-P14 |
| L7-P18 | 拒绝率门累计尝试与候选判据单一 | medium | 重试轮按合计 persisted 判断门；派生出单一的 isCandidateOutput，同时传给基础门和深度门 | — |
| L7-P25 | 离线校准覆盖率门与人工标签校验 | medium | 非法 humanDecision 直接抛错；新增 coverage 和 negativeCoverage 门，默认值 0.9 | L7-P24（同文件，建议先落） |
| L8-P01 | profile 注册、编译与阶段工厂 fail-fast | medium | 五类非法输入在编译期抛错；去掉“id 写成 preset 名”的兼容回退；宿主 catch {} 补日志另行派发 | ③ |
| L8-P02 | relation-discovery 整次期限自洽 | medium | timeoutMs 设为 540s；删除不生效的 maxIterations=28，用注释写明期限推导 | — |
| L8-P03 | evolution-audit 规模预算进入 evolve 阶段 | medium | evolve 的迭代上限和期限按 recipe 数放大（期限 ≤600s）；gate 重试由 8 次降为 2 次；外层期限同步调整 | L8-P01 |
| L8-P10 | 关系发现与翻译 JSON 回退诊断 | medium | 区分完全解析、部分回退和整体回退，后两种通知 onParseError；改用共享解析器 | — |
| L8-P12 | 严格 Plan 修复链 | medium | 可修复的 PLAN_* 码先作为 Agent 内常量白名单；非法 JSON 计入同一修复预算（最多 2 次）；修复轮带上父输出；上线前重跑严格 Plan 评估基线 | ⑤；L8-P09 |
| L1-P7 | symlink 项目根误拒 | low | 词法预检查同时接受 lexicalRoot 和 realpath(root)，realRoot 包含检查仍是唯一权威；terminal 改为委托 resolveProjectPath | — |
| L2-P04 | 凭据 trim 语义统一 | low | 环境变量和显式 apiKey 都先 trim；纯空白的环境变量 key 视为缺失；显式空串仍表示禁用 | — |
| L2-P06 | HTTP 408 视为暂时故障 | low | 408 改为可重试，但不触发 provider fallback；注释说明 408 来自代理或网关 | — |
| L2-P15 | 兼容调用 id 跨轮唯一 | low | id 加 8 位随机后缀，测试改为前缀断言 | L2-P02（AlembicAgent 工作区中尚未提交的改动） |
| L3-P12 | 统一 token 估算口径与输出截断 | low | kernel 的 estimateTokens 委托给 shared 口径，按字符切分，截断说明计入预算 | — |
| L4-P18 | evidence.get 子区间错误归类 | low | 越界时说明可用区间，统一各处的行号口径文案 | — |
| L4-P27 | knowledge 查询参数归一 | low | limit 夹到 [1,50]；非字符串的 query/id 报参数错误；prime 只有 search 时标 degraded | — |
| L4-P30 | ScanProduce 证据自救通道 | low | 开放 evidence get/search；补测试，确保 allowedTools 覆盖拒绝提示中提到的所有工具 | — |
| L5-P14 | 输入长度上限按模型上下文窗口 | low | 优先级：显式覆盖 > 注册表 > 默认 128k，诊断中标注来源；删除两个无人写入的别名 | — |
| L5-P27 | PCV 证据细节修正 | low | 删除宿主不读取的 ledgerRefs.stats；safeCall 写入不可用诊断 | — |
| L5-P40 | 超时与错误分类结构化 | low | AgentExecutionTimeoutError 补上 name，按 name/code 判定；失败快照按 owner 采用 | L5-P08 |
| L6-P15 | ContextWindow 压缩信号、L4 开关与预算解析 | low | 以 env 驱动的 enableL4Compaction 为唯一权威并同步到 ContextWindow；回退到默认预算时记日志 | ②（仅字段删除部分） |

**L4-P13（high）**：在 `../Alembic` 和合成项目上都能稳定复现：查询 `['import','TargetSymbol']` 时，第一个常见词的输出超过 2MB 就整体中断，目标符号被漏掉，诊断里也不说明。轮流分配名额不改变结果的数据形状，EvidenceCapture 也不读 total，所以不需要新增字段，也不需要同步消费者。

**L5-P06（high）**：三个视角的探针都复现了同一问题：analyze 阶段留下 0.95 的压力，泄漏到了 produce。结果是 produce 全程的工具结果被截到 400 字符，而且每轮都误触发 L1 压缩。全仓唯一的写入点在预算守卫之后，没有任何地方清零。有预算的阶段会在首轮预检时重新写入压力，所以清零不会丢失有效信号。

**L5-P29（high）**：Core 简报、insightProducer 文案和宿主 gapLimit 都把 createBudget 声明为硬配额，但探针中 createBudget=2 时提交到了第 10 次；retryBudget 的 300s 也被放大到 1800s。修复后重扫的产出会回到配额以内，重试时间也会缩短，这正是原本的设计意图。

**L6-P05（high）**：宿主每次非 rescan 的 bootstrap 都固定传 clearPrevious:true。现有的“失败时保留上一代”保护只覆盖抛异常的情况；提取成功但结果为空时，会在事务内清空上一代的全部语义记忆，而且没有任何告警。推荐只改变 0 候选这一种情况的行为，可以作为本层第一个实施的包。

**L6-P10（high）**：生产传入的是 ToolResultEnvelope，压缩策略却是按裸结果编写的。宿主 DimensionResultConsumer/SkillConsumer 拿到的 toolCallSummary 和 Observation Ledger 因此只剩 callId/startedAt 这类元数据噪声。修复后宿主不用改代码就能拿到真实的工具摘要；用 runtimeBridge 真实产出的 envelope 做夹具，可以避免严格守卫误拒。

**L7-P19（high）**：relations 探索阶段拿不到提示第 1 步要求的 knowledge.search，却拿到了 knowledge.submit。模型只能凭代码臆造关系，宿主再用 token Jaccard 模糊匹配把它写进知识图谱。新建只读能力即可，不复用 scan_analyze，因为它带 terminal.exec 和记忆写入，还会强制“至少 3 条 note_finding”。

**L7-P21（high）**：现在 narrow 判定排在 novelty/duplicate 之前，宿主又硬编码了 `duplicate:'no-match'`，所以重复或非新颖的候选可以被当作 narrow 持久化。另外，轴的 verdict 与 score 不配对时，Core 构造 G2 会抛错。配对校验和拒绝诊断现在就能提交（失败形态不变）；verdict 顺序会改变宿主可见的裁决，必须和 L7-P20 同批发布。

### 2.3 可见诊断（7）

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L4-P04 | 路由与参数层诊断补齐 | medium | 截断时标 degraded 并追加 tool_output_truncated，handler 未设状态时才标 partial；schema 编译失败映射为 TOOL_UNAVAILABLE；handler 抛错与宿主 context 失败分别分类 | — |
| L8-P11 | 扫描入口契约字段修正 | medium | 0 次 submit 或 submit 被拒时调用 onParseError 并记诊断；FileCacheEntry 增加 language；计数字段改名，旧键保留一个过渡期 | — |
| L8-P14 | 模块挖掘宿主 budget 语义落定 | medium | 方案 a：budget 不再进入 budgetOverride，JSDoc 写明它不约束 child，并记一条 not enforced 诊断 | L8-P15（同批或在其后） |
| L4-P21 | memory handler 降级诊断与轮次 | low | 增加可选方法声明，透出 STORE_MISSING 等错误码；round 改读 iteration | — |
| L5-P20 | 开发者过程事件投影修正 | low | 改为祖先栈语义，补上 evidence-grounding/planning/convergence 分支和测试 | — |
| L5-P38 | 协调父结果 durationMs 改墙钟 | low | 采纳 | — |
| L7-P23 | Durable bootstrap 不变量前移 | low | bootstrap 阶段校验 modelLoadReceipt 与 provider 是否一致，不一致走 BOOTSTRAP_INVALID | — |

### 2.4 产品取舍（6）

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L5-P33 | 超时阶段救回语义统一 | high | 方案 A：阶段最终回执超时即为终态，只能经 analysis_retry 整段重跑来恢复；额度用尽时终止并写入 pipeline_timeout_terminal | L5-P29、L5-P32 |
| L1-P5 | 坏元素数组回收策略 | medium | 保持部分回收（选项 1），依靠已提交的 1bb2b21 诊断；不改代码，直接关闭 | — |
| L4-P24 | knowledgeType 自选与标题前缀词边界 | medium | 模型在 allowedKnowledgeTypes 范围内自选，超出列表时回落到首项并记日志；schema 加可选 enum；同时修正标题前缀的词边界 | — |
| L4-P32 | waiver 契约去留 | low | 保留字段，只修改描述和上限措辞，不改 schema 和 Core | — |
| L5-P44 | 运行级质量告警与阈值门收敛 | low | insight 预设移除运行级质量策略，以管线门作为唯一质量门；取消或超时的运行跳过 validateAfter；applyToConfig 随②删除 | ④、② |
| L7-P28 | lineage 重建性能优化 | low | 不做，关闭本包；有真实规模的剖析数据后再立项 | — |

**L5-P33（high）**：c0a70e4/c27fae3 已经把“最终回执超时即终态”定为语义，宿主 AgentRunProjections 和 DimensionResultConsumer 也按此判定。但现在超时阶段经 summary_rewrite/record_repair/pass 救回后，produce 照样执行并持久化候选，结果却必判 failed，宿主记为“超时、0 有效候选”。方案 A 只改 Agent，代价是超时维度在重试额度用尽后不再产出候选，需要观察超时维度的占比。方案 B 要求宿主同步改判，会推翻已定语义。

### 2.5 公开面（26）

除特别说明外，这些包的删除部分都要等事项②答复，并且每项删除前都要在 src、test、宿主生产代码和宿主测试中扫描，确认零引用。

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L3-P09 | UnifiedToolCatalog 收窄 | medium | 只保留构造、register 和 manifest 读取，删除遗留 handler 层和 lazy API；list 在显式请求时返回禁用项；duplicateCache 的判定方式随①定 | ②、①、L3-P04 |
| L5-P37 | abortPolicy 实现或收窄 | medium | 方案 B：现在把两个 profile 改为 stop-new 并更正文档；类型收窄随② | ②、L5-P36 |
| L5-P39 | FanOutStrategy 去留 | medium | 走删除路线，随②执行；AgentMessage.internal 合并顺序的修正现在就做 | ② |
| L5-P41 | Hook 与事件契约 | medium | 走删除路线，随②执行；HookSystem 改用 AgentEvents 常量并增加 hook_handler_failed 诊断，这部分现在就做 | ② |
| L5-P42 | AgentMessage transport 面与 replyFn | medium | 走删除路线，随②执行；先把 replyFn 回写包进 try/catch，失败时记 reply_delivery_failed | ② |
| L6-P25 | 公开面变更（memory/context） | medium | 本轮只加 @deprecated 并同步签名，删除随②；summarize 改为从最新往前按预算截取；memory 子路径增加纯类型导出；统一 ANALYST_BUDGET | ②、④ |
| L8-P16 | DAG 任务面退役 | medium | 整体退役 ./tasks 子路径；宿主先移除 /agent/task 条目、capabilities 广告和对应单测，Agent 再删导出 | ②、③；宿主先行 |
| L8-P17 | 公开面收窄与无读取声明清理 | medium | 第一步（注释、deprecated 警告、删除 persona.system 等）立即做；第二步逐项扫描宿主导入后再删，仍被引用的项走宿主配合的退役包 | ②、L8-P01、L8-P11、L8-P16 |
| L2-P21 | 公开面收窄（Provider/Factory/Manager） | low | 默认 chatWithTools 改为抛错；删除 summarize、Gateway 单例、Manager 的 embed 槽等；isMock 随③处理；每项删除附 rg 扫描证据 | ②、③ |
| L2-P22 | 公开面收窄（Gateway/Transport/Registry/Guard） | low | 保留类和查询 API，只修注释；resolve 前先归一 provider；Gateway 按 provider 解析并发上限；删除 Transport 级的 chat | ②、L2-P21 |
| L3-P08 | ToolRuntimeCallContext 读写对账 | low | 诊断改在 runtimeBridge 中记录，之后删除该端口；随②删除无人读取的字段；cache 端口等①答复 | ②、① |
| L3-P10 | 路由契约与 service-contract 接缝 | low | explain/executeChildCall 改为可选；删除空接缝的类型和工厂；保留 ToolExecutionRequest | ②、L3-P09 |
| L3-P13 | ToolResultMeta.compression | low | 删除该字段，随②批次执行 | ② |
| L4-P33 | 公开面收窄候选 | low | 立即移除 system_interaction 注册；②批准后删除 executeParallel 等导出；宿主单测随之迁移 | ② |
| L4-P34 | 旧宿主兼容分支删除 | low | 确认单宿主后一次性删除四类兼容分支并收窄类型 | ③ |
| L4-P35 | strictColdStart 构造分支 | low | 删除该选项和分支，同步签名快照 | ④ |
| L5-P09 | ExitController 与 Runtime 退出判定收敛 | low | 方案 b，随②执行；宿主删除对应的单测 | ②、L5-P08 |
| L5-P19 | 工具管道短路结果语义归一 | low | blocked 结果的归一立即做；删除隐式 cacheHit 随② | ② |
| L5-P43 | 运行时公开契约清单修正 | low | 保留清单并修正注释、开关和校验；fixture 的修正要等宿主回放测试通过后再合入 | ②、⑤ |
| L5-P45 | SafetyPolicy 命令规则复用与审批文案 | low | 直接删除两个静态属性，不设废弃期；规则复用与文案修正现在做 | ②、L5-P18 |
| L5-P46 | AgentState 公开语义 | low | 移除 AgentState 公开面；toJSON/fromJSON 的拷贝修复现在做；宿主删除对应的集成测试 | ②、L5-P24 |
| L5-P47 | 工具管道死链与公开导出 | low | 收窄；SessionStore 缓存和 cache 字段并入①，按删除处理 | ②、① |
| L5-P48 | 公开面死参数与兼容分支 | low | 全部删除；现在先停止传递死参数、修正注释并标注 @deprecated | ②、③ |
| L5-P49 | toolOutcomes 旧进化兼容 | low | 走删除路线；删除前先把 status 回退限定为只对旧工具名生效 | ③、② |
| L6-P26 | 缓存与图谱未接线链路 | low | 事项①选“两者都删除”：删除 SessionStore 缓存、清理定时器、Coordinator 代理和 getCachedResult；保留 codeEntityGraph 参数位 | ①、② |
| L7-P27 | 依赖待决事项的兼容与公开面清理 | low | 各子项分别随②③④⑥落地；⑥迁移之前不改排序规则 | ②、③、④、⑥ |

### 2.6 跨仓（13）

| 包 | 标题 | 严重度 | 推荐 | 依赖 |
|---|---|---|---|---|
| L6-P28 | 宿主 SessionStore dispose 与兜底实例 | high | 只授权宿主做两项：generate 结束后 dispose SessionStore；兜底的 MemoryRetriever 不再传未绑定的 embeddingStore；向量接线另行决定 | L6-P06、L6-P07、L6-P08、L6-P19 |
| L7-P08 | 严格链模型输出契约与审查回执注入 | high | 分两步：Agent 先定义 schema 常量并渲染进提示；再跨仓把输入拆成“模型处置提案”和“宿主封印审查”两段，schema 归 Agent | ④、⑤、L7-P07 |
| L7-P11 | production capture 逐字节见证 | high | 方案 (b)：新增不脱敏、不截断（单文件硬上限 1 MiB）的见证 facet，归 Agent，宿主改用它；Agent 现在只加内容变换的诊断 | ⑤ |
| L7-P20 | G2 整体拒绝编码与独立身份契约 | high | 方案 A：空轴拒绝由宿主直接终结；G2 verdict 由 Core 导出单一纯函数；producerIdentity 改为 {provider, model}；过渡期先加“不可比”诊断 | ②、⑤ |
| L8-P15 | run helper 与任务上下文透传取消/期限 | high | Agent 先增加可选的 abortSignal/shouldAbort/timeoutMs 入参；宿主接线另行派发（模块挖掘、rescan、/translate） | L8-P16（仅 /agent/task 部分） |
| L1-P9 | SOUL.md 人格资源归属 | medium | 方案 A：SOUL.md 归宿主，Agent 新增可选 soulPath 并透传；宿主传入路径并把文件加入发布包；Agent 改为调用时才加载 SOUL.md，这部分现在就做 | ③ |
| L4-P36 | AST outline 端口 | medium | Agent kernel 定义 outlineFile 端口；宿主读取源码、调用 Core analyzeFile 适配后注册 | ⑤、L4-P17 |
| L4-P38 | 终端 intent 与宿主沙箱 profile | medium | intent 经执行端口传给宿主，Evolution 使用 read-only 文件系统沙箱并改为环境变量白名单；SOUL.md 的处理同 L1-P9 | L4-P07 |
| L2-P23 | 宿主 AI 就绪判定 | low | 宿主 status/health 改用 isAiEnvReady 判断就绪；Agent 只补注释 | — |
| L3-P11 | WorkflowRegistry 删除 | low | 宿主先删除单例注册，Agent 再删除文件和导出 | ②；宿主先行 |
| L4-P37 | 进化 error 结构化写入状态 | low | Core 在 EvolutionResult 增加 code/writeState，Agent 随后跟进 | Core 先行 |
| L6-P27 | 严格分析上下文投影去留 | low | 严格链归宿主，Agent 内的严格投影随②删除；严格契约库本轮仍留在 Agent | ④、⑤、② |
| L7-P09 | 严格端口取消信号与 seal 无参兼容 | low | 先给无参 seal 加诊断；端口增加可选 signal；宿主改用预览日程后，再删除无参签名 | ③ |

**L6-P28（high）**：已核实宿主从不 dispose SessionStore，daemon 每次 generate 都会泄漏一整个会话存储；未绑定 embeddingStore 的兜底实例还可能抹掉已绑定 sidecar 的 profileId。Agent 侧的配套已经拆进 L6-P06/P07/P08/P19，本包只剩宿主改动。dispose 的时机必须晚于结果消费，这一点要在宿主用例中覆盖。

**L7-P08（high）**：输出形状只存在于宿主解析器里，提示中并没有给出；提示还要求模型自带只能由独立审查生成的 Core 回执。因此在真实 provider 下 G1/G2 必然失败关闭，测试全绿只是因为 fixture 按关键字回复、宿主集成测试预先伪造了审查。schema 归 Agent 时改动面最小。执行跨仓第二步之前，宿主窗口要先确认不存在真实模型产出的已持久化表达集。

**L7-P11（high）**：capture 对所有内容统一脱敏，并截断到 8000 字符；唯一的宿主却按原文逐字节比对，而且在写入部分 E-n 之后才发现不匹配，导致同一 runId 永久失配。方案 (a) 维持 8000 字符上限，会让大多数真实源文件被拒，等于功能不可用。方案 (b) 的代价是本地见证台账保存未脱敏的源码。

**L7-P20（high）**：7 种整体拒绝都固定返回 axes=[]，而 Core 要求恰好 6 行，宿主又没有 catch，单条坏输出就能中止整个 strict 运行。此外，producer 坐标和 provider/model 坐标之间没有映射，独立性检查在生产中永远不会命中，同一模型自评也会被当作独立 G2。Agent 公开类型、Core 新导出和宿主终结路径必须由总控同批派发。

**L8-P15（high）**：探针证实，经 helper 进入时，取消后 5 个 child 全部照常启动；在父 execution 补上 abortSignal 后只启动 1 个。宿主取消模块挖掘 job 后，fan-out 仍在继续调用 LLM 并持久化结果。Agent 侧的可选入参不传时，行为与现状逐字节一致。回填时必须写明“Agent 侧已可取消，生产尚未接线”。

## 3. 跨仓汇总（按目标仓库）

所有相邻仓库的改动都由总控派发给对应窗口，本窗口不会修改 `../Alembic` 或 `../AlembicCore`。“Agent 现在可做”一列表示可以在宿主或 Core 改动之前，先在 AlembicAgent 落地的部分。

### 3.1 Alembic（唯一生产宿主）

| 来源包 | 宿主要做的事 | 顺序 | Agent 现在可做 |
|---|---|---|---|
| L1-P9、L4-P38 | 在 AgentModule 构造 AgentRuntimeBuilder 时传入 soulPath，并把 SOUL.md 加入 package.json files；SandboxExecutorBridge 按 intent 为 Evolution 选择 read-only 文件系统，环境变量从全量透传改为白名单 | Agent 先加可选字段，宿主再接线 | 可以：Conversation 改为调用时才加载 SOUL.md 并补诊断；catch 改造；补“当前只声明”注释。soulPath 和 intent 参数等批准后再加 |
| L4-P16 | HTTP 直通入口 `/api/v1/ai/agent/tool` 对没有 manifest 的副作用工具默认拒绝 | 独立 | 可以：code.write 按路径段匹配的全部 Agent 改动 |
| L4-P36 | 在 ToolContextFactory 实现 outlineFile 适配（读源码、映射语言、调用 Core analyzeFile）并注册 | Agent 先加端口 | 可以：修改描述、实现 kinds/maxDepth 过滤（随 L4-P17）。端口类型等批准后再加 |
| L2-P23 | bin/cli.ts 的 status/health 改用 isAiEnvReady，'auto' 显示为“自动发现” | 独立 | 可以：给 aiConfigInfo 补注释 |
| L6-P28 | generate 结束后 dispose SessionStore/MemoryCoordinator；CompletionSteps 的兜底实例不传未绑定的 embeddingStore | 在 Agent L6-P06/P07/P08/P19 之后 | 可以：先做那 4 个 Agent 包 |
| L7-P08 | StrictAnalysisRuntime 改用 Agent 的 schema 解析输出，并在封印前经 semanticReviewSession 注入审查；StrictPrivateCorpusRuntime 适配；移除伪造审查的夹具 | 先确认不存在真实持久化表达集，再与 Agent 第二步同批 | 可以：第一步，内部 schema 常量、提示渲染、注释修正和契约测试 |
| L7-P09 | StrictAnalysisRuntime 在 enroll 前检查 signal；finalize 改用 previewExpandedSchedule，不再无参 seal | Agent 先加可选 signal，宿主改完后再删无参签名 | 可以：给无参 seal 分支加诊断 |
| L7-P11 | openFactEvidenceAuthority 改用逐字节见证 facet，写入前预检文件大小，并处理已存在但不匹配的旧台账 | Agent 先加 facet | 可以：capture 发生内容变换时打 warn 诊断 |
| L7-P20、L7-P21 | StrictPrivateCorpusRuntime 遇到空轴 reject 时直接终结为 g2-rejected；停止硬编码 duplicate；传入结构化的 producer 身份 | 与 Core 导出、Agent 的 verdict 重写三方同批 | 可以：不可比诊断、轴配对校验、拒绝诊断和 catch 改造 |
| L8-P15 | runDaemonJob 按 jobId 建立 AbortController；ModuleMining/IncrementalRescan 传入 signal，取消后跳过写覆盖台账；/translate 在请求关闭时 abort | Agent 先加入参 | 可以：增加可选入参并抽出 buildSystemTaskRunInput |
| L3-P11 | 删除 AgentModule 中 WorkflowRegistry 的导入和单例 | **宿主先行**，之后 Agent 才能删 | 不可以 |
| L8-P16 | 从 ai.ts 移除 /agent/task 的 DAG 条目和 capabilities 广告，删除或改写 AgentTaskHandlers 单测，更新 boundary json 和 CHANGELOG | **宿主先行** | 不可以（删导出要在宿主之后） |
| L8-P17 | 第二步中仍被宿主引用的项（重点是 ai.ts 的 PRESETS 投影）由宿主先移除引用 | 宿主先行（仅限这些项） | 可以：第一步清理 |
| L8-P01 | PcvStageNodeMap 二次编译的 `catch {}` 补 warn | 后续小包，不阻塞 | 可以：全部 fail-fast 改动 |
| L4-P33、L5-P09、L5-P46、L5-P43、L6-P26 | 随②迁移或删除宿主测试：V2ToolSystem.test 的 executeParallel、ExitController.test、AgentState.test；复核 GenerateProjection.test 的回放期望；清理 SessionResultConsumer 的 cache 统计日志 | 与 Agent 的②批次配套 | 可以：各包中的 deprecated 标注和小修复 |
| L2-P03（可选后续） | 宿主记录 provider 错误的 code | 后续 | 可以：Agent 部分全部 |

### 3.2 AlembicCore

| 来源包 | Core 要做的事 | 顺序 | Agent 现在可做 |
|---|---|---|---|
| L4-P37 | 在 EvolutionResult 增加可选的 code（RECIPE_NOT_FOUND/UNKNOWN_ACTION）和 `writeState:'not-started'`，并在 ProposalGateway 两个写入前的早返回处填写 | **Core 先行**，发版后 Agent 再跟进 | 不可以（字段缺失时保持保守的 true） |
| L6-P03 | 修复 MemoryRepository.computeSimilarity 的同一缺陷：无 token 文本相似度返回 1.0 | 独立 | 可以：Agent 侧 MemoryStore 的修复不依赖 Core |
| L7-P20 | 导出单一的 G2 verdict 纯函数和身份规范化函数 | 与宿主、Agent 同批 | 可以：过渡诊断和契约测试（先用 RED 记录现状） |
| L5-P21（可选，推荐暂不授权） | 在 `@alembic/core/knowledge` 导出 codeFingerprint | 不阻塞 | 可以：用固定样例向量锁定指纹算法 |
| L7-P09（另记 TODO） | executeStrictFactScheduleV1 支持逐 obligation 检查 signal | 不在本批 | — |
| L8-P12（条件） | 如果⑤定为 Core 归属，导出可修复的 PLAN_* 码集合 | 取决于⑤ | 可以：先用 Agent 内常量白名单 |

### 3.3 派发顺序约束

- **宿主先行删除**：L3-P11、L8-P16、L8-P17 中宿主仍在引用的项。
- **Agent 先行新增可选字段**：L1-P9、L4-P36、L4-P38、L7-P09、L7-P11、L8-P15。
- **Core 先行**：L4-P37。
- **三仓同批**：严格链 G2 一组，即 L7-P20 + L7-P21 + 宿主 + Core。
- **L7-P08**：宿主先完成持久化事实确认，再同批执行。

## 4. 需要用户逐项回答的问题

以下问题“按推荐批准”无法覆盖：

1. **事项①（重复调用缓存）**：是否按 L6-P26 删除 SessionStore 工具缓存和 kernel 的 getCachedResult，只保留工具运行时的 duplicateCache，code.search 也不引入 TTL/mtime 失效？
   - **已答复（2026-10-20，用户“全部按推荐”）**：删除 SessionStore 工具缓存与 kernel 的 getCachedResult，只保留工具运行时 duplicateCache；code.search 不引入 TTL/mtime。
2. **事项②（公开面收窄）**：451 个绑定中，宿主生产代码只导入约 56 个、宿主测试导入约 86 个。是否批准以“src/test/宿主生产/宿主测试四处零引用扫描”为删除门槛，分批删除约 30 个包涉及的公开绑定，并同步迁移宿主测试？
   - **已答复（2026-10-20，用户“全部按推荐”）**：批准，分三批执行：2a 四处零引用的项由 Agent 直接删；2b 只有宿主测试引用的项先派发宿主测试迁移再删；2c 宿主生产引用的项（L3-P11、L8-P16、L8-P17 的宿主引用）宿主先行。15/451 的冻结按批解除，签名快照随每批更新。
3. **事项③（单宿主假设）**：是否确认 `../Alembic` 是唯一的生产宿主，从而可以删除 11 个包涉及的旧宿主兼容分支（含“id 写成 preset 名”、无 mode 推断、无参 seal 等）？
   - **已答复（2026-10-20，用户“全部按推荐”）**：确认 ../Alembic 是唯一生产宿主（核实：Plugin、Dashboard、Core 对 @alembic/agent 没有代码导入）。删除旧宿主兼容分支；L7-P09 的无参 seal 等宿主改用 previewExpandedSchedule 后再删。
4. **事项④（insight 链与 strict 链收敛）**：是否确认严格冷启动编排归宿主的 StrictColdStartOrchestrator，删除 Agent 内的 strictColdStart 分支和严格投影，并以管线门作为 insight 的唯一质量门？
   - **已答复（2026-10-20，用户“全部按推荐”）**：确认严格冷启动编排归宿主 StrictColdStartOrchestrator，删除 Agent 内 strictColdStart 分支与严格投影，以管线门作为 insight 唯一质量门。
5. **事项⑤（严格契约库归属）**：各包推荐的是按项分配，而不是整体搬迁：输出 schema 和见证存储归 Agent，G2 verdict 纯函数归 Core，Plan 可修复码暂留 Agent。是否接受这种分配？
   - **已答复（2026-10-20，用户“全部按推荐”）**：接受按项分配：输出 schema 与见证存储归 Agent，G2 verdict 纯函数归 Core，Plan 可修复码暂留 Agent。
6. **事项⑥（规范哈希改码元序）**：是否授权迁移规范哈希的排序规则（会使已持久化的哈希失配，需要迁移方案），还是本轮只收敛副本、不改排序？
   - **已答复（2026-10-20，用户“全部按推荐”）**：本轮不改排序，只收敛副本；L7-P27 的⑥子项关闭。
7. **跨仓派发**：是否授权总控按第 3.3 节的顺序开启 Alembic 与 AlembicCore 的跨仓批次，其中严格链 G2 一组需三仓同批？
   - **已答复（2026-10-20，用户“全部按推荐”）**：授权总控按 cross-repo-dispatch.md 的顺序开启 Alembic 与 AlembicCore 批次，优先 Evolution 只读沙箱（L1-P9、L4-P38），其次见证 profile 切换（L7-P11）。
8. **L7-P11 安全取舍**：是否接受本地见证台账以原文保存未脱敏的源码（包括密钥形态的字面量），以换取严格评审逐字节比对可用？
   - **已答复（2026-10-19，随脱敏设计 D5）**：接受。采用逐字节见证 profile，存储归 Agent；写盘前用高置信格式层（前缀 token、JWT、带正文的 PEM）拒绝命中文件；接受评审 compiledPrompt 与宿主 checkpoint 含原文；storeConfigHash 只在此阶段轮换一次。见 [redaction-design-2026-10-19.md](redaction-design-2026-10-19.md) 第 8 节。事项⑤中“见证存储归 Agent”一项随之确定，其余分配仍待答复。
9. **L7-P08 外部事实**：需要宿主窗口先确认，是否存在真实模型产出的已持久化严格表达集。如果存在，需要另定 setHash/fingerprint 迁移方案后才能执行第二步。
   - **已答复（2026-10-20，用户“全部按推荐”）**：随跨仓批次派发给宿主确认。
10. **L6-P05 产品取舍**：bootstrap 只有部分维度成功时，是否仍然整代替换上一代语义记忆？
   - **已答复（2026-10-20，用户“全部按推荐”）**：本轮不改现状，另立产品需求。
11. **L6-P06/L6-P28 产品需求**：是否立项真正启用向量召回（宿主固化后调用 embedAllMemories + flushSync）？
   - **已答复（2026-10-20，用户“全部按推荐”）**：另立需求，本轮不做。
12. **L6-P19 归属**：ConversationStore 留在 Agent，还是迁到宿主？
   - **已答复（2026-10-20，用户“全部按推荐”）**：留在 Agent，本轮不迁。
13. **L8-P14 产品取舍**：是否需要另立需求，让宿主传入的 budget 真正约束模块挖掘的规模和费用？
   - **已答复（2026-10-20，用户“全部按推荐”）**：另立需求；当前保留 not enforced 诊断。
14. **L3-P06 后续范围**：是否为 knowledge.manage(review-queue) 这类无上界查询另立包，增加默认 limit，以控制宿主 /agent/tool 的响应体积？
   - **已答复（2026-10-20，用户“全部按推荐”）**：立一个小包：默认 limit 加带内诊断（纳入 W0）。
15. **L8-P12 验证环境**：上线前需要重跑严格 Plan 评估基线，这要用真实 provider 环境。由谁、在哪个环境执行？
   - **已答复（2026-10-20，用户“全部按推荐”）**：由用户在自己的真实 provider 环境执行；本窗口准备命令与期望输出清单。
16. **L7-P28 外部样本**：能否提供真实 population 规模下的剖析数据？如果没有，本包保持关闭。
   - **已答复（2026-10-20，用户“全部按推荐”）**：没有数据，保持关闭。
17. **L2-P12 外部样本（非前置）**：以后是否用可用的 Gemini key 采集一份脱敏样本，补用量归一化的回归测试？
   - **已答复（2026-10-20，用户“全部按推荐”）**：推迟，非前置。

18. **冻结版本的平方级扫描（2026-10-23 新增，待答复）**：超线性排查确认，冻结的 v2/v3（`frozenBaselines.ts`，即旧版本规则的原样副本）自身有两处平方级扫描，追踪重放照抄了一份：JSON 字符串正则 `JSON_STRING` 没有起点限制，大量转义引号且没有闭引号时每个起点都扫到全文末尾；v3 裸赋值规则放行时只跳过键名、从值的位置回头重扫，长的无空白段（长查询串、压缩数据）上平方级。旧版本 HEAD 本来就是这样，新门面只是常数倍放大（约 2–6×），但无法满足 D13 的“线性”门禁；这类输入在仓库文件或工具输出里出现时，处理它的每一轮都要付平方级代价。设计规定冻结副本“原样、禁止修改、运行时自检对照原版输出”，所以要修就会改变已批准的设计机制。选项：(A，总控推荐) 冻结副本原文保留作测试期 oracle（黄金摘要与 git 原版比对不变），运行时与重放改用输出逐字节等价的线性扫描，并以全语料与模糊语料差分证明等价；(B) 不改，把这类形态列为“继承自旧版本”，门面只断言相对 v3 的倍数、不断言线性；(C) 加形态守卫，超长无空白段或大量转义引号时整段保守遮蔽（线性，但这些罕见输入会过度遮蔽）。

## 5. 本轮追认与确认（2026-10-20，用户“全部按推荐”）

- 追认 L4-P7d 超出原说明的可见变化（只读白名单下 git 只能在项目根运行，恢复测试运行器后仍保留）。
- 追认 L5-P33r3b 的口径：经 fast retry、rejection_gate 恢复的 produce 超时也移到 recoveredTimedOutStages。
- 知会 `c9db30f` 同时包含 L4-P16c 与 L6-P25，历史不重写。
- 公开面冻结按批解除：①–⑤ 的删除按批更新 config/agent-public-api-signatures.json，由 contract-surface 测试与签名 smoke 锁定新计数。
- 工作树里 RED-P1、RED-P3a 的半成品保留并接手，不回退。
- 脱敏阶段 4 在 RED-P1 落地后与审计并行开工。
- 收尾不自动推送，由用户手动推送。
- 推进计划见 [plan-2026-10-20.md](plan-2026-10-20.md)，先开 W0。

- **2026-10-21 用户决定（第四轮审计 L6-P3r3 `44192df`）**：记忆去重按“核心标识符不同就不算重复”补修，只在非拉丁补 token 路径生效：Core token（拉丁标识符、数字）集合不相交时，相似度封顶在更新阈值之下，两条都保留；英文与 CJK 行为不变。落地包 L6-P3r4（run13）。

- **2026-10-21 更正与用户决定（韩文记忆去重）**：此前写入 L6-P3r4 包说明并标为“用户决定第 2 条”的“否定词 안 的正反两句不得判为同一条”，并不在用户 2026-10-21 所选选项之内（该选项只包含：核心标识符不同不判重复、韩文单音节词产生 token、WeakMap 缓存随 clear() 释放），是总控的扩展，特此更正。用户决定：**收在“不丢数据”为止**——保留已落地的修复（无关文本不判重复、单音节词有 token、核心标识符不同不判重复），已落地的韩文否定识别（684f9b6）保持原样；取消 L6-P3r6；后续审计不再把“韩文正反句被判为同一条”作为缺陷。

- **2026-10-23 用户决定（脱敏归一）**：用户原话“可以深度 review 代码本身，深入思考查找代码，思考底层设计逻辑，归一为最新版本么……历史信息作为备注和文件保存，不要再代码库里做多版本”。据此：脱敏只保留一个最新版本，代码库内不再保存或运行旧版本（冻结副本、追踪重放等多版本机制退出）；历史信息作为备注与文件保存。待决问题第 18 条（冻结版本的平方级扫描）随之失效。**总控解读（待设计评审时一并确认）**：“文件”包括工作区台账中的历史规则备注，以及一次性从 git 历史推导、存为测试数据的回归样本（只存输入与应遮位置，不存旧代码）；新版本对旧版本的有意差异（主要是修误伤）逐条列出交用户确认。
