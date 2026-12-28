import { redactDeveloperText as H } from '../../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
const cases = [
  '{"stdout":"password=\'SYNTHa\\nSYNTHb"}',
  'data: {"stdout":"password=\'SYNTHa\\nSYNTHb"}',
  'echo "password=\'SYNTHa\\nSYNTHb"',
  '{"stdout":"{\\"password\\": \\"SYNTHa\\\\nSYNTHb\\"}"}',
  '{"stdout":"{\\"password\\": \\"SYNTHa\\\\nSYNTHb"}',
  '{"o":"{\\"i\\":\\"{\\\\\\"password\\\\\\": \\\\\\"x\\\\\\\\\\\\nSYNTH"}',
];
for (const c of cases) {
  console.log('IN :', c);
  for (const [n,f] of [['v2',v2],['v3',v3],['H',H]] as const) console.log(' ',n, (f as any)(c));
}
