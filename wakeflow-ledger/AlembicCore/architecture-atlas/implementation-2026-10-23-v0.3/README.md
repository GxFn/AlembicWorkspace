# Core Atlas 0.3：四条恢复链交付

日期：2026-10-23。用户确认的[第一阶段计划](../planning/2026-10-23-v0.3/README.md)已完成，仅限Core Atlas。提交为`d7405d79eb78c83c2ed1c3866d6619f33b4adb24`，分支`main`，未推送。61个提交文件全部位于`alembic-core-architecture-atlas/`。

Atlas版本为0.3.0；Core产品源码依据仍是`35302912ac2efaa6a1bc65fdc112a16da75d845f`，产品库存摘要`703639bb9783aa465b86cfa42f5ae666b0e1efac84c0c37f225f6dcc9a7b9f45`。本次对944项Atlas外文件逐字节比较无变化，未修改Core产品、exports、根依赖/tsconfig、产品测试、vendor或AlembicAgent；没有跨窗派发或控制器回填。

## 四条链的完成结果

| 链 | 模块、调用与恢复内容 | 实际验证 |
| --- | --- | --- |
| 知识删除 | 新增M10-06、独立J05与删除恢复图；分清文件拒绝、文件已无而DB仍在、持久删除后listener失败；只有仍有主行的分歧才同ID delete | V06：9个case，2份新状态观察；真实Markdown/SQLite，审计/事件注入边界另列 |
| syncAll后置向量失败 | 补M10-04调用顺序、专用图及K3-SYNC清单；DB完成、维护resolve/reject、nested report和真实store分别判断 | V07：4个case，3份观察；真实VectorService/HNSW故障→显式重试→新adapter重开，另有completed/failed与read skip对照 |
| strict prepared重放 | M15-15新增精确重放图和写前/inspection拒绝清单；完整身份、授权、inspect、create、再inspect分别可追溯 | V08：7个现成合同case；明确内存stored/注入端口，不声称真实文件、SQLite、journal或进程恢复 |
| WAL checkpoint | 新增M15-17、O09及专用图；真实reader阻挡、owner释放、同context重试、主文件hash和独立validator分开 | V09：3个case，1份新观察；真实SQLite双连接，writer/reader由2/1变为2/2，回执hash与当次主文件相同 |

入口：[Atlas README](../../../../AlembicCore/alembic-core-architecture-atlas/README.md)、[J05删除](../../../../AlembicCore/alembic-core-architecture-atlas/journeys/j05.md)、[知识持久化](../../../../AlembicCore/alembic-core-architecture-atlas/maps/10-knowledge-authoring-persistence/README.md)、[严格持久化](../../../../AlembicCore/alembic-core-architecture-atlas/maps/15-strict-production-authority/README.md)、[运行证据](../../../../AlembicCore/alembic-core-architecture-atlas/evidence/README.md)。

## 阅读与证据机制

当前为17专题、121功能、124失败、74图（57手工图＋17依赖图，手工边332条），5旅程36步骤、9对象、19份分步恢复清单。17专题仍为L3，未将有限运行样本升级为全库L4。

新增23个精确case映射：9项恢复验证、6项拒绝验证、5项正常路径、2项边界观察、1项风险观察。模块/失败/步骤可直达case并返回；执行pass与业务结论分别显示。V01–V05保留原run级说明；共享harness变化后九组重新执行，原始历史材料未覆盖。

证据检查绑定测试文件、完整case名、原报告、观察归属和实际字段；hash直接字段比较，不能仅信自报布尔。回执执行字段白名单防止覆盖正典业务结论；坏形状和评估异常保留失败结果。新场景run级摘要从case唯一来源派生，避免两份说明漂移。

失败页提供三个阅读缺口筛选：22项尚无模块归属、105项尚无分步清单、111项尚无逐case映射。这些是后续阅读选择，不是产品质量分数。根README两份完整重读记录已追加，旧审阅保持原字节/日期。

## 验证结果

- 最终`npm run check`通过：56项Atlas测试、格式、阅读器及探针类型、库存/结构/当前来源、运行材料、渲染/阅读回执、产品隔离与独立构建。
- 九组62个选定case全部通过；新增四组为其中23个。四项Core边界测试文件另有24个case通过。
- 74张图实际渲染；三个视口共32项交互观察通过，最终console error为空。已修复case标题遮挡和手机长诊断字段溢出。
- 11份来源材料匹配；62个派生文件无变化刷新后字节与mtime均不变。
- 无Core源、ledger和消费者的独立副本构建/资源检查通过，并实际验证O09→J04-S08→V09-W3。复用已安装依赖，未验证首次或离线安装。
- `git diff --check`、暂存范围和提交后关键检查结果分别归档。

详见[验证清单](validation/README.md)、[无变化刷新](validation/no-op-inventory.json)、[暂存范围](validation/staged-scope.json)、[提交后复核](validation/post-commit-checks.json)。本次不修改产品实现，也不进入Core发布包，因此未运行产品构建或全量产品Vitest；旧2605 pass/1 skip仍是历史全量基线。

## 观察、限制与下游接入

V07-S3实际观察到：一次受控读取失败可让仍存在且字节未变的Markdown进入孤儿判定，正式扫描把DB状态改为deprecated；解除故障后重扫恢复文件中的active。该行为已在对应失败卡与case中标为风险观察，未修改产品，也未据此声称自动恢复安全。

Prepared的db/file hash来自端口值，V08不证明现场字节来源。HNSW验证为同进程新adapter重开，WAL为单进程双连接；没有断电、任意并发或真实外层公开发布保证。R01–R11继续保留。工作区严格核验仍是`config-authority/precondition-failed`，单独记录、未修复或绕过。

下游直接阅读Atlas或在独立目录运行`npm ci`、`npm run dev`；本次无需更新Core消费依赖、vendor指针或发布快照。原推荐计划的后续Guard/提案/会话阶段未启动。后续产品修复和更多恢复样本需要独立范围决定。

源码语义和工程自审见[语义复核](semantic-review.md)、[自审](self-review.md)。初次RED、探针维护失败与UI复现均保留，最终结果以delivery版本原始运行材料和最终回执为准。
