import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
const cases = [
  '{"a":"password=","b":"x"}',
  '{"a":"password: ","b":"x"}',
  '{"a":"export TOKEN=","b":"SYNTHETICv"}',
  '["password=", "x", "y"]',
  '{"a":"Authorization: Digest realm=","b":"x"}',
  '{"a":"Cookie: sid=","b":"x"}',
  '{"a":"token=[","b":"x"}',
  '{"a":"token={","b":"x"}',
  '{"a":"token=\\\\","b":"x"}',
  '{"a":"password=\'","b":"x"}',
  '{"stdout":"{\\"password\\": ","b":"x"}',
  '{"a":"Authorization: Bearer ${X","b":"x"}',
  '{"a":"Authorization: Bearer ${X}","b":"x"}',
];
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input}`);
  for (const [n, f] of [['v0', v0], ['v1', v1], ['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out}`);
  }
}
