// V8 只读核查：设计中几条“历史版本都遮/都不遮”的事实声明。秘密均为含 SYNTHETIC 的合成值。
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../src/agent/utils/Redaction.ts';

const cases: Array<[string, string]> = [
  ['R4-eq', 'authorization = Basic SYNTHETICdXNlcjpwYXNz'],
  ['R4-http', 'HTTP_AUTHORIZATION=Basic SYNTHETICdXNlcjpwYXNz'],
  ['R4-wrap', 'Authorization: Basic\n  SYNTHETICdXNlcjpwYXNz'],
  ['keylit', '{"pass\\u0077ord": "SYNTHETICesc"}'],
  ['keylit2', '{"p\\u0061ssword": 12345678}'],
  ['xline1', 'const password\n  = "SYNTHETICmultiline";'],
  ['xline2', 'password\n= SYNTHETICvalue123'],
  ['scheme-bearer', 'Authorization: Bearer SYNTHETICtok123'],
  ['scheme-basic', 'Authorization: Basic SYNTHETICdXNlcjpwYXNz'],
  ['scheme-token', 'Authorization: Token SYNTHETICtok123'],
  ['scheme-digest', 'Proxy-Authorization: Digest username="SYNTHETICu"'],
  ['scheme-negotiate', 'Authorization: Negotiate SYNTHETICtok123'],
  ['sk-ident', 'task-scheduler-module'],
  ['db04', 'password := "SYNTHETICs"'],
  ['db04b', 'token := nextToken()'],
  ['db05', "'password' => 'SYNTHETICruby'"],
  ['esc-quote', "{\\'password\\': \\'hunter2SYNTHETICpw\\'}"],
  ['shell-ansi', "$'password=\\'SYNTHETICpw\\''"],
  ['json-clamp', '{"a":"password=\'abc","b":"x"}'],
  ['omitted', '[3 lines omitted; password=SYNTHETIComit]'],
  ['token-nl', 'Token:\nabcdefgh1234'],
  ['l12c', 'PASSWORD=="SYNTHETICq"'],
];
const ctxs: Array<[string, { tool?: string; file?: string } | undefined]> = [
  ['Ht', { tool: 'terminal.exec' }],
  ['Hs', { tool: 'code.read', file: 'deploy/.env' }],
];
for (const [id, input] of cases) {
  console.log(`### ${id} input=${JSON.stringify(input)}`);
  const outs: Array<[string, string]> = [
    ['v0', v0(input)], ['v1', v1(input)], ['v2', v2(input)], ['v3', v3(input)], ['H', head(input)],
  ];
  for (const [n, c] of ctxs) { outs.push([n, headCtx(input, c)]); }
  for (const [n, o] of outs) { console.log(`  ${n.padEnd(3)} ${JSON.stringify(o)}`); }
}
