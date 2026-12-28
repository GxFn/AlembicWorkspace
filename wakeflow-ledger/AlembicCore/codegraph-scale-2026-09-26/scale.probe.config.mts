import path from 'node:path';

export default { test: {
  include: [path.join(import.meta.dirname, 'scale.probe.test.ts')],
  testTimeout: 180_000,
  fileParallelism: false,
  maxWorkers: 1,
} };
