# 五生态 Discoverer 统一 reader 接入

基线 Core main `9b9e397`。本分工修改 Python/JVM/Go/Rust/Dart 五个 discoverer，以及获准使用的 `test/MultiLanguageParsers.test.ts`；未修改 base、Registry、index、Reader/Snapshot 实现、其它 agent 文件或外层仓库。未 build、提交或运行全量 check。

## 实现与逐文件边界

所有项目读取改为继承的 `this.sourceReader`：文本通过 `readSourceText` 解码，目录通过 `readDirectory`，存在性通过 `sourceExists`。原先只需要名称的 readdir 结果仍按原顺序映射 name；没有新增排序或并行读取。调用链、递归和闭包补齐 async/await。五类均显式声明 `supportsSourceReader === true`。

| 文件 | 迁移范围 | 保留的语义 |
| --- | --- | --- |
| `src/core/discovery/PythonDiscoverer.ts` | marker、pyproject、requirements、src/flat 包目录、test 目录、递归文件 | src 布局优先、框架优先顺序、pyproject metadata、依赖顺序、隐藏/缓存过滤 |
| `src/core/discovery/JvmDiscoverer.ts` | Gradle/settings/Maven、模块目录、framework、语言采样、源码目录遍历 | Gradle 优先、OR 短路；源码目录 some 改用顺序 `someSourceExists`；前 20 项采样、所有 metadata/边顺序 |
| `src/core/discovery/GoDiscoverer.ts` | go.mod/work marker、cmd、内部包 DFS、依赖、源码 import、文件内容 | require 原解析规则、内部包前缀匹配/去重、external/indirect 类型、6/15 层限制、testdata/vendor 排除 |
| `src/core/discovery/RustDiscoverer.ts` | Cargo/toolchain、workspace 显式/glob、examples/benches/tests、内部模块与源码 | crate/bin/lib 判定、edition/workspace metadata、依赖分类、原 target 和图次序 |
| `src/core/discovery/DartDiscoverer.ts` | pubspec/Melos、packages/apps、lib/bin/tests/example、内部 import、源码内容 | 简易 YAML 解析器原样、Flutter SDK 依赖排除、framework 优先、内部边去重、平台目录排除 |

共迁移 35 个私有读取方法及 4 个本地异步递归/扫描闭包。没有新增 module 级隐式 reader 或 live fs fallback。普通 I/O 失败的旧降级逻辑保持；新的异步取消 `AbortError` 从原 catch 向上传递。未捕获读取错误仍由完整链出口的 reader `assertComplete` 锁存检查处理。

## RED / GREEN 与实际验证

命令（cwd Core，Node 22.23.2）：

```sh
node node_modules/vitest/vitest.mjs run test/MultiFileAstAndDiscovery.test.ts test/MultiLanguageParsers.test.ts
```

| 阶段 | 结果 | 证据 |
| --- | --- | --- |
| 修改前基线 | 2 套 86 项通过 | `discoverers-baseline.log` |
| reader RED | 新增 7 项全部失败：项目移除后原实现绕过 reader，检测/target/源码/图丢失 | `discoverers-reader-red.log` |
| 初轮 GREEN | 2 套 93 项通过 | `discoverers-reader-green.log` |
| 正式 snapshot GREEN | 2 套 98 项通过；包含其它分工后来加入 MultiFile 的 5 项，我新增仍为 7 项 | `discoverers-snapshot-green.log` |
| 定向类型检查 | 6 个改动文件 no-emit diagnostics 为 0 | `discoverers-scoped-types.log`、`discoverers-snapshot-types.log` |
| 静态语义核查 | 66 个 parser 正则字面量逐项不变；非 I/O 字符串不变；异步方法/闭包调用未发现漏 await | `discoverers-static-review.json` |
| 格式/范围 | Biome check 6 文件、限定 `git diff --check` 通过；无直接 fs 或 `some(async)`/`every(async)` 残留 | 终端记录 |

最初 RED 使用真实 Node reader 成功/失败结果的测试记录器；正式 Snapshot 类落盘后已删除该样板，最终回归直接使用主线程提供的 `RecordingProjectSourceReader` / `ReplayProjectSourceReader`。真实 discoverer 入口和断言没有降低：

1. 写入临时真实 manifest/源码，先读取 live 结果。
2. 注入正式 recording reader，再执行 detect/load/listTargets/getTargetFiles/getDependencyGraph，要求全部输出严格一致。
3. `await snapshot()` 经 JSON 序列化/反序列化，断言没有宿主绝对根。
4. 删除整个真实项目目录，再用正式 Replay reader 执行相同入口；要求 detection、targets/metadata、文件列表/内容及 graph 完全一致，并检查 `assertComplete()`。

场景：Python src 与 flat；JVM Gradle 与 Maven；Go commands/internal imports；Rust workspace/examples/benches；Dart Melos packages/apps 与 SDK 过滤。不是 fake discoverer 或合成摘要测试，也不是全部语言语法准确率验收。

## 两轮自审与集成建议

第一轮对照范围：五个源码文件已全文读取，全部 fs 读取点和传递链已迁移；纯 TOML/XML/YAML/正则解释逻辑不变；没有碰占用中的 MultiFile 测试或主线程 Reader/base/registry。

第二轮检查：递归顺序、OR/AND/some 短路、await 传播、metadata 中不得残留 Promise、catch 取消行为、reader 重放路径与返回字段。正式 JSON 快照回放及原测试均通过，本范围未发现未处理的 P1/P2。

下游由主线程将 reader 传入这些 discoverer 工厂，并在完整收集/捕获出口执行 `assertComplete`。本项证明五个实现的直接读取与重放能力，不替主线程验收完整 Foundation 输入闭包、全量门禁或宿主接线。

无提交理由：分工要求留作主线程独立 review 输入，统一集成后由主线程提交。
