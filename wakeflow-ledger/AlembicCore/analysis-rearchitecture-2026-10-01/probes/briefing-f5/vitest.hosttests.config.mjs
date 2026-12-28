import fs from 'node:fs';
import path from 'node:path';

// 用宿主自己的测试集，对着某一份单独构建的 Core 跑（不动共享的 dist）。
// 同一套配置分别指向"改动前"与"改动后"的 Core，两次失败集合之差就是这次改动对宿主测试的影响。
const SCRATCH = path.dirname(new URL(import.meta.url).pathname);
const CORE_ROOT = process.env.CORE_ROOT;
const HOST_ROOT = process.env.HOST_ROOT;
const pkg = JSON.parse(fs.readFileSync(path.join(CORE_ROOT, 'package.json'), 'utf8'));
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alias = Object.entries(pkg.exports)
  .filter(([, value]) => value && typeof value === 'object' && typeof value.import === 'string')
  .sort((left, right) => right[0].length - left[0].length)
  .map(([key, value]) => ({
    find: new RegExp(`^@alembic/core${key === '.' ? '' : escape(key.slice(1))}$`),
    replacement: path.join(CORE_ROOT, value.import),
  }));
const pluginSourceAliases = new Map([
  ['host-runtime', 'host-runtime'],
  ['infra', 'infrastructure'],
  ['inject', 'injection'],
  ['recipe-pipeline', 'recipe-pipeline'],
  ['service', 'service'],
  ['shared', 'shared'],
  ['types', 'types'],
]);
const plugins =
  process.env.HOST_ALIAS === 'plugin'
    ? [
        {
          name: 'probe-plugin-source-package-imports',
          enforce: 'pre',
          resolveId(source) {
            const match = /^#([^/]+)\/(.+)$/.exec(source);
            const directory = match ? pluginSourceAliases.get(match[1]) : undefined;
            return directory
              ? path.join(HOST_ROOT, 'lib', directory, match[2].replace(/\.js$/, '.ts'))
              : null;
          },
        },
      ]
    : [];

export default {
  plugins,
  root: HOST_ROOT,
  cacheDir: path.join(SCRATCH, `.vite-cache-hosttests-${process.env.PROBE_TAG ?? 'default'}`),
  resolve: { conditions: ['alembic-dev'], alias },
  test: {
    include: ['test/**/*.test.ts'],
    globals: true,
    maxWorkers: 4,
    testTimeout: 30000,
    hookTimeout: 90000,
    teardownTimeout: 10000,
    setupFiles: ['test/setup.ts'],
  },
};
