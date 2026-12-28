# CustomConfigDiscoverer reader 接入 review input

范围仅 `AlembicCore/src/core/discovery/CustomConfigDiscoverer.ts` 与新增私有 `ProjectSpecLocator.ts`。没有修改六个 parser、base/Registry/index/Reader、共享测试文件或 package 配置；没有 build、commit、全量检查。提交由根任务统一处理。

实现将原生存在性、文本及目录读取全部接入继承的 ProjectSourceReader：18 个 private IO helpers 与调用链逐层 await；marker any/all/ordered 与 antiMarkers 使用顺序短路 helper。Boxfile/Boxfile.local/spec、YAML/XcodeGen/Melos、Starlark/Bazel/Buck/Pants、Gradle、CMake、Nx、Flutter、RN、启发式模块及源码枚举均保留原排序、深度/数量限制、metadata 与 parser 输入。普通 IO/格式错误保留旧 fallback；AbortError、PROJECT_SOURCE_INPUT_UNCAPTURED 与 reader.assertComplete 失败向上传播。

ProjectSpecLocator 保留一级非点目录枚举顺序及 DEFAULT_KNOWLEDGE_BASE_DIR 回退，直接由 reader 探测 SPEC_FILENAME，不再调用 getProjectSpecPath 的 native 目录探测。没有新增 shared/public barrel 导出。完成接线后声明 supportsSourceReader=true。

## 顺序证据

- `custom-baseline.log`：现有 MultiLanguageParsers 的 CustomConfig 12 项通过。
- `custom-reader-red.log`：13 个 live fixture 先确认实际 target 产出，再注入虚拟目录 reader，全部因原实现绕过端口而失败；缺失记录控制用例亦失败，共 14 RED。
- `custom-reader-green-final.log`：相同 probe 14 项通过。虚拟 reader 与默认 live reader 的 detection、targets、source files、dependency graph 全部相等，仅将不同测试根规范化。
- `custom-live-green.log`：现有 CustomConfig 12 项仍通过。共享文件中其他代理新增的测试未编辑，本命令只选择 CustomConfig describe。
- `custom-scoped-lint.log`：两产品文件 Biome 通过；git diff --check 通过。
- `custom-typecheck.log`：使用 `custom-typecheck.mjs`，仅对两产品文件请求语法/语义诊断，0 diagnostics；未 emit、未运行全仓 typecheck。

复跑 probe：从 AlembicCore 执行 `node node_modules/vitest/vitest.mjs run --config ../wakeflow-ledger/AlembicCore/source-input-closure-2026-09-21/custom-reader-vitest.config.mts`，使用本轮 Node 22 runner。probe/config/typecheck 脚本全部位于本目录，可供根任务转入长期测试；没有占用 MultiLanguageParsers/MultiFileAstAndDiscovery 的编辑权。

第一次 GREEN 尝试 13/14 通过，Gradle 用例暴露的是虚拟 stat 未消除目录路径尾斜杠。修复 probe 的路径规范化为 path.resolve 后通过；产品没有为这个测试实现修改行为。原日志 `custom-reader-green.log` 保留。

## 自审与边界

规格自审：没有 native fs 调用、some(async)/every(async) 或未 await 的 private async 调用；唯一新增依赖为真实 Reader 与私有 spec locator。代码自审未发现本切片阻断项。

此 probe 验证输入端口替换与既有业务输出，不是完整持久 read-set 记录/重放或 Foundation 认证的验收。后者、终态核验及 sourceRoot 移走后的整链验证由根任务负责。历史构建语法覆盖与原 parser 限制未扩展。
