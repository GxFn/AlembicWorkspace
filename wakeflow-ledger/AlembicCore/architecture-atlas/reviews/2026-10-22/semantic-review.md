# 逐边语义复核

本轮继承 code-review-2026-10-22 的944项逐文件阅读，665个源码/脚本/native worker导航归属沿用已批准topic plan。继承不升级full/partial/asset原义，不生成新产品执行回执。根README新增导航导致两项阅读源字节变化，明确记录source-changed；它们不是产品实现漂移。

本轮17专题为L3：审阅已画关系、源owner及实际调用/绑定/数据字段，核对测试case完整标题、真实断言及helper链。图节点与边在同页frontmatter是正典；Markdown Mermaid、证据表、阅读器和F0交互从该模型投射。F0是TypeScript静态依赖，不称为调用轨迹或断言覆盖。

主复核重点：

- 知识：file-first与legacy DB-only分开，文件拒绝不进入DB，文件成功DB分歧保留文件；reconcileVia只为提示，sync显式调用；关系/审计/事件不属于跨资源原子事务。wrong-id缺直接case。
- 项目上下文：单次与批次读取分开；finally先closed、排空，正常分支检查输入，异常跳过该检查，内层finally释放；取消不污染其他已接受请求。ensureIndex写代际，query读代际；增量重连和过期正文抑制明确。
- 严格链：真实backend/witness、独立评审、全量Admission、G2、prepared与实际写入/inspection、receipt、final coverage、serving、route分段。prepare不消费G2，两者在Gateway重验汇合；统一authority有实现/测试但未找到外层直接调用。
- 事实责任：Markdown知识内容、SQLite业务运行数据、SourceGraph与向量索引、session/snapshot分别说明；不将整个DB称缓存。
- R01–R11均保留。异常吞掉、缺口未传播、私有声明遮蔽、软链接、并发丢更新等现状不被正常路径覆盖。

TypeScript AST核验定位source声明、case和assertion；业务语义仍由人工审阅。direct只说明case内调用绑定至生产声明并有真实断言，indirect保留fixture/helper范围，none必须解释。

工具自审发现并修复：派生阅读投影未全绑定；伪字符串断言；根tsconfig files/references隔离缺口；旧renderer版本缓存；空reader检查；节点/边ID碰撞；回执缺数值字段；旧异步mount失败后跨页访问DOM。回归证据见validation目录。没有修复上轮产品11项问题。
