# enhancement 具体包补读

2026-10-22，基线 `35302912ac2efaa6a1bc65fdc112a16da75d845f`。已全文阅读15个具体Enhancement.ts与detectFrameworks.ts共16文件、3,481行，分组输出无截断；`analysis-enhancement-supplement-review.json`逐条记录`full`与`readRanges:[[1,末行]]`。额外只读了EnhancementPack接口以确认默认空规则/空模式/null预处理语义，没有修改analysis-review原文件或任何产品源码。

这些包贡献的是三类静态/确定性能力：39个额外分析维度资料、56条文件级正则Guard规则、AST摘要上的命名/继承/装饰器/导入模式线索。每个文件导出一个pack实例；它们本身不扫描项目、不执行LLM、不写Skill、不创建Recipe。`skillWorthy/dualOutput/skillMeta`只是消费方可用的资料，不能等同实际Skill已经产生。

框架条件：React也接受nextjs，Vue接受nuxt，Node-server接受nestjs，GoWeb覆盖gin/echo/fiber/chi/gorilla/beego，RustWeb覆盖actix-web/axum/rocket/warp，Tokio接受async-std。SwiftIOS只要求swift/objectivec语言，无framework条件；当前只有IUO属性与Timer target:self两条Swift Guard，detectPatterns返回空。Android未覆写getGuardRules，所以当前零额外Guard，但有ViewModel/Activity/Fragment/Hilt/Composable模式检测。

只有Vue覆写SFC预处理，优先匹配`<script setup>`后匹配普通script，识别有限的双引号ts/typescript属性形态，返回脚本文本+语言。所有pack的detectPatterns都消费上游已经提供的AstSummary，不做宏展开、符号解析或运行时调用链验证；不少结果只基于名称并带0.5–0.95置信度。Guard也是文件级regex，描述中“handler内”“async上下文”“缺少cleanup”等并不表示实现已证明对应语义上下文。后续解释输出时需保留这条证据边界。

`detectProjectFrameworks(projectRoot)`是这些条件的事实入口：读取根package.json（dependencies/devDependencies）、pyproject/requirements、go.mod、Cargo.toml、根Gradle/POM和Apple标记，逐清单容错、256 KiB读取上限，最终排序去重。Node坏JSON不猜测语言；有效package.json至少产生javascript，typescript由依赖或tsconfig决定。JVM可产java/kotlin，Android标记补android；Apple遇到首个Package.swift/Podfile/Cartfile即可产swift+objectivec而不产framework。它不递归workspace/monorepo，不读取lockfile，不执行配置文件，也不是完整TOML/Gradle解释器。

本次不重复复现并发init重复注册问题（由analysis原报告负责），也未增加其他确认缺陷。现有导航测试是`test/EnhancementGuardRules.test.ts`与`test/unit/DetectFrameworks.test.ts`；没有把这些名字当作56条regex逐规则精度验证的证据。本补读没有运行框架项目或新增测试，全套验证复用主代理结果。`git diff --check`通过；只读review无产品commit。
