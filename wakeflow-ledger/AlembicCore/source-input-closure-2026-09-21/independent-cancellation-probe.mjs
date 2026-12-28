import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks, stripTypeScriptTypes } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.endsWith('.js')) {
        const target = new URL(specifier.slice(0, -3) + '.ts', context.parentURL);
        if (fs.existsSync(fileURLToPath(target))) return { url: target.href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, next) {
    if (new URL(url).pathname.endsWith('.ts')) return { format: 'module', source: stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }), shortCircuit: true };
    return next(url, context);
  },
});

const core = new URL('../../../AlembicCore/src/', import.meta.url);
const { withProjectContextSession } = await import(new URL('project-context.ts', core));
const { nodeProjectSourceReader, bindProjectSourceReader } = await import(new URL('infrastructure/io/ProjectSourceReader.ts', core));
const { RecordingProjectSourceReader, ReplayProjectSourceReader } = await import(new URL('infrastructure/io/ProjectInputSnapshot.ts', core));
const root = await fsp.realpath(await fsp.mkdtemp(path.join(os.tmpdir(), 'input-closure-cancel-')));
const file = path.join(root, 'source.ts');
const source = 'export const value = 1;\n';
await fsp.writeFile(file, source);
const request = { kind: 'source-slice', payload: { filePath: 'source.ts', includeText: true, startLine: 1, endLine: 1 }, scope: { projectRoot: root } };
const results = [];
const observe = async (id, work) => {
  const row = { id };
  try { await work(row); row.ok = true; }
  catch (error) { row.ok = false; row.error = error.message.replaceAll(root, '<project>'); }
  results.push(row);
};
try {
  await observe('bound-reader-abort-remains-control-error-in-public-session', async (row) => {
    const controller = new AbortController();
    controller.abort('bound source owner cancelled');
    const reader = bindProjectSourceReader(nodeProjectSourceReader, controller.signal);
    let error;
    let result;
    try { result = await withProjectContextSession((session) => session.execute(request), { sourceReader: reader }); }
    catch (caught) { error = caught; }
    row.errorName = error?.name ?? null;
    row.queryError = result?.errors?.[0]?.code ?? null;
    row.available = result?.data?.available ?? null;
    assert.equal(error?.name, 'AbortError');
  });

  await observe('undefined-operation-signal-does-not-remove-bound-abort', async (row) => {
    const controller = new AbortController();
    controller.abort('bound source owner cancelled');
    const reader = bindProjectSourceReader(nodeProjectSourceReader, controller.signal);
    let error;
    let content;
    try { content = await reader.readFile(file, { signal: undefined }); }
    catch (caught) { error = caught; }
    row.errorName = error?.name ?? null;
    row.readBytes = content?.byteLength ?? null;
    assert.equal(error?.name, 'AbortError');
  });

  await observe('cancelled-recording-read-does-not-poison-next-uncancelled-query', async (row) => {
    const controller = new AbortController();
    const entered = Promise.withResolvers();
    let firstRead = true;
    let readCalls = 0;
    // 仅控制第一次实际 readFile 的等待/取消；其余操作以及后继读取都委托真实 Node reader。
    const delegate = {
      ...nodeProjectSourceReader,
      async readFile(target, options) {
        readCalls++;
        if (firstRead) {
          firstRead = false;
          entered.resolve();
          await new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(Object.assign(new Error('controlled in-flight read cancelled'), { name: 'AbortError' })), { once: true }));
        }
        return nodeProjectSourceReader.readFile(target, options);
      },
    };
    const reader = new RecordingProjectSourceReader([{ id: 'project', path: root }], delegate);
    const second = await withProjectContextSession(async (session) => {
      const first = session.execute(request, { signal: controller.signal });
      const outcome = first.catch((error) => error);
      await entered.promise;
      controller.abort('cancel first query only');
      const firstError = await outcome;
      row.firstErrorName = firstError.name;
      return session.execute(request);
    }, { sourceReader: reader });
    row.secondQueryError = second.errors?.[0]?.code ?? null;
    row.secondText = second.data?.text ?? null;
    row.readCalls = readCalls;
    try { await reader.snapshot(); row.snapshotError = null; }
    catch (error) { row.snapshotError = error.name; }
    assert.equal(row.firstErrorName, 'AbortError');
    assert.equal(row.secondText, source.trimEnd());
    assert.equal(row.snapshotError, null);
  });

  await observe('one-analysis-session-keeps-record-and-replay-reader-facts-isolated', async (row) => {
    const { reloadPlugins } = await import(new URL('core/ast/ensureGrammars.ts', core));
    await reloadPlugins();
    const roots = [{ id: 'project', path: root }];
    const first = new RecordingProjectSourceReader(roots);
    const second = new RecordingProjectSourceReader(roots);
    const symbolsRequest = { ...request, kind: 'file-symbols', payload: { filePath: 'source.ts' } };
    await fsp.writeFile(file, 'export class ViewA {}\n');
    const names = await withProjectContextSession(async (session) => {
      const left = await session.execute(symbolsRequest, { sourceReader: first });
      const frozen = JSON.parse(JSON.stringify(await first.snapshot()));
      await fsp.writeFile(file, 'export class ViewB {}\n');
      const right = await session.execute(symbolsRequest, { sourceReader: second });
      const replay = new ReplayProjectSourceReader(frozen, roots);
      const repeated = await session.execute(symbolsRequest, { sourceReader: replay });
      return [left, right, repeated].map((result) => result.data.symbols.map((symbol) => symbol.name));
    });
    row.names = names;
    assert.deepEqual(names, [['ViewA'], ['ViewB'], ['ViewA']]);
  });
} finally {
  await fsp.rm(root, { recursive: true, force: true });
}
console.log(JSON.stringify({ results, passed: results.filter((row) => row.ok).length, total: results.length }, null, 2));
process.exitCode = results.every((row) => row.ok) ? 0 : 1;
