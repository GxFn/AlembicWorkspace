# 项目分析输入层改造：完成记录

本阶段完成 CodeGraph 接入前的项目输入记录、离线重放和宿主新鲜性检查。仍由原 AST producer 产出事实，本轮没有安装或激活 CodeGraph SDK。

## 主线提交

| 仓库 | 提交 | 完成范围 |
| --- | --- | --- |
| AlembicCore | `f27749a9e193eb238d5b8e96e54de675b8d2ff5d` | 九类发现器、九类查询统一读取协议；记录/重放/失败锁存；闭包与 source vector 绑定；新鲜性观察；取消和软链接兼容；偏好存储下沉；产品文档 |
| Alembic | `dada6e60360728ac60c3984defdff89e28043ff8` | 真实认证批次验证独立记录/重放视图及持久化闭包；已有 Node host port 自动接入，无新增生产包装层 |
| AlembicPlugin | `00d166854431c0d7c62a3b9eb1e9edaaf124a9bd` | 转发 `createInputCapture`；实时探测重读支持输入并构造实际 source vector；真实 Plan/Graph 回归 |

三个仓库均在 main 且工作区干净。Agent 的并行提交和未提交变更没有纳入本轮；未修改 vendor 指针、发布快照或已安装插件缓存，也未 push。

## 实现结果

- 核心读取协议只包含文件、目录、stat、realpath 和解析配置；记录/重放与 live 读取分离，普通查询仍保持实时语义。
- 源码清单与支持输入读集保持职责区分。清单字节预置，目录和缺失状态被显式记录；支持 manifest/config 变化也使认证版本失效。
- 记录与重放使用不同 reader 身份，重放实际重新计算。每个视图内复用源码及 AST，避免每个查询重复提取。
- 输入失败锁存不能被旧 fallback 吞成完整事实。正常不存在、未捕获、操作错误、取消各有明确处理；会话释放保留原来的 retryable capture drift 错误。
- 认证闭包只保存字节引用，复用既有 chunk 池。闭包、manifest 和 source vector 原子绑定；旧无闭包产物保留兼容。
- 新鲜性观察按同一读集重新读取；配置、空目录、已删除根均可识别，软链接别名不会误报。同一闭包 hash 只表示旧输入仍匹配，不表示新结果已重新认证。
- 偏好存储从发现模块分离到 infrastructure，保留既有 discovery 包入口；未放宽语法依赖门禁。
- 更新 [产品边界说明](../../../AlembicCore/docs/project-analysis-boundaries.md)。完整职责设计见 [integration-review.md](integration-review.md)。

## 验证

统一使用 Node 22.23.2。Root 独占构建；消费者检查期间 Core dist 未被重建。详细命令、工作目录、exit code 和时长见 [checks.jsonl](checks.jsonl)。

| 验证 | 结果 | 日志 |
| --- | --- | --- |
| Core `npm run check` | 2395 PASS、1 原有 SKIP；构建、包入口、分层、命名、consumer import、scope、预算、边界、lint 均通过 | [core-check-verified.log](core-check-verified.log) |
| Core reader 取消/结构专项 | 9 个真实 RED 修复；最终 53 PASS，已包含在全量中 | [reader-cancellation-review.md](reader-cancellation-review.md) |
| Main 认证适配器 | 15 PASS，含多仓、81 模块、持久化、源码删除后重开 | [main-input-green.log](main-input-green.log) |
| Plugin loaded Plan/Graph/runtime | 43 PASS，含 root+4 仓五消费链及空目录漂移/恢复 | [plugin-input-green.log](plugin-input-green.log) |
| Main / Plugin TypeScript no-emit | 均通过；使用已验证的 Core build | [main-types.log](main-types.log)、[plugin-types.log](plugin-types.log) |
| Main / Plugin repo boundary | 均通过 | [main-boundary.log](main-boundary.log)、[plugin-boundary.log](plugin-boundary.log) |
| Plugin `npm run build` | 通过，使用本地 Core `f27749a` | [plugin-build.log](plugin-build.log) |
| Plugin manifest / distribution | 均通过 | [plugin-manifest.log](plugin-manifest.log)、[plugin-distribution.log](plugin-distribution.log) |
| Plugin package/install/startup/stdio smoke | 全部通过；安装模拟仅在临时目录 | [plugin-smoke.log](plugin-smoke.log) |
| 三仓最终 diff check | 通过，工作区干净 | [final-state.json](final-state.json) |

仓库说明提到的 `verify:codex-session` 未在 package scripts 中提供，未伪称执行。此轮提供真实 loaded entrypoint 测试和打包后的 stdio 验证，没有将它们等同于真实 Codex 聊天会话验收。

## 自审与已修复问题

新增正式回归覆盖：manifest 临时改写时复用已捕获字节、支持 manifest 单独变更、串行捕获缓存隔离、序列化后删除源树的九类请求重放、输入缺口、目录漂移、取消、对象别名污染、结构损坏、opaque 配置字符串、对象枚举顺序及 source vector 兼容。独立审查发现的两个取消 P2 均已修复并进入全量。

初次组合检查发现的新文件命名和基础语法依赖门禁均已修复并完整重跑；未将失败检查改为跳过，也未扩大测试白名单。测试只增加一个输入协议模块测试文件，其余端到端验证整合进既有文件；旧边界测试全部保留。

## 后续接入与限制

1. 原任务已授权的下一阶段：按已有 SDK 实测记录接入 CodeGraph 字符串提取 backend，补齐 symbol/container/overload/import/export/call 语义映射，并绑定实际 engine/config 身份。
2. 同属原任务：宿主 worker 负责 CodeGraph 资源生命周期和取消，持久化放在 dataRoot；同时连接认证与实时图查询的生产方，避免只接入一条支路。
3. Core 保留 deterministic 数据协议和归一化，Main/Plugin 只作宿主装配。TencentDB 的 MCP 文本桥接不直接作为事实生产协议。
4. 自定义执行器或没有工厂的旧发现器仍需显式适配 reader；历史 artifact 不会被追认具有新保证。重放验证额外计算一遍请求矩阵，是此阶段的认证成本；SDK 阶段不得用跨 reader 的旧缓存伪造重放通过。
5. 新 SDK 的生产接入和真实 Codex 会话验收尚未完成。本轮完成的是可运行、已对接的项目输入层，不是整个 CodeGraph 迁移终点。
