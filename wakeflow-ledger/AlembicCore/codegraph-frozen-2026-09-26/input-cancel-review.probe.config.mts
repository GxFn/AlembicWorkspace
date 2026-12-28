import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
export default { root: core, test: { include: [path.join(ledger, 'input-cancel-review.probe.test.mjs')], globals: true, testTimeout: 30000 } };
