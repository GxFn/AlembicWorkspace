import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const location = JSON.parse(await fs.readFile(path.join(ledger, 'sdk-location.json'), 'utf8'));
const require = createRequire(path.join(location.directory, 'package.json'));
const sdk = require('@colbymchenry/codegraph');
const version = require('@colbymchenry/codegraph/package.json').version;
const platformPackage = `@colbymchenry/codegraph-${process.platform}-${process.arch}`;
const platformRoot = path.dirname(require.resolve(`${platformPackage}/package.json`));

// Diagnostic instrumentation only: both extraction calls below still enter the public SDK.
// No installed file is edited and the wrapped functions forward their exact arguments/results.
const loader = require(path.join(platformRoot, 'lib/dist/extraction/kernel/loader.js'));
const extractorModule = require(path.join(platformRoot, 'lib/dist/extraction/tree-sitter.js'));
const kernel = loader.getKernel();
const originalGetKernel = loader.getKernel;
const originalWasmExtract = extractorModule.TreeSitterExtractor.prototype.extract;
let trace = [];
loader.getKernel = () => kernel && {
  ...kernel,
  extractFile(filePath, source, language) {
    const event = { route: 'native', filePath, language, outcome: 'pending' };
    trace.push(event);
    try {
      const result = kernel.extractFile(filePath, source, language);
      event.outcome = 'returned';
      return result;
    } catch (error) {
      event.outcome = 'threw';
      event.message = error instanceof Error ? error.message : String(error);
      throw error;
    }
  },
};
extractorModule.TreeSitterExtractor.prototype.extract = function (...args) {
  trace.push({ route: 'wasm' });
  return originalWasmExtract.apply(this, args);
};

const samples = [
  { name: 'same-line-members', filePath: 'src/collision.ts', text: 'class A { run() { alpha(); } } class B { run() { beta(); } }\n' },
  { name: 'same-line-accessors', filePath: 'src/accessors.ts', text: 'class C { get value() { return 1; } set value(v: number) { sink(v); } }\n' },
  { name: 'nested-collision', filePath: 'src/nested.ts', text: 'class A { run() { function inner() { alpha(); } } } class B { run() { function inner() { beta(); } } }\n' },
  { name: 'unicode-columns', filePath: 'src/unicode.ts', text: '/* 汉😀é */ export function marked() { sink("汉😀"); }\r\n' },
  { name: 'unicode-tsx', filePath: 'src/unicode.tsx', text: '/* 汉😀é */ export const View = () => <Widget title="汉😀" />;\r\n' },
  { name: 'overloads', filePath: 'src/overloads.ts', text: 'export function pick(value: string): string;\nexport function pick(value: number): number;\nexport function pick(value: string | number) { return value; }\nexport interface Handler { run(value: string): void; run(value: number): void; }\nexport declare class Ambient { run(value: string): void; }\n' },
  { name: 'modifiers', filePath: 'src/modifiers.ts', text: 'export abstract class Service {\n  private count = 1;\n  protected static helper(value: number): number { return value; }\n  constructor(public name: string) {}\n  abstract run(value: string): Promise<void>;\n  async execute() { await sink(this.count); }\n  field = () => sink(1);\n}\n' },
  { name: 'imports-exports', filePath: 'src/wiring.ts', text: 'import Default, { type T, foo as renamed } from "./dep";\nimport type { Only } from "./types";\nimport * as ns from "./namespace";\nimport "./side";\nconst dyn = import("./dynamic");\nconst Common = require("./common");\nexport { renamed as publicFoo };\nexport { x as y } from "./reexport";\nexport * from "./all";\nexport * as nsAgain from "./all2";\nexport default function () { return renamed(1); }\n' },
  { name: 'local-export-alias', filePath: 'src/export-alias.ts', text: 'function internal() {}\nclass Local {}\nexport { internal as published };\nexport default Local;\n' },
  { name: 'symbol-kinds', filePath: 'src/kinds.ts', text: 'export type Result = { ok: boolean };\nexport enum Status { Ready, Done }\nexport const value = 1;\nlet mutable = 2;\n' },
  { name: 'calls', filePath: 'src/calls.ts', text: 'import { external } from "./dep";\nfunction helper(x: number) { return x; }\nexport async function caller() {\n  helper(0);\n  await external(1, "x");\n  service.run();\n  const x = new Client();\n  x.send(2);\n  factory().send();\n  obj["send"]();\n  obj[key]();\n  service?.send?.(3);\n  return () => helper(4);\n}\n' },
  { name: 'javascript', filePath: 'src/plain.js', text: 'const local = function named(x) { return target(x); };\nexports.local = local;\nmodule.exports = { local };\nexport default class Box { run() { return local(1); } }\n' },
  { name: 'syntax-error', filePath: 'src/broken.ts', text: 'export function broken( {\nconst surviving = 1;\n' },
  { name: 'empty', filePath: 'src/empty.ts', text: '// intentionally empty\n' },
  { name: 'unsupported', filePath: 'src/unknown.zzz', text: 'function shouldNotPretendSupported() {}\n' },
];
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'codegraph-string-probe-'));
await fs.mkdir(path.join(scratch, 'src'));
const graph = await sdk.CodeGraph.init(scratch, { index: false });
const sourceClean = (result) => ({
  nodes: result.nodes.map(({ updatedAt, ...node }) => node),
  edges: result.edges,
  unresolvedReferences: result.unresolvedReferences,
  errors: result.errors,
});
const stable = (value) => JSON.stringify(value, function (_key, item) {
  return item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
    : item;
});
const records = [];
try {
  const coldText = 'export function cold() { return 1; }';
  trace = [];
  const cold = sourceClean(graph.extractFromSource('src/cold.ts', coldText));
  const coldRecord = { grammarLoaded: sdk.isGrammarLoaded('typescript'), trace, result: cold };
  await sdk.loadGrammarsForLanguages(['typescript', 'tsx', 'javascript', 'jsx']);
  const { lastUpdated: _beforeTime, ...beforeStats } = graph.getStats();
  for (const sample of samples) {
    const diskA = 'export class DiskOnly {}\n';
    await fs.writeFile(path.join(scratch, sample.filePath), diskA);
    const arms = {};
    for (const mode of ['default', 'forced-wasm']) {
      if (mode === 'forced-wasm') process.env.CODEGRAPH_KERNEL = '0';
      else delete process.env.CODEGRAPH_KERNEL;
      trace = [];
      const result = sourceClean(graph.extractFromSource(sample.filePath, sample.text));
      const duplicates = [...Map.groupBy(result.nodes, (node) => node.id)]
        .filter(([, nodes]) => nodes.length > 1)
        .map(([id, nodes]) => ({ id, nodes: nodes.map(({ name, kind, qualifiedName, startLine, startColumn, endLine, endColumn }) => ({ name, kind, qualifiedName, startLine, startColumn, endLine, endColumn })) }));
      arms[mode] = { trace, result, duplicates };
      assert(!result.nodes.some((node) => node.name === 'DiskOnly'));
      assert.equal(await fs.readFile(path.join(scratch, sample.filePath), 'utf8'), diskA);
    }
    const expectedColumns = sample.name === 'unicode-columns'
      ? Object.fromEntries(['function', 'sink'].map((token) => {
        const utf16 = sample.text.indexOf(token);
        return [token, { utf16, utf8: Buffer.byteLength(sample.text.slice(0, utf16)), codePoints: [...sample.text.slice(0, utf16)].length }];
      }))
      : undefined;
    records.push({ ...sample, inputSha256: createHash('sha256').update(sample.text).digest('hex'), expectedColumns, language: sdk.detectLanguage(sample.filePath, sample.text), parity: stable(arms.default.result) === stable(arms['forced-wasm'].result), arms });
  }
  const { lastUpdated: _afterTime, ...afterStats } = graph.getStats();
  assert.deepEqual(afterStats, beforeStats);
  const report = { package: '@colbymchenry/codegraph', version, node: process.version, platform: `${process.platform}-${process.arch}`, moduleSurface: { getParser: typeof sdk.getParser, TreeSitterExtractor: typeof sdk.TreeSitterExtractor, extractFromSource: typeof sdk.extractFromSource, extractionExports: Object.keys(sdk).filter((key) => /pars|gram|syntax|tree|extract/i.test(key)) }, kernel: kernel?.contractInfo(), coldRecord, statsUnchanged: true, beforeStats, afterStats, records, limits: ['finite source-text probes', 'no full indexing', 'no Alembic production changes', 'trace uses read-only in-memory wrappers around real SDK code'] };
  await fs.writeFile(path.join(ledger, 'extraction-probe-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ version, node: process.version, kernelLoaded: Boolean(kernel), cold: { grammarLoaded: coldRecord.grammarLoaded, trace: coldRecord.trace }, records: records.map(({ name, parity, arms }) => ({ name, parity, defaultTrace: arms.default.trace, duplicateIds: arms.default.duplicates.length, nodes: arms.default.result.nodes.length, refs: arms.default.result.unresolvedReferences.length, errors: arms.default.result.errors })), statsUnchanged: true }, null, 2));
} finally {
  delete process.env.CODEGRAPH_KERNEL;
  loader.getKernel = originalGetKernel;
  extractorModule.TreeSitterExtractor.prototype.extract = originalWasmExtract;
  graph.close();
  await fs.rm(scratch, { recursive: true, force: true });
}
