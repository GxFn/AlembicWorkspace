import path from 'node:path';
import ts from '../../../AlembicCore/node_modules/typescript/lib/typescript.js';

const files = [
  'src/core/discovery/CustomConfigDiscoverer.ts',
  'src/core/discovery/ProjectSpecLocator.ts',
].map((file) => path.resolve(file));
const configPath = ts.findConfigFile(process.cwd(), ts.sys.fileExists, 'tsconfig.json');
const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
const config = ts.parseJsonConfigFileContent(loaded.config, ts.sys, path.dirname(configPath));
const program = ts.createProgram({ rootNames: files, options: { ...config.options, noEmit: true } });
const diagnostics = [
  ...(loaded.error ? [loaded.error] : []),
  ...config.errors,
  ...program.getOptionsDiagnostics(),
  ...files.flatMap((file) => {
    const source = program.getSourceFile(file);
    return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)];
  }),
];
console.log(JSON.stringify({ sourceFiles: files.map((file) => path.relative(process.cwd(), file)), diagnosticCount: diagnostics.length }));
for (const diagnostic of diagnostics) {
  const location = diagnostic.file && diagnostic.start !== undefined
    ? `${path.relative(process.cwd(), diagnostic.file.fileName)}:${diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start).line + 1}`
    : '';
  console.log(`${location} TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')}`);
}
if (diagnostics.length) process.exitCode = 1;
