import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/project-context.js';
import { NodeProjectContextFoundationHostPorts } from '../../../AlembicCore/src/projectContextFoundation.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';

test('captured public file-flow preserves lexical and type-only import boundaries', async () => {
  const ledger = path.dirname(fileURLToPath(import.meta.url));
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-call-binding-review-'));
  const projectRoot = path.join(scratch, 'project');
  const dataRoot = path.join(scratch, 'data');
  const files = {
    'dep.ts': 'export function target() { return 1; }\nexport function live() { return 2; }\n',
    'shadow.ts': "import { target } from './dep';\nexport function shadow(target: () => void) { target(); }\nexport function direct() { target(); }\n",
    'namespace.ts': "import * as ns from './dep';\nexport function shadow(ns: any) { ns.target(); }\nexport function direct() { ns.target(); }\n",
    'type.ts': "import type { target } from './dep';\nexport function run() { target(); }\n",
    'mixed.ts': "import { type target, live } from './dep';\nexport function run() { target(); live(); }\n",
    'type-barrel.ts': "export type { target } from './dep';\n",
    'through-type-barrel.ts': "import { target } from './type-barrel';\nexport function run() { target(); }\n",
    'value-barrel.ts': "export { target } from './dep';\n",
    'through-value-barrel.ts': "import { target as alias } from './value-barrel';\nexport function run() { alias(); }\n",
  };
  const rows = [];
  try {
    await fs.mkdir(projectRoot, { recursive: true });
    for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(projectRoot, name), text);
    await withCodeGraphProjectContextSession({ dataRoot }, async (context) => {
      const ports = new NodeProjectContextFoundationHostPorts(context);
      const capture = await ports.createInputCapture({
        repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }],
        files: Object.entries(files).map(([relativePath, text]) => ({ repoId: 'repo', relativePath, content: Buffer.from(text) })),
      });
      if (!capture) throw new Error('Native captured source reader required');
      for (const filePath of ['shadow.ts', 'namespace.ts', 'type.ts', 'mixed.ts', 'through-type-barrel.ts', 'through-value-barrel.ts']) {
        const result = await context.execute({kind:'file-flow',scope:{projectRoot,repoId:'repo'},payload:{filePath}}, {sourceReader:capture.reader});
        rows.push({filePath, errors:result.errors ?? [], calls:result.data.callers?.map((call) => ({
          label:call.label, line:call.range?.startLine, from:call.from?.qualifiedName ?? call.from?.symbol,
          to:call.to?.filePath, symbol:call.to?.symbol, targetRef:call.targetRef,
          unresolved:call.unresolved, reason:call.reason,
        })) ?? []});
      }
      capture.reader.assertComplete();
    });
    await fs.writeFile(path.join(ledger,'call-binding-review-probe.json'), JSON.stringify(rows, (_key,value) => typeof value === 'string' ? value.replaceAll(scratch,'<fixture>') : value, 2));
    console.log(JSON.stringify(rows.map(({calls,...row}) => ({...row,calls:calls.map(({targetRef,...call})=>call)})),null,2));
    const find = (file, from) => rows.find(row=>row.filePath===file).calls.find(call=>call.from===from);
    expect(find('shadow.ts','shadow').unresolved).toBe(true);
    expect(find('shadow.ts','direct')).toMatchObject({unresolved:false,to:'dep.ts'});
    expect(find('namespace.ts','shadow').unresolved).toBe(true);
    expect(find('namespace.ts','direct')).toMatchObject({unresolved:false,to:'dep.ts'});
    expect(find('type.ts','run').unresolved).toBe(true);
    expect(rows.find(row=>row.filePath==='mixed.ts').calls.find(call=>call.symbol==='target').unresolved).toBe(true);
    expect(rows.find(row=>row.filePath==='mixed.ts').calls.find(call=>call.symbol==='live')).toMatchObject({unresolved:false,to:'dep.ts'});
    expect(find('through-type-barrel.ts','run').unresolved).toBe(true);
    expect(find('through-value-barrel.ts','run')).toMatchObject({unresolved:false,to:'dep.ts'});
  } finally { await fs.rm(scratch,{recursive:true,force:true}); }
});

test('isolates captured repository audit, navigation views, node collisions and offline replay', async () => {
  const ledger = path.dirname(fileURLToPath(import.meta.url));
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-call-views-review-'));
  const catalog = {
    alpha: { 'sample.ts': "import { target } from './dep';\nexport function run() { target(); }\n", 'dep.ts': 'export function target() { return 101; }\n' },
    beta: { 'sample.ts': "import { target } from './dep';\nexport function run() { target(); }\n", 'dep.ts': 'export function target() { return 202; }\n' },
    collision: { 'sample.ts': "import { target } from './dep';\nexport function run() { target(); }\n", 'dep.ts': 'export function target() { return 1; }\nexport class A { run() {} } export class B { run() {} }\n' },
  };
  const repositories = Object.keys(catalog).map(repoId=>({repoId,scopeId:'fixture',relativeRoot:repoId,sourceRoot:path.join(scratch,repoId)}));
  const project = vi.spyOn(CodeGraphProcess.prototype,'analyzeProject');
  const rows = [];
  try {
    for(const repo of repositories) {
      await fs.mkdir(repo.sourceRoot,{recursive:true});
      for(const [file,text] of Object.entries(catalog[repo.repoId])) await fs.writeFile(path.join(repo.sourceRoot,file),text);
    }
    await fs.symlink('.',path.join(repositories[0].sourceRoot,'alias'),'dir');
    await withCodeGraphProjectContextSession({dataRoot:path.join(scratch,'data')},async(context)=>{
      const ports = new NodeProjectContextFoundationHostPorts(context,{portableRoots:repositories.map(repo=>({portableId:repo.repoId,sourceRoot:repo.sourceRoot}))});
      const capture = await ports.createInputCapture({repositories,files:repositories.flatMap(repo=>Object.entries(catalog[repo.repoId]).map(([relativePath,text])=>({repoId:repo.repoId,relativePath,content:Buffer.from(text)})))});
      if(!capture)throw new Error('Native capture required');
      const queries = [['alpha','.'],['beta',undefined],['alpha',undefined],['alpha',undefined,'alias'],['collision',undefined]];
      const execute = async(reader)=>{
        const results=[];
        for(const [repoId,sourceFolder,rootAlias] of queries) {
          const base=repositories.find(repo=>repo.repoId===repoId);
          const repository=rootAlias?{...base,sourceRoot:path.join(base.sourceRoot,rootAlias)}:base;
          const plan={repoId,kind:'file-flow',applicability:'applicable',selector:{filePath:'sample.ts'},scope:{repoId,...(sourceFolder===undefined?{}:{sourceFolder})}};
          const result=await ports.executeRequest({repository,plan,sourceReader:reader});
          results.push({repoId,sourceFolder,rootAlias,result});
        }
        return results;
      };
      const recorded=await execute(capture.reader);
      rows.push(...recorded);
      const snapshot=await capture.snapshot();
      const previousCalls=project.mock.calls.length;
      for(const repo of repositories)await fs.rm(repo.sourceRoot,{recursive:true,force:true});
      const replay=capture.createReplay(snapshot);
      expect(await execute(replay)).toEqual(recorded);
      expect(project.mock.calls.length).toBeGreaterThan(previousCalls);
      replay.assertComplete();
      for(const row of recorded.filter(row=>row.repoId!=='collision')) {
        const call=row.result.output.data.callers[0];
        expect(call.unresolved).toBe(false);
        expect(call.to.ref.scope.repoId).toBe(row.repoId);
        expect(call.to.ref.scope.sourceFolder).toBe(row.sourceFolder);
        for(const read of row.result.sourceFileReads) {
          const text=catalog[row.repoId][read.relativePath];
          expect(text).toBeDefined();
          expect(read.blobSha256).toBe(`sha256:${createHash('sha256').update(text).digest('hex')}`);
        }
        expect(row.result.sourceFileReads.map(read=>read.relativePath).sort()).toEqual(['dep.ts','sample.ts']);
      }
      const ready=(await Promise.all(project.mock.results.map(result=>result.value))).filter(result=>result.status==='ready');
      rows.push({sdkReady:ready.map(result=>({files:result.files.map(file=>({filePath:file.filePath,ambiguous:file.ambiguous,nodeCount:file.nodes.length})),bindings:result.bindings}))});
      const ambiguousDep=ready.some(result=>result.files.some(file=>file.filePath==='dep.ts'&&file.ambiguous));
      expect(ambiguousDep).toBe(true);
      expect(recorded.find(row=>row.repoId==='collision').result.output.data.callers[0].unresolved).toBe(true);
    });
  } finally {
    await fs.writeFile(path.join(ledger,'call-binding-views-review-probe.json'),JSON.stringify(rows,(_key,value)=>typeof value==='string'?value.replaceAll(scratch,'<fixture>'):value,2));
    vi.restoreAllMocks();
    await fs.rm(scratch,{recursive:true,force:true});
  }
});
