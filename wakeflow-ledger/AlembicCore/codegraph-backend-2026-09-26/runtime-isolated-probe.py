import json, os, subprocess, tempfile, time
from pathlib import Path

workspace=Path('/Users/gaoxuefeng/Documents/AlembicWorkspace')
ledger=workspace/'wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26'
prepared=workspace/'AlembicPlugin/.tmp/alembic-runtime-package'
root=Path(tempfile.mkdtemp(prefix='alembic-codegraph-install-'))
pack=root/'pack'; pack.mkdir()
installed=root/'installed'; installed.mkdir()
(installed/'package.json').write_text(json.dumps({'name':'alembic-codegraph-install-probe','private':True,'type':'module'}))
(ledger/'runtime-isolated-location.json').write_text(json.dumps({'root':str(root),'source':str(prepared)},indent=2)+'\n')

def run(label, command, cwd, timeout=180):
    (ledger/'runtime-isolated-progress.json').write_text(json.dumps({'phase':label,'status':'running'})+'\n')
    start=time.time()
    result=subprocess.run(command,cwd=cwd,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout)
    (ledger/(label+'.log')).write_text(result.stdout.replace(str(workspace)+'/','').replace(str(Path.home()),'~'))
    print(json.dumps({'phase':label,'exitCode':result.returncode,'seconds':round(time.time()-start,2)}),flush=True)
    if result.returncode:
        print('\n'.join(result.stdout.splitlines()[-25:]),flush=True)
        raise SystemExit(result.returncode)
    return result.stdout

packed=run('runtime-isolated-pack',['npm','pack','--json','--ignore-scripts','--pack-destination',str(pack)],prepared)
info=json.loads(packed[packed.index('['):])
tar=pack/info[0]['filename']
run('runtime-isolated-install',['npm','install','--omit=dev','--prefer-offline','--no-audit','--no-fund',str(tar)],installed)
probe=installed/'probe.mjs'
probe.write_text('''import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir, writeFile, readdir, realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.cwd();
const runtimeRequire=createRequire(join(root,'node_modules/alembic-runtime/package.json'));
const coreEntry=runtimeRequire.resolve('@alembic/core/project-context');
const coreRequire=createRequire(coreEntry);
const sdkEntry=await realpath(coreRequire.resolve('@colbymchenry/codegraph'));
assert(sdkEntry.startsWith(await realpath(root)), 'SDK must resolve entirely from the isolated installation');
const {withCodeGraphProjectContextSession}=await import(pathToFileURL(coreEntry).href);
const sourceRoot=join(root,'project');
await mkdir(sourceRoot);
await writeFile(join(sourceRoot,'index.ts'),'export const isolatedInstalledSdk = 1;\\n');
let runtimeRoot;
await withCodeGraphProjectContextSession({dataRoot:join(root,'private')},async(context,runtime)=>{
 runtimeRoot=runtime.runtimeRoot;
 const result=await context.execute({kind:'file-symbols',scope:{projectRoot:sourceRoot},payload:{filePath:'index.ts'}});
 assert.deepEqual(result.errors??[],[]);
 assert(JSON.stringify(result.data).includes('"name":"isolatedInstalledSdk"'));
});
assert.deepEqual(await readdir(runtimeRoot),[]);
console.log(JSON.stringify({isolatedInstall:'passed',sdkResolution:'isolated dependency tree',actualExtraction:'passed',scratchCleanup:'passed'}));
''')
run('runtime-isolated-worker',['node',str(probe)],installed)
(ledger/'runtime-isolated-progress.json').write_text(json.dumps({'phase':'complete','status':'passed'})+'\n')
print(json.dumps({'isolatedRuntimeSdk':'passed','tempRoot':str(root)}),flush=True)
