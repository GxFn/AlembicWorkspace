import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadPlugins } from '../../../AlembicCore/src/core/ast/index.js';
import { readProjectContextAst } from '../../../AlembicCore/src/service/project-context/analysis/astFacts.js';
import { extractFileSymbolsFromSource } from '../../../AlembicCore/src/service/project-context/fileSymbols/extract.js';
import { normalizeCodeGraphSymbols } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSymbols.js';
import { CodeGraphProcess } from '../../../AlembicCore/src/infrastructure/analysis/CodeGraphProcess.js';
import { withCodeGraphProjectContextSession } from '../../../AlembicCore/src/service/project-context/analysis/codeGraphSession.js';
import type { FileSymbolContext } from '../../../AlembicCore/src/domain/project-context/index.js';
import { hashBytes } from '../../../AlembicCore/src/shared/canonicalJson.js';

describe('bounded current-source CodeGraph corpus', () => {
  it('records real SDK, legacy and normalized symbols for production sources and precise syntax shapes', async () => {
    const ledger = path.dirname(fileURLToPath(import.meta.url));
    const core = path.resolve(ledger, '../../../AlembicCore');
    const sources = [
      'src/service/project-context/analysis/FileAnalysisSession.ts',
      'src/infrastructure/io/ProjectInputSnapshot.ts',
      'src/core/discovery/DiscovererRegistry.ts',
      'src/service/project-context/foundation/nodePorts.ts',
    ];
    const inputs = await Promise.all(sources.map(async (filePath) => ({ filePath, text: await fs.readFile(path.join(core, filePath), 'utf8') })));
    inputs.push(
      { filePath: 'fixtures/generic.ts', text: 'export const project: <T extends { value: string; nested?: { count: number } }>(input: T) => T =\n  (input) => input;\n' },
      { filePath: 'fixtures/anonymous-class.ts', text: 'export default class { run() {} }\n' },
      { filePath: 'fixtures/anonymous-function.ts', text: 'export default function (value: string) { return value; }\n' },
      { filePath: 'fixtures/namespace.ts', text: 'export namespace Models { export class Box { run() {} } export function make() { return new Box(); } }\n' },
      { filePath: 'fixtures/private.ts', text: 'export class Cache { #items = []; #read() { return this.#items; } get size() { return this.#read().length; } }\n' },
    );
    const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-symbol-corpus-'));
    const sourceRoot = path.join(scratch, 'sources');
    for (const input of inputs) {
      const file = path.join(sourceRoot, input.filePath);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, input.text);
    }
    await loadPlugins();
    const worker = await CodeGraphProcess.open({ dataRoot: scratch });
    const records = [];
    try {
      await withCodeGraphProjectContextSession({ dataRoot: scratch }, async (context) => {
      for (const value of inputs) {
        const input = { ...value, language: 'typescript', lineCount: value.text.split(/\r\n|\n|\r/).length };
        const facts = readProjectContextAst(input, false);
        const legacy = extractFileSymbolsFromSource(input, facts);
        const extraction = await worker.extract(input.filePath, input.text);
        const normalized = normalizeCodeGraphSymbols(input, extraction, legacy);
        const actual = await context.execute({ kind: 'file-symbols', scope: { projectRoot: sourceRoot }, payload: { filePath: input.filePath } });
        records.push({ filePath: input.filePath, sourceHash: hashBytes(Buffer.from(input.text)), legacy, extraction, normalized, production: { errors: actual.errors, symbols: (actual.data as FileSymbolContext | undefined)?.symbols } });
      }
      });
      await fs.writeFile(path.join(ledger, 'symbols-corpus-result.json'), JSON.stringify({ records }, null, 2) + '\n');
      expect(records).toHaveLength(9);
      expect(records.every((record) => record.extraction.errors.length === 0)).toBe(true);
      for (const record of records) {
        if (/anonymous|namespace/.test(record.filePath)) {
          expect(record.production.errors, record.filePath).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'query-unavailable', message: expect.stringContaining('coverage unavailable') })]));
        } else {
          expect(record.production.errors, record.filePath).toBeUndefined();
          expect(record.production.symbols?.length, record.filePath).toBeGreaterThan(0);
        }
      }
    } finally {
      await worker.close();
      await fs.rm(scratch, { recursive: true, force: true });
    }
  }, 30_000);
});
