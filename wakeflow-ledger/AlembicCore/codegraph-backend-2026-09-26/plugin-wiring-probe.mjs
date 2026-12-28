import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'plugin-wiring-review-'));
process.env.ALEMBIC_HOME = path.join(root, 'home');
const output = {};
let host;
try {
  const projectRoot = path.join(root, 'project');
  await fs.mkdir(path.join(projectRoot, 'lib'), { recursive: true });
  await fs.writeFile(path.join(projectRoot, 'package.json'), '{"name":"review-fixture"}');
  await fs.writeFile(path.join(projectRoot, 'lib/index.ts'), 'export const value = 1;');
  const { wrapHandler } = await import('../../../AlembicPlugin/dist/lib/host-runtime/mcp/errorHandler.js');
  const handlerCode = async (error) => {
    const wrapped = wrapHandler('alembic_review_probe', async () => { throw error; });
    const result = await wrapped({}, {});
    return result.structuredContent.error.code;
  };
  output.errorHandler = {
    domCancellation: await handlerCode(new DOMException('cancel test', 'AbortError')),
    businessCode: await handlerCode(Object.assign(new Error('business test'), { code: 'PLAN_INVALID_OPERATION' })),
  };
  assert.equal(output.errorHandler.domCancellation, 'CANCELLED');
  assert.equal(output.errorHandler.businessCode, 'PLAN_INVALID_OPERATION');
  const { HostMcpServer } = await import('../../../AlembicPlugin/dist/lib/host-runtime/mcp/HostMcpServer.js');
  host = new HostMcpServer({ projectRoot });
  const controller = new AbortController();
  controller.abort(new DOMException('Graph request cancelled by caller', 'AbortError'));
  const result = await host.handleToolCall('alembic_graph', { queryKind: 'file-symbols', filePath: 'lib/index.ts' }, { signal: controller.signal });
  output.graph = { errorCode: result.errorCode, success: result.success, message: result.message };
  await fs.writeFile(new URL(process.argv[2] ?? './plugin-wiring-probe.json', import.meta.url), JSON.stringify(output, null, 2));
  assert.equal(output.graph.errorCode, 'CANCELLED');
} finally {
  await host?.shutdown();
  await fs.rm(root, { recursive: true, force: true });
}
