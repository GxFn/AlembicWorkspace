import path from 'node:path';
const SCRATCH = path.dirname(new URL(import.meta.url).pathname);
export default {
  root: process.env.CORE_ROOT,
  cacheDir: path.join(SCRATCH, `.vite-cache-${process.env.PROBE_TAG ?? 'default'}`),
  test: {
    include: [path.join(SCRATCH, '*.probe.test.ts')],
    globals: true,
    testTimeout: 1800000,
    hookTimeout: 1800000,
  },
};
