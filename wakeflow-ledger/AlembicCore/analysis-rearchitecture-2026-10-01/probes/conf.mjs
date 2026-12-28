import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const [, , projectDir] = process.argv;
const db = new DatabaseSync(path.join(projectDir, '.codegraph', 'codegraph.db'), { readOnly: true });
const rows = db.prepare(`
  select coalesce(json_extract(e.metadata,'$.resolvedBy'),'(extraction)') rb,
         json_extract(e.metadata,'$.confidence') conf,
         case when s.file_path=t.file_path then 'same' else 'cross' end loc, t.kind tk, count(*) n
  from edges e join nodes s on s.id=e.source join nodes t on t.id=e.target
  where e.kind='calls' group by rb, conf, loc order by rb, loc, conf desc`).all();
for (const r of rows) console.log(`${String(r.rb).padEnd(16)} ${r.loc.padEnd(5)} conf=${String(r.conf).padEnd(5)} n=${r.n}`);
db.close();
