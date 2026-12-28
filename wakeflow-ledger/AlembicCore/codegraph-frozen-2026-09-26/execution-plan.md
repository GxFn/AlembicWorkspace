# CodeGraph 冻结输入接入：本轮范围与实现决策

2026-09-26，直接承接用户确认继续的 CodeGraph 改造。主线基线见 `baseline.json`；不是旧 August Wakeflow demand，不修改其状态或发起跨窗口派单。

## 最小生产闭环

Foundation 已捕获源码清单及字节 → 同一 reader 的支持输入 → 私有 SDK `indexFiles` / `resolveReferences` → 现有 file-flow 的目标符号/ref → 原生认证重放与终态校验。Main、Plugin 已通过公开包入口装配原生会话，不再添加第二套 facade 或 SDK 依赖。SourceGraph live 索引、实时单文件 Graph、Agent 图端口不扩展为全项目解析。

## 分层与所有权

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 输入 | `ProjectInputSnapshot`、`ProjectSourceReader`、`CodeGraphGitInput` | 可选源码清单、别名重绑定、逐项支持输入、明确负读取、取消与终态校验 |
| SDK 进程 | `CodeGraphProcess`、`CodeGraphProjectContract`、三个 worker resources | 有界私有 IPC、身份、冻结同步输入、公开 SDK 解析、清理；不构造公共 refs |
| 会话接线 | `codeGraphSession`、`projectCallResolver`、`FileAnalysisSession` | 能力随 SDK backend 身份存在，reader/repo 缓存独立；不泄漏 reader 到旧 extractor controls |
| 语义投影 | `CapturedCodeGraphCalls`、`ModuleSyntaxCollector`、file-flow normalize | AST import 词法绑定与 SDK 候选核对、目标声明身份、default 防误连、稳定调用点 ref |
| 宿主 | 原 Main/Plugin Foundation producer | 已有 capture→artifact→reopen 入口消费新事实；保留 scope、预算和 owner 控制 |

## 为何选择同步读集适配

真实 SDK 会再次读取 tsconfig/extends/目录/Git。把已知文件复制到空目录会把“没有记录”变成 ENOENT；Node permission 的异常又可被 SDK 吞掉。因此先做 `sdk-readset` 实证，再在独立 child 安装固定 SDK 的同步读集适配。

每一轮仅消费不可变 snapshot。未知读取即标记 needs-input，整轮图销毁；Recording 经原 reader 获取真实事实，再新建图。Replay 缺事实立即锁存失败。固定 SDK 的 runtime 资源只读，数据库仅在自身 scratch 下可写。这是输入适配，不是 OS 沙箱，不能推广为任意第三方代码隔离。

## 兼容约束

- 快照版本仍为 V1；sourceFiles 缺省时旧 hash 不变；现有 blobs 池继续持有字节。
- 根别名只在运行期存在。旧 alias-keyed 记录保留 raw lookup 并提供 canonical lookup；冲突拒绝。
- readConfiguration 的 loader/options 为可选扩展，旧零参数 loader 仍可用；verify 传当前取消信号。
- SDK ID 仅内部配对。新目标只补原 to/targetRef，旧调用点 ID、排序、数量、预算不改。
- 只有明确 lexical import 及 SDK import 候选可参与连接。动态/全局猜测、type-only、遮蔽和碰撞拒绝；default 还要同文本导出证明。
- 当前单仓 2,000 个 JS/TS 文件、32 MiB、64 轮、每轮 4,096 支持输入上限。超限明确不可用，不裁剪后认证。
- 外部根、宿主绝对路径配置、不支持 IO 形态明确不可用；不新建自研通用 resolver。

## 证据和审查

- source-catalog-red/green：原 snapshot 没有清单，补入后通过。
- default-import-red/green：SDK 实际把 default 误连 decoy；Core 补 AST 核验后拒绝并保留正确 named/default 目标。
- 实际 Git + tsconfig extends/paths → 删除源树后重新跑 SDK → 相同关系；删掉 negative input 后 session 仍拒绝完成。
- 原有测试文件内增加边界回归并抽公共 fixture/capture helper，不新增重复测试文件。
- 三名子代理只做有界只读调查、真实 probe 和审查，未改产品、未 build；主线程唯一负责实现和构建。
- `input-boundary-review.md`、`worker-review.md`、`call-binding-independent-review.md` 是审查输入；最终结论和提交见 `review.md`。

## 顺序

完成 Core 自查、全量 check、提交；再验证 Main/Plugin 实际消费和必要测试接线。任何失败先分类为产品/fixture/环境，不以跳过断言换通过。主线本地提交，不推送、不变 vendor、不修改安装插件缓存。可恢复基线为上述三个 Git commits，已有旧源码参考位于 workspace 的 `.codex-reference`。
