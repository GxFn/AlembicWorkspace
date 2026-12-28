import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ledger = path.dirname(fileURLToPath(import.meta.url));
const core = path.resolve(ledger, '../../../AlembicCore');
const require = createRequire(path.join(core, 'package.json'));
const sdk = require('@colbymchenry/codegraph');
const version = require('@colbymchenry/codegraph/package.json').version;
const astPlugin = await import(pathToFileURL(path.join(core, 'dist/core/ast/index.js')).href);
const astApi = await import(pathToFileURL(path.join(core, 'dist/core/AstAnalyzer.js')).href);
const { readProjectContextAst } = await import(pathToFileURL(path.join(core, 'dist/service/project-context/analysis/astFacts.js')).href);
const { extractFileFlowFromSource } = await import(pathToFileURL(path.join(core, 'dist/service/project-context/fileFlow/extract.js')).href);
assert.equal(process.env.CODEGRAPH_KERNEL, '0', 'probe uses the same explicit WASM route as production');
sdk.setLogger(sdk.silentLogger);
await sdk.initGrammars();
await sdk.loadGrammarsForLanguages(['typescript', 'tsx', 'javascript', 'jsx']);
await astPlugin.loadPlugins();

const fixtures = [
  { name: 'bare-await-multiline', file: 'calls.ts', text: 'export async function caller() {\r\n  /* 汉😀 */ zero();\r\n  await send(\r\n    inner(1),\r\n    /* note */ ...rest\r\n  );\r\n  await (wrapped(2));\r\n}\r\n' },
  { name: 'receiver-kinds', file: 'receivers.ts', text: 'class Base { run() {} }\nclass Service extends Base {\n  execute() { this.run(); super.run(); Store.create(); obj.run(); this.client.send(); }\n}\n' },
  { name: 'constructors', file: 'constructors.ts', text: 'class Service extends Base {\n  constructor() { super(1); new Client(2); new ns.Client(make()); }\n}\n' },
  { name: 'optional-chain', file: 'optional.ts', text: 'export async function caller() {\n  await service?.send?.(nested());\n  callback?.(1);\n  service?.child?.run();\n}\n' },
  { name: 'same-line-repeated', file: 'repeated.ts', text: 'function caller() { hit(1); hit(2, 3); }\n' },
  { name: 'same-line-owners', file: 'owners.ts', text: 'class A { run() { ping(); } } class B { run() { pong(); } }\n' },
  { name: 'same-start-chain', file: 'chains.ts', text: 'function caller() { foo().foo(); factory().send(); getFactory()(); }\n' },
  { name: 'nested-owner', file: 'nested.ts', text: 'function outer() {\n  function inner() { hit(1); }\n  inner();\n  register(() => hit(2));\n  return () => hit(3);\n}\n' },
  { name: 'arrow-owners', file: 'arrows.ts', text: 'export const run = () => hit(1);\nexport class Service { field = () => hit(2); #private() { hit(3); } }\n' },
  { name: 'computed-callee', file: 'computed.ts', text: 'function caller() { obj["send"](); obj[key](); (plain)(1); (flag ? one : two)(2); }\n' },
  { name: 'static-imports', file: 'imports.ts', text: 'import Default, { type Shape, work as renamed } from "./dep";\nimport type { Only } from "./types";\nimport * as ns from "./namespace";\nimport "./side";\nimport { first,\n  second as alias\n} from "./multi";\nfunction caller() { renamed(); }\n' },
  { name: 'dynamic-require-reexports', file: 'dynamic.ts', text: 'const Common = require("./common");\nconst { a: renamed } = require("./a");\nexport async function load() { const mod = await import("./dynamic"); return mod.go(); }\nexport { renamed as publicName };\nexport { x as y } from "./reexport";\nexport * from "./all";\nexport * as bundle from "./all2";\n' },
  { name: 'non-call-references', file: 'references.ts', text: 'function handle() {}\nfunction caller() { register(handle); const callback = handle; return handle; }\n' },
  { name: 'noise-and-literals', file: 'noise.ts', text: 'function caller() { console.log("x"); JSON.stringify(value); Promise.resolve(value); "x".trim(); [1].map(handle); actual(); }\n' },
  { name: 'jsx-components', file: 'components.tsx', text: 'export function View() { return <Widget value={load()} onClick={() => hit()}><Child /></Widget>; }\n' },
  { name: 'top-level', file: 'top-level.js', text: 'bootstrap();\nconst value = compute();\nnew Client();\n' },
  { name: 'empty', file: 'empty.ts', text: '// no calls\n' },
  { name: 'malformed', file: 'broken.ts', text: 'function broken( {\n  lost();\n' },
];

function range(node) {
  return { startLine: node.startPosition.row + 1, startColumn: node.startPosition.column, endLine: node.endPosition.row + 1, endColumn: node.endPosition.column };
}

function inside(point, node) {
  if (node.kind === 'file') return true;
  return (point.line > node.startLine || point.line === node.startLine && point.column >= node.startColumn) &&
    (point.line < node.endLine || point.line === node.endLine && point.column < node.endColumn);
}

function inspectAst(root) {
  const calls = [];
  const scopes = [];
  const imports = [];
  const functionTypes = new Set(['function_declaration', 'function_expression', 'generator_function_declaration', 'method_definition', 'arrow_function']);
  function visit(node, owners, classes) {
    let nextClasses = classes;
    let nextOwners = owners;
    if (['class_declaration', 'abstract_class_declaration', 'class'].includes(node.type)) {
      nextClasses = [...classes, { name: node.childForFieldName('name')?.text ?? null, range: range(node) }];
    }
    if (functionTypes.has(node.type)) {
      let name = node.childForFieldName('name')?.text;
      if (!name && ['variable_declarator', 'public_field_definition', 'field_definition'].includes(node.parent?.type)) name = node.parent.childForFieldName('name')?.text;
      const owner = { type: node.type, name: name ?? null, className: nextClasses.at(-1)?.name ?? null, range: range(node) };
      nextOwners = [...owners, owner];
      scopes.push(owner);
    }
    if (['call_expression', 'new_expression'].includes(node.type)) {
      const callee = node.childForFieldName(node.type === 'new_expression' ? 'constructor' : 'function') ?? node.namedChild(0);
      const receiver = callee && ['member_expression', 'subscript_expression'].includes(callee.type) ? callee.childForFieldName('object') : null;
      const selector = callee?.childForFieldName('property');
      const args = node.childForFieldName('arguments');
      const ancestors = [];
      for (let parent = node.parent; parent && !functionTypes.has(parent.type); parent = parent.parent) ancestors.push(parent.type);
      calls.push({
        kind: node.type, range: range(node), text: node.text,
        calleeType: callee?.type, calleeText: callee?.text,
        receiver: receiver?.text, selector: selector?.text,
        argumentNodeTypes: args?.namedChildren.map(child => child.type) ?? [],
        syntacticArgumentCount: args?.namedChildren.filter(child => child.type !== 'comment').length ?? 0,
        ancestorTypesWithinCallable: ancestors,
        nearestFunction: nextOwners.at(-1) ?? null,
        nearestNamedFunction: [...nextOwners].reverse().find(owner => owner.name !== null) ?? null,
      });
    }
    if (['import_statement', 'export_statement'].includes(node.type)) {
      imports.push({ type: node.type, range: range(node), text: node.text });
    }
    for (const child of node.namedChildren) visit(child, nextOwners, nextClasses);
  }
  visit(root, [], []);
  return { hasError: root.hasError, calls, scopes, statements: imports };
}

function nameCompatible(reference, call) {
  if (reference.referenceKind === 'instantiates') return call.kind === 'new_expression' &&
    [call.calleeText, call.calleeText?.split('.').at(-1)].includes(reference.referenceName);
  if (reference.referenceKind !== 'calls' || call.kind !== 'call_expression') return false;
  return [call.calleeText, call.selector, call.calleeText?.replaceAll('?.', '.')].includes(reference.referenceName);
}

const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-codegraph-flow-probe-'));
const graph = await sdk.CodeGraph.init(scratch, { index: false });
const records = [];
try {
  const { lastUpdated: _before, ...beforeStats } = graph.getStats();
  for (const fixture of fixtures) {
    const disk = 'export function DiskOnly() { diskOnlyCall(); }\n';
    await fs.writeFile(path.join(scratch, fixture.file), disk);
    const input = { text: fixture.text, filePath: fixture.file, lineCount: fixture.text.split(/\r\n|\n|\r/).length };
    const facts = readProjectContextAst(input, true);
    const legacy = extractFileFlowFromSource(input, facts);
    const parsed = facts.status === 'ready' ? astApi.parseToTree(fixture.text, facts.parserLanguage) : null;
    let astEvidence;
    try { astEvidence = parsed ? inspectAst(parsed.rootNode) : null; }
    finally { parsed?.tree.delete(); }
    const raw = graph.extractFromSource(fixture.file, fixture.text);
    const sdkResult = { nodes: raw.nodes.map(({ updatedAt, ...node }) => node), edges: raw.edges, unresolvedReferences: raw.unresolvedReferences, errors: raw.errors };
    assert(!sdkResult.nodes.some(node => node.name === 'DiskOnly'));
    assert.equal(await fs.readFile(path.join(scratch, fixture.file), 'utf8'), disk);
    const joins = sdkResult.unresolvedReferences.filter(ref => ['calls', 'instantiates'].includes(ref.referenceKind)).map(ref => {
      const idOwners = sdkResult.nodes.filter(node => node.id === ref.fromNodeId);
      const pointCalls = (astEvidence?.calls ?? []).filter(call => call.range.startLine === ref.line && call.range.startColumn === ref.column);
      const nameCalls = pointCalls.filter(call => nameCompatible(ref, call));
      return { reference: ref, idOwnerCount: idOwners.length, containingOwners: idOwners.filter(node => inside(ref, node)).map(({ qualifiedName, kind, startLine, startColumn, endLine, endColumn }) => ({ qualifiedName, kind, startLine, startColumn, endLine, endColumn })), pointCandidateCount: pointCalls.length, pointNameCandidates: nameCalls.map(call => ({ text: call.text, range: call.range, calleeText: call.calleeText, receiver: call.receiver, selector: call.selector, syntacticArgumentCount: call.syntacticArgumentCount })) };
    });
    records.push({ ...fixture, sourceSha256: createHash('sha256').update(fixture.text).digest('hex'), factsStatus: facts.status, syntaxValid: facts.status === 'ready' ? facts.syntaxValid : undefined, legacy, legacyRawCallSites: facts.status === 'ready' ? facts.summary.callSites : [], astEvidence, sdk: sdkResult, joins });
  }
  const { lastUpdated: _after, ...afterStats } = graph.getStats();
  assert.deepEqual(afterStats, beforeStats);
  const report = { coreCommit: '9cf3ca2', sdkVersion: version, node: process.version, platform: `${process.platform}-${process.arch}`, route: 'CODEGRAPH_KERNEL=0', access: 'public package root and CodeGraph instance extractFromSource only; no SDK internals or instrumentation', unchangedGraphStats: true, records, limits: ['finite capability probes', 'no product changes or builds', 'point+name matching is diagnostic, not a production adapter', 'AST supplemental grammar facts use stable Core dist'] };
  await fs.writeFile(path.join(ledger, 'flow-capabilities-result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ sdkVersion: version, records: records.map(record => ({ name: record.name, syntaxValid: record.syntaxValid, sdkRefs: record.sdk.unresolvedReferences.length, sdkCalls: record.joins.length, legacyRawCalls: record.legacyRawCallSites.length, legacyProjectedCalls: record.legacy.callSites.length, ambiguousPointNameJoins: record.joins.filter(join => join.pointNameCandidates.length > 1).length, missingPointNameJoins: record.joins.filter(join => join.pointNameCandidates.length === 0).length, edgeKinds: [...new Set(record.sdk.edges.map(edge => edge.kind))], errors: record.sdk.errors })), unchangedGraphStats: true }, null, 2));
} finally {
  graph.close();
  await fs.rm(scratch, { recursive: true, force: true });
}
