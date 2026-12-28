import { exactHidden, BASELINE_REVISIONS } from '../../../test/fixtures/redaction-catalog/trackedReplay.ts';
import { exemptPositions } from '../../../test/fixtures/redaction-catalog/legacyRegressionOracle.ts';
import { redactDeveloperTextInContextWithProvenance } from '../../../src/agent/utils/Redaction.ts';
import { detectT1Spans } from '../../../src/agent/utils/redaction/detectors.ts';
import { detectSourcePolicySpans, sourcePolicyRulesFor, classifyRedactionSource } from '../../../src/agent/utils/redaction/sourcePolicy.ts';

type Ctx = { tool?: string; file?: string } | undefined;
export function derive(x: string, ctx: Ctx) {
  const n = x.length;
  const exemptAll = exemptPositions(x);
  // single-pass union U
  const U = new Uint8Array(n);
  const hist: Record<string, Uint8Array> = {};
  for (const rev of BASELINE_REVISIONS) {
    const h = exactHidden(rev, x);
    hist[rev] = h;
    for (let i = 0; i < n; i++) if (h[i]) U[i] = 1;
  }
  for (const s of detectT1Spans(x)) for (let i = s.start; i < s.end; i++) U[i] = 1;
  if (ctx) {
    const cls = classifyRedactionSource(ctx);
    const det = detectSourcePolicySpans(x, sourcePolicyRulesFor(cls), ctx.tool);
    for (const [a, b] of det.spans) for (let i = a; i < b; i++) U[i] = 1;
  }
  const res = redactDeveloperTextInContextWithProvenance(x, ctx as any);
  const H = new Uint8Array(n).fill(1);
  for (let k = 0; k < res.origin.length; k++) { const o = res.origin[k]; if (o >= 0) H[o] = 0; }
  const m: number[] = [], cascade: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!H[i] || exemptAll[i]) continue;
    if (U[i]) m.push(i); else cascade.push(i);
  }
  return { out: res.text, m, cascade, report: res.report };
}
export function fmt(x: string, pos: number[]) {
  // group into runs
  const runs: string[] = [];
  let i = 0;
  while (i < pos.length) {
    let j = i;
    while (j + 1 < pos.length && pos[j + 1] === pos[j] + 1) j++;
    runs.push(`[${pos[i]},${pos[j] + 1})${JSON.stringify(x.slice(pos[i], pos[j] + 1))}`);
    i = j + 1;
  }
  return runs.join(' ');
}
