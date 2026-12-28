// Dump edges / unresolved refs / nodes of a native CodeGraph index for manual review.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

const [, , projectDir, mode = 'all', filter = ''] = process.argv;
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });

if (mode === 'all' || mode === 'edges') {
  const rows = db
    .prepare(
      `select e.kind, s.file_path sf, s.qualified_name sn, t.file_path tf, t.qualified_name tn,
              t.kind tk, e.line, e.metadata
       from edges e join nodes s on s.id = e.source join nodes t on t.id = e.target
       where e.kind <> 'contains' and (s.file_path like ? or t.file_path like ?)
       order by e.kind, s.file_path, e.line`
    )
    .all(`%${filter}%`, `%${filter}%`);
  for (const r of rows) {
    const m = r.metadata ? JSON.parse(r.metadata) : {};
    console.log(
      `${r.kind.padEnd(12)} ${r.sf}:${r.line} ${r.sn}  ->  ${r.tf} ${r.tn} [${r.tk}] ${m.resolvedBy ?? ''} ${m.confidence ?? ''}`
    );
  }
}
if (mode === 'all' || mode === 'unresolved') {
  console.log('\n--- unresolved ---');
  const rows = db
    .prepare(
      `select reference_kind k, reference_name n, file_path f, line, status, candidates
       from unresolved_refs where file_path like ? order by file_path, line`
    )
    .all(`%${filter}%`);
  for (const r of rows) {
    console.log(`${r.k.padEnd(10)} ${r.f}:${r.line} ${r.n} status=${r.status} cand=${r.candidates ?? ''}`);
  }
}
if (mode === 'all' || mode === 'nodes') {
  console.log('\n--- nodes ---');
  const rows = db
    .prepare(
      `select kind, qualified_name q, file_path f, start_line l, end_line el, signature s
       from nodes where kind not in ('file','import') and file_path like ?
       order by file_path, start_line`
    )
    .all(`%${filter}%`);
  for (const r of rows) {
    console.log(`${r.kind.padEnd(10)} ${r.f}:${r.l}-${r.el} ${r.q}  ${r.s ?? ''}`);
  }
}
db.close();
