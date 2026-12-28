#!/usr/bin/env python3
"""Run the saved review probes against a local AlembicCore checkout (Node 24)."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

CASES = {
    'pathguard': 'pathguard-probe.mjs',
    'guard': 'guard-probe.mjs',
    'knowledge': 'knowledge-probes.mjs',
    'analysis': 'analysis-probes.mjs',
    'fact-authority': 'workflows-fact-authority-probe.ts',
    'session': 'workflows-session-probe.ts',
    'sustain': 'sustain-probes.mjs',
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('repo', help='AlembicCore checkout root')
parser.add_argument('--case', choices=['all', *CASES], default='all')
parser.add_argument('--node', default='node', help='Node 24 executable')
args = parser.parse_args()
repo = Path(args.repo).resolve()
if json.loads((repo / 'package.json').read_text()).get('name') != '@alembic/core':
    raise SystemExit('Expected an @alembic/core checkout')
base = Path(__file__).parent
# Source templates use JS single-quoted import paths. This is source substitution,
# not shell interpolation; subprocess receives a fixed argument vector.
js_root = repo.as_posix().replace('\\', '\\\\').replace("'", "\\'")
selected = CASES if args.case == 'all' else {args.case: CASES[args.case]}
with tempfile.TemporaryDirectory(prefix='alembiccore-review-probes-') as temp:
    work = Path(temp)
    for name in ['source-loader.mjs', *selected.values()]:
        content = (base / (name + '.in')).read_text().replace('__CORE_ROOT__', js_root)
        (work / name).write_text(content)
    for case, name in selected.items():
        print(f'Running {case}', flush=True)
        subprocess.run([args.node, '--import', str(work / 'source-loader.mjs'), str(work / name)], cwd=repo, check=True)
