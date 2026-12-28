# 拟议专题与文件归属

这是落地方案的数据附件。主归属是文档导航责任，不是运行时业务权威；全部665个手写代码文件已分配一个主专题，public facade可另指业务专题。未把原full阅读记录提升为逐边语义审查。

| 编号 | 拟议专题 | 主要问题 | 主归属文件 | 已有导出（含过渡入口） |
| --- | --- | --- | ---: | --- |
| 01 | 总体、公开包与宿主边界 | Core提供什么，哪些能力由外层拥有？ | 30 | `.`, `./knowledge`, `./production`, `./project-context` |
| 02 | 工作区、配置与IO | projectRoot/dataRoot、Ghost、多根与读写边界怎样配合？ | 38 | `./workspace`, `./config`, `./io`, `./capability` |
| 03 | 数据库与仓储 | 事务、迁移、文件真相、运行数据分别由谁拥有？ | 34 | `./database`, `./repositories`, `./memory` |
| 04 | 语法、文件事实与链接 | 解析、提取与跨文件绑定各能证明什么？ | 47 | `./core/analysis`, `./core/ast` |
| 05 | 发现、框架与架构信号 | 模块、依赖、框架与启发式信号从哪里来？ | 47 | `./enhancement`, `./project-context-capabilities` |
| 06 | ProjectContext查询 | 如何由space/repo收敛到源码片段，处理预算、取消与部分结果？ | 77 | `./project-context` |
| 07 | 源码关系索引 | 完整/增量代际、关系查询与freshness怎样保持一致？ | 24 | `./project-context`, `./repositories` |
| 08 | 认证项目事实 | 输入冻结、回放、readiness、manifest及消费者回执怎样绑定？ | 15 | `./project-context-foundation` |
| 09 | 规划与宿主工作流 | intent、briefing、unit、session、coverage和snapshot怎样衔接？ | 92 | `./plans`, `./host-agent-workflows` |
| 10 | 知识创作与持久化 | candidate/recipe、校验、file-first写入和sync如何闭环？ | 72 | `./knowledge`, `./dimensions` |
| 11 | 检索与RecipeContext | 候选召回如何经过live truth、过滤、排序与预算？ | 48 | `./search`, `./recipe-context-capabilities` |
| 12 | 向量与代际 | 文件与Recipe region两条索引怎样写入、切换和恢复？ | 27 | `./vector` |
| 13 | Guard与反馈 | 规则筛选、分层检查、不确定结果与反馈怎样运行？ | 14 | `./guard` |
| 14 | 维护与提案 | drift、decay、consolidation与proposal怎样改变知识？ | 21 | `./sustain`, `./evolution` |
| 15 | 严格生产与发布证据 | 完整事实、独立评审、准入、私有revision与serving如何绑定？ | 9 | `./production`, `./host-agent-workflows`, `./knowledge`, `./workspace` |
| 16 | 运行时契约与观测 | job/resident、事件、信号、日志与资源释放各保证什么？ | 29 | `./daemon`, `./events`, `./logging`, `./report` |
| 17 | 契约、工具与验证 | exports/wire/层规则、维护脚本和发布边界怎样验证？ | 41 | `./shared`, `./test-fixtures` |

字段定义与完整路径分配见[core-topic-plan.json](core-topic-plan.json)。

测试228项、config/docs/资源与根元数据继续按944项已有库存登记；它们为各专题提供证据，不重复计入665个手写代码分母。公有入口基于当前68项package exports核对，不能恢复已退役的`./source-graph`或虚构`./recipe-context`入口。
