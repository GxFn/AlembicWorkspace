import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
const cases = [
  '{"o":"{\\"i\\":\\"{\\\\u0022password\\\\u0022: 12345678}\\"}"}',
  '{"stdout":"{\\u0022password\\u0022: 12345678}"}',
  '{"stdout":"{\\"password\\u0022: 12345678}"}',
];
function valid(s: string): string { try { const a = JSON.parse(s); let r = 'L0:ok'; try { const inner = (a.o ?? a.stdout); JSON.parse(inner); r += ',L1:ok'; const i2 = JSON.parse(inner).i; if (i2) { JSON.parse(i2); r += ',L2:ok'; } } catch { r += ',Lx:INVALID'; } return r; } catch { return 'L0:INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input}`);
  for (const [n, f] of [['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(22)} ${out}`);
  }
}
