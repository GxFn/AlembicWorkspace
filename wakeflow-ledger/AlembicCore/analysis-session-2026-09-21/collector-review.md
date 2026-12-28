# R1 legacy Plan collector 整批会话接入

本项只修改 Core `src/service/plan/facts/collectProjectContext.ts` 与现有 `test/PlanFactsProjectContextErrors.test.ts`。未修改 ProjectContextService、analysis 实现、EndToEnd 测试或外层仓库；未 build、运行全量门禁或提交。主线程负责会话实现、整体验证及提交。

`collectPlanProjectContext` 的公开两参数签名保持原样。在入口使用主线程提供的 `withProjectContextSession`，将原收集主体保留为私有函数，唯一执行入口 `push` 从全局 Capabilities 改成回调提供的 executor。原 scope/hints 选择、目录扫描、module seeds、查询顺序、错误整形和输出构造均未改写。

真实回归只用 Parser.parse spy 计数，继续执行真实临时源码读取、tree-sitter、module/map/layers 组合和最终投影。同一 collector 批次包含 space/repo/map/module/module-layers 查询；修改前同一文件实际解析 5 次，修改后 1 次。下一批先改写源码，确认重新解析 1 次并输出新的 class；首批已返回事实保持原值。

| 阶段 | 结果 | 证据 |
| --- | --- | --- |
| 基线 | 现有 2 项通过 | `collector-baseline.log` |
| RED | 新回归 1 项失败，期望解析 1 次、实际 5 次；原 2 项通过 | `collector-red.log` |
| GREEN | 3 项通过；错误/不支持语言的原断言未调整 | `collector-green.log` |
| 定向 TypeScript | 2 个改动文件 no-emit options/syntactic/semantic diagnostics 为 0 | `collector-scoped-types.log` |
| Biome / diff | `biome check` 两文件、`git diff --check -- <两文件>` 通过 | 终端记录 |

测试命令（cwd Core、Node 22.23.2）：

```sh
node node_modules/vitest/vitest.mjs run test/PlanFactsProjectContextErrors.test.ts
```

两轮自审：

- 范围/契约：仅消费已有真实 AST 会话；无新的公共配置参数、无假事实、无外层接线变化。产品 diff 为新增入口包装和私有 helper 参数，以及替换唯一 executor。
- 正确性/维护：所有批次查询进入同一回调，异常/退出清理由会话拥有者处理；原 fatal AST warning 与 unsupported-language 分类仍通过。下一批读取新内容的回归防止误变为全局缓存。本范围未发现未处理的 P1/P2。

边界：本项只复用源码读取和提取结果，不实现或宣称目录、manifest、import 存在性及 scope/config 的完整冻结输入闭包。下一步由主线程完成相关宿主接线与整体门禁。

无提交理由：本项按分工留给主线程独立 review 后统一提交。
