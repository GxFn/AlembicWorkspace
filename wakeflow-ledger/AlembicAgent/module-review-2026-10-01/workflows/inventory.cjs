const fs = require('fs');
const L = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01';
const layers = ['L1-shared','L2-ai','L3-tools-contract','L4-tools-runtime','L5-agent-execution','L6-agent-context-memory','L7-agent-evidence-production','L8-agent-entry-and-root'];
const sevRank = { critical: 4, high: 3, medium: 2, low: 1 };
const num = (id) => parseInt((String(id).match(/P0*(\d+)/) || [])[1], 10);
const key = (layer, id) => `${layer.slice(0, 2)}-P${num(id)}`;
const done = new Set(['L1-P1','L1-P3','L1-P4','L1-P6','L1-P8','L4-P31','L2-P1','L2-P5','L2-P7','L2-P17','L2-P19','L2-P9','L3-P3']);
const inProgress = new Set(['L2-P2','L3-P1']);
const closedByDecision = new Set(['L1-P5','L7-P28']);
const remainingDirect = JSON.parse(fs.readFileSync(`${L}/workflows/remaining-direct-agent-layers.json`, 'utf8')).map((p) => key(p.layer, p.id));
const pkgs = [];
for (const layer of layers) {
  const j = JSON.parse(fs.readFileSync(`${L}/layers/${layer}.json`, 'utf8'));
  const dj = JSON.parse(fs.readFileSync(`${L}/layers/${layer}-decisions.json`, 'utf8'));
  const decisions = new Map((dj.decisions || []).map((d) => [num(d.packageId), d]));
  const issues = new Map((j.confirmedIssues || []).map((i) => [i.id, i]));
  for (const p of j.fixPackages || []) {
    const k = key(layer, p.id);
    const sevs = (p.issueIds || []).map((i) => issues.get(i)?.severity || 'low');
    const maxSev = sevs.sort((a, b) => sevRank[b] - sevRank[a])[0] || 'low';
    const d = decisions.get(num(p.id));
    let status;
    if (done.has(k)) status = 'done';
    else if (inProgress.has(k)) status = 'in-progress';
    else if (closedByDecision.has(k)) status = 'closed';
    else if (!p.needsDecision) status = 'direct';
    else if (d && d.agentSideImplementableNow === false) status = 'decision-no-agent-work';
    else if (d && d.category === 'cross-repo') status = 'cross-repo-agent-part';
    else status = 'decision-approved';
    pkgs.push({ key: k, layer, id: p.id, order: p.order, title: p.title, maxSev, behaviorChange: p.behaviorChange, needsDecision: p.needsDecision, category: d?.category || (p.needsDecision ? '?' : 'direct'), dependsOn: d?.dependsOn || '', agentSideNow: d?.agentSideImplementableNow, files: p.files || [], issueIds: p.issueIds || [], status, inRemainingDirectList: remainingDirect.includes(k) });
  }
}
fs.writeFileSync(`${process.argv[2]}/inventory.json`, JSON.stringify(pkgs, null, 1));
// summary
const by = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
console.log('total packages', pkgs.length);
console.log('by status', by(pkgs, (p) => p.status));
console.log('by status x maxSev', JSON.stringify(by(pkgs, (p) => p.status + '/' + p.maxSev)));
console.log('direct remaining per layer', JSON.stringify(by(pkgs.filter((p) => p.status === 'direct'), (p) => p.layer.slice(0, 2))));
const direct = pkgs.filter((p) => p.status === 'direct');
const listed = new Set(remainingDirect);
console.log('direct L5-L8 not in remaining list:', direct.filter((p) => !listed.has(p.key) && /^L[5-8]/.test(p.key)).map((p) => p.key).join(' ') || 'none');
console.log('remaining list not direct:', remainingDirect.filter((k) => !direct.some((p) => p.key === k)).join(' ') || 'none');
console.log('direct L1-L4 (wave A leftovers):', direct.filter((p) => /^L[1-4]/.test(p.key)).map((p) => `${p.key}(${p.maxSev[0]})`).join(' '));
console.log('decision-approved by category', JSON.stringify(by(pkgs.filter((p) => p.status === 'decision-approved'), (p) => p.category)));
console.log('decision-approved depending on global items', pkgs.filter((p) => p.status === 'decision-approved' && /[①②③④⑤⑥]/.test(p.dependsOn)).map((p) => p.key + '[' + p.dependsOn.replace(/[^①②③④⑤⑥]/g, '') + ']').join(' '));
console.log('no-agent-work:', pkgs.filter((p) => p.status === 'decision-no-agent-work').map((p) => p.key).join(' '));
console.log('cross-repo agent-part:', pkgs.filter((p) => p.status === 'cross-repo-agent-part').map((p) => `${p.key}(${p.maxSev[0]})`).join(' '));
console.log('high remaining:', pkgs.filter((p) => p.status !== 'done' && p.status !== 'closed' && p.maxSev === 'high').map((p) => `${p.key}[${p.status}]`).join(' '));
// file hotspots among remaining
const rem = pkgs.filter((p) => !['done', 'closed', 'decision-no-agent-work'].includes(p.status));
const fileMap = {};
for (const p of rem) for (const f of p.files) (fileMap[f] = fileMap[f] || []).push(p.key);
const hot = Object.entries(fileMap).filter(([, v]) => v.length >= 4).sort((a, b) => b[1].length - a[1].length);
console.log('files touched by >=4 remaining packages:'); for (const [f, v] of hot) console.log(' ', v.length, f, v.join(','));
console.log('remaining with behaviorChange none:', rem.filter((p) => p.behaviorChange === 'none').length, 'of', rem.length);
// detailed listing for the plan document
const order = { high: 0, medium: 1, low: 2 };
const lines = [];
for (const st of ['in-progress', 'direct', 'decision-approved', 'cross-repo-agent-part', 'decision-no-agent-work']) {
  const rows = pkgs.filter((p) => p.status === st).sort((a, b) => a.layer.localeCompare(b.layer) || order[a.maxSev] - order[b.maxSev] || a.order - b.order);
  lines.push(`\n## ${st} (${rows.length})`);
  for (const p of rows) lines.push(`${p.key}\t${p.maxSev}\t${p.category}\t${p.behaviorChange}\tdeps=${p.dependsOn || '-'}\t${p.title}`);
}
fs.writeFileSync(`${process.argv[2]}/inventory-listing.txt`, lines.join('\n'));
console.log('listing written');
