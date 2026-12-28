# Core 跨文件逻辑与索引边界只读审查

基线 Core `main@cda3842`，当前 dist 经主代理确认稳定。没有修改产品、正式测试、AGENTS 或状态，没有 build/commit。只写本目录探针/日志；真实临时项目、SQLite 和 SDK runtime 均在 probe finally 中关闭/删除。

## 结论

收束为 **3 项实证 P2**：NodeNext 路径规则跨层不一致、export-from 依赖链没有投影到索引/模块边界、same-size/mtime 内容变化未触发追赶。前两项是本轮 CodeGraph 跨文件接入必须考虑的真实链路缺口；第三项是已有 SourceGraph 版本判定缺口，本轮不能声称靠 engine/config identity 已解决内容版本一致性。

旧 CallGraph 管线已读，但没有继续扩大其遗留修复，也没有把当前 SourceGraph 宣称为完整调用图。

## 实际审查范围

| 文件 | 阅读深度、真实职责 |
| --- | --- |
| `src/core/analysis/CallGraphAnalyzer.ts` | 全文 421 行。AST project summary→符号表/路径解析/调用边/推断数据流；全量、增量受影响文件选择、分层预算/timeout。 |
| `src/core/analysis/CallEdgeResolver.ts` | 全文 476 行。this/import/local/global/CHA/RTA/DI 的启发式边解析；自身不读取源码版本。 |
| `src/core/analysis/SymbolTableBuilder.ts` | 全文 205 行。`file::qualifiedName` Map，导出名/ImportRecord/实例化类/字段类型；不是 SDK 持久图。 |
| `src/core/analysis/ImportPathResolver.ts` | 相关完整解析路径：fileIndex、tsconfig 同步读取、相对/alias/bare specifier、共享 NodeNext lookup。 |
| `src/service/source-graph/SourceGraphFileAnalyzer.ts` | 当前 parseInventoryFile、SDK projection、imports→edges、相对路径 resolver 重点逐段重读；旧非 JS/regex helper 复用既有审查，不声称本轮全文件重审。 |
| `SourceGraphIndexer.ts` | 当前 full/incremental、身份门禁、inventory、SDK owner、整代发布与 freshness/content 检查重点读取。 |
| `SourceGraphQueryService.ts` | snapshot/context、关系与结果预算、正文读取 hash/realpath 保护重点读取，未全面重审排名函数。 |
| `fileFlow/normalize.ts`、`moduleLayers/moduleLayers.ts` | 对 export-from 端点投影、模块关系过滤、reader/path resolver 的必要跟踪。 |

## 真实调用与能力边界

- Main `Alembic/lib/recipe-pipeline/generate/execution/AiDimensionPreparation.ts:176` 实际创建 SourceGraphLifecycleService；`:179` 调 catchUpOnStartup，传 controlRoot/projectScopeDescriptor、CodeGraph dataRoot、session signal。它是生产准备链，不是仅测试里的使用。
- Core `SourceGraphService.ts:44` / `:48` 委托 Indexer；`:62` 起的查询委托读四表 generation。
- 当前 `SourceGraphFileAnalyzer.ts:155` 仍用 SDK **symbols** 和 Core 模块语法 imports；`:197` 写入的都是文件级 imports edge。没有把跨文件调用点接入 SourceGraph durable calls，QueryService 能读 callers/callees 不等于当前 producer 已产出完整调用图。
- 在 Main/Plugin `lib/**/*.ts` 对 CallGraphAnalyzer/SymbolTableBuilder/CallEdgeResolver 的扫描中，没有找到当前生产实例化；公开保留入口在 `src/test-fixtures.ts:47`，现有 Core/Plugin 测试真实消费。Main preparation 的 callGraphResult 仍是 null。该证据仅说明不能拿旧管线当作已接通新默认链，也不能因此删除这些公开能力或测试。

## 可重跑 probe

从 Core 仓库使用 Node >=22：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-cross-file-2026-09-26/core-index-boundary-probe.mjs
```

本次运行 Node `v22.23.2`，退出码 **1**，表示 3 条所需不变量均失败。脚本使用真实 ProjectContext、SDK SourceGraphIndexer/Lifecycle、SQLite repository；没有构造假的 callSites/回调或替换 fs。

- 代码：`core-index-boundary-probe.mjs`。
- 原始结果：`core-index-boundary-probe.red.json`。
- 完整输出：`core-index-boundary-probe.red.log`。
- 复验可给第一个参数指定新 JSON 文件，保留原 RED。

## P2-1：file-flow 与 SourceGraph 的 NodeNext 路径结果不同

真实 fixture 同时包含 main.ts、esm.mts、common.cts、control.ts，main 导入 `./esm.mjs`、`./common.cjs`、`./control.js`。

观察：

- 公开 file-flow 正确得到 `src/esm.mts`、`src/common.cts`、`src/control.ts` 三个目标。
- SDK SourceGraph 四个文件都已索引，却只持久化 control.ts 一条 imports 边，fresh、无诊断。

根因：`SourceGraphFileAnalyzer.ts:568` 共用 ImportPathResolver.resolveIndexedFile；该方法 `ImportPathResolver.ts:195` 只支持 `.js→无扩展名索引中的.ts/.tsx`。相对而言 file-flow 自有 `normalize.ts` 候选表已支持 `.mjs→.mts`、`.cjs→.cts`。

最小完整方向：把**已有**精确扩展名 fallback 规则收敛到共同 leaf/已有 resolver，由真实 file-flow、SourceGraph、旧 import resolver 消费，避免再复制第三套策略。真实 emitted 文件必须优先；只有其不存在才选匹配源码扩展名。保留现有 `.js→.ts/.tsx` 冲突顺序和旧普通无扩展名查找顺序。不要让所有显式扩展名先追加任意扩展名来掩盖错误。

验收：现有 SourceGraphIndexer/公开 file-flow 同一真实 fixture 结果一致；加真实 .mjs/.cjs 文件时优先命中 emitted；目标删除/恢复后的增量边随之变化；当前 `.js` 控制用例继续通过。

此项是本轮必要修复：上一阶段已经实际启用 SDK 的 .mts/.cts 输入支持，不能只增加文件库存而丢对应模块依赖。

## P2-2：export-from 只显示文案，没有进入模块依赖链

真实 fixture：`src/api/barrel.ts` 通过 named re-export 和 export-star 指向 domain/helper.ts、domain/star.ts，main.ts import barrel。

观察：

- file-flow 有两条 exports outflow，但 target 只有 `../domain/helper` / `../domain/star` label，没有目标 filePath。
- 公开 module-layers(modulePath='src/api') boundaryCrossings=[]，没有 errors。
- 实际 DB 只有 main→barrel，缺 barrel→两个 domain 目标；generation fresh、无诊断。
- helper 的现有单跳 impact 只返回 helper。这里仅用已有直接关联查询证明边确实缺失，未要求 query 新增跨图能力。

三个断点：

1. `fileFlow/normalize.ts:166` 的 export relation 是同步标签投影，没有像 imports 一样通过 reader 证明目标文件。
2. `moduleLayers/moduleLayers.ts:364` 明确只接受 imports/calls，忽略 exports；单独打开此过滤仍不够，因为目标尚无 filePath。
3. `SourceGraphFileAnalyzer.ts:187` 只迭代 flow.imports；新的 AST module facts 已有 exports.specifier，但没有进入 durable 模块依赖投影。

最小完整方向：只对 **带 specifier 的 re-export** 复用现有 reader-aware/path-bounded 目标解析；本地 `export {local}` 保持公共面关系，不虚构跨文件依赖。模块层消费有确切目标的 re-export；SourceGraph 从同一模块事实写入有真实语法 provenance 的依赖边。现有 kind/ID 是兼容面，应明确选择和测试，不能把所有 exports 无条件改名成 imports，也不能只补 UI label。

跨文件调用经 barrel 解析时还必须保留 `local/exportedName/specifier` 映射，不能只沿裸 symbol 名或 SDK id 走全局搜索。链循环、目标缺失或多候选应保持未解析/诊断；这是所需事实边界，不是本报告发明通用 API。

验收：named/export-star/namespace re-export 的实际 ProjectContext→module-layers→SQLite 目标保持一致；delete/rename 后相关边和 refs 重新解析；同文件普通 export 的 ref/排序不变；无相对文件的 package re-export 保留外部/未解析语义。

此项是本轮必要修复：否则跨文件 calls 经过常见 barrel 模块时，解析器和索引拿到的模块关系本身就不完整。

## P2-3：same-size/mtime 内容变化仍 fresh-noop

真实文件先以固定真实 mtime 建 SDK generation，内容为 `export function alpha()`；随后写成同长度 `omega()`，再恢复原 mtime。probe 明确断言实际 SHA-256 不同、size 和截断 mtime 与已索引值相等。

观察：

- catchUpOnStartup 返回 fresh-noop/fresh，无新 generation。
- DB 仍保留 alpha。
- 不取正文的历史 generation 查询仍带 snapshot 的 fresh 状态；取正文的查询正确发现 hash mismatch 并降 stale。这是现有保护的范围，不把它另报为 query API 缺陷。

根因 `SourceGraphIndexer.ts:553`：只有 size 或 mtime 不同时才读取 hash。engine/config identity 是独立维度，不能证明源文本仍是已索引版本。

最小方向：在声称 live freshness / 决定保留 generation 的入口证明实际 contentHash；本次已读字节可在同一次受控分析范围内复用，避免 freshness 与随后 parsing 再读两版。相同 hash 无需重新解析，内容变化才进入现有增量。不要用新的“强制可信 stat”flag 绕过检查，也不要在查询中暗改历史 snapshot。

验收：startup 和不带 changedFiles hint 的 incremental 都能发现恢复 mtime 的真实编辑；unchanged bytes 仍 noop；读取失败/取消不发布新 generation。已有显式 changedFiles hint 路线可能强制重解析，是有限缓解，不能补上 Main startup 的无 hint 入口。

此项源自原索引优化，**不是 SDK 导致的新回归**。若本轮目标声称跨文件事实绑定当前源码版本，它必须处理；若本轮先只修模块解析，应明确保留为已知版本缺口，不宣称输入闭包已延伸至这条 live 索引路径。

## 增量/持久化已正确的部分，应保留

- Indexer `:84` identity 不匹配整代重建；老 metadata 缺完整配置不能继承。
- `:118` 文件集合增加/删除时重新解析未改 JS/TS importer；`：142` 保留未变文件，`:150` 使用不分页的完整 edges。
- retained parse gaps 继续变成诊断（`:248`），不会仅因本轮没有改它们就伪 fresh。
- SDK scope 完全关闭后再进 repository（`:224`→`:247`→`:281`）；提交前仍检查取消，四表替换使用现有同步事务。没有建议新增异步“事务”或第二活动图数据库。
- QueryService `:1091` 的 realpath/contentHash 正文保护继续保留；本轮不改其选择器、全图/排名预算或未知能力声明。

## 旧 CallGraph 的迁移观察（未立为本轮修复）

全文可见的保留边界：

- SymbolTableBuilder `:115` 保留真实 ImportRecord，否则 String 化；导入元数据目前主要是 local symbols/namespace alias，缺完整 importedName→localName 对照。
- CallEdgeResolver `:179` 把 local alias 映射到文件，`:279` 却在目标文件用 local 名查声明；`:314` 同文件裸名与`:332` 全局唯一 fallback 带有旧启发式语义。
- SymbolTableBuilder `:155` 从截断 export text 再做名解析；现在 core ModuleSyntaxCollector 已有真实 AST export local/exportedName，可以作为新跨文件链的事实来源，不能反过来把它退化成旧文本猜测。
- declarations 的 `file::qualifiedName` Map、bare className 的 property/CHA 索引，以及 analyzeIncremental 只返回当前受影响文件边，都不是“整图完整、删除已回收”的证明。新持久调用边设计需明确 generation 所有权；不能把一份增量局部结果直接当成全图替换。

这些是源码明确的消费/兼容风险，本轮未额外 probe 或实施其修复。旧类、public test-fixtures exports 和现有 tests 应保留，直到实际替代调用链、输出、持久化与验证完整。

## 交接

最小优先顺序：共享 NodeNext 规则 → re-export 目标/依赖投影 → 源文本版本证明。不要从这份观察顺势重构所有旧 CallGraph 逻辑或删除能力。

最终只读 `git diff --check` 通过，产品工作树未被本片修改。主代理决定实施范围并独占 build/commit；本片没有交付 hash 是因为只授权 review/probe。
