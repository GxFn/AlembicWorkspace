import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { withProjectContextSession } from '../../../AlembicCore/src/project-context.js';
import type { ProjectContextSymbolExtractor } from '../../../AlembicCore/src/service/project-context/analysis/SymbolExtractor.js';

test('reports omitted optional flow from a typed analysis backend without crashing the public handler', async () => {
  const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'analysis-missing-flow-'));
  try {
    await fs.writeFile(path.join(projectRoot, 'model.ts'), 'export class Model { run() {} }');
    const extractor: ProjectContextSymbolExtractor = {
      async extractSymbols(_input, legacy) { return legacy; },
      async analyzeFile(_input, legacy) {
        // ProjectContextFileAnalysis.flow is optional; no cast or malformed runtime value.
        return { symbols: legacy.symbols };
      },
    };
    await withProjectContextSession(async (session) => {
      const result = await session.execute({
        kind: 'file-flow', scope: { projectRoot }, payload: { filePath: 'model.ts' },
      });
      expect(result.errors?.some((error) => error.code === 'query-unavailable')).toBe(true);
    }, { symbolExtractor: extractor });
  } finally {
    await fs.rm(projectRoot, { recursive: true, force: true });
  }
});
