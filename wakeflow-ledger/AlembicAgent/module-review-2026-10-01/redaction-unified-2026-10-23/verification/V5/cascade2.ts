import { readFileSync } from 'node:fs';
import { derive, fmt } from './sim.ts';
for (const f of ['../../../src/agent/evidence/evidenceFileClass.ts', '../../../src/agent/utils/redaction/sourcePolicy.ts']) {
  const x = readFileSync(new URL(f, import.meta.url), 'utf8');
  const t0 = Date.now();
  const d = derive(x, { tool: 'code.read', file: 'deploy/.env' });
  console.log(f, 'len', x.length, 'ms', Date.now() - t0, 'rounds', d.report.rounds, 'm', d.m.length, 'cascade', d.cascade.length);
  console.log('  cascade', fmt(x, d.cascade).slice(0, 2000));
}
