import fs from 'node:fs';
import {
  buildHostAgentAnalysisPacketFromProjectContext,
  buildProjectContextMissionBriefing,
} from '@alembic/core/host-agent-workflows';

// 经 Plugin 的真实入口（它自己的采集器 + Core 的简报构建，入参与冷启动相同）出简报。
// @alembic/core 指向哪一份 Core 由 vitest.config.mjs 里的 CORE_ROOT 决定。
const WORKSPACE = process.env.WORKSPACE_ROOT as string;
const OUT = process.env.BRIEFING_OUT as string;
const ROOTS = (process.env.BRIEFING_ROOTS as string).split(',');
const DIMENSION_LIMIT = process.env.BRIEFING_DIMENSIONS
  ? Number(process.env.BRIEFING_DIMENSIONS)
  : undefined;

test('plugin host briefing', async () => {
  const { buildHostAgentProjectContextAnalysis, selectProjectContextDimensions } = await import(
    `${WORKSPACE}/AlembicPlugin/lib/recipe-pipeline/generate/project-context-analysis.ts`
  );
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop();
    const analysis = await buildHostAgentProjectContextAnalysis({
      projectRoot: root,
      source: 'codex-host-bootstrap',
    });
    const dimensions = selectProjectContextDimensions(analysis.dimensions).slice(
      0,
      DIMENSION_LIMIT
    );
    const briefing = buildProjectContextMissionBriefing({
      activeDimensions: dimensions,
      projectContext: analysis.presenterInput,
      projectMeta: { fileCount: analysis.fileCount, moduleCount: analysis.moduleCount },
      profile: 'cold-start-host-agent',
      session: { toJSON: () => ({ id: 'probe-session', status: 'active' }) },
    });
    result[`${name}:briefing`] = briefing;
    result[`${name}:packet`] = buildHostAgentAnalysisPacketFromProjectContext({
      dimensions,
      options: { profile: 'cold-start', projectRoot: root, generatedAt: '2026-10-01T00:00:00.000Z' },
      projectContext: analysis.presenterInput,
    });
    result[`${name}:seeds`] = analysis.moduleSeeds.map(
      (seed: { moduleName: string; modulePath?: string; kind?: string; ownedFiles?: string[] }) => ({
        moduleName: seed.moduleName,
        modulePath: seed.modulePath,
        kind: seed.kind,
        ownedFiles: seed.ownedFiles?.length,
      })
    );
    result[`${name}:map`] = analysis.presenterInput.map;
    result[`${name}:repo`] = analysis.presenterInput.repo;
    result[`${name}:dimensionIds`] = dimensions.map((dimension: { id: string }) => dimension.id);
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
