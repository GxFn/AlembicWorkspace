# AlembicAgent 构建、发布、验证与评估脚本审阅（2026-10-22）

## 范围与结论

基线 HEAD `dabfb4faeb59784fa7f421b28eba385118bcf485`。完整阅读23个 scripts 文件（6,961行）、8份 config 全部声明（包含公开签名表每一项）、CI及package/TypeScript/Biome/Vitest/ignore配置。大脚本使用去注释/空白的完整AST展开，未省略函数分支。package-lock全文JSON解析，正文只定向核对root manifest、相邻Core包元数据和node_modules/@alembic/core链接；没有逐包安全/许可证审计，coverage标为partial。

本补审没有运行codemod、staging、真实provider评估，也未修改产品代码或邻仓。主审统一运行构建、门禁与测试；这里区分脚本能力和本次实际验证。当前未提出新的已复现脚本缺陷。

## 开发与发布流程

```mermaid
flowchart LR
  Core[相邻 AlembicCore 源码与已构建包] --> Dev[file:../AlembicCore 开发依赖]
  Dev --> Type[TypeScript NodeNext strict]
  Type --> Dist[清空并重建 dist / d.ts]
  Dist --> Smoke[公共入口 / runtime签名 / consumer检查]
  Dist --> Stage[release:stage 暂存包]
  Core --> Meta[读取Core版本与clean commit]
  Meta --> Stage
  Stage --> Pack[npm pack --dry-run 暂存目录]
```

- 开发根是local-source-first，package和lock都固定 `file:../AlembicCore`，node_modules条目是local link。这里不是从远端registry包测试再假称本地源码。
- `build-agent.mjs` 每次删除本仓 `dist` 后运行 tsc，避免已退役源码留下旧JS/d.ts再被发布；删除目标没有尾斜杠，避免顺符号链接目录删除。构建失败不会留下“新旧混合却假成功”的完整构建宣告，但可能留下本次部分emit，后续smoke须以构建exit状态为先。
- package有15个精确exports，均有dist import/types，无通配深导入；#agent/#ai/#shared/#tools的type/alembic-dev指向src，default指向dist。测试走source alias，公开smoke走编译产物，二者分别防源码和发布面漂移。
- 开发根prepack调用release guard，检测package与lock root的file:../依赖，因此直接pack/publish被拦是预期保护。release staging只在本仓tmp/release/@alembic-agent生成独立manifest，Core依赖改为registry版本，保留source commit元数据，并删除暂存manifest的prepack门。
- staging要求Core clean，Agent脏工作区不拒绝但记录workingTreeDirty=true。因此暂存包的Agent sourceCommit不是完整内容证明，release审阅必须检查dirty标记。脚本不发布registry；`release:pack-preview`只是暂存包dry run。
- stage会清除并重建固定暂存目录；这是写动作，不适合在只读审阅里为“看看结果”运行。相邻Core只读git/package，无写入。

## 验证层次

| 层次 | 检查 | 实际能证明的范围 |
| --- | --- | --- |
| 类型/格式 | build:check、Biome | src类型与格式/指定lint规则；noExplicitAny等warning不一定阻断 |
| 仓库职责 | agent-import-boundary | 不把Plugin/Codex/MCP/Skill交付层带入Agent；正则匹配语法有限 |
| Core/空间 | core-import-boundary、space-edges | 前者由相邻Core脚本检查facade深度；后者读取Core唯一DAG config，核对空间依赖集合与工具链 |
| 内部层 | layer-contract | AST检查runtime依赖；tools/ai只向shared；agent向ai/tools/shared；局部文件allowlist精确限制 |
| 可变状态 | doctrine、implicit-keys | doctrine是模块let/空Map/Set启发式；implicit-keys是AST下划线通道登记与写方一致性，不验证所有业务时序 |
| 公开面 | public-api-boundary、public-imports | 分类和contract matrix覆盖15入口；真实import成功，禁止深入口抛正确错误 |
| runtime签名 | public-signatures | 对每出口的导出名字和runtime种类做精确hash；**不是函数参数/返回类型ABI完整比较** |
| consumer | strict-public-consumer | 从相邻Alembic环境加载公共包、完整连接probe和虚拟TS consumer检查 |
| 规模底线 | validation-floor | AST声明测试数、文件数、suite字符串、pack条目底线；不能替代测试通过或覆盖率 |
| 行为 | vitest / test:coverage | 前者实际运行测试；后者另加statement52/branch42/function56/line52阈值。默认check不是coverage运行 |

`npm run check` 包含 strict public consumer，依赖相邻Alembic的node_modules链接。`check:ci`省去该Main消费环境probe，CI只checkout Agent和Core；最后单独再跑 public import smoke。该差别是环境边界，不应把CI通过自动解释为Main集成probe通过。

CI使用只读GitHub contents权限、Node22，先安装/构建相邻Core，再安装Agent并check:ci。Core checkout未固定某个commit，默认跟随仓库默认分支；本次不据此声称可在任意历史Agent revision完全复现同一上游。依赖访问受Core仓库token权限控制。

## Strict公共消费链的证据含义

`probe-agent-public-strict-consumer.mjs`先确认Main的@alembic/agent真实链接回当前Agent，再把fixture脚本以fresh process从Main cwd执行；裸specifier因此通过真实公共consumer包解析。TypeScript fixture通过虚拟CompilerHost提供，不向Main写测试源码。

`strict-public-connected-probe.mjs`在os.tmpdir创建控制根，并在finally删除；证据ledger及fresh-process reopen输入都在这个临时根。其连接链是：冻结ProjectFacts/真实Core config fact backend与executor → 多scale、跨harvest的三份execution receipts → population/cluster/induction/falsification/fixpoint → producer lineage/expression → G1/admission/G2 terminal → Agent durable semantic review runtime → Core V5 attestation验证，再到fresh process重开ledger与verify。

它还校验26种非法capture、2种caller错误伪装不改ledger/不消耗E-1序号，以及11种反绑定/缺项/不完整等fault。这里的fact executor、ledger持久化和签名验证是实际代码执行；模型回复、一些G1/G2轴与authority fixture是确定性替身，不能升级为真实LLM质量、人工校准或生产用户项目的验收。脚本只读邻仓包环境，不修改邻仓产品。

## 评估脚本与风险边界

- `eval-mining`：从golden复制source fixture到临时项目，独立dataRoot、MemoryCoordinator、SystemRunContext、RuntimeCapabilityCatalog、ToolRouterAdapter与内存RecipeGateway，经过AgentService/runtimeBuilder/runScopedModuleMining。普通provider可产生网络/费用；strict expectedDisposition golden明确要求frozen-fixture。生成candidates、usage、tool distribution、repair统计与heuristic precision/recall，可选judge。整体budget-tokens在fixture之间检查，并非每次模型调用的硬停止器；judge预算也不能从该计数推导。
- `eval-strict-production`：无网络/密钥，针对冻结source hash做严格语义receipt构造和检验。报告已经明确calibration是synthetic perfect agreement，stageOrder是声明序列，runtime集成另靠connected probe；不把这份报告作为真实模型精确率。
- `eval-judge-calibration`：读取人工标签uphold/narrow/trivial/reject及源区间，以固定temperature/maxTokens调用指定judge，保存model load receipt、输入/源码/配置hash，统计覆盖率、一致率、kappa、负类召回与自偏。没有有效judge回执时记录缺失，不能把未判样本当正确。
- `mining-eval-core`是纯统计/格式化：heuristic只按keyword与mustCiteFiles匹配；`mining-eval-runtime`的网关仅内存记录候选且readiness明确不ready，不会发布知识。
- `probe-embedding-capacity-hint`只用假credential构造provider并读取hint，检查config/env/default优先级，不调用embedding，不证明吞吐和限流运行效果。
- `codemod-rename`默认dry-run，--apply才git mv并改相对specifier/路径字符串；它是正则/文件解析工具，不具备跨所有动态字符串的语义重命名保证。只应对经审阅rename map运行，本次未运行。
- eval默认输出test-reports；当前.gitignore没有通配忽略该目录。若正式运行需按仓库约定处理输出，避免把本机路径、provider响应或临时报告随意提交。这是使用边界，未据假设创建阻断或清理文件。

## 文件覆盖

详见 `build-release-coverage.json`。源码/配置实现正文全量阅读37文件，package-lock定向阅读1文件；这不是依赖包源码审计。脚本关联测试已定位 `test/mining-eval-harness.test.ts`、`test/implicit-keys-lint.test.ts`、`test/layer-contract.test.ts`、`test/agent-surface-floor.test.ts`，本补审未全文阅读这些测试，也未重复执行主审门禁。

本子任务只新增ledger研究材料，无产品修改，无commit。验证命令和结果以主审统一verification文件为准；不能把上表的“有检查”写作“本子任务已执行”。

| 文件 | 已读职责 | 读/写边界 |
| --- | --- | --- |
| `.github/workflows/ci.yml` | checkout Agent+Core sibling、Node22、Core先build、check:ci、public-import smoke | CI写runner checkout依赖/build；需要Core仓库访问权限 |
| `.gitignore` | 依赖、dist、cache、tmp、环境密钥及编辑器文件忽略规则 | test-reports默认不在忽略表，eval输出需有意识管理 |
| `biome.json` | 统一格式与lint规则，fixtures项目排除 | noExplicitAny等为warn；braces/Error throw是error |
| `config/agent-public-api-boundary.json` | 15稳定公开入口、各层归属和禁用深导入矩阵 | 由public API lint和import smoke读取 |
| `config/agent-public-api-signatures.json` | 15出口的全部runtime binding/kind/hash及待收窄登记 | signature smoke精确比较，contract-surface测试核对废弃登记 |
| `config/agent-validation-floor.json` | 最少测试/pack底线和必有suite名称 | 历史护栏，不代表覆盖率或测试通过 |
| `config/core-import-boundary.json` | Core facade消费者扫描根/参考计数/禁用内部路径 | 实际scanner位于相邻Core；本仓不复制内核 |
| `config/implicit-keys.json` | 共享隐式通道、key族、字段与owner/writer登记 | 无人写通道显式unwiredReason；避免把声明当接线 |
| `config/layer-contract.json` | agent→ai/tools/shared；tools/ai→shared的runtime DAG及文件级边界 | type-only exempt；root facade有聚合权限 |
| `config/naming-lint.json` | src camel/Pascal、scripts/config kebab、barrel与profile family | test命名当前不纳入该门 |
| `config/side-effect-doctrine.json` | singleton/模块缓存与豁免登记 | 说明容许的例外与外部Core singleton边界 |
| `package-lock.json` | lockfile v3与164条依赖；定向核对root manifest/Core file link | 完整JSON已解析；未逐包审阅integrity/license/依赖安全 |
| `package.json` | ESM/Node>=22、15exports、#alias、dev Core本地链接、验证/发布/eval脚本 | 发布根有prepack gate；check与check:ci有不同宿主要求 |
| `scripts/build-agent.mjs` | 清理本仓 dist 后执行 TypeScript NodeNext 构建 | 写本仓生成目录 dist；不写邻仓 |
| `scripts/check-agent-space-edges.mjs` | 只读 Core canonical 空间 DAG；校验 manifest/source 依赖与工具链底线 | 只读 node_modules Core 链接或相邻 Core config |
| `scripts/codemod-rename.mjs` | 默认 dry-run；规划相对 import 与路径字符串更新，--apply 后 git mv + 改文件 | --apply 修改本仓源码与引用；需给明确 rename map，非常规检查 |
| `scripts/eval-judge-calibration.mjs` | 人工标签校准 judge，冻结模型load receipt与源码hash，输出统计报告 | 可能调用真实provider；读取input指定项目源；写out目录 |
| `scripts/eval-mining.mjs` | 复制golden fixture到临时项目，组装AgentService/runScopedModuleMining并评分 | 可能调用真实provider；写临时目录和test-reports；临时根finally清理 |
| `scripts/eval-strict-production.mjs` | 冻结无网络严格生产语义fixture，保真receipt/lineage/hash与负例 | 读built模块与fixture，写报告；非真实模型评估 |
| `scripts/fixtures/strict-public-connected-probe.mjs` | 公共facade真实Core fact executor→分析→生产terminal→durable V5连接证明与11负例 | 只写os.tmpdir控制根和证据ledger，finally清理；邻仓仅作为包解析cwd |
| `scripts/guard-agent-release-package.mjs` | 阻止含file:../依赖的开发根直接pack/publish | 只读package与lock；失败是开发根的预期保护 |
| `scripts/lib/mining-eval-core.mjs` | 无IO评分/观测聚合/Markdown报告纯函数 | 无宿主副作用；关键词启发式不等于语义正确率 |
| `scripts/lib/mining-eval-runtime.mjs` | 内存生产网关、source hash receipt和judge诊断格式化 | 内存候选不发布；受真实根校验的证据读取 |
| `scripts/lint-agent-import-boundary.mjs` | 禁止Plugin/Codex/MCP/Skill交付实现进入Agent | 只读源码/配置/测试/脚本 |
| `scripts/lint-agent-public-api-boundary.mjs` | exact export分类、dist/types目标、contract matrix及禁用样例完整性 | 只读manifest/config |
| `scripts/lint-doctrine.mjs` | 正则检查模块级let/空Map/Set与副作用白名单登记 | 启发式静态门；不等于完整副作用证明 |
| `scripts/lint-implicit-keys.mjs` | AST识别_通道/字段/动态前缀，核对登记与读写方 | 只读src与config；host写入仍是登记事实 |
| `scripts/lint-layer-contract.mjs` | AST依赖图、type-only豁免、cross-area与文件级精确runtime import门 | 只读；--report仅输出观测图 |
| `scripts/lint-naming.mjs` | 按artifact类型检查文件命名/例外 | 只读文件名和config |
| `scripts/lint-provider-neutral-kernel.mjs` | 运行时/策略/评估层provider名字正则门与显式豁免标记 | 只读；简单去注释启发式，不是语义分析 |
| `scripts/probe-agent-public-strict-consumer.mjs` | 在Main消费环境fresh process跑连接probe，并用虚拟source做TS public consumer检查 | 要求相邻Alembic的agent链接；不写邻仓产品文件 |
| `scripts/probe-embedding-capacity-hint.mjs` | dist AI provider嵌入并发hint配置/env/default投影probe | 不发网络请求；只改当前子进程env |
| `scripts/smoke-agent-public-imports.mjs` | 15 exact subpath可导入、关键函数存在、deep路径拒绝 | 仅导入built模块；不证明业务行为 |
| `scripts/smoke-agent-public-signatures.mjs` | 逐出口runtime名字/种类/hash精确冻结 | 不比较函数参数、类型签名或业务行为 |
| `scripts/stage-agent-publish-package.mjs` | 生成发布暂存manifest、registry Core依赖与source commit元数据 | 重建本仓tmp/release目录；只读邻仓Core git/package且要求Core clean |
| `scripts/verify-agent-validation-floor.mjs` | 测试文件/AST声明数底线、公开出口数/Core引用基线/pack条目数与suite名字 | npm pack --dry-run --ignore-scripts；写本仓npm cache，不发布 |
| `tsconfig.json` | ES2022输出/ES2024 lib、NodeNext严格TS、d.ts emit | src为root；dist ignored生成 |
| `vitest.config.ts` | alembic-dev alias直连源码、test超时、coverage门槛 | 默认test不等同运行test:coverage；coverage阈值52/42/56/52 |
