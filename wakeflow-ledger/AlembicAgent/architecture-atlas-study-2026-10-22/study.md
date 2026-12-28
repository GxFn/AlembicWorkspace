# Wakeflow Architecture Atlas 学习记录与迁移判断

日期：2026-10-22。本轮范围已经用户明确：**先深入学习并形成 AlembicAgent 落地方案，不创建图谱实现。** 本次仅写学习材料；没有修改 Wakeflow 或 AlembicAgent 产品源码、安装依赖、启动阅读器、创建新子项目、提交或发布。

推荐方向是建立独立、可核验的产品架构文档子项目：源码定义行为，Markdown/Mermaid解释行为，静态数据提供导航，浏览器只展示；代码、语义、渲染、执行证据分别报告。

[落地方案](landing-plan.md) · [本次来源与只读观察](source-observations.json) · [前轮Agent代码审阅](../project-code-review-2026-10-22/review.md)。

## 1. 实际学习了什么

参考位置记作 `Wakeflow:wakeflow-architecture-atlas/`，路径基于对应源码仓库，不保存本机绝对路径。读取时 Wakeflow HEAD 为 `98c65c81920ec5dfd99ab4bfa039fddbdfae84c5`，atlas目录无未提交改动；图谱内容主要记录2026-10-04及更早快照。

学习覆盖局部AGENTS/README、完整绘图标准、问题导航、总体/导入/调用/恢复/证据代表页、逐图/逐文件台账的组织方式、阅读器全部实现主体、检查器及其回归、浏览器渲染回执流程。并没有重新语义审阅Wakeflow全部产品源码或全部82页领域内容。逐文件来源hash和具体读取范围另见JSON。

实数盘点为82份maps文档、112张Mermaid图、17个专题。它是一个独立Vite/TypeScript子项目；依赖包括marked、YAML、DOMPurify、Mermaid、Cytoscape和ELK，源检查使用SWC。版本锁与Node要求属于该子项目，不能直接拿来升级Agent根项目。

## 2. 最重要的组织方法

### 内容正典与阅读面分开

`maps/**/*.md`拥有人工核实的说明、图、术语和边证据；`src/`只负责阅读。截图、HTML、SVG、FigJam和统计卡片是派生结果。审阅历史、代码源码、测试结果又有各自的来源，任何一种都不能替代其他类型。

这个分责对Agent尤其重要：Profile、manifest、提示词、测试fixture常会描述某种能力，但是否真正生效必须追到Runtime、Router、Handler和宿主端口。图谱不能因为“有一个类”就把箭头接成真实生产闭环。

### 一张图只回答一种关系

参考标准的A0/A1/D0/V0/F0/F1/S0/R0/E0分别覆盖总体、事实所有权、变更影响、业务纵切、导入、符号调用、状态、恢复、证据。F0静态import不等于F1运行调用；S0合法状态不等于某次trace；结果回执也不等于环境已回滚。

L0–L5是该项目自己的审阅深度标签，不能直接称为C4的官方分层。对于Agent，内存中的AgentState、Pipeline业务outcome、Service执行status、Core知识生命周期必须分别标清owner和持久性，不能合并成一个“Agent状态机”。

### 稳定定位优先于行号

每张图有固定diagramId，每个节点使用稳定ID、完整文件身份；每条非装饰箭头有E编号和关系动词，邻接证据表写出代码位置、具体行为与测试范围。同名`index.ts`、`contracts.ts`不能只靠basename区分。

源码用`相对路径#owner/符号`作为主定位，行号辅助。测试用锚点，或明确写“间接覆盖：原因”“未覆盖：原因”。后两者是诚实说明证据边界，不应为了全绿而随便挂一个测试文件名。

### 来源指纹与人工解释同时维护

参考指纹合并sourcePaths/schemaPaths/testPaths/refreshTriggers，展开glob、去重排序，按`path + NUL + rawBytes + NUL`计算SHA256。文件新增、移动、内容变更都可能使说明失效。baselineCommit只记录提交基线，不能表达脏工作树全部字节。

发现漂移后应读diff、更新语义/图/证据，再更新指纹。只刷新hash会隐藏旧结论，不算维护。相同字节可以继承原有阅读记录，但不能继承一次旧测试的执行成功。

## 3. 真实阅读器链路

`src/main.ts`在构建时用import.meta.glob加载maps和plans正文，YAML解析元数据，marked转HTML后经DOMPurify进入DOM。Hash路由支持文档和标题锚点；搜索是标题/正文的子串匹配，按现有顺序取前10项，不是代码搜索或语义检索。

Mermaid采用strict模式并关闭HTML label；图壳支持拖动、缩放、阅读/全图/原尺寸、全屏、主题。边编号默认收起，点图后可滚到本文的证据表。它没有把源码`path#symbol`自动变成代码编辑器跳转。generation检查防止异步结果写回错误页面；普通图壳清理observer/listener。

`dependency-explorer.ts`从特定Mermaid语法和完整路径表构造Cytoscape图。邻居/上游/下游按当前可见边遍历，默认概览启发式挑少量节点，全图用ELK。**它展示的是手工精选图中的关系，不是把plans/import-graph.json全量变成交互图。** 解析了group也不代表已有真正的复合目录折叠。

`document-state.ts#reviewPresentation`根据明确选中的reviewSnapshot区分本轮与历史；浏览器中的truthKind/指纹标签是已加载元数据，不会读取当前Git/文件系统重新核验。静态页面必须标明检查时点。

## 4. 参考实现中不能照搬的部分

| 观察 | 依据 | Agent侧处理 |
| --- | --- | --- |
| 索引只解析相对静态import/re-export | `scripts/atlas-validation.mjs#sourceIndex` | 按Agent真实NodeNext/package imports解析；不能漏掉216条别名声明 |
| `tests/`与`tooling/`硬编码 | testIndex、路径/证据正则、节点表 | 统一支持Agent的`test/`、`scripts/*.mjs`及源码分类 |
| .mjs/.cjs被一律替成.ts | sourceIndex | 区分.mts/.cts，保持现有layer-contract解析口径 |
| 必需专题、首页卡片、语义样式是Wakeflow域名 | main.ts、document-state.ts、check-atlas.mjs | 改成Agent问题导航；不移植Demand/Pod/Controller运行机制 |
| 当前dashboard模块未接通 | main.ts#renderDocument要求固定文档ID及viewType=evidence，而当前页面无frontmatter | 不把现存模块当已实现能力；若需要统计，用明确JSON合同，不解析中文标题猜数据 |
| 一个页面多依赖图只保留最后handle | main.ts#renderMermaidDiagrams / destroyDiagramViews | 统一集合管理销毁；切页、主题、失败都验证资源清理 |
| 依赖图解析是有限正则；失败静默退回Mermaid | dependency-explorer.ts、main.ts | 约定支持语法、明确报告降级；原始依赖可直接消费结构化AST数据 |
| frontmatter只做有限形状/字段检查 | documentParts、check-atlas.mjs | 完整元数据schema；检查所有引用都进入来源指纹集合 |
| 测试标识符出现被视为锚点有效 | referencedSymbols/testIndex | 只能叫定位有效；断言覆盖仍需人工记录，执行结果单独引用 |
| plans资产glob广泛打包 | main.ts#evidenceAssets | 明确允许展示的文件清单，不自动把全部历史材料带进静态站 |
| .dependency-cruiser.cjs、.build忽略项被硬编码 | check-atlas.mjs#isolation | Agent没有该文件；独立输出到子项目dist，核对既有根边界而不是新增另一套根架构规则 |
| 规范要求与实现检查不完全相等 | 标准与atlas-validation/check-atlas对照 | 敏感值检查、元数据完整性、引用闭包、未识别箭头等要明示能检什么、还需人工看什么 |

这些是适配研究的代码观察，未在本轮启动浏览器复现UI问题，也没有在Wakeflow里修复它们。

## 5. 这次检查给出的实际教训

只读执行`node scripts/check-atlas.mjs --require-current`得到`ok:false`：82份文档、77份来源指纹全部漂移；共155项错误，包含77指纹漂移、57缺失引用、7缺失符号、1导入不匹配、13其他检查问题。完整输出见[结构观察](reference-structure-observation.json)。这反映参考图谱与它当前源码之间已经有时间差，本轮不评判或修改其产品实现。

同一时点`node scripts/check-diagrams.mjs`却为`ok:true`：112张图与保存于2026-10-04的Mermaid 11.17.2浏览器回执仍匹配。本轮仅复验回执，没有重新渲染。见[渲染回执复验](reference-render-receipt-check.json)。

因此至少要分开三个问题：**来源有没有变、图能不能渲染、图表达的行为是否经审阅支持**。再单列测试/环境执行状态。一个“当前/通过”徽标不能替代这四个判断。

## 6. 补充学习的相关知识

C4用不同缩放层次服务不同读者，并不要求每个系统都画满四层；动态视图用于解释关键协作。C4 container是运行边界，普通库/module通常不是container。因此Agent应该先画宿主内的包与组件边界，不能把每个源码目录画成独立服务。[C4图类型](https://c4model.com/diagrams)、[container定义](https://c4model.com/abstractions/container)、[动态视图](https://c4model.com/diagrams/dynamic)。

arc42运行视图强调有架构意义的代表场景，包括关键外部接口、启动/停止、异常；不追求场景数量。这支持选择Agent的一次工具回合、取消/超时后回执、严格生产停止点作为首批纵切。[arc42 Runtime View](https://docs.arc42.org/section-6/)。

Diátaxis区分教程、操作指南、参考和解释。Atlas的主体是架构解释与符号/关系参考；阅读路线可做短教程，维护步骤做how-to，历史审阅日志另列。这样不会把所有内容都堆进一个长README。[Diátaxis](https://diataxis.fr/)。

Docs as Code将文档纳入版本管理、审阅和自动检查。对本仓的适配是保持文本正典与可复验差异，但Atlas自有检查不进入Agent产品构建/发布闭包；两种验证分开报告。[Write the Docs](https://www.writethedocs.org/guide/docs-as-code/)。

Mermaid的accTitle/accDescr会进入SVG的可访问名称/描述。中文术语表补足读者理解，实际渲染与视口检查另行验证；有无障碍字段不等于图已经可读。[Mermaid Accessibility](https://mermaid.js.org/config/accessibility.html)。

TypeScript在NodeNext等模式下依据package.json imports解析`#`路径，并有扩展名替代规则。图谱解析器必须采用项目真实模块规则；不能只把字符串路径拼到文件夹。[TypeScript Modules Reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-imports-and-self-name-imports)。

## 7. Agent侧的准备程度

当前HEAD仍为`dabfb4faeb59784fa7f421b28eba385118bcf485`，但工作树含其他开发中的变更。只读盘点：293源文件、186测试入口、15公开包出口。

TypeScript AST可观察1305条顶层静态import/export声明：216别名、859相对、143 Core包、87其他外部声明。该数量是声明数，不是唯一文件边、运行调用数或类型检查覆盖率。用当前TypeScript配置的模块解析器试算，216条别名全部解析成功。现有layer-contract的report模式另给154跨area运行依赖、33类型桥；二者统计口径不同。

上轮源文件审阅记录中290个当前字节匹配，3个不同：AgentStageFactoryRegistry、PipelineStrategy、redaction/detectors。后续建图前需要对这三处差异重新定位；并行开发还可能继续变化，所以实施开始时须重新采样。上轮293文件阅读可作为导航与同字节继承候选，旧测试执行结论仍保持历史身份。

已有根检查器已经理解四别名、扩展名替代、类型桥、动态import与直接require。Atlas应对齐其语义，而不是修改根门禁来迎合图。Core、宿主、Provider网络等外部节点只画端口和责任；外部实现如果未独立核验，必须明确说明。

本轮未运行Agent产品测试、未发真实模型请求、未生成新图谱代码。当前学习已足以形成具体实施方案；剩余的是实施时冻结新基线并按验收标准落地，而不是再无边界地阅读相邻产品。

## 8. 学习材料核验

本轮材料JSON解析、相对链接、空白和本机绝对路径检查通过；参考已读文件的末次SHA核对无变化，Wakeflow atlas目录仍无未提交改动；Agent内没有创建目标Atlas目录。`git diff --check`通过。

按工作区规则调用只读`wakeflow_verify`，仍在`config-authority`前置条件返回`precondition-failed`（causeReason=config），没有执行完整工作区验证，也没有修复或改写配置。该结果与参考Atlas自己的155项来源检查错误是两个不同范围；学习报告均如实保留，不能混称为产品或图谱通过。

no-commit理由：本轮是已确认的学习与方案阶段，仅生成ledger材料，没有实施代码或提交需求。
