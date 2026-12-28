import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugins } from '../../../AlembicCore/src/core/ast/index.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { normalizeCodeGraphFlow } from '../../../AlembicCore/src/service/code-analysis/CodeGraphFlow.js';
import { readProjectContextAst } from '../../../AlembicCore/src/service/project-context/analysis/astFacts.js';
import { extractFileFlowFromSource } from '../../../AlembicCore/src/service/project-context/fileFlow/extract.js';

test('observes current integration on real syntax and production files', async () => {
  await loadPlugins();
  const ledger = path.dirname(fileURLToPath(import.meta.url));
  const core = path.resolve(ledger, '../../../AlembicCore');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-flow-corpus-'));
  const worker = await CodeGraphProcess.open({dataRoot: root});
  const rows = [];
  const fixtures = [
    ['optional', 'client?.send?.(1);'],
    ['parenthesized', '(helper)();'],
    ['parenthesized-member', '(client.send)(1);'],
    ['asserted', '(helper as Handler)(1);'],
    ['namespace-constructor', 'new ns.Client(1);'],
    ['computed-member', "client['send'](1);"],
    ['tagged-template', 'tag`hello ${helper()}`;'],
    ['optional-helper', 'helper?.(1);'],
  ];
  const sources = fixtures.map(([name,body]) => ({name, filePath:`${name}.ts`, text:`function run() { ${body} }`}));
  for (const filePath of [
    'src/service/code-analysis/CodeGraphFlow.ts',
    'src/service/code-analysis/withCodeGraphAnalysis.ts',
    'src/service/project-context/analysis/FileAnalysisSession.ts',
    'src/infrastructure/analysis/CodeGraphProcess.ts',
    'src/service/project-context/fileFlow/normalize.ts',
    'src/core/analysis/JsCallSiteExtractor.ts',
  ]) sources.push({name:filePath,filePath,text:await fs.readFile(path.join(core,filePath),'utf8')});
  try {
    for (const {name,...source} of sources) {
      const input = {...source, lineCount: source.text.split(/\r\n|\n|\r/).length};
      const ast = readProjectContextAst(input,true);
      const legacy = extractFileFlowFromSource(input,ast);
      const raw = await worker.extract(input.filePath,input.text);
      const flow = normalizeCodeGraphFlow(input,raw,legacy);
      rows.push({name, available:!flow.unavailableReason, reason:flow.unavailableReason,
        sdkReferences:raw.references?.length, astEvidence:legacy.callSiteEvidence?.length, calls:flow.callSites.length,
        ...(!flow.unavailableReason ? {} : {references:raw.references,evidence:legacy.callSiteEvidence})});
    }
    await fs.writeFile(path.join(ledger,'flow-integration-probe.json'),JSON.stringify(rows,null,2));
    console.log(JSON.stringify(rows.map(({references,evidence,...summary})=>summary),null,2));
  } finally { await worker.close(); await fs.rm(root,{recursive:true,force:true}); }
});
