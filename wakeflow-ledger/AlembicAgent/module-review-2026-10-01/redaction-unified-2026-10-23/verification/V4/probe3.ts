import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
const cases = [
  '["http://h:${X", "next", "items"]',
  '{"a":"http://h:${X","b":"x"}',
  '{"a":"http://h:${X","b":"x"}\n{"c":"d"}',
  '{"o":"[\\"http://h:${X\\", \\"next\\"]","c":"d"}',
  '{"a":"postgres://app:${DB_PASS:-SYNTHETICpw","b":"x"}',
  '{"a":"postgres://app:${pw ?? \'SYNTHETICpw\'","b":"x"}',
  'url: "http://localhost:${PORT"',
  '{"a":"http://h:${X\\nnext line","b":"x"}',
];
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input}`);
  for (const [n, f] of [['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out}`);
  }
}
