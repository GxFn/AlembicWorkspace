# file-flow / AST / 会话 / SDK 作用域只读审查

基线 Core `main@9cf3ca2`，dist 已冻结。本次没有编辑产品、正式测试、AGENTS 或状态，没有 build/commit。仅使用独立 Node 22.23.2 probe：真实临时源文件、公开 ProjectContext、真实 SDK worker，以及同链 SourceGraph 的真实 SQLite 持久化。退出后删除自建 fixture 并关闭 worker/DB。

## 职责与真实消费

| 文件 | 实际职责、读取深度与保留边界 |
| --- | --- |
| `analysis/FileAnalysisSession.ts`（184 行，全文） | reader 维度的源码 Promise 缓存、facts 对象身份、展示视图关联、同源符号/flow 紧凑结果缓存、异步 coalescing、clone、异常/取消 evict。不是资源 owner，不持有 tree-sitter 树。 |
| `analysis/astFacts.ts`（58 行，全文） | 同一次 text 的同步 AST 摘要及 status/syntaxValid/features；可选择调用点 pass。异常归 failed，具体输出文案由 projection 决定。 |
| `fileFlow/extract.ts`（848 行，全文） | 形态/行长防线；JS imports/exports 主要由第二套行正则、字符串扫描、逻辑语句拼接产生，AST 仅补 import metadata；calls 来自 AST 摘要。非 JS imports 走 AST、export 空，行号是文本回找。 |
| `fileFlow/fileFlow.ts`（全文） | 读取文件与 ref；先获取 symbols 再 flow，normalize 需要 symbols 构造调用/导出端点及可钻取 ref；附加双方 unavailable warning。flow 对 symbols 的依赖是真实功能，不宜直接删掉。 |
| `fileFlow/normalize.ts`（imports/exports/calls 及目标解析段，局部） | 将提取事实变成公开 DTO、reader-aware 的目标存在性解析、范围/ref、端点、排序、unresolved/warning。该层不应制造新的语法事实。 |
| `ProjectContextService.ts`（全文） | 普通查询自建/释放 session；withProjectContextSession 使用 includeCallSites=true 并按收到顺序执行，组合 owner/request signal、排空 tail、assertComplete、保留 reader 能力标记。 |
| `service/code-analysis/withCodeGraphSymbolExtractor.ts`（157 行，全文） | SDK 进程 owner、退出/重开/身份核对、符号归一化；符号路由不能因此宣称已经迁移 flow/calls。 |
| `core/AstAnalyzer.ts`、`core/analysis/ImportRecord.ts`、`CallSiteExtractor.ts`、TS/JS walker（必要段） | 真正 AST producer；imports 实际可为 ImportRecord（toJSON 仍是 string），exports 实际为截断 text/line 的对象；callSites 在额外 pass 产生，tree 在 finally.delete。没有全文复查其他语言和指标/设计模式分析。 |
| `SourceGraphFileAnalyzer.ts:155` | SDK symbols 与 imports 同源 text；后续调用 fileFlow 抽取的 imports 写成 deterministic edge，本轮已实证其受同一 regex 错误影响。 |

真实宿主消费：Main `lib/project-facts/ProjectContextWorkflowFacts.ts:347` 对细节文件顺序取 file-flow、file-symbols；Plugin `lib/service/project-knowledge-context/project/ProjectGraphProvider.ts:1893` 对选定文件取 file-flow 并进入图事实。这里只追踪实际调用，不修改外仓。

## 可重跑证据

从 Core 使用 Node >=22 运行，默认结果文件保存为 RED；后续可传第一个参数另存结果，避免覆盖原证据：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-flow-2026-09-26/flow-boundary-probe.mjs
node ../wakeflow-ledger/AlembicCore/codegraph-flow-2026-09-26/flow-call-ownership-probe.mjs
```

实际使用 Node `v22.23.2`。两个命令退出码均为 **1**，是所列语义不变量失败；没有 fixture、worker 或 SQLite 初始化故障。耗时分别 1.26s / 1.73s。原始 JSON、日志与命令记录位于：

- `flow-boundary-probe.red.json`、`flow-boundary-red.log`。
- `flow-call-ownership-probe.red.json`、`flow-call-ownership-red.log`。
- `checks.jsonl`。

## 已证实问题

### P2：JS 行解析可制造不存在的语法关系，也会漏掉 AST 已知的合法关系

七种输入均为真实 parser `syntaxValid=true`，公开 `ProjectContext.execute({kind:'file-flow'})` 也复现；公开 errors 全空。

| 最小场景 | AST / 预期 | 当前公开结果 |
| --- | --- | --- |
| `const text = "const loader = require('./ghost')";` | imports=[]，字符串内容 | 指向真实 src/ghost.ts 的 imports 关系。 |
| 多行 template 的内容行是 `import './ghost';` / `export const Phantom = 1;` | 模板纯文本 | 虚构 ghost import 和 Phantom export。 |
| `object.import('./ghost')` | 普通对象方法，非 import-expression | 虚构 dynamic import。 |
| 同一行 `import './a'; import './b';` | AST 两条 imports | 只返回 a。 |
| 合法多行 named import，32 个短绑定 | AST 已有 ./dep | import clause 超过正则 240 字符后整个依赖消失，无降级诊断。 |
| 两行无分号 `export const a = 1` / `export const b = 2` | 两条导出 | 逻辑语句合并后只返回 a 的 outflow。 |
| `export * as api from './dep';` | 合法 namespace re-export | exports/outflow 都空。 |

根因位置：

- `fileFlow/extract.ts:279` 只 mask 注释，保留字符串内容；后续逻辑语句/require 正则不接受该函数的跨行字符串状态。
- `:421` 按物理行、分号和结尾正则拼逻辑语句，不是语法节点；`:484` bounded clause 是历史 ReDoS 防线，不能把它当完整 import grammar。
- `:559` require 正则可在字符串内部命中；`:648` dynamic token 仅排除 identifier 邻接，没有区分 member-expression。
- `:168` 从正则主结果驱动 metadata supplement；未消费的 AST imports 被直接丢掉，因此已有 AST 事实不能纠正漏报。

**实际下游影响也已证明**：最后一条 SQLite probe 使用真实 SDK SourceGraphIndexer，把第一种字符串样例持久化为 `src/example.ts → src/ghost.ts` 的 deterministic imports edge，`ready=true`、`freshness=fresh`、diagnostics=[]。这不是仅底层 helper 的输出缺陷，也不涉及无生产调用的 SourceGraph query 语义。

最小完整修复方向：JS/TS imports/exports 从真实语法节点生成结构化事实，由现有 flow DTO 投影消费；保留 target resolution、ref/排序/错误契约。不能只给 maskCommentText 叠一个正则，也不能仅“补上未匹配 AST imports”而保留字符串伪关系。

现有摘要还不足以直接删掉正则：`ImportRecord` 没有位置/statement；JS walker imports 是 bare string；export `{line,text}` 被截为前 100 字符。需要在同一次树的生命周期中投影完整 import/export 记录，带必要 range/binding/specifier/typeOnly，原公开 AST summary/ImportRecord.toJSON 的兼容形态保留。只添加实际被 fileFlow/SourceGraph 消费的内部紧凑事实，不引入另一份 parser 或全局语法树缓存。

### P2：未证明的 receiver 被按裸名绑定为本地函数

样例：本文件同时有 `function target(){}` 与 `run(client){ return client.target(); }`。

- 真 AST callSite 已正确给 `receiver='client'`、`callType='method'`。
- `fileFlow/normalize.ts:418` 最终仍用裸 calleeName / 后缀查 symbols。
- legacy 和真实 SDK session 两个公开 lane 都得到 `run → target`，`unresolved=false` 且 targetRef 指向本地 target。

最小修复在关系绑定层：有未知 receiver 时不得落到全文件裸名猜测；this/可证明的容器成员与无 receiver 的本地函数保留各自已证明的路径，其他返回现有 callee-unresolved、保留原 receiver/调用位置证据。不必改变公开 DTO 或试图实现全项目类型求解。

### P2：嵌套函数中的调用被归给外层函数

样例：`outer()` 定义 `inner(){ target(); }` 然后仅 `return inner`。

- AST raw callSite 已错误为 `callerMethod='outer'`。
- legacy 与真实 SDK session 公开结果均为 `outer → target`，带有效目标 ref、无诊断。
- `core/analysis/CallSiteExtractor.ts:61` 收集外层 scope 时不进入函数体收集 nested scope；`:301` 在该 scope 的 body 递归时却进入 nested 函数，沿用外层名字。

最小修复在 producer：遍历遇到新的 function/method/arrow scope 就建立相应 owner，不能继续让外层 owner 穿透。即使 legacy symbol producer 没有产出 nested 声明，也应保留真实 nested caller 文本/位置并 unresolved，不能借外层有效 ref 假装已绑定。此项和 SDK symbols 迁移不同；不应因为换了符号来源就宣称 calls 已正确迁移。

## 重复计算：真实范围与非问题

通过包装真实 CodeGraphProcess.extract 计数（仅独立 probe 进程内；未改 SDK 或产品）观察：

- 标准 `withCodeGraphProjectContextSession` 中，同文件 file-symbols→file-flow：**1→1 次真实 SDK 提取**。现有 `test/ProjectContextEndToEnd.test.ts:118` 也在公开链固定该行为。不能把 handler 连续取 symbols/flow 误报成两次 SDK。
- 内部 `new FileAnalysisSession(false, extractor)` 被复用并扩展到 flow：**1→2**。`FileAnalysisSession.ts:127` 替换 extraction promise，`:165` 再调用 symbol backend。当前标准共享装配总是 true，未发现标准宿主用 false 共享此实例，故作为可精简内部状态，不上升为生产 P2。
- 真实冗余是共享 session 所有 symbols 查询也提前生成 flow（`createExtraction` 的 includeCalls=true 路径），以及 flow shape 扫描在 `:161` 和 extractFileFlowFromSource 内各做一次。symbols 需要旧 AST 补充属于明确兼容路径，不能全部删掉。
- flow handler 的 symbols 不是无用副产物：normalize 通过它们生成 exports、caller/callee 端点、source-slice drill-down；删除会实质丢能力。

## 有净收益的最小接口整理

优先沿上一节的真实错误做一个完整的“结构化关系事实”切片，再按真实 SDK 能力决定是否扩大异步 port：

1. 保留当前 string input：text/filePath/language/lineCount；沿同次 AST tree 或经实证完整的 SDK raw extraction 产出紧凑 imports/exports/calls，不让 service 重新读 live file。
2. fileFlow/extract.ts 只保留诊断/语言分支、必要输入预算、事实→现有 DTO 转换、稳定排序/去重。JS 逻辑语句拼接和 require/import/export 语法正则应在替代 producer 覆盖后退休；非 JS 旧 AST 规则保持兼容。
3. FileAnalysisSession 保持 reader/facts identity、clone、失败/取消 evict 和 dispose。区分“基础语法事实已准备”“symbols 已准备”“flow 已准备”的缓存责任；升级需要 calls 时只扩展相关投影，不能重复 SDK symbols。若 SDK 实际一次返回完整 facts，可缓存一次异步 backend Promise 再投影两种结果；如果 SDK 仍只提供 nodes，不应创建一个声称负责完整 flow 的空 facade。
4. 旧 `ProjectContextSymbolExtractor` 和公开 session options 是真实自定义 backend 面，先保持；新增内部完整分析 producer 必须当轮被 SDK/FileAnalysisSession 的真实链消费，不能让调用方面对两套互相兜底的公开接口。
5. reader WeakSet 能力、输入闭包录制/重放必须继续由原生 withProjectContextSession 持有。不能把新 backend 包装成失去 source-reader brand 的任意 executor。
6. 保持 SDK 资源 owner/close 在 shared scope，一次普通调用错误只令该文件明确 unavailable；AbortError 原样传播；callback 原错误和 owner 取消不被 flow 不可用诊断覆盖。不要在 pure extract 函数中启动/关闭进程或写库。

这里不建议直接增加第三套行扫描 parser，也不建议保留 AST/SDK 两份活动图数据库。调用关系的 receiver/owner 修复应保持实际事实证据，不能把 SDK ID 换成 Alembic ref。

## 错误和取消的静态结论

- 原生 session 会串行执行请求，owner/request signal 合并；FileAnalysisSession 在 await 前后检查，pending throw 会 evict，正常投影 clone。已读现有 EndToEnd 异步 failure/abort/retry、并发投影隔离与 reader-aware offline replay 测试，本轮未重跑。
- shared SDK scope 对 AbortError 不作普通 unavailable；对正常 SDK 错误返回当前文件 unavailable，后续健康文件可以重开。结构化 unavailable 是正常诊断结果，会在本 session 缓存，不能与“thrown failure evict”混为一谈。
- `AstAnalyzer.ts:328` 的 callSite pass 错误静默降级，`astFacts.ts` catch 只保留 failed 状态；现阶段没有复现默认输入下触发该异常，故不列已确认缺陷。新 flow producer 应明确分离“已成功但无 calls”和“未完成 calls”，不能靠空数组认证覆盖。
- tree-sitter tree 在 `AstAnalyzer.ts:360` finally 删除：任何新增结构化 facts 必须在此之前完成投影，不能缓存树节点或将节点跨异步 await。

## 正式测试最合适的落点（建议，尚未改动）

| 行为 | 保留/追加入口 |
| --- | --- |
| 七类 imports/exports 真语法与字符串反例 | `test/ProjectContextFileFlow.test.ts` 参数化真实 ProjectContext fixture；同时锁 exports/outflow，不只底层列表长度。现有 block-comment 与 range/ref/source-slice 用例继续保留。 |
| 伪 imports 不可进入持久图 | 现有 `test/SourceGraphIndexer.test.ts` 的真实 SDK declaration/import 场景旁补一个字符串 require 控制，读取实际 DB edges/status。无需新 test 文件或另建图 mock。 |
| receiver 未证明 / nested caller | fileFlow 公开用例同时检查 label、unresolved、ref；保留已有 class-qualified caller 回归（`test/ProjectContextFileFlow.test.ts:34`），不能退回首个同名方法。 |
| 同会话 symbols/flow/module 合用一次 backend | 保留 EndToEnd `:118`；若 cache 拆分，扩展同一场景检查输出隔离、取消后恢复，不复制一组仅计数 mock 测试。 |
| minified/长合法数据行/ReDoS | `ProjectContextFileFlowGuards.test.ts` 的四种实际输入保留，旧实现的具体“第几层防线”命名可随职责调整；不能因为移除 regex 就删掉有真实输入的有界完成断言。 |
| 非 JS 能力 | 保留 Swift 模块 imports、module/refs 等现有 Guards/Multilanguage 用例，不把 JS 迁移的缺口传播为全语言 unavailable。 |
| 序列化闭包、缺输入/取消与失败驱逐 | 复用 EndToEnd 与 Foundation 现有真实 recorder→replay 入口，不能用只 stub analyzeFile 返回空数组的测试替换。 |

本轮没有删除测试建议：需要先完成替代 producer 并证明以上独有断言全部保留，再讨论重复的 parser 细节断言。没有对 SourceGraph query API 提出新要求。
