# Captured CodeGraph calls 独立复核

日期：2026-09-26；基于 Core `4cf801f` 之上的当前 WIP。仅审查、临时 ledger probe 和记录；没有修改产品、正式测试或配置，没有 build/commit。Main、Plugin、Agent 未修改。

## 结论

所审版本未发现新的 P1/P2。Root 将 target cache 从已投影的 SymbolSummary 改为原始 symbol + source facts 后，实际公开入口验证通过：参数/namespace 遮蔽和 type-only 不误绑定；真实 import/barrel 可解析；不同 repo 的同路径和相同 SDK node ID 不串用；导航 scope 不从前一次查询泄漏；删源后 replay 重新调用 SDK 并复现完整审计结果；真实 SDK 节点碰撞保留未解析目标。

这个结论限定为已读实现与下列真实反例。不是完整语言覆盖、全项目调用图完整性、性能验收或 Main/Plugin 完整构建结论。

## 实读范围与判定依据

- 全文语义读取 `AlembicCore/src/service/code-analysis/CapturedCodeGraphCalls.ts`、`src/service/project-context/analysis/projectCallResolver.ts`；复核 Root 后续 target cache 最小调整。
- 差分及相关 helper 阅读 `src/service/project-context/fileFlow/normalize.ts`、`fileFlow/contracts.ts`、`analysis/FileAnalysisSession.ts`、`analysis/codeGraphSession.ts`、`service/code-analysis/withCodeGraphAnalysis.ts`、`core/analysis/ModuleSyntaxCollector.ts`。
- 必要上下文读取 `resources/codegraph/project-analysis.mjs` 的文件/节点/绑定输出与碰撞标志、`CodeGraphProjectContract.ts`、Foundation ports 源版本审计与 input snapshot reader identity。没有重新全审 frozen-io 或整个 SDK。

具体检查：

1. **词法与类型边界**：`CapturedCodeGraphCalls.ts` 的 `importedBinding` 用真实 import binding range 与 AST calleeBindingRange 对齐，并拒绝 typeOnly。namespace 还要求真实 namespace import/local receiver，不能用参数同名或裸 callee 名称触发。SDK 结果随后匹配当前文件、真实调用行列、call/new 类别及 referenceName，并限定 `resolvedBy:'import'`。
2. **目标身份**：只有唯一 targetNodeId 才接受，目标还必须来自已捕获源文件、版本匹配且能通过 SDK/AST symbol 归一化。SDK 文件 nodeCount 与实际节点数量不守恒时标 ambiguous，不发布该文件的跨文件目标。未使用 SDK fromNodeId 推断 caller。
3. **引用兼容**：`fileFlow/normalize.ts` 的 `resolvedTarget` 只改变语义目标；`referenceQualifiedName` 仍取旧本地解析结果，因此保留既有 call-site ID。caller 失败原因仍参与 unresolved，不能被新 callee 覆盖。
4. **缓存与所有权**：`projectCallResolver.ts` 用 backend 对象的 WeakMap 绑定内部能力，没有全局 currentProject。项目缓存按 reader identity + rootId；声明 source catalog 不可变。record/replay reader 身份分开，SDK 每轮使用新图。
5. **每查询导航投影**：缓存现在保存 `{facts, symbol}`，每次将当前 `projectRoot/repoId/sourceFolder` 投影为目标 ref，不保留上一请求的 SymbolSummary。sourceVersion callbacks 在缓存命中时仍声明本次实际消费的全部当前 repo 源字节。
6. **跨仓审计**：prepare 只选择 rootId 对应 catalog，不把全部 reader roots 都变成源码集。不同 repo 相同 `sample.ts/dep.ts` 的 SDK ID 可以相同，但解析结果/targets cache 和版本审计互相隔离。此行为不等于已经支持跨 repo symbol binding。

## 实际 probe 与结果

临时入口：`call-binding-review.probe.test.ts`；配置：`call-binding-review.probe.config.mts`。全部直接使用当前 Core 源码的公开 `withCodeGraphProjectContextSession`、真实 `NodeProjectContextFoundationHostPorts`、原生 capture reader、SDK worker。第二组只用 spy 观察真实 `CodeGraphProcess.analyzeProject` 调用及返回值，没有替换实现。

| 场景 | 实际结果 |
| --- | --- |
| named import 与同名参数 | 参数调用 `callee-shadowed`；未遮蔽调用解析到 `dep.ts` |
| namespace import 与同名参数 | 参数 receiver `callee-receiver-shadowed`；真实 namespace 调用解析到 `dep.ts` |
| `import type`、混合 import 中 `type` binding | type-only 调用保留 unresolved；同一混合 import 的 value binding 正常解析 |
| `export type` barrel 与普通 value barrel 对照 | 经 type-only barrel 的调用没有目标 ref；普通 alias/value barrel 正常解析 |
| 同一 recording reader 中 alpha → beta → alpha | 两仓同名文件有不同内容；目标 repoId/hash 各自正确；sourceFileReads 仅列当前仓的 `sample.ts/dep.ts` 且 hash 精确匹配该仓 |
| 同一 alpha 项目 `sourceFolder:'.'` → 缺省 | targetRef.scope 随当前查询重投影，不保留旧 sourceFolder |
| alpha 内部 symlink 根别名 | 仍命中 alpha 的同一源版本，target ref/审计不串到 beta；sourceFolder 保持本次缺省 |
| 删除全部源目录后 replay | 完整 Node ports 执行结果逐字相同；真实 analyzeProject 调用数增加，reader.assertComplete 通过 |
| 目标文件同一行 `class A { run(){} } class B { run(){} }` | SDK 产生真实节点碰撞，文件标 ambiguous；目标调用保持 unresolved，未提供 targetRef |

证据：

- `call-binding-review-probe.log` / `call-binding-review-probe.json`：第一组 1 probe PASS，覆盖 6 个公开 file-flow 入口文件。
- `call-binding-views-review-probe.log` / `call-binding-views-review-probe.json`：第二组 1 probe PASS；另一个 probe 因 `-t` 筛选跳过，不是产品 skip。包含 5 次 recording 查询和同组 offline replay。
- `call-binding-review-final.log`：在 Root 后续 default-target guard 与格式调整之后，将两组临时 probe 合跑，**2 PASS，exit 0**。`call-binding-review-source-sha256.json` 记录当时三个主审文件的内容 hash。
- `call-binding-views-review-probe.fixture-miss.log/json`：首次选用两个箭头回调，但 SDK 没产生所假定的碰撞，失败在“应有 ambiguous file”的 fixture 断言。随后改为已有 SDK 事实支持的同行 A.run/B.run 形态。该次不是产品 RED，不用于声称修复了缺陷。

实际命令（在 Core 目录，使用已配置 Node 22）：

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/call-binding-review.probe.config.mts
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/call-binding-review.probe.config.mts -t 'isolates captured'
```

首条最初运行时仅含第一 probe；第二条在新增第二 probe 后运行；最后再次以首条命令合跑了两组。对 Root 晚到的 default-target guard 已只读核对：接受 default 前要求同文本中唯一的真实 default 声明，不能采用 SDK 的文件首项猜测。本报告没有另加 default 专项 fixture，不替代 Root 对该分支的正式验证。

未跑正式套件、全量门禁或构建。Root 继续负责正式回归和最终验证；这里提供独立 review 输入。
