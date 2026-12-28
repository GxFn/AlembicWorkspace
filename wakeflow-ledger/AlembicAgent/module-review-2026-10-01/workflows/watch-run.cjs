// 修复运行日志监听：只报提交结果、复查驳回、非 implemented 的实施结果、撤回与失败。
// 已报告到的位置存进状态文件（按日志路径区分）：监视器到期重挂时从上次位置接着报，不漏空档里的事件；
// 没有状态文件时（第一次监视某个运行）与旧行为相同，跳过已有内容。
const fs = require('fs');
const path = require('path');
const file = process.argv[2]; const tag = process.argv[3] || '';
const stateFile = path.join(__dirname, 'watch-state', Buffer.from(file).toString('base64url').slice(-80) + '.json');
let reported = -1;
try { reported = JSON.parse(fs.readFileSync(stateFile, 'utf8')).offset; } catch { reported = -1; }
let offset = 0; const label = {};
const strip = (s) => String(s).replace(/<workspace>\/(AlembicAgent\/)?/g, '');
const out = (s) => process.stdout.write(`${tag}${s}\n`);
function handle(line, quiet) {
  let e; try { e = JSON.parse(line); } catch { return; }
  if (e.type === 'started') { label[e.key] = e.label; return; }
  if (quiet) { return; }
  if (e.type === 'failed') { out(`failed: ${label[e.key] || e.key}`); return; }
  if (e.type !== 'result') { return; }
  const l = label[e.key] || '?'; const r = e.result || {};
  if (/ commit/.test(l)) { out(`${l}: ${r.status} ${r.hash || ''} ${r.status === 'committed' || r.status === 'already-committed' ? '' : strip(r.failures || r.summary || '').slice(0, 300)}`); return; }
  if (/ revert/.test(l)) { out(`${l}: done=${r.done} ${strip(r.summary || '').slice(0, 200)}`); return; }
  if (/review/.test(l)) { if (r.approved === false) { out(`${l}: approved=false ${strip(JSON.stringify(r.blockingIssues || [])).slice(0, 400)}`); } return; }
  if (r.status && r.status !== 'implemented') { out(`${l}: ${r.status} ${strip(r.summary || '').slice(0, 300)}`); }
}
const saveState = () => { try { fs.mkdirSync(path.dirname(stateFile), { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify({ offset })); } catch { /* 状态只用于去重，写失败不影响监视 */ } };
function poll(first) {
  let st; try { st = fs.statSync(file); } catch { return; }
  if (st.size <= offset) { return; }
  const fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(st.size - offset); fs.readSync(fd, buf, 0, buf.length, offset); fs.closeSync(fd);
  const text = buf.toString('utf8'); const lastNl = text.lastIndexOf('\n');
  if (lastNl < 0) { return; }
  // 只处理完整的行；末尾未写完的半行留到下次重读。
  let pos = offset;
  for (const p of text.slice(0, lastNl).split('\n')) {
    const lineEnd = pos + Buffer.byteLength(p, 'utf8') + 1;
    const quiet = first && (reported < 0 || lineEnd <= reported);
    if (p.trim()) { handle(p, quiet); }
    pos = lineEnd;
  }
  offset = pos; saveState();
}
poll(true); setInterval(() => poll(false), 2000);
