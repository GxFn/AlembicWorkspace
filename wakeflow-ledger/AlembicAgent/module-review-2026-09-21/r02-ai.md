# R02：AI 合同与协议接入

日期：2026-09-21。用户确认继续既有长期计划；基线 `0ed8149`，Agent `main` 干净，AI 区域 44 文件、6199 行。本轮原始证据保存在 Agent `tmp/agent-ai-review-2026-09-21/`。产品变更及提交仅在 Agent；相邻 Main/Core 只读；固定 Qwen embedding 不随 LLM 切换，不新增真实模型/API key 要求。

## 文件分区

- 根审阅：contracts、Gateway 与 barrel、SDK protocol/continuation，共 6 文件。
- Facade/配置/管理：AiProvider、AiFactory、AiProviderManager、configuration、management 两文件，共 6 文件。
- Transport/错误：四个原生 transport、LLMTransport、transport barrel、sdkErrors、errors、errorClassify，共 9 文件。
- 模型/参数/历史叶子：registry、guard、provider 薄入口、其余 shared、deepseekToolCallCompat、toolTranscript，共 23 文件。

所有分区先完整读取文件并核对消费者；只扫路径不算审阅。子审阅只提供证据和有界实现建议，根审阅确认范围、复核并提交。

## 顺序与完成条件

1. 固定基线：Gateway、原生 SDK、公开协议、输入正确性、合同和分层共 8 套件 171 项通过。
2. 共用工具调用字段的 canonical contract；Transport 现有导入名继续可用，Transport usage 必填与公开结果 usage 可选的差别保留。Gateway 白名单投影、null/undefined 兼容和副本边界不能因简化而删除。
3. SDK 调用上下文与连接身份形成叶子模块，移除 continuation 对 protocol 实现的反向 type-import；实际 native continuation、tool argument validation 与消息次序继续通过真实 SDK/mock HTTP 验证。
4. 逐项复现实际缺陷后修复：首先检查 Gateway 的异步 usage 观察和 continuation 文本投影完整性；其它分区只纳入已证明且属于本轮接口边界的问题。测试在既有行为所有者文件中维护。
5. 单项 GREEN 后独立复查；冻结变更再执行一次完整 `npm run check`，记录公开接口、真实宿主消费、回归数和残留问题，分组提交 `main` 并更新总文件台账。

## 知识辅助边界

本轮 Prime 成功返回但提示检索检查点落后于当前代码；catch unknown 与现有 import alias 规则也已由仓库规范确认，其余旧知识只作背景。相关 search 未提供直接适用于 AI 合同的内容。`alembic_work start` 返回服务内部输出校验错误（非本次请求字段错误），因此本轮继续以源码、测试和本地台账记录证据，不把检索或未创建的 work 记录当作完成证明，也不修改插件或重建外部知识库。

## 完成

R02 已完成，提交 `a91f8b8`、`297e783`、`53a4323`、`d1646f0`；源码与验证时哈希一致，Agent main 干净。当前 43 个 AI 文件全部审阅；两个内部旧文件和 5 个镜像测试已删除，所有既有真实协议/宿主链回归保留。完整检查 72 文件、1449 测试通过，独立续接/类型与代理生命周期复核无开放 P1/P2。

新续接摘要检查消息与附件漂移，旧无摘要回执的兼容限制已明确记录；不会把摘要当权限证明。其余保留理由、真实消费者、RED/GREEN 与后续候选见同目录 `r02-*-review.json`。下一批转入 R03，不在本轮继续改变已验证的接口。
