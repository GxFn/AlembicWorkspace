import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
const { installFrozenIO } = await import(pathToFileURL(path.join(core, 'resources/codegraph/frozen-io.mjs')));
const cp = createRequire(import.meta.url)('node:child_process');
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-view-seed-'));
const viewRoot = path.join(scratch, 'view');
const physicalRoot = path.join(viewRoot, 'physical');
const logicalRoot = path.join(scratch, 'logical');
await fs.mkdir(physicalRoot, { recursive: true });
const io = installFrozenIO([]);
const results = [];
try {
  const args = ['ls-files', '-z', '-o', '--exclude-standard'];
  const policy = [path.join(logicalRoot, '.asd')];
  for (const [name, seededPolicy, expectedReads] of [
    ['old seed without policy', undefined, 1],
    ['seed with another policy', [path.join(logicalRoot, 'other/.asd')], 1],
    ['seed with matching policy', policy, 0],
  ]) {
    let reads = 0;
    const seed = { request: { cwd: logicalRoot, args, ...(seededPolicy ? { excludedDirectories: seededPolicy } : {}) }, status: 0, stdout: 'seed\0', stderr: '' };
    io.begin({ logicalRoot, physicalRoot, viewRoot, roots: [{ id: 'repo', path: logicalRoot }], snapshot: { observations: [], blobs: [] }, git: [seed], excludedDirectories: policy, readInput(request) {
      reads++;
      assert.equal(request.operation, 'git');
      assert.equal(request.relativePath, '.');
      assert.deepEqual(request.args, args);
      return { ok: true, value: { request: { cwd: logicalRoot, args, excludedDirectories: policy }, status: 0, stdout: 'current\0', stderr: '' } };
    } });
    const first = cp.execFileSync('git', args, { cwd: physicalRoot, encoding: 'utf8' });
    const second = cp.execFileSync('git', args, { cwd: physicalRoot, encoding: 'utf8' });
    assert.equal(first, expectedReads ? 'current\0' : 'seed\0');
    assert.equal(second, first);
    assert.equal(reads, expectedReads);
    assert.equal(io.finish().failure, undefined);
    results.push({ case: name, bridgeReads: reads, repeatedReadCache: true, passed: true });
  }
} finally {
  io.dispose();
  await fs.rm(scratch, { recursive: true, force: true });
  await fs.writeFile(path.join(ledger, 'input-view-seed-probe.json'), JSON.stringify({ node: process.version, resource: 'actual frozen-io.mjs; synthetic seed facts; no SDK graph', results, cleanup: true }, null, 2) + '\n');
}
console.log(JSON.stringify(results));
