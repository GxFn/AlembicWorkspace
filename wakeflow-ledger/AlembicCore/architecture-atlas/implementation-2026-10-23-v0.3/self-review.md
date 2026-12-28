# Core Atlas 0.3 第一阶段自审

按用户确认的四条链核对完成范围：知识删除、syncAll后置维护失败、prepared同身份端口重放、WAL checkpoint。对应模块说明、4张专用图、恢复检查清单、23个case映射及6份新增状态观察均已落地。未扩大到后续Guard/会话阶段，未修改Core产品或Agent。

## 第一遍：需求完整性

- 删除新增M10-06与J05，分别说明文件拒绝、file/DB分歧、主行已无的后置listener失败。原sync指引按operation/reconcileVia分流；审计失败明确为non-blocking。
- syncAll保留先sync、后await边界。V07接真实Markdown/SQLite/VectorService/HNSW，明确错误报告转reject属于fixture策略；另有resolve-failed和读取skip对照。
- prepared复用M15-15与已有合同实现，说明payload/authority→授权→inspect→create→再inspect。V08只签内存/注入端口合同，不伪造真实journal/DB或进程恢复。
- checkpoint新增M15-17和O09，区分writer提交、旧reader快照、主文件hash、receipt validator；同handle注册新连接与错误runtime/context不混用。
- failure/module/step可直达精确case并返回；缺口筛选保留未关联/未有清单/未有逐case映射的区别，旧V01–V05不自动细化。

## 第二遍：按严重度核对工程与语义

### 已解决的高优先级问题

回执额外字段原可覆盖正典caseEvidence并沿用supported。已限制执行字段，正典claim/outcome/refs不由回执改写；RED构造原始材料摘要一致但含额外伪映射的输入，最终拒绝并不向阅读器传入伪映射。

### 已解决的中优先级问题

- case现在绑定测试文件和完整标题；runner的`<atlas>`脱敏路径归一为Core相对路径，避免正确case被误判。初次V06映射失败原始材料保留。
- 观察绑定scenario/case/observation及实际值。hash使用受限字段间比较和形状检查，不能只信hashMatchesDisk=true。坏形状和评估异常留下失败结果，不继续引用旧绿色。
- 新场景的run级说明从case claim单一来源派生，避免WAL runtime说明更新后旧摘要残留；RED检测该实际差异后修正，因共享harness改变再次执行九组。
- prepared冲突引用改为DIVERGENCE断言；四条消费者引用恢复各自实际含义，预期hash限制只落在相关inspection接线。
- delete文件拒绝只映射J05-01；FileWriteError读取cause与日志，DivergenceError.details单独解释。V07恢复后的lifecycle/inspection健康/errors、skip正式写的orphan身份均有硬断言和观察映射。
- 两个浏览器复现已修：case标题被固定顶栏遮挡；普通prose长诊断字段造成手机20px横向溢出。采用锚点scroll-margin和真实文本换行，未裁掉内容。

### 验证过程中的非产品失败

首次新增六个probe通过。增加实际ID观察后，V06-D7完整对象预期漏包含该新字段，九组执行准确报失败；修正为显式断言同一ID后重新执行全部九组，原失败报告未删改。探针类型检查初次缺Core既有AST全局声明，并有一个metadata结构类型错误；在Atlas自己的probe配置中引用真实声明、展开metadata对象后通过，未修改或放宽产品类型。

## 验证结论与保留限制

最终`npm run check`通过56项Atlas测试、格式、阅读器/探针类型、库存、结构、来源、运行材料、渲染/阅读回执、隔离及构建。九组62个选定case通过；四项Core边界测试文件24个case通过。74张实际SVG、三视口32项交互检查通过，最终console error为空。11份原始来源匹配。

源/测试范围是显式有限样本：未重跑全量产品测试，未验证断电、任意并发、外层发布、首次安装或离线安装。V08没有真实落盘证明；V07没有外部embedding调用。新短暂读取失败→orphan观察在Atlas中保留风险，未修产品。R01–R11保持原状态。

当前未发现本次实现范围内未解决的高/中优先级问题；源码/断言的业务含义仍需人工审阅，自动检查不证明全系统正确。工作区治理仍返回config-authority错误，单列且未修复/绕过。范围审计对944项Atlas外文件无新增或修改。
