# CodeGraph 大仓成本与职责优化

用户确认继续上一轮已提出的大仓输入闭包、目标声明复用和候选查询优化。直接在 Core main 开发；基线 Core a83c269、Main 25a3d52、Plugin 7a95b86。沿用公开接线，保持返回 DTO、ref、排序、预算、歧义、取消和独立重放语义。

1. 先跑相关源码测试基线与真实 SDK 规模探针。记录冷准备、读集轮次、热查询、AST 次数与输出摘要，不用单次 wall clock 作正式脆弱断言。
2. 按实际证据优化 Core 的候选查找/目标声明准备。把协调、查询索引、声明证据职责明确分开；只保存实际需要的紧凑事实，不保留 live AST，不新增外层 facade。
3. 优化已确认的重复 snapshot/配置重建成本，保留 Recording 可增长、Replay immutable、assertComplete 和取消边界。每项先验证再推进下一项。
4. 同一 fixture 比较前后结果与开销；正式回归增加在现有文件内，保护稀疏目标、热点调用、返回值修改、别名、重放和失败语义。
5. Core 自审、全量 check、提交后验证 Main/Plugin 现有真实消费。必要接线仍在既有授权内；不动 Agent、vendor、release 或已安装缓存，不推送。

主线程唯一实现/构建/提交。AGENTS 推荐的子代理仅对 SDK、输入和消费边界做只读调查/审查，不授予派单或状态机权限。旧 August demand 不属于本次直接开发。

使用现有 Wakeflow target craft 的 baseline、reproduce-first、两阶段自审与 verify-before-done 方法。旧 skill 缓存路径失效后，已找到本地安装源中的同名 SKILL；不修改插件或技能。
