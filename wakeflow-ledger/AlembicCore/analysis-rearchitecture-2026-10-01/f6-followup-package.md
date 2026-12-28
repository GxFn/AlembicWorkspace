# F6 后续包：采集器与图工具的优化项（2026-10-07）

日期：2026-10-07。来源：F6 提交后的评估（`f6-collector-comparison.md` 第 3.5 节之外的优化项），用户决定
"把剩下的优化项合成一个后续包继续做"。状态：**全部已提交（Core `1f40361`、`0ebb510`、`102a016`、`3530291`；Plugin `fd2bd30`），各自 `main`，未推送。**

## 1. 包里的项

| 项 | 内容 | 仓库 | 可见行为 |
|---|---|---|---|
| A | `map` 一次带回模块明细：要明细的种子标 `detail: true`，`map` 对它们算公开表面并把 `ModuleContext` / `ModuleLayerContext` 放进 `ProjectMap.moduleContexts` / `moduleLayerContexts`；采集器不再单独发 `module` / `module-layers` | Core | `requestKinds` 不再含 `module` / `module-layers`；`presenterInput.modules` 不变 |
| B | 模块明细非测试模块优先（构建目标种类带 test，或目录 / 名字落在 test、tests、spec、`__tests__` 段里的排后），再按文件数 | Core | 明细给 `service`、`infrastructure`、`core` 而不是 `test` |
| C | `repo` 的 `includeMapSummary`：明确为 `true` 而没给种子时用自己的划分当种子；没给也没要时安静跳过 | Core | 少一条"种子缺失"的告警 |
| D | `module` 查询目录里没有代码文件时的报错写明目录与原因 | Core | 报错文案 |
| E | 简报"必须覆盖的子包"的代表文件只挑代码 | Core | 简报里不再出现 `Package.swift`、README、CI 配置当代表文件 |
| F | Plugin 冷启动的模块种子默认不设上限（旧值 25） | Plugin | 大项目的 `map` 覆盖全部模块 |
| G | Plugin 图工具的模块种子与模块节点改读仓库的模块划分，不再自己从源码根 / 顶层目录 / 目标 / 本地包 / 入口推 | Plugin | `alembic_graph` 的模块节点集合随划分改变，先出对照 |

没做的：预算策略（26 个维度全开时技术栈与证据启发被整段裁掉）是产品决定，不在包里。

## 2. A 的依据

AlembicCore 快照上，一个分析会话内各请求的耗时：`repo` 0.06 s，`map`（24 个种子）23.2 s，之后对最大的模块
`service`（230 文件）单独发 `module` 1.5 s、`module-layers` 0.8 s，再发一次 `module` 还是 1.5 s——`map` 内部
对每个种子已经装配过一次模块，单独的请求是把同样的装配做第二遍。采集器层面：只 `map` 21.9 s，加 3 个模块明细
38.6 s，全部明细 41.1 s。

实现后同一快照：

| 入口 | 请求数 | 耗时 | 明细模块 |
|---|---|---|---|
| Plan 路径（全部明细） | 37 → 3 | 41.1 s → 23.9 s | 17 个 |
| Plugin 上限（3 / 8） | 33 → 27 | 35.3 s → 21.7 s | `service`、`infrastructure`、`core` |
| 主体上限（3 / 8 / 120 行） | 41 → 35 | 34.4 s → 21.9 s | 同上 |
| BiliDili Plan 路径 | 51 → 3 | 2.2 s → 2.0 s | 24 个 |
| BiliDili Plugin 上限 | 33 → 27 | 1.8 s → 1.4 s | `Networking`、`LiveChat`、`BiliDili` |

明细的公开表面（833 个符号的五文件夹重复性测试）与改动前一致。

## 3. 验证

- Core `npm run check` 全绿：213 个文件、2605 个用例（含新增的"明细由 map 带回"、"非测试模块优先"、"repo 自己的划分
  当种子"、"只有 json 的目录"、"代表文件只挑代码"用例；833 个符号的重复性测试不变）。
- Alembic 全量 41 失败、Plugin 全量 6 失败，都与各自的环境基线逐条相同；Plugin 的图工具与采集相关的六个测试文件 58 个用例全过。
- 项 G 的对照（`data/f6-graph-before.json` / `f6-graph-after.json`，`alembic_graph` 的 space / map 查询）：

| 项目 | 状态 | 模块节点 |
|---|---|---|
| AlembicCore | degraded → ready | 12（`AGENTS.md`、`biome.json`、`package.json`、`README.md`、`tsconfig.json`… 当模块）→ 16（划分：`src` 下 9 个区域、`test` 下 3 个、`scripts`、`resources`、`src`、`test`） |
| BiliDili | ready → ready | 25 → 24：假的 `Sources @ Sources` 与 `tests @ tests` 没有了，应用壳 `BiliDili @ BiliDili` 进来 |

  关系数两边都是 60（受 itemLimit 约束）。耗时不可比：第二次跑复用了第一次建的索引。
- 提交：Core `1f40361`（C）、`0ebb510`（D）、`102a016`（E）、`3530291`（A + B）；Plugin `fd2bd30`（F + G）。
  Plugin 提交只含本窗口的 hunk，另一会话在同一适配文件里的租约改动仍留在工作树。

## 4. 留下的

- 图工具的 `GRAPH_REPO_MAX_FILES` 是 20000，划分在它之下完整；采集器那边 `repo` 自己的上限是 2000（见
  `f6-collector-comparison.md` 3.7）。
- 图工具的模块 id 仍按"仓库 + 目录"生成，与 Core 的模块引用 id 不是同一串；两边各自稳定，没有改。
- Plugin 的 dist 仍是 10 月 2 日的，这个包与 F6 一样要等那边收尾后构建。
