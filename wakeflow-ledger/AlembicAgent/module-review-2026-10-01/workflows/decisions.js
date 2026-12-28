export const meta = {
  name: 'agent-review-decisions',
  description: 'Turn every needs-decision fix package from the module review into a concrete recommended answer, then compile one grouped decision document',
  phases: [
    { title: 'Recommend', detail: 'one agent per layer: concrete recommendation per decision package' },
    { title: 'Compile', detail: 'one grouped decision document for the user' },
  ],
}

const REPO = '<workspace>/AlembicAgent'
const OUT = '<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01'
const LAYERS = ['L1-shared', 'L2-ai', 'L3-tools-contract', 'L4-tools-runtime', 'L5-agent-execution', 'L6-agent-context-memory', 'L7-agent-evidence-production', 'L8-agent-entry-and-root']

const PENDING = `已知待用户决定的全局事项：①重复调用缓存去留（随图谱接线）；②公开面收窄（451 个绑定，宿主生产代码只静态导入约 56 个，宿主测试导入约 86 个）；③单宿主假设与旧宿主兼容分支（唯一生产宿主是 ../Alembic）；④旧 insight 链与 strict 链收敛；⑤严格契约库归属（Agent 还是 Core）；⑥仓内规范哈希改码元序的迁移。工作区规则：本窗口只改 AlembicAgent；相邻仓库改动必须经总控派发；改变公开面、宿主可见行为、跨仓、阶段顺序的事项需要用户确认。`

const REC_SCHEMA = {
  type: 'object',
  properties: {
    layer: { type: 'string' },
    decisions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          packageId: { type: 'string' },
          title: { type: 'string' },
          maxSeverity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          behaviorChange: { type: 'string' },
          category: { type: 'string', enum: ['correctness-visible', 'security-tightening', 'diagnostics-visible', 'public-api', 'cross-repo', 'product-policy'] },
          question: { type: 'string' },
          recommendation: { type: 'string' },
          rationale: { type: 'string' },
          riskIfApproved: { type: 'string' },
          riskIfDeclined: { type: 'string' },
          dependsOn: { type: 'string' },
          agentSideImplementableNow: { type: 'boolean' },
          agentSidePart: { type: 'string' },
          otherRepoOwner: { type: 'string' },
        },
        required: ['packageId', 'title', 'maxSeverity', 'behaviorChange', 'category', 'question', 'recommendation', 'rationale', 'riskIfApproved', 'riskIfDeclined', 'dependsOn', 'agentSideImplementableNow', 'agentSidePart', 'otherRepoOwner'],
      },
    },
  },
  required: ['layer', 'decisions'],
}

phase('Recommend')
const recs = await parallel(LAYERS.map((layer) => () => agent(`你在为 AlembicAgent 逐文件审阅中“需要用户决定”的修复包给出具体推荐。只读：不要修改仓库任何文件。
层：${layer}。输入：${OUT}/layers/${layer}.json（fixPackages 中 needsDecision=true 的包、confirmedIssues、openQuestions）与 ${OUT}/layers/${layer}.md；必要时读 ${OUT}/verify/ 下的核实记录与 ${REPO} 源码、../Alembic（宿主，只读）来确认事实。
${PENDING}

对本层每个 needsDecision=true 的修复包输出一条：
- question：用一句话说清要用户决定什么（不要堆砌多个子问题；有多个子问题时合并成“是否按以下方案执行”）。
- recommendation：给出明确、可直接执行的选择（例如“采纳：期限 30 秒、零重试、用量来源记为 probe”），不能写“视情况”。有多个备选时选一个并说明为什么。
- rationale、riskIfApproved、riskIfDeclined：各一两句，基于核实证据。
- category：correctness-visible（纠正错误事实或错误结果，对模型/宿主可见）、security-tightening（收紧权限或安全边界）、diagnostics-visible（只是新增或修正诊断、日志、状态字段）、public-api（改变冻结公开面）、cross-repo（需要改相邻仓库）、product-policy（产品取舍）。
- dependsOn：依赖的全局待决事项编号或其他包 id；没有写 none。
- agentSideImplementableNow：如果只改 AlembicAgent、不动公开面就能完成（或能完成其中有价值的一部分），为 true，并在 agentSidePart 写明这一部分具体做什么；否则 false。
- otherRepoOwner：需要别的仓库配合时写仓库名与要做的事，否则写 none。
描述性字段用简体中文。返回前用 Write 把返回的 JSON 原样写入 ${OUT}/layers/${layer}-decisions.json。`, { label: `recommend:${layer}`, phase: 'Recommend', schema: REC_SCHEMA, effort: 'high' })))

const ok = recs.filter(Boolean)
log(`recommendations from ${ok.length}/${LAYERS.length} layers, ${ok.reduce((n, r) => n + r.decisions.length, 0)} packages`)

phase('Compile')
const doc = await agent(`你在把 AlembicAgent 逐文件审阅的全部待决修复包整理成一份给用户的中文决定清单。只读仓库；只写下面指定的输出文件。
输入：${LAYERS.map((l) => `${OUT}/layers/${l}-decisions.json`).join('、')}（每层的逐包推荐），以及各层 ${OUT}/layers/<layer>.json 的 layerSummary。
${PENDING}

输出 ${OUT}/decisions.md，结构：
1. 开头一段：总数、按类别计数、按严重度计数；说明“按推荐批准”会发生什么。
2. 按类别分组（安全收紧 → 纠正可见错误 → 可见诊断 → 产品取舍 → 公开面 → 跨仓），每组一张表：包 id（含层）、标题、最高严重度、推荐、依赖。组内按严重度降序。高严重度包在表后各用两三句展开说明问题与推荐理由。
3. 跨仓一组额外按“目标仓库”汇总要做的事，并标出哪些 Agent 侧部分现在就能先做。
4. 最后列出真正需要用户逐项回答、无法用“按推荐批准”覆盖的问题（例如需要外部样本、需要产品取舍的），每条一句。
写完后返回一个 JSON：{ path, counts }，counts 为按类别与严重度的计数。`, { label: 'compile:decisions', phase: 'Compile', schema: { type: 'object', properties: { path: { type: 'string' }, counts: { type: 'object' } }, required: ['path', 'counts'] }, effort: 'high' })
return { layers: ok.map((r) => ({ layer: r.layer, packages: r.decisions.length })), doc }
