import assert from 'node:assert/strict';
import {
  compareSourceGraphIndexIdentity,
  createSourceGraphIndexIdentity,
} from '../../../AlembicCore/src/service/source-graph/SourceGraphIndexIdentity.js';

const options = {
  projectRoot: '/fixture', repoId: 'repo', projectScope: 'src',
  graphRoots: ['/fixture/src', '/fixture/packages'], extractorVersion: 'engine-a',
  includeExtensions: ['.ts', '.js'], ignoreDirectories: ['dist', 'node_modules'],
  maxFileSizeBytes: 1000, maxParseBytes: 500,
};

test('set order and duplicates do not change identity or mutate caller arrays', () => {
  const identity = createSourceGraphIndexIdentity(options);
  const reordered = {
    ...options,
    graphRoots: ['/fixture/packages', '/fixture/src', '/fixture/src'],
    includeExtensions: ['.js', '.ts', '.ts'],
    ignoreDirectories: ['node_modules', 'dist', 'dist'],
  };
  const before = structuredClone(reordered);
  assert.equal(createSourceGraphIndexIdentity(reordered).hash, identity.hash);
  assert.deepEqual(reordered, before);
  reordered.graphRoots.push('/later-mutation');
  assert.deepEqual(identity.config.graphRoots, ['/fixture/packages', '/fixture/src']);
});

test('each effective producer/scope/policy dimension changes identity while runtime-only fields do not', () => {
  const identity = createSourceGraphIndexIdentity(options);
  const variations = {
    projectRoot: '/other-root', repoId: 'other-repo', projectScope: 'other-scope',
    graphRoots: ['/fixture/other'], extractorVersion: 'engine-b', includeExtensions: ['.tsx'],
    ignoreDirectories: ['out'], maxFileSizeBytes: 1001, maxParseBytes: 501,
    backendTimeoutMs: 2000, privateRuntimeRoot: '/private-runtime',
  };
  for (const [field, value] of Object.entries(variations)) {
    assert.notEqual(createSourceGraphIndexIdentity({ ...options, [field]: value }).hash, identity.hash, field);
  }
  const runtimeOnly = { ...options, now: 99, generationId: 'new', dataRoot: '/session-random', signal: new AbortController().signal };
  assert.equal(createSourceGraphIndexIdentity(runtimeOnly).hash, identity.hash);
});

test('JSON persistence round trip matches; legacy/malformed/schema/hash differences require a full rebuild', () => {
  const identity = createSourceGraphIndexIdentity(options);
  assert.equal(compareSourceGraphIndexIdentity({ metadata: { indexIdentity: JSON.parse(JSON.stringify(identity)) } }, identity), undefined);
  for (const metadata of [
    {},
    { indexIdentity: null },
    { indexIdentity: { ...identity, schemaVersion: 2 } },
    { indexIdentity: { schemaVersion: 1, hash: identity.hash } },
    { indexIdentity: createSourceGraphIndexIdentity({ ...options, maxParseBytes: 501 }) },
  ]) {
    assert.equal(typeof compareSourceGraphIndexIdentity({ metadata }, identity), 'string');
  }
});
