import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
if (process.argv[2] !== '--child') {
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-codegraph-scale-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('CODEGRAPH_') && !['NODE_OPTIONS', 'NODE_PATH', 'NODE_DEBUG_NATIVE'].includes(key)));
  env.CODEGRAPH_KERNEL = '0';
  const run = async (name, file, args = []) => {
    const child = spawnSync(process.execPath, ['--liftoff-only', '--max-old-space-size=512', file, ...args], { cwd: scratch, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 5 * 1024 * 1024 });
    await fs.writeFile(path.join(ledger, `${name}.log`), `${child.stdout ?? ''}${child.stderr ?? ''}`.replaceAll(scratch, '$SCRATCH').replaceAll(os.homedir(), '~'));
    assert.equal(child.status, 0, `${name}: ${child.error?.message ?? child.stderr?.slice(-1500)}`);
    console.log(child.stdout);
  };
  try {
    await run('public-scale', fileURLToPath(import.meta.url), ['--child', scratch]);
    await run('phase-scale', path.join(ledger, 'phase-probe.mjs'), [scratch, path.join(scratch, 'phase-inputs.json')]);
    await run('preflight-scale', path.join(ledger, 'phase-probe.mjs'), [scratch, path.join(scratch, 'phase-inputs.json'), 'preflight']);
  } finally { await fs.rm(scratch, { recursive: true, force: true }); }
  await fs.writeFile(path.join(ledger, 'cleanup.json'), '{"scratchRemoved":true}\n');
} else {
  const scratch = process.argv[3];
  const require = createRequire(path.join(core, 'package.json'));
  const { createServer } = await import(require.resolve('vite'));
  const server = await createServer({ root: core, configFile: false, appType: 'custom', cacheDir: path.join(scratch, 'transform-cache'), server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
  try {
    const { loadPlugins } = await server.ssrLoadModule('/src/core/ast/index.ts');
    const { withCodeGraphProjectContextSession } = await server.ssrLoadModule('/src/service/project-context/analysis/codeGraphSession.ts');
    const { NodeProjectContextFoundationHostPorts } = await server.ssrLoadModule('/src/service/project-context/foundation/nodePorts.ts');
    const { CodeGraphProcess } = await server.ssrLoadModule('/src/infrastructure/analysis/CodeGraphProcess.ts');
    await loadPlugins();
    const original = CodeGraphProcess.prototype.analyzeProject;
    let current;
    const phaseInputs = [];
    CodeGraphProcess.prototype.analyzeProject = function(input, ...rest) {
      const measurementStart = performance.now();
      const inputBytes = Buffer.byteLength(JSON.stringify(input));
      const row = { phase: current.phase, files: input.files.length, inputBytes, observations: input.snapshot.observations.length, blobs: input.snapshot.blobs.length, blobBase64Chars: input.snapshot.blobs.reduce((sum, blob) => sum + blob.dataBase64.length, 0), measurementMs: performance.now() - measurementStart };
      const start = performance.now();
      const result = Reflect.apply(original, this, [input, ...rest]);
      result.then(value => {
        Object.assign(row, { elapsedMs: performance.now() - start, status: value.status, requests: value.status === 'needs-input' ? value.requests : undefined,
          readyNodes: value.status === 'ready' ? value.files.reduce((sum, file) => sum + file.nodes.length, 0) : undefined,
          readyBindings: value.status === 'ready' ? value.bindings.length : undefined });
        current.rounds.push(row);
        if (current.fileCount === 100 && current.phase === 'capture') phaseInputs.push({ input, expectedStatus: value.status });
      }, error => { row.error = String(error); current.rounds.push(row); });
      return result;
    };
    const cases = [];
    for (const fileCount of [10, 100, 300]) {
      const projectRoot = path.join(scratch, `project-${fileCount}`), dataRoot = path.join(scratch, `runtime-${fileCount}`);
      await fs.mkdir(path.join(projectRoot, 'config'), { recursive: true });
      const files = {
        'entry.ts': "import { target0000 as alias } from '@entry';\nexport function run() { return alias(); }\n",
        'barrel.ts': "export { target0000 } from './unit0000';\n",
      };
      for (let i = 0; i < fileCount - 2; i++) {
        const id = String(i).padStart(4, '0');
        files[`unit${id}.ts`] = `export function target${id}() { return ${i}; }\n`;
      }
      const config = { 'tsconfig.json': '{"extends":"./config/base.json"}\n', 'config/base.json': '{"compilerOptions":{"baseUrl":"..","paths":{"@entry":["barrel.ts"]}}}\n' };
      for (const [file, text] of Object.entries({ ...files, ...config })) await fs.writeFile(path.join(projectRoot, file), text);
      current = { fileCount, sourceBytes: Object.values(files).reduce((sum, text) => sum + Buffer.byteLength(text), 0), phase: 'capture', rounds: [] };
      await withCodeGraphProjectContextSession({ dataRoot, timeoutMs: 60_000 }, async context => {
        const ports = new NodeProjectContextFoundationHostPorts(context);
        const tCapture = performance.now();
        const capture = await ports.createInputCapture({ repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }], files: Object.entries(files).map(([relativePath, text]) => ({ repoId: 'repo', relativePath, content: Buffer.from(text) })) });
        current.captureMs = performance.now() - tCapture;
        const request = { kind: 'file-flow', scope: { projectRoot, repoId: 'repo' }, payload: { filePath: 'entry.ts' } };
        const start = performance.now();
        const first = await context.execute(request, { sourceReader: capture.reader });
        current.queryMs = performance.now() - start;
        assert.deepEqual(first.errors ?? [], []);
        assert.equal(first.data.callers.find(call => !call.unresolved)?.to?.filePath, 'unit0000.ts');
        current.phase = 'cache-hit';
        const hitStart = performance.now();
        assert.deepEqual(await context.execute(request, { sourceReader: capture.reader }), first);
        current.cacheHitMs = performance.now() - hitStart;
        const snapshotStart = performance.now();
        const snapshot = await capture.snapshot();
        current.snapshotMs = performance.now() - snapshotStart;
        current.snapshotJsonBytes = Buffer.byteLength(JSON.stringify(snapshot));
        current.phase = 'replay';
        const replayStart = performance.now();
        assert.deepEqual(await context.execute(request, { sourceReader: capture.createReplay(snapshot) }), first);
        current.replayQueryMs = performance.now() - replayStart;
      });
      const rounds = current.rounds.filter(round => round.phase === 'capture');
      Object.assign(current, { captureRounds: rounds.length, replayRounds: current.rounds.filter(round => round.phase === 'replay').length,
        cachedProjectRequests: current.rounds.filter(round => round.phase === 'cache-hit').length,
        captureProjectMs: rounds.reduce((sum, round) => sum + round.elapsedMs, 0),
        inputTransferredBytes: rounds.reduce((sum, round) => sum + round.inputBytes, 0) });
      delete current.phase;
      cases.push(current);
      console.log(JSON.stringify({ fileCount, sourceBytes: current.sourceBytes, captureRounds: current.captureRounds, replayRounds: current.replayRounds, queryMs: current.queryMs, projectMs: current.captureProjectMs, replayMs: current.replayQueryMs, cacheHitMs: current.cacheHitMs, totalInputBytes: current.inputTransferredBytes }));
    }
    CodeGraphProcess.prototype.analyzeProject = original;
    await fs.writeFile(path.join(scratch, 'phase-inputs.json'), JSON.stringify(phaseInputs));
    await fs.writeFile(path.join(ledger, 'public-scale.json'), JSON.stringify({ node: process.version, sdk: '1.6.0', sourceCommit: 'a83c269', samplesPerSize: 1, measurement: 'actual Core source public session/capture; read-only observation around original CodeGraphProcess.analyzeProject; in-memory source transform', cases }, null, 2).replaceAll(scratch, '$SCRATCH') + '\n');
  } finally { await server.close(); }
}
