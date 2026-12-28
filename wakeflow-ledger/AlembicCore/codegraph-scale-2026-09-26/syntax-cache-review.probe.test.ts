import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadPlugins} from '../../../AlembicCore/src/core/ast/index.js';
import {FileAnalysisSession} from '../../../AlembicCore/src/service/project-context/analysis/FileAnalysisSession.js';
import {ProjectContextService,PROJECT_CONTEXT_DEFAULT_HANDLERS} from '../../../AlembicCore/src/service/project-context/ProjectContextService.js';
import {loadSourceSliceFile} from '../../../AlembicCore/src/service/project-context/sourceSlice/fileAccess.js';
import {NodeProjectContextFoundationHostPorts} from '../../../AlembicCore/src/projectContextFoundation.js';
import {typeScriptAstPlugin} from '../../../AlembicCore/src/test-fixtures.js';

test.each([false,true])('syntax mode extension and legacy ownership remain isolated (initial flow=%s)',async(includeCalls)=>{
  await loadPlugins();
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'alembic-syntax-cache-review-'));
  const source='function helper() {}\nexport function target() { helper(); }\n';
  const walk=vi.spyOn(typeScriptAstPlugin,'walk');
  let received;
  const backend={
    async extractSymbols(_input,legacy){return structuredClone(legacy);},
    async analyzeFile(_input,legacy){
      received=legacy;
      const output=structuredClone(legacy);
      legacy.symbols.symbols[0].name='MutatedByBackend';
      legacy.symbols.symbols[0].range.startLine=99;
      if(legacy.flow)legacy.flow.callSites.length=0;
      return output;
    },
  };
  const analysis=new FileAnalysisSession(includeCalls,backend);
  const service=new ProjectContextService(PROJECT_CONTEXT_DEFAULT_HANDLERS,analysis);
  try{
    await fs.writeFile(path.join(root,'model.ts'),source);
    const ports=new NodeProjectContextFoundationHostPorts(service);
    const capture=await ports.createInputCapture({repositories:[{repoId:'repo',scopeId:'scope',relativeRoot:'.',sourceRoot:root}],files:[{repoId:'repo',relativePath:'model.ts',content:Buffer.from(source)}]});
    if(!capture)throw new Error('Native capture required');
    const request={kind:'file-symbols',scope:{projectRoot:root,repoId:'repo',sourceFolder:'.'},payload:{filePath:'model.ts'}};
    const symbols=await service.execute(request,{sourceReader:capture.reader});
    expect(symbols.errors).toBeUndefined();
    const access=await loadSourceSliceFile({projectRoot:root,repoId:'repo',filePath:'model.ts',sourceReader:capture.reader,analysis});
    if(!access.ok)throw new Error('Expected file facts');
    const pristine=analysis.declarations(access.facts);
    expect(pristine.symbols.symbols.map(symbol=>symbol.name)).toEqual(['helper','target']);
    expect(walk).toHaveBeenCalledTimes(1);
    const exposed=analysis.declarations(access.facts);
    exposed.symbols.symbols[0].name='MutatedDeclaration';
    exposed.symbols.symbols[0].range.startLine=88;
    exposed.defaultExportNames.push('InjectedDefault');
    expect(analysis.declarations(access.facts)).toEqual(pristine);
    received.symbols.symbols[0].signature='LaterBackendMutation';
    expect(analysis.declarations(access.facts)).toEqual(pristine);
    const flow=await service.execute({...request,kind:'file-flow',scope:{projectRoot:root,repoId:'repo'}},{sourceReader:capture.reader});
    expect(flow.errors).toBeUndefined();
    expect(flow.data.callers).toEqual(expect.arrayContaining([expect.objectContaining({unresolved:false,to:expect.objectContaining({symbol:'helper'})})]));
    expect(walk).toHaveBeenCalledTimes(includeCalls?1:2);
    expect(analysis.declarations(access.facts)).toEqual(pristine);
    expect(walk).toHaveBeenCalledTimes(includeCalls?1:2);
    const snapshot=await capture.snapshot();
    await fs.rm(root,{recursive:true,force:true});
    const replay=capture.createReplay(snapshot);
    expect(await service.execute(request,{sourceReader:replay})).toEqual(symbols);
    expect(await service.execute({...request,kind:'file-flow',scope:{projectRoot:root,repoId:'repo'}},{sourceReader:replay})).toEqual(flow);
    expect(walk).toHaveBeenCalledTimes(includeCalls?2:4);
    replay.assertComplete();
  }finally{analysis.dispose();vi.restoreAllMocks();await fs.rm(root,{recursive:true,force:true});}
});

test('cancellation after a mutable backend resolves cannot cache syntax for the next healthy query',async()=>{
  await loadPlugins();
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'alembic-syntax-cancel-review-'));
  const walk=vi.spyOn(typeScriptAstPlugin,'walk');
  const controller=new AbortController();
  let calls=0;
  const backend={async extractSymbols(_input,legacy){await new Promise(resolve=>setImmediate(resolve));if(++calls===1)controller.abort(new Error('review cancel'));return legacy;}};
  const analysis=new FileAnalysisSession(false,backend);
  const service=new ProjectContextService(PROJECT_CONTEXT_DEFAULT_HANDLERS,analysis);
  try{
    await fs.writeFile(path.join(root,'model.ts'),'export class Model {}\n');
    const request={kind:'file-symbols',scope:{projectRoot:root},payload:{filePath:'model.ts'}};
    await expect(service.execute(request,{signal:controller.signal})).rejects.toMatchObject({name:'AbortError'});
    const result=await service.execute(request);
    expect(result.errors).toBeUndefined();
    expect(result.data.symbols.map(symbol=>symbol.name)).toEqual(['Model']);
    expect(calls).toBe(2);
    expect(walk).toHaveBeenCalledTimes(2);
  }finally{analysis.dispose();vi.restoreAllMocks();await fs.rm(root,{recursive:true,force:true});}
});

test.each([false,true])('call first preserves complete evidence for later symbols and declarations (initial flow=%s)',async(includeCalls)=>{
  await loadPlugins();
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'alembic-syntax-flow-first-'));
  const source='function helper() {}\nexport function target() { helper(); }\n';
  const walk=vi.spyOn(typeScriptAstPlugin,'walk');
  const backend={async extractSymbols(_input,legacy){return legacy;},async analyzeFile(_input,legacy){return structuredClone(legacy);}};
  const analysis=new FileAnalysisSession(includeCalls,backend);
  const service=new ProjectContextService(PROJECT_CONTEXT_DEFAULT_HANDLERS,analysis);
  try{
    await fs.writeFile(path.join(root,'model.ts'),source);
    const ports=new NodeProjectContextFoundationHostPorts(service);
    const capture=await ports.createInputCapture({repositories:[{repoId:'repo',scopeId:'scope',relativeRoot:'.',sourceRoot:root}],files:[{repoId:'repo',relativePath:'model.ts',content:Buffer.from(source)}]});
    if(!capture)throw new Error('Native capture required');
    const flowQuery={kind:'file-flow',scope:{projectRoot:root,repoId:'repo'},payload:{filePath:'model.ts'}};
    const symbolQuery={...flowQuery,kind:'file-symbols',scope:{...flowQuery.scope,sourceFolder:'.'}};
    const flow=await service.execute(flowQuery,{sourceReader:capture.reader});
    expect(flow.errors).toBeUndefined();
    expect(flow.data.callers[0]).toMatchObject({unresolved:false,to:{symbol:'helper'}});
    // FileFlow handler先请求symbols再flow；显式symbols-only session保留其既有模式升级。
    const expectedWalks=includeCalls?1:2;
    expect(walk).toHaveBeenCalledTimes(expectedWalks);
    const symbols=await service.execute(symbolQuery,{sourceReader:capture.reader});
    expect(symbols.errors).toBeUndefined();
    const access=await loadSourceSliceFile({projectRoot:root,repoId:'repo',filePath:'model.ts',sourceReader:capture.reader,analysis});
    if(!access.ok)throw new Error('Expected file facts');
    expect(analysis.declarations(access.facts).symbols.symbols.map(symbol=>symbol.name)).toEqual(['helper','target']);
    expect(walk).toHaveBeenCalledTimes(expectedWalks);
    const snapshot=await capture.snapshot();
    await fs.rm(root,{recursive:true,force:true});
    const replay=capture.createReplay(snapshot);
    expect(await service.execute(flowQuery,{sourceReader:replay})).toEqual(flow);
    expect(await service.execute(symbolQuery,{sourceReader:replay})).toEqual(symbols);
    expect(walk).toHaveBeenCalledTimes(expectedWalks*2);
    replay.assertComplete();
  }finally{analysis.dispose();vi.restoreAllMocks();await fs.rm(root,{recursive:true,force:true});}
});
