# SDK 入口与腾讯实现核对

日期：2026-09-29。本子任务仅为当前 AlembicCore 多轮索引优化提供只读设计证据；没有修改产品、正式测试或 SDK，没有构建、提交或升级依赖。安装版本为 CodeGraph 1.6.0。腾讯本地检出已变为 `5017e2bb927c65bd8302af2d984b04db46303f1b`，读取时工作树干净；不能把上轮 `06414ac` 的检查直接当作当前结论。

**结论：没有找到比当前方案更直接的、由 CodeGraph 公共 facade 提供的 filesystem/provider/index-from-source 入口。** 纯提取入口确实存在，低层入库 building blocks 也公开；组合它们意味着 Alembic 接管一部分 SDK 索引语义，不等于无代价地把 SDK 提取与配置解析拆开。同步按需读桥可以保留现有 `CodeGraph.init → indexFiles → reinitializeResolver → resolveReferences` 链，但它是 Alembic 对固定版本 Node IO 的适配，不是 SDK 的正式 FS 注入能力；性能和故障语义仍须由根任务实现验证。

## 公开入口与安装代码

| 候选 | 已核实事实 | 对本轮的含义 |
| --- | --- | --- |
| `CodeGraph.init(root, options)` / `open(root, options)` | 安装的 `dist/index.d.ts:25–40` 只有 index/progress 与 sync/readOnly；构造器和 orchestrator 私有 | 没有 FS、reader、内容 map、storageDir 或配置 provider 参数 |
| `indexFiles(filePaths)` | facade 只接路径；平台 `lib/dist/index.js:696–708` 委派 orchestrator；根入口不导出 orchestrator | 不能直接把已捕获文本交给 facade 入库；该方法也没有 AbortSignal 参数 |
| `extractFromSource(path, text)` | 公开、同步且不入库，平台 `lib/dist/index.js:1109` 直接调用纯提取函数；不传项目 framework 检测结果 | 适合已有单文件提取；不能单独构成项目 resolver 的图输入 |
| `indexFileWithContent(path, text, stats)` | 只在内部 orchestrator 类型里可见；平台 extraction `:2145–2196` 仍调用路径验证、extension 配置和按需 framework scan | 即便深引用，也未消除支持输入 IO；不是应采用的公共替代 |
| `DatabaseConnection` + `QueryBuilder.storeFileBundle` | 两者从根入口公开；`db/queries.d.ts:86–101` 明确要求调用方预过滤边端点，提供 nodes/edges/refs/FileRecord | 可以人工建设新图，但不是现有索引流程的等价 wrapper；不能宣称不存在低层写入能力，也不能把它当作直接迁移方案 |
| `reinitializeResolver()` 提前运行 | 上轮真实同输入探针已经证明：100 文件仍累计完成 600 次索引，framework/config/alias 分阶段 IO 未消失 | 不再重复这一已被证伪的性能修补 |

本次最小公开 API 探针只在自建临时目录运行，源码字符串 `src/virtual.ts` 不落盘。Node 22.23.2 / SDK 1.6.0 初始化 grammar 后得到 3 nodes、2 edges、3 unresolved references；图的 files/pending refs/该文件 nodes 仍全为 0。根包运行时确实不导出 `ExtractionOrchestrator` 或 `ReferenceResolver`，但导出 `QueryBuilder` / `DatabaseConnection`。结果及复现程序见 [sdk-ingestion-probe.json](sdk-ingestion-probe.json)、[sdk-ingestion-probe.mjs](sdk-ingestion-probe.mjs)。第一次临时命令漏做 grammar 初始化而返回 parser_error，属于探针准备错误；修正后才得到以上观察，没有把首次结果当产品故障。

复现：从 Core 根目录，用 Node 22 执行 `CODEGRAPH_TELEMETRY=0 DO_NOT_TRACK=1 CODEGRAPH_KERNEL=0 CODEGRAPH_PARSE_WORKERS=1 node --liftoff-only ../wakeflow-ledger/AlembicCore/codegraph-bridge-2026-09-29/sdk-ingestion-probe.mjs`。退出码 0；临时图在 finally 中关闭并删除。未在真实项目建立索引。

### 纯提取和配置分开的准确边界

SDK 自身分层里有纯提取与 resolver，但稳定 facade 没有“配置完成后接收 ExtractionResult 并按原规则入库”的操作。低层公共 `storeFileBundle` 可用于自建 ingestion，**本次没有证明其与 `indexFiles` 等价**。当前 SDK 的存储路径还负责 generated 判定、源码 hash、错误/跳过标记、节点与边过滤、ref 的 file/language 补齐、文件记录语义以及已有图的入边恢复；framework 检测也会改变提取。即使本轮永远用新图，可以排除已有图恢复，仍需明确承担其余差异并做全链路差分。Resolver 的配置/negative/realpath/Git 读取也仍然存在。所以它可能是另一个需要单独验证的架构候选，不是本轮更简单的“换个公共方法”。

当前适配只消费一部分跨文件 import 调用，不能反向推导 framework 提取永远无关。若今后选择低层 ingestion，应先证明对实际 Alembic 输出和所有保留边界的等价性；不要先去掉 detection 或用空图/假配置让性能数字变好。

## 联网核对

官方 [v1.6.1 release](https://github.com/colbymchenry/codegraph/releases/tag/v1.6.1) 已于 2026-09-29 发布，tag 指向 `f4ddf50`。本次查看的 [官方 main 入口](https://github.com/colbymchenry/codegraph/blob/e845b1cd1092d04d87386df5e9b91795c64a7465/src/index.ts) 为 `e845b1c`，其 Init/Open/IndexOptions 仍无 FS/provider 注入，indexFiles 仍只收路径，extractFromSource 仍独立。它是联网源码核对，不是已安装或验证该新版本。没有以“升级可能更好”为理由修改锁文件。固定 SHA、源码 SHA256 和读取方式见 [sdk-api-evidence.json](sdk-api-evidence.json)。

## 腾讯当前真实接线

本次读取的是本地 `TencentDB-Agent-Memory/MemoryKnowledge` 的真实调用链，并按当前 commit 固定来源；没有安装腾讯依赖、启动服务或验证其运行时。

1. `store/code-graph-service.ts:269–311` 以资产 id 入队，更新 processing，调用真实 worker，结束前复核删除状态，才写 ready。`store/build-queue.ts:14–27` 使用每资产 `SerialQueue`，限制同一资产的 Git/SQLite 建图互相重叠。
2. [module.ts](https://github.com/TencentCloud/TencentDB-Agent-Memory/blob/5017e2bb927c65bd8302af2d984b04db46303f1b/MemoryKnowledge/src/module.ts) 的 `:93–111` 是按图 id 懒加载实例池；`:117–169` 的真实 worker 对资产私有目录 fetch/sync 后调用 CodeGraph，增量出错时退回重新 clone。这里叫 worker 的变量是本进程 async 函数，不是隔离的 Node child。
3. [git-fetcher.ts](https://github.com/TencentCloud/TencentDB-Agent-Memory/blob/5017e2bb927c65bd8302af2d984b04db46303f1b/MemoryKnowledge/src/source-fetcher/git-fetcher.ts) 的 `:74–97` 把完整浅克隆 checkout 物化到资产目录；sync fetch/reset 后 clean 排除 `.codegraph`，保留持久图。没有文件级 reader、record/replay 或按需同步 IO 桥。
4. [bridge.ts](https://github.com/TencentCloud/TencentDB-Agent-Memory/blob/5017e2bb927c65bd8302af2d984b04db46303f1b/MemoryKnowledge/src/engines/code/bridge.ts) 仍用公共 CodeGraph init/open/indexAll/sync，但 ToolHandler 通过平台包内部 `lib/dist/mcp/tools.js` 路径加载，查询只拿 MCP `content[0].text` / isError。`routes/code-graph.ts:321–354` 查询只在 ready 后取池中实例或懒开，再执行工具。

可借鉴的是**资产身份、目录归属、建图队列和实例释放分别有真实装配**。它的物理 checkout 方案服务于远端仓库资产，并不提供 Alembic 的未提交本地源码、缺失文件记录、支持输入闭包和离线重放语义；不能原样替换。也不能将每资产串行误称为 IO 隔离或取消正在同步执行的 SDK：本地 `CodeGraphBuildContext` 没有 AbortSignal，删除检查主要在 worker 前后。当前依赖仍声明 `^1.2.0`，本次未确定腾讯部署的实际 SDK 安装版本，因此不把类型外层 any 或返回文本当作兼容证明。

## 对同步按需 IO 桥的限定意见

该方向能避免“缺输入先抛错 → SDK 局部缓存错误结果 → 丢图 → 整图重跑”的根因，前提是当前同步读取停在现场，父 reader 返回真实正/负结果后原调用继续。独立 capture 图与 replay 图仍各自重新计算。以下是根任务必须验证的边界，当前报告没有代为验收：

- 子进程阻塞时父进程仍能处理请求；请求与响应属于当前 project request，不串入相邻查询。取消、超时、父退出或断管能够终止等待并清理图，不能依赖被阻塞的 child 事件循环自行处理取消。
- 每次补齐都经同一个 ProjectSourceReader，路径/aliases/roots/Git 白名单与已有 negative 记录语义保持；Replay 缺项要让审计失败，即使 SDK 捕获了异常也不能产出 ready。
- 原有观测上限、byte/catalog 预算和完成审计不能在去掉 rounds 后丢失；真实 ENOENT/ENOTDIR 与未捕获输入必须仍可区分。
- 同样的 fixture 比较 target/ref/order、snapshot 观测和 indexFiles 实际调用次数。按需 IPC 本身有成本，不能仅从“单图”推导必然更快；也不能把未验证的 OS 安全隔离当收益。

既有支持输入控制只约束已接管的固定 SDK IO 通道。新桥延续这一契约，不应声称是通用虚拟文件系统或操作系统 sandbox。此次建议在原用户确认的 SDK 性能/架构范围内；没有提出升级依赖、扩展语言、替换公开 DTO 或取消重放验证的新需求。

文档和探针不改变产品，故无需产品 build。`git diff --check` 为最终只读检查；Core 提交与完整验证由根任务唯一执行。此子任务 no-commit 理由为只读调查、证据仅放 workspace ledger。
