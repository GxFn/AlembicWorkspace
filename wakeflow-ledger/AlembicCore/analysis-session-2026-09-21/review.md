# 统一分析会话：主线实现与验证

本批按用户确认继续前序架构优化。先保留Core main@03714b4的只读参考副本，再完成真实源码/AST会话、批次捕获接线和回归。没有新建分支、push、更新vendor/release或修改Agent。正式CodeGraph依赖尚未接入，完整目录/manifest输入闭包尚未完成。

## 提交

| 仓库 | main提交 | 实现 |
| --- | --- | --- |
| Core | `9b9e397a906d61e9ba2eaae4c684e441db56fb2b` | 单一AST producer、请求/批次源码会话、版本消费回执、legacy Plan collector及公开withProjectContextSession |
| Main | `b4758d991c906d157188c71d55b0f75643d7191d` | certified capture使用一份Core分析会话，保留原产物/接收方行为 |
| Plugin | `ee97081e92bc287f76d279c2d110ccf15745c29b` | loaded Plan的certified producer复用一份会话，保持signal与dependency evidence转译 |

三仓工作区均干净，详见 [final-state.json](final-state.json)。Core先通过组合检查并提交，再由外层消费其dist；没有并发清理共享构建产物。旧Core参考路径见 [baseline.json](baseline.json)。

## 真实效果与职责分层

- 公共`@alembic/core/project-context`保留默认execute，新增一个批次函数withProjectContextSession；没增加另一个package路径、根入口聚合面或MCP接口。
- service负责会话生命周期，sourceSlice loader负责实际字节与路径检查，analysis/astFacts为唯一AST producer，symbols/flow仍负责各自的原投影/错误文案；module/layers/map/anchor复用同一内部context。
- 现有AST、语言能力、排序、短hash/ref、调用点元数据、输入防线保持；SourceGraph/Guard未被删减。缓存只保留实际消费的紧凑投影，不留完整AST树/指标摘要。
- 默认查询结束清缓存，下次独立查询看新版本。批次内保持文件的已读版本，root/repo分离，sourceFolder字段按请求重绑定；返回值修改不污染后续缓存。退出拒绝新请求并排空已接收任务，异常/取消路径同样清理。

| 实际入口 | RED | GREEN |
| --- | --- | --- |
| module/map/file-flow/layers/anchor | 重复源码读取、AST解析 | 每文件一次物理读取、一次实际AST解析 |
| 查询期间写入Changed | 初次owned file与后续symbol混入两版本 | 同查询保持Original，下一查询见Changed |
| Core Plan collector | 同文件5次解析 | 1次；下一批新文件版本仍重新解析 |
| Main真实certified capture，2文件 | 11次AST walk | 2次 |
| Plugin真实loaded Plan draft，1文件 | 7次AST walk | 1次 |

计数spy均执行真实解析，没有伪造摘要；这些是调用次数证据，不是吞吐/内存benchmark。测试整合在已有文件中，没有新建重复测试套件。Contract的AST消费者白名单从两处分散提取器收敛到一个producer，interface仍不允许直接解析。

## 自审发现并修复

1. 同会话第二次capture：live inventory变成New，但旧缓存Old未报告读取，原实验竟能passed。新增内部onSourceFileVersion，让所有缓存消费都带原始字节完整hash；不重复IO，但每次认证都能核对使用版本。相同场景现在以SOURCE_STATE_DRIFT拒绝。公开onSourceFileRead保持物理读语义。
2. 新会话模式选择过早访问input.kind，使null/undefined从invalid-request-kind envelope变TypeError。正式校验仍交原interface，模式选择容忍无效输入，原语义恢复。
3. capture的sourceFolder '.'与repo的undefined代表相同源码。保留各自导航字段并绑定同一已读版本，避免重复解析与scope字段串用。

第1、2项均有真实RED→GREEN，记录在session-review-red/green.log。二轮审查未留本批已知P1/P2；完整输入闭包与SDK映射差异是明确未实施的后续边界，详见下方设计，不冒充已完成。

## 验证

Node22.23.2，完整命令/退出码/耗时见 [checks.jsonl](checks.jsonl)。

- Core `npm run check`：197套通过/1套既有skip，2317项通过/1项skip；构建、公共API/包入口、层级、scope、消费者边界、预算、lint等通过。[日志](core-check.log)
- Main：原suite基线14项；接线后15项全部通过，包括真实两文件单次解析。typecheck、repo boundary、Core import boundary、定向Biome与diff检查通过。[测试](main-wiring-green.log)
- Plugin：loaded entrypoint三项全部通过，包括root+4、五个实际消费者、artifact重开和fresh manager。typecheck、build、repo/Core import boundary、verify:codex-plugin、verify:plugin-distribution、定向Biome通过。[测试](plugin-wiring-green.log)
- Plugin `smoke:codex-plugin`：临时打包/安装模拟、runtime边界、启动、shell与stdio全部通过。[日志](plugin-smoke.log)。没有发布、同步用户安装缓存或冒充真实Codex聊天验证。AGENTS提到的verify:codex-session在当前package scripts中不存在，本批用实际loaded入口测试与stdio smoke提供范围内证据。

## 下游与下一步

Main/Plugin保留file:../AlembicCore接入，无需vendor更新。包内使用方式和保证范围见 [产品文档](../../../AlembicCore/docs/project-analysis-boundaries.md)。

[完整输入闭包与SDK后续设计](next-input-and-sdk-design.md) 列出必须改造的真实文件/目录/配置读点、同步转async边界、accepted scope/preference、缺失观测不可吞没规则，以及SDK字段/ID/overload/列单位缺口和宿主worker接线。

下一步仍是用户已授权的原迁移目标：把支持输入纳入捕获与重放，再完成可验证的CodeGraph映射和真实宿主接入；不能把当前会话缓存称为全文件系统冻结，不能把前序六样本SDK探针称为正式替换完成。
