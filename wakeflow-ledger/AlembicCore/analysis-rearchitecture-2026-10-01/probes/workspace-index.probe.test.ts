import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openAlembicDatabase } from '../src/database.js';
import { pathGuard } from '../src/io.js';
import { createAlembicRepositories } from '../src/repositories.js';
import { SourceGraphIndexer } from '../src/service/source-graph/index.js';

const OUT = process.env.PROBE_OUT!;

describe('workspace package index probe', () => {
  it('records which package-entry imports the index resolves', async () => {
    const variants: Record<string, string> = {
      main: '{"name":"@demo/lib","main":"src/index.ts"}',
      exports: '{"name":"@demo/lib","exports":{".":"./src/index.ts","./deep":"./src/deep.ts"}}',
      'types-and-dist': '{"name":"@demo/lib","main":"dist/index.js","types":"src/index.ts"}',
    };
    const results = [];
    process.env.ALEMBIC_QUIET = '1';
    for (const [name, manifest] of Object.entries(variants)) {
      for (const link of [false, true]) {
        const tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws-index-')));
        const dataRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws-index-data-')));
        const files: Record<string, string> = {
          'package.json': '{"name":"root","private":true,"workspaces":["packages/*"]}',
          'packages/app/package.json':
            '{"name":"@demo/app","dependencies":{"@demo/lib":"workspace:*"}}',
          'packages/app/src/main.ts':
            "import { helper } from '@demo/lib';\nimport { deep } from '@demo/lib/deep';\nexport function run() { helper(); deep(); }\n",
          'packages/lib/package.json': manifest,
          'packages/lib/src/index.ts': 'export function helper() {}\n',
          'packages/lib/src/deep.ts': 'export function deep() {}\n',
        };
        for (const [file, content] of Object.entries(files)) {
          fs.mkdirSync(path.dirname(path.join(tmpDir, file)), { recursive: true });
          fs.writeFileSync(path.join(tmpDir, file), content);
        }
        if (link) {
          fs.mkdirSync(path.join(tmpDir, 'node_modules/@demo'), { recursive: true });
          fs.symlinkSync(path.join(tmpDir, 'packages/lib'), path.join(tmpDir, 'node_modules/@demo/lib'));
        }
        pathGuard.configure({ projectRoot: dataRoot, knowledgeBaseDir: 'Alembic' });
        const runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
        const repository = createAlembicRepositories(runtime.connection).sourceGraphRepository;
        const build = await new SourceGraphIndexer(repository).buildFull({
          projectRoot: tmpDir,
          generationId: `${name}-${link}`,
          codeGraph: { dataRoot },
        });
        results.push({
          name,
          link,
          externalLinker: build.snapshot.metadata.externalLinker,
          edges: build.edges
            .map((edge) => {
              const resolution = edge.metadata.resolution as { linker: string; strategy: string; tier: string };
              return `${edge.kind} ${edge.fromSymbolId ?? edge.fromFilePath} -> ${edge.toSymbolId ?? edge.toFilePath} [${resolution.linker} / ${resolution.strategy} / ${resolution.tier}]`;
            })
            .sort(),
        });
        runtime.close();
        fs.rmSync(tmpDir, { recursive: true, force: true });
        fs.rmSync(dataRoot, { recursive: true, force: true });
      }
    }
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
    expect(results.length).toBe(6);
  }, 180_000);
});
