# CodeGraph 输入桥与宿主目录范围收尾

完成日期：2026-10-01。延续 2026-09-29 已获用户确认的主线开发；网络中断后读取保存的检查日志和实际 Git 状态继续，没有从头重做或扩大到 Agent/发布链修改。

## 完成结论

捕获分析不再为补齐输入反复销毁并重建整个 SDK 图。父端通过原 Recording/Replay reader 按需提供真实单项输入，子进程继续当前图。Record 与离线 Replay 仍各自独立构图，公开 DTO、调用点 ref、排序、错误锁存和真实源码校验保留。

外层验证发现的两个宿主问题也已闭合：runtime/dataRoot 与 sourceRoot 重叠时，不再扫描动态临时图；认证产物位于源码根内时，不再被下一次捕获收为源码，也不会因为自己的发布而立即报告输入或 Git revision 漂移。真实源码修改仍会被检测。Main/Plugin 使用同一份私有目录声明装配 SDK、目录发现、inventory 与 Git 状态范围。

## 提交与工作树

| 仓库 | 本轮提交 | 最终状态 |
| --- | --- | --- |
| Core | `6721f8e` 输入桥；`dd1ea8c` runtime/Replay 目录视图；`5067486` 私有目录与 Git 范围；`063adf2` 通用目录发现视图 | main，干净 |
| Main | `9c6092f` 认证存储接线与真实回归 | main，干净 |
| Plugin | `2e6e917` 私有状态接线、策略版本和消费回归 | main，干净 |

完整 hash 见 [final-state.json](final-state.json)。Core 先实现、验证、提交，再接外层。没有推送、发布、改 vendor 指针、提交 dist 或刷新用户安装的插件缓存。ledger 不提交，原因是这里属于 workspace 协作记录，产品提交已在各自仓库完成。

## 文件与职责

| 层 | 当前职责 |
| --- | --- |
| `CodeGraphProcess` / `CodeGraphInputChannel` | 子进程、串行请求、双向输入帧、序号、剩余计算时间、取消和等待真实退出 |
| `resources/codegraph/input-bridge.mjs` / `frozen-io.mjs` | 子进程同步输入桥及固定 SDK IO 适配；未捕获不能冒充 ENOENT |
| `CapturedCodeGraphCalls` | 原始源码清单准备、同 reader 输入回读、实际 SDK 结果到现有引用的投影 |
| `ProjectInputScope` | 私有目录归一化与唯一 Git literal exclude/environment 转译 |
| `ProjectInputView` | 记录并重绑目录发现策略，在 raw reader 外投影；统一替代旧 `CodeGraphInputView` |
| `ProjectSourceReader` / `ProjectInputSnapshot` | 底层事实、reader 身份、信号、真实正负输入、取消后迟到错误和新鲜度验证 |
| `NodeProjectContextFoundationHostPorts` | 首次查询前装配发现视图；捕获、独立重放与输入重观测共享端口 |
| Main / Plugin adapters | 来源校验、固定宿主目录准备、同一策略接线；Plugin 按产物策略版本选择 live revision 语义 |

删除/替换证据：`src/`、`resources/`、`test/` 扫描中没有旧 `needs-input` 分支、`readCodeGraphInputView` 或旧模块引用；新入口由实际 ProjectContext 与 Foundation 消费，Core 全量和两宿主链路均验证。没有删除仍在使用的 AST/grammar、SourceGraph、repository、Guard 或工作流能力。

## 验证结果

| 验证 | 结果与记录 |
| --- | --- |
| Core `npm run check` | **2515 PASS，1 原有 SKIP**；199 文件通过、1 跳过；build、边界、预算、Biome、smoke 与 retired-symbol gates 均通过。[日志](core-discovery-check.log) |
| Main `npm run build:self` + 既有 adapter 测试 | **22 PASS**；改动文件 Biome、repo/core import 边界通过。[日志](main-private-consumer-final.log) |
| Plugin TypeScript build + `npm run check` | 通过，包含导入/仓库/分层/跨壳与共享资产门禁。[日志](plugin-static-check.log) |
| Plugin Graph、loaded entrypoint、build session、MCP error 测试 | **73 PASS**。[日志](plugin-private-consumer.log) |
| Plugin `verify:codex-runtime-package` | 真正 `npm-install`；入口、SDK symbols、file-flow、frozen project 全通过，没有走网络失败的离线替代。[日志](plugin-isolated-package-final.log) |
| Plugin smoke / plugin / distribution | 安装、启动、stdio、stdio CodeGraph 与分发检查全部通过。[日志](plugin-smoke-final.log) |
| prepare + runtime pack freshness | source、提交、dist、准备包和入口 hash 一致。[日志](plugin-pack-freshness-final.log) |
| 独立故障/兼容检查 | 传输生产模块 14 项、输入生命周期 2 项、Git/view 8 项、目录 facade 4 组、真实旧 Plugin policy 4 项通过；详见各审查报告 |

Core 四个要求保留的边界测试均包含在全量检查内。仓库当前没有 `verify:codex-session` npm script，本轮没有临时造一个同名门禁；真实 loaded entrypoint、build session、stdio smoke 和安装包链提供当前会话接入证据。

正式测试文件没有新增：在原 CodeGraph/InputSnapshot/Foundation/Main/Plugin 测试内扩充关键断言。Main 的旧“失败后 context 目录不存在”断言改为“同一 readiness 错误且固定认证目录为空”；固定目录现在为稳定捕获输入而预建，不得把空目录当成已发布产物。该测试仍禁止写出任何认证产物或收据。

## 真实问题与修复证据

- 旧参考源码 `991b1f6` 与新单图断言产生真实 RED：配置/别名用例曾调用 7 次项目构建，修复后每个 Record/Replay 视图各 1 次。首次 WIP 命令曾混入契约编辑，不计作基线 RED；正式 RED 来自只读 archive 参考副本。
- 输入桥补齐真实读结果，无整图重试、假文件缺失或缓存失败图；权限、Replay 缺口、断管、取消和迟到结果均有故障/终态证据。修复 Record/verify 的取消后迟到 IO 失败污染原 reader。
- Main/Plugin 先暴露 `.asd` 临时图目录漂移；修复 canonical runtime、目录子视图及 Git 排除策略。Git key/seed 都包含策略，路径键使用 `/`；四个宿主 PATHSPECS 开关不能覆盖显式 literal 语义。
- Plugin 连续捕获和发布后 freshness 的 RED 揭示真实存储位于 `context/certified-project-facts/v2`；进一步定位到 NodeDiscoverer 与 repo 文件计数。通用发现 facade 在 raw Recording/Replay 之外过滤，raw 父目录仍保留 v2 条目，file/stat/realpath/sourceFiles 不裁剪。
- 新策略在首次 repo/module 请求前建立，不依赖是否发生 imported file-flow。多根、控制根、软链接别名、取消后重试、删源迁移和旧无策略 snapshot 已独立验证。[目录复核](discovery-view-review.md)
- 旧 Plugin producer 实际生成的 `pcf-production-source-v1` artifact 未改写或重签，当前 live probe 仍使用原 unfiltered Git。新 `pcf-plugin-private-input-v1` 才启用新 revision 范围。[旧产物探针](legacy-plugin-policy-probe.json)

完整原始执行历史保留在 [checks.jsonl](checks.jsonl)。中间用于诊断的失败日志没有删除；最终绿色命令与上述表格一一对应。迁移测试曾将 root basename 从 project 改为 relocated，导致原有 root.label 身份改变；已改为只迁移父路径，不改原标签/hash 语义。

## 四组旧新差分

Node 22.23.2 / macOS arm64，固定 CodeGraph 1.6.0。旧源来自 archive `991b1f6`；最终源为 `063adf2`。每组都删除真实源码后独立 Replay，公开输出 hash 与旧版本相同。

| 输入 / 文件数 | 旧冷查询 ms | 新冷查询 ms | Record 建图次数 | 公开输出 |
| --- | ---: | ---: | --- | --- |
| relative / 256 | 1165.21 | 683.78 | 3 → 1 | 相同 |
| relative / 768 | 3526.24 | 1960.60 | 3 → 1 | 相同 |
| configured / 100 | 1172.99 | 341.80 | 8 → 1 | 相同 |
| configured / 300 | 3512.40 | 881.76 | 8 → 1 | 相同 |

Replay 仍各自运行一个新图。快照导出从 4/9 次降到 2 次。新输入闭包增加显式策略事实、减少失败路线的死探测，所以不要求旧新 snapshot hash 相同。这些是本地生成样例的单次结果，不代表生产吞吐或延迟保证。[数据](comparison.json)

## 接入与兼容边界

- 保持本地 `file:../AlembicCore` 开发链，当前 dist 已构建；Plugin 准备包固定 Core `063adf2` 与 Plugin `2e6e917`。实际安装缓存未更新，发布仍需独立流程。
- 宿主先校验真实来源，预建其已有 `.asd` 与认证存储固定根，再把规范化的同一 privateDirectories 数组传给 SDK session 与 Node ports，并加入 inventory。目录名与旧存储位置不迁移。
- 原始目录事实仍会记录；通用 `project-input-view` 与 SDK 额外 `codegraph-input-view` 是显式语义输入。Replay 使用旧记录重绑，freshness 重新读取物理事实，不能复制旧 hash 或套用新的 dataRoot 策略。
- 新 Main inventory policy 为 v2，Plugin 使用专有新版本标记；旧产物保留原协议，重新捕获才获得新行为。预建的空固定目录可在失败后保留，失败仍不发布产物。
- 源文件 2000、源码 32 MiB、公开查询预算不变。动态支持输入改为每图 262144 个去重请求，保留旧 64×4096 最大累计量，取消单轮限额；这不是旧两维准入的完全等价复制。SDK 计算 timeout 在宿主读取时暂停，恢复剩余时间，不逐次重置。

## 参考与遗留风险

本轮核对了固定 SDK 公共 facade、官方上游和腾讯本地 `5017e2b` 的实际队列/资产目录/实例池接线。[研究记录](sdk-options.md) 包含固定源码链接及未采用低层人工入库的理由。Git 范围使用官方 [pathspec](https://git-scm.com/docs/gitglossary#Documentation/gitglossary.txt-aiddefpathspecapathspec) 与 [status](https://git-scm.com/docs/git-status) 定义，并用真实 Git 探针验证。

没有遗留已确认的本轮 P1/P2。跨平台 extra pipe 只在 macOS arm64 实机执行；Windows/Linux 仍需平台运行证据。输入适配绑定 SDK 1.6.0，升级应重跑公开 API、支持输入及安装包回归；不能据 Node IO 适配声称拥有通用 OS sandbox。后续原目标内优先项是跨平台传输验证与继续逐文件审查其他分析消费者，不将这些未做工作宣称为已完成。
