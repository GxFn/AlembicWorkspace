import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { openAlembicDatabase } from '../../../AlembicCore/src/database.js';
import { pathGuard } from '../../../AlembicCore/src/io.js';
import { createAlembicRepositories } from '../../../AlembicCore/src/repositories.js';
import { SourceGraphIndexer } from '../../../AlembicCore/src/service/source-graph/SourceGraphIndexer.js';

test('does not persist module relations from documentation strings through the real SDK and SQLite', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'module-syntax-graph-'));
  const projectRoot = path.join(root, 'project');
  let runtime;
  const priorQuiet = process.env.ALEMBIC_QUIET;
  process.env.ALEMBIC_QUIET = '1';
  try {
    await fs.mkdir(path.join(projectRoot, 'src'), { recursive: true });
    await fs.writeFile(path.join(projectRoot, 'src/example.ts'), `export const documentation = "const loader = require('./ghost')";\n`);
    await fs.writeFile(path.join(projectRoot, 'src/ghost.ts'), 'export const value = 1;\n');
    pathGuard.configure({ projectRoot, knowledgeBaseDir: 'Alembic' });
    runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
    const { sourceGraphRepository } = createAlembicRepositories(runtime.connection);
    const dataRoot = path.join(root, 'sdk-runtime');
    const graph = await new SourceGraphIndexer(sourceGraphRepository).buildFull({
      projectRoot, projectScope: 'src', generationId: 'module-string-control', codeGraph: { dataRoot },
    });
    expect(graph.status.ready).toBe(true);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.files).toHaveLength(2);
    expect(await sourceGraphRepository.listGenerationEdges(graph.snapshot.generationId)).toEqual([]);
    expect(await fs.readdir(path.join(dataRoot, '.asd/codegraph-sessions'))).toEqual([]);
  } finally {
    runtime?.close();
    if (priorQuiet === undefined) delete process.env.ALEMBIC_QUIET;
    else process.env.ALEMBIC_QUIET = priorQuiet;
    await fs.rm(root, { recursive: true, force: true });
  }
});
