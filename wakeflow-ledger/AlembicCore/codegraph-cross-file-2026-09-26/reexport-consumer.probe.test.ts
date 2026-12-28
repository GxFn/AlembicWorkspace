import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProjectContext } from '../../../AlembicCore/src/project-context.js';
import { ProjectContextProjectGraphProvider } from '../../../AlembicPlugin/lib/service/project-knowledge-context/project/ProjectGraphProvider.js';

test('re-export source stays a file through actual Core module and Plugin graph projection', async () => {
  const ledger = path.dirname(fileURLToPath(import.meta.url));
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'alembic-reexport-consumer-'));
  const rows = [];
  try {
    for (const privateHomonym of [false, true]) {
      const projectRoot = path.join(scratch, privateHomonym ? 'homonym' : 'bare');
      await fs.mkdir(path.join(projectRoot, 'src'), { recursive: true });
      await fs.writeFile(path.join(projectRoot, 'package.json'), JSON.stringify({ name: 'consumer-review' }));
      await fs.writeFile(path.join(projectRoot, 'src/barrel.ts'),
        `${privateHomonym ? 'function onlyRemote() { return 0; }\n' : ''}export { onlyRemote } from './target.js';\n`);
      await fs.writeFile(path.join(projectRoot, 'src/target.ts'), 'export function onlyRemote() { return 1; }\n');
      const scope = { projectRoot, repoId: 'consumer-review', sourceFolder: '.' };
      const flow = await ProjectContext.execute({ kind: 'file-flow', scope, payload: { filePath: 'src/barrel.ts' } });
      const module = await ProjectContext.execute({ kind: 'module', scope,
        payload: { moduleName: 'barrel', modulePath: 'src', ownedFiles: ['src/barrel.ts'] } });
      const repo = await ProjectContext.execute({ kind: 'repo', scope,
        payload: { repoName: 'consumer-review', repoRoot: '.', includeMapSummary: false } });
      // 受控边界仅为认证收据元数据：facts 来自真实 Core 公开入口，Graph 使用正式认证投影。
      // 不启动 SDK、不伪造 flow/module/relation，也不声称验证了收据签发或整个 MCP transport。
      const options = { certifiedEnvelopes: [repo, module], certifiedProbe: {
          artifactId: 'cpf-v1:reexport-consumer-review', blockingReasons: [],
          canonicalScopeHash: `sha256:${'a'.repeat(64)}`,
          certifiedSourceVectorHash: `sha256:${'b'.repeat(64)}`,
          comparisonStatus: 'matched' as const, observedSourceVectorHash: `sha256:${'b'.repeat(64)}`,
          receiptHash: `sha256:${'c'.repeat(64)}`,
          repositories: [{ repoId: 'consumer-review', relativeRoot: '.' }],
        } };
      const output = await new ProjectContextProjectGraphProvider().resolveAlembicGraph(
        { projectRoot, queryKind: 'space', query: 'onlyRemote', budget: { itemLimit: 100, detailLimit: 100, relationHopLimit: 10 } }, options
      );
      const fileOutput = await new ProjectContextProjectGraphProvider().resolveAlembicGraph(
        { projectRoot, queryKind: 'space', query: 'barrel', budget: { itemLimit: 100, detailLimit: 100, relationHopLimit: 10 } }, options
      );
      const reexport = flow.data.outflow.find((relation) => relation.kind === 'exports');
      rows.push({ privateHomonym,
        coreExportFrom: reexport?.from,
        coreExportTo: reexport?.to,
        coreExportRefId: reexport?.ref?.id,
        coreExportUnresolved: reexport?.unresolved,
        modulePublicSurfaces: module.data.publicSurfaces.map((symbol) => ({ name: symbol.name, filePath: symbol.filePath })),
        graphNodes: output.nodes,
        graphRelations: output.relations,
        graphStatus: output.status,
        graphDiagnosticCodes: output.diagnostics.map((entry) => entry.code),
        fileQueryRelations: fileOutput.relations,
      });
    }
    const json = JSON.stringify(rows, (_key, value) => typeof value === 'string' && value.includes(scratch) ? value.replaceAll(scratch, '<fixture>') : value, 2);
    await fs.writeFile(path.join(ledger, 'reexport-consumer-probe.json'), `${json}\n`);
    console.log(json);
    for (const row of rows) {
      expect(row.coreExportFrom.symbol).toBeUndefined();
      expect(row.coreExportFrom.ref?.kind).toBe('file');
      expect(row.modulePublicSurfaces).toEqual([]);
      expect(row.graphNodes.filter((node) => node.nodeType === 'symbol' && node.label === 'onlyRemote')).toEqual([]);
      expect(row.graphRelations.every((edge) => edge.relationType !== 'calls')).toBe(true);
      expect(row.fileQueryRelations).toEqual(expect.arrayContaining([
        expect.objectContaining({fromId: 'file:src/barrel.ts', toId: 'file:src/target.ts', relationType: 'exports'}),
      ]));
      expect(row.fileQueryRelations.every((edge) => edge.relationType !== 'calls')).toBe(true);
    }
  } finally {
    await fs.rm(scratch, { recursive: true, force: true });
  }
});
