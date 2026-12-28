import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../../AlembicCore');
const report = JSON.parse(await fs.readFile(path.join(ledger, 'probe-result.json'), 'utf8'));
const at = name => report.fixtures.find(fixture => fixture.name === name);
const calls = fixture => fixture.afterResolve.relationSummary.filter(edge => edge.kind === 'calls');
const findings = [];
function check(id, assertion, evidence) {
  assert(assertion, id);
  findings.push({ id, verified: true, evidence });
}
check('public-text-mutators-absent', ['indexFromContent', 'updateFile', 'resolve'].every(name => report.requestedMethodTypes[name] === 'undefined'), report.requestedMethodTypes);
check('text-extraction-does-not-populate-resolver', report.fixtures.every(fixture => fixture.emptyGraphAfterTextExtraction.nodes.length === 0 && fixture.emptyResolution.stats.total === 0), { fixtures: report.fixtures.length });
const direct = at('direct-alias');
const directCalls = calls(direct);
check('alias-keeps-distinct-callsite-edges', directCalls.length === 2 && directCalls.every(edge => edge.targetFile === 'dep.ts'), directCalls);
const shadow = calls(at('import-alias-parameter-shadow'))[0];
check('import-confidence-does-not-prove-lexical-binding', shadow?.targetFile === 'dep.ts' && shadow.metadata.confidence === 0.9 && shadow.metadata.resolvedBy === 'import', shadow);
const batched = at('batched-resolve-public');
check('batched-result-arrays-do-not-enumerate-persisted-edges', batched.resolved.resolved.length === 0 && batched.resolved.unresolved.length === 0 && batched.resolved.stats.resolved === 3 && calls(batched).length === 1, { result: batched.resolved, relations: batched.afterResolve.relationSummary });
const caller = direct.afterResolve.queries.find(query => query.name === 'caller');
const target = direct.afterResolve.queries.find(query => query.name === 'target');
check('get-callers-callees-are-node-traversals', caller.callees.length === 1 && target.callers.some(item => item.edge.kind === 'imports') && target.callers.filter(item => item.node.name === 'caller').length === 1, { callers: target.callers.map(item => ({ kind: item.edge.kind, node: item.node.qualifiedName })), callees: caller.callees.map(item => ({ kind: item.edge.kind, node: item.node.qualifiedName })) });
check('reexport-alias-resolves', calls(at('re-export-alias')).some(edge => edge.targetFile === 'dep.ts' && edge.metadata.resolvedBy === 'import'), calls(at('re-export-alias')));
check('same-name-import-disambiguates', calls(at('same-name-import')).every(edge => edge.targetFile === 'b.ts') && calls(at('same-name-import')).length === 1, calls(at('same-name-import')));
const unknown = at('unknown-receiver');
check('pending-zero-is-not-completeness', unknown.resolved.stats.unresolved === 1 && unknown.afterResolve.pendingReferences === 0, { stats: unknown.resolved.stats, pending: unknown.afterResolve.pendingReferences });
const uniqueUnknown = calls(at('unknown-receiver-unique'))[0];
check('unknown-receiver-single-name-is-heuristically-linked', uniqueUnknown?.target === 'A::run' && uniqueUnknown.metadata.confidence === 0.7 && uniqueUnknown.metadata.resolvedBy === 'instance-method', uniqueUnknown);
const bare = calls(at('bare-name-without-import'))[0];
check('no-import-cross-file-link-can-have-point-nine-confidence', bare?.targetFile === 'dep.ts' && bare.metadata.confidence === 0.9 && bare.metadata.resolvedBy === 'exact-match', bare);
const collision = at('same-line-owner-collision');
const duplicate = collision.raw['owners.ts'].collisions[0];
const stored = collision.afterResolve.nodes.filter(node => node.id === duplicate.id);
check('same-line-method-id-collision-corrupts-owner', duplicate.nodes.length === 2 && stored.length === 1 && stored[0].qualifiedName === 'B::run' && calls(collision).some(edge => edge.source === 'B::run' && edge.metadata.refName === 'ping'), { duplicateRawNodes: duplicate, stored, callEdges: calls(collision) });
const configA = at('config-alias-a');
const configB = at('config-alias-b');
check('configuration-is-part-of-input', JSON.stringify(configA.files) === JSON.stringify(configB.files) && calls(configA)[0].targetFile === 'a.ts' && calls(configB)[0].targetFile === 'b.ts', { a: calls(configA), b: calls(configB), configA: configA.config, configB: configB.config });
const mixed = at('index-then-mutate-source');
const storedUse = mixed.afterResolve.files.find(file => file.path === 'use.ts');
check('resolution-not-bound-to-indexed-text-hash', storedUse.contentHash === mixed.sourceHashes['use.ts'] && storedUse.contentHash !== mixed.diskHashesBeforeResolve['use.ts'] && calls(mixed)[0].targetFile === 'b.ts', { capturedHash: mixed.sourceHashes['use.ts'], databaseHash: storedUse.contentHash, diskHashAtResolve: mixed.diskHashesBeforeResolve['use.ts'], edges: mixed.afterResolve.relationSummary });
const removed = at('index-then-remove-source');
check('stored-graph-does-not-substitute-for-original-source', removed.resolved.unresolved.filter(ref => ref.referenceName === 'alias').length === 2 && calls(removed).length === 0, { unresolved: removed.resolved.unresolved, relations: removed.afterResolve.relationSummary });
const full = at('index-all-public');
check('index-all-includes-resolution', full.afterIndex.pendingReferences === 0 && full.afterIndex.relationSummary.some(edge => edge.kind === 'calls') && full.resolved.stats.total === 0, { pendingAfterIndex: full.afterIndex.pendingReferences, repeatedResolution: full.resolved.stats });
const deleted = at('sync-delete-target');
check('sync-delete-clears-target-edge-in-tested-case', !deleted.afterSync.files.some(file => file.path === 'a.ts') && !deleted.afterSync.relationSummary.some(edge => edge.kind === 'calls'), { sync: deleted.sync, after: deleted.afterSync.relationSummary });
const allRelations = report.fixtures.flatMap(fixture => fixture.afterResolve.relationSummary);
check('resolved-edge-provenance-null-in-fixtures', allRelations.every(edge => edge.provenanceOwn && edge.provenance === null), { edges: allRelations.length, confidenceValues: [...new Set(allRelations.map(edge => edge.metadata?.confidence))].sort() });

const packageRoot = 'node_modules/@colbymchenry/codegraph';
const runtimeRoot = `node_modules/@colbymchenry/codegraph-${process.platform}-${process.arch}/lib/dist`;
const files = [
  `${packageRoot}/package.json`, `${packageRoot}/npm-sdk.js`, `${packageRoot}/dist/index.d.ts`, `${packageRoot}/dist/types.d.ts`,
  `${packageRoot}/dist/resolution/types.d.ts`, `${packageRoot}/dist/db/queries.d.ts`,
  ...['index.js', 'directory.js', 'extraction/index.js', 'extraction/tree-sitter-helpers.js', 'resolution/index.js', 'resolution/import-resolver.js', 'resolution/name-matcher.js', 'resolution/path-aliases.js', 'resolution/workspace-packages.js', 'project-config.js', 'graph/traversal.js', 'db/queries.js'].map(file => `${runtimeRoot}/${file}`),
];
const identity = {
  coreCommit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: core, encoding: 'utf8' }).trim(),
  sdkVersion: report.version, node: report.node, platform: `${process.platform}-${process.arch}`,
  sourceFiles: await Promise.all(files.map(async file => ({ file, sha256: createHash('sha256').update(await fs.readFile(path.join(core, file))).digest('hex') }))),
};
const lock = JSON.parse(await fs.readFile(path.join(core, 'package-lock.json'), 'utf8'));
identity.packages = [packageRoot, `node_modules/@colbymchenry/codegraph-${process.platform}-${process.arch}`].map(name => {
  const { version, integrity, resolved } = lock.packages[name];
  return { name, version, integrity, resolved };
});
await fs.writeFile(path.join(ledger, 'source-identity.json'), JSON.stringify(identity, null, 2) + '\n');
await fs.writeFile(path.join(ledger, 'verified-findings.json'), JSON.stringify({ fixtureCount: report.fixtures.length, checks: findings }, null, 2) + '\n');
console.log(JSON.stringify({ fixtures: report.fixtures.length, verifiedChecks: findings.length, sdk: report.version, node: report.node, coreCommit: identity.coreCommit }));
