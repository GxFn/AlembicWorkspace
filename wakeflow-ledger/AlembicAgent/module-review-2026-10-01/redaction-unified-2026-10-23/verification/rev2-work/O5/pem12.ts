// O5：差分凭据中带前缀的 PEM 条目，哪些在四个冻结副本上都漏（任一合成秘密原样出现）。
import { redactDeveloperText as v0 } from '../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as H } from '../../../../src/agent/utils/Redaction.ts';
const L1 = `MIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETICPEMONE${'A'.repeat(17)}`;
const L2 = `SYNTHETICPEMTWO${'B'.repeat(49)}`;
const S = ['SYNTHETICPEMONE', 'SYNTHETICPEMTWO'];
const pem = (p: (n: number) => string, end: boolean, label = '') => [`-----BEGIN ${label}PRIVATE KEY-----`, L1, L2, ...(end ? [`-----END ${label}PRIVATE KEY-----`] : [])].map((l, i) => `${p(i + 1)}${l}`).join('\n');
const cases: [string, string][] = [
  ['complete', pem(() => '', true)], ['complete RSA', pem(() => '', true, 'RSA ')], ['truncated', pem(() => '', false)],
  ['truncated before a note', `${pem(() => '', false)}\n... [output truncated]`],
  ['YAML literal', `private_key: |\n${pem(() => '    ', true, 'EC ')}\nhost: db`],
  ['// trunc', pem(() => '// ', false)], ['// complete', pem(() => '// ', true)],
  ['# trunc', pem(() => '# ', false)], ['# complete', pem(() => '# ', true)],
  ['* trunc', pem(() => ' * ', false)], ['> trunc', pem(() => '> ', false)],
  ['cat -n', `${pem((n) => `${String(n).padStart(6)}\t`, false)}\n... (output truncated)`],
  ['nl', pem((n) => `${String(n).padStart(6)}\t`, true)],
  ['code.read trunc', pem((n) => `${n}|`, false)], ['code.read complete', pem((n) => `${n + 40}|`, true)],
  ['grep -n', pem((n) => `${n}:`, false)], ['less -N', pem((n) => `${String(n).padStart(7)} `, false)],
  ['diff -', pem(() => '-', true)], ['diff +', pem(() => '+', true)],
];
let all = 0;
for (const [n, x] of cases) {
  const leak = [v0, v1, v2, v3, H].map((f) => (S.some((s) => f(x).includes(s)) ? 'L' : '-')).join('');
  if (leak.startsWith('LLLL')) all++;
  console.log(n.padEnd(24), leak);
}
console.log('all-four-leak', all);
