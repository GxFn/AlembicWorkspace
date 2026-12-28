# CodeGraph 文件调用观察接入与分层整理

本轮承接用户确认的主线开发。Core 起点 `9cf3ca2`，Main `3ff21a0`，Plugin `2fed8ad`。旧源码只读参考保存在 `.codex-reference/codegraph-flow-2026-09-26`。未修改 Agent 并行工作、vendor、release 快照或已安装插件；未发布或推送。

## 完成范围与职责

- `ModuleSyntaxCollector` 在同一真实 AST 生命周期内输出 plain imports/exports，替代 fileFlow 中 18 个 JS 文本解析辅助函数。消除字符串/模板伪依赖、同行漏项、长多行绑定漏项、无分号连续导出及 namespace export 漏项；注释参数与路径转义有真实 grammar 回归。原 AstFileSummary 和 ImportRecord JSON 形态保留。
- `JsCallSiteExtractor` 单独负责 JS/TS 调用语法、真实 owner、完整范围和词法绑定证据；共享 `CallSiteNoisePolicy` 保留原规则，Python 提取段保持原实现。旧摘要仍只有原九字段，迁移证据经独立 observer 输出，不保留 tree-sitter 节点。
- `CodeGraphProcess` 的私有 worker 通过公开 SDK 根入口提取 calls/instantiates 候选，并携带完整原始引用序列化 hash。worker 自包含，不依赖尚未构建的 Core dist。SDK ID 仅验证存在，不能作为 Alembic ref 或匿名调用者的归属证明。
- `CodeGraphFlow` 按真实 AST 点位索引匹配候选；完全等价的重复引用以严格重数证明，不按遍历顺序配对。JSX 和 SDK 明确省略的字面量 receiver 是有限语法兼容项，其余缺失/不一致明确 unavailable。普通对象调用不能按同名裸函数补边。
- `withCodeGraphAnalysis` 统一 SDK 生命周期；`FileAnalysisSession` 一次后端请求生产符号与 flow。保留旧 symbol-only 注入入口，传入后端的控制参数仅含 signal；组合后端缺少所请求 flow 时保留已证模块关系、清空调用并明确 unavailable，不缓存成功空集或抛未解释 TypeError。
- `fileFlow/normalize` 只依据真实声明和绑定连接同文件端点。未知 receiver、参数遮蔽、歧义、动态 this 保持未解析；真实 program owner 使用 file ref；普通 ref 保留历史行范围，真实碰撞才加实际列。缺少公开 nested symbol 时保留真实 owner 名称而不制造 symbol；SDK 有实际 nested 声明时可唯一绑定。

这是文件级调用观察，callers/callees 是同一观察列表的不同排序，尚未引入跨文件调用反向索引或运行时分派证明。SourceGraph 的 SDK 路径继续只持久化实际符号与模块导入边。本轮没有新增 facade、public DTO 字段或服务装配要求。

## 研究与兼容依据

再次查看[官方 CodeGraph 的库接入说明](https://github.com/colbymchenry/codegraph#library-usage)，实现仍固定 npm SDK/platform 1.6.0 与公开 extractFromSource，不追逐主线版本。官方说明中的全图调用查询不等于当前无索引单文本提取结果。

本地腾讯仓库当前 `5017e2bb927c65bd8302af2d984b04db46303f1b` 的 `MemoryKnowledge/src/engines/code/bridge.ts` 仍把公开实例和平台私有 ToolHandler 包在 bridge 内，再返回 MCP 文本。借鉴集中装配及实例生命周期；Alembic 的认证文件事实继续用类型化同源文本协议，未复制私有路径与 any/text 协议。

真实 SDK 18 类能力样例见 `flow-capabilities-result.json`。本轮追加实际集成探针 8 类语法和 6 个生产 Core 文件见 `flow-integration-probe.json`。首次探针发现括号 callee 匹配缺口和字面量 receiver 主动省略；已对应修复。`initial.json` 的展示 range 因探针忘传 lineCount 为 null（探针问题，已修），原真实 matchingRange 和缺失候选诊断有效；最终探针传入完整 input。

SDK 1.6 安装产物 `lib/dist/extraction/tree-sitter.js:4407` 明确省略 literal receiver，以免绑定不相关项目符号。适配采用实际 object.type 的 JS 子集，不用字符串前缀猜测，不放开通用 AST fallback。SDK 同点位候选的完整 hash 不同则必须拒绝等价归并，有真实提取后的故障注入回归。

## 验证材料

精确命令、结果、耗时见 `checks.jsonl`。Module、AST、端点各自的报告与真实 RED/GREEN 保存本目录。正式回归复用既有六个测试文件，不新建另一套平行测试目录；真实 grammar、SDK、SQLite、公共入口与捕获重放测试继续覆盖不同边界。

已完成针对性联合验证：SDK + EndToEnd 57 PASS；此前六文件联合 170 PASS、1 新测试期望错误（ref kind 写为 symbol，实际契约是 file-symbol，已修且包含在后续57 PASS）。AST 原47项保留；端点14项全部通过。首轮 Core `npm run check` 通过，2491 PASS / 1 原有SKIP。

冻结后的独立审查又发现 `(inner)()` 的明确词法绑定被 expression 文本判断提前降为 unresolved；已将它合入原 nested SDK 回归，取得 `parenthesized-binding-red.log`，再让真实正面绑定证据优先于表达式兜底。未知 receiver 仍先排除。最终 `npm run check` 同样通过：199测试文件成功 / 1原有跳过，2491测试成功 / 1原有跳过，构建、公共API/层级/消费/作用域边界、预算、lint全部通过。

Core 已在 main 提交 `cda3842267d90c1a3fa4a16269f5ed6d4219b012`。24个文件（含私有作用域模块重命名），dist未提交。Main `build:self`、Plugin独立tsc/postbuild已通过并读取这份Core构建；未调用外层build:core再次清理共享dist。Main认证适配/SQLite/捕获重放22项通过，Plugin四文件72项通过。

为确认最终安装产物包含本轮调用实现，Plugin既有隔离包验证脚本增加同一session中的file-flow探针：同一行两次真实本地调用必须保留独立ref，未知receiver必须保持未解析，worker退出后scratch为空。这是既有包验证的扩展，不另建测试体系；不修改MCP schema/skill/安装缓存。

`verify:codex-runtime-package` 通过真实 npm-install（未使用workspace依赖回退）：1491个包文件，真实SDK符号、调用观察与退出清理均通过。Plugin验证脚本在main提交 `ebbc81769b013f03db4d8c7209ce4a63d1885a6e`；提交hook格式检查通过。Main本轮无须改源码，保持 `3ff21a0`。三仓工作区干净，见 `final-state.json`；Agent原并行改动未触碰。

提交后的Plugin postbuild与prepared runtime重新生成，Core当前实际engineHash为 `sha256:0691b54733748ef284e99311f29b0a4bd12313a149028a5f5c1264a91a6e5fca`（Node22.23.2/darwin-arm64/WASM）。这些是本地开发产物，未更新vendor、安装缓存或发布包。
`check:runtime-pack-freshness -- --require-prepared` 最终通过：源码、提交、加载入口一致，prepared包与dist及其构建manifest一致。此次提交与下游接入闭环完成。

## 兼容风险和下一步

策略身份已更新为 `alembic-codegraph-file-analysis-v2`；engineHash 包含实际 worker 字节。已有 SDK SourceGraph/capture 的引擎身份会变化，须经既有完整身份规则重建，不能给旧事实换标签冒充新代际。

namespace、匿名默认声明仍按原边界明确报告 SDK 覆盖不可用；非JS和Guard继续原生产方。旧未显式启用 SDK 的 SourceGraph 解析器保持兼容，不能据本轮结果宣称该旧分支已完成全量迁移。

用户原目标下的下一步是跨文件符号绑定与查询职责设计：先明确外层真正需要的反向调用/依赖能力，再决定 SDK 索引拥有者、增量代际和查询结果证据。不能直接把本轮未解析候选存成确定调用图。
