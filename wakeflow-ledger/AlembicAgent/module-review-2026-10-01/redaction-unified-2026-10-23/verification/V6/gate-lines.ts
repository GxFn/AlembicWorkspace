// 列出现行见证闸门在每个命中文件里的全部命中行号（不打印正文）。
import { readFileSync } from 'node:fs';
import { WITNESS_GATE_RULES } from '../../../src/agent/evidence/witnessGate.ts';
const repo = new URL('../../../', import.meta.url).pathname;
for (const file of process.argv.slice(2)) {
  const text = readFileSync(repo + file, 'utf8');
  const lines: number[] = [];
  for (const rule of WITNESS_GATE_RULES) {
    for (const m of text.matchAll(rule.pattern)) {
      if (!rule.confirm || rule.confirm(text, m)) {
        lines.push(text.slice(0, m.index ?? 0).split('\n').length);
      }
    }
  }
  console.log(file, lines.join(','));
}
