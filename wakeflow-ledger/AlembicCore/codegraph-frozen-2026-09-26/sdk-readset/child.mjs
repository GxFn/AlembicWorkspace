import assert from 'node:assert/strict';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const [snapshot, sdkPackage, sdkPlatform] = process.argv.slice(2);
const require = createRequire(path.join(sdkPackage, 'package.json'));
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const cp = require('node:child_process');
const events = [], excluded = {}, subprocesses = [], restore = [], descriptors = new Map();
let sequence = 0;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (file, root) => file === root || file.startsWith(root + path.sep);
function toPath(value) {
  if (typeof value === 'number') return descriptors.get(value) ?? `fd:${value}`;
  if (value instanceof URL) return fileURLToPath(value);
  if (Buffer.isBuffer(value)) return path.resolve(value.toString());
  return typeof value === 'string' ? path.resolve(value) : String(value);
}
function category(file) {
  if (inside(file, sdkPackage) || inside(file, sdkPlatform)) return 'runtime';
  if (inside(file, path.join(snapshot, '.codegraph'))) return 'private-index';
  if (inside(file, snapshot)) return 'input';
  return 'outside-input';
}
function view(value) {
  if (Buffer.isBuffer(value)) return { type: 'buffer', bytes: value.length, sha256: hash(value) };
  if (typeof value === 'string') return { type: 'string', utf16Length: value.length, utf8Sha256: hash(value), ...(value.length < 300 && path.isAbsolute(value) ? { pathValue: value } : {}) };
  if (value === undefined || value === null || typeof value === 'boolean' || typeof value === 'number') return { type: typeof value, value };
  if (typeof value?.isFile === 'function') return { type: 'stat', file: value.isFile(), directory: value.isDirectory(), symlink: value.isSymbolicLink(), size: value.size, mtimeMs: value.mtimeMs, ino: value.ino, dev: value.dev };
  if (Array.isArray(value)) return { type: 'directory', entries: value.map(entry => typeof entry === 'string' ? entry : { name: entry.name, file: entry.isFile(), directory: entry.isDirectory(), symlink: entry.isSymbolicLink() }) };
  return { type: value.constructor?.name ?? 'object' };
}
function capture(value) {
  if (Buffer.isBuffer(value)) return { type: 'buffer', base64: value.toString('base64') };
  if (typeof value?.isFile === 'function') return { type: 'stat', fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, item instanceof Date ? { date: item.toISOString() } : item])) };
  if (Array.isArray(value)) return { type: 'array', values: value.map(item => typeof item === 'string' ? { type: 'string', value: item } : { type: 'dirent', name: item.name, parentPath: item.parentPath, path: item.path,
    predicates: Object.fromEntries(['isFile','isDirectory','isSymbolicLink','isBlockDevice','isCharacterDevice','isFIFO','isSocket'].map(key => [key, item[key]()])) }) };
  return { type: typeof value, value };
}
function record(api, kind, args, result, error) {
  const file = toPath(args[0]);
  const scope = category(file);
  if (scope === 'runtime' || scope === 'private-index') {
    const key = `${scope}:${kind}:${api}`;
    excluded[key] = (excluded[key] ?? 0) + 1;
    return;
  }
  events.push({ sequence: ++sequence, api, kind, scope, file,
    options: typeof args[1] === 'string' ? args[1] : typeof args[1] === 'object' && args[1] !== null ? { encoding: args[1].encoding, withFileTypes: args[1].withFileTypes, recursive: args[1].recursive } : undefined,
    ok: !error, ...(error ? { error: { name: error.name, message: error.message, code: error.code, errno: error.errno, syscall: error.syscall, path: error.path } } : { result: view(result), captured: capture(result) }) });
}
function wrapSync(name, kind) {
  const original = fs[name];
  if (typeof original !== 'function') return;
  const wrapper = function(...args) {
    try {
      const result = Reflect.apply(original, this, args);
      if (name === 'openSync' && typeof result === 'number') descriptors.set(result, toPath(args[0]));
      record(`fs.${name}`, kind, args, result);
      if (name === 'closeSync') descriptors.delete(args[0]);
      return result;
    } catch (error) { record(`fs.${name}`, kind, args, undefined, error); throw error; }
  };
  // realpathSync.native remains the real implementation, observed separately.
  Object.assign(wrapper, original);
  if (typeof original.native === 'function') {
    const native = original.native;
    wrapper.native = function(...args) {
      try { const result = Reflect.apply(native, this, args); record(`fs.${name}.native`, kind, args, result); return result; }
      catch(error) { record(`fs.${name}.native`, kind, args, undefined, error); throw error; }
    };
  }
  fs[name] = wrapper; restore.push(() => { fs[name] = original; });
}
function wrapPromise(name, kind) {
  const original = fsp[name];
  if (typeof original !== 'function') return;
  fsp[name] = function(...args) {
    let result;
    try { result = Reflect.apply(original, this, args); }
    catch(error) { record(`fsp.${name}`, kind, args, undefined, error); throw error; }
    // Observe settlement but return the ORIGINAL promise. No fake value/error.
    result.then(value => record(`fsp.${name}`, kind, args, value), error => record(`fsp.${name}`, kind, args, undefined, error));
    return result;
  };
  restore.push(() => { fsp[name] = original; });
}
const syncReads = ['accessSync', 'existsSync', 'statSync', 'lstatSync', 'fstatSync', 'readFileSync', 'readdirSync', 'readlinkSync', 'realpathSync', 'openSync', 'readSync', 'closeSync'];
const syncWrites = ['writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'rmdirSync', 'unlinkSync', 'renameSync', 'copyFileSync', 'linkSync', 'symlinkSync', 'truncateSync', 'chmodSync', 'chownSync', 'utimesSync', 'writeSync', 'fsyncSync'];
const promiseReads = ['access', 'stat', 'lstat', 'readFile', 'readdir', 'readlink', 'realpath', 'open'];
const promiseWrites = ['writeFile', 'appendFile', 'mkdir', 'rm', 'rmdir', 'unlink', 'rename', 'copyFile', 'link', 'symlink', 'truncate', 'chmod', 'chown', 'utimes'];
for (const name of syncReads) wrapSync(name, 'read');
for (const name of syncWrites) wrapSync(name, 'write');
for (const name of promiseReads) wrapPromise(name, 'read');
for (const name of promiseWrites) wrapPromise(name, 'write');
for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
  const original = cp[name];
  cp[name] = function(...args) {
    const row = { api: `child_process.${name}`, command: args[0], args: Array.isArray(args[1]) ? args[1] : undefined, cwd: args.find(arg => arg && typeof arg === 'object' && !Array.isArray(arg) && 'cwd' in arg)?.cwd };
    try { const value = Reflect.apply(original, this, args); subprocesses.push({ ...row, threw: false, status: value?.status }); return value; }
    catch(error) { subprocesses.push({ ...row, threw: true, error: { name: error.name, message: error.message, code: error.code, status: error.status, signal: error.signal, stdout: Buffer.isBuffer(error.stdout) ? error.stdout.toString('base64') : error.stdout, stderr: Buffer.isBuffer(error.stderr) ? error.stderr.toString('base64') : error.stderr } }); throw error; }
  };
  restore.push(() => { cp[name] = original; });
}
syncBuiltinESMExports();
let outcome;
try {
  const sdk = require('@colbymchenry/codegraph');
  assert.equal(require('@colbymchenry/codegraph/package.json').version, '1.6.0');
  sdk.setLogger(sdk.silentLogger);
  await sdk.initGrammars();
  await sdk.loadGrammarsForLanguages(['typescript']);
  const graph = await sdk.CodeGraph.init(snapshot, { index: false });
  try {
    const indexed = await graph.indexFiles(['dep.ts', 'chosen.ts', 'use.ts']);
    graph.reinitializeResolver();
    const resolved = graph.resolveReferences();
    const nodes = graph.getFiles().flatMap(file => graph.getNodesInFile(file.path));
    const byId = new Map(nodes.map(node => [node.id, node]));
    const calls = nodes.flatMap(node => graph.getOutgoingEdges(node.id)).filter(edge => edge.kind === 'calls').map(edge => ({ ...edge, targetFile: byId.get(edge.target)?.filePath }));
    outcome = { indexed, resolved, calls };
  } finally { graph.close(); }
  await new Promise(resolve => setImmediate(resolve));
} finally {
  for (const undo of restore.reverse()) undo();
  syncBuiltinESMExports();
}
console.log(JSON.stringify({ sdkVersion: '1.6.0', node: process.version, wrapped: { syncReads, syncWrites, promiseReads, promiseWrites }, outcome, events, excluded, subprocesses }));
