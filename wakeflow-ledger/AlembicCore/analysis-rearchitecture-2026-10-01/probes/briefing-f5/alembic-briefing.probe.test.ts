import fs from 'node:fs';

// 经 Alembic 主体的真实入口（它自己的采集器 + Core 的简报构建）出简报。
// 主体只把简报的 meta 记进报告，简报正文没有读者；这个探针用来看同一份改动在 6 个模块种子下的样子。
const WORKSPACE = process.env.WORKSPACE_ROOT as string;
const OUT = process.env.BRIEFING_OUT as string;
const ROOTS = (process.env.BRIEFING_ROOTS as string).split(',');

test('alembic host briefing', async () => {
  const { buildProjectContextMissionArtifacts, buildProjectContextWorkflowFacts } = await import(
    `${WORKSPACE}/Alembic/lib/project-facts/ProjectContextWorkflowFacts.ts`
  );
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop();
    const facts = await buildProjectContextWorkflowFacts({
      ctx: { container: { get: () => undefined }, logger: { info() {}, warn() {} } },
      projectRoot: root,
      source: 'alembic-main-bootstrap',
    });
    const artifacts = buildProjectContextMissionArtifacts({
      dimensions: facts.dimensions,
      facts,
      profile: 'cold-start',
      session: { toJSON: () => ({ id: 'probe-session', status: 'active' }) } as never,
    });
    result[`${name}:briefing`] = artifacts.briefing;
    result[`${name}:packet`] = artifacts.hostAgentPacket;
    result[`${name}:seeds`] = facts.moduleSeeds;
    result[`${name}:map`] = facts.presenterInput.map;
    result[`${name}:repo`] = facts.presenterInput.repo;
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
