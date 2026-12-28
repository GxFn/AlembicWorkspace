# 主线分析正确性修复

用户确认继续，并建议为大改保留旧源码参考。已按当前main提交保存四仓只读git archive快照于workspace的.codex-reference；不是新开发分支，不在参考副本修改。工作继续在main，保留其它窗口的并行改动。

本批落实前置review的R0：项目发现隔离、冻结事实一致性、完整generation读取与增量/查询预算正确性。以已归档真实RED为依据，在已有测试文件增加必要回归，然后实现、分模块验证、Core组合检查及真实消费者验证后提交。

工作分配：主线程负责foundation PC-1与整体源读取设计；bounded agent负责D-1 discovery请求隔离；bounded agent负责SG-1/2/5索引完整性。分文件避免覆盖，不由子agent提交或构建共享dist。其它P2及CodeGraph SDK迁移按前序设计继续推进，不把接口占位当接入完成。

保持现有exports、短source ref hash、error/cancellation语义和旧artifact读取兼容；新事实身份必须有真实生产方和消费者。任何改变捕获保障范围的设计先对真实请求、失败和版本绑定做复核。

已追加同一R0修复内的SG-3/4（导入规则与live文本核验）及PC-2/3（多owner歧义与目录失败诊断）。PC-1本批先封堵共用source loader的已观察ABA内容漂移，未将未收录manifest/目录等输入谎称完整冻结。R1完整输入闭包仍是后续实施事项。已在独立临时目录完成固定CodeGraph 1.6.0官方发布包小样本SDK验证；正式产品依赖未变。
