# Frozen CodeGraph 生产 WIP 只读复核

范围：`resources/codegraph/frozen-io.mjs`、`project-analysis.mjs`、`worker.mjs`、`src/infrastructure/analysis/CodeGraphProcess.ts`，并追踪实际 `CapturedCodeGraphCalls` 与 `CodeGraphGitInput` 消费者以确认错误会否成为可用事实。根任务正在并行修改；本报告记录被复核版本及探针结果，不作为最终验收。未改产品/测试，未 build/commit。

**阻断 P1：default import 可被确定绑定到错误的命名导出。** 两文件公开 SDK 探针中，dep.ts 首行 `export function decoy(){}`，下一行 `export default function actual(){}`；use.ts 默认导入 invoke 并调用。SDK 1.6.0 返回 decoy，`resolvedBy='import'`、`confidence=0.9`、errors 空。安装包 `resolution/import-resolver.js:106` 的 getFileExportIndex 将第一个 exported function/class 作为 defaultFnClass。

当前消费者 `CapturedCodeGraphCalls.ts:104` 起接受 import 策略与单一 target，`importedBinding` 也接受 default binding；没有核对该 target 是否为实际 default declaration。因此这不是“SDK 内部有启发式但未消费”，而是新调用链会把候选升级为确定 `resolvedTarget`。最小修复边界是在同文本 module syntax 中证明 default 对应声明；无法唯一证明则保留未解析，不能改为选首个导出。根任务已确认修复。证据：[default-import.json](review-probes/default-import.json)、[可复跑脚本](review-probes/default-import.mjs)。

**P2：写方式 open 绕过 runtime 只读检查。** 复核到根任务已补普通 callback 读取和专门 write 方法守卫后，使用真实 `installFrozenIO` 的独立 child 对两个自建假 runtime 文件分别调用 `fs.openSync(file,'w')` 和 `await fs.promises.open(file,'w')`。两文件都被实际截断为空，finish 返回 requests/used 空且没有 failure。open 被放在 read wrapper；runtime 路径在 `real(file)` 分支提前调用真实实现，截断发生在任何后续 writeSync 守卫之前。

此处是已声明只读边界的缺口，不宣称当前 SDK 已通过该路径损坏真实资产。本轮只操作临时假文件。需在放行 open 前处理字符串及 numeric 写标志，并覆盖同步、promise 与 callback 入口。根任务已确认修复。对照：`fs.writeFile(input, callback)` 已因内部 callback open 守卫被拒，输入保持 ORIGINAL，未将此已修路径重复报错。证据：[frozen-write-boundary.json](review-probes/frozen-write-boundary.json)、[可复跑脚本](review-probes/frozen-write-boundary.mjs)。

两项在最初审查时交根任务修复；下方追加的独立复验已确认原反例被修复。根任务仍负责最终整体检查。

**其余本轮检查结论：未再确认阻断 P1/P2。**

- frozen IO 缺记录通过 need 进入持久 requests，existsSync 只把已捕获 ENOENT/ENOTDIR 变为 false。未捕获错误不是普通缺失。已捕获其它 I/O 错误同时写 failure；`project-analysis.mjs:58` 起先检查 failure，再 requests，再执行错误，SDK catch 不会让这些状态变 ready。
- readFile 的 raw Buffer 返回副本，UTF-8 字符串不可变；目录项是新投影；项目 stat/realpath 来自快照。mtime 固定零是明确的 SDK 适配策略，本链每轮新图且用 indexFiles，不依赖旧图 mtime 增量判断。
- snapshot 支持文件通过 needs-input 返回宿主，由当前 reader 补齐；`fulfill` 先限制在绑定 roots、排除 runtime，再调用 reader。Replay 缺记录会经 assertComplete 传播，不能被 ENOENT 分支吞掉。`CodeGraphGitInput` 限定实际只读命令并经 readConfiguration 记录；worker 只重放 Git 结果，没有 active 状态下执行命令的兜底。
- 每轮实际项目图有独立物理根，正常路径/SDK 抛错均尝试 close 图，finish 清掉 active 后删除私有 viewRoot。失败清理会传播成 worker failure，实际 withCodeGraphAnalysis 消费者会 retire worker；没有发现已知项目异常后继续发布 ready 的路径。
- project 和 extract 共用父进程串行 tail；每请求有独立 validator 和完整 input JSON hash，worker 顺序处理并等待 IPC send 完成。关闭先停止接单并排空已接受请求；owner/request 取消和超时走 fail + 强制关闭，实际退出后父进程删除 session 目录。未在本轮重复已有生命周期大套件，也不声称新增了完整竞态覆盖。
- workerHash 加 projectWorkerHash 将新增两个 leaf 纳入身份校验；新图隔离了 SDK 的项目配置/失败引用缓存。允许真实 IO 的范围仍是 runtime 资产和私有索引数据，不能把这种读集适配称为 OS 安全沙箱。

静态注意而非已证缺陷：当前 caller 文件记录只检查 ambiguous，target 则另核对内容 hash；若未来支持更复杂的文件别名/软链捕获，建议用真实复现进一步检查 caller record hash 与原 facts 的一致性。本轮未把这个尚未复现的假设计为阻断问题，也未扩展实现。

验证仅包含上述两个窄探针和源码审查，均无产品编辑。探针子进程及临时文件已关闭/删除；`git diff --check` 通过。根任务并行的 WIP 仍在，最终修复状态应以其正式回归和总体验证为准。

## 修复后独立复验

复用原两个脚本与原 fixture，没有改产品或正式测试，也没有 build。默认导入脚本增加当前 Core 源码的 public session/capture 调用；仅通过已有 Vite 在内存中转译源码，缓存位于临时目录，未生成产品 dist。

- **P1 原反例通过。** SDK 1.6.0 原入口仍返回 `.9/import → decoy`。当前 Core 的实际项目分析共执行 15 次请求，最终 ready 结果也确实包含这条 SDK decoy binding；随后真实 Core 投影返回 errors=[]，invoke 保持 unresolved，未产生确定 decoy 边。这验证了生产拒绝 gate 实际消费该候选，并非探针因未走项目分析而假绿。证据：[default-import-core-recheck.json](review-probes/default-import-core-recheck.json)。
- **P2 原反例及同族 flags 通过。** 原同步 open('w')、promise open('w') 与 callback input write 均报 CODEGRAPH_INPUT_UNSUPPORTED、留下 failure，假文件保持 ORIGINAL。补充同步、promise、callback 的 numeric O_WRONLY/O_RDWR + O_TRUNC 三项也全部被拒且文件未变，共 6 项。证据：[frozen-write-boundary.json](review-probes/frozen-write-boundary.json)。最初 RED JSON/log 已另存 `.red`，未覆盖掉反例历史。

remaining unknown 的实际触发情况：

- default decoy 是本轮公开 SDK 真正触发的行为，Core 已拒绝错误候选；SDK 本体行为未被改写。
- write-open 是对实际生产 IO leaf 的直接边界探针；没有证据表明当前 SDK 正常分析会尝试写 runtime 资产，不把它说成已有用户数据损坏。
- 先前实际 SDK 审计需要的 7 种项目 fs 读取和 Git 根探测均有真实消费证据。当前小工程没有触发未支持的 callback 项目读取、FileHandle、watcher、其它 Git 命令或原生任意路径读取；未覆盖不等于已发现当前阻断。
- caller hash 与复杂软链混代的旧备注仍是未复现观察；本次未新增为缺陷。对未证明的 barrel/匿名 default 保留 unresolved 是当前显式边界，本轮没有进一步扩大语义覆盖。

就已报告的两个问题，原反例已关闭；本次未确认新的阻断 P1/P2。该结论不替代根任务全量验证，也不把 Node 读集视图描述为 OS 隔离。
