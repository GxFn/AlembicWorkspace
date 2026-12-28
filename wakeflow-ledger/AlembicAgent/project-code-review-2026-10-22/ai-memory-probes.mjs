// Review-only probes. Run from any directory with the workspace dependency install available.
// This does not mutate product code, a real database, credentials, or Wakeflow state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../../../AlembicAgent');
const require = createRequire(join(repository, 'package.json'));
const ts = require('typescript');
const quiet = { info() {}, warn() {}, debug() {} };

function loadSource(relative) {
  const exports = {};
  const source = readFileSync(join(repository, relative), 'utf8');
  const built = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(built, {
    exports,
    require(id) {
      if (id === '#shared/observers.js') {
        return { observeSafely: (fn) => fn() };
      }
      if (id === './MemoryStore.js') {
        return { MEMORY_STORE_MAX_MEMORIES: 500, MemoryStore: {} };
      }
      if (id === '@alembic/core/logging') {
        return { default: { getInstance: () => quiet }, __esModule: true };
      }
      return require(id);
    },
    console, Map, Set, Date,
  });
  return exports;
}

const { MemoryConsolidator } = loadSource('src/agent/memory/MemoryConsolidator.ts');
const { EpisodicConsolidator } = loadSource('src/agent/memory/EpisodicConsolidator.ts');

function fixture() {
  let rows = [
    { content: 'previous bootstrap fact', source: 'bootstrap' },
    { content: 'user preference', source: 'user' },
  ];
  let deletes = 0;
  const store = {
    transaction(fn) {
      return (...args) => {
        const before = structuredClone(rows);
        try {
          return fn(...args);
        } catch (error) {
          rows = before;
          throw error;
        }
      };
    },
    clearBootstrapMemories() {
      deletes += 1;
      const before = rows.length;
      rows = rows.filter((entry) => entry.source !== 'bootstrap');
      return before - rows.length;
    },
    compact() {},
    enforceCapacity() {},
    findSimilar() { return []; },
    add(entry) { rows.push(entry); return { id: 'new' }; },
  };
  const consolidator = new MemoryConsolidator(store);
  return {
    consolidator,
    memory: { compact() {}, consolidate: (candidates, options) => consolidator.consolidate(candidates, options) },
    snapshot: () => ({ deletes, remaining: structuredClone(rows) }),
  };
}

const direct = [];
for (const candidates of [[], [{ content: '   ' }], [{ content: 'abcd' }]]) {
  const f = fixture();
  const stats = f.consolidator.consolidate(candidates, { clearPreviousBootstrap: true });
  direct.push({ candidates, stats, ...f.snapshot() });
}
assert.equal(direct[0].deletes, 0);
assert.equal(direct[0].remaining.length, 2);
assert.equal(direct[1].deletes, 1);
assert.equal(direct[1].remaining.length, 1);
assert.equal(direct[2].deletes, 1);
assert.equal(direct[2].remaining.length, 1);

const f = fixture();
const session = {
  getCompletedDimensions: () => ['architecture'],
  getDimensionReport: () => ({ findings: [{ finding: '          ', importance: 8 }], analysisText: '' }),
  getTierReflections: () => [],
  toJSON: () => ({}),
};
const stats = new EpisodicConsolidator(f.memory).consolidate(session, { clearPrevious: true });
assert.equal(stats.findings.extracted, 1);
assert.equal(stats.clearSkipped, false);
assert.equal(stats.total.skipped, 1);
assert.equal(f.snapshot().remaining.length, 1);
console.log(JSON.stringify({ finding: 'AM-01', mode: 'current-source-transpile-with-mock-store', direct, episodic: { stats, ...f.snapshot() }, reproduced: true }, null, 2));
