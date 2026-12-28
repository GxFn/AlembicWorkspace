import fs from 'node:fs';
import path from 'node:path';

// 模块归属的前后对照。CORE_ROOT 指向一份 Core 源码（改动前 / 改动后各跑一次）。
// 对每个项目：
//   A. repo 查询给出的语言统计、构建目标、模块划分；
//   B. 用两个宿主各自的清单策略列出认证清单，记下每个文件现在的归属（按路径猜），
//      以及按 repo 的模块划分它会归到哪个模块（路径前缀最长的那个）。
const CORE = process.env.CORE_ROOT as string;
const OUT = process.env.OWNERSHIP_OUT as string;
const ROOTS = (process.env.OWNERSHIP_ROOTS as string).split(',');

const MAIN_POLICY = {
  excludeDirectories: ['.asd', '.git', '.next', '.turbo', 'DerivedData', 'Pods', 'build', 'coverage', 'dist', 'node_modules', 'vendor'],
  includeExtensions: ['.c', '.cc', '.cpp', '.cs', '.cxx', '.go', '.h', '.hpp', '.java', '.js', '.jsx', '.kt', '.kts', '.m', '.mm', '.mjs', '.py', '.rb', '.rs', '.swift', '.ts', '.tsx', '.vue'],
  version: 'alembic-main-source-inventory-v2',
};
const PLUGIN_POLICY = {
  excludeDirectories: ['.build', '.git', '.swiftpm', '.wakeflow-active', '.wakeflow-local', 'DerivedData', 'build', 'coverage', 'dist', 'node_modules', 'vendor', 'xcuserdata'],
  includeExtensions: ['.c', '.cc', '.cpp', '.cxx', '.dart', '.go', '.gradle', '.h', '.hpp', '.java', '.js', '.json', '.jsx', '.kt', '.kts', '.m', '.md', '.mm', '.mjs', '.pbxproj', '.plist', '.properties', '.py', '.rs', '.swift', '.toml', '.ts', '.tsx', '.xml', '.yaml', '.yml'],
  version: 'pcf-production-source-v1',
};

const SOURCE_LIKE = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.swift', '.m', '.mm', '.h', '.kt', '.kts', '.java', '.py', '.go', '.rs', '.dart']);

function tally(pairs: Array<[string, string]>): Record<string, number> {
  const counts = new Map<string, number>();
  for (const [key] of pairs) counts.set(key, (counts.get(key) ?? 0) + 1);
  return Object.fromEntries([...counts.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

test('module ownership', async () => {
  const { ProjectContext } = await import(`${CORE}/src/project-context.ts`);
  const { NodeProjectContextFoundationHostPorts } = await import(
    `${CORE}/src/service/project-context/foundation/index.ts`
  );
  const { ownerOfPath } = await import(`${CORE}/src/service/project-context/shared/map-repo/index.ts`);
  const result: Record<string, unknown> = {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const started = Date.now();
    const repo = await ProjectContext.execute({ kind: 'repo', scope: { projectRoot: root } });
    const repoMs = Date.now() - started;
    const data = repo.data as {
      languages: Array<{ language: string; fileCount: number }>;
      targets: Array<{ name: string; kind?: string; refs: Array<{ metadata?: { fileCount?: number }; scope: { filePath?: string } }> }>;
      modules?: Array<{ name: string; path: string; kind: string; targetKind?: string; fileCount: number }>;
    };
    const modules = data.modules ?? [];
    const entry: Record<string, unknown> = {
      repoMs,
      repoErrors: (repo.errors ?? []).map((error: { code: string; message: string }) => `${error.code}: ${error.message}`),
      languages: data.languages,
      targets: data.targets.map((target) => [target.name, target.kind, target.refs[0]?.metadata?.fileCount, target.refs[0]?.scope.filePath]),
      modules: modules.map((module) => [module.name, module.path, module.kind, module.targetKind ?? null, module.fileCount]),
      moduleFileTotal: modules.reduce((sum, module) => sum + module.fileCount, 0),
    };
    const ports = new NodeProjectContextFoundationHostPorts();
    for (const [policyName, policy] of [['main', MAIN_POLICY], ['plugin', PLUGIN_POLICY]] as const) {
      const files = await ports.enumerateEligibleFiles({
        repository: { scopeId: 'probe', repoId: 'root', relativeRoot: '.', sourceRoot: root },
        policy,
      });
      const heuristic: Array<[string, string]> = [];
      const partition: Array<[string, string]> = [];
      const heuristicUnowned: string[] = [];
      const partitionUnowned: string[] = [];
      for (const file of files) {
        const owners = file.ownerModuleIds ?? [];
        if (owners.length === 0) heuristicUnowned.push(file.relativePath);
        for (const owner of owners) heuristic.push([owner, file.relativePath]);
        // 与现行规则一致：只有源码文件才有所属模块，配置、文档、资源文件没有。
        const owner = SOURCE_LIKE.has(path.extname(file.relativePath).toLowerCase())
          ? (ownerOfPath(modules, file.relativePath) as { path: string; kind: string; targetKind?: string } | undefined)
          : undefined;
        if (!owner) {
          partitionUnowned.push(file.relativePath);
        } else {
          const prefix = owner.targetKind && /test/i.test(owner.targetKind) ? 'test' : 'module';
          partition.push([`${prefix}:${owner.path}`, file.relativePath]);
        }
      }
      const byExtension = (paths: string[]) => tally(paths.map((p) => [path.extname(p) || '(none)', p]));
      entry[`inventory:${policyName}`] = {
        fileCount: files.length,
        heuristic: { modules: tally(heuristic), unowned: heuristicUnowned.length, unownedByExtension: byExtension(heuristicUnowned), unownedSample: heuristicUnowned.slice(0, 12) },
        partition: { modules: tally(partition), unowned: partitionUnowned.length, unownedByExtension: byExtension(partitionUnowned), unownedSample: partitionUnowned.slice(0, 12) },
      };
    }
    result[name] = entry;
  }
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
});
