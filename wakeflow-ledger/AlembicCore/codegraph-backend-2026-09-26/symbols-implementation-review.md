# CodeGraph 符号兼容切片实现与复核

本切片拥有并修改：

- `src/service/project-context/analysis/codeGraphSymbols.ts`
- `src/service/project-context/fileSymbols/normalize.ts`
- `test/CodeGraphProjectContext.test.ts`

Root 独立提供并拥有：真实 SDK process/worker/session、依赖、语法完整性与 syntaxFeatures、旧 AST 的内部 matchingRange/nameIsPlaceholder/compatibilitySource 生产点。本切片没有编辑这些文件，没有构建或提交；提交与全量验证由 Root 统一执行。

## 实际 RED → GREEN

| 阶段 | 结果 | 证据 |
| --- | --- | --- |
| 接管基线 | 原 5 项真实 worker PASS | `symbols-baseline.log` |
| 首批回归 | 4 RED / 9 PASS：get/set 合并、TS/JS multiline arrow 各重复、SDK 主声明丢失被 legacy 全量补回 | `symbols-regressions-red.log` |
| 首批修复 | 13 PASS | `symbols-regressions-green.log` |
| JS 补充与 owner 取消 | 15 PASS | `symbols-added-lifecycle-green.log` |
| 真实 corpus 发现的新回归 | 2 RED：复杂泛型声明头、私有方法占位与真实 unknown 同行 | `symbols-corpus-regressions-red.log` |
| 改用 AST 真实匹配位置 | 17 PASS | `symbols-corpus-regressions-green.log` |
| 加入明确不支持形态 | 20 PASS | `symbols-production-final.log` |
| 最终真实源码 corpus | 1 probe PASS，9 个样本逐一验证生产入口状态 | `symbols-corpus-final.log` / `symbols-corpus-result.json` |

NodeNext `.mts/.cts/.mjs/.cjs` 用真实 SDK 能产出、旧 leaf 不产出的普通 constant 检查生产消费；Unicode/CRLF、重复查询稳定 refs、owner/query 取消、真实初始化 `timeoutMs:1`、callback 抛错均在同一个测试文件。生命周期用例观察真实进程退出与 scratch 清理；初始化超时入口拿不到进程对象，断言实际 timeout rejection 和 scratch 清空，不夸称该用例直接读到了 PID。

主声明丢失用例是明确的故障注入：先等待真实 SDK 成功返回 `MustComeFromSdk`，再将该响应限制为 file node，确认 normalizer 不会用全量 legacy 抹掉失败。不是 mock-only SDK happy path。

## 最终行为

1. SDK node ID 不作为去重键。仍处理原始数组，以受支持 kind、qualifiedName 和实际源位置对应 legacy。
2. 非碰撞符号保留原 range/ref。只有同 kind、qualifiedName、行范围发生碰撞的多个 SDK 节点才携带 SDK 实际 UTF-16 start/end columns；既有 ref helper 已支持列，无需另加公开 ID 格式。公开 normalize 的去重与最终 tie-break 纳入这些列，使同类同行 getter/setter保留两个稳定 refs，source-slice parent refs 也不同。
3. 跨行 arrow 使用旧 AST 记录的 initializer matchingRange，与 SDK 行列范围直接对应。复杂泛型无需文本正则；临时 `isMultilineArrow` 正则已删除。
4. 只有旧 AST 真实标记 `nameIsPlaceholder`、且位置和容器对应的符号才使用 SDK 的真实名字修正。真实名称 `unknown` 不会被占位逻辑消耗。内部标记不进入 SymbolSummary/ref。
5. 未匹配 legacy 的补充严格限于三种实际来源：method-declaration、constructor-parameter-property、constructor-this-assignment；还需对应 SDK class/interface 容器，属性需对应 SDK constructor 范围。普通 class/function 等丢失返回明确 coverage unavailable，并记录缺口名称/计数，不全量回填。
6. 成功诊断记录 SDK 符号数、具体 supplement 来源、重复 SDK ID 数、列消歧数及占位修正数。SDK errors、非法范围、碰撞缺列均保留 unavailable，不能补0或伪造定位。

JS constructor this-assignment 的补充是先实证再加入：`class Example { constructor(){ this.state=1; } }` 的真实 SDK 仅给 file/class/constructor，未给 state；原 Core AST 已给 state。原始节点见 `js-constructor-property.json`。Root 随后仅在已有 AST 创建点加 provenance，本 normalizer 不用 regex 猜来源。

## 有界真实源码 corpus

为避免只在小 fixture 中成立，读取实际 Core 文件文本，记录 source hash，复制到临时只读分析场景，再分别运行 raw SDK、旧 AST、normalizer 与真实生产 session。没有改这些真实文件。`symbols-corpus-initial.json` 保留初次缺口，最终结果不覆盖原始失败证据。

| 真实文件 | legacy 符号 | SDK raw nodes（含 file/import 等） | 最终生产符号 | 状态 |
| --- | ---: | ---: | ---: | --- |
| FileAnalysisSession.ts | 14 | 29 | 18 | 无 query error |
| ProjectInputSnapshot.ts（含 #private 字段） | 63 | 73 | 71 | 无 query error |
| DiscovererRegistry.ts（含 #private 方法） | 12 | 25 | 17 | 无 query error |
| foundation/nodePorts.ts | 69 | 97 | 77 | 无 query error |

复杂泛型 arrow 1 个符号，private-method fixture 4 个符号；均成功。匿名 default class/function、namespace 三种形态在 raw SDK 中分别存在错误扁平化/缺失容器或无声明符号，最终由 Root 的真实 AST syntaxFeatures gate 明确返回 query-unavailable。它们不是本片已支持语法，也不是成功空集。

Corpus 中 `normalized` 字段保留对 leaf helper 的直接观察，`production` 才是经过 session 语法覆盖 gate 的实际结果；不能用绕过该 gate 的直接 helper 输出来宣称匿名/namespace 可用。

## 验证与自审边界

限定三个文件的 Biome 通过（`symbols-final-format.log`）；限定文件 TypeScript syntactic/semantic diagnostics 为 0（`symbols-final-types.log` / `symbols-types.json`）。`git diff --check` 通过。三文件最终 SHA 见 `symbols-final-files.json`。

```sh
node node_modules/vitest/vitest.mjs run test/CodeGraphProjectContext.test.ts
node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26/symbols-corpus.config.mts
node ../wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26/symbols-scope-types.mjs
```

没有运行 Core build 或全量 suite。这里证明已列出的真实 SDK 首片与兼容边界，不宣称完整 JS/TS 语法、全语言、跨文件 graph、性能或资源压力覆盖。Flow 仍使用旧 AST，公开 refs/排序的非碰撞行为由真实对照检查保留。

三个产品文件现已冻结，作为 Root 独立 review 输入；本报告不作 accepted 声明。
