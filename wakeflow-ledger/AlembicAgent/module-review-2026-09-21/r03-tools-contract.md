# R03：工具 kernel/catalog 合同

日期：2026-09-21。用户确认继续既有长期计划；基线 `d1646f0`，Agent main 干净。范围为 kernel 13 文件、catalog 4 文件，共 17 文件/2052 行；运行层与相邻 Main 只作真实消费链核对，必要的 Agent 内部接线随缺陷闭环处理。原始日志在 Agent `tmp/agent-tools-contract-review-2026-09-21/`。

## 顺序

1. 全文审阅并固定工具 schema、availability、runtime pipeline、公开合同和资源作用域基线。
2. 将共享的 manifest 类型归入 kernel；schema projection 类型归 schema 合同。保留旧 catalog 类型入口的重导出，并迁移 Agent 内部消费者，不修改相邻宿主导入。
3. 按真实调用链复现查询投影、动作集合、拒绝/取消/部分结果和引用边界问题，再做最小修复。两种 catalog 的运行期与静态目录职责保持独立。
4. 在现有测试 owner 中保留有效行为回归，不为文件数机械合并测试。对于无生产消费者的冗余，只在扫描、替代入口及测试证据齐备后删除。
5. 独立复查后冻结并运行完整 `npm run check`，核对公共类型、15 个公开出口和真实宿主消费；分组提交 main，回填逐文件台账。

## 边界

Manifest 的展示 surface 与实际调用 ToolSurface 不是同一集合；不能为消除相似类型而合并。类型依赖不等于运行时环；本轮收敛类型归属，不制造额外执行层。不删除现有 router/handler contract、adapter 或受保护兼容面，不改 Core 规则/数据库、不写 Main、Dashboard、Plugin，不创建分支/worktree，也不发真实模型、shell 或外部网络工具请求。

知识检索仍提示旧检查点且本题零直接匹配，不作为完成证明。上轮 Work 工具的内部输出校验故障未见修复依据；本轮保持源码/测试和本地台账证据，不伪造 Work 或 Guard 成功。

## 研究与实测决定

- 2026-09-21 核对 [ECMAScript JSON 序列化](https://tc39.es/ecma262/multipage/structured-data.html#sec-serializejsonproperty)：序列化会调用对象的 toJSON，故原对象字段过滤后直接把函数保留到输出，并不能保证实际 JSON 载体已清理。结果投影需产出无可执行钩子的自有数据，非普通 DTO 的处理必须可诊断。
- 对照 [Node 22 AbortSignal](https://nodejs.org/download/release/latest-v22.x/docs/api/globals.html#class-abortsignal) 的 aborted/reason 合同。Main `lib/sandbox/SandboxExecutor.ts` 的真实实现表明 exitCode 137 还可能来自输出配额强杀；单凭它不能确认超时。本轮只在信号给出 TimeoutError 时标 timeout，其余明确取消为 aborted，原因未知终止保留部分输出但标 error。
- 本地 TencentDB-Agent-Memory 当前 HEAD 为 `5017e2bb927c65bd8302af2d984b04db46303f1b`，不同于前轮研究的 `06414ac`。本次限定重读 MemoryCore `src/core/skill/skill-tools.ts` 的调用身份 closure，以及 MemoryProxy `src/injection/registry.ts` 与 `src/injection/adapters/interface.ts` 的注册/查询及协议职责；不声称该新版全仓审阅。继续采用“可信身份由执行上下文绑定、描述数据与执行器分开、协议边界各有 owner”，不复制另一套 Host/Tool 框架。腾讯代码仅只读，无服务或真实模型运行。
- 已确认 catalog 输入引用可在查询期间扩大动作权限、malformed allowlist 可在 schema 与执行之间产生分歧、队列后可用性回调取消仍能进入写 handler。三项均用真实 Agent/Router/Adapter 和内存宿主 port 复现，不执行真实写工具。
- ordinary output 的 null-prototype/toJSON/prototype-key 与共享 cache、diagnostics、trust 问题，以及已确认写回执因显示序列化失败被误判为失败，将在既有结果合同和 adapter 内闭环；不创建另一层执行框架。

## 测试整理原则

删除仅按文本枚举 `src/tools/index.ts` re-export 行的实现镜像断言；公开兼容由实际包加载的 15 出口/451 绑定签名烟测、严格宿主消费和本轮 15 个旧/新类型等价编译探针负责。保留旧路径回流扫描的独有约束，不为降低数量删掉权限、取消、部分写入或私有字段场景。普通结果测试归既有 tool-system owner，执行状态和调度继续归 tool-v2-contract；新缺陷沿实际入口参数化验证。

## 完成与验证

2026-09-21 已完成，提交 `7fe7c7a` 与 `5410711`，最终 HEAD `5410711c7db0724668dc1d9a46280fa244b3fb7b`。Agent main 干净，未 push，未改相邻产品或提交本workspace台账。

`npm run check` 退出0：72测试文件/1528测试通过；17条已有lint警告；类型、构建、边界、分层、15公开出口/451绑定、真实宿主消费、验证下限和退役符号门禁均通过。单独的15个旧/新类型等价编译退出0。Node22；凭据环境变量在全检命令中移除。日志及依赖快照在本批 Agent tmp 目录，摘要/hash归档到 `r03-final-verification.json`。

普通结果/guard测试已归tool-system；执行测试正式改名为tool-runtime-contract，旧文件不再存在，测试总文件数仍72。验证下限仅更新对应终端用例名称，不降低任何最小计数。

修复授权快照可被宿主改写、非法动作/枚举被放行、回调取消后仍执行、schema引用污染、异步端口迟到拒绝和兼容诊断异常。模型覆盖最终采用可选 apiModelId，由明确modelRef的Runtime提供；不在catalog拆分任意带冒号模型名。先前方案产生的裸模型兼容回归已单独1RED→5GREEN，并通过原探针复核。

结果方面修复 null原型/toJSON/prototype-key 的显示边界、循环/大详情覆盖已确认写回执、metadata跨调用污染和不完整信封误识别。终端原有部分输出保留，取消/明确超时/未知终止分别报告aborted/timeout/error，producer显式状态优先。首次可用性回调中的取消在context分配前生效，slot刷新后的取消在handler前生效。

17基线文件加新manifest共18个文件有全文结论，R04关联修改仍标局部审阅。低优先兼容发现另列于根审阅记录；本批没有借此删除旧公共 helper 或 child-call 合同。后续执行R04完整模块审阅。
