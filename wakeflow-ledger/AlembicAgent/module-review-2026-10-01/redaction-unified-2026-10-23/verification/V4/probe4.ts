import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
const cases = [
  '{"a":"postgres://u:${X","b":"y@h"}',
  '["postgres://u:${X", "y@h", "z"]',
  '["postgres://u:${X", "y@h"]',
  '{"a":"postgres://u:${X","b":"y"}@h',
  '["https://u:${X", "y", "z@w"]',
  '{"a":["https://u:${X", "SYNTHETICv"],"b":1}',
  '{"a":"Authorization: Bearer ${X","b":"x"}',
  '["Authorization: Bearer ${X", "y"]',
  '{"a":"cookie: sid=\\"abc","b":"x"}',
  '["Cookie: sid=\\"abc", "y"]',
  '["Authorization: Digest realm=\\"abc", "y"]',
  '{"a":"Authorization: Digest realm=\\"abc","b":"x"}',
];
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input}`);
  for (const [n, f] of [['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out}`);
  }
}
