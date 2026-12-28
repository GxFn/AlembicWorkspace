import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const dist = new URL('../../../AlembicCore/dist/', import.meta.url);
const { ProjectContext, withCodeGraphProjectContextSession } = await import(new URL('project-context.js', dist));
const { extractFileFlowFromSource } = await import(new URL('service/project-context/fileFlow/extract.js', dist));
const { readProjectContextAst } = await import(new URL('service/project-context/analysis/astFacts.js', dist));
const { CodeGraphProcess } = await import(new URL('infrastructure/analysis/CodeGraphProcess.js', dist));
const { withCodeGraphSymbolExtractor } = await import(new URL('service/code-analysis/withCodeGraphSymbolExtractor.js', dist));
const { FileAnalysisSession } = await import(new URL('service/project-context/analysis/FileAnalysisSession.js', dist));
const { ProjectContextService, PROJECT_CONTEXT_DEFAULT_HANDLERS } = await import(new URL('service/project-context/ProjectContextService.js', dist));
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-flow-boundary-'));
const results = [];
const fixture = path.join(root, 'project');
const originalExtract = CodeGraphProcess.prototype.extract;
let extractionCount = 0;
CodeGraphProcess.prototype.extract = function (...args) {
  extractionCount++;
  return originalExtract.apply(this, args);
};
process.env.ALEMBIC_QUIET = '1';
const cases = [
  { name: 'require-text-is-not-an-import', source: `const text = "const loader = require('./ghost')";\n`, imports: [] },
  { name: 'template-body-is-not-code', source: ['const template = `', "import './ghost';", 'export const Phantom = 1;', '`;', 'export function real() {}'].join('\n'), imports: [], exports: ['real'] },
  { name: 'member-named-import-is-not-dynamic-import', source: "const object = { import(value) { return value; } };\nobject.import('./ghost');\n", imports: [] },
  { name: 'two-static-imports-on-one-line', source: "import './a'; import './b';\n", imports: ['./a', './b'] },
  { name: 'long-valid-named-import', source: `import {\n${Array.from({length:32}, (_, i) => `  Binding${i}`).join(',\n')}\n} from './dep';\n`, imports: ['./dep'] },
  { name: 'semicolon-free-exports-remain-separate', source: 'export const a = 1\nexport const b = 2\n', imports: [], exports: ['a', 'b'] },
  { name: 'namespace-reexport-is-preserved', source: "export * as api from './dep';\n", imports: [], exportCount: 1 },
];
try {
  await fs.mkdir(path.join(fixture, 'src'), { recursive: true });
  for (const dependency of ['ghost', 'a', 'b', 'dep']) await fs.writeFile(path.join(fixture, 'src', `${dependency}.ts`), 'export const dependency = 1;\n');
  for (const [index, item] of cases.entries()) {
    const filePath = `src/case-${index}.ts`;
    await fs.writeFile(path.join(fixture, filePath), item.source);
    const input = { text: item.source, filePath, language: 'typescript', lineCount: item.source.split('\n').length };
    const ast = readProjectContextAst(input, true);
    const flow = extractFileFlowFromSource(input, ast);
    const actualImports = flow.imports.map((record) => record.specifier);
    const actualExports = flow.exports.map((record) => record.exportedName ?? record.name);
    const output = await ProjectContext.execute({ kind: 'file-flow', scope: { projectRoot: fixture }, payload: { filePath } });
    const desiredInvariantHolds = JSON.stringify(actualImports) === JSON.stringify(item.imports) &&
      (!item.exports || JSON.stringify(actualExports) === JSON.stringify(item.exports)) &&
      (item.exportCount === undefined || flow.exports.length === item.exportCount);
    results.push({ name: item.name, desiredInvariantHolds, observed: {
      astStatus: ast.status, syntaxValid: ast.syntaxValid,
      astImports: ast.status === 'ready' ? ast.summary.imports : [],
      imports: actualImports, exports: actualExports, unavailableReason: flow.unavailableReason,
      publicImports: output.data.imports?.map((relation) => relation.to?.label),
      publicExportRelations: output.data.outflow?.filter((relation) => relation.kind === 'exports').map((relation) => relation.label),
      publicErrors: output.errors ?? [],
    }});
  }
  const regular = 'export function helper() { return 1; }\nexport function run() { return helper(); }\n';
  const filePath = 'src/regular.ts';
  await fs.writeFile(path.join(fixture, filePath), regular);
  const request = { kind: 'file-symbols', scope: { projectRoot: fixture }, payload: { filePath } };
  extractionCount = 0;
  await withCodeGraphProjectContextSession({ dataRoot: path.join(root, 'public-session') }, async (session) => {
    await session.execute(request);
    const afterSymbols = extractionCount;
    const flow = await session.execute({ ...request, kind: 'file-flow' });
    results.push({ name: 'production-shared-session-sdk-calls', classification: 'non-defect-observation', observed: { afterSymbols, afterFlow: extractionCount, callees: flow.data.callees.map((call) => call.to?.label), errors: flow.errors ?? [] } });
    assert.equal(extractionCount, 1);
  });
  extractionCount = 0;
  await withCodeGraphSymbolExtractor({ dataRoot: path.join(root, 'expanded-session') }, async (extractor) => {
    const analysis = new FileAnalysisSession(false, extractor);
    const service = new ProjectContextService(PROJECT_CONTEXT_DEFAULT_HANDLERS, analysis);
    try {
      await service.execute(request);
      const afterSymbols = extractionCount;
      const flow = await service.execute({ ...request, kind: 'file-flow' });
      results.push({ name: 'internal-symbols-only-session-mode-upgrade', classification: 'internal-mode-branch-no-standard-host-consumer', observed: { afterSymbols, afterFlow: extractionCount, errors: flow.errors ?? [] } });
    } finally { analysis.dispose(); }
  });
  const result = { baselineCommit: '9cf3ca2', runtime: process.version, results };
  const output = process.argv[2] ?? new URL('flow-boundary-probe.red.json', import.meta.url);
  await fs.writeFile(output, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = results.some((result) => result.desiredInvariantHolds === false) ? 1 : 0;
} finally {
  CodeGraphProcess.prototype.extract = originalExtract;
  await fs.rm(root, { recursive: true, force: true });
}
