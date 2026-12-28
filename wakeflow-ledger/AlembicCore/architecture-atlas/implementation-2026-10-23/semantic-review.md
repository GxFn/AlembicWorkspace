# Core Atlas 0.2 内容与关联复核

范围来自用户确认的2026-10-23 P1–P4计划。Core源码基线为35302912ac2efaa6a1bc65fdc112a16da75d845f。原17专题的L3说明保留，未将产品R01–R11当作本轮修复要求，也未接管AlembicAgent。

新增四条旅程、32步骤、八个对象；09/15新增九个功能单元、十三条失败记录与三张图。当前详情层119功能单元、116失败条目、53张手工图加17张F0。代理只提供有界阅读草稿；主窗口核对步骤/失败/对象语义后，使用既有AST owner/case断言检查再次核验并整合。原核验输出见validation/content-anchor-check.json。

明确保留的边界：

- J01：创建、同步、向量维护、发布、查询各自成功；sync是显式支路，普通候选不获得strict准入。默认live truth过滤deprecated，不凭空声明仅active可见。Recipe向量代际与文件IndexingPipeline不混用。
- J02：live、关系索引和认证读取是不同选择。路径检查先于缓存；结构化失败保留在session；取消后新signal显式重建；partial正文和stale正文分别处理。artifact/certification/preparation/run lease身份分开，失败不回退live扫描。
- J03：compileColdStartPlan形成完整cell universe、去重obligation和规范hash；缺backend/超cap拒绝而非截前N。population/cluster/induction/falsification只规范调用者提供材料，不执行模型；unknown、零假设复核与R01限制保留。
- J04：V5处置评审不替代候选G1/G2；Admission不写入；prepared同身份inspect/create/重读与后续refs、coverage、serving/route合同分段。Core不负责外层公开切换；未知外层统一authority接线仍未补画。

稳定模块ID一次写入正典，不随显示标题变动。旧slug作为alias保存；搜索和反向导航使用显式ID/引用。步骤relation表明入口内调用、数据、绑定、宿主操作或阅读选择，不能将步骤列表当作自动执行轨迹。

交叉复核发现并修正了同一步多模块与多失败笛卡尔关联：Gateway的advisor/create故障不再挂到UnifiedValidator。采用唯一明确owner及人工列明的helper归属；无法确认者保持未关联。94条失败有明确功能关联，22条仍以源码定位和旅程上下文阅读；未关联不等于能力不存在。图属于阅读上下文，真实调用语义以逐边来源为准。

工程复核修正：API深链精确匹配并展开；图边返回对应旅程步骤；对象按显式step.objectRefs返回步骤；Markdown与浏览器从相同对象生成API/对象/步骤回链。Markdown链接检查改为真实token分析，避免把代码中的fileStore[fileOperation](entry)误判为文档链接。

运行证据与本页L3结论分开。V01/V02增加Atlas隔离probe，补文件hash/同ID幂等同步与取消后的重建；V03/V04复用真实临时存储故障case；V05由外层case创建fixture并断言fresh-process输出。V05不记录子进程独立stdout，也不证明真实模型评审质量。实际命令、case及原始报告由独立run receipt记录。

验证收尾：最终实际渲染、浏览器与组合检查在本目录validation中单独保存。本语义记录不预先声称尚未执行的检查通过；未修改Core产品源码、exports、依赖、配置、vendor或其他仓库。
