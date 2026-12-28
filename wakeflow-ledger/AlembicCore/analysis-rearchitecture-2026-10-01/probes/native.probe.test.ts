// P4b probe: run the native CodeGraph adapter on scratch repositories; check hashes and determinism.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { indexWithCodeGraphNative } from '<WORKSPACE>/AlembicCore/src/infrastructure/analysis/CodeGraphNativeIndex.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
const OUT = path.join(import.meta.dirname, 'out');
function walk(dir: string, root: string, acc: { relativePath: string; absolutePath: string }[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.codegraph', 'dist', 'Pods', 'build', 'DerivedData'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, acc);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|swift|m|mm|h|json)$/.test(entry.name)) acc.push({ relativePath: path.relative(root, full).split(path.sep).join('/'), absolutePath: full });
  }
  return acc;
}
it.runIf(process.env.PROBE_PART === 'native')('native adapter', async () => {
  const report: Record<string, unknown> = {};
  const dataRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-native-probe-')));
  for (const project of (process.env.PROBE_PROJECTS ?? 'objc,bilidili').split(',')) {
    const root = fs.realpathSync(path.join(SCRATCH, 'native', project));
    const files = walk(root, root);
    const runs = [];
    for (let run = 0; run < 2; run++) {
      const started = performance.now();
      const result = await indexWithCodeGraphNative({ dataRoot, files });
      runs.push({ result, ms: Math.round(performance.now() - started) });
    }
    const [first, second] = runs;
    const hashMismatch = first.result.files.filter((file) => {
      const absolute = path.join(root, file.path);
      return !fs.existsSync(absolute) || crypto.createHash('sha256').update(fs.readFileSync(absolute)).digest('hex') !== file.contentHash;
    });
    const count = (items: string[]) => items.reduce<Record<string, number>>((acc, key) => ((acc[key] = (acc[key] ?? 0) + 1), acc), {});
    report[project] = {
      mirrorFiles: files.length,
      ms: [first.ms, second.ms],
      engine: first.result.engine,
      stats: first.result.stats,
      indexedFiles: first.result.files.length,
      languages: count(first.result.files.map((file) => file.language)),
      hashMismatch: hashMismatch.length,
      edges: first.result.edges.length,
      edgeKinds: count(first.result.edges.map((edge) => edge.kind)),
      strategies: count(first.result.edges.map((edge) => `${edge.kind}:${edge.resolvedBy ?? 'none'}`)),
      deterministic: JSON.stringify(first.result.edges) === JSON.stringify(second.result.edges) && JSON.stringify(first.result.files.map((f) => [f.path, f.contentHash])) === JSON.stringify(second.result.files.map((f) => [f.path, f.contentHash])),
      samplePaths: first.result.files.slice(0, 3).map((file) => file.path),
      sampleEdge: first.result.edges.find((edge) => edge.kind === 'calls'),
      runtimeLeft: fs.readdirSync(path.join(dataRoot, '.asd/codegraph-sessions')),
    };
  }
  fs.rmSync(dataRoot, { recursive: true, force: true });
  fs.writeFileSync(path.join(OUT, 'M-native.json'), JSON.stringify(report, null, 1));
});
