# SDK 宿主状态目录视图复核

该补充由外层真实验证发现：dataRoot 位于 sourceRoot 内时，SDK 的辅助目录/Git 发现会观察自身不断变化的 session 文件，导致真实输入 verify 漂移；macOS `/var` 与 `/private/var` 别名还会使 lexical runtime 防线失配。只读审查基线 Core `6721f8e`，实现由根线程负责，本子代理只读取 WIP 并在自建临时 Git 仓库运行只读命令探针，没有产品/正式测试编辑、build 或提交。

## 方案边界

canonical runtimeRoot + 记录为 `codegraph-input-view` 的 SDK 发现策略可以解决该问题，同时保持原始 reader 事实。策略只负责过滤 SDK 目录发现中的宿主 `.asd` 项，不改 Foundation sourceFiles，不把任意源码目录从显式文件输入中删除。raw `readDirectory` 仍捕获真实有序条目；只要 SDK 不进入 `.asd`，它的 session 增删不会改变父目录中稳定的 `.asd` 名字。

过滤必须位于冻结视图层，既处理初始 snapshot 中已有的 directory 事实，也处理桥上新回传的目录事实。仅过滤动态读取会让完整 Replay 再暴露原始 `.asd` 条目。直接请求 CodeGraph runtime 的原有防线仍应保留，目录排除不能被当作授权读取私有目录。

`codegraph-input-view` 是显式记录的语义输入。新的 Record 由当前宿主选择并记录；Replay 以原记录策略重新绑定源码根，不能按本次 dataRoot 改写。旧 snapshot 没有该行时可维持旧空策略，但必须在调用 `readConfiguration` 前判断是否记录，不能先触发 uncaptured 锁存再 catch 回退。freshness 应读取 prior 策略并重新记录同一语义配置，逐条重新观察物理读集；遗漏策略行会使所有新闭包无条件变化。

## 本轮发现及修复复核

1. **不同策略的 Git seed 不可混用。** 草稿把所有已有 Git observations 放入 worker，而 `active.git.find` 只匹配 cwd/SDK args。若 reader 已有旧空策略观察，新 view 可能误用其 stdout。最终 WIP 已把 excludedDirectories 加入 Git request/key，worker seed 匹配也检查策略。独立实际资源探针通过，见下文。
2. **新 Git key 必须使用 portable 分隔符。** 草稿把 `path.relative(cwd, excludedDirectory)` 直接写入 hash；POSIX 的 `data/.asd` 与 Windows 的 `data\\.asd` 会生成不同 key，跨平台 Replay 无法命中既有记录。最终 WIP 新策略分支已统一 `/`，旧空策略 key 保持兼容。代码复核通过，本机没有 Windows 运行验证。
3. **继承的 Git pathspec 环境可以禁用排除。** 自建 Git 实测：在 `GIT_LITERAL_PATHSPECS=1` 环境下，`git ls-files -z -o --exclude-standard -- . ':(exclude,literal).asd'` 输出 `.asd/state` 和 `source.ts`；未设置时只输出 `source.ts`。最终 WIP 在注入排除 pathspec 时清理 `GIT_LITERAL_PATHSPECS`、`GIT_GLOB_PATHSPECS`、`GIT_NOGLOB_PATHSPECS`、`GIT_ICASE_PATHSPECS`，旧空策略执行保持原语义。四个环境逐项独立运行实际 Git/Recording/verify 均通过。

## Git 探针结果

使用自建临时仓库，创建 `.asd`、`data[1]/.asd`、相邻 `data1/.asd`、子目录源码，只添加自己的 source.ts 到临时 index。现有四组 ls-files（tracked recurse-submodules、untracked、untracked directory、ignored directory）追加 `--` 和 `:(literal,exclude)` pathspec 后均正常 exit 0；`data[1]/.asd` 的排除不会误伤 `data1/.asd`。所有临时目录由上下文自动删除。

`--directory` 可能仍返回已排除路径的 ancestor `data[1]/`，说明 Git 排除不能替代 frozen-io 的目录子视图过滤。前者限定 Git 的实际输出事实，后者防止 SDK 进入 ancestor 后再次发现 `.asd`。不得为了通过 verify 在拿到 stdout 后伪造或截断文本。

## 独立修复后验证

`input-view-seed-probe.mjs` 直接导入当前真实 `frozen-io.mjs`，以三组明确的合成 seed 事实检查私有匹配边界，没有用它代替 SDK 功能集成。无策略 seed、另一策略 seed 均触发一次新 bridge 读取；相同策略 seed 不触发 bridge；三组重复读取均命中正确缓存。**3/3 PASS**，见 `input-view-seed-probe.json` 与同名 log。

`input-view-git-probe.mjs` 使用当前实际 `readCodeGraphGitInput`、Recording/Replay reader 和自建真实 Git 仓库。四个 pathspec 环境分别测试：带 `[` 的精确状态目录被排除，邻近 `data1/.asd` 和源码仍保留；无策略与带策略形成两个不同 observation key；reader.verify 通过。随后删除真实仓库，换成不存在的新根，Replay 的 Git request/cwd/排除目录均正确重绑且 stdout 相同。**5/5 PASS**，见 `input-view-git-probe.json`、`input-view-git-probe-final.log`。总计 8 项独立检查，未跑产品构建或正式大套件；探针临时目录全部清理。

当前三个发现均已由根线程修复并复核，本子代理没有剩余已确认阻断问题。完整 Git/non-Git 重叠 dataRoot、迁移 sourceRoot/dataRoot、`observeInputClosureHash`、旧 snapshot 和外层安装包验证仍由根线程的正式链完成，不能将本报告当作替代验收。

已指出一处测试语义陷阱：V1 `snapshot.roots.label` 原本取根 basename，`project` 改名为 `relocated` 会使 closure hash 变化，不应因此修改既有 label/hash。验证纯位置迁移时，应保留 basename、改变父目录，或独立比较 portable observations。这个测试注意事项与新视图策略是否可重绑是两个不同问题。
