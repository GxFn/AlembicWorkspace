import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
const aliases = {'#tools/':'src/tools/','#shared/':'src/shared/'};
registerHooks({
 resolve(s,c,n){
  for(const [a,p] of Object.entries(aliases)) if(s.startsWith(a)) s=pathToFileURL(path.resolve(p+s.slice(a.length))).href;
  try{return n(s,c)}catch(e){
   if(e.code==='ERR_MODULE_NOT_FOUND'&&s.endsWith('.js')){
    const u=new URL(s.slice(0,-3)+'.ts',c.parentURL);
    if(fs.existsSync(fileURLToPath(u))) return {url:u.href,shortCircuit:true};
   } throw e;
  }
 },
 load(u,c,n){
  if(new URL(u).pathname.endsWith('.ts')) return {format:'module',source:stripTypeScriptTypes(fs.readFileSync(fileURLToPath(u),'utf8'),{mode:'transform'}),shortCircuit:true};
  return n(u,c);
 }
});
const {handle}=await import(pathToFileURL(path.resolve('src/tools/runtime/handlers/graph.ts')));
const {EvidenceCollector}=await import(pathToFileURL(path.resolve('src/agent/evidence/EvidenceCollector.ts')));
const result=await handle('query',{type:'class',entity:'ReviewFixture'},{projectGraph:{getClassInfo(){return{className:'ReviewFixture',filePath:'src/ReviewFixture.ts',methods:[{name:'run'}]}}}});
const collector=new EvidenceCollector();
collector.processToolCall({tool:'graph',args:{action:'query',params:{type:'class',entity:'ReviewFixture'}},result:result.data});
const direct=new EvidenceCollector();
direct.processToolCall({tool:'graph',args:{action:'query',params:{type:'class',entity:'ReviewFixture'}},result:result.data.result});
console.log(JSON.stringify({id:'A-1',handlerOk:result.ok,handlerResultKeys:Object.keys(result.data),actualShape:{graphEvidence:collector.build().graphEvidence,evidenceFiles:collector.build().evidenceMap.size},unwrappedDiagnosticControl:{graphEvidence:direct.build().graphEvidence,evidenceFiles:direct.build().evidenceMap.size}},null,2));
