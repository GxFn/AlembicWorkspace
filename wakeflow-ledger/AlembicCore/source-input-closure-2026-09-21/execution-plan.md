# 完整分析输入读取与重放

用户确认继续上一批下一步：在 main 补齐 manifest、目录/存在性、realpath 与已接受 scope/preference 输入闭包，保留现有事实生产能力和错误语义。最小环是实际 ProjectContext 九种查询/内置发现器经统一 Reader 记录并重放，在源目录移走后仍得到同一份可移植审计结果；缺少操作记录必须失败，不能被现有catch伪装成空结果。Core先实现验证提交，必要外层接线按已有授权后做。

计划：①固定只读参考和相关基线，定义可运行Node读取适配及记录/重放；②按不重叠文件组改造九个discoverer、repo/space与文件/目录/导入读取；③显式捕获scope/preference，去除分析期间全局读取旁路；④Foundation实际捕获接入、终态核验及移走源树重放RED/GREEN；⑤保留旧artifact读取兼容，完成Core及必要宿主验证后提交。

source inventory与支持输入保持分开；不扩大extensions伪造闭包，不做全局fs monkeypatch，不把unknown输入当ENOENT；所有实体功能继续真实可运行。长期材料在此ledger，不写Wakeflow旧demand状态。Root独占构建，共享dist在消费者验证期间不重建。
