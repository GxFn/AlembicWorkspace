export const meta = {
  name: 'audit-landed-commits',
  description: 'Adversarial read-only audit of fix-package commits already on main: root-cause fixed, rules, tests, scope; defects refuted by independent skeptics',
  phases: [
    { title: 'Audit', detail: 'one read-only auditor per landed commit, HEAD snapshot tests, throttled to 3' },
    { title: 'Refute', detail: 'two independent skeptics per reported defect' },
  ],
}

const REPO = '<workspace>/AlembicAgent'
const LEDGER = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01'
const commits = args.commits
const LIMIT = args.limit || 3

const AUDIT = { type: 'object', properties: { verdict: { type: 'string', enum: ['sound', 'defect', 'scope-drift', 'inconclusive'] }, issues: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['high', 'medium', 'low'] }, file: { type: 'string' }, claim: { type: 'string' }, evidence: { type: 'string' } }, required: ['severity', 'file', 'claim', 'evidence'] } }, testedCommands: { type: 'string' }, summary: { type: 'string' } }, required: ['verdict', 'issues', 'testedCommands', 'summary'] }
const VERDICT = { type: 'object', properties: { refuted: { type: 'boolean' }, reasoning: { type: 'string' } }, required: ['refuted', 'reasoning'] }

const auditPrompt = (c) => `你是独立审计者，对 AlembicAgent 仓库 ${REPO} 已经落在 main 上的提交 ${c.hash}（审阅修复包 ${c.key}：${c.title}）做对抗式复核。实施者和复查者都不是你；你的任务是设法证明这个提交没有真正修好问题、违反了规则、测试是自证式的、或越出了范围。找不到问题也是合法结论，但必须给出你试过什么。
只读：禁止修改任何文件，禁止任何 git 写操作（add/commit/stash/checkout/reset），禁止 npm run build/check/smoke。工作树里有其他包的在途改动，不要把它们算在本提交头上。
材料：git -C ${REPO} show ${c.hash}；包描述在 ${LEDGER}/layers/${c.layer}.json 的 fixPackages（id=${c.id}）与 confirmedIssues（${c.issueIds.join(', ')}），决策推荐在 ${LEDGER}/layers/${c.layer}-decisions.json（packageId=${c.id}，若存在），Markdown 报告 ${LEDGER}/layers/${c.layer}.md。
检查项：1）confirmedIssues 的 rootCause 是否被真正消除，还是只改了表面或某个分支；试着构造提交后仍能复现原问题的输入。2）仓库规则：catch (err: unknown) 与类型守卫、禁止 as any、只 throw Error、花括号、非显而易见逻辑的简体中文注释、每个 fallback/降级/跳过/重试/取消/错误归类路径都有日志或诊断。3）测试：新测试在提交前的代码上会不会失败（用 git -C ${REPO} show ${c.hash}^:<path> 对比旧实现推理，或在临时目录检出 ${c.hash}^ 的源码加新测试文件运行）；断言是否只是复述实现。4）范围：是否改了不属于本包的行为、公开导出名或种类。5）回归：在 HEAD 快照里运行本提交触及的测试文件：在 ${REPO} 下 zsh tmp/tools/snapshot-check.sh quick -- <测试文件...>（不传源码文件就是纯 HEAD）。
返回 verdict（sound | defect | scope-drift | inconclusive）、issues（每条含 severity、file、claim、evidence，evidence 要有可复现的命令或行号）、testedCommands、summary（中文）。只有能举证的才算 defect；猜测写进 summary。`

const refutePrompt = (c, issue, lens) => `你是怀疑者，任务是推翻下面这条对提交 ${c.hash}（${c.key} ${c.title}）的缺陷主张。视角：${lens}。仓库 ${REPO}，只读，禁止修改文件与 git 写操作，禁止 npm run build/check/smoke。
主张：${issue.claim}
证据：${issue.evidence}
文件：${issue.file}
自己验证：读 git -C ${REPO} show ${c.hash} 与相关源码，必要时在 ${REPO} 下用 zsh tmp/tools/snapshot-check.sh quick -- <测试文件> 跑 HEAD 快照测试，或写一个一次性脚本放在 ${REPO}/tmp/ 下运行（tmp 被 git 忽略，用后删除）。
不确定时默认 refuted=true。返回 refuted（布尔）与 reasoning（中文，写明你实际验证了什么）。`

let active = 0
const waiters = []
const acquire = () => new Promise((resolve) => { if (active < LIMIT) { active += 1; resolve() } else { waiters.push(resolve) } })
const release = () => { const next = waiters.shift(); if (next) { next() } else { active -= 1 } }

const audited = await Promise.all(commits.map(async (c) => {
  await acquire()
  try {
    const r = await agent(auditPrompt(c), { label: `audit ${c.key} ${c.hash}`, phase: 'Audit', schema: AUDIT })
    return { c, r }
  } finally { release() }
}))

const defects = []
for (const { c, r } of audited) {
  if (!r) { log(`${c.key}: auditor died`); continue }
  log(`${c.key} ${c.hash}: ${r.verdict} (${r.issues.length} issue(s))`)
  for (const issue of r.issues) { if (r.verdict !== 'sound' || issue.severity !== 'low') { defects.push({ c, issue }) } }
}

const confirmed = []
const refutedList = []
for (const d of defects) {
  await acquire()
  try {
    const votes = await Promise.all(['调用链追踪：这个主张在真实调用路径上成立吗', '复现：能否实际触发主张描述的错误行为'].map((lens) => agent(refutePrompt(d.c, d.issue, lens), { label: `refute ${d.c.key}: ${d.issue.claim.slice(0, 40)}`, phase: 'Refute', schema: VERDICT })))
    const alive = votes.filter(Boolean)
    const survives = alive.length > 0 && alive.every((v) => !v.refuted)
    const entry = { commit: d.c.hash, key: d.c.key, severity: d.issue.severity, file: d.issue.file, claim: d.issue.claim, evidence: d.issue.evidence, votes: alive.map((v) => ({ refuted: v.refuted, reasoning: v.reasoning })) }
    if (survives) { confirmed.push(entry) } else { refutedList.push(entry) }
  } finally { release() }
}

return {
  audits: audited.filter((x) => x.r).map(({ c, r }) => ({ key: c.key, commit: c.hash, verdict: r.verdict, summary: r.summary, tested: r.testedCommands, issues: r.issues })),
  confirmedDefects: confirmed,
  refutedClaims: refutedList,
}