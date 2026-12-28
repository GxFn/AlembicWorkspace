import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const coreDist = new URL('../../../AlembicCore/dist/', import.meta.url);
const { openAlembicDatabase } = await import(new URL('database.js', coreDist));
const { pathGuard } = await import(new URL('io.js', coreDist));
const { createAlembicRepositories } = await import(new URL('repositories.js', coreDist));
const { SourceGraphIndexer } = await import(new URL('service/source-graph/SourceGraphIndexer.js', coreDist));
const { SourceGraphLifecycleService } = await import(new URL('service/source-graph/SourceGraphLifecycle.js', coreDist));
const { SourceGraphQueryService } = await import(new URL('service/source-graph/SourceGraphQueryService.js', coreDist));

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-sourcegraph-identity-'));
const quiet = process.env.ALEMBIC_QUIET;
process.env.ALEMBIC_QUIET = '1';
pathGuard.configure({ projectRoot: root, knowledgeBaseDir: 'Alembic' });
let runtime;
const results = [];
async function write(relativePath, content) {
  const absolute = path.join(root, relativePath);
  await fs.mkdir(path.dirname(absolute), { recursive: true });
  await fs.writeFile(absolute, content, 'utf8');
}
function record(name, desiredInvariantHolds, observed) {
  results.push({ name, desiredInvariantHolds, observed });
}
try {
  runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
  const { sourceGraphRepository: repository } = createAlembicRepositories(runtime.connection);
  const indexer = new SourceGraphIndexer(repository);
  const lifecycle = new SourceGraphLifecycleService(repository);
  const base = { projectRoot: root, repoId: 'version-repo', projectScope: 'src', includeExtensions: ['.ts'] };
  await write('src/stable.ts', 'export function stable() { return 1; }\n');
  await write('src/edited.ts', 'export const first = 1;\n');
  const v1 = await indexer.buildFull({ ...base, extractorVersion: 'probe-engine-a', generationId: 'version-a', now: 1000 });
  assert.equal(v1.snapshot.freshness.status, 'fresh');
  assert.deepEqual([...new Set(v1.symbols.map((symbol) => symbol.metadata.extractorVersion))], ['probe-engine-a']);
  const catchup = await lifecycle.catchUpOnStartup({ ...base, extractorVersion: 'probe-engine-b', generationId: 'version-b-catchup', now: 2000 });
  const afterCatchup = await repository.getLatestSnapshot(root, base.repoId);
  record('extractor-upgrade-catchup', catchup.action !== 'fresh-noop' && afterCatchup.extractionVersion === 'probe-engine-b', {
    requestedVersion: 'probe-engine-b', action: catchup.action, freshness: catchup.freshness.status,
    persistedGeneration: afterCatchup.generationId, persistedVersion: afterCatchup.extractionVersion,
    requestedGenerationExists: Boolean(await repository.getSnapshot('version-b-catchup')),
    changedFiles: catchup.changedFiles, diagnostics: catchup.diagnostics,
  });
  await write('src/edited.ts', 'export const first = 1;\nexport const added = 2;\n');
  const incremental = await indexer.buildIncremental({ ...base, baseGenerationId: 'version-a', extractorVersion: 'probe-engine-b', generationId: 'version-b-incremental', now: 3000 });
  record('extractor-upgrade-incremental', incremental.files.every((file) => file.metadata.extractorVersion === 'probe-engine-b') && incremental.symbols.every((symbol) => symbol.metadata.extractorVersion === 'probe-engine-b'), {
    generation: incremental.snapshot.generationId, generationVersion: incremental.snapshot.extractionVersion,
    freshness: incremental.snapshot.freshness.status, changedFiles: incremental.changedFiles,
    files: incremental.files.map((file) => ({ path: file.repoRelativePath, version: file.metadata.extractorVersion, indexedAt: file.indexedAt })),
    symbols: incremental.symbols.map((symbol) => ({ id: symbol.symbolId, version: symbol.metadata.extractorVersion })),
  });
  const budgetInput = { projectRoot: root, repoId: 'budget-repo', projectScope: 'src', includeExtensions: ['.ts'], extractorVersion: 'probe-engine-a' };
  const lowBudget = await indexer.buildFull({ ...budgetInput, generationId: 'budget-small', now: 4000, maxParseBytes: 1 });
  assert(lowBudget.files.every((file) => file.parseStatus === 'partial'));
  const highBudget = await lifecycle.catchUpOnStartup({ ...budgetInput, generationId: 'budget-large-catchup', now: 5000, maxParseBytes: 10000 });
  const fullHighBudget = await indexer.buildFull({ ...budgetInput, generationId: 'budget-large-full', now: 6000, maxParseBytes: 10000 });
  record('parser-policy-change-catchup', highBudget.action !== 'fresh-noop', {
    action: highBudget.action, retainedStatus: highBudget.freshness.status,
    retainedSymbols: highBudget.durableTables.source_graph_symbols, fullReparseSymbols: fullHighBudget.symbols.length,
    fullReparseStatus: fullHighBudget.snapshot.freshness.status,
  });
  await fs.mkdir(path.join(root, 'empty-one'));
  await fs.mkdir(path.join(root, 'empty-two'));
  const emptyInput = { projectRoot: root, repoId: 'scope-repo', includeExtensions: ['.ts'], extractorVersion: 'probe-engine-a' };
  await indexer.buildFull({ ...emptyInput, projectScope: 'empty-one', generationId: 'scope-one', now: 7000 });
  const emptyCatchup = await lifecycle.catchUpOnStartup({ ...emptyInput, projectScope: 'empty-two', generationId: 'scope-two', now: 8000 });
  record('empty-scope-change-catchup', emptyCatchup.action !== 'fresh-noop', {
    action: emptyCatchup.action, freshness: emptyCatchup.freshness.status,
    requestedScope: 'empty-two', actualScope: emptyCatchup.inspection?.snapshot.projectScope,
  });
  const foreignRoot = path.join(root, 'unrelated-root');
  await fs.mkdir(foreignRoot);
  const query = await new SourceGraphQueryService(repository).search({
    generationId: 'version-a', projectRoot: foreignRoot, repoId: 'unrelated-repo', query: 'stable',
  });
  results.push({ name: 'explicit-generation-precedence-observation', classification: 'contract-observation-not-asserted-defect', observed: {
    requestedRootIsReturnedRoot: query.projectRoot === foreignRoot,
    returnedRootIsGenerationRoot: query.projectRoot === root,
    generationId: query.generationId, freshness: query.freshness.status,
    symbols: query.symbols.map((symbol) => symbol.displayName),
    diagnosticCodes: query.diagnostics.map((diagnostic) => diagnostic.code),
  }});
  const output = { sourceCommit: process.argv[3] ?? 'a0e4660', runtime: process.version, results };
  const destination = process.argv[2] ?? new URL('generation-identity-probe.red.json', import.meta.url);
  await fs.writeFile(destination, `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify(output, null, 2));
  process.exitCode = results.some((result) => result.desiredInvariantHolds === false) ? 1 : 0;
} finally {
  runtime?.close();
  await fs.rm(root, { recursive: true, force: true });
  if (quiet === undefined) delete process.env.ALEMBIC_QUIET;
  else process.env.ALEMBIC_QUIET = quiet;
}
