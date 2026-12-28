# 目录发现视图独立复核（2026-10-01）

复核版本：Core `063adf2257f92729a8453585454da5b996acc4e8`。范围为 `ProjectInputView.ts`、`ProjectSourceReader.ts`、`foundation/nodePorts.ts`，以及它们的原 reader、捕获请求循环和真实外层声明。仅做只读审查和临时目录探针；没有修改产品、正式测试、构建产物或提交。

结论：本次范围未发现可确认的 P1/P2。主线程仍须完成 Main/Plugin 外层验证；本意见不替代外层完成证据。

- **身份与缓存**：`ProjectSourceReader.ts:160–179` 的 facade 只投影 `readDirectory`；其余读取、失败锁存与底层身份保留，信号 facade 再包装仍归同一 reader。`nodePorts.ts:656–675` 在当前 reader 实例缓存构建结果，失败时删除同一 Promise，Record 与 Replay 实例互不复用。生产认证请求在 `capture.ts:1257–1295` 顺序执行。
- **策略与原始事实**：`ProjectInputView.ts:18–74` 将策略单独记录；同一 Recording reader 改策略会报告 drift；目录成员过滤在记录器外，raw observations 和显式文件读取保留。`nodePorts.ts:289–312` 的 freshness 重用已接受策略值，同时重新观察每个物理读集，不复制旧闭包 hash。
- **旧快照与迁移**：`ProjectInputView.ts:27–40` 先确认旧快照是否含策略，再决定 legacy 空策略，避免先触发 uncaptured 失败再吞错。Replay 使用保存的可移植策略，不由新宿主声明改写。多个 repo 与 control-root 都按稳定 RootBinding 保存，别名过滤采用最长前缀匹配，与底层 reader 一致。
- **取消**：策略建立期间 signal 传到 reader；失败可重试；成功返回的发现 facade 不长期保留建立时 signal。每次读取仍传递自身 options，控制取消不会被当作目录不存在。

独立运行了 Node `v22.23.2` inline 探针，导入上述提交已构建的真实 `dist/infrastructure/io/ProjectInputView.js` / `ProjectInputSnapshot.js` / `ProjectSourceReader.js`（未构建）。四组断言全部通过：

1. 两个 repo、额外 control-root、symlink 别名、原始与投影目录结果、底层身份及单次读取取消。
2. 删除真实源码后，将多根快照重绑定到未创建的新目录，继续 Replay；故意传入不同新宿主策略，结果仍遵守捕获策略。
3. 无任何目录策略的旧快照重放保留 raw 目录，且没有 uncaptured 锁存。
4. 首次建立视图已取消后，reader 未污染，下一次无取消建立成功。

此外检查主线程 `core-discovery-check.log` 原始尾部：199 个测试文件通过、1 个跳过；2515 个用例通过、1 个跳过；Biome 841 文件通过。未重复执行全量检查。

边界：上述临时探针不证明任意自定义 executor 并发共享同一 reader 的行为；实际 Foundation 捕获链按顺序执行，未发现当前生产链因此受影响。Windows/Linux 实机与其他传输层问题不在此次复核范围。无独立提交，原因是本子任务仅产出审查意见。

## 追加：Plugin 旧策略真实产物兼容证据

主线程追加授权的只读探针已完成。脚本为 `legacy-plugin-policy-probe.mjs`，机器结果为 `legacy-plugin-policy-probe.json`，未改写的真实产物及 carrier 为 `legacy-plugin-policy-artifact.json`。未执行构建；临时 Git/source/registry/data 目录均已清理。

使用当时未覆盖的 Plugin `7a95b86` dist producer 原生执行，消费当前 Core 包入口；由真实生产链 capture → store.put → createPreparation → open 生成 `pcf-production-source-v1` 产物，并断言捕获 revision 为 `git-clean`。这验证旧宿主 policy 产物兼容，不宣称完整重建旧 Core 发布环境。

随后 Vite 仅载入当前 `PluginCertifiedProjectFactsRuntime.ts`，Core 依赖保持 native external。通过包内同一 `NodeProjectContextFoundationHostPorts` prototype 上透明 observation wrapper（继续执行原函数，不替换输入或结果），证明当前 live probe 实际观察到了未过滤的 `dirty=true`。结果 `mismatched`，包括 `repository-drift:source`。对同一物理仓库再用新私有目录声明观察，结果是 `dirty=false`；因此区分来自旧 policy gate，而不是单纯由 source/manifest 变化形成相同失败。

四项真实断言通过：旧策略真实签名链产物；当前 TS 旧策略分支使用 raw Git；新策略对照能过滤同一宿主产物目录；artifact 原始 canonical hash 前后相同（没有篡改版本、重签或拼造 legacy artifact）。生产者 JS 与消费者 TS 的 SHA-256 已记入 JSON，旧产物 hash 为 `sha256:20559f99a85fdb91b2c6178a87e32133683d866c9626133b5c0915715fff2888`。

探针修正记录：第一轮 CJS `require.resolve` 不适配 Core 的 import-only exports，改为读取 package exports 的 import 入口；第二轮初始 fixture 未忽略临时 SDK runtime，使捕获本身为 Git dirty，补充只忽略 `data/.asd/` 后才得到需要的 clean→publish→dirty 差异；另一次执行路径拼写错误未运行产品代码。以上未记作产品失败，也未通过改写 artifact 修正。
