import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ProjectContext,
  withCodeGraphProjectContextSession,
} from '../src/project-context.js';
import { NodeProjectContextFoundationHostPorts } from '../src/projectContextFoundation.js';

const OUT = process.env.PROBE_OUT!;

async function run(name: string, files: Record<string, string>, link: boolean) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ws-probe-')));
  const projectRoot = path.join(root, 'project');
  const dataRoot = path.join(root, 'data');
  for (const [file, source] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(projectRoot, file)), { recursive: true });
    await fs.writeFile(path.join(projectRoot, file), source);
  }
  if (link) {
    await fs.mkdir(path.join(projectRoot, 'node_modules/@demo'), { recursive: true });
    await fs.symlink(
      path.join(projectRoot, 'packages/lib'),
      path.join(projectRoot, 'node_modules/@demo/lib')
    );
  }
  const request = {
    kind: 'file-flow' as const,
    scope: { projectRoot, repoId: 'repo' },
    payload: { filePath: 'packages/app/src/main.ts' },
  };
  const describeCalls = (result: any) =>
    (result.data?.callers ?? []).map(
      (call: any) =>
        `${call.label ?? ''} => ${call.unresolved ? 'unresolved' : `${call.to?.filePath}#${call.to?.symbol}`}`
    );
  const live = await ProjectContext.execute(request);
  let captured: unknown;
  let error: string | undefined;
  try {
    await withCodeGraphProjectContextSession({ dataRoot }, async (context) => {
      const sources = Object.entries(files).filter(([file]) => /\.(ts|tsx|js)$/.test(file));
      const capture = await new NodeProjectContextFoundationHostPorts(context).createInputCapture({
        repositories: [{ repoId: 'repo', scopeId: 'repo', relativeRoot: '.', sourceRoot: projectRoot }],
        files: sources.map(([relativePath, source]) => ({
          repoId: 'repo',
          relativePath,
          content: Buffer.from(source),
        })),
      });
      if (!capture) throw new Error('no capture');
      const result = await context.execute(request, { sourceReader: capture.reader });
      captured = { errors: result.errors, calls: describeCalls(result) };
    });
  } catch (cause) {
    error = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
  }
  await fs.rm(root, { recursive: true, force: true });
  return { name, link, live: describeCalls(live), captured, error };
}

describe('workspace package probe', () => {
  it('records how package-entry imports resolve', async () => {
    const app = {
      'package.json': '{"name":"root","private":true,"workspaces":["packages/*"]}',
      'packages/app/package.json': '{"name":"@demo/app","dependencies":{"@demo/lib":"workspace:*"}}',
      'packages/app/src/main.ts':
        "import { helper } from '@demo/lib';\nimport { deep } from '@demo/lib/deep';\nexport function run() { helper(); deep(); }\n",
      'packages/lib/src/index.ts': 'export function helper() {}\n',
      'packages/lib/src/deep.ts': 'export function deep() {}\n',
    };
    const variants: Record<string, string> = {
      main: '{"name":"@demo/lib","main":"src/index.ts"}',
      exports:
        '{"name":"@demo/lib","exports":{".":"./src/index.ts","./deep":"./src/deep.ts"}}',
      'types-and-dist':
        '{"name":"@demo/lib","main":"dist/index.js","types":"src/index.ts"}',
    };
    const results = [];
    for (const [name, manifest] of Object.entries(variants)) {
      for (const link of [false, true]) {
        results.push(await run(name, { ...app, 'packages/lib/package.json': manifest }, link));
      }
    }
    await fs.writeFile(OUT, JSON.stringify(results, null, 2));
    expect(results.length).toBe(6);
  }, 120_000);
});
