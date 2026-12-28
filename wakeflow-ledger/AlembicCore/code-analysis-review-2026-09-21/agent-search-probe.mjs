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
const {handle}=await import(pathToFileURL(path.resolve('src/tools/runtime/handlers/code.ts')));
const {EvidenceCollector}=await import(pathToFileURL(path.resolve('src/agent/evidence/EvidenceCollector.ts')));
const args={patterns:['MAX_SNIPPET_LINES'],glob:'src/tools/runtime/handlers/graph.ts',maxResults:10};
const scoped=await handle('search',args,{projectRoot:process.cwd()});
const positive=await handle('search',{...args,glob:'src/agent/evidence/EvidenceCollector.ts'},{projectRoot:process.cwd()});
const collector=new EvidenceCollector();
collector.processToolCall({tool:'code',args:{action:'search',params:args},result:scoped.data});
console.log(JSON.stringify({id:'A-2',scopedOk:scoped.ok,scopedMatches:scoped.data.matches.length,positiveMatchesElsewhere:positive.data.matches.length,negativeSignals:collector.build().negativeSignals},null,2));
