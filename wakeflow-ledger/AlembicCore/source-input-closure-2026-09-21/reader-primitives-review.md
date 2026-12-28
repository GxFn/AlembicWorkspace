# Reader primitive review

范围：只读审查 `src/infrastructure/io/ProjectInputSnapshot.ts`、`src/infrastructure/io/ProjectSourceReader.ts`、`src/types/project-source-reader.ts`，独立新增 `test/ProjectInputSnapshot.test.ts`。没有修改 Reader 实现，没有运行 build、全量测试或提交。根线程负责实现及最终验收。

## 实证结果

初始 25 项：19 PASS、6 RED，见 `reader-primitives-red.log`。根线程修复后同一 25 项全部 PASS，见 `reader-primitives-recheck.log`。

| 缺口 | 真实触发与原行为 | 新测试位置 | 复验 |
| --- | --- | --- | --- |
| 导出快照污染记录器缓存 | 已记录两个不同文件；修改导出 observation 的 hash 为另一个已有 blob；再次读取第一个文件得到 `substituted`，不是原 `initial` | `test/ProjectInputSnapshot.test.ts:166` | PASS；导出对象与内部记录分离 |
| Replay 未锁存已记录操作错误 | 记录 EACCES 并重放，消费方 catch 后 `assertComplete()` 原本成功 | `test/ProjectInputSnapshot.test.ts:210` | PASS；保留 EACCES 并锁存 |
| verify 改写捕获字节集合 | 文件改变后 verify 正确拒绝，但把终态新字节写入 blob map，后续 snapshot/hash 改变 | `test/ProjectInputSnapshot.test.ts:288` | PASS；验证读取不污染原快照 |
| verify 保留旧取消作用域 | 首次读取成功后取消其 signal，再无 signal 调用 verify，原本误报 AbortError | `test/ProjectInputSnapshot.test.ts:298` | PASS；验证使用本次 options |
| seed 覆盖已经消费的版本 | 已读取 `initial` 后 seed 不同字节，原本成功替换已观察事实 | `test/ProjectInputSnapshot.test.ts:356` | PASS；冲突拒绝且保留原版本 |
| seed 与在途读取相互覆盖 | delegate 已取到旧字节并暂停；磁盘及 seed 改为新版本；释放旧读取，原本两个操作都成功 | `test/ProjectInputSnapshot.test.ts:366` | PASS；冲突成为 drift，并在 assertComplete 锁存 |

最后一项在首次 RED 后加强了现场：先把真实终态文件改成 seed 的新字节，确保不是单纯 seed 与磁盘不符。加强后的独立 RED 见 `reader-primitives-seed-red.log`。

## 已覆盖的契约

- 真实文件原始字节（含无效 UTF-8、CRLF）、有内容目录、空目录、stat、ENOENT、ENOTDIR、symlink realpath、显式配置读取。
- 源目录被整体移走后，将 root IDs 绑定到不存在的新路径，完整离线重放；配置的 load 回调不可被调用。
- 两个 root 中同名相对文件不串值；返回字节和配置具有隔离副本；并发相同 file read 只调用一次 delegate。
- 未捕获的五类读取即使被 catch，`assertComplete()` 仍失败；`sourceExists` 不能把未捕获读取伪装成 false。
- 文件内容、目录成员、空目录删除、负向存在性、realpath 指向、配置值、文件 mode 的终态改变都被 verify 拒绝；读取缓存仍保持原版本。
- mtime-only touch 不改变内容身份；录制 stat 的 mtime 不作为可移植事实必填值。
- 取消的在途读取可重试；seed 按值保存且不提前读取 live 内容，verify 才读实际终态。
- JSON 往返后 hash 保持；合法配置 own `__proto__`/`constructor`/`prototype` 不丢失，也不改变对象原型。
- 未重算 hash 的配置修改、blob 内容修改、重算整体 hash 后的缺 blob、重复 observation 均被拒绝。

## 审查边界

这组测试验证 Reader primitive，不声称所有业务读取已经接入记录器，也不替代 Foundation 输入闭包/认证集成测试。snapshotHash 是确定性完整性摘要，不是签名；能够同时替换数据与重算摘要的调用者需要由外层可信证据链约束。

离线重绑定在本机平台完成，没有宣称跨操作系统路径编码实测。实现明确允许 root 外的只读支持输入通过相对路径表示，测试没有擅自加入禁止 `..` 的新策略，也没有物化任何重放路径。现有目录顺序、mode/size 与负向错误语义保持原实现约定。

## 复现与静态检查

Node 22，在 Core 根目录运行：

```sh
node node_modules/vitest/vitest.mjs run test/ProjectInputSnapshot.test.ts
node node_modules/@biomejs/biome/bin/biome check test/ProjectInputSnapshot.test.ts
```

测试文件 scoped Biome 通过（`reader-primitives-lint-final2.log`）。TypeScript 使用仓库 tsconfig 创建 noEmit Program，仅查询该测试文件的 syntactic/semantic diagnostics，结果为 0（`reader-primitives-types.json`）；没有用这个结果冒充全仓 typecheck。

当前未发现此有界 Reader review 中尚未处理的阻断缺陷。测试文件冻结，后续生产接线/完整检查由根线程继续。
