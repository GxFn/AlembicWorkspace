import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { reloadPlugins } from '../../../AlembicCore/src/core/ast/ensureGrammars.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSession.js';

function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

test('one request cancellation does not poison later files in the same live owner scope', async () => {
  await reloadPlugins();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'codegraph-request-recovery-'));
  const dataRoot = path.join(root, 'runtime');
  const sourceRoot = path.join(root, 'source');
  const workers = [];
  const owner = new AbortController();
  const request = new AbortController();
  const entered = Promise.withResolvers();
  const originalOpen = CodeGraphProcess.open.bind(CodeGraphProcess);
  const originalExtract = CodeGraphProcess.prototype.extract;
  vi.spyOn(CodeGraphProcess, 'open').mockImplementation(async (options) => {
    const worker = await originalOpen(options);
    workers.push(worker);
    return worker;
  });
  vi.spyOn(CodeGraphProcess.prototype, 'extract').mockImplementation(function (filePath, source, signal) {
    if (filePath === 'first.ts') {
      // 只控制真实进程时序；实际IPC发送、取消、失败锁存与后续SDK提取不被替换。
      process.kill(this.pid, 'SIGSTOP');
      const pending = originalExtract.call(this, filePath, source, signal);
      entered.resolve();
      return pending;
    }
    return originalExtract.call(this, filePath, source, signal);
  });
  let timer;
  try {
    await fs.mkdir(sourceRoot);
    await fs.writeFile(path.join(sourceRoot, 'first.ts'), 'export class First {}');
    await fs.writeFile(path.join(sourceRoot, 'second.ts'), 'export class Second {}');
    await withCodeGraphProjectContextSession({ dataRoot, signal: owner.signal }, async (context) => {
      const first = context.execute({ kind: 'file-symbols', scope: { projectRoot: sourceRoot }, payload: { filePath: 'first.ts' } }, { signal: request.signal }).catch((error) => error);
      await Promise.race([
        entered.promise,
        new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('The first real SDK extraction did not start.')), 5000); }),
      ]);
      clearTimeout(timer);
      request.abort(new Error('first repo deadline elapsed'));
      const cancelled = await first;
      assert.equal(cancelled.name, 'AbortError');
      assert.equal(owner.signal.aborted, false);
      const second = await context.execute({ kind: 'file-symbols', scope: { projectRoot: sourceRoot }, payload: { filePath: 'second.ts' } });
      assert.equal(second.errors, undefined);
      assert.ok(second.data.symbols.some((symbol) => symbol.name === 'Second'));
      assert.notEqual(workers[0].pid, workers.at(-1).pid);
      assert.equal(alive(workers[0].pid), false);
    });
    assert.ok(workers.every((worker) => !alive(worker.pid)));
    assert.deepEqual(await fs.readdir(path.join(dataRoot, '.asd', 'codegraph-sessions')), []);
  } finally {
    clearTimeout(timer);
    await Promise.all(workers.map((worker) => worker.close(true).catch(() => {})));
    vi.restoreAllMocks();
    await fs.rm(root, { recursive: true, force: true });
  }
});
