import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { derive } from './sim.ts';
const root = new URL('../../../src/', import.meta.url).pathname;
const files: string[] = [];
(function walk(d: string) { for (const e of readdirSync(d)) { const p = join(d, e); const s = statSync(p); if (s.isDirectory()) walk(p); else if (p.endsWith('.ts') && s.size < 120000) files.push(p); } })(root);
const SYN = new Set('{}()[];,:'.split(''));
let totalFiles = 0, filesWithCascade = 0, syn = 0, ws = 0, other = 0;
const examples: string[] = [];
const t0 = Date.now();
for (const f of files) {
  if (Date.now() - t0 > 240000) break;
  const x = readFileSync(f, 'utf8');
  let d;
  try { d = derive(x, { tool: 'code.read', file: 'deploy/.env' }); } catch { continue; }
  totalFiles++;
  if (d.cascade.length) filesWithCascade++;
  // classify: char in syntax set, whitespace, inside a 'case' token, else other
  let i = 0; const c = d.cascade;
  while (i < c.length) { let j = i; while (j + 1 < c.length && c[j + 1] === c[j] + 1) j++;
    const run = x.slice(c[i], c[j] + 1);
    const stripped = run.replace(/\bcase\b/g, '');
    for (const ch of stripped) { if (SYN.has(ch)) syn++; else if (/\s/.test(ch)) ws++; else other++; }
    if (/[^\s{}()\[\];,:]/.test(stripped) && examples.length < 12) examples.push(f.slice(root.length) + ' ' + JSON.stringify(run.slice(0, 60)));
    i = j + 1; }
}
console.log({ totalFiles, filesWithCascade, syntaxChars: syn, whitespaceChars: ws, otherChars: other, secs: (Date.now() - t0) / 1000 });
console.log(examples.join('\n'));
