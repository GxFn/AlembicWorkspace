import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const sdk = require('@colbymchenry/codegraph');
const esm = await import('@colbymchenry/codegraph');
const version = require('@colbymchenry/codegraph/package.json').version;
const root = await fs.mkdtemp(path.resolve('scratch-engine-'));
await fs.mkdir(path.join(root, 'src'), { recursive: true });
const samples = [
  { path: 'src/model.ts', name: 'FrozenModel', text: '// 汉字 🧪\r\nexport class FrozenModel { run(value: string): string { return value; } }\r\n' },
  { path: 'src/view.tsx', name: 'FrozenView', text: 'export function FrozenView() { return <div>冻结</div>; }\n' },
  { path: 'src/main.js', name: 'frozenMain', text: 'export function frozenMain(value) { return value + 1; }\n' },
  { path: 'src/model.swift', name: 'FrozenSwift', text: 'class FrozenSwift { func run() -> String { return "ok" } }\n' },
  { path: 'src/model.m', name: 'FrozenObjc', text: '@interface FrozenObjc : NSObject\n- (void)run;\n@end\n' },
  { path: 'src/model.mm', name: 'FrozenObjcpp', text: '@interface FrozenObjcpp : NSObject\n- (void)run;\n@end\n' },
];
await sdk.initGrammars();
const languages = [...new Set(samples.map((sample) => sdk.detectLanguage(sample.path)))];
await sdk.loadGrammarsForLanguages(languages);
const cg = await sdk.CodeGraph.init(root, { index: false });
const records = [];
const failures = [];
try {
  const before = cg.getStats();
  for (const sample of samples) {
    const disk = 'export class DiskOnly {}\n';
    await fs.writeFile(path.join(root, sample.path), disk);
    const extraction = cg.extractFromSource(sample.path, sample.text);
    const names = extraction.nodes.map((node) => node.name);
    const matched = names.includes(sample.name) && !names.includes('DiskOnly');
    if (!matched || extraction.errors.length) failures.push(sample.path);
    assert.equal(await fs.readFile(path.join(root, sample.path), 'utf8'), disk);
    records.push({
      path: sample.path,
      language: sdk.detectLanguage(sample.path),
      grammarLoaded: sdk.isGrammarLoaded(sdk.detectLanguage(sample.path)),
      inputSha256: createHash('sha256').update(sample.text).digest('hex'),
      expectedSymbol: sample.name,
      inputTextUsed: matched,
      nodes: extraction.nodes.map(({ updatedAt, ...node }) => node),
      edges: extraction.edges,
      unresolvedReferences: extraction.unresolvedReferences,
      errors: extraction.errors,
    });
  }
  const after = cg.getStats();
  // 空图 getStats.lastUpdated 使用当前时间；它不是一次 graph write 的证据。
  const { lastUpdated: beforeTime, ...beforeGraph } = before;
  const { lastUpdated: afterTime, ...afterGraph } = after;
  assert.deepEqual(afterGraph, beforeGraph, 'extractFromSource must not persist graph facts');
  const repeat = cg.extractFromSource('src/model.ts', 'export class SecondVersion {}\n');
  assert(repeat.nodes.some((node) => node.name === 'SecondVersion'));
  assert(!repeat.nodes.some((node) => node.name === 'FrozenModel'));
  const result = {
    package: '@colbymchenry/codegraph', version, node: process.version,
    platform: `${process.platform}-${process.arch}`,
    moduleSurface: { esmNamedCodeGraph: typeof esm.CodeGraph, esmDefaultCodeGraph: typeof esm.default?.CodeGraph, requireCodeGraph: typeof sdk.CodeGraph },
    root, languages, records, failures, graphStatsUnchanged: true, observedStats: { before, after },
    repeatedPathUsesNewInput: true,
    rssBytes: process.memoryUsage().rss,
    limits: ['small extraction samples only', 'no end-to-end Alembic adapter', 'no full index or sync', 'no resource stress or cancellation validation'],
  };
  await fs.writeFile('probe-result.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ version, node: process.version, records: records.map(({ path, language, inputTextUsed, nodes, errors }) => ({ path, language, inputTextUsed, nodeCount: nodes.length, errors })), failures, graphStatsUnchanged: true, moduleSurface: result.moduleSurface }));
  process.exitCode = failures.length ? 1 : 0;
} finally {
  cg.close();
}
