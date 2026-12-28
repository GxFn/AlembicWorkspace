# AlembicCore Atlas 现状分析与后续计划

日期：2026-10-23。状态：分析与推荐计划已完成，后续实现尚未启动。范围仅限 Core Atlas；AlembicAgent 由其独立窗口维护。

## 结论与推荐方向

当前 Atlas 已形成有来源约束的 L3 架构参考库：能够从专题、文件和公开入口查到职责、关键关系及失败边界，来源刷新和实际渲染也有独立检查。后续重点应放在三个使用结果：新读者能连贯理解业务链，维护者能定位失败后的真实状态，修改者能知道哪些内容和证据需要重审。

推荐下一轮完成“四条跨专题业务旅程 + 关键对象生命周期 + 精确内容导航”，再为代表恢复场景补充有范围的 L4 运行证据，并完成一次真实的变更复核闭环。现有17专题继续作为详情层，现有图与证据作为复用基础。图页数量不作为下一轮完成标准。

这份计划延续原学习目标，所有新增交互、证据模型和演练均为待实施建议；没有创建执行波次、派工、自动化或产品修改要求。旧I1–I3成果与历史验收记录保留。

## 1. 当前状态：完成了什么

统计从当前Core Atlas数据重新计算，详见[库存统计](evidence/status-inventory.json)。本次只读检查详见[检查结果](evidence/current-checks.json)。

| 维度 | 当前事实 | 可以得出的结论 | 不能得出的结论 |
| --- | --- | --- | --- |
| 文件 | 944项库存；644源码、20脚本、1 native worker共665项唯一主归属 | 所有当前手写代码有导航入口 | 每个函数/分支都有完整语义证明 |
| 继承阅读 | 全库694 full、235 partial、15 asset；644源码均继承full | 原逐文件阅读已保留 | 本轮重新逐字阅读了全部文件或执行了全部测试 |
| 内容 | 17专题、110功能单元、103失败/降级/停止情形 | 广度与主要机制已建立 | 110是所有生产函数的总数，103是所有可能故障的全集 |
| 图形 | 67图：50张手工复核图、17张F0；其中已有6张V0 | 已有纵切、状态、恢复与依赖视图 | 所有跨专题业务已经串成完整入口 |
| 图边证据 | 手工图264边：94 direct、114 indirect、56 none | 明确区分断言关联与证据缺口 | 这是一份运行覆盖率或当前测试通过率 |
| 失败证据 | 103项：29 direct、31 indirect、43 none | 60项关联到既有断言，43项明确说明缺口 | none均为产品bug，或有断言的60项已在本轮执行 |
| 公开入口 | 68 exports规则：31 stable、8 provisional、29 transitional；2,722个唯一导出名 | 值、类型、别名和原声明可查 | 2,722个独立业务API或调用链 |
| 外层依据 | 26条consumerRefs：Main 24、Plugin 1、Agent 1 | 所声明接线有具体来源 | 覆盖所有外层用法；Agent那一项是配置引用，不是完整运行接入 |
| 当前新鲜度 | 17页L3且matched；库存无新增/删除/修改漂移 | 本次检查时来源一致 | 静态浏览器在持续监控工作树 |
| 阅读与构建 | 懒加载21份数据资源；上一轮首屏JS 109,021字节 | 主要阅读能力与首屏隔离已有验证 | 图引擎所有chunk很小或已做全部性能场景测试 |
| 验证 | 2026-10-22：35项Atlas测试、67张实际SVG、三个视口检查 | 既有独立Atlas验证可复验 | 全量产品测试在2026-10-23重新通过 |
| 版本交付 | Core HEAD仍为35302912ac2efaa6a1bc65fdc112a16da75d845f；Atlas目录仍untracked | 本地成果可审阅，产品基线明确 | 新克隆已包含Atlas，或该Core commit就是Atlas实现版本 |

本次复验了inventory、structure、current、provenance、render、reader、isolation七类只读检查，均无错误；没有刷新指纹、生成新渲染回执或运行产品测试。现有R01–R11继续作为产品风险保留，未修复。

## 2. 内容成熟度与实际缺口

### 2.1 内容可以查到，但关联主要靠读者完成

`schemas/model.ts#ModuleDetail`有入口/输入/输出/calls/副作用/边界，但没有稳定模块ID，calls仍是自由文本。`FailureMode`有ID和源码/测试，却没有模块、图边、公共入口或场景引用。现在相同内容在不同视角中可以读到，检查器尚不能验证“这个失败确实属于这个场景的这一步”。

`src/main.ts#search`将专题命中链接到`#topicId`；文件命中进入文件索引。它已经搜索模块和失败文本，但不能直接落到某条失败或功能卡。目录只列h2，模块/失败h3按显示标题生成slug。更改标题可能改变链接，长页里仍需二次寻找。

因此建议补少量稳定ID与显式引用，先用来支撑真实跳转和反向定位。不要把整仓静态imports重新解释为调用图，或用路径字符串匹配自动签发业务关联。

### 2.2 已有纵切，需要补齐几处具体接缝

| 内容区 | 现有强项 | 仍难直接回答的问题 | 对应补充 |
| --- | --- | --- | --- |
| 02/03/10/14/11/12 | 文件优先写入、DB分歧、sync、向量、生命周期分别有说明 | 为什么create返回错误后条目已存在？sync成功为何未必能dense检索？发布与可召回何时成立？ | 一次知识从提交到可查询的分段状态图，明确每个成功边界 |
| 04/05/06/07/08 | live读取、输入闭包、索引代际与认证工件各自清楚 | 普通查询、索引查询和认证捕获如何选择？partial、stale和闭包失败如何改变可用结果？ | 按读取目标选择路径的导航，以及同一最小源码样例的对照 |
| 08/09/15 | 普通plan/session、strict执行、review、admission、prepared写入均已覆盖 | certified facts如何进入严格计划，完整分母和obligation从何而来？普通PlanSelection与strict plan可否互换？ | 补`compileColdStartPlan`及其输入/预算/拒绝语义，连接普通规划与严格生产边界 |
| 15 | authority重验顺序、durable评审、G1/Admission/G2及serving绑定有图 | population、cluster、induction、falsification回执怎样形成、何时unknown、何时可继续？ | 按真实构造器拆解回执产生和状态变化，保留外层执行职责 |
| 03/08/09/12/16 | 各组件恢复责任已列出 | 异常后检查哪个持久对象？何时复用ID、何时新建会话？怎样证明恢复完成？ | 有前置条件、分支检查、动作及后置断言的恢复指导 |

已核对：`src/service/plan/intent/coldStartProductionPlan.ts#compileColdStartPlan`列在09/15的sourcePaths，却未成为模块卡或图边锚点。`StrictAnalysisContracts.ts`中的`canonicalizeObservationPopulationV1`、`canonicalizeKnowledgeClustersV1`、`createInductionReceiptV1`、`createFalsificationReceiptV1`同样没有独立卡/边。它们的代码存在且部分概念已在正文/验证图出现；这属于解释粒度不足，不是产品能力缺失。

例如compiler实际核对catalog、配置、cognition与required applicability，构造完整cell universe和schedule；缺backend或超过obligation cap会拒绝，而不是自动截前N项。population的complete还受截断、continuation、遗漏项和错误观察约束。这些规则会直接影响使用者对“完整”的理解，优先级高于增加一般概念介绍。

### 2.3 恢复说明与运行证明仍是两个层次

103条记录回答了触发、残留、自动动作、显式恢复和停止条件，这是排障基础。要成为可操作的恢复指导，还需明确环境前提、检查顺序、能区分分支的观察、重试身份/幂等条件、恢复后断言和不可逆动作边界。

43个none应逐项区分：门面/政策关系不适合拿业务测试证明；环境性故障没有对应集成case；已知缺陷需要保留失败观察；有价值但尚未实测的恢复链。分类必须人工复核，不能按关键词自动降级或以降低none数量为目标。direct/indirect是断言关系，L4是运行场景，二者应并列显示。

### 2.4 维护机制能发现漂移，新的复核结果还缺少明确接入方式

`check:current`已检查源/测试/配置/消费者；`readerIdentity`还绑定现场输入；`inventory:write`不会自动把修改过的来源洗成已审。这个边界应保留。

但文件级阅读目前固定继承`code-review-2026-10-22/file-review.json`。变更后会保持旧readLevel并标source-changed，新文件为unreviewed。需要设计追加的新复核记录，使某一新字节版本获得新判读，同时保留旧版本历史；不能编辑旧原始记录或只更新页hash。

影响页目前列直接导入方与受影响专题。它还不能回答“哪条业务旅程/恢复步骤受影响”“哪几个实际运行证据应过期”，外层consumer变化也没有同等明确的阅读入口。建议复用新增显式引用生成这些结果，动态未知仍保持unknown。

### 2.5 尚需完成版本交付闭环

未提交成果使后续复现依赖当前工作树。建议在下一轮实施收尾形成独立可审阅commit，记录Core源码身份、Atlas内容/工具版本和运行回执三种身份。当前只显示Core SOURCE hash是正确的源码引用，但不能替代Atlas自身版本。

工作区严格核验仍返回既有`config-authority / precondition-failed`。这是独立治理阻塞，不是Atlas内容检查失败；本窗口不修复工作区配置。正式跨窗派发如依赖该能力，应先由其owner恢复。本轮设计与只读分析已完成。

## 3. 下一版的目标体验

以三个实际任务作为验收入口：

1. **学习架构**：从“知识如何变得可查询”或“怎样从源码得到严格生产输入”进入，看到有序步骤、输入输出、状态owner和下一层细节。
2. **排查失败**：搜索DivergenceError、WAL_CHECKPOINT_INCOMPLETE或一个failure ID，直接进入对应条目，先检查残留状态，再选择显式动作并核对恢复结果。
3. **评估改动**：选择一个修改文件，看受影响模块、图、失败分支、旅程和运行证据，按人工复核队列更新，旧历史保持可见。

推荐保留17专题，并在其上增加“业务旅程”“核心对象”“失败与恢复”“证据”四种派生导航。现有文件、API、影响和历史入口继续使用。大图维持有界拆分，跨专题以步骤和引用衔接，不画一张不可读的全仓运行图。

核心对象优先服务四条旅程：知识实体/文件/DB索引；SourceGraph generation及文件ref；artifact/certification/preparation/run lease；plan/fact/population/cluster/review/admission/journal/serving回执。每项解释谁产生、谁消费、谁持久化、身份由什么决定、何时失效。相似名字不合并语义，例如代码索引代际与Recipe向量代际。

## 4. 四条优先业务旅程

| ID | 问题与步骤 | 主要专题 | 必须讲清的停止点/边界 |
| --- | --- | --- | --- |
| J01 | 提交候选→校验/Hook→文件与DB→衍生效果→readiness/发布→live truth过滤/检索 | 02/03/10/14/11/12 | 创建成功、同步成功、向量维护完成、发布成功、可召回是不同结果；DB-only兼容与file-first并列说明 |
| J02 | 选择live/关系/认证读取→路径与reader→AST/facts/link→代际或artifact→正文证据 | 04/05/06/07/08 | input closure、取消、partial、stale、unsupported、旧ref；显式ensure与query分离 |
| J03 | certified planning facts及已接受配置→cognition/catalog→完整universe/obligation schedule→strict fact execution→population/cluster→induction/falsification | 08/09/15 | 普通计划不是strict授权；后端不可用/超cap拒绝；回执构造不代表Core执行模型分析；R01保留 |
| J04 | 独立review→G1/全库Admission/G2→prepared持久化与重读→coverage→serving/route合同 | 03/10/12/15 | 数据绑定与真实调用分开；统一authority未确认的外层消费不补画；外层发布/模型操作只标边界 |

每条旅程给一个最小输入例、步骤表、所复用图、对象状态表、两类以上关键失败入口、来源和验证范围。示例未真实执行时标illustrative；执行证据只适用于选定样本。旅程描述阅读路径，不声称一个Core函数自动完成全链。

## 5. 分阶段计划与退出条件

| 阶段 | 交付物 | 退出条件 | 依赖与范围 |
| --- | --- | --- | --- |
| P0 基线整理 | 本轮库存/来源记录；下一轮变更清单与当前工作树归属；Atlas版本标识方案 | 区分Core commit、Atlas工作树内容与各类回执；原记录不覆盖 | 已完成本次只读分析；提交在实际实施收尾办理，不在本轮执行 |
| P1 内容关联与精确导航（优先） | 模块稳定ID；failure/edge/API/旅程显式引用；模块/失败搜索和稳定深链；先完整接通J01 | 从一个错误或入口可到准确条目、关联图与来源；旧书签有兼容路径；无错误跨链关联 | 仅Atlas schema/生成器/阅读器/正典；先证明完整阅读链，再批量铺开 |
| P2 关键机制与四条旅程 | J02–J04、compiler与回执形成细节、核心对象生命周期、恢复指导 | 四条旅程都有真实接缝和停止点；每步有来源或明确边界；scope与ID不可错误互换 | 复用P1关系；不能为解释方便修改Core contract或假设外层接通 |
| P3 有范围的L4证明 | 代表场景实际运行、输入/环境/源码/断言/命令/产物回执；便携摘要及明确状态 | 正常与失败恢复两侧都有观察；恢复后读回一致；旧输入变化时回执过期 | 先复用既有临时fixture测试；必要新probe留在Atlas隔离harness；不默认跑真实宿主或外部provider |
| P4 维护与版本交付 | 新复核记录追加/消费；按关系生成变更复核清单；版本交付与便携边界验证 | 完成一次有意义的源变更→定位→复核→重验→保存全过程；新版本可重建且旧记录可查 | 先用专用fixture演练，再跟随下一次真实Core变更；产品修复不由本计划发起 |

实施顺序为P1→P2→P3→P4，P0作为贯穿的身份与范围记录。P1先交付J01完整可读闭环，不只交空schema；P2完成后再将新增导航铺到其余已有关联。P3可以在对应旅程稳定后逐条执行，但不得把局部L4提升为全专题或全仓L4。

## 6. 最小数据设计

保留同页frontmatter作为模块/失败/图的正典。只增加被实际导航和检查使用的字段，不复制第二份自然语言事实：

- `module.id`：稳定身份，独立于显示名称；原入口SourceAnchor继续保留。
- 同一类/函数可对应不同功能切片，不按symbol自动合并；完全重复的事实选定主记录并在其他页面引用，归属经人工确认。内部模块可没有公共API引用，明确标internal即可。
- 显式引用：模块关联的图/边/失败/公共export路径，引用目标必须存在；API由现有exports投影校验。
- `journey`：独立内容类型，维护问题、scope、入口和有序steps；每步引用现有模块/边/失败，并声明call/data/binding/host-action/reading-order。Core自动执行与宿主显式行动不能混用。
- `runEvidence`：以场景和输入版本为单位，保存状态、方法、来源hash、fixture/工具版本、命令、实际观察、assertions与原始ledger引用。缺失、未运行、失败、匹配、过期独立表示；构建与页面不能生成pass。
- `reviewRecord`：追加记录path、字节hash、复核范围/方法、结论、时间与原始材料。有效阅读取匹配当前字节的记录；没有匹配记录就保留未审/已变。

场景正文可置于独立`journeys/`，避免现有`documents()`把所有带frontmatter的Markdown都当17专题处理。新增loader/schema需显式区分内容类型，派生关系索引/搜索索引由正典生成。旧链接和旧数据不静默失效；未知关系显示未关联，不能推断为不存在。

维护身份采用追加方式：先记录上游已提交的Core变化，再复核受影响内容，最后更新Atlas中的审阅与隔离基线。合法的Core包合同演进不能通过恢复旧产品文件来消除检查差异；也不能跳过审阅直接改Atlas基线。旧回执及历史源码身份保持独立。

## 7. P3建议运行样本

以下是拟议执行设计，本轮没有运行。都使用临时隔离数据根，产物不写真实项目知识库；不改变Core产品实现来让结果通过。

| 样本 | 已有入口/测试依据 | 故障、残留与显式动作 | 恢复后必须观察 | 不能外推 |
| --- | --- | --- | --- | --- |
| V01 知识分歧 | KnowledgeServicePersistence.test.ts；真实Markdown/SQLite fixture | 文件写成功后DB失败/读回缺失；保留文件；排故后显式sync | 相同实体ID、正文/文件hash和DB一致；没有重复条目；file失败分支DB未变 | 关系、审计、监听器和向量全链原子 |
| V02 源码代际 | SourceGraphIndexer.test.ts；真实临时TS源码与repository | 等长/同mtime内容改动；发布前取消；显式新构建 | 取消时旧代仍在且新代不存在；追赶后ref/hash一致；未修解析缺口仍partial | 外部补边完整或R06已修复 |
| V03 工件与租约 | ProjectContextFoundation.test.ts的immutable publish/lease interruption cases | 发布后回执前或lease completion后中断；同artifact/preparation/run/binding显式重试 | open同字节、completed状态；不同身份冲突拒绝；不暴露半写JSON | 真实断电、任意磁盘故障、自动接管或自动重新执行adapter |
| V04 WAL持久化 | VectorPersistence.test.ts的真实EISDIR flush case | snapshot写失败、WAL保留；修复路径后显式flush并重开store | 原快照/WAL状态与最终可读数据一致；确认成功后清理对应日志 | 所有系统断电保证，或坏CRC可找回丢失数据 |

严格生产另用`SharedHarvestSemanticEvidenceAuthority.test.ts`与`DurableSemanticDispositionFreshProcess.test.ts`规划离线durable回执样本：合法序列化材料在新进程验证，篡改/错请求拒绝。其结论限于Core验证合同，不能证明真实模型评审质量或Agent外层发布；外部模型执行留在本计划范围外。

首批优先V01、V02、V03，V04随向量恢复页完成；离线strict样本随J03/J04细节稳定后执行。实际执行前再选精确case、确认fixture隔离、记录预期；已有case不足时明确缺口，不伪造完整链。

## 8. 验收方式

| 验收 | 可复验行为 |
| --- | --- |
| 内容定位 | 搜索一个failure ID直接定位失败条目；搜索公开入口能选择相关场景；相同文件名不误跳 |
| 阅读连贯 | J01–J04每步可到模块、图和来源，再返回原步骤；步骤标明真实调用或绑定/宿主动作 |
| 边界理解 | 能回答“异常后哪些状态仍在”“什么由Core自动做”“什么必须显式重试”“什么条件必须停止” |
| 严格计划 | 对照普通PlanSelection说明required universe、obligation cap、unsupported backend的拒绝语义，不出现假定截前N项 |
| 回执形成 | population/cluster/induction/falsification都能从输入追到输出和拒绝条件，不只展示最终authority hash校验 |
| 运行证据 | 每条样本绑定实际输入和生产源；mock/注入点明确；失败运行也可保存，不被页面着色改成通过 |
| 维护闭环 | fixture中新源/测试/consumer变化分别使相关视图/证据过期；重审后追加记录，旧材料保持原hash与时间 |
| 阅读回归 | 现有三个视口、键盘、前后退、图/边定位、none/历史/过期状态保留；新增深链和长页定位另验 |
| 产品隔离 | Core exports、root scripts/dependencies/tsconfig、vendor、产品数据均不因Atlas演进改变 |
| 便携交付 | 缺ledger/消费者仓库时仍能浏览派生快照，并明确原始证据不可重新核验；不得改成来源已通过 |

不设“none必须清零”“所有专题L4”“图数翻倍”目标。采用固定阅读任务检查结果：例如DivergenceError后是否重建、partial能否引用正文、何时新建reader、租约是否可换run、预算超限是否截断、哪项运行证据因改动失效。完整说明和正确边界优先于数量。

## 9. 本轮边界与交付

本轮只新增本目录分析/计划/检查记录，未修改Atlas阅读器、正典图文、Core产品或其他仓库，未提交/推送。no-commit理由：这是后续方案设计，现有实施成果继续保留供统一审阅；没有开始下一轮代码实施。

未重跑产品build或全量Vitest，因为没有产品修改；没有把2026-10-22验证改写为新运行。当前浏览器环境未暴露ambient信息所指的标签，故本轮未新增视觉验收；阅读能力判断来自实际实现与上一轮回执。没有为此启动或关闭用户本地服务。

下一步建议从P1的J01完整阅读链开始，随后补P2最薄的compiler/事实回执形成接缝。已发现的产品问题、跨Core/Agent公共平台、AI问答、远程发布、工作区治理修复均不随本计划自动进入实施。

参考：[Atlas入口](../../../../../AlembicCore/alembic-core-architecture-atlas/README.md)、[上一轮交付](../../round-3.md)、[原落地方案](../../../architecture-atlas-study-2026-10-22/plan.md)。
