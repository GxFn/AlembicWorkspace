# 主线统一分析会话

用户确认继续前序CodeGraph迁移方案。当前最小环：真实ProjectContext module/map/file-flow入口，对同文件只读一次、所需AST摘要只提取一次；同一查询内部复用固定文本，不跨查询/项目共享状态；保持既有AST为真实producer和现有Main/Plugin消费链。先RED，再实现、相关验证、全量Core门禁及宿主消费验证后提交。

顺序：①读取外层调用与现有投影、记录基线；②在现有测试中证明重复IO/AST以及同查询文本一致性；③在service层建立内部请求会话，源码与AST读取显式传递，归一化/refs保持原合同；④补充输入闭包及SDK映射调查，按真实证据实施后续支持输入/SDK接线，不把不完整闭包或接口占位宣称接入完成；⑤两轮自审、按职责验证/提交及记录下一边界。

已读Core与parent规则；没有当前Wakeflow派给Core的相关task package，本轮按用户直接授权实施，不操作旧demand状态。沿用craft的baseline/RED/GREEN/自审方法，不伪造TargetResultEnvelope。只允许Core以及此前已授权Main/Plugin必要接线；Agent仅限既有授权范围，不动并行provider工作。主线程唯一build owner，任何消费Core dist的测试期间不并发重建。
