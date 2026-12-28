# Wakeflow Atlas 深入学习结论

日期：2026-10-22。本轮只完成参考研究和 AlembicCore 落地设计。`Wakeflow:` 表示参考源码仓库，`Atlas:` 表示其中 `wakeflow-architecture-atlas/`，`Core:` 表示 AlembicCore。准确基线与 SHA 对账见[来源记录](evidence/source-baselines.json)。

## 1. 最值得迁移的五件事

| 机制 | 已读参考位置 | 对 Core 的含义 |
| --- | --- | --- |
| 内容正典与派生阅读面分开 | [Atlas AGENTS](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/AGENTS.md)、[README](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/README.md) | 图文陈述可版本化，阅读器、截图、SVG、FigJam不改变源码事实或业务状态 |
| 按问题导航，再逐级下钻 | [maps入口](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/maps/README.md) | 先回答一次用户操作如何完成，再进入文件、符号、失败和测试 |
| 图的关系语义分离 | [绘图标准](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/maps/00-agentic-diagram-standard.md) | import、调用、持久状态、恢复、某次观察不能共用一个没有类型的箭头 |
| 每条边可回到证据 | [投递调用图](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/maps/06-implementation-delivery-review/runtime-call-flow.md)与[恢复图](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/maps/06-implementation-delivery-review/state-and-recovery.md) | 代码owner、调用点、注入点、具体测试断言与未覆盖原因跟边一起维护 |
| 审阅继承与新验证分开 | [coverage](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/plans/review-2026-10-04-diagnostic-bundles/review-coverage.json)、[provenance](../../../../CodexPlugin/Wakeflow/wakeflow-architecture-atlas/plans/review-2026-10-04-diagnostic-bundles/validation-provenance.md) | 同字节可继承原阅读记录；不能把旧测试成功改写为新执行，不能只重算hash宣称补审完成 |

参考 Atlas 的单页不是“一张图加标题”。它通常有frontmatter、明确问题、主图、紧邻术语表、边级证据、文件/符号输入输出、状态或恢复说明、限制与上下层链接。这套材料组合比站点外观更决定可信度。

## 2. 补充学习的知识与适用方式

**C4帮助控制抽象层级。** 它区分context、container、component、code，并要求只使用对读者有用的层级；dynamic视图用于某个具体场景的协作。Core是被宿主加载的库，不能把每个源码目录画成可独立部署的container。Atlas的L0–L5是自身审阅深度，不是C4四级的同名编码。Core采用包/组件上下文图与独立场景时序图，是对本项目的设计判断。[C4视图](https://c4model.com/diagrams)、[动态视图](https://c4model.com/diagrams/dynamic)、[container定义](https://c4model.com/diagrams/container)。

**Diátaxis帮助区分读者任务。** 教程、操作指南、参考和解释服务不同需求。Core Atlas主要承担架构解释与源码参考；“如何更新一张图”是操作指南；从一个知识写入例子逐步学习可作为教程。它们相互链接，避免把源码表、维护命令和背景解释堆在同一页。[Diátaxis入门](https://diataxis.fr/start-here/)。

**Mermaid是表达与渲染工具。** `accTitle`/`accDescr`会进入SVG可访问标题与描述；语法正确与读者能看清是不同检查。`securityLevel: strict`默认编码HTML并禁用click，若要节点交互，应通过自有、受控的阅读器交互绑定来设计，不能为便利全局放宽信任。[无障碍说明](https://mermaid.js.org/config/accessibility.html)、[安全级别](https://mermaid.js.org/config/schema-docs/config-properties-securitylevel.html)。官方当前文档与参考项目锁定的11.17.2不必同版本，实施时须按实际锁定版本生成回执。

从这些资料得到的本项目建议是：按问题组织、分层表达、显式关系、明确证据边界；不机械复制图型数量或目录编号。

## 3. 实际阅读器怎样工作

参考实现是独立Vite + 原生TypeScript项目，没有React，也没有运行时内容服务。`src/main.ts`在构建时通过`import.meta.glob`读取maps/plans Markdown；YAML读frontmatter，Marked转HTML，DOMPurify清洗；hash路由和标题slug负责页面定位。搜索是标题/全文的子串匹配并取前10项，不能称作语义搜索。

阅读器采用左导航、中正文、右侧状态/证据/目录。Mermaid支持缩放、拖动、阅读/全图、1:1、全屏；节点与边可定位到证据表。file-dependency页另外用Cytoscape+ELK，支持上游/下游/一跳。历史截图只帮助理解布局，本轮没有声称重新完成浏览器视觉验收。

重要限制来自真实代码：

- 浏览器只显示frontmatter，不重新读取产品源码计算freshness。
- 首页、分组、颜色、topic清单、source/test根、审阅面板标题有Wakeflow硬编码。
- 依赖探索器解析手写Mermaid的有限行语法，不直接从AST构图；无法识别的语句可能不进入交互图。
- review dashboard从中文标题、表格列和“数字项”文字抽取卡片，不是实时测试系统。
- 渲染验证页与实际阅读页参数不完全相同，现有Mermaid回执也不覆盖Cytoscape的等价性和交互。

详细源码定位与行为表见[阅读器及检查器研究](research/mechanisms.md)。

## 4. 哪些保证必须拆开

| 检查/材料 | 能证明 | 不能证明 |
| --- | --- | --- |
| 文件库存 | 指定范围有哪些路径与字节 | 全文已读、架构已理解 |
| 同字节继承 | 此文件仍匹配某次已存记录 | 调用方/配置未改变、这次又执行测试 |
| 静态导入 | 源码中有直接引用 | 运行一定调用、调用顺序、业务副作用 |
| 符号存在 | 某个声明/名称被解析到 | 它是公共导出，或外层真实使用 |
| 测试符号锚点 | 测试源码引用该名字 | 具体断言证明了这条边、测试最近通过 |
| 来源指纹 | 已声明输入字节相同 | 声明输入完整、人工实际重审、来源认证 |
| Mermaid回执 | 同图源与版本下曾成功渲染 | 当前源码仍匹配、最终页面可读、产品正确 |
| 产品测试记录 | 指定输入、环境和断言的执行结果 | 未覆盖分支、所有宿主及未来源码 |

参考SWC检查器将普通声明也计为source symbol，把import-only名称计为test anchor，且不区分type-only import；这些边界已通过内存输入核对。Core已有层合同和public API政策，应复用这些权威输入，使用TypeScript Compiler API改进静态定位，而不是复制另一套固定词表。

## 5. 参考样本已陈旧，仍可用于学习机制

本轮只读对账：Wakeflow HEAD为`98c65c81920ec5dfd99ab4bfa039fddbdfae84c5`，Atlas latest coverage仍基于`04769897ea0376112eb1c052223aa546045f5a45`。407条旧手写记录中，65条同字节、334条已变、8条路径缺失；当前tracked手写TS较该清单新增25条。README的112图与尾部110图等数字也有残留。

研究期间进行了有限检查：18项checker回归通过；只读`check-atlas --require-current`失败，77个来源指纹全部漂移，另有78条引用/符号等报告项；`check-diagrams`仍通过，因为112份Mermaid源匹配10月4日的旧渲染回执。**这一组同时出现的结果，直接说明“图能渲染”和“图对应当前代码”是两件事。** 78条不是78个独立产品缺陷。

未运行参考的build、Vite验证页、插件构建或根产品门；没有刷新任何指纹或回执来修复该参考项目。本轮只借用方法与实现模式，不沿用旧业务结论。

## 6. Core可以继承什么

上轮[944项审阅记录](../code-review-2026-10-22/file-review.json)本次全部SHA匹配，HEAD仍为`35302912ac2efaa6a1bc65fdc112a16da75d845f`。其中644个src文件、20个维护脚本和1个native worker已有全文阅读记录；可作为库存、职责摘要、已知风险和阅读来源的种子。

迁移时保留原`full/partial/asset`含义、来源文件摘要与记录位置。新Atlas仍需为每条调用边补齐调用点、注入绑定、具体case和断言；`testRefs`导航不能直接变成测试覆盖证明。上轮11项已复现问题进入相关专题的已知限制，图应如实表示当前缺口，本轮不自动授权修复它们。

本轮方案采用正式maps/阅读器位于Core独立子项目、原始计划/审阅/验收材料继续位于ledger的布局，详见[落地方案](plan.md)。这比照搬参考项目的`plans/`目录更符合本仓库现有归档规则。
