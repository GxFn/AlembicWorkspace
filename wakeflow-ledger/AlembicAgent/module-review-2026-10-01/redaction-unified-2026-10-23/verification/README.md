# 统一脱敏设计的核查与实测材料

本目录归档统一脱敏引擎设计各轮核查与对齐的原始材料，供附录 C、附录 E 与迁移计划引用。2026-10-26 由总控从 AlembicAgent 仓库的 git-ignored 工作目录迁入，迁入时把本机路径替换为 `<workspace>`、`<scratchpad>`、`<home>`。

- `V1/` 至 `V9/`、`round1-result.json`：第一轮核查（九名核查者）的报告与实测脚本。
- `round0-critique-gaps.json`：修订轮的 21 处缺口。
- `rev2-result.json`、`rev2-crossowner.txt`、`rev2-work/<负责人>/`：第二轮分段修订的报告、跨段请求与实测脚本（`rev2-work/O6a/qd-map.json` 是临时编号到 QD 编号的对照表）。
- `rev3-inbox/`、`rev3-result/result.json`、`rev3-work/<负责人或检查者>/`：第三轮对齐的收件箱、报告与实测脚本。
- `rev3-patch/patch-r29.cjs`：第三轮一致性检查之后总控的定点修补（R29 与 16 条遗留问题）。
- `splice.cjs`：分段拼接工具（按第一轮整稿的标题切段）。

拼接用的整稿副本与中间分段不归档；最终设计以上一级目录的 `redaction-unified-design-2026-10-23.md` 为准。探针里的凭据形态全部是合成值。
