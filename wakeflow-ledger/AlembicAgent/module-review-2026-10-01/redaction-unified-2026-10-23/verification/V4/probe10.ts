import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
const B = 'BEGIN';
const body = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQSYNTHETICSYNTHETICabcd';
const cases = [
  JSON.stringify({ a: `-----${B} PRIVATE KEY-----\n${body}\n${body}`, b: 'x', c: [1, 2] }),
  JSON.stringify([`-----${B} PRIVATE KEY-----\n${body}`, 'next']),
  JSON.stringify({ a: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJTWU5USEVUSUMifQ', b: 'x' }),
];
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const input of cases) {
  console.log(`IN : ${valid(input)} ${input.slice(0, 160)}`);
  for (const [n, f] of [['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`  ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out.slice(0, 200)}`);
  }
}
