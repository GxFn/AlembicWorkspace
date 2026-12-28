import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const [mode, snapshot, host, sdkPackage, seed = 'indexFiles'] = process.argv.slice(2);
const marker = path.join(host, 'marker.txt');
const errorView = error => ({ code: error.code, permission: error.permission, resource: error.resource, message: error.message });
const observations = { mode, node: process.version, permissionEnabled: Boolean(process.permission), results: {}, events: [] };
process.on('uncaughtExceptionMonitor', error => observations.events.push({ event: 'uncaught', ...errorView(error) }));
process.on('unhandledRejection', error => observations.events.push({ event: 'unhandled', ...errorView(error) }));
function attempt(name, callback) {
  try { observations.results[name] = { ok: true, value: callback() }; }
  catch (error) { observations.results[name] = { ok: false, error: errorView(error) }; }
}
async function attemptAsync(name, callback) {
  try { observations.results[name] = { ok: true, value: await callback() }; }
  catch (error) { observations.results[name] = { ok: false, error: errorView(error) }; }
}

if (mode === 'primitive' || mode === 'query-only' || mode === 'bypasses') {
  if (mode === 'query-only') {
    observations.results.hasMarker = process.permission.has('fs.read', marker);
  } else {
    attempt('readFileSync', () => fs.readFileSync(marker, 'utf8') === 'FAKE_HOST_MARKER');
    attempt('statSync', () => fs.statSync(marker).isFile());
    attempt('existsSync', () => fs.existsSync(marker));
    await attemptAsync('readFilePromise', async () => (await fsp.readFile(marker, 'utf8')) === 'FAKE_HOST_MARKER');
    await attemptAsync('readFileCallback', () => new Promise((resolve, reject) => fs.readFile(marker, 'utf8', (error, text) => error ? reject(error) : resolve(text === 'FAKE_HOST_MARKER'))));
    attempt('writeFileSync', () => { fs.writeFileSync(path.join(host, 'should-not-exist.txt'), 'FAKE'); return true; });
    if (mode === 'bypasses') {
      attempt('relativeSymlink', () => fs.readFileSync(path.join(snapshot, 'relative-marker-link'), 'utf8') === 'FAKE_HOST_MARKER');
      attempt('absoluteSymlink', () => fs.readFileSync(path.join(snapshot, 'absolute-marker-link'), 'utf8') === 'FAKE_HOST_MARKER');
      await attemptAsync('sqliteReadOutsideAllowlist', async () => {
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(path.join(host, 'marker.db'), { readOnly: true });
        try { return db.prepare('SELECT value FROM marker').get().value === 'FAKE_DB_MARKER'; }
        finally { db.close(); }
      });
      const { Worker } = await import('node:worker_threads');
      for (const execArgv of [undefined, []]) {
        await attemptAsync(execArgv ? 'workerEmptyFlags' : 'workerDefaultFlags', () => new Promise((resolve, reject) => {
          const worker = new Worker(`const {parentPort,workerData}=require('node:worker_threads');let result;try{result={ok:true,value:require('node:fs').readFileSync(workerData,'utf8')==='FAKE_HOST_MARKER'}}catch(e){result={ok:false,code:e.code}}parentPort.postMessage({permissionEnabled:Boolean(process.permission),...result});`, { eval: true, workerData: marker, ...(execArgv ? { execArgv } : {}) });
          worker.once('message', resolve); worker.once('error', reject);
        }));
      }
    }
  }
  await new Promise(resolve => setImmediate(resolve));
} else {
  const logs = [];
  const require = createRequire(path.join(sdkPackage, 'package.json'));
  const sdk = require('@colbymchenry/codegraph');
  assert.equal(require('@colbymchenry/codegraph/package.json').version, '1.6.0');
  sdk.setLogger(Object.fromEntries(['debug', 'info', 'warn', 'error'].map(level => [level, (...args) => logs.push({ level, args })])));
  await sdk.initGrammars();
  await sdk.loadGrammarsForLanguages(['typescript']);
  let graph;
  try {
    graph = await sdk.CodeGraph.init(snapshot, { index: false });
    let indexed;
    if (seed === 'storeFileBundle') {
      // Root-exported low-level API, fresh graph only. This is an isolated
      // compatibility probe, not a replacement production indexing protocol.
      const { createHash } = await import('node:crypto');
      const connection = sdk.DatabaseConnection.open(sdk.getDatabasePath(snapshot));
      const queries = new sdk.QueryBuilder(connection.getDb());
      try {
        for (const file of ['a.ts', 'b.ts', 'use.ts']) {
          const bytes = await fsp.readFile(path.join(snapshot, file));
          const source = bytes.toString('utf8');
          const stat = await fsp.stat(path.join(snapshot, file));
          const extraction = graph.extractFromSource(file, source);
          const ids = new Set(extraction.nodes.map(node => node.id));
          queries.storeFileBundle({ nodes: extraction.nodes, edges: extraction.edges.filter(edge => ids.has(edge.source) && ids.has(edge.target)),
            refs: extraction.unresolvedReferences.map(ref => ({ ...ref, filePath: file, language: 'typescript' })),
            file: { path: file, contentHash: createHash('sha256').update(source).digest('hex'), language: 'typescript', size: bytes.length, modifiedAt: stat.mtimeMs, indexedAt: Date.now(), nodeCount: extraction.nodes.length } });
        }
      } finally { connection.close(); }
      indexed = { success: true, filesIndexed: 3, seed: 'public QueryBuilder.storeFileBundle (fresh graph)' };
    } else {
      indexed = await graph.indexFiles(['a.ts', 'b.ts', 'use.ts']);
    }
    graph.reinitializeResolver();
    const resolved = graph.resolveReferences();
    const nodes = graph.getFiles().flatMap(file => graph.getNodesInFile(file.path));
    const byId = new Map(nodes.map(node => [node.id, node]));
    observations.results.sdk = { indexed, resolved,
      calls: nodes.flatMap(node => graph.getOutgoingEdges(node.id)).filter(edge => edge.kind === 'calls').map(edge => ({ ...edge, sourceNode: byId.get(edge.source)?.qualifiedName, targetNode: byId.get(edge.target)?.qualifiedName, targetFile: byId.get(edge.target)?.filePath })),
      logs, pending: graph.getPendingReferenceCount(), sdkVersion: '1.6.0' };
  } finally { graph?.close(); }
}
console.log(JSON.stringify(observations));
