# Core Atlas 0.3 验证材料

本轮仅实施四条恢复链。实际运行与材料复核分别记录，来源身份不随Atlas版本号自动更新。

| 项目 | 实际结果 | 材料 |
| --- | --- | --- |
| 入口`npm run check` | 48项原Atlas测试与原组合检查通过 | [baseline](baseline-check.txt) |
| 最终`npm run check` | exit 0；56项Atlas测试、两类类型检查、来源/结构/证据/回执/隔离、构建及资源检查通过 | [完整日志](final-check.txt)、[执行记录](final-check-result.json) |
| `npm run evidence:run -- all` | V01–V09全部通过，共62个选定case；V06–V09为23项精确映射和6份新观察 | [最终执行](scenario-runs-delivery.txt)、[时间/命令](scenario-run-delivery-execution.json) |
| Core边界 | 4文件24个case通过 | [报告](core-boundary-report.json)、[命令](core-boundary-command.json) |
| `check:provenance` | 11份受控材料匹配 | [日志](provenance-final.txt) |
| 实际图形渲染 | 74张SVG，边界/文字/净化检查成立 | [回执](render-receipt.json) |
| IAB/CUA实际交互 | 1440×900、1024×768、390×844，共32项观察；最后console error均为空 | [阅读回执](reader-receipt.json)、[环境](browser-observations.json) |
| 独立副本 | 没有Core源、ledger或消费者仍构建并实际读取O09→J04-S08→V09-W3 | [构建结果](portable-check.json)、[构建资源](portable-build-assets.txt) |
| 修改范围 | 944项Atlas外文件字节未变；原自指symlink保留 | [审计](scope-audit.json) |
| 工作区严格核验 | config-authority/precondition-failed，独立治理错误 | [结果](workspace-verify.json) |

新增场景的精确原始材料位置由仓内`evidence/runs/V06.json`至`V09.json`给出，原始report/console/observations/receipt位于Core ledger的`architecture-atlas/runs/2026-10-23/`。既有材料及中间失败运行全部保留。

`red-*.txt`记录失败检查先于修复。初次V06的脱敏路径映射失败见[v06-first-run](v06-first-run.txt)；增加ID观察时的预期字段遗漏见[第一次九组执行](scenario-runs.txt)，属于探针维护错误。修正后的一轮全通过见[中间执行](scenario-runs-final.txt)；之后run级摘要统一从case生成，按新harness身份重新执行，最终依据为上表delivery版本。

`*-initial.png`保留UI复现，不作为最终效果。最终使用[journeys](journeys-1440-delivery.png)、[WAL手机](wal-failure-390-delivery.png)、[独立副本WAL](portable-wal-1024-delivery.png)。复制仅检查成功提示；stale UI只观察明确状态示例，不修改真实产品源制造漂移。

文本日志中的个人绝对路径会替换为占位符；状态、数量、断言、摘要不变。已固定摘要的运行原始材料不再改写。独立副本复用已安装依赖，非首次安装或离线安装测试；大型后加载图引擎的Vite体积提醒保留。
