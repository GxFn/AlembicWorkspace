import { parentPort, workerData, receiveMessageOnPort } from 'node:worker_threads';
import { createHash } from 'node:crypto';
const { port, shared } = workerData;
const state = new Int32Array(shared);
let waits = 0;
function call(request) {
  port.postMessage({ kind: 'request', request });
  const deadline = performance.now() + 10000;
  for (;;) {
    const sequence = Atomics.load(state, 0);
    const closed = Atomics.load(state, 1);
    if (closed) throw Object.assign(new Error(closed === 1 ? 'canceled' : 'parent disconnected'), { code: closed === 1 ? 'BRIDGE_ABORTED' : 'BRIDGE_EOF' });
    const received = receiveMessageOnPort(port);
    if (received) {
      const response = received.message.response;
      if (response.id !== request.id) throw new Error('wrong id');
      return response;
    }
    const remaining = deadline - performance.now();
    if (remaining <= 0) throw Object.assign(new Error('bridge deadline'), { code: 'BRIDGE_TIMEOUT' });
    waits++;
    Atomics.wait(state, 0, sequence, Math.min(remaining, 1000));
  }
}
parentPort.on('message', ({ mode }) => {
  const start = performance.now();
  let output;
  try {
    const requests = mode === 'normal' ? [{ id: 1, op: 'small', input: '中文\n\u0000🚀' }, { id: 2, op: 'large', input: '输入🚀'.repeat(550000) }] : [{ id: 1, op: mode }];
    const results = requests.map(call);
    output = { ok: true, results: results.map(x => ({ id: x.id, bytes: Buffer.byteLength(x.result), hash: createHash('sha256').update(x.result).digest('hex') })) };
  } catch (e) { output = { ok: false, code: e.code, message: e.message }; }
  port.postMessage({ kind: 'done', output: { ...output, mode, elapsedMs: performance.now() - start, waits, execArgv: process.execArgv } });
});
