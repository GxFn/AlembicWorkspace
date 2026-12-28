import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadPlugins } from '../../../AlembicCore/src/core/ast/index.js';
import { parseToTree } from '../../../AlembicCore/src/core/AstAnalyzer.js';
import { readProjectContextAst } from '../../../AlembicCore/src/service/project-context/analysis/astFacts.js';
import { extractFileSymbolsFromSource } from '../../../AlembicCore/src/service/project-context/fileSymbols/extract.js';
import { extractFileFlowFromSource } from '../../../AlembicCore/src/service/project-context/fileFlow/extract.js';

describe('legacy source-text supplement evidence', () => {
  it('reads the same SDK fixture texts through the existing Core source producers', async () => {
    const ledger = path.dirname(fileURLToPath(import.meta.url));
    const sdk = JSON.parse(await fs.readFile(path.join(ledger, 'extraction-probe-result.json'), 'utf8'));
    await loadPlugins();
    const records = [];
    for (const sample of sdk.records) {
      const input = { text: sample.text, filePath: sample.filePath, language: sample.language, lineCount: sample.text.split(/\r\n|\n|\r/).length };
      const facts = readProjectContextAst(input, true);
      const parsed = facts.status === 'ready' ? parseToTree(input.text, facts.parserLanguage) : null;
      let syntax;
      try {
        const root = parsed?.rootNode as unknown as { hasError: boolean } | undefined;
        syntax = root ? { hasError: root.hasError } : { unavailable: true };
      } finally {
        parsed?.tree.delete();
      }
      records.push({ name: sample.name, status: facts.status, syntax, symbols: extractFileSymbolsFromSource(input, facts), flow: extractFileFlowFromSource(input, facts), summary: facts.status === 'ready' ? { classes: facts.summary.classes, protocols: facts.summary.protocols, methods: facts.summary.methods, properties: facts.summary.properties, imports: facts.summary.imports, exports: facts.summary.exports, callSites: facts.summary.callSites } : undefined });
    }
    await fs.writeFile(path.join(ledger, 'legacy-probe-result.json'), JSON.stringify({ records }, null, 2) + '\n');
    expect(records.find((record) => record.name === 'syntax-error')?.syntax).toEqual({ hasError: true });
    expect(records.find((record) => record.name === 'unicode-columns')?.syntax).toEqual({ hasError: false });
    expect(records.find((record) => record.name === 'calls')?.summary?.callSites.length).toBeGreaterThan(0);
  });
});
