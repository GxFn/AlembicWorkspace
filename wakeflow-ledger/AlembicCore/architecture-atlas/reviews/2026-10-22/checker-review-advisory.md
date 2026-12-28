# 过程中的只读审查建议（最终处置见交付记录）

# Core Atlas 检查器有界只读复核

范围：`scripts/contracts.mjs`、`analysis.mjs`、`atlas.mjs`、`projections.mjs`，并读取阅读器实际 JSON 入口及现有负例。未修改产品、Atlas、ledger 或控制状态；fixture 只在临时目录，结束后删除。没有运行产品测试，也没有把以下静态结果视为产品执行通过。

结论：当前全量库存包括新未跟踪产品文件，各专题 sourcePaths 已涵盖其主归属文件；没有在这两处发现漏文件。下面 5 项是证据与隔离门的实际缺口，建议先修，再给最终检查结果。

## 1. [P2] 阅读器派生数据没有正典一致性门，也未纳入阅读回执身份

定位：`scripts/atlas.mjs:208–219`、`:140–153`；`src/main.ts:3–9`。

`inventory:check` 只重新生成比较 import-graph/public-api；`structure()` 比较 Markdown 生成区、文件索引与图登记，不比较 `data/documents.json`、`topic-index.json`、`review-summary.json`、`validation-summary.json`。但 main.ts 正是从这些 JSON 读取正文、freshness、计数与原始来源状态。`readerIdentity()` 的 contentDigest 又仅包含 maps 和 inventory/import/API 三份数据。

结果：忘记 inventory:write 的正文改动不会被正典投影门直接指出；更严重的是，单独改 data/documents 的 body/freshness 或 validation-summary 的状态后，现有 source/current/structure 门与原 reader identity 都不感知这些实际展示字节。旧页面或错误的“来源匹配”可以带着检查结果进入 build。这是 B13/B21 和单一正典要求的实质缺口。

建议：用同一纯投影生成所有阅读器数据并在只读检查中比较；阅读回执绑定所有实际导入数据字节。时间字段需要保留其原 snapshot 语义，不要为通过比较重写检查时刻。

证据等级：明确代码证据；为保持只读，没有修改现有 JSON 作端到端反例。

## 2. [P2] assertionExcerpt 可以来自字符串，借无关 expect 通过 direct

定位：`scripts/analysis.mjs:159–169`、`:199–201`。

源码片段选择使用整个 callback 文本的 `includes(assertionExcerpt)`，随后只要求 callback 任意位置存在 expect/assert，再独立寻找外部绑定调用。它没有确认 excerpt 属于实际断言 AST，因此字符串或注释里的假断言可以借一个无关断言通过。

隔离 fixture：产品 `run()` 实际返回 1；case 是 `run(); const doc="expect(run()).toBe(9000)"; expect(1).toBe(1);`。把 quoted 文本登记为 direct assertionExcerpt，实际 `inspectEvidence(...)` 返回 `[]`。这不是要求自动证明业务语义，而是 B09/B11 已要求的“注释/字面文本不是断言证据”没有封住。

建议：excerpt 必须落入已识别的 assertion AST 范围（允许真实断言中的 expected 片段），不能匹配注释或字符串载体；保留直接调用绑定验证。新增这个失败 fixture。

## 3. [P2] 根 tsconfig 的 files/references 可把 Atlas 引入构建但隔离门仍通过

定位：`scripts/contracts.mjs:195–196`；`scripts/atlas.mjs:489–491`。

隔离仅检查 `tsconfig.include === ['src/**/*.ts']`。现有 `data/product-boundary.json` 已保存完整 tsconfig，但调用 `validateIsolation` 只传 baseline.package，没有比较 baseline.tsconfig。

隔离实测：在保持 include 不变时加入 `files: ['alembic-core-architecture-atlas/src/main.ts']` 和 `references: [{path:'./alembic-core-architecture-atlas'}]`，实际 `validateIsolation` 返回 `[]`。Core tsc 的输入或项目引用已扩大，但 B22 隔离门宣称通过。

建议：绑定既有完整 tsconfig 基线或明确验证所有可引入 Atlas 的 files/references/extends 等字段；不要只看 include。此次没有修改真实根 tsconfig。

## 4. [P2] 渲染回执期望版本取自旧派生 JSON，未绑定实际 renderer 安装

定位：`scripts/atlas.mjs:122–129`、`:287–302`。

`rendererIdentity()` 读 `data/tool-versions.json` 的 mermaid；该 JSON 仅由 inventory:write 从 node_modules 重建。renderExpected/check:render 不读取实际安装版本，也未把 package-lock/package manifest 纳入渲染身份。图源、配置和 harness 不变而 Mermaid 升级后，只要未更新 tool-versions，旧回执的版本比较仍与同一旧值一致。显式新 render 的 manifest 也会带这个旧版本，记录与实际 renderer 不符。

这直接偏离 B16 要求的“实际锁定 renderer 版本变化使回执失效”。readerIdentity 绑定 lockfile 只能使另一类阅读回执过期，不能修复 check:render 的版本身份或新回执误标。

建议：expected identity 读取实际安装版本，并核验它与独立 lock/manifest 一致；将必要依赖身份绑定进 render receipt。原始历史版本只用于显示，不能充当本次 expected。

证据等级：明确代码证据；没有改安装依赖制造漂移。

## 5. [P2] 空检查数组可通过 check:reader，无法证明任何交互被观察

定位：`scripts/atlas.mjs:513–525`。

只要求 browser 非空、samples 非空、没有 `passed:false`，以及三个 width 存在。`checks:[]` 的 `.some()` 是 false；样本也不要求真实页面、height、检查名、截图范围或观察时间。

以当前 readerIdentity，构造三条 `samples: [{viewport:{width:1440},checks:[]}, ...1024, ...390]` 和非空 browser，调用实际 `checkReader` 函数体（仅依赖读取用 fixture stub）得到 `{errors:[]}`。没有任何交互观察仍被称为“代表页面交互回执”，违背 D 的验收范围。

建议：要求样本 page/route 与完整 viewport，检查数组非空，检查名来自约定场景，并验证必要场景已被样本覆盖；未知或缺项明确失败。这里需要机器核对回执结构，不能替代人工和真实浏览器观察。

## 可复核材料

- `/tmp/core-atlas-checker-review-probes.mjs`：实际纯函数的隔离反例；reader 检查用实际函数体加只读 fixture 依赖。
- `/tmp/core-atlas-checker-review-probes.json`：本次输出，三个负例均被错误接受，返回空 errors。
- 检查基准 SHA：analysis `ea896d7b851b0300ddcfa2ae6e21e3c62354a3ab7317b8dc4e9e921f33ede143`；atlas `de54a7051843cc5f7aedbaaecdbf983d5445af6e7ab009b3907e3b09a1ca41cc`；contracts `e1d47485a7d92a6b51b95cc71a6a711f3392d4726c310fc6aaf505c8c2b2335d`；projections `e3a6cdef1db7942dcee4b3d4290cff4dc97e1b858709f1c9d56cda1936ce7f5d`。主 agent 正在实施，后续行号/字节变化后应以函数定位重核。
