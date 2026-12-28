# Reader 取消约束与失败 observation 分派修复

仅修改 `src/infrastructure/io/ProjectSourceReader.ts`、`test/ProjectInputSnapshot.test.ts`，以及随后明确授权的 `src/infrastructure/io/ProjectInputSnapshot.ts` 负向 operation 校验。没有修改 Service/leaf，没有构建、提交或运行全量测试。

## 实证

- `reader-cancellation-red.log`：53 项中 9 RED / 44 PASS。四类文件系统 primitive 的显式 undefined signal 均可绕过已取消父 signal；新的读 signal 也可覆盖父 signal；配置的开始前/途中取消未生效；真实 source-slice session 返回 invalid-scope 而非取消；未知 operation 配合 ENOENT 被 Replay 接受。
- `reader-cancellation-green.log`：53 PASS。
- 显式双 signal 用例进一步改成受控在途取消：delegate 暂停、父级或调用级取消、释放后调用真实 Node reader，再检查 Recording 可重试。`reader-cancellation-green-final.log`：53 PASS。
- `reader-cancellation-lint.log`：三个限定文件 Biome 通过。
- `reader-cancellation-types.json`：三个限定文件的 TypeScript syntactic/semantic diagnostics 为 0。

复现命令（Core 根目录，Node 22）：

```sh
node node_modules/vitest/vitest.mjs run test/ProjectInputSnapshot.test.ts
node node_modules/@biomejs/biome/bin/biome check src/infrastructure/io/ProjectSourceReader.ts src/infrastructure/io/ProjectInputSnapshot.ts test/ProjectInputSnapshot.test.ts
```

## 具体行为

- 绑定 signal 是父级约束。没有调用级 signal、显式 undefined、相同 signal 都沿用父级；不同 signal 用 `AbortSignal.any` 合并，不能解除父级取消。
- 配置读取在开始前、返回后检查绑定 signal；传给记录器的 load 回调也在活跃调用的前后检查，以便 AbortError 在缓存提交前传播并清理该在途记录。读完后的回调不保留旧取消约束，避免记录器终态 verify 被已经完成的请求 signal 干扰。
- `bound.assertComplete()` 先检查自己的 signal，再调用 delegate。真实 `withProjectContextSession → source-slice → realpath` 即使 leaf catch 将取消转成 invalid-scope，服务出口仍以 AbortError 拒绝。
- `projectSourceReaderIdentity` 的 WeakMap 行为保持；父级/调用级取消后，底层 Recording 没有被永久 invalidate，新的无取消读仍成功。
- `validateOutcome` 保留唯一的七种 operation switch。先从该 switch 选择成功值的校验，再允许合法失败 outcome 返回，因此 unknown-operation + ENOENT 不再绕过校验。没有第二份协议 schema。

## 边界与状态

配置的任意 load 回调没有新增抢占/中断协议；取消在已有 await 边界后被传播，不承诺主动终止外部回调内部工作。文件 primitive 继续把合并后的 signal 交给现有 Reader 实现。没有把普通取消写成永久快照失败。

当前三个文件冻结，结果供根线程独立复核与整体验证。
