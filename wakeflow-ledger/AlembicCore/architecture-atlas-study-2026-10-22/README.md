# AlembicCore 架构图谱：学习与落地方案

2026-10-22。当前完成的是深入学习与可评审方案；没有创建Atlas实现，没有修改Core、Agent、Wakeflow产品代码或工作流状态。

**推荐：先在Core仓库内建立独立的 `alembic-core-architecture-atlas/`，以Markdown/Mermaid、逐边源码/测试证据为内容核心，配套独立阅读器与来源漂移检查。原始计划、审阅和验证回执继续归ledger。** 后续Agent复用方法与工具配置，重新建立自己的业务事实和执行链。

## 阅读入口

1. [学习结论](learning.md)：参考Atlas的内容正典、视图分类、阅读器、证据继承、真实局限，以及C4/Diátaxis/Mermaid的适用方式。
2. [Core落地方案](plan.md)：目录与边界、17专题、元数据/证据模型、技术路线、维护循环、实施阶段和Agent复用边界。
3. [专题与665文件归属](topic-catalog.md)：644个src、20个脚本、1个worker的拟议导航；[完整JSON](core-topic-plan.json)。
4. [知识写入内容样张](example-knowledge-write.md)：真实调用/导入分图、8条运行关系、4条静态关系与具体断言，明确尚未浏览器渲染。
5. [验收清单](acceptance.md)：内容、checker负例、业务证据、阅读交互与隔离条件。
6. [本轮验证与未执行范围](verification.md)。

## 关键判断

- 参考Atlas的407条旧手写记录只有65条仍与当前Wakeflow同字节，334条变化、8条缺失；只读current检查发现77个声明指纹全部漂移。它仍是有价值的方法样本，不能沿用为当前Wakeflow架构结论。
- 旧112张Mermaid回执仍匹配图源，进一步说明渲染、源码新鲜度和产品验证应独立呈现。
- Core上轮944条审阅记录全部仍匹配当前字节，可继承阅读证据；新的调用边、注入绑定、测试case/断言需要补证，不能把full直接改名为semantic-complete。
- Core使用`test/`、NodeNext、自己的exports/层政策和真实持久化服务；参考中的`tests/`、SWC简单符号集合、Wakeflow分层/专题硬编码需要替换。
- Core已有完整服务/工作流能力，Atlas必须忠实表达它们的输入输出、状态和恢复，不能只留下“合同层”的抽象框图。

## 推荐落地顺序

先用知识写入/分歧恢复打通一条完整“图文—证据—检查—真实阅读”链，再加入源码分析/查询与严格生产两条复杂纵切，最后补齐17专题与变更维护。完整Core完成定义在方案I3；前两阶段是制作方法的验证，不代表全量内容完成。

当前方案没有必须先补充才能理解的范围问题。下一步可以在审阅本方案后进入I1；Agent实施仍是后续独立范围。

研究原始材料：[内容模型与三条纵切](research/content-model.md)、[阅读器与检查器](research/mechanisms.md)。具体基线与摘要见[来源记录](evidence/source-baselines.json)。
