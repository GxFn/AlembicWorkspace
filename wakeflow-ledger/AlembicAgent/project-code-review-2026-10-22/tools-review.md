# AlembicAgent 工具与策略源码审阅（2026-10-22）

## 范围、方法与结论

审阅基线 HEAD：`dabfb4faeb59784fa7f421b28eba385118bcf485`。本次是用户直接授权的代码研究，不是 Wakeflow 实施交付；未修改产品代码、未提交，因此 no-commit 原因为只读审阅。工作区已有 Redaction 相关未提交修改，保持原状。本报告及覆盖清单写入窗口 ledger。

完成 `src/tools/` 81 个文件、26,941 行，以及 `src/agent/policies/` 6 个文件、733 行的逐文件实现正文阅读。kernel 主合同按原文阅读；较大文件用 TypeScript AST printer 去掉纯注释/空行，完整展开所有实现和类型声明，再分段阅读，未以符号扫描代替函数正文。这里的 `full` 表示完整实现/类型正文，**不表示逐条注释、全仓测试或生产宿主都已全文审阅**。可复核清单见 `tools-coverage.json`，实际 probe 见 `tools-probes.json`。

工具系统已经收敛为 kernel 单源合同、runtime 单实现。真实链路不是 manifest 执行器：`ToolRouterAdapter → ToolRouter → 注册表 ActionHandler` 是生产执行主干；能力/阶段动作集合与宿主接线快照共同收窄可用动作。知识写入调用 Core 端口，Agent 没有再实现 Core 生命周期。发现两项有实际 probe 的 P2 状态分类问题，详见下文；没有修改或“顺手修复”。

## 主执行流程

```mermaid
flowchart TD
  P[Profile / RuntimeCapability] --> A[allowedTools 与 prompt]
  H[Host getAvailability] --> C[RuntimeCapabilityCatalog]
  A --> C
  C --> Q[queryToolSchemas 固定 selection 并再次求交]
  Q --> L[模型 action + params]
  L --> S[Agent runtimeSafetyGate / PolicyEngine]
  S --> D[ToolRouterAdapter]
  D --> E[parse + explain / 参数 schema / capability / stage / availability]
  E --> F[contextFactory.create]
  F --> R[ToolRouter 调度]
  R --> G[取得 slot 后重新准入]
  G --> T[ActionHandler]
  T --> X[Core / 文件系统 / 宿主沙箱 / scoped memory]
  X --> N[ToolResult + meta]
  N --> O[输出预算 + 稳定 envelope + JSON 安全化]
  O --> B[Runtime bridge D23 / evidence / history]
```

1. `runtime/registry.ts` 是 7 工具、22 动作的单一注册表，定义参数 schema、handler、缓存提示、并发等级、风险和部分输出上限。`cache`、`risk` 不是通用执行设施：搜索/读取缓存由相应 handler 真正实现，权限由真实准入链落实。
2. `RuntimeCapabilityCatalog.querySchemas()` 把 selection 与宿主稀疏 availability 求交，再返回同一投影的 `schemas`、`allowedTools` 和作用域内 unavailable 原因。工具只有一个 action 时 params 完整展开；多个 action 时采用轻量 envelope，模型通过 `meta.tools` 获取细节。`queryToolSchemas()` 还要重新按调用前的 selection 快照收窄现代或旧宿主结果，不把宿主结果当授权。
3. Adapter 在创建有副作用/生命周期资源的 context 前预检参数与宿主接线；Router 对调用参数深拷贝，等待并发 slot，取到后重读 availability 和权限。`single` 与同工具已活跃任务互斥；`exclusive` 在全局形成屏障，后续并行读不能越过它。排队取消会移出队列。
4. 结果先保留 handler 的真实状态，再规范化 JSON。`ok:true` 不能等同执行成功：terminal 非零退出、搜索中断仍可保留部分数据，但显式 `_meta.resultStatus` 优先。Adapter 信封耗时用单调时钟；handler 内部的墙钟耗时不会成为外层负数。
5. `kernel/result.ts` 的规范 structuredContent 不受 4096 显示节点上限影响；显示投影才有该预算。循环、非 JSON 值、accessor/toJSON 和过深对象改成带内标记，不能把已确认写入改成失败。D23 按字段名清理私有元数据；终端/源码等不透明字符串不做内容密钥扫描。

## 各工具的真实功能

| 工具 | 动作 | 实现与边界 |
| --- | --- | --- |
| code | search/read/outline/structure/write | search 首选 rg JSON 流，按 pattern round-robin 合并；仅 ENOENT 进入 JavaScript fallback。read 支持最多 5 文件、范围、≤500 行全文、较大文件 AST/头尾预览、delta。outline 用宿主 outlineFile；structure 有400条上限。write 在真实项目根内，保护 .git/node_modules/.env，已有缓存时要求已读且新鲜。 |
| terminal | exec | cwd 真实路径校验→静态 shell 安全→可选正向 allowlist→宿主 sandboxExecutor；未接线默认拒绝，只有显式 boolean true 才允许 plain exec。保留 stderr，审计只记命令哈希。 |
| knowledge | prime/search/detail/submit/manage | 读取端口返回 DTO；prime 可在旧宿主无 reader 时 search-only 降级。submit 经证据/authoring/production adapter 后调用 Core createOrStage。manage 的发布、复核、进化归宿主 Core 端口。 |
| graph | overview/query | 同一 GRAPH_QUERY_HOST_READERS 表驱动 availability 与 handler；主端口无值才试旧端口，返回 fallback/legacy 诊断。实体解析与图算法归 Core/宿主。 |
| memory | save/recall/note_finding/get_previous_evidence | save/recall 是 sessionStore；note_finding 校验台账 refs 后写 MemoryCoordinator ActiveContext；没有 ledger 明确记录未验证降级；前序证据缺存储不假称“没找到”。 |
| evidence | get/search | search 只查已采台账。get 支持 E-x 与子区间、120行展示上限；当前代码对 fresh 的 code.read source/config 证据可在真实项目根内逐字回读源码，secret-bearing/不可读/陈旧时保留台账文本并提示。注册表仍写“never touches file system”，与该实现有描述漂移，列为观察。 |
| meta | tools/plan/review | tools 只看当前调用受限 registry 视图；plan 写 sessionStore，缺 store 返回 recorded:false + 降级；review 汇总本会话提交，未接线明确诊断。 |

### 知识生产流程

`submission.ts` 验证必要字段 → `authoring.ts` 按维度注入字段、计数/止损 → `submitEvidenceExpansion.ts` 展开 evidenceRefs、检查已采范围新鲜度、修正可机械确定的来源 → `sourceRange.ts` 统一有界文件读取 → `recipeProductionAdapter.ts` 检查显式 coreCode 逐字匹配与 provenance → Core authoring gate → 有限风格 repair/软建议 → Core `createOrStage` → `submissionResult.ts` 分类回执与后置 readiness/session 记录。

- coreCode 不是自动复制第一个来源：只接受显式提交、项目内、非文档、非整文件、有界来源里的逐字子串；最大120行/12,000字符。profile 引用最大160行；身份/hash/generator 由程序生成。
- 风格 repair 只接受所报违规对应字段；长 Markdown 未展示部分必须保留；重验没有改善、引入硬违规或软候选新增违规时不采纳。软风格项自身不阻断，证据与结构硬约束仍阻断。
- Core outcome 优先级为 created、duplicates、merged、rejected、blocked。confirmed created/merged 后的取消、readiness 读取失败、session save 失败不会抹掉持久化身份；不识别的回执明确提示勿盲目重提。
- `manage(approve/publish)` 先读 readiness，再调用 Core publish；异常带 writeState/ requiresReadback 区别未开始、部分和不确定写入。Evolution 提案只走 proposalGateway，不直接更改 Core 生命周期。

### 缓存、预算与生命周期

`DeltaCache` 将“读过完整内容可作为 delta 基线”与“仅记指纹用于写前新鲜度”分开；范围/提纲/写后/截断登记不会让下一次返回虚假的 unchanged。LCS 有512²单元上限，大输入使用位置配对；差异文本在行数、字符数或统一 token 估算下不比全文更便宜时回全文。

SearchCache 是有界 LRU。code.search 的键包括 projectRoot、generation、pattern、glob、regex、maxResults、contextLines。code.write 开始写前推进 generation，terminal 执行 settle 后推进，连失败和部分执行也会失效已有搜索。外部编辑不自动推进该 generation，调用方还要遵守 run/view 生命周期；这是当前 scope 内缓存模型的限制。

Router 的 maxOutputTokens 只直接截断字符串。结构化 code.search 和 batch read 自己控制预算；知识、graph、memory 的结构化大小依赖端口与 handler 合同，不能把注册表里的输出上限理解成所有结果通用硬上限。

### 安全与能力

`terminalSafety.ts` 在默认安全门中分析 shell literal、引号/转义、命令替换、变量命令、包装器、find/xargs、重定向、管道/输出流等；复杂度有命令长度、嵌套、候选和解析状态上限。未知/不安全结构 fail closed。正向 allowlist 是另外一层：拒绝 shell meta、非 shell 空白、控制符、brace/glob/注释绕行、路径限定 executable，并逐类检查 git/tsc/runner 参数。

静态检查不等同操作系统隔离。普通终端可执行仓库脚本；sandbox/网络/文件隔离由宿主承接。Evolution 额外硬关闭 node/npm/pnpm/yarn/npx/vitest/jest/eslint 等仓库代码执行，允许取证命令，并声明只读/无网络 intent。intent 在 Agent 内只作最严格合并并透传；是否生效仍由宿主执行器决定，不能从类型声明推断宿主已执行隔离。

`System` 类仍公开，但 `CapabilityRegistry` 已退役其 `system_interaction` 名称，默认7能力没有 code.write。显式构造该类的外部调用者和默认 profile 不是同一个权限面。

PolicyEngine 按顺序取首个拒绝，不合并全部失败。BudgetPolicy 检查迭代、墙钟和会话 token；QualityGatePolicy 检查最小回复长度/引用/调用次数及自定义回调。SafetyPolicy 使用共享终端规则与 sender/fileScope/requireApprovalFor；当前没有人工审批通道，requireApprovalFor 的执行语义是直接禁用，不是等待确认。runtimeSafetyGate 会把 code 路径与默认搜索/目录根转为 projectRoot 绝对路径；本次未把 SafetyPolicy 的内部 cwd resolve 单独误判成生产绕过。

## 确认问题

### TOOLS-F1 · P2 · 本地 terminal timeout 丢失为普通 error

位置：`src/tools/runtime/handlers/terminal.ts:469`（本地 exec 的 timeout）与 `:483`（killed 转137），以及 `:395`（只看外部 AbortSignal）。条件是宿主显式启用 `allowUnsandboxedTerminal:true`，使用工具自己的 timeout，而外层 AbortSignal 未触发。

直接从 src 加载 adapter，执行 `sleep 0.2`、`timeout:20`，得到 `ok:true/status:error`、`[command interrupted]`、`reason=unknown-termination`，而不是 timeout。这个 timeout 来源是 handler 自己的计时器，并非不可辨认的宿主137；它在归一过程中丢失了原因。影响是宿主按 envelope.status 的 timeout 路由/统计无法区分真实超时。未知137继续保守记 error 是合理的，不应把所有137改成 timeout；应保存本地超时触发事实再归类。

证据：`tools-probes.json` 的 `terminal-local-timeout`。现有 `test/runtime-terminal-safety.test.ts:344` 起测试外部 runOperation Deadline；`:3845` 测试未知137应为 error。两者不覆盖本地 timeout 的原因保留。

### TOOLS-F2 · P2 · terminal 安全/allowlist 拒绝未进入 blocked 信封

位置：`src/tools/runtime/handlers/terminal.ts:140`–`:160`，以及 cwd 拒绝 `:132`。这些分支只返回 `fail(...)`，没有 resultStatus；Adapter 因而归为 error，`diagnostics.blockedTools` 为空。

两个不会执行任何命令的 spy probe：`sudo true` 被默认安全门拒绝；空 bins allowlist 下 `echo review-probe` 被正向门拒绝。两者均 `ok:false/status:error/blockedTools:[]/warnings:[]`，executor 调用0次。权限阻断本身正确，但宿主/runtime 观察到普通执行错误，无法根据 canonical status/blockedTools 识别安全拒绝。与同文件“缺 sandbox”分支明确返回 blocked 以及 Router 准入拒绝不一致。

证据：`tools-probes.json` 的 `terminal-safety-denied`、`terminal-allowlist-denied`。现有 `runtime-terminal-safety.test.ts:3690` 一带验证 audit 的 blocked 分类，未验证拒绝信封的状态分类。建议复用有显式 blocked 状态的拒绝构造，同时保留原 rule/audit；这只是修复建议，未获实施授权、未修改代码。

## 未升级为缺陷的观察与约束

- `ToolCapabilityManifest` 的 timeout/abort/approval/role 等多个字段本身没有执行消费者；真实约束来自 runtime registry、PolicyEngine、宿主和 Core。不要把 manifest 宣告误当安全保证。
- UnifiedToolCatalog 的 legacy handler/router/lazy 状态、WorkflowRegistry、kernel cache/policy/sessionToolCalls/currentRound 等冻结公开面有部分无生产消费者；本次没有恢复双工具系统或建议未经决策直接删除。
- Adapter 的 trust 表将 graph、memory.recall/get_previous_evidence 归为 Agent-authored；这些端口可能承载外部文本。文件注释明确登记为待议项，目前没有依 trust 分支的生产消费者。本次只记录边界，不称已利用漏洞。
- `evidence.get` 当前允许 fresh 源码回读，而 registry 的描述仍承诺不读文件；代码功能已读到，未擅自当成新需求或回退功能。
- code.write 的 freshness 校验与实际 writeFile 之间不是原子 compare-and-swap，不能提供跨进程并发编辑无丢失的保证；也不据此声称现有测试已覆盖所有 TOCTOU 竞争。
- 索引/graph/knowledge 等宿主端口有少量 unknown/legacy duck typing；Agent 做最小方法/结果验证，不代表已验证外部宿主全链。

## 验证与阅读证据

本子任务只执行了3个定向 src probe（`tools-probes.json`）；未重复跑全 suite、未调用真实 AI provider、未改文件来验证写动作。全仓 build/test/边界门由主审阅统一运行。不能用“存在测试文件”代替“本次已运行这些测试”。

全文阅读的匹配测试：`test/code-search-deadline.test.ts`、`test/capability-registry-system-interaction.test.ts`、`test/knowledge-source-range.test.ts`、`test/tool-envelope-duration.test.ts`。定向正文阅读：`test/runtime-terminal-safety.test.ts` 的300–455、910–941、3690–3770、3843–3862行。其余 coverage.json 的 tests 仅是按职责/导入定位的关联测试，未宣称全文阅读；特别是数千行 tool-runtime-contract/tool-system/terminal/compression suite 需结合主代理的统一测试结果理解。

下一步：本次用户目标是理解项目；两项修复及宿主跨仓验证都只是审阅建议，尚未实施或扩展任务边界。无源码 commit。

## 逐文件覆盖索引

完整机器清单见 `tools-coverage.json`（每个源码文件一项）。

| 文件 | 已读职责 |
| --- | --- |
| `src/tools/catalog/CapabilityCatalog.ts` | manifest 注册与按选择集投影 flat schema |
| `src/tools/catalog/CapabilityManifest.ts` | kernel manifest 的旧路径类型转发 |
| `src/tools/catalog/UnifiedToolCatalog.ts` | 冻结公开 ToolDefinition、handler 和 lazy 兼容目录 |
| `src/tools/catalog/schemaQuery.ts` | 现代/旧 schema 查询入口与 fail-closed 输出收窄 |
| `src/tools/index.ts` | 工具公开 facade |
| `src/tools/kernel/availability.ts` | 宿主动作/参数可用性快照合同 |
| `src/tools/kernel/context.ts` | 调用身份、资源作用域、DI 与 runtime 端口 |
| `src/tools/kernel/decision.ts` | 准入判定与 allow/deny 构造器 |
| `src/tools/kernel/handler.ts` | 冻结的旧 InternalToolHandler 兼容合同与 context 转译 |
| `src/tools/kernel/index.ts` | 包内 kernel 桶与私有结果规范化转发 |
| `src/tools/kernel/knowledge.ts` | 知识读取、检索 DTO、管理端口 |
| `src/tools/kernel/manifest.ts` | 能力元数据/风险/治理合同；多数字段为描述信息 |
| `src/tools/kernel/presenter.ts` | 普通输出 text 投影与信封数据形状守卫 |
| `src/tools/kernel/registry.ts` | ToolSpec/Action/Context/Capability、宿主端口与结果构造器 |
| `src/tools/kernel/request.ts` | 外部 ToolCallRequest/ToolRouterContract |
| `src/tools/kernel/result.ts` | 稳定结果信封、JSON 安全化、D23 字段清理与显示预算 |
| `src/tools/kernel/routing.ts` | 从服务合同解析并验证 router |
| `src/tools/kernel/toolSchema.ts` | schema 查询、selection 与 action allowlist 合同 |
| `src/tools/kernel/toolSelection.ts` | 快照、归一、交集、动作/参数权限单一算法 |
| `src/tools/runtime/adapter/RuntimeCapabilityCatalog.ts` | 基于当前接线与选择集查询 schema 和 allowedTools |
| `src/tools/runtime/adapter/ToolRouterAdapter.ts` | ToolRouterContract 实现、context factory、稳定信封与 trust 派生 |
| `src/tools/runtime/adapter/index.ts` | adapter 公开转发 |
| `src/tools/runtime/admission.ts` | 准入拒绝的标准 data/状态/诊断 |
| `src/tools/runtime/availability.ts` | 按真实宿主方法派生工具/动作/operation 可用性 |
| `src/tools/runtime/cache/DeltaCache.ts` | 完整可见基线/指纹分离、行 LCS delta、写前 freshness 与容量控制 |
| `src/tools/runtime/cache/SearchCache.ts` | 有界 LRU 搜索缓存 |
| `src/tools/runtime/cache/index.ts` | 缓存公开转发 |
| `src/tools/runtime/compressor/OutputCompressor.ts` | 按命令加载 strict parser；stderr 保留；泛型回退/预算裁剪 |
| `src/tools/runtime/compressor/index.ts` | 压缩器公开转发 |
| `src/tools/runtime/compressor/parsers/GitDiffParser.ts` | 完整 hunk 完整性校验与 diff/stat 概要 |
| `src/tools/runtime/compressor/parsers/GitLogParser.ts` | 完整/单行提交日志归一及20条上限 |
| `src/tools/runtime/compressor/parsers/GitStatusParser.ts` | porcelain/human 状态分类与冲突保护 |
| `src/tools/runtime/compressor/parsers/GrepParser.ts` | rg JSON/普通匹配输出解析、去重、30条展示 |
| `src/tools/runtime/compressor/parsers/LintOutputParser.ts` | ESLint/tsc 诊断摘要、10条上限与数量一致性 |
| `src/tools/runtime/compressor/parsers/PackageParser.ts` | npm/pnpm 安装摘要、警告/漏洞保留与失败回退 |
| `src/tools/runtime/compressor/parsers/TestOutputParser.ts` | Vitest/Jest/Pytest/Mocha 汇总及失败详情完整性检查 |
| `src/tools/runtime/compressor/parsers/TreeParser.ts` | tree/find/ls-R 转树；显式目标禁用忽略过滤 |
| `src/tools/runtime/compressor/parsers/index.ts` | 8 个 parser 的兼容入口 |
| `src/tools/runtime/compressor/strip.ts` | ANSI 清除、重复行压缩与 Unicode 边界头尾截断 |
| `src/tools/runtime/handlers/code.ts` | 源码搜索/全文区间批读/AST提纲/目录树/安全写入 |
| `src/tools/runtime/handlers/evidence.ts` | 证据 ref/子区间判错、台账检索及 fresh 源码逐字回读 |
| `src/tools/runtime/handlers/graph.ts` | 只读 graph 分支方法路由、legacy 回退与取消 |
| `src/tools/runtime/handlers/knowledge/authoring.ts` | 提交预处理、证据硬门、有限风格 repair、软建议与止损 |
| `src/tools/runtime/handlers/knowledge/contracts.ts` | Core RecipeProductionPort 别名及来源/维度合同 |
| `src/tools/runtime/handlers/knowledge/input.ts` | 提交和管理参数验证、维度注入、review queue limit 策略 |
| `src/tools/runtime/handlers/knowledge/management.ts` | Core 发布/复核/普通管理/进化提案与不确定写回执 |
| `src/tools/runtime/handlers/knowledge/operation.ts` | 写前取消、已确认写后取消诊断与安全观察日志 |
| `src/tools/runtime/handlers/knowledge/queries.ts` | search/detail/prime 读取 DTO 与降级诊断 |
| `src/tools/runtime/handlers/knowledge/sessionState.ts` | 每会话提交次数、拒绝/修复/豁免/就绪计数 |
| `src/tools/runtime/handlers/knowledge/sourceRange.ts` | 统一本项目有界源文件/行区间解析，拒绝 symlink 越界 |
| `src/tools/runtime/handlers/knowledge/sources.ts` | bare refs 接地、snippet 修复提示与 prepared item gate |
| `src/tools/runtime/handlers/knowledge/submission.ts` | 完整提交编排到 Core createOrStage 单入口 |
| `src/tools/runtime/handlers/knowledge/submissionResult.ts` | Core outcome 分类、提交已持久化回执与后置降级保护 |
| `src/tools/runtime/handlers/knowledge.ts` | knowledge 动作分发与入口取消门 |
| `src/tools/runtime/handlers/memory.ts` | session save/recall、台账引用校验后 note_finding、前序证据 |
| `src/tools/runtime/handlers/meta.ts` | 受限 schema 自省、计划存储、提交摘要复核 |
| `src/tools/runtime/handlers/recipeAuthoringGate.ts` | Agent 文件范围解析适配 Core authoring gate |
| `src/tools/runtime/handlers/recipeProductionAdapter.ts` | bounded 来源验证、coreCode 准入、retrievalProfile 确定性生成 |
| `src/tools/runtime/handlers/searchCacheGeneration.ts` | 写/terminal 后以 WeakMap generation 失效搜索缓存 |
| `src/tools/runtime/handlers/submitEvidenceExpansion.ts` | 证据展开/新鲜度/来源修正/风格 repair 及候选提示 |
| `src/tools/runtime/handlers/terminal.ts` | 终端输入/路径/安全门、宿主执行/显式直接降级、压缩与审计 |
| `src/tools/runtime/handlers/terminalSafety.ts` | shell 静态词法、嵌套/包装器检查、危险命令与只读正向约束 |
| `src/tools/runtime/index.ts` | 运行时子路径公开出口 |
| `src/tools/runtime/parameters.ts` | Ajv 执行参数校验、64 项 schema 缓存和维度变体 |
| `src/tools/runtime/recipeProductionContract.ts` | 知识生产检索 profile 与 bounded coreCode 提示合同 |
| `src/tools/runtime/registry.ts` | 7 工具/22 动作注册表与 action envelope schema 投影 |
| `src/tools/runtime/router.ts` | 解析、准入、排队重检、互斥调度、handler 分发与字符串截断 |
| `src/tools/runtime/selection.ts` | 宿主 availability 校验及不可变 registry 视图 |
| `src/tools/runtime/toolsets/Capability.ts` | 能力扩展基类及上下文/步骤钩子 |
| `src/tools/runtime/toolsets/CapabilityRegistry.ts` | 7 个可实例化能力；拒绝 system_interaction 名称 |
| `src/tools/runtime/toolsets/Conversation.ts` | 对话能力、SOUL 和 project briefing 装配 |
| `src/tools/runtime/toolsets/Evolution.ts` | 进化工具/operation 收窄、只读取证终端意图 |
| `src/tools/runtime/toolsets/GenerateAnalyze.ts` | 分析阶段探索/证据记录能力与提示 |
| `src/tools/runtime/toolsets/GenerateProduce.ts` | 基于 findings 的只生产能力与证据硬要求 |
| `src/tools/runtime/toolsets/RelationExploration.ts` | 知识关系只读探索能力 |
| `src/tools/runtime/toolsets/RuntimeCapability.ts` | 能力到 kernel Def 与注册表权限摘要转译 |
| `src/tools/runtime/toolsets/ScanAnalyze.ts` | 增量扫描分析与 note_finding 要求 |
| `src/tools/runtime/toolsets/ScanProduce.ts` | 增量生产及证据自救读取通道 |
| `src/tools/runtime/toolsets/System.ts` | 仍公开但默认 registry 退役的全系统能力类 |
| `src/tools/runtime/toolsets/index.ts` | 能力公开转发（关系探索和 registry 不从此桶导出） |
| `src/tools/workflow/WorkflowRegistry.ts` | workflow 定义注册表；不执行工作流 |
| `src/agent/policies/BudgetPolicy.ts` | 迭代/墙钟/会话输入与总 token 预算停止判定 |
| `src/agent/policies/Policy.ts` | before/during/after 策略基类与 StepState 合同 |
| `src/agent/policies/PolicyEngine.ts` | 有序首拒绝策略组合、工具 safety/fileScope 门与预算投影 |
| `src/agent/policies/QualityGatePolicy.ts` | 回复长度、引用、工具次数和自定义质量校验 |
| `src/agent/policies/SafetyPolicy.ts` | sender allowlist、共享终端安全检查、路径范围与禁用工具 |
| `src/agent/policies/index.ts` | 策略公开转发 |
