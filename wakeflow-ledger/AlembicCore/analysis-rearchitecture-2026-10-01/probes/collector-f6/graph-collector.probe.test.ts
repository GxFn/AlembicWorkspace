import fs from 'node:fs';

// 经 Plugin 的 alembic_graph 工具入口采一次 space / map 查询，记下模块节点与请求情况。
// HOST_ROOT 指向 Plugin 快照或工作树；HOST_ALIAS=plugin；SQLITE_ALIAS_ROOT 指向 Core。
const HOST_ROOT = process.env.HOST_ROOT as string;
const OUT = process.env.COLLECT_OUT as string;
const ROOTS = (process.env.COLLECT_ROOTS as string).split(',');

test('graph collector', async () => {
  const { routeGraphTool } = await import(`${HOST_ROOT}/lib/host-runtime/mcp/handlers/tool-router.ts`);
  const { buildProjectRuntimeContext } = await import(
    `${HOST_ROOT}/lib/host-runtime/context/ProjectRuntimeContext.ts`
  );
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const ctx = {
      container: { get: () => undefined, singletons: { _projectRoot: root } },
      projectRuntime: buildProjectRuntimeContext({ projectRoot: root }),
    };
    for (const queryKind of ['space', 'map'] as const) {
      const started = Date.now();
      const output = (
        await routeGraphTool(ctx as never, {
          projectRoot: root,
          queryKind,
          budget: { itemLimit: 500, relationHopLimit: 10 },
        })
      ).structuredContent as {
        status: string;
        nodes: Array<{ id: string; label: string; nodeType: string; path?: string }>;
        relations: unknown[];
        diagnostics: Array<{ message?: string }>;
        meta: { projectContext?: { requestKinds?: string[]; errorCount?: number } };
        summary: string;
      };
      const nodeTypes: Record<string, number> = {};
      for (const node of output.nodes) {
        nodeTypes[node.nodeType] = (nodeTypes[node.nodeType] ?? 0) + 1;
      }
      result[`${name}:${queryKind}`] = {
        durationMs: Date.now() - started,
        status: output.status,
        nodeTypes,
        modules: output.nodes
          .filter((node) => node.nodeType === 'module')
          .map((node) => `${node.label} @ ${node.path ?? '?'}`)
          .sort(),
        relations: output.relations.length,
        diagnostics: output.diagnostics.map((item) => item.message ?? '').slice(0, 5),
        requestKinds: output.meta.projectContext?.requestKinds,
        errorCount: output.meta.projectContext?.errorCount,
        summary: output.summary,
      };
    }
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
