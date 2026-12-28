# 跨文件依赖修复接入

Core先提交`4cf801fea4e8c9e9892b001fe655790563af6429`，Main通过原file依赖和包入口消费。Main产品接线不变；唯一改动是既有ProjectContextCertifiedAdapters测试只核验真实公开SDK engineHash，不再重复硬编码Core私有投影版本。真实SDK方法符号、SQLite、session signal、scope、fresh-noop和捕获重放断言保留。

Main提交`fa95c26483115c6d10b319802bdc2f2a5541d27a`，build:self通过、完整该测试文件22 PASS、Biome/diff/hook通过；提交后postbuild刷新。没有改Agent并行工作或其它Main产品文件，未发布/推送。

Core2496 PASS/1原有SKIP、Plugin72 PASS及真实隔离包验证见 [跨文件审查记录](../AlembicCore/codegraph-cross-file-2026-09-26/review.md)。完整SDK跨文件调用索引尚未接通，后续按同目录integration-design.md的冻结输入/归属边界推进。
