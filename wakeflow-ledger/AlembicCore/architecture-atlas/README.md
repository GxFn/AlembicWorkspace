# AlembicCore Atlas 实施交付

最新续作：[第二轮阅读与刷新闭环](round-2.md)（32项回归、按需加载、幂等刷新）。下文保留首轮 I1–I3 交付记录。

已完成用户确认的 I1–I3。正式项目位于 Core 仓库 `alembic-core-architecture-atlas/`，包含17专题、50图、944项库存、665个唯一导航主归属、68条公开exports规则。33张手工图共168条逐边依据：76 direct、62 indirect、30 none；none明确保留覆盖缺口。17个F0选择集与Cytoscape/Mermaid共享模型。

三条首批纵切均落地：知识文件优先提交/显式恢复、ProjectContext/SourceGraph代际、严格事实/独立评审/Admission/G2/真实持久化/serving/route。其余专题覆盖事实责任、workspace、数据库、解析链接、增强、认证工件、session、检索、向量、Guard、维护、事件及正式验证合同。R01–R11均保留为已知未修复问题。

## 交付与检查

| 项目 | 实际结果 | 证据 |
| --- | --- | --- |
| Atlas `npm run check` | 通过；22个helper回归，类型、格式、库存、结构、current、render、reader、隔离、build均通过 | [完整输出](validation/2026-10-22/atlas-check.txt)、[退出码0](validation/2026-10-22/atlas-check.exit) |
| 来源 | 17页matched；新增/删除/改动差集为空 | [交付摘要](validation/2026-10-22/delivery-summary.json) |
| 原始证据 | 阅读记录、既有产品执行摘要、发现记录、本轮语义复核4项SHA匹配 | [provenance](validation/2026-10-22/provenance.json) |
| 实际渲染 | Mermaid 11.17.2，固定1440×900，50个实际SVG有有效bounds/文字，清洗负例通过 | [渲染回执](validation/2026-10-22/render-receipt.json) |
| 真实阅读 | 1440×900、1024×768、390×844；搜索、导航、证据、图形、主题、历史、移动目录与长表验证 | [独立阅读回执](validation/2026-10-22/reader-receipt.json) |
| Core发布隔离 | npm pack dry-run有1309项，Atlas项为0；根exports/scripts/deps/tsconfig与基线一致 | [打包预检](validation/2026-10-22/core-pack-dry-run.json) |
| Diff | git diff --check通过；根README各新增一个入口 | [检查输出](validation/2026-10-22/git-diff-check.txt) |

本次未改Core产品源码，未运行产品build或全量Vitest；原2605 pass/1 skip仅作为明确标注的继承回执。会话中额外执行Core `npm run typecheck`通过。Atlas本身构建产物只在ignored `.build/site/`。

## 验收锚点对应

| 已批准锚点 | 落地与验证 |
| --- | --- |
| A01 | 944库存；644 src、20 scripts、1 worker唯一归属；新增删除改名以差集检查 |
| A02 | 68条真实exports；TS checker解析别名/namespace与原声明；原policy分类；退役入口未恢复 |
| A03 | 三条重点纵切补全输入输出、真实消费者、副作用和停止点；strict准备与G2并列汇入Gateway不硬造调用 |
| A04 | Markdown内容、SQLite独立业务数据、索引、缓存、session/snapshot分别说明 |
| A05 | R01–R11在正文、风险清单、受影响专题显示；未修改产品问题 |
| A06 | A0/V0/F0/F1/S0/R0/E0与D0影响视图；纯验证/边界关系标明非运行调用 |
| A07 | 宿主真实接线按仓库/路径/excerpt绑定；统一authority尚无外层直接消费者明确保留 |
| B01–B05 | 继承原级别、源字节/context漂移、rename/new/delete、空glob/越界/symlink/缺输入负例 |
| B06–B10 | NodeNext导入类别与.js身份、真实export/private、别名实际调用、同名变量/注释/字符串伪断言拒绝，case内assertion核对 |
| B11–B15 | edge/node ID与owner内摘录、正典生成表一致性、heading slug、truthKind/schema、历史和原材料缺失状态 |
| B16–B19 | 实际安装renderer与lock/config/harness摘要、逐图digest、实际Cytoscape计数与冲突、非空SVG/bounds/全部标签 |
| B20 | 真实浏览器Markdown清洗script/onerror/javascript负例通过；源码摘录text转义 |
| B21 | 原API/层矩阵进入每页context；生成API/graph/reader文档/索引/状态一致性检查；影响页展示17个配置复核候选 |
| B22 | 根package与完整tsconfig固定基线；files/references/extends误接入失败；实际pack排除Atlas |

## 过程修正

测试先行的红基线保存在 validation。源码和工具的有界只读建议位于 reviews；最终全部由主代理审阅和实施。修复了派生数据未绑定、假断言、ID碰撞、回执字段缺失、tsconfig隔离、旧renderer身份、空reader检查、异步导航失败、Mermaid全局htmlLabels、同页重复渲染、手机表格溢出与namespace本机路径泄漏。原始文本日志仅做个人路径脱敏，不改变失败类别与退出结果。

## 边界、残余限制与接入

- 工作树位于main；基线commit `35302912ac2efaa6a1bc65fdc112a16da75d845f`。no-commit理由：保留完整可审阅差异与本地阅读成果，未创建分支或推送。原有自指symlink保留。
- Core运行时、exports、依赖、构建、vendor、其他仓库与Wakeflow状态均未修改；AlembicAgent的I4没有开始。
- workspace严格核验仍受既有config-authority阻塞，未修复、未绕过，不能据Atlas门通过宣称workspace治理通过。
- `copy`浏览器同步命令返回成功并给出反馈；自动化虚拟剪贴板与WebKit系统剪贴板不共享，跨剪贴板回读保留环境限制。
- 当前17页均匹配；陈旧/历史视觉检查使用真实继承记录和明确标注的状态示例，不伪造当前源码漂移。
- Atlas主bundle约4.95 MB（gzip约1.09 MB），构建有大chunk提示。当前定位本地完整阅读工具；后续可按需拆分图库/数据，不影响Core产品包。
- 下游使用：在独立Atlas目录 `npm ci`、`npm run dev`；无需改产品file依赖或发布指针。维护者先读来源差异与调用证据，再更新图文和指纹，不能只刷新hash。

[范围决定](decisions/2026-10-22-implementation.md) · [逐边语义复核](reviews/2026-10-22/semantic-review.md)


第三轮已深化模块功能、调用链与失败恢复，见[本轮记录](round-3.md)。原始各轮记录保留。
