# 冻结 CodeGraph 输入的宿主读取边界

本轮固定已安装 `@colbymchenry/codegraph@1.6.0`、Node `22.23.2`、WASM 路由。只读 SDK/Node 一手源码，运行 17 个隔离子进程和 17 条结果断言；所有越界目标均是探针自己创建的假 host-marker、假配置或假 SQLite 数据库。没有访问用户文件来验证越界，没有修改 SDK、产品、测试或全局环境，没有 build/commit。临时根已清理。完整证据：[results.json](sdk-boundary/results.json)、[checks.json](sdk-boundary/checks.json)、[cleanup.json](sdk-boundary/cleanup.json)。

**结论：Node 权限模型可以在本次公开 SDK 链上阻止普通 `node:fs` 越界读取，但不能单独证明“SDK 没有读到宿主数据”。** 公开 `init → indexFiles → reinitializeResolver → resolveReferences` 在受限子进程中实际可运行。absolute/越根 extends 与相对越根 re-export 访问可被阻止，SDK 却会捕获错误并正常返回；仅观察 promise、exitCode、IndexResult.success 或无 uncaught error 都不够。Node 没有稳定的公开“每次拒绝均回调且可锁存”API；native debug 可以补充固定版本证据，不能提升成通用安全承诺。

本次也真实验证了三个限制：允许目录内的相对和绝对软链都能读到目录外 marker；`node:sqlite` 能读 allowlist 外假数据库；当允许 worker 后，worker 显式使用 `execArgv: []` 能去掉权限并读 marker。默认继承 flags 的 worker 在本版本仍被拒，这与“所有 worker 自动安全”是不同结论。[Node 22.23.2 权限文档](https://nodejs.org/download/release/v22.23.2/docs/api/permissions.html)也明确将其定位为受信任代码的限制机制，说明 fs 以外通道、软链、文件描述符及 worker 的边界。

**已跑通的最小调用方式。** 父进程创建空的私有目录、先取得 canonical realpath，写入冻结的常规文件并预建 `.codegraph`。子进程入口为固定受信任代码，只通过包根加载 SDK，并传以下类别的 flags：

```text
--experimental-permission
--allow-fs-read=<canonical snapshot root>
--allow-fs-read=<approved, immutable SDK runtime root>
--allow-fs-write=<snapshot root>/.codegraph
--max-old-space-size=512
--liftoff-only
```

子进程环境显式设置 `CODEGRAPH_KERNEL=0`；不继承调用环境的 CODEGRAPH_*、NODE_OPTIONS、NODE_PATH 等可改变路由/预加载的字段。不加 `--allow-worker`、`--allow-child-process`、`--allow-addons` 或 `--allow-wasi`。使用显式 captured file list 调 `indexFiles`，不在这个受限模式中直接切换到依赖扫描/worker 的全量索引路径。本轮公开高层入口全部成功，未要求私有方法、fs monkeypatch 或 SDK 修改。

这里的 runtime root 需要是明确批准的依赖闭包，不能为了模块解析方便放行整个 home、Core 项目或系统临时目录。本机先仅放行 SDK 主包和平台包两个叶目录，SDK 加载会对包根末尾斜杠做 5 次被拒探测，随后仍可加载；改为两包所在的受控共同 runtime 目录后，正常样例的 native denial 数为 0（fixture `runtime-root-grant`）。该现象说明“任何 debug 拒绝都立即视为项目缺闭包”会有误报；生产若使用 native 观察，应该先在精确 runtime 布局上建立无意外拒绝的启动基线，而不是静默忽略所有包路径拒绝。

`--experimental-permission` 在本轮 Node 22.23.2 可用；较新的文档也称其 `--permission`。22.5 文档仍将模型标为实验性，只有 `permission.has` 查询入口。**没有在 22.5 可执行文件上运行本轮 SDK/SQLite 链，不能把本次结果宣称为所有 22.5+ 版本均验证通过。** 若产品保留 22.5 最低版本，应按实际版本做启动能力检查和同样的 marker 自检，不能只根据版本数字推定。[22.5 文档](https://nodejs.org/download/release/v22.5.0/docs/api/permissions.html#permission-model)

**实际拒绝与吞错结果。** 每个 SDK 工程只有 a.ts、b.ts、use.ts，host 位于该工程 snapshot 的兄弟目录。a/b 各自声明 target，use 的 import 使用 alias；host 配置或 barrel 将 alias 引到 b.ts，借此观察是否消费了 host 输入。

| 场景 | 无权限模型 control | 限定权限后 | 可得结论 |
| --- | --- | --- | --- |
| snapshot 内 `./a` 导入 | calls → a.ts | 相同结果、index success | 正常公开 SDK 链可运行 |
| tsconfig `extends` 为假 host 的绝对路径 | calls → b.ts | 无该 calls；3 条 host native 拒绝；index success、exit 0 | 普通越界配置访问被挡，但 SDK 不将它向调用方抛出 |
| `extends: '../host/base.json'` | calls → b.ts | 同上 | 越根相对 extends 也会实际影响解析 |
| `import ... from '../host/bridge'`，host barrel re-export 回 snapshot/b | calls → b.ts | 无该 calls；9 条 host native 拒绝；index success、exit 0 | resolver 会越根追踪 barrel；不能仅检查索引 file list |
| 源码直接绝对 import 假 host/bridge | 没有 calls，也没有验证出 host 读取 | 仍没有 calls、没有 host 拒绝 | 此用例是未解析能力，不算“权限成功挡住实际读取”的证据 |
| `extends: './linked-base.json'`，link 指向假 host/base.json | calls → b.ts | **仍 calls → b.ts** | 软链使目录 allowlist 失去预期边界。另一次扫描的拒绝/“broken symlink”日志没有阻止后续 aliases 读取 |

普通 fs primitive 的同步 read/stat/exists/write、promise read、callback read 都返回 `ERR_ACCESS_DENIED`，错误含 permission/resource。探针将错误全部捕获后正常退出，没有触发 uncaughtExceptionMonitor/unhandledRejection，也没有默认拒绝审计输出。不存在可通过这些全局异常事件可靠补齐的吞错锁存。

SDK 对 extends 的细节尤其重要：`resolveExtendsTarget` 的 `isFile()` 把 `statSync` 错误直接变成 false；结果只写“unresolved extends”的 debug 信息。真实 result 与 SDK logger 都没有 `ERR_ACCESS_DENIED` 或 Node 的 restricted 消息。相对 import 的 `fileExists` 分支会记带 restricted 文案的 debug，但返回 false 继续解析。因此“接 Logger 并扫描 ERR_ACCESS_DENIED”不是完整方案。

**native debug 能做什么。** 固定 Node 22.23.2，仅在子进程设置 `NODE_DEBUG_NATIVE=permission_model` 后，native fs permission lookup 会向 stderr 写 `Access false to <path>`。本轮即使 JS/SDK 捕获异常，原始 6 次 primitive 拒绝仍全部被记录；absolute/relative extends 的拒绝也留在 stderr。来源是 Node 官方 `src/permission/fs_permission.cc:47` 的查表分支，`src/debug_utils.h:40` 与 `src/debug_utils.cc:61` 定义 debug 类别和环境读取。它不需要 deep-import Node/SDK，也不需要覆盖 fs 方法。[fs_permission.cc](https://github.com/nodejs/node/blob/v22.23.2/src/permission/fs_permission.cc#L47)、[debug_utils.h](https://github.com/nodejs/node/blob/v22.23.2/src/debug_utils.h#L40)

但这不是稳定审计协议：

- 本轮日志打印的是 `false/true`，不能按源码格式串猜成 `0/1`。版本、编译构建与输出格式需要绑定并做能力自检。
- `process.permission.has('fs.read', marker)` 没做 I/O，也产生完全相同的 `Access false` 行。它表示权限决策，不是“文件确实被尝试读取”的结构化事件。保守失败可以接受此误报，不能据此精确重建 read-set。
- 缺少稳定的 operation/scope/record framing；路径可含换行，正常包解析也可能探测被拒路径；不能用简单逐行 grep 当通用 IPC 契约。
- 必须在响应接收后继续等子进程退出与 stderr 排空，才能拒绝尚未发布的整个结果；不得先认证再异步看日志。超时、缓冲截断或无法解析应保持未知/失败，而非默认通过。
- 软链、SQLite、继承的现有文件描述符等可能成功访问，根本没有 fs denial 可锁存。没有 Access false 不证明没越界。

因此它适合本版本受信任 SDK 路径上的额外诊断/保守拒绝证据；**不建议把它作为跨任意 Node 22.5+ 版本的唯一完整性接口**。公开 `process.permission` 的 runtime API 只有 `has`；Node 的 `CreateAccessDeniedError/ThrowAccessDenied/AsyncThrowAccessDenied` 创建并抛出或 reject 错误，没有提供应用可订阅的通用审计事件。[permission.cc](https://github.com/nodejs/node/blob/v22.23.2/src/permission/permission.cc#L117)、[process permission API](https://github.com/nodejs/node/blob/v22.23.2/lib/internal/process/permission.js#L12)

**SDK 配置/文件边界（有限静态审查，不是全框架审计）。** 下列路径相对已安装平台包 `lib/dist`：

| 入口 | 实际边界 | 精确代码位置 |
| --- | --- | --- |
| tsconfig/jsconfig/tsconfig.base | extends 可为 absolute、`../`；包名 extends 向祖先目录查 node_modules；递归上限 32。stat/read 失败可回退为缺失 | `resolution/path-aliases.js:127`、`:169`、`:231` |
| relative source import | `path.resolve(fromDir, specifier)` 后生成相对 projectRoot 的路径，可能含 `../`；依次查扩展/index，随后读 re-export 原文 | `resolution/import-resolver.js:379`；`resolution/index.js:543`、`:670` |
| aliases baseUrl/paths | 应用配置候选后做 fileExists，不能因原 import 没有 `..` 就判定在根内 | `resolution/import-resolver.js:428` |
| workspace package 配置 | package.json workspaces、pnpm-workspace.yaml、成员目录和 package.json；另有 ohpm file: 依赖 | `resolution/workspace-packages.js:75`、`:255`、`:314`、`:336` |
| 索引 source file | lexical 路径检查后使用 realpath；indexing 显式允许 symlink escape。不能保留原仓库 symlink 让 SDK 自行读取 | `utils.js:150`；`extraction/index.js:2098` |
| 索引数据路径 | DB 路径由 projectRoot 内 `.codegraph` 计算；CODEGRAPH_DIR 仅接受单个目录名，但环境必须固定 | `directory.js:86`、`:128`、`:713` |

这组代码意味着物化前至少要做到：来源 paths 与真实 bytes 来自同一冻结读取会话；写出常规文件而非指向原仓库的软链；canonical snapshot/runtime 根及路径映射明确；对会逃离闭包的 extends/baseUrl/paths、source import/re-export、workspace file 路径建立明确的拒绝或捕获映射，不能让 unknown 缺记录与已记录不存在混为一谈。runtime 中必要链接也应确认目标仍在批准依赖闭包。配置里未经映射的绝对宿主路径不能原样放行。

对于本版受信任 SDK 的有限 TS/JS 切片，最小方案是“冻结闭包预检 + 常规文件物化 + 受限 Node 子进程 + 未预期拒绝整次失效”。这能防已观察到的普通 fs 回读，保留真实 public SDK parser/resolver。若要求对任意第三方代码、任意原生模块和所有文件访问通道都禁止宿主读取，则需宿主提供 OS 级隔离，或上游提供可注入且可观察的 reader；**本轮没有实现或验证那一级保证，OS tmp 也不提供它**。不要为补此缺口而给进程广泛授权 `/`、home、workspace、`/var`，或允许 worker/addon 后仍沿用原来的隔离声明。

复现（从 Core 根，用本机已就绪 Node 22.23.2 执行）：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/sdk-boundary/run.mjs
node ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/sdk-boundary/analyze.mjs
```

`run.mjs` 每例都创建全新的假 host/snapshot，给 child 20 秒上限，最后清理总临时根并断言父环境未变；每例 stdout/stderr 已脱敏落盘。最终 17 例的 SDK 路径均使用公开 `indexFiles`。调查中间也通过根导出的 `QueryBuilder.storeFileBundle` 做过新空图对照，原结果单独保留在 `results.public-store-comparison.json`；canonical 根已使正式高层入口可用，**它不是建议新增的产品替代索引协议**。初版 probe 的环境对象比较因对象原型差异失败，改成比较 entries；该 harness 失败不计为 Node/SDK 缺陷。

没有安装其它 Node 版本、运行大型索引或全套框架测试；已验证和仅静态观察的边界如上。Node 官方资料与本轮探针结果一致的部分才进入结论，未把官方限制声明当作实际运行结果的替代。
