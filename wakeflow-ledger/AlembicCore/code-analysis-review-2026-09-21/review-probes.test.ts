import fs from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { openAlembicDatabase } from '../src/database.js';
import { pathGuard } from '../src/io.js';
import { createAlembicRepositories } from '../src/repositories.js';
import { SourceGraphIndexer, SourceGraphService } from '../src/service/source-graph/index.js';
import { ProjectContext } from '../src/project-context.js';
import * as Ast from '../src/core/AstAnalyzer.js';
import { NodeDiscoverer, resetDiscovererRegistry } from '../src/core/discovery/index.js';
import { createProjectContextModuleDependencyRollups } from '../src/service/project-context/shared/module-map/contracts.js';
import {
  NodeProjectContextFoundationHostPorts, captureCertifiedProjectFactsV2,
  buildProjectScopeManifestV1, createProjectContextRequestAuditPlansV2,
  buildProjectContextRequestMatrixV2, hashCanonicalJson,
  readCertifiedProjectFactsFrozenFile, evaluateCertifiedProjectFactsReadinessV2,
  type ProjectContextFoundationHostPorts,
} from '../src/projectContextFoundation.js';
const roots: string[] = [];
afterEach(async () => { vi.restoreAllMocks(); resetDiscovererRegistry(); await Promise.all(roots.splice(0).map(root => fs.rm(root,{recursive:true,force:true}))); });
async function root() { const p=await fs.mkdtemp(path.join(os.tmpdir(),'code-analysis-review-')); roots.push(p); return fs.realpath(p); }
async function write(p: string, f: string, text: string) { await fs.mkdir(path.dirname(path.join(p,f)),{recursive:true}); await fs.writeFile(path.join(p,f),text); }
async function graph(p: string) { pathGuard.configure({projectRoot:p,knowledgeBaseDir:'Alembic'}); const runtime=await openAlembicDatabase({path:'.asd/alembic.db'}); const repo=createAlembicRepositories(runtime.connection).sourceGraphRepository; return {runtime,repo,indexer:new SourceGraphIndexer(repo),service:new SourceGraphService(repo)}; }
function report(id: string, value: unknown) { const row=JSON.stringify({id,value}); console.log('REVIEW_RESULT '+row); appendFileSync(path.resolve('../wakeflow-ledger/AlembicCore/code-analysis-review-2026-09-21/observations.jsonl'),row+'\n'); }

it('SG-1 unchanged incremental generation must preserve all stored edges', async()=>{
 const p=await root(); await write(p,'src/util.ts','export const value = 1;');
 for(let i=0;i<60;i++) await write(p,`src/f${i}.ts`,"import {value} from './util';\nexport const v = value;");
 const g=await graph(p); try {
  const input={projectRoot:p,repoId:'probe',projectScope:'src',includeExtensions:['.ts']};
  const full=await g.indexer.buildFull({...input,generationId:'full'});
  const incremental=await g.indexer.buildIncremental({...input,baseGenerationId:'full',generationId:'incremental'});
  await write(p,'src/util.ts','export const value = 2;');
  const edited=await g.indexer.buildIncremental({...input,baseGenerationId:'full',generationId:'after-edit'});
  report('SG-1',{storedBefore:full.snapshot.edgeCount,returnedBefore:full.edges.length,storedNoChange:incremental.snapshot.edgeCount,storedAfterBodyEdit:edited.snapshot.edgeCount,ready:edited.status.ready});
  expect([incremental.snapshot.edgeCount,edited.snapshot.edgeCount]).toEqual([full.snapshot.edgeCount,full.snapshot.edgeCount]);
 } finally {g.runtime.close();}
});

it('SG-2 preserved partial files must keep a generation partial',async()=>{
 const p=await root();await write(p,'src/big.ts','// '+ 'x'.repeat(200)); await write(p,'src/good.ts','export const value=1;');
 const g=await graph(p);try {
  const input={projectRoot:p,repoId:'probe',projectScope:'src',includeExtensions:['.ts'],maxParseBytes:100};
  const full=await g.indexer.buildFull({...input,generationId:'partial'});
  await write(p,'src/good.ts','export const value=2;');
  const next=await g.indexer.buildIncremental({...input,baseGenerationId:'partial',generationId:'next'});
  report('SG-2',{before:full.snapshot.status,after:next.snapshot.status,ready:next.status.ready,files:next.files.map(f=>({path:f.repoRelativePath,status:f.parseStatus})),diagnostics:next.diagnostics});
  expect(next.status.ready).toBe(false);
 }finally{g.runtime.close();}
});

it('SG-3 NodeNext import spelling must resolve to TypeScript source',async()=>{
 const p=await root();await write(p,'src/a.ts',"import { b } from './b.js';\nexport const a=b;");await write(p,'src/b.ts','export const b=1;');
 const g=await graph(p);try{ const full=await g.indexer.buildFull({projectRoot:p,projectScope:'src',includeExtensions:['.ts'],generationId:'nodenext'});report('SG-3',{edges:full.edges,ready:full.status.ready,diagnostics:full.diagnostics});expect(full.snapshot.edgeCount).toBe(1); }finally{g.runtime.close();}
});

it('SG-4 a stale source section must not be reported fresh',async()=>{
 const p=await root();await write(p,'src/a.ts','export class Stable {}\n');const g=await graph(p);
 try{await g.indexer.buildFull({projectRoot:p,projectScope:'src',includeExtensions:['.ts'],generationId:'source'});await write(p,'src/a.ts','// New content\nexport class Changed {}\n');const result=await g.service.getSourceGraphNode({generationId:'source',nodeId:'src/a.ts#Stable',includeText:true});report('SG-4',{freshness:result.freshness,sections:result.sourceSections.map(s=>({text:s.text,freshness:s.freshness}))});expect(result.freshness.status).not.toBe('fresh');}finally{g.runtime.close();}
});

it('PC-1 certified capture must bind request output to frozen bytes across ABA writes',async()=>{
 const p=await root(); const relativePath='src/index.ts';const original='export const value = "Old";\n';const changed='export const value = "New";\n';
 await write(p,relativePath,original);await write(p,'package.json','{"name":"review-fixture","version":"1.0.0"}');
 const scope=buildProjectScopeManifestV1({acceptedScope:{projectMode:'REVIEW',projectIdentity:{projectId:'review',scopeId:'review-scope'},repositories:[{repoId:'fixture',relativeRoot:'.'}]},controlRoot:p,sourceRoots:[{repoId:'fixture',sourceRoot:p}]});
 const repository=scope.repositories[0]; const base=new NodeProjectContextFoundationHostPorts();
 const policy={version:'review-policy',includeExtensions:['.ts','.json'],excludeDirectories:['.git','node_modules']};
 const eligible=await base.enumerateEligibleFiles({repository,policy});
 const plans=createProjectContextRequestAuditPlansV2({repository,eligibleFiles:eligible,projectScopeManifest:scope.manifest});
 const matrix=buildProjectContextRequestMatrixV2(scope.manifest,plans);
 const controlPlan=plans.find(plan=>plan.kind==='source-slice' && (plan.selector as {filePath?:string}).filePath===relativePath)!;
 const control=await base.executeRequest({repository,plan:controlPlan});
 expect((control.output as {data:{text:string}}).data.text).toBe(original.trimEnd());
 let observed: unknown;
 const ports: ProjectContextFoundationHostPorts={
  enumerateEligibleFiles:r=>base.enumerateEligibleFiles(r), observeRevision:r=>base.observeRevision(r), readFile:r=>base.readFile(r), verifySnapshot:r=>base.verifySnapshot(r),
  executeRequest:async r=>{
   if(r.plan.kind==='source-slice' && (r.plan.selector as {filePath?:string}).filePath===relativePath){
    await write(p,relativePath,changed);try{const result=await base.executeRequest(r);observed=result.output;return result;}finally{await write(p,relativePath,original);}
   }
   return base.executeRequest(r);
  }
 };
 const hash=hashCanonicalJson({review:1});
 const artifact=await captureCertifiedProjectFactsV2({projectScope:scope,requestMatrix:matrix,inventoryPolicy:policy,detailPolicy:{maxSelectedFiles:5,maxPreviewBytes:1000,chunkBytes:1000},legacyEntries:[],certification:{acceptedConfigHash:hash,acceptedRuntimeHash:hash,capabilityHash:hash,parserHash:hash,scopeIdentityHash:scope.manifest.canonicalScopeHash}},ports);
 const frozen=readCertifiedProjectFactsFrozenFile(artifact,{repoId:'fixture',relativePath}).toString();
 const text=(observed as {data:{text:string}}).data.text;
 const verdict=evaluateCertifiedProjectFactsReadinessV2(artifact,{acceptedScopeManifest:scope.manifest,requestMatrix:matrix});
 report('PC-1',{frozen,text,readiness:artifact.readiness,verdict});
 expect(text).toBe(frozen.trimEnd());
});

it('PC-2 shared ownership must not collapse to whichever module came last',()=>{
 const scope={projectRoot:'/review',repoId:'fixture'};
 const ref=(id:string,kind:string,filePath?:string)=>({id,kind,scope:{...scope,...(filePath?{filePath}:{})}});
 const make=(id:string,files:string[])=>({module:{id,name:id,ref:ref(id,'module')},ownedFiles:files.map(filePath=>({filePath,ref:ref(filePath,'file',filePath)})),outflow:[],layers:[],nextRefs:[]});
 const a=make('A',['shared.ts']);const b=make('B',['shared.ts']); const c={...make('C',['c.ts']),outflow:[{kind:'imports',filePath:'c.ts',to:{filePath:'shared.ts'},ref:ref('c-import','relation-site','c.ts')}]};
 const roll=(modules:unknown[])=>createProjectContextModuleDependencyRollups({modules:modules as Parameters<typeof createProjectContextModuleDependencyRollups>[0]['modules'],scope}).map(r=>({from:r.from.id,to:r.to?.id,unresolved:r.unresolved}));
 const left=roll([a,b,c]);const right=roll([b,a,c]);report('PC-2',{left,right});expect(left).toEqual(right);
});

it('PC-3 module directory read errors must be observable',async()=>{
 const p=await root();await write(p,'src/good.ts','export class Good {}');await write(p,'src/blocked/hidden.ts','export class Hidden {}');
 const read=fs.readdir;vi.spyOn(fs,'readdir').mockImplementation(async(...args)=>{if(String(args[0])===path.join(p,'src/blocked'))throw Object.assign(new Error('review fixture EACCES'),{code:'EACCES'});return Reflect.apply(read,fs,args);});
 const result=await ProjectContext.execute({kind:'module',scope:{projectRoot:p},payload:{moduleName:'fixture',modulePath:'src'}});
 report('PC-3',{errors:result.errors,ownedFiles:(result.data as {ownedFiles?:unknown[]}).ownedFiles});expect(result.errors?.length ?? 0).toBeGreaterThan(0);
});

it('D-1 interleaved repo requests must retain their own discoverer state',async()=>{
 const a=await root();const b=await root();await write(a,'package.json','{"name":"project-a"}');await write(a,'src/a.ts','export const a=1;');await write(b,'package.json','{"name":"project-b"}');await write(b,'src/b.ts','export const b=2;');
 const load=NodeDiscoverer.prototype.load;const entered=Promise.withResolvers<void>();const release=Promise.withResolvers<void>();
 vi.spyOn(NodeDiscoverer.prototype,'load').mockImplementation(async function(root){await load.call(this,root);if(root===a){entered.resolve();await release.promise;}});
 const first=ProjectContext.execute({kind:'repo',scope:{projectRoot:a}});await entered.promise;
 let second;try{second=await ProjectContext.execute({kind:'repo',scope:{projectRoot:b}});}finally{release.resolve();}
 const result=await first;const targets=(result.data as {targets?:unknown[]}).targets;
 report('D-1',{firstTargets:targets,firstErrors:result.errors,secondTargets:(second?.data as {targets?:unknown[]})?.targets});expect(JSON.stringify(targets)).not.toContain('project-b');
});

it('SG-5 relation budgets must apply after choosing the requested symbol',async()=>{
 const p=await root(); for(const name of ['a','b','c','d'])await write(p,`src/${name}.ts`,`export function ${name}() {}`);
 const g=await graph(p);try{
  await g.indexer.buildFull({projectRoot:p,projectScope:'src',includeExtensions:['.ts'],generationId:'budget'});
  for(const [id,from,to] of [['edge-first','a','b'],['edge-second','c','d']])await g.repo.upsertEdge({generationId:'budget',edgeId:id,kind:'calls',fromSymbolId:`src/${from}.ts#${from}`,toSymbolId:`src/${to}.ts#${to}`,fromFilePath:`src/${from}.ts`,toFilePath:`src/${to}.ts`,provenance:'deterministic',confidence:1});
  const head=await g.repo.listEdges('budget',{limit:1}); const from=head[0].fromSymbolId==='src/a.ts#a'?'c':'a'; const target=from==='c'?'d':'b';
  const result=await g.service.getSourceGraphCallees({generationId:'budget',symbolId:`src/${from}.ts#${from}`,edgeLimit:1,includeText:false});
  report('SG-5',{firstGlobalEdge:head[0].edgeId,requestedFrom:from,expectedCallee:target,actualCallees:result.callees.map(s=>s.symbolId),ready:result.ready,diagnostics:result.diagnostics});
  expect(result.callees.map(s=>s.symbolId)).toContain(`src/${target}.ts#${target}`);
 }finally{g.runtime.close();}
});

it('O-1 characterize repeated AST work in module and map composition',async()=>{
 const p=await root();await write(p,'src/model.ts','export class Model { run() { return 1; } }');const ast=vi.spyOn(Ast,'analyzeFile');
 const seed={moduleName:'model',modulePath:'src',ownedFiles:['src/model.ts']};
 await ProjectContext.execute({kind:'module',scope:{projectRoot:p},payload:seed});const moduleCount=ast.mock.calls.length;ast.mockClear();
 const mapped=await ProjectContext.execute({kind:'map',scope:{projectRoot:p},payload:{moduleSeeds:[seed]}});
 report('O-1',{moduleAstCalls:moduleCount,mapAstCalls:ast.mock.calls.length});expect(mapped.data).toHaveProperty('modules');
});
