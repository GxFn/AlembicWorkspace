# 冻结输入下的 CodeGraph：宿主接线与消费设计复核

日期：2026-09-26。只读基线：Core `4cf801f`、Main `fa95c26`、Plugin `ebbc817`。读取了目标仓库规则及以下实际调用链；大文件按有关函数定向阅读，不宣称全文审查。没有修改产品、测试或配置，没有运行 SDK、测试、构建或提交，也没有操作 Agent 的并行工作。仅新增本报告。路径均相对 workspace。

## 结论

**完整 capture 已有真实冻结输入接点，单文件 live Graph 尚没有同等全仓清单。** 两宿主都把 `withCodeGraphProjectContextSession` 的原生 executor 交给 `NodeProjectContextFoundationHostPorts`。Core Foundation 捕获全部 eligible 文件字节后，再建立 recording reader；请求和 replay 都用同一个原生 executor、不同 reader 身份。因此完整项目解析最小的共用接点在 Core 的 capture/reader/analysis 内部，而非两个宿主各建一套 SDK index。

Plugin 单文件 Graph 是另一种成本与范围：显式 file-flow 仅发一次目标文件请求，没有先创建全仓 certified inventory。SDK 项目解析不能因为公开名字仍叫 file-flow，就隐式把它扩成全 ProjectScope 扫描。应保留既有查询、返回 DTO、预算和可用性语义，区分完整冻结清单与有界查询输入集。

当前 `withCodeGraphProjectContextSession` 只装配 worker 与单文件 extractor；当前 backend 收到的是 `text/filePath/language/lineCount` 和 signal。**只有新增冻结数据流，才有项目绑定的输入依据；外层继续调用同一函数本身不足以完成接入。**

## 1. Main：真实 capture 与结果读取

### 生产链

```text
PlanSelectionGate / ColdStartWorkflow / StrictColdStartOrchestrator
  → captureMainCertifiedProjectFacts
  → 先确认 scope，再 withCodeGraphProjectContextSession
  → NodeProjectContextFoundationHostPorts(原生 projectContext, portableRoots)
  → inventory + request matrix + captureCertifiedProjectFactsV2
  → artifact store / verified reopen
  → plan、recipe-generation、dependency-graph、module-coverage 的既有投影
```

- `Alembic/lib/project-facts/CertifiedProjectFactsRuntime.ts:227–255`：scope 先于 SDK 私有目录创建；会话得到的 `projectContext` 直接注入 Node ports；portableRoots 逐项保留 repoId/sourceRoot。
- `:257–281`：先 enumerate 各 repository，建立计划、矩阵与全部 selectedFiles。`:282–314`：传 `parserHash: runtime.engineHash`、canonicalScopeHash、全部 repositories、requestPlans 和 signal 给 Core capture。detail 使用 4 MiB chunk、4 KiB preview，`maxSelectedFiles` 按实际 inventory 数设定；这些是落盘/展示参数，不是 SDK 全项目分析预算。
- `:316–340`：写 artifact 并重复真实 readback 后构造轻量 carrier。新的项目绑定应成为这里捕获的事实，不能在后续 consumer reopen 时又读取 live 源码补边。
- `:843–887`：现有 consumer 从 artifact frozen file chunks 读取 bytes，从 completed request outcomes 读取 ProjectContext envelopes；不用增加另一个查询 API。`:899–923` 的 dependency graph 只消费 completed map authority，不会自动从任意 SDK call 结果生成新依赖图。

### scope 与目录

- `Alembic/lib/project-scope/ProjectScopeAnalysis.ts:103–119` 解析实际 WorkspaceResolver 的 projectScope、controlRoot、dataRoot、current folder。
- `CertifiedProjectFactsRuntime.ts:790–822`：有声明 folders 时逐一形成 repoId、relativeRoot、sourceRoot；否则保留单仓模式。`:1276–1283` 拒绝跨 controlRoot 的相对根，不能在新 SDK 接入中静默换成更宽的父目录。
- `:1237–1264`：排除已声明的嵌套 root 和固定 CodeGraph runtime 父目录；`:87–99` 的策略排除 node_modules/vendor/dist 等。随机会话子目录不是源码输入，也不进入稳定 policy hash。
- 同一 session 可以遍历多个 repository，每个 repository 都可能有 `src/index.ts`。SDK 项目内的文件 key 必须能回到 repoId + relativePath；只用短 filePath 会把不同仓库合并。

### 现有边界

Main 三处实际 capture 调用在 `PlanSelectionGate.ts:62–67`、`ColdStartWorkflow.ts:184–189`、`StrictColdStartOrchestrator.ts:517–522`，目前均未传 optional signal。producer API 和 CodeGraph session 支持取消，不代表既有 daemon pre-plan 已有完整取消接线。本轮不扩展 job registry。

`ProjectContextWorkflowFacts.ts:244–251,347–385,868–884` 仍有兼容 collector：默认最多 8 个 detail files、3 个 module details，调用 global ProjectContextCapabilities，未处于上述 SDK session。不要把这条兼容入口算作完整 frozen capture，也不要通过改成新全仓扫描来扩大它的既有预算。

## 2. Plugin：完整 Plan capture 和 live Graph 分开

### 完整 capture

`AlembicPlugin/lib/recipe-pipeline/plan/plan-tool.ts:245–249` 把 request signal 交给 `capturePluginCertifiedProjectFacts`。producer 路线为：

- `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:91–120`：先验证原生 scope，再创建 CodeGraph session；同样直接注入原生 executor 与 portableRoots。
- `:122–172`：枚举全部 eligible files，建立 plans/matrix，全部 files 进入 detail selection；parserHash 用实际 engineHash。
- `:195–240`：capture 完成且 strict readiness 通过才写 artifact/preparation/carrier；不可在失败时把 SDK 缺失伪装成空成功。
- `:244–258`：Plugin 的 HostPorts wrapper 已转发 `createInputCapture`，executeRequest 也把原 input 整体传给 Node ports；新增 Core 内部冻结输入接点不会被这层丢掉。其 `conserveDependencyEvidence` 只做现有结果归整，不应该承担 SDK 输入发现或文件索引。
- `:344–389`：从原生 ProjectScope registry 得到 accepted folders，要求 repositoryId、realpath、位于 controlRoot 内且非空；不是从当前工作目录猜出整个 workspace。
- `:392–431`：排除嵌套 member、dataRoot 和固定 runtimeRoot；dataRoot 等于 sourceRoot 时不能排除整个源码根。

这些现有入口足以消费 Core 内部增强后仍保持原 envelope 的 file-flow/map/module 事实，不需要新增 MCP 或直接 SDK 依赖。

### live Graph 与纯认证投影

`lib/host-runtime/mcp/handlers/structure.ts:267–325` 读取已有 carrier，reopen artifact 并校验 live probe；返回 certified envelopes/outcomes 和 probe 身份。没有 carrier 时返回普通 live options。这个 options 对象目前没有 frozen file bytes 或 replay reader，不能把“有 certifiedProbe hash”当成 SDK 已经收到冻结输入。

`lib/service/project-knowledge-context/project/ProjectGraphProvider.ts`：

- `:395–419,424–481`：获胜 build 在 owner signal 下创建 CodeGraph session；启动身份必须匹配 acquire 前读到的 engineHash；共享 waiter 只持有 lease。新 project graph 的 index/resolve/close 应继续属于该 owner。
- `:606–618`：非显式文件查询且有 certified envelopes/probe 时，不启动 SDK；它投影历史认证事实，不能偷偷用新解析器重新标记该事实。
- `:847–861,1071–1111`：显式 filePath 优先走 live 分支。file-flow 仅查询锚点文件；impact/neighborhood 先补 containing repo，再查询锚点 flow，仍不是完整 callers 扫描。
- `:1173–1206`：containing-repo 是现有有界辅助观察，以首段 manifest 判断 sourceFolder。它不等价于 certified producer 的 accepted folder/owner 清单，不能用作扩大 SDK 项目输入的授权。
- `:1886–1911`：宽查询按排名选 file-flow targets；`:2049–2070` 的统一 executor 给 scope/project/payload 和 signal，**没有传 recording/replay reader**。

### 不能漏掉的嵌套入口

仅在 `collectNarrowGraphFileContexts` 或顶层 `'file-flow'` 分支接入会漏掉实际模块调用：

- `ProjectGraphProvider.ts:1634–1667` 发 map，当前每组最多 4 个 module seeds。
- `:1672–1733` 发 module，再对选中 scope 发 module-layers；两者都会由 Core 内部继续访问 owned files / file-flow。
- `AlembicCore/src/service/project-context/moduleLayers/moduleLayers.ts:62–84` 对每个 owned file 调 fileFlow handler。
- `AlembicCore/src/service/project-context/shared/moduleLayers-module/contracts.ts:79–96,116–146` 从显式 ownedFiles 或 modulePath 获得文件，再沿同一执行 context 读取。

所以 SDK frozen batch 应挂在共享 analysis/read view 内，让直接 file-flow 和 module/map 内嵌 flow 复用同一批输入，而不是在 Plugin handler 再包一层局部工具。

## 3. Core 中已经存在的冻结数据流

| 阶段 | 实际代码与数据 | 接入约束 |
| --- | --- | --- |
| 接受 inventory | `AlembicCore/src/service/project-context/foundation/capture.ts:783–839`：再次枚举、逐文件 read、复制 Uint8Array、记录 repoId/path/size/blobSha256/owner | 宿主预枚举用于生成计划；这里的已校验 bytes 才是本次捕获版本。不能另外读 live root 建 SDK 索引 |
| 建立 reader | `capture.ts:142–159` → `foundation/nodePorts.ts:178–205`：全 contents seed 到 RecordingProjectSourceReader | 最小共用准备点已经同时拥有 roots、所有源文件、reader 身份和 signal |
| 跑请求 | `capture.ts:1290–1296` → `nodePorts.ts:594–640`：把 sourceReader 注入原生 context.execute；保留 source version 回调 | 顶层和内嵌查询均应复用这个 read view；不得另建失去 capability brand 的 executor |
| replay | `capture.ts:163–179`：取 snapshot、新 Replay reader、重新执行、比较完整 requestOutcomes hash | 重放不能命中 recording 阶段已解析的 SDK 项目结果缓存，否则验证不再独立 |
| 收尾 | `capture.ts:181–205,213–219`：输入 verify、closure 冻结、最终源状态稳定性检查 | SDK 绑定使用的配置、负向查找、目录和源字节都必须进入相同闭包；不能只绑定调用文件正文 hash |

`foundation/requestV2.ts:62–135` **按 language + parserFamily + ownerSurface 选择代表文件**生成显式 file-flow/file-symbols 等计划。全 inventory capture 不等于“每文件都发了 file-flow”。如果 SDK 项目输入来自已执行请求缓存，会漏掉没有成为代表的被调用文件；这是最需要避免的接线方式。

`analysis/FileAnalysisSession.ts:61–68` 已按 reader identity 隔离文件缓存，`:85–89` 只复用同版本的 sourceFolder 展示别名。`:170–181` 当前只把单文件 text/path/language/lineCount 交给 backend，并刻意把 controls 收窄到 signal；因此 project-scoped frozen catalog 需要一个 **Core 内部实际通路**，不能假设 backend 已看到 sourceReader 或整个 ProjectScope。

`analysis/codeGraphSession.ts:18–27` 继续保留公开 callback 入口；`ProjectContextService.ts:103–123` 已有原生 executor brand、串行执行、owner/caller signal 合并。`service/code-analysis/withCodeGraphAnalysis.ts:24–32,73–115,149–161` 拥有 worker、每次实际 extract 与关闭。冻结 catalog 与 SDK project 状态可以沿这些内部所有权边界衔接，外层无需复制 worker 管理。

## 4. 范围、根路径与预算不能混用

| 场景 | 当前输入/工作范围 | 当前预算事实 | 项目解析接入要求 |
| --- | --- | --- | --- |
| Main/Plugin certified capture | 全部 eligible 文件已经复制并绑定 hash，多个 accepted repos | selectedFiles 为全部 inventory；请求矩阵为代表性计划；不是固定少量 Graph item | 以真实 inventory 建完整输入批次，重用解析结果服务现有请求；没有完整结果时保持 readiness/unavailable，不用代表文件数冒充覆盖 |
| Plugin 显式 file-flow | 1 个锚点文件，无先行全仓 capture | `:1071–1111` 提前 return；输出 item/ref 默认 20，不能拿输出 cap 当全仓扫描限制 | 保持有界输入；若扩充目标依赖上下文，要先形成明确受 scope/预算约束的冻结输入集，不能 SDK 自行扫 workspace |
| Plugin 宽 Graph | scope 内 repo/module/map 与排名后的文件 | repo maxFiles 20,000（`:200–208`）；file targets weighted 默认 12、显式 budget 最大 16，普通宽查询 60（`:3484–3501`）；module/map 另有 seed 限制 | 不把 repo inventory 行数、file target 数或显示 itemLimit 混成一个预算；复用有界 build 的 reader/batch，保留 partial/截断诊断 |
| Plugin 纯认证 Graph | artifact 中已有 envelopes | 不开新 worker，沿认证基准投影与分页 | 直接消费新 capture 产物；旧 artifact 保留旧 parser 身份，不在查询时补算后冒充同一认证结果 |

`NodePorts.createInputCaptureRootBindings:748–761` 除 accepted repositories 外还可能加入 controlRoot，供配置/目录观察。**reader 可访问的 roots 不等于获准当源码分析的 inventory。** 新 SDK 索引不得把这个辅助 controlRoot 作为 `indexAll` 的无条件扫描根。

配置也属于 frozen input：SDK 实际用到的 package/tsconfig/解析条件必须在接受范围内通过 reader 获取并绑定内容身份，不能把源代码复制到 scratch 后再让 SDK 找到宿主 live 配置、node_modules 或未声明兄弟目录。原 runtimeRoot/dataRoot 排除策略应继续生效。

多仓映射需要保留 `repoId + relativePath + relativeRoot`。单仓的 sourceRoot 不能在物化到私有目录后变成 ref/diagnostic 的 projectRoot；SDK 私有 node ID/物化路径不能成为 Alembic 公共引用。相同短路径、同名模块、多 owner 仍保持区分和歧义语义。

`capture.ts:1299–1308` 当前 sourceFileReads 按 **plan.repoId** 检验相对路径与版本。SDK 输入批次若跨 repo，不能把所有 peer 文件读取消费都记为当前 plan 的路径。应由冻结 batch 自身保存可逆归属与全内容证明，保持已有请求源版本记录的意义，而非通过放宽该验证使跨仓读取“通过”。

## 5. 建议的最小闭环及必要接线点

本节为方案建议，不声称已经实现或增加新的产品接口。

1. **优先复用完整 capture 接点。** 在 Core 的已验证 inventory/`createInputCapture` 接点建立不可变分析 catalog，并关联到 reader 身份与 accepted repository/module scope。source bytes 已存在，不需要两个宿主再读文件。现有 Main producer、Plugin producer 与 wrapper 均已把原生 executor、roots、reader 送到共同入口，初始实现可保持这些公共调用不变。
2. **内部 analysis 读取真实 catalog，SDK 仅解析这一批输入。** 由现有 CodeGraph owner 管理 SDK project 状态与解析；把路径、配置、绑定结果映射回原文件身份。区分 recording/replay 的独立计算，不把跨请求缓存升级成跨输入视图缓存。新的代码不能只给旧单文件 `analyzeFile` 多塞一个 sourceRoot 再让 SDK 读 live FS。
3. **结果回到原 file-flow。** 只有具有冻结输入/明确目标证据的 bindings 才完善现有 RelationSummary 的 endpoint/ref；保留调用点、caller、未知目标 reason、排序、预算和常规 ref ID。不把 file-scoped callers 变成全仓 reverse query，不改 Main/Plugin 的输出 schema。
4. **完整 capture 的实际消费者自然获得新事实。** Main `projectMainCertifiedConsumerPayload`、Plugin `PluginCertifiedProjectFactsRuntime`/`structure` 的 artifact reopen 与 Graph 投影沿用现有产物。不要在这些读结果的层新增 SDK query 或第二份 graph truth。
5. **live 单文件入口单独守住 admission。** 必要位置是 Core 原生 `ProjectContextService` / `FileAnalysisSession` 中建立请求 read view，以及 Plugin `ProjectGraphProvider` 已有 build-owned collect；后者负责原 scope/owner/budget，不负责重复实现索引。没有完整 inventory 的请求不得自动获得全项目 complete 标记。若当前阶段只实现完整 capture 的项目解析，应在这一 live 分支继续明确文件观察边界，不写成宿主所有查询均已完成迁移。

如实现确需宿主补接线，最小候选仍是两个 producer 的现有 Node ports 构造/输入处，以及 Plugin `ProjectGraphProvider.ts:432–479,2049–2070` 的内部 build executor 控制；不需要新 MCP、Core 根 facade、Agent 图端口或依赖包。内部 module/map 调用必须一起覆盖，不能只改 structure 顶层 handler。

共享 `withCodeGraphAnalysis` 还有 SourceGraph 消费者（`AlembicCore/src/service/source-graph/SourceGraphIndexer.ts:24,224`）。本轮 file-flow 冻结输入接入不能要求这条既有 symbol-only 路线无条件提供新的项目 catalog，或偷偷把它扩大为新的查询/索引协议；应保留既有调用兼容。

## 6. 可验证入口（本轮只读，未执行）

- Core `test/ProjectContextEndToEnd.test.ts:298–342` 已有源码删除后的 reader offline replay、symbols/re-export 重提取验证；扩展它证明跨文件绑定也只依赖 snapshot，且 recording/replay 真实重算。
- Core `test/ProjectContextFoundation.test.ts`、`test/ProjectInputSnapshot.test.ts`：完整 inventory、配置/负向读、drift/取消、closed reader；应加入未成为代表文件的 callee、两个 repo 相同 `src/index.ts`、module/map 内嵌 flow 控制。
- Core `test/CodeGraphProjectContext.test.ts`：真正 SDK 生产与 frozen inputs 的字节身份，不以内部 stub 的关系数组当成功证据。
- Main `test/unit/ProjectContextCertifiedAdapters.test.ts:203,222,243,271,418,455,631,693`：每个 read view 的提取次数、runtime 排除、invalid scope、unavailable 拒绝、多 root、离线冻结文件与完整 module conservation。
- Plugin `test/unit/PluginCertifiedProjectFactsRuntime.test.ts`、`test/unit/PluginCertifiedEmptyStartLoadedEntrypoint.test.ts`：真实 capture→carrier→reopen，不将 SDK 缺失降为空成功。
- Plugin `test/unit/ProjectGraphTool.test.ts:190,392,413,731,1080`：实际 filePath SDK、单文件不触发无关广域扫描、native ProjectScope、排名后 target cap；`test/unit/ProjectContextBuildSession.test.ts:98,441`：一份共享 worker、owner 取消与关闭。

本轮没有运行故障 probe，因此以上都是源码可核对的设计约束与接线建议，不新增已复现 P1/P2 清单。没有产品 diff，故不运行产品构建；也没有提交，原因是本轮仅授权只读研究与报告。
