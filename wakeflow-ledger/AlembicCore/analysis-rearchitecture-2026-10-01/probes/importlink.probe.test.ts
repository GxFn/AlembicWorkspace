// Feasibility probe for an in-house import-binding linker (JS/TS):
// call site → lexical import binding → target file (incl. .js→.ts) → exported declaration (follows re-exports).
// Uses only facts the existing per-file AST extraction already produces.
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { moduleSourceCandidates } from '<WORKSPACE>/AlembicCore/src/service/code-analysis/moduleSourceCandidates.js';
import { readFileSyntaxEvidence } from '<WORKSPACE>/AlembicCore/src/service/project-context/analysis/FileSyntaxEvidence.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
const OUT = path.join(import.meta.dirname, 'out');
const EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts'];

async function walk(dir: string, root: string, acc: string[]): Promise<string[]> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, root, acc);
    else if (EXT.includes(path.extname(entry.name))) acc.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return acc;
}
const sameRange = (a: any, b: any) =>
  a && b && a.startLine === b.startLine && a.endLine === b.endLine && a.startColumn === b.startColumn && a.endColumn === b.endColumn;

it.runIf(process.env.PROBE_PART === 'importlink')('in-house import-binding linker feasibility', async () => {
  await loadPlugins();
  const report: Record<string, unknown> = {};
  for (const project of (process.env.PROBE_PROJECTS ?? 'core,dashboard').split(',')) {
    const root = path.join(SCRATCH, 'native', project);
    const files = (await walk(root, root, [])).sort();
    const known = new Set(files);
    const started = performance.now();
    const facts = new Map<string, ReturnType<typeof readFileSyntaxEvidence>>();
    for (const file of files) {
      const text = await fs.readFile(path.join(root, file), 'utf8');
      facts.set(file, readFileSyntaxEvidence({ text, filePath: file, lineCount: text.split('\n').length }, true));
    }
    const extractMs = performance.now() - started;

    const resolveSpecifier = (from: string, specifier: string): string | undefined => {
      if (!specifier.startsWith('.')) return undefined;
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
      return moduleSourceCandidates(base, EXT).find((candidate) => known.has(candidate));
    };
    type Target = { file: string; name: string; kind: string; line: number; via: string };
    const resolveExport = (file: string, name: string, depth: number, via: string): Target | undefined => {
      if (depth > 6) return undefined;
      const evidence = facts.get(file);
      if (!evidence) return undefined;
      const symbols = evidence.symbols.symbols;
      const exportsList = evidence.flow?.exports ?? [];
      if (name === 'default') {
        if (evidence.defaultExportNames.length === 1) {
          const declared = symbols.filter((s) => !s.container && s.name === evidence.defaultExportNames[0]);
          if (declared.length === 1) return { file, name: declared[0].name, kind: declared[0].kind, line: declared[0].range.startLine, via: `${via}>default` };
        }
        const forwarded = exportsList.find((e) => e.specifier && (e.exportedName ?? e.name) === 'default');
        if (forwarded) {
          const next = resolveSpecifier(file, forwarded.specifier!);
          return next ? resolveExport(next, forwarded.name, depth + 1, `${via}>reexport`) : undefined;
        }
        return undefined;
      }
      // re-export with rename or pass-through: export { a as b } from './x'
      const forwarded = exportsList.filter((e) => e.specifier && (e.exportedName ?? e.name) === name && e.name !== '*');
      if (forwarded.length === 1) {
        const next = resolveSpecifier(file, forwarded[0].specifier!);
        return next ? resolveExport(next, forwarded[0].name, depth + 1, `${via}>reexport`) : undefined;
      }
      // local export alias: export { a as b }
      const alias = exportsList.find((e) => !e.specifier && e.exportedName === name && e.name !== name);
      const localName = alias ? alias.name : name;
      const declared = symbols.filter((s) => !s.container && s.name === localName);
      if (declared.length === 1) return { file, name: declared[0].name, kind: declared[0].kind, line: declared[0].range.startLine, via };
      if (declared.length > 1) return undefined; // ambiguous declaration: do not guess
      // star re-exports: export * from './x'
      const stars = exportsList.filter((e) => e.specifier && (e.name === '*' || e.kind === 'namespace' || /export\s+\*\s+from/.test(e.statement)) && !e.exportedName);
      const hits: Target[] = [];
      for (const star of stars) {
        const next = resolveSpecifier(file, star.specifier!);
        const hit = next ? resolveExport(next, name, depth + 1, `${via}>star`) : undefined;
        if (hit) hits.push(hit);
      }
      const unique = new Map(hits.map((hit) => [`${hit.file}#${hit.name}:${hit.line}`, hit]));
      return unique.size === 1 ? [...unique.values()][0] : undefined;
    };

    const stats = {
      files: files.length, extractMs: Math.round(extractMs), linkMs: 0,
      callSites: 0, boundToImport: 0, nonRelativeSpecifier: 0, targetFileMissing: 0,
      resolved: 0, resolvedCrossFile: 0, viaReexport: 0, viaDefault: 0, viaNamespace: 0, viaMember: 0,
      exportNotFound: 0, flowUnavailable: 0,
    };
    const byKind: Record<string, number> = {};
    const samples: string[] = [];
    const misses: string[] = [];
    const linkStarted = performance.now();
    for (const file of files) {
      const flow = facts.get(file)!.flow;
      if (!flow || flow.unavailableReason) { stats.flowUnavailable += 1; continue; }
      const bindings = flow.imports.flatMap((record) => (record.bindings ?? []).map((binding) => ({ ...binding, specifier: record.specifier })));
      for (const site of flow.callSites) {
        stats.callSites += 1;
        if (!site.calleeBindingRange || !['call', 'new'].includes(site.syntaxKind ?? '')) continue;
        const binding = bindings.find((b) => !b.typeOnly && sameRange(b.range, site.calleeBindingRange) &&
          (site.receiver ? site.receiver === b.local : site.callee === b.local));
        if (!binding) continue;
        stats.boundToImport += 1;
        if (!binding.specifier.startsWith('.')) { stats.nonRelativeSpecifier += 1; continue; }
        const targetFile = resolveSpecifier(file, binding.specifier);
        if (!targetFile) { stats.targetFileMissing += 1; continue; }
        let target: Target | undefined;
        if (!site.receiver) {
          target = resolveExport(targetFile, binding.imported, 0, 'named');
        } else if (binding.imported === '*') {
          target = resolveExport(targetFile, site.callee, 0, 'namespace');
          if (target) stats.viaNamespace += 1;
        } else {
          // member call on an imported class/object: Imported.method()
          const owner = resolveExport(targetFile, binding.imported, 0, 'member');
          const members = owner
            ? facts.get(owner.file)!.symbols.symbols.filter((s) => s.container === owner.name && s.name === site.callee)
            : [];
          if (owner && members.length === 1) {
            target = { file: owner.file, name: `${owner.name}.${members[0].name}`, kind: members[0].kind, line: members[0].range.startLine, via: `${owner.via}>member` };
            stats.viaMember += 1;
          }
        }
        if (!target) {
          stats.exportNotFound += 1;
          if (misses.length < 25) misses.push(`${file}:${site.range.startLine} ${site.receiver ? `${site.receiver}.` : ''}${site.callee} <- ${binding.specifier}#${binding.imported}`);
          continue;
        }
        stats.resolved += 1;
        if (target.file !== file) stats.resolvedCrossFile += 1;
        if (target.via.includes('reexport') || target.via.includes('star')) stats.viaReexport += 1;
        if (target.via.includes('default')) stats.viaDefault += 1;
        byKind[target.kind] = (byKind[target.kind] ?? 0) + 1;
        if (stats.resolved % Math.max(1, Math.floor(1500 / 30)) === 0 && samples.length < 30) {
          samples.push(`${file}:${site.range.startLine} ${site.receiver ? `${site.receiver}.` : ''}${site.callee} -> ${target.file}:${target.line} ${target.name} [${target.kind}] via ${target.via}`);
        }
      }
    }
    stats.linkMs = Math.round(performance.now() - linkStarted);
    report[project] = { stats, byKind, samples, misses };
  }
  await fs.writeFile(path.join(OUT, 'G-importlink.json'), JSON.stringify(report, null, 1));
});
