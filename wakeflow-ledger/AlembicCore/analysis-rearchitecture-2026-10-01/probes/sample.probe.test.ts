import fs from 'node:fs/promises';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { withCodeGraphAnalysis } from '<WORKSPACE>/AlembicCore/src/service/code-analysis/withCodeGraphAnalysis.js';
import { readFileSyntaxEvidence } from '<WORKSPACE>/AlembicCore/src/service/project-context/analysis/FileSyntaxEvidence.js';

const CORE = '<WORKSPACE>/AlembicCore';
const OUT = path.join(import.meta.dirname, 'out');
it.runIf(process.env.PROBE_PART === 'sample')('sample symbol diff', async () => {
  await loadPlugins();
  const report: Record<string, unknown> = {};
  const totals = { legacy: 0, final: 0, sameNameLine: 0, kindChanged: 0, newByNameLine: 0, newKinds: {} as Record<string, number>, kindChanges: {} as Record<string, number> };
  const files: string[] = [];
  async function walk(dir: string) {
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) await walk(abs);
      else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) files.push(path.relative(CORE, abs));
    }
  }
  await walk(path.join(CORE, 'src/service'));
  await withCodeGraphAnalysis({ dataRoot: path.join(import.meta.dirname, 'data') }, async (extractor) => {
    for (const rel of files.sort()) {
      const text = await fs.readFile(path.join(CORE, rel), 'utf8');
      const input = { text, filePath: rel, language: undefined, lineCount: Math.max(1, text.split(/\r\n|\n|\r/).length) };
      const ev = readFileSyntaxEvidence(input, true);
      const legacy = structuredClone({ symbols: ev.symbols, flow: ev.flow });
      const out = await extractor.analyzeFile!(input, structuredClone(legacy), undefined);
      if (out.symbols.unavailableReason) continue;
      const byNameLine = new Map<string, string>();
      for (const s of legacy.symbols.symbols) byNameLine.set(`${s.name}\0${s.range.startLine}`, s.kind);
      totals.legacy += legacy.symbols.symbols.length;
      totals.final += out.symbols.symbols.length;
      const added: string[] = [];
      for (const s of out.symbols.symbols) {
        const prior = byNameLine.get(`${s.name}\0${s.range.startLine}`);
        if (prior === undefined) {
          totals.newByNameLine += 1;
          const k = `${s.kind}/${s.declarationKind ?? '-'}${s.container ? '(member)' : '(top)'}`;
          totals.newKinds[k] = (totals.newKinds[k] ?? 0) + 1;
          added.push(`${s.kind}:${s.qualifiedName ?? s.name}@${s.range.startLine}`);
        } else {
          totals.sameNameLine += 1;
          if (prior !== s.kind) {
            totals.kindChanged += 1;
            const k = `${prior}->${s.kind}`;
            totals.kindChanges[k] = (totals.kindChanges[k] ?? 0) + 1;
          }
        }
      }
      if (rel.endsWith('code-analysis/CodeGraphFlow.ts') || rel.endsWith('code-analysis/CapturedCodeGraphIndex.ts')) {
        report[rel] = { legacy: legacy.symbols.symbols.map((s) => `${s.kind}:${s.qualifiedName ?? s.name}@${s.range.startLine}`), added };
      }
    }
  });
  await fs.writeFile(path.join(OUT, 'sample.json'), JSON.stringify({ files: files.length, totals, report }, null, 1));
});
