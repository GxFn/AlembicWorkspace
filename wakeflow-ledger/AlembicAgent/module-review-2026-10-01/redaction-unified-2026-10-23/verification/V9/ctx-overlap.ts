// V9 只读实测：同一位置在 v0–v3（任何上下文都检查）与 HEAD terminal/secret（只在对应上下文检查）中的归属重叠。
import { redactDeveloperTextInContextWithProvenance } from '../../../src/agent/utils/Redaction.js';
import { exactHidden, BASELINE_REVISIONS } from '../../../test/fixtures/redaction-catalog/trackedReplay.js';
import { exemptPositions } from '../../../test/fixtures/redaction-catalog/legacyRegressionOracle.js';

function headHidden(x: string, ctx?: { tool: string; file?: string }): Uint8Array {
  const r = redactDeveloperTextInContextWithProvenance(x, ctx as never);
  const hidden = new Uint8Array(x.length).fill(1);
  for (let i = 0; i < r.origin.length; i++) {
    const f = r.origin[i] ?? -1;
    if (f >= 0 && f < x.length) hidden[f] = 0;
  }
  return hidden;
}

const inputs: string[] = [
  '10: const password =\n11: getPassword();',
  '5: token:\n6: SYNTHETICv',
  'export DB_PASSWORD=SYNTHETICpw\nAUTHOR=SYNTHETICauthor',
  '11: DB_PASSWORD=\n12: SYNTHETICnext',
  'if (token === null) { run(); }',
];
const ctxs = {
  H: undefined,
  Ht: { tool: 'terminal.exec' },
  Hs: { tool: 'code.read', file: 'deploy/.env' },
} as const;

for (const x of inputs) {
  const ex = exemptPositions(x);
  const rows: Record<string, Uint8Array> = {};
  for (const rev of BASELINE_REVISIONS) rows[rev] = exactHidden(rev, x);
  for (const [k, c] of Object.entries(ctxs)) rows[k] = headHidden(x, c as never);
  console.log('INPUT', JSON.stringify(x));
  const vis = (s: string) => s.replace(/\n/g, '⏎');
  console.log('      ', vis(x));
  for (const [k, h] of Object.entries(rows)) {
    let line = '';
    for (let i = 0; i < x.length; i++) line += ex[i] ? '.' : h[i] ? '#' : ' ';
    console.log(k.padEnd(7, ' '), line);
  }
  // R1 编码：mask = v0..v3 ∪ H（非豁免）；maskTerminal = Ht − mask；maskSecret = Hs − mask
  const both: number[] = [];
  const termOnly: number[] = [];
  for (let i = 0; i < x.length; i++) {
    if (ex[i]) continue;
    const anyV = BASELINE_REVISIONS.some((r) => rows[r]![i]) || rows.H![i];
    if (anyV && rows.Ht![i]) both.push(i);
    if (!anyV && rows.Ht![i]) termOnly.push(i);
  }
  console.log('  positions in (v0..v3∪H) ∩ Ht:', both.length, ' Ht-only:', termOnly.length);
}
