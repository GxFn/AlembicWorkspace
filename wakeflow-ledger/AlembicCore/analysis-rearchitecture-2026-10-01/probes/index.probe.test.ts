// P4a probe: build the source graph index over whole repositories and summarize it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openAlembicDatabase } from '<WORKSPACE>/AlembicCore/src/database.js';
import { pathGuard } from '<WORKSPACE>/AlembicCore/src/io.js';
import { createAlembicRepositories } from '<WORKSPACE>/AlembicCore/src/repositories.js';
import { SourceGraphIndexer } from '<WORKSPACE>/AlembicCore/src/service/source-graph/index.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
const OUT = path.join(import.meta.dirname, 'out');

it.runIf(process.env.PROBE_PART === 'index')('index whole repositories', async () => {
  const report: Record<string, unknown> = {};
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-index-probe-'));
  process.env.ALEMBIC_QUIET = '1';
  pathGuard.configure({ projectRoot: tmp, knowledgeBaseDir: 'Alembic' });
  const runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
  try {
    const repository = createAlembicRepositories(runtime.connection).sourceGraphRepository;
    for (const project of (process.env.PROBE_PROJECTS ?? 'core,dashboard,bilidili,objc').split(',')) {
      const root = fs.realpathSync(path.join(SCRATCH, 'native', project));
      const started = performance.now();
      let storeMs = 0; let readBackMs = 0;
      const replace = repository.replaceGeneration.bind(repository);
      repository.replaceGeneration = async (input: any) => { const t = performance.now(); const r = await replace(input); storeMs = Math.round(performance.now() - t); return r; };
      const listSymbols = repository.listSymbols.bind(repository);
      repository.listSymbols = async (id: string) => { const t = performance.now(); const r = await listSymbols(id); readBackMs += Math.round(performance.now() - t); return r; };
      const listEdges = repository.listGenerationEdges.bind(repository);
      repository.listGenerationEdges = async (id: string) => { const t = performance.now(); const r = await listEdges(id); readBackMs += Math.round(performance.now() - t); return r; };
      const result = await new SourceGraphIndexer(repository).buildFull({
        projectRoot: root,
        repoId: project,
        generationId: `probe-${project}`,
        ignoreDirectories: ['node_modules', '.git', 'dist', '.codegraph', 'Tests', 'Pods', 'build', 'DerivedData'],
        ...(process.env.PROBE_CODEGRAPH === '1' ? { codeGraph: { dataRoot: tmp } } : {}),
      });
      const ms = Math.round(performance.now() - started);
      const count = (items: string[]) => items.reduce<Record<string, number>>((acc, key) => ((acc[key] = (acc[key] ?? 0) + 1), acc), {});
      const calls = result.edges.filter((edge) => edge.kind === 'calls');
      const sites = result.files.reduce((acc, file) => {
        const stats = (file.metadata as any).callSites;
        return stats ? { total: acc.total + stats.total, linked: acc.linked + stats.linked } : acc;
      }, { total: 0, linked: 0 });
      repository.replaceGeneration = replace; repository.listSymbols = listSymbols; repository.listGenerationEdges = listEdges;
      report[project] = {
        ms, storeMs, readBackMs,
        status: result.snapshot.status,
        files: result.files.length,
        parseStatus: count(result.files.map((file) => file.parseStatus)),
        languages: count(result.files.map((file) => file.language)),
        symbols: result.symbols.length,
        symbolKinds: count(result.symbols.map((symbol) => symbol.kind)),
        edges: result.edges.length,
        edgeKinds: count(result.edges.map((edge) => edge.kind)),
        callLinkers: count(calls.map((edge) => `${(edge.metadata as any).resolution.linker}:${(edge.metadata as any).resolution.strategy}:${(edge.metadata as any).resolution.tier}`)),
        edgeLinkers: count(result.edges.map((edge) => `${edge.kind}:${(edge.metadata as any).resolution?.linker}:${(edge.metadata as any).resolution?.tier}`)),
        externalLinker: (result.snapshot.metadata as any).externalLinker,
        externalByStrategy: count(result.edges.filter((edge) => (edge.metadata as any).resolution?.linker === 'codegraph').map((edge) => `${edge.kind}:${(edge.metadata as any).resolution.strategy}:${(edge.metadata as any).resolution.tier}:${edge.fromFilePath === edge.toFilePath ? 'same' : 'cross'}`)),
        trustedDump: result.edges.filter((edge) => (edge.metadata as any).resolution?.linker === 'codegraph' && (edge.metadata as any).resolution?.tier === 'trusted').map((edge) => ({ kind: edge.kind, strategy: (edge.metadata as any).resolution.strategy, site: `${edge.siteFilePath}:${edge.site?.startLine}`, from: edge.fromSymbolId, to: edge.toSymbolId ?? edge.toFilePath, toLine: edge.toSymbolId ? result.symbols.find((symbol) => symbol.symbolId === edge.toSymbolId)?.range.startLine : undefined, source: edge.source, cross: edge.fromFilePath !== edge.toFilePath })),
        externalSample: result.edges.filter((edge) => (edge.metadata as any).resolution?.linker === 'codegraph' && (edge.metadata as any).resolution?.tier === 'trusted' && edge.fromFilePath !== edge.toFilePath).filter((_, index, all) => index % Math.max(1, Math.floor(all.length / 24)) === 0).slice(0, 24).map((edge) => `${edge.kind} ${edge.siteFilePath}:${edge.site?.startLine} ${edge.fromSymbolId?.split('#')[1]} -> ${edge.toSymbolId ?? edge.toFilePath} [${(edge.metadata as any).resolution.strategy} ${edge.confidence}] src=${edge.source}`),
        callAttribution: count(calls.map((edge) => String((edge.metadata as any).callerAttribution))),
        callKinds: count(calls.map((edge) => String((edge.metadata as any).callKind))),
        crossFileCalls: calls.filter((edge) => edge.fromFilePath !== edge.toFilePath).length,
        callSites: sites,
        diagnostics: count(result.diagnostics.map((item) => item.code)),
        failedFiles: result.files.filter((file) => file.parseStatus === 'failed').map((file) => `${file.repoRelativePath}: ${file.parseErrors[0]?.message}`).slice(0, 12),
        sampleCalls: calls.filter((_, index) => index % Math.max(1, Math.floor(calls.length / 14)) === 0).slice(0, 14).map((edge) => `${edge.fromSymbolId} -> ${edge.toSymbolId} @${edge.site?.startLine} [${(edge.metadata as any).resolution.strategy}/${(edge.metadata as any).callerAttribution}]`),
      };
    }
  } finally {
    runtime.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(OUT, 'L-index.json'), JSON.stringify(report, null, 1));
});
