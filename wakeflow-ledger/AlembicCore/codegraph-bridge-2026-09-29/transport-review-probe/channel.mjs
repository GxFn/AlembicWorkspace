import { Duplex } from 'node:stream';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const { CodeGraphInputChannel } = await import(pathToFileURL(process.argv[2]).href);
class Peer extends Duplex {
  output = [];
  _read() {}
  _write(data, encoding, callback) { this.output.push(Buffer.from(data)); callback(); }
}
const encode = x => { const body = Buffer.from(JSON.stringify(x)); const h = Buffer.alloc(4); h.writeUInt32BE(body.length); return Buffer.concat([h,body]); };
const fixture = { projectId: 3, sequence: 1, request: { operation: 'file', relativePath: '中文.ts' } };
const results = [];
{
 const peer = new Peer(); const frames = [], errors = [];
 const channel = new CodeGraphInputChannel(peer, x => frames.push(x), e => errors.push(e.message));
 const bytes = encode(fixture);
 for (let i=0; i < bytes.length; i++) peer.push(bytes.subarray(i, i+1));
 await new Promise(resolve => setImmediate(resolve));
 assert.deepEqual(frames, [fixture]); assert.deepEqual(errors, []);
 channel.reply(frames[0], {ok:true,value:'响应🚀'.repeat(1500000)}, e => errors.push(e.message));
 const result = Buffer.concat(peer.output); assert.equal(result.readUInt32BE(),result.length-4);
 assert.equal(JSON.parse(result.subarray(4).toString()).outcome.value.length, 6000000);
 results.push({ case: 'fragmented-request-and-15MB-response', frames:frames.length, bytes:result.length, errors }); channel.close();
}
for (const kind of ['empty','oversize','bad-json','truncated']) {
 const peer = new Peer(); const frames=[],errors=[];
 const channel = new CodeGraphInputChannel(peer,x=>frames.push(x),e=>errors.push(e.message));
 if (kind==='empty') peer.push(Buffer.alloc(4));
 if (kind==='oversize') { const h=Buffer.alloc(4);h.writeUInt32BE(1048577);peer.push(h); }
 if (kind==='bad-json') { peer.push(Buffer.from([0,0,0,1,120])); }
 if (kind==='truncated') { peer.push(Buffer.from([0,0]));peer.push(null); }
 await new Promise(resolve => setImmediate(resolve));
 assert.equal(frames.length,0);assert.equal(errors.length,1);results.push({case:kind,errors});channel.close();
}
{
 class RejectPeer extends Peer { _write(data, encoding, callback) { callback(new Error('deliberate write fault')); } }
 const peer = new RejectPeer(); const errors = [];
 const channel = new CodeGraphInputChannel(peer, () => {}, error => errors.push({ route:'event', message:error.message }));
 channel.reply(fixture, {ok:false,code:'ENOENT'}, error => errors.push({ route:'callback', message:error.message }));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(errors.some(error=>error.route==='callback'),true);
 assert.equal(errors.every(error=>error.message==='deliberate write fault'),true);
 results.push({case:'write-callback-fault',errors}); channel.close();
}
const report = { passed: results.length, results };
console.log(JSON.stringify(report));
await writeFile(new URL('./channel-results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
