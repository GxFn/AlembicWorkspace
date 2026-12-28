# CodeGraph 大仓成本与职责优化审查

本轮承接用户确认的主线优化，基线见 `baseline.json`。只修改 Core 的捕获解析与缓存链，外层以现有消费入口验证；没有调整源码清单、2000 文件/32 MiB/64 轮限制、公共 exports、DTO、排序、预算或 vendor 指针。

## 结论与职责

- `CapturedCodeGraphCalls` 负责捕获准备、reader/repo 生命周期、源码消费收据和既有 file-flow 投影。
- 新的内部 `CapturedCodeGraphIndex` 负责 file/调用位置候选索引，以及首次命中目标文件时的完整声明核验。它不是新的公共 facade，也不承担 IO 或 SDK 生命周期。
- `FileSyntaxEvidence` 从一次 AST 生成紧凑的声明、必要调用证据和 default 名字；`FileAnalysisSession` 按原 sourceVersion 复用并拥有缓存。模式升级、独立 Replay 和失败重试保留。
- 已声明 catalog/roots 的元数据可以按 reader 复用，热查询不再完整导出 blob；首次无清单不能缓存为永久 absence，实际支持输入补齐仍每轮取得新 snapshot。
- 一次 freshness 调用中的 Git 记录共用一个 prior Replay，真实 Git 观察及初始/最终信任边界校验均保留。

## 已复现与修复

P2：公开 `result.refs` 的目标 range 与内部 target.symbol 共用对象。用户修改返回范围后，同一源码 hash 的下一次调用会生成错误的 L99-L1 目标 ref。正式测试 `target-range-red.log` 及独立探针均复现，投影边界 clone 目标声明后 GREEN。没有冻结公开返回值或改变其可变契约。

性能回归使用操作次数而非脆弱时间阈值：两种查询顺序的 10 文件 fixture 原来均解析 AST 12 次，现为 2 次；删源后的 Replay 再独立增加 2 次。热查询原 snapshot 1 次，现 0 次，完整 source receipts 不减少。四条真实 Git 观察的 Replay 构造从 6 次减为 3 次，closure hash 相同。

## 规模对照

同一生成 fixture、Node 22.23.2、真实 CodeGraph 1.6.0。每个规模 64 个入口调用点，其他文件含真实函数/调用，12 次热查询。下表是本机观察，不是生产吞吐或容量保证；正式测试没有 wall-clock 阈值。完整数据见 `baseline-scale.json`、`optimized-scale.json`、`comparison.json`。

| 文件数 | 首次查询 ms 前→后 | AST 次数前→后 | 热查询中位 ms 前→后 | 12 次热查询 snapshot 前→后 |
| ---: | ---: | ---: | ---: | ---: |
| 32 | 337.18 → 322.24 | 33 → 2 | 10.68 → 7.12 | 12 → 0 |
| 256 | 1350.46 → 1284.07 | 257 → 2 | 19.29 → 6.56 | 12 → 0 |
| 768 | 4513.23 → 4103.55 | 769 → 2 | 40.88 → 6.62 | 12 → 0 |

三组完整输出的 SHA256 前后一致，12 次重复查询均严格相等，SDK 均保持 3 轮。中间 `current` 对照和回归测试并行，出现 CPU 争用且冷耗时更大；保留日志，不把该测量当最终性能结论。最终 optimized 单独运行。

## 未采用的路线与保留成本

独立 SDK 阶段探针使用另一个含 tsconfig extends/alias 的 fixture，100 文件需 8 轮、共完成 600 次文件索引。indexFiles 占阶段时间约 74.4%。前置 reinitializeResolver 对照仍为 600 次，没有证明收益，因此不改 worker/SDK，不复用未知输入下的部分图。详见 [闭包成本调查](closure-cost-review.md)。

本轮不宣称解决了首次 capture 的多轮索引放大，也没有完成跨仓反向 callers 或动态分派分析。后续若继续降低冷成本，应先验证完整支持输入发现的生产路径，不能伪造 ENOENT、直接读实时源码或删掉认证校验。

## 两阶段自审

**范围符合性：** 沿既有 Main/Plugin capture→SDK→file-flow→artifact 闭环优化；新增两个内部 leaf 有真实生产与消费，未新增外部 API 或复制 SDK resolver。未改 SourceGraph、Guard、非 JS 路线的语义。保留 reader/assertComplete、全量 source receipts、旧 snapshot 兼容和查询返回顺序。

**代码质量：** P2 已 RED→GREEN。目标按整个文件校验，保留 hash/ambiguous/full coverage/verified supplement/default 重数；只有候选查找改为桶索引。缓存以既有 sourceVersion/reader 分隔，导航字段逐查询投影；后端 legacy、公开 refs、declarations getter 均取得独立副本。失败/取消只驱逐对应 pending，dispose 清理新增语法缓存。没有以静态 mock 代替真实 SDK。

独立审查：[输入成本与兼容](input-cost-post-review.md)、[声明复用设计](reuse-review.md)、[声明与可变性复验](first-slice-independent-review.md)。未留下已确认的阻断 P1/P2。三名子代理只做只读调查与 probe，未编辑产品、正式测试或构建。

## 验证与提交

命令、退出码、输出完整保存在 `checks.jsonl` 和对应 log。基线相关测试 117 PASS；中间相关回归 193 PASS。Core `npm run check` 全通过：199 test files、2,508 tests PASS，1 项原有跳过；构建、公共 API/分层/消费入口/作用域/预算/命名/retired symbols、smoke 与 Biome 通过。

Core 已在 main 提交 `991b1f673c1e5b8f8dc1c9d7891174c549855005`（8 files，新增两个内部 leaf，正式回归仍在原测试文件内）。Main `build:self`、Plugin clean-dist/tsc/postbuild 均通过；Main ProjectContextCertifiedAdapters **22 PASS**；Plugin ProjectGraphTool、PluginCertifiedEmptyStartLoadedEntrypoint、ProjectContextBuildSession、HostNeutralMcpErrors 合计 **72 PASS**。外层没有产品 diff，不制造空提交；其已有提交仍为 Main 25a3d52、Plugin 7a95b86。

`npm run verify:codex-runtime-package` **PASS**：真实 npm-install（未走 offline fallback），包内 MCP entrypoint、CodeGraph 单文件提取、file-flow、跨文件捕获与删源后重放均通过，worker 清理通过。包有 1507 个文件，新增内部 leaf 随 Core 正常打包，无需外层接线改动。

三个产品工作区干净，构建产物 ignored，未推送。提交后宿主 provenance 已刷新；`prepare:codex-runtime-package` 与 `check:runtime-pack-freshness -- --require-prepared` 均 PASS，默认准备包与当前 dist/commits 一致。没有修改已安装插件缓存、vendor 或 release 快照。

过程中的首个 scale 配置 import 路径失败是 probe harness 问题，修为实际文件入口后跑通，不记为产品 RED；独立复核对 FileAnalysisSession(false) 的错误次数预期也按 harness 分类。没有删断言、放宽语义或跳过测试来换绿色。

下游继续通过 `@alembic/core: file:../AlembicCore` 和现有 ProjectContext/Node ports 消费；策略身份更新到 v5，避免把新缓存隔离行为冒充旧引擎身份。审查材料位于 workspace ledger，不由产品窗口提交 workspace 文档。
