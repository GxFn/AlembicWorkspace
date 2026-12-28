// Which external expectations are still missing with the CodeGraph surface, and what tier did the engine give them?
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openAlembicDatabase } from '<WORKSPACE>/AlembicCore/src/database.js';
import { pathGuard } from '<WORKSPACE>/AlembicCore/src/io.js';
import { createAlembicRepositories } from '<WORKSPACE>/AlembicCore/src/repositories.js';
import { SourceGraphIndexer } from '<WORKSPACE>/AlembicCore/src/service/source-graph/index.js';
import { ANALYSIS_BENCHMARK_FIXTURES, locateBenchmarkMarkers, materializeBenchmarkFixture, scoreBenchmarkFixture } from '<WORKSPACE>/AlembicCore/test/fixtures/analysis-benchmark/index.js';

it.runIf(process.env.PROBE_PART === 'benchext')('benchmark external', async () => {
  const out: string[] = [];
  for (const fixture of ANALYSIS_BENCHMARK_FIXTURES) {
    const projectRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-benchext-')));
    const dataRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-benchext-data-')));
    await materializeBenchmarkFixture(fixture, projectRoot);
    pathGuard.configure({ projectRoot: dataRoot, knowledgeBaseDir: 'Alembic' });
    const runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
    const result = await new SourceGraphIndexer(createAlembicRepositories(runtime.connection).sourceGraphRepository).buildFull({ projectRoot, generationId: 'g', codeGraph: { dataRoot } });
    const symbols = new Map(result.symbols.map((symbol) => [symbol.symbolId, symbol]));
    const toObserved = (includeCandidates: boolean) => result.edges.flatMap((edge) => {
      const tier = (edge.metadata.resolution as any)?.tier;
      const target = edge.toSymbolId ? symbols.get(edge.toSymbolId) : undefined;
      const kind = edge.kind === 'calls' ? 'calls' : edge.kind === 'implements' || edge.kind === 'extends' ? 'implements' : undefined;
      if ((!includeCandidates && tier === 'candidate') || !kind || !target || !edge.siteFilePath || !edge.site) return [];
      return [{ kind, fromFile: edge.siteFilePath, line: edge.site.startLine, toFile: target.filePath, toSymbol: target.displayName, toQualifiedName: target.qualifiedName } as any];
    });
    const trusted = scoreBenchmarkFixture(fixture, toObserved(false));
    const all = scoreBenchmarkFixture(fixture, toObserved(true));
    const markers = locateBenchmarkMarkers(fixture);
    out.push(`== ${fixture.name} external trusted=${trusted.found.external} withCandidates=${all.found.external} future=${trusted.found.future} violations(trusted)=${trusted.violations.length} violations(all)=${all.violations.length}`);
    out.push(`   externalLinker=${JSON.stringify(result.snapshot.metadata.externalLinker)}`);
    for (const missing of trusted.missing) {
      const at = missing.slice(1, missing.indexOf(' '));
      const site = markers.get(at)!;
      const edgesAtSite = result.edges.filter((edge) => edge.siteFilePath === site.file && edge.site?.startLine === site.line);
      out.push(`   missing ${missing}  @${site.file}:${site.line} edgesAtSite=${JSON.stringify(edgesAtSite.map((edge) => [edge.kind, edge.toSymbolId ?? edge.toFilePath, (edge.metadata.resolution as any)?.strategy, (edge.metadata.resolution as any)?.tier, edge.confidence, edge.source, edge.metadata.externalTarget]))}`);
    }
    for (const violation of all.violations) out.push(`   violation-with-candidates ${violation}`);
    runtime.close();
    fs.rmSync(projectRoot, { recursive: true, force: true });
    fs.rmSync(dataRoot, { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(import.meta.dirname, 'out', 'benchext.txt'), out.join('\n'));
});
