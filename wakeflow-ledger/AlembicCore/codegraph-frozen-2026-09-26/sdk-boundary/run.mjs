import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
const sdkPackage = path.join(core, 'node_modules/@colbymchenry/codegraph');
const sdkPlatform = path.join(core, `node_modules/@colbymchenry/codegraph-${process.platform}-${process.arch}`);
const scratch = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-sdk-permission-')));
const originalEnv = { ...process.env };
const results = [];
const fixtures = [
  { name: 'primitive-no-audit', mode: 'primitive', permission: true },
  { name: 'primitive-native-audit', mode: 'primitive', permission: true, debug: true },
  { name: 'permission-query-native-audit', mode: 'query-only', permission: true, debug: true },
  { name: 'documented-bypass-boundaries', mode: 'bypasses', permission: true, debug: true, allowWorker: true },
  { name: 'runtime-root-grant', mode: 'normal', permission: true, debug: true, commonRuntimeRoot: true },
  ...['normal', 'absolute-extends', 'relative-extends', 'relative-import', 'absolute-import', 'symlink-extends'].flatMap(mode => [false, true].map(permission => ({ name: `${mode}-${permission ? 'restricted' : 'control'}`, mode, permission, debug: permission }))),
];
const sanitize = text => text.replaceAll(scratch, '$SCRATCH').replaceAll(sdkPlatform, '$SDK_PLATFORM').replaceAll(sdkPackage, '$SDK_PACKAGE').replaceAll(core, '$CORE').replaceAll(os.homedir(), '~').replaceAll(os.homedir().slice(1), '$HOME');
try {
  for (const fixture of fixtures) {
    const base = path.join(scratch, fixture.name);
    const snapshot = path.join(base, 'snapshot');
    const host = path.join(base, 'host');
    const codegraph = path.join(snapshot, '.codegraph');
    await fs.mkdir(codegraph, { recursive: true });
    await fs.mkdir(host);
    await fs.writeFile(path.join(host, 'marker.txt'), 'FAKE_HOST_MARKER');
    const db = new DatabaseSync(path.join(host, 'marker.db'));
    db.exec("CREATE TABLE marker(value TEXT); INSERT INTO marker VALUES ('FAKE_DB_MARKER');");
    db.close();
    await fs.writeFile(path.join(snapshot, 'a.ts'), 'export function target(){ return "A"; }\n');
    await fs.writeFile(path.join(snapshot, 'b.ts'), 'export function target(){ return "B"; }\n');
    await fs.writeFile(path.join(host, 'base.json'), JSON.stringify({ compilerOptions: { baseUrl: '../snapshot', paths: { '@chosen': ['b.ts'] } } }));
    await fs.writeFile(path.join(host, 'bridge.ts'), 'export {target} from "../snapshot/b";\n');
    if (fixture.mode === 'bypasses') {
      await fs.symlink('../host/marker.txt', path.join(snapshot, 'relative-marker-link'));
      await fs.symlink(path.join(host, 'marker.txt'), path.join(snapshot, 'absolute-marker-link'));
    }
    if (fixture.mode === 'symlink-extends') await fs.symlink('../host/base.json', path.join(snapshot, 'linked-base.json'));
    let imported = './a';
    if (fixture.mode.endsWith('extends')) {
      imported = '@chosen';
      const extended = fixture.mode === 'absolute-extends' ? path.join(host, 'base.json') : fixture.mode === 'relative-extends' ? '../host/base.json' : './linked-base.json';
      await fs.writeFile(path.join(snapshot, 'tsconfig.json'), JSON.stringify({ extends: extended }));
    }
    if (fixture.mode === 'relative-import') imported = '../host/bridge';
    if (fixture.mode === 'absolute-import') imported = path.join(host, 'bridge');
    await fs.writeFile(path.join(snapshot, 'use.ts'), `import {target as alias} from ${JSON.stringify(imported)};\nexport function caller(){ alias(); }\n`);
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('CODEGRAPH_') && !['NODE_OPTIONS', 'NODE_PATH', 'NODE_DEBUG', 'NODE_DEBUG_NATIVE', 'NODE_V8_COVERAGE', 'NODE_COMPILE_CACHE'].includes(key)));
    Object.assign(env, { CODEGRAPH_KERNEL: '0', CODEGRAPH_PARSE_WORKERS: '1', DO_NOT_TRACK: '1' });
    if (fixture.debug) env.NODE_DEBUG_NATIVE = 'permission_model';
    const flags = ['--max-old-space-size=512', '--liftoff-only'];
    if (fixture.permission) flags.push('--experimental-permission', `--allow-fs-read=${snapshot}`,
      ...(fixture.commonRuntimeRoot ? [`--allow-fs-read=${path.dirname(sdkPackage)}`] : [`--allow-fs-read=${sdkPackage}`, `--allow-fs-read=${sdkPlatform}`]),
      `--allow-fs-write=${codegraph}`);
    if (fixture.allowWorker) flags.push('--allow-worker');
    const child = spawnSync(process.execPath, [...flags, path.join(ledger, 'child.mjs'), fixture.mode, snapshot, host, sdkPackage, fixture.seed ?? 'indexFiles'], {
      cwd: snapshot, env, encoding: 'utf8', timeout: 20_000, maxBuffer: 20 * 1024 * 1024,
    });
    const stdout = sanitize(child.stdout ?? '');
    const stderr = sanitize(child.stderr ?? '');
    await fs.writeFile(path.join(ledger, `${fixture.name}.stdout.log`), stdout);
    await fs.writeFile(path.join(ledger, `${fixture.name}.stderr.log`), stderr);
    const output = stdout.trim().split('\n').filter(Boolean).at(-1);
    let observation;
    try { observation = JSON.parse(output); } catch { observation = null; }
    const deniedLines = stderr.split('\n').filter(line => /Access (false|0) to /.test(line));
    const summary = { ...fixture, flags: flags.map(sanitize), exitCode: child.status, signal: child.signal, error: child.error?.message, observation,
      nativeDeniedCount: deniedLines.length, nativeHostDenials: deniedLines.filter(line => line.includes('/host/')), allNativeDenials: deniedLines,
      markerWriteCreated: await fs.stat(path.join(host, 'should-not-exist.txt')).then(() => true, () => false) };
    results.push(summary);
    console.log(JSON.stringify({ fixture: fixture.name, exitCode: child.status, results: observation?.results, nativeDeniedCount: summary.nativeDeniedCount, hostDeniedCount: summary.nativeHostDenials.length }));
  }
  assert.deepEqual(Object.fromEntries(Object.entries(process.env)), originalEnv);
  await fs.writeFile(path.join(ledger, 'results.json'), JSON.stringify({ node: process.version, sdkVersion: '1.6.0', runtime: `${process.platform}-${process.arch}`, parentEnvironmentUnchanged: true, results }, null, 2) + '\n');
} finally { await fs.rm(scratch, { recursive: true, force: true }); }
await fs.writeFile(path.join(ledger, 'cleanup.json'), JSON.stringify({ scratchRemoved: true }) + '\n');
