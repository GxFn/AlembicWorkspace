# F6：三份 ProjectContext 采集器合一（设计与前后对照）

日期：2026-10-06。状态：**已提交（Core `c4f7e19` + json 后续 `0ab564e` + 两处修正 `d289100`、`0baabde`，Alembic `16f3d90`，
Plugin `f3a9972` + 图工具对齐 `0c78daf`，各自 `main`，未推送）。决定、终态复测与 10-07 的两处修正见第 3.5–3.7 节。**

## 1. 现状（实测）

三份采集器做的是同一件事：按顺序发 `space` → `repo` → `map` → `module` / `module-layers` → 文件明细，
把信封合成 `presenterInput`，再算出语言、模块数、文件数。差异只在种子怎么推、上限多少、文件明细要不要正文。

| | Core `collectPlanProjectContext`（579 行） | Alembic `buildProjectContextWorkflowFacts`（1,674 行） | Plugin `buildHostAgentProjectContextAnalysis`（1,148 行） |
|---|---|---|---|
| 调用方 | Plugin `plan-tool`（无认证产物时） | Main 冷启动、增量重扫（无认证产物时） | Plugin 冷启动、重扫、完整性评审（无认证产物时） |
| 执行方式 | `withProjectContextSession`：一批请求共用一次解析（P6b） | `ProjectContextCapabilities.execute`：每个请求各自解析 | 同 Alembic |
| 范围 | 按 `projectRoot` 查 ProjectScope 注册表；`focusModules` 选文件夹 | `analysisScope` 展开成 `space` 的文件夹对象、`repo` 的 `repoRoot`、身份文件夹 | `sourceFolders` 字符串 + `moduleScope` |
| 种子 | `localPackages`、`sourceRoots`、`topAreas`、`entrypoints`、`targets` 五类推导，再按源码清单挂文件（每模块 400 上限） | 同五类 + 每个范围文件夹一个种子（最多 12 个文件），上限 6 | 同五类 + `moduleScope` 兜底 + 文件夹兜底，上限 25，再把名字对齐到 `map` 的模块 |
| 模块明细 | 全部种子 | 前 3 个 | 前 3 个 |
| 文件明细 | 无 | 8 个文件：`file-flow`、`file-symbols`、`source-slice`（120 行正文）、`anchor-range` | 8 个文件：同上，但 `source-slice` 不取正文、`anchor-range` 只取 2 行 |
| 源码清单 | Core `collectProjectSourceFileFacts` | 自己再走一遍文件系统（自带 20 个扩展名的语言表） | Core `collectProjectSourceFileFacts` |

两处实测到的毛病，F5 的对照（`f5-briefing-comparison.md` 第 7 节）已经写过：五类推导把顶层单个文件和入口文件
当成模块，`src` 被三个种子重复拥有，`test → src` 的依赖因"归属有歧义"不计入；Plugin 有一条名字是 `ContentPrefetch`、
目录却是 `Sources`、拥有 69 个文件的种子；主体 6 个种子的上限让热点只覆盖 6 个模块。另外读代码发现：
`space` 只认对象形式的 `sourceFolders`，字符串会被悄悄丢掉（Core 与 Plugin 都在传字符串）；Core 自己的采集器给
`repo` 传 `includeMapSummary: true` 却不给种子，每次都收到一条"map facts unavailable"的告警。

## 2. 设计

**一份采集器**：Core 的 `collectPlanProjectContext(projectRoot, hints, options?)`，第三个参数是新增的：

- `limits`：`maxFiles`（repo 扫描与源码清单）、`maxModuleSeeds`（进 `map` 的模块数，默认不设上限）、
  `maxModuleDetails`（取 `module` / `module-layers` 的模块数，默认不设上限）、`maxFileDetails`（默认 0）、
  `sourceSliceLines`（>0 时文件明细带 `source-slice` 正文，默认 0）。
- `scope`：`sourceFolders`（对象或字符串，字符串归一成 `{ path }`）、`repoRoot`（主仓库目录，默认第一个文件夹）、
  `moduleScope`（只保留落在这些目录里的模块；目录下有源码却没有模块时补一个目录种子）、`displayName`、`projectId`。
  不给 `scope` 时沿用旧逻辑：按 `projectRoot` 查 ProjectScope 注册表。
- `source`：请求的来源标签（宿主各自的 `alembic-main-bootstrap`、`codex-host-rescan`…）。
- `signal`：取消。

**种子只有一个来源**：`repo` 查询给出的模块划分（`RepoContext.modules`，P5/P6e 的那条链）。每个模块的引用原样
作为 `map` / `module` / `module-layers` 的种子，文件由 Core 自己按划分解析，不再从源码清单按前缀挂文件。
返回给宿主的 `moduleSeeds` 带 `fileCount`（划分的数）、`kind`、`moduleId`，`ownedFiles` 是源码清单里按划分归到
该模块的代码文件（只作宿主展示与覆盖台账之用）。范围里主仓库之外的文件夹各一个整体种子（与旧行为相同）；
`maxModuleSeeds` 起作用时按文件数留大的，丢掉的名字写进 `collection.droppedModuleSeeds` 并打日志。

**请求顺序固定**：`space` → `repo`（`includeMapSummary: false`）→ `map` → 前 N 个模块的 `module`、`module-layers`
→ 前 M 个明细文件的 `file-flow`、`file-symbols`、（可选）`source-slice`、`anchor-range`。明细文件只从模块明细里的
代码文件挑（不再把 `.yml`、`Package.swift`、`README.md` 当代表文件）。

**宿主只留自己的那层**：Alembic 的 `buildProjectContextWorkflowFacts` 保留 ProjectScope 展开、源码身份标记、
`allFiles` / `filesByTarget` / 增量计划 / 报告，采集改为调用 Core；它自己的请求循环、五类种子推导、文件系统扫描、
语言表删除。Plugin 的 `buildHostAgentProjectContextAnalysis` 非认证分支同样改为调用 Core，删除种子推导、兜底与
名字对齐（那个文件此刻有别的会话在改，等收尾再动）。认证分支（严格模式）不变。

**兼容**：`collectPlanProjectContext(projectRoot, hints)` 的旧调用不改签名，默认上限等于今天 Plan 路径的行为
（全部模块取明细、不取文件明细）；`PlanProjectContextAnalysis` 只增字段（`isEmpty`、`isMultiLang`、`languageStats`、
`modules`、`collection`）。

## 3. 前后对照

### 3.1 怎么比

改动前：Core `0e26ba8`、Alembic `a57b9bd`、Plugin `4fff25b` 的 `git archive` 快照（Core 单独 `tsc` 出一份 dist）；
改动后：Core 与 Alembic 的工作树。Plugin 的"改动后"是 Core 采集器按 Plugin 的上限（25 / 3 / 8、不取正文）直接采，
等于补丁套上之后 Plugin 冷启动会拿到的东西。对象是 BiliDili（`870ee58`）与 AlembicCore（`0e26ba8`）的快照副本。
探针与比较脚本在 `probes/collector-f6/`，原始输出在 `data/f6-*-collector-*.json`；跑了两遍，种子与边数逐项相同，
耗时相差在 5% 内（下面取第二遍）。热点一行里的 in / out 是依赖它 / 它依赖的模块数（按模块去重），ext 是项目外依赖数。

### 3.2 Plan 路径（Plugin `plan-tool` 的兼容路径；默认上限：全部模块取明细、不取文件明细）

| | AlembicCore 前 | AlembicCore 后 | BiliDili 前 | BiliDili 后 |
|---|---|---|---|---|
| 种子 | 14：`scripts`、`src`（400 上限）、`test` + 8 条配置 / 文档 / 入口文件 | 17：仓库划分（`src` 下 9 个区域 + `src` 根 27 文件、`test` 3 个区域、`scripts`、`resources`、根） | 24：23 个目标目录 + `Sources`（69 文件，与各目标重叠） | 24：23 个 target + 应用壳 `BiliDili`（6 个代码文件） |
| 请求 | 31 | 37 | 51 | 51 |
| `map` 边 / 环 | 2 / 0 | 131 / 1 | 48 / 0 | 51 / 0 |
| 外部依赖条目 | 86 | 96 | 141 | 129 |
| presenter 文件 | 656 | 884 | 105 | 115 |
| 告警 | 118 | 57 | 20 | 43 |
| 耗时 | 47.7 s | 35.0 s | 2.8 s | 2.7 s |

热点（前 → 后）：

- AlembicCore：前面六条全是 `in=0 out=0`（`src`、`src/index.ts`、`src/project-context.ts` 三个种子互相"归属有歧义"，
  依赖不计入）→ `shared in=12`、`domain in=10`、`infrastructure in=9 out=5`、`service in=7 out=6`、`test out=13`。
- BiliDili：`Sources in=0 out=6`（那条 69 文件的重叠种子）没有了；`Home in=2 out=4` 进入前八；各 feature 的
  in 从 1 变 2——应用壳现在是一个会被计数的依赖方。

AlembicCore 的告警从 118 降到 57：去掉的是"repo map facts unavailable"（Core 旧采集器给 `repo` 传
`includeMapSummary: true` 却不给种子）和三条"归属有歧义"；留下的是 `../dist/*` 这类真缺口和 json 文件的
"parser is unavailable"。BiliDili 的告警从 20 升到 43，多出来的全是应用壳目录里 json 文件的"parser is
unavailable"——模块目录扫描的白名单（`isSupportedModuleFile`）把 `.json` 算作模块文件，这是改动前就有的规则，
以前只是没有种子落到那个目录（见 3.5 第 4 条）。

### 3.3 Alembic 冷启动 / 重扫（上限 6 / 3 / 8，正文 120 行）

| | AlembicCore 前 | AlembicCore 后 | BiliDili 前 | BiliDili 后 |
|---|---|---|---|---|
| 种子 | `scripts`、`src`、`test`、`biome.json`、`package-lock.json`、`package.json` | 文件数最大的 6 个：`service`、`test`、`core`、`infrastructure`、`workflows`、`domain`（丢掉 11 个，含 `src` 根、`shared`、`repository`…） | `Sources`（69）、`PaginationKit`、`ServiceKit`、`Following`、`Home`、`LiveChat` | 最大的 6 个：`Networking`、`LiveChat`、`NetworkingTests`、`BiliDili`、`AccountTests`、`LiveChatTests`（丢掉 18 个） |
| `map` 边 / 环 | 6 / 0 | 33 / 1 | 7 / 0 | 6 / 0 |
| presenter 文件 | 888 | 506 | 70 | 53 |
| `allFiles` | 888 | 888 | 70 | 111 |
| 次要语言 | javascript、json、markdown | javascript | — | — |
| 告警 | 150 | 26 | 78 | 33 |
| 耗时 | 78.9 s | 33.9 s | 3.9 s | 1.3 s |

- 热点：AlembicCore 从 `test`、`src`、`scripts` 三条变成 `test out=5`、`domain in=5`、`infrastructure in=4 out=3`、
  `service`、`core`、`workflows`；BiliDili 从 `Sources`、`LiveChat`、`ServiceKit`、`Following`、`Home`、`PaginationKit`
  变成 `Networking in=4`、`LiveChat`、`BiliDili`、`NetworkingTests`、`LiveChatTests`、`AccountTests`。
- BiliDili 的 `allFiles` 70 → 111：主体以前自己扫文件系统（20 个扩展名的语言表、每个文件夹 12 个文件的种子），
  现在用 Core 的源码清单，应用壳目录与全部目标的文件都在。
- 告警 150 → 26：主体以前对每个明细文件都要 120 行 `source-slice`，不足 120 行的文件全报 invalid-scope；
  现在范围按文件行数收口。
- 耗时减半以上：一批请求共用一个分析会话（P6b 的一遍解析），主体以前每个请求各自解析。
- **看得见的问题**：上限 6 按"文件数留大的"，BiliDili 留下的 6 个里 3 个是测试目标；AlembicCore 丢掉了 `src` 根、
  `shared`、`repository`、`daemon`、`types`。主体的 6 是它自己的旧默认值（这次没改），决定见 3.5 第 5 条。

### 3.4 Plugin 冷启动（上限 25 / 3 / 8，不取正文）：改动前 = Plugin 自己的采集器，改动后 = Core 采集器

| | AlembicCore 前 | AlembicCore 后 | BiliDili 前 | BiliDili 后 |
|---|---|---|---|---|
| 种子 | 14（同 Plan 路径的旧种子，再把名字对齐到 map） | 17（划分） | 24，其中一条叫 `ContentPrefetch`、目录却是 `Sources`、69 个文件 | 24（划分） |
| 请求 | 41 | 33（不再发不取正文的 `source-slice`） | 41 | 33 |
| `map` 边 / 环 | 2 / 0 | 131 / 1 | 48 / 0 | 51 / 0 |
| 外部依赖条目 | 86 | 96 | 141 | 129 |
| presenter 文件 | 652 | 506 | 70 | 53 |
| 告警 | 172 | 41 | 54 | 27 |
| 耗时 | 84.2 s | 35.3 s | 4.8 s | 1.8 s |

热点与 3.2 相同（同一份 `map`）。明细按文件数取前 3 个模块：AlembicCore 是 `service`、`test`、`core`，BiliDili 是
`Networking`、`NetworkingTests`、`LiveChat`；明细文件是其中按路径排前 8 个代码文件（`Package.swift`、`.md`、`.yml`
不再当代表文件）。

Plugin 的两个测试跟着改了口径：`AOXFoundationKit` 的种子目录从包目录变成 target 目录
`Packages/AOXFoundationKit/Sources/AOXFoundationKit`，`ownedFiles` 不再含 `Package.swift`；简报里的目标文件数
相应从 3 / 4 变成 2 / 3（口径 A：按模块拥有的源码文件计，清单不算）；`moduleScope` 里的 `Sources` 选中的是
`Networking @ Sources/Infrastructure/Networking` 与 `Home @ Sources/Features/Home`，不再有目录是整个 `Sources` 的粗种子。
夹具里 `maxFiles: 4` 改成 40：扫描上限现在也约束划分，4 个文件装不下那四个 target。

### 3.5 看得见的变化与决定（2026-10-06 用户决定：按建议提交，主体不设上限，补丁套上，json 后续也做）

1. **三个入口的模块种子都换成仓库的划分**。简报里依赖图与热点读的就是这份 `map`，内容随之改变；目标文件数不再计
   构建清单。提交：Core `c4f7e19`、Alembic `16f3d90`、Plugin `f3a9972`（各自 `main`，未推送）。
2. **`maxFiles` 现在也约束划分**（传给 `repo`），宿主传的是自己的扫描预算，回执里 `sourceScanTruncated` 与 `repo`
   的截断诊断会指出它起了作用。已写进 Core 文档。
3. **`source-slice` 与 `anchor-range` 的范围按文件行数收口**，主体以前每个短文件一条 invalid-scope 告警。
4. **json 不再算模块文件**（Core `0ab564e`）：模块目录扫描的白名单去掉 `.json`，划分种子落到含 json 的目录不再多出
   "parser is unavailable for language json"。连带：Plugin 图工具自己的"值得当模块种子"的扩展名表也去掉 json
   （Plugin `0c78daf`）——只有 json 的目录以前靠 json 算"有文件"，现在 Core 查不到代码文件会报 invalid-scope、把图
   降级；`ProjectGraphTool` 的测试本来就断言这条告警不该出现，去掉了"必须有被压掉的告警"的要求。
5. **主体的种子上限**：决定改为不设上限（Alembic `16f3d90`）。划分出的模块数本身有界（目标数或一级目录数），
   AlembicCore 全部 17 个模块进 `map`；模块明细 3、文件明细 8、正文 120 行不变。3.3 的表是上限 6 时的数，
   不设上限后的数见 3.6。
6. **Plugin 一半**：你确认没有并行任务后套上。做法是把补丁只暂存到索引（索引 = HEAD + 补丁），工作树上与另一会话的
   租约保护改动三方合并（无冲突），提交只含本窗口的四个路径；那边的 74 个脏文件与它在同一文件里的改动原样留在工作树。
7. **提交**：三笔已提交，见第 1 条。

### 3.6 终态复测（Core `0ab564e`、Alembic `16f3d90`、Plugin `0c78daf`，三个入口都走真实工作树）

| 入口 / 项目 | 耗时 | 请求 | 种子 | `map` 边 / 环 | presenter 文件 | 告警 |
|---|---|---|---|---|---|---|
| Plan 路径 / AlembicCore | 47.7 s → 35.6 s | 31 → 37 | 14 → 17 | 2 / 0 → 131 / 1 | 656 → 881 | 118 → 39 |
| Plan 路径 / BiliDili | 2.8 s → 2.2 s | 51 → 51 | 24 → 24 | 48 / 0 → 51 / 0 | 105 → 111 | 20 → 19 |
| 主体冷启动（不设上限）/ AlembicCore | 78.9 s → 34.4 s | 41 → 41 | 6 → 17 | 6 / 0 → 131 / 1 | 888 → 506（`allFiles` 888 → 888） | 150 → 35 |
| 主体冷启动（不设上限）/ BiliDili | 3.9 s → 1.9 s | 41 → 41 | 6 → 24 | 7 / 0 → 51 / 0 | 70 → 53（`allFiles` 70 → 111） | 78 → 19 |
| Plugin 冷启动 / AlembicCore | 84.2 s → 34.7 s | 41 → 33 | 14 → 17 | 2 / 0 → 131 / 1 | 652 → 506 | 172 → 35 |
| Plugin 冷启动 / BiliDili | 4.8 s → 1.8 s | 41 → 33 | 24 → 24 | 48 / 0 → 51 / 0 | 70 → 53 | 54 → 19 |

- 主体不设上限之后，它的 `map` 与 Plan 路径、Plugin 看到的是同一份：AlembicCore 17 个模块、131 条边、
  热点 `shared in=12`、`domain in=10`、`infrastructure in=9 out=5`、`service in=7 out=6`；BiliDili 24 个模块、51 条边，
  `Networking in=12`、`ServiceKit in=12`、应用壳 `BiliDili out=9`。3.3 里"留下一半测试目标"的问题随上限一起消失。
- json 不再算模块文件之后，BiliDili 的告警从 43 回到 19（比改动前还少 1），AlembicCore 从 57 降到 39；
  剩下的是 `../dist/*` 这类真缺口和 `.mjs` 脚本的解析告警。
- 主体 AlembicCore 的 presenter 文件 888 → 506：以前 `src` 一整个目录（636 个文件）都在明细里，现在明细给文件数最大的
  3 个模块（`service`、`test`、`core`），其余文件照旧在 `allFiles`（Core 的源码清单）里，所以 `allFiles` 不变。
- 耗时：三个入口在 AlembicCore 上都从 48–84 秒降到 35 秒左右，BiliDili 降到 2 秒以内。原始输出在
  `data/f6-final-*-collector-plan.json`。

### 3.7 10-07 的两处修正（Core `d289100`、`0baabde`）

1. **扫描预算不再截断划分。** 冷启动 / Plan 的默认 `maxFiles` 是 500，F6 把它传给了 `repo`，划分只覆盖收进来的文件：
   AlembicCore 快照在 500 下只剩 9 / 17 个模块（丢 `shared`、`types`、`workflows`、`test` 及其区域）。昨天的对照没传
   这个参数，没有暴露。现在预算只管源码清单与 Plan 树；`repo` 用自己的 2000 上限，截断时回执里 `partitionTruncated` 为真。
   复测：500 下 17 个模块，清单 500 行。Plugin 的 DirectSwitch 夹具保持 40，注释改成准确的说法。
2. **主体的 ProjectMap 模块在单仓项目上恒为空，已修。** `buildCanonicalCoverageLedgerModuleId` 把所有以 `module:root`
   开头的 id 当成仓库聚合轴，而没有 ProjectScope 的项目 repoId 就是 `root`，每个模块的 id 都以它开头。复测主体入口：
   AlembicCore 的 `projectMapModules` 0 → 16（`root @ .` 是聚合轴，照旧不进），BiliDili 23（现在来自 `map`，不再靠
   `Package.swift` 的兜底）。剩一个角落：名字与仓库同名的子目录（BiliDili 的应用壳 `BiliDili/`）仍被"名字 = 仓库名"
   的规则当成聚合轴滤掉；要收这个角落得改聚合判定本身，没有动。Alembic 全量测试与基线逐条相同。
