import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { it, expect, vi } from '../../../AlembicCore/node_modules/vitest/dist/index.js';
import { withCodeGraphProjectContextSession } from '@probe/core/project-context.js';
import { NodeProjectContextFoundationHostPorts } from '@probe/core/projectContextFoundation.js';
import { CodeGraphProcess } from '@probe/core/infrastructure/analysis/CodeGraphProcess.js';
import { RecordingProjectSourceReader } from '@probe/core/infrastructure/io/ProjectInputSnapshot.js';
import { loadPlugins } from '@probe/core/core/ast/index.js';

const ledger = import.meta.dirname;
const phase = process.env.BRIDGE_SOURCE ?? 'optimized';
const results = [];
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

it('compares complete real capture and independent offline replay with the reference revision', async () => {
  await loadPlugins();
  for (const [kind, size] of [['relative', 256], ['relative', 768], ['configured', 100], ['configured', 300]] as const) {
    const root = path.join(os.tmpdir(), `alembic-bridge-scale-20260929-${kind}-${size}`);
    await fs.mkdir(root);
    const projectRoot = path.join(root, 'project');
    const dataRoot = path.join(root, 'runtime');
    await fs.mkdir(projectRoot);
    const specifier = kind === 'configured' ? '@target' : './shared';
    const files = {
      'entry.ts': `import { target0 as alias } from '${specifier}';\nexport function entry() {\n` + Array.from({ length: 64 }, () => '  alias();').join('\n') + '\n}',
      'shared.ts': Array.from({ length: 32 }, (_, i) => `export function target${i}() { return ${i}; }`).join('\n'),
    };
    for (let i = 2; i < size; i++) files[`other-${i}.ts`] = `import { target0 as alias } from '${specifier}';\n` + Array.from({ length: 8 }, (_, n) => `export function fn${n}() { alias(); }`).join('\n');
    await Promise.all(Object.entries(files).map(([name, value]) => fs.writeFile(path.join(projectRoot, name), value)));
    if (kind === 'configured') {
      await fs.mkdir(path.join(projectRoot, 'config'));
      await fs.writeFile(path.join(projectRoot, 'tsconfig.json'), '{"extends":["./missing.json","./config/base.json"]}');
      await fs.writeFile(path.join(projectRoot, 'config/base.json'), '{"compilerOptions":{"baseUrl":"..","paths":{"@target":["shared.ts"]}}}');
    }
    const project = CodeGraphProcess.prototype.analyzeProject;
    let calls = 0;
    let supportInputs = 0;
    const snapshots = vi.spyOn(RecordingProjectSourceReader.prototype, 'snapshot');
    vi.spyOn(CodeGraphProcess.prototype, 'analyzeProject').mockImplementation(function(...args) {
      calls++;
      const read = args[2];
      if (read) args[2] = (...values) => { supportInputs++; return read(...values); };
      return project.apply(this, args);
    });
    try {
      await withCodeGraphProjectContextSession({ dataRoot }, async (context) => {
        const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({ repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }], files: Object.entries(files).map(([relativePath, source]) => ({ repoId: 'repo', relativePath, content: Buffer.from(source) })) });
        const query = { kind: 'file-flow', scope: { projectRoot, repoId: 'repo' }, payload: { filePath: 'entry.ts' } };
        const began = performance.now();
        const recorded = await context.execute(query, { sourceReader: capture.reader });
        const coldMs = performance.now() - began;
        expect(recorded.errors ?? []).toEqual([]);
        expect(recorded.data.callers.length).toBeGreaterThan(0);
        expect(recorded.data.callers.every(call => !call.unresolved && call.to.filePath === 'shared.ts')).toBe(true);
        const coldCalls = calls, coldSnapshots = snapshots.mock.calls.length, reads = supportInputs;
        const snapshot = await capture.snapshot();
        await capture.verify();
        await fs.rm(projectRoot, { recursive: true });
        const startReplay = performance.now();
        expect(await context.execute(query, { sourceReader: capture.createReplay(snapshot) })).toEqual(recorded);
        const replayMs = performance.now() - startReplay;
        expect(calls - coldCalls).toBe(1);
        if (phase !== 'baseline') { expect(coldCalls).toBe(1); expect(supportInputs - reads).toBe(0); }
        results.push({ kind, size, sourceBytes: Object.values(files).reduce((n, value) => n + Buffer.byteLength(value), 0), coldMs, coldCalls, coldSnapshots, supportInputs: reads, replayMs, replayCalls: calls - coldCalls, observations: snapshot.observations.length, outputHash: hash(recorded) });
      });
    } finally { vi.restoreAllMocks(); await fs.rm(root, { recursive: true, force: true }); }
    await fs.writeFile(path.join(ledger, `${phase}-cold.json`), JSON.stringify({ node: process.version, cases: results }, null, 2) + '\n');
  }
});
