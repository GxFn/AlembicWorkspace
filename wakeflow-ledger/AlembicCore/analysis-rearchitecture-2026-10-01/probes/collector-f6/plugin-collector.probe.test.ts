import fs from 'node:fs';
import { summarizeAnalysis } from './summarize.js';

// 经 Plugin 的真实入口采一次（入参与冷启动相同；HOST_ALIAS=plugin）。
const HOST_ROOT = process.env.HOST_ROOT as string;
const OUT = process.env.COLLECT_OUT as string;
const ROOTS = (process.env.COLLECT_ROOTS as string).split(',');

test('plugin collector', async () => {
  const { buildHostAgentProjectContextAnalysis } = await import(
    `${HOST_ROOT}/lib/recipe-pipeline/generate/project-context-analysis.ts`
  );
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const startedAt = Date.now();
    const analysis = await buildHostAgentProjectContextAnalysis({
      projectRoot: root,
      source: 'codex-host-bootstrap',
    });
    result[name] = summarizeAnalysis(
      {
        envelopes: analysis.envelopes,
        fileCount: analysis.fileCount,
        moduleCount: analysis.moduleCount,
        moduleSeeds: analysis.moduleSeeds,
        presenterInput: analysis.presenterInput,
        primaryLanguage: analysis.primaryLang,
        secondaryLanguages: analysis.secondaryLanguages,
        understandingGaps: [],
      },
      Date.now() - startedAt
    );
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
