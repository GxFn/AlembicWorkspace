import fs from 'node:fs';
import { createHash } from 'node:crypto';
const sleeper = new Int32Array(new SharedArrayBuffer(4));
const MAX = 16 * 1024 * 1024;
let reads = 0, writes = 0, wouldBlock = 0;
function io(action, buffer) {
  let offset = 0;
  const deadline = performance.now() + 10000;
  while (offset < buffer.length) {
    if (performance.now() >= deadline) throw Object.assign(new Error('bridge deadline'), { code: 'BRIDGE_TIMEOUT' });
    try {
      const count = action === 'read' ? fs.readSync(4, buffer, offset, buffer.length - offset, null) : fs.writeSync(4, buffer, offset, buffer.length - offset, null);
      action === 'read' ? reads++ : writes++;
      if (!count) throw Object.assign(new Error('bridge eof'), { code: 'BRIDGE_EOF' });
      offset += count;
    } catch (e) {
      if (e.code !== 'EAGAIN' && e.code !== 'EWOULDBLOCK') throw e;
      wouldBlock++;
      Atomics.wait(sleeper, 0, 0, 1);
    }
  }
}
function send(value) {
  const body = Buffer.from(JSON.stringify(value));
  if (body.length > MAX) throw new Error('request too large');
  const head = Buffer.alloc(4); head.writeUInt32BE(body.length);
  io('write', head); io('write', body);
}
function receive() {
  const head = Buffer.alloc(4); io('read', head);
  const size = head.readUInt32BE();
  if (size > MAX) throw Object.assign(new Error('response too large'), { code: 'BRIDGE_TOO_LARGE' });
  const body = Buffer.alloc(size); io('read', body);
  return JSON.parse(body.toString());
}
function call(request) { send(request); const response = receive(); if (request.id !== response.id) throw new Error('wrong id'); return response; }
process.on('message', ({ mode }) => {
  const start = performance.now();
  let output;
  try {
    const requests = mode === 'normal' ? [{ id: 1, op: 'small', input: '中文\n\u0000🚀' }, { id: 2, op: 'large', input: '输入🚀'.repeat(550000) }] : [{ id: 1, op: mode }];
    const results = requests.map(call);
    output = { ok: true, results: results.map(x => ({ id: x.id, bytes: Buffer.byteLength(x.result), hash: createHash('sha256').update(x.result).digest('hex') })) };
  } catch (e) { output = { ok: false, code: e.code, message: e.message }; }
  output = { ...output, mode, elapsedMs: performance.now() - start, reads, writes, wouldBlock, execArgv: process.execArgv };
  process.send({ kind: 'done', output }, () => process.disconnect());
});
