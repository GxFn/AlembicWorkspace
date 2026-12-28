# D-1 Discoverer 请求隔离

范围：Core 主工作树 `main`，基线 `0308cf9`。本项是用户确认的实现分工，未操作 Wakeflow 状态、外层仓库或提交；提交及整体门禁由主线程统一处理。

## 根因与最小方案

`getDiscovererRegistry()` 原来把 9 个可变 discoverer 实例保存在全局 registry。两个真实 `ProjectContext.execute({ kind: 'repo' })` 请求可以交错调用同一个 `NodeDiscoverer.load()`，随后 A 读取到 B 的 target/依赖状态。原 repo scope/ref 仍指向 A。

保留 registry 单例、旧式 `register(instance)`、`getAll()` 和各检测方法的既有返回对象/排序/选择规则。只增加可选的显式实例工厂和有界 `withSession`：

- `src/core/discovery/index.ts:25`：9 个内置实现提供显式工厂，每个 repo 会话新建独立实例。
- `src/core/discovery/DiscovererRegistry.ts:30`：旧式对象注册保持原实例；不克隆原生私有字段，也不猜测构造参数。
- `src/core/discovery/DiscovererRegistry.ts:42`：会话固定注册集合、创建独立内置实例，并交给一个完整读取回调。
- `src/core/discovery/DiscovererSession.ts:9`：旧实例按对象身份在模块级 WeakMap 排队，跨 registry 注册同一对象也受到保护；同步预订完整共享集合，不逐个异步加锁。
- `src/service/project-context/repo/repo.ts:204`：从 repo 事实收集直到输出投影完成都处于同一会话。锁覆盖 target 数组被后续 sourceRoot/包元数据异步处理的阶段，避免原对象复用数组时过早释放。
- `src/core/discovery/DiscovererRegistry.ts:148`：检测继续使用原有 Promise.all 返回/错误语义，另跟踪 allSettled 收尾。会话在 finally 中等待未结束 detector，再交出旧实例。

没有增加全局 currentProject、项目缓存、持久化格式、DTO 或 package export。`ProjectDiscoverer.ts` 无需修改。新增 helper 未经 barrel 转出。

## 执行与证据

全部运行使用 Node 22.23.2。产品 cwd 为 `AlembicCore`。

| 阶段 | 命令/入口 | 结果 | 记录 |
| --- | --- | --- | --- |
| 修改前基线 | `node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts test/ProjectContextCancellation.test.ts` | 2 套 13 项通过；终端记录，耗时 1.26s | 本记录 |
| D-1 RED | `node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts` | 1 项失败、原 6 项通过；A 的 target 实得 `project-b`，期望 `project-a` | `discovery-red.log` |
| D-1 GREEN | repo + cancellation 两套 | 14 项通过 | `discovery-green.log` |
| 旧扩展兼容 | repo + cancellation + MultiFileAstAndDiscovery | 3 套 55 项通过 | `discovery-compatibility.log` |
| 取消收尾 RED | `node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts -t 'every in-flight legacy detector'` | 后继提前开始，`true` 不等于期望 `false` | `discovery-drain-red.log` |
| 最终行为 GREEN | `node node_modules/vitest/vitest.mjs run test/ProjectContextRepoContext.test.ts test/ProjectContextCancellation.test.ts test/MultiFileAstAndDiscovery.test.ts` | 3 套 56 项通过 | `discovery-drain-green.log` |
| 定向类型检查 | TypeScript 5.9.3，沿现有 tsconfig 选项建立 no-emit Program，仅对本次 5 个源/测试文件取 options/syntactic/semantic diagnostics | 初次发现测试 spy 缺 `this` 标注；补标注后 0 diagnostics | `discovery-scoped-types.log`、`discovery-scoped-types-green.log` |
| 格式及 diff | 对本次 5 文件执行 Biome check；对 4 个已跟踪改动文件执行 `git diff --check -- <paths>` | 通过 | 终端结果；新增 helper 同时通过 Biome |

未运行 build、全量 test/check、外层构建或安装；上表不是整体交付验收。

## 回归入口与边界

`test/ProjectContextRepoContext.test.ts` 新增 4 个行为用例：

1. 第 31 行：使用真实两目录、package.json、NodeDiscoverer 和 ProjectContext；仅 spy 控制 A.load 后暂停。B 可独立完成，A 的 target、依赖边与源码语言均不串项目。
2. 第 97 行：自定义扩展必须接收构造配置，包含原生私有字段，重复使用同一 target 对象，读取真实临时 manifest/源码。特意在 discoverer 完成后暂停 repo 的 sourceRoot 投影，第二请求仍不能改写该对象；旧 getAll/detect 仍返回注册原对象。
3. 第 155 行：两个 registry 共享同一旧扩展。取消排队会话后，它不执行回调；后继仍等待前序，随后 A/B 各自结果正确。读取回调抛错后还能重新使用该对象。
4. 第 212 行：两个受控 detector，其中一个响应取消、另一个仍未结束。未结束 detector 退出前，另一 registry 的后继会话不能开始。此项针对检测收尾，不声称验证了外部进程强制终止。

现有 MultiFileAstAndDiscovery 的真实多生态 loader 回归与 ProjectContextCancellation 一并通过，保持公开直接 detect/load 的既有顺序用法。

## 两轮自审

第一轮（范围/行为）：只修改 `DiscovererRegistry.ts`、`discovery/index.ts`、`repo/repo.ts`、现有 repo 测试，新增小型内部 `DiscovererSession.ts`。没有修改主线程 foundation/source-graph 文件、边界测试、宿主代码或公开 DTO。真实 A/B RED 在产品实现修改之前已保存，原用例未降低断言。

第二轮（代码质量）：检查了跨 registry 共享对象、可变结果引用、异常释放、排队取消保留前序依赖、集合预订避免相反锁序、检测 Promise.all 的提前拒绝。最后一项在自审中新增 RED 后修正；最终未发现本范围内未处理的 P1/P2。

## 明确限制及下游建议

- 当前 Main/Plugin 的生产发现消费走 ProjectContext；宿主无需接线改动。
- `getAll()`/`detect()` 仍可返回原实例，保留旧手工调用的身份兼容。绕过 `withSession` 直接并发修改同一个自定义对象，不在本次保护范围；这种调用应改为完整 `withSession` 读取事务。工厂必须真正返回独立实例，回调不得把 discoverer 留给之后的异步工作或重入同一旧对象会话。
- 旧对象因无法安全克隆而串行化；即使本次最后选中内置实现，只要注册集合含旧对象，检测阶段也会保留这些对象的使用权。需要并发的扩展可显式提供工厂。
- 已开始且忽略 AbortSignal 的旧 detector 必须完成后才能释放对象；不以提前释放换取表面取消速度。排队但尚未开始的请求可立即取消。
- 没有改变 discoverer 自身的解析能力、跨请求文件快照一致性或手工外部写入行为。这些是其它分工或原有调用责任，不能把本修复称为完整 CodeGraph 接入。

无提交理由：分工明确要求留作主线程独立 review 输入，由主线程在整体验证后统一提交。
