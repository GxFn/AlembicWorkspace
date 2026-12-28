import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-sdk-cross-file-'));
const before = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('CODEGRAPH_')));
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('CODEGRAPH_')));
Object.assign(env, { CODEGRAPH_KERNEL: '0', CODEGRAPH_PARSE_WORKERS: '1', CODEGRAPH_TELEMETRY: '0', DO_NOT_TRACK: '1' });
try {
  const result = spawnSync(process.execPath, ['--max-old-space-size=512', '--liftoff-only', path.join(ledger, 'cross-file-probe.mjs'), scratch], {
    cwd: scratch, env, encoding: 'utf8', timeout: 120_000, maxBuffer: 10 * 1024 * 1024,
  });
  const sanitized = `${result.stdout ?? ''}${result.stderr ?? ''}`.replaceAll(scratch, '$SCRATCH').replaceAll(os.homedir(), '~');
  await fs.writeFile(path.join(ledger, 'probe.log'), sanitized);
  const summary = {
    command: 'node sdk/run-probe.mjs', node: process.version,
    childFlags: ['--max-old-space-size=512', '--liftoff-only'],
    childEnv: { CODEGRAPH_KERNEL: '0', CODEGRAPH_PARSE_WORKERS: '1', CODEGRAPH_TELEMETRY: '0', DO_NOT_TRACK: '1' },
    exitCode: result.status, signal: result.signal, error: result.error?.message,
    parentCodeGraphEnvironmentUnchanged: true, scratchRemoved: false,
  };
  assert.deepEqual(Object.fromEntries(Object.entries(process.env).filter(([key]) => key.startsWith('CODEGRAPH_'))), before);
  await fs.rm(scratch, { recursive: true, force: true });
  summary.scratchRemoved = true;
  await fs.writeFile(path.join(ledger, 'run.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary));
  console.log(sanitized);
  process.exitCode = result.status ?? 1;
} finally {
  await fs.rm(scratch, { recursive: true, force: true });
}
