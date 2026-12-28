import os, sys, subprocess, time, json
from pathlib import Path
root=Path.cwd()
workspace=Path('/Users/gaoxuefeng/Documents/AlembicWorkspace')
ledger=workspace/'wakeflow-ledger/AlembicCore/codegraph-sourcegraph-2026-09-26'
label,*command=sys.argv[1:]
env=os.environ.copy()
env['PATH']=str(Path.home()/'.npm/_npx/52027bd8fc0022aa/node_modules/node/bin')+os.pathsep+env['PATH']
start=time.time()
p=subprocess.run(command,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
output=p.stdout.replace(str(workspace)+os.sep,'').replace(str(Path.home()),'~')
(ledger/(label+'.log')).write_text(output)
record={'label':label,'command':command,'cwd':str(root.relative_to(workspace)),'exitCode':p.returncode,'seconds':round(time.time()-start,2),'log':label+'.log'}
with (ledger/'checks.jsonl').open('a') as f:f.write(json.dumps(record)+'\n')
print(json.dumps(record))
print('\n'.join(output.splitlines()[-30:]))
sys.exit(p.returncode)
