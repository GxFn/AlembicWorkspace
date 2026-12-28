from pathlib import Path
import subprocess,json,tarfile,os
workspace=Path('/Users/gaoxuefeng/Documents/AlembicWorkspace')
ledger=workspace/'wakeflow-ledger/AlembicCore/codegraph-backend-2026-09-26'
root=Path(json.loads((ledger/'packed-core-location.json').read_text())['directory'])
p=subprocess.run(['npm','pack','--json','--ignore-scripts','--pack-destination',str(root)],cwd=workspace/'AlembicCore',capture_output=True,text=True,check=True)
info=json.loads(p.stdout)[0]
assert 'resources/codegraph/worker.mjs' in {f['path'] for f in info['files']}
with tarfile.open(root/info['filename']) as archive:archive.extractall(root,filter='data')
(root/'package/node_modules').symlink_to(workspace/'AlembicCore/node_modules',target_is_directory=True)
subprocess.run(['node',str(root/'probe.mjs')],check=True)
print(json.dumps({'pack':info['filename'],'workerResourceIncluded':True,'dependencyMode':'existing verified workspace dependency tree, not registry installation'}))
