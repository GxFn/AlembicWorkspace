import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSession.js';

async function fixture(read) {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'codegraph-resource-review-'));
  try { await read(dataRoot); }
  finally { await fs.rm(dataRoot, { recursive: true, force: true }); }
}
const scratchEntries = async (dataRoot) => fs.readdir(path.join(dataRoot, '.asd', 'codegraph-sessions'));
function processExists(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

test('owner abort rejects the owner scope even if its callback returns normally', async () => {
  await fixture(async (dataRoot) => {
    const controller = new AbortController();
    await assert.rejects(withCodeGraphProjectContextSession({ dataRoot, signal: controller.signal }, async () => {
      controller.abort(new Error('owner stopped while collecting'));
      await new Promise((resolve) => setImmediate(resolve));
      return 'should not publish after cancellation';
    }), { name: 'AbortError' });
    assert.deepEqual(await scratchEntries(dataRoot), []);
  });
});

test('a real startup timeout cleans its scratch before rejecting', async () => {
  await fixture(async (dataRoot) => {
    await assert.rejects(CodeGraphProcess.open({ dataRoot, timeoutMs: 1 }), { code: 'CODEGRAPH_TIMEOUT' });
    assert.deepEqual(await scratchEntries(dataRoot), []);
  });
});

test('per-query abort and concurrent close wait for real exit and remove scratch', async () => {
  await fixture(async (dataRoot) => {
    const worker = await CodeGraphProcess.open({ dataRoot });
    const controller = new AbortController();
    try {
      process.kill(worker.pid, 'SIGSTOP');
      const request = worker.extract('src/input.ts', 'export const value = 1;', controller.signal);
      controller.abort(new Error('cancel one query'));
      await assert.rejects(request, { name: 'AbortError', message: 'cancel one query' });
      const first = worker.close();
      const second = worker.close();
      assert.equal(first, second);
      await first;
      assert.equal(processExists(worker.pid), false);
      assert.deepEqual(await scratchEntries(dataRoot), []);
    } finally { await worker.close(true); }
  });
});

test('normal shutdown drains accepted extraction without changing host environment', async () => {
  await fixture(async (dataRoot) => {
    const before = process.env.CODEGRAPH_KERNEL;
    const worker = await CodeGraphProcess.open({ dataRoot });
    try {
      const pending = worker.extract('src/input.ts', 'export class Input {}');
      const closed = worker.close();
      const result = await pending;
      assert.ok(result.nodes.some((node) => node.name === 'Input'));
      await closed;
      assert.equal(processExists(worker.pid), false);
      assert.equal(process.env.CODEGRAPH_KERNEL, before);
      assert.deepEqual(await scratchEntries(dataRoot), []);
    } finally { await worker.close(true); }
  });
});

test('callback errors remain primary even if directory cleanup fails', async () => {
  await fixture(async (dataRoot) => {
    const original = new Error('original callback failure');
    const runtimeRoot = path.join(dataRoot, '.asd', 'codegraph-sessions');
    try {
      await assert.rejects(withCodeGraphProjectContextSession({ dataRoot }, async () => {
        await fs.chmod(runtimeRoot, 0o500);
        throw original;
      }), (error) => error === original);
    } finally { await fs.chmod(runtimeRoot, 0o700); }
  });
});
