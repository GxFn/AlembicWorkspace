// V9 只读实测：catalog 原文形态上，HEAD unknown（位 16）遮住的位置有多少同时被 HEAD terminal（位 32）、secret-bearing（位 64）遮住。
import { readFileSync } from 'node:fs';
import { redactDeveloperTextInContextWithProvenance } from '../../../src/agent/utils/Redaction.js';
import { exemptPositions } from '../../../test/fixtures/redaction-catalog/legacyRegressionOracle.js';

function hidden(x: string, ctx?: unknown): Uint8Array {
  const r = redactDeveloperTextInContextWithProvenance(x, ctx as never);
  const h = new Uint8Array(x.length).fill(1);
  for (let i = 0; i < r.origin.length; i++) {
    const f = r.origin[i] ?? -1;
    if (f >= 0 && f < x.length) h[f] = 0;
  }
  return h;
}
const cat = JSON.parse(readFileSync('test/fixtures/redaction-catalog/catalog.json', 'utf8'));
const items: Array<{ id: string; input: string }> = [...cat.catalog, ...cat.newFindings];
let h16 = 0, both32 = 0, only32 = 0, h16not32 = 0, both64 = 0, h16not64 = 0;
for (const { input: x } of items) {
  const ex = exemptPositions(x);
  const H = hidden(x);
  const Ht = hidden(x, { tool: 'terminal.exec' });
  const Hs = hidden(x, { tool: 'code.read', file: 'deploy/.env' });
  for (let i = 0; i < x.length; i++) {
    if (ex[i]) continue;
    if (H[i]) { h16++; if (Ht[i]) both32++; else h16not32++; if (Hs[i]) both64++; else h16not64++; }
    else if (Ht[i]) only32++;
  }
}
console.log({ samples: items.length, h16, h16_and_32: both32, h16_not_32: h16not32, only32_beyond16: only32, h16_and_64: both64, h16_not_64: h16not64 });
