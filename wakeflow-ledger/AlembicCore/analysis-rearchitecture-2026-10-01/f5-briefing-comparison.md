# F5 简报改用真实的 ProjectContext 事实：前后对照

日期：2026-10-01
**状态：已确认并提交（Core `86c2b3d`，2026-10-05）。** 目标文件数按口径 A，依赖图取清单声明的；
共享的 Core `dist` 已重建。

## 1. 结论

Mission Briefing 里描述项目结构的几段，以前是把一份事实改个形状去填另一段：模块当成本地包、层当成依赖图
节点、综合分当成扇入、引用个数当成文件数。改动后每一段读它本来该读的那份事实。

BiliDili（Swift，SPM，4 个本地包）上的效果：

| 段 | 改动前 | 改动后 |
|---|---|---|
| 外部依赖 / 技术栈 | 4 条假的：`Sources` 和三个 `base` | 24 条真的：RxSwift、Kingfisher、Alamofire、SnapKit、UIKit、SwiftUI…，带"谁在用" |
| 依赖图 | 28 个节点（25 个模块 + 3 个叫 `base` 的层），边的端点是文件引用、类型是一句话，没有一个节点有"被依赖数" | 35 个节点、111 条清单声明的依赖；被依赖最多的是 AOXFoundationKit 14、ServiceKit 12、RxSwift 12、Networking 11 |
| 本地包占比 | "3 个本地包占 76%（89/117）"——3 是宿主碰巧读了明细的模块数，117 是把引用个数当文件数加出来的 | "4 个本地包占 46%（88/193）"——4 个声明的子包，193 是项目的源码文件数 |
| 必须覆盖的子包 | 3 个（漏了 AOXUIKit） | 4 个 |
| 耦合热点 | `Sources` 扇入 278、`Networking` 扇入 151（其实是综合分），扇出全是 0 | `Networking` 进 11 出 3、`AOXFoundationKit` 进 13、`ServiceKit` 进 12 出 1 |

AlembicCore（TypeScript，单包）上：外部依赖从 22 条假的（`src`、`test`、`package`、`README`、`layer-15`…）变成
27 条真的（drizzle-orm、zod、better-sqlite3、`node:fs`…）；改动前写着"3 个本地包占 64400%（644/1）"、
风格判成"模块化单体（本地包）"、`scripts` / `src` / `test` 被列为必须覆盖的子包，改动后没有本地包、
风格是单体、没有"必须覆盖的子包"一段。

**谁在读简报。** 正文的读者在 Plugin：冷启动与重扫把它下发给宿主 Agent。Alembic 主体只把简报的 `meta`
记进报告，正文没有读者。所以下面以 Plugin 入口的对照为准，主体入口的放在第 5 节。

**没有变的。** 简报的键名与键的顺序；分析包（两个项目上逐字节相同）；维度指引、提交规范、执行计划；
超出 100KB 时的裁剪策略。

## 2. 每一段读哪份事实

| 简报段 | 改动前 | 改动后 |
|---|---|---|
| `targets[].fileCount` | 同名模块有明细时用模块拥有的文件数，否则是引用的个数（几乎恒为 1） | 同名模块有明细时不变，否则是发现层数出来的、属于该目标的源码文件数；两样都没有就不给 |
| `dependencyGraph` | 节点：map 的模块 + 层；边：依赖汇总里"前两个引用"（是文件）+ 文件之间的 import / 调用 | 清单里声明的依赖图（`repo.dependencyGraph`，去掉"包含"关系、自指与重复的边）。清单没有声明项目内部依赖时（单包的 JS / TS），用 map 观察到的模块与模块间 import |
| `architectureOverview.externalDeps`、`technologyStack` | 依赖图里名字不是目标的节点——也就是模块和层 | 清单声明的项目外依赖 + 代码里 import 了但清单没声明的模块；属于本项目的名字一律剔除 |
| `mustCoverModules`、"本地包占比"、风格判断 | 宿主读了明细的每个模块都算本地包 | `repo.localPackages`，主项目自己不算；文件数是模块划分里落在包目录下的文件数之和；分母是 `repo.languages` 的总数 |
| `panorama.couplingHotspots` | `fanIn` = 综合分四舍五入，`fanOut` = 0 | map 给出的进出度（按模块去重）；与别的模块没有依赖的模块不列 |
| 各维度的 `evidenceStarters` | 全景一支读不懂 ProjectContext 给的形状，恒为空；依赖概览的"前几个模块"是节点列表的前 5 个 | 全景一支出耦合热点与环；依赖概览按"被多少模块依赖"排 |
| `projectMeta.fileCount`（宿主没覆盖时） | 宿主读过明细的文件数 | 项目的源码文件数 |

为了让简报读得到进出度与依赖的两端，`map` 的三类汇总各加了结构化字段（只增不改）：
`hotspots` 的 `fanIn` / `fanOut` / `externalFanOut` / `relationCount`，`majorFlows` 的 `from` / `to` /
`relationKind` / `relationCount`，`externalDependencyHotspots` 的 `usedBy` / `relationCount`。
`score`、`reason`、排序都没有变。

## 3. 对照明细：Plugin 入口

采集用 Plugin 自己的采集器（默认上限：25 个模块种子、3 个模块明细、8 个文件明细），简报入参与冷启动相同。
两个项目用的是工作区之外的副本：BiliDili 的工作目录，AlembicCore 在提交 `d33122e` 上的完整快照。
取 8 个维度时简报不超预算，各段都在；数据在 `data/f5-briefing-comparison.json`
（键 `plugin-before-d8:*` / `plugin-after-d8:*`）。

### 3.1 BiliDili

| 段 | 改动前 | 改动后 |
|---|---|---|
| 简报大小 | 69KB | 60KB |
| 风格 | Modular monolith (local packages) | 同左 |
| 关键洞察 | 3 local packages provide 76% of the codebase (89/117 files) | 4 local packages provide 46% of the codebase (88/193 files) |
| 外部依赖 | `Sources`、`base`、`base`、`base`，角色都是 third-party dependency | 24 条。清单声明的 5 条带用途：RxSwift、RxCocoa、Kingfisher、Alamofire、SnapKit；SwiftUI、Combine 认得用途；其余 17 条（Foundation、UIKit、AVFoundation、WebKit、XCTest…）写明"清单里没有声明（平台 SDK 或别的依赖带进来的）" |
| 技术栈 | 同上 4 条，"谁在用"全空 | 同上 24 条，各带最多 5 个使用方（RxSwift：AOXPlayer、AOXUIKit、BiliDili、Following、FollowingTests） |
| 依赖图节点 | 28 个，`dependentCount` 全是 0 | 35 个：1 个包、30 个目标、4 个远程包；带文件数与被依赖数 |
| 依赖图边 | 219 条（下发前截到 100），例：`file:…ServiceProtocols.swift → file:…FollowingViewController.swift`，类型写着 "Sources -> AOXFoundationKit via imports (29 relations)" | 111 条（截到 100），例：`ServiceKit → AOXFoundationKit`，类型 `depends_on` |
| 目标文件数 | Account 1、AccountTests 1、AOXUIKit 1、Networking 1…（31 个里 28 个是 1） | Account 4、AccountTests 5、AOXUIKit 13、Networking 32… |
| 必须覆盖的子包 | AOXFoundationKit 25、AOXNetworkKit 37、AOXPlayer 27 | AOXFoundationKit 22、AOXNetworkKit 34、AOXPlayer 17、AOXUIKit 15 |
| 耦合热点（前 4） | Sources 278/0、Networking 151/0、AOXNetworkKit 144/0、AOXFoundationKit 141/0 | Sources 0/10、Networking 11/3、AOXNetworkKit 4/0、AOXFoundationKit 13/0 |
| architecture 维度的证据启发 | 依赖概览：28 个模块、219 条依赖，前几个模块 Account、AccountTests、AOXFoundationKit… | 耦合热点 8 条（Networking 进 11 出 3…）；依赖概览：35 个模块、111 条依赖，被依赖最多的 AOXFoundationKit、ServiceKit、RxSwift、Networking、Kingfisher |

Plugin 下发前还会把三段再摘一次（依赖图只留节点数、边数与前 12 个节点；热点留前 8 个；子包留名字与文件数）。
摘完之后宿主 Agent 看到的依赖图是"35 个节点、100 条边，BiliDili、ServiceKit、PaginationKit、Networking…"，
改动前是"28 个节点、100 条边，Account、AccountTests、AOXFoundationKit…"。

### 3.2 AlembicCore

| 段 | 改动前 | 改动后 |
|---|---|---|
| 简报大小 | 48KB | 47KB |
| 风格 | Modular monolith (local packages) | Monolithic application |
| 关键洞察 | 3 local packages provide 64400% of the codebase (644/1 files) | 无 |
| 外部依赖 / 技术栈 | 22 条：`AGENTS`、`biome`、`CLAUDE`、`package`、`README`、`scripts`、`src`、`src/index.ts`、`test`、`tsconfig`、`vitest.config`、`base`、`layer-15`…`layer-18`… | 27 条：9 个运行时依赖、7 个开发依赖（vitest 认得用途）、11 个 Node 内置模块（`node:fs` 等，写明 Node.js built-in module）。`drizzle-orm/sqlite-core` 这样的子路径并到包名下 |
| 依赖图 | 22 个节点（14 个模块 + 8 个层），2 条边（端点是文件引用） | 14 个节点（Plugin 给的 14 个模块种子），2 条边：`test → scripts`（调用 6 条、import 2 条） |
| 目标文件数 | `@alembic/core` 1 | `@alembic/core` 876 |
| 必须覆盖的子包 | `scripts` 20、`src` 400、`test` 224 | 无（项目没有子包） |
| 耦合热点 | `test` 588/0、`src` 215/0、`src/index.ts` 215/0、`src/project-context.ts` 215/0、`scripts` 103/0 | `test` 进 0 出 1、`scripts` 进 1 出 0 |

AlembicCore 上依赖图仍然贫乏，原因在种子而不在简报：Plugin 的 14 个种子里有 9 个是顶层的配置或文档文件，
`src` 又被三个种子重复拥有，`test`、`scripts` 对 `src` 的依赖因此被 map 判成"归属有歧义"而不计入（见第 7 节）。

## 4. 全部 26 个维度时

不限制维度时简报超出 100KB 预算，裁剪策略把技术栈与各维度的证据启发整段去掉、依赖图的边截到 30 条
（改动前后都一样）。裁剪后还在的：架构概览（风格、洞察、外部依赖）、依赖图的节点、必须覆盖的子包、
耦合热点——这几段的前后差别与第 3 节相同。大小：BiliDili 154KB → 114KB 变成 146KB → 110KB；
AlembicCore 124KB → 105KB 变成 123KB → 103KB。

## 5. Alembic 主体入口

主体的采集器上限是 6 个模块种子。简报正文在主体里没有读者，这里只为说明同一份改动在少种子下的表现：

- BiliDili：外部依赖 4 条假的 → 24 条真的。种子只有 6 个时，map 把没当种子的内部模块（Account、Networking、
  ServiceKit…）也记成了"外部依赖"；简报按"属于本项目的名字不是外部依赖"把它们剔掉了。依赖图取清单声明的，
  所以与种子多少无关，仍是 35 个节点。耦合热点来自 map，只覆盖那 6 个模块。
- `projectMeta.fileCount`：84（宿主读过明细的文件数）→ 193（项目的源码文件数）。Plugin 自己覆盖了这个字段，不受影响。

## 6. 需要你定的，和我按建议处理了的

**要你定的两处：**

1. **目标的文件数用哪个口径。** 现在的做法（A）：宿主给了同名模块明细的目标，沿用模块拥有的文件数——Plugin 的
   一条既有测试钉着这个口径（`feeds real Swift package source counts into bootstrap briefing targets`，
   期望包目录下的文件数，含 `Package.swift`）；其余目标用发现层的数。结果是 BiliDili 有 3 个目标按"包目录"计
   （25 / 37 / 27，含测试、清单、README），另外 28 个按"目标自己的源码"计，各目标之和（221）大于项目总数（193）。
   另一种做法（B）：全部用发现层的数（19 / 26 / 17），口径一致、总和对得上，但要改 Plugin 那条测试的期望值。
   **建议：这次按 A 提交（不动 Plugin），B 留到三份采集器合一（F6）时一起定。**
2. **依赖图取"清单声明的"。** 7 月把声明式依赖图接进 repo 事实时写过"接入挖掘管线属于管线行为变更，需独立决策"。
   这次就是那次接入：有声明的内部依赖时用声明的图，否则用 import 里观察到的。观察到的耦合仍在 `panorama` 里。
   **建议：按现在这样。**

**按建议处理了、请知悉的：**

- 清单没声明却被 import 的模块，角色写的是"not declared in the manifest (platform SDK or transitive dependency)"，
  `node:` 开头的写"Node.js built-in module"。从清单上分不出"平台自带"与"别的依赖带进来的"，所以不单说其中一种。
- `map` 输出多了字段，认证工件的内容哈希随之变化：BiliDili 单项目审计在改动前后都通过，工件 ID 不同，
  请求矩阵、文件清单、范围三个哈希相同（`data/f5-audit-sp.json`）。旧工件照常可读。
- Core 有一条测试钉着旧行为，改写了：`builds ProjectContext target file counts from module owned files before
  anchor refs` → `takes target file counts from module owned files, then discovery, never from anchor refs`。
  原先断言"两个引用 → 文件数 2""没有声明本地包也算 2 个本地包、占 71%（5/7）"；现在断言"没有文件数就不给"
  "声明的 2 个子包占 100%（5/5）"，夹具里补上了 repo 实际会给出的 `localPackages`。
- 适配代码从 `MissionBriefingBuilder.ts` 里拆到了单独的 `ProjectContextBriefingFacts.ts`，对应表写在文件头
  与 `docs/project-analysis-boundaries.md` 的"简报读哪份事实"一节。

## 7. 对照里看得见、这次没有改的问题

| 现象 | 原因 | 归属 |
|---|---|---|
| BiliDili 的热点里有个 `Sources`（进 0 出 10），依赖图观察不到 `Sources` 下各目标之间的关系 | Plugin 的种子里有一条名字是 `ContentPrefetch`、目录却是 `Sources`、拥有 69 个文件的种子；25 个种子的上限又挤掉了 3 个测试目标 | 采集器合一（F6）/ 模块归属（P6e） |
| AlembicCore 的 14 个模块里有 `AGENTS`、`biome`、`CLAUDE`、`package`、`package-lock`、`README`、`tsconfig`、`vitest.config`（都是顶层的单个文件），还有 `src/index.ts`、`src/project-context.ts` 两个"入口文件模块"与 `src` 拥有同样的 400 个文件；`test → src`、`scripts → src` 的依赖被判成"归属有歧义"，不计入依赖 | Plugin 把顶层文件与入口文件当成模块种子，每个模块的文件有 400 的上限（`src` 下实际有 634 个）；而 repo 的模块划分给的是 17 个模块（`src` 下 9 个区域、`test` 下 3 个…） | 同上 |
| 主体入口下热点只覆盖 6 个模块 | 主体的种子上限是 6 | 同上 |
| BiliDili 磁盘上有 211 个 Swift 文件，repo 只报 193 个 | 发现层的文件清单只收"声明过的构建目标"目录下的文件：应用壳 `BiliDili/` 的 6 个文件（AppDelegate、SceneDelegate、AppCoordinator…）不属于任何 SPM 目标；5 个 `Package.swift` 不计；`AOXPlayerTests` 在根清单与 `Packages/AOXPlayer` 里各声明了一次，同名相撞后包内的 7 个测试文件没进清单 | 发现层；P6e 的对照要先处理它（认证清单里硬写的 `BiliDili` 目录规则就是在给这个缺口打补丁） |
| "必须覆盖的子包"的代表文件是 `.github/workflows/ios-ci.yml`、`Package.swift`、`README.md` | 取的是包目录下按路径排序的前几个文件，不分是不是源码；没有模块明细的包（AOXUIKit）没有代表文件 | 可在 F6 里按语言筛一遍 |
| 26 个维度全开时技术栈与证据启发被整段裁掉 | 预算 100KB，维度指引占了大头 | 预算策略，未动 |

## 8. 验证

- 新增与改写的测试在改动前的代码上失败（9 条），在工作区通过：`ProjectContextBriefingFacts.test.ts`（6 条，新增）、
  `ProjectContextProjectMap.test.ts`（2 条加了结构化字段的断言）、`IDEAgentAnalysisPacketBuilder.test.ts`（1 条改写）；
  `EvidenceStarterBuilder.test.ts` 新增 4 条。
- Core 全量检查在工作区的草稿副本上通过（210 个测试文件、2,585 个用例；副本里没有兄弟仓库，跳过的 3 条与
  消费方 import 检查在真实仓库里单独跑过）。日志：`p7-f5-core-check.log`。没有在真实仓库里跑 `npm run check`，
  因为它会重建共享的 `dist`。
- 宿主测试：让 Alembic 与 Plugin 各自的整套测试分别对着"改动前"与"改动后"的 Core 跑，失败集合相同
  （Alembic 41、Plugin 84，都是环境原因的既有失败）。中途有一版把目标文件数改成"发现层优先"，Plugin 多失败
  1 条（第 6 节第 1 点那条），因此退回到现在的做法。
- 认证审计（BiliDili 单项目）改动前后都通过。

## 9. 复现

探针与说明在 `probes/briefing-f5/`：把"改动前""改动后"两份 Core 各自构建到工作区之外，再让宿主源码里的
`@alembic/core` 指向其中一份。
