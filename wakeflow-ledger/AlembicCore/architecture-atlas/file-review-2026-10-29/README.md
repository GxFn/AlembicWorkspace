# 独立 Atlas 文件审阅与整理

日期：2026-10-29。基线：`d7405d79eb78c83c2ed1c3866d6619f33b4adb24`，Atlas 0.3.0。范围是Atlas自身文件、消费者、提交归属及维护架构；不重做全部Core业务语义评审，不启动下一阶段功能扩展。

Gate conclusion：本轮是review与有界文件整理。入口131个Atlas文件全部已提交，Atlas工作树无待提交改动，Core根仅有既存自指symlink。最小闭环是逐类检查消费者→给每个文件明确归属→保留可独立阅读的必要快照→清理已证明重复的输入→验证整理未破坏构建/证据。没有阻止本地审阅的材料缺口。

## 1. 优先需要修复的问题

以下6项P2、2项P3均是本轮发现的后续行为修复候选，**本轮没有修改这些行为代码**。现有检查通过不等于这些反例已被覆盖；也不据此宣称当前历史执行报告失真。内存反例见[检查材料](evidence/review-counterexamples.json)。

| ID | 级别 | 问题、触发与影响 | 位置与建议 |
| --- | --- | --- | --- |
| F01 | P2 | 手写正文的相对Markdown链接直接进入HTML。当前01→删除、10→J05、12→运行证据会按站点根解析，离开SPA并请求未发布的Markdown路径 | [main.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/main.ts)第302行、[content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/content.ts)第10行；增加按正典文档身份到hash路由的投影，保留Git源链接 |
| F02 | P2 | `objectPage`未消费`o.body`。O08/O09正文中的端口合同、非持久状态枚举、并发/断电限制在对象网页中丢失，虽然原文和book快照都存在 | [book-content.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/book-content.ts)第60行；恢复对象正文消费并覆盖内容一致性 |
| F03 | P2 | `readerIdentity`遗漏真实浏览器投影依赖`book.mjs`。只改topicNavigation/bookLinks可改变最终资源，却不必使旧阅读回执失效 | [atlas.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/atlas.mjs)第211行、[browser-assets.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/browser-assets.mjs)第1/42行；纳入实际构建依赖并补依赖单独变化反例 |
| F04 | P2 | `check:isolation`只用`git diff --name-only`，遗漏已暂存产品修改及未跟踪产品路径。其他来源门可能另报错，但不能替代隔离命令自己的职责 | [atlas.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/atlas.mjs)第747行；合并工作树/index并明确untracked策略，以临时Git fixture验证，不制造真实产品差异 |
| F05 | P2 | V01–V05无caseEvidence时只校验完整标题，不校验报告所属文件。内存输入把V01全部case放到`test/unrelated.test.ts`仍得到空错误 | [run-contracts.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/run-contracts.mjs)第37/65行；run级也约束声明文件集合，不自动升级为逐case业务覆盖 |
| F06 | P2 | 渲染生产端要求htmlSanitization=true，后续validateReceipt未复核该项。克隆当前回执将其设false仍返回空错误 | [contracts.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/scripts/contracts.mjs)第173行；统一writer/checker必需条件并测试false/缺字段 |
| F07 | P3 | 完整hash直接decodeURIComponent，`/#%`等损坏转义抛URIError，中断对应初始化或导航；正常生成的链接不受影响 | [main.ts](../../../../AlembicCore/alembic-core-architecture-atlas/src/main.ts)第45行；有界解析错误并提供可恢复的导航状态 |
| F08 | P3 | truthKind测试fixture缺其他required字段；删除enum后该单测仍会因缺字段返回false，不能发现目标规则回归 | [projection.test.mjs](../../../../AlembicCore/alembic-core-architecture-atlas/test/projection.test.mjs)第29行；使用其余字段合法的完整fixture，只改变truthKind |

另有两项维护债：`site.config.ts`只有name被消费，其余字段应精简或接线；真实阅读回执尚无正式通用录入入口，当前`.build/record-reader*.mjs`为含历史日期/观察的工作脚本，不能原样提交为新验收工具。两项均不要求现在大改目录。

## 2. 提交与排除结论

入口131个文件共10,297,924字节，其中16份data约8.03 MB。大部分体积来自保存的阅读快照。当前构建直接消费九类data，依赖这些文件才能在没有Core/ledger/消费者的副本里阅读，因此保留；没有按“生成文件”批量排除。

| 类别 | 判断 |
| --- | --- |
| maps/journeys/objects、控制JSON、场景、schemas/src/scripts/tests/probes、package/lock/config | 正式正典与工程能力，保留版本控制 |
| 十份派生data、生成Markdown、九份运行摘要、两份浏览器回执 | 经对应检查后随版本保留；禁止独立手改事实或自动制造pass |
| reviews/records.json | 保留追加索引与固定原件摘要，不能重置 |
| 三份已发布`*-review.json`输入副本 | 与原ledger逐字节相同、没有自动消费者；本轮移出Atlas重复副本，原件/manifest及其摘要不变 |
| node_modules、.build、缓存、锁、临时manifest、本机环境/debug日志 | 排除；本轮没有批量删除本地调试产物 |
| ledger原始审阅、执行console/report/观察/receipt、截图、协作记录 | 留在Core ledger，不复制到产品Git |
| Core根既有自指AlembicCore symlink | 位于Atlas之外，保留本地，不提交、不清理 |

逐文件职责、消费者、审阅方式和判断见[131项清单](file-index.md)与[JSON明细](evidence/file-decisions.json)。三份移出输入的SHA、原件位置和逐字节比较证据见[入口库存](evidence/file-inventory-before.json)。

## 3. 已做的有界整理

当前有7个文件的可审阅变更：

1. 新增Atlas [MAINTAINING.md](../../../../AlembicCore/alembic-core-architecture-atlas/MAINTAINING.md)：说明三种运行模式、内容权威、16份data分类、逐文件工程地图、提交组合与验证成本。
2. README增加维护入口，将“all执行五组”改为当前场景集合，复审输入示例改用ignored草稿路径。
3. `.gitignore`补独立复制目录所需的环境/debug/OS排除规则，未屏蔽任何正式tracked文件。
4. `check-portable.mjs`的复制清单加入新维护文档，使复制后的README引用仍成立。
5. 移出`reviews/output-budget-review.json`、`readme-en-review.json`、`readme-zh-review.json`三份已发布重复输入。ledger原件仍可用，后续通过records.json访问。

整理后的长期文件集合为129份（原131−3重复副本＋1维护说明）。这不是将Atlas迁到独立Git仓库，也没有改Core package或默认测试范围。未移动正文/数据目录，稳定ID与既有阅读路径不因文件整理重编号。

建议把上述7个文件作为单独“文件政策与维护说明”提交；F01–F08按内容投影、证据绑定/隔离、验证反例分批修复，每批有最小反例与对应验收，避免把目录大重排混入行为修复。

## 4. Atlas 自身架构的判断

当前实际分层清楚：正典与控制输入 → 静态提取/来源核验 → 可移植data/Markdown → 按用途浏览器资源 → 阅读交互。真实执行与追加审阅分别经过显式生产入口写ledger，再产生有界仓内投影。

普通build/dev不启动Core runtime、不读取原ledger来重签验证；完整维护则需要Core源码、测试、配置、消费者及原材料。`probes/`有真实执行消费者，`scripts/book.mjs`也有浏览器构建消费者；这两类不能当作临时文件删除。`vendor.d.ts`是类型声明，不是第三方运行时副本。

主要架构缺口在双载体内容投影一致性与验证依赖完整性，已对应F01–F06。当前不需要把main.ts全部拆散，或删除大型data快照来“变轻”；应先修复真实丢失的信息和验证边界。

## 5. 验证与范围

入口与整理后的`npm run check`均通过56项Atlas测试及组合门，见[baseline](evidence/baseline-result.json)、[最终结果](evidence/final-check-result.json)。[独立构建](evidence/portable-check.json)通过；[最终完整性检查](evidence/final-integrity.json)确认数据/回执/manifest字节未变、三份原件仍匹配，且没有Atlas外tracked修改。九份现存运行回执只读重验仍匹配62个外层case、8份probe观察；36份原材料及11项harness均有匹配依据。这是复验2026-10-23的材料，不是2026-10-29重新执行产品场景。

本轮未运行`evidence:run`、Core产品测试、真实浏览器验收或发布，也没有刷新sourceFingerprint、执行时间或passed状态。Core产品没有变化，因此不需要产品构建；使用Atlas已有检查验证文件整理，另做diff与链接核对。

本轮没有暂存、提交或推送。no-commit理由：用户请求review及提交/排除梳理，当前整理保留为可审阅工作树diff；基线提交仍为d7405d7。工作区严格核验仍返回`config-authority/precondition-failed`，已[单独归档](evidence/workspace-verify.json)，没有修复或绕过治理配置。


后续提交：2026-10-30用户授权后已提交上述7项整理，见[提交记录](commit-2026-10-30.md)；此前no-commit说明保留为当时状态。
