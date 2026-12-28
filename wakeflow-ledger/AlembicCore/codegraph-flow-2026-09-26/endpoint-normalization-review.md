# File-flow 调用端点归一化（2026-09-26）

本子任务只修改 `src/service/project-context/fileFlow/normalize.ts` 与现有 `test/ProjectContextFileFlow.test.ts`。没有编辑 contracts、AST、extract、SDK worker 或外层仓库，没有 build / commit。其它协作者的改动保留。主审开始 Core 全量 check 后，本子任务已停止产品修改和 dist 读取。

## 行为与证据边界

- 未知 receiver 不再 strip 名称后绑定同文件同名函数；真实词法 shadow 证据阻止参数、未知变量或 import 的错误全局绑定。
- caller 优先用真实 qualifiedName 与完整声明 range 匹配现有 SymbolSummary；无唯一声明时保留未解析理由，不取第一个短名匹配。
- 标准 file-symbols 当前并不产出所有 nested 声明。实际诊断确认例子的 symbols 只有 left/right/target，因此标准回归锁定 left.same/right.same 的真实 AST 名称、caller-unresolved 和无 outer ref。没有为了测试制造 nested symbol ref；SDK若返回真实 nested 声明则可以据位置唯一对应。
- 只有有真实 callerQualifiedName=<module> 与 callerRange 的 program owner 使用已有 fileRef；匿名或歧义 caller 不创建新 symbol。
- this 目标在新 syntax metadata 路径还需要 receiverType 与 callerClass 一致，区分类方法内普通函数的动态 this 与箭头函数继承的词法 this。旧语言插件没有新 syntax metadata 时保留已有兼容路径。
- 普通调用继续使用历史行级 range/ref。只有同一 relation ref 对应不同、具备真实列的 matchingRange 时，才升级该碰撞组的位置；没有使用 SDK node id 或序号造位置。测试同时验证旁边非碰撞调用仍使用 L3-L3 ref。
- RelationSummary 没有增加公共字段；未解析原因仍通过原 reason/unresolved 及 relation-ref metadata 表达。本文件仍是 file-scoped observation，不宣称全项目调用图。

## 实际验证

全部使用 `/tmp/alembic-flow-20260926.py` 和 Node 22，未构建。

| 日志 | 结果 |
| --- | --- |
| `endpoints-baseline.log` | 原文件 6 PASS。 |
| `endpoints-red.log` | 新增 5 个真实 ProjectContext public-entry 反例 RED，原 6 个仍通过。 |
| `endpoints-intermediate.log` | 接线途中 8 PASS / 3 FAIL，剩余依赖真实 AST 新字段。 |
| `endpoints-owner-diagnostic.log` | 只为核对实际符号表的有界诊断；确认标准入口没有 nested symbol，随后移除临时诊断并按主审确认修正测试预期。 |
| `endpoints-this-red.log` | 普通 nested function 的动态 this 被绑 class member，真实 RED。 |
| `endpoints-green-final.log` | 最终本文件 14 PASS（原 6 + 新增 8）。 |
| `endpoints-lint.log` | 两个文件 Biome check exit 0，无修复。 |
| `endpoints-diff.log` | 两个文件 git diff --check exit 0。 |

最终命令：

```sh
python3 /tmp/alembic-flow-20260926.py endpoints-green-final node node_modules/vitest/vitest.mjs run test/ProjectContextFileFlow.test.ts
```

主审另行报告 SDK + EndToEnd 共 57 PASS，并负责最终 Core check/build；这些不是本子任务自行运行的证据。

## 冻结后移交的静态接点

AST 协作者最后追加 parenthesized callee 支持，保留原 calleeExpression，同时提供真实 binding QName/range。当前 normalizer 在检查这些正面绑定证据前，以 expression.includes('(') 拒绝表达式，因此 `(helper)()` 可能仍被降为 receiver-unresolved，即使 helper 是已证明的本地绑定。这一接点已在主审开始 full check 后立即报告；遵守冻结要求，没有再修改产品或运行消费者 probe。建议主审核对实际 public 入口，再把未知表达式判断置于正面绑定证明之后，非空未知 receiver 仍先拒绝。不得把这条写成已完成修复。
