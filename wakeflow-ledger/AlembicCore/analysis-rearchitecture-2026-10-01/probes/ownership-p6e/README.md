# 模块归属对照探针（P6e）

两个探针都以 `CORE_ROOT` 指向的一份 Core 源码为根运行（`vitest --config vitest.config.mjs`，`root` 取 `CORE_ROOT`）：

- `ownership.probe.test.ts`：对 `OWNERSHIP_ROOTS` 里的每个项目，记下 repo 查询给出的语言统计、构建目标、模块划分，
  再用主体与 Plugin 的清单策略列出认证清单，比较每个文件"按路径猜"的归属与"按划分"（路径前缀最长的模块）的归属。
- `capture.probe.test.ts`：对 `CAPTURE_ROOTS` 里的每个项目做一次真实的认证捕获（主体的清单策略、不带归属目录），
  记下清单归属、请求矩阵、就绪结果、失败请求的诊断与耗时。

"改动后"的 Core 是 `data/p6e-experiment.patch` 打在 `d33122e` 上得到的草稿副本（发现层的三处修补 + 清单归属改用划分）。
