# 已认证输入读集的新鲜度观察

本切片修复下游 live probe 只重建源码 entries、漏掉新 `inputClosureHash` 而恒不匹配的问题。Core 提供真实重新读取能力，由主代理接到 Plugin 实际 probe；不能把 artifact 中的旧闭包哈希原样复制到新 vector。

## 能力与边界

`NodeProjectContextFoundationHostPorts.observeInputClosureHash({closure, chunks, repositories, controlRoot?, signal?}): Promise<CanonicalSha256>` 先用 hydrate 校验闭包，再按已认证 snapshot 的每条 observation 读取当前 file、directory、stat、realpath、scope-for-folder、scope-for-control-root、discoverer-preference。

- 每次调用创建全新的 Recording reader，不 seed 原文件内容或复用旧缓存。
- roots 命名抽到私有 `createInputCaptureRootBindings`，与 createInputCapture 复用 repository ID / control-root 避重名规则。传入 roots 与闭包 root ID 集合不一致时拒绝，不能猜测绑定。
- 普通 ENOENT / ENOTDIR 已由 reader 记录为新的输入结果，可以继续计算 hash；原存在变缺失、原缺失变存在都会改变闭包。EISDIR 等其他读取错误直接传播；signal 在读取之间和最终 snapshot await 后检查。
- fresh snapshot 与原 replayOutputHash 通过既有 freeze helper 生成新闭包哈希。保留原输出哈希表示“比较同一已认证读集的新鲜度”，不表示重新执行或认证了分析结果。debug 诊断包含观察条数、普通缺失数、是否变化及 `input-freshness-only` 语义。

`shared/sourceConfiguration.ts` 是新的私有 leaf，没有 barrel 加法：folder scope 仍调用原 loadProjectScopeForFolder；control-root 仍从完整全局 scope 文档按 controlRoot.path 首个匹配，供 repo、space 和 freshness 三处共用。偏好使用原 `loadProjectDiscovererPreference`，没有复制 WorkspaceResolver 或偏好解析规则。repo/space 的原 folder→control-root 优先顺序和全部声明保持。

## 文件范围

本次实际修改 `foundation/nodePorts.ts`、`repo/repo.ts`、`space/space.ts`，新增 `shared/sourceConfiguration.ts`；复用 `foundation/inputClosure.ts`，此次无需改它。未改 contracts optional hook、barrel、产品测试或宿主文件；未构建、提交。产品已冻结给主代理整合。

## 证据

- 主代理在既有 `test/ProjectContextFoundation.test.ts` 新增正式 `reobserves the certified input closure...`，先捕获缺方法 RED。
- `closure-freshness-green.log`：该正式用例 1 PASS / 70 skip，覆盖未变化匹配、新空目录 mismatch、移除目录恢复 matched、取消拒绝、整个源树删除 mismatch。
- `closure-freshness-probe.log`：ledger 窄探针累计 18 PASS。新增真实临时 scope registry / preference 流程验证：确认偏好变化使 hash 不同，原偏好字节恢复后相同；全局 scope displayName 改变使 hash 不同；捕获的 missing file 出现后不同，移除后恢复；原 ENOTDIR 保持稳定；文件变目录的 EISDIR 原样拒绝；错误 root 集合拒绝。
- `closure-scope-compat.log`：repo/space 两个现有文件 21 PASS，含真实 JSON snapshot、删除源树后的离线重放。
- 四个改动文件的 Biome 和限定 `git diff --check` 通过。完整命令、退出码在 `checks.jsonl`。

自审另外已交主代理统一处理 Snapshot 入口的畸形 operation 边界：`validateOutcome` 的错误 outcome 早退也必须先校验 operation，避免未知 operation + ENOENT 被当成合法读集；observer 的 future-operation 默认拒绝可作为同一保护。真实 V1 生产快照没有该分支，本切片没有复制一套 Snapshot schema。主代理拥有 Reader 与最终全链检查。
