# file-flow 调用与模块语法接入

Gate conclusion: 用户确认继续原CodeGraph迁移和逐文件架构整理。三仓main基线已保存只读参考。真实消费是Main认证文件事实和Plugin文件图，当前并非全项目calls反向索引。最小闭环是同一text的SDK调用候选+AST精确语法证据→file-flow关系/ref→真实宿主消费，同时修复已实证的模块语法伪边与调用归属。Core先实现验证提交，外层仅必要接线；不修改Agent并行工作、vendor或安装缓存，不push/publish。

本轮保持SDK1.6.0、固定WASM路线。SDK unresolvedReferences 的 calls/instantiates负责调用发现，真实AST补充owner、完整位置、参数、receiver、await及既有噪声策略，未解析目标不得按裸名猜。相同点位的完全等价SDK refs只可用严格等量的AST多重集证明，不按遍历顺序硬配。SDK未表达的JSX保持具名且有AST形态证据的兼容路径。不会以SDK candidates或contains edges冒称完整调用真值。

新增内部完整文件分析入口，一次SDK提取同时供symbols和flow；保留既有只符号注入接口兼容，不增加外层facade。实际标准会话已是1→1 RPC，不能把内部false模式升级的1→2说成生产重复请求bug。已读text、reader/capture品牌、预算、取消、关闭和重放隔离保持。

JS/TS imports/exports改由同一真实AST树内的plain语法事实生成，删除已被替代的行regex/文本扫描器；保留非JS原路径、形态预算、目标解析和普通ref。7个反例及伪import经真实SDK SourceGraph写入SQLite/fresh已复现。调用端点修复未知receiver误绑和nested caller误归，真实同一行碰撞才补实际列以消歧。

验证沿用现有测试文件：模块语法RED/SDK候选矩阵/真实AST调用证据/公共file-flow端点与ref、一次RPC/record-replay、SourceGraph正确imports持久化；Core完整check；生产消费Main/Plugin针对性、类型/构建以及实际打包入口。只root可build，消费者读dist时不清理或重建。

本次为用户直接开发延续，与旧8月Wakeflow Demand无关，不制造dispatch或TargetResult。继续采用已读craft的诊断、最小完整改动、真实验证和自审方法。
