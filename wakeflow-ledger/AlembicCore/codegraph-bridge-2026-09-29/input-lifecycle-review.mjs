import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
const require = createRequire(path.join(core, 'package.json'));
const { createServer } = await import(require.resolve('vite'));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-input-lifecycle-'));
const server = await createServer({ root: core, configFile: false, appType: 'custom', cacheDir: path.join(scratch, 'vite-cache'), server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
const results = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
try {
  const { loadPlugins } = await server.ssrLoadModule('/src/core/ast/index.ts');
  const { withCodeGraphProjectContextSession } = await server.ssrLoadModule('/src/service/project-context/analysis/codeGraphSession.ts');
  const { NodeProjectContextFoundationHostPorts } = await server.ssrLoadModule('/src/service/project-context/foundation/nodePorts.ts');
  const { CodeGraphProcess } = await server.ssrLoadModule('/src/infrastructure/analysis/CodeGraphProcess.ts');
  await loadPlugins();
  const original = CodeGraphProcess.prototype.analyzeProject;
  const files = { 'entry.ts': "import { target } from './dep';\nexport function run() { return target(); }\n", 'dep.ts': 'export function target() { return 1; }\n' };
  async function fixture(name, options, collect) {
    const projectRoot = path.join(scratch, name, 'project');
    const dataRoot = path.join(scratch, name, 'runtime');
    await fs.mkdir(projectRoot, { recursive: true });
    for (const [file, source] of Object.entries(files)) await fs.writeFile(path.join(projectRoot, file), source);
    await withCodeGraphProjectContextSession({ dataRoot, ...options }, async context => {
      const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({ repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }], files: Object.entries(files).map(([relativePath, source]) => ({ repoId: 'repo', relativePath, content: Buffer.from(source) })) });
      assert.ok(capture);
      const query = { kind: 'file-flow', scope: { projectRoot, repoId: 'repo' }, payload: { filePath: 'entry.ts' } };
      await collect({ context, capture, query, dataRoot });
    });
    assert.deepEqual(await fs.readdir(path.join(dataRoot, '.asd/codegraph-sessions')), []);
  }
  let held = false;
  CodeGraphProcess.prototype.analyzeProject = function(input, signal, readInput) {
    return Reflect.apply(original, this, [input, signal, async (request, readSignal) => {
      const outcome = await readInput(request, readSignal);
      if (!held) { held = true; await delay(1800); }
      return outcome;
    }]);
  };
  await fixture('pause', { timeoutMs: 1200 }, async ({ context, capture, query }) => {
    const start = performance.now();
    const result = await context.execute(query, { sourceReader: capture.reader });
    const elapsedMs = performance.now() - start;
    assert.ok(held);
    assert.ok(elapsedMs > 1800);
    assert.deepEqual(result.errors ?? [], []);
    assert.equal(result.data.callers.find(call => !call.unresolved)?.to.filePath, 'dep.ts');
    results.push({ case: 'pause excludes held parent outcome', elapsedMs, timeoutMs: 1200, heldMs: 1800, passed: true });
  });
  const gate = Promise.withResolvers();
  const entered = Promise.withResolvers();
  let heldWorker;
  let first = true;
  let calls = 0;
  CodeGraphProcess.prototype.analyzeProject = function(input, signal, readInput) {
    calls++;
    const worker = this;
    return Reflect.apply(original, this, [input, signal, async (request, readSignal) => {
      const outcome = await readInput(request, readSignal);
      if (first) { first = false; heldWorker = worker; entered.resolve(); await gate.promise; }
      return outcome;
    }]);
  };
  await fixture('late', {}, async ({ context, capture, query }) => {
    const abort = new AbortController();
    const pending = context.execute(query, { sourceReader: capture.reader, signal: abort.signal });
    await entered.promise;
    abort.abort(new Error('lifecycle probe cancellation'));
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal(alive(heldWorker.pid), false);
    const result = await context.execute(query, { sourceReader: capture.reader });
    assert.deepEqual(result.errors ?? [], []);
    assert.equal(result.data.callers.find(call => !call.unresolved)?.to.filePath, 'dep.ts');
    gate.resolve();
    await delay(40);
    assert.deepEqual(await context.execute(query, { sourceReader: capture.reader }), result);
    capture.reader.assertComplete();
    assert.equal(calls, 2);
    results.push({ case: 'cancel waits for exit and discards delayed old outcome', sdkProjectCalls: calls, passed: true });
  });
  CodeGraphProcess.prototype.analyzeProject = original;
} finally {
  await server.close();
  await fs.rm(scratch, { recursive: true, force: true });
  await fs.writeFile(path.join(ledger, 'input-lifecycle-review.json'), JSON.stringify({ node: process.version, source: 'current source via Vite; original production worker and reader', results, cleanup: true }, null, 2) + '\n');
}
console.log(JSON.stringify(results));
