import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
const inner1 = JSON.stringify({ a: 'cfg = {"password": [1, 2', b: 1 });
const inner2 = JSON.stringify({ a: '{"password": "SYNTHunterm', b: 1 });
const inner3 = JSON.stringify({ a: 'x password="SYNTHunterm', b: 1 });
const inner4 = JSON.stringify({ u: 'postgres://app:${DB_PASS:-SYNTHETICpw', b: 'x' });
const cases = [
  JSON.stringify({ o: inner1 }),
  JSON.stringify({ o: inner2 }),
  JSON.stringify({ o: inner3 }),
  JSON.stringify({ o: JSON.stringify(['http://h:${X', 'next', 'items']) }),
  JSON.stringify({ o: inner4 }),
];
function depthValid(s: string): string {
  const res: string[] = [];
  let cur: unknown = s;
  for (let d = 0; d < 3; d++) {
    if (typeof cur !== 'string') { break; }
    try { cur = JSON.parse(cur); res.push(`L${d}:ok`); } catch { res.push(`L${d}:INVALID`); break; }
    if (cur && typeof cur === 'object' && 'o' in (cur as Record<string, unknown>)) { cur = (cur as Record<string, unknown>).o; } else { break; }
  }
  return res.join(',');
}
for (const input of cases) {
  console.log(`IN : ${depthValid(input)} ${input}`);
  for (const [n, f] of [['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${depthValid(out).padEnd(16)} ${out}`);
  }
}
