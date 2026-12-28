import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {withCodeGraphProjectContextSession} from '../../../AlembicCore/src/project-context.js';
import {NodeProjectContextFoundationHostPorts} from '../../../AlembicCore/src/projectContextFoundation.js';

test('public cross-file target refs do not expose the cached declaration range',async()=>{
  const ledger=path.dirname(fileURLToPath(import.meta.url));
  const scratch=await fs.mkdtemp(path.join(os.tmpdir(),'alembic-target-range-'));
  const projectRoot=path.join(scratch,'project');
  const files={'sample.ts':"import { target } from './dep';\nexport function run() { target(); }\n",'dep.ts':'export function target() { return 1; }\n'};
  const rows={};
  try {
    await fs.mkdir(projectRoot,{recursive:true});
    for(const [file,text]of Object.entries(files))await fs.writeFile(path.join(projectRoot,file),text);
    await withCodeGraphProjectContextSession({dataRoot:path.join(scratch,'data')},async(context)=>{
      const ports=new NodeProjectContextFoundationHostPorts(context);
      const capture=await ports.createInputCapture({repositories:[{repoId:'repo',scopeId:'repo',relativeRoot:'.',sourceRoot:projectRoot}],files:Object.entries(files).map(([relativePath,text])=>({repoId:'repo',relativePath,content:Buffer.from(text)}))});
      if(!capture)throw new Error('Expected native capture reader');
      const request={kind:'file-flow',scope:{projectRoot,repoId:'repo'},payload:{filePath:'sample.ts'}};
      const first=await context.execute(request,{sourceReader:capture.reader});
      const pristine=structuredClone(first);
      expect(first.data.callers[0].unresolved).toBe(false);
      first.data.callers[0].to.ref.scope.range.startLine=77;
      const second=await context.execute(request,{sourceReader:capture.reader});
      expect(second).toEqual(pristine);
      const target=second.refs.find(ref=>ref.kind==='file-symbol'&&ref.scope.filePath==='dep.ts');
      expect(target).toBeDefined();
      rows.before=structuredClone(target);
      target.scope.range.startLine=99;
      const third=await context.execute(request,{sourceReader:capture.reader});
      rows.after=third.refs.find(ref=>ref.kind==='file-symbol'&&ref.scope.filePath==='dep.ts');
      rows.callTarget=third.data.callers[0].to;
      expect(third).toEqual(pristine);
    });
  }finally{
    await fs.writeFile(path.join(ledger,'target-range-mutation-probe.json'),JSON.stringify(rows,(_key,value)=>typeof value==='string'?value.replaceAll(scratch,'<fixture>'):value,2));
    await fs.rm(scratch,{recursive:true,force:true});
  }
});
