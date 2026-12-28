# AST 模块语法与调用证据观察切片

基线 `9cf3ca2`。本片获授权后只修改以下五个文件；其余 SDK/shared scope/调用点生产者/normalize/仓储由其它有界实施者负责，未覆盖其改动。没有 build、commit、外仓或工作区状态修改。

## 文件与职责

- 新增 `src/core/analysis/ModuleSyntaxCollector.ts`：纯树内 JS/TS 模块事实投影。core 自有 plain `ModuleSyntaxFacts` / import / export / range 类型，不反向依赖 service，不读取文件，不保存活节点。
- `src/core/AstAnalyzer.ts`：添加可选 `onModuleSyntax(facts)`、`onCallSiteEvidence({callSites,complete})`；ctx 初始化独立 evidence 数组。只在 tree 生命周期内观察，原 AstFileSummary 顶层和 ImportRecord.toJSON 不变。
- `src/service/project-context/analysis/astFacts.ts`：收集可选 moduleSyntax、callSiteEvidence、callSitesComplete；未请求 calls 时不制造完整空集。
- `src/service/project-context/fileFlow/extract.ts`：JS imports/exports 由实际模块语法事实投影；保留非 JS ImportRecord、whole-file 形态预算、排序/去重和错误形态。完整 evidence 过滤 omissionReason 后形成 calls；未完整时沿用旧 summary。所有内部 owner/range/binding/shadowing 字段向后端对应层传递，全观察 evidence 不去重。
- `test/ProjectContextFileFlowGuards.test.ts`：保留原 9 个真实输入测试，新增模块语法、碰撞范围、观察回调、转义 literal 与参数注释边界，最终 23 项。

`extract.ts` 从 848 行降至 487 行；新 core collector 为 357 行，包含明确类型、AST 遍历、位置区分及 literal 解码。净收益是从 service 移除重复语法识别与跨行字符串状态，并建立唯一的模块语法 producer；不声称仅靠文件移动大幅减少全仓行数。

## 实际修复

七个原始反例已在正式公开 ProjectContext 入口先 RED 后 GREEN：

1. 字符串中的 require 不生成依赖。
2. 多行模板文本中的 import/export 不生成事实；真实 template substitution 中的语法节点仍可遍历。
3. 对象名为 import 的方法不等于 import-expression。
4. 同一行两条 static import 都保留。
5. 合法长 named-import 不再受 240 字符 regex clause 上限误杀。
6. 连续无分号 export 独立投影。
7. namespace re-export 保留真实公共名字和 specifier。

自审新替代路径补齐两项兼容问题，各有正式 RED：

- 旧 dynamic scanner 允许转义引号；初版 AST literal 只截两端会把 backslash 留在 specifier。现仅对 AST 已确认的常量 literal 做有界转义解码，不执行源码、不做第二遍语法猜测。
- 参数列表中 comment 也是 named node；require/import 的首个实参改为首个非 comment 节点，真实 webpack 等注释不再吞依赖。未扩大其它 import syntax 范围。

## 引用、摘要与失败边界

- 普通 import/export 保留原行范围，不为所有旧 ref 新增列。
- 同一行相同端点/本地名的记录发生碰撞时使用真实 binding/call 节点位置；同一语句导出同一 value 的两个 aliases 不再被 relation-ref 去重吞掉。正式用例同时锁普通 import 行范围与两个 alias ref/列位置。
- 模块语法、调用证据不写入原 AstFileSummary。调用点生产者的旧 summary 继续只含原 9 字段；内部完整 metadata 经 observer 传递。
- onCallSiteEvidence 的结果是独立 structuredClone。曾用真实 grammar 复现 observer.splice 改写旧 summary 的新回归；修复后以 Python 的旧 producer fallback 明确锁定隔离，不依赖 TS producer 恰好自行复制旧字段。
- extractCallSites=false 不回调调用证据观察者，不伪造 complete=true / 空数组。
- 没有调用点 producer 时 complete=false + debug 诊断；可选 pass 抛错时保留原摘要宽容行为，complete=false + warning。真实 grammar 故障注入用例验证其它摘要仍可用。
- 只在完整 evidence 上恢复保留 metadata 的 filtered calls；原 summary 作为兼容路径。full evidence 保留被策略过滤的 observations，给 SDK 对应使用。
- 内部 dedupe 纳入真实 matchingRange/owner，防止传递层在 normalize 之前吞掉同一行不同调用；公开 range/ref 的最终选择仍由主代理负责的 normalize 决定。
- 树在 analyzeFile finally 中照旧释放，观察结果可在返回后访问/序列化。没有跨 await 传递 tree-sitter 节点。

## 退休的旧语法入口

`fileFlow/extract.ts` 中已删除被替代的 collectImports、maskCommentText、isCommentOnlyLine、collectExports、collectLogicalStatements、isCompleteKeywordStatement、parseStaticImportStatement、parseImportClause、parseNamedBindings、parseCommonJsRequire、parseDynamicImports、readDynamicImportAt、readQuotedLiteralAt、isDynamicImportTokenAt、skipWhitespace、isIdentifierChar、shiftMatchingImport、isExtractedImportMetadata。

替代入口为 `analyzeFile → onModuleSyntax → astFacts.moduleSyntax → fileFlow DTO projection`。非 JS collectAstImportsDirect 和原 whole-file 防线保留；没有删除旧测试来绕过功能差异。

## 验证记录

命令/退出码/耗时均在本目录 `checks.jsonl`，均为 Node 22.23.2：

| 日志 | 命令概要 | 结果 |
| --- | --- | --- |
| module-syntax-baseline.log | Vitest Guards | 原 9 PASS。 |
| module-syntax-red.log | Vitest Guards | 新 7 FAIL / 原 9 PASS。 |
| module-syntax-green-first.log | Guards + FileFlow | Guards 16 PASS；另 5 个失败为当时并行中的调用关系 RED，未当成本片失败或绿色证据。 |
| module-observer-isolation-red.log | Guards -t observer mutate | 1 FAIL，真实 callback 修改了旧 summary。 |
| module-literal-compat-red.log | Guards -t escaped literal | 1 FAIL，转义引号未解码导致真实目标丢失。 |
| module-comment-argument-red.log | Guards -t after a call comment | require/import 两例 FAIL。 |
| module-final-green.log | Guards + AstAnalyzerTreeLifetime + FileSymbols + MultiLanguageParsers | 四文件 92 PASS，覆盖原语法/树生命周期/多语言边界。 |
| module-comment-argument-green.log | 最后完整 Guards | 23 PASS，含参数注释修复和 Python observer fallback。 |
| module-sourcegraph-green.log | 独立 source Vitest probe | 真实 SDK + SQLite，字符串 require 不再持久化 edge，2 文件 ready/fresh、0 edges，scratch 清空。 |
| module-freeze-format.log | Biome check --write（本片五文件） | 通过；仅格式修复。 |

SourceGraph probe 为 `module-sourcegraph.probe.test.ts` / config；它导入当前源码，未把旧 dist 与新 worker 混用。原 RED 为只读阶段 `flow-call-ownership-probe.red.json` 第三项（实际库中 1 条 deterministic 伪边）。主代理已另外扩充正式 SourceGraph 场景，非本片编辑。

最后 `git diff --check` 对本片文件通过。无 build/commit 的原因是主代理独占整合、noEmit、完整构建及提交。本片五文件现在冻结，等待独立 review 与组合验证；不扩展 SourceGraph query 或其它语法范围。
