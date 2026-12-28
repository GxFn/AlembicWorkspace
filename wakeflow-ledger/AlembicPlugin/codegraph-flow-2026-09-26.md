# CodeGraph 文件调用接入验证

用户授权的 Core 架构整理延续；Core 已先提交 `cda3842267d90c1a3fa4a16269f5ed6d4219b012`，本仓库继续通过 file 依赖读取其包入口。Plugin main 基线为 `2fed8ad`。

本仓库唯一源码改动是既有 `scripts/verify-codex-runtime-package-boundary.mjs` 的隔离安装探针：安装后的真实 SDK session 先查询符号再查询 file-flow，断言同一行两次本地调用的独立 ref、未知 receiver 未解析，以及 worker/scratch 清理。未新增并行测试文件，未修改 MCP/skill/marketplace/宿主 runtime 行为。

Plugin 独立 tsc 与 postbuild 通过；ProjectGraphTool、PluginCertifiedEmptyStartLoadedEntrypoint、ProjectContextBuildSession、HostNeutralMcpErrors 四文件72项通过；脚本 Biome 与 diff 检查通过。Core dist 由 Core 窗口统一构建，不在外层构建时重复清理。

隔离包验证 `npm run verify:codex-runtime-package` 通过：实际 npm-install、1491个包文件，真实SDK symbols/file-flow/worker清理均通过，没有使用离线依赖回退。main提交为 `ebbc81769b013f03db4d8c7209ce4a63d1885a6e`；提交后重新postbuild并生成prepared runtime。没有更新 vendor、release 快照或当前 Codex 安装缓存，没有发布或推送。

最终 `npm run check:runtime-pack-freshness -- --require-prepared` 通过：源码、提交、实际入口与prepared包一致。工作区干净。

完整范围、RED/GREEN、Core 2491项通过及 Main22项实际消费验证见 [Core 审查记录](../AlembicCore/codegraph-flow-2026-09-26/review.md)，精确命令在同目录 `checks.jsonl`。
