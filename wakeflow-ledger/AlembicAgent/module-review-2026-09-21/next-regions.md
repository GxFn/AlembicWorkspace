# 首轮区域审阅收口与后续维护入口

R01–R09首轮审阅及R10–R14 Runtime/工具接口职责收敛已完成。Agent main为`819f71a`，68测试文件/2035项通过；281当前源码均有与内容hash一致的全文审阅记录，0局部、0待审。逐文件记录见files.json，过程与证据见plan.md；这是直接用户维护任务，不是新的Wakeflow分派。

## 已回收的接口与测试问题

R09已解决此前四项兼容疑点：SearchCache.makeKey使用无歧义JSON tuple；缓存非法容量构造时RangeError，0仍禁用；allow/deny的显式参数覆盖冲突extras；legacy full查询优先完整端口，只有mixed时明确诊断降级。升级时重新建立缓存实例，调用方不依赖key表示或通过extras反转明确裁决。真实Main的正常容量/目录查询与Router准入链不变。

strict facade三项测试完整并入contract-surface，保留实际Node包解析、15出口/451绑定快照、类型负例和真实Main消费测试。EvidenceLedgerBoundary仍负责PCV隔离，不因文件小删除。行为测试继续按owner组织，共享fixture仅减少装配重复，不能替代真实调用链。

脱敏统一用于已知凭据形态的开发者事件、Hook错误、终端Nudge和新台账采集；模型输入与业务回执保持原值。编码深度超过八层用可见标记，历史append-only数据不改写，旧规则产物freshness可能需重新采集。无真实API key或模型调用。

## 后续维护边界

- **原始维护目标已授权的方向**：后续优先核对真实host adapter/context factory的异常、取消与分配/执行边界；没有具体消费证据时不重写工厂或继续拆层；不按Guard阈值机械新增薄层。保留已验证的取消、期限、确认回执、预算、日志隔离及独立Qwen embedding边界。
- **明确保留的接口**：ContextWindow原始view是历史访问合同；ActiveContext mutable-plan是实际PlanTracker的进度写口。它们不同于已经隔离的snapshot，不能统一改成拷贝导致实际状态更新失效。
- **仅代码观察，不是新增交付要求**：旧Task默认Router按现有合同失败关闭，缺少确认的等价替代端口；旧trace helper的parentCallId与其他无消费者兼容边界保留记录。先证明真实需求和消费路径，不能通过别名或空壳制造新能力。
- **需要明确退役决策的内容**：受保护V1/公开compat surface的删除必须有替代contract、完整消费迁移及既定SD-3决策证据。逐文件审阅完成不提供额外删除授权。
- **验证与职责**：仅在Agent main修改和提交。Core/Main/Plugin/Dashboard/Tencent只读；Core依赖保持file:../AlembicCore。每次必要修复以同入口RED/GREEN、独立review、冻结hash、完整check和真实消费验证收口；邻仓变化记录实际依赖快照，不回退其他窗口。

R10已分离输入策略/事件投影，R11已分离回执数据呈现，并修复取消后host分派与after错误丢失回执。时钟/PCV写入/Hook/发送仍在Runtime；后置失败不重试也不冒充成功，args/result身份保留。R11 Guard实际核对5文件0错误/13复杂度建议；R10次数上限历史（不计验证）、知识Prime陈旧及Work schema故障已单独记录；它们不取代本地验证，也不授权当前窗口修改Plugin、知识库或Wakeflow状态。本台账由产品窗口维护，未由本窗口提交到workspace Git。

R12已收敛证据初始化资源，修复初始化日志掩盖结果、未闭合trace轮次与Scan超时误判成功。每轮关闭与正常Hook时序分开验证；StageResult既有标志贯穿Runtime→Pipeline→Service，旧宿主零工具超时重试合同保留。Guard仍有13条Runtime复杂度建议，后续按状态归属和实际收益推进，不用新壳层满足阈值。

R13已统一schema查询的最终投影并固定已校验声明。泛型/内置catalog继续独立，legacy方法优先级、无方法空结果、未选getter和数据扩展身份保持；模型配置和选中getter的快照时机已写入产品文档。该区域目前没有已确认未修复P1/P2，剩余条件选择复杂度不作为机械拆分理由。

R14已统一已验证的动作/可用性声明并修复重复读取导致的意外授权，保留并集/追加/实例身份与隐藏、继承限制。获得执行位置后仍重新检查；Builder/Compiler/Registry保持现有分工，opts fallback未发现真实受损路径。当前区域无已确认未修复P1/P2；复杂度建议不是继续制造抽象层的理由。
