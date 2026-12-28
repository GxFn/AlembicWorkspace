import fs from 'node:fs/promises';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { withProjectContextSession } from '<WORKSPACE>/AlembicCore/src/service/project-context/ProjectContextService.js';

const OUT = path.join(import.meta.dirname, 'out');
it.runIf(process.env.PROBE_PART === 'endpoint')('unresolved endpoint shape', async () => {
  await loadPlugins();
  const out: Record<string, unknown> = {};
  await withProjectContextSession(async (context) => {
    for (const [root, filePath] of [
      ['<WORKSPACE>/BiliDili', 'BiliDili/AppCoordinator.swift'],
      ['<WORKSPACE>/AlembicDashboard', 'src/api/guard.ts'],
    ]) {
      const response = await context.execute({ kind: 'file-flow', scope: { projectRoot: root }, payload: { filePath } });
      const data = response.data as { callers: Record<string, any>[]; imports: Record<string, any>[] };
      const pick = (r: Record<string, any>) => ({
        label: r.label,
        from: { label: r.from?.label, symbol: r.from?.symbol, filePath: r.from?.filePath, hasRef: Boolean(r.from?.ref) },
        to: { label: r.to?.label, symbol: r.to?.symbol, filePath: r.to?.filePath, hasRef: Boolean(r.to?.ref) },
        unresolved: r.unresolved,
        reason: r.reason,
        range: r.range,
      });
      out[filePath] = {
        calls: data.callers.length,
        unresolvedSample: data.callers.filter((r) => r.unresolved).slice(0, 4).map(pick),
        resolvedSample: data.callers.filter((r) => !r.unresolved).slice(0, 3).map(pick),
        importSample: data.imports.slice(0, 3).map(pick),
      };
    }
  });
  await fs.writeFile(path.join(OUT, 'E5-endpoints.json'), JSON.stringify(out, null, 1));
});
