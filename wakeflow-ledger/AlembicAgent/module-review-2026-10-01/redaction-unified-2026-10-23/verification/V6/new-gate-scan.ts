// V6 只读核查：按设计 §3.4.1 表格近似出 RU-8/RU-13 新闸门的“完整形态 + 闸门左边界”参数，
// 扫描 src/ test/ scripts/ 源码，估计投影守卫切换新闸门（G5）后的命中面。只打印规则、文件、行号与前缀。
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const repo = new URL('../../../', import.meta.url).pathname;
const files = execFileSync('git', ['ls-files', 'src', 'test', 'scripts'], { cwd: repo, encoding: 'utf8' })
  .split('\n')
  .filter((f) => /\.(ts|tsx|mts|js|mjs)$/.test(f));

const L = String.raw`(?:(?<![A-Za-z0-9_-])|(?<=\\[nrt])|(?<=\\u[0-9A-Fa-f]{4}))`;
const R = '(?![A-Za-z0-9_-])';
const b = (s: string) => new RegExp(`${L}${s}${R}`, 'g');

const rules: Record<string, { re: RegExp; gate: string }> = {
  'fmt.openai-key(gate 待定)': { re: b('sk-[A-Za-z0-9_-]{12,}'), gate: '待定' },
  'fmt.anthropic-key': { re: b('sk-ant-[A-Za-z0-9_-]{32,255}'), gate: '是' },
  'fmt.google-api-key(≥20)': { re: b('AIza[0-9A-Za-z_-]{20,}'), gate: '是' },
  'fmt.github-token(36-255)': { re: b('gh[pousr]_[A-Za-z0-9]{36,255}'), gate: '是' },
  'fmt.github-fine-grained-pat(50-255)': { re: b('github_pat_[A-Za-z0-9_]{50,255}'), gate: '是' },
  'fmt.gitlab-pat': { re: b('glpat-[A-Za-z0-9_-]{20,255}'), gate: '是' },
  'fmt.stripe-secret-key': { re: b('[sr]k_(?:live|test)_[A-Za-z0-9]{16,255}'), gate: '是' },
  'fmt.npm-token(36-255)': { re: b('npm_[A-Za-z0-9]{36,255}'), gate: '是' },
  'fmt.aws-access-key-id(gate 待定)': { re: b('(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}'), gate: '待定' },
};

const perRule: Record<string, Set<string>> = {};
const perFile: Record<string, string[]> = {};
for (const file of files) {
  const text = readFileSync(repo + file, 'utf8');
  for (const [id, { re }] of Object.entries(rules)) {
    for (const m of text.matchAll(re)) {
      (perRule[id] ??= new Set()).add(file);
      const line = text.slice(0, m.index ?? 0).split('\n').length;
      (perFile[file] ??= []).push(`${id}@L${line}:${m[0].slice(0, 8)}…${/SYNTH/.test(m[0]) ? '[SYNTH]' : '[无SYNTH]'}`);
    }
  }
}
for (const [id, set] of Object.entries(perRule)) {
  console.log(`${id}: ${set.size} 个文件`);
}
console.log('---');
for (const [file, hits] of Object.entries(perFile).sort()) {
  console.log(`${file} (${hits.length}) ${hits.slice(0, 3).join(' ')}`);
}
