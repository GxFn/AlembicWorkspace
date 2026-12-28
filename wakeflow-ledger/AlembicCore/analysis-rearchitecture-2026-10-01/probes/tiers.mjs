// Tiered view of a native CodeGraph index: how many call refs fall in trusted / heuristic / unresolved tiers.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const [, , projectDir, excludeRe = ''] = process.argv;
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });
const exclude = excludeRe ? new RegExp(excludeRe) : null;
const edges = db.prepare(`
  select json_extract(e.metadata,'$.resolvedBy') rb, json_extract(e.metadata,'$.confidence') conf,
         s.file_path sf, t.file_path tf, t.kind tk, s.language lang
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target where e.kind='calls'`).all();
const unresolved = db.prepare(`select file_path f from unresolved_refs where reference_kind='calls'`).all();
const files = db.prepare('select path, language from files').all();
const keep = (f) => !exclude || !exclude.test(f);
const tier = (e) => {
  if (!e.rb) return 'synthesized-dispatch';
  const same = e.sf === e.tf;
  if (e.rb === 'import' || e.rb === 'qualified-name' || e.rb === 'file-path') return 'trusted';
  if (e.rb === 'instance-method' && e.conf >= 0.8) return 'trusted';
  if (e.rb === 'exact-match' && same) return 'trusted';
  if (e.rb === 'exact-match' && !same && e.conf >= 0.9 && e.tk === 'function') return 'trusted';
  return 'heuristic';
};
const counts = { trusted: 0, 'trusted-cross': 0, heuristic: 0, 'synthesized-dispatch': 0 };
for (const e of edges) {
  if (!keep(e.sf)) continue;
  const t = tier(e);
  counts[t] += 1;
  if (t === 'trusted' && e.sf !== e.tf) counts['trusted-cross'] += 1;
}
const un = unresolved.filter((r) => keep(r.f)).length;
const total = counts.trusted + counts.heuristic + un;
const srcFiles = files.filter((f) => keep(f.path)).length;
console.log(JSON.stringify({ project: path.basename(projectDir), exclude: excludeRe || null, files: srcFiles, callRefs: total,
  trusted: counts.trusted, trustedCrossFile: counts['trusted-cross'], heuristic: counts.heuristic, unresolved: un,
  synthesizedDispatch: counts['synthesized-dispatch'],
  trustedPct: +(counts.trusted / total * 100).toFixed(1), heuristicPct: +(counts.heuristic / total * 100).toFixed(1) }));
db.close();
