// Deterministic stratified sample of call edges with source context for manual precision review.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const [, , projectDir, perBucket = '12', onlyBucket = '', onlyConf = ''] = process.argv;
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });
const rows = db.prepare(`
  select coalesce(json_extract(e.metadata,'$.resolvedBy'),'(extraction)') rb,
         json_extract(e.metadata,'$.confidence') conf,
         json_extract(e.metadata,'$.refName') refName,
         case when s.file_path=t.file_path then 'same' else 'cross' end loc,
         s.file_path sf, s.qualified_name sn, s.kind sk, e.line line, e.col col,
         t.file_path tf, t.qualified_name tn, t.kind tk, t.start_line tl, t.signature tsig
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
  where e.kind='calls' order by rb, loc, s.file_path, e.line, e.col, t.qualified_name`).all();
const buckets = new Map();
for (const r of rows) {
  if (onlyConf && String(r.conf) !== onlyConf) continue;
  const key = `${r.rb}/${r.loc}`;
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(r);
}
const lineCache = new Map();
const lineOf = (file, line) => {
  if (!lineCache.has(file)) {
    try { lineCache.set(file, fs.readFileSync(path.join(projectDir, file), 'utf8').split('\n')); }
    catch { lineCache.set(file, []); }
  }
  return (lineCache.get(file)[line - 1] ?? '').trim().slice(0, 150);
};
const n = Number(perBucket);
for (const [key, list] of buckets) {
  if (onlyBucket && key !== onlyBucket) continue;
  console.log(`\n===== ${key} (${list.length}) =====`);
  const step = Math.max(1, Math.floor(list.length / n));
  const picked = list.filter((_r, i) => i % step === Math.floor(step / 2)).slice(0, n);
  for (const r of picked) {
    console.log(`- ${r.sf}:${r.line} [${r.sn}] ref=${r.refName ?? ''} conf=${r.conf ?? ''}`);
    console.log(`    src: ${lineOf(r.sf, r.line)}`);
    console.log(`    -> ${r.tf}:${r.tl} ${r.tn} [${r.tk}]`);
    console.log(`    tgt: ${lineOf(r.tf, r.tl)}`);
  }
}
db.close();
