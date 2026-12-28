# AlembicCore analysis 分组语义审阅

日期：2026-10-22。基线：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。范围为用户授权的 AlembicCore 只读理解与 review；没有修改产品源码、控制状态或外层仓库，也没有产品 commit（原因：本次只读审阅）。

## 真实阅读范围

清单281项路径无缺失/重复，补读记录已合并至[统一逐文件清单](../file-review.json)。最终覆盖为：

| 级别 | 文件数 | 对应文件行数 | 含义 |
| --- | ---: | ---: | --- |
| full | 222 | 60,415 | 全部214个生产TypeScript文件、1个worker及7个测试/fixture；实现/类型已完整读取，补读可省略空白/纯注释 |
| partial | 48 | 22,363 | 测试/fixture选读，不能作为全文断言质量审查 |
| asset | 11 | 二进制 | WASM 大小、magic/version、SHA-256 检查；没有反编译审查 |

214个生产TypeScript文件已全部全文审阅，资源worker与7个测试/fixture全文阅读。测试选读不等于每条断言质量均已核对。

所有 11 个 grammar 头均为 `0061736d01000000`（WASM v1）。源码 probe 使用真实 Tree-sitter 生产 grammar。二进制 grammar 源码本次不在可读清单中。

## 系统到底做什么

这一组承载“把项目当前源码变成可导航、有来源证据、可冻结重放的事实”。有两条并行消费路线，共享同一文件语法生产者：

```
ProjectSourceReader / 文件库存 / 构建清单
  ├─ discovery：构建目标、模块、依赖与文件清单
  └─ AST grammar + language walker
        → core/facts：symbols / imports / exports / calls / completeness
        → core/linking：词法绑定、模块解析、import/re-export、heritage
             ├─ ProjectContext：实时九层查询与 refs
             │    → strict session + Foundation capture
             │         → input closure / frozen chunks / readiness / manifest
             │         → immutable store / preparation / run lease / consumer adapter
             └─ SourceGraph：完整/增量代际
                  + 可选 CodeGraph 外部关系
                  → repository
                  → ProjectRelations / search / callers / impact / affected tests
```

**AST 与 facts 不是编译器。** 它们提供结构化事实和保守链接。JS/TS 的词法绑定、import 和真实模块语法证据最细；非 JS 语言的支持深度不同，旧 walker 和模式检测有明确启发式部分，不能把一个匹配名称当作编译期类型证明。

### 语法生产与资源生命周期

入口 `src/core/AstAnalyzer.ts` 是兼容门面；实际执行为 `src/core/ast/analyzeFile.ts:81`。它查注册插件、取得每语言共享 Parser，解析 Tree 后依次运行 walker、模块语法/补充声明观察者、可选调用点 pass、继承/模式/指标聚合，最后在 `finally` 释放 Tree。

`languageRegistry.ts` 持有每语言 Parser；重新注册先摘除并释放旧 Parser。已经返回给调用者的 Tree 仍由调用者释放。Grammar 的异步初始化集中于 `parserInit.ts` 与 `ast/index.ts`：初始化 Promise 合流、grammar bytes hash 复用、失败不缓存、reload revision 防止旧注册覆盖更新。这与短生命周期的分析会话是两种不同缓存，不能混淆。

`core/facts/fileSyntaxEvidence.ts:25` 让 symbols、flow、导出表共用同次 AST。公开摘要、用于精确匹配的 declarationRange、完整调用 evidence 三者分离。普通实时查询允许部分结果；严格会话会检查 syntaxValid、未覆盖 namespace/匿名 default 等形态及调用 pass 完整性。

### 链接规则与证据等级

`core/linking` 的链接器不直接碰磁盘，访问其他文件必须经 `ModuleGraphAccess` 或 `ModuleResolutionAccess`：

- 同文件链接优先真实声明范围和词法绑定范围；JS 缺证据时不按裸名补造目标。
- 模块解析顺序是 relative → 最近 tsconfig/jsconfig aliases → 包自引用/file/link/workspace → private `#` imports。
- 包入口支持 exports 子路径、多条件源码优先、rootDir/outDir 对应关系；按 dist→src 惯例找回的目标单独标为 conventional。
- export resolver 有深度 8 和 cycle guard；具名/默认/star re-export 和歧义处理集中在一个地方。
- SourceGraph 用 `certain` 表示自有规则证明，`trusted` 表示惯例或外部高把握结果，`candidate` 表示低把握结果。默认查询排除 candidate。
- 实时 ProjectContext 的模块解析关闭 convention，索引可以接受 convention 并降低证据级别。

这一层当前存在已证实的导出可见性缺陷，见下面发现 1。

### 实时 ProjectContext 与多层聚合

`ProjectContextService.ts:45` 装配九种 handler：space、repo、map、module、module-layers、file-flow、file-symbols、source-slice、anchor-range。interface 层只做请求/项目身份/范围规范化、派发、envelope、refs 和 redaction，不负责事实扫描。

source-slice 的 `fileAccess.ts` 先做 lexical traversal 与 realpath 包含检查，再读取 regular file；原始 bytes SHA-256 与兼容短 hash 分工明确。file-symbols/file-flow 复用 FileAnalysisSession，公开 refs 不泄漏内部匹配范围。

`withProjectContextSession` 在同一批内固定已读版本，按 reader identity 隔离 record/replay 缓存，串行执行已接收请求，组合 owner cancellation，finally 排空并释放；查询之后还有 `reader.assertComplete()`，阻止叶子 catch 吞掉输入缺口后返回“成功”。

repo 借助 discoverer session 收集构建清单/targets/source files，模块划分由 `shared/map-repo/modulePartition.ts` 统一定义。map/module/layers 向下复用 file facts，向上形成模块依赖、循环、热点和 drilldown refs。map/module/module-layers及相邻共享层已全文补读：目标歧义不进入确定图；Tarjan SCC给出环成员；dependency depth推断层级；模块/外部依赖计数与原关系条数分开。repo/space/ProjectRelations也已由独立aggregate supplement全文补齐：space处理接受配置与仓库/源目录导航，repo在discoverer session内读取并投影，ProjectRelations显式ensureIndex后读取代际视图；evidence会核对ref hash，当前正文最多200行。

### 严格认证与重放

名为 `withCodeGraphProjectContextSession` 的入口目前**不启动 CodeGraph 进程**。它保留历史签名，实际装配内置严格分析后端，并提供分析 engine hash 与宿主私有 runtimeRoot。真正外部 CodeGraph 只用于 SourceGraph 补边。

Foundation 全部生产文件已补完全文，包括 capture.ts 的2,505行、nodePorts.ts的2,403行及全部类型/validator。主捕获流程为：

1. 验证输入和接受的 scope/request matrix，枚举并读取库存。
2. 建立 inventory/detail，将捕获源码 seed 到 recording reader。
3. 执行请求矩阵，记录配置/目录/stat/realpath/负读取与实际字节。
4. 核对输入闭包终态和仓库终态，发现漂移丢弃本次捕获。
5. 形成 facts hash、source revision vector、readiness、manifest、artifact id 和独立 certification binding。
6. strict-v2 还核对请求矩阵实际结果守恒。

`RecordingProjectSourceReader`、`ReplayProjectSourceReader` 全文已读。它们把源码 catalog 与支持输入分开；离线 replay 不回落磁盘，缺观察会锁存，取消请求可驱逐而不会永久污染后续读取。配置编码保留对象枚举顺序，绝对路径槽可重绑定，普通类似路径的业务字符串保留为文本。

`FileCertifiedProjectFactsStore` 全文已读：passed 才能 put；blob/artifact/receipts 走内容地址、不可覆盖发布；temp fsync、hardlink/rename、directory fsync 和 readback 构成耐久写链；preparation 绑定单 run 租约；重开核对 artifact/hash/certification。ConsumerPort 只从已存工件重开，让宿主 adapter 投影并生成回执，不反向调用 live ProjectContext。

已核对深层validator、host ports、readiness/request matrix：它们验证身份与集合守恒，旧host端口可缺输入闭包钩子，Git认证必须有snapshot verifier；owner来源区分声明、宿主与路径启发式。矩阵按语言×parser×owner选代表文件，不等同每个文件全部调用都经过严格分析。源码中的这些语义已理解，运行时场景验证仍限已有测试与三项小probe。

### SourceGraph 的完整/增量/查询链

`SourceGraphIndexer.ts` 全文已读。完整构建先 collectInventory，单文件从同一份文本生成内容 hash/符号/calls，再链接、可选外引擎补边、汇总诊断，最后统一调用 `repository.replaceGeneration` 发布并回读。

增量构建先比较 scope/options/extractor identity，不匹配就全量重建；文件变化以内容 SHA-256 为准。源码集合或模块配置变化会重连 JS 模块解析文件；声明变化沿 imports/re-export 传播。未重解析文件的 parse gaps 从持久化错误恢复，避免新代误报全部 fresh。外引擎边每代重算，不继承。

CodeGraph native wrapper/worker 全文已读。私有镜像仅包含指定文件，子进程按 IPC init/index/close 执行；结束前等待进程退出，timeout/cancel 会终止，finally 清理会话目录。外部边先核对内容哈希，再对齐自有端点、排除 own-linker 冲突并分级。

`SourceGraphQueryService.ts` 全部 2,350 行已读。查询分离搜索排名与显式目标取边；relation/impact 使用有界 BFS（最多 8 跳、20,000 条遍历边），输出截断状态。正文不是拿到文件路径就引用：每次查询内验证 realpath 和 indexed hash；任何后续 drift 使已生成 section 也去掉正文。符号/全文召回共用行预算。affected-tests 无证据时输出 unknown，validation plan 提供建议和证据而不宣称验收。

## 已证实的发现

### 1. [P2] 私有顶层声明会抢走合法 re-export 目标

位置：`src/core/linking/exportTable.ts:142-160`，重点为 149、160 行。

`localNameFor` 找不到明确导出别名时直接返回所请求的名称；`uniqueTopLevelDeclaration` 只筛名字和 container，未要求真实导出证据。所以没有导出的同名声明也被当作 export，甚至优先于有效的 star re-export。

合法示例：

```ts
// barrel.ts
function helper() {}
export * from './public';

// public.ts
export function helper() {}
```

解析 `barrel.ts` 的导出 helper 应落到 public.ts。当前 src probe 返回：

```json
{"expected":"public.ts#helper","actual":"barrel.ts#helper","actualExported":false,"viaReexport":false}
```

这会把 import calls 和 heritage 图连到私有函数/类型，并标为确定关系。建议以真实导出表证明可见性，保留具名别名/default/star 规则；增加“私有同名声明 + export *”回归。现有 ImportBindingLinker 测试全文没有这个负例。

### 2. [P2] 并发首次初始化会重复注册全部增强包

位置：`src/core/enhancement/index.ts:37-66`。

两个首次调用在 await 前分别创建共享 `_instance`，await 后两轮都向当前同一个 registry 注册，且没有 in-flight Promise 或去重。当前 src 独立进程 probe：

```json
{"same":true,"packCount":30,"distinctCount":15}
```

15 个包各出现两次。污染后的 `all()`/`resolve()` 以及同步 `resolveEnhancementGuardRules()`（直接 flatMap）都会重复。**异步 `resolveEnhancementGuardRulesForProject()` 自己按 pack.id 去重，其返回 rules 不重复；不能把影响夸大到这一路返回。** 外层 bootstrap 与并发 Guard 入口都可能调用初始化。

建议把首轮初始化合流并只发布完成 registry；测试应断言并发后 pack id 唯一，不能仅比较同一被污染 registry 推出的预期值。

### 3. [P2] 调用提取失败仍可作为完整文件写入源码图

位置：`src/service/source-graph/SourceGraphFileAnalyzer.ts:186-207`。

AST 已把抽取异常记录为 `callSitesComplete=false`，但文件分析器只检查 `flow.unavailableReason`，因此返回 `parseStatus:parsed`、空 diagnostics 和可链接 facts。Indexer 的状态汇总随后可以把这一代标为 indexed/fresh。

通过真实 TypeScript grammar，把注册插件的调用 pass 替换为可控抛错函数，当前 src 输出：

```json
{"parseStatus":"parsed","diagnostics":[],"hasLinkFacts":true,"calls":[]}
```

同场景 `ProjectContextStrictSession.test.ts:134-166` 已明确要求严格调用观察不可用；普通实时查询宽容是设计行为，不能据此把持久图的完整性也标成功。建议在索引侧保留符号但为未完成调用 pass 记录 partial/诊断，处理其他语言没有 producer 的已声明能力边界；加索引级失败注入回归。

## 验证与证据

- `analysis-probes.mjs` 与 `analysis-probes.out`：三个独立小场景合在同一脚本，借主 agent 的 `source-loader.mjs` 直接加载**当前 src**。没有使用旧 dist 作为最终证据。
- 执行：`node --import <review-temp>/source-loader.mjs <review-temp>/analysis-probes.mjs`，退出码 0，结果如上；异常注入后 finally 恢复插件，临时源码目录 finally 清理。
- 主 agent 告知的全仓验证：`npm run build:check` 通过；`npm run test -- --maxWorkers=2` 通过，213 passed / 1 skipped files，2605 passed / 1 skipped tests，273.69 秒。此为协作输入，本子代理未重复执行全套。
- `git diff --check` 通过；HEAD 与基线一致。末次 status 有未跟踪 `AlembicCore`，本子代理未创建/修改/删除该项，已通知主 agent。
- 没有运行产品 build，因为无源码修改且不应为只读 review 改写外层使用的 dist。

## 外层实际消费证据

只读扫描和有限读取得到的真实接入点：

- AlembicPlugin 的 `lib/service/project-knowledge-context/project/ProjectIndexRelations.ts` 通过公开 `@alembic/core/project-context` 打开私有 source-index.db，每次 query 先 ensureIndex，允许 30 秒显式复用，再交 Core relations 查询；没有绕 src 私有路径。
- Alembic 的 `lib/project-facts/CertifiedProjectFactsRuntime.ts:243/316/408` 分别进入严格会话、strict-v2 capture、ConsumerPort reopenWithAdapter。
- Plugin 的 `lib/project-facts/PluginCertifiedProjectFactsProducer.ts:105/180` 使用同一严格会话/capture；`PluginCertifiedProjectFactsRuntime.ts:562` 用 reopenWithAdapter。
- 两外层 ServiceContainer 都通过 `@alembic/core/enhancement` 初始化增强包。实体功能应继续留在 Core，共享问题修复后由外层通过 file 依赖/公开 facade 使用；本次没有更新任何依赖或 vendor 指针。

## 验证限制与实际能力边界

这些是审阅限制/观察，不是新增已确认缺陷，也不是自动授权实现：

1. 214个生产文件全文审阅已经补齐。基础JSON仍保留委派19文件的原partial读取范围，主代理以已完成的16+3独立supplement覆盖；不是把入口索引自动升级为full。
2. 所有语言walker、调用提取器、发现器及六类轻量配置parser已全文补读。它们能力深度不同：JS/TS精确词法证据最丰富；Python/Go/Rust/Kotlin/Swift旧调用记录多为行级并含receiver/命名近似；ObjC无自有调用producer，跨文件关系靠可选外引擎。
3. 发现器是静态拓扑读取，不执行构建系统。实际支持边界已在逐文件risks记明：Go的go.work仅参与detect；Node workspace glob简单展开；Dart YAML只做浅section且Melos按目录惯例；Custom的swift-dsl走heuristic、Ruby loader主要固定Boxfile；CMake只下探声明的一层subdir。以上不是本次额外确认缺陷或新实现授权。
4. 增强独立补审确认15包提供39个维度资料、56条regex Guard，只有Vue有SFC预处理；Android无额外Guard，SwiftIOS当前实际2条规则而顶部旧注释仍写5。它们不执行AI、不写Skill、不生成Recipe；模式与规则描述不能当作完整语义证明。
5. 48个测试/fixture仍选读。主代理的测试通过证明已有断言通过，不证明未读断言质量或未覆盖场景。所有full增加均来自真实补读，未把测试索引升级为全文。
6. WriteZone 全文确认只有 lexical guard，SourceIndexDatabase 明确把路径责任交给宿主；symlink 写边界问题由主 agent 独立复现/报告，本报告不重复记为第四项。
7. 其他待核查观察：non-JS import 位置会回退第 1 行；命名概要固定 typescript 文案；SourceGraph test 分类覆盖少于 LanguageService；进程内 grammar reload 与 engine identity 缓存假设；这些当前不作为确定 bug。
