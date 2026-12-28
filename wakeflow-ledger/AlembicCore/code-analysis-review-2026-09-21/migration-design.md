# CodeGraph改造前的架构整理与实施顺序

这是基于当前主线review修订的设计，尚未实施。继续采用colbymchenry/codegraph官方SDK方向，但首要切片调整为事实正确性与统一分析会话。旧研究及固定版本源码依据见 [接入方案](../codegraph-integration-2026-09-20/proposal.md)。不以引擎替换掩盖外围的错误状态、范围或证据绑定。

## 目标分层

```mermaid
flowchart TD
  Session["AnalysisSession：scope / revision / policy / cancellation"] --> Reader["SourceReader：固定字节与完整清单"]
  Reader --> Build["BuildFacts：构建声明与owner集合"]
  Reader --> Extract["FileFactsExtractor：一次提取"]
  Extract --> AST["现有AST实现：兼容与对照"]
  Extract --> CG["CodeGraph SDK：受控进程"]
  Build --> Compose["module / layers / map：事实组合"]
  Extract --> Normalize["既有normalize / refs / error语义"]
  Normalize --> Compose
  Compose --> Cert["Certified facts：冻结、完整性与回执"]
  Compose --> Explain["架构风格/复杂度：明确的推断层"]
  Cert --> Consumers["Main / Plugin / Agent证据消费者"]
```

AnalysisSession是内部职责名，不是先新增一个万能公共接口。优先复用现有fileAccess、输出合同、normalize和refs。必须有现有AST与实际CodeGraph两个可运行producer，以及真实宿主消费验证后，才形成正式接入入口。

### 源码读取与事实提取

每个会话绑定scope/repository/folder和策略版本；同一文件只读取一次，得到text、language、lines、旧短hash和内部完整blob hash。实时查询用本次读到的内容；capture用已经捕获的字节，import目标存在性也来自同一inventory。终态fence保留，用于检测外部变化，不再承担唯一一致性证明。

提取器只吃确定文本并返回symbols、imports/exports/callSites、unresolved、coverage/errors。上层不反向从MCP文本恢复事实。module/map等子请求必须收到同一reader/extractor，通过内部factory/组合依赖贯穿，保留原公开默认入口。collectPlanProjectContext当前还硬编码ProjectContextCapabilities全局入口，因此整个收集会话也需要同一依赖；仅给Foundation构造函数注入新的ProjectContext实例不能覆盖legacy计划链。缓存限定会话，并绑定仓库、路径、内容hash、提取器版本与功能模式。

### 构建声明与架构解释

discovery的package/target/build scope/configuration/bridge/layer事实继续保留；registry登记能力和构造策略，加载后的状态归项目会话。声明依赖、源码imports、调用、类型引用、推断数据流分别标注来源，不能混成一类edge。模块归属保留exclusive/shared/ambiguous和依据，CodeGraph的文件/符号归属不覆盖Core的多owner语义。

层级、环和热点在明确的图投影上计算；架构风格与复杂度保留为带证据的解释结果。CodeGraph增加节点/边后，需明确参与评分的边种类，不能让节点数量变化悄悄改变业务阈值含义。

### 索引与认证

完整内部读取与对外分页是两个职责。索引构建不可从有默认limit的查询API复制事实；查询应先按目标/关系取数，再应用输出预算。增量状态由保留与新增文件共同决定，失败/partial不能因为本轮没重读就清零。

持久SourceGraph是可重建索引，certified artifact是绑定源版本的证据，两者不能混称“快照”。SDK节点ID只作为provider局部标识；对外保留Alembic source refs。旧短hash格式不直接改写，内部新增完整字节绑定。捕获协议/解析器身份改变时明确版本，既有artifact不自动视为已通过新协议校验；保留读回兼容，strict场景按适用规则重新capture。

### 运行时所有权

SDK实例/worker由宿主装配管理，Core拥有共享确定性映射。实例打开共享进行中Promise，全局预算包住完整建图；停止接单→排空/取消→停止监听→close。禁止按branch名或仅Git HEAD缓存当前事实，区分dirty、untracked、多worktree和冻结artifact。

首个SDK探针仍用dataRoot下scratch实例与extractFromSource，不向用户源码根写.codegraph。Node版本/平台包、语言准备、资源上限与依赖分发需在真实包验证。完整目录图另行解决sourceRoot/indexRoot分离；不靠全局环境变量切换不同项目的数据根。

## 主线实施切片与退出条件

| 顺序 | 修改边界 | 完成证明 |
| --- | --- | --- |
| R0a 源与项目隔离 | Core discovery registry/session、source reader与capture | D-1得到各自target；PC-1输出与冻结字节一致或明确拒绝漂移；保留旧refs和错误合同 |
| R0b 索引完整性 | Core SourceGraphRepository/Indexer/Query | SG-1 60→60且返回覆盖明确；SG-2 partial保留；SG-5目标边不被全局分页挤掉；SG-4拒绝虚假fresh |
| R0c 归属/失败/证据 | Core owner与目录错误；必要Agent结果接线 | PC-2保留多owner/歧义；PC-3可观察EACCES；A-1 graph证据贯通；A-2不越过搜索域下结论 |
| R1 统一事实会话 | Core fileAccess/fileSymbols/fileFlow及module/layers/map组合 | 同一source hash只执行所需的单次提取；注入覆盖所有子请求；现有AST仍是完整可运行实现 |
| R2 SDK验证与首片 | 隔离固定CodeGraph版本；Core适配与必要Plugin装配 | TS/TSX/JS的file-symbols进入certified→Plugin图；同步检查Swift/ObjC基础样本，确认文本B不被磁盘A替换 |
| R3 图索引与解析替换 | Core统一导入/调用事实、索引状态；宿主同步管理 | NodeNext、删除/重命名/恢复、全量与增量收敛；未知关系明确；不永久复制两套活动全图 |
| R4 strict/其它消费者 | 真CodeGraph授权factory、Agent证据、Guard/chunk能力映射 | frozen bytes与inspectedBlobHash、producer/config身份、trace→evidence→Producer端到端成立 |
| R5 清理旧实现与测试 | 有扫描、替代入口、验证的重复实现 | 删除已替代的正则/路径解析和装配；保留知识图、构建声明及仍被消费的语法能力 |

R0中的修复由本轮真实缺陷要求产生；R1以后继续落实用户已经接受的CodeGraph方向。每个切片在main独立提交，不混入vendor/release更新。Core先验证提交，再做已授权的必要外层接线；涉及新的外层修改时按具体文件说明边界，不能把CodeGraph任务扩成Agent/provider重写。

## 验证组织

- Core：既有package/tool/delivery/Codex边界测试、类型、lint和相关契约集成；有产品修改后运行组合检查。
- CodeGraph：固定版本与平台产物；精确文本、字段/范围、Unicode/CRLF、未解析引用、source/engine/config身份、取消与资源回收。不能直接沿用旧parserHash标签。
- 宿主：真实ProjectScope→capture→重开artifact→Plugin图，以及Main严格生产完整文件；Agent必须检查最终证据结构，而非仅tool ok。
- 负向场景：读取失败、部分解析、锁冲突、跨根/跨项目、索引版本漂移、同名符号、多owner、局部搜索无命中均不冒充完整/确定事实。

本轮不提前修改接口或安装SDK，以免把尚未修正的基础事实问题带进新的后端。已给出可直接用于修复的复现材料与验收条件。
