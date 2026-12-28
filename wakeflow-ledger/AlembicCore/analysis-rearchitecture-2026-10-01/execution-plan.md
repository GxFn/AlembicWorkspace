# 目标项目分析与挖掘模块重构：执行方案

日期：2026-10-01（更新于 2026-10-06）。状态：**P0–P5 已完成并提交；P6 做了依赖证据收回 Core、一遍分析、
归属目录由 Core 生成（主体与 Plugin 都已接）、模块归属改用发现层的划分（P6e）；P7 做了 F1–F5 与 F7；
F6 三份采集器合一已提交（Core `c4f7e19`、Alembic `16f3d90`、Plugin `f3a9972`），主体种子不设上限，json 后续、10-07 的两处修正（`d289100`、`0baabde`）与 F6 后续包（Core `1f40361`…`3530291`，Plugin `fd2bd30`：map 带回模块明细、非测试优先、图工具改读划分、Plugin 不设种子上限）也已提交。** 确认记录与进展见本文末尾，其余决定项见 `p6-p7-design.md` 第 7 节。
配套文档：`responsibility-map.md`（现状）、`engine-evaluation.md`（实测）、`baseline.json`（基线）。

## 1. 目标、完成定义、非目标

### 目标

把 Core 里"分析目标项目、把事实交给挖掘"的代码整理成一条单向链路：每项职责只有一个实现，依赖只朝一个方向，
自有引擎与 CodeGraph 各做擅长的部分，认证只证明必要的东西。主要语言为 Swift、Objective-C、JavaScript、TypeScript。

### 完成定义

1. 职责地图里 R1–R9 每项只剩一个实现；扫描"无生产调用方"为零（留给宿主的稳定出口除外）。
2. 分析各子区域之间没有反向依赖，并由 `lint:layer-contract` 新增的子区域规则强制。
3. 四种主要语言在同一个索引上能回答八个问题（第 3.4 节），基准夹具上确定档无误报、可信档准确率 ≥ 95%，
   候选档的边不以事实身份出现在任何对外结果里。
4. `./project-context` 的 DTO 只增不改；外层四个引擎调用点不改代码即可继续工作。
5. 认证一次捕获只跑一遍分析、一遍盘点；工件里只保留有读者的字段。
6. Core `npm run check` 全绿；受影响的外层仓库各自的类型检查与测试全绿。

### 非目标

- 不新增语言；Kotlin、Java、Go、Rust、Dart、Python 的路径保持现状，不打磨也不删除。
- 本轮不做 Xcode 工程与 CocoaPods 的模块发现（列为缺口，单独决定）。
- 不做类型检查器级别的解析；"按声明类型解析成员调用"列为后续可选阶段。
- 不改知识条目生命周期、搜索与向量、Guard 规则语义。
- 不改外层仓库的产品行为；外层只做接入所必需的改动，且要另行授权。

## 2. 分工决定（各取所长）

依据见 `engine-evaluation.md` 第 7、8 节。

| 职责 | 归属 |
|---|---|
| 文件结构、符号大纲、切片、锚点、Guard 查询 | 自有 tree-sitter 层，11 种语言同一路径 |
| TS/JS 调用点、同文件词法解析、导入绑定跨文件解析（含 NodeNext） | 自有层 |
| Swift / ObjC 的调用边、实例化边、类型层级、协议分发 | CodeGraph 原生模式 |
| TS/JS 的路径别名与 workspace 包导入 | CodeGraph 补位（自有层无目标时才采用） |
| 索引、代际、新鲜度、查询、分级策略 | 自有 SourceGraph |
| 模块发现与模块图 | 自有层 |

CodeGraph 的角色从"自有 AST 之下的单文件符号源"改为"索引旁边的外部链接器"：只贡献边，不贡献身份；
它的边按 `resolvedBy` 与置信度分为可信与候选两档，候选档不当事实。它不可用时索引照常产出，只是少一部分边。

## 3. 目标架构

### 3.1 层次

```
L0 输入      infrastructure/io           读取器、范围、清单（路径 → 内容哈希）
L1 语法      core/ast                    解析运行时、语言插件、提取器
L2 文件事实  core/facts（新）            一份文本 → 符号 + 导入导出 + 调用点；纯函数
L3 链接      core/linking（新）          词法链接、导入绑定链接、模块导入链接；纯函数
             infrastructure/analysis     外部索引器宿主：CodeGraph 原生进程 + 镜像目录
             service/source-graph/external  外部边导入、分级、端点对齐
L4 索引      domain | repository | service 的 source-graph
L5 协议      service/project-context     九种查询：文件类读 L2，关系类读 L3 / L4
L6 认证      service/project-context/foundation
L7 挖掘      service/plan、workflows
```

依赖只允许从下往上被引用：L5 可以用 L2–L4，L4 不得引用 L5。

### 3.2 事实模型

沿用 SourceGraph 现有四张表，不加迁移。边已有"调用点位置 + 起止符号 + 来源 + 置信度"字段。约定：

- 每条边在 `metadata.resolution = { linker, strategy, tier }` 里记录是谁、用什么策略解析的，分三档：
  - **确定**：自有的词法与导入绑定链接，有语法证明。`provenance = 'deterministic'`，置信度 1。
  - **可信**：CodeGraph 的高准确率策略（导入、限定名、类型接收者 ≥ 0.8、同文件精确匹配）。
    `provenance = 'heuristic'`，保留原置信度。查询默认返回，并标明来源。
  - **候选**：CodeGraph 的其余策略。`provenance = 'heuristic'`。查询默认不返回，也不进入任何事实结论。
- 未解析的调用点不入库，只在文件元数据里记计数；需要时由 L2 按文件现算。
- 符号标识带起始行以区分重载；索引是可重建的缓存，提取版本号进入代际身份。

### 3.3 链接器与唯一接缝

`ProjectCallResolver`（已存在）是唯一接缝，按顺序链式执行：

1. **词法**：同文件，来自现有 `fileFlow/normalize`，补上 Swift 的隐式 self。
2. **导入绑定**（TS/JS）：调用点的词法绑定指向一条 import → 解析目标文件（含 `.js`→`.ts`）→ 在目标文件的导出表里找符号，
   跟随 re-export 链。所需信息现有提取结果都已具备。
3. **外部边**：CodeGraph 原生索引按"文件 + 行 + 列"给出目标，经分级后采用；与前两者冲突时以自有结果为准并记诊断。

前两个自有链接器是纯函数，索引构建和 `file-flow` 按需解析共用同一份实现。

### 3.4 索引要回答的八个问题

1. 这个文件里有哪些符号。
2. 符号 X 调用了谁（同文件、跨文件，带分级）。
3. 谁调用了 X。
4. X 的类型层级：谁继承它、谁实现它。
5. 谁创建了 X 的实例。
6. 模块之间谁依赖谁，某模块被谁依赖。
7. 改了文件 F 会影响哪些文件与符号。
8. 一条证据引用对应的源码切片，以及它是否仍与当前内容一致。

### 3.5 CodeGraph 原生适配

- 在 Alembic 数据目录下建符号链接镜像，只链接盘点清单里的文件；`.codegraph` 索引库落在镜像根下，不进目标项目。
- 认证模式下镜像由读取器里的冻结字节落盘生成。
- 采用前核对 CodeGraph 记录的内容哈希与清单一致，不一致的文件丢弃其边并记诊断。
- 子进程常驻一个会话；首次全量建索引，之后增量同步。
- 版本进入索引代际身份与边的来源字段，不再作为跨宿主的硬性哈希门槛，也不再钉死补丁版本。
- `withCodeGraphProjectContextSession`、`CodeGraphProjectContextRuntime`、`getCodeGraphProjectContextIdentity` 保留签名，
  内部改为装配新接缝。`engineHash` 的取值会变一次，宿主侧以它为键的缓存会失效一次。

## 4. 处置清单

类别：**删** 无生产调用方，直接删除；**换** 新实现到位后删除旧实现；**移** 搬移或拆分，行为不变；**并** 多份合一。
"外层"列写明需要哪个外层仓库配合；没写的只动 Core。

### 4.1 分析侧

| 编号 | 类别 | 对象 | 行数 | 证据与兼容方式 | 外层 |
|---|---|---|---|---|---|
| A1 | 删 | `core/analysis` 的 `CallGraphAnalyzer`、`CallEdgeResolver`、`DataFlowInferrer`、`SymbolTableBuilder` | 1,156 | 四仓库生产零调用；替代入口为索引与链接器；`ImportPathResolver`、`ImportRecord` 保留 | Plugin 删 `test/unit/CallGraphAnalyzer.test.ts`（3,563 行，测的是 Core 的这套引擎） |
| A2 | 删 | `AstAnalyzer` 的 `analyzeProject`、继承图、指标聚合、`generateContextForAgent` | 约 350 | 生产零调用 | Plugin 3 个集成测试改用单文件入口 |
| A3 | 删 | `core/ast/ProjectGraph.ts` | 851 | 仅 Core 1 个测试 | — |
| A4 | 删 | `infrastructure/cache/GraphCache.ts` | 173 | 无消费者；`./infrastructure/cache` 其余导出不动 | — |
| A5 | 删 | `service/knowledge/CodeEntityGraph.ts` | 1,234 | 从未被构造；层级查询由索引的 `extends`/`implements` 边承接；`CodeEntityRepository` 因 Plugin 清表仍保留 | — |
| A6 | 删 | `./test-fixtures` 里对 A1–A3 的再导出 | — | 稳定出口，只减符号不减子路径；同步更新冒烟脚本与 `CorePackage` 测试 | 同 A1、A2；Alembic 的两个测试用到的符号不受影响 |
| B1 | 换 | 捕获式 CodeGraph 接入：`resources/codegraph/{frozen-io,input-bridge,project-analysis}.mjs`、`CodeGraphInputChannel`、`CodeGraphGitInput`、`CapturedCodeGraphCalls`、`CapturedCodeGraphIndex`、`CodeGraphFlow`、`withCodeGraphAnalysis`、`codeGraphSymbols`、`SourceGraphCodeGraphSymbols` | 2,184 | 换成原生适配（3.5 节）；`worker.mjs`、`CodeGraphProcess`、`CodeGraphProjectContract` 重写；`codeGraphSession.ts` 保留为兼容入口 | 无需改代码 |
| B2 | 换 | SourceGraph 的三条提取路径（正则、SDK 符号、AST 符号） | 约 450 | 统一读 L2 文件事实 | — |
| B3 | 换 | `file-flow` 跨文件目标来源 | — | 由自有导入绑定链接器 + 外部边提供；live 模式也可用（现在只有认证捕获时才有） | — |
| C1 | 移 | `core/analysis` 的提取器（`CallSiteExtractor`、`JsCallSiteExtractor`、`CallSiteNoisePolicy`、`ModuleSyntaxCollector`、`ImportRecord`）→ `core/ast/extract/` | 1,402 | `core/analysis/index.ts` 留作转发，导出键不变 | — |
| C2 | 移 | `AstAnalyzer.ts` 拆为运行时与注册表、单文件分析、Guard 查询 | 约 980 | `core/AstAnalyzer.ts` 留作门面，受祝福的导入不变 | — |
| C3 | 移 | `astFacts`、`FileSyntaxEvidence`、`fileSymbols/extract`、`fileFlow/extract`、`parserLanguage` → `core/facts/` | 约 1,000 | `./project-context` 的再导出保持 | — |
| C4 | 并 | 导入目标解析五份 → `core/linking/importTargets` 一份 | 约 350 | `ImportPathResolver.resolveIndexedFile` 为基础 | — |
| C5 | 移 | 通用哈希工具的导入改指 `shared/canonicalJson` | 12 处 | 行为不变 | — |
| D1 | 并 | 分析各区域内的扩展名语言表、忽略目录表 | — | 以 `LanguageService` 与 `SourceScanExclusions` 为单源；忽略表进入索引身份哈希，会触发一次重建 | — |
| D2 | 并 | 模块归属：发现层目标 → 模块种子 → 文件归属，一条链 | — | 认证里的路径启发式（含写死的项目名）随认证精简一并移除 | 宿主的种子推导副本随后收敛 |

### 4.2 认证

| 编号 | 类别 | 对象 | 行数 | 说明 | 外层 |
|---|---|---|---|---|---|
| E1 | 换 | foundation V2 → V3（第 5 节） | 8,097 → 约 3,000（估算） | V3 与 V2 并存到宿主迁完 | Alembic、Plugin、Agent 切换入口 |
| E2 | 删 | V1 入口、两个 readiness 评估器、依赖归属分类、谱系回执、准备与租约、详情预览、`projections` 占位 | 计入 E1 的减量 | 无生产读者或仅测试使用 | 随 E1 |
| E3 | 删 | `infrastructure/io` 的重放读取器与闭包再观察 | 约 600（估算） | V3 不做重放 | 随 E1 |

### 4.3 挖掘侧（Core 内）

| 编号 | 类别 | 对象 | 行数 | 说明 | 外层 |
|---|---|---|---|---|---|
| F1 | 删 | 旧 `ProjectSnapshot` 分支：简报里的 ast/callGraph/codeEntity/guardAudit 汇总、快照分析包、`projectSnapshotBuilder`、`SnapshotViews`、内部呈现器 | 约 3,000 | 宿主入口全走 ProjectContext 分支 | Alembic、Plugin 各删改若干测试 |
| F2 | 删 | `LanguageExtensionBuilder`、`TargetFileMapBuilder` | 1,028 | 只被死呈现器调用 | — |
| F3 | 删 | `service/plan/status` | 584 | 测试专用 | — |
| F4 | 删 | `MiningSessionStore` 未被调用的 API、`FileDiffPlanner.evaluate`、快照存储读取侧 | 约 800 | 无调用方 | — |
| F5 | 移 | 简报用真实的 ProjectContext 事实 DTO，不再伪装成旧图形状 | — | 修正"模块都是本地包""内部模块标成第三方"两处错标 | 宿主读取的简报键名保持 |
| F6 | 并 | ProjectContext 采集三份 → Core 一份，上限做成参数 | — | Core 现有采集器为基础 | Alembic、Plugin 改为调用 Core |
| F7 | 待定 | 维度完成流程：Core 的测试专用版本与 Plugin 的生产分叉 | 734 / 2,128 | 要么删 Core 这份，要么把 Plugin 的移回 Core | Plugin |
| F8 | 删 | 增强包里无人调用的四类钩子 | 约 2,500 | 生产只用 Guard 规则 | Plugin 3 个集成测试 |

### 4.4 严格生产

| 编号 | 类别 | 对象 | 行数 | 说明 |
|---|---|---|---|---|
| S1 | 删 | `StrictProductionAuthority.ts` | 2,846 | 只有 Core 测试调用 |
| S2 | 删 | 语义评审 V1–V4 旧版本 | 约 2,100 | Main 只接受 V5 |
| S3 | 换 | 事实执行里的见证层与重复的工件验证 | 约 800 | 随认证 V3 改为按文件哈希核对 |
| S4 | 不动 | 门禁 G1、准入、门禁 G2、预备持久化、覆盖、私有语料隔离、发布快照与路由 | 约 9,000 | 发布治理，不属于本次范围 |

严格生产另有一个需要所有者确认的疑点：没有找到生产代码生成分析师阶段的评审回执，只有测试夹具在生成。

### 4.5 保留不动

`core/discovery` 的各语言发现器与解析器、`core/ast` 的 11 个语言插件、`service/guard`、`service/project-context` 的
`space`、`repo`、`sourceSlice`、`anchorRange`、`capabilities`、`architectureIntelligence`、`dimensionPlanning` 处理器、
`domain/project-context` 契约、SourceGraph 的表结构、生命周期与查询服务、`workflows` 里宿主在用的会话、持久化、覆盖台账。
大文件（`repo.ts` 1,889 行、`capture.ts` 2,494 行等）只在所属阶段顺带按职责拆开，不单独立项。

## 5. 认证精简（V3）

### 保留的保证

- 输入是一份完整、稳定的清单：路径、内容哈希、语言、模块归属，加版本库修订号。
- 分析读到的每个文件版本都等于清单里的版本。
- 证据引用（文件 + 内容哈希 + 范围）可以随时用冻结字节复核。
- 工件内容寻址，身份 = 清单哈希 + 索引代际身份 + 请求输出哈希。

### 去掉的机制

- 重放执行与两次输出比对（确定性由"纯函数 + 固定清单"保证）。
- 输入闭包的持久化与逐项再观察（新鲜度改为核对清单内文件的哈希）。
- 重复盘点、请求矩阵身份、readiness 评估器、ownersV2、依赖归属、谱系回执、准备与租约。
- 工件里没有读者的字段。

### 结果

一次捕获从"两遍分析 + 三到五遍盘点"降为"一遍分析 + 一遍盘点"。文件级输出不再只取每种语言一个代表文件，
而是由索引覆盖全部文件。

### 代价

已存的 V2 工件不能被 V3 打开，需要重新捕获（工件本就可重建）。`sourceVectorHash` 的构成会变，
它是跨宿主的线上值，三个仓库要同一批切换。

## 6. 阶段与验证

每个阶段结束时 Core 可独立发布，前一阶段不依赖后一阶段。

| 阶段 | 内容 | 清单项 | 验证 |
|---|---|---|---|
| P0 | 环境与基准：修好测试环境；把四种语言的基准夹具与期望边放进 `test/fixtures`；记录现状分数 | — | `npm run check` 全绿；基准分数入台账 |
| P1 | 清除分析侧死代码 | A1–A6 | Core 检查全绿；Plugin 受影响测试全绿；生产导入扫描无新增缺口 |
| P2 | 理顺依赖：搬移与拆分，行为不变 | C1–C3、C5、D1 | 检查全绿；子区域依赖规则加入 lint 并通过；ProjectContext 输出逐字节一致（现有契约测试） |
| P3 | 统一提取，自有链接器进索引 | B2、B3（自有部分）、C4 | 基准上 TS/JS 跨文件可信边达到期望；Core 自身跨文件解析不低于探针的 2,477、Dashboard 不低于 943（现状 0 与 443）；live 模式 `file-flow` 有跨文件目标 |
| P4 | CodeGraph 原生适配，删除捕获式路线 | B1、B3（外部部分） | 基准上 Swift、ObjC 有可信调用边与层级边；必不该出现的边为零；外层四个调用点各自的测试通过；CodeGraph 缺席时降级路径有测试 |
| P5 | 协议读索引，外层接入 | D2 及宿主改动 | 八个问题在四种语言上各有端到端用例；Plugin 图查询改读索引；图门禁有可达的正向路径 |
| P6 | 认证 V3 | E1–E3、S3 | 捕获只跑一遍分析；三个宿主切换后各自全绿；旧入口删除 |
| P7 | 挖掘侧清理与严格生产修剪 | F1–F8、S1、S2 | 检查全绿；宿主简报与分析包的键名与预算不变 |

P1–P4 只动 Core（外加外层的测试文件）。P5–P7 需要改外层仓库的产品代码。

### 执行中的调整

- **D1 从 P2 移到 P3**（2026-10-01）。语言表与忽略目录表的各份副本并不相同：`sourceSlice/fileAccess` 不认 ObjC 等语言，
  SourceGraph 的盘点扩展名不含 `.m`、`.mm`、`.h`、`.dart`。合并会改变输出里的语言字段与索引的盘点范围，
  不属于"行为不变"的搬移，因此与索引重建一起在 P3 做，并配测试。
- **A2 的范围修正**。`_buildInheritanceGraph` 仍被单文件摘要使用，保留；删除的是项目级聚合、指标汇总与提示词渲染。
- **严格生产里的一个身份标签保持原文**。`StrictFactExecution` 把字符串 `project-context/shared/parserLanguage`
  哈希进后端加载回执；该模块已搬到 `core/facts`，标签不改，以免回执哈希变化。
- **P3 与 P4 重新切分**（2026-10-01）。原 P3 同时包含"自有链接器"与"索引统一提取"，而索引在 P4 接外部边时还要再改一次。
  为了让索引只重构一遍，改为：
  - **P3（已完成）**：新建 `core/linking`（词法链接、导入绑定链接、模块目标）；`file-flow` 在 live 模式下得到跨文件目标；
    补全 Swift 调用点提取。捕获式 CodeGraph 路线保留为回退，只处理自有链接器没解出来的导入调用点。
  - **P4a**：索引统一读 `core/facts`（B2）；自有链接器的调用边入库并带分级；增量构建重连依赖方；
    语言表与忽略目录表收敛（D1）；`ImportPathResolver` 并入 `core/linking`（C4 的剩余部分）；"索引不得引用协议层"进 lint。
  - **P4b**：CodeGraph 原生适配与外部边导入（B1、B3 的外部部分）；删除捕获式路线。

### P3 结果（2026-10-01，Core `aa7bdee`）

| 指标 | P3 前 | P3 后 |
|---|---|---|
| 基准 ts-nodenext 导入绑定 | 0 / 7 | 7 / 7 |
| 基准 tsx-bundler 导入绑定 | 0 / 3 | 3 / 3 |
| 基准 swift-app 同文件词法 | 0 / 4 | 5 / 5（一条期望由外部改归词法：init 体内的调用现在由自有提取覆盖） |
| Core 自身 live `file-flow` 跨文件目标 | 0 | 2,477（其中 2,003 条两端都解析到符号） |
| Dashboard live `file-flow` 跨文件目标 | 0（捕获式路线下 443） | 1,044（其中 694 条两端都解析到符号） |
| BiliDili（Swift）同文件已解析调用 | — | 1,070 |

不需要 CodeGraph 进程；整仓逐文件查询耗时 Core 5.8 s、Dashboard 1.3 s、BiliDili 1.4 s。

### P4a 结果（2026-10-01，Core `70bd54d`，Plugin `72feecf`）

索引从三条提取路径（正则、SDK 符号、摘要遍历）改为一条：所有语言读 `core/facts`。不启动 CodeGraph 进程。

| 指标（整仓全量构建） | Core（631 文件） | Dashboard（105） | BiliDili（170） |
|---|---|---|---|
| 耗时 | 4.0 s | 0.9 s | 1.3 s |
| 符号 | 10,036 | 1,128 | 3,371 |
| 文件依赖边 | 2,057 | 348 | —（Swift 无文件级导入） |
| 调用边 | 9,614（跨文件 2,479） | 1,976（跨文件 1,156） | 1,086（全部同文件） |
| 层级边 | 153 | 3 | 0（留给 P4b） |
| 解析失败文件 | 0 | 0 | 0 |

对照 CodeGraph 原生模式在 Core 上的数字：声明约 9,100 个、层级边 64 条、建索引 3.5 s。
P4a 之前这份索引只有文件依赖边，调用边与层级边为零。

同时做掉的事：

- 自有 TS/JS 符号补齐（顶层变量、接口方法签名、`#private` 成员、函数表达式），索引不再需要 SDK 符号。
- 语法包不认识的 `export type * from` 不再把合法文件判成语法错误（Core 有 8 个 barrel 受影响）。
- `.h` 按 ObjC 解析；清单默认包含 `.m`、`.mm`、`.h`、`.mts`、`.cts`、`.dart`、`.kts`；语言标签统一取自 `LanguageService`（D1）。
- 增量构建与全量构建结果一致，并有测试逐项比对；没改内容但导入了变化文件的文件会被重连。
- 一代索引分批写库：Core 的存储耗时 3.1 s → 0.8 s。
- 查询的低置信与歧义诊断不再受图连通度影响。
- 删除 `ImportPathResolver`（C4 完成）；新增层次规则"索引不得引用协议层"。
- 基准同时在 `file-flow` 与索引两个观察面上计分，分数一致。

对计划文字的两处偏离，如实记录：

- 3.2 节写"符号标识带起始行以区分重载"。实际沿用现有规则：只有同名冲突时才追加种类与位置。
  无冲突的标识不随行号变化，增量构建里未改文件的标识因此稳定。
- 外层只改了一条测试断言：Plugin 的 `ProjectGraphTool.test.ts` 断言"不经 CodeGraph 的实时查询列不出模块级变量"，
  这是对旧缺口的固定，补齐后改为断言能列出。

留给 P4b 的事项：

- Swift / ObjC 的跨文件调用边、层级边（BiliDili 现在只有同文件调用边）。
- ObjC 的调用点提取很弱（夹具 5 个 `.m` 文件只提取到 7 个调用点），`#import "X.h"` 不解析到文件。
- TS/JS 路径别名与 workspace 包导入。
- 现有一个与本轮无关的状态问题，留到 P5 决定：文档与配置文件（`.md`、`.json`、`.yml`）进清单后被记为
  "不支持的语言"并阻塞就绪，所以任何带 README 的真实项目，索引状态都是 partial、`ready` 为 false。

### P4b 第一部分结果：原生 CodeGraph 适配与外部边（2026-10-01，Core `7c7316f`）

宿主传 `codeGraph` 时，索引在自有部分之后用 CodeGraph 原生模式再跑一遍，把它解析出的关系作为独立来源采用。
不传时行为与 P4a 完全相同。

| 整仓构建（启用外部引擎） | Core | Dashboard | BiliDili | ObjC 夹具 |
|---|---|---|---|---|
| 总耗时 | 8.0 s | 1.9 s | 3.7 s | 0.4 s |
| 自有边（确定） | 11,824 | 2,327 | 1,086 | 2 |
| 外部边（可信） | 187 | 0 | 498 | 34 |
| 外部边（候选，入库但默认不可见） | 0（JS/TS 不留候选） | 0 | 1,146 | 5 |
| CodeGraph 交回的边 | 22,713 | 3,101 | 3,034 | 48 |

BiliDili 的跨文件关系从 0 变为 498 条可信边（调用 447、继承 22、协议 29）。人工抽查 76 条可信边：
名字层面全部指向正确声明；发现并已用规则挡掉的错误来源有三类——把 `extension Logger/String` 当成类型、
`super.x()` 被解析成方法自身、带接收者的调用按方法名撞上同文件属性。

基准（启用外部引擎）：Swift external 8/8、future 2/2；ObjC external 15/16；TS、TSX external 各 1/1；
禁止的边为零。没命中的两条有意留在候选档：`created.run()`（接收者来自工厂返回值）、`[service logout]`（不带参数的选择器）。

实现要点：

- 子进程 `resources/codegraph/native-worker.mjs`；镜像目录是符号链接，建在宿主私有目录
  `<dataRoot>/.asd/codegraph-sessions/native-*`，用完即删；两次运行结果相同，CodeGraph 的内容哈希与文件字节一致。
- CodeGraph 只贡献"位置 → 声明"，两端身份换成自有符号。分级规则与丢弃原因见 Core 的
  `docs/project-analysis-boundaries.md`"外部引擎的边"。
- 引擎缺席（没装、超时、出错）时索引照常发布，只少外部边；有测试。取消不算降级。
- 自有 ObjC 声明改用完整选择器命名（`initWithName:age:`），补上 C 函数与协议方法。

对计划的偏离与新发现：

- 计划写"TS/JS 的路径别名 → CodeGraph 补位"，照做了；但实测 CodeGraph 在 TS 上除别名外剩下的都是按名字的猜测
  （Core 6,404 条），所以 JS/TS 的候选边不入库，只收"已知类型的成员调用、同文件类型限定调用、非相对说明符的导入"。
- Swift 语法包落后于语言：`#if` 包住类型成员时整个类解析失败（BiliDili 155 个文件里 1 个），Swift Testing 宏、
  原始字符串等造成局部错误。把 `#if` 指令行空白化能修复前者，本轮没做，列为可选的后续项。
- 自有层不提取 ObjC 的消息发送（夹具 5 个 `.m` 只提到 7 个调用点），ObjC 的调用边目前全部来自外部引擎。

### P4b 第二部分结果：严格会话改用自有事实，删除捕获式路线（2026-10-01，Core `5a89e0e`，Plugin `76dc5cf`）

认证会话（`withCodeGraphProjectContextSession`）不再启动 CodeGraph 进程。会话里的符号、调用点、跨文件目标全部来自
自有文件事实与链接器；CodeGraph 只剩"索引的外部链接来源"这一个用途。

做了什么：

- 会话入口的名字与签名不变，内部是"普通会话 + 严格后端"。严格后端只管一件事：JS/TS 文件有语法错误、含本层不提取
  成员的声明形式（namespace、匿名 default）、或调用点提取没有完成时，返回明确的不可用，不给部分结果。
- `getCodeGraphProjectContextIdentity()` 改为报告自有分析引擎的身份（分析规则版本 + 语法包内容哈希），与 Node 版本、
  平台无关。`engineHash` 的值因此变一次，宿主以它为键的缓存与认证工件失效一次（3.5 节已预告）。
- 自有的 tsconfig / jsconfig 路径别名解析（`paths`、`baseUrl`、相对 `extends`、带注释的 JSON），协议与索引共用一份
  规则。配置经输入读取器读取：认证捕获记录读过的配置与"候选配置不存在"，重放缺记录时失败。
- 索引记录别名解析读过的配置文件；其中任何一份内容变化，没改内容的源码也重新链接（含经 `extends` 继承、名字不限的
  配置）。与别名无关的 JSON 变化不牵连源码。索引规则版本升到 v3。
- 同一行上的同名同类声明（getter 与 setter、单行重载）在文件事实层就带列范围，普通查询与严格会话结果一致。
- 删除 13 个文件：SDK worker、冻结 IO 适配、输入桥、项目解析脚本、进程管理、项目契约、输入通道，以及捕获式的调用、
  索引、flow、符号适配与调用解析接缝。`service/code-analysis` 目录不再存在。

| 指标 | P4b-2 前 | P4b-2 后 |
|---|---|---|
| 认证会话启动的进程 | 每个会话一个 SDK worker，每个读取器再建一张 SDK 项目图 | 0 |
| 会话对 Node 的额外要求 | 22.5+ 与额外启动参数 | 无（索引的外部引擎子进程仍需要 `node:sqlite`） |
| 认证会话里每个仓库的源码上限 | 2,000 个文件、32 MiB | 无 |
| 基准 tsx-bundler 的别名导入 | 只在认证捕获里能解析 | live 与认证都解析（导入绑定 4/4） |
| 本次提交的源码与资源 | — | +856 / −3,027 行 |

P0–P4 合计（`063adf2..5a89e0e`）：源码与资源 +6,074 / −9,481 行，测试 +3,858 / −1,768 行。

P4 的验证项逐条对照：

| 验证项 | 结果 |
|---|---|
| 基准上 Swift、ObjC 有可信调用边与层级边 | 有。Swift external 8/8，ObjC 15/16（索引观察面，启用外部引擎） |
| 必不该出现的边为零 | 是，`file-flow` 与索引两个观察面都为零 |
| 外层调用点各自的测试通过 | Alembic 的认证适配与 live SourceGraph 测试、Plugin 的图构建会话、认证入口、MCP 取消测试通过。Plugin 的安装包自检脚本要打包并联网安装，没有运行；它断言的内容已照原样写成 Core 的测试 |
| CodeGraph 缺席时降级路径有测试 | 有：没装、超时、出错三种；取消不算降级，另有测试 |

验证命令与结果见 `checks.jsonl` 的 `p4b2-*` 各条。Core `npm run check` 全绿（206 个测试文件、2,532 个用例）。
外层三个仓库的失败集合与基线逐条相同、新增 0，类型检查全过。Plugin 有 4 个测试钉着 worker 目录或旧提示文本，
按原意图改写，只改测试文件。整仓索引数字与 P4b-1 相同（`data/index-p4b2.json`）。

对计划的偏离：

1. **外部边没有进 `file-flow`。** 3.3 节写的是接缝链式执行"词法 → 导入绑定 → 外部边"，3.5 节写"认证模式下镜像由
   读取器里的冻结字节落盘生成"。实际做法：认证会话完全不跑 CodeGraph，外部边只进索引。原因：在认证会话里跑外部
   引擎，要把冻结字节落盘成镜像、保证两遍重放一致，并让每次捕获多付一遍建索引的时间；而这套机制在 P5（协议读索引）
   与 P6（认证 V3）里都会被换掉。后果：Swift / ObjC 的跨文件调用目标现在只能从索引查到，`file-flow` 里没有。
   P4 之前 `file-flow` 里也没有，所以不是回退，但清单 B3 的"外部部分"在这个观察面上没有交付，留给 P5。
2. **`CodeGraphGitInput` 与两个历史观察类型保留。** 清单 B1 把 `CodeGraphGitInput` 列为替换对象。它现在只剩一个
   用途：重新观察早期版本留下的、带 `codegraph-git` / `codegraph-input-view` 记录的认证闭包。新捕获不再产生这些
   记录。随认证 V3（P6）一起删。
3. **提示文本变化。** 严格会话的不可用提示去掉了 "CodeGraph" 字样（如 `Declaration coverage unavailable for …`）；
   错误码不变。
4. **`timeoutMs` 选项不再起作用。** 选项保留并标为废弃，宿主无需改动。
5. **路径别名改由自有层解析。** 第 2 节的分工表写的是"TS/JS 的路径别名与 workspace 包导入由 CodeGraph 补位"。
   认证会话不再跑 CodeGraph 之后，别名导入的调用目标会从认证的 `file-flow` 里消失；改为自有解析既不回退，
   live 查询也能用。索引里 CodeGraph 对别名给出的边与自有边重复，按重复丢弃。workspace 包导入见下面的新发现。

新发现：

- **workspace 包入口的导入，两个引擎都解析不了。** 例如 `import { helper } from '@demo/lib'` 指向 monorepo 里的
  另一个包。旧的捕获式路线遇到它，整个认证查询以 EISDIR 失败（试的 6 种写法全部如此）；现在查询正常返回，调用保持
  未解析。索引里 CodeGraph 交回的对应边属于按名字匹配，按规则丢弃。这是 P4a 列给 P4b 的事项里唯一没有落地的一条，
  需要自有解析（包名 → 包目录 → 入口文件）。数据见 `data/workspace-package-probe.json`。
- **外层有几处措辞已经过时，本窗口无权改。** Plugin 的安装包自检脚本
  `scripts/verify-codex-runtime-package-boundary.mjs` 的注释与输出仍写"启动真实 SDK worker""worker cleanup"；
  它的断言本身在新实现下成立。随 P5 的宿主改动一起更正。
- **外层仓库依赖数据库的测试在本机无法执行。** 三个仓库各自的 `better-sqlite3` 是按旧 Node 编译的：Plugin 84、
  Alembic 40、Agent 28 个用例在本轮改动前后都跑不了，它们钉着的行为没有被验证到。

### P3 留下的缺口（P4a 已处理的标注在后）

留给 P4a 的已知缺口：

- 跨文件目标已找到但调用方没对上符号：Core 474 条、Dashboard 350 条。原因是调用发生在匿名回调、`#private` 成员、
  嵌套函数、箭头函数常量里，而自有符号表还没有这些声明。**已处理**：符号补齐，索引把这类调用归到包住它的声明。
  `file-flow` 的调用方规则不变（只认直接拥有者）。
- ObjC 的 `.h` 没有解析器语言映射。**已处理**。`#import "X.h"` 不解析到文件：留给 P4b。
- 索引的盘点扩展名缺 `.m`、`.mm`、`.h`、`.mts`、`.cts`、`.dart`。**已处理**。

## 7. 风险

| 风险 | 应对 |
|---|---|
| 身份哈希变化使缓存失效（`engineHash`、索引身份、`sourceVectorHash`） | 每项只变一次，写进对应阶段的说明；宿主缓存按键自然重建 |
| CodeGraph 平台包 278 MB、建索引时子进程内存 370–720 MB | 外部链接器可选；缺席时只少一部分边 |
| 位置对齐对不上（Swift 约 5%，TS 字段级符号 20–28%） | 对不上的端点降级为文件级边，不丢弃也不猜 |
| V2 认证在过渡期仍要求重放结果一致 | 自有链接器是纯函数；镜像由读取器的声明清单生成，两遍输入相同 |
| 外层测试钉着将被删除的导出 | 每个阶段先扫描并列出要动的测试，与对应仓库一起改 |
| Swift 应用代码的跨文件调用仍大量落在候选档 | 如实呈现分级；"按声明类型解析成员调用"作为后续阶段 |
| 当前环境跑不了依赖数据库的 34 个测试文件 | P0 先解决（见第 8 节） |

## 8. 待你决定

1. **处置清单是否照此执行。** 尤其是 4.1 的删除与替换。
2. **本轮做到哪一段。** 只做分析侧（P0–P4），还是连同协议接入、认证与挖掘侧（到 P7）。
3. **外层仓库由谁改。** P1 起就要动 Plugin 的 4 个测试文件，P5 起要动产品代码。
   由本窗口直接改，还是只出清单交给各自窗口。
4. **测试环境。** `better-sqlite3` 是按 Node 22 编译的，本机只有 Node 24 与 25。
   需要你恢复 Node 22，或同意在 Core 目录执行一次 `npm rebuild better-sqlite3`（会下载或本地编译二进制，
   之后在 Node 22 下要再重编一次）。
5. **严格生产。** S1、S2 是否在本轮删除；分析师阶段评审回执无生产生成路径这一点是否属实。
6. **F7。** 维度完成流程以 Core 还是 Plugin 为准。
7. **提交方式。** 是否每个阶段在 `main` 上提交一次。

### 确认记录（2026-10-01）

- 范围：本轮做分析侧 P0–P4。协议接入、认证精简、挖掘侧清理与严格生产（P5–P7，含第 5、6 项）做完这一段后另行确认。
- 外层仓库：本窗口只改外层的测试文件，不碰外层产品代码。
- 测试环境：同意在 AlembicCore 重编 `better-sqlite3`。
- 提交：每个阶段验证通过后在各自仓库的 `main` 上提交一次，不推送。

### P4 完成后待你决定（2026-10-01）

1. **P5–P7 是否继续，按什么顺序。** 协议读索引与宿主接入（P5）、认证 V3（P6）、挖掘侧清理与严格生产修剪（P7）。
   这三段都要改外层仓库的产品代码，超出了"本窗口只改外层测试"的现有授权。
2. **外部边进 `file-flow` 的方式。** 建议按偏离 1 的做法：P5 让协议读索引，外部边随之进入协议的回答。
   另一种是先在 `file-flow` 接缝里直接接外部引擎，代价是认证会话重新依赖一个进程。
3. **workspace 包入口解析。** 建议作为 P5 的第一项，用自有解析实现，不依赖 CodeGraph。
4. **外层仓库的测试环境。** 是否同意在 Alembic、AlembicPlugin、AlembicAgent 各执行一次
   `npm rebuild better-sqlite3`，把那 152 个受环境限制的用例跑起来。
5. **Swift 语法包的缺口。** `#if` 包住类型成员时整个类解析失败（BiliDili 155 个文件里 1 个）。
   是否做"把 `#if` 指令行空白化再解析"的处理。
6. **索引的就绪状态。** 文档与配置文件进清单后被记为"不支持的语言"，带 README 的项目索引状态恒为 partial。
   P5 里需要定：这类文件不参与就绪判定，还是不进清单。
7. **此前记录、仍未处理的三项。** 宿主侧 `kind === 'spm'` 的判断与发现层的输出对不上；没有 Xcode / CocoaPods
   的发现器；自有层不提取 ObjC 的消息发送（ObjC 调用边全部来自外部引擎）。

### P5 确认记录（2026-10-01）

- "按你的建议继续 P5"：确认 P5；外部边经"协议读索引"进入协议回答；workspace 包入口解析作为
  P5 第一项、自有实现。
- "按照你的建议，持续执行完吧，P5 完成后进行下一步计划设计并执行推进"：连续执行，P5 完成后
  由本窗口设计下一段并继续。执行口径见 `p5-design.md` 第 1 节：必需的外层产品代码改动由本窗口直接做
  （各仓库 `main` 分阶段提交、不推送）；外层重编 `better-sqlite3` 没有明确同意，不做。

### P5a 结果：说明符解析只剩一份，并认得项目内的包（2026-10-01，Core `4ab5805`）

- `core/linking/moduleResolver` 是唯一的"说明符 → 文件"规则；协议与索引只提供读取通道。
  P4b-2 里在两层各写一份的别名加载逻辑随之删除。
- 新增：workspace 成员（`package.json` 的 `workspaces`、`pnpm-workspace.yaml`、`lerna.json`）、
  包自引用、`file:` / `link:` 依赖、`exports` 子路径与条件、`#` 说明符。
- 包入口指向构建产物时：包自己的 tsconfig 同时写明 `outDir` 与 `rootDir` 的，按它换回源码（算证明）；
  否则只剩"dist 对应 src"的目录惯例——协议不猜，索引收下并把经它得到的边标为可信档。
- 基准新增 monorepo 夹具：`file-flow` 导入绑定 4/4、惯例 0/1；索引 4/4 与 1/1；禁止的边为零。
- 分析身份升到 `alembic-analysis-v2`，索引规则版本 v4（宿主缓存与认证工件各失效一次）。

P4 留下的"workspace 包入口两个引擎都解析不了"这一条由此关闭。

### P5b / P5c 结果：索引回答关系问题，协议给出入口（2026-10-01，Core `7e472c1`）

| 指标 | 之前 | 之后 |
|---|---|---|
| 带 README 的真实项目的索引状态 | 恒为 partial，查询不给正文、永不就绪 | Core、Dashboard、BiliDili 均为 fresh，解析缺口 0 |
| 谁调用了 X（跨文件、反向） | 协议没有；索引的 `callers` 不分边的种类 | `callers`，只取调用边；Core 上约 50 毫秒 |
| 类型层级、实例化 | 没有查询 | `supertypes` / `subtypes` / `instantiations` |
| 影响面 | 一跳、双向（把被依赖的文件也算进去） | 只沿依赖方反向走，默认 3 跳，可到 8 |
| 模块依赖 | `module.inflow` 恒空；`map` 要调用方给种子 | `module-dependencies`；`repo` 给出 `modules` |
| 引用复核 | 协议不核对引用里的哈希 | `evidence`：是否仍与当前内容一致，一致才给正文 |

要点：

- 入口是 `@alembic/core/project-context` 的 `createProjectRelations`。回答用协议的符号、文件与引用；
  同一个声明的 `file-symbol` 引用与 `file-symbols` 查询给的逐字一致（测试直接比较两边的结果）。
- 每条关系带 `relation-site` 引用与 `resolution`（链接器、策略、分级、置信度）。
- 八个问题在 TS、JS、Swift、ObjC 上各有端到端用例（`test/ProjectRelations.test.ts`）。
- 模块划分的规则只有一份：多个构建目标时按目标，否则按源码根下的一级目录。BiliDili 上得到 20 多个
  SPM target 作为模块，以及由可信外部边聚合出的模块间依赖——Swift 没有文件级导入，这在以前拿不到。
- 整仓数字见 `data/relations-p5.json`。

对设计的一处调整：`p5-design.md` 写的是"`map` 在调用方不给种子时自己从发现层推出"。实际做法是
`repo` 给出 `modules`，宿主把它的引用原样传给 `map`。原因：`map` 对每个种子都要分析其全部文件，
无种子时默认全量会让 `repo` / `map` 的耗时在所有宿主上突然变化；而宿主需要的只是"不用自己推种子"。

没做的：Core 里另外两份种子推导（`plan/facts/collectProjectContext`、认证的路径启发式）没有动，
前者会改变 Plan 的行为，后者属于认证（P6）。

### P5d 结果：宿主接入（2026-10-01）

提交（各仓库 `main`，未推送）：Core `0583fed`、`6c93293`；Agent `42b0c7e`、`d08f8f6`；
Alembic `ce7af02`、`d9f27e3`；Plugin `955d2fa`。

| 指标 | 之前 | 之后 |
|---|---|---|
| Alembic 主进程里 Agent 的 `graph` 工具 | 上下文给的是 `projectGraph: null`，所有图动作不可用 | 概览、类、协议、层级、调用方、被调方、影响面、搜索 8 类查询有真实后端 |
| 图门禁的正向路径 | 只能靠改写措辞绕开；采集器只认类 / 协议的直连回执，真实工具的回执一条也收不到 | 真实查询 → 图引用 → 证据采集 → 门禁放行，端到端测试覆盖 |
| 图引用的写法 | Agent 自拼一行自由文本；名字或路径里带 pending / partial / stale 会被门禁误判为过期 | Core 一份生成与解析；门禁把结构化引用里的名字与路径当数据 |
| Plugin `alembic_graph` 的 impact / neighborhood | 只有锚点文件自己的出边 | 并入索引：谁调用它、谁导入它、隔着几层的依赖方；继承 / 遵循折成文件级 `dependsOn` |
| 类型的成员 | 只算写在类型体内的 | 含 Swift extension、ObjC 实现文件与分类里的成员 |
| ObjC 的类（接口在 .h、类扩展在 .m） | 按名字查询报歧义 | 识别为同一个类 |

实现要点：

- **图引用（Core）。** `formatRelationGraphRef` 把一条关系写成
  `graph:calls A -> B [relation-site:…哈希]`：前半给人看，方括号里是带发生位置与内容哈希的关系引用，
  可以用 `evidence` 查询复核。候选档、未解析、没有发生位置的关系不产生图引用。引用 id 的解析从服务层
  下沉到 domain，门禁（`graph-evidence`）据此区分结构化引用与自由文本。
- **Alembic 的适配层（`lib/tools/ProjectGraphPorts.ts`）。** 只做三件事：把模型写的实体名变成查询起点
  （`Type.member`、`路径#名字`、`路径:行号`、文件路径、`Type#member`、`-[Type sel:]`、带括号）；查询前把
  索引追到当前源码；把回答整理成事实加图引用。名字落不到声明上时返回"没找到 / 有歧义"与可重问的候选，
  不算工具故障；索引建不起来才是故障。方法覆写、扩展 / 分类两类查询没有索引事实支撑，保持不可用。
- **索引选项只有一份（Alembic）。** 挖掘准备阶段与图工具都从 `resolveSourceIndexOptions` 取选项，
  所以工具读到的就是挖掘时建好的那一代，不会互相判成过期。
- **Agent 的证据采集。** 认 `graph` 工具真实回执的包装层；宿主给了 `graphRefs` 就原样收下，不再另拼；
  多次查询轮流出引用（上限 8 条），先到的查询带回再多也不挤掉后面的。
- **Plugin 的索引库。** 放在宿主数据目录下的独立文件 `.asd/source-index.db`，只有源码索引的表；图工具的
  公开通道仍然没有主库句柄，也不创建主库。Core 为此提供 `openProjectRelationsStore`。
- **追索引的并发与复用收进 Core。** `ensureIndex` 对同一个项目根合并并发调用，带 `maxAgeMs` 时短期复用；
  两个宿主都只是在每次查询前调用它。

真实项目（BiliDili，226 个文件，Swift）：首次查询含建索引 4.3 秒，之后每次 20–90 毫秒；
`AppCoordinator.start` 的调用方给出 `SceneDelegate.scene`（`SceneDelegate.swift:25`，可信档）。
数据见 `data/graph-tool-bilidili-p5d.json`。

回归：Core `npm run check` 全绿（210 个测试文件、2575 个用例）。Agent 与 Plugin 的失败集合与基线相同
（只有各自 `better-sqlite3` 的环境问题），新增失败 0。Alembic 比基线多 1 个失败
（`V2ToolSystem > terminal.exec echo`），原因是另一个窗口在 AlembicAgent 的提交 `1cfe23a`
（没有沙箱执行器时拒绝终端执行）——重建 Agent 的 dist 后这个 Alembic 测试才看到新行为，与本次改动无关，
本窗口没有动它。三个外层仓库的类型检查与各项 lint 全部通过。

与设计的偏离：

1. **宿主的模块种子推导副本没有在 P5 收敛。** `p5-design.md` 写的是"P5 至少收敛 `map` 的种子"。
   读代码后发现这些副本就长在三份重复的 ProjectContext 采集器里（Alembic 的 `ProjectContextWorkflowFacts`、
   Plugin 的 `project-context-analysis`、Core 的 `plan/facts/collectProjectContext`），而合并这三份采集器
   本来就是 P7 的 F6。现在在宿主侧单独换种子，会改变挖掘简报里的模块清单，却没有 P7 才建立的对照手段，
   并且 F6 时还要再改一遍。P5 交付的是 Core 的那一条链（`repo.modules`，宿主不必再自己推）；
   副本的收敛并入 F6。
2. **Core 增加了设计里没有列的四项**，都是接宿主时由真实夹具暴露出来的：`members` 查询、ObjC 类的多处
   声明合一、独立索引库、`ensureIndex` 的并发合并与复用。门禁对结构化引用的识别也在其中——不改它，
   新打开的正向路径会被名字里的 pending 之类字眼误伤。
3. **图门禁按索引核验引用**仍然没有做（设计里列为待定项）。现在引用是可复核的，核验端口放进下一段。

遗留（不属于 P5 完成定义，记在下一段的输入里）：

- `alembic_graph` 的公开关系种类表里没有继承 / 遵循；现在折成文件级 `dependsOn`。加种类要改公开 schema。
- `alembic_graph` 的 impact / neighborhood 只接受文件锚点（`file:` 节点 id）；以符号为锚点的遍历仍走宽构建。
- Agent 的 `graph` 工具里方法覆写、扩展 / 分类两类查询不可用（索引没有对应事实）。
- Swift 协议里的方法要求没有被提取成成员（`members` 对 Swift 协议返回空）。
- Alembic 的生成运行时还有一条从不赋值的 `strategyContext.projectGraph` 通道（同步接口，只用来补
  `referencedFiles`），保持为 null；图事实现在走工具通道。

### P6 / P7 结果（2026-10-01）

提交（各仓库 `main`，未推送）：Core `1debd7f`、`f6f3b1d`、`5b2d2f8`（P6），`2ba6c20`、`3357071`、`5b83ff6`（P7）；
Plugin `10e1cea`、`fcb8226`；Alembic `77ea1c7`。

动手之前做了一次权限核对（`p6-p7-design.md` 第 1.1 节）：认证机制是 7 月 P0 需求验收过的地基，
原计划第 5 节列的"去掉的机制"里有几项会收回当时验收过的保证。据此 P6 只做了"换做法、保证不变"的两步，
其余留给用户决定。

| 指标 | 之前 | 之后 |
|---|---|---|
| Main 的认证捕获在真实项目上 | 就绪失败，入不了库，计划门中止（两个项目都是） | 就绪通过并入库 |
| 没有归属目录时的依赖决议 | Core 不出；Plugin 在端口外补造，Main 没有 | Core 的端口自己出，Plugin 的补丁层删除 |
| 一次捕获里分析请求的执行次数 | 每个请求两遍 | 一遍；工件逐字节不变 |
| 一次捕获的耗时（就绪通过后量） | AlembicCore 副本 62.1 秒，BiliDili 17.4 秒 | 36.0 秒，10.4 秒 |
| 7 月的验收审计（SP、MR 两个范围） | 通过 | 通过；SP 的 `artifactId` 与改动前相同 |
| Core 里挖掘侧无调用方的代码 | — | 三个提交合计删 6,185 行、增 128 行（F1–F4，含对应测试） |

P6 的要点：

- **依赖证据（P6a）。** 观测数等于决议数这条守恒，在有目录与无目录两条路径上都由 Core 的 host port 保持。
  无目录时按名字归类：声明过的内部模块没解析上仍是确认缺陷，其余记为预期外部；依赖图的对账数字取自
  图里真实的外部热点，不再照着决议反填。没有删依赖归属机制本身。
- **一遍分析（P6b）。** 捕获内不再重放。`replayOutputHash` 取这一遍的输出哈希。离线重放的能力与测试保留。
- **一遍盘点（P6c）取消。** 盘点相关的全部宿主调用合计不到 1 秒，而它们是 7 月验收过的防线。

P7 的要点：

- **F3**（Core `2ba6c20`）：`service/plan/status` 整个删除，四个仓库的生产与测试都没有使用者。
- **F1 + F2**（Core `3357071`）：旧项目快照分支——快照构建器、分析包构建器里的快照一半、简报里的 AST /
  实体图 / 调用图 / Guard 汇总、内部呈现器、基于快照的维度选择、目标文件映射，以及只被它们使用的语言扩展表。
  简报保留 `ast`、`keyAbstractions`、`codeEntityGraph`、`callGraph`、`guardFindings` 这几个键及其"没有数据"的取值。
  对照：两个真实项目上由 ProjectContext 构建的简报与分析包，改动前后逐字节相同
  （`probes/briefing-before-after.probe.test.ts`）。
- **F4**：`MiningSessionStore` 只留有调用方的成员（673 → 230 行），序列化形状不变；
  `FileDiffPlanner.evaluate` 与快照存储的读取 / 比较一侧删除，写入一侧不动。

回归：每一步之后 Core `npm run check` 全绿（最后一次 208 个测试文件、2,567 个用例）；三个外层仓库类型检查通过，
测试失败集合与基线相同。外层为配合改了三处测试（两处钉着"记录与重放各提取一遍"，一处测的是已删除的读取一侧），
新增一个 Plugin 测试覆盖"带外部依赖的真实捕获"。

与设计的偏离：

1. **没有删依赖归属，也没有做一遍盘点**——见上，理由与数据在 `p6-p7-design.md`。
2. **P6d、P6e、S3 没有做**，等决定。
3. **`createHostAgentWorkflowSession` 从根入口删除。** 它是冒烟脚本里登记的"必须存在的根导出"，也在
   `CorePackage` 边界测试里；但四个仓库没有任何调用方，而且它的入参就是已删除的项目快照。冒烟脚本与边界测试
   改为检查 `buildProjectContextMissionBriefing`。
4. **语言扩展表是内容，不只是代码。** 14 种语言的典型模式 / 反模式 / Guard 建议 / Agent 注意事项（约 900 行），
   自宿主改走 ProjectContext 简报起就没有进过简报（`languageExtension` 恒为 null）。按计划删除；
   最后带着它的提交是 Core `2ba6c20`，要恢复可以从那里取回。

遗留：

- `PipelineFillView` 等几个只在类型层面被引用的旧快照类型还在（`types/ProjectSnapshot.ts`、`SnapshotViews.ts`）；
  公共 API 收口记录里登记过其中一个，没有随这次一起动。
- `bootstrap_snapshots` 两张表现在在 Core 的这条路径上只写不读：主体的 AI 管线每次都写，读它的只有 Plugin 的
  计数与仓储类。要不要继续写，是主体侧的决定。
- `buildEvidenceStarters` 里 AST / Guard / 调用图三个分支在两个生产调用点都恒为空；`panoramaResult` 分支在简报
  路径上因为键名对不上而不出内容。这两处属于 F5（简报改用真实事实 DTO），会改变简报内容，没有在这次做。
- Main 的认证捕获现在能通过，但它的清单策略按目录名排除 `coverage`，并且不含 `.cjs`、`.mts`、`.cts`；
  多仓库范围里仓库之间的依赖在没有归属目录时仍被记成外部。

### P6 / P7 确认记录（2026-10-01，用户经提问卡回答）

- **依赖归属：让宿主接上目录。** 由 Core 从清单里的 package 元数据生成归属目录，Alembic 与 Plugin 捕获时带上；
  在五仓与 BiliDili 上验证；动另外两个仓库的产品代码要等那边的会话收尾。不删这套机制。
- **简报改用真实事实、三份采集器合一（F5、F6）：做，先出对照，确认后再提交。**
- **增强包里没有调用方的四类钩子（F8）：先留着。** 等"框架维度要不要回到挖掘里"另行决定。
- **严格生产：只删 Core 版维度完成流程（F7）。** `StrictProductionAuthority` 与语义评审旧版本（S1、S2）
  本窗口不动，交给 08-04 那份需求的总控。
- 没有单独提问、按建议处理的：一遍盘点撤回；V1 兼容入口与只有校验器读的字段暂不删；图门禁的内容核验保持默认关闭；
  模块归属换成发现层的划分先出前后对照。

### 确认之后的进展（2026-10-01）

- **F7**（Core `c0ffbb7`，Alembic `3462f36`）：Core 版维度完成流程删除，四个仓库没有生产调用方。Plugin 的
  `project-context-analysis` 用到的 `HostAgentSessionContainer` 类型改由 `HostAgentMissionWorkflow` 导出。
- **依赖归属目录**（Core `53f9460`、`d33122e`，Alembic `3a85e99`）：`buildProjectContextDependencyOwnershipV1`
  从认证清单里的 `package.json` 与 `Package.swift` 生成目录，验收审计脚本改用同一份实现；主体捕获时带上目录。
  - 主体的清单策略不收 `.json`，所以主体的目录目前只有 Swift 条目；JS 包要被认出来，得先定清单策略。
  - 带目录后依赖判定更严：同一个名字被不止一个模块声明且真被 import，或 import 了包没有导出的子路径，会判为
    确认缺陷、捕获不通过。这是 7 月的既定语义，接上目录后才会真的触发。
  - 被目录绑定的模块在请求矩阵里各多出一组按模块的行（BiliDili：63 → 111 条请求）。
  - "本仓库内部"的决议只在私有别名（`#name`）时要求恰好一个目标文件；包名、导出子路径、Swift 模块名不带目标。
    这是 7 月留下的一处自相矛盾，修掉之后真实捕获才过得去。
  - Plugin 已接（Plugin `4fff25b`，2026-10-06）：生产者与实时复核都先按清单里的包清单文件生成目录再枚举，
    目录哈希只在有条目时进配置哈希；只提交本窗口的四个文件。Plugin 的 `better-sqlite3` 是按 Node 22 编译的，
    不重编，验证时把它别名到 Core 已重编的副本；前后对照失败集合只差一条、且是基线里的旧断言。
  - 五仓库的现场审计被另一个会话的写入打断（源码漂移），没有重跑；用快照副本比过新旧两个目录生成器，分类一致。
- **F5**（Core `86c2b3d`，2026-10-05 确认后提交）：简报里描述项目结构的各段改为各读一份事实（目标文件数按
  口径 A，依赖图取清单声明的），对应表与两个真实项目的前后对照在 `f5-briefing-comparison.md`。
  `map` 的三类汇总加了结构化字段（只增）。
- **F6**（2026-10-06，用户看过对照后决定：按建议提交、主体不设上限、补丁套上；Core `c4f7e19`、Alembic `16f3d90`、
  Plugin `f3a9972`）：Core 的 `collectPlanProjectContext` 成为三个宿主共用的采集器
  （种子只来自仓库的模块划分；上限、范围、来源标签是参数；明细与截断都按文件数留大的；`source-slice` 的范围
  按文件行数收口），Alembic 的 `buildProjectContextWorkflowFacts` 改为调用它（1,674 → 1,230 行）；Plugin 的
  一半先以 `data/f6-plugin-adapter.patch` 在 Plugin HEAD 快照上验证，用户确认没有并行任务后套上：补丁只暂存到
  索引，工作树与另一会话的租约保护改动三方合并（无冲突），提交只含本窗口的四个路径。主体的模块种子默认不设上限
  （旧默认 6 按文件数留大的会留一半测试目标）。设计、前后对照与决定见 `f6-collector-comparison.md`。
  - 后续（按建议做）：json 不再算模块文件（Core `0ab564e`）；Plugin 图工具自己的"值得当模块种子"的扩展名表随之
    去掉 json（Plugin `0c78daf`），否则只有 json 的目录会被当种子、Core 查不到代码文件而把图降级。
  - 10-07 修正两处（`f6-collector-comparison.md` 3.7）：F6 把宿主扫描预算（默认 500）传给了 `repo`，划分被截断，
    AlembicCore 只剩 9 / 17 个模块，改为预算只管源码清单（Core `d289100`）；主体的 ProjectMap 模块在没有 ProjectScope
    的项目上恒为空——覆盖台账把所有 `module:root` 开头的 id 当聚合轴，而这类项目 repoId 就是 root（Core `0baabde`，
    AlembicCore 0 → 16 个模块）。
  - F6 后续包（10-07，`f6-followup-package.md`）：`map` 带回模块明细、明细非测试模块优先（Core `3530291`，Plan 路径
    AlembicCore 37 → 3 个请求、41 → 24 秒）；`repo` 要 map 汇总时用自己的划分当种子（`1f40361`）；`module` 目录无代码的
    报错写明目录（`0ebb510`）；简报代表文件只挑代码（`102a016`）；Plugin 图工具的模块种子与节点改读划分、冷启动不设种子
    上限（`fd2bd30`，AlembicCore 的图从 degraded 变 ready、12 个文件"模块"变 16 个划分模块）。
- **P6e**（2026-10-05，决定包 `p6e-ownership-comparison.md`，用户决定四项都按建议做）：Core `671d3c5`
  （发现层三处缺口：应用壳与子包测试被漏掉、同名 target 取错文件、目录模块与 target 重名）、`17f6324`
  （相对路径 import 按目标归类，捕获把清单策略传给端口）、`0e26ba8`（认证清单的归属改用仓库的模块划分，
  种子按划分取名，包清单为目录下的模块作证，写死的 `BiliDili` 规则删除）；Alembic `a57b9bd`（覆盖消费方豁免
  构建清单）。真实捕获：BiliDili 71 条请求通过；AlembicCore 快照 45 条请求通过、99 秒。
