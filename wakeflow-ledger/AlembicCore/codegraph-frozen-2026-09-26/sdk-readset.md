# CodeGraph 同步源码读集与离线视图探针

**本版、本 fixture 的接入缝隙已验证可行：在隔离 child 加载 SDK 前观察标准 fs 读取，可记录 SDK 吞掉的真实 ENOENT；将这些明确观测值用于项目路径的只读内存视图，public `init → indexFiles → reinitializeResolver → resolveReferences` 在真实源码删除后仍得到相同 alias targets。** 未知输入必须锁存，不能把它改成 ENOENT 或 false；本轮反例证明仅依赖 SDK 抛错会漏掉缺口。

固定已安装 CodeGraph `1.6.0`、Node `22.23.2`，WASM child 使用 `--max-old-space-size=512 --liftoff-only`。本轮仅 **1 个 fixture**：3 个 TS 文件、2 个配置文件。没有修改产品、测试、SDK 或全局环境，没有 build/commit，没有新增语言/框架测试；没有延伸上一轮权限模型矩阵。所有项目文件和标记都位于自建临时目录，结束已清理。

fixture 内容完整保存在 [result.json](sdk-readset/result.json) 的 summary.files：

- use.ts 从 `./dep` 导入 `target as relativeAlias`，从 `@chosen` 导入 `target as configAlias`；同一个 caller 调用两者。
- tsconfig.json 的 extends 为 `["./missing-base.json", "./config/base.json"]`；第一项真实不存在，第二项把 `@chosen` 指向 chosen.ts。
- 预期两条 calls 分别指向 dep.ts 与 chosen.ts；成功读取与失败读取都来自真实临时文件系统，审计不伪造任何内容或错误。

**审计结果。** 在 require SDK 之前包裹标准 `node:fs` 的同步读取与 `node:fs/promises` 读取；同步调用原样返回真实对象或重抛同一个错误，promise 调用返回原 promise，只附加结算观察。记录留在 child 内存中；输出前恢复函数。仅保存项目路径读集，SDK/runtime 资产和私有 `.codegraph` 数据单独计数并排除。读取结果保留实际字符串/bytes、stat 属性、目录项、realpath 和错误字段，摘要另存 hash，不写回输入。

| 本 fixture 实际调用的项目读取 API | 次数 |
| --- | ---: |
| fs.readFileSync | 78 |
| fs.existsSync | 41 |
| fs.readdirSync | 16 |
| fs.realpathSync | 102 |
| fs.statSync | 11 |
| fs/promises.stat | 3 |
| fs/promises.readFile | 3 |
| 合计 | 254 |

其中 132 条结果为真实 ENOENT，40 条为 existsSync 正常返回 false。二者在记录中有不同 outcome，没有混为“读取失败”。missing-base.json 的 stat ENOENT 在 SDK `isFile()` catch 前被保存；后续框架清单、目录等缺失也留在读集。成功文件读取覆盖全部 3 个源码文件及 tsconfig.json、config/base.json；目录读取覆盖根和 config。项目外输入事件为 0。

输入写事件为 0；父进程独立核对 5 文件的原始 bytes SHA-256 前后一致、输入目录无新增条目。私有索引目录中的 mkdir/write/unlink 等属于 SDK 运行数据，已排除；SQLite 自身原生 IO 不属于这些 fs hooks，所以这里的“无输入写入”同时依赖前后文件与目录核对，不将 hooks 说成覆盖所有原生 IO。

**实际有一次子进程读取。** SDK 执行 `git rev-parse --show-toplevel`，cwd 为这个临时非 Git 工程，真实退出 status 128，stdout 空、stderr 为 Git 的非仓库错误。链路是平台包 `lib/dist/extraction/index.js:2191` 的 indexFileWithContent → `ensureDetectedFrameworks()`，`:1463` 在没有 file list 时执行 scanDirectory，`:997` 探测 Git 根。因此 public indexFiles 并非只读参数列出的几个文件，也不能声称它不执行子进程。

完整逐次事件、真实 outcome、排除计数和 Git 结果见 [result.json](sdk-readset/result.json)；[child.mjs](sdk-readset/child.mjs) 是审计实现，[run.mjs](sdk-readset/run.mjs) 是隔离和断言入口。这里证明了当前 7 个原语上的 caught ENOENT 可以保留，不是对整个 SDK、Node 内部 binding 或其它读 API 的全覆盖承诺。

**同 fixture 的离线正反结果。** 审计结束后，父进程删除全部 3 源码文件、2 配置文件及 config 目录；每次 replay 前清空旧 `.codegraph` 并断言项目目录为空。读集作为不可变数据装入新的 child，再在 require SDK 前安装项目视图。runtime 依赖和新 `.codegraph` 继续真实 IO；项目读取只有明确的已记录值，未知路径/操作抛 `READSET_UNKNOWN_INPUT` 并设置 sticky latch。不存在“未知就调用宿主 fs”的分支。

同一 api/path/options 若录入冲突结果，probe 拒绝形成确定视图。本 fixture 没有冲突。stat 和 Dirent 根据真实录入的属性/谓词重建供 SDK 消费；没有给缺记录编造 size、mtime、目录项或错误。SDK 所需的同步与异步接口均消费这份相同内存数据。

按根任务明确授权，唯一 Git 探测按已录入的 command/args/cwd/status/stdout/stderr 重放原失败结果；没有真实 exec 兜底，任何未知命令会锁存缺口。**这不是固定返回“非 Git”**：只有该次真实捕获的失败可以重放。生产应将明确只读的 Git 输入接到现有 reader.readConfiguration，或报告不支持。

| 验证 | 实际结果 |
| --- | --- |
| 完整读集，全部真实输入已删除 | completed=true、gaps=0；两条 calls 与审计结果逐字段相同，包括 source/target ID、line/column、metadata 与 targetFile |
| 删除唯一的 missing-base.json / fs.statSync / ENOENT 记录 | SDK 吞掉专用错误后仍算出两条相同 calls；外层 latch 记录该缺口，并返回 completed=false、READSET_INCOMPLETE |
| 重放期间子进程 | 固定 Git 失败只从内存重放 1 次，没有真正启动 Git |

这一反例刻意选“SDK 即使缺观测仍能算出同样答案”的输入：因此结果等价本身也不能取代读集完整性检查。`replay.mjs` 在 SDK 返回后先检查 sticky latch；只有完整才允许 completed，缺口结果仅作为 probe 诊断保留，没有被标为可用。证据见 [replay-result.json](sdk-readset/replay-result.json)、[replay.mjs](sdk-readset/replay.mjs)。

**可移植的最小职责选择。** 对本轮 TS/JS 链，异步宿主 reader 先采集原始输入与元信息，隔离 worker 中建立同步可读视图，能兼容 SDK 的同步 resolver；不需要修改 SDK 或把异步 fs 调用硬塞进同步 resolver。边界应持有 filesystem 观测和明确只读 Git 观测，退出时统一 assertComplete，并将未见过的输入单独归类为缺闭包，不能降成空 symbols/无依赖。

这个 probe 不是可直接发布的通用虚拟文件系统：没有覆盖 FileHandle 流式读取、任意 callback API、watcher、worker 池、native addon、SQLite 任意路径访问或所有框架。当前 fs hooks 必須在 SDK 模块加载之前安装，子进程生命周期隔离且方法退出恢复；外层主进程不改全局 fs。生产遇到新输入 API 应显式扩充类型化 reader/replay 契约或拒绝，而不是实时 fallback。目录/realpath、负向结果、Git 状态及配置不能被 source text cache 代替。

审计看到的源码 readFile 多数已请求 UTF-8 字符串；本 fixture 为 ASCII。要绑定原始无效 UTF-8/CRLF bytes，仍应由已有 source reader 的原始字节捕获负责，不能把本轮 UTF-8 返回值 hash 冒称所有输入的 raw-byte hash。stat 中设备号/inode 等仅作为临时真实结果复现材料，未建议扩入公共 certified DTO。

复现（Core 根；使用已就绪 Node 22.23.2）：

```sh
node ../wakeflow-ledger/AlembicCore/codegraph-frozen-2026-09-26/sdk-readset/run.mjs
```

该单次命令对同一 fixture 依次执行真实审计、完整离线重放、缺失负向观察重放，并保存 stdout/stderr/结果；最终输出 `offlineCompleted=true`、`aliasEdgesIdentical=true`、`missingNegativeRefused=true`、`sdkCaughtGap=true`。没有触碰真实项目索引。临时项目和读集控制文件均由 finally 清理，见 [cleanup.json](sdk-readset/cleanup.json)。
