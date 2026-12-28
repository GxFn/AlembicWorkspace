// V1 只读核查：在缺口形态上对比四个冻结副本与现行门面（unknown、terminal、secret-bearing）的输出。
// 全部秘密为含 SYNTHETIC 的合成值。
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import {
  redactDeveloperText as head,
  redactDeveloperTextInContext as headCtx,
} from '../../../src/agent/utils/Redaction.ts';
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const cases: Array<[string, string]> = JSON.parse(readFileSync(file, 'utf8'));
const withCtx = process.argv.includes('--ctx');

for (const [id, input] of cases) {
  console.log(`### ${id}  input=${JSON.stringify(input)}`);
  const outs: Array<[string, string]> = [
    ['v0', v0(input)],
    ['v1', v1(input)],
    ['v2', v2(input)],
    ['v3', v3(input)],
    ['H ', head(input)],
  ];
  if (withCtx) {
    outs.push(['Ht', headCtx(input, { tool: 'terminal.exec' } as never)]);
    outs.push(['Hs', headCtx(input, { tool: 'code.read', file: 'deploy/.env' } as never)]);
  }
  for (const [name, out] of outs) {
    const leak = /SYNTHETIC/.test(out) ? '  LEAK' : '';
    console.log(`  ${name}: ${JSON.stringify(out)}${leak}`);
  }
}
