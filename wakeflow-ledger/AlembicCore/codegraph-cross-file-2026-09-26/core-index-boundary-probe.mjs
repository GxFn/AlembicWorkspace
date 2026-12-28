import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const dist = new URL('../../../AlembicCore/dist/', import.meta.url);
const { ProjectContext } = await import(new URL('project-context.js', dist));
const { openAlembicDatabase } = await import(new URL('database.js', dist));
const { pathGuard } = await import(new URL('io.js', dist));
const { createAlembicRepositories } = await import(new URL('repositories.js', dist));
const { SourceGraphIndexer } = await import(new URL('service/source-graph/SourceGraphIndexer.js', dist));
const { SourceGraphLifecycleService } = await import(new URL('service/source-graph/SourceGraphLifecycle.js', dist));
const { SourceGraphQueryService } = await import(new URL('service/source-graph/SourceGraphQueryService.js', dist));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'core-cross-file-'));
const results = [];
process.env.ALEMBIC_QUIET = '1';
async function scenario(name, files, run) {
  const projectRoot = path.join(scratch, name);
  for (const [file, content] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(projectRoot, file)), { recursive: true });
    await fs.writeFile(path.join(projectRoot, file), content);
  }
  pathGuard.configure({ projectRoot, knowledgeBaseDir: 'Alembic' });
  const runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
  try {
    const { sourceGraphRepository } = createAlembicRepositories(runtime.connection);
    await run({ projectRoot, repository: sourceGraphRepository, codeGraph: { dataRoot: path.join(scratch, `${name}-runtime`) } });
  } finally { runtime.close(); }
}
try {
  await scenario('node-next', {
    'src/main.ts': "import { esm } from './esm.mjs';\nimport { cjs } from './common.cjs';\nimport { control } from './control.js';\nexport function run() { return [esm(), cjs(), control()]; }\n",
    'src/esm.mts': 'export function esm() { return 1; }\n',
    'src/common.cts': 'export function cjs() { return 2; }\n',
    'src/control.ts': 'export function control() { return 3; }\n',
  }, async ({ projectRoot, repository, codeGraph }) => {
    const flow = await ProjectContext.execute({ kind: 'file-flow', scope: { projectRoot }, payload: { filePath: 'src/main.ts' } });
    const graph = await new SourceGraphIndexer(repository).buildFull({ projectRoot, projectScope: 'src', codeGraph, generationId: 'node-next' });
    const graphTargets = graph.edges.filter((edge) => edge.fromFilePath === 'src/main.ts').map((edge) => edge.toFilePath).sort();
    const flowTargets = flow.data.imports.map((relation) => relation.to?.filePath).sort();
    assert.deepEqual(flowTargets, ['src/common.cts', 'src/control.ts', 'src/esm.mts']);
    results.push({ name: 'node-next-flow-and-sourcegraph-disagree', desiredInvariantHolds: JSON.stringify(graphTargets) === JSON.stringify(flowTargets), observed: {
      flowTargets, graphTargets, freshness: graph.snapshot.freshness.status, graphDiagnostics: graph.diagnostics,
      indexedFiles: graph.files.map((file) => file.repoRelativePath).sort(), persistedEdgeCount: (await repository.listGenerationEdges('node-next')).length,
    }});
  });
  await scenario('export-from', {
    'src/api/barrel.ts': "export { helper } from '../domain/helper';\nexport * from '../domain/star';\n",
    'src/domain/helper.ts': 'export function helper() { return 1; }\n',
    'src/domain/star.ts': 'export const star = 2;\n',
    'src/main.ts': "import { helper } from './api/barrel';\nexport function run() { return helper(); }\n",
  }, async ({ projectRoot, repository, codeGraph }) => {
    const flow = await ProjectContext.execute({ kind: 'file-flow', scope: { projectRoot }, payload: { filePath: 'src/api/barrel.ts' } });
    const layers = await ProjectContext.execute({ kind: 'module-layers', scope: { projectRoot }, payload: { modulePath: 'src/api', moduleName: 'api', includeBoundaryCrossings: true } });
    const graph = await new SourceGraphIndexer(repository).buildFull({ projectRoot, projectScope: 'src', codeGraph, generationId: 'export-from' });
    const exported = flow.data.outflow.filter((relation) => relation.kind === 'exports').map((relation) => ({ label: relation.label, targetLabel: relation.to?.label, targetPath: relation.to?.filePath }));
    const edges = (await repository.listGenerationEdges('export-from')).map((edge) => ({ from: edge.fromFilePath, to: edge.toFilePath, kind: edge.kind }));
    const impact = await new SourceGraphQueryService(repository).impact({ generationId: 'export-from', changedFiles: ['src/domain/helper.ts'] });
    assert.equal(exported.length, 2);
    results.push({ name: 'export-from-dependency-is-not-projected', desiredInvariantHolds: edges.some((edge) => edge.from === 'src/api/barrel.ts' && edge.to === 'src/domain/helper.ts'), observed: {
      exported, edges, freshness: graph.snapshot.freshness.status, graphDiagnostics: graph.diagnostics,
      moduleLayerBoundaries: layers.data.boundaryCrossings ?? null, layerErrors: layers.errors ?? [],
      impactedFiles: impact.impactedFiles,
    }});
  });
  await scenario('same-stat-drift', { 'src/example.ts': 'export function alpha() { return 1; }\n' }, async ({ projectRoot, repository, codeGraph }) => {
    const filePath = path.join(projectRoot, 'src/example.ts');
    const fixedTime = new Date('2026-01-01T00:00:00.000Z');
    await fs.utimes(filePath, fixedTime, fixedTime);
    const options = { projectRoot, projectScope: 'src', codeGraph };
    const lifecycle = new SourceGraphLifecycleService(repository);
    await lifecycle.catchUpOnStartup({ ...options, generationId: 'before-drift', now: 1000 });
    const indexed = (await repository.listFiles('before-drift'))[0];
    await fs.writeFile(filePath, 'export function omega() { return 1; }\n');
    await fs.utimes(filePath, fixedTime, fixedTime);
    const current = await fs.stat(filePath);
    const content = await fs.readFile(filePath, 'utf8');
    assert.equal(current.size, indexed.sizeBytes);
    assert.equal(Math.trunc(current.mtimeMs), indexed.mtimeMs);
    assert.notEqual(createHash('sha256').update(content).digest('hex'), indexed.contentHash);
    const catchup = await lifecycle.catchUpOnStartup({ ...options, generationId: 'after-drift', now: 2000 });
    const query = await new SourceGraphQueryService(repository).search({ generationId: catchup.generationId, query: 'alpha', includeText: false });
    const checkedQuery = await new SourceGraphQueryService(repository).search({ generationId: catchup.generationId, query: 'alpha', includeText: true });
    results.push({ name: 'same-size-and-mtime-content-drift-is-fresh-noop', desiredInvariantHolds: catchup.action !== 'fresh-noop', observed: {
      sizeAndMtimeMatch: true, actualHashDiffers: true, action: catchup.action, freshness: catchup.freshness.status,
      newGenerationExists: Boolean(await repository.getSnapshot('after-drift')),
      storedSymbols: (await repository.listSymbols(catchup.generationId)).map((symbol) => symbol.displayName),
      noTextQueryFreshness: query.freshness.status, noTextSymbols: query.symbols.map((symbol) => symbol.displayName),
      textQueryFreshness: checkedQuery.freshness.status, textQueryDiagnosticCodes: checkedQuery.diagnostics.map((diagnostic) => diagnostic.code),
    }});
  });
  const output = { baselineCommit: 'cda3842', runtime: process.version, results };
  await fs.writeFile(process.argv[2] ?? new URL('core-index-boundary-probe.red.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify(output, null, 2));
  process.exitCode = results.some((result) => !result.desiredInvariantHolds) ? 1 : 0;
} finally { await fs.rm(scratch, { recursive: true, force: true }); }
