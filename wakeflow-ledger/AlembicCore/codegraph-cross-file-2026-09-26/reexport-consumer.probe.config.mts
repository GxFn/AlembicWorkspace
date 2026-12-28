import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pluginConfig from '../../../AlembicPlugin/vitest.config.ts';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
export default {
  ...pluginConfig,
  root: core,
  test: {
    include: [path.join(ledger, 'reexport-consumer.probe.test.ts')],
    globals: true,
    setupFiles: [path.join(core, 'test/setup.ts')],
    testTimeout: 60000,
  },
};
