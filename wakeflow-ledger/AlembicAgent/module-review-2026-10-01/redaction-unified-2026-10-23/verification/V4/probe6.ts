import { redactDeveloperText as H, redactDeveloperTextInContext as HC } from '../../../src/agent/utils/Redaction.ts';
const Ht = (s: string) => HC(s, { tool: 'terminal.exec' });
const Hs = (s: string) => HC(s, { tool: 'code.read', file: 'config/.env' });
const cases = [
  '{"stdout":"export API_TOKEN=\\"abc","exit":0}',
  '{"stdout":"export API_TOKEN=\'abc","exit":0}',
  '{"stdout":"API_TOKEN=abc def","exit":0}',
  '{"stdout":"setenv API_TOKEN \\"abc","exit":0}',
  '["API_TOKEN=\\"abc", "next"]',
  '{"stdout":"password \\"abc","exit":0}',
  '{"a":"password=\'abc","b":"x"}',
  '{"a":"key: value","b":"x"}',
  '{"a":"key:\\n  deeper","b":"x"}',
  '{"a":"password=","b":"x"}',
  '{"stdout":"{\\"password\\": [1, 2"}',
  '{"stdout":"machine h login u password","b":"SYNTHETICpw"}',
];
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input}`);
  for (const [n, f] of [['H', H], ['Ht', Ht], ['Hs', Hs]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out}`);
  }
}
