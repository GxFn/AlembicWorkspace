// O3 rev2 只读实测：四个冻结副本与现行门面（unknown、terminal、secret-bearing）。秘密均为 SYNTHETIC 合成值。
import { redactDeveloperText as v0 } from '../../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../../../src/agent/utils/Redaction.ts';
import { readFileSync } from 'node:fs';
const cases: Array<[string, string]> = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const ctx = process.argv.includes('--ctx');
const twice = process.argv.includes('--twice');
for (const [id, input] of cases) {
  console.log(`### ${id}  in=${JSON.stringify(input)}`);
  const fns: Array<[string, (s: string) => string]> = [['v0', v0], ['v1', v1], ['v2', v2], ['v3', v3], ['H ', head]];
  if (ctx) {
    fns.push(['Ht', (s) => headCtx(s, { tool: 'terminal.exec' } as never)]);
    fns.push(['Hs', (s) => headCtx(s, { tool: 'code.read', file: 'deploy/.env' } as never)]);
  }
  for (const [n, f] of fns) {
    const o = f(input);
    let extra = '';
    if (twice) { const o2 = f(o); if (o2 !== o) extra = `  NONIDEM->${JSON.stringify(o2)}`; }
    console.log(`  ${n}: ${JSON.stringify(o)}${/SYNTH/.test(o) ? '  LEAK' : ''}${extra}`);
  }
}
