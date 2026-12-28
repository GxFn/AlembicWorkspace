import fs from 'node:fs';
import { summarizeAnalysis } from './summarize.js';

// 经主体的真实入口采一次（HOST_ROOT 指向主体快照或工作树）。
const HOST_ROOT = process.env.HOST_ROOT as string;
const OUT = process.env.COLLECT_OUT as string;
const ROOTS = (process.env.COLLECT_ROOTS as string).split(',');

test('alembic collector', async () => {
  const { buildProjectContextWorkflowFacts } = await import(
    `${HOST_ROOT}/lib/project-facts/ProjectContextWorkflowFacts.ts`
  );
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const startedAt = Date.now();
    const facts = await buildProjectContextWorkflowFacts({
      ctx: { container: { get: () => undefined }, logger: { info() {}, warn() {} } },
      projectRoot: root,
      source: 'alembic-main-bootstrap',
    });
    result[name] = {
      ...summarizeAnalysis(
        {
          collection: facts.report?.phases?.projectContext?.collection,
          envelopes: facts.envelopes,
          fileCount: facts.fileCount,
          languageStats: facts.languageStats,
          moduleCount: facts.moduleCount,
          moduleSeeds: facts.moduleSeeds,
          presenterInput: facts.presenterInput,
          primaryLanguage: facts.primaryLang,
          secondaryLanguages: facts.secondaryLanguages,
          understandingGaps: [],
        },
        Date.now() - startedAt
      ),
      allFiles: facts.allFiles.length,
      projectMapModules: facts.projectMapModules.map(
        (module: { moduleName: string; modulePath?: string; ownedFileCount?: number }) =>
          `${module.moduleName} @ ${module.modulePath ?? '.'} (${module.ownedFileCount ?? '?'})`
      ),
      targets: facts.targetCount,
      warnings: facts.warnings.length,
    };
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
