# 主线分析正确性修复与 CodeGraph SDK 验证

用户授权继续在 main 开发，并建议对大改保留旧代码参考。本批没有新建分支/worktree，没有 push、vendor/release 快照更新、外层产品修改或正式 CodeGraph 依赖变更。Core 工作区已干净。

## 提交

| 提交 | 内容 |
| --- | --- |
| `9c9dda7` | fix(discovery): isolate mutable discoverers per repository query |
| `21eec28` | fix(project-context): verify source reads and surface directory failures |
| `d833d03` | fix(project-context): retain ambiguous module ownership |
| `03714b4` | fix(source-graph): preserve complete generations and verify source freshness |

完整 hash 与四仓最终状态见 [final-state.json](final-state.json)。全部产品变更在 AlembicCore/main。Main/Plugin 继续使用 file:../AlembicCore，并已针对同一 dist 构建产物验证。

## 已完成的修复

| Review ID | 改动与行为 | 验证依据 |
| --- | --- | --- |
| D-1 | 内置发现器每次 repo 会话独立实例；旧扩展按实例串行，涵盖投影、取消、异常与未结束 detector 收尾 | 真实 A/B 请求交错 RED→GREEN；[详细审查](discovery-isolation.md) |
| PC-1（源码读取切片） | 共用 source loader 的七类文件/聚合查询记录原始字节 hash；capture 对照冻结 inventory，拒绝实际读到变化后还原的 ABA 版本 | Foundation 中实际 NodePorts+ProjectContext+FS 的 slice/module/map，以及多版本同请求、UTF-8/CRLF 回归 |
| PC-2 | 文件/名称多候选归属保持歧义及候选 refs；不生成任意确定边，不污染环、层级、热点与外部包统计 | 文件共享/同名模块真实 map；内部汇总换序及多候选集合排序 RED→GREEN |
| PC-3 | 目录读取失败保留路径/系统码及 severity:error，不当成空子树或 advisory | 整个目录、局部子树 EACCES 实际FS边界回归 |
| SG-1 | 全量/增量内部读取完整 generation；保留公开分页默认50、上限500 | 501边 full→no-change/body-change incremental 守恒及跨generation隔离 |
| SG-2 | 未重解析文件的 partial/failed/skipped 及诊断沿代际继承；修复或删除后解除 | 4种解析缺口、正常文件变更、修复/删除回归 |
| SG-3 | 相对导入复用 ImportPathResolver 的 NodeNext .js→TS/TSX 替换规则 | 精确.js优先、原extensionless顺序及新增/删除目标重解算 |
| SG-4 | 实时正文按索引hash核验，query内复用已核验文本；漂移/无法核验则降级并清正文，旧querySymbols透传 | 真实文件改写/删除、后续召回漂移、状态保序与wrapper回归 |
| SG-5 | 显式目标关系先定位后应用预算，无关边不挤掉目标边 | SQLite真实关联边，node/callers/callees/impact/affectedTests/validationPlan 回归 |

未创建新的产品测试文件；必要回归整合到7个已有测试文件。删除吞掉目录错误的helper，合并重复的发现检测与导入后缀解析逻辑。没有删除仍被消费的 AST/Guard/分析能力，也没有降低既有关键断言；一个Repository fixture改用真实文件及hash，保持原无诊断断言。

## 整体验证

环境为 Node v22.23.2。先完成Core唯一一次组合构建检查，再并行执行只读的外层类型检查和相关测试；没有并发清理共享Core dist。

| 命令 | 结果 | 日志 |
| --- | --- | --- |
| Core `npm run check` | exit 0；197套通过/1套既有skip，2304项通过/1项skip；build、public API、layer、consumer import、scope、smoke、预算、边界、命名、lint等均通过 | [core-check.log](core-check.log) |
| Main `npm run typecheck` | exit 0 | [main-typecheck.log](main-typecheck.log) |
| Main `npm run test -- test/unit/ProjectContextCertifiedAdapters.test.ts test/unit/ProjectContextConsumerFacts.test.ts test/unit/ProjectContextWorkflowFacts.test.ts` | 3套34项通过 | [main-context-tests.log](main-context-tests.log) |
| Plugin `npm run typecheck` | exit 0 | [plugin-typecheck.log](plugin-typecheck.log) |
| Plugin 项目事实、BuildSession、GraphTool、ScopeParity、DirectSwitch、EmptyStartLoadedEntrypoint 六套 | 61项通过，含实际捕获、artifact重开、五消费方及fresh manager | [plugin-context-tests.log](plugin-context-tests.log) |
| `git diff --check` 与各次 staged diff 检查 | 通过；提交后Core无未提交变更 | final-state.json / 本记录 |

完整命令与退出码见 [checks.jsonl](checks.jsonl)，各项RED/GREEN另保留于本目录及 sourcegraph-checks/；Core四个要求保留的Boundary/Package套件都在全量验证范围内。未宣称Main/Plugin全量suite通过，只声明上述必要消费测试及类型检查。

## 旧项目参考与 SDK

四仓基于本批起始已提交HEAD创建只读 git archive，位于 workspace/.codex-reference/code-analysis-2026-09-21/。所有常规文件/目录均去掉写权限，不作为开发checkout。HEAD、路径和当时working-tree状态见 [reference-manifest.json](reference-manifest.json)。参考副本不含未提交变更；原工作树未被覆盖。Agent由其它任务独立从447b625推进到0ed81494，本任务未修改/提交Agent代码。

[CodeGraph SDK 实测记录](codegraph-sdk-findings.md)：官方1.6.0与darwin-arm64平台包在临时目录锁定安装。TS/TSX/JS/Swift/ObjC/ObjC++六个小样本均使用输入文本B而非磁盘A；重复同路径输入C更新提取结果；未持久化图facts，正常close退出。原生ESM的直接命名导出CodeGraph不存在，公开根default.CodeGraph可用并通过NodeNext类型检查。完整脚本、输出与lockfile均已归档。

这不是正式CodeGraph接入，也不是性能、取消、全部语法成员/调用边准确率或全图索引验收。

## 下游使用与剩余工作

- 无需新增Main/Plugin接线；现有Node host port包装已保留sourceFileReads且真实消费验证通过。自定义实现须保留读取收据和execution context；旧无收据port不自动获得新的保证。
- 公开细节见 Core 的 docs/project-analysis-boundaries.md。短ref hash、旧artifact读取、exports、唯一owner排序、分页上限及既有关系类型/一跳语义保持兼容。
- PC-1完整解决仍需R1输入闭包：repo/discovery直接源码及manifest读取、目录/存在性、导入解析、accepted scope/config和preference。当前修复不得宣称全部事实完全冻结，也不自动重试。此项是原CodeGraph迁移方案中已授权的下一实施阶段。
- SG-5修复显式目标操作；search/explore连通性排名仍用原采样策略。SG-4核验实际读取正文，不等同重新扫描整个图。上述边界已写入产品文档。
- 前序Agent A-1/A-2复现未在本批修复；不扩大为Agent/provider重写。需要在后续必要结果消费接线上处理并单独验证。
- 下一批按已接受方案：统一可注入分析会话和支持输入捕获，再将固定CodeGraph SDK接入实际file-symbols→certified→Plugin消费链，绑定真实engine/config身份并验证worker取消/资源回收。之后才迁移更广图索引与删除已替代旧能力。
