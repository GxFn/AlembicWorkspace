import fs from 'node:fs';
import {
  buildHostAgentAnalysisPacketFromProjectContext,
  buildMissionBriefing,
  buildProjectContextMissionBriefing,
} from '<AlembicCore>/src/host-agent-workflows.js';
import { baseDimensions } from '<AlembicCore>/src/domain/dimension/BaseDimensions.js';
import { collectPlanProjectContext } from '<AlembicCore>/src/service/plan/facts/index.js';

// 简报与分析包的前后对照：同一份 ProjectContext 输入，改动前后的输出必须逐字节相同。
const OUT = process.env.BRIEFING_OUT as string;
const ROOTS = (process.env.BRIEFING_ROOTS as string).split(',');
const session = { toJSON: () => ({ id: 'probe-session', status: 'active' }) };

test('briefing snapshot', async () => {
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const analysis = await collectPlanProjectContext(root, undefined);
    const dimensions = baseDimensions.slice(0, 8) as never;
    for (const source of ['presenter', 'envelopes'] as const) {
      const briefing = buildProjectContextMissionBriefing({
        projectContext: source === 'presenter' ? analysis.presenterInput : analysis.envelopes,
        activeDimensions: dimensions,
        session,
      });
      result[`${root.split('/').pop()}:${source}:briefing`] = briefing;
    }
    result[`${root.split('/').pop()}:packet`] = buildHostAgentAnalysisPacketFromProjectContext({
      projectContext: analysis.presenterInput,
      dimensions,
      options: { generatedAt: '2026-10-01T00:00:00.000Z', projectRoot: root },
    });
  }
  // 外层测试直接调用 buildMissionBriefing 的形状：不带任何旧快照输入。
  result['direct:minimal'] = buildMissionBriefing({
    projectMeta: { name: 'direct', primaryLanguage: 'typescript', fileCount: 3 },
    targets: [{ name: 'core', type: 'library', fileCount: 3 }, 'tests'],
    activeDimensions: baseDimensions.slice(0, 3) as never,
    session,
    languageStats: { ts: 3 },
    depGraphData: {
      nodes: [{ id: 'core', label: 'core', fileCount: 3 }, 'zod'],
      edges: [{ from: 'core', to: 'zod' }],
    } as never,
    panoramaResult: {
      layers: [{ level: 1, name: 'Domain', modules: ['core'] }],
      couplingHotspots: [{ module: 'core', fanIn: 2, fanOut: 1 }],
    },
    localPackageModules: [
      { name: 'core', packageName: 'core', fileCount: 3, inferredRole: 'domain', keyFiles: ['src/a.ts'] },
    ] as never,
  } as never);
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
