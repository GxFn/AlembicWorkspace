# 跨文件修复 working diff 独立复核

本阶段只读 Root working diff，未改产品或正式测试、未 build/commit。执行过一个独立 SDK/SQLite 基线对照 probe；收到主代理开始独占 build/check 的通知后停止所有 probe，未继续读取旧 dist。

## 发现及处理

发现一项本批新增 P2：初版 moduleSourceCandidates 把任意最后一段中的点号当成显式输出扩展名，导致 `import './feature.v2'` 无法再连到 `src/feature.v2/index.ts`。

- `candidate-compat.probe.test.ts` / config 在同一真实 fixture 上分别运行稳定 cda3842 dist Indexer 和当前 source Indexer，共用真实 SQLite repository。
- `candidate-compat.red.log`：旧版本边断言通过；新版本为空，1 FAIL。没有 mock 回调/fs 或伪造 AST。
- 主代理已修复并纳入现有 SourceGraphIndexer 正式持久化用例。最新源码只对已知 source/output 扩展严格 exact/substitute，未知后缀保留 exact、追加源码扩展、目录 index 候选。
- 本复核已静态核对该最终 helper 与正式用例；未在 build 窗口重跑旧 dist 对照。主代理报告相关 52/79 项 GREEN，后加 emitted 文件优先级控制随其全量门禁执行。

除这项已处理回归外，指定范围内没有发现新的可确认 P1/P2。

## 兼容与边界证据

- 已知 `.js/.jsx/.mjs/.cjs` 候选均先原文件再允许的源码替代；普通无扩展名继续先文件后 index，扩展顺序来自调用方。helper 不读 fs/tsconfig，不制造项目作用域。
- file-flow 继续做原相对路径/范围检查及 reader 存在性观察；SourceGraph 只在本次已声明 inventory/保留文件组成的 knownPaths 中选择目标。旧 CallGraph resolver 未被这批修复顺带重构。
- import 与 export-from 在单次 normalize 内共用同 specifier 的目标 Promise，读取和取消检查继续在真实 reader 边界；缓存不跨文件/查询。
- 本地 export 不创建模块依赖；带 specifier 的 export-from 保留 exports kind 和原关系 ID，以独立 target file ref 补目标。不会把同名本地函数借给外部 re-export 充当声明。
- module-layers/map 只把真正带 specifier 的 exports 作为依赖，普通公共面导出维持原行为。
- SourceGraph 沿用一条来源文件→目标文件的 imports edge，metadata 标 import/re-export 语法来源；不把多个 re-export bindings 冒充多条文件依赖。现有依赖 edge ID 与 incoming-import 保留规则可直接复用。
- 相同目标内容更新保留模块依赖；删除/恢复、新 emitted 文件出现或消失触发 inventory 集合变化并重解析来源文件。正式用例读取实际四表边，未仅断言 callback 次数。
- detectChangedFiles 现在总是按与索引时相同的 UTF-8 text hash 判定，修复 size/mtime 相同的内容漂移；metadata-only touch 仍 noop。最终节点与存储 hash 仍由 parseInventoryFile 同一次 text 产生，没有把 freshness 扫描 hash 贴到另一次解析的节点上。
- freshness 扫描和后续 parsing 仍是 live 读取的不同阶段；这项修复不是全文件原子快照或完整输入闭包，报告没有扩大该能力声明。
- SDK SourceGraph projection 升至 v2，CodeGraph normalizer 升至 file-analysis-v3，旧 generation/缓存身份不能静默沿用新依赖投影。

## 验证边界

读取了主代理 `cross-file-green-first.log` 的 4 文件 / 52 PASS 原始输出，以及最终源码与新持久测试；最终组合结果由主代理负责，本复核未冒称独立执行其全量门禁。全部新增 probe/材料只在 ledger 和临时 fixture，原功能与旧公开类未删除。

最终收束：主代理报告全量 check 为 2496 PASS / 1 原有 skip，boundary/lint/build 全通过，包含 dotted-directory 与 emitted mjs/cjs 出现/删除的优先级控制。本复核无剩余 P1/P2；当前新 dist 不再作为 cda3842 旧基线使用。未追加测试或构建。
