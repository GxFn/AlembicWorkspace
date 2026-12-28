import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openAlembicDatabase } from '../../../AlembicCore/src/database.js';
import { pathGuard } from '../../../AlembicCore/src/io.js';
import { createAlembicRepositories } from '../../../AlembicCore/src/repositories.js';
import { SourceGraphIndexer } from '../../../AlembicCore/src/service/source-graph/SourceGraphIndexer.js';
import { SourceGraphIndexer as BaselineIndexer } from '../../../AlembicCore/dist/service/source-graph/SourceGraphIndexer.js';

test('retains an existing SDK source graph dependency on a directory whose name contains a dot', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'candidate-dot-directory-'));
  let runtime;
  const quiet = process.env.ALEMBIC_QUIET;
  process.env.ALEMBIC_QUIET = '1';
  try {
    await fs.mkdir(path.join(root, 'src/feature.v2'), { recursive: true });
    await fs.writeFile(path.join(root, 'src/feature.v2/index.ts'), 'export function helper() { return 1; }');
    await fs.writeFile(path.join(root, 'src/main.ts'), "import { helper } from './feature.v2';\nexport function run() { return helper(); }\n");
    pathGuard.configure({ projectRoot: root, knowledgeBaseDir: 'Alembic' });
    runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
    const { sourceGraphRepository } = createAlembicRepositories(runtime.connection);
    const input = { projectRoot: root, projectScope: 'src', codeGraph: { dataRoot: path.join(root, 'runtime') } };
    const before = await new BaselineIndexer(sourceGraphRepository).buildFull({ ...input, generationId: 'baseline-dot-directory' });
    const after = await new SourceGraphIndexer(sourceGraphRepository).buildFull({ ...input, generationId: 'current-dot-directory' });
    const expected = [['src/main.ts', 'src/feature.v2/index.ts']];
    expect(before.edges.map((edge) => [edge.fromFilePath, edge.toFilePath])).toEqual(expected);
    expect(after.edges.map((edge) => [edge.fromFilePath, edge.toFilePath])).toEqual(expected);
  } finally {
    runtime?.close();
    if (quiet === undefined) delete process.env.ALEMBIC_QUIET;
    else process.env.ALEMBIC_QUIET = quiet;
    await fs.rm(root, { recursive: true, force: true });
  }
});
