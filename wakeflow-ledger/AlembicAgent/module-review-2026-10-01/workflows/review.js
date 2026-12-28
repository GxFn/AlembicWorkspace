export const meta = {
  name: 'agent-module-review',
  description: 'Review every AlembicAgent source file in a wave of layers, adversarially verify each finding, and synthesize per-layer module maps and fix packages',
  whenToUse: 'Full per-file review of AlembicAgent source with verified findings and per-layer fix plans',
  phases: [
    { title: 'Review', detail: 'one reviewer per unit reads every file fully' },
    { title: 'Verify', detail: 'high/critical: 3 lenses; medium: 1 adversarial verifier; low: batch per unit' },
    { title: 'Synthesize', detail: 'per-layer module map, deduped issues, ordered fix packages' },
  ],
}

const REPO = '<workspace>/AlembicAgent'
const OUT = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01'
const units = args.units
const wave = args.wave

const CONTEXT = `
## 仓库背景（只读审阅，必须遵守）
- 仓库：${REPO}（@alembic/agent，TypeScript ESM，Node >=22，Biome，vitest）。分支 main。另一个窗口可能同时在本仓提交；你只读当前工作区文件，绝不运行会改变 git 状态的命令（checkout/stash/commit/reset/add）。
- 绝不修改 src/、test/、config/、scripts/、docs/ 下任何文件。不要运行 npm run build 或任何 smoke:* 脚本（会重建 dist/，宿主正在用）。可以运行只读命令：grep/rg、npx tsc -p tsconfig.json --noEmit、npx vitest run test/<某个>.test.ts。
- 分层契约（lint:layer-contract 强制）：agent → ai, tools, shared；ai → shared；tools → shared；根 facade 再导出全部。确定性能力只能经 @alembic/core 的包子路径接入（本地 file:../AlembicCore）。
- 公开面冻结：config/agent-public-api-signatures.json（15 个子路径、451 个运行时绑定）。改导出名/种类属于 public-api 变更。
- 唯一生产宿主：../Alembic（lib/、bin/），Core：../AlembicCore/src。二者只读，可用来追踪真实调用链。
- 仓库规则（违反即为 repo-rule 问题）：catch 用 catch (err: unknown) + 类型守卫；避免 as any（不得已需注释原因）；throw 只抛 Error 实例；if/else/for/while 必须花括号；任何 fallback/降级/跳过/短路/重试/取消/错误归类都必须有可定位的日志或诊断事件；外部输入、AI 输出、工具结果、宿主事件进入核心流程前必须校验或归一化；复杂分支需要简体中文注释。
- 今天已提交的修复（审阅当前代码即可，不要重复报告已修复的问题）：
  d43ff44 文档；be847e5 进化结果按阶段名交接；2c8ad74 阶段工厂按名取阶段；9309958 模型输出被拒不计熔断；793c3cd 上下文用量按投影视图计算；1cfe23a 无沙箱执行器时终端拒绝执行；18dba34 删除 skipOnDegrade 与 FINALIZE；d7f58e3 系统提示注明宿主未接线的工具；8a059de 无 range 台账条目切片不带 range；0af7e8c 与 Core 交叉校验的哈希用码元序；b600d9b 隐式键登记与 lint；001241e 删除无人写入的别名读取；158f9b1 固定仓内规范哈希排序区域；52f1fc3 删除对话能力里调用不存在 API 的记忆钩子；42b0c7e/d08f8f6 图谱证据收集（另一窗口）。
- 已知待用户决定的事项（相关问题照常报告，但 scope 标为 public-api 或 cross-repo，并在 suggestedFix 中写明依赖哪个决定，不要擅自提出越界方案）：①重复调用缓存去留（随图谱接线）；②公开面收窄（451 个绑定，宿主生产代码只用约 56 个）；③单宿主假设与旧宿主兼容分支；④旧 insight 链与 strict 链收敛（阶段策略对象）；⑤严格契约库归属（Agent 还是 Core）；⑥仓内规范哈希改码元序的迁移。
- 环境：本机 Node 24；AlembicAgent/node_modules 里的 better-sqlite3 是为 Node 22 编译的，test/memory-context.test.ts 的 28 条失败是环境问题，不算发现。
- 上一轮逐文件审阅台账（2026-09-21，R01–R14）：../wakeflow-ledger/AlembicAgent/module-review-2026-09-21/（files.json 有每个文件的旧职责描述与审阅记录）。它只用于判断某行为是否是已记录的有意决定；结论一律以当前代码为准。
`

const SEVERITY = `
严重度标准：
- critical：数据丢失/错误持久化、安全边界被绕过、生产主路径必然失败。
- high：生产可达路径上的错误结果、取消/超时失效、资源泄漏、错误被吞导致错误结论。
- medium：边缘但真实可能的输入下行为错误、可观测性缺失使问题难以定位、契约漂移（当前调用方未触发但下一个调用方会踩）。
- low：死代码、重复实现、注释/文档漂移、命名误导、小的仓库规则违规。
类别：correctness, cancellation-timeout, error-handling, resource-lifecycle, concurrency, contract-drift, boundary-layering, dead-code, duplication, observability, repo-rule, security, performance, test-gap, doc-drift。
`

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    unitId: { type: 'string' },
    moduleSummary: { type: 'string' },
    files: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          lines: { type: 'number' },
          readCompletely: { type: 'boolean' },
          responsibility: { type: 'string' },
          interface: {
            type: 'array',
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, kind: { type: 'string' }, contract: { type: 'string' } },
              required: ['name', 'kind', 'contract'],
            },
          },
          consumers: { type: 'array', items: { type: 'string' } },
          dependencies: { type: 'array', items: { type: 'string' } },
          failureHandling: { type: 'string' },
          testCoverage: { type: 'string' },
          layerFit: { type: 'string' },
          verdict: { type: 'string', enum: ['healthy', 'minor-issues', 'needs-fix', 'needs-redesign'] },
        },
        required: ['path', 'readCompletely', 'responsibility', 'interface', 'consumers', 'dependencies', 'failureHandling', 'testCoverage', 'layerFit', 'verdict'],
      },
    },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          file: { type: 'string' },
          line: { type: 'number' },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          category: { type: 'string' },
          title: { type: 'string' },
          evidence: { type: 'string' },
          failureScenario: { type: 'string' },
          suggestedFix: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          scope: { type: 'string', enum: ['local', 'module', 'cross-layer', 'public-api', 'cross-repo'] },
        },
        required: ['id', 'file', 'line', 'severity', 'category', 'title', 'evidence', 'failureScenario', 'suggestedFix', 'confidence', 'scope'],
      },
    },
    crossFileNotes: { type: 'array', items: { type: 'string' } },
  },
  required: ['unitId', 'moduleSummary', 'files', 'findings', 'crossFileNotes'],
}

const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['confirmed', 'refuted', 'uncertain'] },
    reasoning: { type: 'string' },
    reachable: { type: 'string', enum: ['yes', 'no', 'unknown'] },
    realCallChain: { type: 'string' },
    probe: { type: 'string' },
    adjustedSeverity: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'none'] },
    fixGuidance: { type: 'string' },
    behaviorChange: { type: 'string', enum: ['none', 'internal', 'visible', 'public-api', 'cross-repo'] },
    contractRisk: { type: 'string' },
  },
  required: ['verdict', 'reasoning', 'reachable', 'realCallChain', 'probe', 'adjustedSeverity', 'fixGuidance', 'behaviorChange', 'contractRisk'],
}

const BATCH_SCHEMA = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          findingId: { type: 'string' },
          verdict: { type: 'string', enum: ['confirmed', 'refuted', 'uncertain'] },
          reasoning: { type: 'string' },
          adjustedSeverity: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'none'] },
          fixGuidance: { type: 'string' },
          behaviorChange: { type: 'string', enum: ['none', 'internal', 'visible', 'public-api', 'cross-repo'] },
        },
        required: ['findingId', 'verdict', 'reasoning', 'adjustedSeverity', 'fixGuidance', 'behaviorChange'],
      },
    },
  },
  required: ['verdicts'],
}

const SYNTH_SCHEMA = {
  type: 'object',
  properties: {
    layer: { type: 'string' },
    layerSummary: { type: 'string' },
    modules: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          paths: { type: 'array', items: { type: 'string' } },
          responsibility: { type: 'string' },
          providedInterface: { type: 'string' },
          consumers: { type: 'string' },
          dependsOn: { type: 'string' },
          health: { type: 'string', enum: ['healthy', 'minor-issues', 'needs-fix', 'needs-redesign'] },
          notes: { type: 'string' },
        },
        required: ['name', 'paths', 'responsibility', 'providedInterface', 'consumers', 'dependsOn', 'health', 'notes'],
      },
    },
    confirmedIssues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          findingIds: { type: 'array', items: { type: 'string' } },
          title: { type: 'string' },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          rootCause: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
          fix: { type: 'string' },
          behaviorChange: { type: 'string', enum: ['none', 'internal', 'visible', 'public-api', 'cross-repo'] },
          needsDecision: { type: 'boolean' },
          decisionQuestion: { type: 'string' },
        },
        required: ['id', 'findingIds', 'title', 'severity', 'rootCause', 'files', 'fix', 'behaviorChange', 'needsDecision', 'decisionQuestion'],
      },
    },
    fixPackages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          order: { type: 'number' },
          title: { type: 'string' },
          issueIds: { type: 'array', items: { type: 'string' } },
          files: { type: 'array', items: { type: 'string' } },
          approach: { type: 'string' },
          tests: { type: 'string' },
          risk: { type: 'string' },
          behaviorChange: { type: 'string', enum: ['none', 'internal', 'visible', 'public-api', 'cross-repo'] },
          needsDecision: { type: 'boolean' },
          decisionQuestion: { type: 'string' },
        },
        required: ['id', 'order', 'title', 'issueIds', 'files', 'approach', 'tests', 'risk', 'behaviorChange', 'needsDecision', 'decisionQuestion'],
      },
    },
    responsibilityAdjustments: { type: 'array', items: { type: 'string' } },
    uncertainFindings: { type: 'array', items: { type: 'string' } },
    openQuestions: { type: 'array', items: { type: 'string' } },
    reportPath: { type: 'string' },
  },
  required: ['layer', 'layerSummary', 'modules', 'confirmedIssues', 'fixPackages', 'responsibilityAdjustments', 'uncertainFindings', 'openQuestions', 'reportPath'],
}

function reviewPrompt(u) {
  return `你是 AlembicAgent 的逐文件代码审阅者。审阅单元 ${u.id}（层：${u.layer}，约 ${u.lines} 行）。
${CONTEXT}
## 要审阅的文件（必须全部完整阅读，大文件分段读完，不能只扫开头）
${u.files.map((f) => '- ' + f).join('\n')}

## 你要做的事
1. 完整阅读每个文件。对每个文件给出：职责（一句到三句，说清它拥有什么、不拥有什么）；对外接口（每个导出符号的名称、种类、契约：输入、输出、抛错/取消/部分结果语义）；消费者（用 rg 在 ${REPO}/src 中找 import 它的文件，并在 ../Alembic/lib 与 ../Alembic/bin 中找宿主用法，写成 "path（用途）"）；依赖；失败处理（错误、取消、超时、部分结果如何处理）；测试覆盖（在 ${REPO}/test 中找覆盖它的测试文件与关键用例，指出缺口）；分层是否合适（是否放错层/目录、是否承担了不属于它的职责）；结论。
2. 找问题：逻辑错误、状态机漏洞、取消/超时/部分结果处理错误、资源泄漏、错误被吞、契约漂移、死代码、重复实现、可观测性缺失、仓库规则违规、注释与代码不符、测试缺口。每条问题必须：
   - 先追踪到真实调用方再下结论，写出具体失败场景（什么输入/状态 → 什么错误结果），不能是泛泛的风格意见；
   - evidence 引用当前代码原文（含行号）；line 用当前文件行号；
   - suggestedFix 写具体改法，并说明会不会改变公开面或宿主可见行为；
   - id 用 "${u.id}-F<序号>"。
   每单元最多 15 条，按影响排序；宁缺毋滥，没有真实影响的不要报。
${SEVERITY}
3. crossFileNotes：本单元内或跨单元的职责重叠、接口不一致、应合并/拆分的观察。
4. 输出语言：描述性字段用简体中文，代码标识符保持原样。
5. 在返回之前，用 Write 工具把你返回的完整 JSON 对象原样写入 ${OUT}/units/${u.id}.json。`
}

const LENS_TEXT = {
  trace: `你的视角：调用链追踪。你的任务是尽力驳倒这条发现。阅读相关代码，找出真实调用链（本仓 src 与宿主 ../Alembic/lib、../Alembic/bin 只读），确认：失败路径能否从真实入口到达、前置条件在实际运行中是否会成立、是否已有上游防护或归一化。如果无法构造一条可达的真实路径，判 refuted；只有当你能写出完整可达路径时才判 confirmed。`,
  probe: `你的视角：最小复现。你的任务是用探针测试确认或驳倒这条发现。在 ${REPO}/tmp/review-probes/<findingId>/ 下创建 <名字>.probe.test.ts（tmp/ 被 git 忽略；从 'vitest' 导入 expect/it/vi；用相对路径 ../../../src/... 导入源码），运行：cd ${REPO} && npx vitest run --config tmp/review-probes/vitest.probe.config.mts --maxWorkers=1 <findingId>。探针显示行为正确 → refuted；稳定复现错误行为 → confirmed；无法在不依赖真实网络/宿主/API key 的情况下构造 → uncertain 并说明。探针不得依赖 AlembicAgent/node_modules 里的 better-sqlite3。绝不修改 src/ 或 test/。probe 字段写探针文件路径、命令与结果摘要。`,
  design: `你的视角：设计意图与修复代价。你的任务是判断这是不是有意的设计：查看代码注释、docs/、钉住当前行为的测试、上一轮台账（../wakeflow-ledger/AlembicAgent/module-review-2026-09-21/）与需求决定（../wakeflow-ledger/requirement-designs/）。再评估建议修复会不会破坏公开面（config/agent-public-api-signatures.json）、宿主消费（../Alembic）或现有测试。行为是有意且合理的 → refuted；是缺陷 → confirmed，并在 fixGuidance 中给出不破坏契约的修法与需要同步调整的测试。`,
  combined: `你的视角：对抗核实（单人）。你的任务是尽力驳倒这条发现：先追踪真实调用链（本仓 src 与宿主 ../Alembic 只读）判断是否可达，再判断是否有意设计（注释、测试、台账），在可行时用探针复现：在 ${REPO}/tmp/review-probes/<findingId>/ 下写 <名字>.probe.test.ts（相对路径 ../../../src/... 导入源码），运行 cd ${REPO} && npx vitest run --config tmp/review-probes/vitest.probe.config.mts --maxWorkers=1 <findingId>。无法构造可达路径或行为有意且合理 → refuted；证据充分 → confirmed；证据不足 → uncertain。绝不修改 src/ 或 test/。`,
}

function lensPrompt(f, u, lens) {
  return `你在核实 AlembicAgent 逐文件审阅中的一条发现。
${CONTEXT}
## 待核实的发现（来自审阅单元 ${u.id}）
${JSON.stringify(f, null, 1)}

${LENS_TEXT[lens].split('<findingId>').join(f.id)}

要求：
- 默认怀疑；不确定时判 uncertain 或 refuted，不要附和审阅者。
- adjustedSeverity：你认为的真实严重度（refuted 时为 none）。${SEVERITY}
- behaviorChange：按建议修复后对外影响（none/internal/visible/public-api/cross-repo）。
- 描述性字段用简体中文。
- 返回前用 Write 把你返回的完整 JSON 写入 ${OUT}/verify/${f.id}--${lens}.json。`
}

function batchPrompt(lows, u) {
  return `你在核实 AlembicAgent 逐文件审阅单元 ${u.id} 中的低严重度发现（${lows.length} 条）。
${CONTEXT}
## 待核实的发现
${JSON.stringify(lows, null, 1)}

对每一条：阅读引用的代码与真实调用方，尽力驳倒它（是否确实存在、是否有意、是否值得改）。不值得改或描述不实 → refuted；属实且值得改 → confirmed；证据不足 → uncertain。给出 adjustedSeverity（refuted 为 none）、fixGuidance 与 behaviorChange。描述性字段用简体中文。
${SEVERITY}
返回前用 Write 把你返回的完整 JSON 写入 ${OUT}/verify/${u.id}--low-batch.json。`
}

function statusOf(f) {
  const votes = f.votes || []
  if (votes.length === 0) {
    return 'unverified'
  }
  const confirmed = votes.filter((v) => v.verdict === 'confirmed').length
  const refuted = votes.filter((v) => v.verdict === 'refuted').length
  if (votes.length >= 3) {
    if (confirmed >= 2) return 'confirmed'
    if (refuted >= 2) return 'refuted'
    return 'uncertain'
  }
  return votes[0].verdict
}

function clip(text, n) {
  const s = String(text || '')
  return s.length > n ? s.slice(0, n) + '…' : s
}

async function verifyUnit(review, u) {
  if (!review) {
    log(`${u.id}: review returned nothing — unit left unverified`)
    return { unit: u, review: null, findings: [] }
  }
  const findings = review.findings || []
  const highs = findings.filter((f) => f.severity === 'critical' || f.severity === 'high')
  const meds = findings.filter((f) => f.severity === 'medium')
  const lows = findings.filter((f) => f.severity === 'low')
  const tasks = []
  for (const f of highs) {
    for (const lens of ['trace', 'probe', 'design']) {
      tasks.push(() =>
        agent(lensPrompt(f, u, lens), { label: `verify:${f.id}:${lens}`, phase: 'Verify', schema: VERDICT_SCHEMA, effort: 'high' })
          .then((v) => ({ id: f.id, lens, v }))
      )
    }
  }
  for (const f of meds) {
    tasks.push(() =>
      agent(lensPrompt(f, u, 'combined'), { label: `verify:${f.id}`, phase: 'Verify', schema: VERDICT_SCHEMA, effort: 'high' })
        .then((v) => ({ id: f.id, lens: 'combined', v }))
    )
  }
  if (lows.length > 0) {
    tasks.push(() =>
      agent(batchPrompt(lows, u), { label: `verify:${u.id}:low`, phase: 'Verify', schema: BATCH_SCHEMA, effort: 'medium' })
        .then((v) => ({ batch: true, v }))
    )
  }
  const results = (await parallel(tasks)).filter(Boolean)
  const byId = {}
  for (const f of findings) {
    byId[f.id] = { ...f, votes: [] }
  }
  for (const r of results) {
    if (r.batch) {
      for (const v of (r.v && r.v.verdicts) || []) {
        if (byId[v.findingId]) {
          byId[v.findingId].votes.push({ lens: 'batch', ...v })
        }
      }
    } else if (r.v && byId[r.id]) {
      byId[r.id].votes.push({ lens: r.lens, ...r.v })
    }
  }
  const verified = Object.values(byId).map((f) => ({ ...f, status: statusOf(f) }))
  const counts = verified.reduce((acc, f) => ({ ...acc, [f.status]: (acc[f.status] || 0) + 1 }), {})
  log(`${u.id} verified: ${JSON.stringify(counts)}`)
  return { unit: u, review, findings: verified }
}

function synthPrompt(layer, verifiedUnits) {
  const compact = verifiedUnits.flatMap((vu) =>
    vu.findings.map((f) => ({
      id: f.id,
      file: f.file,
      line: f.line,
      severity: f.severity,
      category: f.category,
      scope: f.scope,
      title: f.title,
      failureScenario: clip(f.failureScenario, 500),
      suggestedFix: clip(f.suggestedFix, 500),
      status: f.status,
      votes: (f.votes || []).map((v) => ({
        lens: v.lens,
        verdict: v.verdict,
        adjustedSeverity: v.adjustedSeverity,
        behaviorChange: v.behaviorChange,
        reasoning: clip(v.reasoning, 400),
        fixGuidance: clip(v.fixGuidance, 400),
      })),
    }))
  )
  const unitFiles = verifiedUnits.map((vu) => `${OUT}/units/${vu.unit.id}.json（${vu.unit.files.length} 个文件${vu.review ? '' : '，审阅缺失'}）`)
  return `你在汇总 AlembicAgent 逐文件审阅的一层：${layer}。
${CONTEXT}
## 输入
- 本层各审阅单元的完整逐文件记录（职责、接口、消费者、测试覆盖、结论），请逐个阅读：
${unitFiles.map((p) => '  - ' + p).join('\n')}
- 核实后的发现（status：confirmed/refuted/uncertain/unverified；高严重度为三视角投票，中严重度单人对抗核实，低严重度按单元批量核实）。完整投票记录在 ${OUT}/verify/ 下：
${JSON.stringify(compact)}

## 你要产出
1. 模块地图：把本层文件按真实职责划分模块（可跨目录），写清每个模块的职责、对外提供的接口、消费者、依赖、健康度。指出职责重叠、放错位置或接口不一致之处（responsibilityAdjustments）。
2. confirmedIssues：只纳入 status=confirmed 的发现；按根因合并（同一根因跨文件的发现合并为一条，列出全部 findingIds），严重度取核实后的结论；必要时打开源码复核。uncertain 的放进 uncertainFindings（写明还缺什么证据）；refuted 的不进入。
3. fixPackages：把问题组织成可独立提交的修复包，按本层内的依赖顺序排序（被调用者先于调用者，契约先于实现）。每个包写清：涉及文件、改法、要先写的失败测试（RED）与需要同步调整的现有测试、风险、对外影响（none/internal/visible/public-api/cross-repo）。凡涉及公开面、宿主可见行为、跨仓或上面列出的待决事项，needsDecision=true 并写出需要用户回答的具体问题；其余可直接实施。
4. openQuestions：需要用户或总控判断的问题。
5. 把完整结果写成中文 Markdown 报告：${OUT}/layers/${layer}.md（包含模块地图表格、问题清单、修复包顺序、待决问题），并把你返回的 JSON 原样写入 ${OUT}/layers/${layer}.json。reportPath 填 Markdown 路径。
描述性字段用简体中文。`
}

const layers = [...new Set(units.map((u) => u.layer))]
log(`wave ${wave}: ${units.length} units across ${layers.join(', ')}`)

const layerRuns = layers.map((layer) => {
  const layerUnits = units.filter((u) => u.layer === layer)
  return pipeline(
    layerUnits,
    (u) => agent(reviewPrompt(u), { label: `review:${u.id}`, phase: 'Review', schema: REVIEW_SCHEMA, effort: 'high' }),
    (review, u) => verifyUnit(review, u)
  ).then(async (verified) => {
    const done = verified.filter(Boolean)
    const missing = layerUnits.filter((u) => !done.some((d) => d.unit.id === u.id && d.review))
    if (missing.length > 0) {
      log(`${layer}: units without a review: ${missing.map((u) => u.id).join(', ')}`)
    }
    const synth = await agent(synthPrompt(layer, done), { label: `synth:${layer}`, phase: 'Synthesize', schema: SYNTH_SCHEMA, effort: 'high' })
    const all = done.flatMap((d) => d.findings)
    const stats = all.reduce((acc, f) => ({ ...acc, [f.status]: (acc[f.status] || 0) + 1 }), {})
    log(`${layer} synthesized: findings ${all.length} ${JSON.stringify(stats)}, packages ${synth ? synth.fixPackages.length : 'n/a'}`)
    return {
      layer,
      units: layerUnits.map((u) => u.id),
      unreviewedUnits: missing.map((u) => u.id),
      findingStats: stats,
      confirmedIssues: synth ? synth.confirmedIssues.length : null,
      fixPackages: synth ? synth.fixPackages.map((p) => ({ id: p.id, order: p.order, title: p.title, behaviorChange: p.behaviorChange, needsDecision: p.needsDecision })) : null,
      reportPath: synth ? synth.reportPath : null,
    }
  })
})

const results = []
for (const run of layerRuns) {
  results.push(await run.catch((err) => ({ error: String(err) })))
}
return { wave, results }
