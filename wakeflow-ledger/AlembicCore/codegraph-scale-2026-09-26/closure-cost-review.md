# CodeGraph 闭包轮次与重复建图成本

范围为 `resources/codegraph/project-analysis.mjs`、`frozen-io.mjs`、`CodeGraphProcess`、`CapturedCodeGraphCalls` 的当前实际链。入口时 main 为 `a83c2698e76f4a157d6f004a3da9c7eac5168ae5` 且工作树干净。本调查只读产品，探针只写本 ledger 和自建临时项目；没有修改产品/正式测试/SDK，没有 build/commit，也没有在真实项目建立索引。

**结论：重复 SDK index 仍是本轮明确保留的成本，尚未解决。** 需要输入时坚持新图可避免未知配置结果及失败引用缓存进入下一轮，不能为性能直接跨轮复用图。独立探针证实：100 个极简 TS 文件、tsconfig extends + alias 的闭包需 8 轮，至少完成 600 次文件索引访问，5 个完整图的结果随后因缺输入被丢弃。单纯在 indexFiles 前调用公开 reinitializeResolver 并提前检查缺口，没有减少这 600 次完整索引访问。

**实际流程与成本来源。**

1. `CapturedCodeGraphCalls.prepare` 先加载整个声明 source catalog，再最多 64 轮获得完整 snapshot；每轮把全部 files/observations/blobs/Git 结果送入 worker。`CodeGraphProcess.analyzeProject` 对整个 JSON 字符串做 hash；worker 对整个 input 再 JSON.stringify/hash。
2. `analyzeFrozenProject` 每轮建立新私有目录和 SQLite 图，调用 `indexFiles(input.files)`。如果没有更早的异常，接着枚举每文件节点、reinitializeResolver、resolveReferences、投影 bindings，然后 close/remove。
3. 到最后 `io.finish()` 才确认请求是否缺输入。SDK catch 了缺口时，已完成的解析/入库也只能丢弃；早期抛出的轮次则没有完成全量 index，不能把每一轮都记为完整 N 文件处理。
4. 这一隔离使最终读集已完整的 Replay 只需一轮重新计算；同 reader/repo 的已准备图缓存也避免重复图请求。二者不能推导出首次 capture 已经没有多轮成本。

源码位置：`project-analysis.mjs:24` 新图、`:35` 全量 index、`:37` 节点投影、`:51` final resolver、`:84` 最终 audit；`CapturedCodeGraphCalls.ts` 的 prepare/fulfill；`CodeGraphProcess.ts:274` 排队和整个 input hash；`ProjectInputSnapshot.snapshot()` 排序、Base64 与 hash；`frozen-io.mjs` 的 begin 每轮重建 records/blobs 映射。

**独立有限规模观察。** 同一程序依次生成 10/100/300 文件的小项目，全部是短命名函数，仅 entry→alias→barrel→一个目标具有调用关系，另有两级配置读取。使用 Node 22.23.2、CodeGraph 1.6.0、固定 WASM child；对当前 Core public session/capture 做只读计时，源码只经已有 Vite 内存转译。每个规模只有一次样本，数据形态和函数密度都很简单，不能外推为大仓吞吐、p95 或容量承诺。

最初结果保存在 [public-scale.baseline.json](public-scale.baseline.json)：

| 文件数 | 源码 bytes | 首次 capture 轮次 | 完整 Replay 轮次 | 首次 query ms | 其中 project requests 累计 ms | graph cache 命中 ms | 重复送入 input JSON bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 473 | 8 | 1 | 284.9 | 222.5 | 2.4 | 126,473 |
| 100 | 4,431 | 8 | 1 | 1,036.2 | 914.9 | 9.5 | 661,292 |
| 300 | 13,429 | 8 | 1 | 2,606.3 | 2,306.5 | 20.1 | 1,849,692 |

每个 graph-cache 命中都没有新的 analyzeProject 请求。输入 JSON 不只有源码，因此最后一列不能称为源码复制量；它包含 catalog、stat/realpath、negative 结果、配置、Base64、roots 等。不过整个输入每轮重复序列化/传递的事实明确。

根线程的另一种生成形态 32/256/768 files 均为 3 轮，见 [baseline-scale.json](baseline-scale.json)。本调查的 8 轮说明“3 轮”不是固定上限；它取决于 SDK 分阶段访问哪些支持输入。重跑 host 时根线程已有并行 WIP，所以后续 `public-scale.json` 只作当前观察，不把两次 host 时间差当作任何优化收益。下述 worker 阶段实验使用本调查未修改、与 a83c269 相同的 resource leaf；不依赖后续 host 优化解释。

**100 文件 worker 阶段测量。** 将实际 capture 的 8 份输入原样在独立进程交给生产 project-analysis/frozen-io，只对公开 SDK facade 方法计时；每份输入仍创建新图，无 SDK 内部修改。结果见 [phase-scale.json](phase-scale.json)。

| baseline round | 返回 | 完成的 indexFiles 数量 | 阶段总耗时 ms |
| ---: | --- | ---: | ---: |
| 0 | needs-input | 未完成，发生早期异常 | 22.2 |
| 1 | needs-input | 100 | 92.2 |
| 2 | needs-input | 100 | 94.0 |
| 3 | needs-input | 未完成，发生早期异常 | 12.8 |
| 4 | needs-input | 100 | 79.8 |
| 5 | needs-input | 100 | 82.5 |
| 6 | needs-input | 100 | 140.4 |
| 7 | ready | 100 | 86.3 |

总计 610.3 ms；indexFiles 454.1 ms，约占 74.4%；init 36.4 ms；节点查询 getFiles/getNodesInFile 合计 9.5 ms；reinitializeResolver/resolveReferences 合计 34.2 ms；close 15.0 ms；其余为目录、读集适配、DTO 与清理等开销。阶段计时含观察包装开销、一次性 OS/JIT 波动，不能作为微基准稳定差值。初版统计脚本误将早期异常轮也视为有 IndexResult，汇总时抛错；已保留 `phase-scale.initial.json`，修正为明确区分完整和未完成 index，没有把 harness 异常报为产品失败。

**为什么前置 reinitializeResolver 没解决第二轮。** 使用相同 8 份 baseline 输入，临时 facade 在 indexFiles 之前调用真正的公开 reinitializeResolver，并且仅在已经观察到 missing 时截断。没有改 SDK、没有复用跨轮图、保留最终 resolver。对照见 [preflight-scale.json](preflight-scale.json)：

- 完整索引访问仍为 600；只有第 0 轮提前结束，当时看到 31 个已知缺口。
- 第 1 轮 preflight 缺口为 0，随后仍 index100 并返回 needs-input；其余昂贵缺口轮也没有消失。
- 两种总耗时为 610.3/602.6 ms，单次 7.7 ms 差异不能解释为可靠收益。
- 这是**同输入阶段对照**，不是修改策略后的自适应闭包 loop；前置截断可能减少本轮发现的缺口，从而在真正自适应 loop 中增加轮次，未作相反宣称。

安装的 SDK 源码能解释结果：`CodeGraph.init → wireLayers → createResolver` 已调用 resolver initialize（平台包 `lib/dist/index.js:145/198`、`resolution/index.js` 的 createResolver）。而第二轮目录和 realpath 缺口来自另一条 `indexFileWithContent → orchestrator.ensureDetectedFrameworks → scanDirectory/buildDetectionContext`（`extraction/index.js:1460/2191`），后者包含路径验证。tsconfig alias 和 re-export 又在 resolve 时延迟读取。单纯多调用一次 resolver 初始化没有执行这条独立扫描链。

本 fixture 的实际缺口依次包括：常见清单及 Git/ignore；根目录与框架路径 realpath；config 目录及 tsconfig 原文；config/.gitignore；extends 目标 stat；extends 原文；alias 扩展候选 stat；最后 ready。所有请求都来自真实 SDK，不是由 probe 预设“已存在/不存在”。

**本轮选择与后续边界。**

- 按根任务决定，本轮不前移 resolver，不缓存跨轮图，不修改 SDK 内部，也不在 missing 出现后随意跳过 resolve。跳过虽然能少做当前节点投影，却可能推迟下一批 alias/config 缺口、增加完整 index 次数，收益未获证明。
- 当前优先项应是已量化的 host AST 重复、全 snapshot 生成/序列化、候选扫描与投影成本。它们可以在明确的 reader revision/source identity 内整理职责，保持最终输出和缺口语义；根线程负责同 fixture 前后比较，本调查不重复 host benchmark 或代替验收。
- 节点/DTO 投影在本 100 文件阶段中仅约 1.6%，所以把整个问题归因于 getNodesInFile 并不符合此证据。延期投影可作为局部清理候选，但不是已证明解决 index 放大的架构方案。
- 更后续的架构问题是“先形成可同步读取的完整支持输入闭包，再做一次有效图”。它仍需要真实发现/录入配置、目录、realpath、negative 与 Git 输入；不能由猜测规则补假 ENOENT，也不能保留包含未知配置缓存的部分图。该方向尚未实现、未验收，本报告不赋予新产品 scope。

因此，当前 3/8 轮及 2000 文件、32 MiB、64 轮等已有预算仍是实际边界；未声称已消除多轮重建，也未证明这些预算覆盖所有大仓。有限探针只揭示成本位置，不把“本 fixture 返回 ready”提升为大仓能力完成。

复现脚本为 [scale-probe.mjs](scale-probe.mjs)、[phase-probe.mjs](phase-probe.mjs)。主入口依次运行生成项目的 public capture/replay、baseline 阶段与 preflight 同输入对照，临时输入由 finally 清理，见 [cleanup.json](cleanup.json)。报告产物只含相对路径/脱敏临时路径。最终没有产品编辑、构建或提交；根线程正在进行的 host WIP 不由本调查改动。
