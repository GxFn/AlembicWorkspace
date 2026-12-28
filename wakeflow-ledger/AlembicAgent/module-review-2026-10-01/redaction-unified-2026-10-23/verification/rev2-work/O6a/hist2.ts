// O6a 只读实测：第 8.2 节各差异条目代表例在 v0–v3、H、Ht、Hs 七种运行下的输出。秘密均含 SYNTHETIC。
import { redactDeveloperText as v0 } from '../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../../src/agent/utils/Redaction.ts';

const cases: Array<[string, string]> = [
  ['DF-03pem', '12: -----BEGIN RSA PRIVATE KEY-----\n13: MIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnop\n14: -----END RSA PRIVATE KEY-----'],
  ['DF-04kw', 'lib/secret_key.rb:10-14'],
  ['DF-05q', '{"stdout":"password=\'abc\\ndef\' rest"}'],
  ['DF-05dq', '{"stdout":"token: \\"SYNTHETICa\\nSYNTHETICb\\" rest"}'],
  ['DF-05u', '{"stdout":"password=SYNTHETICa\\u000aSYNTHETICb rest"}'],
  ['DF-05nested', '{"k":"{\\"password\\":\\"SYNTHETICa\\\\nSYNTHETICb\\"}"}'],
  ['DF-05pem', '{"private_key":"-----BEGIN RSA PRIVATE KEY-----\\nMIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnop\\nMIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnoq\\n-----END RSA PRIVATE KEY-----\\n"}'],
  ['DB-11', '"password": ["a", /* it\'s */ "b"],\n"normal": 1'],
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
  for (const [n, o] of outs) { console.log(`  ${n.padEnd(3)} ${o === input ? '(原样)' : JSON.stringify(o)}`); }
}
