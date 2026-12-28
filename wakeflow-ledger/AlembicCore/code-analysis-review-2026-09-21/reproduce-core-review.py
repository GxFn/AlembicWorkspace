"""Run the archived review probes without leaving a product-source change."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import sys
import tempfile
import json

ledger = Path(__file__).resolve().parent
core = ledger.parents[2] / "AlembicCore"
source = (ledger / "review-probes.test.ts").read_bytes()
observation_dir = tempfile.TemporaryDirectory(prefix="alembic-review-observations-")
observation_path = Path(observation_dir.name) / "observations.jsonl"
source = source.replace(b"path.resolve('../wakeflow-ledger/AlembicCore/code-analysis-review-2026-09-21/observations.jsonl')", json.dumps(str(observation_path)).encode())
target = core / "test/ReviewCodeAnalysis20260921.test.ts"
node = shutil.which("node")
if not node or not subprocess.check_output([node, "--version"], text=True).startswith("v22."):
    raise SystemExit("Use the Node 22 environment matching the installed SQLite binding.")
if target.exists():
    raise SystemExit("Refusing to overwrite an existing probe file: " + str(target))
target.write_bytes(source)
try:
    result = subprocess.run([node, "node_modules/vitest/vitest.mjs", "run", str(target)], cwd=core)
finally:
    if target.exists() and hashlib.sha256(target.read_bytes()).digest() == hashlib.sha256(source).digest():
        target.unlink()
    elif target.exists():
        print("Probe file changed during execution; retained for review.", file=sys.stderr)
if observation_path.exists():
    print(observation_path.read_text())
observation_dir.cleanup()
sys.exit(result.returncode)
