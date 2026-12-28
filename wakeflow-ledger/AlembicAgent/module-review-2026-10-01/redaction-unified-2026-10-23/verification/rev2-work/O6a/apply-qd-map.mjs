// 预览用：把 rev2 各分段中的旧 Q 编号与临时编号按 qd-map.json 一次性替换，输出到本目录 preview/，不改原分段。
import fs from 'node:fs'; import path from 'node:path';
const [segDir, outDir] = process.argv.slice(2);
const map = JSON.parse(fs.readFileSync(new URL('./qd-map.json', import.meta.url), 'utf8'));
const pairs = Object.entries(map).filter(([k]) => !k.startsWith('_'));
const re = new RegExp('\\b(' + pairs.map(([k]) => k.replace(/-/g, '\\-')).sort((a, b) => b.length - a.length).join('|') + ')(?![0-9a-z])', 'g');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(segDir).filter((x) => /^seg-.*\.md$/.test(x))) {
  if (['seg-S13.md', 'seg-SAPP.md'].includes(f)) { continue; } // 第 13 节与附录 E 有意保留旧编号对照
  const src = fs.readFileSync(path.join(segDir, f), 'utf8'); let n = 0;
  const out = src.replace(re, (m) => { n++; return map[m]; });
  const tmp = out.match(/NEW-O[0-9a-z]+-[A-Za-z]*[0-9]+/g) || [];
  fs.writeFileSync(path.join(outDir, f), out);
  console.log(`${f}\treplaced=${n}\tresidualTempIds=${[...new Set(tmp)].join(',')}`);
}
