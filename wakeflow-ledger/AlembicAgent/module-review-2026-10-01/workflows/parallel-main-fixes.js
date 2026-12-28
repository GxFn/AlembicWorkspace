// 注意：本脚本的调度顺序由 Promise.race 决定，不可复现；不要用 resumeFromRunId 续跑（缓存按调用顺序前缀命中，分叉后会把已提交的包重新实施一遍），中断后改用只含剩余包的新运行。
export const meta = {
  name: 'agent-parallel-main-fixes-run9',
  description: 'Implement reviewed fix packages in parallel on main with per-package file locks: RED test, fix, independent review, snapshot validation, serialized commit',
  whenToUse: 'Apply reviewed AlembicAgent fix packages concurrently in the main checkout without worktrees',
  phases: [
    { title: 'Implement', detail: 'one implementer per package; declared files locked per package; up to 4 concurrent' },
    { title: 'Review', detail: 'independent reviewer per package; up to 2 feedback rounds' },
    { title: 'Commit', detail: 'serialized gate: snapshot of HEAD + package files, full validation, commit only those files' },
  ],
}

// 内嵌参数（run9：第三轮审计补修 28 个包，C026 待用户决定未纳入）。
const EMBEDDED_ARGS = {"packages":[],"maxRunning":3}
const RUN_ARGS = (args && args.packages) ? args : EMBEDDED_ARGS

const REPO = '<workspace>/AlembicAgent'
const LEDGER = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01'
const MAX_RUNNING = RUN_ARGS.maxRunning || 4
const inRepo = (f) => /^(src|test|config|scripts|docs)\//.test(f) && /^[\x20-\x7e]+$/.test(f)
const packages = RUN_ARGS.packages.map((p) => ({ ...p, files: [...new Set([...p.files.filter(inRepo), ...((p.preLock || []).filter(inRepo))])], deps: p.deps || [], requeues: 0 }))

const RULES = `
仓库：${REPO}（AlembicAgent，main 主线）。你直接在主检出工作；同一检出里还有其他智能体在并行修改【其他包】的文件。并行安全靠下面的约束保证，违反会污染别人的提交：
1. 只能修改本包的文件集（下面列出），以及你新建的测试文件（命名 test/<模块>-<主题>.test.ts，必须在返回里列出）。需要修改列表之外的已有文件时，先运行 git -C ${REPO} status --porcelain -- <文件>：如果已显示为改动（别人在途），立刻停止并返回 status=needs-files，把文件列进 extraFilesNeeded；如果干净，可以修改，但必须列进 filesChanged。
2. 禁止任何 git 写操作（add、commit、stash、checkout、reset、clean、rebase、restore）；禁止 npm run build、check、check:ci、smoke:*、release:*、eval:*（它们会重建宿主正在使用的 dist/）；禁止修改 ../Alembic、../AlembicCore、../AlembicPlugin 或任何相邻仓库。
3. 验证：内环可以直接 npx vitest run <测试文件>。交付前必须在 ${REPO} 下运行 zsh tmp/tools/snapshot-check.sh quick <本包全部文件...> -- <本包测试文件...>：它把 HEAD 加本包文件物化到临时目录跑 tsc 与所列测试，不受别人在途改动影响，以其输出 "### SNAPSHOT RESULT: PASS" 为准。主检出里直接跑 tsc 若只报别人文件的错误，不是你的问题。
4. 代码规则：catch (err: unknown) 加类型守卫；禁止 as any；只 throw Error 实例；if/else/for/while 必须花括号；非显而易见的逻辑写简体中文注释（解释边界、权限、状态机、分叉与降级原因）；任何 fallback、降级、跳过、短路、重试、取消、错误归类路径都要打足够明确的日志或诊断事件（看得出触发条件、选择路径、关键输入、结果状态）；工具、权限、schema、adapter、执行循环的改动必须有单元测试，涉及真实执行的要覆盖成功、失败、取消、超时、权限拒绝、部分结果中适用的场景；不得改变公开导出的名字和种类（签名检查固定为 15 个出口、415 个绑定）；不把 API key、token、绝对路径写进代码或 fixture。
5. 范围：只处理本包列出的 issueIds。决策包只实施 decision.agentSidePart 与 recommendation 中“现在可做”的部分；依赖全局事项①到⑥的删除、类型收窄、归属迁移部分不做；不新增公开字段。发现本包之外的问题只写进 notes，不顺手修。
6. 引擎可能重试智能体：如果工作树里本包文件已有与本包描述一致的半成品，接手继续完成，不要把它当成来源不明的改动。
7. 你最后输出的内容就是返回值，按给定 schema 返回结构化数据，不要写给人看的总结。`

const pkgContext = (p) => `包 ${p.key}：${p.title}（严重度 ${p.severity}，类别 ${p.category}，行为变化 ${p.behaviorChange}）
本包文件集：${p.files.join(', ')}
问题 id：${p.issueIds.join(', ')}
完整描述：${LEDGER}/layers/${p.layer}.json 的 fixPackages（id=${p.id}：approach、tests、risk）与 confirmedIssues（id 为上面的问题 id：rootCause、fix、files、findingIds）；Markdown 报告 ${LEDGER}/layers/${p.layer}.md；逐文件审阅记录 ${LEDGER}/units/*.json；核实投票 ${LEDGER}/verify/<findingId>--*.json。
${p.decision ? `决策（用户已按推荐批准）：recommendation=${p.decision.recommendation}
agentSidePart=${p.decision.agentSidePart}
dependsOn=${p.decision.dependsOn}
完整决策记录：${LEDGER}/layers/${p.layer}-decisions.json（packageId=${p.id}）` : '直接实施包（不需要决定）。'}
${p.note ? `额外说明（优先级最高）：${p.note}` : ''}`

const implementPrompt = (p, round, feedback) => `你是 AlembicAgent 仓库的实施者，负责修复包 ${p.key}。${round === 0 ? '' : `
这是返工轮次。上一轮的阻塞意见：
${feedback}`}
${pkgContext(p)}
${RULES}
步骤：读完描述、相关源码与现有测试；先写失败测试（RED）并运行确认它失败；再实现修复直到 GREEN；按规则 3 做快照验证；自审（按严重度：正确性、范围、规则、测试）。
返回字段：status（implemented | needs-files | blocked | needs-review）、summary（中文：改了什么、为什么）、filesChanged（相对路径，含新建文件）、testsAdded（测试名）、redEvidence（失败测试在修复前的失败输出摘要）、validation（运行过的命令与结果）、extraFilesNeeded（needs-files 时）、notes（范围外发现、风险、下游接入建议）。blocked 或 needs-review 时写清缺什么、为什么不能在本包边界内完成。`

const reviewPrompt = (p, impl) => `你是独立复查者，复查包 ${p.key} 的实施。实施者不是你，不要相信它的描述，自己读 diff 和代码。
${pkgContext(p)}
实施者返回：${JSON.stringify(impl)}
看 diff：git -C ${REPO} diff -- ${impl.filesChanged.join(' ')}（新建文件直接读）。只读操作：禁止任何 git 写操作、禁止修改文件、禁止 npm run build/check/smoke。
验证 RED：在 ${REPO} 下运行 zsh tmp/tools/snapshot-check.sh quick <只列本包的测试文件> -- <本包测试文件>，HEAD 源码加新测试应当 FAIL；再验证 GREEN：zsh tmp/tools/snapshot-check.sh quick <本包全部文件> -- <本包测试文件> 应当 PASS。
复查维度（只有阻塞项才算不通过）：是否真的修了 confirmedIssues 的根因而不是表面；是否越出本包范围或改了公开导出；是否违反仓库代码规则（catch unknown、as any、Error、花括号、中文注释、分叉路径日志）；测试是否覆盖适用场景且不是自证式；决策包是否只做了批准的部分；有没有行为回退或新缺陷。
返回：approved（布尔）、blockingIssues（数组，每条写文件、位置、问题、期望）、nonBlocking（数组）、summary。`

const commitPrompt = (p, impl, others) => `你是提交把关者，负责把包 ${p.key} 的改动提交到 main。仓库 ${REPO}，所有命令在该目录下运行。
本包文件：${impl.filesChanged.join(' ')}
实施摘要：${impl.summary}
实施者 notes（含建议提交说明与可见行为变化，必须写进提交正文）：${impl.notes || '无'}
其他包当前在途的文件（不属于本包，绝不加入提交）：${others.join(' ') || '无'}
步骤：
1. git log -80 --format=%B | grep -F "审阅包 ${p.key}。"：已有提交就返回 status=already-committed 并给出 hash（git log -80 --format='%h %s%n%b' | grep -B3 -F "审阅包 ${p.key}。"）。
2. 运行 zsh tmp/tools/snapshot-check.sh full ${impl.filesChanged.join(' ')}（约 1 到 2 分钟）。它把 HEAD 加本包文件物化到临时目录跑 tsc、biome、全部 lint、validation floor、公开面签名与导入 smoke、全量 vitest；已知的 better-sqlite3 环境失败会被自动归类，不算失败。结果不是 "### SNAPSHOT RESULT: PASS" 就返回 status=validation-failed，把失败段落原文放进 failures，不要自己修。
3. PASS 后 git status --porcelain：本包之外、也不在上面在途列表里的改动写进 notes（可能是别的窗口的工作），不要动它们。然后按下面顺序提交（可能有另一个工作流在同时提交，必须用目录锁互斥，并且只按路径提交）：
   a. 获取跨工作流提交锁：until mkdir .git/alembic-agent-commit.lock 2>/dev/null; do sleep 3; done（锁目录超过 15 分钟仍在，视为残留，可 rmdir 后重试，并写进 notes）。
   b. git add -- ${impl.filesChanged.join(' ')}
   c. git commit -m "<type>(<scope>): <subject>" -m "<正文：根因与改法；随后单独一段“可见行为变化：”逐条照抄实施者给出的可见行为变化与“不变的部分”（实施摘要与 notes 里的建议提交说明优先，不得删减或改写成更笼统的说法）；包说明要求写明台账哈希影响、stale 比例、storeConfigHash 处理的，也照写。正文用多个 -m 段落，不限行数>" -m "审阅包 ${p.key}。" -- ${impl.filesChanged.join(' ')}（末尾的路径参数是必须的：它让提交只包含本包路径，暂存区里别人的文件不会被带走）。type 用 fix、feat、refactor、test、chore；scope 用 ai、tools、agent、shared、evidence、memory、production 等既有习惯；subject 用英文小写祈使句；不加任何署名或生成工具署名行。
   d. 无论成功失败都执行 rmdir .git/alembic-agent-commit.lock 释放锁。
4. git show --stat --format=%h HEAD 确认只包含本包文件（若混入了不属于本包的文件，返回 status=conflict 并在 notes 列出混入的文件）；返回 status=committed、hash、summary。如果 add 或 commit 因 index.lock 失败，等 10 秒重试一次。
禁止 git stash、checkout、reset、clean；禁止 npm run build、check、smoke。`

const shq = (f) => "'" + String(f).replace(/'/g, "'\\''") + "'"
const revertPrompt = (p, files, reason) => {
  const list = files.map(shq).join(' ')
  const base = `tmp/review-patches/${p.key}`
  return `包 ${p.key} 未通过（${reason}），先完整保存它的改动，验证无误后再撤回。仓库 ${REPO}。只能逐字运行下面的命令（文件清单已经内联，不要改写成循环或变量，zsh 不会按空格拆分变量）：
1. cd ${REPO} && mkdir -p tmp/review-patches
2. git diff --binary -- ${list} > ${base}.patch
3. git ls-files --others --exclude-standard -- ${list} > ${base}.newfiles
4. 如果 ${base}.newfiles 非空：tar -cf ${base}-new.tar -T ${base}.newfiles
5. 校验（必须全部成立，否则立刻停止，不做任何撤回，返回 done=false 并写明哪项不成立）：
   a. git diff --name-only -- ${list} | wc -l 的数值等于 grep -c '^diff --git' ${base}.patch 的数值；
   b. git apply --check -R ${base}.patch 成功；
   c. 若 newfiles 非空，tar -tf ${base}-new.tar | wc -l 等于 newfiles 的行数。
6. 校验通过后：git checkout -- 后面跟 git diff --name-only -- ${list} 列出的已跟踪文件（逐个写出）；对 newfiles 里的每个文件逐个 rm。
不要碰任何其他文件；禁止 stash、reset、clean。返回 done（布尔）与 summary（含补丁文件名、已跟踪文件数、新文件数）。`
}

const IMPL = { type: 'object', properties: { status: { type: 'string', enum: ['implemented', 'needs-files', 'blocked', 'needs-review'] }, summary: { type: 'string' }, filesChanged: { type: 'array', items: { type: 'string' } }, testsAdded: { type: 'array', items: { type: 'string' } }, redEvidence: { type: 'string' }, validation: { type: 'string' }, extraFilesNeeded: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } }, required: ['status', 'summary', 'filesChanged', 'testsAdded', 'validation'] }
const REVIEW = { type: 'object', properties: { approved: { type: 'boolean' }, blockingIssues: { type: 'array', items: { type: 'string' } }, nonBlocking: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }, required: ['approved', 'blockingIssues', 'summary'] }
const COMMIT = { type: 'object', properties: { status: { type: 'string', enum: ['committed', 'validation-failed', 'already-committed', 'conflict'] }, hash: { type: 'string' }, failures: { type: 'string' }, notes: { type: 'string' }, summary: { type: 'string' } }, required: ['status', 'summary'] }
const REVERT = { type: 'object', properties: { done: { type: 'boolean' }, summary: { type: 'string' } }, required: ['done', 'summary'] }

const locks = new Map()
const lockFiles = (p, files) => { for (const f of files) { if (!locks.has(f)) { locks.set(f, p.key) } } }
const unlockAll = (p) => { for (const [f, k] of [...locks.entries()]) { if (k === p.key) { locks.delete(f) } } }
const othersInFlight = (key) => [...locks.entries()].filter(([, k]) => k !== key).map(([f]) => f)
const filesOf = (p, impl) => [...new Set([...p.files, ...((impl && impl.filesChanged) || []).filter(inRepo)])]

let commitChain = Promise.resolve()
const serialized = (fn) => { const run = commitChain.then(fn, fn); commitChain = run.then(() => {}, () => {}); return run }

async function revert(p, files, reason) {
  const r = await serialized(() => agent(revertPrompt(p, files, reason), { label: `${p.key} revert`, phase: 'Commit', schema: REVERT, effort: 'low' }))
  return r
}

async function runPackage(p, addLocks) {
  const result = { key: p.key, title: p.title, severity: p.severity, status: 'unknown', hash: null, notes: [] }
  let impl = await agent(implementPrompt(p, 0, ''), { label: `${p.key} implement`, phase: 'Implement', schema: IMPL })
  if (!impl) { impl = await agent(implementPrompt(p, 0, ''), { label: `${p.key} implement (retry)`, phase: 'Implement', schema: IMPL }) }
  if (!impl) { result.status = 'agent-failed'; return result }
  if (impl.status === 'needs-files') { result.status = 'needs-files'; result.extra = (impl.extraFilesNeeded || []).filter(inRepo); result.notes.push(impl.summary); return result }
  let files = filesOf(p, impl)
  addLocks(files)
  if (impl.status !== 'implemented') { result.status = impl.status; result.notes.push(impl.summary, impl.notes || ''); await revert(p, files, impl.status); return result }
  let approved = false
  let review = null
  for (let round = 0; round < 3; round++) {
    review = await agent(reviewPrompt(p, impl), { label: `${p.key} review ${round + 1}`, phase: 'Review', schema: REVIEW })
    if (!review) { review = await agent(reviewPrompt(p, impl), { label: `${p.key} review ${round + 1} (retry)`, phase: 'Review', schema: REVIEW }) }
    if (!review) { result.notes.push('reviewer agent died twice; work left in the tree'); break }
    if (review.approved) { approved = true; break }
    if (round === 2) { break }
    const fix = await agent(implementPrompt(p, round + 1, review.blockingIssues.join('\n')), { label: `${p.key} rework ${round + 1}`, phase: 'Implement', schema: IMPL })
    if (!fix || fix.status !== 'implemented') { result.notes.push('rework did not complete: ' + (fix ? fix.status + ' ' + fix.summary : 'agent failed')); break }
    impl = fix; files = filesOf(p, impl); addLocks(files)
  }
  if (!approved) {
    if (!review) { result.status = 'review-agent-failed'; return result }
    result.status = 'review-rejected'; result.notes.push(...(review.blockingIssues || [])); await revert(p, files, 'review rejected'); return result
  }
  result.reviewSummary = review.summary
  result.nonBlocking = review.nonBlocking || []
  for (let attempt = 0; attempt < 2; attempt++) {
    let c = await serialized(() => agent(commitPrompt(p, { ...impl, filesChanged: files }, othersInFlight(p.key)), { label: `${p.key} commit`, phase: 'Commit', schema: COMMIT }))
    if (!c) { c = await serialized(() => agent(commitPrompt(p, { ...impl, filesChanged: files }, othersInFlight(p.key)), { label: `${p.key} commit (retry)`, phase: 'Commit', schema: COMMIT })) }
    if (!c) { result.status = 'commit-agent-failed'; result.notes.push('commit agent died twice; work left in the tree'); return result }
    if (c.status === 'committed' || c.status === 'already-committed') { result.status = 'committed'; result.hash = c.hash || null; result.summary = impl.summary; if (c.notes) { result.notes.push(c.notes) } if (impl.notes) { result.notes.push(impl.notes) } return result }
    if (c.status === 'validation-failed' && attempt === 0) {
      log(`${p.key}: full validation failed, one fix round`)
      const fix = await agent(implementPrompt(p, 9, `提交前的完整验证失败（快照 = HEAD + 本包文件，可能是别的包刚提交导致的交互）：\n${c.failures || c.summary}`), { label: `${p.key} fix after validation`, phase: 'Implement', schema: IMPL })
      if (!fix || fix.status !== 'implemented') { result.status = 'validation-failed'; result.notes.push(c.failures || c.summary); break }
      impl = fix; files = filesOf(p, impl); addLocks(files)
      const re = await agent(reviewPrompt(p, impl), { label: `${p.key} re-review`, phase: 'Review', schema: REVIEW })
      if (!re || !re.approved) { result.status = 'review-rejected'; result.notes.push(...((re && re.blockingIssues) || ['re-review failed'])); break }
      continue
    }
    result.status = c.status; result.notes.push(c.failures || c.summary); break
  }
  if (['review-rejected', 'validation-failed', 'conflict'].includes(result.status)) { await revert(p, files, result.status) }
  else { result.notes.push('work left in the tree for manual follow-up') }
  return result
}

const queue = [...packages]
const running = new Map()
const results = []
const doneKeys = new Set()
const failedKeys = new Set()
const isReady = (p) => p.deps.every((d) => doneKeys.has(d)) && p.files.every((f) => !locks.has(f) || locks.get(f) === p.key)

// 预锁：上一个被停止的运行留在工作树里的半成品，在启动时就锁给它的归属包，
// 防止排在前面的其他包拿到这些文件的锁、看到别人的改动而失败或把它们一起提交。
for (const p of packages) { for (const f of (p.preLock || []).filter(inRepo)) { if (!locks.has(f)) { locks.set(f, p.key) } } }
log(`preLocked ${[...locks.keys()].length} file(s) for ${packages.filter((p) => (p.preLock || []).length).map((p) => p.key).join(', ') || 'none'}`)
log(`${packages.length} packages, max ${MAX_RUNNING} concurrent, commits serialized`)
while (queue.length || running.size) {
  for (const p of [...queue]) {
    if (p.deps.some((d) => failedKeys.has(d))) {
      queue.splice(queue.indexOf(p), 1)
      results.push({ key: p.key, title: p.title, severity: p.severity, status: 'skipped-dependency-failed', hash: null, notes: [] })
      failedKeys.add(p.key)
      log(`${p.key} skipped: a dependency did not land`)
    }
  }
  for (const p of [...queue]) {
    if (running.size >= MAX_RUNNING) { break }
    if (!isReady(p)) { continue }
    queue.splice(queue.indexOf(p), 1)
    lockFiles(p, p.files)
    log(`start ${p.key} ${p.title} (${running.size + 1}/${MAX_RUNNING} running, ${queue.length} queued)`)
    running.set(p.key, runPackage(p, (files) => lockFiles(p, files)).then((r) => ({ p, r }), (err) => ({ p, r: { key: p.key, title: p.title, severity: p.severity, status: 'error', hash: null, notes: [String((err && err.message) || err)] } })))
  }
  if (!running.size) {
    log(`stalled: ${queue.length} package(s) cannot start (locks or dependencies)`)
    for (const p of queue) { results.push({ key: p.key, title: p.title, severity: p.severity, status: 'not-started', hash: null, notes: ['blocked by locks or dependencies when the run ended'] }) }
    break
  }
  const { p, r } = await Promise.race(running.values())
  running.delete(p.key)
  if (r.status === 'needs-files' && p.requeues < 2) {
    p.requeues += 1
    p.files = [...new Set([...p.files, ...(r.extra || [])])]
    queue.unshift(p)
    log(`${p.key} requeued, waiting for: ${(r.extra || []).join(', ') || 'nothing listed'}`)
    continue
  }
  if (r.status === 'needs-files') { log(`${p.key} gave up waiting for files; its partial work stays locked in the tree for manual follow-up`) } else { unlockAll(p) }
  results.push(r)
  if (r.status === 'committed') { doneKeys.add(p.key) } else { failedKeys.add(p.key) }
  log(`${p.key} -> ${r.status}${r.hash ? ' ' + r.hash : ''}`)
}
return {
  committed: results.filter((r) => r.status === 'committed'),
  notCommitted: results.filter((r) => r.status !== 'committed'),
}