# CodeGraph 字符串提取生产接入

用户继续指令承接上轮：主线开发，Core先验证提交，再作Main/Plugin必要接线；不触碰Agent并行修改、vendor、发布或已安装插件缓存。三仓旧源码已在 `.codex-reference/code-analysis-2026-09-26` 留只读参考。

首条迁移切片按原方案：TS/TSX/JS/JSX符号生产进入官方1.6.0 `CodeGraph.extractFromSource`。非JS以及SDK没有提供的调用/import/export语义继续明确使用Core AST；不把缺失补成0/false，不宣称SourceGraph/Guard/全图索引已迁移。SDK节点是实际符号生产输入，既有AST补充只承担兼容缺口和语法完整性检查。

Core：可复用child process持有SDK，`CODEGRAPH_KERNEL=0`固定WASM路由；只传绑定版本的字符串，不读live源码目录。仅在dataRoot/.asd/codegraph-sessions的唯一scratch子目录init(index:false)，结束关闭并删除子目录。读取版本和record/replay缓存隔离沿用f27749a，SDK/平台/Node/adapter/配置身份进入认证parserHash。原同步分析入口保留，新原生session装配可注入异步symbol extractor。

宿主：Main capture、Plugin capture及live graph接新session；既有Core传递依赖提供SDK，独立插件包不复制另一份SDK依赖。固定runtimeRoot在源码范围内时显式加入inventory排除策略，避免SDK配置污染源码清单。Plugin Plan取消链贯通，shared Graph build使用owner signal，dispose等待结束。Main原有pre-plan job取消注册缺口单独记录，不扩大到整个daemon job重构。

验证：104项现有针对性基线；SDK实测文本B/磁盘A、同一路径B→C、Unicode/CRLF、ID碰撞、重载/声明/参数属性、语法错误、未知语言；真实子进程初始化/查询/取消/timeout/退出/关闭与scratch清理；真实Main/Plugin认证及live查询；全量Core check与外层类型/边界/打包stdio smoke。一个构建所有者，消费者读取dist时不并发重建。

当前Wakeflow旧8月Demand与本次用户直接开发无关，不伪造派发或TargetResult。AGENTS所述craft在新版插件已并入wakeflow-target/references/craft.md，本次沿用其中诊断、最小完整修改、验证与自审方法，不执行无delivery的控制流程。
