# TS/JS调用结构证据实施记录

仅修改四个产品/测试文件：

- `src/core/analysis/CallSiteExtractor.ts`
- `src/core/analysis/JsCallSiteExtractor.ts`（新内部叶子）
- `src/core/analysis/CallSiteNoisePolicy.ts`（原共享噪声规则）
- `test/MultiFileAstAndDiscovery.test.ts`

AstAnalyzer observer、astFacts、flow DTO/投影、SDK IPC/匹配和公共normalizer均由其它负责人处理；本切片未编辑。没有build/commit，也未修改SDK或其它仓库。Root已接管整体检查，产品文件冻结。

## 变化

TS/JS改为单次结构遍历，记录真实call/new/JSX，包含callee子树与arguments；不再由外层函数统一遍历嵌套函数体。命名、匿名、program、class arrow owner都有真实callerRange。匿名不再假归outer，而以明确匿名名称与实际范围表示。

内部observer证据扩展 matchingRange/callerRange/callerQualifiedName/calleeExpression/syntaxKind/omissionReason，及calleeShadowed/calleeQualifiedName/calleeBindingRange、receiverSyntax。范围来自AST，行1-based、列0-based UTF-16；没有signature/源码正则猜位置。

`ctx.callSites`仍只保留原9字段并按原noise规则过滤；完整元信息只进入可选`ctx.callSiteEvidence`。旧无歧义调用值保持，真实嵌套归属、链式漏调、await括号、参数注释与top-level/class arrow缺口被修正。参数项数为语法参数项数，spread不代表可知运行时arity。

lexical bindings在生成记录前收齐：函数/参数、block let/const、function var、imports按真实节点作用域处理。唯一已证明本地绑定给qualifiedName/range；未知或多候选绑定阻止裸名fallback，不选first/last；没有运行时类型/alias求解。parenthesized callee按真实actual节点投影callee/receiver，calleeExpression保留原语法文本；receiverSyntax仅记录object.type。

## 验证

- `call-evidence-red.log`：8项正式RED。
- `call-evidence-green.log`：相同8项全部GREEN。
- `call-evidence-regression.log`：原47项 + 新8项，55 PASS。
- `call-parentheses-red.log` → `call-parentheses-green.log`：新增两个括号形态及receiverSyntax，3 RED → 3 GREEN。
- `call-evidence-lint-final.log`：四文件Bi​​ome PASS。
- `call-evidence-language-audit.json`：Python extraction段与9cf3ca2逐字一致，noise两个集合一致。
- `call-evidence-types.json`：三个owned source diagnostics=0，新增test diagnostics=0；当前test的11个旧类型诊断在同一当前依赖下以9cf3ca2原测试作基线比较后单列，没有伪称整个旧测试文件typecheck干净。

首次自制scoped TS harness没有包含项目ambient `ast.d.ts`，因此产生TreeSitterNode缺失等假诊断；修正为包含tsconfig root files后重新核验，初始JSON保留。另标签`call-evidence-baseline.log`的全文件进程在新增测试落盘后才加载文件，实际结果为47旧PASS/8新RED，不应当作单独纯旧基线；正式filtered RED独立保存。

相关命令（Core根目录，Node22）：

```sh
node node_modules/vitest/vitest.mjs run test/MultiFileAstAndDiscovery.test.ts
node node_modules/@biomejs/biome/bin/biome check src/core/analysis/CallSiteExtractor.ts src/core/analysis/JsCallSiteExtractor.ts src/core/analysis/CallSiteNoisePolicy.ts test/MultiFileAstAndDiscovery.test.ts
```

SDK对应规范、18组原始能力矩阵与组级匹配边界见 `sdk-flow-name-rules.md`、`flow-capabilities-result.json`。本报告仅供Root独立复核，不作整阶段accepted声明。
