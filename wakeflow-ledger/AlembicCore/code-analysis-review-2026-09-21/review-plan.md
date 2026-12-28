# 主线代码分析能力审查计划

用户已确认后续在main开发，并接受CodeGraph接入方向，但要求先审查现有代码分析/构建实现、能力与问题，再据此整理架构与对接设计。本轮先完成这项前置审查和可复现实证，不将上一轮建议当成已实现/已验收的接口。四仓main已确认且工作树干净；不新建分支，不修改旧Wakeflow状态。

1. 从真实宿主调用反向建立链路：discovery/build manifests → repo/module/层级/依赖 → file symbols/flow/AST → certified capture/store → SourceGraph/Plugin/strict/Guard/chunk消费。区分包入口存在、实际接线、默认开启、验证过的能力。
2. 分文件审查实现及已有测试；围绕快照来源、增量守恒、查询分页、多owner归属和读取失败进行小型真实探针。保留基线绿与探针暴露问题的区别。
3. 形成文件职责、实际能力、问题严重级别与复现证据；明确CodeGraph可替换的事实生产层和必须保留的Alembic规则。
4. 设计落地顺序、provider注入路径、source/hash绑定、生命周期和删除条件；不使用未运行的CodeGraph能力作完成证明。

范围以Core为主，Main/Plugin/Agent只读追踪。审查输出和探针证据归此ledger；探针作为Core test目录内的临时文件运行，执行后移出源码仓；精确源码归档于此ledger，不改产品实现。真实缺陷的修复与CodeGraph接入分成后续可独立验证的主线切片，先给出具体修复设计。
