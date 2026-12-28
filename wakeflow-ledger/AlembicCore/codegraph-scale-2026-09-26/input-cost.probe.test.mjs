import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const counters = vi.hoisted(() => ({ replayConstructs: 0 }));
vi.mock('../../../AlembicCore/src/infrastructure/io/ProjectInputSnapshot.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, ReplayProjectSourceReader: class extends actual.ReplayProjectSourceReader {
    constructor(...args) { super(...args); counters.replayConstructs += 1; }
  } };
});
import { RecordingProjectSourceReader, ReplayProjectSourceReader, readProjectInputSnapshotView } from '../../../AlembicCore/src/infrastructure/io/ProjectInputSnapshot.js';
import { readCodeGraphGitInput } from '../../../AlembicCore/src/infrastructure/io/CodeGraphGitInput.js';
import { NodeProjectContextFoundationHostPorts } from '../../../AlembicCore/src/service/project-context/foundation/nodePorts.js';
import { freezeProjectContextInputClosure } from '../../../AlembicCore/src/service/project-context/foundation/inputClosure.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSession.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { hashCanonicalJson } from '../../../AlembicCore/src/shared/canonicalJson.js';

const fixtureRoots = [];
afterEach(async () => { vi.restoreAllMocks(); await Promise.all(fixtureRoots.splice(0).map(root => fs.rm(root, {recursive:true,force:true}))); });
async function fixture(prefix) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), prefix)); fixtureRoots.push(root);
  const projectRoot = path.join(root, 'project'); await fs.mkdir(projectRoot);
  return { root, projectRoot, dataRoot: path.join(root, 'data') };
}

test('counts actual snapshot reads on a prepared SDK project cache hit', async () => {
  const {projectRoot,dataRoot} = await fixture('input-cost-sdk-');
  const files = { 'sample.ts': "import { target } from './dep';\nexport function run() { target(); }", 'dep.ts': 'export function target() { return 1; }' };
  await Promise.all(Object.entries(files).map(([name,text]) => fs.writeFile(path.join(projectRoot,name),text)));
  execFileSync('git',['init','-q'],{cwd:projectRoot});
  const snapshotCalls = vi.spyOn(RecordingProjectSourceReader.prototype,'snapshot');
  const sdkCalls = vi.spyOn(CodeGraphProcess.prototype,'analyzeProject');
  await withCodeGraphProjectContextSession({dataRoot}, async context => {
    const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({ repositories:[{repoId:'repo',scopeId:'repo',relativeRoot:'.',sourceRoot:projectRoot}], files:Object.entries(files).map(([relativePath,source]) => ({repoId:'repo',relativePath,content:Buffer.from(source)})) });
    if(!capture) throw new Error('Native capture unavailable');
    const request={kind:'file-flow',scope:{projectRoot,repoId:'repo'},payload:{filePath:'sample.ts'}};
    const first=await context.execute(request,{sourceReader:capture.reader});
    expect(first.errors??[]).toEqual([]);
    expect(first.data.callers[0]).toMatchObject({unresolved:false,to:{symbol:'target',filePath:'dep.ts'}});
    const before={snapshot:snapshotCalls.mock.calls.length,sdk:sdkCalls.mock.calls.length};
    const t=performance.now();
    const second=await context.execute(request,{sourceReader:capture.reader});
    const ms=performance.now()-t;
    expect(second).toEqual(first);
    const observed={snapshotCallsOnHit:snapshotCalls.mock.calls.length-before.snapshot,sdkCallsOnHit:sdkCalls.mock.calls.length-before.sdk,cacheHitMs:Number(ms.toFixed(3))};
    console.log('SDK_CACHE_HIT '+JSON.stringify(observed));
    expect(observed.sdkCallsOnHit).toBe(0);
    expect(observed.snapshotCallsOnHit).toBe(1);
  });
});

test('counts full Replay construction during real Git closure freshness observation', async () => {
  const {projectRoot}=await fixture('input-cost-git-');
  const file=path.join(projectRoot,'source.ts'); await fs.writeFile(file,'export const x=1;');
  execFileSync('git',['init','-q'],{cwd:projectRoot});
  const ports=new NodeProjectContextFoundationHostPorts();
  const capture=await ports.createInputCapture({repositories:[{repoId:'repo',scopeId:'repo',relativeRoot:'.',sourceRoot:projectRoot}],files:[{repoId:'repo',relativePath:'source.ts',content:await fs.readFile(file)}]});
  if(!capture) throw new Error('Native capture unavailable');
  const recorder=capture.reader;
  const commands=[['rev-parse','--show-toplevel'],['rev-parse','--git-dir'],['ls-files','-z','-s','--recurse-submodules'],['ls-files','-z','-o','--exclude-standard']];
  for(const args of commands) await readCodeGraphGitInput(recorder,{cwd:projectRoot,args});
  const snapshot=await recorder.snapshot();
  const frozen=freezeProjectContextInputClosure(snapshot,hashCanonicalJson({result:'stable'}));
  counters.replayConstructs=0;
  const start=performance.now();
  const current=await new NodeProjectContextFoundationHostPorts().observeInputClosureHash({ ...frozen,repositories:[{repoId:'repo',scopeId:'repo',relativeRoot:'.',sourceRoot:projectRoot}] });
  expect(current).toBe(hashCanonicalJson(frozen.closure));
  console.log('GIT_REOBSERVATION '+JSON.stringify({gitObservations:commands.length,replayConstructs:counters.replayConstructs,ms:Number((performance.now()-start).toFixed(3))}));
  expect(counters.replayConstructs).toBe(commands.length+2);
});

test('measures real reader view copy cost without executing the SDK on large fixtures', async () => {
  const {projectRoot}=await fixture('input-cost-snapshot-');
  const count=256,bytesEach=32768;
  await Promise.all(Array.from({length:count},(_,i)=>fs.writeFile(path.join(projectRoot,`f${i}.ts`),`// ${i}\n`.padEnd(bytesEach,'x'))));
  const recorder=new RecordingProjectSourceReader([{id:'repo',path:projectRoot}]);
  recorder.declareSourceFiles(Array.from({length:count},(_,i)=>({rootId:'repo',relativePath:`f${i}.ts`})));
  for(let i=0;i<count;i++) await recorder.readFile(path.join(projectRoot,`f${i}.ts`));
  const snapshot=await recorder.snapshot();
  const replay=new ReplayProjectSourceReader(snapshot,[{id:'repo',path:projectRoot}]);
  const loops=5;
  const measure=async reader=>{ const values=[]; for(let i=0;i<loops;i++){const start=performance.now(); const view=await readProjectInputSnapshotView(reader);values.push(Number((performance.now()-start).toFixed(3)));expect(view.snapshot.snapshotHash).toBe(snapshot.snapshotHash);} return values; };
  const recordMs=await measure(recorder),replayMs=await measure(replay);
  console.log('SNAPSHOT_VIEWS '+JSON.stringify({files:count,sourceBytes:count*bytesEach,blobs:snapshot.blobs.length,base64Bytes:snapshot.blobs.reduce((n,b)=>n+b.dataBase64.length,0),recordMs,replayMs}));
  const isolated=await readProjectInputSnapshotView(replay); isolated.snapshot.sourceFiles[0].relativePath='changed.ts'; isolated.roots[0].path='/changed';
  const again=await readProjectInputSnapshotView(replay);
  expect(again.snapshot.sourceFiles).toEqual(snapshot.sourceFiles); expect(again.roots[0].path).toBe(projectRoot);
  const missing=path.join(projectRoot,'not-recorded.ts'); await expect(replay.readFile(missing)).rejects.toMatchObject({code:'PROJECT_SOURCE_INPUT_UNCAPTURED'});
  await expect(readProjectInputSnapshotView(replay)).rejects.toMatchObject({code:'PROJECT_SOURCE_INPUT_UNCAPTURED'});
});
