import fs from 'node:fs';
import { collectPlanProjectContext } from '@alembic/core/service/planFacts';
import { summarizeAnalysis } from './summarize.js';

// 直接经 Core 的采集器采一次。@alembic/core 指向哪一份 Core 由 vitest.config.mjs 里的 CORE_ROOT 决定。
const OUT = process.env.COLLECT_OUT as string;
const ROOTS = (process.env.COLLECT_ROOTS as string).split(',');
const PRESET = process.env.COLLECT_PRESET ?? 'plan';
const PRESETS: Record<string, Record<string, unknown> | undefined> = {
  plan: undefined,
  alembic: {
    limits: { maxFileDetails: 8, maxModuleDetails: 3, maxModuleSeeds: 6, sourceSliceLines: 120 },
    source: 'alembic-main-bootstrap',
  },
  plugin: {
    limits: { maxFileDetails: 8, maxModuleDetails: 3, maxModuleSeeds: 25, sourceSliceLines: 0 },
    source: 'codex-host-bootstrap',
  },
};

test(`core collector (${PRESET})`, async () => {
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const startedAt = Date.now();
    const options = PRESETS[PRESET];
    const analysis = await (
      collectPlanProjectContext as (
        projectRoot: string,
        hints: undefined,
        options?: Record<string, unknown>
      ) => Promise<Record<string, unknown>>
    )(root, undefined, options);
    result[name] = summarizeAnalysis(analysis, Date.now() - startedAt);
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
