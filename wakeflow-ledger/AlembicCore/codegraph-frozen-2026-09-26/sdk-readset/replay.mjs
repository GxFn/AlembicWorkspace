import path from 'node:path';
import fs from 'node:fs';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const [snapshot, sdkPackage, sdkPlatform, payloadFile, omitNegative = 'no', processPolicy = 'reject'] = process.argv.slice(2);
// The parent supplies the captured transcript before the project view is installed.
const payload = JSON.parse(fs.readFileSync(payloadFile, 'utf8'));
const require = createRequire(path.join(sdkPackage, 'package.json'));
const fsp = require('node:fs/promises');
const cp = require('node:child_process');
const original = new Map();
const descriptors = new Map();
const gaps = [], used = [], processUses = [];
const inside = (file, root) => file === root || file.startsWith(root + path.sep);
const toPath = value => value instanceof URL ? fileURLToPath(value) : Buffer.isBuffer(value) ? path.resolve(value.toString()) : typeof value === 'string' ? path.resolve(value) : descriptors.get(value) ?? `fd:${value}`;
const options = args => typeof args[1] === 'string' ? args[1] : typeof args[1] === 'object' && args[1] !== null ? { encoding: args[1].encoding, withFileTypes: args[1].withFileTypes, recursive: args[1].recursive } : undefined;
const key = (api, file, option) => JSON.stringify([api, file, option ?? null]);
function freeze(value) {
  if (value && typeof value === 'object') { for (const child of Object.values(value)) freeze(child); Object.freeze(value); }
  return value;
}
freeze(payload);
const reads = new Map();
const inconsistent = [];
for (const event of payload.events) {
  if (event.scope !== 'input' || event.kind !== 'read') continue;
  if (omitNegative === 'yes' && event.api === 'fs.statSync' && event.file === path.join(snapshot, 'missing-base.json')) continue;
  const k = key(event.api, event.file, event.options);
  const previous = reads.get(k);
  // The fixture is unchanged throughout capture. Conflicting results are not
  // normalized into a guessed snapshot; the replay must refuse such input.
  if (previous && JSON.stringify(previous.captured ?? previous.error) !== JSON.stringify(event.captured ?? event.error)) inconsistent.push(k);
  if (!previous) reads.set(k, event);
}
function gap(api, file) {
  const error = new Error(`Unrecorded project input: ${api} ${file}`);
  error.code = 'READSET_UNKNOWN_INPUT';
  gaps.push({ api, file, code: error.code });
  return error;
}
function decode(encoded) {
  if (encoded.type === 'buffer') return Buffer.from(encoded.base64, 'base64');
  if (encoded.type === 'stat') return Object.assign(Object.create(fs.Stats.prototype), Object.fromEntries(Object.entries(encoded.fields).map(([name, value]) => [name, value && typeof value === 'object' && 'date' in value ? new Date(value.date) : value])));
  if (encoded.type === 'array') return encoded.values.map(entry => {
    if (entry.type === 'string') return entry.value;
    const result = Object.assign(Object.create(fs.Dirent.prototype), { name: entry.name, path: entry.path, parentPath: entry.parentPath });
    for (const [name, value] of Object.entries(entry.predicates)) Object.defineProperty(result, name, { value: () => value });
    return result;
  });
  return encoded.value;
}
function read(api, args) {
  const file = toPath(args[0]);
  const event = reads.get(key(api, file, options(args)));
  if (!event) throw gap(api, file);
  used.push({ api, file, ok: event.ok });
  if (!event.ok) {
    const error = new Error(event.error.message);
    Object.assign(error, event.error);
    throw error;
  }
  return decode(event.captured);
}
function realAllowed(file) { return inside(file, sdkPackage) || inside(file, sdkPlatform) || inside(file, path.join(snapshot, '.codegraph')); }
function wrap(target, apiPrefix, name, kind, async) {
  const actual = target[name];
  if (typeof actual !== 'function') return;
  original.set(`${apiPrefix}.${name}`, () => { target[name] = actual; });
  const wrapped = function(...args) {
    const file = toPath(args[0]);
    if (realAllowed(file)) {
      const value = Reflect.apply(actual, this, args);
      if (apiPrefix === 'fs' && name === 'openSync') descriptors.set(value, file);
      if (apiPrefix === 'fs' && name === 'closeSync') descriptors.delete(args[0]);
      return value;
    }
    try {
      if (!inside(file, snapshot) || kind === 'write') throw gap(`${apiPrefix}.${name}`, file);
      const value = read(`${apiPrefix}.${name}`, args);
      return async ? Promise.resolve(value) : value;
    } catch(error) { if (async) return Promise.reject(error); throw error; }
  };
  Object.assign(wrapped, actual);
  if (typeof actual.native === 'function') wrapped.native = function(...args) {
    if (realAllowed(toPath(args[0]))) return Reflect.apply(actual.native, this, args);
    return read(`${apiPrefix}.${name}.native`, args);
  };
  target[name] = wrapped;
}
for (const name of payload.wrapped.syncReads) wrap(fs, 'fs', name, 'read', false);
for (const name of payload.wrapped.syncWrites) wrap(fs, 'fs', name, 'write', false);
for (const name of payload.wrapped.promiseReads) wrap(fsp, 'fsp', name, 'read', true);
for (const name of payload.wrapped.promiseWrites) wrap(fsp, 'fsp', name, 'write', true);
for (const name of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']) {
  const actual = cp[name]; original.set(`cp.${name}`, () => { cp[name] = actual; });
  cp[name] = function(...args) {
    const cwd = args.find(arg => arg && typeof arg === 'object' && !Array.isArray(arg) && 'cwd' in arg)?.cwd;
    const found = payload.subprocesses.find(row => row.api === `child_process.${name}` && row.command === args[0] && JSON.stringify(row.args) === JSON.stringify(args[1]) && row.cwd === cwd);
    if (processPolicy !== 'recorded-git' || name !== 'execFileSync' || !found || !found.threw || found.command !== 'git') throw gap(`child_process.${name}`, `${args[0]} ${cwd ?? ''}`);
    // Only the exact captured metadata failure is replayable. No command runs.
    processUses.push({ api: found.api, command: found.command, args: found.args, cwd });
    const error = new Error(found.error.message); Object.assign(error, found.error); throw error;
  };
}
syncBuiltinESMExports();
let outcome, caught;
try {
  if (inconsistent.length) throw gap('capture-conflict', inconsistent.join(','));
  const sdk = require('@colbymchenry/codegraph');
  sdk.setLogger(sdk.silentLogger);
  await sdk.initGrammars(); await sdk.loadGrammarsForLanguages(['typescript']);
  const graph = await sdk.CodeGraph.init(snapshot, { index: false });
  try {
    const indexed = await graph.indexFiles(['dep.ts', 'chosen.ts', 'use.ts']);
    graph.reinitializeResolver(); const resolved = graph.resolveReferences();
    const nodes = graph.getFiles().flatMap(file => graph.getNodesInFile(file.path)); const byId = new Map(nodes.map(node => [node.id, node]));
    const calls = nodes.flatMap(node => graph.getOutgoingEdges(node.id)).filter(edge => edge.kind === 'calls').map(edge => ({ ...edge, targetFile: byId.get(edge.target)?.filePath }));
    outcome = { indexed, resolved, calls };
  } finally { graph.close(); }
  // SDK may have swallowed the unknown-input error. The outer boundary may not.
  if (gaps.length) throw Object.assign(new Error('Captured input set is incomplete'), { code: 'READSET_INCOMPLETE' });
} catch(error) { caught = { code: error.code, message: error.message }; }
finally { for (const undo of [...original.values()].reverse()) undo(); syncBuiltinESMExports(); }
console.log(JSON.stringify({ completed: !caught, caught, gaps, inconsistent, used, processUses, processPolicy, sdkProducedResult: Boolean(outcome), outcome }));
