# 第二轮：Core 阅读与刷新闭环

用户确认继续，并明确只实施 AlembicCore。只读参考了“Review AlembicAgent architecture”的近期结论；没有向该窗口派工，也没有修改 AlembicAgent。范围仍为独立 Core Atlas，延续已批准 I3 的阅读、来源和维护能力。

## 已完成

- 首屏 JavaScript 从4,953,724字节降为107,140字节。导航/来源摘要首屏可见；17个专题和文件、API、搜索、影响共21份数据资源按需读取。资源绑定长度、SHA-256、用途和身份；失败可重试，旧请求不能覆盖新选择。
- Mermaid按专题加载，Cytoscape/ELK按交互按钮加载。普通阅读不写盘。构建检查核验实际静态入口依赖与21份输出字节，避免把完整索引/图引擎再次带回首屏。
- 搜索保留文件内声明，并合并公开别名到门面/原声明路径。2,722个唯一公开导出名零遗漏；声明命中与公开导出名命中分别说明。
- 无变化刷新保留原时间、产品基线、文件字节与mtime；真实源/配置/测试/consumer输入进入精确观测摘要，连续两次context-drift也不会被当成同一状态。reader检查直接绑定现场输入，刷新不能代替新增文件归属和页面复核。
- 原始阅读ledger先对照固定SHA再消费，缺失/修改拒绝自动重绑。原full/partial与产品测试回执时间保持原义。
- 修复图异步完成覆盖证据定位；正文先可导航，图阶段不重新回顶，并预留图空间。真实延迟renderer 8秒，0图时点击KW-05，3图完成后仍选中该证据且位于约90px。
- 修复开发数据监听导致保存回执后验证页重载：仅正典输入变化触发重载，保存render/reader回执保留成功反馈。

## 验证

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| npm run check | 通过，32项回归、格式、类型、库存/结构/current、render/reader、隔离、构建与构建产物检查 | [完整日志](validation/2026-10-22-r2/check.txt)、[退出码0](validation/2026-10-22-r2/check.exit) |
| 浏览器渲染 | 50张实际SVG，1440×900，Mermaid 11.17.2 | [回执](validation/2026-10-22-r2/render-receipt.json) |
| 静态产物阅读 | 1440×900、1024×768、390×844；搜索/文件/API/影响/图切换/键盘/主题/历史等通过 | [阅读回执](validation/2026-10-22-r2/reader-receipt.json) |
| 慢加载真实探针 | 0图→3图，证据选择和位置保留 | [实际观察](validation/2026-10-22-r2/slow-observation.json)、[截图](validation/2026-10-22-r2/slow-evidence.png) |
| 无变化刷新 | 身份、摘要字节、reader回执字节、文档mtime均不变；reader检查仍通过 | [probe](validation/2026-10-22-r2/refresh-probe.json) |
| 原来源 | 4项固定原始记录SHA匹配 | [provenance](validation/2026-10-22-r2/provenance.json) |
| 产品边界 | 本轮入场至交付，图谱外944文件无新增/删除/字节修改；Core公开契约未改 | [scope](validation/2026-10-22-r2/scope-check.json) |
| Git格式 | git diff --check通过 | [输出](validation/2026-10-22-r2/git-diff-check.txt) |

回归包括错误资源/身份、失败重试、晚到成功与错误、空搜索取消、别名索引、连续context漂移、原记录重绑和回执保存不重载。日志仅做个人路径脱敏。调试期间本地服务热重启使旧IAB标签进入内部连接错误页，按浏览器文档新建同浏览器标签恢复；未修改系统网络或安全设置。

## 边界与接入

main基线仍为 `35302912ac2efaa6a1bc65fdc112a16da75d845f`。no-commit理由：与首轮一起保留可审阅工作树，用户尚未要求提交/推送；没有新建分支或worktree。原有自指symlink保留。

本轮没有运行Core产品build或全量Vitest，因为产品文件逐字节未变；原产品回执仅继承。32项回归与构建属于Atlas自身。R01–R11仍是已知产品问题，不在本轮修复范围。

工作区严格核验仍返回既有`config-authority`错误，未修复或绕过；Atlas通过不等同工作区治理通过。复制按钮验证到浏览器成功反馈；CUA虚拟剪贴板不与WebKit系统剪贴板共享，未声称跨剪贴板回读。按需交互引擎仍是大chunk，但已不在首屏静态依赖中。

接入只需在独立Atlas目录运行`npm ci`、`npm run dev`；实际静态输出可`npm run build`后`npm run preview`。无需修改Core包入口、file依赖、vendor或发布流程。旧原始验收记录保留，本轮记录单独归档。
