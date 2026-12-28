# Repo / Space 输入闭包接线

本切片在共享 main 上接线，产品与测试文件各两项，现已冻结，未构建、提交或修改宿主。主代理负责 `ProjectContextHandlerExecutionContext`、DiscovererRegistry/factory、统一会话出口完整性检查及最终集成验证。

## 改动边界

- `src/service/project-context/repo/repo.ts`：入口选取并绑定 `context.sourceReader ?? nodeProjectSourceReader`，完整内部 context 传给 discovery session、map 及原有辅助函数。私有 RepoIdentity 保存 reader；realpath、manifest 存在性与 JSON、source roots、entrypoints、fallback DFS、top areas 与计数全部显式使用该 reader。两个配置查找按原 `scope-for-folder` → `scope-for-control-root` 顺序走 `readConfiguration`；原 scope 解析/选择规则不变。
- `src/service/project-context/space/space.ts`：入口保留完整内部 context，不再只向辅助函数传 signal；私有 SpaceResolution 保存 reader。root/folder realpath、children、activeFile 与非限定 sourceRefs 存在性均走 reader。非显式 sourceFolders 请求捕获原全局 scope 描述，包含正常、空和缺失目录，而不是根据源码 inventory 重造 folders。
- `test/ProjectContextRepoContext.test.ts`：新增 folder / control-root 两条真实 public execute → Recording → snapshot JSON roundtrip → 删除源树（同时删除该 fixture 的全局 scope registry）→ Replay 等价用例。保留原 legacy 并发实例使用权断言，将暂停 repo 投影的原 `fs.access` seam 对齐到当前底层 `fs.stat`；这是测试时序控制，不是项目读取实现的全局 monkeypatch。
- `test/ProjectContextProjectSpace.test.ts`：新增含 RepoA / RepoB / Empty / Missing 四个声明 folder 的同链重放用例，覆盖 active file、短 sourceRef 歧义、唯一短 sourceRef、限定 sourceRef、找不到引用。重放须保持整个返回值。

所有测试仍使用真实临时文件、生产 Node/Recording/Replay reader 与实际 ProjectContext 默认 handler。新用例另比较 live 默认输出和 recording 输出，断言 reader 不进入公共 JSON。

## 已执行证据

| 记录 | 结果 |
| --- | --- |
| `repo-space-baseline.log` | 两个现有测试文件，18 PASS。 |
| `repo-space-red-replay.log` | repo 两条新用例按预期 RED：删源树后原代码查询本地 realpath，返回 unavailable。space 初版断言误把既有省略的 `missing:false` 当作 false，不能作为它的有效产品 RED。 |
| `space-red-replay.log` | 修正 space 断言为 Empty 确实出现在 repos 后，在原 HEAD space 实现重新运行，按预期 RED：删源树后变成 unavailable。运行后立即恢复本切片 space 文件。 |
| `repo-space-wiring.log` | repo 接线后两条离线用例仅剩 discoverer factory 尚用 live 导致 Node→Generic 差异；这不是最终 GREEN。 |
| `space-green-replay.log` | space 9 PASS，含正确的删除源树重放用例。 |
| `repo-live-compat.log` | repo 原有 10 PASS（暂排除两条等待 registry 接线的离线用例）。 |
| `repo-space-green.log` | 主代理 registry factory 接线落盘后，`node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts test/ProjectContextProjectSpace.test.ts test/ProjectContextCancellation.test.ts`，3 文件 / 28 PASS；含全部三条 live / recording / JSON 离线重放对照。 |
| `repo-space-biome.log` | 限定本切片四个文件的 Biome check 通过，无待修。 |

完整命令、退出码与时长在本目录 `checks.jsonl`。四个限定文件的 Biome 与 `git diff --check` 通过。此切片没有运行构建或全量检查；内部 context 类型加法及其他并行文件仍由主代理统一类型检查和组合验证。

## 兼容自审

无新增导出或公共 DTO 字段。两个运行时 reader 字段仅在私有中间状态内，由现有显式投影构造 data/ref；未传播实例方法或运行时依赖到输出。排序、source/root/graph 预算、目录排除、ref 选择、缺失目录与歧义诊断、manifest 错误分级及已有限定 sourceRef 行为均未改。

取消检查保留，reader 在入口绑定相同 signal；context 的 analysis 和版本观察回调随 context 一并保留。所有文件系统私有 helper 的 reader 参数必传，只有 handler 入口允许普通 live 默认。全局 scope 同步 loader 只出现在显式 `readConfiguration` 回调里；离线 reader 不执行该回调。

历史读取容错 catch 仍存在，统一 reader 的缺口锁存必须由会话出口 `assertComplete()` 检查，不能仅凭某个 handler 返回对象宣称输入完整。此出口由主代理负责；本切片录制/重放测试亦显式调用它。
