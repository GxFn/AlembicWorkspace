# AlembicCore Architecture Atlas 落地方案

状态：**推荐方案，待进入实施；本轮只完成学习与设计**。日期：2026-10-22。Core基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。

用户先提到未来在AlembicAgent建立同类内容，最后明确选择“先完成深入学习和AlembicCore落地方案”。本方案以Core为首个落地目标，Agent只定义后续复用方式和内容边界。本方案不创建执行波次、不改当前需求或TODO，也不授权修复上轮发现的产品缺陷。

## 1. 推荐决策

在Core仓库根建立独立的、`private:true`的 `alembic-core-architecture-atlas/`。它提供正式架构图文、源码导航、证据定位和维护检查。Core产品运行时、包exports、原npm check链、Node >=22与NodeNext构建保持既有职责。

| 路线 | 优点 | 代价/限制 | 判断 |
| --- | --- | --- | --- |
| 仅扩充docs中的Markdown | 依赖少，直接随源码维护 | 无交互依赖下钻和集中的来源状态面板 | 可作为内容输出，但不足以覆盖参考Atlas的阅读体验 |
| 仓内独立Atlas子项目 | 内容随Core版本走，检查/阅读器有独立生命周期 | 需维护单独工具链与来源更新 | **推荐** |
| 先建跨Core/Agent共享Atlas平台 | 后续可共用更多实现 | 当前就需要跨仓接口与共同维护者，扩大实施范围 | 等两仓实际落地后再评估 |

推荐的关键约束是：图谱内容准确、来源可查、旧证据不冒充新验证、阅读器只展示。完成度由真实纵切与证据闭合判断，不由图页数量或站点外观判断。

## 2. 存储布局与责任

建议的新目录：

```text
AlembicCore/
  alembic-core-architecture-atlas/
    README.md
    AGENTS.md                  # Atlas局部维护边界
    package.json               # private，独立scripts/依赖/lockfile
    site.config.ts             # Core名称、专题、证据根与显示配置
    tsconfig.json              # 浏览器工具配置，与产品NodeNext隔离
    .gitignore
    maps/
      README.md                # 按问题导航
      00-diagram-standard.md
      01-file-index.md          # 生成的文件入口，不手写计数
      02-diagram-register.md    # 图ID、问题、视图与来源关系
      01-overall-package-boundaries/
      ...                      # 17个专题，见topic-catalog.md
    data/
      source-inventory.json
      import-graph.json
      public-api.json
      topic-index.json
      review-summary.json      # 可移植、有界的派生摘要
      validation-summary.json  # 分别展示静态/渲染/执行来源
    schemas/                   # 只属于图谱，不进入Core domain/contracts
    scripts/                   # 只读提取/检查产品源码；输出限定在Atlas内
    src/                       # 阅读器、图形、状态/证据面板
    .build/                    # ignored，临时检查/渲染/站点输出

wakeflow-ledger/AlembicCore/
  architecture-atlas-study-2026-10-22/   # 本轮学习与方案
  architecture-atlas/                  # 实施后新增的协作材料
    reviews/<date>/                    # 原始语义记录、继承链与diff判读
    validation/<run>/                  # 原始运行/渲染/视觉回执
    decisions/                         # 范围与维护决策
```

这一区分遵守Core AGENTS的Document Destinations：正式产品架构说明可随源仓维护；跨仓计划、审阅、验收和扫描原始材料归ledger。**不复制Wakeflow把全部历史plans打包进阅读器的布局。** Atlas的data只是经白名单投射的阅读数据，不反向成为产品状态、原始审阅或运行证据的权威。

构建与普通阅读不读取私有环境、项目数据库、用户源码工作区或真实宿主会话。原始ledger的读取仅由显式维护命令按受控根进行；普通页面不提供任意文件读写接口。公开或分享静态站点需要另行审查范围，本轮不提出发布动作。

## 3. 内容与视图规划

[专题目录](topic-catalog.md)已把644个src文件、20个维护脚本、1个native worker分配到17个主专题；[机器清单](core-topic-plan.json)记录665条唯一归属及原来源SHA。主归属是文档导航责任，不重新定义运行时owner。测试、配置、WASM与文档仍从944项库存分层列示，避免重复计数。

专题轴为：总体包边界、工作区IO、数据库仓储、语法事实链接、发现增强、ProjectContext、SourceGraph、认证事实、规划宿主工作流、知识创作持久化、检索RecipeContext、向量代际、Guard反馈、维护提案、严格生产、运行时观测、契约工具验证。

每专题README回答一个实际问题并给出：入口/输入/输出、owner、消费者、主要副作用、失败与恢复、已知限制、下一层阅读入口。视图按适用性展开：

| 视图 | 产出与来源 | 约束 |
| --- | --- | --- |
| A0/A1总体与事实责任 | 公共门面、层矩阵、Markdown/SQLite/索引/session的责任 | Core库不被画成独立daemon或模型服务 |
| V0业务纵切 | 从一次明确请求到观察结果 | 幸福路径和关键停止点都存在 |
| F0文件依赖 | AST生成全量数据，精选子图 | 值导入、type-only、混合导入、re-export、动态literal分开；不宣称运行调用 |
| F1符号调用 | 定义、真实使用点、注入绑定与消费方 | 每条边有稳定ID和代码证据；DI关系显式标为绑定 |
| S0状态 | lifecycle、session、generation/revision/job状态owner | 不用可视化模型发明业务状态机 |
| R0恢复 | file-first分歧、WAL、generation切换、取消、重试 | 提示修复路径与自动执行恢复分开 |
| E0验证来源 | case/断言、执行结果、环境与未覆盖范围 | AST引用、人工判读、产品测试与渲染分别展示 |
| D0变更影响 | 已变路径、触发页面、消费者/测试候选 | 是复核线索，动态未解析关系必须保留未知 |

有运行行为的完整纵切至少需要V0/F0/F1；有持久化时补S0/R0。纯目录或类型索引说明不硬造调用图，写清视图不适用原因。上轮R01–R11进入受影响页面的已知限制；例如统一authority入口有实现/测试但未找到真实外层直接调用，不能画成Main的必经节点。

## 4. 文档与证据模型

保持Markdown/Mermaid作为手工叙述正典；结构化证据放同页frontmatter/机器可读块，避免同一边又在JSON和Markdown各手写一份。证据表、导航与摘要由同一结构派生并与正文核验。类型定义和schema都留在Atlas，不加入Core exports。

建议字段分组：

- 文档身份：`diagramId`、`topicId`、`viewType`、`question`、`audience`、`documentationOwner`。
- 陈述范围：`truthKind`保留current-code/in-progress-worktree/historical/target-design/stale；`reviewDepth`保留L0–L5；说明非目标和已知风险。
- 输入绑定：`baselineCommit`、明确dirty路径集合、`sourcePaths`、`testPaths`、`configPaths`、`consumerRefs`、`refreshTriggers`、`sourceFingerprint`。
- 审阅来源：原记录ID、原记录摘要、源字节SHA、人工复核内容、继承原因；保留`full/partial/asset`原义。
- 图节点与边：稳定ID、完整repo-relative路径、symbolKind、visibility、exported owner/internal method、关系kind、源码调用点、输入输出、副作用、限制。
- 测试证据：`relation=direct|indirect|none`、testPath、caseTitle、anchorSymbol、assertedBehavior、scenarioKind、最近运行引用；none必须给理由。
- 检查投影：`checkedSnapshot`、`observedFreshness`、具体失败原因与检查时刻；由检查结果生成，不让手写“current”覆盖drift。

推荐指纹规则：对展开后的精确相对路径去重并排序，逐项写入长度定界的UTF-8路径与原始文件字节再SHA-256；算法有版本，缺路径/空glob必须报错。除了页级已声明输入，全局inventory差集也检查新文件、删除和改名，防止未被页级glob覆盖的新能力消失。

同文件未变但调用方、config/layer-contract、exports或测试改变时，应触发相关页复核；不把SHA相同直接等同语义未受影响。历史记录冻结，工作树脏状态包含精确路径/摘要；只有commit不能证明未提交字节。源快照不可重放时明确标注，不伪造旧内容。

### 静态定位的实现选择

使用TypeScript Compiler API读取Core实际tsconfig/NodeNext。当前Core依赖TypeScript 5.9，图谱维护器解析语义先与其对齐：

1. 生产`.ts`与脚本`.mjs`分别按TS/JS语法解析，类型和值引用分开。Core的合同来源包括TypeScript DTO、Zod与SQLite迁移，不套用Wakeflow的JSON Schema/generated目录假设。
2. 相对`.js`导入按TS解析结果定位到源文件，保留dynamic-unresolved；外部包只列依赖边，不把node_modules计入Core源码分母。
3. public API视图读取package exports、facade与checker导出/别名图；内部声明存在不等于公共导出。所有68项入口有分类与目标，保留稳定/过渡/临时状态。
4. 读取既有`config/layer-contract.json`与`config/public-api-boundary.json`，不复制另一套矩阵或恢复退役入口。
5. test anchor需要定位到实际case和绑定；仅import、type reference、注释或同名局部变量不能自动宣称断言覆盖。无法静态确认的高阶helper链保留indirect并人工解释。
6. 不启动Core runtime、数据库、ProjectContext或Guard来“自证”它们的源码行为。自身分析结果可以作为辅助比较，不能代替被审代码、调用点与测试。

## 5. 阅读器方案

沿用参考的Vite + 原生TypeScript、Markdown/YAML、Mermaid与Cytoscape/ELK技术路线；独立工具包可用Node24，Core的Node>=22和产品构建不升级。具体依赖版本在实施时独立lock并运行类型/渲染回归，不直接照搬参考TS7或跟随最新Mermaid。格式沿Core的Biome约定。

首页由topic-index和validation-summary生成，不手写多个文件数/图数/通过数。提供三条阅读路线：理解架构、排查失败、评估修改影响。当前快照入口为结构化配置；历史记录默认不混入当前搜索，读者可明确切换。

每页仍使用左导航、中正文、右证据/目录布局；宽度不足时证据面板可展开。支持按路径/符号/术语搜索、上/下钻、边证据定位、复制源码locator、缩放/全屏/阅读模式。正文与图都使用中文语义，代码名保持原样；每图有accTitle/accDescr和紧邻术语。图超过约15节点/20边时分图或提供有界探索，默认不能靠缩小到不可读来塞全图。

F0交互图直接消费已审选择集和规范化import graph，以同一nodes/edges生成Mermaid精选图与Cytoscape投影。禁止重新用脆弱正则从任意Mermaid恢复另一份业务图。若支持手写F0，必须限语法并校验节点/边集合等价；无法解释时显示显式错误或完整Mermaid回退，不能静默少边。

Markdown做DOM清洗，源码片段按文本展示。图元角色从数据定义取得，不能根据“Controller”“Agent”等关键字着色推断权威。普通阅读无写能力；渲染验证是单独维护入口，显式生成本地派生产物。

## 6. 三条首批纵切与内容样张

### A. 知识写入与恢复（先做这一条）

`@alembic/core/knowledge → KnowledgeService.create → commitKnowledgeWrite → KnowledgeFileStore.persist / 注入的KnowledgeFileWriter → repository.create → 已确认读回`。之后关系、审计、事件另画，不能承诺它们与文件/DB整体原子。

必须展示fileStore缺席的legacy DB-only分支、文件失败不写DB、DB失败/读回不符保留文件并抛DivergenceError、调用者显式sync恢复。真实断言来自KnowledgeServicePersistence与KnowledgeFileWriter测试。建议先用这一条打通内容、证据、检查、实际页面和渲染回执，见[内容样张](example-knowledge-write.md)。

### B. 源码分析、索引与ProjectContext

以`@alembic/core/project-context`公开查询/relations入口为起点，拆开输入快照、AST/facts/linking、SourceGraph建代际、查询时freshness与正文校验。`ensureIndex`的写入/追赶和`query`读取latest分图；无代际、解析partial、unsupported、cancelled与正文漂移分别保留。既有R05/R06不能隐藏。

### C. 严格生产与发布证据

拆成计划/完整事实、population/cluster/归纳反证、独立durable评审、G1/全库Admission/G2、private revision/持久化、final coverage/serving、外层route动作七段。Core公开统一authority与外层实际模块消费链分别标清；schema/fingerprint一致不能冒充实际调用已接通。R01以及已知恢复/并发限制进入对应证据页。

三条纵切的具体文件、存储、失败和测试锚点见[内容研究第10–12节](research/content-model.md)。其余专题随后补齐，不把样板通过写成全Atlas完成。

## 7. 维护、检查与版本漂移

拟新增命令仅存在于Atlas package，当前尚未创建或执行：

| 拟议命令 | 职责 |
| --- | --- |
| `inventory:check` / `inventory:write` | 前者只读比较；后者显式更新派生库存，不更改语义审阅状态 |
| `check:structure` | schema、完整路径、符号、export、边ID、证据表、链接/heading、语言/术语 |
| `check:current` | 当前文档的source/config/test/consumer指纹与global inventory差集 |
| `check:provenance` | 在本workspace解析ledger原记录/回执来源，分别报告matched/missing/unverified |
| `render:verify` | 真浏览器按共享render配置生成图回执；不代跑产品测试 |
| `check:render` | 复验既有回执与图源/工具版本/配置是否相符，不声称本次新渲染 |
| `check:reader` | 代表页面实际阅读、节点/证据/导航/移动端等交互结果 |
| `check:isolation` | 根exports/files/workspaces/scripts/tsconfig/生产依赖未引入Atlas |
| `check` | helper回归、类型、结构、来源、回执、隔离与Atlas构建；不自动修改来源/图 |

渲染和真实阅读页共用renderer/config；回执绑定图源摘要、实际锁定renderer版本、配置摘要、浏览器/viewport/theme和harness身份。阅读器交互另有build摘要与样本页面清单。图源不变而UI/Cytoscape改变时，不能只复用旧Mermaid回执宣称UI通过。

浏览器显示的是“核验于某快照/日期”的来源结果，不是实时工作树健康。不存在新机器观察时显示未知/未复验。portable构建可以展示有界ledger摘要，但原材料缺失必须保持可见；workspace审阅交付还需check:provenance。静态check、语义判读、产品测试与发布验收各有范围，不能合并一个无说明绿色标记。

更新循环为：差异清单→受影响页→重读调用方/consumer/断言→修图与证据→记录人工复核→显式刷新派生摘要→静态检查→实际渲染/阅读检查→保存本轮回执。禁止“只刷新hash消除红灯”。

## 8. 实施阶段与完成门

| 阶段 | 具体成果 | 退出条件 |
| --- | --- | --- |
| 本轮 S0 学习与设计 | 本目录材料、665文件专题映射、来源核对、样张、验收清单 | 已完成；没有创建Atlas实现 |
| I1 单纵切完整闭环 | 独立package/规则、schema与检查器、基础阅读器、知识写入+恢复页、真实证据与渲染 | 文件/DB正反路径可追溯；checker负例与页面交互均验证；隔离检查通过 |
| I2 两条复杂纵切 | 分析/ProjectContext、strict生产；完善导入探索器与状态/恢复页 | 真实入口/消费者/停止点齐全，已知缺陷与外层未接线如实呈现 |
| I3 全范围内容与维护 | 17专题、68入口、944库存、完整双向导航、差异刷新与历史来源 | 每专题满足适用视图包；665手写文件无导航遗漏；所有当前页来源/边证据/检查可复验 |
| I4 Agent迁移准备 | Core维护经过实际变更闭环后，按Agent当前源建立自己的topic/profile | 另行确认Agent实施范围；不复制Core业务事实或旧通过记录 |

I1/I2是验证制作方法的阶段，完整Core交付定义在I3。验收不设照搬82页/112图的数量指标；每页/每条边的真实依据比总数更重要。具体正反例见[验收清单](acceptance.md)。

## 9. AlembicAgent后续如何复用

可复用：阅读器布局/导航/证据定位、字段规范、source fingerprint/继承机制、TypeScript静态索引、通用checker和渲染回执格式。保留仓库配置，先不创建跨仓Atlas框架或新的Core公共模块。

需重新设计：Agent入口、run/turn/execution loop、tool kernel/runtime、provider-neutral gateway与transport、上下文/记忆、预算/取消/权限/重试、独立评审、宿主adapter。Core只是其外部依赖与确定性能力提供方；图上通过明确包入口连接。

已只读确认的后续起点包括AgentRuntime、ToolRouterAdapter/router、LLMGateway、MemoryCoordinator、StrictProductionStages、DurableSemanticReviewRuntime。此次仅看边界、manifest和入口，未完成新一轮Agent全文件审阅，不把Core的644文件覆盖转移成Agent覆盖。Agent实际知识与测试证据需在其自身窗口/仓库核验。

## 10. 变更面、风险与验收责任

实施预计新增Atlas目录及一条根README导航；是否补根AGENTS的文档维护指针由实施时对现有规则核对。无需新增Core exports、runtime依赖、workspace、root build/test步骤、migration或vendor指针。全部原始协作记录继续入ledger。

主要风险是内容长期漂移、双份图数据、测试锚点被误认覆盖、旧回执复用、工具链/打包耦合、外层consumer接线被推断。方案中的来源检查、单一图模型、case/断言字段、独立回执和隔离门分别处理这些风险；它们不承担产品修复或运行时授权职责。

本轮no-commit理由：只有学习与方案文档，未实施产品/Atlas代码，不需要产品build或重新跑Core全量测试。上轮同字节基线测试作为历史证据保留，本轮验证见[验证记录](verification.md)。
