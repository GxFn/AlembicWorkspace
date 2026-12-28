import { fork } from 'node:child_process';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const max = 16 * 1024 * 1024;
const results = [];
const expected = [ '中文\n\u0000🚀', '响应🚀'.repeat(850000) ].map(x => ({ bytes: Buffer.byteLength(x), hash: createHash('sha256').update(x).digest('hex') }));
async function run(transport, mode) {
  const child = fork(new URL(transport === 'fd' ? './fd-child.mjs' : './thread-child.mjs', import.meta.url), [], { execArgv: ['--max-old-space-size=512', '--liftoff-only'], stdio: ['ignore', 'pipe', 'pipe', 'ipc', 'pipe'], serialization: 'advanced' });
  const stream = child.stdio[4];
  let output, stdout = '', stderr = '', requestBytes = 0, responseBytes = 0, backpressure = 0, fragmentedWrites = 0, timer;
  child.stdout.on('data', chunk => stdout += chunk);
  child.stderr.on('data', chunk => stderr += chunk);
  stream.on('error', () => {});
  const deadline = setTimeout(() => child.kill('SIGKILL'), 15000);
  async function respond(request) {
    requestBytes += Buffer.byteLength(JSON.stringify(request));
    await delay(20);
    if (mode === 'cancel') { if (transport === 'fd') child.kill('SIGTERM'); else child.send({ kind: 'cancel' }); return; }
    if (mode === 'eof') { if (transport === 'fd') stream.end(); else child.disconnect(); return; }
    if (mode === 'truncated-body') { const b = Buffer.alloc(6); b.writeUInt32BE(10); stream.write(b); stream.end(); return; }
    if (mode === 'truncated') { stream.write(Buffer.from([0, 0])); stream.end(); return; }
    if (mode === 'oversize') { const b = Buffer.alloc(4); b.writeUInt32BE(max + 1); stream.write(b); return; }
    const response = { id: request.id, result: request.op === 'large' ? '响应🚀'.repeat(850000) : request.input };
    if (transport === 'thread') { await new Promise((resolve, reject) => child.send({ kind: 'response', response }, error => error ? reject(error) : resolve())); return; }
    const body = Buffer.from(JSON.stringify(response)); responseBytes += body.length;
    const header = Buffer.alloc(4); header.writeUInt32BE(body.length);
    const frame = Buffer.concat([header, body]);
    let off = 0, index = 0;
    while (off < frame.length) {
      const size = [1, 2, 3, 65519][index++ % 4];
      const chunk = frame.subarray(off, Math.min(off + size, frame.length));
      if (!stream.write(chunk)) { backpressure++; await once(stream, 'drain'); }
      off += chunk.length; fragmentedWrites++;
    }
  }
  let pending = Buffer.alloc(0), chain = Promise.resolve();
  stream.on('data', chunk => {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= 4 && pending.length >= 4 + pending.readUInt32BE()) {
      const size = pending.readUInt32BE();
      const request = JSON.parse(pending.subarray(4, size + 4).toString());
      pending = pending.subarray(size + 4);
      chain = chain.then(() => respond(request)).catch(error => { stderr += '\n' + error.stack; child.kill('SIGKILL'); });
    }
  });
  child.on('message', message => {
    if (message.kind === 'done') output = message.output;
    else if (message.kind === 'request') chain = chain.then(() => respond(message.request));
  });
  child.send({ mode });
  const [code, signal] = await once(child, 'exit');
  clearTimeout(deadline); clearTimeout(timer);
  if (!output && stdout.trim()) { try { output = JSON.parse(stdout.trim()).output; } catch {} }
  const hashesMatch = mode === 'normal' ? output?.results.every((item, i) => item.bytes === expected[i].bytes && item.hash === expected[i].hash) : undefined;
  const result = { transport, mode, code, signal, output, requestBytes, responseBytes, backpressure, fragmentedWrites, hashesMatch, stderr };
  results.push(result); console.log(JSON.stringify(result));
}
for (const mode of ['normal', 'truncated', 'truncated-body', 'oversize', 'eof', 'cancel']) await run('fd', mode);
for (const mode of ['normal', 'eof', 'cancel']) await run('thread', mode);
const report = { node: process.version, platform: process.platform, arch: process.arch, expected, results };
await writeFile(new URL('./results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');

for (const result of results) {
  assert.equal(result.stderr, '');
  if (result.mode === 'normal') assert.equal(result.hashesMatch, true);
  else if (result.mode === 'cancel' && result.transport === 'fd') assert.equal(result.signal, 'SIGTERM');
  else assert.equal(result.output?.code, result.mode === 'oversize' ? 'BRIDGE_TOO_LARGE' : result.mode === 'cancel' ? 'BRIDGE_ABORTED' : 'BRIDGE_EOF');
  if (result.output) assert.deepEqual(result.output.execArgv, ['--max-old-space-size=512', '--liftoff-only']);
}
console.log(JSON.stringify({ passed: results.length, failed: 0 }));
