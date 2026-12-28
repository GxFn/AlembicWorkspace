// V6 只读核查：用现行见证闸门规则扫描 src/ test/ scripts/ 下的源码，列出每个文件每条规则的确认命中数。
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { WITNESS_GATE_RULES } from '../../../src/agent/evidence/witnessGate.ts';

const repo = new URL('../../../', import.meta.url).pathname;
const files = execFileSync('git', ['ls-files', 'src', 'test', 'scripts'], { cwd: repo, encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.(ts|tsx|mts|js|mjs)$/.test(f));

const results: Record<string, Record<string, { count: number; synthetic: number; samples: string[] }>> = {};
for (const file of files) {
  const text = readFileSync(repo + file, 'utf8');
  for (const rule of WITNESS_GATE_RULES) {
    for (const match of text.matchAll(rule.pattern)) {
      if (!rule.confirm || rule.confirm(text, match)) {
        const r = (results[file] ??= {});
        const e = (r[rule.id] ??= { count: 0, synthetic: 0, samples: [] });
        e.count += 1;
        const idx = match.index ?? 0;
        const window = text.slice(idx, idx + 200);
        if (/SYNTH/.test(match[0]) || (rule.kind === 'pem-private-key' && /SYNTH/.test(window))) {
          e.synthetic += 1;
        }
        if (e.samples.length < 2) {
          const line = text.slice(0, idx).split('\n').length;
          // 只打印行号与匹配的前 12 个字符，不打印正文。
          e.samples.push(`L${line}:${match[0].slice(0, 12)}…(len ${match[0].length})`);
        }
      }
    }
  }
}
console.log(`scanned ${files.length} files`);
for (const [file, rules] of Object.entries(results).sort()) {
  console.log(file);
  for (const [id, e] of Object.entries(rules)) {
    console.log(`  ${id}: ${e.count} (含SYNTH ${e.synthetic}) ${e.samples.join(' ')}`);
  }
}
