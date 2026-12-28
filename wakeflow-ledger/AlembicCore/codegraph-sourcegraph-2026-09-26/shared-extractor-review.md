# SourceGraph 迁移接缝与共享提取作用域

基线 Core `a0e4660`。先按只读任务追踪 SourceGraph 与 Tencent 实现，随后收到明确授权，仅实施共享 extractor leaf、ProjectContext wrapper 及内部声明证据。未编辑 SourceGraph 产品/测试、Main/Plugin/Agent、SDK node_modules、package/public exports 或 NORMALIZER_VERSION；未构建、未提交。Root 唯一拥有构建与版本决策。

## 可落地接线结论

SourceGraph 保留 inventory、generation、repository、symbol/edge IDs、导入解析及 freshness；CodeGraph 只消费 `parseInventoryFile` 已读出的同一字符串来生产符号。不能让 ProjectContext 公共 envelope 再读文件，不能改成由 SDK graph DB 保存 Alembic generation。

基线真实链：`SourceGraphLifecycleService` → `SourceGraphService.buildFullIndex/buildIncrementalIndex` → `SourceGraphIndexer` → `parseInventoryFile` → `repository.replaceGeneration`。对应基线位置：`SourceGraphLifecycle.ts:33`、`SourceGraphService.ts:44`、`SourceGraphIndexer.ts:148/:163/:268/:552`、`SourceGraphRepository.ts:164`。现有 JS 符号来自 `SourceGraphIndexer.ts:824` 的正则；非 JS 由 `parseAstFile` 走旧 AST。现有 imports 由 `:913` 正则和 `:1034` 的 knownPaths/ImportPathResolver 产生，不来自 SDK。

新的真实共享入口是内部 `src/service/code-analysis/withCodeGraphSymbolExtractor.ts`：

```ts
withCodeGraphSymbolExtractor(
  options: CodeGraphProcessOptions,
  collect: (
    extractor: ProjectContextSymbolExtractor,
    runtime: CodeGraphSymbolRuntime
  ) => Promise<T>
): Promise<T>
```

它拥有旧 SDK 作用域的 acquire/retire、有限重试、取消、身份核对及最终 close。ProjectContext 的 `codeGraphSession.ts` 只将它装配进 `withProjectContextSession`，继续保留原公开 types/getIdentity/API。SourceGraph 可以直接以 `readProjectContextAst` + `extractFileSymbolsFromSource` 取得同文本 legacy，再调用这个真实 extractor，无需构造 SourceSliceFileFacts、公开 refs 或查询 envelope。

选用独立小 leaf 的原因：若导出仍放在带公开 wrapper 的 codeGraphSession，同一 import 会把 ProjectContextService 全部 handler 装配拉入 SourceGraph。新 leaf 只依赖现有解析/归一化叶子与类型，有两个明确消费者，不是空 facade，也不添加 package export。

## SourceGraph 必须保留的语义

- 基线文件 hash 是解码后 UTF-8 text 的完整 64 位 SHA256 裸 hex（Indexer `:558`）；不能改用 ProjectContext 短 hash 或 `sha256:` raw-byte identity。symbols/imports/hash 必须消费同一个 content 字符串。mtime/size 来自 inventory，这本来不是完整冻结文件系统，不应因引入 SDK 而声称 inventory 也被认证冻结。
- 原 module ID 固定 `${path}#module`，是 imports.fromSymbolId。不得让用户声明 `module` 抢占它。无歧义旧声明保留 `${path}#name`；新增成员用 `${path}#qualifiedName`。真正碰撞在写库前按 kind 与实际声明行列区分，不能按 SDK ID 建 Map。仓储 `(generationId,symbolId)` UPSERT 会 last-write（Repository `:653`），不能靠 DB 静默解决。
- 原来发生 collision 的 unsuffixed ID 只指向最后写者，不能同时维持所有候选的身份。应报告旧候选歧义，不能排序挑第一个冒充兼容。新增 getter/setter等成员有真实 UTF-16 columns，可只对冲突组加位置后缀；非冲突基本 ID 保持。
- SourceGraph constructor 用已有 `kind=method`，声明种类可记 constructor；不要直接假定 ProjectContext 的 constructor 是既有 SourceGraph 枚举。`const/let/var` arrow 在 ProjectContext 是 function，在旧 SourceGraph 是 variable；应依声明证据保留 SourceGraph variable 分类，不能将所有 function 降为 variable。
- imports 的 `${sourcePath}:imports:${target}`、fromSymbolId、file endpoints、site、specifier、confidence/provenance 仍由当前确定性来源生成。SDK unresolved refs 不足以恢复 alias/typeOnly/await/argCount/最终解析目标，不增加假 calls/data-flow 边。已有目标内容变化保留未改 importer 入边、删除/新增目标重解析 importer 的规则必须保留。
- 当前 freshness 只看 inventory 差异，不检查 extractorVersion（Indexer `:359`）。Root 选定的 SDK opt-in 必须将实际 engineHash 纳入 extractionVersion，full/incremental/freshness 都拒绝混代；版本切换须全量重建，不能保留另一引擎的“未改文件”。
- 当前 `Promise.all` 会一次提交所有 parse（Indexer `:268`）。单 SDK worker 是串行执行，直接排入所有 RPC 会消耗排队请求的 timeout；SDK 路径应限制在途数量。共享作用域最好仅包解析收集，等待 worker close 后再检查 owner signal 并提交 generation，避免先提交后因 cleanup/取消失败。

Root 已确定 `codeGraph?: { dataRoot, timeoutMs? }` + signal 为显式 opt-in，旧默认入口继续兼容；这不是此切片擅自作出的公开接口选择。SourceGraph 的实际改动由 Root/另一实现者负责。

## 已实施的最小声明证据

`ExtractedFileSymbol` 增加两个内部可选字段：`declarationKind`、`declarationRange`，不进入 SymbolSummary 或 refs。

| 来源 | declarationKind | declarationRange | matchingRange |
| --- | --- | --- | --- |
| TS/JS arrow binding | AST 真实 token const/let/var | variable_declarator：绑定名至 initializer 末尾 | 保持 valueNode，供 SDK 对应 |
| 已有 class/interface/type/enum/function/method/property | 对应声明种类 | 同一次 AST 的真实节点范围 | 保持原有对应字段 |
| method signature / constructor parameter property / JS this assignment | 已有 AST 创建点的 method/property | 真实 signature/parameter/expression 节点 | 不制造 SDK 节点 |
| SDK-only constant / variable | raw `constant` / `variable` | SDK 已提供的真实行列 | 不推断 let 与 var |

SDK-only variable 不足以证明其词法关键字，所以没有填成 let/var；constant 也保留 SDK kind 标签。SourceGraph 可把 const/let/var/constant/variable 都映射到既有 variable 类别。没有扩 worker 协议或新增 SDK 低层字段。

所有范围仍是 1-based 行、0-based UTF-16 列、实际 AST end position；不加伪造0。ProjectContext 原 `range`/refs 不变。真实 declarationRange 与旧显示 range 分离后，SourceGraph 可使用声明位置，而无需破坏 ProjectContext 既有显示与引用。

AST 的 `method_signature` 不含尾部分号：新增测试最初将分号算入，首次 GREEN 7/8 后根据真实 grammar 端点校正测试；产品没有人为 +1。该测试校准在日志保留，不将它描述成第二个产品缺陷。

## Tencent 本地参考的真实边界

Tencent 检出 `5017e2bb927c65bd8302af2d984b04db46303f1b`，本地没有发现 AGENTS.md。读取了 `MemoryKnowledge/src/engines/code/{index,bridge,normalize}.ts` 和真实 `module.ts` 消费者。

- bridge.ts:89 openIndex、:106 indexProject、:139 syncIndex，由 module.ts:101/:138/:158 的实例池与工作流调用；module.ts:229 delete release 关闭池中实例。这证明“业务编排与 engine lifecycle 分开”有真实消费者，可借鉴其显式作用域/资源所有权。
- bridge 的 indexProject 使用 `CodeGraph.init(projectPath,{index:true})` 或 open+indexAll，sync使用 SDK 自有索引；module.ts:134 有远程同步失败后删除受管 clone、重新克隆的路径。它管理的是自身资产副本，不适用于 Alembic 当前未提交工作树，不应照搬到 SourceGraph 本地根。
- bridge.ts:20 deep import 平台包 MCP ToolHandler、executeTool:150 返回文本协议。Core 不应复制这条宿主工具链；本次仍用公开 SDK string extraction。
- normalize.ts 的 sourceKey 是 repo URL + branch，不包含本地 worktree/dirty contents。不能替换 Alembic projectRoot/repoId/generation/contentHash。
- module.ts:171 的 stats fallback `??0` 与 bridge.ts:194 best-effort close 属该项目语义；不能用于证明 Alembic“无符号/无边/已清理”。

## 验证与状态

- 旧 SDK 基线：22 PASS，`shared-extractor-baseline.log`（从上一轮 ledger 的同次运行复制归档）。
- 正式声明证据 RED：8 failed / 22 skipped，`declaration-evidence-red.log`。
- 共享 leaf 真实提取与公开 wrapper：30 PASS，`shared-extractor-green.log`。
- 符号/flow/形态防线/ProjectContext合同/多语言/lifetime：6 suites、98 PASS，`shared-extractor-compatibility.log`。
- 有界真实源码 corpus：1 PASS、9个输入状态核对，`shared-extractor-corpus.log`。四个真实 Core 文件正常；匿名默认声明与 namespace 继续明确 unavailable。
- 8文件 scoped TS diagnostics 0：`shared-extractor-types.log`、`symbols-types.json`；scoped Biome通过：`shared-extractor-lint-final.log`。
- 生命周期搬运自审：acquire/retire/extractor段与cleanup段的 AST 相同，`shared-scope-move-audit.json`。唯一装配改变是 collect 收到 extractor/runtime；public wrapper 仍拥有原 ProjectContext drain/owner行为。首次scanner审计误把新增注释扫成template片段，原结果与修正说明均保留。

此切片8个产品/测试文件冻结，提供给 Root 独立复核。没有运行 build/全量测试或提交，也没有宣称 SourceGraph 迁移整体已完成。
