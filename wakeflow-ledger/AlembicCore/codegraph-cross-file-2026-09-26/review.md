# 跨文件依赖与索引版本审查结果

用户确认继续CodeGraph改造、分层与接口清理；本轮在原三仓main上开发。Core基线cda3842，Main3ff21a0，Plugin ebbc817。只读参考在 `.codex-reference/codegraph-cross-file-2026-09-26`，未创建开发分支，未改Agent并行工作、vendor、release快照或安装缓存。

Core已提交 `4cf801fea4e8c9e9892b001fe655790563af6429`。本轮完成的是现有跨文件模块依赖及live内容版本判定，不宣称SDK项目级调用索引已接通。

## 实现与职责

- 共享纯函数`moduleSourceCandidates`统一ProjectContext和SDK SourceGraph的源码候选，修复.mjs→.mts、.cjs→.cts差异。保留真实输出文件优先、带点目录/index能力和原扩展顺序。路径候选不读取磁盘/配置：ProjectContext用捕获reader，SourceGraph用本代knownPaths。
- export-from保留`exports`种类与specifier关系ID，补真实目标file ref及缺失诊断。它不创建本地binding，from使用已有文件ref；同名本地private符号不会冒充重导出端点。file-symbols用真实模块语法纠正已证实的重导出同名误标，其他旧声明/成员语义保留。
- module-layers/map只将有来源specifier的exports纳入依赖，本地exports保持公共面语义。SDK SourceGraph继续一条来源→目标的文件级imports边，metadata记录import/re-export来源，多个导出绑定不重复持久化同一文件依赖。
- import和export-from在一次文件投影中复用目标观察；删除原有独立扩展fallback辅助函数。没有新增公共facade、DTO字段或另一套调用图仓库。
- freshness逐文件核对与索引一致的UTF-8正文hash，不再把相同size/mtime当作相同内容。仅改时间戳且内容相同仍noop；正文等长修改并恢复mtime仍能生成新代际。这增加正文读取成本，不是原子全仓快照保证。
- SDK文件分析身份升级到v3、SourceGraph投影到v2；已有身份规则负责重建，旧generation/artifact仍可读。非SDK旧SourceGraph解析路径保留。

## 可复核验证

精确命令/退出码/日志见 `checks.jsonl`；阶段失败均保留，未用新输出覆盖旧RED。

| 验证 | 结果 |
| --- | --- |
| 原四文件基线 | 47 PASS |
| 新五项正式回归（原四个测试文件） | 5 RED→GREEN，四文件52 PASS |
| SDK/符号/flow/SourceGraph相关回归 | 79 PASS |
| 已有离线重放用例增强 | 删除真实源树后，重导出目标和不存在性仍可重放，PASS |
| Core完整`npm run check` | 199文件PASS/1原有SKIP；2496测试PASS/1原有SKIP；build、全部边界门禁、预算、lint通过 |
| 原三个真实SDK/SQLite/ProjectContext probe，用新提交dist重跑 | 3个不变量全部成立；`core-index-boundary-probe.green.json` |
| Core源码→Plugin正式certified projection seam | 伪symbol的实际RED→GREEN；正向barrel文件→target文件exports保留；relation ID兼容 |
| 独立审查发现的带点目录回归 | 已修并纳入正式SDK fixture；真实输出文件出现/删除的优先级也通过最终全量套件 |

原五个正式文件之外没有新增产品测试目录；新增五用例集中四文件，并强化既有EndToEnd记录/重放用例。旧CallGraph公开test-fixtures及边界测试仍保留，未用“没有当前Main实例化”作为删除能力的理由。

Main和Plugin已读取提交后的Core构建，各自TypeScript构建通过。Plugin四文件72项真实消费测试通过。Main首轮21 PASS/1 FAIL仅为硬编码Core私有`source-graph-codegraph-v1`，已改为核验真实公开engineHash，最终22 PASS；Core私有版本迁移由Core测试拥有，Main仍验证真实SDK方法符号、SQLite、session signal和fresh-noop。Main仅此测试改动，main提交`fa95c26483115c6d10b319802bdc2f2a5541d27a`，Biome、diff和提交hook通过，随后postbuild已刷新。

Plugin无源码改动，保持`ebbc817`。真实隔离`npm-install`包验证通过（1493个文件），SDK符号/调用与worker清理通过，没有走workspace依赖回退；prepared runtime重新生成，`check:runtime-pack-freshness -- --require-prepared`通过。Core dist未在外层消费期间重新构建。

最终SDK身份为`alembic-codegraph-file-analysis-v3`，engineHash `sha256:1b1af4f48f0917819884e2ea5db79337492b4e4540c8fde2cb0e32156b9cbc1d`（Node22.23.2 / darwin-arm64 / SDK与平台1.6.0 / WASM）。三仓工作区干净，见`final-state.json`。未推送、发布、移动vendor指针或修改安装缓存。

## 研究与下阶段设计

[SDK研究](sdk/review.md)：固定1.6.0，15个隔离小工程、18条结果断言，验证了alias/re-export能力，也复现resolver磁盘重读、碰撞节点、shadow及高置信度错误候选；没有索引真实项目或改SDK。

[接入设计](integration-design.md)明确使用SDK进行跨文件解析，Core负责冻结输入闭包、配置域、caller/target归属、refs与取消/代际。不能复制腾讯bridge的私有ToolHandler文本协议，也不能复活已退役MCP或把Agent未接通的占位ports当真实消费者。具体Main/Plugin/Agent差异见 [消费链](consumers.md)。

项目级冻结SDK索引与跨文件调用结果投影尚未实现，属于原用户目标下的后续工作；本轮没有添加薄接口或假数据占位。SDK候选不因0.9分或import策略就变成确定关系；这一点已经有真实反例，输入版本和词法证据不是可删除的冗余验证。
