// 比较：历史各版遮蔽位置 vs 新规则推演位置（未知来源）。少遮 = 历史任一版遮、新不遮（排除结构豁免位）；多遮 = 新遮、v0–v3 与 H 都不遮。
import { exactHidden, BASELINE_REVISIONS } from '../../../../test/fixtures/redaction-catalog/trackedReplay.ts';
import { exemptPositions } from '../../../../test/fixtures/redaction-catalog/legacyRegressionOracle.ts';
import { redactDeveloperTextInContextWithProvenance } from '../../../../src/agent/utils/Redaction.ts';
import { simulate, render } from './sim.ts';
import { readFileSync } from 'node:fs';
const cases: Array<[string, string]> = JSON.parse(readFileSync(process.argv[2]!, 'utf8'));
const names = ['v0', 'v1', 'v2', 'v3'];
function runs(x: string, pos: number[]): string {
  const r: string[] = []; let i = 0;
  while (i < pos.length) { let j = i; while (j + 1 < pos.length && pos[j + 1] === pos[j]! + 1) j++; r.push(JSON.stringify(x.slice(pos[i]!, pos[j]! + 1))); i = j + 1; }
  return r.join(' ');
}
for (const [id, x] of cases) {
  const n = x.length;
  const hist: Record<string, Uint8Array> = {};
  BASELINE_REVISIONS.forEach((rev, k) => { hist[names[k]!] = exactHidden(rev, x); });
  const res = redactDeveloperTextInContextWithProvenance(x, undefined as never);
  const H = new Uint8Array(n).fill(1);
  for (const o of res.origin) if (o >= 0) H[o] = 0;
  hist['H'] = H;
  const ex = exemptPositions(x);
  const sim = simulate(x);
  const out = render(x, sim.mask);
  const out2 = render(out, simulate(out).mask);
  console.log(`### ${id} in=${JSON.stringify(x)}`);
  console.log(`  new: ${JSON.stringify(out)}${/SYNTH/.test(out) ? '  LEAK' : ''}${out2 !== out ? '  NONIDEM->' + JSON.stringify(out2) : ''}`);
  console.log(`  H  : ${JSON.stringify(res.text)}`);
  for (const v of ['v0', 'v1', 'v2', 'v3', 'H']) {
    const less: number[] = [];
    for (let i = 0; i < n; i++) if (hist[v]![i] && !sim.mask[i] && !ex[i]) less.push(i);
    if (less.length) console.log(`  LESS vs ${v}: ${runs(x, less)}`);
  }
  const more: number[] = [];
  for (let i = 0; i < n; i++) if (sim.mask[i] && !['v0','v1','v2','v3','H'].some((v) => hist[v]![i])) more.push(i);
  if (more.length) console.log(`  MORE vs all: ${runs(x, more)}`);
}
