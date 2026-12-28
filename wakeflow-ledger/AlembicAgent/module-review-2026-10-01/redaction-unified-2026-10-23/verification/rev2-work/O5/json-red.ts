// O5：检查现行门面在若干 JSON 载体输入上是否输出合法 JSON（逐层）。
import { redactDeveloperText, redactDeveloperTextInContext } from '../../../../src/agent/utils/Redaction.ts';
const ins = [
  '{"stdout":"cfg = {\\"password\\": [1, 2"}',
  '{"a":"password=\'abc","b":"x"}',
  '{"a":"password=","b":"x"}',
  '{"a":"password=\\"SYNTHunterm","b":"x"}',
  '{"o":"{\\"a\\":\\"x password=\\\\\\"SYNTHunterm\\",\\"b\\":1}"}',
];
function layers(s: string): string {
  const out: string[] = [];
  let cur: unknown = s;
  for (let d = 0; d < 4 && typeof cur === 'string'; d++) {
    try { const v = JSON.parse(cur as string); out.push(`L${d}:ok`); 
      const strs = Object.values(v ?? {}).filter((x) => typeof x === 'string' && /^[{[]/.test(x as string));
      cur = strs[0];
    } catch { out.push(`L${d}:BAD`); break; }
  }
  return out.join(',');
}
for (const x of ins) {
  for (const [n, f] of [['H', (t: string) => redactDeveloperText(t)], ['Ht', (t: string) => redactDeveloperTextInContext(t, { tool: 'terminal.exec' })]] as const) {
    const o = f(x);
    console.log(n, JSON.stringify(x), '->', JSON.stringify(o), 'in:', layers(x), 'out:', layers(o));
  }
}
