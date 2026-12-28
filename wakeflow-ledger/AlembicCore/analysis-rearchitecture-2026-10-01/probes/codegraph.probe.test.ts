// Read-only measurement probe. Writes only under the scratch directory.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { CodeGraphProcess } from '<WORKSPACE>/AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { NodeProjectContextFoundationHostPorts } from '<WORKSPACE>/AlembicCore/src/projectContextFoundation.js';
import { withCodeGraphAnalysis } from '<WORKSPACE>/AlembicCore/src/service/code-analysis/withCodeGraphAnalysis.js';
import { withCodeGraphProjectContextSession } from '<WORKSPACE>/AlembicCore/src/service/project-context/analysis/codeGraphSession.js';
import { readFileSyntaxEvidence } from '<WORKSPACE>/AlembicCore/src/service/project-context/analysis/FileSyntaxEvidence.js';

const WS = '<WORKSPACE>';
const HERE = import.meta.dirname;
const OUT = path.join(HERE, 'out');
const DATA = path.join(HERE, 'data');
const PART = process.env.PROBE_PART ?? 'all';
const ALL_CORPORA = [
  { name: 'AlembicCore', root: path.join(WS, 'AlembicCore'), sub: ['src'] },
  { name: 'AlembicDashboard', root: path.join(WS, 'AlembicDashboard'), sub: ['src'] },
  {
    name: 'Combined',
    root: WS,
    sub: ['AlembicCore/src', 'Alembic/lib', 'AlembicPlugin/lib', 'AlembicAgent/src'],
  },
];
const ONLY = process.env.PROBE_CORPUS?.split(',');
const CORPORA = ALL_CORPORA.filter((c) => (ONLY ? ONLY.includes(c.name) : c.name !== 'Combined'));
const EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts']);

async function listFiles(root: string, subs: string[]): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string) {
    for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name)
    )) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', '.git'].includes(entry.name)) {
          await walk(abs);
        }
      } else if (entry.isFile() && EXT.has(path.extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
        out.push(path.relative(root, abs).split(path.sep).join('/'));
      }
    }
  }
  for (const sub of subs) {
    await walk(path.join(root, sub));
  }
  return out;
}

const generalize = (reason: string | undefined) =>
  reason
    ?.replace(/[\w@./-]+\.(?:tsx?|jsx?|mjs|cjs|mts|cts)/g, '<file>')
    .replace(/\d+/g, 'N')
    .slice(0, 160);
const histogram = (values: (string | undefined)[]) => {
  const map: Record<string, number> = {};
  for (const value of values) {
    if (value) {
      map[value] = (map[value] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]));
};
const pct = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(2)) : 0;
};
const sum = (values: number[]) => Number(values.reduce((a, b) => a + b, 0).toFixed(1));

beforeAll(async () => {
  await loadPlugins();
  await fs.mkdir(OUT, { recursive: true });
});

describe('codegraph probe', () => {
  it.runIf(PART === 'all' || PART === 'startup')('A: worker startup cost', async () => {
    const runs: { readyMs: number; closeMs: number; rssMb: number }[] = [];
    for (let i = 0; i < 6; i += 1) {
      const t0 = performance.now();
      const worker = await CodeGraphProcess.open({ dataRoot: DATA });
      const readyMs = performance.now() - t0;
      const rssKb = Number(
        execFileSync('ps', ['-o', 'rss=', '-p', String(worker.pid)]).toString().trim()
      );
      const t1 = performance.now();
      await worker.close();
      runs.push({
        readyMs: Number(readyMs.toFixed(1)),
        closeMs: Number((performance.now() - t1).toFixed(1)),
        rssMb: Number((rssKb / 1024).toFixed(1)),
      });
    }
    await fs.writeFile(path.join(OUT, 'A-startup.json'), JSON.stringify(runs, null, 2));
    console.log('A-startup', JSON.stringify(runs));
  });

  for (const corpus of CORPORA) {
    it.runIf(PART === 'all' || PART === 'files')(`B: per-file availability ${corpus.name}`, async () => {
      const files = await listFiles(corpus.root, corpus.sub);
      let opens = 0;
      const originalOpen = CodeGraphProcess.open;
      (CodeGraphProcess as unknown as { open: typeof CodeGraphProcess.open }).open = async (options) => {
        opens += 1;
        return originalOpen.call(CodeGraphProcess, options);
      };
      const rows: Record<string, unknown>[] = [];
      try {
        await withCodeGraphAnalysis({ dataRoot: DATA }, async (extractor) => {
          for (const rel of files) {
            const text = await fs.readFile(path.join(corpus.root, rel), 'utf8');
            const input = {
              text,
              filePath: rel,
              language: undefined,
              lineCount: Math.max(1, text.split(/\r\n|\n|\r/).length),
            };
            const t0 = performance.now();
            const evidence = readFileSyntaxEvidence(input, true);
            const astMs = performance.now() - t0;
            const legacy = structuredClone({ symbols: evidence.symbols, flow: evidence.flow });
            const t1 = performance.now();
            const result = await extractor.analyzeFile!(input, structuredClone(legacy), undefined);
            const sdkMs = performance.now() - t1;
            const legacyKeys = new Set(
              legacy.symbols.symbols.map((s) => `${s.name}\0${s.kind}\0${s.range.startLine}`)
            );
            const sdkOnly = result.symbols.symbols.filter(
              (s) => !legacyKeys.has(`${s.name}\0${s.kind}\0${s.range.startLine}`)
            );
            rows.push({
              file: rel,
              bytes: Buffer.byteLength(text),
              astMs,
              sdkMs,
              legacySyntaxValid: legacy.symbols.syntaxValid,
              legacySyntaxFeatures: legacy.symbols.syntaxFeatures ?? [],
              legacySymUnavailable: legacy.symbols.unavailableReason,
              finalSymUnavailable: result.symbols.unavailableReason,
              legacyFlowUnavailable: legacy.flow?.unavailableReason,
              finalFlowUnavailable: result.flow?.unavailableReason,
              legacySymbols: legacy.symbols.symbols.length,
              finalSymbols: result.symbols.symbols.length,
              sdkOnlyKinds: sdkOnly.map((s) => s.declarationKind ?? s.kind),
              legacyCalls: legacy.flow?.callSites.length ?? 0,
              finalCalls: result.flow?.callSites.length ?? 0,
            });
          }
        });
      } finally {
        (CodeGraphProcess as unknown as { open: typeof CodeGraphProcess.open }).open = originalOpen;
      }
      const symLostToSdk = rows.filter((r) => !r.legacySymUnavailable && r.finalSymUnavailable);
      const flowLostToSdk = rows.filter((r) => !r.legacyFlowUnavailable && r.finalFlowUnavailable);
      const summary = {
        corpus: corpus.name,
        files: rows.length,
        bytes: sum(rows.map((r) => r.bytes as number)),
        workerOpens: opens,
        symbols: {
          legacyAvailable: rows.filter((r) => !r.legacySymUnavailable).length,
          finalAvailable: rows.filter((r) => !r.finalSymUnavailable).length,
          lostAfterSdkStage: symLostToSdk.length,
          lostReasons: histogram(symLostToSdk.map((r) => generalize(r.finalSymUnavailable as string))),
          legacySymbolTotal: sum(rows.map((r) => r.legacySymbols as number)),
          finalSymbolTotal: sum(rows.map((r) => r.finalSymbols as number)),
          legacySymbolsInLostFiles: sum(symLostToSdk.map((r) => r.legacySymbols as number)),
          sdkOnlyTotal: sum(rows.map((r) => (r.sdkOnlyKinds as string[]).length)),
          sdkOnlyKinds: histogram(rows.flatMap((r) => r.sdkOnlyKinds as string[])),
        },
        flow: {
          legacyAvailable: rows.filter((r) => !r.legacyFlowUnavailable).length,
          finalAvailable: rows.filter((r) => !r.finalFlowUnavailable).length,
          lostAfterSdkStage: flowLostToSdk.length,
          lostReasons: histogram(flowLostToSdk.map((r) => generalize(r.finalFlowUnavailable as string))),
          legacyCallTotal: sum(rows.map((r) => r.legacyCalls as number)),
          finalCallTotal: sum(rows.map((r) => r.finalCalls as number)),
          legacyCallsInLostFiles: sum(flowLostToSdk.map((r) => r.legacyCalls as number)),
        },
        timing: {
          astTotalMs: sum(rows.map((r) => r.astMs as number)),
          sdkTotalMs: sum(rows.map((r) => r.sdkMs as number)),
          astP50: pct(rows.map((r) => r.astMs as number), 0.5),
          astP95: pct(rows.map((r) => r.astMs as number), 0.95),
          sdkP50: pct(rows.map((r) => r.sdkMs as number), 0.5),
          sdkP95: pct(rows.map((r) => r.sdkMs as number), 0.95),
        },
        lostExamples: {
          symbols: symLostToSdk.slice(0, 12).map((r) => `${r.file} :: ${r.finalSymUnavailable}`),
          flow: flowLostToSdk.slice(0, 12).map((r) => `${r.file} :: ${r.finalFlowUnavailable}`),
        },
      };
      await fs.writeFile(path.join(OUT, `B-${corpus.name}-rows.json`), JSON.stringify(rows));
      await fs.writeFile(path.join(OUT, `B-${corpus.name}.json`), JSON.stringify(summary, null, 2));
      console.log(`B-${corpus.name}`, JSON.stringify(summary, null, 2));
    });

    it.runIf(PART === 'all' || PART === 'project')(`C: captured project resolution ${corpus.name}`, async () => {
      const files = await listFiles(corpus.root, corpus.sub);
      const timeoutMs = process.env.PROBE_TIMEOUT_MS ? Number(process.env.PROBE_TIMEOUT_MS) : undefined;
      const projectCalls: Record<string, unknown>[] = [];
      const originalProject = CodeGraphProcess.prototype.analyzeProject;
      CodeGraphProcess.prototype.analyzeProject = async function (input, signal, readInput) {
        const t0 = performance.now();
        let supportReads = 0;
        const counted = readInput
          ? ((request: Parameters<NonNullable<typeof readInput>>[0], s: AbortSignal) => {
              supportReads += 1;
              return readInput(request, s);
            })
          : undefined;
        const base = {
          files: input.files.length,
          snapshotObservations: input.snapshot.observations.length,
          snapshotBlobs: input.snapshot.blobs.length,
          ipcJsonBytes: JSON.stringify(input).length,
        };
        try {
          const result = await originalProject.call(this, input, signal, counted);
          projectCalls.push({
            ...base,
            ms: Number((performance.now() - t0).toFixed(1)),
            supportReads,
            status: result.status,
            ...(result.status === 'ready'
              ? {
                  bindings: result.bindings.length,
                  resolvedBy: histogram(result.bindings.map((b) => b.resolvedBy)),
                  unresolvedCount: result.unresolvedCount,
                  ambiguousFiles: result.files.filter((f) => f.ambiguous).length,
                  errors: result.errors.length,
                  firstError: result.errors[0],
                }
              : { reason: result.reason }),
          });
          return result;
        } catch (error) {
          projectCalls.push({
            ...base,
            ms: Number((performance.now() - t0).toFixed(1)),
            supportReads,
            thrown: error instanceof Error ? `${(error as { code?: string }).code ?? error.name}: ${error.message}` : String(error),
          });
          throw error;
        }
      };
      const rows: Record<string, unknown>[] = [];
      let sessionError: string | undefined;
      const tSession = performance.now();
      try {
        await withCodeGraphProjectContextSession(
          { dataRoot: DATA, ...(timeoutMs ? { timeoutMs } : {}) },
          async (context) => {
            const tCapture = performance.now();
            const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({
              repositories: [
                { repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: corpus.root },
              ],
              files: await Promise.all(
                files.map(async (relativePath) => ({
                  repoId: 'repo',
                  relativePath,
                  content: await fs.readFile(path.join(corpus.root, relativePath)),
                }))
              ),
            });
            if (!capture) {
              throw new Error('no native capture');
            }
            rows.push({ captureMs: Number((performance.now() - tCapture).toFixed(1)) });
            let consecutiveUnavailable = 0;
            for (const rel of files) {
              const t0 = performance.now();
              const response = await context.execute(
                {
                  kind: 'file-flow',
                  scope: { projectRoot: corpus.root, repoId: 'repo' },
                  payload: { filePath: rel },
                },
                { sourceReader: capture.reader }
              );
              const ms = performance.now() - t0;
              const data = response.data as {
                available?: boolean;
                reason?: string;
                callers?: { unresolved?: boolean; reason?: string; to?: { filePath?: string } }[];
              };
              const callers = data.callers ?? [];
              const unavailable =
                data.available === false
                  ? data.reason
                  : (response as { unavailable?: { reason?: string }[] }).unavailable?.[0]?.reason;
              const capturedFailure =
                JSON.stringify(response).includes('Captured CodeGraph calls unavailable');
              rows.push({
                file: rel,
                ms,
                unavailable,
                capturedFailure,
                errors: (response.errors ?? []).map((e) => `${e.code}: ${e.message}`.slice(0, 200)),
                callers: callers.length,
                resolved: callers.filter((c) => c.unresolved === false).length,
                crossFile: callers.filter(
                  (c) => c.unresolved === false && c.to?.filePath && c.to.filePath !== rel
                ).length,
                unresolvedReasons: callers.filter((c) => c.unresolved).map((c) => c.reason),
              });
              consecutiveUnavailable = capturedFailure ? consecutiveUnavailable + 1 : 0;
              // A deterministic project failure is retried by every query; stop after showing that.
              if (consecutiveUnavailable >= 4) {
                rows.push({ stoppedEarly: true });
                break;
              }
            }
          }
        );
      } catch (error) {
        sessionError = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      } finally {
        CodeGraphProcess.prototype.analyzeProject = originalProject;
      }
      const fileRows = rows.filter((r) => typeof r.file === 'string');
      const summary = {
        corpus: corpus.name,
        timeoutMs: timeoutMs ?? 'default(30000)',
        filesInCatalog: files.length,
        filesQueried: fileRows.length,
        sessionMs: Number((performance.now() - tSession).toFixed(1)),
        sessionError,
        captureMs: rows[0]?.captureMs,
        stoppedEarly: rows.some((r) => r.stoppedEarly),
        projectCalls,
        queryMs: {
          total: sum(fileRows.map((r) => r.ms as number)),
          p50: pct(fileRows.map((r) => r.ms as number), 0.5),
          p95: pct(fileRows.map((r) => r.ms as number), 0.95),
          max: pct(fileRows.map((r) => r.ms as number), 1),
        },
        unavailableFiles: fileRows.filter((r) => r.unavailable || r.capturedFailure).length,
        capturedFailures: fileRows.filter((r) => r.capturedFailure).length,
        unavailableReasons: histogram(fileRows.map((r) => generalize(r.unavailable as string))),
        errors: histogram(fileRows.flatMap((r) => (r.errors as string[]).map((e) => generalize(e)))),
        callers: sum(fileRows.map((r) => r.callers as number)),
        resolved: sum(fileRows.map((r) => r.resolved as number)),
        crossFileResolved: sum(fileRows.map((r) => r.crossFile as number)),
        filesWithCrossFile: fileRows.filter((r) => (r.crossFile as number) > 0).length,
        unresolvedReasons: histogram(
          fileRows.flatMap((r) => (r.unresolvedReasons as (string | undefined)[]).map((x) => generalize(x) ?? '(none)'))
        ),
      };
      const tag = timeoutMs ? `-t${timeoutMs}` : '';
      await fs.writeFile(path.join(OUT, `C-${corpus.name}${tag}-rows.json`), JSON.stringify(rows));
      await fs.writeFile(path.join(OUT, `C-${corpus.name}${tag}.json`), JSON.stringify(summary, null, 2));
      console.log(`C-${corpus.name}`, JSON.stringify(summary, null, 2));
    });
  }
});
