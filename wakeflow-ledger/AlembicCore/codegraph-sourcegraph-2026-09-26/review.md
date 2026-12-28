# SourceGraph 的 CodeGraph 接入与代际整理

本阶段已完成并验证：Core `9cf3ca252cfb08e9495c1a7d2ab14100a7d1ccca`；Main `3ff21a0d9098e82013b49db41ab0626c454ca9ca`。Plugin无源码修改，已用新Core完成消费/打包验证并刷新本地构建产物。三个main工作区均干净，提交与日志摘要见final-state.json。本阶段范围是SourceGraph符号持久化与真实Main接线，不是全部CodeGraph能力迁移。

## 真实问题与修复

- 原JS/TS SourceGraph用行级正则提取，真实样本会把注释里的Phantom存成符号且漏掉App.run。原dist探针RED保留于sdk-indexer-red.log；同一探针在新dist得到App/App.run且没有Phantom（sdk-indexer-green.log）。
- 启动freshness只看文件变化，版本/预算/scope变化仍可能fresh-noop。直接incremental给新generation写新版本，却保留旧版本文件/符号。真实SQLite probe及5条正式RED保留；同一probe的GREEN另存，不覆盖RED。
- SDK错误、取消和cleanup失败不能在先写generation后才暴露。新作用域仅生产ParsedFile[]，关闭worker并检查owner后才进入原SQLite同步事务。
- 同名SDK节点ID不可靠；固定#module与源码变量module也会碰撞。SourceGraph先按真实声明范围消歧，不再让数据库UPSERT选择最后一个。
- 库存计数不能证明完整性；starter现在只有fresh与ready同时明确成立才写“已就绪”，partial/degraded/stale/unavailable明确显示覆盖状态，旧计数形状保持。
- 声明了空ProjectScope后不能回退扫描controlRoot。两条真实RED确认越过来源边界；现在明确报错，不建worker、不发布新generation。无descriptor的单目录模式仍保留。

## 文件职责与接入边界

| 层 | 责任 |
| --- | --- |
| service/code-analysis/withCodeGraphSymbolExtractor | SDK作用域、共享文本提取、进程恢复和关闭；ProjectContext/SourceGraph两个真实消费者使用同一实现 |
| project-context/analysis/codeGraphSession | 既有公开ProjectContext入口装配，不再独占/重复worker生命周期 |
| SourceGraphIndexOptions | 默认值、有效来源、SDK选择、实际引擎身份、私有目录与扫描策略 |
| SourceGraphIndexIdentity | 统一配置指纹及旧代际是否可继承；无新公共入口 |
| SourceGraphFileAnalyzer | 一次读取文本、裸SHA256、预算、语言生产方、导入投影与文件诊断 |
| SourceGraphCodeGraphSymbols | 将真实声明投影为SourceGraph ID/kind/range；保护module锚点与冲突 |
| SourceGraphIndexer / Lifecycle | inventory/diff、全量或增量选择、完整代际继承、关闭后的事务、真实action |
| EvidenceStarterBuilder | 将实际freshness与计数一起交给原消费面 |

普通ID仍为path#name，新成员使用qualifiedName，真实冲突增加kind/范围后缀；旧generation未被改写。变量箭头的const/let/var与完整声明范围来自同文本AST；matchingRange仍用于匹配SDK initializer。新增declarationKind/declarationRange只在内部消费，公开ProjectContext SymbolSummary/ref保持兼容。SourceGraph hash仍为UTF-8解码文本的裸SHA256，不换成ref短hash或带前缀blob hash。

默认旧SourceGraph入口保留Node22.0与既有生产方；SDK通过codeGraph:{dataRoot}显式启用并需要Node22.5+。NodeNext .mts/.cts的SDK支持与legacy解析集合分开。身份包含SourceGraph自己的投影版本、实际SDK engineHash、有效来源和预算；旧缺完整身份的generation必须重建，不能猜测兼容。私有runtime目录按真实父路径排除，支持自定义ignore=[]，不会删除其它会话。

SDK路径复用Core的多行/comment-aware导入生产方及既有ImportPathResolver。非JS、调用语义和Guard没有整体迁移；匿名默认声明/namespace继续明确不可用。SDK不拥有SourceGraph数据库/代际，未新增活动源码SDK数据库或退休的SourceGraph公共工具。

本轮对照[官方CodeGraph](https://github.com/colbymchenry/codegraph)和[腾讯bridge实现](https://github.com/TencentCloud/TencentDB-Agent-Memory/blob/feat/server_team/MemoryKnowledge/src/engines/code/bridge.ts)以及本地TencentDB同名文件。借鉴引擎边界/资源所有权，保持Alembic自己的类型化事实和代际语义，不消费私有ToolHandler的文本协议。详细实测和路径见shared-extractor-review.md。

## 验证记录

| 范围 | 结果/证据 |
| --- | --- |
| 既有SourceGraph/仓储/查询/starter基线 | 48 PASS；sourcegraph-baseline.log |
| 共享SDK旧基线/新证据 | 22旧基线PASS、8 RED后30 PASS、6套98兼容PASS、9输入corpus；shared-extractor-review.md |
| 提取版本/预算/scope/混代 | 5正式RED+原2PASS；内部指纹3窄probePASS；identity-implementation.md |
| 新索引/生命周期/消费针对性 | 64 PASS；sourcegraph-targeted-green.log |
| 私有目录/cleanup错误/真实失败形态 | 4 PASS；sourcegraph-added-boundaries.log |
| 空声明scope | 两条RED保留于empty-declared-scope-red.log，已进入最终全量GREEN |
| Core完整check | 2450 PASS / 1原有SKIP；build、public API、layer、scope、预算、naming、lint全部通过；core-final-check.log |
| 原问题独立dist探针 | generation-identity-green.log、generation-identity-probe.green.json、sdk-indexer-green.log，全部通过 |
| Plugin消费回归 | 4 suites /72 PASS；plugin-consumer-regression.log；typecheck通过 |
| Main实际准备入口 | 原19基线PASS，3有效RED后完整22 PASS；main-sourcegraph-final.log |
| Main构建/边界 | build:self、repo boundary、Core imports、types与两文件lint通过；main-build.log等 |
| 当前Core打入独立runtime | 仅安装runtime tarball，正常npm-install，MCP模块加载/真实SDK提取通过；plugin-isolated-current.log |
| 构建/准备包身份 | Plugin重新编译/postbuild/prepare，Core commit与现HEAD一致，require-prepared检查通过；plugin-freshness-current.log |

第一次拆文件后漏掉路径helper导入，core-initial-types.log和sourcegraph-first-green.log真实记录失败；补回单源路径helper后针对性与全量检查通过，没有降低断言。SDK method_signature末尾范围按真实grammar（不含分号）校正测试端点，没有改变产品范围迎合断言。

## 保留的边界与后续

本轮Main生产消费者只接lifecycle计数/可选evidence starter。持久SourceGraph query没有当前外层生产调用；静态审查见QueryService正文读取仍限制projectRoot，controlRoot外声明folder的正文查询需要后续按已存graphRoots设计，不能把本轮说成跨根持久图查询已经完成。现有显式generationId优先于root/repo的语义保留，不从源码观察自动宣布数据泄漏。

Main普通cold-start和rescan通常在prepare之前已startAiDimensionSession，本轮保留该次已有signal。更早的Plan/认证捕获以及其它生产分支不因此自动获得完整daemon取消能力。SourceGraph是live辅助观测，不把其事实重标为certified closure。

下一阶段仍属原CodeGraph迁移任务：对调用关系/完整图索引逐项验证SDK信息与Alembic契约的对应，再推进公共消费整合；不能因SDK宣传完整图就替缺失的call metadata造值。Legacy分支的移除以Node最低版本、实际消费者配置和兼容迁移完成为条件。


## 收尾与下游消费

Main在原AiDimensionPreparation入口接入Core SDK选项，从已有resolver/注册表取得真实ProjectScope，只将live SourceGraph锚到controlRoot。workflow原projectRoot/dataRoot和certified carrier不重绑定。已有session signal提前捕获、传入Core并原样返回，取消不进入普通null降级；移除了仓储构造参数的冗余类型强转。只改了这一个产品文件与现有适配测试文件，没有新建DI服务。真实SQLite测试包含SDK成员符号、身份、full→noop、外置私有目录、两个声明成员/控制目录噪声、有效空descriptor拒绝、真实TaskManager取消及零generation发布。实现与原始RED/GREEN详见main-wiring-implementation.md。

本轮共享SDK生产、代际身份、持久化和真实宿主装配在Core/Main闭合；Plugin继续使用ProjectContext接口，通过72项真实消费回归而无需新增源码。旧默认SourceGraph入口并非无用代码，仍承担公开lifecycle兼容；源扫描、排序、裸SHA256、查询预算和原同步事务继续有原回归证据，不能为减少行数直接删除。

隔离runtime验证使用既有--ignore-scripts安装方式，结果是正常npm-install而非workspace fallback；验证了当前包内新模块/公开入口与SDK执行。它不等同所有原生扩展业务或所有平台安装验收。测试平台为macOS arm64、Node22.23.2。没有安装/刷新用户现有插件缓存、推送、发布或移动vendor/gitlink。

所有正式测试仍在原文件内维护，本轮没有增加测试文件。新增断言针对真实缺陷与接口边界，保留原有排序/预算/事务/历史快照行为。初始Main测试报告展开大容器的中止记录也保留，并在实现报告中区分为测试报告问题；没有把它当产品挂起或删除失败记录。
