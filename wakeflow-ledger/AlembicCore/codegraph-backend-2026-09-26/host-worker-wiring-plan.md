# CodeGraph 首片：宿主接线计划与代码证据

日期：2026-09-26。只读基线为 Core `f27749a`、Main `dada6e6`、Plugin `00d1668`，读取时均在 main 且工作树干净。已读取三仓 AGENTS 及父级执行边界。本轮没有产品修改、构建、安装或测试；本文是 Core 提交后可执行的外层接线计划，不是接入完成证明。

## 已确认范围与 Core 依赖

本轮首片是 TS/JS ProjectContext symbols 的实际 CodeGraph producer。非 JS symbols 和 flow 明确保留原 AST 补充；不同时改 SourceGraph、Guard 或 Agent 并行工作。

主线程确定的接口：

```ts
getCodeGraphProjectContextIdentity(): Promise<{ engineHash, engine }>
withCodeGraphProjectContextSession({ dataRoot, signal }, (projectContext, runtime) => ...)
// runtime = { engineHash, engine, runtimeRoot }
```

- 身份 getter 只读实际 package/平台/Node/worker 代码 hash/固定 WASM 与 normalizer 策略，不启动 SDK/worker。worker READY 再核对实际运行身份。
- Core 拥有唯一、可复用的 child 进程实现和精确 SDK 依赖；宿主拥有调用作用域、finally、abort、以及 dataRoot 的选择。
- wrapper 内仍使用原生 withProjectContextSession，不能换成任意 executor wrapper 而失去 reader-aware brand，导致 Foundation 退回旧输入验证边界。
- `runtimeRoot` 是固定父目录 `dataRoot/.asd/codegraph-sessions`；每次工作使用唯一子目录，close 清理子目录、保留父目录。绝对路径和随机子目录不参与 engineHash。
- Main/Plugin 不再各自增加 CodeGraph SDK 直依赖或复制 child 实现。

## 当前实际路径

```mermaid
flowchart TD
  MP[Main Plan / strict cold-start] --> MC[captureMainCertifiedProjectFacts]
  PP[Plugin Plan draft] --> PC[capturePluginCertifiedProjectFacts]
  MC --> CP[Node Foundation ports + native ProjectContext session]
  PC --> CP
  CP --> RR[record + replay + supporting-input verify]
  RR --> A[certified artifact]
  A --> CG[Plugin broad Graph projection]
  PG[Plugin explicit filePath Graph] --> BM[shared build manager]
  BM --> LC[live ProjectContext queries]
  LC --> S[TS/JS symbols backend]
```

Main `lib/project-facts/CertifiedProjectFactsRuntime.ts:224-244` 和 Plugin `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:90-113` 现均已按批次使用 withProjectContextSession。Plugin 包装在 `:239` 已转发 createInputCapture；`PluginCertifiedProjectFactsRuntime.ts:421-436` 已重新观察 input closure 后重算 source vector。不得重复报告这两条为尚未修复的旧缺口。

Plugin 的实时分支仍未接 backend：`ProjectGraphProvider.ts:826-828` 先判断显式文件遍历，再判断 certified envelopes；`:1062` 的 file-symbols 到 `:1982` 全局 ProjectContextCapabilities.execute。只替换 capture producer，无法覆盖这条实际公开工具路径。

## 必须改动的外层文件

### Main：只改 capture 装配及可选 signal 透传

| 文件/位置 | 具体接线 |
| --- | --- |
| `Alembic/lib/project-facts/CertifiedProjectFactsRuntime.ts:213` | Capture input 增加可选 signal，保持现有调用兼容。 |
| 同文件 `:228` | 用 Core 的 withCodeGraphProjectContextSession 包住整次 capture；dataRoot 仍来自已有 analysisScope.dataRoot 或 projectRoot 规则。Core callback 的 projectContext 传入原 NodePorts。 |
| 同文件 `:237-269` | 必须在 inventory 枚举和 request matrix 建立前，纳入固定 runtimeRoot 的相对排除项；signal 贯穿枚举、capture 和 Core session。 |
| 同文件 `:273-282` | parserHash 使用本次 runtime.engineHash，保留其余 host/config/scope 绑定；不继续用固定 authority 字符串冒充新 engine 身份。 |
| 同文件 `:1223` | inventoryPolicyForScope 增加 runtimeRoot 推导的明确 excludeRelativePaths，保留已有 nested-repository 排除项。 |

三个真实 capture 调用方是 `PlanSelectionGate.ts:62`、`ColdStartWorkflow.ts:184`、`StrictColdStartOrchestrator.ts:517`。仅在有真实 owner signal 的调用处透传，不为了本片重写整个 daemon job registry。

检查发现：Main capture input 目前没有 signal；`DaemonJobWorkflowTypes.ts:12-22` 的 job options 也没有 signal，`DaemonJobRunner.ts:352-365` 只在已关联 bootstrapSessionId 时取消 GenerateTaskManager。Plan 前置 capture 不能假定 AI task session 已存在。该缺口属于后续 Main job 生命周期工作，本片不扩大成 job controller 重构。

### Plugin：capture、live Graph、Plan 取消链与停机

| 文件/位置 | 具体接线 |
| --- | --- |
| `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:96` | 用 Core wrapper 替换普通批次 session，将 dataRoot/signal 交给 Core；原 createPluginFoundationPorts 和 dependency evidence 转译保留。 |
| 同文件 `:106` / `:383` | inventory policy 在枚举前排除固定 runtimeRoot；合并已有 nested roots 和内嵌 dataRoot 排除。 |
| 同文件 `:157` | parserHash 取实际 runtime.engineHash；TS/JS symbols 与 AST 补充的组合策略由这个身份表达。 |
| `lib/service/project-knowledge-context/project/ProjectGraphProvider.ts:99` | execution options 传递可信 dataRoot/预期 engine 身份，不把这些改成 MCP 用户参数。 |
| 同文件 `:327` / `:413` / `:602` | acquire 前调用不启动 worker 的 identity getter，把 engineHash 纳入共享 build scope/key。不同 engine 不复用同一缓存。 |
| 同文件 `:440` / `:785` / `:1974` | 在 buildGraphUncached 的实际 live build 内调用 Core wrapper；所有 collectNarrow/collectGraph 子查询使用该 callback 的 executor。filePath、file-symbols、包含 file symbols 的 module/map/anchor 分支均不能遗留全局 Capabilities 旁路。 |
| `lib/host-runtime/mcp/host/read-only-graph-executor.ts:26-38` | 已解析可信 projectRoot/dataRoot，向 graph execution options 传递 dataRoot/分析工厂所需上下文；继续使用受限只读容器，不启动整套 Bootstrap。 |
| `lib/host-runtime/mcp/handlers/types.ts:47` | 给内部 projectContextExecution 增加所需字段；维持已有 buildSessions/signal，公开 tool schema 不变。 |
| `lib/host-runtime/mcp/handlers/structure.ts:267-324` | 保持 carrier/live-probe 校验及 options 转发；读取旧 carrier 时保留其原 parser 归属，不在投影时重新标为 CodeGraph。 |
| `lib/host-runtime/mcp/host/read-only-recipe-map-executor.ts:20/67`、`handlers/recipe-map.ts:137/590` | Recipe Map 复用同一 Graph region/build manager。若新增 graph execution 字段，应一同透传，保持共享缓存及引用一致；不修改知识检索/coverage 算法。 |
| `lib/host-runtime/mcp/host/embedded-executor.ts:104` | 普通工具 route 向 _executeMcpHandler 传 options.signal，补上 Plan 丢失的取消链。Graph/Recipe Map 的只读分支已有 signal。 |
| `lib/host-runtime/mcp/McpServer.ts:68/299/327/339` | 可选 signal 加到内部 options/runtime/context，并逐级传递。_ctx 是新对象 getter，不需要引入共享 current-request 状态。 |
| `lib/host-runtime/mcp/handlers/types.ts:41`、`lib/recipe-pipeline/plan/plan-tool.ts:41/241` | Plan context 接收 signal，capture 调用显式传入；不只停留在 producer 已声明 signal 的类型上。 |
| `lib/service/project-knowledge-context/session/ProjectContextBuildSessionManager.ts:604` | dispose 先停止接单/abort，再等待所有 in-flight build 及 Core worker 释放，最后清临时文件。当前仅 abort+clear；需要包括已因 invalidation/TTL 从缓存移除但尚未结束的 build。 |
| `lib/host-runtime/mcp/host/embedded-executor.ts:146`、`HostMcpServer.ts:195` | 保留现有 await dispose/shutdown 链；底层 dispose 必须真实等待 worker 退出，而不是只等待发出 abort。 |

仅消费 certified envelopes 的纯投影无需创建 worker。实时读取分支必须真实调用新 backend；旧 artifact 不得改标来源。默认全局 provider 必须继续无项目状态，不能持有最后一次 dataRoot/reader/worker。

## Shared build 的资源与取消约束

`ProjectGraphProvider.ts:331` 和 `:417` 的 build callback 参数来自 manager 自己的 controller。`ProjectContextBuildSessionManager.ts:655-658` 用此 signal 构建并在成功前检查取消；`:768-776` 只有最后一个 consumer 退出时才 abort worker。

正确顺序：

1. 请求获得预期 engine identity，用于 acquire key；此时不启动 worker。
2. 真正获选的 `build(ownerSignal)` 创建一次 CodeGraph session。启动后的 runtime.engineHash 必须等于 key 使用的预期值。
3. build 内部所有 live 子查询共享该 session；请求级 signal 只用于 consumer 的等待/lease。
4. build 正常结束或失败时，由 Core wrapper 排空、close、等待 child 退出并清唯一 scratch 子目录。
5. SDK extractFromSource 是同步调用；仅向 child 发取消消息不能保证打断。Core 的有界 abort/close/强制退出必须让 build promise 在资源释放后 settle，宿主再清 build/page 临时目录。

本片只保证实际 SDK symbols 工作进入 child；保留的旧 AST/flow 补充仍须遵守原有输入预算和取消检查，不能因此宣称全部 ProjectContext 计算都已移出宿主事件循环。

不能在每次 resolve/acquire 外面先创建 session：否则首个 consumer 的结束或取消可能关闭仍被另一 consumer 使用的 worker。

现有 `tool-call-deadline.ts:15-55` 是等待有界清理的 transport deadline，不是 child 已退出的证明；Core worker 必须提供实际释放保障。`mcp-hang-guards.test.ts:27` 当前只用 Promise callback 模拟 worker，需要新增真实 child 验证。

## Engine 身份与输入闭包

- getter 和 runtime 使用同一身份生产逻辑；身份包含本轮已固定的 SDK/平台包版本、Node、worker 代码 hash、WASM/normalizer/路由策略。worker READY 校验实装状态，不能只回显请求标签。
- engineHash 表达本片的混合策略：TS/JS symbols 来自 CodeGraph；非 JS 与 flow 来自旧 AST 补充。不得把一次 SDK 类符号成功概括成全语言/全部 flow 已迁移。
- Main/Plugin 的 parserHash 绑定 runtime.engineHash；宿主运行时/配置绑定仍走现有 certification 字段。原始 host 路径、pid、随机 session 目录和时间不进入 hash。
- 固定 runtimeRoot 位于 sourceRoot 内时，用 `path.relative(sourceRoot, runtimeRoot)` 转为 portable relative exclusion；外部路径不写入该规则。禁止排除 `'.'` 或把绝对路径/随机 UUID 加入 policy hash。
- policy 必须在第一次 inventory 枚举、request matrix 和 capture 前确定，并与后续新鲜度检查使用同一份 artifact policy。SDK config.json 不能混入源码 inventory。
- 现有 input capture / replay / observeInputClosureHash 接线保留；同一 capture 的 record/replay 使用同一个 engine 身份，reader 缓存必须继续隔离。失败不得无诊断切换到旧 AST 再仍宣称原 engine。

## 依赖与可安装运行时

精确 SDK pin 位于 Core；Main/Plugin 通过 Core 获取传递依赖，不添加重复 SDK 直依赖。

仍必须核查 Plugin 的独立发布面：`packages/alembic-runtime/package.json:43`，以及 `scripts/prepare-codex-runtime-package.mjs:15/91/145`。该脚本使用独立 manifest，把 Core 的 npm pack 形态放入 bundledDependencies，不能把根 workspace node_modules 中可解析 SDK 当作安装成功证明。

本片验证目标是临时安装后的 Core child 入口、SDK shim、平台包及 grammar/WASM 都能解析并实际提取。现有 `verify-codex-runtime-package-boundary.mjs:157` 只 import HostMcpServer 的 smoke 应补真实 worker 路径。它在网络失败时会退回 workspace-dependency 装载（`:135-141`），此模式不能单独证明 SDK 传递依赖发布完整。

## 必需验证入口（本轮只列计划，未运行）

Core 先提交并完成唯一 owner 的 build 后，外层再接包入口；不并发重建共享 dist。

| 入口 | 必须观察的行为 |
| --- | --- |
| Main `test/unit/ProjectContextCertifiedAdapters.test.ts` | 真实 capture 的 TS/JS symbols 来自 SDK，parserHash 等于 runtime.engineHash；record/replay 一致；同输入重复捕获不因 scratch UUID 改变身份；runtimeRoot 内 config.json 被排除；可选 signal 能中止并清 worker。 |
| Plugin `test/unit/PluginCertifiedEmptyStartLoadedEntrypoint.test.ts` | 真实 Plan draft→capture→persist→reopen→Graph；不是只调用 producer 私有 helper。检查 engineHash、inputClosure、新鲜度及 runtime 排除。 |
| Plugin `test/unit/ProjectGraphTool.test.ts` | 显式 filePath 的 file-symbols 实际走 SDK；module/map/anchor 内嵌 symbols 不退回全局 AST；旧非 JS/flow 补充仍保留行为。 |
| Plugin `test/unit/ProjectContextBuildSession.test.ts` | 同 source+engine 两个 consumer 仅一个 worker；取消其中一个不能停 shared build；最后一个取消、TTL/invalidation、dispose 都等待 child 退出；engineHash 改变不能命中旧 build。 |
| Plugin `test/unit/mcp-hang-guards.test.ts` | 从 Host deadline 到 Plan capture 的真实 signal 到达 child；同步 SDK 挂起能由 Core 有界退出；不能只断言回调收到 abort。 |
| Plugin runtime 安装 smoke | npm pack/install 后在无 workspace Node resolution 帮助时运行真实 Core worker，验证 package/平台依赖、worker JS、WASM 路径及 stdio 正常。 |

定向命令示例（由实施 owner 在相应仓运行，Node 22）：

```sh
# Main
node node_modules/vitest/vitest.mjs run test/unit/ProjectContextCertifiedAdapters.test.ts
# Plugin
node node_modules/vitest/vitest.mjs run test/unit/PluginCertifiedEmptyStartLoadedEntrypoint.test.ts test/unit/ProjectGraphTool.test.ts test/unit/ProjectContextBuildSession.test.ts test/unit/mcp-hang-guards.test.ts
# 完成发布 staging/构建后再验证安装形态
npm run verify:codex-runtime-package
```

## 后续阶段记录，不作为本片必须修改

- Main 唯一已定位的 SourceGraph 生产构建在 `AiDimensionPreparation.ts:173-179`；它无 backend/signal，失败降级 null。Plugin 当前未发现 SourceGraphService/Indexer 初始化，主要是 ProjectContext 图。不能把这两条链混称同一个 SDK 接入。
- Core SourceGraph `extractionVersion` 已有可存身份的字段，但 `SourceGraphFreshnessService:393-397` 只看文件变化，Lifecycle `:59` 可以 fresh-noop，incremental `:213-234` 保留旧 symbols/edges。未来换 extractor/normalizer 时需全量重建策略，不能仅换字符串标签。
- Main `ProjectContextWorkflowFacts.ts:884`、`ProjectContextConsumerFacts.ts:296` 的 legacy live 路径仍是原 ProjectContext；本片的 Main capture 接入不能宣传为 Main 所有查询都完成迁移。
- Main `ToolContextFactory.ts:149` 仍是 projectGraph:null。Agent graph 工具的独立装配不在本片修改，不触碰 Agent 并行 work。

本计划不新增新的实现承诺：只落实主线程已确认的首片；未实现内容与已读代码事实均明确区分。无提交理由：本分工为只读研究和外层计划，产品实现与提交由主线程安排。

验证记录：已运行 Core `git diff --check`，通过。只编写 ledger 计划，无产品构建必要，也没有把历史测试结果冒充本轮执行结果。
