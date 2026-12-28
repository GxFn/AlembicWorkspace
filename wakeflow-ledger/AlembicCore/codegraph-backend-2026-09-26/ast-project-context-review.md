# AST / ProjectContext / SourceGraph 接入审查

基线为 Core `f27749a`（前序 `9b9e397` 单次分析会话、`03714b4` SourceGraph 正确性修复）。本轮先只读核对产消，再按主代理确认实现下面的异步符号注入口；SDK 进程、符号映射、公开 wrapper、宿主接线与身份由主代理负责。没有把第一片称为 SourceGraph / Guard 全量迁移。

## 真实产消与应保留的边界

| 文件 / 入口（行号以审查基线为准） | 当前实际职责 | 接入约束 |
| --- | --- | --- |
| `analysis/FileAnalysisSession.ts:44/80/99` | 文件缓存按 reader identity + root / absolutePath / repoId 分隔；提取按读到的 facts 对象缓存；sourceFolder 别名共享原版本；只保留 symbols/flow 紧凑投影。 | 必须缓存进行中的 Promise；reader 重放与录制不能复用结果；失败取消后可重试；返回值和后端返回对象均需隔离。不能改成按短 hash 或仅 filePath 的全局缓存。 |
| `analysis/astFacts.ts:16/29` | 唯一 ProjectContext 旧 AST producer，区分 ready（含合法空符号）、unsupported、runtime-unavailable、empty、failed。 | CodeGraph 不应伪装成含 metrics/patterns 的完整 AstAnalyzer summary；错误与正常空结果必须继续区分。 |
| `fileSymbols/extract.ts:26/62`、`normalize.ts:17/73/105` | 从旧 AST 抽声明，再稳定去重/排序，生成 Alembic symbol/source-slice refs。 | SDK node ID 和 `Class::member` 不直接替换现有 ref / qualifiedName；保留 container、kind、范围、exported、signature 语义。 |
| `fileFlow/extract.ts:85/100/131/755` | 语言和压缩形态门先执行；JS 行级 import/export + AST supplement；非 JS 用 AST imports，调用点来自 AST；按范围和名字去重排序。 | 首片继续用旧 producer 的 imports/exports/calls。SDK 节点缺少 metadata 时不能把这些字段变空成功。保留长行、平均长度、逐行正则防线。 |
| `fileFlow/normalize.ts:40/95/299` | import 路径解析仍通过 reader；caller/callee 是文件局部符号绑定，未解析关系保留 reason。 | 不能让 SDK 内部文件读取绕过 input closure；包/外部未解析不等于 parser failed；也不能把启发式跨文件调用升级为确定关系。 |
| `ProjectContextService.ts:46/61/84` | 默认 execute 独立会话；显式批次串行并排空；WeakSet 仅标记内置 reader-aware 实例。 | 新 wrapper 必须直接把原 withSession context 给宿主，不能包一层 execute 后丢 brand；提供异步 extractor 不意味着宿主取得 scope/FS 权限。 |
| `sourceSlice/fileAccess.ts:20/100/115` | 路径和 realpath 边界先于缓存；raw blobSha256 与文本短 hash 分离；缓存命中也发实际版本消费收据。 | worker 只收已读字符串及逻辑文件名；原 blobSha256 仍由 Core 绑定。UTF-8 替换字符、CRLF 不得重新编码后冒充原始输入哈希。 |
| `foundation/capture.ts:142/164/175/181` | seed 已捕获字节，换新 Replay reader 重跑九类请求，比较输出，再复核支持输入漂移。 | 新 extractor 在 replay 必须实际再次执行；不能因同一文本/engine 的跨 reader 缓存跳过这次验证。 |
| `SourceGraphIndexer.ts:148/161/253/552` | 自行读目录/文件；JS/TS 目前是正则 symbols/imports；非 JS 使用旧 AST symbols，返回零 edges；整代替换、增量保留完整旧边和解析缺口。 | 这条链尚未消费 FileAnalysisSession，也不是 ProjectContext 的复用层；不要用替换其中一个类来宣称两条链都迁完。 |
| `SourceGraphQueryService.ts:267/303/465/1518` | callers/callees 先定位相关边再施加预算；impact/affected-tests 基于图边及已索引 test 分类；源码段有总预算与 contentHash 新鲜度核验。 | SDK 字符串提取本身不等于这些能力已覆盖。现 Indexer 不产 calls / symbol_to_test，不能凭成功索引承诺完整 callers 或测试影响图。保留 unknown 诊断。 |

完整阅读了 FileAnalysisSession、astFacts、fileSymbols/extract、两个 handler、SourceGraphService/Lifecycle；其余按上述关键函数与真实调用方作局部语义追踪。没有运行 SDK、新建图数据库或执行 SourceGraph 实测。本轮 SDK 事实只引用上一轮固定 1.6.0 的隔离记录，不把六个成功样本等同于语言完整覆盖。

## 首片实际 contract 与接入点

按主代理确认，只实现有真实生产方和消费方的窄接口：

```ts
interface ProjectContextSymbolExtractor {
  extractSymbols(
    input: ProjectContextAstInput, // text / filePath / language / lineCount
    legacy: FileSymbolsExtractionResult,
    context?: { signal?: AbortSignal }
  ): Promise<FileSymbolsExtractionResult>;
}
```

生产方是主代理实现的受控 CodeGraph string extractor；消费方是同一次 `FileAnalysisSession`。legacy 是本次旧 AST 的真实符号投影，用于明确的 overload / parameter-property 等补充；同一个旧 AST 继续供 flow 使用。非 JS 仍由旧 producer 提供。SDK worker 只拿字符串，不拿原生 AST 对象、reader、analysis 实例或源码根。

已实现的最小接线：`withProjectContextSession(..., {symbolExtractor})` → 固定于该批的 `new FileAnalysisSession(true, symbolExtractor)` → 两个 handler await；默认未注入时仍走原生产逻辑。原 Service 三参数构造、scope DTO、排序/ref normalizer 与 reader-aware WeakSet 不变。私有类型在 `analysis/SymbolExtractor.ts`；公开类型/wrapper 由主代理统一在 `src/project-context.ts` 接入，不增加大目录 export。

Main 的真实注入点是 `lib/project-facts/CertifiedProjectFactsRuntime.ts:228`；Plugin 是 `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:96`，两处都已通过原 withSession 给 NodeFoundationHostPorts。Plugin live graph 则仍从 `ProjectGraphProvider.ts:1982` 调全局 capabilities；只改 certified 生产器不会自动覆盖 live graph，需主代理显式决定并接到拥有生命周期的 wrapper。

## 身份与错误语义

主代理 wrapper 返回 identity，绑定实际 SDK/package/platform 版本、adapter 版本、grammar/extraction 配置以及明确的旧 AST 补充策略。将它进入实际 producer 的 parserHash / acceptedRuntimeHash / acceptedConfigHash，不能只给代码标签起名 codegraph。SDK 耗时、PID、scratch 绝对路径、updatedAt 不参与语义身份。

同一路径磁盘 A / 捕获文本 B 必须返回 B 的事实；结果中的文件路径、1-based 行范围、kind 与容器经过 Core 投影，不直接采纳 SDK ref。源码无符号是合法成功；引擎未就绪、worker 退出、超时、解析失败或明确 partial 不能被转换成空成功。旧默认路径的 unavailableReason / query-unavailable 文案与排序继续保留；CodeGraph 错误由主代理适配为确定的兼容诊断，不能仅取 nodes 而丢 errors / unresolvedReferences。

现 SourceGraph `parseInventoryFile:558–560` 对 UTF-8 解码后的 text 算无前缀 SHA256；ProjectContext `fileAccess:115–132` 则把原始 blobSha256 与旧文本短 hash 分开。未来共享提取器不能因都叫 content hash 就覆盖旧字段或把重编码后的 text hash 当原始字节身份。

异步不等于可抢占同步 SDK：超时、取消、排空和 close 由真正进程所有者落实；Core 在 await 前后仍检查 signal，防止后端忽略取消后把结果放入缓存。sourceReader 的闭包完整性标记与 symbol extractor 的身份是两条不同约束，不能互相替代。

## SourceGraph 后续切片（本轮不实现）

`SourceGraphFreshnessService.inspect` 的 stale 判定只比较文件变化 (`Indexer.ts:393–414`)，未比较传入 extractorVersion 与旧 snapshot.extractionVersion；`Lifecycle.ts:38–59` 会因此 fresh-noop。静态路径已确认，但本轮未运行该缺陷 probe。接新 backend 前须先落真实 RED：同内容建引擎 A，再以 B/config B 启动 catch-up，不得沿用 A 的 fresh generation；增量也不能将 A 的保留 symbols 标成 B。

实际 Main 入口为 `AiDimensionPreparation.ts:173–179` 的公开 `SourceGraphLifecycleService`。未来以可选构造依赖把同一字符串 extractor 传给 lifecycle → service → indexer，保留现有默认构造。generation 绑定 engine/config 身份；变更强制重解析/重建。Indexer 的预算、inventory module symbol、parseStatus/parseErrors 与事务代际保持。解析结果先映射到现有 Core symbols/edge 形态，不把 SDK IDs 写成长期 ref。

在充分迁移前不要同时启动 CodeGraph 全项目自动索引/watch 和现 SourceGraph 全图：首片 `index:false` 的 scratch SDK 只做字符串提取，SourceGraph 仍是唯一活动图；认证 artifacts 是冻结审计结果，不是另一份活动图。未来要移交 SDK 图存储时，先切换唯一事实所有者与显式 ref 映射，再退休原构图实现，不增加长期双写同步层。

可按替代证据退休的具体块：SourceGraph JS `extractSymbols` / `extractImportEdges`、非 JS `parseAstFile` 中重复的 summary→symbol 投影。不能据此删除 AstAnalyzer、Guard、ASTChunker 或 grammar 资源：它们仍有完整语法树、规则与指标消费者；本片 CodeGraph symbols 不提供这些能力。

## 关键 RED 与保留覆盖

1. 当前已落 EndToEnd 的五个真查询用例：异步符号事实进入 symbols/flow/module；同文件失败、取消后重试；并发共用 Promise 且返回独立；原生 branded session 录制/JSON/删源树/replay 重新提取。父任务负责实际 SDK 生产方而非本测试注入器。
2. 现有 `ProjectContextFileSymbols.test.ts:47/133/156` 保留排序/ref/drill-down/空或不支持错误；`.mts/.cts` 行 16 的公开事实能力不能因首片只写 TS/JS 列表而漏掉。
3. `ProjectContextFileFlow.test.ts:15/33/62/226/262` 保留 comment 不成 export、同名方法按所属 class、真实 import/export/call、动态 import 与不支持错误；`FileFlowGuards` 保留病态内容预算，不复制一套 guard 测试。
4. `Foundation.test.ts:565/631/697/755/875` 保留单次旧 AST 与版本消费、不同捕获视图、九类离线重放、manifest 漂移、raw byte hash。SDK 接入后应断言每个实际 producer 在每个 reader view 各执行一次，而非删掉该覆盖或把 replay 计为 cache hit。
5. SDK 层另需实值样本验证：同路径文本 B；Unicode/CRLF 与范围；overload/parameter property/匿名及嵌套符号；合法空结果；真实 SDK errors；worker 退出/取消/关闭排空；两会话 engine/config 身份不同但 ref 规则一致。
6. SourceGraph 下一片复用其既有 full/incremental/delete/NodeNext/partial/相关边预算/旧源码漂移测试；新增 backend/config 变化重建及未解析调用不伪造 resolved edge。不要用测试手工种 calls 边来声称新 producer 能生成它们。
