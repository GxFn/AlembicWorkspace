# Atlas 逐文件保留与排除清单

日期：2026-10-29。入口版本d7405d7，131个tracked文件、10,297,924字节。每项按实际消费者判断；源码人工逐文件阅读，较大JSON与正典内容按结构/来源/投影核验，不宣称本轮重新逐字评审全部Core业务。

本轮新增`MAINTAINING.md`属于正式维护说明；三份历史spec移出后，当前长期文件集合为129份。原ledger记录及manifest不变。

## root

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [.gitignore](../../../../AlembicCore/alembic-core-architecture-atlas/.gitignore) · 84 B | 依赖、构建、本机环境、锁与临时文件边界 | Git工作树/独立复制目录 | 保留提交 |
| [AGENTS.md](../../../../AlembicCore/alembic-core-architecture-atlas/AGENTS.md) · 2409 B | Atlas局部权威、维护和证据规则 | 维护者/Agent | 保留提交 |
| [README.md](../../../../AlembicCore/alembic-core-architecture-atlas/README.md) · 11762 B | 启动、阅读路线和维护入口 | 读者/维护者；portable副本 | 保留提交 |
| [biome.json](../../../../AlembicCore/alembic-core-architecture-atlas/biome.json) · 461 B | 源码/脚本/测试/probe格式范围，lint未启用 | format/format:check | 保留提交 |
| [index.html](../../../../AlembicCore/alembic-core-architecture-atlas/index.html) · 315 B | app挂载点和ESM入口 | 浏览器/Vite | 保留提交 |
| [package-lock.json](../../../../AlembicCore/alembic-core-architecture-atlas/package-lock.json) · 80131 B | 安装解析锁；无本机file/link源 | npm ci/身份计算 | 保留提交 |
| [package.json](../../../../AlembicCore/alembic-core-architecture-atlas/package.json) · 2061 B | private工程、精确依赖、命令和Node边界 | npm/Vite/维护脚本 | 保留提交 |
| [site.config.ts](../../../../AlembicCore/alembic-core-architecture-atlas/site.config.ts) · 391 B | 站点标题；其他字段当前未消费 | main.ts/readerIdentity | 保留提交 |
| [tsconfig.json](../../../../AlembicCore/alembic-core-architecture-atlas/tsconfig.json) · 341 B | 阅读器与schema strict noEmit | typecheck/Vite | 保留提交 |
| [vite.config.ts](../../../../AlembicCore/alembic-core-architecture-atlas/vite.config.ts) · 536 B | 相对base、数据插件、本地端口和输出目录 | Vite dev/build/preview | 保留提交 |

## data

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [data/book-index.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/book-index.json) · 2554843 B | 派生书籍/引用/case快照 | book生成；book页面/搜索/影响 | 保留提交 |
| [data/documents.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/documents.json) · 949257 B | 派生专题正典与正文快照 | atlas生成；topic/search | 保留提交 |
| [data/import-graph.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/import-graph.json) · 1644461 B | 静态导入边快照 | analysis/atlas；F0/影响 | 保留提交 |
| [data/known-risks.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/known-risks.json) · 2948 B | 人工风险登记 | 人工维护；review-summary/历史 | 保留提交 |
| [data/product-boundary.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/product-boundary.json) · 13401 B | 产品隔离基线 | 受控维护；isolation | 保留提交 |
| [data/provenance-inputs.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/provenance-inputs.json) · 1257 B | 固定原始材料摘要 | 人工确认；provenance/原审阅读取 | 保留提交 |
| [data/public-api.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/public-api.json) · 1515234 B | exports政策与公开绑定快照 | analysis/atlas；API/搜索 | 保留提交 |
| [data/reader-receipt.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/reader-receipt.json) · 8908 B | 实际交互观察回执 | 人工真实操作；check:reader | 保留提交 |
| [data/render-receipt.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/render-receipt.json) · 22245 B | 实际SVG观察回执 | 显式浏览器；check:render | 保留提交 |
| [data/review-summary.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/review-summary.json) · 6180 B | 原记录与追加历史的派生摘要 | inventory；历史页/readerIdentity | 保留提交 |
| [data/source-inventory.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/source-inventory.json) · 522667 B | 路径/摘要/归属/阅读状态快照 | inventory；文件页/身份 | 保留提交 |
| [data/source-symbols.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/source-symbols.json) · 688074 B | 文件声明索引 | analysis/atlas；搜索 | 保留提交 |
| [data/tool-versions.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/tool-versions.json) · 212 B | 工具版本快照 | inventory/版本复核/readerIdentity | 保留提交 |
| [data/topic-index.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/topic-index.json) · 7413 B | 专题导航与归属计数 | inventory；bootstrap | 保留提交 |
| [data/topic-ownership.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/topic-ownership.json) · 90295 B | 文件唯一主归属正典 | 人工确认；inventory/structure | 保留提交 |
| [data/validation-summary.json](../../../../AlembicCore/alembic-core-architecture-atlas/data/validation-summary.json) · 2821 B | 来源与内容计数/版本观测 | inventory；bootstrap/readerIdentity | 保留提交 |

## evidence

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [evidence/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/README.md) · 51839 B | 可移植Git运行证据阅读稿 | book生成及一致性检查/读者 | 保留提交 |
| [evidence/runs/V01.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V01.json) · 9994 B | V01便携运行回执：22 case / 1观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V02.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V02.json) · 5795 B | V02便携运行回执：6 case / 1观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V03.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V03.json) · 4720 B | V03便携运行回执：4 case / 0观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V04.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V04.json) · 4174 B | V04便携运行回执：3 case / 0观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V05.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V05.json) · 4936 B | V05便携运行回执：4 case / 0观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V06.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V06.json) · 8163 B | V06便携运行回执：9 case / 2观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V07.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V07.json) · 10078 B | V07便携运行回执：4 case / 3观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V08.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V08.json) · 6468 B | V08便携运行回执：7 case / 0观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/runs/V09.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/runs/V09.json) · 6630 B | V09便携运行回执：3 case / 1观察 | 显式runner生产；原材料复验/book | 保留提交 |
| [evidence/scenarios.json](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/scenarios.json) · 73163 B | 选定测试身份、fault/action/claim正典 | runner/book/structure | 保留提交 |

## journeys

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [journeys/j01.md](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j01.md) · 31660 B | J01 一次知识从提交到可查询；8步骤 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [journeys/j02.md](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j02.md) · 35485 B | J02 从源码读取到关系证据与认证工件；8步骤 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [journeys/j03.md](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j03.md) · 27417 B | J03 从认证规划输入到事实、机制与归纳反证回执；8步骤 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [journeys/j04.md](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j04.md) · 33910 B | J04 从独立评审到准入、prepared写入与公开Serving合同；8步骤 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [journeys/j05.md](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j05.md) · 13386 B | J05 知识删除与部分完成后的恢复；4步骤 | 正典→data与Git生成区→阅读器 | 保留提交 |

## maps

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [maps/00-diagram-standard.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/00-diagram-standard.md) · 2644 B | 图、身份、深度和证据约定 | 内容维护者 | 保留提交 |
| [maps/01-file-index.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/01-file-index.md) · 78724 B | 944产品文件的阅读投影 | atlas/projections生成；Git读者 | 保留提交 |
| [maps/01-overall-package-boundaries/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/01-overall-package-boundaries/README.md) · 51560 B | 01 总体、公开包与宿主边界；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/02-diagram-register.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/02-diagram-register.md) · 9629 B | 74图的登记与计数 | atlas/projections生成；Git读者 | 保留提交 |
| [maps/02-workspace-config-io/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/02-workspace-config-io/README.md) · 46170 B | 02 工作区、配置与 IO；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/03-database-and-repositories/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/03-database-and-repositories/README.md) · 59385 B | 03 数据库与仓储；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/04-syntax-facts-linking/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/04-syntax-facts-linking/README.md) · 57868 B | 04 语法、文件事实与链接；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/05-discovery-and-intelligence/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/05-discovery-and-intelligence/README.md) · 57355 B | 05 发现、框架与架构信号；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/06-project-context/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/06-project-context/README.md) · 80243 B | 06 项目上下文：从范围导航到冻结读取；8模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/07-source-graph/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/07-source-graph/README.md) · 97098 B | 07 源码图：代际构建、关系查询与新鲜度；8模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/08-certified-project-facts/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/08-certified-project-facts/README.md) · 84428 B | 08 认证项目事实；7模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/09-planning-host-workflows/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/09-planning-host-workflows/README.md) · 107096 B | 09 计划、宿主任务与可恢复工作流；9模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/10-knowledge-authoring-persistence/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/10-knowledge-authoring-persistence/README.md) · 140542 B | 10 知识创作与持久化；6模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/11-retrieval-recipe-context/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/11-retrieval-recipe-context/README.md) · 47652 B | 11 检索与RecipeContext；4模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/12-vector-generations/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/12-vector-generations/README.md) · 57397 B | 12 向量与代际；6模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/13-guard-feedback/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/13-guard-feedback/README.md) · 41855 B | 13 Guard与反馈；4模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/14-sustain-proposals/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/14-sustain-proposals/README.md) · 55276 B | 14 维护与提案；5模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/15-strict-production-authority/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/15-strict-production-authority/README.md) · 305412 B | 15 严格生产：事实分母、评审授权与发布恢复；17模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/16-runtime-events-lifecycle/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/16-runtime-events-lifecycle/README.md) · 47117 B | 16 运行时契约与观测；6模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/17-contracts-tooling-verification/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/17-contracts-tooling-verification/README.md) · 51235 B | 17 契约、工具与验证；6模块 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [maps/README.md](../../../../AlembicCore/alembic-core-architecture-atlas/maps/README.md) · 2532 B | 专题总导航 | Git读者 | 保留提交 |

## objects

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [objects/o01.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o01.md) · 7353 B | O01 知识实体、Markdown 真相与 DB 投影；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o02.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o02.md) · 5660 B | O02 SourceGraph 代际与源码 ref；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o03.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o03.md) · 6021 B | O03 认证 artifact、chunks 与 certification binding；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o04.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o04.md) · 4816 B | O04 Preparation 与 run lease；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o05.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o05.md) · 3763 B | O05 CompiledColdStartPlanV2：计划、完整分母与执行投影；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o06.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o06.md) · 4889 B | O06 ObservationPopulation 与 KnowledgeClusterSet 的版本谱系；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o07.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o07.md) · 5626 B | O07 V5 durable attestation 与被消费的知识处置 review；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o08.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o08.md) · 5975 B | O08 PreparedRecipePersistence 与逐段持久/Serving绑定；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |
| [objects/o09.md](../../../../AlembicCore/alembic-core-architecture-atlas/objects/o09.md) · 3996 B | O09 Private revision checkpoint：主文件hash与当前上下文；对象身份/阶段 | 正典→data与Git生成区→阅读器 | 保留提交 |

## probes

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [probes/observation.ts](../../../../AlembicCore/alembic-core-architecture-atlas/probes/observation.ts) · 946 B | 限制观察输出到.build/runs | persistence-recovery probe | 保留提交 |
| [probes/persistence-recovery.test.ts](../../../../AlembicCore/alembic-core-architecture-atlas/probes/persistence-recovery.test.ts) · 19181 B | V06/V07/V09真实存储/边界观察 | 显式Core Vitest runner | 保留提交 |
| [probes/recovery.test.ts](../../../../AlembicCore/alembic-core-architecture-atlas/probes/recovery.test.ts) · 6604 B | V01/V02真实隔离恢复probe | 显式Core Vitest runner | 保留提交 |
| [probes/tsconfig.json](../../../../AlembicCore/alembic-core-architecture-atlas/probes/tsconfig.json) · 173 B | Core类型依赖上的probe noEmit | typecheck:probes | 保留提交 |
| [probes/vitest.config.ts](../../../../AlembicCore/alembic-core-architecture-atlas/probes/vitest.config.ts) · 541 B | 只扩大显式运行的测试发现范围 | run-evidence/独立probe命令 | 保留提交 |

## reviews

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| `reviews/output-budget-review.json` · 899 B | 已发布复审输入；与原件逐字节相同 | 自动链不消费；原ledger与records.json已保存 | 移出重复副本；[原件](../reviews/2026-10-23/files/file-review-20261023-output-budget.json) |
| `reviews/readme-en-review.json` · 848 B | 已发布复审输入；与原件逐字节相同 | 自动链不消费；原ledger与records.json已保存 | 移出重复副本；[原件](../reviews/2026-10-23/files/file-review-20261023-readme-en.json) |
| `reviews/readme-zh-review.json` · 854 B | 已发布复审输入；与原件逐字节相同 | 自动链不消费；原ledger与records.json已保存 | 移出重复副本；[原件](../reviews/2026-10-23/files/file-review-20261023-readme-zh.json) |
| [reviews/records.json](../../../../AlembicCore/alembic-core-architecture-atlas/reviews/records.json) · 698 B | 原审阅相对定位与固定SHA | 追加历史/库存/provenance | 保留提交 |

## schemas

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [schemas/book.ts](../../../../AlembicCore/alembic-core-architecture-atlas/schemas/book.ts) · 4287 B | 旅程/对象/运行/case TS模型 | book与case相关投影 | 保留提交 |
| [schemas/browser.ts](../../../../AlembicCore/alembic-core-architecture-atlas/schemas/browser.ts) · 1912 B | bootstrap及按用途资源TS模型 | loader/main/vendor声明 | 保留提交 |
| [schemas/document.schema.json](../../../../AlembicCore/alembic-core-architecture-atlas/schemas/document.schema.json) · 1968 B | 专题顶层运行时schema | Ajv structure/projection测试 | 保留提交 |
| [schemas/model.ts](../../../../AlembicCore/alembic-core-architecture-atlas/schemas/model.ts) · 2732 B | 专题/图/模块/失败TS模型 | src及维护投影 | 保留提交 |

## scripts

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [scripts/analysis.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/analysis.mjs) · 10794 B | 静态TS导入/导出/声明/断言分析 | atlas/maintenance/tests | 保留提交 |
| [scripts/atlas.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/atlas.mjs) · 29851 B | 维护CLI总编排、库存/来源/结构/回执/隔离 | npm scripts/维护helper | 保留提交 |
| [scripts/book.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/book.mjs) · 11937 B | 内容读取、运行复验、导航及阅读稿投影 | atlas/browser-assets/run-evidence | 保留提交 |
| [scripts/browser-assets.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/browser-assets.mjs) · 4541 B | 九份data到轻bootstrap和哈希资源 | browser-plugin/check-build/tests | 保留提交 |
| [scripts/browser-plugin.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/browser-plugin.mjs) · 2052 B | Vite虚拟模块、资源服务、bundle与重载 | vite.config.ts | 保留提交 |
| [scripts/check-build.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/check-build.mjs) · 2084 B | 实际产物入口预算/资源身份校验 | check/check:portable | 保留提交 |
| [scripts/check-portable.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/check-portable.mjs) · 3242 B | 无Core/ledger副本构建，tmp与.build报告 | check:portable | 保留提交 |
| [scripts/contracts.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/contracts.mjs) · 10160 B | 路径/摘要/漂移/图/链接/回执/隔离规则 | 维护脚本/测试 | 保留提交 |
| [scripts/maintenance-probe.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/maintenance-probe.mjs) · 7783 B | 临时filesystem维护演练 | maintenance:probe/测试 | 保留提交 |
| [scripts/projections.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/projections.mjs) · 2757 B | 图、功能、失败、库存Markdown | atlas inventory/structure | 保留提交 |
| [scripts/reviews.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/reviews.mjs) · 6902 B | 追加复审原件/manifest与阅读投影 | review:append/inventory/provenance | 保留提交 |
| [scripts/run-contracts.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/run-contracts.mjs) · 7833 B | harness集合、case和观察评估 | runner/原材料复验/测试 | 保留提交 |
| [scripts/run-evidence.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/run-evidence.mjs) · 6633 B | 显式真实测试执行和回执生产 | evidence:run | 保留提交 |
| [scripts/run-records.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/run-records.mjs) · 4188 B | 原件/来源/harness/报告/观察复验 | book.runRecords | 保留提交 |
| [scripts/snapshot-state.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/snapshot-state.mjs) · 1733 B | 幂等派生写、主归属及原记录固定 | atlas/book/测试 | 保留提交 |
| [scripts/verify-server.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/verify-server.mjs) · 3222 B | 固定本地验证服务及受控回执写入 | render:verify | 保留提交 |

## src

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [src/book-content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/book-content.ts) · 10104 B | 旅程/对象/失败/运行HTML | main.ts/case-reader测试 | 保留提交 |
| [src/book-model.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/book-model.ts) · 11117 B | 书籍索引、引用、搜索与影响纯投影 | book.mjs/浏览器/维护probe | 保留提交 |
| [src/case-content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/case-content.ts) · 3619 B | 逐case结论/断言/观察共同Markdown | 浏览器/book.mjs | 保留提交 |
| [src/content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/content.ts) · 714 B | Markdown净化、HTML转义、slug | 页面/verify | 保留提交 |
| [src/deep-content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/deep-content.ts) · 6678 B | 模块/失败共同Markdown及字段校验 | 浏览器/projections/structure | 保留提交 |
| [src/graph-model.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/graph-model.ts) · 3418 B | 正典图到Mermaid/Cytoscape及F0 | renderer/脚本/测试 | 保留提交 |
| [src/interactive-graph.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/interactive-graph.ts) · 1721 B | Cytoscape/ELK依赖图 | F0按钮按需加载 | 保留提交 |
| [src/loader.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/loader.ts) · 3633 B | 哈希资源读取、完整性、缓存和旧请求失效 | main.ts/loader测试 | 保留提交 |
| [src/main.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/main.ts) · 32722 B | shell、路由、搜索、页面与图形生命周期 | index.html | 保留提交 |
| [src/render-config.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/render-config.ts) · 511 B | 共同图配置 | renderer/rendererIdentity | 保留提交 |
| [src/renderer.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/renderer.ts) · 6967 B | Mermaid SVG、净化、交互与清理 | main/verify按需加载 | 保留提交 |
| [src/styles.css](../../../../AlembicCore/alembic-core-architecture-atlas/src/styles.css) · 14976 B | 布局、主题、滚动与定位 | main.ts/浏览器 | 保留提交 |
| [src/vendor.d.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/vendor.d.ts) · 280 B | 第三方和虚拟模块类型声明 | TypeScript | 保留提交 |
| [src/verify.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/verify.ts) · 4086 B | 显式实际渲染与固定回执端点 | ?verify分支/verify-server | 保留提交 |

## test

| 文件（入口版本字节数） | 职责 | 生产者 / 消费者 | 判断 |
| --- | --- | --- | --- |
| [test/analysis.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/analysis.test.mjs) · 4811 B | AST/公开绑定/断言归属 | node:test（不执行产品场景） | 保留提交 |
| [test/book.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/book.test.mjs) · 6646 B | ID/引用/搜索/影响/case回链 | node:test（不执行产品场景） | 保留提交 |
| [test/browser-assets.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/browser-assets.test.mjs) · 3827 B | 资源拆分/摘要/公开别名 | node:test（不执行产品场景） | 保留提交 |
| [test/browser-watch.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/browser-watch.test.mjs) · 637 B | 重载predicate | node:test（不执行产品场景） | 保留提交 |
| [test/case-evidence.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/case-evidence.test.mjs) · 5172 B | case身份/观察/唯一说明来源 | node:test（不执行产品场景） | 保留提交 |
| [test/case-reader.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/case-reader.test.mjs) · 2028 B | 缺口筛选与结论显示 | node:test（不执行产品场景） | 保留提交 |
| [test/contracts.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/contracts.test.mjs) · 7762 B | 路径/漂移/图/回执/隔离 | node:test（不执行产品场景） | 保留提交 |
| [test/deep-content.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/deep-content.test.mjs) · 1948 B | 模块/失败双投影 | node:test（不执行产品场景） | 保留提交 |
| [test/loader.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/loader.test.mjs) · 3620 B | 完整性/缓存/竞态/重试 | node:test（不执行产品场景） | 保留提交 |
| [test/maintenance.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/maintenance.test.mjs) · 517 B | 真实临时维护演练 | node:test（不执行产品场景） | 保留提交 |
| [test/markdown-links.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/markdown-links.test.mjs) · 698 B | Markdown token链接与代码分离 | node:test（不执行产品场景） | 保留提交 |
| [test/projection.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/projection.test.mjs) · 1370 B | 真实headless图身份及schema | node:test（不执行产品场景） | 保留提交 |
| [test/refresh.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/refresh.test.mjs) · 2647 B | 幂等刷新/归属/固定原件 | node:test（不执行产品场景） | 保留提交 |
| [test/reviews.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/reviews.test.mjs) · 3795 B | 追加血缘/原件/当前字节选择 | node:test（不执行产品场景） | 保留提交 |
| [test/run-evidence.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/run-evidence.test.mjs) · 1209 B | 运行报告预期集 | node:test（不执行产品场景） | 保留提交 |
| [test/run-records.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/run-records.test.mjs) · 7494 B | 原材料/来源/观察/回执注入拒绝 | node:test（不执行产品场景） | 保留提交 |

## 本地与外部材料

- `.build/`约16.1 MiB、`node_modules/`约296.3 MiB：已ignored，不提交。包含的采用/记录历史脚本也保持临时材料身份。
- `.env*`、包管理debug日志、OS元数据、追加锁、临时manifest和tsbuildinfo：排除。
- 原审阅、report/console/observations/receipt与截图：留在Core ledger；仓内保留可移植摘要与定位。
- 仓库根的自指`AlembicCore` symlink是既有本地工件，不属于本Atlas整理，不提交也不删除。

完整逐文件SHA与审阅方法见[file-decisions.json](evidence/file-decisions.json)。
