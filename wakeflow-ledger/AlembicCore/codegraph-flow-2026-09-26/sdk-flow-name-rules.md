# SDK 1.6.0 调用名对应与能力边界

基线 Core `9cf3ca2`；SDK 官方发布包 `@colbymchenry/codegraph@1.6.0`，Node22.23.2，显式 `CODEGRAPH_KERNEL=0`。`flow-capabilities-probe.mjs` 仅使用公开根模块、grammar加载和实例 `extractFromSource`，没有 SDK deep import、运行时包装或 node_modules 修改。Core 对照读取稳定 dist，没有 build。18个输入及原始结果在 `flow-capabilities-result.json`；磁盘 A 不变、提供的文本 B 被提取，图 stats 不变。

## 真实 RAW 字段

本次实际 refs 只有 `fromNodeId/referenceName/referenceKind/line/column`。官方 DTO 还允许可选 `filePath/language/candidates/rowId`，但不能因为类型允许就宣称提取时一定有。所有18样本的 edges kinds 仅有 contains；calls、instantiates、imports、extends、function_ref 均主要在 unresolvedReferences。未运行 index/resolver，不能把这些引用当已解析 callee 边。[官方 DTO](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/types.ts#L342)

静态 import nodes 真实给出 specifier名称、完整行列范围及 statement signature；并同时输出 module ref 与每个局部 binding ref。refs 没有把 alias/typeOnly/绑定来源组合成 Core `ExtractedFileFlowImport` 所需结构，dynamic import/require 也不是完整 imports 通道。

## 最小 SDK-name 对应规则

以下规则只说明已验证的 SDK 标签如何对应**同文本真实 AST**，不是对字符串正文做函数搜索：

| 真实 AST 形态 | SDK referenceName | 使用的证据 |
| --- | --- | --- |
| `helper()` | helper | identifier callee 与完整 call matchingRange |
| `(helper)()` | helper | 解开真实 parenthesized_expression 单子节点；保留原 calleeExpression `(helper)` |
| `client.send()` / `(client.send)()` | client.send | actual member node 的 object/property；调用点仍是外层 call 的真实起点 |
| `this.run()` / `super.run()` | run | SDK省略this/super，不能因此把receiver补成空；AST仍提供真实receiver |
| `this.client.send()` / `factory().send()` | send | 复杂 receiver 被SDK缩成 selector；AST补 receiver，不能从裸send推目标 |
| `client?.send?.()` | client.send | optional语法来自同一 AST，callee/receiver按实际节点，不扫描问号文本猜范围 |
| `new ns.Client(...)` | Client | SDK缩为尾部名称；AST保留完整constructor表达式、syntaxKind=new |
| `obj["send"]()` / `obj[key]()` | 原 subscript 表达式 | 动态索引不改成确定selector，保持未解析目标 |
| `getFactory()()` | 外层getFactory()、内层getFactory | 相同起点但名字不同，可按真实节点与名字区分 |
| JSX Widget/Child | 本样本无对应instantiates | 保留明确syntaxKind=jsx的AST兼容事实，不能宣称SDK已生产它 |
| literal receiver (`[...].includes`, regex.test等) | SDK有意省略 | receiverSyntax记录真实object.type；仅Root选定的有限SDK缺口白名单可补，不盲信所有AST leftovers |

官方成员调用策略：[extractCall](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/tree-sitter.ts#L4407)。构造器策略：[extractInstantiation](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/tree-sitter.ts#L4677)。导入策略：[extractImport](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/extraction/tree-sitter.ts#L3196)。literal receiver 类型信息由 Core AST 提供，本叶子不引用 SDK。

### 同点引用与 ownership

`foo().foo()` 的两条SDK ref在 fromNodeId/name/kind/line/column上完全相同，但AST分别为外层method call和内层function call，end range、receiver、可能的await/argCount不同。逐条配对不可证明，禁止利用 SDK 或 AST 的遍历顺序作身份。

允许的严格组级方案：完整 raw-ref 字段/hash 等价，point/syntax-kind/callee 对应，SDK重数与真实AST候选重数相等，才将该**等价多重集**补为AST各自真实位置的记录。不等量、非等价字段或无法证明的候选必须明确 unavailable，不能任选一条或全量legacy回填。Root负责这项匹配，本叶子仅提供事实。

SDK同行 A.run/B.run 会共享 fromNodeId；匿名callback也会被SDK挂外层。fromNodeId只能校验存在性，caller取真实AST owner。命名内层用 `outer.inner`；匿名用 `outer.<anonymous>` 与独立callerRange；program用 `<module>` 与真实program范围。不能将匿名调用假绑outer或猜一个同名方法。

## 18组能力矩阵

| 样本 | SDK calls/instantiates数 | 修复前Core raw/flow数量 | 结论 |
| --- | ---: | ---: | --- |
| bare/await/多行 | 4 | 4/4 | 点位可唯一对应；旧括号await和注释参数计数有错，不能盲拷字段 |
| receiver类别 | 5 | 5/5 | AST补receiver/callType，SDK裸selector不证明目标 |
| constructors/super | 4 | 3/3 | new namespace缩名；super被Core既有noise策略过滤，应保留omission证据 |
| optional chain | 4 | 4/4 | 真实AST可补元信息 |
| 同行重复hit | 2 | 2/1 | 旧flow按line去重会丢一次，必须保留实际位置 |
| 同行重复method名 | 2 | 2/2 | ID碰撞但真实owner范围不同，不能按ID选caller |
| callee chains | 6 | 3/3 | SDK含旧walker漏掉的callee内调用；foo组需等价多重集证明 |
| nested owner | 5 | 5/5 | 数量相同但旧inner调用归outer，需真实owner修正 |
| arrow owners/private | 3 | 2/2 | 旧class arrow遗漏，private名字曾为unknown |
| computed/parenthesized | 4 | 4/4 | 单纯括号需语法解包；dynamic条件/索引仍不证明目标 |
| static imports | 1调用，13 refs | 1/1 | import nodes完整范围，alias/typeOnly仍需AST |
| dynamic/require/reexports | 3调用，4 refs | 1/1 | refs不是完整导入/导出替代，不能造缺失条目 |
| function-as-value | 1调用，另function_ref | 1/1 | function_ref不等于执行调用 |
| noise/literal receivers | 4 | 2/2 | 两边策略不同，保留明确omission与有限AST兼容 |
| JSX | 2普通调用 | 4/4 | Widget/Child构造式观察来自AST |
| top-level | 3 | 0/0 | SDK有，新的AST证据覆盖program owner |
| empty | 0 | 0/0 | syntax valid的真空可接受 |
| malformed | 0且errors=[] | 0/0 | syntaxValid=false；不能以空errors接受成功 |

## 最小可靠接线

本轮合适的主输入是 SDK calls/instantiates refs；同文本 AST提供真实范围、owner、callee expression、参数项数、await、receiver与lexical binding。一次SDK extraction的nodes+refs应被symbols/flow共同消费，不为了flow重复解析。静态imports也有可用节点，但完整imports/exports继续由已接线AST生产，明确声明来源；不以SDK缺字段填false或0。

同文件目标解析需要真正的lexical绑定：参数、未知变量、imports或歧义声明阻止裸名全局fallback；已证明的function/class/直接arrow绑定给qualifiedName与binding range。只做词法声明身份，不做运行时alias/reassignment追踪、全项目类型求解或跨文件SDK resolver。

保持无歧义旧refs；同行同目标多调用必须按真实范围消歧，不能再由line-only去重吞掉。无法可靠对应时走已有unavailable/未解析诊断，不把SDK模式变成无标签全量AST兜底。

Tencent 本地 `MemoryKnowledge/src/engines/code/bridge.ts`（检出5017e2b）只是 SDK graph/open/sync 与 ToolHandler文本输出的宿主桥，executeTool并无这些typed callsite补全规则。可借鉴资源所有权，不能将MCP格式化文本或默认空值迁入Core事实层。
