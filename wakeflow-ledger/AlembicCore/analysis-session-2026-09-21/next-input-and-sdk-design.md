# 后续输入闭包与 CodeGraph 接入边界

这是本轮只读追踪得出的下一实现设计，不是已实现能力。原迁移目标不变；本轮先完成了实际源码和AST会话复用。

## 完整输入闭包

不能把源码inventory当文件系统：必须记录 readFile(bytes)、readDirectory(含空目录/被排除目录marker)、inspect(type/mode/size/mtime及明确ENOENT/EACCES)、realpath。记录成功、已知不存在、失败，重放缺失操作是UNCAPTURED_INPUT而不是false或空数组。reader不套源码extensions/exclusions，过滤仍由遍历者负责。目录、支持配置、负向探测与realpath都需要终态核验，独立版本/hash绑定，不改源码inventory计数。

现有repo/space/discovery有大量catch吞错，重放缺口必须在reader锁存并于会话出口检查，不能被旧fallback转成完整成功。配置传递读取（workspace成员、Boxfile.local/spec、子CMake）自然扩展read-set。六个字符串parser不需要I/O改造。

建议边界：纯reader契约置于types或infrastructure/io，真实/记录/重放实现由infrastructure承载；service分析会话组合它，core discovery仅消费此能力，不能反向import service。九个discoverer公开方法已有async，可逐层await私有helpers；不要混入同步live旁路，也不要把some改成some(async)。保留R0工厂隔离和legacy对象串行；不能证明用reader的旧扩展只保留live兼容，不获得完整认证保证。

重点文件：repo/repo.ts 的root/manifest/source-root/入口/顶层区域helpers；space/space.ts 的scope/目录/路径观测；九个core/discovery实现；DiscovererRegistry/Preference；CustomConfig→ProjectMarkers 的配置定位。Registry→WorkspaceResolver构造还会访问ProjectRegistry及全局projects.json，所以应明确冻结acceptedScope、resolved dataRoot和preference（null为明确没有），复用纯选择逻辑，避免重放时偷读全局状态。

验证：源码-only inventory仍保留manifest事实；node_modules/.dart_tool marker与空目录可重放；子manifest/local/spec改动可检测；缺失配置随后出现使终态核验失败；删一条观测必须拒绝重放；live registry/preference改变不影响accepted输入；symlink归属变化被检测；捕获后移走源树仍可重放完整请求计划。预计20–24个源码文件，不能通过扩大extensions就假称完成。

## SDK兼容事实

对照已安装的官方1.6.0发布包，不是只根据README：

- 一次ExtractionResult可提供nodes/contains与未解析引用，但不能无损填满旧symbols/imports/exports/callSites。imports缺local bindings/typeOnly，exports不覆盖全部statement/re-export；可复用同文本的已有受限投影。
- calls/instantiates引用缺argCount、isAwait、callType、receiverType，部分this/super receiver已丢失。不得补false/0/function或当作已解析关系。
- WASM ID输入只有filePath/kind/name/startLine，缺container/column；同一行同名方法会冲突。不能用Map<id,parent>静默覆盖；需要真实native/WASM对照。
- class overload/method signature、constructor参数属性、箭头字段/React component等收录或kind与旧Core不同。端到端接入先明确能力覆盖；不把少节点解释为真实不存在。
- SDK列单位要用同一行含中文/emoji的样本及CRLF核验，之前前一行Unicode注释样本不足以证明列偏移。错误数组为空也不等于语法/覆盖完整。
- 继续由Alembic normalize生成稳定refs，不能直接公开SDK ID、updatedAt、durationMs，也不能用visibility替代export语义。

首批正式适配必须包含文本B/磁盘A、B→C、同一行同名成员、overload、import/export变体、call metadata缺失、未知扩展/缺grammar/语法错误、两种运行路由与重复提取稳定性等真实样本。迁移期若保留AST补充或fallback，要明确engine/coverage与诊断，不宣称一次CodeGraph已替代全部AST，也不永久保留两套活动全图。

## 宿主接线

Main/Plugin certified producer 已在本轮接入整批Core会话。后续SDK仍需真实生产/消费、engine/config身份、worker和资源生命周期：Plugin实时graph在ProjectGraphProvider.buildGraphUncached内创建每次build的executor，并贯穿1982附近全局执行点；显式filePath分支优先于certifiedEnvelopes，不能只改capture。其owner signal属于共享build，不能用首个consumer的取消信号杀掉其他consumer的worker。

Plugin Plan取消链当前 embedded-executor→McpServer runtime/ctx→PlanToolContext→capture有传递缺口；R2 worker加入时必须一起修。BuildSessionManager.dispose也要等待worker退出。runtime使用独立packages/alembic-runtime/package.json，只改根依赖会造成安装包缺SDK。SDK公开根ESM default导入已验证，禁止复制腾讯平台包内部MCP ToolHandler深导入。

legacy Main WorkflowFacts/ConsumerFacts，Plugin project-context-analysis/ModuleService/live graph仍有多次全局查询；本轮普通execute内部已经复用嵌套工作，尚未将这些批次全部切到显式会话。后续按实际调用链接入，不把已经无生产调用的旧Main collector mock当接线证据。
