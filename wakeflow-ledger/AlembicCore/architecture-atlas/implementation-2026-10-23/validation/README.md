# Core Atlas 0.2 验证记录

日期：2026-10-23。命令在Core内的独立Atlas目录运行，Core边界case除外。所有结果只适用于记录的输入身份；没有重跑全量产品测试。

| 检查 | 实际结果 | 材料 |
| --- | --- | --- |
| `npm run check` | exit 0；48项Atlas测试通过，格式、类型、库存、结构、来源、证据、渲染、阅读、隔离与构建通过 | [完整日志](final-check.txt)、[执行时间](final-check-result.json) |
| `npm run check:provenance` | 8项受控原始材料匹配 | [来源日志](provenance.txt) |
| `npm run evidence:run -- all`及`check:evidence` | V01 22、V02 6、V03 4、V04 3、V05 4，共39个选定外层case通过 | [最终执行日志](final-scenario-runs.txt)、[复核日志](evidence-gate.txt)；精确raw路径由Atlas/evidence/runs指向 |
| Core四个边界测试文件 | 24通过，0失败；没有改产品测试 | [脱敏原报告副本](core-boundary-report.json) |
| 浏览器显式渲染 | 70张SVG，文字/尺寸和HTML净化检查通过 | [实际渲染回执](render-receipt.json) |
| IAB/CUA阅读验证 | 1440×900、1024×768、390×844；30项有范围交互观察 | [阅读回执](reader-receipt.json) |
| `npm run maintenance:probe` | 临时文件系统14项观察成立，源/测试/消费者变动与追加复审可见 | [演练](maintenance-cycle.json) |
| `npm run inventory:write`无变化复验 | 49项派生文件的内容及mtime均不变 | [结果](no-op-inventory.json) |
| `npm run check:portable` | 无Core源、ledger、消费者的副本构建和资源检查通过；实际浏览J03-02 | [结果](portable-check.json)、[构建](portable-build.txt)、[资源](portable-build-assets.txt) |
| 本轮修改范围 | 对比入口944项Atlas外文件无变化，无新增外部文件；保留既有自指symlink | [范围审计](scope-audit.json) |
| `wakeflow_verify` | config-authority/precondition-failed，独立治理错误，未修复 | [原错误结构](workspace-verify.json) |

`red-*.txt`保留测试先失败的过程；`*-initial.png`与未带final/delivery的早期截图不作为最终验收图。最终截图为[journeys](journeys-1440-delivery.png)、[mobile failure](strict-failure-390-final.png)、[portable J03](portable-j03-1024.png)。开发过程中构建导致旧标签引用旧chunk，完成构建后显式重载恢复；最终三个阅读标签的console error均为空。

文本日志仅将个人绝对路径替换为占位符，断言、状态、摘要不改；P3已固定摘要的原始材料没有再次改写。见[脱敏范围](redaction-note.json)。V05两个子进程检查由外层断言证明，未另存其独立stdout，亦不另加到39项外层case数量中。

独立副本复用了已安装Node依赖，因此不代表首次npm ci或离线安装；Vite的后加载图引擎体积提醒保留。工作区治理错误不被当作Atlas检查成功，也没有据此发起控制器验收。
