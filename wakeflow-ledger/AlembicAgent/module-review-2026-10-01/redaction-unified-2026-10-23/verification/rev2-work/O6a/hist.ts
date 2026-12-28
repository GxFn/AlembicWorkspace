// O6a 只读实测：第 8.2 节各差异条目代表例在 v0–v3、H、Ht、Hs 七种运行下的输出。秘密均含 SYNTHETIC。
import { redactDeveloperText as v0 } from '../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../../src/agent/utils/Redaction.ts';

const cases: Array<[string, string]> = [
  ['DF-01a', 'if (token == "x") return;'],
  ['DF-01b', 'if (token === null) return;'],
  ['DF-01c', 'PASSWORD=="SYNTHETICq"'],
  ['DF-02', 'out\n\n[evidence] E-1=lib/secret_key.rb:10-14; E-2=a.ts'],
  ['DF-03', '12: const password = getPassword();\n13: return x;'],
  ['DF-04', 'lib/a.rb:10-14'],
  ['DF-05', '{"stdout":"password=SYNTHETICa\\nSYNTHETICb rest"}'],
  ['DA-01tok', 'Authorization: Token SYNTHETICcred123'],
  ['DA-01neg', 'Authorization: Negotiate SYNTHETICcred123'],
  ['DA-01basic', 'Authorization: Basic SYNTHETICcred123'],
  ['DA-01basicEq', 'authorization=Basic SYNTHETICcred123'],
  ['DB-01', '10: const password =\n11: getPassword();'],
  ['DB-01b', '10| password:\n11| x'],
  ['DB-02', 'https://h/cb?access_token=SYNTHETICtok&state=1'],
  ['DB-03', 'task-scheduler-module'],
  ['DB-04', 'password := "SYNTHETICs"'],
  ['DB-05', "'password' => 'SYNTHETICs'"],
  ['DB-06a', 'password: |\n  SYNTHETICblock'],
  ['DB-06b', 'password:\n  prod: SYNTHETICnest'],
  ['DB-06c', 'password:\n  - SYNTHETICitem'],
  ['DB-07', '5: token:\n6: SYNTHETICv'],
  ['DB-08', '// -----BEGIN RSA PRIVATE KEY-----\n// MIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnop\n// -----END RSA PRIVATE KEY-----'],
  ['DB-09', 'see lib/secret_key.rb:10-14 for details'],
  ['DB-10', '{"msg":"a\\/b password=SYNTHETICs"}'],
  ['DB-17a', '{"a":"password=\'abc","b":"x"}'],
  ['DB-17b', '{"a":"password=","b":"x"}'],
  ['DB-17c', '["http://h:${X", "next", "items"]'],
  ['DB-17d', '{"a":"Authorization: Bearer ${X","b":"x"}'],
  ['DB-17e', '{"stdout":"export MONKEY=\'abc","exit":0}'],
  ['DB-18b', '-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,SYNTHETIC0123456789ABCDEF\n\nMIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnop\n-----END RSA PRIVATE KEY-----'],
  ['DB-18a', 'key: |\n  -----BEGIN RSA PRIVATE KEY-----\n  MIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnop\n  MIIEowIBAAKCAQEAsyntheticSYNTHETICabcdefghijklmnoq\n  -----END RSA PRIVATE KEY-----'],
  ['NEWO3MM1', 'Authorization: Bearer {{token}}'],
  ['NEWO3MM1b', 'Authorization: Bearer $GITHUB_TOKEN'],
  ['NEWO3MM2', 'Authorization: Token\nSYNTHETICcred123'],
  ['MM06', 'const o = {\n  password:\n    getPassword(),\n  other: 1,\n};'],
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
