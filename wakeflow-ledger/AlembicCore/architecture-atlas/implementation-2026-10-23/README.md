# Core Atlas 0.2 交付记录

日期：2026-10-23。用户确认的[P1–P4计划](../planning/2026-10-23/README.md)已完成，范围仅限AlembicCore架构图谱。AlembicAgent未改动，未创建跨窗派发或控制器回填。

Atlas版本：**0.2.0**。提交：**6ea8203e9019ff0eaad105908a67b18397f1092b**，分支`main`，未推送。提交同时收录此前尚未跟踪的Atlas成果：117个Atlas文件及两个根README导航，共119个文件。没有提交node_modules、构建产物或原有`AlembicCore`自指symlink。

Core源码依据仍为`35302912ac2efaa6a1bc65fdc112a16da75d845f`，产品库存摘要`703639bb9783aa465b86cfa42f5ae666b0e1efac84c0c37f225f6dcc9a7b9f45`。Atlas提交身份、Core源码身份、实际运行回执身份分别保存，未因提交文档而刷新旧来源或原审阅日期。

## 已交付行为

| 计划 | 结果 | 主要入口 |
| --- | --- | --- |
| P1 内容关联与精确导航 | 119个稳定模块ID、116项失败记录、显式图/边/API/步骤引用；ID精确搜索、旧标题别名、API精确深链；J01模块/边/对象可返回原步骤 | [阅读器说明](../../../../AlembicCore/alembic-core-architecture-atlas/README.md)、[J01](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j01.md) |
| P2 跨专题架构与恢复深化 | J01–J04共32步骤、八个对象；09/15新增compiler、population、cluster、induction、falsification等九个模块、十三个失败条目、三张图；恢复检查顺序与停止条件明确 | [J02](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j02.md)、[J03](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j03.md)、[J04](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j04.md)、[语义复核](semantic-review.md) |
| P3 有范围的运行证据 | 五组39个选定外层case真实通过；V01文件hash/同ID同步，V02取消与重建，V03工件/租约中断，V04WAL恢复，V05离线durable验证；raw材料与生产源/harness/环境绑定 | [证据入口](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/README.md)、[验证记录](validation/README.md) |
| P4 维护与版本闭环 | 追加文件复审消费到当前库存；影响页关联模块/失败/对象/旅程/运行证据；真实临时文件系统演练；无源/ledger/消费者副本构建阅读；提交完成 | [复审记录索引](../../../../AlembicCore/alembic-core-architecture-atlas/reviews/records.json)、[维护演练](validation/maintenance-cycle.json)、[独立构建](validation/portable-check.json) |

当前总量：17专题、119功能单元、116失败情形、70图（53手工复核图、17依赖图），手工关系289条；944项库存、665项唯一主归属、68条exports规则。原17专题均保持L3，不将五个场景的运行结果扩展成全库L4。

## 验证与审阅

`npm run check`完整通过：48项Atlas测试、格式、类型、库存、结构、当前来源、运行材料、渲染回执、阅读回执、产品隔离、独立构建及构建资源检查。`check:provenance`核对八份原始材料匹配。70张图实际渲染，三个视口有30项交互观察；维护fixture14项观察通过，49项派生文件无变化刷新保持字节及mtime。

Core四项边界测试文件共24个case通过；五组恢复/合同场景共39个外层case通过。完整命令、报告、环境与范围见[验证清单](validation/README.md)。本轮没有重新运行全量产品测试，旧2605 pass/1 skip仍是历史基线。产品源码、根package/exports/依赖/tsconfig、产品测试和vendor均未修改；Atlas不进入Core发布包，因此没有为本次文档工具变化运行产品构建。暂存范围审计与`git diff --cached --check`通过。

自审按严重程度记录于[自审材料](self-review.md)。修复了证据假通过风险、追加复审歧义、引用误归属、book读取白名单遗漏及手机长词溢出。最终三个阅读标签console error为空。提交后再核对库存、当前来源、阅读、运行证据与产品隔离，结果保存于[提交后核验](validation/post-commit-checks.json)。

## 保留风险与接入建议

- R01–R11仍为已观察、未修复的产品问题。治理核验仍为`config-authority/precondition-failed`，本窗口未修复、绕过或声明工作区已通过。
- V05由父case断言两个fresh-process检查，未另存子进程完整日志，不证明模型、Agent外层或公开发布链质量。
- 运行证据保守绑定完整Core库存；后续Core变化可能要求全部样本重验。首次依赖安装、离线安装和全量性能不是本次验收范围。
- 独立浏览器显示生成时的快照。原始ledger不可达时不能在新位置重新签发来源/运行通过，但保存的内容可正常构建和阅读。

下游使用本目录文档或在Atlas目录执行`npm ci`、`npm run dev`；无需更新Core消费包、vendor指针或发布快照。Agent窗口可以只读参考稳定ID、旅程和证据模型，自行决定其项目实现。

原计划内的后续动作是日常维护：遇到真实Core变更，先评估影响，再阅读与追加复审，按变化重验场景和浏览器，最后刷新派生材料。产品风险修复、更多运行样本、Agent平台化与远程发布是独立后续范围，不因本次交付自动启动。
