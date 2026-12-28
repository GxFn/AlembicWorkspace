import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
const require = createRequire(path.join(core, 'package.json'));
const sdk = require('@colbymchenry/codegraph');
const pkg = require('@colbymchenry/codegraph/package.json');
const scratch = process.argv[2];
assert.equal(pkg.version, '1.6.0');
assert.equal(process.env.CODEGRAPH_KERNEL, '0');
assert(process.execArgv.includes('--liftoff-only'));
sdk.setLogger(sdk.silentLogger);
await sdk.initGrammars();
await sdk.loadGrammarsForLanguages(['typescript', 'javascript']);

const fixtures = [
  { name: 'direct-alias', files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'use.ts': 'import { target as alias } from "./dep";\nexport function caller() { alias(); alias(); }\n',
  } },
  { name: 'import-alias-parameter-shadow', files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'use.ts': 'import { target as alias } from "./dep";\nexport function caller(alias: () => void) { alias(); }\n',
  } },
  { name: 'batched-resolve-public', batched: true, files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'use.ts': 'import { target as alias } from "./dep";\nexport function caller() { alias(); }\n',
  } },
  { name: 're-export-alias', files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'barrel.ts': 'export { target as publicTarget } from "./dep";\n',
    'use.ts': 'import { publicTarget as alias } from "./barrel";\nexport function caller() { alias(); }\n',
  } },
  { name: 'same-name-import', files: {
    'a.ts': 'export function target() { return "A"; }\n',
    'b.ts': 'export function target() { return "B"; }\n',
    'use.ts': 'import { target as alias } from "./b";\nexport function caller() { alias(); }\n',
  } },
  { name: 'unknown-receiver', files: {
    'a.ts': 'export class A { run() { return "A"; } }\n',
    'b.ts': 'export class B { run() { return "B"; } }\n',
    'use.ts': 'export function caller(client: unknown) { client.run(); }\n',
  } },
  { name: 'unknown-receiver-unique', files: {
    'a.ts': 'export class A { run() { return "A"; } }\n',
    'use.ts': 'export function caller(client: unknown) { client.run(); }\n',
  } },
  { name: 'bare-name-without-import', files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'use.ts': 'export function caller() { target(); }\n',
  } },
  { name: 'same-line-owner-collision', files: {
    'dep.ts': 'export function ping() {}\nexport function pong() {}\n',
    'owners.ts': 'import { ping, pong } from "./dep";\nexport class A { run() { ping(); } } export class B { run() { pong(); } }\n',
    'use.ts': 'import { A, B } from "./owners";\nexport function caller() { new A().run(); new B().run(); }\n',
  } },
  { name: 'config-alias-a', files: {
    'a.ts': 'export function target() { return "A"; }\n',
    'b.ts': 'export function target() { return "B"; }\n',
    'use.ts': 'import { target as alias } from "@domain/selected";\nexport function caller() { alias(); }\n',
  }, config: { 'tsconfig.json': '{"compilerOptions":{"baseUrl":".","paths":{"@domain/selected":["a.ts"]}}}\n' } },
  { name: 'config-alias-b', files: {
    'a.ts': 'export function target() { return "A"; }\n',
    'b.ts': 'export function target() { return "B"; }\n',
    'use.ts': 'import { target as alias } from "@domain/selected";\nexport function caller() { alias(); }\n',
  }, config: { 'tsconfig.json': '{"extends":"./config/base.json"}\n', 'config/base.json': '{"compilerOptions":{"baseUrl":"..","paths":{"@domain/selected":["b.ts"]}}}\n' } },
  { name: 'index-then-mutate-source', files: {
    'a.ts': 'export function target() { return "A"; }\n',
    'b.ts': 'export function target() { return "B"; }\n',
    'use.ts': 'import { target as alias } from "./a";\nexport function caller() { alias(); }\n',
  }, mutation: { 'use.ts': 'import { target as alias } from "./b";\nexport function caller() { alias(); }\n' } },
  { name: 'index-then-remove-source', removeBeforeResolve: 'use.ts', files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'use.ts': 'import { target as alias } from "./dep";\nexport function caller() { alias(); }\n',
  } },
  { name: 'index-all-public', indexAll: true, files: {
    'dep.ts': 'export function target() { return 1; }\n',
    'barrel.ts': 'export { target as publicTarget } from "./dep";\n',
    'use.ts': 'import { publicTarget as alias } from "./barrel";\nexport function caller() { alias(); }\n',
  } },
  { name: 'sync-delete-target', deletion: 'a.ts', files: {
    'a.ts': 'export function target() { return "A"; }\n',
    'b.ts': 'export function target() { return "B"; }\n',
    'use.ts': 'import { target as alias } from "./a";\nexport function caller() { alias(); }\n',
  } },
];
const hash = value => createHash('sha256').update(value).digest('hex');
const cleanNode = ({ updatedAt, ...node }) => node;
const cleanFile = ({ modifiedAt, indexedAt, ...file }) => file;
const cleanStats = ({ lastUpdated, ...stats }) => stats;
function rawExtraction(graph, name, text) {
  const raw = graph.extractFromSource(name, text);
  const ids = new Map();
  for (const node of raw.nodes) ids.set(node.id, [...(ids.get(node.id) ?? []), node]);
  return { nodes: raw.nodes.map(cleanNode), edges: raw.edges, unresolvedReferences: raw.unresolvedReferences, errors: raw.errors,
    collisions: [...ids].filter(([, nodes]) => nodes.length > 1).map(([id, nodes]) => ({ id, nodes: nodes.map(cleanNode) })) };
}
function graphSnapshot(graph) {
  const files = graph.getFiles().map(cleanFile);
  const nodes = files.flatMap(file => graph.getNodesInFile(file.path)).map(cleanNode);
  const byId = new Map(nodes.map(node => [node.id, node]));
  const edges = nodes.flatMap(node => graph.getOutgoingEdges(node.id));
  const describe = edge => ({ source: byId.get(edge.source)?.qualifiedName ?? edge.source, sourceFile: byId.get(edge.source)?.filePath,
    target: byId.get(edge.target)?.qualifiedName ?? edge.target, targetFile: byId.get(edge.target)?.filePath,
    kind: edge.kind, line: edge.line, column: edge.column, metadata: edge.metadata,
    provenanceOwn: Object.hasOwn(edge, 'provenance'), provenance: edge.provenance ?? null });
  return { files, nodes, edges, relationSummary: edges.filter(edge => edge.kind !== 'contains').map(describe),
    queries: nodes.filter(node => ['function', 'method', 'class'].includes(node.kind)).map(node => ({ id: node.id, name: node.qualifiedName,
      callers: graph.getCallers(node.id).map(({ node: other, edge }) => ({ node: cleanNode(other), edge })),
      callees: graph.getCallees(node.id).map(({ node: other, edge }) => ({ node: cleanNode(other), edge })),
    })), pendingReferences: graph.getPendingReferenceCount(), stats: cleanStats(graph.getStats()), buildInfo: graph.getIndexBuildInfo() };
}
async function writeFiles(root, files) {
  for (const [name, source] of Object.entries(files)) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, source);
  }
}
const report = { version: pkg.version, node: process.version, route: 'WASM-only child', observedPrototypeMethodNames: [], fixtures: [] };
for (const fixture of fixtures) {
  const root = path.join(scratch, fixture.name);
  await fs.mkdir(root);
  await writeFiles(root, { ...fixture.files, ...fixture.config });
  const graph = await sdk.CodeGraph.init(root, { index: false });
  try {
    if (report.observedPrototypeMethodNames.length === 0) {
      report.observedPrototypeMethodNames = Object.getOwnPropertyNames(sdk.CodeGraph.prototype).filter(name => name !== 'constructor');
      report.requestedMethodTypes = Object.fromEntries(['indexFromContent', 'updateFile', 'resolve', 'extractFromSource', 'indexFiles', 'indexAll', 'sync', 'resolveReferences', 'getCallers', 'getCallees'].map(name => [name, typeof graph[name]]));
    }
    const raw = Object.fromEntries(Object.entries(fixture.files).map(([name, text]) => [name, rawExtraction(graph, name, text)]));
    const emptyGraphAfterTextExtraction = graphSnapshot(graph);
    assert.equal(emptyGraphAfterTextExtraction.nodes.length, 0);
    const emptyResolution = graph.resolveReferences();
    assert.equal(emptyResolution.stats.total, 0);
    const indexed = fixture.indexAll ? await graph.indexAll() : await graph.indexFiles(Object.keys(fixture.files));
    assert.equal(indexed.success, true);
    assert.equal(indexed.filesErrored, 0);
    const afterIndex = graphSnapshot(graph);
    if (fixture.mutation) await writeFiles(root, fixture.mutation);
    if (fixture.removeBeforeResolve) await fs.unlink(path.join(root, fixture.removeBeforeResolve));
    const diskHashesBeforeResolve = Object.fromEntries(await Promise.all(Object.keys(fixture.files).map(async name => [name, name === fixture.removeBeforeResolve ? null : hash(await fs.readFile(path.join(root, name)))])));
    graph.reinitializeResolver();
    const resolved = fixture.batched ? await graph.resolveReferencesBatched() : graph.resolveReferences();
    const afterResolve = graphSnapshot(graph);
    const record = { name: fixture.name, files: fixture.files, config: fixture.config, sourceHashes: Object.fromEntries(Object.entries(fixture.files).map(([name, text]) => [name, hash(text)])),
      raw, emptyGraphAfterTextExtraction, emptyResolution, indexed, afterIndex, resolutionMethod: fixture.batched ? 'resolveReferencesBatched' : 'resolveReferences', mutation: fixture.mutation, removeBeforeResolve: fixture.removeBeforeResolve, diskHashesBeforeResolve, resolved, afterResolve };
    if (fixture.deletion) {
      await fs.unlink(path.join(root, fixture.deletion));
      record.deleted = fixture.deletion;
      record.sync = await graph.sync({ paths: [fixture.deletion] });
      record.afterSync = graphSnapshot(graph);
    }
    report.fixtures.push(record);
    console.log(JSON.stringify({ fixture: fixture.name, index: { success: indexed.success, filesIndexed: indexed.filesIndexed },
      pendingAfterIndex: afterIndex.pendingReferences, resolved: resolved.stats, relations: afterResolve.relationSummary,
      collisions: Object.values(raw).flatMap(value => value.collisions).length, afterSyncRelations: record.afterSync?.relationSummary }));
  } finally { graph.close(); }
}
await fs.writeFile(path.join(ledger, 'probe-result.json'), JSON.stringify(report, null, 2) + '\n');
