import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSourceRevisionVectorV1, hashCanonicalJson } from '../../../AlembicCore/src/service/project-context/foundation/canonical.js';
import { hashBytes } from '../../../AlembicCore/src/shared/canonicalJson.js';
import { RecordingProjectSourceReader, ReplayProjectSourceReader } from '../../../AlembicCore/src/infrastructure/io/ProjectInputSnapshot.js';
import { freezeProjectContextInputClosure, hydrateProjectContextInputClosure } from '../../../AlembicCore/src/service/project-context/foundation/inputClosure.js';
import { NodeProjectContextFoundationHostPorts } from '../../../AlembicCore/src/service/project-context/foundation/nodePorts.js';
import { readSourceControlRootScope, readSourceFolderScope } from '../../../AlembicCore/src/service/project-context/shared/sourceConfiguration.js';
import { loadProjectDiscovererPreference, savePreference } from '../../../AlembicCore/src/core/discovery/DiscovererPreference.js';
import { createProjectDescriptor, createProjectScopeRegistryDocument, PROJECT_SCOPE_REGISTRY_FILENAME } from '../../../AlembicCore/src/shared/ProjectScope.js';

async function capturedFixture() {
  const roots = [{ id: 'a', path: '/captured-a/project/src' }, { id: 'b', path: '/captured-b/project/src' }];
  const content = Buffer.from('export const value = 1;\n');
  const recorder = new RecordingProjectSourceReader(roots, {
    mode: 'live',
    readFile: async () => content,
    readDirectory: async () => [],
    stat: async () => ({ mode: 0o100644, size: content.length, isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false }),
    realpath: async (file) => file,
    readConfiguration: async (_kind, _root, load) => load(),
    assertComplete() {},
    invalidate(error) { throw error; },
  });
  await recorder.readFile('/captured-a/project/src/index.ts');
  await recorder.readFile('/captured-a/project/package.json');
  await recorder.readFile('/captured-b/project/package.json');
  await recorder.readDirectory('/captured-a/project/src/empty');
  await recorder.stat('/captured-a/project/src/index.ts');
  await recorder.realpath('/captured-a/project/src');
  await recorder.readConfiguration('scope-for-folder', '/captured-a/project/src', () => ({
    folders: ['/captured-a/project/src', '/captured-a/project/empty', '/captured-a/project/missing'],
    current: null,
  }));
  return { snapshot: await recorder.snapshot(), roots, content };
}

function resign(closure) {
  const { snapshotHash: _snapshotHash, ...semantic } = closure.snapshot;
  closure.snapshot.snapshotHash = hashCanonicalJson(semantic);
}

const entry = {
  scopeId: 'scope', repoId: 'repo', relativeRoot: 'repo',
  revision: { kind: 'content' as const, workingTreeContentHash: hashCanonicalJson('source') },
  eligibleInventoryHash: hashCanonicalJson('inventory'),
  includeExcludePolicyHash: hashCanonicalJson('policy'),
};

test('legacy vector bytes stay unchanged while input closure binds the new vector', () => {
  const legacySemantic = { kind: 'SourceRevisionVectorV1', version: 1, entries: [entry] };
  const legacy = buildSourceRevisionVectorV1([entry]);
  assert.deepEqual(legacy, { ...legacySemantic, sourceVectorHash: hashCanonicalJson(legacySemantic) });
  assert.equal(Object.hasOwn(legacy, 'inputClosureHash'), false);
  const closureHash = hashCanonicalJson('closure-a');
  const bound = buildSourceRevisionVectorV1([entry], closureHash);
  assert.notEqual(bound.sourceVectorHash, legacy.sourceVectorHash);
  assert.equal(bound.inputClosureHash, closureHash);
  assert.notEqual(bound.sourceVectorHash, buildSourceRevisionVectorV1([entry], hashCanonicalJson('closure-b')).sourceVectorHash);
  assert.throws(() => buildSourceRevisionVectorV1([entry], 'sha256:broken'), TypeError);
});

test('freezes only references, reuses full-file chunks and restores portable input without filesystem access', async () => {
  const { snapshot, roots, content } = await capturedFixture();
  const original = structuredClone(snapshot);
  const { closure, chunks } = freezeProjectContextInputClosure(snapshot, hashCanonicalJson('outcomes'));
  assert.equal(chunks.length, 1, 'identical source and auxiliary bytes share one blob');
  assert.equal(chunks[0].blobHash, hashBytes(content));
  assert.equal(JSON.stringify(closure).includes('dataBase64'), false);
  snapshot.roots[0].label = 'mutated caller input';
  assert.notEqual(closure.snapshot.roots[0].label, snapshot.roots[0].label);
  const extra = Buffer.from('unrelated detail chunk');
  const hydrated = hydrateProjectContextInputClosure(
    JSON.parse(JSON.stringify(closure)),
    [...JSON.parse(JSON.stringify(chunks)), { blobHash: hashBytes(extra), byteLength: extra.length, dataBase64: extra.toString('base64') }]
  );
  assert.deepEqual(hydrated, original);
  const replay = new ReplayProjectSourceReader(hydrated, roots);
  assert.deepEqual(Buffer.from(await replay.readFile('/captured-a/project/package.json')), content);
  assert.deepEqual(Buffer.from(await replay.readFile('/captured-b/project/package.json')), content);
  assert.deepEqual(await replay.readDirectory('/captured-a/project/src/empty'), []);
  replay.assertComplete();
  hydrated.roots[0].label = 'mutated return';
  assert.notEqual(closure.snapshot.roots[0].label, hydrated.roots[0].label);
  assert.deepEqual(hydrateProjectContextInputClosure(closure, [...chunks, ...chunks]), original);
});

const corruptions = [
  ['unsupported closure version', (closure, _chunks) => { closure.version = 2; }],
  ['invalid output hash', (closure, _chunks) => { closure.replayOutputHash = 'sha256:broken'; }],
  ['changed snapshot hash', (closure, _chunks) => { closure.snapshot.snapshotHash = hashCanonicalJson('different'); }],
  ['missing chunk', (_closure, chunks) => { chunks.length = 0; }],
  ['corrupt chunk bytes', (_closure, chunks) => { chunks[0].dataBase64 = Buffer.from('different bytes').toString('base64'); }],
  ['conflicting duplicate chunk', (_closure, chunks) => { chunks.push({ ...chunks[0], dataBase64: Buffer.from('different bytes').toString('base64') }); }],
  ['chunk length mismatch', (_closure, chunks) => { chunks[0].byteLength++; }],
  ['negative blob length', (closure, _chunks) => { closure.snapshot.blobs[0].byteLength = -1; resign(closure); }],
  ['duplicate blob reference', (closure, _chunks) => { closure.snapshot.blobs.push(closure.snapshot.blobs[0]); resign(closure); }],
  ['inline bytes in reference', (closure, chunks) => { closure.snapshot.blobs[0].dataBase64 = chunks[0].dataBase64; }],
  ['dangling observed file blob', (closure, _chunks) => { closure.snapshot.observations.find((entry) => entry.operation === 'file').outcome.value = hashCanonicalJson('absent'); resign(closure); }],
  ['directory traversal entry', (closure, _chunks) => { closure.snapshot.observations.find((entry) => entry.operation === 'directory').outcome.value = [{ name: '..', kind: 'directory' }]; resign(closure); }],
  ['invalid stat mode', (closure, _chunks) => { closure.snapshot.observations.find((entry) => entry.operation === 'stat').outcome.value.mode = 'not-a-mode'; resign(closure); }],
  ['unknown root reference', (closure, _chunks) => { closure.snapshot.observations[0].path.rootId = 'absent'; resign(closure); }],
];

for (const [name, corrupt] of corruptions) {
  test(`rejects ${name}`, async () => {
    const { snapshot } = await capturedFixture();
    const { closure, chunks } = freezeProjectContextInputClosure(snapshot, hashCanonicalJson('outcomes'));
    corrupt(closure, chunks);
    assert.throws(() => hydrateProjectContextInputClosure(closure, chunks), TypeError);
  });
}

test('accepts an observation-only closure and a referenced zero-byte file', async () => {
  const { snapshot } = await capturedFixture();
  const semantic = {
    version: 1 as const,
    roots: snapshot.roots,
    observations: snapshot.observations.filter((entry) => entry.operation === 'directory'),
    blobs: [],
  };
  const frozen = freezeProjectContextInputClosure({ ...semantic, snapshotHash: hashCanonicalJson(semantic) }, hashCanonicalJson([]));
  assert.deepEqual(frozen.chunks, []);
  assert.equal(hydrateProjectContextInputClosure(frozen.closure, []).observations.length, 1);
  const emptyHash = hashBytes(new Uint8Array());
  const emptySemantic = {
    ...semantic,
    observations: [{ operation: 'file' as const, path: { rootId: 'a', relativePath: 'empty.txt' }, outcome: { ok: true as const, value: emptyHash } }],
    blobs: [{ hash: emptyHash, byteLength: 0 }],
  };
  const empty = freezeProjectContextInputClosure({ ...emptySemantic, snapshotHash: hashCanonicalJson(emptySemantic), blobs: [{ ...emptySemantic.blobs[0], dataBase64: '' }] }, hashCanonicalJson([]));
  assert.equal(empty.chunks[0].byteLength, 0);
  assert.equal(hydrateProjectContextInputClosure(empty.closure, empty.chunks).blobs[0].dataBase64, '');
});

test('reobserves real scope and preference changes, missing inputs and unexpected file errors', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'closure-freshness-probe-'));
  const previousHome = process.env.ALEMBIC_HOME;
  try {
    process.env.ALEMBIC_HOME = root;
    const repo = path.join(root, 'repo');
    await fs.mkdir(repo);
    await fs.mkdir(path.join(root, '.asd'));
    const repository = { scopeId: 'scope', repoId: 'repo', relativeRoot: 'repo', sourceRoot: repo };
    const scope = createProjectDescriptor({
      controlRoot: root, dataRoot: path.join(root, 'data'), displayName: 'Original', projectId: 'project', projectScopeId: 'scope',
      folders: [{ id: 'folder', displayName: 'Repo', path: repo, role: 'primary-source', repositoryId: 'repo' }],
    });
    const registryPath = path.join(root, '.asd', PROJECT_SCOPE_REGISTRY_FILENAME);
    const originalRegistry = JSON.stringify(createProjectScopeRegistryDocument([scope]));
    await fs.writeFile(registryPath, originalRegistry);
    savePreference(scope.dataRoot, 'node', ['generic'], true);
    const preferencePath = path.join(scope.dataRoot, '.asd', 'discoverer-preference.json');
    const originalPreference = await fs.readFile(preferencePath);
    const file = path.join(repo, 'settings.json');
    await fs.writeFile(file, '{}');
    const ports = new NodeProjectContextFoundationHostPorts();
    const capture = await ports.createInputCapture({ repositories: [repository], controlRoot: root, files: [] });
    assert.ok(capture);
    await capture.reader.readFile(file);
    await capture.reader.readDirectory(repo);
    await capture.reader.stat(file);
    await capture.reader.realpath(repo);
    await assert.rejects(capture.reader.stat(path.join(file, 'child')), { code: 'ENOTDIR' });
    const missing = path.join(repo, 'missing-settings.json');
    await assert.rejects(capture.reader.readFile(missing), { code: 'ENOENT' });
    await readSourceFolderScope(capture.reader, repo);
    await readSourceControlRootScope(capture.reader, root);
    await loadProjectDiscovererPreference(repo, capture.reader);
    const frozen = freezeProjectContextInputClosure(await capture.snapshot(), hashCanonicalJson('accepted-output'));
    const input = { ...frozen, repositories: [repository], controlRoot: root };
    const originalHash = hashCanonicalJson(frozen.closure);
    assert.equal(await ports.observeInputClosureHash(input), originalHash);
    savePreference(scope.dataRoot, 'generic', ['node'], true);
    assert.notEqual(await ports.observeInputClosureHash(input), originalHash);
    await fs.writeFile(preferencePath, originalPreference);
    assert.equal(await ports.observeInputClosureHash(input), originalHash);
    await fs.writeFile(registryPath, JSON.stringify(createProjectScopeRegistryDocument([{ ...scope, displayName: 'Changed' }])));
    assert.notEqual(await ports.observeInputClosureHash(input), originalHash);
    await fs.writeFile(registryPath, originalRegistry);
    await fs.writeFile(missing, '{"new":true}');
    assert.notEqual(await ports.observeInputClosureHash(input), originalHash);
    await fs.rm(missing);
    assert.equal(await ports.observeInputClosureHash(input), originalHash);
    await fs.rm(file);
    await fs.mkdir(file);
    await assert.rejects(ports.observeInputClosureHash(input), { code: 'EISDIR' });
    await assert.rejects(ports.observeInputClosureHash({ ...input, repositories: [{ ...repository, repoId: 'other' }] }), /roots do not match/);
  } finally {
    if (previousHome === undefined) delete process.env.ALEMBIC_HOME;
    else process.env.ALEMBIC_HOME = previousHome;
    await fs.rm(root, { recursive: true, force: true });
  }
});
