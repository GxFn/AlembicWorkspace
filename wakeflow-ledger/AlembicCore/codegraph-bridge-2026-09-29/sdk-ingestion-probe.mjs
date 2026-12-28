// 只验证公开入口；仅在自建临时目录初始化，不读真实项目源码、不修改 SDK。
import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(join(process.cwd(), 'package.json'));
const sdk = require('@colbymchenry/codegraph');
sdk.setLogger(sdk.silentLogger);
await sdk.initGrammars();
await sdk.loadGrammarsForLanguages(['typescript']);
const project = await mkdtemp(join(tmpdir(), 'alembic-sdk-ingestion-'));
let graph;
try {
  graph = await sdk.CodeGraph.init(project, { index: false });
  const before = { files: graph.getFiles().length, pending: graph.getPendingReferenceCount() };
  const extraction = graph.extractFromSource('src/virtual.ts', 'import { run } from "./dep";\nexport function entry() { return run(); }\n');
  const after = { files: graph.getFiles().length, pending: graph.getPendingReferenceCount(), nodesInVirtualFile: graph.getNodesInFile('src/virtual.ts').length };
  console.log(JSON.stringify({ version: require('@colbymchenry/codegraph/package.json').version, node: process.version, before, extraction: { nodes: extraction.nodes.length, edges: extraction.edges.length, refs: extraction.unresolvedReferences.length, errors: extraction.errors }, after, publicExports: { ExtractionOrchestrator: 'ExtractionOrchestrator' in sdk, ReferenceResolver: 'ReferenceResolver' in sdk, QueryBuilder: 'QueryBuilder' in sdk, DatabaseConnection: 'DatabaseConnection' in sdk } }, null, 2));
} finally {
  graph?.close();
  await rm(project, { recursive: true, force: true });
}
