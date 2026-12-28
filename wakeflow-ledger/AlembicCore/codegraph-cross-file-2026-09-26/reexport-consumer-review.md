# Export-from 投影独立复核

日期：2026-09-26。范围：Root 未提交的 `AlembicCore/src/service/project-context/fileFlow/normalize.ts`、`shared/fileFlow-moduleLayers/contracts.ts`、`shared/module-map/contracts.ts`、`moduleLayers/moduleLayers.ts` 变更；补读共享候选 helper、Core module public surface 消费与 Plugin Graph 正式投影。未修改产品/测试，未构建或提交；临时 probe 与结果只写本 ledger。

## P2（Root 已修复并独立复验）：re-export 源端点误投成本地 symbol

修复前位置：`AlembicCore/src/service/project-context/fileFlow/normalize.ts:212,226–231`。`symbol` 已因 export-from 被置为 undefined，但 `from.symbol` 和 `from.label` 又回退到 `exportRecord.name`。

实际后果：

- `export { onlyRemote } from './target.js'` 不创建 barrel 内的 `onlyRemote` 绑定，Core 却输出 `from: {filePath:'src/barrel.ts',label:'onlyRemote',symbol:'onlyRemote'}`。
- `AlembicPlugin/lib/service/project-knowledge-context/project/ProjectGraphProvider.ts:2809–2830,2866–2874` 根据这个端点创建 `symbol:src/barrel.ts-onlyremote`，并将它以 exports 边连向 target 文件。Graph 返回 `ready`。
- 若 barrel 另有同名私有函数，`AlembicCore/src/service/project-context/module/module.ts:156–169` 从 exports 关系的 from 端点收集名称，误把该私有声明列进 `publicSurfaces`。Plugin 随后在 `ProjectGraphProvider.ts:2266–2270` 创建额外 definesSymbol/exports 边。

两个形态均由同一个真实入口 probe 观察到，证据为 `reexport-consumer-probe.red.json` 与 `reexport-consumer-red.log`。期望断言 `from.symbol === undefined` 实际得到 `onlyRemote`，1 test / 1 failed；不是 setup/import 失败。

Root 已按最小方案修复：仅 export-from 的 from 使用已有 fileRef，label 为 filePath，不填 symbol/qualifiedName。导出名仍留在关系 label 和 metadata.symbolName；specifier 继续决定旧 relation ID。无需修改 Plugin GraphProvider 职责或新增 DTO。

独立复验结果：

- 同一 probe 修复后 **1 test / 1 passed，exit 0**：`reexport-consumer-green.log`、`reexport-consumer-probe.green.json`。裸 re-export 和同名 private control 的 from 均为真实 fileRef，无 symbol；module.publicSurfaces 均为空；原同名查询中的假 symbol 与边消失。
- 随后只在 ledger probe 增加正向文件查询控制，再次 **1 test / 1 passed，exit 0**：`reexport-consumer-positive.log`、`reexport-consumer-probe.positive.json`。两例都保留 `file:src/barrel.ts → file:src/target.ts`、`relationType:'exports'`，没有 calls 边，证明修复没有直接丢弃真实依赖。
- 比较 RED/GREEN JSON 的两个 fixture，relation ID 与 target endpoint 完全相同。RED JSON 独立保留，没有被 GREEN 覆盖。

## 其余差分结论

- `createRelationSummary` 的 targetRef/toRef 会从 `to.ref` 取得目标 fileRef。export-from 不传内部 `target` 字段，因此关系 ID 仍按 specifier，而非新解析出的文件路径生成；文件扩展名替代不会改旧关系 ID。
- `normalizeExportSymbols` 不再用有 specifier 的 export declaration 匹配同名本地 symbol，方向正确；上述 from 回退是剩余漏口。
- import/export-from 共用当前文件内按 specifier 缓存的 Promise，只减少同一目标的重复观察。每次 await 前后仍检查取消；存在性沿原 source reader，没有新 live FS 回退。
- `isProjectContextReexportRelation` 仅允许 `kind:'exports'` 且 ref metadata 有 specifier 的关系作为依赖；普通本地 export 不进入新增的 module layer/map 依赖分支。
- module-layers 使用 `to.filePath ?? targetRef.scope.filePath` 判定内部层/边界，保存原 RelationSummary；module-map rollup 保存 `relation.kind`。未发现把 exports 改为 calls 的分支。
- Plugin 允许的关系类型本就含 exports（`ProjectGraphProvider.ts:185–196`）；通用投影保留它，file-flow selector 也允许 exports（`:5373–5386`）。impact 只遍历本次 build，relationType 过滤仍生效；新增 export 依赖不是调用边，也不扩大全局完整性承诺。

以上未新增其他 P1/P2。普通本地 exports、原 ref/排序/预算、未知目标的 unresolved/reason 不需要为本修复更换协议。

## Probe 边界与复验方式

`reexport-consumer.probe.test.ts` 调用当前 **Core 源码** 的 `ProjectContext.execute(file-flow/module/repo)`，把真实 envelopes 交给 Plugin 正式 `ProjectContextProjectGraphProvider.resolveAlembicGraph`。使用已有 certified projection seam，受控部分仅为认证收据元数据；没有伪造 flow、module、symbol 或关系。未启动 SDK，未测试收据签发、MCP transport 或 live Graph 的 SDK session，因此不把结果描述成全链认证验证。

从 Core 目录使用已配置 Node 22：

```sh
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-cross-file-2026-09-26/reexport-consumer.probe.config.mts
```

最终状态：本次唯一 P2 已由 Root 修复，独立公开 Core 入口 → Plugin 正式投影 seam 验证通过；所审 diff 没有剩余 P1/P2。正式回归由 Root 放入现有产品测试，本临时 probe 不进入产品套件。没有运行全套或构建，也不把本结论扩大到 SDK 项目级调用绑定、认证签发或全局 impact 完整性。
