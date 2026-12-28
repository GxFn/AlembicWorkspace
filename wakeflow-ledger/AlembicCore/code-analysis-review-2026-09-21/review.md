# 主线代码分析能力审查结果

已完成本轮前置review与CodeGraph对接设计。四仓均保持用户指定的main；产品源码未修改，未安装CodeGraph，未声称已经接入或修复本轮发现的问题。

## 主要结论

当前能力包含构建清单发现、按文件AST、模块/层级/依赖汇总、架构风格与复杂度推断、certified冻结事实、独立SourceGraph索引，以及Guard/分块等专用消费者。它们不是一条统一后端：Main持久图、Plugin的ProjectContext图、旧CallGraph/CodeEntityGraph之间有生产/消费断层。详见 [架构与文件职责地图](architecture-map.md)。

已复现11项问题：9项Core、2项Agent。其中3项P1：

- **PC-1：冻结事实与结果内容不一致仍获认证。** Old→New→Old期间，source-slice返回New，artifact冻结Old，V2 readiness和独立评估均通过。
- **D-1：跨项目共享discoverer状态。** 两个真实repo请求交错后，A得到B的target；scope/ref仍绑定A。
- **SG-1：增量换代丢边。** 60条imports全量建成后，无变化增量及目标正文修改的增量均只留下50条，状态仍ready。

其余确认问题涉及partial丢失、NodeNext导入、旧索引配新正文、先全图分页再目标查询、共享owner覆盖、目录错误吞掉、Agent图证据丢失与局部搜索越权形成项目级负事实。触发条件、实际证据、位置和修复约束见 [问题清单](findings.md)。未复验的候选另列，不混入确认数。

O-1的真实调用计数为：单文件module=5次AST，map=7次AST。这是组合重复工作证据，不是性能基准。

## 改造设计

顺序调整为：事实/项目隔离与完整性修复 → 统一会话SourceReader和FileFactsExtractor → 固定CodeGraph版本的真实SDK探针与file-symbols切片 → 跨文件图/增量/strict及证据消费者 → 退休已替代代码和重复测试。

保留Alembic的ProjectScope、多owner、source refs、冻结证据和裁决；CodeGraph提供源码结构事实。构建声明和业务架构解释继续各归其层，查询/CLI/MCP格式化不进入Core事实生产。具体文件边界、依赖注入、版本兼容及验收见 [迁移设计](migration-design.md)。

## 验证与证据

- **现有基线：11套143项通过。** 命令与套件完整列在 [analysis-baseline.log](analysis-baseline.log)。
- **新增Core审查探针：9个正确性断言失败，1个观察通过。** 这些失败用于确认现有缺陷，不是修复验收。最终运行见 [review-probes-confirmed.log](review-probes-confirmed.log)，精确源文件见 [review-probes.test.ts](review-probes.test.ts)。
- **Agent：两项独立观测复验。** [图证据](agent-graph-probe.log) 使用真实handler与collector，只有getClassInfo的数据生产方为受控stub；[搜索范围](agent-search-probe.log) 使用真实code.search与ripgrep。
- JSON观察值见 [observations.jsonl](observations.jsonl)；所有命令/退出码/耗时见 [checks.jsonl](checks.jsonl)。

重跑Core审查探针：在Node22环境下执行本目录的reproduce-core-review.py。它仅在目标文件不存在时临时复制测试到Core/test，运行Vitest并保留退出码；最后只删除与自身原文相同的临时文件，避免覆盖并行编辑。源码存在本轮缺陷时预期exit 1。Agent两个mjs探针需在AlembicAgent cwd运行。

审查范围是上述生产链及相关实现；没有完成所有语言walker、每种构建parser或全仓逐行审计。No-commit理由：用户要求先review，本轮仅形成协作ledger、临时复现和设计；没有产品实现改动，因此没有运行不相关的完整产品构建。已验证git diff --check与文档/证据引用；正式修复和接入将按切片在main进行。

审查期间Agent主线独立推进至447b625（memory/tool观察/AI可靠性修改）。已检查相关diff未改变本轮graph结果/collector链，并在新HEAD重新运行两个Agent probe，结果仍相同；见agent-graph-final-head.log、agent-search-final-head.log。本轮没有回退或提交这些并行工作。
