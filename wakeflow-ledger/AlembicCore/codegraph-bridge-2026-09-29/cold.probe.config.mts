import path from 'node:path';
const core = path.resolve(import.meta.dirname, process.env.BRIDGE_SOURCE === 'baseline'
  ? '../../../.codex-reference/codegraph-bridge-2026-09-29/AlembicCore-991b1f6'
  : '../../../AlembicCore');
export default { root: core, resolve: { alias: { '@probe/core': path.join(core, 'src') } }, test: {
  include: [path.join(import.meta.dirname, 'cold.probe.test.ts')], testTimeout: 180_000, maxWorkers: 1,
} };
