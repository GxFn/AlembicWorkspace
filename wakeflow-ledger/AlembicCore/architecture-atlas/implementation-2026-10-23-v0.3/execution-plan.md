# Core Atlas 0.3 第一阶段执行记录

用户已确认本阶段：知识删除、syncAll后置向量失败、strict prepared重放、WAL checkpoint四链，补模块/调用/恢复/证据；只做Core Atlas。依据[推荐计划](../planning/2026-10-23-v0.3/README.md)第一阶段，不启动后续维护/Guard/会话实施。

Gate conclusion：Core Atlas范围与实现提交6ea8203明确；最小闭环是四链各自从入口到失败状态再到恢复/拒绝证据。无本地实施阻塞。工作区旧Demand无本次派发，本轮不写控制器状态。沿用Wakeflow Target craft的方法；本次是用户直接授权，不做target-result/callback。

顺序与验收：

1. 保存入口基线；`npm run check`已通过48项Atlas测试及全部组合检查（validation/baseline-check.txt）。
2. 证据合同先写RED：同名case不同文件、观察同数量但归属/值不符、伪supported、错步骤回链必须拒绝；runner与维护复验共享评估。
3. 四链内容与样本：delete以真实文件/SQLite观察file-first失败与后置事件差异；sync连接真实VectorService/HNSW并明确错误报告转reject的fixture策略；prepared运行现有端口合同case；WAL使用双连接实际观察。
4. 每条链交付模块说明、专用有界图、精确恢复清单、case到失败/步骤映射与业务结论。旧V01–V05不自动获得精细映射；共享harness改变后重跑，旧原始ledger保留。
5. 增加对应阅读回链/缺口筛选，修正历史措辞；真实重读根README后追加审阅。运行结构、来源、原始材料、Atlas测试/类型/构建及Core四项边界case；实际图形/三个视口验收。
6. 两次自审（需求边界和正确性），范围审计、主分支提交，记录实际证据、源身份与未验证边界。

边界：不改Core产品src/test/package/exports/config/vendor，不改Agent或其他仓库。隔离probe放Atlas/probes，原始运行/审阅/截图归本ledger。原有自指symlink保留且不提交。R01–R11不修复；新行为观察不自动升格为产品修复需求。
