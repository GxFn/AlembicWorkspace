# SourceGraph SDK 接线独立复核

对象：`a0e4660` 之后尚未提交的 SourceGraph 接线。此阶段仅只读源码/diff/已有日志，没有运行测试或 probe，没有编辑产品或 build/commit。前一阶段创建的内部 identity helper 与五条正式 RED 不在本阶段再改。

## 结论

在指定的身份、异常和发布边界中，**没有发现可确认的新 P1/P2**。未将缺测试直接列为缺陷，也未扩展到 query selector 重构。

## 核对依据

| 边界 | 实际实现与判断 |
| --- | --- |
| 解析作用域和发布顺序 | `SourceGraphIndexer.ts:190` 的 parseFiles 只读取/解析并返回 ParsedFile；`:213` 的 withCodeGraphSymbolExtractor 结束后，`:227` 再检查取消，`:259` 才调用 replaceGeneration。没有在 SDK callback 中写 SQLite。 |
| worker 关闭与异常 | `service/code-analysis/withCodeGraphSymbolExtractor.ts:131` 接住 callback 的同步/异步错误；等待 retiring/opening/worker.close 后，callback 原错误继续抛出；成功路径若 close 失败则抛错；末尾再次检查 owner 取消。此共享 leaf 基于既有 session 资源逻辑抽取，ProjectContext 包装仍使用原生 withProjectContextSession。 |
| 取消 | 新 options.signal 在 normalize 入口/尾部、inventory 循环、文件读取、extract await 后和提交前检查。文件 readFile 接受同一 signal；extract AbortError 沿共享 leaf 穿透，不作为普通 unavailable 发布。取消到达 final worker close 阶段也会在 DB 提交前拒绝。 |
| identity/full | `SourceGraphIndexer.ts:81` 的 direct incremental 和 `:348` 的 inspect 使用同一个比较函数。版本、有效 scope/roots、解析策略、timeout/privateRoot 不同，以及旧快照缺 identity，均走必须重建。buildFull 重新产生所有 file/symbol/edge，没有把保留行简单改标新版本。 |
| lifecycle action | `SourceGraphLifecycle.ts:80` 从实际 snapshot.metadata.mode 选 built-full/built-incremental，因此启动触发的身份重建不会仍报增量。相同配置保留原 noop；普通文件变化保留原增量。 |
| backend 身份 | `SourceGraphIndexOptions.ts:127` 只读已安装 SDK/worker engineHash，组合 SourceGraph 自己的 projection version。真正打开 SDK 后再次核对 engineHash，身份变化直接失败。没有把 SDK 节点 ID 引入公开持久 ref。 |
| 私有目录 | `SourceGraphIndexOptions.ts:128` 使用固定 `.asd/codegraph-sessions` 父目录的 canonical future path，而非随机 session 目录；不存在时仅向上读取 realpath，不创建输入根。该路径进入 identity，Indexer `:462` 遍历到该目录时排除它。默认 ignore 表仍包含 .asd。 |
| 旧默认 | codeGraph 缺省时不获取 SDK identity、不启动 worker；原 includeExtensions 默认集保留，.mts/.cts 仅在 opt-in 默认集增加。旧 regex/非 JS AST 路径及大小/parse budget 行为保留。显式列入 .mts/.cts 的 legacy 自定义配置现在可解析，属于这次共享 parsable 集扩充，不等于默认扫描范围扩大。 |
| 单次源码证据 | `SourceGraphFileAnalyzer.ts:55` 读取一次 text，以同一 text 计算 hash、旧 AST 补充、SDK 符号和 flow import；没有通过 ProjectContext envelope 重读 live file。 |
| 正常失败覆盖 | extract.unavailableReason 转 file failed + catch-up-failed 诊断（`:155`），flow unavailable 转 partial，不能产生 fresh 的伪成功。SDK 启动/整作用域异常仍抛出，使 build 未到达 DB。 |
| 符号 ID | `SourceGraphCodeGraphSymbols.ts:25` 普通声明保留 path#qualifiedName；module anchor 保留给库存。重复/保留名按 kind/range 消歧，仍无法区分的冲突转 failed-file，避免 SQLite UPSERT 静默覆盖。const/let/var 的真实 declarationKind 回到原 variable 分类；兼容补充有明确 provenance。 |
| 持久化与公开入口 | 原 Repository 同步完整事务不变；旧 Indexer 路径仍显式 re-export SourceGraphIndexOptions/FreshnessOptions/版本常量，构造方式未变，没有新增 public barrel。内部完整 edges 与目标查询预算分离保留。 |

## 已核对的验证证据

这些是主代理运行、本复核仅阅读原始日志的结果，不冒称本次亲自重跑：

- `sourcegraph-targeted-green.log`：六个文件 **64 PASS**，包含 Indexer、LifecycleCatchUp、Repository、QueryService、PublicEntrypoints、EvidenceStarterBuilder。
- `checks.jsonl` 中该运行 exitCode=0；`core-sourcegraph-types.log` 对应 noEmit，记录 exitCode=0。
- 前一阶段五条正式 identity RED 现处于上述 LifecycleCatchUp 套件；完整旧 RED 保留在 `identity-red.log`，没有改写失败记录。
- `test/SourceGraphIndexer.test.ts:44` 用真实 SDK/SQLite，在 replaceGeneration seam 先断言 scratch 已空，再调用真实仓储保存；`:177` 在实际 close 完成时触发 owner abort，断言新 generation 不存在、旧 generation 存在且 scratch 清空。

## 可确认的覆盖空缺（不是已发现的 bug）

1. 当前新 SDK 索引用例固定 projectScope='src'，私有 dataRoot 位于 scope 外，尚未直接证明 `ignoreDirectories=[]`、runtimeRoot 位于扫描树内时仍排除；可用已有私有目录放一个 .ts 后 full→noop 的单一窄 probe 补充。
2. 真实 close 阶段取消已有回归，close 自身抛错后的零新 generation 暂无 SourceGraph 专属组合断言。静态顺序正确；若补 probe 应保留真实旧 SQLite generation、在真实 close 完成后故障注入，验证 callback/DB 边界而非仅断言 mock 被调用。

没有建议复制 Repository 两个真实触发器回滚用例到 SDK tests；它们保护的事务边界已经由既有套件覆盖。没有建议扩展无生产调用的 query API 语义。
