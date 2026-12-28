# CodeGraph 按需输入桥：实施与兼容设计

用户确认继续减少 SDK 补齐输入时的整图重建。基线 Core main 991b1f6，Main/Plugin 状态见 baseline.json。主线程负责实现、构建和提交；三个子代理只读调查和独立复核。不是旧 August Wakeflow demand，不创建派单/状态机记录。

1. 保留固定 SDK 1.6.0、原 child/wasm/liftoff 隔离和公开 indexFiles/resolveReferences。公开 API 调查未找到 FS/provider 注入；纯提取+手工入库未证明等价，不采用。
2. 使用 Node 官方额外双向 pipe fd4。child 在 frozen-io 安装前私有捕获原生读写函数；SDK 不获得通道权限。长度分帧及请求/序号绑定；父端异步调用原 reader，child 同步等待真实 outcome 后继续读取。
3. 父端只返回单项事实，不重新导出全 snapshot。真实 ENOENT/ENOTDIR 可返回；其他错误、Replay 缺口、取消、越界和断管终止任务。不能让 SDK 吞掉控制失败并发布 ready。返回前检查无在途输入；终态 reader verify/独立 Replay 保持。
4. 替换 needs-input→整图重建循环。每个 record/replay 输入视图分别运行一个真实项目图；不要跨视图复用图或保留失败图。旧 V1 snapshot 格式和公开 DTO/ref 语义不变，新引擎策略身份升级。
5. 正式真实 SDK 回归证明一次项目调用、配置/Git/negative 闭包、删源重放、输入期间取消和迟到结果隔离。保留旧相关断言；主线程跑 Core check、提交，再验证现有 Main/Plugin 与隔离安装包。

## 预算和超时兼容

源文件 2,000、源码 32 MiB、公开查询预算不变。旧 64 次尝试 × 每批 4,096 个缺口是发现协议的两维限制，不再把它描述成新桥的轮数。本轮将支持读取约束改为每图最多 262,144 个去重动态请求，保留旧最大累计读取量；取消单批缺口限制是执行协议变化，可能允许旧路线因单批过大而拒绝的输入，不能声称两维准入完全等价。不会以单图 4,096 上限收紧旧的成功路径。

SDK 的 30 秒计算等待在父端执行 reader 时暂停，恢复时使用剩余时间，不为每次输入重置总计算计时。这样不把原来发生在 SDK 尝试之间的父端 IO 突然计入 SDK timeout；owner/request 取消始终有效。父端关闭要中止当前请求、破坏通道并 kill/wait exit；不能依赖阻塞中的 child JS timer 或 disconnect 回调。

单项 response 的最大可传字节遵循帧长度和进程内存的既有实际限制；传输不得截断响应。小请求帧设协议校验上限，用于拒绝异常 worker 数据，不扩大源 IO 权限。

Windows 支持来自 Node 22 官方源码，尚无本机实机验证；报告保留该风险，不增加未经证明的 fallback 或改用 overlapped pipe。运输原型已在 Node 22.23.2/macOS arm64 通过大响应、EOF、取消等 9 项检查。

## 外层验证发现的必要接线修复

Core 6721f8e 的 Main/Plugin 重叠目录测试暴露 runtime 路径别名和扫描到临时图的问题，dd1ea8c 已增加 canonical runtime 与可移植 SDK 发现策略。进一步扩展既有 Plugin 回归为连续两次 capture，真实复现旧认证 JSON 被再次列为源码；store 位于 `dataRoot/context/certified-project-facts/v2`，并不位于 `.asd`。Main 也使用同一目录布局。

据原用户“整理接口对接、Core 先修复、Main/Plugin 必要接线”授权，后续增加两处既有公开 options 的同名可选 `privateDirectories`。宿主明确声明规范化绝对私有目录，Core SDK 记录其发现策略，Node host ports 用真实 Git status pathspec 排除这些目录，宿主 inventory 同步排除。默认行为保持原值，不修改原始 reader 事实或显式 sourceFiles。捕获前只创建固定私有目录，保持发布后的祖先目录项稳定；不迁移旧 store 路径、不预写哨兵文件制造 Git dirty。

Core 先跑新 RED/完整检查并提交，再改 Main/Plugin 的真实生产/消费装配；Agent、Dashboard、vendor、发布缓存仍不修改。新宿主 inventory policy 使用可识别的新 version，Plugin live probe 仅对新版本使用新 revision 私有目录范围，旧产物保留其旧观察语义。Core 私有 Git pathspec 转译提为单一内部 helper，避免 SDK 与 revision 分叉。

额外验证必须覆盖：重复捕获库存不增长、发布后 immediately fresh、真实 Git clean→发布仍 matched、普通源码变化仍 mismatched、旧 policy 不获得新排除。Core 的目录迁移测试保持 root basename 不变，因为 V1 root.label 本就是身份字段；改变 label 产生新 hash 是原有契约，不为测试修改。

## 2026-10-01 续作与完成

网络中断后确认 core-discovery-check 已完成且exitCode=0，继续同一主线工作。063adf2 将目录发现 facade 接到 Foundation；Main 9c6092f / Plugin 2e6e917 完成真实接线。Main 的失败 readiness 测试改查固定目录为空：预建稳定空目录是设计内准备动作，并不等于发布认证产物，不新增删除共享目录的恢复逻辑。最终执行状态、完整hash、包验证与遗留平台风险见 review.md 和 final-state.json。没有推送、发布或修改安装缓存。
