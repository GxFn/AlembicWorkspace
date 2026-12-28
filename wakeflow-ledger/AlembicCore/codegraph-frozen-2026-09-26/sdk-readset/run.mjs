import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
const sdkPackage = path.join(core, 'node_modules/@colbymchenry/codegraph');
const sdkPlatform = path.join(core, `node_modules/@colbymchenry/codegraph-${process.platform}-${process.arch}`);
const scratch = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-sdk-readset-')));
const control = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-sdk-readset-control-'));
const beforeEnv = Object.fromEntries(Object.entries(process.env));
const files = {
  'dep.ts': 'export function target(){ return "relative"; }\n',
  'chosen.ts': 'export function target(){ return "config"; }\n',
  'use.ts': 'import { target as relativeAlias } from "./dep";\nimport { target as configAlias } from "@chosen";\nexport function caller(){ relativeAlias(); configAlias(); }\n',
  'tsconfig.json': '{"extends":["./missing-base.json","./config/base.json"]}\n',
  'config/base.json': '{"compilerOptions":{"baseUrl":"..","paths":{"@chosen":["chosen.ts"]}}}\n',
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sanitize = text => text.replaceAll(scratch, '$SNAPSHOT').replaceAll(control, '$CONTROL').replaceAll(sdkPlatform, '$SDK_PLATFORM').replaceAll(sdkPackage, '$SDK_PACKAGE').replaceAll(core, '$CORE').replaceAll(os.homedir(), '~');
try {
  for (const [file, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(scratch, file)), { recursive: true });
    await fs.writeFile(path.join(scratch, file), text);
  }
  const before = Object.fromEntries(Object.entries(files).map(([file, text]) => [file, hash(text)]));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('CODEGRAPH_') && !['NODE_OPTIONS', 'NODE_PATH', 'NODE_DEBUG', 'NODE_DEBUG_NATIVE', 'NODE_V8_COVERAGE', 'NODE_COMPILE_CACHE'].includes(key)));
  Object.assign(env, { CODEGRAPH_KERNEL: '0', DO_NOT_TRACK: '1' });
  const child = spawnSync(process.execPath, ['--max-old-space-size=512', '--liftoff-only', path.join(ledger, 'child.mjs'), scratch, sdkPackage, sdkPlatform], { cwd: scratch, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 10 * 1024 * 1024 });
  await fs.writeFile(path.join(ledger, 'stdout.log'), sanitize(child.stdout ?? ''));
  await fs.writeFile(path.join(ledger, 'stderr.log'), sanitize(child.stderr ?? ''));
  assert.equal(child.status, 0, 'isolated SDK probe must complete');
  const observed = JSON.parse(child.stdout.trim().split('\n').at(-1));
  const after = Object.fromEntries(await Promise.all(Object.keys(files).map(async file => [file, hash(await fs.readFile(path.join(scratch, file)))])));
  const tree = await fs.readdir(scratch, { recursive: true });
  const unexpectedInputEntries = tree.filter(file => file !== '.codegraph' && !file.startsWith('.codegraph' + path.sep) && file !== 'config' && !Object.hasOwn(files, file));
  assert.deepEqual(before, after);
  assert.deepEqual(unexpectedInputEntries, []);
  assert.deepEqual(Object.fromEntries(Object.entries(process.env)), beforeEnv);
  assert.equal(observed.outcome.indexed.success, true);
  assert.deepEqual(observed.outcome.calls.map(call => call.targetFile).sort(), ['chosen.ts', 'dep.ts']);
  const missing = observed.events.filter(event => event.file.endsWith('/missing-base.json'));
  assert(missing.some(event => !event.ok && event.error.code === 'ENOENT'));
  const inputWrites = observed.events.filter(event => event.scope === 'input' && event.kind === 'write');
  assert.equal(inputWrites.length, 0);
  const summary = {
    node: process.version, sdkVersion: observed.sdkVersion, fixtures: 1, exitCode: child.status,
    files, before, after, unexpectedInputEntries, inputWrites, parentEnvironmentUnchanged: true,
    inputApis: [...new Set(observed.events.filter(event => event.scope === 'input').map(event => event.api))].sort(),
    inputReadCount: observed.events.filter(event => event.scope === 'input').length,
    negativeCount: observed.events.filter(event => event.scope === 'input' && (!event.ok || event.result?.value === false)).length,
    caughtMissingExtendsEvents: missing, outsideInputEvents: observed.events.filter(event => event.scope === 'outside-input'),
    subprocesses: observed.subprocesses,
  };
  await fs.writeFile(path.join(ledger, 'result.json'), sanitize(JSON.stringify({ summary, observed }, null, 2)) + '\n');
  console.log(sanitize(JSON.stringify(summary, null, 2)));
  const payloadFile = path.join(control, 'captured.json');
  await fs.writeFile(payloadFile, JSON.stringify(observed));
  // Delete all real source/config files before either replay. Only the empty
  // project directory and each fresh private SDK database remain real.
  for (const file of Object.keys(files)) await fs.unlink(path.join(scratch, file));
  await fs.rmdir(path.join(scratch, 'config'));
  const replays = [];
  for (const omitNegative of ['no', 'yes']) {
    await fs.rm(path.join(scratch, '.codegraph'), { recursive: true, force: true });
    assert.deepEqual(await fs.readdir(scratch), []);
    const replay = spawnSync(process.execPath, ['--max-old-space-size=512', '--liftoff-only', path.join(ledger, 'replay.mjs'), scratch, sdkPackage, sdkPlatform, payloadFile, omitNegative, 'recorded-git'], { cwd: scratch, env, encoding: 'utf8', timeout: 30_000, maxBuffer: 10 * 1024 * 1024 });
    const label = omitNegative === 'no' ? 'offline' : 'missing-negative';
    await fs.writeFile(path.join(ledger, `${label}.stdout.log`), sanitize(replay.stdout ?? ''));
    await fs.writeFile(path.join(ledger, `${label}.stderr.log`), sanitize(replay.stderr ?? ''));
    assert.equal(replay.status, 0, `${label}: wrapper reports success or refusal structurally`);
    const value = JSON.parse(replay.stdout.trim().split('\n').at(-1));
    replays.push({ label, realInputsAbsentBeforeReplay: true, exitCode: replay.status, value });
  }
  await fs.writeFile(path.join(ledger, 'replay-result.json'), sanitize(JSON.stringify({ fixtures: 1, replays }, null, 2)) + '\n');
  const full = replays[0].value, partial = replays[1].value;
  assert.equal(full.completed, true, JSON.stringify(full.caught));
  assert.deepEqual(full.outcome.calls, observed.outcome.calls);
  assert.equal(full.gaps.length, 0);
  assert.equal(full.processUses.length, 1);
  assert.equal(partial.completed, false);
  assert.equal(partial.caught.code, 'READSET_INCOMPLETE');
  assert(partial.gaps.some(gap => gap.api === 'fs.statSync' && gap.file === path.join(scratch, 'missing-base.json')));
  assert.equal(partial.sdkProducedResult, true, 'the SDK caught the error; the external latch must still refuse');
  console.log(JSON.stringify({ fixtures: 1, offlineCompleted: full.completed, aliasEdgesIdentical: true, realInputsAbsent: true, gitReplayedWithoutSpawning: full.processUses.length, missingNegativeRefused: !partial.completed, sdkCaughtGap: partial.sdkProducedResult }));
} finally { await fs.rm(scratch, { recursive: true, force: true }); await fs.rm(control, { recursive: true, force: true }); }
await fs.writeFile(path.join(ledger, 'cleanup.json'), '{"scratchRemoved":true}\n');
