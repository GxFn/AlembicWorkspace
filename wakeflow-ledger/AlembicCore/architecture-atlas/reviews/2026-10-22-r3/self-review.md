# 第三轮交叉与阅读复核

语义交叉复核发现两项P2，主窗口均读源码确认并修正：

- 专题06 FileAnalysisSession.readSourceFile只在pending.catch驱逐；正常resolve的结构化not-found/query-unavailable仍缓存。已同步修正narrative、sideEffects、limits和pcf-read-error的残留状态/显式恢复，要求修复后新session/reader重新观察。
- 专题07新图sgp-5/sgp-6由Indexer分别收集诊断、归一和选择状态；函数之间并没有图上暗示的直接调用。边kind改为data，保留owner源码与真实case。

代表视口初验另发现六列功能表把源码路径压成竖排。投影改为每个功能单元标题、独立入口和两列属性表，Git Markdown与浏览器仍同一源。修正后需重新生成、构建并在本轮截图/回执核对。

未发现未处理的P0/P1图谱问题。保留产品R01–R11及正文明确none的未覆盖情形。该记录不宣称产品缺陷已修复或产品测试本轮执行。
