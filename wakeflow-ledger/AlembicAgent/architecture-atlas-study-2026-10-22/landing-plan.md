# AlembicAgent Architecture Atlas 落地方案（待实施）

日期：2026-10-22。状态：**研究后的方案草案；本轮不实施。** 用户已选择先完成深入学习与方案。以下目录、字段和命令是后续设计建议，不代表当前已存在，也不创建Wakeflow任务包或控制器状态。

依据：[学习记录](study.md)、[只读来源观察](source-observations.json)、[上轮逐文件审阅](../project-code-review-2026-10-22/review.md)。上轮发现是定位线索；建图时仍以新采样源码和具体断言为准。

## 1. 最终要解决的读者问题

- 新接手：Agent在产品体系中负责什么，一次请求从哪个入口到哪个结果？
- 排障：模型、工具、预算、证据、状态、持久化在哪一步发生分叉，失败后还保留什么？
- 改代码：目标文件的真实直接依赖/消费者、公开合同和相关测试是什么？
- 审阅：某条图边有什么代码支持，哪个测试在什么输入下证明了哪一部分，还有哪些未验证？
- 维护：代码变化后哪些地图需要重读，哪些旧阅读可同字节继承，哪份运行结果仍只是历史？

完成定义是这些问题都可从本地阅读器进入地图，再落到真实路径/符号、证据与来源版本。不是仅生成一张总图、复制目录清单或展示漂亮首页。

## 2. 放置与边界

建议在Agent仓库建立独立 `alembic-agent-architecture-atlas/`。它是随源码维护的产品架构文档与只读研发阅读器，消费静态内容；产品页面、业务状态和运行时控制仍由既有产品所有者维护。

常规Atlas工作只修改此目录。根package/workspace/TypeScript references、Agent发布包和现有静态门保持原合同；通过子目录自己的package/scripts运行。构建输出放在子项目`dist/`，缓存/依赖同样位于子项目并ignored，避免引用Wakeflow专用`.build/`规则。若后续需要根README导航，只增加一条明确文档链接，另行核对根文档检查影响。

源码、测试、config和包清单是只读输入。Core以`@alembic/core/...`端口和单列的版本身份出现，不递归扫描node_modules symlink把Core画成Agent内部源码。Wakeflow仅作为方法参考；本方案不搬运其MCP、Pod、事件流或维护脚本。

研究计划、跨仓审阅与验收记录继续留在window ledger。正式Atlas只纳入与图/输入版本直接相关、经过筛选的来源记录，避免将整份外部ledger绑定为打包依赖。

建议目录：

```text
alembic-agent-architecture-atlas/
  README.md                 阅读路线与自有开发命令
  AGENTS.md                 图谱局部范围、事实顺序和维护要求
  package.json / lockfile    私有独立子包
  atlas.config.json          读者专题、扫描根、当前快照与可展示资产
  maps/
    README.md               按问题导航
    00-diagram-standard.md  本仓视图/术语/证据规范
    01-... / ... / 13-...    下面的十三个专题
    file-index.md           单一文件库存的可读投影
  evidence/
    snapshots/<snapshot>/   文件hash、导入图、阅读记录、验证来源
    current.json            明确选中当前快照；历史不可改名冒充当前
    render/                 图源/renderer版本匹配的渲染记录
  src/
    reader/                 路由、内容、搜索、页面目录
    diagrams/               Mermaid与静态依赖交互；实例统一释放
    evidence/               证据定位、来源/验证状态展示
    styles.css
  scripts/                  收集、检查、渲染核验；限定写入本目录
  test/                     检查器与阅读器的独立回归
  dist/                     ignored派生站点
```

该目录是提案，没有在本轮创建。无需创建skill、安装插件或修改其他仓库才能完成首版。

## 3. 内容专题与真实入口

目录按读者问题分组，文件可以被多个专题引用，但库存和阅读计数按唯一路径去重。共享基础函数按实际调用关系在相关页下钻，不给它们虚构新的运行服务。

| 专题 | 必须回答的问题 | 主要来源/第一批页面 |
| --- | --- | --- |
| 01 总体边界与公开入口 | Agent/Core/宿主/Plugin各拥有什么；15出口导向哪里 | package、三份Runtime manifest、root facades、layer-contract；总体、包/外部端口图 |
| 02 服务装配与编排 | Profile如何变成Runtime；两套扇出如何不同 | service、profiles、strategies、coordination；装配调用、child结果汇总、summaryMode |
| 03 循环、预算与取消 | 每轮顺序、退出优先级、部分回执、资源何时释放 | AgentRuntime/LoopContext/Exit/Budget、shared/operation；调用、内存状态、取消/超时恢复 |
| 04 AI与原生协议 | 配置、模型路由、可靠性、usage、续接如何保持 | ai/configuration、Gateway、transports/sdkProtocol/sdkContinuation、Manager；请求/重试/切换场景 |
| 05 工具契约与目录 | schema、selection、availability和权限怎样对应 | tools/kernel、catalog、registry；单源合同、可用性投影、参数验证 |
| 06 工具执行与安全 | 从模型调用到宿主/handler，何时拒绝或保留部分结果 | runtime/toolPipeline、RouterAdapter、Router、terminal/code、compressor/cache；队列、读写视图、终端结果 |
| 07 记忆、上下文与提示 | 三层记忆如何注入；L1–L4如何影响可见信息 | memory、context、prompts、SystemRunContextFactory；读取/预算、检查点、向量sidecar、摘要 |
| 08 证据与知识提交 | E-n从哪里来；怎样展开、校验并交给Core写口 | EvidenceCapture/Ledger/Collector、knowledge handlers/authoring/production adapter；采集→提交→读回 |
| 09 领域任务 | plan/scan/evolution/relation/translation/module各自的真实入口与结果 | runs、tasks、stageBuilders；六类run对照与关键纵切；旧task入口单列兼容状态 |
| 10 严格生产与评审 | Plan/G1/fixpoint/lineage/G2/durable各有什么authority | production/strict、StrictProductionStages、evaluation；无工具认知、宿主封印、明确停止点 |
| 11 事件、诊断与脱敏 | 开发者可见事件、PCV观察、业务原值如何分开 | EventBus/Hook/Diagnostics/processEvents/PCV、utils/redaction；通知、观察与字节转换 |
| 12 构建、边界与发布 | 源码alias与发布exports如何一致；检查能证明什么 | scripts、config、CI、package、现有docs；开发依赖、dist、staging、public consumer |
| 13 端到端阅读路线 | 从用户结果回到模块；成功/失败/持久化如何区分 | 跨专题组合；一次工具回合、Scan生产、取消后读回、严格链未闭合边界 |

每个有实现的专题至少有总体/职责、精选直接导入、真实调用说明；存在状态或外部效果再补状态/恢复页。共享小模块无需为凑数量单独画图。13是当前划分建议，图数不作为完成指标。

## 4. 图、文件和证据的数据合同

### 文档元数据

| 字段 | 规则 |
| --- | --- |
| diagramId / viewType / reviewDepth | 唯一稳定ID；限定视图枚举；L0–L5为本Atlas审阅层级 |
| truthKind | current-code / in-progress-worktree / stale / historical / target-design；目标设计单列 |
| verifiedAt / baselineCommit | 实际阅读日期与提交身份；本仓有未提交输入时必须说明相应范围 |
| sourcePaths / testPaths / contractPaths / refreshTriggers | 仓内相对路径或有界glob；空匹配、越根、未声明输入明确报告 |
| sourceFingerprint | 当前已核验输入集合的摘要；不可自动刷新来掩盖陈旧说明 |
| documentationOwner / reviewRecord | 图的维护责任与原始语义阅读记录 |
| testEvidence | 统一采用锚点或明确的间接/未覆盖理由，不使用无语义裸文件名 |
| externalContracts | Core/宿主包入口、版本/基线、已核验范围；与本仓文件集合分开 |

检查必须保证图和证据表引用的代码/测试都进入相应指纹输入集合。元数据的必填、类型、枚举和日期由schema校验；仅YAML能解析不算合格。

### 两种派生数据，各守边界

- `import-graph.json`：自动从源AST生成完整库存与直接依赖；含from/to、原specifier、import/export/type/dynamic/require类别、解析结果与所属area。外部包单列边界；非字面加载保留unresolved原因，不能猜补边。它只证明结构。
- 阅读/验证记录：每文件保存path/hash/阅读深度/责任/失败分支/证据范围。每次验证保存command、输入摘要、结果、环境与未运行范围。`full/partial/indexed`与`fresh/inherited/stale`分开表示；“读过”“字节相同”“执行通过”不能压成一个字段。

人工调用图仍以Markdown/Mermaid和逐边说明为正典；静态探索器可直接消费AST JSON，避免再把Mermaid正则当完整图数据库。精选导入图必须标清范围，并以原始数据核对每一条边。

### 边证据示例要达到的精度

| 关系 | 后续需核对的真实入口 | 证据要求 |
| --- | --- | --- |
| Service调用Runtime | `src/agent/service/AgentService.ts#AgentService.run` → `src/agent/runtime/AgentRuntime.ts#AgentRuntime.execute` | 精确调用点、装配前提、执行结果字段；匹配的测试用例及断言目的 |
| Strategy调用loop | `src/agent/strategies/SingleStrategy.ts#SingleStrategy.execute` → `AgentRuntime.reactLoop` | 明确这是Single分支，不声称所有strategy同序 |
| 管道调用宿主 | `ToolExecutionPipeline.execute` → `executeToolPipeline` → `executeRuntimeToolCall` → `ToolRouterAdapter.execute` | 注入对象在哪里绑定；before短路/after失败/取消在何处处理 |
| 权限否决 | `test/agent-lifecycle.test.ts#AgentService`的异步阻断Hook用例 | 源码读到的断言是router零调用且blockedTools有记录；这只能证明该受控路径，不等于所有宿主权限面通过 |

测试锚点检查先证明定位/引用有效。若要宣称“覆盖某条行为”，还必须写出具体test标题、输入、替身边界、关键断言与执行回执；禁止只因Identifier出现在AST就自动计为行为覆盖。

## 5. Agent专属解析与状态规则

1. 分析器读取本仓package.json、tsconfig和已声明层合同，正确解析`#agent/#ai/#shared/#tools`、`.js→.ts/.tsx`、`.mjs→.mts`、`.cjs→.cts`、re-export及显式type-only。可使用现有TypeScript Compiler API；本次216别名解析零失败已验证可行。
2. 与现有`lint-layer-contract.mjs`的解析用例作一致性对照。它是CLI，不应作为有副作用的可导入库直接加载；首版不为图谱重构根脚本。新增独立采集器用同一配置/编译器规则，并通过固定反例证明未漏边。
3. `config/layer-contract.json`继续定义允许依赖，Core-import/space-edge继续定义跨仓入口。图谱读取并显示这些规则，不另建一份会悄悄偏离的允许矩阵。
4. 同一个`AgentRuntime`的状态、单Loop状态、Pipeline业务outcome、Service status、工具envelope状态、Core持久化生命周期分别建图/表；取消不画成回滚，PCV观察不画成准入门。
5. 动态DI调用需展示装配点和可选实现。静态推断不到的真实消费者标明未确认，不由自动调用图填满。
6. reference的Wakeflow事件/CAS/租约/Pod恢复不能套入Agent。Agent的恢复图从runOperation、工具回执、scope释放、Session checkpoint、Evidence ledger和Core读回边界中选真实场景。

## 6. 阅读器首版能力

导航按“理解整体／排查问题／修改代码”三条路线，主界面保留目录、正文/图、证据/版本信息；窄屏以可展开面板承接证据详情，不能直接隐藏唯一入口。

首版应包含：文档与路径/符号搜索、上下钻链接、Mermaid缩放/平移/全屏、节点/边选择、证据表定位、文件全路径显示、直接依赖/被依赖与类型桥筛选、明确的当前快照/历史切换、未覆盖与陈旧来源提示。默认聚焦一个问题或局部依赖，不用缩小293文件全图充当正文。

三种状态并排显示：文档声明类型、来源新鲜度、验证依据。浏览器显示的是某个检查时点的静态快照；源代码继续变化后必须重新检查/生成，不能用绿色旧标签表示实时健康。

依赖图/普通图使用统一资源集合，切页和主题切换全部清理；异步渲染有generation防串页。解析不支持、ELK布局失败、缺文档/证据/数据都应明确提示，不静默伪装为完整图。

渲染结果、统计和当前快照都读结构化合同，避免固定中文标题或路径条件的隐式接线。证据资产使用允许清单。源码跳转在未提供合法仓库URL/编辑器集成时只显示可复制的`path#symbol`，不能生成无效链接冒充可跳转。

技术方向可沿用TypeScript/Vite＋Markdown/YAML＋Mermaid，静态依赖交互采用Cytoscape/ELK。具体依赖锁定时验证Atlas自身Node范围和工具兼容；不照搬参考TS7/Node24清单，不升级Agent根依赖或产品Node最低版本。初版无需服务端业务API、数据库、AI自动写图、FigJam同步、外部托管或运行时控制台。

## 7. 顺序与每步交付

| 阶段 | 工作 | 结束条件 |
| --- | --- | --- |
| P0 新基线与内容合同 | 重采源码/测试/config；复核3个已知变化及其后新变化；确定语义继承与输入集合 | 每项有来源，未知/未核验范围显式；不刷新旧摘要冒充复核 |
| P1 一条完整样板 | 先做“一次Service请求→工具调用→回执→结果”，同步做F0/F1、权限拒绝和取消/部分结果旁路；贯通阅读器与检查器 | 图边可定位，输入漂移可检，真实渲染和阅读交互可用；这是方法样板，不宣告全Atlas完成 |
| P2 扩展到完整专题 | 以同一合同覆盖上表13专题、唯一文件库存、对应测试与兼容/未实现边界 | 全部真实模块有入口；相关producer/consumer均可追；不以图数量充数 |
| P3 验证与交付 | 所有来源/锚点/边/导入/历史选择检查，浏览器逐图渲染和代表性视口阅读，验证隔离与只读写边界 | 交付当前快照与分项结果，保留失败/未运行项；图谱门与产品/宿主验证不混报 |

这个顺序只是实施组织建议，不创建任务状态、不自动dispatch，也不为现有P2代码问题安排顺手修复。若地图遇到真实缺口，画清停止点与已有证据即可。

## 8. 可执行验收设计

未来子项目命令建议为`typecheck`、`test`、`check:structure`、`check:current`、`render:verify`、`check:render`、`build`，最终`check`组合它们。render:verify必须真的使用锁定的本地浏览器渲染；check:render仅复验回执，应在名称和输出中说明区别。renderer版本只从一处锁定输入读取。

| 验收问题 | 必须有的正/反例 |
| --- | --- |
| 库存与解析完整吗 | 真实293文件基线、全部216别名；mixed type import、type-query、re-export、动态字面导入、未知非字面加载、同名文件 |
| 漂移能发现吗 | 变更源字节、移动文件、glob新增/删除、删除测试、未把证据引用列入指纹；旧语义记录不可无条件继承 |
| 图边有依据吗 | 缺边表、重复ID、多余孤立证据、未知节点、不支持箭头语法、直接导入不匹配；静态边与调用边不能串类 |
| 符号/测试证明是否诚实 | 注释伪符号、别名引用、未使用import、只出现于type、空断言场景；定位通过与行为覆盖分别报告 |
| 图确实可读吗 | 每张图中文accTitle/accDescr/术语；真实SVG尺寸；长路径/中文不裁剪；1440宽桌面、768宽平板、390宽窄屏抽查 |
| 阅读器接通了吗 | 路由/返回、搜索无结果、缺文档、选择边定位正确证据、同页多图销毁、快速切页、主题重渲染、窄屏证据面板 |
| 当前/历史有混淆吗 | 明确current.json；旧渲染回执、旧测试输入、来源不明和尚未运行各自可见，不自动绿色 |
| 隔离成立吗 | 根workspace/scripts/references/发布files未接入；子项目dist/node_modules ignored；采集不越根或写产品源码 |

Mermaid语法检查、构建成功或截图存在均不能代替逐图语义审阅。文档阅读器改动主要运行自有检查；产品测试只在其确实支持本次图中行为主张时按范围记录，不为了画图重复跑全仓或使用真实API key。

## 9. 第一批最值得画的四条场景

- **正常工具回合**：Service编译装配→Single/Runtime→Provider建议调用→访问/阶段门→Router/handler→envelope→证据/历史→最终状态。
- **取消与副作用**：开工前取消、在途读取取消、已开始写入的未知结果、已确认回执与scope清理；明确哪里需要readback。
- **知识生产**：Analyst观察→note_finding→QualityGate→Producer→证据展开→Core createOrStage→created/readiness与business outcome分离。
- **Strict边界**：冻结facts/Plan→宿主fact execution→Analyst/封印→G1→lineage/表达→G2/durable；已登记跨仓缺口停在真实位置，不补假节点。

这些场景串起最多的真实功能与边界，足以先验证方法，再扩展配置热切换、记忆固化/检查点、原生续接和发布消费链。

## 10. 本轮结论

现在已有可据以实施的目录、专题、内容/数据合同、技术适配点、首条纵切和验收标准。当前建议在实施开始时重新冻结基线；上轮290个相同字节只作为阅读继承候选，3个不同源文件需复核，测试结论不继承。

本轮学习材料保存在ledger，未创建`alembic-agent-architecture-atlas/`，未修改产品代码或Wakeflow参考工程。后续只有用户选择开始实施后才按该方案落地。
