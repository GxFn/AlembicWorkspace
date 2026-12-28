// 审计日志监听：只报非 sound 的审计、确认或分歧的主张（两票齐后）、以及智能体失败；启动时跳过已有内容。
const fs = require('fs');
const file = process.argv[2];
let offset = 0; let rest = ''; const label = {}; const votes = {};
const strip = (s) => String(s).replace(/\/Users\/gaoxuefeng\/Documents\/AlembicWorkspace\/(AlembicAgent\/)?/g, '');
function handle(line, quiet) {
  let e; try { e = JSON.parse(line); } catch { return; }
  if (e.type === 'started') { label[e.key] = e.label; return; }
  const l = label[e.key] || '';
  if (e.type === 'failed') { if (!quiet) { process.stdout.write(`[audit] agent failed: ${l.slice(0, 80)}\n`); } return; }
  if (e.type !== 'result' || !e.result) { return; }
  if (l.startsWith('audit ')) { if (!quiet && e.result.verdict !== 'sound') { process.stdout.write(`[audit] ${l}: ${e.result.verdict} — ${e.result.issues.map((i) => i.severity).join(',')}\n`); } return; }
  if (l.startsWith('refute ')) { (votes[l] = votes[l] || []).push(e.result.refuted); const v = votes[l]; if (v.length === 2 && !quiet) { const res = v.every((x) => !x) ? 'CONFIRMED' : v.every((x) => x) ? 'refuted' : 'split'; if (res !== 'refuted') { process.stdout.write(`[audit] ${res}: ${strip(l).slice(7, 150)}\n`); } } }
}
function poll(quiet) {
  let st; try { st = fs.statSync(file); } catch { return; }
  if (st.size <= offset) { return; }
  const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(st.size - offset); fs.readSync(fd, buf, 0, buf.length, offset); fs.closeSync(fd); offset = st.size;
  const parts = (rest + buf.toString('utf8')).split('\n'); rest = parts.pop();
  for (const p of parts) { if (p.trim()) { handle(p, quiet); } }
}
poll(true); setInterval(() => poll(false), 2000);
