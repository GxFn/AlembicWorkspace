# 宿主持久化目录与输入范围复核

外层真实测试 `plugin-state-red.log` 显示：Plugin 的 dataRoot 与 sourceRoot 相同时，第二次 capture 把第一次发布到 `context/certified-project-facts/v2` 的 JSON 产物纳入源码 inventory。此前仅处理 `.asd` 不足以覆盖实际宿主写入。只读审查基线 Core `dd1ea8c`；产品、正式测试、build、提交由根线程负责。

## 真实调用链与最小边界

Plugin 的 `capturePluginCertifiedProjectFacts → captureCertifiedProjectFactsV2 → FileCertifiedProjectFactsStore.put/createPreparation` 在 capture 及完整 verify 之后才写 store。`pluginCertifiedStoreRoot` 保持原来的 `dataRoot/context/certified-project-facts/v2`。其 store 的 blobs/artifacts/certification-receipts/store-receipts/preparations 等均位于固定 v2 根之下。

Main 使用同一个目录布局。Main 默认 inventory 不含 JSON，所以未必出现 Plugin 的 JSON 自我收集，但 SDK 的辅助目录读集仍可能观察 store 的祖先和内部目录，不能据此认为 Main 不需要接线。

因此宿主应先验证 ProjectScope 真实来源，再创建完整固定 store 根，规范化 dataRoot/store 路径，并以同一目录声明装配 SDK 发现、inventory 和 Git revision 观察。只创建 dataRoot 不足：publish 新建 context/certified-project-facts/v2 祖先时，已捕获父目录仍会变化。Core 不应搬迁 store、删除已有内容或替宿主写入哨兵文件。

公开可选 `privateDirectories` 由宿主明确声明真实拥有的规范化绝对目录。Core 在会话/ports 构造时复制、排序去重，默认值维持原行为。SDK 将目录声明纳入 `codegraph-input-view`，raw reader 和 sourceFiles 仍完整；宿主 inventory 用同一范围排除自己的产物。此 option 不应暗示所有任意源码数据都可以忽略。

## 已发现的第二个 P2：发布改变 raw Git dirty

仅新增 SDK/源码 inventory 排除不能闭合 publish 后 freshness。`NodeProjectContextFoundationHostPorts.observeRevision` 原来执行未过滤的 `git status --porcelain=v1 -z --untracked-files=all`。若 `.asd` 被 Git ignore、源码全 tracked、store 预创建但为空，则 capture 可以得到 git-clean；publish 新建 store JSON 后则变 git-dirty。Plugin live probe 用该 raw dirty 构造 source revision，仍会报 repository-drift，即使所有 eligible 文件字节和 analysis 输入保持一致。

独立自建 Git 仓库探针已确认，见 `store-freshness-git-probe.json`：发布前 status 为空，发布后仅出现 `?? context/certified-project-facts/v2/artifact.json`，源码未改、store 根预创建、runtime 已 ignore。临时仓库已清理。没有在用户真实仓库写入或提交探针。

根线程已采用修正方案：`NodeProjectContextFoundationHostPortsOptions` 与 `CodeGraphProjectContextOptions` 使用同名可选 privateDirectories；NodePorts 对 Git status 执行真实 literal exclude pathspec，`verifySnapshot` 经 `this.observeRevision` 保持相同范围。SDK 的 ls-files 与 NodePorts status 共用内部 pathspec/environment 适配，避免三套转译。该路径不裁剪 stdout、不制造 dirty，也不忽略范围外变化。

## 必须保持的兼容点

- Record 将宿主明确选择的发现策略写入 input closure；Replay 使用原已记录策略并重绑定来源根，不要求旧 store 目录真实存在，也不按新 dataRoot 重选。当前 session 的新 privateDirs 不应在读取原 policy 前否决合法的旧 Replay。
- 新 privateDirectories 默认缺省，NodePorts 的旧无声明调用保持原 Git status 行为；当前状态目录不能自动成为所有旧 carrier 的排除范围。
- 旧 inventory 排除了某路径，不等于旧 capture 的 Git status 已排除它。因此 Plugin live 以旧 inventory 作为 opt-in 是一种兼容修正，不能泛称全部旧 revision 语义不变。若要求严格保留，应由新 artifact 中可识别的策略/宿主版本证明范围；至少验证旧 carrier 无声明时保持原观察。
- 新 option 的目录列表属于会话配置，应复制后使用；不得因宿主随后修改原数组导致同一个 reader 换策略。
- publish 只允许改变声明的私有根之内。非私有源码改变、相邻近似路径（如 context1 与 context[1]）、新普通文件、已跟踪源码 rename/delete 均必须继续产生 dirty 或 freshness mismatch。
- Core 的 sourceRoot 校验仍必须发生在创建任何 runtime/store 路径之前，避免宿主准备目录把缺失来源变成合法项目。

## 验证边界

建议正式链验证：首次 capture→publish→打开同 artifact→live probe matched；重复 capture inventory 相同；Git clean 源码在 private publish 后仍按声明范围 clean，未声明 ports 仍如实 dirty；发布后 source bytes 真改变会 mismatched；完整离线 Replay 可迁移来源根和 dataRoot；旧无策略 snapshot 和旧 carrier 无声明仍按旧路线。

## Core 5067486 与后续真实边界

Core 的共享 privateDirectories 已在 `5067486` 实现：入口复制/排序/去重，Git 的 literal pathspec/environment 共用内部 `ProjectInputScope`，默认 NodePorts 不过滤，SDK Replay 校验原解码策略而非本次宿主目录。根线程报告定向及全量通过；本子代理未重跑套件。Plugin 后续以新 inventory policy version `pcf-plugin-private-input-v1` 明确选择新 revision 观察范围，旧 carrier 不依赖旧 excludePaths 推断新行为，这关闭了上文兼容歧义。

外层接线后，root 实测 repository-drift 消失，但 publish 后仍有 analysis-input-drift。静态复核确认这不是只由 SDK 造成：

- `GenericDiscoverer.#scanLangStats/#collectFiles` 和 `NodeDiscoverer.#collectFiles` 会递归 `sourceReader.readDirectory`，按目录名跳过 dot/common dirs；非 dot 的 context/certified-project-facts/v2 不会被跳过。
- `repo.ts` 的递归 countFiles，以及 `shared/moduleLayers-module/contracts.ts` 的 readModuleDirectoryFiles 也会读取该层级。
- `FileCertifiedProjectFactsStore.#ensureLayout` 发布才新增 artifacts、blobs、certification-receipts、preparations、leases。预先创建这些固定层仍不彻底，因为后续 artifact hash 目录和 preparation JSON 会继续加入读集。

建议最小修复为会话范围的目录发现 view adapter，位于 Recording/Replay reader 外侧：先由原 reader 记录/重放真实条目，再将同一已捕获 private policy 作用于发现消费者。保留原始 reader、file/stat/realpath/sourceFiles，不全局更改目录事实；保留 reader origin 和 snapshot capability；Record/Replay 同策略；在首个 repo/module 请求前建立策略，不能仍只等待 imported file-flow 创建策略。SDK frozen-io 仍需过滤初始 snapshot 的原始目录。这能避免逐个改动十多个 discoverer，也能覆盖真实 Foundation 的 repo/module 请求。

SourceGraph 当前走 `withCodeGraphAnalysis → extractSymbols`，只消费已读单文件文本，不进入 captured project resolver 或 NodePorts；新 engineHash 已进入其 index identity，因此没有发现本轮新增的 SourceGraph 接线阻断，不建议给 legacy facade 增加没有消费者的参数。Core 多 repo 项目 cache 仍按 reader/rootId、策略键按 projectRoot 隔离，未发现新的串仓错误。当前实际待解决项是 ProjectContext 发现者进入宿主 store 的原始目录读集。

本报告为实现前/中审查输入；root 正在实现上述必要接线。子代理没有把代码静态设计或 Git 原因探针作为整个宿主链完成证明，也没有运行构建或大测试套件。
