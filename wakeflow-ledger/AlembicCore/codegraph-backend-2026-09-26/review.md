# CodeGraph 首条生产链接入（2026-09-26）

本阶段已在 Core、Main、Plugin 的 `main` 完成实现、验证和提交，三仓工作区干净。真实生产链覆盖 JS/TS 符号、认证 capture、Plugin Graph、取消和独立 runtime 安装；完整 AST/SourceGraph/Guard 迁移仍按下述边界分阶段推进。最终提交、构建身份与关键日志摘要见 `final-state.json`。

## 本阶段结果与职责

本阶段把固定的官方 `@colbymchenry/codegraph@1.6.0` 接到真实 JS/TS 符号生产链。SDK 通过其公开根入口及 `CodeGraph.extractFromSource` 消费版本绑定的字符串，不通过腾讯桥接的内部 MCP ToolHandler 或文本结果做事实协议。腾讯项目的独立引擎桥接与任务资源所有权提供参考；具体资源排空、取消和输入边界由 Alembic 实现并验证。

- `infrastructure/analysis/CodeGraphProcess.ts` 与 `resources/codegraph/worker.mjs`：独立子进程、固定WASM路由、明确grammar readiness、每进程单在途提取、原文本hash回执、启动身份核对、超时/退出/关闭及私有scratch清理。
- `analysis/codeGraphSession.ts`：原生ProjectContext session装配。请求级取消退役旧进程，健康owner的下一请求可惰性重开同一身份；owner取消任何阶段都不能发布成功。
- `analysis/codeGraphSymbols.ts`：SDK节点映射，既有ref/范围/导出语义兼容；重复SDK ID不去重，实际同行碰撞按UTF-16列区分。
- `SymbolExtractor` / `FileAnalysisSession`：有实际生产者与消费方的异步注入，保留完整输入reader能力、每视图缓存和独立重放。SDK类型和持久化对象不进入domain DTO。
- AST语法检查及精确位置证据：不是把空symbols当语法通过；真实节点标记方法声明、构造参数属性、JS构造赋值、缺名占位与initializer位置，避免正则猜测或全量旧结果掩盖SDK缺口。
- Main/Plugin：只做会话装配、engineHash→parserHash、runtimeRoot排除及宿主信号/缓存/停机接线。SDK依赖单源在Core，外层不手工维护第二份声明；独立 runtime 生成器从 Core manifest 自动继承运行依赖。

公开入口为 `@alembic/core/project-context` 的 `withCodeGraphProjectContextSession` 与 `getCodeGraphProjectContextIdentity`。后者只读版本/配置身份，不开worker；共享Graph在acquire前用engineHash分隔缓存，在build(ownerSignal)中创建worker，纯认证投影继续使用原artifact身份。

## 已固定的兼容边界

- [官方SDK发布](https://github.com/colbymchenry/codegraph/releases/tag/v1.6.0)与main同标1.6.0不能视为同一产物。本轮使用精确npm版本与平台包，安装integrity及实际runtime文件hash已记录。
- 15组真实native/WASM探针输出一致，生产固定官方`CODEGRAPH_KERNEL=0`。worker启用SDK嵌入说明建议的`--liftoff-only`，并绑定实际启动参数。早期Node 22/23的SQLite标志按[Node官方历史说明](https://nodejs.org/download/release/latest-jod/docs/api/sqlite.html)处理。
- 新SDK入口与两个宿主明确要求Node 22.5+；Core既有非SDK入口继续保留原Node 22边界。实测环境为Node 22.23.2 / macOS arm64，不宣称其它平台已经执行同样验收。
- 同一行A.run/B.run及get/set有真实SDK ID碰撞。旧普通refs保持兼容，仅实际碰撞组使用列坐标；复杂泛型箭头与私有方法使用同文本的实际AST位置对应。
- SDK缺失的方法声明、构造参数属性、JS constructor this属性按三种真实AST来源补充；普通声明丢失明确不可用，不补回整份旧结果假称SDK成功。
- 匿名默认声明和namespace在1.6.0中存在错误/不完整投影，此入口明确报告覆盖不可用。`export default Local`等双方已有导出能力限制没有在本轮扩写。
- 非JS、imports/exports/call细节、Guard、ASTChunker及Main SourceGraph索引保持原生产方。本轮没有宣称全部AST或全图索引迁移完成，也没有维护第二份活动源码图数据库。

## 已完成验证

| 范围 | 结果 | 证据 |
| --- | --- | --- |
| Core 原有针对性基线 | 104 PASS | `baseline.log` |
| SDK公开入口实测 | 15组native/WASM对照、字符串B/磁盘A、位置/导出/调用缺口 | `sdk-compatibility-review.md`、`extraction-probe-result.json` |
| 符号与生命周期正式用例 | 22 PASS | `sdk-postformat.log`、`symbols-implementation-review.md` |
| Core 完整组合检查 | 2423 PASS / 1原有SKIP；build、边界、scope、lint、命名、预算均通过 | `core-check-final.log` |
| Core打包后真实worker | 提取普通变量（旧AST不产出）、SDK资源随包、scratch清理、源码未修改均通过 | `packed-core-smoke.log` |
| Main真实认证链 | 19 PASS，含dataRoot同源、源目录缺失、取消、parserHash、旧产物重开与多仓 | `main-final-tests.log` |
| Main既有存储readiness门禁 | 单项真实SDK覆盖缺口回归通过；未在宿主重复加校验 | `main-existing-readiness-gate.log` |
| Main types / build:self / repo boundary | 全部通过 | `main-types.log`、`main-final-build.log`、`main-boundary.log` |
| Plugin真实接线 | 62行为、20错误契约通过；与后续34项取消回归有重叠，不合计为独立用例数 | `plugin/final-behavior.log`、`plugin/error-contract-green.log` |
| Plugin最终取消回归 | 4 suites / 34 PASS；真正SDK sender字符串取消、真实worker关闭、Plan与direct Graph | `plugin/transport-green-final.log`、`plugin-transport-review.md` |
| Plugin独立取消复验 | 原Graph探针由INTERNAL_ERROR变为CANCELLED，业务码保持；原RED留存 | `plugin-wiring-review.md`、`plugin-wiring-cancellation-green.log` |
| Plugin完整check与最终构建 | clean/tsc/postbuild、types/lint/边界/漂移门禁全部exit0 | `plugin-final-tsc.log`、`plugin-final-check.log` |
| Plugin打包后真实stdio | 从tarball启动并调用file-symbols，SDK产出普通const符号 | `plugin-sdk-packed-smoke.log` |
| 独立runtime安装 | 只安装runtime tarball，正常npm-install；MCP入口加载、真实SDK符号提取和scratch清理通过 | `plugin-runtime-isolated-green.log` |
| 最终打包一致性 | 源码/提交/dist/已准备包身份一致，两个distribution/manifest检查通过 | `plugin-complete-freshness.log`、`plugin-runtime-deps-distribution.log`、`plugin-runtime-deps-manifest.log` |

Core打包探针和Plugin root tarball stdio smoke复用workspace依赖树，单独看不构成隔离依赖验证。后续独立runtime验证弥补了这个边界：只安装含私有Core的runtime tarball，其公共依赖来自npm，结果明确为`npm-install`而非workspace fallback；通过安装包内Core的ESM公开入口执行实际CodeGraph worker。该正式脚本使用`--ignore-scripts`，本次证明的是依赖闭包、MCP模块加载和SDK执行，不把它夸称为所有原生扩展业务流程的跨平台安装验收。测试平台为macOS arm64 / Node 22.23.2。

调试运行也保留在ledger：`plugin/focused-green.log`这个早期文件名不代表全绿，它实际为68 PASS / 1 FAIL；失败是新增Host测试遗留全局PathGuard状态，fixture在finally中复位后，受影响的完整行为套件62项和最终取消相关34项均通过。Core首轮全量检查出现的公开导出精确清单失败，通过加入两个新公开入口的明确名称解决，没有放宽边界规则。

Plugin全量lint exit0，打包补修前后均报告15项warnings；本轮没有修改规则或增加抑制。`verify:codex-session`并非当前package.json提供的脚本，没有声称执行；使用真实loaded handler、SDK transport和打包stdio作本轮开发证据，未修改已安装插件或宣称完成新Codex聊天的安装验收。

## 提交与后续

- Core `a0e4660e9baf734edbd1f8cf9b9bbebcd6f778b1`：SDK后端、异步接入、兼容/资源处理与测试。
- Main `5c1e7a21ba88835942cdb446352f95232db93780`：真实认证入口、身份、临时目录策略、信号和验证。
- Main `d055441c1d59cfbc991b1fa9fe25efe0c526ff54`：Node运行要求文档。
- Plugin `772ead999e1c9160844c1062f31785210dd93590`：capture/Graph原生session、构建所有权、取消链、测试与打包stdio SDK查询。
- Plugin `2fed8ad63d655762bfaa8a22e9ddab3967f9e0e3`：独立runtime的Core依赖继承与真实隔离安装门禁。

## 收尾发现的真实打包缺口与修复

隔离安装旧生成包时，npm本身exit0，但bundled Core没有得到新SDK，ESM公开入口下解析`@colbymchenry/codegraph`报MODULE_NOT_FOUND。证据为`runtime-isolated-esm-worker-red.log`。最初探针曾误用CJS require.resolve解析Core的import-only export，这是探针错误，另保留于`runtime-isolated-probe.log`，没有把它当成产品缺陷；随后改用真实ESM入口才得到上述有效RED。

生成器原来只复制runtime源manifest，依赖私有Core自行传递的假设被安装实验否定。现在将Core生产依赖及其版本合并进生成manifest，Core拥有重叠项：本次新增SDK1.6.0，并将web-tree-sitter从宿主较宽的^0.26.6收紧到Core要求的^0.26.8。宿主独有依赖保持源manifest所有权，没有新增一份SDK手写声明。

旧校验还会额外pack和安装Core tarball，能替runtime补齐依赖，掩盖用户实际安装路径的问题。本轮删除这个重复安装步骤，改为只安装runtime tarball、检查bundled Core版本、从其中的ESM公开入口提取真实普通变量并等待worker清理。离线DNS回退保留明确mode，并按依赖所属Core/Plugin取workspace包；本次GREEN走的是真正npm-install。该设计与[npm bundleDependencies定义](https://docs.npmjs.com/cli/v10/configuring-npm/package-json/#bundledependencies)对应，缺失现象与修复结论来自上述本地安装实验。

提交后首次freshness检查还发现7月遗留的`.tmp/alembic-runtime-package`仍指向旧构建。旧目录已保留到`AlembicPlugin/.tmp/alembic-runtime-package.pre-codegraph-20260926`，默认目录重新生成；最终`--require-prepared`同时检查源码/提交/dist与准备包通过。没有通过删除门禁、更新vendor或改发布快照消除差异。

后续若只改JS打包脚本或README，不需要重新编译未变化的TS；本轮打包补修做了全量lint、distribution/manifest检查、真实隔离安装，并在提交后刷新postbuild记录、prepare包及freshness。所有原始失败与通过日志均保留。

Main pre-plan daemon job controller注册缺口和Plugin非loaded legacy collector无途中signal参数属于代码审查发现的后续项，本轮没有把它们扩大为整套job系统改造。SourceGraph未来切换backend时必须同时处理extractorVersion的fresh-noop与增量继承，不能只换版本标签。

下一迁移切片继续属于原任务：用实测能力扩大flow/索引后端，处理旧AST补充退出条件、SourceGraph generation与engine身份；Guard与完整syntax tree能力独立验证后再迁移。当前不发布、不push、不更新vendor/gitlink/release快照，也不修改已安装插件缓存。Agent的并行代码不在本轮提交中。
