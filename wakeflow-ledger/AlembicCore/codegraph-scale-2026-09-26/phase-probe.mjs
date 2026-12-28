import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url)), core = path.resolve(ledger, '../../../AlembicCore');
const [scratch, inputFile, mode = 'baseline'] = process.argv.slice(2);
const inputs = JSON.parse(await fs.readFile(inputFile, 'utf8'));
const require = createRequire(path.join(core, 'package.json'));
const { installFrozenIO } = await import(pathToFileURL(path.join(core, 'resources/codegraph/frozen-io.mjs')));
const { analyzeFrozenProject } = await import(pathToFileURL(path.join(core, 'resources/codegraph/project-analysis.mjs')));
const installedIO = installFrozenIO([path.dirname(require.resolve('@colbymchenry/codegraph/package.json')), path.dirname(require.resolve(`@colbymchenry/codegraph-${process.platform}-${process.arch}/package.json`))]);
let activeInput, audits;
const mergeAudit = () => ({ requests: [...new Map(audits.flatMap(audit => audit.requests).map(request => [JSON.stringify(request), request])).values()], failure: audits.find(audit => audit.failure)?.failure, used: [...new Set(audits.flatMap(audit => audit.used))] });
const io = {
  begin(input) { activeInput = input; audits = []; installedIO.begin(input); },
  finish() { audits.push(installedIO.finish()); return mergeAudit(); },
  checkpoint() { audits.push(installedIO.finish()); installedIO.begin(activeInput); return mergeAudit(); },
  dispose() { installedIO.dispose(); },
};
const sdk = require('@colbymchenry/codegraph');
sdk.setLogger(sdk.silentLogger);
await sdk.initGrammars(); await sdk.loadGrammarsForLanguages(['typescript', 'tsx', 'javascript', 'jsx']);
const directory = path.join(scratch, `phase-runtime-${mode}`); await fs.mkdir(directory);
let row;
const record = (name, start, value, error) => {
  const phase = row.phases[name] ??= { calls: 0, ms: 0 }; phase.calls++; phase.ms += performance.now() - start;
  if (error) phase.errors = [...(phase.errors ?? []), { code: error.code, message: error.message }];
  if (name === 'indexFiles' && value) row.index = { success: value.success, filesIndexed: value.filesIndexed, nodesCreated: value.nodesCreated, edgesCreated: value.edgesCreated, filesErrored: value.filesErrored };
};
const observedSdk = { ...sdk, CodeGraph: { async init(...args) {
  const start = performance.now(); const graph = await sdk.CodeGraph.init(...args); record('init', start);
  return new Proxy(graph, { get(target, name) {
    const value = Reflect.get(target, name);
    if (typeof value !== 'function') return value;
    return (...args) => {
      if (name === 'indexFiles' && mode === 'preflight') {
        const start = performance.now();
        try { target.reinitializeResolver(); record('preflightResolver', start); }
        catch(error) { record('preflightResolver', start, undefined, error); throw error; }
        const audit = io.checkpoint();
        row.preflightRequests = audit.requests;
        if (audit.requests.length || audit.failure) { row.indexSkipped = true; throw new Error('Probe cutoff: preflight has uncaptured input'); }
      }
      const start = performance.now();
      try {
        const result = Reflect.apply(value, target, args);
        if (result && typeof result.then === 'function') return result.then(value => { record(String(name), start, value); return value; }, error => { record(String(name), start, undefined, error); throw error; });
        record(String(name), start, result); return result;
      } catch(error) { record(String(name), start, undefined, error); throw error; }
    };
  } });
} } };
const rounds = [];
try {
  for (const [index, item] of inputs.entries()) {
    row = { round: index, phases: {}, rssBefore: process.memoryUsage().rss };
    const start = performance.now();
    const result = await analyzeFrozenProject(observedSdk, io, directory, item.input);
    row.wallMs = performance.now() - start; row.status = result.status; row.rssAfter = process.memoryUsage().rss;
    assert.equal(result.status, item.expectedStatus);
    if (result.status === 'needs-input') row.requests = result.requests.length;
    rounds.push(row);
  }
} finally { io.dispose(); }
await fs.writeFile(path.join(ledger, mode === 'preflight' ? 'preflight-scale.json' : 'phase-scale.json'), JSON.stringify({ node: process.version, sdk: '1.6.0', sourceFiles: 100, sourceCommit: 'a83c269', mode, method: 'production project-analysis + frozen-io; public CodeGraph facade timing proxy; exact captured BASELINE round inputs replayed (not an adaptive preflight loop); preflight variant calls public reinitializeResolver and only cuts off on already-observed missing input; no state reuse across rounds', rounds }, null, 2).replaceAll(scratch, '$SCRATCH') + '\n');
console.log(JSON.stringify({ rounds: rounds.length, discarded: rounds.filter(round => round.status === 'needs-input').length,
  mode, filesIndexedInCompletedIndexCalls: rounds.reduce((sum, round) => sum + (round.index?.filesIndexed ?? 0), 0), abortedIndexCalls: rounds.filter(round => round.phases.indexFiles?.errors?.length).length, earlySkipped: rounds.filter(round => round.indexSkipped).length, wallMs: rounds.reduce((sum, round) => sum + round.wallMs, 0),
  phaseMs: Object.fromEntries(['init','indexFiles','getFiles','getNodesInFile','reinitializeResolver','resolveReferences','close'].map(name => [name, rounds.reduce((sum, round) => sum + (round.phases[name]?.ms ?? 0), 0)])) }));
