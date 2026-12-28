// O5：调研报告附录 A 的 D 组（格式层）与 YAML 块标量、嵌套映射样例，在四个冻结副本与现行门面上的输出。全部合成值。
import { redactDeveloperText as v0 } from '../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as H, redactDeveloperTextInContext as HC } from '../../../../src/agent/utils/Redaction.ts';
const b64u = (s: string) => Buffer.from(s).toString('base64url');
const jwt = [b64u('{"alg":"HS256","typ":"JWT"}'), b64u('{"sub":"SYNTHETIC","iat":1}'), 'SYNTHETICsig0123456789abcdefABCDEF012345'].join('.');
const slackId = '0'.repeat(12);
const ins: [string, string][] = [
  ['D1', 'git clone x # ghp_SYNTHETIC0123456789abcdefABCDEF012345'],
  ['D2', 'aws configure set aws_access_key_id AKIASYNTHETIC0000000'],
  ['D3', `curl -d ${jwt} https://h/x`],
  ['D4', `echo xoxb-${slackId}-${slackId}-SYNTHETICabcdefghijkl`],
  ['D5', 'echo sk-ant-api03-SYNTHETIC0123456789abcdefABCDEF0123456789abcdef-AA'],
  ['D6', 'echo sk_live_SYNTHETIC0123456789abcd'],
  ['Y1', 'password: |\n  SYNTHETICblock1\n  SYNTHETICblock2\nnext: 1'],
  ['Y2', 'password:\n  prod: SYNTHETICnest\n  dev: SYNTHETICnest2'],
  ['Y3', 'password:\n  - SYNTHETICitem'],
];
for (const [id, x] of ins) {
  const outs = [v0, v1, v2, v3, H, (t: string) => HC(t, { tool: 'terminal.exec' }), (t: string) => HC(t, { tool: 'code.read', file: 'deploy/.env' })].map((f) => f(x));
  const leak = outs.map((o) => (/SYNTHETIC/.test(o) ? 'L' : '-')).join('');
  console.log(id, 'v0v1v2v3 H Ht Hs leak=', leak);
  console.log('   v3:', JSON.stringify(outs[3]).slice(0, 120));
  console.log('   H :', JSON.stringify(outs[4]).slice(0, 120));
}
