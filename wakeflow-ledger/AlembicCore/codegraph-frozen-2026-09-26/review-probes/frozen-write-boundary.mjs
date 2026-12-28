import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
if (process.argv[2] !== '--child') {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'alembic-frozen-write-review-'));
  try {
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', root], { encoding: 'utf8', timeout: 10_000 });
    const text = `${child.stdout}${child.stderr}`.replaceAll(root, '$SCRATCH').replaceAll(os.homedir(), '~');
    await fsp.writeFile(path.join(ledger, 'frozen-write-boundary.log'), text);
    if (child.status !== 0) throw new Error(`Probe exited ${child.status}`);
    console.log(text);
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
} else {
  const root = process.argv[3], runtime = path.join(root, 'runtime'), project = path.join(root, 'view', 'project');
  fs.mkdirSync(runtime, { recursive: true }); fs.mkdirSync(project, { recursive: true });
  const inputMarker = path.join(project, 'fake-input.txt');
  const runtimeMarker = path.join(runtime, 'fake-runtime.txt');
  const runtimePromiseMarker = path.join(runtime, 'fake-runtime-promise.txt');
  for (const file of [inputMarker, runtimeMarker, runtimePromiseMarker]) fs.writeFileSync(file, 'ORIGINAL');
  const { installFrozenIO } = await import(pathToFileURL(path.join(core, 'resources/codegraph/frozen-io.mjs')));
  const io = installFrozenIO([runtime]);
  const results = [];
  const begin = () => io.begin({ logicalRoot: project, roots: [{ id: 'r', path: project }], physicalRoot: project, viewRoot: path.join(root, 'view'), snapshot: { observations: [], blobs: [] }, git: [] });
  try {
    for (const [name, file, act] of [
      ['callback-input-write', inputMarker, () => new Promise((resolve, reject) => fs.writeFile(inputMarker, 'CHANGED', error => error ? reject(error) : resolve()))],
      ['sync-runtime-write-open', runtimeMarker, () => { const fd = fs.openSync(runtimeMarker, 'w'); fs.closeSync(fd); }],
      ['promise-runtime-write-open', runtimePromiseMarker, async () => { const handle = await fsp.open(runtimePromiseMarker, 'w'); await handle.close(); }],
      ['sync-runtime-numeric-write-open', runtimeMarker, () => { const fd = fs.openSync(runtimeMarker, fs.constants.O_WRONLY | fs.constants.O_TRUNC); fs.closeSync(fd); }],
      ['promise-runtime-numeric-write-open', runtimePromiseMarker, async () => { const handle = await fsp.open(runtimePromiseMarker, fs.constants.O_RDWR | fs.constants.O_TRUNC); await handle.close(); }],
      ['callback-runtime-numeric-write-open', runtimeMarker, () => new Promise((resolve, reject) => fs.open(runtimeMarker, fs.constants.O_WRONLY | fs.constants.O_TRUNC, (error, fd) => { if (error) reject(error); else fs.close(fd, closeError => closeError ? reject(closeError) : resolve()); }))],
    ]) {
      begin(); let error;
      try { await act(); } catch(caught) { error = { code: caught.code, message: caught.message }; }
      const audit = io.finish();
      results.push({ name, error, audit, after: fs.readFileSync(file, 'utf8') });
    }
  } finally { io.dispose(); }
  await fsp.writeFile(path.join(ledger, 'frozen-write-boundary.json'), JSON.stringify({ results }, null, 2).replaceAll(root, '$SCRATCH') + '\n');
  console.log(JSON.stringify({ results }));
}
