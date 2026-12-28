// Turn a manually reviewed native index into a golden expectation file:
// every call/instantiates/extends/implements edge is listed; reviewed-wrong edges go to mustNot.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const [, , projectDir, outFile, wrongJson = '[]', note = ''] = process.argv;
const wrong = new Set(JSON.parse(wrongJson));
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });
const rows = db.prepare(`
  select e.kind kind, s.file_path fromFile, s.qualified_name fromSymbol, e.line line,
         t.file_path toFile, t.qualified_name toSymbol, t.kind toKind,
         json_extract(e.metadata,'$.resolvedBy') resolvedBy, json_extract(e.metadata,'$.confidence') confidence
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
  where e.kind in ('calls','instantiates','extends','implements')
  order by e.kind, s.file_path, e.line, t.qualified_name`).all();
const key = (r) => `${r.fromFile}:${r.line} ${r.fromSymbol} -> ${r.toSymbol}`;
const expected = [];
const mustNot = [];
for (const r of rows) (wrong.has(key(r)) ? mustNot : expected).push({ ...r });
fs.writeFileSync(outFile, JSON.stringify({
  note,
  reviewedAt: '2026-10-01',
  reviewedBy: 'manual review against fixture source',
  counts: { expected: expected.length, mustNot: mustNot.length },
  expected, mustNot,
}, null, 1));
console.log(outFile, expected.length, mustNot.length);
db.close();
