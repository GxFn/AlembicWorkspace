# 第三轮：Core 模块功能、调用链与失败恢复

已按用户本轮确认完成Core图谱深化。只修改独立Atlas和本ledger；本窗口未修改AlembicAgent，也未向其窗口派工。

## 交付内容

- 17专题补充110个功能单元：入口、输入/输出、后续调用、状态副作用、能力边界。
- 103项失败/降级/停止情形：残留状态、自动动作、显式恢复owner、停止条件、真实源码与既有断言或none理由。
- 新增17图，总67图：50张手工复核图与17张F0。手工图264边，其中direct 94、indirect 114、none 56。它们是证据关系，不是本轮产品测试通过计数。
- Git Markdown与浏览器从同一moduleDetails/failureModes投影；结构门核验字段、owner摘录和case内断言；功能/恢复内容进入现有全局搜索与变更影响输入。
- [FigJam：知识写入与显式恢复](https://www.figma.com/board/NFOhWgtow19Hss7laEFzpC)提供创建/更新路径辅助总览；没有修改分享权限或发布站点。

重点深化了file-first与UoW有限补偿、源读取闭包/取消、代际缺口继承、不可变工件与lease重放、会话/checkpoint、召回live truth、WAL快照确认、Guard不确定性、staging分段发布、严格独立评审及关闭hook责任。R01–R11保持未修复；缺少对应集成断言的路径保留none。

## 复核与修正

[语义记录](reviews/2026-10-22-r3/semantic-review.md)与[交叉复核](reviews/2026-10-22-r3/self-review.md)分别固定来源。新增309个源码锚点、199项测试关系检查无错误。交叉复核修正：结构化读取失败不被当作Promise拒绝驱逐；SourceGraph两个归一/汇总边改为data，避免虚构直接调用。

浏览器发现六列表压缩源码路径，已改为逐功能两列表；手机再给标签列保留84px，长符号在值列折行。初验截图保留，`*-final.png`为最终样式。没有未处理的P0/P1图谱问题；已知产品风险与静态证据限制不变。

## 验证

| 检查 | 实际结果 | 证据 |
| --- | --- | --- |
| Atlas `npm run check` | 35测试通过；格式、类型、库存、结构、current、render/reader、隔离、构建及产物门通过 | [完整日志](validation/2026-10-22-r3/final-check.txt) |
| 原始来源 | 6项固定记录匹配，旧记录未覆盖 | [provenance](validation/2026-10-22-r3/final-provenance.txt) |
| 新增证据锚点 | 17专题、110模块、103失败、17新增图；309源码锚点/199测试关系检查0错误 | [锚点结果](validation/2026-10-22-r3/deep-anchor-check.json) |
| 实际图形 | 67 SVG实渲染、有效尺寸/文本/图源身份 | [渲染回执](validation/2026-10-22-r3/render-receipt.json) |
| 实际阅读 | 1440×900、1024×768、390×844；23项有范围的交互/视觉观察 | [阅读回执](validation/2026-10-22-r3/reader-receipt.json)、[环境](validation/2026-10-22-r3/browser-environment.json) |
| 产品边界 | 本轮Core根内Atlas外新增/删除/修改均为0；main HEAD不变 | [范围核验](validation/2026-10-22-r3/scope-audit.json) |
| Git格式 | git diff --check退出0 | [输出](validation/2026-10-22-r3/git-diff-check.txt)、[退出码](validation/2026-10-22-r3/git-diff-check.exit) |
| 工作区治理 | 仍返回config-authority / precondition-failed，未修复或绕过 | [单独记录](validation/2026-10-22-r3/workspace-verify.json) |

全量产品build/Vitest未重跑：产品源码、包合同和配置均未修改。本轮35测试与构建属于Atlas。历史2605 pass/1 skip仍只属于原产品回执，不因文档刷新变成本轮执行。首屏109,021字节，21份资源按需读取；按需图引擎仍有大chunk警告，不影响首屏门。

## 接入、提交与剩余边界

主仓基线仍为`35302912ac2efaa6a1bc65fdc112a16da75d845f`。no-commit：延续前两轮可审阅工作树，本轮用户未要求提交/推送或发布；未创建分支/worktree。原README改动与自指symlink保持。

在Core独立Atlas目录运行`npm ci`后`npm run dev`阅读；静态产物使用`npm run build`与`npm run preview`。不需要更改Core exports、file依赖、vendor或发布流程。图谱供下游只读参考；Agent实现仍由其窗口自行处理。

后续若产品代码变化，应先重读受影响调用/失败分支及真实消费方，再改正典和来源指纹，并重验相应图/阅读页面。已发现产品问题的修复属于另行授权工作，本轮没有将文档说明变成产品变更要求。复制验证仅到浏览器成功反馈；陈旧状态使用明确标注的界面示例；Figma辅助图不替代仓库来源。
