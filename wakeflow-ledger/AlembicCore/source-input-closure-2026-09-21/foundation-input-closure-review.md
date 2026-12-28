# Foundation 输入闭包原语

本切片只修改 `foundation/inputClosure.ts`（新增）、`foundation/contracts.ts`、`foundation/canonical.ts` 中的 `buildSourceRevisionVectorV1`。未编辑 capture、nodePorts、index、共享 canonicalJson 或产品测试；未构建、提交。主代理接通真实 capture hook、闭包 hash 绑定、artifact 校验和全链测试。

## 最终内部 API

```ts
freezeProjectContextInputClosure(
  snapshot: ProjectInputSnapshot,
  replayOutputHash: CanonicalSha256
): {
  closure: ProjectContextInputClosureV1;
  chunks: CertifiedProjectFactsChunkV1[];
}

hydrateProjectContextInputClosure(
  closure: ProjectContextInputClosureV1,
  chunks: readonly CertifiedProjectFactsChunkV1[]
): ProjectInputSnapshot
```

`hydrate` 同时是校验入口，不再新增一个重复 wrapper。artifact verifier 可调用它并忽略返回值。两个函数仅供 Foundation 内部按文件导入，没有新增 barrel 或公开运行时函数。`inputClosureHash` 应为既有 `hashCanonicalJson(closure)`，不能只取 snapshotHash 而漏掉 replayOutputHash。

冻结深复制 snapshot 元数据，将 blob 的 base64 移入已有 chunk 形状，只在 closure 保留 `{hash, byteLength}`；相同源码字节可由 capture 在原 chunk 池按 blobHash 合并。恢复只连接闭包引用的 chunks，允许池中另有 detail/source chunks；整个池的完整校验仍属于原 artifact verifier。闭包版本、replay hash、引用 hash/长度、引用唯一性、inline bytes、缺失 chunk、同 hash 冲突字节在该边界拒绝。完整 snapshot 的 hash、文件 blob 引用、目录、stat、配置路径等规则复用 Replay 构造，不复制第二套格式验证。

Replay 仅用合成绝对 roots 执行纯内存校验，不查询文件系统。合成 roots 使用独立祖先并按 snapshot 内 `..` 层级留出深度：合法的跨源码根辅助输入不会因为虚拟根浅而错误映射到同一路径。原 roots 和 observations 不因此重写。

## 加法兼容

- `SourceRevisionVectorV1.inputClosureHash?`；`buildSourceRevisionVectorV1(entries, inputClosureHash?)` 在提供时验证 canonical SHA256 并纳入 semantic hash，缺省不新增字段，原 JSON/hash 字节不变。
- `CertifiedProjectFactsV1.inputClosure?`、manifest `inputClosureHash?`。旧对象不产生空默认值。
- `ProjectContextFoundationInputCapture` 含 reader、snapshot、verify、createReplay；HostPorts 的 createInputCapture 可选，executeRequest 的 sourceReader 可选且仅运行时使用。旧自定义 ports 保持结构兼容，不因能接收一个未知 context 就宣称闭包支持。

## 验证与测试迁移建议

`input-closure-probe.test.ts` 是本 ledger 的短探针，不是产品测试修改。运行配置只包含该探针，不加载 Foundation 全量套件。

- `closure-red-vector.log`：实际旧 builder 忽略第二参数，闭包绑定的 sourceVectorHash 等于旧 hash，按预期 RED。
- `closure-green-vector.log`：添加可选 hash 后对应探针通过。
- `closure-green-primitives.log`：17 PASS，含 legacy vector 字节、闭包改变 hash、无 inline base64、相同字节单 blob、JSON roundtrip、返回/输入对象隔离、额外已有 chunks、相同重复 chunk、观察项无 blob、零字节 blob，以及 14 种损坏/缺引用拒绝。

命令记录在 `checks.jsonl`。重跑等价命令为 `node node_modules/vitest/vitest.mjs run --config /tmp/alembic-input-closure-20260921/vitest.config.mjs`，配置内容仅为：

```js
export default {
  root: process.cwd(),
  test: {
    include: ['../wakeflow-ledger/AlembicCore/source-input-closure-2026-09-21/input-closure-probe.test.ts'],
    globals: true,
    fileParallelism: false,
  },
};
```

建议在现有 `test/ProjectContextFoundation.test.ts` 的 vector 用例旁保留下面唯一语义断言，并优先由主代理真实 capture/replay 用例覆盖 closure 连接，以免把全部 primitive 再复制成一套重复测试：

```ts
const legacySemantic = { kind: 'SourceRevisionVectorV1', version: 1, entries: [entry] };
const legacy = buildSourceRevisionVectorV1([entry]);
expect(legacy).toEqual({ ...legacySemantic, sourceVectorHash: hashCanonicalJson(legacySemantic) });
expect(buildSourceRevisionVectorV1([entry], undefined)).toEqual(legacy);
expect(Object.hasOwn(legacy, 'inputClosureHash')).toBe(false);
const bound = buildSourceRevisionVectorV1([entry], hashCanonicalJson(closure));
expect(bound.sourceVectorHash).not.toBe(legacy.sourceVectorHash);
expect(bound.inputClosureHash).toBe(hashCanonicalJson(closure));
```

全链用例应检查 `facts.inputClosure.snapshot.blobs` 不含 base64、manifest/vector 均绑定 `hashCanonicalJson(facts.inputClosure)`；原 chunk 池能重开源码及辅助 manifest，删源树后离线 replay 相等；删一个引用 chunk 或篡改其字节时整个 artifact 校验拒绝。具体 primitive 的损坏输入可从 ledger 探针择独有边界迁入，不新增第二套 snapshot 校验规则。

已向主代理提示 Snapshot 入口自身应集中检查 roots 的类型与 outcome.ok 为 boolean；这类通用结构规则应由 Replay 统一维护，本文件不另行复制。主代理负责该文件及最终全链/类型验证。
