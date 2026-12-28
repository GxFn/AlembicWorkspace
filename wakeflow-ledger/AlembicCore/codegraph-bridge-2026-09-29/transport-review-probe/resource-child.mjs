import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const { createInputBridge } = await import(pathToFileURL(process.argv[2]).href);
const realRead = fs.readSync, realWrite = fs.writeSync;
fs.readSync = () => { throw new Error('frozen fs blocked read'); };
fs.writeSync = () => { throw new Error('frozen fs blocked write'); };
syncBuiltinESMExports();
process.on('message', ({ mode }) => {
  const bridge = createInputBridge(41);
  const request = { operation: 'file', relativePath: mode === 'request-oversize' ? 'x'.repeat(1024*1024) : 'src/中文.ts' };
  let result;
  try {
    const outcome = bridge(request);
    result = { ok: true, valueBytes: Buffer.byteLength(outcome.value), hash: createHash('sha256').update(outcome.value).digest('hex') };
  } catch (first) {
    try { bridge(request); result = { ok: false, first: first.message, sticky: false }; }
    catch (second) { result = { ok: false, first: first.message, sticky: first === second }; }
  }
  fs.readSync = realRead; fs.writeSync = realWrite; syncBuiltinESMExports();
  process.send({ mode, result }, () => process.disconnect());
});
