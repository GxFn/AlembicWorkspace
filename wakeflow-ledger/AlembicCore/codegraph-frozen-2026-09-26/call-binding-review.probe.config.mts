import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
export default { root: core, test: {
  include: [path.join(ledger, 'call-binding-review.probe.test.ts')], globals: true,
  setupFiles: [path.join(core, 'test/setup.ts')], testTimeout: 90000,
} };
