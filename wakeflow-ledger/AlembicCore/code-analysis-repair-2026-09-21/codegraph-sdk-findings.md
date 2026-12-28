# CodeGraph 1.6.0 发布包隔离验证

使用官方 npm 发布包 `@colbymchenry/codegraph@1.6.0`，平台包 `codegraph-darwin-arm64@1.6.0`。`npm install --ignore-scripts --save-exact --no-audit --no-fund` 只在临时目录运行，主项目 package.json/lockfile 未修改。安装位置、命令及耗时见 codegraph-sdk-{location,install}.json；精确依赖及 integrity 见 codegraph-sdk-package-lock.json。

官方来源：[v1.6.0](https://github.com/colbymchenry/codegraph/releases/tag/v1.6.0)、[SDK shim](https://github.com/colbymchenry/codegraph/blob/v1.6.0/scripts/npm-sdk.js)、[公开API实现](https://github.com/colbymchenry/codegraph/blob/v1.6.0/src/index.ts)。实际发布包内容另由本地 installed package 检查，不将 main 源码等同发布产物。

## 实测

Node v22.23.2、darwin-arm64，进程参数 `--liftoff-only`，本进程关闭 telemetry。仅调用公开根入口、initGrammars/loadGrammarsForLanguages/CodeGraph.init({index:false})/extractFromSource/getStats/close，不使用内部MCP ToolHandler，不配置Codex插件，不修改用户代码目录。

6个最小样本均提取到传入文本B声明的目标符号，未提取同路径磁盘A的DiskOnly；磁盘A保持原样。TS/TSX/JS/Swift/ObjC/ObjC++均无extraction errors。重复相同路径传入C后得到C符号。提取前后节点/边/文件及各kind计数全为0，未把提取结果持久化。记录全文（无volatile node.updatedAt）在 codegraph-sdk-probe-result.json，实际脚本与输出在同目录 probe.mjs/log 文件。

第一次 probe 把 getStats 的 lastUpdated 也纳入完全相等断言，导致测试自身失败；它在空图返回当前时间。修正只排除此volatile字段后通过，没有修改SDK。原始前后stats保留在结果JSON。此结果不能证明无任何数据库初始化写入：init本身创建scratch图数据库。

## 接入必须处理的事实

- 实际CJS shim通过module.exports重导出平台包。原生ESM `import()` 的命名 `CodeGraph` 为undefined，default.CodeGraph与公开根require得到function。不能直接照类型声明写命名ESM导入。公开根的default import已通过TypeScript 5.9 NodeNext/strict编译（api-smoke.mts/json），运行时default.CodeGraph亦存在；可在唯一模块加载边界采用该入口，禁止复制腾讯的平台包深导入路径。
- instance.extractFromSource是同步方法，原始ExtractionResult还有errors/unresolvedReferences等字段；不能只映射nodes数组就称成功。
- 目标类的提取不等于全部成员覆盖。当前ObjC样本有声明类，但方法声明未成为独立节点；本次未对全部语言符号/列单位/继承/调用关系作准确率承诺。
- scratch init依旧建立.codegraph。真实sourceRoot/indexRoot分离、worker隔离、取消/超时、资源上限与清理、parserHash绑定和所有宿主生产消费接线仍须实现/验证。
- 本次正常close且进程退出，不是压力测试；RSS只记录单次观测，不能用于性能结论。

下一实施顺序保持：统一分析会话与完整输入闭包 → 固定版本SDK到真实file-symbols生产/消费路径 → 图索引及其它语法能力迁移 → 有替代证据后清理旧实现。本轮尚未完成正式CodeGraph接入。
