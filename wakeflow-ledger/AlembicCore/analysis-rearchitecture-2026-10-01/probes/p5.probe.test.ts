// P5 probe: readiness, relation queries and module partition on whole repositories.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { openAlembicDatabase } from '<WORKSPACE>/AlembicCore/src/database.js';
import { pathGuard } from '<WORKSPACE>/AlembicCore/src/io.js';
import { createAlembicRepositories } from '<WORKSPACE>/AlembicCore/src/repositories.js';
import { createProjectRelations } from '<WORKSPACE>/AlembicCore/src/project-context.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
const OUT = path.join(import.meta.dirname, 'out');
const TARGETS: Record<string, { symbol: string; file?: string; changed: string }> = {
  core: { symbol: 'hashCanonicalJson', changed: 'src/shared/canonicalJson.ts' },
  dashboard: { symbol: 'App', file: 'src/App.tsx', changed: 'src/api/panorama.ts' },
  bilidili: { symbol: 'Logger', changed: 'BiliDili/App/AppDelegate.swift' },
};

it.runIf(process.env.PROBE_PART === 'p5')('p5 relations on whole repositories', async () => {
  await loadPlugins();
  const report: Record<string, unknown> = {};
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-p5-probe-')));
  process.env.ALEMBIC_QUIET = '1';
  pathGuard.configure({ projectRoot: tmp, knowledgeBaseDir: 'Alembic' });
  const runtime = await openAlembicDatabase({ path: '.asd/alembic.db' });
  try {
    for (const project of (process.env.PROBE_PROJECTS ?? 'core,dashboard,bilidili').split(',')) {
      const root = fs.realpathSync(path.join(SCRATCH, 'native', project));
      const repository = createAlembicRepositories(runtime.connection).sourceGraphRepository;
      const relations = createProjectRelations({ repository, indexRepoId: project });
      const timed = async <T>(run: () => Promise<T>) => {
        const started = performance.now();
        const value = await run();
        return { value, ms: Math.round(performance.now() - started) };
      };
      const build = await timed(() =>
        relations.ensureIndex({
          projectRoot: root,
          repoId: project,
          ignoreDirectories: ['node_modules', '.git', 'dist', '.codegraph', 'Tests', 'Pods', 'build', 'DerivedData'],
          ...(process.env.PROBE_CODEGRAPH === '1' ? { codeGraph: { dataRoot: tmp } } : {}),
        })
      );
      const noop = await timed(() =>
        relations.ensureIndex({
          projectRoot: root,
          repoId: project,
          ignoreDirectories: ['node_modules', '.git', 'dist', '.codegraph', 'Tests', 'Pods', 'build', 'DerivedData'],
          ...(process.env.PROBE_CODEGRAPH === '1' ? { codeGraph: { dataRoot: tmp } } : {}),
        })
      );
      const target = TARGETS[project];
      const scope = { projectRoot: root };
      const search = await timed(() => relations.query({ kind: 'search', scope, query: target.symbol, limit: 5 }));
      const found = (search.value.data as any).symbols?.[0];
      const callers = await timed(() =>
        relations.query({ kind: 'callers', scope, target: found ? { ref: found.ref } : { symbol: target.symbol, filePath: target.file } })
      );
      const impact = await timed(() => relations.query({ kind: 'impact', scope, changedFiles: [target.changed] }));
      const modules = await timed(() => relations.query({ kind: 'module-dependencies', scope, limit: 12 }));
      const moduleData = modules.value.data as any;
      const nameOf = new Map((moduleData.modules ?? []).map((m: any) => [m.id, m.name]));
      report[project] = {
        index: build.value,
        buildMs: build.ms,
        noopMs: noop.ms,
        search: { ms: search.ms, top: (search.value.data as any).symbols?.slice(0, 3).map((s: any) => `${s.filePath}#${s.qualifiedName}`) },
        callers: {
          ms: callers.ms,
          errors: callers.value.errors,
          anchor: (callers.value.data as any).anchor?.symbol?.qualifiedName,
          count: (callers.value.data as any).symbols?.length,
          relations: (callers.value.data as any).relations?.length,
          tiers: Object.fromEntries(Object.entries(((callers.value.data as any).relations ?? []).reduce((acc: any, r: any) => ((acc[r.resolution.tier] = (acc[r.resolution.tier] ?? 0) + 1), acc), {}))),
          sample: (callers.value.data as any).symbols?.slice(0, 5).map((s: any) => `${s.filePath}#${s.qualifiedName}`),
          truncated: (callers.value.data as any).truncated,
        },
        impact: {
          ms: impact.ms,
          errors: impact.value.errors,
          files: (impact.value.data as any).impactedFiles?.length,
          symbols: (impact.value.data as any).impactedSymbols?.length,
          tests: (impact.value.data as any).tests?.length,
          depth: (impact.value.data as any).depth,
          truncated: (impact.value.data as any).truncated,
        },
        modules: {
          ms: modules.ms,
          errors: modules.value.errors?.map((e: any) => e.message).slice(0, 3),
          modules: (moduleData.modules ?? []).map((m: any) => `${m.kind} ${m.name} (${m.ownedFileCount})`),
          unownedFiles: moduleData.unownedFiles,
          dependencies: (moduleData.dependencies ?? []).slice(0, 12).map((d: any) => `${nameOf.get(d.from)} -> ${nameOf.get(d.to)} ${JSON.stringify(d.counts)}`),
        },
      };
    }
  } finally {
    runtime.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(OUT, 'P5-relations.json'), JSON.stringify(report, null, 1));
});
