# Node / SPM / Generic 输入读取迁移

本切片完成后冻结，供主代理统一审查、构建和提交。无独立 commit；这是共享 main 上明确分配的文件组，不修改其他协作者文件、package exports、宿主或 Wakeflow 状态。

## 文件与实际行为

| 文件 | 完成内容 | 保持的边界 |
| --- | --- | --- |
| `src/core/discovery/NodeDiscoverer.ts` | 检测标记、package.json、npm/pnpm/Lerna workspace 展开、workspace manifest、目标文件遍历全部通过继承的 `sourceReader`；私有读取方法改为 async，调用方逐项 await。 | Ruby/其他生态标记按原顺序短路；npm→pnpm→Lerna 选择顺序、原目录枚举顺序、深度 15、排除目录、扩展名、框架与依赖边投影不变。 |
| `src/core/discovery/SpmDiscoverer.ts` | Package.swift 检测/扫描/读取、本地依赖包解析、target 目录存在性与源文件 stat 全部通过 reader。 | Package.swift 递归深度 5；显式 path / Sources / Tests / fallback 的优先顺序；文件遍历仍逐项 stat 并跟随原有符号链接语义，保持 300 文件、512 KB 和排除目录。未改 Swift 正则解析或图节点/边。 |
| `src/core/discovery/GenericDiscoverer.ts` | 语言统计、target 目录与源文件枚举通过 reader；删除仅服务本类的原 fs.access 存在性 helper，改用统一 `sourceExists`。 | 语言采样深度 5、文件深度 15、目录枚举顺序、空约定目录的 target、排除目录、原有调用前/await 后取消检查保留。 |
| `test/MultiFileAstAndDiscovery.test.ts` | 在原测试文件新增 8 个真实临时项目用例；复用一个完成 detect→load→targets→files→graph 的录制/删除源树/重放 helper。 | 原 39 项测试与断言全部保留；无全局 fs monkeypatch，无手写文件事实或虚构 snapshot。 |

三类均声明 `supportsSourceReader = true`。默认无参构造仍继承 Node reader；真实会话的 registry/factory/绑定 signal 接线由主代理负责。源码扫描确认这三个文件已没有 `node:fs`、`fs.*` 或 `*Sync()` 项目读取旁路。

## RED / GREEN

使用 Node 22，经本目录 `checks.jsonl` 记录命令、退出码与日志。未运行 build、全量测试或组合 check。

| 记录 | 命令 | 结果 |
| --- | --- | --- |
| `nsg-baseline.log` | `node node_modules/vitest/vitest.mjs run test/MultiFileAstAndDiscovery.test.ts` | 原实现 39 PASS。 |
| `nsg-red-reader.log` | `node node_modules/vitest/vitest.mjs run test/MultiFileAstAndDiscovery.test.ts -t 'through its reader'` | 新增 5 项全部按预期 RED：真实项目输出可读，但注入 reader 未观察到任何读取。 |
| `nsg-green-reader.log` | 同 baseline 命令 | 迁移后 44 PASS。 |
| `nsg-green-replay.log` | 同 baseline 命令 | 加入生产 Recording/Replay 及预算/顺序/取消断言后 47 PASS。 |
| `nsg-final.log` | `node node_modules/vitest/vitest.mjs run test/MultiFileAstAndDiscovery.test.ts test/ProjectContextCancellation.test.ts` | 最终 2 文件 / 54 PASS。 |
| `nsg-biome.log` | `node node_modules/@biomejs/biome/bin/biome check src/core/discovery/NodeDiscoverer.ts src/core/discovery/SpmDiscoverer.ts src/core/discovery/GenericDiscoverer.ts test/MultiFileAstAndDiscovery.test.ts` | 4 文件通过，无待修。 |

另执行限定这 4 个文件的 `git diff --check`，无错误。

## 新增断言与自审

- npm / pnpm / Lerna 三个真实 workspace：捕获根/子包 manifest、node_modules 存在性、无 package.json 的空 workspace 目录；删除源树后完整重放结果相等，并校验 app→lib 依赖边与源码相对路径。
- SPM 真实主包 + 本地 Package.swift：显式 target 路径、本地包名字、两个 target 的源码与依赖边；删除后完整重放相等。
- Generic：保留空 tests target，node_modules 不参与语言统计或文件读取；删除后 target、语言、文件顺序和图保持相等。
- Node 检测在 Gemfile 命中后不再读取 Rakefile / Cargo / Go 标记，观察真实 stat 顺序。
- SPM 301 个合法源文件、一个超出 512 KB 文件、隐藏/排除目录：结果恰好原顺序前 300 个合法文件，录制的 stat 足够离线重放预算。
- Generic 在已 await 的真实目录读取后发生取消，保留 AbortError 名称及原因；原取消测试文件另有真实 DFS 在途中取消的保留覆盖。

未发现本切片新增 P1/P2。宽 catch 的历史文件不可读/解析失败容错保持原行为；录制/重放遇到无法提供的输入时，完整性错误由统一 reader 锁存，调用会话必须执行 `assertComplete()` 才能判定完整。本切片测试明确执行该终态检查；整条 ProjectContext 的 factory、捕获漂移、缺口与离线重放门禁由主代理集成验证，不以本切片测试代替。
