import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
const require = createRequire(path.join(core, 'package.json'));
const { createServer } = await import(require.resolve('vite'));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-view-git-'));
const server = await createServer({ root: core, configFile: false, appType: 'custom', cacheDir: path.join(scratch, 'vite-cache'), server: { middlewareMode: true }, optimizeDeps: { noDiscovery: true } });
const flags = ['GIT_LITERAL_PATHSPECS', 'GIT_GLOB_PATHSPECS', 'GIT_NOGLOB_PATHSPECS', 'GIT_ICASE_PATHSPECS'];
const old = Object.fromEntries(flags.map(flag => [flag, process.env[flag]]));
const results = [];
try {
  const { RecordingProjectSourceReader, ReplayProjectSourceReader } = await server.ssrLoadModule('/src/infrastructure/io/ProjectInputSnapshot.ts');
  const { readCodeGraphGitInput } = await server.ssrLoadModule('/src/infrastructure/io/CodeGraphGitInput.ts');
  const requested = path.join(scratch, 'original');
  await fs.mkdir(path.join(requested, 'data[1]/.asd'), { recursive: true });
  await fs.mkdir(path.join(requested, 'data1/.asd'), { recursive: true });
  await fs.writeFile(path.join(requested, 'source.ts'), 'export function source() {}');
  await fs.writeFile(path.join(requested, 'data[1]/.asd/state.json'), '{}');
  await fs.writeFile(path.join(requested, 'data1/.asd/keep.json'), '{}');
  execFileSync('git', ['init', '-q'], { cwd: requested });
  const root = await fs.realpath(requested);
  const args = ['ls-files', '-z', '-o', '--exclude-standard'];
  let snapshot, projected;
  for (const flag of flags) {
    for (const name of flags) delete process.env[name];
    process.env[flag] = '1';
    const reader = new RecordingProjectSourceReader([{ id: 'repo', path: root }]);
    const raw = await readCodeGraphGitInput(reader, { cwd: root, args });
    projected = await readCodeGraphGitInput(reader, { cwd: root, args, excludedDirectories: [path.join(root, 'data[1]/.asd')] });
    assert.equal(raw.status, 0);
    assert.ok(raw.stdout.includes('data[1]/.asd/state.json'));
    assert.equal(projected.status, 0);
    assert.ok(!projected.stdout.includes('data[1]/.asd/state.json'));
    assert.ok(projected.stdout.includes('data1/.asd/keep.json'));
    assert.ok(projected.stdout.includes('source.ts'));
    await reader.verify();
    snapshot = await reader.snapshot();
    const observations = snapshot.observations.filter(row => row.operation === 'codegraph-git');
    assert.equal(observations.length, 2);
    assert.notEqual(observations[0].path.relativePath, observations[1].path.relativePath);
    results.push({ case: 'real policy Git fixes inherited pathspec flag and preserves neighbor', flag, distinctObservationKeys: observations.length, passed: true });
  }
  await fs.rm(root, { recursive: true });
  const relocated = path.join(scratch, 'relocated-does-not-exist');
  const replay = new ReplayProjectSourceReader(snapshot, [{ id: 'repo', path: relocated }]);
  const repeated = await readCodeGraphGitInput(replay, { cwd: relocated, args, excludedDirectories: [path.join(relocated, 'data[1]/.asd')] });
  assert.equal(repeated.stdout, projected.stdout);
  assert.equal(repeated.request.cwd, relocated);
  assert.deepEqual(repeated.request.excludedDirectories, [path.join(relocated, 'data[1]/.asd')]);
  replay.assertComplete();
  results.push({ case: 'deleted repository replays policy under a new nonexistent root', passed: true });
} finally {
  for (const flag of flags) {
    if (old[flag] === undefined) delete process.env[flag];
    else process.env[flag] = old[flag];
  }
  await server.close();
  await fs.rm(scratch, { recursive: true, force: true });
  await fs.writeFile(path.join(ledger, 'input-view-git-probe.json'), JSON.stringify({ node: process.version, results, cleanup: true }, null, 2) + '\n');
}
console.log(JSON.stringify(results));
