// Join probe: how well do CodeGraph nodes / call refs line up with Alembic's own per-file AST facts?
// Decides whether a position-based join (own identity space + third-party edges) is viable per language.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { readFileSyntaxEvidence } from '<WORKSPACE>/AlembicCore/src/service/project-context/analysis/FileSyntaxEvidence.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
const OUT = path.join(import.meta.dirname, 'out');
const PROJECTS = (process.env.PROBE_PROJECTS ?? 'objc,bilidili,dashboard,core').split(',');
const DECL_KINDS = new Set([
  'class', 'struct', 'interface', 'trait', 'protocol', 'function', 'method', 'property', 'field',
  'variable', 'constant', 'enum', 'type_alias', 'component',
]);

it.runIf(process.env.PROBE_PART === 'join')('join codegraph facts with own AST facts', async () => {
  await loadPlugins();
  const report: Record<string, unknown> = {};
  for (const project of PROJECTS) {
    const root = path.join(SCRATCH, 'native', project);
    const db = new DatabaseSync(path.join(root, '.codegraph', 'codegraph.db'), { readOnly: true });
    const files = db.prepare('select path, language from files').all() as { path: string; language: string }[];
    const byLang: Record<string, any> = {};
    const missSamples: Record<string, string[]> = {};
    for (const file of files) {
      if (file.language === 'yaml') continue;
      const lang = file.language;
      const stats = (byLang[lang] ??= {
        files: 0, ownUnavailable: 0,
        cgNodes: 0, cgNodesJoinedExact: 0, cgNodesJoinedContained: 0, cgNodesUnjoined: 0,
        ownSymbols: 0, ownSymbolsJoined: 0,
        cgCallRefs: 0, cgCallRefsWithOwnSiteSameLine: 0, cgCallRefsWithOwnSiteSameLineAndName: 0,
        ownCallSites: 0, ownCallSitesSeenByCg: 0,
        cgResolvedEdges: 0, cgResolvedEdgesBothEndsJoined: 0,
      });
      stats.files += 1;
      const text = await fs.readFile(path.join(root, file.path), 'utf8');
      const evidence = readFileSyntaxEvidence(
        { text, filePath: file.path, language: undefined, lineCount: text.split('\n').length },
        true
      );
      if (evidence.symbols.unavailableReason) stats.ownUnavailable += 1;
      const ownSymbols = evidence.symbols.symbols;
      const ownCalls = evidence.flow?.callSiteEvidence ?? evidence.flow?.callSites ?? [];
      stats.ownSymbols += ownSymbols.length;
      stats.ownCallSites += ownCalls.length;

      const nodes = (db
        .prepare('select id, kind, name, qualified_name q, start_line sl, end_line el from nodes where file_path = ?')
        .all(file.path) as any[]).filter((n) => DECL_KINDS.has(n.kind));
      stats.cgNodes += nodes.length;
      const joinedOwn = new Set<number>();
      const joinNode = (n: any): boolean => {
        const tail = String(n.name).split(/[:.]/).filter(Boolean).pop() ?? n.name;
        const names = new Set([n.name, tail, String(n.name).replace(/:.*$/, '')]);
        let exact = -1;
        let contained = -1;
        ownSymbols.forEach((s, index) => {
          const sName = s.name;
          const sameName = names.has(sName) || names.has(String(sName).replace(/\(.*$/, '').replace(/:.*$/, ''));
          if (!sameName) return;
          const start = (s.matchingRange ?? s.range).startLine;
          const end = (s.matchingRange ?? s.range).endLine ?? start;
          if (start === n.sl) exact = index;
          else if (start <= n.sl && end >= n.sl && contained < 0) contained = index;
          else if (Math.abs(start - n.sl) <= 2 && contained < 0) contained = index; // attribute/doc-comment offset
        });
        if (exact >= 0) { stats.cgNodesJoinedExact += 1; joinedOwn.add(exact); return true; }
        if (contained >= 0) { stats.cgNodesJoinedContained += 1; joinedOwn.add(contained); return true; }
        stats.cgNodesUnjoined += 1;
        const bucket = (missSamples[`${project}/${lang}/node`] ??= []);
        if (bucket.length < 12) bucket.push(`${file.path}:${n.sl} ${n.kind} ${n.q}`);
        return false;
      };
      const joinedNodeIds = new Set<string>();
      for (const n of nodes) if (joinNode(n)) joinedNodeIds.add(n.id);
      stats.ownSymbolsJoined += joinedOwn.size;

      // call refs = resolved call edges + unresolved call refs originating in this file
      const resolved = db
        .prepare(`select e.line line, e.col col, json_extract(e.metadata,'$.refName') ref, e.source s, e.target t, t.file_path tf
                  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
                  where e.kind='calls' and s.file_path = ? and e.metadata is not null`)
        .all(file.path) as any[];
      const unresolved = db
        .prepare(`select line, col, reference_name ref from unresolved_refs where reference_kind='calls' and file_path = ?`)
        .all(file.path) as any[];
      const ownByLine = new Map<number, typeof ownCalls>();
      for (const call of ownCalls) {
        const line = (call.matchingRange ?? call.range).startLine;
        if (!ownByLine.has(line)) ownByLine.set(line, []);
        ownByLine.get(line)!.push(call);
      }
      const cgLines = new Map<number, string[]>();
      for (const ref of [...resolved, ...unresolved]) {
        stats.cgCallRefs += 1;
        const tail = String(ref.ref ?? '').split('.').pop()!.replace(/\(\)$/, '');
        if (!cgLines.has(ref.line)) cgLines.set(ref.line, []);
        cgLines.get(ref.line)!.push(tail);
        const own = ownByLine.get(ref.line);
        if (own?.length) {
          stats.cgCallRefsWithOwnSiteSameLine += 1;
          if (own.some((c) => c.callee === tail || c.callee.replace(/:.*$/, '') === tail.replace(/:.*$/, ''))) {
            stats.cgCallRefsWithOwnSiteSameLineAndName += 1;
          }
        } else {
          const bucket = (missSamples[`${project}/${lang}/cgCallNoOwnSite`] ??= []);
          if (bucket.length < 12) bucket.push(`${file.path}:${ref.line} ${ref.ref}`);
        }
      }
      for (const call of ownCalls) {
        const line = (call.matchingRange ?? call.range).startLine;
        if (cgLines.has(line)) stats.ownCallSitesSeenByCg += 1;
        else {
          const bucket = (missSamples[`${project}/${lang}/ownCallNoCgRef`] ??= []);
          if (bucket.length < 12) bucket.push(`${file.path}:${line} ${call.callee}`);
        }
      }
      for (const edge of resolved) {
        stats.cgResolvedEdges += 1;
        // target may live in another file: only source-side join is checked here, target-side below
        if (joinedNodeIds.has(edge.s) || true) {
          (stats as any).__pending ??= [];
          (stats as any).__pending.push(edge);
        }
      }
    }
    // second pass: resolved edges with both endpoints joined (needs all files' joins) – recompute node joins globally
    report[project] = { byLang, missSamples };
    for (const lang of Object.keys(byLang)) delete byLang[lang].__pending;
    db.close();
  }
  await fs.writeFile(path.join(OUT, 'F-join.json'), JSON.stringify(report, null, 1));
});
