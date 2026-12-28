import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { nodeProjectSourceReader } from '../../../AlembicCore/src/infrastructure/io/ProjectSourceReader.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSession.js';

test('owner abort during the final accepted-work drain cannot publish an earlier callback result', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codegraph-owner-drain-'));
  const file = path.join(root, 'source.ts');
  await fs.writeFile(file, 'export const value = 1;');
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const owner = new AbortController();
  let queryError;
  const reader = {
    ...nodeProjectSourceReader,
    async readFile(filePath, options) {
      const bytes = await nodeProjectSourceReader.readFile(filePath, options);
      entered.resolve();
      await release.promise;
      return bytes;
    },
  };
  const batch = withCodeGraphProjectContextSession({ dataRoot: path.join(root, 'data'), signal: owner.signal }, async (context) => {
    void context.execute({ kind: 'source-slice', scope: { projectRoot: root }, payload: { filePath: 'source.ts' } }, { sourceReader: reader }).catch((error) => { queryError = error; });
    return 'callback returned before accepted query finished';
  });
  try {
    await entered.promise;
    owner.abort(new Error('cancel while draining accepted query'));
    release.resolve();
    await assert.rejects(batch, { name: 'AbortError' });
    assert.equal(queryError?.name, 'AbortError');
  } finally {
    release.resolve();
    await batch.catch(() => {});
    await fs.rm(root, { recursive: true, force: true });
  }
});
