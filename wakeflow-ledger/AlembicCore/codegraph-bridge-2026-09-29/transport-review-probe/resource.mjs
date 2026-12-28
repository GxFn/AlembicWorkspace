import { fork } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
const responseValue = '响应🚀'.repeat(1500000);
const results=[];
for (const mode of ['normal', 'wrong-project', 'wrong-sequence', 'empty', 'bad-json', 'truncated-header', 'truncated-body', 'request-oversize']) {
 const child=fork(new URL('./resource-child.mjs', import.meta.url),[process.argv[2]],{stdio:['ignore','pipe','pipe','ipc','pipe'],execArgv:['--max-old-space-size=512','--liftoff-only']});
 const socket=child.stdio[4];socket.on('error',()=>{});
 let pending=Buffer.alloc(0), requestCount=0, result, stderr='';
 child.stderr.on('data', chunk=>stderr+=chunk);
 const timer=setTimeout(()=>child.kill('SIGKILL'),8000);
 socket.on('data',chunk=>{
  pending=Buffer.concat([pending,chunk]);
  if (pending.length<4 || pending.length<pending.readUInt32BE()+4) return;
  requestCount++; const frame=JSON.parse(pending.subarray(4).toString());pending=Buffer.alloc(0);
  const value={ projectId: mode==='wrong-project'?42:frame.projectId, sequence: mode==='wrong-sequence'?2:frame.sequence, outcome:{ok:true,value:responseValue} };
  let body=Buffer.from(JSON.stringify(value)), header=Buffer.alloc(4);
  if (mode==='empty') { socket.write(header); return; }
  if (mode==='bad-json') body=Buffer.from('x');
  header.writeUInt32BE(body.length);
  if (mode==='truncated-header') { socket.end(header.subarray(0,2));return; }
  if (mode==='truncated-body') { socket.write(header);socket.end(body.subarray(0,3));return; }
  socket.write(header);socket.write(body);
 });
 child.on('message',message=>result=message.result);
 child.send({mode});const [code,signal]=await once(child,'exit');clearTimeout(timer);
 assert.equal(code,0);assert.equal(signal,null);assert.equal(stderr,'');
 if (mode==='normal') { assert.equal(result.ok,true);assert.equal(result.valueBytes,15000000);assert.equal(result.hash,createHash('sha256').update(responseValue).digest('hex')); }
 else { assert.equal(result.ok,false);assert.equal(result.sticky,true); }
 assert.equal(requestCount,mode==='request-oversize'?0:1);
 results.push({mode,requestCount,result});
}
const report={passed:results.length,results};
console.log(JSON.stringify(report));
await writeFile(new URL('./resource-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
