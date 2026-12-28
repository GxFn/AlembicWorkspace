import { Worker, MessageChannel } from 'node:worker_threads';
const { port1, port2 } = new MessageChannel();
const state = new Int32Array(new SharedArrayBuffer(8));
const worker = new Worker(new URL('./thread-sdk.mjs', import.meta.url), { workerData: { port: port2, shared: state.buffer }, transferList: [port2] });
const wake = () => { Atomics.add(state, 0, 1); Atomics.notify(state, 0); };
port1.on('message', (message) => {
  if (message.kind === 'request') {
    process.send(message);
  } else if (message.kind === 'done') {
    if (process.connected) process.send(message, async () => { await worker.terminate(); port1.close(); process.disconnect(); });
    else { console.log(JSON.stringify(message)); void worker.terminate().then(() => { port1.close(); }); }
  }
});
process.on('message', (message) => {
  if (message.kind === 'response') { port1.postMessage(message); wake(); }
  else if (message.kind === 'cancel') { Atomics.store(state, 1, 1); wake(); }
  else { worker.postMessage(message); }
});
process.on('disconnect', () => { Atomics.store(state, 1, 2); wake(); });
worker.on('error', error => { console.error(error); process.exitCode = 1; if (process.connected) process.disconnect(); port1.close(); });
