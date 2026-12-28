# Registry / preference 会话 reader 接入

本子项只修改 `src/core/discovery/DiscovererRegistry.ts`、`index.ts`、`DiscovererPreference.ts`。没有修改 base、Reader/Snapshot、产品测试或其它占用文件，没有 build、commit、全量 check。主线程提供 `reader.invalidate(error)` 并负责 ProjectContext/Foundation 的终态检查及统一集成。

## 拒绝必须穿透普通降级

record/replay 的不支持扩展先构造 `ProjectSourceInputUncapturedError`，调用当前 reader 的 `invalidate(error)` 锁存，再 throw。无 factory 的旧注册实例一律拒绝，即使该实例声明支持 reader；factory 产物没有 `supportsSourceReader === true` 也拒绝。工厂抛出的同类控制错误同样锁存。

会话 callback 完成后，先等待原有 pending detection 收尾，再 `reader.assertComplete()`。因此 callback/消费者捕获异常并返回普通 fallback，也不能发布完整事实。主线程在 ProjectContext 和 Foundation 出口另作终态检查；这里没有用虚假的 readConfiguration kind 制造缺失读取。

严格会话禁止途中追加注册；需在原 registry、会话开始前登记 factory。会话显式收到另一个 reader 时同时使两侧 reader 失效并抛错。入场浅拷贝 context，不保留调用者可复用的 controls 对象；reader 和 AbortSignal 实例本身不 clone。

## 实际接线与兼容

- `register` 的可选 factory 扩为 `(context?: ProjectDiscoveryExecutionContext) => ProjectDiscoverer`，原零参数 factory 仍可赋值使用。
- 9 个内置工厂都将 `bindProjectSourceReader(context?.sourceReader ?? nodeProjectSourceReader, context?.signal)` 传给 constructor。
- 会话 registry 绑定创建时的 reader；callback 内不重复传 context 也保持该绑定。后续可传请求 signal，不允许更换 reader。
- 对显式提供 `sourceReader` 的 detect/detectAll/analyzeConflict 自动进入一次会话，避免直接入口仍使用全局 live 实例。没有 reader 的 live 调用仍保持旧注册身份和返回对象。
- live 旧实例仍走原锁及取消 drain；没有修改 `DiscovererSession.ts` 的锁逻辑。
- 分析偏好通过 `readConfiguration('discoverer-preference', projectRoot, loader)`。loader 保留 `WorkspaceResolver.fromProjectScopeRegistry(root).dataRoot → loadPreference` 的原顺序；replay 不调用 loader。
- 原 `loadPreference/savePreference` 同步 API、偏好文件格式、检测排序、ambiguous/recommended 含义不变。新内部 helper 没有加入公共 barrel。

## 证据

基线（Node 22.23.2，cwd Core）：

```sh
node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts test/ProjectContextCancellation.test.ts
```

修改前 2 套 17 项通过，见 `registry-baseline.log`。兼容回归最新 2 套 19 项通过，见 `registry-compatibility-final.log`；期间主线程新增 2 项，我未修改产品测试。该次兼容回归包含 late-registration 修复，之后仅对 context 入场做浅拷贝，并由下述新 probe 验证。

可运行 ledger probe：

```sh
node --disable-warning=ExperimentalWarning ../wakeflow-ledger/AlembicCore/source-input-closure-2026-09-21/registry-reader-probe.mjs
```

probe 用 Node 的 TypeScript loader 直接导入正式源文件，不生成 dist，不复制产品代码，不 mock discoverer/reader 的事实生产。运行时项目及独立 ALEMBIC_HOME 均为临时目录，最终清理。只有偏好重放场景把 WorkspaceResolver loader 替换为必抛函数，以证明其调用次数为零。

| 阶段 | 结果 | 日志 |
| --- | --- | --- |
| 初始 RED | 7/7 失败：工厂未传 reader、偏好重放访问 live、严格扩展仍获接受、direct detect 走 live | `registry-reader-red.log` |
| 初次 GREEN | 7/7 通过 | `registry-reader-green.log` |
| 严格会话途中注册 RED | 原 7 项通过，新用例未产生预期拒绝 | `registry-late-registration-red.log` |
| 追加注册修复 GREEN | 8/8 通过 | `registry-reader-final-green.log` |
| 可变 controls RED | 原 8 项通过，foreign reader 意外记录了 1 条 preference | `registry-controls-red.log` |
| 最终 GREEN | 9/9 通过；foreign observations=0 | `registry-controls-green.log` |
| 定向类型 | 三文件 TypeScript no-emit options/syntactic/semantic diagnostics=0 | `registry-final-types.log` |
| 格式/差异 | Biome check 三文件、限定 git diff --check 通过 | 终端记录 |

最终 probe 具体验证：

1. 9 内置工厂产生 102 条真实输入观察；删除项目目录后，reader 重放的 detection/targets/files/graph 与原结果严格一致。
2. preference 捕获 1 条；live 偏好由 python 改为 node 后，replay 仍保留原 python 优先，live WorkspaceResolver 调用数为 0。callback 没有重新传 context，验证会话默认绑定。
3. record/replay × 支持 reader 的旧实例/不支持 reader 的 factory，共 4 条：callback 从未执行，错误 code 及后续 assertComplete 均为 PROJECT_SOURCE_INPUT_UNCAPTURED。
4. 直接 detect 的 record/replay 也能删根复用原 target；会话内换 reader 即使被 callback 吞错，出口仍拒绝。
5. 严格会话中途追加旧实例即使被 callback 吞错，出口仍拒绝。
6. 调用方修改原 controls.sourceReader 不改变会话绑定，preference 只落在原 reader。

## 两轮自审及边界

范围审查：只补实际 factory/context/preference 路径；没有新增 parser、SDK、公共 DTO、宿主实现或测试文件改动。

质量审查：检查了旧对象身份、跨 registry 锁与 pending detector drain、回调异常释放、显式/隐式 reader 切换、晚注册和偏好 live 旁路。发现的晚注册及可变 context 两处同规则缺口均先保存 RED，再做最小修复。当前本范围没有未处理 P1/P2。

Root 的统一集成仍需把 reader 沿 ProjectContext 传入 Registry，并保留完整出口 assertComplete。本项不把 factory 的声明当作任意第三方代码可信性的证明：自定义 factory 仍须履行使用传入 reader 的契约。live 不带 reader 的旧扩展行为继续兼容。

无提交理由：按分工留给主线程独立 review 及统一提交。
