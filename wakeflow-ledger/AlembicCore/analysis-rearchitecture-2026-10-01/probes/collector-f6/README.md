# 采集器前后对照探针（F6）

用途：不重建共享的 Core `dist`，分别拿"改动前"与"改动后"的 Core / 宿主快照，经三个入口各采一次，
比较种子、请求数、模块数、依赖图与耗时。两份 Core 的准备方法与 `../briefing-f5/README.md` 相同
（`git archive` 快照 + 软链 node_modules + `tsc`）；宿主快照同样用 `git archive`。

三个探针（`PROBE_NAME`）：

- `core-collector`：直接调 `collectPlanProjectContext`。`COLLECT_PRESET=plan|alembic|plugin` 决定上限
  （plan：默认；alembic：6 / 3 / 8、正文 120 行；plugin：25 / 3 / 8、不取正文）。改动前的 Core 没有
  options 参数，preset 只影响改动后的那次。
- `alembic-collector`：经主体的 `buildProjectContextWorkflowFacts`（`HOST_ROOT` 指向主体快照或工作树）。
- `plugin-collector`：经 Plugin 的 `buildHostAgentProjectContextAnalysis`（`HOST_ALIAS=plugin`）。
- `graph-collector`：经 Plugin 的 `alembic_graph` 工具入口跑 space / map 查询，记模块节点与请求种类
  （`HOST_ALIAS=plugin`，并设 `SQLITE_ALIAS_ROOT` 指向 Core，让 better-sqlite3 用 Core 已重编的副本）。

```bash
WORKSPACE_ROOT=… HOST_ROOT=… HOST_ALIAS=none PROBE_NAME=core-collector COLLECT_PRESET=plan \
CORE_ROOT=… PROBE_TAG=before COLLECT_ROOTS=<项目一>,<项目二> COLLECT_OUT=…/core-plan-before.json \
npx vitest run --config <本目录>/vitest.config.mjs
python3 compare.py before.json after.json
```
