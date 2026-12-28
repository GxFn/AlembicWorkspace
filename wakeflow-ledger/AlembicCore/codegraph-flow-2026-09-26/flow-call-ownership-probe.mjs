import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const dist = new URL('../../../AlembicCore/dist/', import.meta.url);
const { ProjectContext, withCodeGraphProjectContextSession } = await import(new URL('project-context.js', dist));
const { readProjectContextAst } = await import(new URL('service/project-context/analysis/astFacts.js', dist));
const { extractFileFlowFromSource } = await import(new URL('service/project-context/fileFlow/extract.js', dist));
const { openAlembicDatabase } = await import(new URL('database.js', dist));
const { pathGuard } = await import(new URL('io.js', dist));
const { createAlembicRepositories } = await import(new URL('repositories.js', dist));
const { SourceGraphIndexer } = await import(new URL('service/source-graph/SourceGraphIndexer.js', dist));
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-flow-call-'));
const projectRoot = path.join(root, 'project');
const results = [];
let database;
process.env.ALEMBIC_QUIET = '1';
function relations(output) {
  return output.data.callees?.map((relation) => ({ from: relation.from?.label, to: relation.to?.label, targetRef: Boolean(relation.to?.ref), unresolved: relation.unresolved, line: relation.range?.startLine }));
}
try {
  await fs.mkdir(path.join(projectRoot, 'src'), { recursive: true });
  const cases = [
    { name: 'unproven-member-is-not-same-name-local-function', source: [
      'export function target() { return 1; }',
      'export function run(client: { target(): number }) { return client.target(); }',
    ].join('\n'), check: (calls) => !calls.some((call) => call.from === 'run' && call.to === 'target' && call.unresolved === false) },
    { name: 'nested-function-does-not-belong-to-outer-caller', source: [
      'export function target() {}',
      'export function outer() {',
      '  function inner() { target(); }',
      '  return inner;',
      '}',
    ].join('\n'), check: (calls) => !calls.some((call) => call.from === 'outer' && call.to === 'target') },
  ];
  for (const [index, item] of cases.entries()) {
    const filePath = `src/calls-${index}.ts`;
    await fs.writeFile(path.join(projectRoot, filePath), item.source);
    const input = { filePath, text: item.source, lineCount: item.source.split('\n').length, language: 'typescript' };
    const ast = readProjectContextAst(input, true);
    const flow = extractFileFlowFromSource(input, ast);
    const request = { kind: 'file-flow', scope: { projectRoot }, payload: { filePath } };
    const legacy = await ProjectContext.execute(request);
    const sdk = await withCodeGraphProjectContextSession({ dataRoot: path.join(root, `sdk-${index}`) }, (session) => session.execute(request));
    results.push({ name: item.name, desiredInvariantHolds: item.check(relations(legacy)) && item.check(relations(sdk)), observed: {
      syntaxValid: ast.syntaxValid, rawCalls: flow.callSites, legacy: relations(legacy), legacyErrors: legacy.errors ?? [], sdk: relations(sdk), sdkErrors: sdk.errors ?? [],
    }});
  }
  const graphRoot = path.join(root, 'graph-project');
  await fs.mkdir(path.join(graphRoot, 'src'), { recursive: true });
  await fs.writeFile(path.join(graphRoot, 'src/example.ts'), `export const documentation = "const loader = require('./ghost')";\n`);
  await fs.writeFile(path.join(graphRoot, 'src/ghost.ts'), 'export const real = 1;\n');
  pathGuard.configure({ projectRoot: graphRoot, knowledgeBaseDir: 'Alembic' });
  database = await openAlembicDatabase({ path: '.asd/alembic.db' });
  const { sourceGraphRepository } = createAlembicRepositories(database.connection);
  const graph = await new SourceGraphIndexer(sourceGraphRepository).buildFull({ projectRoot: graphRoot, projectScope: 'src', generationId: 'flow-phantom-import', codeGraph: { dataRoot: path.join(root, 'graph-runtime') } });
  results.push({ name: 'same-phantom-import-is-persisted-by-real-sdk-sourcegraph', desiredInvariantHolds: graph.edges.length === 0, observed: {
    ready: graph.status.ready, freshness: graph.snapshot.freshness.status,
    edges: graph.edges.map((edge) => ({ from: edge.fromFilePath, to: edge.toFilePath, kind: edge.kind, provenance: edge.provenance })),
    diagnostics: graph.diagnostics,
    persistedEdges: (await sourceGraphRepository.listGenerationEdges(graph.snapshot.generationId)).length,
  }});
  const output = { baselineCommit: '9cf3ca2', runtime: process.version, results };
  await fs.writeFile(process.argv[2] ?? new URL('flow-call-ownership-probe.red.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify(output, null, 2));
  process.exitCode = results.some((result) => !result.desiredInvariantHolds) ? 1 : 0;
} finally {
  database?.close();
  await fs.rm(root, { recursive: true, force: true });
}
