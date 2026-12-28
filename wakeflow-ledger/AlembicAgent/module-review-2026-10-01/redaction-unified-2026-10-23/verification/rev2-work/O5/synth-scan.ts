// O5 只读核查：catalog.json 中按现行闸门规则（逐规则含 confirm）与补充探测 B 的命中，是否含 SYNTH。
import { readFileSync } from 'node:fs';
import { WITNESS_GATE_RULES } from '../../../../src/agent/evidence/witnessGate.ts';
const repo = new URL('../../../../', import.meta.url).pathname;
const cat = JSON.parse(readFileSync(repo + 'test/fixtures/redaction-catalog/catalog.json', 'utf8'));
const items = [...cat.catalog, ...cat.newFindings];
const B: [string, RegExp][] = [
  ['aws', /(?<![A-Za-z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9])/g],
  ['openai', /(?<![A-Za-z0-9_-])sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}(?![A-Za-z0-9_-])/g],
  ['sk-noleft', /sk-(?:proj-)?[A-Za-z0-9_-]{12,}/g],
];
const synthIn = (s: string) => /SYNTH/i.test(s) || s.split('.').some((seg) => { try { return /SYNTH/i.test(Buffer.from(seg, 'base64url').toString('utf8')); } catch { return false; } });
for (const it of items) {
  const t: string = it.input;
  for (const r of WITNESS_GATE_RULES) for (const m of t.matchAll(r.pattern)) if (!r.confirm || r.confirm(t, m)) {
    const win = r.kind === 'pem-private-key' ? t.slice(m.index!, m.index! + 400) : m[0];
    console.log('A', it.id, it.expect, r.id, synthIn(win) ? 'SYNTH' : 'NO-SYNTH');
  }
  for (const [id, re] of B) for (const m of t.matchAll(re)) console.log('B', it.id, it.expect, id, m[0].slice(0, 10), synthIn(m[0]) ? 'SYNTH' : 'NO-SYNTH');
}
