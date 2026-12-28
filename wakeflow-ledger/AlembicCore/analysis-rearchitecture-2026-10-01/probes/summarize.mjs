import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const [, , projectDir] = process.argv;
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });
const all = (sql, ...a) => db.prepare(sql).all(...a);
const show = (title, rows) => { console.log(`\n# ${title}`); for (const r of rows) console.log('  ' + Object.values(r).join(' | ')); };
show('files by language', all('select language, count(*) n from files group by language order by n desc'));
show('edges by kind', all('select kind, count(*) n from edges group by kind order by n desc'));
show('calls: resolvedBy x locality', all(`
  select coalesce(json_extract(e.metadata,'$.resolvedBy'),'(extraction)') rb,
         case when s.file_path=t.file_path then 'same' else 'cross' end loc,
         count(*) n, round(avg(json_extract(e.metadata,'$.confidence')),2) conf
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
  where e.kind='calls' group by rb, loc order by n desc`));
show('imports: resolvedBy x target kind', all(`
  select coalesce(json_extract(e.metadata,'$.resolvedBy'),'(extraction)') rb, t.kind tk, count(*) n
  from edges e join nodes t on t.id=e.target where e.kind='imports' group by rb, tk order by n desc`));
show('references: resolvedBy x locality', all(`
  select coalesce(json_extract(e.metadata,'$.resolvedBy'),'(extraction)') rb,
         case when s.file_path=t.file_path then 'same' else 'cross' end loc, count(*) n
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
  where e.kind='references' group by rb, loc order by n desc`));
show('unresolved refs by kind/status', all('select reference_kind, status, count(*) n from unresolved_refs group by reference_kind, status order by n desc'));
show('call source kinds', all(`select s.kind, count(*) n from edges e join nodes s on s.id=e.source where e.kind='calls' group by s.kind order by n desc`));
show('call target kinds', all(`select t.kind, count(*) n from edges e join nodes t on t.id=e.target where e.kind='calls' group by t.kind order by n desc`));
const calls = all(`select count(*) n from edges where kind='calls'`)[0].n;
const unresolvedCalls = all(`select count(*) n from unresolved_refs where reference_kind='calls'`)[0].n;
console.log(`\ncalls resolved=${calls} unresolved=${unresolvedCalls} ratio=${(calls/(calls+unresolvedCalls)*100).toFixed(1)}%`);
show('top unresolved call names', all(`select reference_name, count(*) n from unresolved_refs where reference_kind='calls' group by reference_name order by n desc limit 30`));
db.close();
