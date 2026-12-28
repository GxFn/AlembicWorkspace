// V8 只读核查：设计中几条“历史版本都遮/都不遮”的事实声明。秘密均为含 SYNTHETIC 的合成值。
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../src/agent/utils/Redaction.ts';

const cases: Array<[string, string]> = [
  ['df01', 'if (token == "x") return;'],
  ['df01b', 'if (token === null) return;'],
  ['db06', 'password: |\n  SYNTHETICblock'],
  ['db06b', 'password:\n  prod: SYNTHETICnest'],
  ['db01', '10: const password =\n11: getPassword();'],
  ['db07', '5: token:\n6: SYNTHETICv'],
  ['db03', 'key=sk-SYNTHETICabcdefghijkl'],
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
