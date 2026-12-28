# 冻结输入读集实现的独立复核

基线为 Core `main@4cf801f`，复核对象为本轮未提交实现。范围限定为 `ProjectInputSnapshot` 的 source catalog、别名与 snapshot view，`CodeGraphGitInput`，以及 Node Foundation capture / freshness re-observation 接线。只写本 ledger 的探针与审查材料；未改产品或正式测试，未 build、未 commit、未运行全量检查。

结论：发现的两项 P2 别名回放错误已由主线程修复，原探针复验通过。本范围没有尚未解决的 P1/P2。真实 Git 验证取消也已通过受控进程探针；完整 SDK 目标绑定与 worker 虚拟 I/O 协议不在本报告的完整审查范围内。

## 实际阅读范围

| 文件 | 阅读深度与职责 | 复核重点 |
| --- | --- | --- |
| `src/infrastructure/io/ProjectInputSnapshot.ts` | 全文及本轮 diff；记录/重放读集、portable paths、blob 与 hash | catalog 必须独立于支持输入；新属性可选；原始快照校验不变；别名查询和 clone 隔离 |
| `src/infrastructure/io/CodeGraphGitInput.ts` | 全文；白名单只读 Git 请求及结果进入配置读集 | 普通 Git 非零 exit 保留为事实；启动/超时/取消不伪装缺失；verify 使用当前 signal |
| `src/infrastructure/io/ProjectSourceReader.ts`、`src/types/projectSourceReader.ts` | 全文及新 loader options 接线 | 旧零参数 loader 兼容；bound reader 身份保留；首次请求与终态 verify 的 signal 分离 |
| `src/service/project-context/foundation/nodePorts.ts` | 局部完整追踪 `createInputCapture`、`observeInputClosureHash`、`createInputCaptureRootBindings` | repo/control root 绑定、sourceFiles 生产、Git 重观察、取消/普通不存在语义 |
| `src/service/code-analysis/CapturedCodeGraphCalls.ts` | 追踪 reader/catalog/repo 选择、缓存及 prepare 输入；未作为全文件绑定正确性审查 | catalog 的真实消费者；不能由观察过的文件推断全仓；record/replay reader 隔离 |
| `test/ProjectInputSnapshot.test.ts` | 读取 source catalog、多根同路径、复制、signal、alias 与既有 offline 回放用例 | 仅阅读正式测试，未把主线程执行结果算作本报告自己的验证 |

下面行号对应修复后的工作区；主线程格式化后可能移动。

## 已确认并闭合的问题

### P2：旧 V1 快照只以 alias 保存时，canonical 查询丢失同一事实

修前 Replay constructor 仅登记观察路径的原始 key，`read()` 对查询尝试原始/canonical key。已有快照中的 alias key 不会反向补到 canonical key，因此同一个文件经 alias 可读、经真实根却抛 `PROJECT_SOURCE_INPUT_UNCAPTURED`。

真实 RED：创建源码目录与符号链接，用未声明 aliases 的 Recording 生成旧 V1 形态（无 sourceFiles），验证并序列化；新 Replay 带显式 alias binding 后，alias 读取成功而 canonical 读取失败。日志为 `input-reader-boundary-review.log`。

当前修复在 `ProjectInputSnapshot.ts:448`：保留原始记录，再创建 canonical 查询键；若两个原始记录落到同一键且 outcome 不同，明确拒绝，不按插入顺序覆盖。原 snapshot/hash 不被改写。原探针 GREEN。

### P2：control root 为 symlink 时，portable 重绑定遗失支持目录

修前 `createInputCaptureRootBindings` 为 repository 保存 aliases，但为 control root 只保留 realpath。通过 control alias 读取的目录因此落为 canonical root 之外的相对支持路径，迁移到另一离线 root 后无法按新 control root 读取。

真实 RED：实际 `NodeProjectContextFoundationHostPorts.createInputCapture`，canonical repo + symlink control root，记录控制目录；构造新离线 roots 后读取控制目录抛 `PROJECT_SOURCE_INPUT_UNCAPTURED`。日志为 `input-control-root-alias.red.log`。

当前修复在 `nodePorts.ts:784`：新增 control root 时保存其 alias；与 repository 共用 canonical root 时合并 alias，不新增重复 root。原公共 factory 探针 GREEN。共根 merge 分支本轮做了静态复核，未声称另跑独立探针。

### 验证 signal：真实 Git 操作收到本次 verify 的取消

审查发现配置 loader 必须接收终态验证当前 options，不能永久闭包绑定首次请求 signal，也不能在首次请求结束后丢掉 verify signal。主线程已统一可选 loader options，旧零参数函数仍可调用。

当前链路：`CodeGraphGitInput.ts:54` 的 loader 消费当前 options；Recording `ProjectInputSnapshot.ts:195` 将 read/verify options 传给 delegate；`ProjectSourceReader.ts:122` 首次在途仍合并父 signal，后续 verify 使用自己的 options。

本报告执行的受控探针使用实际 Git repo 和真实 `git ls-files` 进程；薄包装仅取得真实 child PID/options，并用 POSIX SIGSTOP 固定在途时序。取消 verify 后，断言传入 exact signal 且 Promise 在恢复进程前已结束；始终 SIGCONT 并等待清理。没有伪造 Git 输出或修改全局 FS。此探针是在修复落盘后执行，不能写成已保存产品 RED；最早的 `vi.hoisted` 导入失败单独存为 harness 日志，也不是产品缺陷证据。

## 兼容边界确认

- `sourceFiles` 为可选 V1 加法（`ProjectInputSnapshot.ts:55`）。`snapshotHash` 仅在属性已定义时纳入它；旧快照没有新增空字段或默认 catalog，也不由 observation 倒推源码权限。真正旧形态快照已被 alias 探针读取。
- `declareSourceFiles`（`:122`）归一化、复制、去重并排序 `{rootId, relativePath}`；相同集合重申有效，变更集合会 invalidate。外部数组变更不能直接改变内部 catalog。支持根的额外配置观察不自动进入 catalog。
- snapshot/view 返回独立 clone；Replay 先校验再复制传入 snapshot，view 每次再复制（`:468`）。signal facade 通过原 reader identity 读取同一注册 view，但 record 与 replay 为不同实例。snapshot 是可增长读集的当前副本，不是禁止后续读取的 seal。
- 多仓源码身份保持 `rootId + relativePath`，同 relativePath 不去掉 rootId。NodePorts catalog 由明确 `files.repoId` 产生（`nodePorts.ts:205`）；真实消费者按 reader identity 再按 rootId 缓存，并要求 canonical root/repoId 无歧义。既有正式多根同路径测试已读，未新增所谓跨仓调用能力断言。
- 路径 alias 仅为 runtime root 绑定；不写入 portable roots，也不添加实际源文件。新记录以 canonical 路径去重；旧快照额外 canonical key 仅是读取索引。
- Git 输入只能走固定只读命令和受约束的 check-ignore；`cwd` / rev-parse 绝对路径进入 portable path 编码。Replay 不执行 live Git。ordinary numeric exit 与进程启动失败/timeout/abort 分开。
- `observeInputClosureHash`（`nodePorts.ts:219`）重新观察旧读集并保留原 replayOutputHash；它只是新鲜度判断。新 Git kind 从已验证 Replay 还原请求后执行 fresh observation，没有返回旧 hash 来掩盖变化；普通 ENOENT/ENOTDIR 仍是负事实，异常和取消传播。
- 不扩大 `extractSymbols/analyzeFile` 的窄 controls；本层没有把 reader、catalog 或内部 session 对象暴露回公共 backend 参数。

## 本报告独立执行的验证

探针为 `input-cancel-review.probe.test.mjs`，配置为 `input-cancel-review.probe.config.mts`。使用 Node 22.23.2 执行源码 Vitest，无需读 dist：

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/input-cancel-review.probe.config.mts
```

- 原两项别名 RED 分别保留于 `input-reader-boundary-review.log`、`input-control-root-alias.red.log`。
- 修后合并复验：**1 file / 3 PASS**，约 2 秒；日志 `input-reader-boundary-green.log`。
- 另执行 `git diff --check`，用于只读工作区空白错误检查；不代替主线程最终 Core check。

未运行全量、未构建的原因：此任务仅有界独立复核，主线程独占产品构建/最终门禁。没有提交的原因：只写仓库外审查材料，产品修复和提交由主线程负责。
