# CodeGraph 跨文件接入设计与已完成前置修复

结论：继续使用固定官方SDK作为符号/调用候选与跨文件解析引擎，Alembic负责输入版本、原有refs、作用域归属和结果语义。不能把单文件references、SDK持久图和现有ProjectContext文件观察视作同一接口，也不能用一个“通用Graph”适配器掩盖差异。本轮没有新增无人消费的contract。

## 实际分层

| 层 | 已有职责与本轮处理 | 完整项目解析的接入位置 |
| --- | --- | --- |
| ProjectContext读取/会话与Foundation | 绑定reader、文本、支持文件/不存在性、取消与重放；本轮重导出目标也经同一reader，离线重放已验证 | 在协调层汇总有界输入闭包，不能把整个运行时context泄漏给SDK后端 |
| Core AST与模块语法 | 同文本语法、调用owner、shadow、范围；import/export-from真实来源 | 为SDK候选提供语法归属核验，不能再次实现一个平行的通用跨文件resolver |
| 私有SDK进程 | 当前extractFromSource，一次生产symbols/call candidates，退出清理 | 每个输入代次拥有独立的冻结物化根和SDK实例；公开indexFiles/resolve或完整indexAll路线须明确二者的不同副作用 |
| Core结果投影 | 生成稳定Alembic refs、未解析/歧义原因、排序及预算 | 不把SDK ID当ref，不把confidence当真值；保留真实kind/site，验证caller/target身份 |
| ProjectContext file-flow/module/map | Main认证上下文与Plugin Graph当前真正消费的公共契约 | 首个生产消费继续走这里；当前callers/callees的文件观察语义不能偷换成全图反向索引 |
| SourceGraph lifecycle/四表 | Main读取live辅助索引与就绪统计；本轮补模块依赖并修正文新鲜性 | 共享确定性投影；代际编排和SQLite提交继续归Core，不双写恢复CodeEntityGraph |

Main的callGraphResult目前为null；Agent所声明的graph ports也未由Main接通，且方法形状和Core CodeEntityGraph不匹配。SourceGraph公共查询facade与旧MCP已经撤回。详见 [真实消费链](consumers.md)。因此本轮没有重新发布这些入口，也没有把它们当成新增contract的生产消费者。

## SDK实测约束

[SDK调查](sdk/review.md)包含15个隔离工程和18条结果断言，源码和配置均为临时fixture；没有索引真实仓库。已验证alias、一层re-export、同名导入、增量删除；同时复现以下边界：

- indexFiles只提取入库，resolve还会读磁盘原文与配置；改源后再resolve能得到B版本的边，同时保留A版本file hash。
- 同行同名method ID碰撞会在DB中丢节点，并把caller归到另一方法。
- 参数遮蔽的导入alias、无import的跨模块裸名仍可能获得0.9置信度；unknown receiver的单候选也可能被绑定。
- getCallers/getCallees按节点去重并遍历多种边，不等价完整calls列表；batched resolution的返回明细数组刻意为空，pending=0也不代表没有failed refs。

这证明输入闭包与归属核验有必要，不能直接删掉它们作为“冗余验证”。同样，不能据少数正确样例宣称完整解析已接通。[官方库入口](https://github.com/colbymchenry/codegraph#library-usage)与已安装1.6.0公开声明用于确认API，结论以本地真实输出为准。

## 选定的后续实现方向

1. **冻结输入先于SDK入库。** 从已有reader/capture取得源码、目录/不存在性、tsconfig/extends、workspace/package配置及有效范围，绑定内容digest与engine identity。物化根与运行时索引归同一会话。不能只复制TS文件就宣称语义闭包完整；绝对extends/跨根配置无法按已捕获边界安全映射时明确报告。
2. **SDK拥有解析，Core拥有投影。** 用公开接口索引/解析，记录完整候选及未解析状态，检查输入版本与碰撞。读取准确kind/site的持久边；避免用去重节点遍历接口填callsite DTO。Core沿用真实lexical shadow/声明位置证据，不用分数或resolvedBy白名单代替归属。
3. **一个代次一个实例。** 不在多个捕获版本之间复用SDK配置缓存，也不依赖SDK自身size/mtime快速路径证明fresh。取消/超时/退出沿用现有child规则；SQLite generation只在完整结果与关闭成功后提交。
4. **既有消费路径闭环。** 先让真实file-flow/Plugin Graph消费带版本与来源的跨文件结果，再共享给live SourceGraph；维持各自认证/实时语义。多根项目明确每个repo的配置域和目标repo身份，不能按相同相对路径或全局裸名把成员合并。
5. **完整验证后再退休旧能力。** 需要实际aliases/re-export cycles/default、同名/遮蔽、配置漂移、增删改、碰撞、取消和记录/重放矩阵。旧CallGraph/CodeEntityGraph的公开消费者与测试尚未全部替换，不能先删库换空接口。

以上是原用户目标下的接入设计，项目级冻结索引与跨文件调用投影尚未实现，不冒称全图能力完成。当前已完成的是既有模块依赖链及live内容版本判定修复，见 [本轮审查与验证](review.md)。

## 已落地且可消费的范围

Core `4cf801f`：共享源码候选策略、export-from目标及模块依赖、私有同名符号保护、SourceGraph真实hash判定；旧普通ref和本地export保留，SDK路径代际身份升级。4个原测试文件新增5个真实回归，并强化已有离线重放用例；没有新增一套平行测试目录。Core完整check为2496 PASS/1原有skip，外层验证另行记录。
