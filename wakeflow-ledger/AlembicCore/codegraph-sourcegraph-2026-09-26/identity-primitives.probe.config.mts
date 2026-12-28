import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ledger = path.dirname(fileURLToPath(import.meta.url));
export default {
  root: path.resolve(ledger, '../../../AlembicCore'),
  test: {
    include: [path.join(ledger, 'identity-primitives.probe.test.ts')],
    globals: true,
  },
};
