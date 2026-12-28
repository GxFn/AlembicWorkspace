# 冻结输入到真实 SDK 跨文件能力：现有边界与最小接点

基线 Core `main@4cf801f`。本轮只读，未改产品/测试、未执行测试或 probe、未 build/commit。下列能力结论来自实际源码和既有测试阅读；新增部分明确列为建议，不能当作已实现 API。

## 核心结论

已有底座能保存并离线重放**已经观察到**的文件、目录、stat、realpath、配置与明确的 negative IO，Foundation 也已经取得完整 eligible 源码字节及其权威 inventory。但二者不能互相替代：

- snapshot 的 file observations 是读集，不是 authoritative source inventory。
- FileAnalysisSession 缓存只包含本会话消费过的文件，不是全仓清单。
- 当前 Foundation 是 Recording 执行→snapshot→Replay 重算→比较→verify 的认证循环；尚不能凭此证明一个未来第三方 SDK 的隐式 FS 查询都已冻结。
- SDK 目前只收到单文件 text/filePath/language/lineCount，窄 controls 只含 signal。全项目权威范围、多仓身份和支持输入包尚未传到 SDK owner。

最小接法是复用现有 capture/reader/session，在 **capture-owned 准备层** 组织内部冻结输入，在 **原生 session/SDK factory** 明确绑定；不再创建公共 facade，也不把 reader/analysis 塞回 controls。

## 实有接口

| 实现 | 现在确实提供什么 | 不提供什么 |
| --- | --- | --- |
| `types/projectSourceReader.ts:29` ProjectSourceReader | mode；readFile/readDirectory/stat/realpath/readConfiguration；assertComplete/invalidate。 | 没有 listAllFiles、authority/inventory getter，也没有 snapshot/seal 方法。 |
| `infrastructure/io/ProjectInputSnapshot.ts:81` RecordingProjectSourceReader | 每个 operation+绝对路径第一次读取并缓存；字节 SHA-256；目录条目/kind；负读取；seedFile/snapshot/verify。 | 不自动递归全仓、不施加 eligible policy、不自动捕获 SDK 绕过 reader 的 I/O。snapshot() 也不是封闭/禁止新增读取的 seal。 |
| 同文件 `:353` ReplayProjectSourceReader | 验证 snapshot/hash/blob/roots 后只读记录；重映射 roots；完全无 live fallback。 | 不把未记录路径猜成不存在，不从目录列表合成任意 readFile/stat 结果。 |
| `foundation/contracts.ts:439` InputCapture | reader、snapshot()、verify()、createReplay(snapshot)。 | 没有附带 inventory authority；单独调用 createInputCapture(files=[一部分]) 不会使这部分变成完整项目。 |
| `foundation/nodePorts.ts:342` enumerateEligibleFiles | 按明确 includeExtensions/excludeDirectories/excludeRelativePaths 枚举真实文件，排序，跳过 symlink/非普通文件，提供 mode/language/owner 信息。 | 这是 eligible 集合；不包含被 policy 排除的所有文件、目录、支持配置。枚举本身走 Node fs，早于 Recording 的创建。 |
| `sourceSlice/contracts.ts:27` SourceSliceFileFacts | projectRoot/absolutePath/repoId/filePath/sourceFolder、完整原字节 blobSha256、兼容短 hash、text/lines/lineCount。 | 不是该仓所有源文件或配置集合。 |
| `analysis/FileAnalysisSession.ts:56` readSourceFile | 同时知道实际 reader 和完整文件身份，按 reader identity+root/absolutePath/repoId 缓存。 | 没有公开枚举缓存，更没有完整性证明；成功读到几个文件不能推断其它文件不存在。 |

### Negative IO 与支持输入的准确语义

- Recording `:266` 将 `{ok:false,code:'ENOENT'|'ENOTDIR'}` 保留为普通输入事实；其它 I/O 错误锁存为 failure，AbortError 不固化为负事实。
- Replay `:437` 对没有该 operation/path 记录的读取抛 `PROJECT_SOURCE_INPUT_UNCAPTURED` 并锁存。业务层 catch 不能通过 service/session 出口 assertComplete 把它伪装为成功。
- 一个已记录的 `stat(missing)` 只证明该 stat 的 negative；不等于有 `readFile(missing)`、`realpath(missing)` 记录。不能把过滤后的 inventory 缺项当成任何一种 negative。
- `readDirectory` 不按源码排除策略筛选，保存完整已返回条目和 kind；空目录 `[]` 与 ENOENT 分开。目录条目不自动提供子文件内容，也不自动递归。
- `stat` 记录 kind/mode/size，刻意不把 mtime 纳入语义身份；mtime 为展示字段，可移植 replay 可缺省。
- `readConfiguration` 只有 scope-for-folder、scope-for-control-root、discoverer-preference 三种实有 kind。`shared/sourceConfiguration.ts` 把真实 scope loader 的结果记录，DiscovererPreferenceStore 同样通过 reader 记录 preference。Replay 不调用 loader。
- 这三类配置是已接受环境输入的**语义结果**，不是任意 SDK 配置文件读取的全集。tsconfig/package/extends 等文件仍须真实经 readFile/readDirectory/stat 进入读集。
- snapshot 支持位于 source root 外的只读支持路径，以 rootId+relativePath（可能有 `..`）表示；这不赋予它 source 所有权或写权限。不能直接按所有 observation 路径向临时工程写文件。

## Foundation 已经怎样绑定源码

1. `capture.ts:129` 调 captureRepositories；`:794` 调真实 enumerateEligibleFiles(policy)，`:806` 逐项读内容，`:817` 保存独立字节，`:825` 保存完整 blobSha256。
2. pre/post revision 与 verifySnapshot/终态内容 fence 绑定候选；inventory 是这个 policy 与 accepted scope 下的权威集合，不是 detail preview 的采样集合。
3. `capture.ts:142` 把 **repositories.contents 全量** 交给 createInputCapture，不受 detail selectedFiles/maxPreviewBytes 限制。
4. `nodePorts.ts:178` 只对具有原生 source-reader capability 的 ProjectContext 创建 capture；旧自定义 executor 返回 undefined，保留 legacy 边界，不冒称闭包支持。
5. `nodePorts.ts:188` 统一构造 repo/controlRoot 绑定；`:196` seedFile 使用已捕获字节，后续分析不能在 manifest ABA 时读到临时 live 版本。seed 还记录 stat/realpath。
6. `capture.ts:154` 以 Recording reader 执行实际请求。`:164` 取 snapshot，创建**新的 reader 身份**重放同一 request matrix，输出 hash 必须相同。
7. `:182` verify 重读支持输入；`:213` 再做源状态终态检查；closure/chunks 与 sourceRevisionVector 的 inputClosureHash 相连。

重要限定：createInputCapture 自己没有 policy 参数，无法证明调用方传入 files 是否齐全。完整性来自上述 Foundation 调用链。普通 caller 只 seed 一个文件仍是合法局部 capture，不能用该调用成功当作 SDK 整仓授权。

严格 V2 的 `buildDetailPlane`（`capture.ts:1148`）另为**所有 eligible 文件**产生 frozenFiles/full blob 引用，不因 preview cap 丢整文件。完整 source 字节可以复用已有 chunk 池；inputClosure 也只引用 blob，freeze/hydrate 复用 Replay 校验，不应再往第二份 facts 内复制全仓源码。

## 真实 file-flow 当前能够读到多少

`fileFlow/fileFlow.ts` 经 loadSourceSliceFile 获取当前文件，再调 session symbols/flow，并用 normalize 中的 reader 解析 import/export-from 目标。

- `sourceSlice/fileAccess.ts:115` 从 reader 读原字节，`:120` 算完整 blobSha256；AST/SDK 接到的是这些字节解码后的 text。
- `:47` 即使源码缓存命中仍通知 onSourceFileVersion，防止旧 session 的内容冒充下一次 capture 的新 inventory。
- import/export-from 路径解析主要读取候选 stat；**发现目标存在不代表已经读了目标源码**。
- 明确实例：现有 EndToEnd `:298` 的 offline re-export 用例只 seed model.ts，target.mts 由目标 stat 观察支持；删除树后仍可恢复目标 file ref，但 snapshot 没有自动包含 target 的源码。
- repo/discovery 请求可以继续补 manifest、目录、node_modules/.dart_tool 存在性、scope/preference 等观察，但“九种请求可重放”只证明该矩阵实际消费的输入；不是任意 SDK 查询的通用 FS 镜像。

## Session 与 SDK 的现有接线限制

- `ProjectContextService.ts:66` 选择 context.sourceReader/default reader，`:67` 登记 reader，再把 reader+analysis 传给内置 handlers；这是实际 runtime 输入接点。
- `withProjectContextSession`（`:86`）已支持 options.sourceReader/symbolExtractor/signal，保留原生 WeakSet 能力；请求串行，owner/request signal 合并，退出排空 tail、assertComplete、dispose。
- FileAnalysisSession 用 reader identity 隔离 record/replay；新 Replay 不能命中录制阶段的 AST/result 缓存。binding facade 的 signal 不改变 reader origin。
- `createExtraction`（FileAnalysisSession `:170`）只给 backend `{text,filePath,language,lineCount}`，controls 明确投影 `{signal}`。完整 source identity/blobSha256/reader 没有传给它。
- `withCodeGraphProjectContextSession` 目前先打开 withCodeGraphAnalysis，再创建原生 session；其 options 仍是 CodeGraphProcessOptions（dataRoot/signal/timeout）。没有现成的 authoritative files/frozen input 注入槽。

因此，不能直接把当前共享 SDK worker 改成持久跨文件图，然后用相对 filePath 充当唯一全项目身份。两个 repo 同为 `src/index.ts` 在 Core facts/cache 中能分开，但当前 backend input 不能分开。今日 extractFromSource 不持久跨文件状态时尚不是这一类现存错误；真实跨文件接入必须补上身份绑定。

## 建议的最小内部接点

### 1. 从现有捕获准备阶段取得权威资料

优先接在 `captureCertifiedProjectFactsInternal` 已取得 repositories/inventory/contents，且调用 createInputCapture 前后的位置。组合已有数据形成 **内部、runtime-only 的冻结分析输入**：

- accepted scope/repositories/root bindings；
- inventory 及 include/exclude policy 身份；
- source 文件的 repoId+relativePath+完整 blob 引用；
- 完整支持输入 snapshot 及 Replay reader；
- 供 SDK cache/producer identity 使用的输入 hash。

这是**建议新增的内部聚合/接线，不是已有 public API**。不需要另建公共 facade 或重复字节仓库；资料本来已经由真实 producer 产生。旧自定义 HostPorts 没有 capture hook 时继续明确 legacy/unavailable，不能自动冒称可冻结。

对目前仅有单个 file-flow request 的 live 路径，必须明确 source universe/policy（包含 includeVendor/includeGenerated 等已有范围选择的含义）并先完成相同的准备。不能从 session 已读缓存或几个 target stat 反推整个项目。

### 2. 在 SDK 启用前封闭支持输入

- Recording 可以收集 Core discovery/模块目标解析与实际 SDK 所需配置的读集，但 snapshot() 不会阻止后续新 live 读取，也不会自行 assertComplete。
- 在受控准备工作全部完成后 assertComplete→snapshot/verify，转用新的 Replay reader；真正 SDK 分析只消费这些冻结输入。
- SDK 自己的 tsconfig extends/package exports/imports/目录探测是否支持注入已捕获事实，须以真实 SDK 能力核对。若它仍绕过 reader 扫 live fs，现有品牌/closure 不能证明其输入完整。
- 仅把 eligible source 文件拷入空目录，让 SDK 的其它访问自动得到 ENOENT，会把“未捕获”伪装为“不存在”，不等价于 Replay。
- 如需物化 SDK 私有工程，只能依据明确目录/文件/negative 模型及安全映射，不能直接写 snapshot 中的外部 `..` 支持路径；不创建未声明的源文件/manifest 来凑启动成功。

### 3. 接入原生 session 和现有 SDK owner

`ProjectContextService.execute` / `FileAnalysisSession.readSourceFile` 已同时掌握 reader 与完整 scope/file identity，是把**已准备输入**对应到当前分析的最小原生接点。SDK 资源仍由现有 withCodeGraphAnalysis 拥有，冻结输入应在该 scope 的内部 factory/配置绑定，或经明确的内部 input-binding 传递；该连接今日不存在，属于本轮必要新增工作。

保持原来的 `extractSymbols/analyzeFile(..., {signal})` 外部窄 controls；不要偷偷塞 reader、analysis、目录全表或完整 runtime context。已有自定义 symbol-only provider 继续走原兼容路径。不要用一个转发 execute 的新 wrapper 丢掉 sourceReaderAware WeakSet 品牌。

一份 SDK 跨文件状态须对应明确的 scope/repo 集合及冻结输入身份；Core ref 继续使用原逻辑 repo/file/range，SDK 私有路径/ID 只用于内部映射，不直接替换公共 ref。

## 多仓与审计是实际约束，不是命名问题

- Foundation 已有 `{scopeId,repoId,relativeRoot,sourceRoot}` 与全量 `inventory.files(repoId,relativePath,blobSha256)`，可以提供真实 namespace。
- 但 NodePorts 的 sourceFileReads 目前只有 relativePath/hash，并按**当前 plan.repository.sourceRoot**相对化（`:605`）；capture 的校验也只查 `sourceHashes.get(plan.repoId)`（`:1300`）。
- 若 SDK 新路径只在单 repo 内分析，按 repo 绑定独立输入 scope 即可保留当前审计。
- 若本轮真的跨 accepted repos 读取/引用目标，需要显式传递/校验目标 repo 身份并接入现有 ownership/source audit；不能把多仓 blob 合并成一张相对路径表，或把目标库路径伪装成当前库的 `../` source read。

## 缓存与新鲜度

- 可复用现有库存 hash、includeExcludePolicyHash、inputClosureHash、accepted scope 与 backend engine/config identity，不需要另加一个能跳过校验的“可信票据”。
- 必须保留 reader/capture 生命周期隔离。认证 replay 应重新执行实际分析；新 SDK 整图 cache 不能仅因同 hash 就返回 record 阶段结果，使 Replay 没机会发现遗漏读取。
- `observeInputClosureHash`（nodePorts `:210`）只是 fresh Recording 重观测**旧认证读集**并重算 hash；它不会枚举新 SDK 需要的未知输入，也不会重新认证输出。不能拿它代替首次完整准备。

## 现有证据与新增验收

本轮只读了测试，未执行：

- `ProjectInputSnapshot.test.ts:30`：移动源树后的 bytes/empty directories/negative IO/config/realpath；`:116` 多根同路径隔离；复制/取消/缺记录锁存另有同文件测试。
- Foundation `:631` 新 capture fresh reader；`:646` seeded manifest ABA；`:669` 支持 manifest 改 source vector 但不扩 inventory；`:697` 序列化后删除源树重放 request matrix、缺 directory 不能被 catch 吞掉；`:755` support drift；`:789` freshness-only reobserve。
- EndToEnd `:298` sourceReader-aware 的 symbols/re-export replay，会重新调用 producer。

本轮新增能力的必要真实验收：

1. 两个同 relativePath 的 repo 源码不同，SDK 状态及返回 ref 不互相覆盖。
2. 支持 manifest/tsconfig 引用/negative candidate/空目录改变会影响输入身份或显式失效；不把 excluded source 当不存在。
3. 准备结束后移走 live 源树，真实 SDK 仍完成跨文件操作且不偷偷查 live；漏一项实际所需读应失败 closed，而非成功空图。
4. record→replay 真正重新运行 SDK，不靠旧结果缓存；source/body blob、目标引用和输出 hash 同源。
5. owner/request 取消、准备错误、SDK 初始化失败在原生命周期下清理，不发布半成品；旧 narrow controls 自定义 provider 用例继续通过。

这些是新增接入需求，不是指责现有单文件提取已承诺全仓冻结。现有 reader/认证/源文件能力应复用保留，不裁成接口占位或静态 mock。
