import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from '../../../AlembicCore/node_modules/vitest/dist/index.js';
import { CustomConfigDiscoverer } from '../../../AlembicCore/src/core/discovery/CustomConfigDiscoverer.js';
import type { ProjectSourceReader } from '../../../AlembicCore/src/types/projectSourceReader.js';

// 隔离 review probe，不加入产品测试清单；仅替换输入读取端口，全部生产 parser/loader 照常执行。
const cases: Array<{ name: string; files: Record<string, string>; targets: string[] }> = [
  {
    name: 'Boxfile local override and source spec',
    files: {
      Boxfile: "host_app 'Host'\nlayer 'Core' do\n  box 'Lib', '1.0'\nend\n",
      'Boxfile.local': "layer 'Core' do\n  box 'Lib', :path => 'Modules/Lib'\nend\n",
      'Host/Main.swift': 'class Host {}',
      'Modules/Lib/Lib.boxspec': "s.name = 'Lib'\ns.sources = 'Sources'\ns.dependency 'External'\n",
      'Modules/Lib/Sources/Lib.swift': 'class Lib {}',
    },
    targets: ['Host', 'Lib'],
  },
  {
    name: 'custom project spec in a non-default directory',
    files: {
      'Knowledge/Alembic.boxspec.json': JSON.stringify({ customDiscoverer: {
        id: 'reader-cmake', displayName: 'Reader CMake', markers: ['Custom.marker', 'Ignored.marker'],
        markerStrategy: 'any', language: ['cpp'], confidence: 0.96, parser: 'cmake',
      } }),
      'Custom.marker': '',
      'Ignored.marker': '',
      'CMakeLists.txt': 'project(Custom)\nadd_library(Custom STATIC custom.cpp)\n',
      'custom.cpp': 'void custom() {}',
    },
    targets: ['Custom'],
  },
  {
    name: 'XcodeGen YAML',
    files: {
      'project.yml': 'name: Reader\ntargets:\n  App:\n    type: application\n    platform: iOS\n    sources: App\n',
      'App/Main.swift': 'class App {}',
    },
    targets: ['App'],
  },
  {
    name: 'Melos nested package',
    files: {
      'melos.yaml': 'name: workspace\npackages:\n  - packages/**\n',
      'packages/one/pubspec.yaml': 'name: one\n',
      'packages/one/lib/main.dart': 'void main() {}',
    },
    targets: ['one'],
  },
  ...(['Bazel', 'Buck2', 'Pants'] as const).map((name) => ({
    name,
    files: {
      [name === 'Bazel' ? 'WORKSPACE' : name === 'Buck2' ? '.buckconfig' : 'pants.toml']: '',
      [name === 'Buck2' ? 'BUCK' : 'BUILD']: 'cc_library(name = "core", srcs = ["core.cpp"])\ncc_binary(name = "app", deps = [":core"], srcs = ["app.cpp"])\n',
      'core.cpp': 'void core() {}',
      'app.cpp': 'void app() {}',
    },
    targets: ['core', 'app'],
  })),
  {
    name: 'Gradle convention modules',
    files: {
      'build-logic/convention/build.gradle.kts': '',
      'settings.gradle.kts': 'include(":app", ":lib")\n',
      'app/build.gradle.kts': 'plugins { id("demo.android.application") }\ndependencies { implementation(project(":lib")) }\n',
      'app/src/main/App.kt': 'class App',
      'lib/build.gradle.kts': 'plugins { id("demo.android.library") }\n',
      'lib/src/main/Lib.kt': 'class Lib',
    },
    targets: [':app', ':lib'],
  },
  {
    name: 'CMake root and subdirectory',
    files: {
      'CMakeLists.txt': 'project(Reader)\nadd_library(core STATIC core.cpp)\nadd_subdirectory(app)\n',
      'core.cpp': 'void core() {}',
      'app/CMakeLists.txt': 'add_executable(app app.cpp)\ntarget_link_libraries(app PRIVATE core)\n',
      'app/app.cpp': 'void app() {}',
    },
    targets: ['core', 'app'],
  },
  {
    name: 'Nx project JSON',
    files: {
      'nx.json': '{}',
      'apps/one/project.json': '{"name":"one","root":"apps/one","projectType":"application","tags":["app"]}',
      'apps/one/main.ts': 'export const one = 1;',
    },
    targets: ['one'],
  },
  {
    name: 'Flutter bridge and nested pubspec',
    files: {
      '.flutter-plugins-dependencies': '{"plugins":{"ios":[{"name":"plugin","path":"/external/plugin"}]}}',
      'flutter/pubspec.yaml': 'name: embedded\n',
      'flutter/lib/main.dart': 'void main() {}',
    },
    targets: ['plugin', 'embedded'],
  },
  {
    name: 'React Native manifest',
    files: {
      'metro.config.js': 'module.exports = {};',
      'package.json': '{"name":"mobile","dependencies":{"react-native":"0.73.0"}}',
      'src/main.ts': 'export const mobile = 1;',
    },
    targets: ['mobile'],
  },
  {
    name: 'heuristic module scan and fuzzy specs',
    files: {
      Buildfile: '# custom tool',
      'Modules/First/Other.boxspec': "s.name = 'First'\ns.sources = 'Sources'\n",
      'Modules/First/Sources/First.swift': 'class First {}',
      'Modules/Second/Other.podspec': "s.name = 'Second'\n",
      'Modules/Second/Second.m': '@interface Second\n@end',
    },
    targets: ['First', 'Second'],
  },
];

describe('CustomConfig reader input closure', () => {
  it.each(cases)('$name uses only supplied project inputs and preserves live output', async ({ name, files, targets }) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'custom-reader-live-'));
    try {
      for (const [relative, content] of Object.entries(files)) {
        const absolute = path.join(root, relative);
        await fs.mkdir(path.dirname(absolute), { recursive: true });
        await fs.writeFile(absolute, content);
      }
      const live = await project(new CustomConfigDiscoverer(), root);
      expect(live.detection.match).toBe(true);
      expect(live.targets.map((target) => target.name)).toEqual(targets);
      const virtualRoot = path.resolve('/virtual/custom-reader-project');
      const { reader, operations } = memoryReader(virtualRoot, files);
      const discoverer = new CustomConfigDiscoverer(reader);
      const replay = await project(discoverer, virtualRoot);
      expect(normalize(replay, virtualRoot)).toEqual(normalize(live, root));
      expect(discoverer.supportsSourceReader).toBe(true);
      expect(operations.some((operation) => operation.startsWith('readFile:'))).toBe(true);
      if (name.startsWith('custom project spec')) {
        expect(operations).toContain('readFile:Knowledge/Alembic.boxspec.json');
        expect(operations).not.toContain('stat:Ignored.marker');
      }
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('does not swallow an uncaptured project spec lookup', async () => {
    const { reader } = memoryReader('/virtual/custom-reader-uncaptured', {});
    const missing = Object.assign(new Error('missing reader operation'), { code: 'PROJECT_SOURCE_INPUT_UNCAPTURED' });
    reader.readDirectory = async () => { throw missing; };
    reader.assertComplete = () => { throw missing; };
    await expect(new CustomConfigDiscoverer(reader).detect('/virtual/custom-reader-uncaptured')).rejects.toBe(missing);
  });
});

async function project(discoverer: CustomConfigDiscoverer, root: string) {
  const detection = await discoverer.detect(root);
  await discoverer.load(root);
  const targets = await discoverer.listTargets();
  return {
    detection,
    displayName: discoverer.displayName,
    targets,
    files: await Promise.all(targets.map((target) => discoverer.getTargetFiles(target))),
    graph: await discoverer.getDependencyGraph(),
  };
}

function normalize(value: unknown, root: string): unknown {
  if (typeof value === 'string') return value.replaceAll(root, '<project>');
  if (Array.isArray(value)) return value.map((item) => normalize(item, root));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item, root)]));
  return value;
}

function memoryReader(root: string, source: Record<string, string>) {
  const files = new Map(Object.entries(source).map(([relative, content]) => [path.join(root, relative), Buffer.from(content)]));
  const directories = new Set([root]);
  for (const file of files.keys()) {
    for (let dir = path.dirname(file); dir.startsWith(root); dir = path.dirname(dir)) {
      directories.add(dir);
      if (dir === root) break;
    }
  }
  const operations: string[] = [];
  const record = (operation: string, absolute: string) => {
    operations.push(`${operation}:${path.relative(root, absolute) || '.'}`);
    return path.resolve(absolute);
  };
  const missing = () => Object.assign(new Error('not found in project fixture'), { code: 'ENOENT' });
  const reader: ProjectSourceReader = {
    mode: 'replay',
    async readFile(absolute) {
      const content = files.get(record('readFile', absolute));
      if (!content) throw missing();
      return Uint8Array.from(content);
    },
    async readDirectory(absolute) {
      const dir = record('readDirectory', absolute);
      if (!directories.has(dir)) throw missing();
      const children = [...new Set([...directories, ...files.keys()])]
        .filter((candidate) => candidate !== dir && path.dirname(candidate) === dir)
        .sort();
      return children.map((candidate) => ({
        name: path.basename(candidate),
        isFile: () => files.has(candidate),
        isDirectory: () => directories.has(candidate),
        isSymbolicLink: () => false,
      }));
    },
    async stat(absolute) {
      const candidate = record('stat', absolute);
      if (!files.has(candidate) && !directories.has(candidate)) throw missing();
      return { mode: 0o100644, size: files.get(candidate)?.length ?? 0, isFile: () => files.has(candidate), isDirectory: () => directories.has(candidate), isSymbolicLink: () => false };
    },
    async realpath(absolute) { return record('realpath', absolute); },
    async readConfiguration(_kind, _absolute, load) { return load(); },
    assertComplete() {},
  };
  return { reader, operations };
}
