# CodeGraph 1.6.0 string extraction 接入复核

范围：官方发布包与源码只读研究、隔离 source-text probes。Core 起始基线 `f27749a`。没有修改产品、安装到 Core、构建或提交；正式依赖与 adapter 由根线程负责。

## 版本、安装与可复跑证据

2026-09-26 实时核对：官方 latest release 是 [v1.6.0](https://github.com/colbymchenry/codegraph/releases/tag/v1.6.0)，发布于 2026-08-26；main 的 package.json 也是 1.6.0，但 main HEAD 为 `ba3c21e50d9129d2f5f3843ec3728868ae6d47a1`，不能将该分支等同发布产物。原 9/21 临时安装已不存在，重新隔离安装精确 1.6.0，未改 Core package/lock。时间与 URL 见 `official-version.json`；安装命令、npm integrity 见 `sdk-install.json`；临时目录见 `sdk-location.json`。

- 主包 integrity：`sha512-nCN40MqmYxF7gH1QTKqlxJ1d2mzwhw3fzSdGV2wjnQKsymjM3JZnH/5rpGqhBkcUEom0qWq0WjDRvOZh2t8mFA==`。
- 实际 darwin-arm64 平台包 integrity：`sha512-usYVM30d7kH2Fm3ZPkiE84J8bWAicPsw/3Kh8LjbwvHkBkU3IlEYRQFkTDAf+HSRLLs8h5w/5WHkx/FvNKRZ/g==`。
- Probe 运行 Node 22.23.2，`--liftoff-only`；进程环境 `CODEGRAPH_TELEMETRY=0 DO_NOT_TRACK=1`。SDK 自带 Node 24.16.0 没有作为本次 probe runtime。

`extraction-probe.mjs` 通过公开根入口取得 SDK，创建临时 scratch `CodeGraph.init(root,{index:false})`，只调用实例 `extractFromSource(filePath,text)`。15 组输入分别跑默认 route 与 `CODEGRAPH_KERNEL=0`：移除 `updatedAt`/`durationMs` 后全部逐字段相同。每组磁盘 A 均为 `DiskOnly`，传入 B 均用于提取，磁盘 A 未改；图 stats 的 nodes/edges/files 未变。scratch init 本身仍有数据库初始化写入，不能说 SDK 完全无 IO。

证据：`extraction-probe-result.json`、`extraction-probe.log`。`legacy-probe.test.ts` 用同一组 B 调用当前 Core 源码的 `readProjectContextAst`、fileSymbols、fileFlow 和 `parseToTree`，1 个有界 probe PASS；具体输出见 `legacy-probe-result.json`。所有临时图均 close 并删除，不是全索引/压测/取消测试。

## 真实入口与 parser route

公开根是 CommonJS shim。消费方可在唯一模块加载处使用 `createRequire(...).require('@colbymchenry/codegraph')`。不要从 TS declarations 推断可用 ESM named export，也不要把平台包内部路径变成产品接入契约。[官方 SDK shim](https://github.com/colbymchenry/codegraph/blob/v1.6.0/scripts/npm-sdk.js#L34)

实际入口：`CodeGraph.extractFromSource` → extraction 的 `extractFromSource` → `tryKernelExtract` → 未路由/不可用/错误时 `TreeSitterExtractor.extract`。TS/TSX/JS/JSX 默认在 native 路由集合中。Native kernel 错误可能触发 WASM fallback；`defer:` 是静默 fallback，非 defer 的 native 错误按语言首次写 stderr。[实例方法](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/index.ts#L1201)、[分派](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/tree-sitter.ts#L6768)、[kernel route](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/kernel/index.ts#L278)

**可用于生产 worker 的固定 route：`CODEGRAPH_KERNEL=0`。** 这是官方现有环境开关，每次 `kernelSupports` 检查；无需 patch 或 deep import。worker 应在加载 SDK 前设置自己的 env，并显式 `await initGrammars(); await loadGrammarsForLanguages(['typescript','tsx','javascript','jsx']);`。加载函数会记录警告并吞单 grammar 加载失败，因此还应检查实际 `isGrammarLoaded(language)`，不能把 await 完成等同全部 grammar 可用。[kill switch](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/kernel/loader.ts#L165)、[grammar 加载](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/grammars.ts#L404)

探针仅为观测路线，在内存包装真实 `kernel.extractFile` 与 `TreeSitterExtractor.extract`，逐原参数转发且不改结果/安装文件。这些诊断 deep imports 不应复制到生产；生产固定 env 足以避免 route 根据平台改变。冷启动 probe 在 TS WASM 未加载时仍由 native 成功，说明 `isGrammarLoaded=false` 不代表 native 不可用，也说明不能依赖偶然 native 成功而省掉 fallback 准备。

实际 runtime 根导出中 `getParser`、`TreeSitterExtractor`、顶层 `extractFromSource` 都是 `undefined`；只有实例 extraction，未公开 parser/tree。`moduleSurface` 已写入结果 JSON。

## 已复现的兼容事实

| 边界 | 发布包真实输出 | 对首片的要求 |
| --- | --- | --- |
| 同行同名方法 | `class A { run(){alpha()} } class B { run(){beta()} }` 的两个 run 使用相同 ID，但 qualifiedName 分别是 `A::run`、`B::run`，列区间不同；两个 contains target 与两个 call fromNodeId 共用该 ID | 处理 nodes 数组，不能先 `Map(id,node)`。公开 Alembic refs 继续由现有 hash/repo/range/qualifiedName 生成。未来边映射遇到 ID 多候选必须依位置与容器证明归属，无法证明就保留 unresolved |
| getter/setter 与嵌套 | 同行 getter/setter ID 重复；两个类的同行 run 内同名 inner 也 ID 重复。嵌套 qualifiedName 本探针仍正确 | 唯一性不是 hash 位数问题。底层 ID 输入只含 file/kind/name/line，缺容器与 column，不可照搬为 Alembic 唯一标识 |
| Unicode/CRLF | `/* 汉😀é */ export function marked...`：node startColumn=18（UTF-16），UTF-8 对应23；call column=38（UTF-16），UTF-8 对应43。native/WASM 相同 | 对传入 JS string 按 UTF-16 使用列，不二次转换。不能按原始 UTF-8 bytes slice。line 从1开始，column从0开始；file node 的 endColumn=0 不代表真实源码尾 |
| overload/声明 | 两个顶层 overload signatures、接口 method signatures、abstract method 均未成为独立 SDK nodes；只见 implementation/interface/class | 不能称 overload 完整。旧 Core 也不覆盖这些全部形态；但 `declare class Ambient { run(...):void }` 的 method_signature 是旧 Core 有、SDK 缺，须保留 |
| constructor parameter property | `constructor(public name:string)` SDK 只有 constructor method；旧 Core 另有 Service.name property | 保留 legacy 补充 property，不能因 SDK 未产出而删除 |
| class arrow field | `field = () => sink(1)` SDK kind=method，旧 Core fileSymbols kind=property | 这是兼容分类差异，按有证据的 legacy 对应符号保留既有 kind；不是重复生成两个同名符号 |
| exports | `function internal(){}; export {internal as published}` SDK isExported=false，无 export relation；旧 Core exported=true | SDK false 是声明祖先局部判定，不是最终模块导出裁决。保留 legacy export 补充，不能只在 undefined 时 fallback |
| 双方边界 | `export default Local` 两者都未把前面的 class Local 判为 exported；匿名 default function 在该样本未形成符号 | 不把这些说成旧 AST 已补全。本轮不是扩大新语法支持的证据 |
| imports | 有 module import node、statement signature、局部名 imports refs，但没有结构化 alias/typeOnly/binding→module 记录；动态 import/require 主要作为 calls refs | 保留当前 fileFlow 的 imports/exports 投影，尤其 typeOnly、dynamic、require 与 re-export。不要从 SDK 空字段补 false |
| calls | 同文件 helper 的调用也在 unresolvedReferences；edges 主要只有 contains。refs 有 name/kind/location/candidates?，无 argCount、isAwait、callType、receiverType。factory().send 的外层 send 与内层 factory 共用起始坐标 | 不把缺 call edges 判成无调用，不把多个同坐标 refs 合并，不把未解析关系直接变成确定目标边。flow 继续用旧 AST 数据 |
| 语法失败 | 畸形 TS 的 native throw `defer:` 后走 WASM，最终只有 file node，errors=[]；旧 Core summary 也标ready，但真实 Core tree.hasError=true | `errors=[]`、summary非null、file node存在均不能认证语法完整。必须保留同一文本的 Core 语法检查；检查不可用应显式 unavailable/partial |
| 真空与 unsupported | 注释空 TS：file node、无 errors、Core tree.hasError=false；未知扩展：nodes空且 `unsupported_language` error | 空结果、unsupported、parser runtime unavailable 必须区分 |

ID 根因：[TS helper](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/tree-sitter-helpers.ts#L18)、[Rust 等价实现](https://github.com/colbymchenry/codegraph/blob/v1.6.0/codegraph-kernel/src/ids.rs#L16)。UTF-16 不只是样本偶然结果：native 明确通过 `col16` 转换为 JS code units。[官方转换](https://github.com/colbymchenry/codegraph/blob/v1.6.0/codegraph-kernel/src/textutil.rs#L92)

## RAW DTO 与最小映射

官方 DTO：`src/types.ts:132 Node`、`:206 Edge`、`:274 ExtractionResult`、`:311 ExtractionError`、`:342 UnresolvedReference`；本地精确源码与 SHA 在 `upstream-v1.6.0/`、`upstream-source-files.json`。[官方类型](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/types.ts#L132)

`ExtractionResult` 是 `{ nodes, edges, unresolvedReferences, errors, durationMs }`，bulk indexing 可另带 kernelBuffers/kernelCounts，当前公开实例 string extraction 样本均已物化。不要误用 bulk transport 中的空 arrays。Node 的 `visibility/isExported/isAsync/isStatic/isAbstract/signature/returnType` 都是可选字段；native decoder 保留缺席态，而非默认 false。`returnType` 注释主要服务 C/C++，TS signature 有返回类型文本不意味着 returnType 字段一定存在。

建议落实在根线程选定的 `extractSymbols(input,legacySymbols,{signal}) → FileSymbolsExtractionResult`，不另造图查询接口：

1. 由现有分析会话传入 frozen `text/filePath/language/lineCount`；worker 仅使用公开根 SDK 和独立 scratch。捕获 identity 包含精确 SDK/platform integrity、forced-WASM route、runtime/grammar hashes、normalizer revision。实际安装的 web-tree-sitter 是0.25.10，文件 hash 已记 `installed-runtime-hashes.json`。
2. `nodes` 是主事实数组，排除 `file/import` 等非符号条目。明确 kind 映射：`type_alias→type`、`constant/variable→variable`、`method+name=constructor→constructor`；`class/interface/enum/function/property` 对应现有类型。其它 kind 不应静默改成 class。新增 enum_member、type-literal property、nested function 是 SDK 的额外事实，是否进入当前 public symbol 集合需由首片范围确定。
3. 不用 SDK ID 去重。内部匹配至少用 kind-compatible、name、归一化 qualifiedName、源区间；多个候选不得取第一个。TS/JS qualifiedName 实测为 `A::run`，映射到现有 `A.run`；容器有含糊或同 ID 多父时使用完整行列区间与已经确认的 legacy 容器补充，不能凭 contains-ID 选父。Alembic 的 public ref identity 继续由现有 normalize/ref helper 生成。
4. 输出范围、signature 是两种模型的兼容接缝。SDK signature 常是 `(x:number)`，旧显示 signature 是包含函数名/修饰符的声明前缀；不要盲目当成同一字符串契约。可保留匹配到的 legacy 展示语义，或按传入 frozen text 与已验证的 SDK 范围作旧格式投影。行列必须校验落在该 text 内；无合法范围不能用0补齐。
5. Legacy 只补实证缺口：Ambient.run、constructor parameter properties、class field 分类、声明后命名导出，以及当前契约需要而 SDK 无法提供的显示字段。正常 SDK 新符号必须真实进入结果，不能因为做兼容就让 SDK 变成未消费旁路。对 `exported` 要考虑 SDK false 与 legacy true 的上述实际案例。
6. Flow 暂留已有 `readProjectContextAst(input,true)` 与投影。AST Guard、chunker、StrictFactExecution 的语法/模式需求不在此 first slice 中换成 SDK nodes。读取错误、取消、SDK errors、语法检查不可用，仍沿现有 unavailable/failed 语义返回，不能降级成认证通过的空集合。

现有 Core 缝隙与保留点：

- `src/service/project-context/analysis/astFacts.ts:33` 统一旧 AST producer；`ready` 当前不包含 syntax completeness，需额外真实检查。
- `src/service/project-context/fileSymbols/extract.ts:26` 现有 leaf 及 `contracts.ts:25` 原始符号契约。
- `src/service/project-context/fileSymbols/normalize.ts:19` 与 `shared/fileSymbols-fileFlow/contracts.ts:23` 继续承担排序/ref；现有 dedupe 使用 kind/qualifiedName/startLine/endLine，第一片不要借 SDK ID 改掉这层身份协议。
- `src/core/ast/lang-typescript.ts:126` class body walker，`:152` 声明方法补充，constructor parameter property 在同一 walker 提取。
- `src/service/project-context/fileFlow/extract.ts:134` JS imports/exports + AST supplement，`:388` callsite 投影；保留现有真实消费者能力。
- `src/core/AstAnalyzer.ts:603` 已有 `parseToTree` 返回 rootNode/tree ownership；调用者必须 finally `tree.delete()`。同输入真实 hasError probe 通过。若复用已有 Core parse，可在其 tree 生存期采集语法状态，避免从 legacySymbols 猜测或无谓重复解析。

## 首片验收矩阵

已有脚本提供实际 fixture 文本，产品回归可直接选最小集合：磁盘 A / 输入 B；同行 A.run/B.run（都保留且容器正确）；Unicode/CRLF；Ambient 声明 + constructor parameter property + arrow field kind；声明后 export alias；comment-only 真空 vs malformed vs unsupported；SDK runtime失败/取消；同一 frozen text 的 live与离线 replay identity一致。Flow 保留套件应继续验证 type-only/dynamic/require/re-export 和调用参数/await 信息。

15 个小样例双 route 一致不等于全语法或平台 parity，没有宣称 ANN/性能/资源压力或整个 CodeGraph 集成已完成。所有建议为根线程的实现/review输入。
