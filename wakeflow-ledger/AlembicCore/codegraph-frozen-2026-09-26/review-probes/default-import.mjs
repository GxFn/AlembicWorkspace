import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
if (process.argv[2] !== '--child') {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-default-import-review-'));
  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CODEGRAPH_')));
    env.CODEGRAPH_KERNEL = '0';
    const child = spawnSync(process.execPath, ['--liftoff-only', '--max-old-space-size=512', fileURLToPath(import.meta.url), '--child', root], { cwd: root, env, encoding: 'utf8', timeout: 20_000 });
    await fs.writeFile(path.join(ledger, 'default-import.log'), `${child.stdout}${child.stderr}`.replaceAll(root, '$SCRATCH').replaceAll(os.homedir(), '~'));
    if (child.status !== 0) throw new Error(`Probe child exited ${child.status}`);
    console.log(child.stdout);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
} else {
  const root = process.argv[3];
  const require = createRequire(path.join(core, 'package.json'));
  const sdk = require('@colbymchenry/codegraph');
  sdk.setLogger(sdk.silentLogger);
  await sdk.initGrammars(); await sdk.loadGrammarsForLanguages(['typescript']);
  const files = {
    'dep.ts': 'export function decoy() { return 1; }\nexport default function actual() { return 2; }\n',
    'use.ts': 'import invoke from "./dep";\nexport function run() { invoke(); }\n',
  };
  for (const [file, text] of Object.entries(files)) await fs.writeFile(path.join(root, file), text);
  const graph = await sdk.CodeGraph.init(root, { index: false });
  try {
    const indexed = await graph.indexFiles(Object.keys(files)); graph.reinitializeResolver();
    const resolved = graph.resolveReferences();
    const result = { version: require('@colbymchenry/codegraph/package.json').version, node: process.version, files, indexed, declaredExpectedTarget: 'actual',
      calls: resolved.resolved.filter(ref => ref.original.referenceKind === 'calls').map(ref => ({ ...ref, target: graph.getNode(ref.targetNodeId) })) };
    console.log(JSON.stringify(result));
    await fs.writeFile(path.join(ledger, 'default-import.json'), JSON.stringify(result, null, 2) + '\n');
  } finally { graph.close(); }
  // Reuse the exact counterexample through CURRENT Core source. Vite only
  // transforms source in memory; no product build or test file is changed.
  const { createServer } = await import(require.resolve('vite'));
  const server = await createServer({ root: core, configFile: false, appType: 'custom', cacheDir: path.join(root, 'source-cache'), server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
  try {
    const { loadPlugins } = await server.ssrLoadModule('/src/core/ast/index.ts');
    const { withCodeGraphProjectContextSession } = await server.ssrLoadModule('/src/service/project-context/analysis/codeGraphSession.ts');
    const { NodeProjectContextFoundationHostPorts } = await server.ssrLoadModule('/src/service/project-context/foundation/nodePorts.ts');
    const { CodeGraphProcess } = await server.ssrLoadModule('/src/infrastructure/analysis/CodeGraphProcess.ts');
    const originalAnalyze = CodeGraphProcess.prototype.analyzeProject;
    const projectResults = [];
    CodeGraphProcess.prototype.analyzeProject = function(...args) {
      const value = Reflect.apply(originalAnalyze, this, args);
      value.then(result => projectResults.push(result), () => {});
      return value;
    };
    await loadPlugins();
    let coreResult;
    await withCodeGraphProjectContextSession({ dataRoot: path.join(root, 'runtime') }, async context => {
      const ports = new NodeProjectContextFoundationHostPorts(context);
      const capture = await ports.createInputCapture({ repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: root }], files: Object.entries(files).map(([relativePath, source]) => ({ repoId: 'repo', relativePath, content: Buffer.from(source) })) });
      coreResult = await context.execute({ kind: 'file-flow', scope: { projectRoot: root, repoId: 'repo' }, payload: { filePath: 'use.ts' } }, { sourceReader: capture.reader });
    });
    assert.deepEqual(coreResult.errors ?? [], []);
    const invoke = coreResult.data.callers.find(call => call.to?.symbol === 'invoke');
    assert.equal(invoke?.unresolved, true);
    assert(!coreResult.data.callers.some(call => !call.unresolved && call.to?.symbol === 'decoy'));
    CodeGraphProcess.prototype.analyzeProject = originalAnalyze;
    const ready = projectResults.find(result => result.status === 'ready');
    assert(ready, 'must traverse actual production project analysis');
    const decoy = ready.files.flatMap(file => file.nodes).find(node => node.name === 'decoy');
    assert(ready.bindings.some(binding => binding.referenceName === 'invoke' && binding.targetNodeId === decoy.id && binding.resolvedBy === 'import'));
    await fs.writeFile(path.join(ledger, 'default-import-core-recheck.json'), JSON.stringify({ fixture: files, currentCoreSource: true, actualSdkStillProposesDecoy: true, productionProjectRequests: projectResults.length, productionReadyResult: ready, coreResult }, null, 2).replaceAll(root, '$SCRATCH') + '\n');
    console.log(JSON.stringify({ currentCoreSource: true, defaultDecoyRejected: true, productionProjectRequests: projectResults.length, actualProductionSdkReturnedDecoy: true, callCount: coreResult.data.callers.length }));
  } finally { await server.close(); }
}
