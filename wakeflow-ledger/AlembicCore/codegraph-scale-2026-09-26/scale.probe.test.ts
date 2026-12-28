import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { it, expect, vi } from '../../../AlembicCore/node_modules/vitest/dist/index.js';
import { typeScriptAstPlugin } from '../../../AlembicCore/src/test-fixtures.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { RecordingProjectSourceReader } from '../../../AlembicCore/src/infrastructure/io/ProjectInputSnapshot.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/project-context.js';
import { NodeProjectContextFoundationHostPorts } from '../../../AlembicCore/src/projectContextFoundation.js';

const ledger = import.meta.dirname;
const phase = process.env.SCALE_PROBE_PHASE ?? 'baseline';
const sizes = (process.env.SCALE_PROBE_SIZES ?? '32,256,768').split(',').map(Number);
const results = [];
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

it('measures actual SDK preparation and repeated public file-flow on a declared catalog', async () => {
  for (const size of sizes) {
    const root = path.join(os.tmpdir(), `alembic-scale-boundary-${size}`);
    const projectRoot = path.join(root, 'source');
    const dataRoot = path.join(root, 'runtime');
    await fs.mkdir(projectRoot, { recursive: true });
    const files: Record<string, string> = {
      'entry.ts': "import { target0 as alias } from './shared';\nexport function run() {\n" + Array.from({ length: 64 }, () => '  alias();').join('\n') + '\n}',
      'shared.ts': Array.from({ length: 32 }, (_, index) => `export function target${index}() { return ${index}; }`).join('\n'),
    };
    for (let index = 2; index < size; index++) {
      files[`other-${String(index).padStart(4, '0')}.ts`] = "import { target0 as alias } from './shared';\n" +
        Array.from({ length: 8 }, (_, method) => `export function fn${method}() { alias(); }`).join('\n');
    }
    await Promise.all(Object.entries(files).map(([file, text]) => fs.writeFile(path.join(projectRoot, file), text)));
    const rounds: object[] = [];
    const walk = vi.spyOn(typeScriptAstPlugin, 'walk');
    const snapshot = vi.spyOn(RecordingProjectSourceReader.prototype, 'snapshot');
    const analyzeProject = CodeGraphProcess.prototype.analyzeProject;
    vi.spyOn(CodeGraphProcess.prototype, 'analyzeProject').mockImplementation(async function(...args) {
      const start = performance.now();
      const result = await analyzeProject.apply(this, args);
      rounds.push({ ms: performance.now() - start, status: result.status, ...(result.status === 'needs-input' ? { operations: result.requests.map((item) => item.operation), requests: result.requests.length } : {}) });
      return result;
    });
    try {
      await withCodeGraphProjectContextSession({ dataRoot }, async (context) => {
        const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({
          repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }],
          files: Object.entries(files).map(([relativePath, source]) => ({ repoId: 'repo', relativePath, content: Buffer.from(source) })),
        });
        expect(capture).toBeDefined();
        const query = { kind: 'file-flow' as const, scope: { projectRoot, repoId: 'repo' }, payload: { filePath: 'entry.ts' } };
        const start = performance.now();
        const first = await context.execute(query, { sourceReader: capture!.reader });
        const coldMs = performance.now() - start;
        expect(first.errors ?? []).toEqual([]);
        const calls = (first.data as { callers: { unresolved?: boolean; to?: { filePath?: string } }[] }).callers;
        expect(calls.length).toBeGreaterThan(0);
        expect(calls.every((call) => !call.unresolved && call.to?.filePath === 'shared.ts')).toBe(true);
        const coldWalks = walk.mock.calls.length;
        const coldSnapshots = snapshot.mock.calls.length;
        const samples = [];
        for (let sample = 0; sample < 12; sample++) {
          const began = performance.now();
          const flow = await context.execute(query, { sourceReader: capture!.reader });
          samples.push(performance.now() - began);
          expect(flow).toEqual(first);
        }
        const record = {
          size, sourceBytes: Object.values(files).reduce((n, text) => n + Buffer.byteLength(text), 0),
          coldMs, coldWalks, coldSnapshots, warmSnapshots: snapshot.mock.calls.length - coldSnapshots,
          warmWalks: walk.mock.calls.length - coldWalks,
          warmMedianMs: [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)],
          warmSamplesMs: samples, outputHash: digest(first), rounds,
        };
        results.push(record);
        await fs.writeFile(path.join(ledger, `${phase}-scale.json`), JSON.stringify({ node: process.version, cases: results }, null, 2) + '\n');
        console.log(JSON.stringify({ ...record, rounds: rounds.length, warmSamplesMs: undefined }));
      });
    } finally {
      vi.restoreAllMocks();
      await fs.rm(root, { recursive: true, force: true });
    }
  }
});
