# SourceGraph index identity 内部实现切片

基线：Core `a0e4660`。这是只读调查完成后获准的有界实现，覆盖下列两个文件；主索引器、生命周期接线和唯一 build 由主代理负责。

## 已实现

- 新增 `src/service/source-graph/SourceGraphIndexIdentity.ts`。
  - `createSourceGraphIndexIdentity(options: SourceGraphIndexIdentityOptions): SourceGraphIndexIdentity`。
  - 输入由调用方先解析默认值/路径：projectRoot、repoId、projectScope?、graphRoots、extractorVersion、includeExtensions、ignoreDirectories、maxFileSizeBytes、maxParseBytes、backendTimeoutMs?、privateRuntimeRoot?。
  - 三个集合接收 readonly string[]，复制、去重、稳定排序；没有修改调用方数组。
  - 输出 `{schemaVersion: 1, hash: CanonicalSha256, config}`，hash 为 `hashCanonicalJson({schemaVersion, config})`。显式投影排除 now/generationId/dataRoot/signal/随机 session 等未列出的字段。
  - `compareSourceGraphIndexIdentity(snapshot: Pick<SourceGraphSnapshot, 'metadata'>, current: SourceGraphIndexIdentity): string | undefined`。
  - 只有持久化身份的 schema/hash 匹配才返回 undefined；缺身份、不完整、不同 schema/hash 均返回明确重建原因。没有从历史 extractionVersion 猜旧策略。
  - 内部模块，无 public barrel/export 扩张、SQL/schema 修改、通用验证器或宿主资源职责。
- 扩充 `test/unit/SourceGraphLifecycleCatchUp.test.ts` 五条真实 SQLite 回归，旧两条保留：
  1. 版本 A→B、源码不变必须 full，旧 generation 保留，新版本再次请求才 noop。
  2. direct incremental 同时有变动文件和不变文件，不能混合旧解析 metadata/indexedAt；查询实际持久化 file/symbol。
  3. 解析预算增加使旧 partial 文件重新提取，出现真实函数符号并恢复 fresh。
  4. 两个空 scope 的 inventory 相同也不能复用旧 scope。
  5. 显式 baseGenerationId 跨 scope、文件集合相同，也必须重新提取，不能继承旧 indexedAt。

测试中的 full action/mode 是本轮确认的身份不匹配处理；并未把旧的普通内容变更路径改成总是 full。原有 noop→增量与 Swift 支持测试仍保留。

## 已执行验证

通过临时 Node 22.23.2 runner 运行，命令/退出码/时长汇总为 `identity-checks.jsonl`：

| 记录 | 命令 | 结果 |
| --- | --- | --- |
| `identity-red.log` | `node node_modules/vitest/vitest.mjs run test/unit/SourceGraphLifecycleCatchUp.test.ts` | 旧实现下 5 FAIL / 2 PASS；失败分别为 fresh-noop 取代 built-full、incremental 取代 full。真实预期缺陷，无初始化故障。 |
| `identity-primitives-green.log` | `node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-sourcegraph-2026-09-26/identity-primitives.probe.config.mts` | 3 PASS：集合稳定/输入隔离、11 个有效维度/运行时字段排除、JSON 回读和历史身份拒绝。 |
| `identity-format.log` | `node node_modules/@biomejs/biome/bin/biome check src/service/source-graph/SourceGraphIndexIdentity.ts test/unit/SourceGraphLifecycleCatchUp.test.ts` | 通过，无修复。 |

纯函数 probe 留在 ledger，未增加永久产品测试文件。正式 SQLite 回归的 GREEN 依赖主代理接入 helper；上述纯函数通过不能替代正式接线验证。

未 build、未 commit；理由是共享工作区中主代理独占构建/整合/提交。未编辑其它产品文件、AGENTS/CLAUDE、外仓或工作区状态。此切片实现与 RED 输入可交由主代理 review；最终合并验证结论另行追加，不覆盖原 RED。
