# 输入记录与重放：集成审查

本轮直接在 main 开发，旧版本已归档为只读参考。此处记录 Core → Main/Plugin 的开发接线，不是发布或 vendor 快照更新。

## 职责与数据流

- `types/projectSourceReader.ts`：只读文件、目录、stat、realpath 和显式解析配置的最小协议。
- `infrastructure/io/ProjectSourceReader.ts`：本机适配、取消绑定和 reader 身份。
- `infrastructure/io/ProjectInputSnapshot.ts`：逐操作记录、不可变字节副本、已知不存在、错误锁存、纯内存重放及最终输入校验。
- 九类内置 discoverer 和九类 ProjectContext 查询：只消费 reader；普通 live 调用保留原行为，认证入口明确启用记录。
- `FileAnalysisSession`：按 reader 身份隔离源码与 AST 缓存；记录与重放各计算一次，批内查询复用。
- `foundation/inputClosure.ts`：将记录转换为认证闭包，字节复用已有 chunk 池；不复制整份源码到 facts。
- Foundation capture：记录查询 → 新 reader 重放并比较输出 → 检查输入未漂移 → 原源码 terminal fence → 构建闭包与版本标识。
- Node host ports：真实宿主接入、运行时 root 绑定，以及新鲜性探测。外层只接线，不复制快照/校验实现。

源码 inventory 与支持输入读集保持两套不同职责。扩大扩展名白名单无法表示空目录、缺失文件、路径别名或全局 scope/preference 的解析结果，因此不采用此替代方案。

## 已复现并修复的主要问题

1. 非源码清单中的 manifest 变化不会改变旧 source vector。新增 input closure 绑定后，支持输入也使旧事实失效。
2. 同一 session 后续 capture 会复用旧源码事实。新增 capture/replay reader 身份隔离；旧宿主无 hook 时保留原有 stale-session 拒绝保护。
3. 仅检查 capture 前后文件内容不能绑定每次分析的实际读取。现在 inventoried bytes 预置到 reader；其余读取完整记录，并与离线计算结果比较。
4. 旧 `catch` 可把输入遗漏吞成空数组/不存在。严格 reader 锁存遗漏和操作失败，查询/session/capture 出口均不能把失败发布成完整认证。
5. 返回快照对象会与记录缓存别名共享；已改为独立副本。字节/config 结果也有独立所有权。
6. 配置编码会把 `/api` 等业务字符串误当路径、排序改变 `Object.keys` 顺序。保留业务字符串和对象枚举顺序，明确路径槽才作运行时重绑定。

## 下游审查发现与接线要求

- Main 直接装配 `NodeProjectContextFoundationHostPorts(session)`，自动获得输入记录入口。
- Plugin Producer 的手写方法包装漏掉 `createInputCapture`，必须显式转发。
- Plugin Runtime live probe 旧算法仅重算源码 entries；新 vector 加入 input closure 后若保持旧算法，会将未变化项目误判为过期。需调用 Core 重新观察已认证读集，再用实际观察所得 closure hash 构建 vector。禁止复制旧 hash 来掩盖支持输入漂移。
- 新鲜性探测只证明同一已认证输入集是否仍然成立；不同 hash 不代表新查询结果已经认证。

## 兼容与后续 CodeGraph 边界

- 旧产物无 input closure 时沿用既有读取/校验语义。任意自定义 executor 不自动获得内置 reader 能力声明。
- 闭包、manifest hash、source vector hash 必须原子出现；新增字段缺省不改变旧 canonical vector 字节。
- 普通 live 查询维持原有 DTO、预算和错误语义；record/replay 不把 volatile mtime 当输入身份。
- 本阶段仍使用既有 AST producer。CodeGraph 的 SDK 语义映射、engine/config 身份、取消与 worker 资源释放属于下一接入阶段，不能因离线重放通过就声称 CodeGraph 已生产接入。

最终验证命令、结果、提交和遗留问题在本目录 `checks.jsonl` 与最终 review 中补齐。
