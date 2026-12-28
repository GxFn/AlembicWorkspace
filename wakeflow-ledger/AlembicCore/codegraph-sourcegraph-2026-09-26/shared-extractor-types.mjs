import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('package.json'));
const ts = require('typescript');
const files = ["src/service/code-analysis/withCodeGraphSymbolExtractor.ts", "src/service/project-context/analysis/codeGraphSession.ts", "src/service/project-context/analysis/codeGraphSymbols.ts", "src/service/project-context/fileSymbols/contracts.ts", "src/service/project-context/fileSymbols/extract.ts", "src/core/ast/lang-typescript.ts", "src/core/ast/lang-javascript.ts", "test/CodeGraphProjectContext.test.ts"];
const configPath = ts.findConfigFile(process.cwd(), ts.sys.fileExists, 'tsconfig.json');
const config = ts.readConfigFile(configPath, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const program = ts.createProgram(files.map(file => path.resolve(file)), { ...parsed.options, noEmit: true, rootDir: process.cwd() });
const diagnostics = files.flatMap(file => {
  const source = program.getSourceFile(path.resolve(file));
  return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)].map(d => ({ file, line: d.start === undefined ? null : source.getLineAndCharacterOfPosition(d.start).line + 1, code: d.code, message: ts.flattenDiagnosticMessageText(d.messageText, '\n') }));
});
const report = { files, diagnostics };
fs.writeFileSync(new URL('symbols-types.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
process.exitCode = diagnostics.length ? 1 : 0;
