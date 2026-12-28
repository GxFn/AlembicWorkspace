import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks, stripTypeScriptTypes } from 'node:module';

// 直接加载正式 TS 源码；不写入 test/，不生成 dist，不替换 discoverer/reader 生产逻辑。
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.endsWith('.js')) {
        const target = new URL(specifier.slice(0, -3) + '.ts', context.parentURL);
        if (fs.existsSync(fileURLToPath(target))) return { url: target.href, shortCircuit: true };
      }
      throw error;
    }
  },
  load(url, context, next) {
    if (new URL(url).pathname.endsWith('.ts')) {
      return { format: 'module', source: stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }), shortCircuit: true };
    }
    return next(url, context);
  },
});

const core = new URL('../../../AlembicCore/src/', import.meta.url);
const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'registry-reader-'));
const oldHome = process.env.ALEMBIC_HOME;
process.env.ALEMBIC_HOME = path.join(temp, 'home');
const results = [];
const { getDiscovererRegistry, resetDiscovererRegistry, DiscovererRegistry, NodeDiscoverer, ProjectDiscoverer, savePreference } = await import(new URL('core/discovery/index.ts', core));
const { RecordingProjectSourceReader, ReplayProjectSourceReader } = await import(new URL('infrastructure/io/ProjectInputSnapshot.ts', core));
const { WorkspaceResolver } = await import(new URL('shared/WorkspaceResolver.ts', core));
const run = async (id, work) => {
  try { results.push({ id, ok: true, ...(await work()) }); }
  catch (error) { results.push({ id, ok: false, error: error.message.replaceAll(temp, '<tmp>'), code: error.code }); }
};
const write = async (root, files) => {
  for (const [name, text] of Object.entries(files)) { await fsp.mkdir(path.dirname(path.join(root, name)), { recursive: true }); await fsp.writeFile(path.join(root, name), text); }
};
const snapshotDiscoverers = async (registry, root) => {
  const result = [];
  for (const discoverer of registry.getAll()) {
    const detect = await discoverer.detect(root);
    await discoverer.load(root);
    const targets = await discoverer.listTargets();
    const files = [];
    for (const target of targets) files.push(await discoverer.getTargetFiles(target));
    result.push(structuredClone({ id: discoverer.id, detect, targets, files, graph: await discoverer.getDependencyGraph() }));
  }
  return result;
};

try {
  await run('nine-built-in-factories-use-session-reader', async () => {
    resetDiscovererRegistry();
    const root = path.join(temp, 'mixed');
    await write(root, {
      'package.json': '{"name":"reader-node"}',
      'pyproject.toml': '[project]\nname="reader-python"\n',
      'pythonpkg/__init__.py': '',
      'build.gradle': 'plugins { id "java-library" }',
      'go.mod': 'module example.org/reader\n',
      'Cargo.toml': '[package]\nname="reader-rust"\n',
      'pubspec.yaml': 'name: reader_dart\n',
      'Package.swift': 'import PackageDescription\nlet package = Package(name: "ReaderSwift", targets: [.target(name: "SwiftCore", path: "Sources/SwiftCore")])',
      'CMakeLists.txt': 'project(Reader)\nadd_library(core STATIC src/core.cc)\n',
      'Sources/SwiftCore/Core.swift': 'public struct Core {}',
      'src/index.ts': 'export const value = 1;',
      'src/core.cc': 'int core() { return 1; }',
      'src/main.rs': 'fn main() {}',
      'src/main/java/Main.java': 'class Main {}',
      'lib/main.dart': 'void main() {}',
      'main.go': 'package main\nfunc main() {}',
    });
    const roots = [{ id: 'mixed', path: root }];
    const reader = new RecordingProjectSourceReader(roots);
    const registry = getDiscovererRegistry();
    const before = await registry.withSession((session) => snapshotDiscoverers(session, root), { sourceReader: reader });
    const captured = JSON.parse(JSON.stringify(await reader.snapshot()));
    await fsp.rm(root, { recursive: true, force: true });
    const replay = new ReplayProjectSourceReader(captured, roots);
    const after = await registry.withSession((session) => snapshotDiscoverers(session, root), { sourceReader: replay });
    assert.deepEqual(after, before);
    replay.assertComplete();
    assert.equal(before.length, 9);
    return { discoverers: before.map((row) => row.id), observations: captured.observations.length };
  });

  await run('preference-replays-without-loading-live-workspace', async () => {
    resetDiscovererRegistry();
    const root = path.join(temp, 'preference');
    await write(root, { 'package.json': '{"name":"reader-node"}', 'pyproject.toml': '[project]\nname="reader-python"\n' });
    const dataRoot = WorkspaceResolver.fromProjectScopeRegistry(root).dataRoot;
    savePreference(dataRoot, 'python', ['node'], true);
    const roots = [{ id: 'preference', path: root }];
    const reader = new RecordingProjectSourceReader(roots);
    const registry = getDiscovererRegistry();
    const read = async (session) => ({
      order: (await session.detectAll(root)).map((row) => row.discoverer.id),
      conflict: await session.analyzeConflict(root),
    });
    const before = await registry.withSession(read, { sourceReader: reader });
    assert.equal(before.order[0], 'python');
    const captured = JSON.parse(JSON.stringify(await reader.snapshot()));
    savePreference(dataRoot, 'node', ['python'], true);
    const live = await registry.detectAll(root);
    assert.equal(live[0].discoverer.id, 'node');
    const originalResolver = WorkspaceResolver.fromProjectScopeRegistry;
    let liveLoads = 0;
    WorkspaceResolver.fromProjectScopeRegistry = () => { liveLoads++; throw new Error('Replay must not load live workspace'); };
    let after;
    try { after = await registry.withSession(read, { sourceReader: new ReplayProjectSourceReader(captured, roots) }); }
    finally { WorkspaceResolver.fromProjectScopeRegistry = originalResolver; }
    assert.deepEqual(after, before);
    assert.equal(liveLoads, 0);
    return { order: after.order, preferenceObservations: captured.observations.filter((item) => item.operation === 'discoverer-preference').length, liveLoads };
  });

  class UnsupportedDiscoverer extends ProjectDiscoverer {
    get id() { return 'unsupported-probe'; }
    get displayName() { return 'Unsupported probe'; }
  }
  for (const mode of ['record', 'replay']) {
    for (const registration of ['legacy-supports-reader', 'factory-unsupported']) {
      await run(`${mode}-${registration}-rejects-and-latches`, async () => {
        const root = path.join(temp, `${mode}-${registration}`);
        await fsp.mkdir(root, { recursive: true });
        const roots = [{ id: 'probe', path: root }];
        const recording = new RecordingProjectSourceReader(roots);
        const reader = mode === 'record' ? recording : new ReplayProjectSourceReader(await recording.snapshot(), roots);
        const registry = new DiscovererRegistry();
        if (registration === 'legacy-supports-reader') registry.register(new NodeDiscoverer());
        else registry.register(new UnsupportedDiscoverer(), () => new UnsupportedDiscoverer());
        let callbackRan = false;
        let error;
        try { await registry.withSession(async () => { callbackRan = true; }, { sourceReader: reader }); }
        catch (caught) { error = caught; }
        assert.equal(error?.code, 'PROJECT_SOURCE_INPUT_UNCAPTURED');
        assert.equal(callbackRan, false);
        assert.throws(() => reader.assertComplete(), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
        return { callbackRan, errorCode: error.code, latched: true };
      });
    }
  }

  await run('strict-direct-detect-and-reader-swap-have-no-live-bypass', async () => {
    resetDiscovererRegistry();
    const root = path.join(temp, 'direct');
    await write(root, { 'package.json': '{"name":"direct-reader"}', 'src/a.ts': 'export const a = 1;' });
    const roots = [{ id: 'direct', path: root }];
    const reader = new RecordingProjectSourceReader(roots);
    const registry = getDiscovererRegistry();
    const chosen = await registry.detect(root, { sourceReader: reader });
    await chosen.load(root);
    const before = await chosen.listTargets();
    const captured = await reader.snapshot();
    await fsp.rm(root, { recursive: true, force: true });
    const replay = new ReplayProjectSourceReader(captured, roots);
    const next = await registry.detect(root, { sourceReader: replay });
    await next.load(root);
    assert.deepEqual(await next.listTargets(), before);
    const original = new RecordingProjectSourceReader(roots);
    const foreign = new RecordingProjectSourceReader(roots);
    await assert.rejects(registry.withSession(async (session) => {
      try { await session.detect(root, { sourceReader: foreign }); } catch { /* emulate repo fallback */ }
    }, { sourceReader: original }), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
    assert.throws(() => original.assertComplete(), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
    return { chosenId: chosen.id, swappedReaderRejected: true };
  });

  await run('strict-session-rejects-late-legacy-registration', async () => {
    resetDiscovererRegistry();
    const reader = new RecordingProjectSourceReader([{ id: 'late', path: path.join(temp, 'late') }]);
    await assert.rejects(getDiscovererRegistry().withSession(async (session) => {
      try { session.register(new NodeDiscoverer()); } catch { /* emulate fallback */ }
    }, { sourceReader: reader }), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
    assert.throws(() => reader.assertComplete(), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
    return { lateRegistrationRejected: true, latched: true };
  });

  await run('session-captures-reader-binding-from-mutable-controls', async () => {
    resetDiscovererRegistry();
    const root = path.join(temp, 'controls');
    await write(root, { 'package.json': '{"name":"controls-reader"}', 'src/a.ts': 'export const a = 1;' });
    const roots = [{ id: 'controls', path: root }];
    const original = new RecordingProjectSourceReader(roots);
    const foreign = new RecordingProjectSourceReader(roots);
    const context = { sourceReader: original };
    await getDiscovererRegistry().withSession(async (session) => {
      context.sourceReader = foreign;
      assert.equal((await session.detectAll(root))[0].discoverer.id, 'node');
    }, context);
    assert.equal((await foreign.snapshot()).observations.length, 0);
    assert.equal((await original.snapshot()).observations.filter((row) => row.operation === 'discoverer-preference').length, 1);
    return { originalPreferenceObservations: 1, foreignObservations: 0 };
  });
} finally {
  resetDiscovererRegistry();
  if (oldHome === undefined) delete process.env.ALEMBIC_HOME;
  else process.env.ALEMBIC_HOME = oldHome;
  await fsp.rm(temp, { recursive: true, force: true });
}
console.log(JSON.stringify({ results, passed: results.filter((row) => row.ok).length, total: results.length }, null, 2));
process.exitCode = results.every((row) => row.ok) ? 0 : 1;
