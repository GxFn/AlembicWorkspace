import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const state = vi.hoisted(() => ({ pause: false, ready: undefined, child: undefined, signal: undefined }));
vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    execFile(...args) {
      const child = original.execFile(...args);
      if (state.pause && args[0] === 'git') {
        state.signal = args[2]?.signal;
        state.child = child;
        child.once('spawn', () => {
          if (!child.kill('SIGSTOP')) state.ready.reject(new Error('Could not stop the real Git process'));
          else state.ready.resolve(child);
        });
      }
      return child;
    },
  };
});

import { execFile } from 'node:child_process';
import { RecordingProjectSourceReader, ReplayProjectSourceReader } from '../../../AlembicCore/src/infrastructure/io/ProjectInputSnapshot.js';
import { readCodeGraphGitInput } from '../../../AlembicCore/src/infrastructure/io/CodeGraphGitInput.js';

function initialize(root) {
  return new Promise((resolve, reject) => execFile('git', ['init', '-q'], { cwd: root }, error => error ? reject(error) : resolve()));
}

test.skipIf(process.platform === 'win32')('forwards the terminal verification signal to an in-flight real Git observation', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'git-input-cancel-'));
  let verification;
  try {
    await initialize(root);
    await Promise.all(Array.from({ length: 300 }, (_, i) => fs.writeFile(path.join(root, `file-${i}.ts`), 'export {};')));
    const reader = new RecordingProjectSourceReader([{ id: 'repo', path: root }]);
    const request = { cwd: root, args: ['ls-files', '-z', '-o', '--exclude-standard'] };
    await readCodeGraphGitInput(reader, request);
    state.ready = Promise.withResolvers();
    state.pause = true;
    const controller = new AbortController();
    let settled = false;
    verification = reader.verify({ signal: controller.signal }).then(
      () => { settled = true; return 'resolved'; },
      error => { settled = true; return error.name; },
    );
    await state.ready.promise;
    controller.abort(new Error('terminal capture verification cancelled'));
    await new Promise(resolve => setTimeout(resolve, 150));
    const observed = { signalForwarded: state.signal === controller.signal, settledBeforeResume: settled };
    console.log(JSON.stringify(observed));
    // Always release the real child before asserting; the RED must not leave a stopped process.
    state.child.kill('SIGCONT');
    await verification;
    expect(observed).toEqual({ signalForwarded: true, settledBeforeResume: true });
  } finally {
    state.pause = false;
    if (state.child?.exitCode === null) state.child.kill('SIGCONT');
    await verification;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('reads old alias-keyed snapshot bytes through the newly declared canonical root alias', async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'old-snapshot-alias-'));
  try {
    await fs.mkdir(path.join(base, 'real'));
    const realRoot = await fs.realpath(path.join(base, 'real'));
    const aliasRoot = path.join(base, 'alias');
    await fs.symlink(realRoot, aliasRoot, 'dir');
    await fs.writeFile(path.join(realRoot, 'source.ts'), 'export const value = 1;');
    // A recorder without aliases produces the existing V1 path representation.
    const priorReader = new RecordingProjectSourceReader([{ id: 'repo', path: realRoot }]);
    const original = await priorReader.readFile(path.join(aliasRoot, 'source.ts'));
    await priorReader.verify();
    const snapshot = JSON.parse(JSON.stringify(await priorReader.snapshot()));
    expect(snapshot.sourceFiles).toBeUndefined();
    const replay = new ReplayProjectSourceReader(snapshot, [{ id: 'repo', path: realRoot, aliases: [aliasRoot] }]);
    expect(await replay.readFile(path.join(aliasRoot, 'source.ts'))).toEqual(original);
    expect(await replay.readFile(path.join(realRoot, 'source.ts'))).toEqual(original);
    replay.assertComplete();
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
});

test('records a control-root alias canonically so its support directory replays after rebinding', async () => {
  const { NodeProjectContextFoundationHostPorts } = await import('../../../AlembicCore/src/service/project-context/foundation/nodePorts.js');
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'control-root-alias-'));
  try {
    await fs.mkdir(path.join(base, 'workspace/repo'), { recursive: true });
    const control = await fs.realpath(path.join(base, 'workspace'));
    const repo = path.join(control, 'repo');
    const alias = path.join(base, 'workspace-alias');
    await fs.symlink(control, alias, 'dir');
    const content = Buffer.from('export const value = 1;');
    await fs.writeFile(path.join(repo, 'source.ts'), content);
    const capture = await new NodeProjectContextFoundationHostPorts().createInputCapture({
      repositories: [{ repoId: 'repo', scopeId: 'scope', relativeRoot: '.', sourceRoot: repo }],
      controlRoot: alias,
      files: [{ repoId: 'repo', relativePath: 'source.ts', content }],
    });
    if (!capture) throw new Error('Expected the actual native input capture');
    const entries = await capture.reader.readDirectory(alias);
    const snapshot = await capture.snapshot();
    const controlId = snapshot.roots.find(root => root.id !== 'repo').id;
    const offlineControl = path.join(base, 'offline/workspace');
    const replay = new ReplayProjectSourceReader(snapshot, [
      { id: 'repo', path: path.join(offlineControl, 'repo') },
      { id: controlId, path: offlineControl },
    ]);
    expect((await replay.readDirectory(offlineControl)).map(entry => entry.name)).toEqual(entries.map(entry => entry.name));
    replay.assertComplete();
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
});
