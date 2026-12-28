// O5 只读核查：用现行 witnessGate.ts 的 WITNESS_GATE_RULES（含 confirm）扫描 src/test/scripts 跟踪文件。
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { WITNESS_GATE_RULES, findWitnessGateHit } from '../../../../src/agent/evidence/witnessGate.ts';
const repo = new URL('../../../../', import.meta.url).pathname;
const files = execFileSync('git', ['ls-files', 'src', 'test', 'scripts'], { cwd: repo, encoding: 'utf8' })
  .split('\n').filter((f) => /\.(ts|tsx|mts|js|mjs)$/.test(f));
let total = 0;
for (const file of files) {
  const text = readFileSync(repo + file, 'utf8');
  const whole = findWitnessGateHit(text);
  const lines: string[] = [];
  for (const rule of WITNESS_GATE_RULES) {
    for (const m of text.matchAll(rule.pattern)) {
      if (!rule.confirm || rule.confirm(text, m)) {
        const line = text.slice(0, m.index ?? 0).split('\n').length;
        lines.push(`${rule.id}@L${line}`);
      }
    }
  }
  if (whole || lines.length) { total++; console.log(file, whole?.ruleId ?? '-', lines.join(' ')); }
}
console.log('scanned', files.length, 'files; hit files', total);
