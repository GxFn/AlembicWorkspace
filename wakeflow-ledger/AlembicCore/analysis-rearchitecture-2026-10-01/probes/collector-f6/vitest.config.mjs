import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 宿主级探针：让宿主源码里的 @alembic/core 指向某一份单独构建的 Core（而不是共享的 dist），
// 这样可以在不重建 dist 的前提下对比"改动前的 Core"与"改动后的 Core"。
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
// 外层仓库的 better-sqlite3 是按旧 Node 编译的；探针用 Core 已重编的副本（宿主自己的测试也这么跑）。
if (process.env.SQLITE_ALIAS_ROOT) {
  alias.push({
    find: /^better-sqlite3$/,
    replacement: path.join(process.env.SQLITE_ALIAS_ROOT, 'node_modules/better-sqlite3/lib/index.js'),
  });
}

// Plugin 的源码用 #alias/x.js 引用自己的 lib/<dir>/x.ts；它自己的 vitest 配置里有同样的解析插件。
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
  // 缓存放系统临时目录，不要落在台账目录里（里面会带绝对路径）。
  cacheDir: path.join(os.tmpdir(), 'alembic-probe-vite-cache', process.env.PROBE_TAG ?? 'default'),
  resolve: { conditions: ['alembic-dev'], alias },
  test: {
    include: [path.join(SCRATCH, `${process.env.PROBE_NAME ?? '*'}.probe.test.ts`)],
    globals: true,
    testTimeout: 1800000,
    hookTimeout: 1800000,
    setupFiles: fs.existsSync(path.join(HOST_ROOT, 'test/setup.ts')) ? ['test/setup.ts'] : [],
  },
};
