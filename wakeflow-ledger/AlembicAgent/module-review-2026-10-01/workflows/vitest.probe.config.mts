import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../vitest.config.ts';

// 审阅探针配置：只运行 tmp/review-probes 下的 *.probe.test.ts；源码别名与仓库配置一致。
// tmp/ 被 git 忽略，探针不会进入提交、lint 或验证下限统计。
const probesDir = fileURLToPath(new URL('.', import.meta.url));
export default mergeConfig(
  base,
  defineConfig({ test: { dir: probesDir, include: ['**/*.probe.test.ts'] } })
);
