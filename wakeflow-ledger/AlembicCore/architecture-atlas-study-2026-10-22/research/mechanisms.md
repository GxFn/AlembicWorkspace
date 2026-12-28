# Wakeflow Atlas 阅读器与验证机制学习记录

日期：2026-10-22。范围：只读研究参考实现，服务于 AlembicCore 的方案设计；没有创建 Atlas、修改产品源码或修改 Wakeflow。下文 `Atlas/` 指 Wakeflow 仓库的 `wakeflow-architecture-atlas/`，`Wakeflow/` 和 `AlembicCore/` 分别是两个源码仓库根；代码定位均是本次读取工作树的文件与行号。

## 1. 源码核对结论

### 1.1 四层职责值得学习，但不能把它们当成同一种证明

1. **内容层**：`maps/**/*.md` 的正文、frontmatter、Mermaid 和证据表保存架构陈述；`plans/**/*.md` 保存审阅过程与快照。Atlas 的 AGENTS 明确规定 maps 是内容正典，阅读器和导出物只是派生阅读面，源码/Schema/聚焦测试优先于历史审阅自述（`Atlas/AGENTS.md:13`、`:20`）。
2. **阅读层**：浏览器打包这些 Markdown，提供路由、搜索、目录、图形交互和证据定位。它不扫描产品源码，不查询业务状态，不运行产品测试。
3. **静态核验层**：检查 declared sources 的字节指纹、部分语法形式的静态引用与直接导入、边证据表、测试符号锚点、链接和隔离条件。
4. **渲染核验层**：浏览器实际 parse/render Mermaid，保存回执；命令行再比对源摘要、图数和声明的渲染版本。它与业务正确性、产品验收分别成立。

这四层中最值得迁移的是证据分层及可回到原文的关系，不是已有页面数量或“绿色”样式。

### 1.2 内容加载、搜索、路由

| 机制 | 源码事实 | 迁移含义 |
| --- | --- | --- |
| 构建期加载 | `import.meta.glob` eager 载入 maps 与 plans 的全部 Markdown，并把指定 JSON/PNG/JPG/MJS 文件打包为 URL（`Atlas/src/main.ts:75`）。 | 是可静态部署的阅读器；没有运行时内容服务。历史 plans 也进入全站搜索。 |
| 元数据与身份 | YAML frontmatter 解析后，文档 ID 来自 maps/plans 相对路径，标题来自正文第一个 H1，搜索索引是标题与全部正文的小写文本（`:118`、`:133`）。 | 文件路径就是路由身份；改目录要迁移链接。frontmatter 当前只是 TS 类型断言，并非浏览器端 schema 验证。 |
| 当前审阅快照 | 固定读取 `maps/02-file-review-index.md` 的 `reviewSnapshot`（`:82`）。`plans/review-*` 只有显式被选中的目录保持当前分组，其余强制转为 historical；使用目录后的 `/` 区分同名前缀（`Atlas/src/document-state.ts:23`）。 | 可复用明确选中快照的思想；不能复制此文件名约定而不建立 Core 的当前快照入口。 |
| 搜索 | `includes` 子串搜索，按文档既有排序取前 10 项；无相关性排序、语义检索、状态过滤或全文索引服务（`Atlas/src/main.ts:941`）。 | 不应将其宣传成 Alembic 搜索能力演示；它仅用于图谱文档阅读。 |
| 路由与链接 | `#/home` 与 `#/doc/<id>?anchor=<heading>`；Markdown 相对链接被重写为内部路由，标题通过 slug + 重复计数生成 ID（`:401`、`:433`、`:489`、`:980`）。 | 可保留静态 hash 路由；验证器目前仅验证链接目标文件存在，未验证 fragment 标题。 |
| 渲染安全与并发 | Marked 生成 HTML 后 DOMPurify 清洗；renderGeneration 阻止过期异步渲染覆盖新页（`:344`）。主题保存在 localStorage，切换主题重新渲染 Mermaid（`:212`）。 | 阅读层依赖与生产 Core 完全不同，应留在独立子项目。 |

首页 25 个入口、项目名、六层/十切片、MCP/Pod/宿主等说明全部是 `renderHome` 中的 Wakeflow 固定文案与路径（`Atlas/src/main.ts:266`）；导航分组名也是 `GROUP_LABELS` 常量（`Atlas/src/document-state.ts:43`）。它们不是自动由源码推导的架构。

### 1.3 图形交互实际能力

普通 Mermaid 图走 `renderMermaidDiagrams`：根据 flow/sequence/state 设置阅读样式，提供缩放、拖动、阅读视图、全图、1:1、全屏和双击复位。事件采用 AbortController 与 ResizeObserver 清理（`Atlas/src/main.ts:503`、`:581`、`:563`）。默认隐藏边标签中的 E-ID，但保留 token，选中后可滚动到正文首个匹配的 `td/code/li`（`:839`、`:899`、`:924`）。这是原文定位，不是运行代码或验证证据。

当 frontmatter 为 `viewType: file-dependency` 时，阅读器先使用独立的 Cytoscape + ELK 探索器，失败才回退 Mermaid（`Atlas/src/main.ts:510`）。探索器支持文件名/路径/F-ID 搜索、普通导入与合同关系筛选、1-hop、上游、下游、入口概览、全图、全屏、入站/出站计数、节点/边 inspector 和证据定位（`Atlas/src/dependency-explorer.ts:65`、`:229`、`:258`、`:277`、`:309`、`:779`）。

必须保留的限制：

- 交互图从手写 Mermaid 解析，**不直接从 AST 构图**。解析器只认识特定整行的 subgraph、`id["label"]` 和 `a -->|"label"| b` 形式（`Atlas/src/dependency-explorer.ts:423`）。存在未识别行时不保证报错；只要得到部分节点就可能展示部分图，因此“能看见图”不证明原图全部被解释。
- 文件身份优先取正文节点映射表中的完整路径；同名 `service.ts` 不再靠 basename 猜测（`Atlas/src/document-state.ts:36`、`Atlas/src/dependency-explorer.ts:465`）。没有 F-ID 时会用第一条相邻边的 E-ID 作为节点定位 token（`:489`），所以节点按钮并不总能定位独立文件证据。
- 节点分层与颜色按 `ROOTS/HOST_ENTRY/DOMAIN/HOST_IMPL`、`src/hosts`、`src/entrypoints`、`src/capabilities|governance` 和 generated 路径分类（`:470`、`:494`），是 Wakeflow 假设。Mermaid 的语义着色也通过标签中的 Controller/Agent/公共MCP/公开3工具等关键字判断（`Atlas/src/main.ts:795`）。这些颜色不能作为来源权威判断。
- `createElements` 只建立文件节点与边，没有建立 compound group 节点（`Atlas/src/dependency-explorer.ts:512`）。已有 group 信息主要用于节点分类、图例和详情，不能据此宣称实现了真实分组折叠。
- 入口概览最多选 8 个高连接度/源节点，属于阅读启发式，不是实际公共入口清单（`:859`）。ELK 在 3.5 秒或 layoutstop 后检查坐标，必要时回退 breadthfirst（`:691`）。
- Mermaid 与 Cytoscape 都是当前文档图的视图，计数只表示这份图建模的子集，不代表整个仓库。

`styles.css` 使用三栏阅读布局（`:243`）、固定图画布与全屏状态（`:498`）、960px 隐藏右侧上下文面板以及 820px 移动导航（`:826`）、窄屏依赖详情浮层（`:1320`）和横向滚动证据表（`:1837`）。这些是可参考的阅读设计。当前研究仅审阅 CSS/DOM 实现，未做新的浏览器视觉或无障碍验收。

### 1.4 审阅控制台的数据来源

控制台只在固定文档 `01-overall-architecture/review-evidence` 且 `viewType=evidence` 时挂载（`Atlas/src/main.ts:355`）。它从渲染后的 HTML 中查找标题恰为“工作树路径分布”“最近关闭证据与活跃快照”“当前风险”的表格/列表，再放到“D0：当前变更影响”之前（`Atlas/src/review-dashboard.ts:25`）。缺少这些结构时提示读正文，不生成结论。

路径总数由手写表中的数字相加；分类按“测试”“Schema/生成合同”“文档”文字判断；基线测试数从包含 npm test/TypeScript 的表格结果中匹配“数字 项”；未验证提示按文字关键字判定（`:44`、`:185`、`:201`、`:215`）。点击卡片仅回到源表行（`:226`）。其说明明确不替代 Git diff、测试或权威记录（`:256`）。

因此可借鉴“从正典内容派生交互摘要”的原则，但 Core 不能把这个控制台当实时测试仪表盘。Foundation、治理、双宿主 smoke、发布一致性检查等固定文案（`:75`、`:108`）应重新设计为 Core 的真实验证类别；脆弱的中文标题/关键词/列位置解析也不应照搬。

### 1.5 状态与陈旧检测

`TruthKind` 有 current-code、in-progress-worktree、stale、historical、target-design 五种状态；未知值显示未核验，不能变成 current（`Atlas/src/document-state.ts:1`）。浏览器状态标签仅显示 frontmatter 以及当前审阅快照分组结果，**浏览器不重新计算 sourceFingerprint**（`Atlas/src/main.ts:376`）。直接运行 dev/build 可以显示尚未经过当前来源检查的元数据；“当前”标签本身不能证明工作树未变。

指纹输入合并 `sourcePaths/schemaPaths/testPaths/refreshTriggers`；每条模式都必须匹配，结果去重排序后把路径与文件字节一起做 SHA-256（`Atlas/scripts/atlas-validation.mjs:84`）。这个设计能捕捉已声明输入的字节变化；没被声明的文件或新能力不会自动进入证据分母。

结构检查允许 `truthKind=stale` 对应不同指纹，`--require-current` 则要求所有声明指纹均匹配；标 stale 但指纹已一致也报错（`Atlas/scripts/check-atlas.mjs:37`）。检查不重写摘要、不自动判断语义、不自动更新状态；人工必须重新读真实差异再改图、证据与标签。

## 2. 校验器能证明什么、不能证明什么

| 检查 | 实际保证 | 明确不保证 |
| --- | --- | --- |
| Source AST | SWC 解析 TS，收集 import/re-export 模块字符串和函数、类、类型、变量、类方法声明（`atlas-validation.mjs:19`）。 | 不要求符号 public/export；不核验 `package.json` exports；不区分 type-only 与 runtime import；不解析真实调用关系。 |
| 文件导入边 | 仅索引 `src/**/*.ts`、`tooling/**/*.ts`；只处理相对导入，拼接路径并把 `.js/.mjs/.cjs` 变成 `.ts`；对 `file-dependencies.md` 里被识别的边确认目标存在于集合（`:65`、`:125`；`check-atlas.mjs:28`）。 | 不含 Core 脚本 `.mjs`；不完整支持 NodeNext/包名/别名/目录解析；不区分纯类型边；不包含动态 import；不检查图是否遗漏真实导入。 |
| 代码与测试锚点 | 反引号中的限定目录/扩展名引用必须存在；`#symbol` 必须在对应索引集合（`:137`）。测试集合通过遍历所有 AST Identifier 与成员对建立（`:42`、`:58`）。 | 测试仅 import 某符号、局部同名标识符或类型引用，也会满足名字存在；不证明调用、断言、分支覆盖、最近执行或通过。 |
| 边级证据 | 所识别箭头必须恰有一个数字 E-ID，该图后真实 GFM 表中恰有一行；图后立即有中文术语标题并含中文 accTitle/accDescr（`:97`、`:101`、`:151`）。 | 正则未覆盖所有 Mermaid 合法边语法；表行存在不证明代码/测试真实支持关系，也不检测图中未建模的业务路径。 |
| 测试证据列 | `testEvidence: anchored` 时，真实证据表要有测试列；必须给测试符号锚点或明确未覆盖/间接覆盖并给理由；裸文件名不能充当覆盖（`:177`、`:187`）。 | “间接覆盖”依然需要测试锚点；检查不运行测试，不判定断言是否真的匹配 E-ID 所述行为。 |
| 文档链接 | 相对链接文件存在（`:208`）。 | 未验证 heading fragment、外部 URL 的可达性、锚点所指语义。 |
| 来源指纹 | declared inputs 的路径与字节一致（`:84`）。 | 没有内容覆盖完整性证明、作者审阅证明或产品语义证明。 |
| Mermaid 回执 | 图源摘要、声明 Mermaid 版本、唯一 file/ordinal、pass 状态、正尺寸与图数相符（`:217`）。 | 不现场启动浏览器；不证明图中文字无溢出、连接无歧义、颜色可访问或依赖探索器与 Mermaid 等价；不证明产品行为。 |

“仅导入”和“未导出声明”这两点已用只读函数调用核对：`referencedSymbols('import { doWork } ...').has('doWork')` 为 true；`parseSource('function internalOnly() {}').symbols.has('internalOnly')` 为 true。源代码使用的是集合成员检查，不是 TypeScript 符号绑定或动态覆盖度。

`type-only` 边不应被 Core 当作运行依赖。Core 当前 layer-contract 明确将 runtime imports 与 type bridges 分开，并有子域规则及有理由的例外（`AlembicCore/scripts/lint-layer-contract.mjs:1`、`:15`、`:43`）。Atlas 把它们都叫“导入”尚可作为静态结构图；若套用成 Core 分层运行图，语义就不诚实。

### 2.1 渲染回执的具体链路

- `scripts/mermaid-validation.html:3` 载入 maps 的全部 Markdown，`:6` 逐图计算 SHA-256、Mermaid parse/render，并检查 SVG viewBox 非空、记录文本数与 bounds。
- 该页将结果 POST 到 `/__atlas-render-receipt`；Vite middleware 仅接受固定 localhost origin、POST、有界请求体，输出到固定 `plans/evidence/current-mermaid-render.json`，不接受调用者给目标路径（`Atlas/vite.config.ts:15`）。**打开这个验证页会写参考项目 plans，不能当只读预览。**
- `check-diagrams.mjs:7` 读取已有回执，`:10` 重算图源摘要并交给校验函数。`verifiedAt` 只校验能解析，不设保鲜时限（`atlas-validation.mjs:220`）；图源没变时旧渲染回执可以继续有效。
- 阅读器的 ELK/间距/主题参数（`main.ts:223`）与验证页参数（`mermaid-validation.html:4`）并不完全相同；回执也不检查 Cytoscape 的解析和渲染。因此图回执不是最终阅读页面的视觉验收。
- HTML 内的 `rendererVersion: '11.17.2'` 是硬编码（`mermaid-validation.html:7`），`check-diagrams` 从 package.dependencies 读取期望版本；迁移升级必须消除或同时维护这两个来源，不能盲信字符串代表实际加载二进制。

### 2.2 独立 package 与根漂移汇总

Atlas package 的 `check` 顺序为 helper tests → 阅读器 typecheck → current source check → 已有图回执复验 → Vite build（`Atlas/package.json:7`）。因此它不是完全只读命令；build 输出到根 `.build/wakeflow-architecture-atlas`，并启用 emptyOutDir（`Atlas/vite.config.ts:51`）。

隔离检查会检查根 workspaces/scripts、根 tsconfig 与 `.dependency-cruiser.cjs` 的字串引用，以及根忽略规则和 AGENTS/CLAUDE 文件（`Atlas/scripts/check-atlas.mjs:46`）。它硬读取 `.dependency-cruiser.cjs`；AlembicCore 当前没有该文件。它还硬要求 16 个 Wakeflow 专题（`:54`），这个清单与 UI 的第 17 专题也不是同一自动来源。

Wakeflow 根 `tooling/atlas/drift.ts:56` 只是独立脚本的适配器：调用 `check-atlas --require-current`，按 maps 的专题目录统计 stale；从 README 的中文句式提取 baseline SHA（`:31`），用 `git diff baseline..HEAD -- src tooling` 得到提交间改动（`:40`）。这份 changes 列表不包括未提交改动、tests、docs；底层 sourceFingerprint 仍独立读取已声明的当前工作树字节。任意 report.ok=false 都返回 `atlas-fingerprints-stale` reason（`:103`、`:119`），并非所有失败真实都是指纹问题。

`Wakeflow/tests/tooling/atlas/drift.test.ts:27` 建立打印固定 JSON 的桩脚本和临时 Git 仓库；两项测试证明汇总、基线 diff、passed/missing-script 分支，不证明真实 Atlas 内容校验端到端正确。本次仅阅读这份根测试，没有执行或编译根 tooling。

## 3. 面向 AlembicCore 的设计建议（尚未实施）

| 必须调整的假设 | 建议 |
| --- | --- |
| `tests/` 与 `src/tooling/*.ts` 硬编码 | 配置 Core 的 `test/**/*.test.ts`、生产 TS、维护脚本、配置、SQL/migrations/资源等具体证据类；不同文件类型用合适解析器或字节引用校验。不能改产品目录来迁就 Atlas。Core 测试真实入口是 `AlembicCore/vitest.config.ts:5`。 |
| 直接导入等于运行依赖 | 候选边至少区分 runtime import、type-only import、re-export、dynamic import；使用 Core 已依赖的 TypeScript Compiler API 按真实 tsconfig/NodeNext 解析，导入图仅声明静态结构保证。消费 `config/layer-contract.json` 的规则和理由，不在前端手写另一套分层权威。 |
| 声明符号等于公共 API | 给 public API 图单独核验 `package.json` exports、对应 facade/index、真实外层调用方与 CorePackage/boundary 测试。使用类型检查器的模块 exports 和 alias 解析，而不是 SWC 任意声明集合。Core 的 `files`、exports 和 facade 是真实包边界（`AlembicCore/package.json:8`、`:282`）。 |
| 测试名字出现等于覆盖 | 沿用“锚点或明示缺口”要求；呈现上明确静态引用、人工核对断言、执行结果三层。执行记录应带命令、版本/来源摘要、测试数与失败/跳过，不让 AST 出现自动生成通过结论。 |
| 样式分类推断权威 | 以 Core 内容元数据/图例明确说明模型、持久化 owner、消费者、外层宿主等角色，不用 Controller/host-entry/生成合同的 Wakeflow 路径正则。Core 的宿主系统应是边界外节点，不把 MCP/Skill/UI/AI provider 放入 Core。 |
| 自动根据中文标题生成 dashboard | 在独立 Atlas 内容 schema 中定义审阅快照结构；Markdown 保持可阅读正典，阅读器从结构化字段或稳定锚点派生卡片。不要从“通过/数字项”关键词制造结论。 |
| 阅读器标签自动可信 | 在文档/构建快照中显式展示来源核验时间与结果；当前标签不能忽略 drift。选择当前审阅批次用明确配置，旧批次始终历史化。 |
| 图有回执即交互图正确 | 第一阶段保留 Markdown/Mermaid 和基础阅读，后续交互图需对“规范图模型 → Mermaid/Cytoscape”同源或做解析等价验证；增加实际阅读器的代表页视觉与交互验收，尤其多图页、全屏/切页清理、同名文件、移动端证据定位。 |
| Wakeflow 独立 package 的环境 | 不改变 Core Node >=22、TypeScript 5.9、NodeNext 产品构建。参考 Atlas 使用 Node >=24.19 <25、TS 7、Bundler+DOM（`Atlas/package.json:18`、`:32`、`Atlas/tsconfig.json:1`），需要单独选择并验证阅读器运行环境；依赖保持在独立 package，不能塞进 Core exports/runtime。 |
| 根 `.build` 与 dependency-cruiser | Core `.gitignore` 当前忽略 dist 与 node_modules，没有 `.build`；不要复制现成隔离脚本后为它添加不必要的根工具。优先独立子项目本地 ignored 输出，按实际 Core scripts/tsconfig/package.files 校验未混入生产包。 |
| 根 drift 工具 | 学习报告与 stale 汇总的数据形式即可；本轮不向 Core production 添加维护器。未来若需汇总，放在 Atlas 的维护脚本，baseline 从结构化字段读取，明确 committed/uncommitted 范围并保留具体错误原因。 |

建议先实现“可审阅内容 + 诚实校验”的纵切片，再移植交互外观。首轮完成条件应由 Core 的真实入口、读写 owner、调用/状态分图、逐边代码与测试证据、来源刷新规则决定；不以复制 82 文档/112 图或全站 UI 为目标。未来 AlembicAgent 只复用规范和阅读器配置机制，不能继承 Core 或 Wakeflow 的业务事实。

## 4. 本次运行记录与边界

本轮进行了以下有界核验。它们只读参考材料，或在临时目录运行checker fixture；未运行build/Vite/根产品门，之后继续源码阅读。

| 命令与位置 | 结果 | 副作用与保证范围 |
| --- | --- | --- |
| `node --test <Atlas>/scripts/atlas-validation.test.mjs <Atlas>/scripts/document-state.test.mjs`，cwd 为本报告临时目录 | Node v24.19.0；18/18 通过，0 skipped | 已读过测试源码；fixture 写入临时 cwd 与 OS temp 并清理，没有写参考仓库。仅证明这些 helper 回归。 |
| `node scripts/check-atlas.mjs --require-current`，Atlas cwd | 退出 1；82 文档、112 图、77 个声明指纹全部漂移；共 155 条错误，其中 78 条不是 source fingerprint drift（含重复引用报告） | 只读源码与现存文档；未重建、未刷新。数值只是本次工作树观察，不是设计规模指标，也不代表 78 个独立缺陷。 |
| `node scripts/check-diagrams.mjs`，Atlas cwd | 退出 0；112 图现存源摘要与已有回执匹配；回执时间 `2026-10-04T15:51:01.392Z` | 没有启动浏览器，没有生成新回执。此结果只表示旧回执与当前 Mermaid 源匹配，不能说本次做了图形渲染或当前产品核验。 |
| 对 `referencedSymbols` 与 `parseSource` 的内存输入调用 | importOnlyCounts=true；nonExportedDeclarationCounts=true | 只读加载检查模块，证明静态锚点的上述限制，没有写文件。 |

原始输出保存在同目录：`mechanisms-check-current.json`、`mechanisms-check-diagrams.json`、`mechanisms-checker-tests.txt`。

没有运行 `npm run check`、Vite/build、根 npm test/wf verify、根 drift 工具、插件构建/安装/刷新、浏览器验证页；没有写 Wakeflow 的 `.build/`、`plugins/` 或 `plans/`。未执行新的产品测试、真实外层消费验证或视觉验收，不将旧回执当作它们的通过证据。参考仓库初次只读状态为 main 相对 origin/main ahead 8，并已有大量与本任务无关的改动；本任务不处理这些改动。
