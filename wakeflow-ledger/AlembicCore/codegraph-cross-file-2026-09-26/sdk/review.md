# CodeGraph 1.6.0 跨文件公开 SDK 调查

固定已安装 `@colbymchenry/codegraph@1.6.0`，Core 调查时提交为 `cda3842267d90c1a3fa4a16269f5ed6d4219b012`。本轮只读源码，并在操作系统临时目录运行公开 SDK；没有修改产品、测试、依赖或 `node_modules`，没有 build、commit、真实仓库索引或全局环境修改。精确 npm integrity、平台包与所读源码 SHA-256 见 [source-identity.json](source-identity.json)。结论限定本版本与这些 TS 小工程。

**已验证结论：SDK 有实际跨文件解析能力，但没有把一个调用方提供的文本集合及其版本绑定到整次索引和解析的公开高层入口。** alias、re-export、同名导入可正确解析；resolver 同时依赖图中节点与磁盘源码/配置。单文件 `extractFromSource` 的返回值不自动进入这个解析链。采用本版公开 CodeGraph 实例接口时，Alembic 需要将冻结输入闭包物化到私有目录，并自行绑定输入集合与 engine identity；仅传文件 hash 或索引后读取 `getFile()` 不足以证明跨文件边属于同一版本。

**不能用 `confidence >= 0.9`、`resolvedBy === 'import'` 或 `provenance !== 'heuristic'` 直接认定关系成立。** 已实测无 import 的跨文件裸调用、被参数遮蔽的 import alias、碰撞节点都可能获得 `.9`；本轮普通解析边的 `provenance` 全部实际为 `null`。SDK 结果可作为明确记录策略的解析候选，同文本 lexical 与 identity 校验仍有真实作用。

公开契约与状态变化如下。表中 `S` 指 `AlembicCore/node_modules/@colbymchenry/codegraph`；`R` 指 `AlembicCore/node_modules/@colbymchenry/codegraph-darwin-arm64/lib/dist`。这些路径只用于静态审查，探针从未 deep-import 其中的内部实现。

| 公开入口 | 真实输入、输出与副作用 | 精确证据 |
| --- | --- | --- |
| `extractFromSource(filePath, source)` | 直接文本 → nodes/edges/unresolvedReferences/errors；不入库。15 个工程均先调用它，再调用 resolver，图仍空且 resolution total=0 | `S/dist/index.d.ts:263`；`R/index.js:1109`；`probe-result.json` 各 `emptyResolution` |
| `indexFiles(filePaths)` | 相对路径数组 → `IndexResult`；先 stat/readFile，再提取、写 nodes/refs/file record；不执行 resolution、不写 full-index 版本戳。没有 source map/reader/signal 参数 | `S/dist/index.d.ts:159`；`R/extraction/index.js:2059`、`:2098`、`:2145` |
| `indexAll(options)` | 扫描真实 projectRoot → 提取、持久化、batched resolution 与后续连接；支持 progress/signal。探针返回时 calls 边已存在、pending=0；buildInfo 为 `1.6.0` / `25` | `S/dist/index.d.ts:153`；[官方 index.ts](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/index.ts#L471)；fixture `index-all-public` |
| `sync({paths?})` | 从磁盘增量检查、增删改入库并处理受影响关系。删除目标的小工程清除了其 calls 边，未把仍存在的同名 b.ts 错绑回来；这只证明本例 | `S/dist/index.d.ts:165`；`R/extraction/index.js:2596`；fixture `sync-delete-target` |
| `resolveReferences()` | 读取 DB pending refs；再次读取源码/配置；生成并持久化边，成功 refs 删除，失败 refs 停放为 failed；返回完整 `ResolvedRef[]` / `UnresolvedRef[]` / stats | `S/dist/index.d.ts:273`；`R/index.js:1124`；`R/resolution/index.js:1152` |
| `resolveReferencesBatched()` | 持久化关系、聚合统计，并可运行 synthesis；返回的 resolved/unresolved 数组刻意都是空。实测 stats.resolved=3，DB 中确实有 3 边 | `S/dist/index.d.ts:278`；`R/resolution/index.js:1857`；fixture `batched-resolve-public` |
| `getCallers/getCallees(nodeId, maxDepth=1)` | 返回去重后的节点及一条代表边；遍历 `calls/references/imports/instantiates`，不是完整 callsite 列表。direct-alias 的两次调用在 outgoing edges 中为 2 条，在 getCallees 中为 1 个 target | `S/dist/index.d.ts:529`、`:540`；`R/graph/traversal.js:211`、`:257` |
| `getOutgoingEdges/getIncomingEdges` | 实际持久边列表，保留本例重复调用的 line/column；调用方仍须选择所需 edge kind | `S/dist/index.d.ts:431`；`probe-result.json` 的 `edges` 与 `queries` |
| `getPendingReferenceCount()` | 只计未尝试的 pending，failed 不在其中。unknown receiver 双候选时 unresolved=1，而 pending=0 | `S/dist/index.d.ts:286`；fixture `unknown-receiver` |

运行时和声明均未发现实例方法 `indexFromContent`、`updateFile`、`resolve`，`typeof` 结果均为 `undefined`，见 `requestedMethodTypes`。不能根据相似库或 README 构造这些调用。根包确实公开 `DatabaseConnection`、`QueryBuilder`；后者有 `storeFileBundle({nodes,edges,refs,file})`（`S/dist/db/queries.d.ts:96`）。这是低层持久化接口，要求调用方负责 endpoint 过滤、文件记录与更新协议，且不为 CodeGraph resolver 注入源码 reader。本轮未用它手工建图，也不将它称为已存在的文本集合索引 API。

本轮数据格式也存在几个容易误读的细节：

- `ResolvedRef` 为 `original + targetNodeId + confidence + resolvedBy`。`original` 带 ref name/kind、fromNodeId、line/column、filePath/language 和 DB rowId；不是函数参数或完整 caller 范围。
- 普通持久边为 `source/target/kind/line/column`，`metadata` 实测带 `confidence/resolvedBy/refName`；种类提升时源码还会保存 `refKind`，函数值引用有 `fnRef`。这些不是输入快照 hash 或 SDK/grammar identity。具体声明：`S/dist/resolution/types.d.ts:37`；生产：`R/resolution/index.js:1043`。
- `Edge.provenance` 类型虽是可选枚举，SQLite 读取本轮实际给 `null`，不是可用的 tree-sitter 证明；`R/db/queries.js:104` 原样返回 row.provenance。显式 heuristic synthesis 与普通 matcher 策略不能只靠此字段二分为真假。
- `FileRecord.contentHash` 是提取时 UTF-8 字符串的 SHA-256（`R/extraction/index.js:107`、`:2121`、`:2238`），不是 resolver 本次读集摘要。`indexFiles + resolve` 的 `getIndexBuildInfo()` 仍是 null/null；full index 的版本戳也不是文本集合 digest 或 grammar 文件 hash。

**15 个真实小工程的结果。** 每个工程只有 2–3 个源码文件，配置用例另有 tsconfig 文件；全部独立初始化。所有原文、完整提取 DTO、碰撞列表、入库前后结果、queries、hash 与解析统计均在 [probe-result.json](probe-result.json)。表中 `.9/import` 表示 `confidence=0.9, resolvedBy='import'`，不表示正确概率。

| fixture | 实际观察 | 接入含义 |
| --- | --- | --- |
| direct-alias | `target as alias` 两个调用都到 dep.ts::target，`.9/import`，两个 column | 可复用 alias 解析；callsite 读取不能用节点遍历去重结果 |
| import-alias-parameter-shadow | `caller(alias:()=>void){alias()}` 仍到导入 target，`.9/import` | 即使 import 策略也须尊重真实 lexical shadow 证据 |
| batched-resolve-public | 返回 arrays 均空，stats.resolved=3，持久边 3 条 | 空数组不能归类为空图或无 unresolved |
| re-export-alias | dep → barrel `target as publicTarget` → use alias 正确到 dep::target | 已验证一层命名 re-export，不泛化到所有 barrel/default/cycle |
| same-name-import | a.ts、b.ts 均 export target，import './b' 正确选 b | import 提供有效跨文件消歧 |
| unknown-receiver | `client:unknown`，A.run 与 B.run 两候选，unresolved=1 | 本例安全保留未知，但 pending 仍为 0 |
| unknown-receiver-unique | 相同 caller，仅 A.run，SDK 给 `.7/instance-method` | 单候选不证明 receiver 类型 |
| bare-name-without-import | use.ts 是独立 ES module，未 import target；仍到 dep.ts::target，`.9/exact-match` | 名称匹配不是语言绑定事实 |
| same-line-owner-collision | 同行 A.run/B.run raw ID 相同；DB 只剩 B::run。A.run 中的 ping() 归到 B::run；new A().run() 也指向 B::run，`.9/exact-match` | 入库会丢碰撞区别；受影响 endpoint 必须先识别，不能事后用 hash 名称猜回 |
| config-alias-a | `paths` 指 a.ts，同一源码中的 alias 到 a | config 是解析输入 |
| config-alias-b | `extends` 到 config/base.json，paths 指 b.ts，同一源码到 b | extends 链与相对 baseUrl 必须入闭包 |
| index-then-mutate-source | 提取 import './a' 后改为 './b' 再解析，calls 到 b；DB 的 use.ts contentHash 仍等于 A | **SDK 不验证提取文本与解析文本一致** |
| index-then-remove-source | 提取完成后删 use.ts，alias import/call 两 refs unresolved；图已有符号不能替代 import 原文 | 单纯导入 extraction DTO 不能复现完整 resolver |
| index-all-public | indexAll 已产生 re-export calls；后续 resolveReferences total=0 | 避免再跑一次解析后以空结果覆盖既有图 |
| sync-delete-target | 删除 a.ts 后 sync(paths) 报 filesRemoved=1，原 calls 删除 | 一个增量删除正例；不等于已验证所有修改/重命名/失败恢复 |

碰撞的根因是 `generateNodeId(filePath,kind,name,line)`，不含 qualified name 或 column（`R/extraction/tree-sitter-helpers.js:53`）。本例原始两个 method 均存在，进入按 ID 存储后仅剩后者；每文件 `nodeCount` 仍记录 raw 数量，不能只用该数确认没有丢节点。Alembic 既有稳定 refs 不能简单改成 SDK IDs。来源碰撞有时可由同文本 AST callsite point/owner 纠正；目标碰撞若没有唯一语法证明，则不能把单个持久 ID 解释成某个真实声明。

**输入闭包：已证实的部分与静态可见的边界。** 本轮实跑验证源码内容、tsconfig paths/extends、删除对结果的影响。以下其余读取是安装源码中的真实分支，未声称逐项运行了所有生态场景。

| 输入 | 实际读取点 | 冻结时需要处理的含义 |
| --- | --- | --- |
| 源文件全文、re-export 源文件、receiver 类型线索 | `R/resolution/index.js:417`、`:643`、`:670`；`R/resolution/import-resolver.js:1368` | DB 节点不足；同一次 resolution 必须继续看到同版本全文 |
| 文件存在性、目录/index 与扩展候选顺序 | `R/resolution/index.js:543`；`R/resolution/import-resolver.js:381` | 未捕获目标不能直接伪装成“确实不存在”；negative input/目录闭包同样重要 |
| root tsconfig.json/jsconfig.json/tsconfig.base.json，JSONC，extends/baseUrl/paths | `R/resolution/path-aliases.js:127`、`:169`、`:231` | extends 可走相对、绝对路径及向父目录查找 node_modules；临时目录自身不是完整文件系统沙箱。外部配置要显式捕获与映射，不能回读实时来源 |
| workspace package 名和布局 | `R/resolution/workspace-packages.js:75`、`:255`、`:314`、`:336` | root package.json workspaces、pnpm-workspace.yaml、成员 package.json、目录枚举会影响包名映射；另有 ohpm 分支，未验证 |
| framework detection 输入 | `R/resolution/index.js:317`；frameworks/react.js:19、express.js:60、nestjs.js:35 | package.json 等清单与可能的目录/源码探测会选择解析分支；不能只复制 .ts 文件就宣称全语义一致 |
| codegraph.json | `R/project-config.js:73`、`:115`、`:277` | extensions 会影响 indexFiles；include/exclude/includeIgnored 等影响扫描；缺失/坏配置回退默认，mtime cache 也存在 |
| indexAll / 非 scoped sync 的源码选择 | `R/extraction/index.js:223`、`:271`、`:1471` | root/嵌套 .gitignore、Git 状态、内置排除、目录和软链影响 inventory；明确 filePaths 可减少此差异，但不消除 resolver/config 读取 |

安装源码还表明：resolver 的源码缓存会在 reinitialize 时清理，但 projectAliases/goModule/workspacePackages 是实例级 lazy 缓存，clearCaches 没有清掉这些字段（`R/resolution/index.js:289`、`:391`、`:652`）。`sync` 对 stat size 与取整 mtime 同时相等的文件先跳过，不重新 hash（`:2632`）。这里仅记录静态行为，不将其冒充新验证缺陷。对于认证重放，复用可变索引和反复切换输入代次需要额外验证；首片用一个冻结代次对应一个独立 graph/child，边界更明确。

**最小可行接入建议（设计建议，尚未实施）。**

1. 保留 Core 已有 captured input 与 engine identity 的权威。每个 repo/输入代次建立私有物化根，复制冻结 bytes 与支持的配置闭包，保留相对路径；不能指向实时源码，也不能把跨根路径/绝对 extends 原样放行到宿主。闭包缺失、无法安全映射、未支持配置应明确 unavailable。`CODEGRAPH_DIR` 只接受根内单一目录名，不能把它当独立 sourceRoot/indexRoot 参数（`R/directory.js:86`、`:128`）。
2. 沿用 Core 的 child WASM、资源上限、超时/取消和退出清理。公开 `CodeGraph.init(privateRoot,{index:false})` 后，先用直接文本 extraction 保存 nodes/refs、确认 syntax 与节点碰撞，再以显式 authoritative filePaths 调用 `indexFiles`。检查每文件记录、错误和实际节点身份，不仅检查 IndexResult.success。
3. 首片在有界文本集合内调用公开 `reinitializeResolver()` + `resolveReferences()`，保留完整 resolved/unresolved 与持久边。需要规模化 batched 路径时，必须另外设计 failed refs/原始 refs 的完整状态保留；其空 arrays 与 pending=0 都不提供此保证。不要只为读完整结果绕到私有 resolver。
4. 初始可迁移能力是 TS/JS 无碰撞的显式命名 import/alias、一层已验证 re-export 对应的跨文件候选。选中边仍须通过同文本 callsite、lexical shadow、唯一 target 声明、路径闭包的校验；SDK 负责提出跨文件解析结果，Alembic 负责 refs、version binding 和裁决。未知 receiver、无 import 的全局名称猜测、碰撞 endpoint 不升级成确定依赖；各保留具体 unknown/ambiguous 原因。已有 AST 补充不必重写 resolver，但不能因 SDK 的 .9/import 丢弃它。
5. 使用 `getOutgoingEdges` 的确切关系类型和位置对接 callsite，不用 getCallers/getCallees 填现有完整 flow DTO；后者可用于单独的可解释图遍历。多根项目首先保持每个 repo 的 root/config 域，不把同相对路径的不同仓库直接混入一个 SDK 根。

这不是对完整编译器/类型系统的评估。本轮未验证 native 路由、其它语言、SCIP、复杂 exports/default/循环 barrel、所有 NodeNext/package exports 规则、大型仓库吞吐与内存、所有增量重命名/失败恢复，也未测量调用图 precision/recall。SDK 的强项已真实运行，以上边界用于避免把候选图、纯文本提取、持久索引、Alembic certified facts 当作同一契约。

复现命令（从 Core 根，Node >=22.5；本轮 Node 22.23.2）：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-cross-file-2026-09-26/sdk/run-probe.mjs
node ../wakeflow-ledger/AlembicCore/codegraph-cross-file-2026-09-26/sdk/analyze-results.mjs
```

`run-probe.mjs` 自建临时根，仅对子进程设置 WASM/单 parse-worker，传 `--max-old-space-size=512 --liftoff-only`，120 秒硬超时，并在成功/失败路径清理临时根。结果见 [run.json](run.json)、[probe.log](probe.log)、[probe-result.json](probe-result.json)；18 条具体断言见 [verified-findings.json](verified-findings.json)。只依赖公开包根的 `CodeGraph/initGrammars/loadGrammarsForLanguages/setLogger/silentLogger` 和公开实例方法，没有改写 SDK 或注入私有实现。开始调查时产品工作树为空；结束时存在根任务并行实现的改动，本研究未触碰它们。结束时 `git diff --check` 通过；本研究无产品修改，因此未 build/commit。

官方一手源码仅用于对照已安装包：[公开实例入口](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/index.ts)、[resolver](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/resolution/index.ts)、[path aliases](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/resolution/path-aliases.ts)。所有行为结论以本轮本地固定版本输出为证，不以 README 宣称代替验证。
