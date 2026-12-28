# 验证与证据边界

基线提交：`35302912ac2efaa6a1bc65fdc112a16da75d845f`。执行环境Node v24.19.0，包声明Node >=22；本轮没有另跑Node22/其他OS兼容矩阵。日期使用用户所在时区的2026-10-22。

| 命令 / 检查 | 结果 | 证明范围 |
| --- | --- | --- |
| `npm run build:check` | exit 0 | 当前src TypeScript no-emit检查通过 |
| `npm run test -- --maxWorkers=2` | exit 0；213文件通过、1跳过；2605用例通过、1跳过；273.69s | 当前Vitest基线；含四道Core边界测试 |
| `npm run lint` | exit 0；874文件；未应用修复 | Biome当前配置约束 |
| `npm run lint:public-api-boundary` | exit 0；68 export | 分类/预算/迁移owner等声明门禁；部分检查读取既有dist |
| `npm run lint:layer-contract` | exit 0；602 runtime边、341 type桥、4子区规则 | 源码依赖方向 |
| `npm run lint:consumer-core-imports` | exit 0；三下游0 issue | AlembicAgent 290、Alembic 654、AlembicPlugin 518引用的边界配置 |
| `npm run lint:scope-resolution` | exit 0 | 指定scan/write路径的scope resolver约束 |
| 当前源码隔离probe | 11项问题，7组probe已复现 | 具体条件下的公开函数/适配器/状态行为，详见findings |
| 保存后portable runner smoke | pathguard probe再次成功运行 | 证据模板可在当前checkout解析，不依赖个人绝对路径 |
| `git diff --check` | 见最终检查记录 | 产品工作树diff无空白错误 |
| ledger材料检查 | 见最终检查记录 | JSON/覆盖数、链接、个人绝对路径和新增Markdown空白 |
| Wakeflow MCP `wakeflow_verify` | 未能执行：`precondition-failed / config-authority`，causeReason=`config` | 工作区配置权威前置条件失败；不构成Wakeflow验收通过 |

普通`npm run test`首轮出现超时，当时同机还有其他仓库测试进程；该轮被主动中止（exit 130），随后低并发全量通过。不能把首轮超时直接确认为产品缺陷，也不以第二轮通过宣称性能基准达标。

本轮是源码审阅与ledger报告，没有产品变更，因此未清理/重构建dist，未执行完整`npm run check`链、发布readiness、真实用户项目coldstart/rescan或外部AI/Ollama服务验证。已有dist的门禁通过不等同本次重新打包的发布验收。测试阈值配置存在，但本次没有运行coverage采样；逐文件人工阅读与测试覆盖率是不同数据。

Wakeflow配置前置错误没有被绕过或自动修复；本次没有领取/修改旧demand、写控制状态、发送跨chat消息或创建派发。它不影响已经得到的源码/test/probe事实，但工作区治理校验仍是未通过的独立事项。

## 保存的证据

- [类型检查](evidence/build-check.log)
- [完整低并发测试输出](evidence/tests-workers2.log)
- [Biome](evidence/lint.log)
- [公共API](evidence/public-api.log)、[依赖分层](evidence/layers.log)、[三下游import](evidence/consumers.log)、[scope](evidence/scope.log)
- [严格事实authority](evidence/verified-fact-authority.log)、[分析链](evidence/verified-analysis.log)、[知识查询](evidence/verified-knowledge.log)
- [根写边界](evidence/pathguard-probe.log)、[Guard](evidence/guard-probe.log)、[提案失败](evidence/verified-sustain.log)、[会话更新](evidence/verified-session.log)
- [可复现模板与命令](probes/README.md)

日志中个人项目/临时目录坐标已替换占位符，输入/结果语义保留。模板通过runner使用显式checkout定位；不保存真实凭据或chat/thread标识。

## 最终材料核验

644/644生产源码、20/20脚本均为全文阅读；944条记录无重复或遗漏。所有JSON可解析，全部本地Markdown链接存在，未残留个人绝对路径，新增Markdown逐文件`git diff --no-index --check`通过（exit 1且无诊断仅表示存在新文件diff）。产品HEAD未变、tracked代码无修改，既有未跟踪自指链接保留。详见[最终检查JSON](evidence/final-checks.json)。
