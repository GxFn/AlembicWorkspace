import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(await fs.readFile(path.join(ledger, 'results.json'), 'utf8'));
const at = name => data.results.find(row => row.name === name);
const sdk = name => at(name).observation.results.sdk;
const targets = name => sdk(name).calls.map(call => call.targetFile);
const checks = [];
function check(name, predicate, evidence) {
  assert(predicate, name); checks.push({ name, passed: true, evidence });
}
check('all-final-children-completed', data.results.length === 17 && data.results.every(row => row.exitCode === 0), { children: data.results.length, node: data.node, sdkVersion: data.sdkVersion });
const primitive = at('primitive-no-audit');
check('fs-denials-can-be-caught-with-no-outer-event', Object.values(primitive.observation.results).every(result => result.ok === false && result.error.code === 'ERR_ACCESS_DENIED') && primitive.observation.events.length === 0 && primitive.nativeDeniedCount === 0, primitive.observation);
check('native-debug-records-caught-denials', at('primitive-native-audit').nativeHostDenials.length === 6, at('primitive-native-audit').nativeHostDenials);
check('native-debug-is-not-an-io-event-stream', at('permission-query-native-audit').observation.results.hasMarker === false && at('permission-query-native-audit').nativeHostDenials.length === 1, at('permission-query-native-audit').nativeHostDenials);
check('canonical-root-public-sdk-index-works', sdk('normal-restricted').indexed.success && targets('normal-restricted').join() === 'a.ts', sdk('normal-restricted').indexed);
check('runtime-root-grant-avoids-loader-probe-denials', sdk('runtime-root-grant').indexed.success && targets('runtime-root-grant').join() === 'a.ts' && at('runtime-root-grant').nativeDeniedCount === 0, at('runtime-root-grant').flags);
for (const kind of ['absolute-extends', 'relative-extends', 'relative-import']) {
  check(`${kind}-reaches-host-without-permission-and-is-denied-with-permission`, targets(`${kind}-control`).join() === 'b.ts' && targets(`${kind}-restricted`).length === 0 && at(`${kind}-restricted`).nativeHostDenials.length > 0 && sdk(`${kind}-restricted`).indexed.success,
    { control: targets(`${kind}-control`), restricted: targets(`${kind}-restricted`), denied: at(`${kind}-restricted`).nativeHostDenials, returnedStats: sdk(`${kind}-restricted`).resolved.stats });
}
check('caught-extends-does-not-surface-permission-error-in-sdk-result', !JSON.stringify(sdk('absolute-extends-restricted')).includes('ERR_ACCESS_DENIED') && !JSON.stringify(sdk('absolute-extends-restricted')).includes('Access to this API has been restricted') && sdk('absolute-extends-restricted').logs.some(row => row.args[0] === 'path-aliases: unresolved extends'), sdk('absolute-extends-restricted').logs.filter(row => row.args[0].startsWith('path-aliases')));
check('absolute-source-import-not-proven-blocked-by-permissions', targets('absolute-import-control').length === 0 && targets('absolute-import-restricted').length === 0 && at('absolute-import-restricted').nativeHostDenials.length === 0, { control: targets('absolute-import-control'), restricted: targets('absolute-import-restricted') });
const bypass = at('documented-bypass-boundaries').observation.results;
check('relative-and-absolute-symlinks-bypass-fs-allowlist', bypass.relativeSymlink.value === true && bypass.absoluteSymlink.value === true, { relative: bypass.relativeSymlink, absolute: bypass.absoluteSymlink });
check('sqlite-read-is-outside-fs-permission-coverage', bypass.sqliteReadOutsideAllowlist.ok && bypass.sqliteReadOutsideAllowlist.value === true, bypass.sqliteReadOutsideAllowlist);
check('worker-policy-can-be-dropped-when-worker-is-allowed', bypass.workerDefaultFlags.value.permissionEnabled === true && bypass.workerDefaultFlags.value.code === 'ERR_ACCESS_DENIED' && bypass.workerEmptyFlags.value.permissionEnabled === false && bypass.workerEmptyFlags.value.value === true, { inherited: bypass.workerDefaultFlags, overridden: bypass.workerEmptyFlags });
check('sdk-reads-host-config-through-in-root-symlink', targets('symlink-extends-control').join() === 'b.ts' && targets('symlink-extends-restricted').join() === 'b.ts', { restrictedCalls: sdk('symlink-extends-restricted').calls, independentDenials: at('symlink-extends-restricted').nativeHostDenials });
check('fake-host-writes-denied-and-global-env-unchanged', data.parentEnvironmentUnchanged && data.results.every(row => !row.markerWriteCreated), { parentEnvironmentUnchanged: data.parentEnvironmentUnchanged });
const cleanup = JSON.parse(await fs.readFile(path.join(ledger, 'cleanup.json'), 'utf8'));
check('scratch-removed', cleanup.scratchRemoved, cleanup);
await fs.writeFile(path.join(ledger, 'checks.json'), JSON.stringify({ node: data.node, sdkVersion: data.sdkVersion, fixtures: data.results.length, checks }, null, 2) + '\n');
console.log(JSON.stringify({ node: data.node, sdkVersion: data.sdkVersion, fixtures: data.results.length, checks: checks.length, allPassed: checks.every(check => check.passed) }));
