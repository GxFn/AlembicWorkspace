# CodeGraph 冻结项目解析：交付审查

日期：2026-09-26。本轮直接主线开发，承接用户确认的 CodeGraph 接入与分层整理；没有操作旧 Wakeflow demand、派发其它产品窗口、推送或发布。

## 本轮完成范围

1. 原生 Foundation 明确声明本次 sourceFiles。源码字节仍走原 blob/reader，支持输入不反推为源码权限；旧无清单快照保持原 hash 规则。
2. 私有 SDK 进程通过公开 indexFiles/resolveReferences 解析同一 repo 的捕获清单。同步 FS/Git 读取来自冻结读集；unknown、ENOENT、读取错误相互区分。每轮 unknown 都销毁该轮图，补齐后重算。
3. file-flow 对真实 import binding、位置和无歧义目标建立跨文件 symbol ref。AST 只核对源码语义，不建立另一套通用模块 resolver。已知 SDK default-import decoy 不能成为确定目标。
4. reader/repo 独立缓存，Replay 独立重新运行 SDK；sourceFolder/root 导航按当前请求重新投影，调用位置 ref ID 保持不变。查询缓存命中仍报告消费的完整源码版本。
5. 配置 loader 接收当前验证取消信号；修复 runtime alias 和旧 V1 alias-keyed 快照的重绑定。真实 Git 取消、两种别名 RED 均已复验通过。
6. Main/Plugin 原生 capture→artifact→reopen 链已验证跨文件目标，包括 dataRoot 位于源码根内的场景。外层没有增加产品 adapter；只强化既有消费测试和 Plugin 安装包探针。

## 文件职责和精简

详见 [执行决策](execution-plan.md) 的分层表，以及 Core 随源码维护的 `docs/project-analysis-boundaries.md`。

- ProjectSourceReader 管输入；CodeGraphProcess 管 IPC/身份/取消；worker project-analysis 管 SDK 生命周期，frozen-io 管同步读集适配。
- CapturedCodeGraphCalls 负责捕获清单到既有 file-flow 的语义投影；内部能力随 backend 对象绑定，不新增公共 facade，不扩大旧 extractor controls。
- 沿用已有测试文件，提取共享 fixture/capture helper；没有删掉边界测试，也没有增加镜像实现式测试文件。
- 把生产 worker resources 纳入现有 Biome lint，避免资源代码游离于正常检查之外。

## 审查发现与处理

| 发现 | 证据 | 处理 |
| --- | --- | --- |
| SDK default import 错指向首个命名导出 | default-import-red.log、worker-review.md | 同文本 default 导出核验，错误候选保持 unresolved；正式及独立探针 GREEN |
| 写 flags 的 open 可截断 runtime 文件 | worker-review.md 中原 RED 与 6 种写 flags 实证 | 同步/promise/callback open 写 flags 在打开前拒绝，原文保留 |
| verify Git 未获得当前取消 signal | input-boundary-review.md | loader 可选 options 贯通；真实 SIGSTOP Git probe GREEN |
| 旧 alias-keyed 快照 canonical 读取失败 | input-reader-boundary-review.log | raw lookup 保留，加 canonical key；冲突拒绝；正式回归及独立 probe GREEN |
| controlRoot alias 在可移植重绑定时丢失 | input-control-root-alias.red.log | 保存或合并 control alias；公共 NodePorts probe GREEN |

三份独立审查均未留下已确认的阻断 P1/P2：
[输入](input-boundary-review.md)、[调用语义](call-binding-independent-review.md)、[worker](worker-review.md)。子代理仅只读调查/probe，主线程独占实现和构建。

## 验证证据

完整命令、退出码及日志见 `checks.jsonl`，未把 fixture 失败当作产品修复证据。

| 范围 | 命令/结果 |
| --- | --- |
| Core | `npm run check`：构建、公共 API/分层/消费入口/作用域/预算/命名/retired symbols、smoke、Biome 全通过；199 test files 通过，2,503 tests 通过，1 项原有跳过 |
| Core 最后测试补充 | 旧 alias 快照加入已有用例后，`vitest run test/ProjectInputSnapshot.test.ts`：56 PASS，单文件 Biome PASS；产品代码与全量 check 一致 |
| Core 专项 | CodeGraphProjectContext + ProjectInputSnapshot：97 PASS；另外 Foundation 的 71 项在 focused 运行中通过 |
| Main | `npm run build:self` PASS；ProjectContextCertifiedAdapters：22 PASS，含实际跨文件目标与嵌入数据目录 |
| Plugin | clean-dist、tsc、postbuild PASS；ProjectGraphTool、PluginCertifiedEmptyStartLoadedEntrypoint、ProjectContextBuildSession、HostNeutralMcpErrors：72 PASS |
| 独立输入/语义探针 | 2 个调用边界探针；3 个输入/真实 Git 取消探针；真实 default SDK 反例拒绝；6 种写 flags 拒绝，全部 GREEN |
| 隔离安装包 | `npm run verify:codex-runtime-package` PASS，真实 npm-install（无 offline fallback）；MCP entrypoint、SDK 单文件、跨文件捕获、删除源码后 replay、worker 清理均 PASS |
| 提交后产物 | 两宿主 postbuild、Plugin prepare:codex-runtime-package、check:runtime-pack-freshness -- --require-prepared 全部 PASS；Core/Main/Plugin 最终工作区干净 |

中间失败分类：新增测试最初使用 Buffer 对比 Uint8Array、断言消息包含 drift、篡改快照时包含 blob base64 计算 hash、在已锁存 reader 的同一 session 内局部捕获错误、Plugin 选择了 JSON not-applicable 行，均是测试设计问题，已修复断言/会话边界并重跑。没有改产品语义或跳过用例换绿色。

## 提交与下游接入

- Core：`a83c2698e76f4a157d6f004a3da9c7eac5168ae5`。
- Main：`25a3d524b4d572417da60ec7e6e42094063cb1b5`，仅消费测试。
- Plugin：`7a95b86f86f140e10e65d9ec9a8de23f35102b09`，消费测试及隔离安装包探针。
- 外层继续使用 workspace `@alembic/core: file:../AlembicCore`，通过原有 withCodeGraphProjectContextSession + NodeProjectContextFoundationHostPorts 接入；没有修改 exports、vendor 指针、release 快照或已安装插件缓存。
- 普通 live 文件查询没有 capture 清单时仍保持原有有界观察；SourceGraph SQLite 仍是 live 辅助索引。Agent 无产品修改。
- 三个产品仓库均在 main，本轮修改已提交；dist ignored，未提交。提交后刷新宿主构建 provenance；workspace 审查材料不由产品窗口代提交。

## 保留边界和下一步

- 同 repo 捕获清单的 import 调用目标已真实接入；没有宣称跨仓 callers、运行时动态分派或全部语言都已完成迁移。
- 固定 SDK 1.6 的同步读集适配不是 OS 沙箱。宿主绝对配置路径、不支持 IO/超出 accepted roots、超出文件/字节/补齐轮数限制均明确不可用。
- 无法证明的匿名/default barrel、动态 receiver、type-only、遮蔽及 SDK 节点碰撞保持 unresolved。SDK 本体 default 缺陷未修改。
- 下一步属于已授权 CodeGraph 改造方向：先复核大仓输入闭包成本、目标声明复用和候选检索索引，再决定 SDK 能力缺口的覆盖方式。正式跨仓反向索引需要单独明确消费语义，不能从现有 file-flow 命名推导为已实现需求。
