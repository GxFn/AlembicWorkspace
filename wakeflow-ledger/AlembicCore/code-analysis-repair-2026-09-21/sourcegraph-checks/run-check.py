import subprocess, os, sys, json, time
from pathlib import Path
root = Path(__file__).parent
label, *command = sys.argv[1:]
env = os.environ.copy()
env['PATH'] = '/Users/gaoxuefeng/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin:' + env['PATH']
start = time.time()
log = root / (label + '.log')
with log.open('w') as out:
    result = subprocess.run(command, env=env, stdout=out, stderr=subprocess.STDOUT)
record = {'label': label, 'command': command, 'cwd': Path.cwd().name, 'exitCode': result.returncode, 'seconds': round(time.time()-start, 2), 'log': log.name}
with (root / 'checks.jsonl').open('a') as out:
    out.write(json.dumps(record) + '\n')
print(json.dumps(record))
print('\n'.join(log.read_text().splitlines()[-28:]))
sys.exit(result.returncode)
