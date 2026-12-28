export const meta = {
  name: 'agent-layer-fixes',
  description: 'Implement verified non-decision fix packages bottom-up on main, one at a time: RED test, fix, adversarial review, full validation, commit',
  whenToUse: 'Apply reviewed fix packages from the module review to AlembicAgent sequentially on main',
  phases: [
    { title: 'Implement', detail: 'RED test first, then the fix, targeted validation' },
    { title: 'Review', detail: 'independent adversarial review of the uncommitted diff' },
    { title: 'Commit', detail: 'full validation and a themed commit per package' },
  ],
}

const REPO = '<workspace>/AlembicAgent'
const OUT = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01'
const packages = args.packages

const RULES = `
## 工作约束（必须遵守）
- 仓库：${REPO}，直接在 main 的工作区修改；不要创建分支、worktree，不要 stash、reset、rebase、push。只修改本仓库文件，相邻仓库（../Alembic、../AlembicCore 等）只读。
- 另一个窗口可能同时在本仓提交。开始前运行 git status --porcelain 与 git log -1 --format=%h 记录基线。工作区里可能留有其他修复包中断后的未提交改动（它们属于本工作流，稍后会由各自的包接手）：不要修改、暂存或撤回它们。若你要改的文件上已有未提交改动：先读 git diff 判断——内容与本包描述一致（是本包之前一次中断尝试的半成品）就接手、复核并完成它；明显属于别的包或别的工作才停止并在结果里说明。只暂存、只提交本包的文件。
- 不要运行 npm run build 或任何 smoke:* 脚本（会重建 dist/，宿主正在用）。若改动涉及任何导出（新增/删除/改名导出、default export、index 再导出），用 ${REPO}/tmp/tools/signature-smoke.sh 在临时目录做公开面签名检查，必须保持 15 个出口、451 个绑定。
- 公开面冻结（config/agent-public-api-signatures.json）、宿主可见行为、跨仓改动都不在本次授权范围内。包内某个问题如果写着“依赖决定/待决/needsDecision”的部分，只实施其中明确标为“不依赖决定”的部分，其余跳过并在结果中列出。
- 仓库规则：catch (err: unknown) + 类型守卫；不用 as any；只 throw Error 实例；if/else/for/while 用花括号；任何降级/回落/跳过/重试/取消/错误归类都要有可定位的日志或诊断事件（不记录秘密、模型原文或用户内容正文）；非显然逻辑旁加简体中文注释；外部输入先校验或归一化。
- 测试先行：先写或改测试，运行确认它在修复前失败（RED），再实施修复使其通过（GREEN）。纯注释包与“特征测试基线”包可以没有 RED（但特征测试必须在当前代码上通过，并说明它锁定了什么）。测试不得依赖真实 API key、网络，也不得依赖 AlembicAgent/node_modules 里的 better-sqlite3（它与本机 Node 24 不兼容；test/memory-context.test.ts 的 28 条失败是已知环境问题）。
- 验证命令：npx tsc -p tsconfig.json --noEmit；npx biome check <你改动的文件>（只允许 biome check --fix 格式化你改动的文件）；npx vitest run <相关测试文件>；需要时 node scripts/lint-implicit-keys.mjs、npm run -s lint:layer-contract、npm run -s lint:public-api-boundary。
- 发现包的描述与当前代码不符（问题已不存在、已被别处修复、或修复会破坏现有契约），不要硬改：说明证据并把该部分标为 skipped。
`

const IMPL_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['implemented', 'partially-implemented', 'skipped', 'blocked'] },
    summary: { type: 'string' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    testsAdded: { type: 'array', items: { type: 'string' } },
    redEvidence: { type: 'string' },
    validation: { type: 'string' },
    skippedParts: { type: 'array', items: { type: 'string' } },
    behaviorNotes: { type: 'string' },
  },
  required: ['status', 'summary', 'filesChanged', 'testsAdded', 'redEvidence', 'validation', 'skippedParts', 'behaviorNotes'],
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    approve: { type: 'boolean' },
    blockingIssues: { type: 'array', items: { type: 'string' } },
    nonBlocking: { type: 'array', items: { type: 'string' } },
    scopeCheck: { type: 'string' },
  },
  required: ['approve', 'blockingIssues', 'nonBlocking', 'scopeCheck'],
}

const COMMIT_SCHEMA = {
  type: 'object',
  properties: {
    committed: { type: 'boolean' },
    commit: { type: 'string' },
    message: { type: 'string' },
    files: { type: 'array', items: { type: 'string' } },
    validation: { type: 'string' },
    problem: { type: 'string' },
  },
  required: ['committed', 'commit', 'message', 'files', 'validation', 'problem'],
}

function packageRef(p) {
  return `修复包 ${p.layer} / ${p.id}「${p.title}」（问题：${p.issueIds.join(', ')}）。
完整描述在 ${OUT}/layers/${p.layer}.json 的 fixPackages（id=${p.id}）与 confirmedIssues（对应 id）中；对应的审阅记录在 ${OUT}/units/*.json，核实投票在 ${OUT}/verify/<findingId>--*.json（findingIds 见 confirmedIssues）。Markdown 版报告：${OUT}/layers/${p.layer}.md。${p.note ? '\n额外说明：' + p.note : ''}`
}

function implPrompt(p, feedback) {
  return `你负责在 AlembicAgent 中实施一个已经过审阅与对抗核实的修复包。
${packageRef(p)}
${RULES}
## 步骤
1. 读修复包与问题描述、核实记录（特别是 fixGuidance 与 contractRisk），再读涉及的源码与现有测试，确认问题在当前代码中仍然存在。
2. 先写失败测试（RED）并运行确认失败；然后实施修复；运行目标测试转绿。
3. 运行 tsc、对改动文件的 biome check、相关测试文件；涉及导出时运行签名检查脚本。
4. 不要提交。把改动留在工作区，交给独立复查。
${feedback ? '\n## 复查意见（必须逐条处理后再结束）\n' + feedback + '\n' : ''}
返回结果：status、summary（中文）、filesChanged（相对路径）、testsAdded、redEvidence（修复前失败的测试名与失败信息摘要）、validation（命令与结果）、skippedParts（跳过的部分及原因）、behaviorNotes（对外行为是否变化）。`
}

function reviewPrompt(p, impl) {
  return `你是独立复查者，负责审查一个尚未提交的修复。不要修改任何文件，不要运行改变 git 状态的命令。
${packageRef(p)}
${RULES}
## 实施者的自述
${JSON.stringify(impl, null, 1)}

## 你要做的
- 用 git diff 与 git status 查看全部未提交改动；确认改动只涉及本包，没有夹带无关改动或别人的改动。
- 逐处判断：修复是否真正解决了问题、是否引入新缺陷（边界、取消、异常路径、并发）、是否改变了包描述之外的对外行为、是否触及公开面或跨仓、是否遵守仓库规则（catch unknown、日志/诊断、中文注释、花括号）。
- 判断新增测试是否有意义：没有修复时它会失败吗？断言是否锁定了真实行为而不是实现细节？
- 自己运行：npx tsc -p tsconfig.json --noEmit 与相关测试文件。
- approve=false 仅当存在必须修正的问题（写进 blockingIssues，要具体到文件与改法）；可改可不改的放 nonBlocking。scopeCheck 写范围与对外影响结论。描述性字段用中文。`
}

function commitPrompt(p, impl) {
  return `你负责为一个已通过复查的修复做最终验证并提交到 main。
${packageRef(p)}
${RULES}
## 实施记录
${JSON.stringify({ summary: impl.summary, filesChanged: impl.filesChanged, testsAdded: impl.testsAdded }, null, 1)}

## 步骤
0. 先看 git log -3 与 git status：如果本包改动已经提交过（例如本步骤被重试，最近的提交正是本包），不要重复提交，直接返回 committed=true 与那个提交的短 hash，并在 validation 中写明“已存在”。
1. git status --porcelain：工作区可能留有其他修复包中断后的未提交改动，不要暂存它们；只有它们与本包文件重叠时才停止并报告 committed=false。
2. 运行 npx tsc -p tsconfig.json --noEmit、npx biome check src scripts test（只允许已有的 17 条警告，不得有错误）、npx vitest run（预期只有 test/memory-context.test.ts 因 better-sqlite3 环境问题失败 28 条；出现任何其他失败就停止，committed=false，并写明失败）。若改动涉及 config/ 或导出，再运行 node scripts/lint-implicit-keys.mjs、npm run -s lint:layer-contract、npm run -s lint:public-api-boundary、npm run -s verify:validation-floor，以及 ${REPO}/tmp/tools/signature-smoke.sh。
3. git add 只添加本包文件，然后提交。提交信息格式：英文 conventional commit，"type(scope): subject"（type 用 fix/refactor/test/docs/feat，scope 用 shared/ai/tools/agent/runtime/evidence 等），subject 小写开头、说明做了什么；正文 2–4 行英文说明原因与影响。不要加任何署名行。
4. 返回 committed、commit（短 hash）、message（subject）、files、validation（各命令结果摘要）、problem（未提交时的原因）。`
}

const results = []
for (const p of packages) {
  const label = `${p.layer}:${p.id}`
  if (p.commitOnly) {
    // 已经实施并通过独立复查、只因外部失败未提交的包：直接做最终验证与提交。
    const done = { summary: p.commitOnly.summary, filesChanged: p.commitOnly.files, testsAdded: p.commitOnly.tests }
    const commit = await agent(commitPrompt(p, done), { label: `commit:${label}`, phase: 'Commit', schema: COMMIT_SCHEMA, effort: 'medium' })
    results.push({ pkg: label, outcome: commit && commit.committed ? 'committed' : 'commit-failed', commit: commit ? commit.commit : null, message: commit ? commit.message : null, problem: commit ? commit.problem : 'commit agent failed' })
    log(`${label}: ${commit && commit.committed ? 'committed ' + commit.commit : 'NOT committed'}`)
    if (!commit || !commit.committed) {
      break
    }
    continue
  }
  let impl = await agent(implPrompt(p, null), { label: `impl:${label}`, phase: 'Implement', schema: IMPL_SCHEMA, effort: 'high' })
  if (!impl) {
    results.push({ pkg: label, outcome: 'impl-agent-failed' })
    log(`${label}: implementer returned nothing`)
    continue
  }
  if (impl.status === 'skipped' || impl.status === 'blocked' || impl.filesChanged.length === 0) {
    results.push({ pkg: label, outcome: impl.status, summary: impl.summary, skipped: impl.skippedParts })
    log(`${label}: ${impl.status} — ${impl.summary.slice(0, 120)}`)
    continue
  }
  let review = await agent(reviewPrompt(p, impl), { label: `review:${label}`, phase: 'Review', schema: REVIEW_SCHEMA, effort: 'high' })
  let rounds = 0
  while (review && !review.approve && rounds < 2) {
    rounds += 1
    const feedback = review.blockingIssues.map((x, i) => `${i + 1}. ${x}`).join('\n')
    const fixed = await agent(implPrompt(p, feedback), { label: `impl:${label}:r${rounds}`, phase: 'Implement', schema: IMPL_SCHEMA, effort: 'high' })
    if (fixed) {
      impl = { ...fixed, testsAdded: [...new Set([...(impl.testsAdded || []), ...(fixed.testsAdded || [])])], filesChanged: [...new Set([...(impl.filesChanged || []), ...(fixed.filesChanged || [])])] }
    }
    review = await agent(reviewPrompt(p, impl), { label: `review:${label}:r${rounds}`, phase: 'Review', schema: REVIEW_SCHEMA, effort: 'high' })
  }
  if (!review || !review.approve) {
    // 复查两轮仍不通过：撤回本包的未提交改动，保持 main 可用，记录原因供人工处理。
    await agent(`在 ${REPO} 中撤回修复包 ${label} 的未提交改动，使工作区回到它开始前的状态。只处理这些文件：${impl.filesChanged.join(', ')}。已跟踪文件用 git checkout -- <file> 恢复，本包新建的未跟踪文件直接删除。不要碰其他文件，不要 stash/reset。完成后运行 git status --porcelain 并返回其输出。`, { label: `revert:${label}`, phase: 'Commit', effort: 'low' })
    results.push({ pkg: label, outcome: 'reverted-after-review', blocking: review ? review.blockingIssues : ['review agent failed'] })
    log(`${label}: reverted after review`)
    continue
  }
  const commit = await agent(commitPrompt(p, impl), { label: `commit:${label}`, phase: 'Commit', schema: COMMIT_SCHEMA, effort: 'medium' })
  results.push({
    pkg: label,
    outcome: commit && commit.committed ? 'committed' : 'commit-failed',
    commit: commit ? commit.commit : null,
    message: commit ? commit.message : null,
    problem: commit ? commit.problem : 'commit agent failed',
    implStatus: impl.status,
    skipped: impl.skippedParts,
    behaviorNotes: impl.behaviorNotes,
    nonBlocking: review.nonBlocking,
  })
  log(`${label}: ${commit && commit.committed ? 'committed ' + commit.commit : 'NOT committed — ' + (commit ? commit.problem : 'agent failed')}`)
  if (!commit || !commit.committed) {
    log('stopping: a package could not be committed; later packages would build on an unknown tree')
    break
  }
}
return results
