import fs from 'node:fs';

// 一次真实的认证捕获（主体的清单策略、不带归属目录）：记下清单的归属、请求矩阵、就绪结果与耗时。
// CORE_ROOT 指向一份 Core 源码；"按路径猜"与"按划分"各跑一次。
const CORE = process.env.CORE_ROOT as string;
const OUT = process.env.CAPTURE_OUT as string;
const ROOTS = (process.env.CAPTURE_ROOTS as string).split(',');

const MAIN_POLICY = {
  excludeDirectories: ['.asd', '.git', '.next', '.turbo', 'DerivedData', 'Pods', 'build', 'coverage', 'dist', 'node_modules', 'vendor'],
  includeExtensions: ['.c', '.cc', '.cpp', '.cs', '.cxx', '.go', '.h', '.hpp', '.java', '.js', '.jsx', '.kt', '.kts', '.m', '.mm', '.mjs', '.py', '.rb', '.rs', '.swift', '.ts', '.tsx', '.vue'],
  version: 'alembic-main-source-inventory-v2',
};

function tally(values: string[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries([...counts.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

test('certified capture', async () => {
  const foundation = await import(`${CORE}/src/projectContextFoundation.ts`);
  const result: Record<string, unknown> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  for (const root of ROOTS) {
    const name = root.split('/').pop() as string;
    const projectScope = foundation.buildProjectScopeManifestV1({
      acceptedScope: {
        projectMode: 'ownership-probe',
        projectIdentity: { projectId: name, scopeId: name },
        repositories: [{ repoId: 'root', relativeRoot: '.' }],
      },
      controlRoot: root,
      sourceRoots: [{ repoId: 'root', sourceRoot: root }],
    });
    const portableRoots = projectScope.repositories.map((repository: { repoId: string; sourceRoot: string }) => ({
      portableId: repository.repoId,
      sourceRoot: repository.sourceRoot,
    }));
    const ports = new foundation.NodeProjectContextFoundationHostPorts(undefined, { portableRoots });
    const repository = projectScope.repositories[0];
    const enumerateStarted = Date.now();
    const eligibleFiles = await ports.enumerateEligibleFiles({ repository, policy: MAIN_POLICY });
    const enumerateMs = Date.now() - enumerateStarted;
    const plans = foundation.createProjectContextRequestAuditPlansV2({
      repository,
      eligibleFiles,
      projectScopeManifest: projectScope.manifest,
    });
    const entry: Record<string, unknown> = {
      inventoryFiles: eligibleFiles.length,
      enumerateMs,
      owners: tally(eligibleFiles.flatMap((file: { ownerModuleIds?: string[] }) => file.ownerModuleIds ?? [])),
      unowned: eligibleFiles.filter((file: { ownerModuleIds?: string[] }) => (file.ownerModuleIds ?? []).length === 0).length,
      ownerOrigins: tally(
        eligibleFiles.flatMap((file: { ownersV2?: Array<{ origin: string }> }) => (file.ownersV2 ?? []).map((owner) => owner.origin))
      ),
      plans: plans.length,
      plansByKind: tally(plans.map((plan: { kind: string; applicability: string }) => `${plan.kind}:${plan.applicability}`)),
    };
    const started = Date.now();
    try {
      const artifact = await foundation.captureCertifiedProjectFactsV2(
        {
          certification: {
            acceptedConfigHash: foundation.hashBytes(Buffer.from('config')),
            acceptedRuntimeHash: foundation.hashBytes(Buffer.from('runtime')),
            capabilityHash: foundation.hashBytes(Buffer.from('capability')),
            parserHash: foundation.hashBytes(Buffer.from('parser')),
            scopeIdentityHash: projectScope.manifest.canonicalScopeHash,
          },
          detailPolicy: { chunkBytes: 64 * 1024, maxPreviewBytes: 1024, maxSelectedFiles: 1, selectedFiles: [] },
          inventoryPolicy: MAIN_POLICY,
          legacyEntries: [],
          projectMode: projectScope.manifest.projectMode,
          projectScope,
          projections: {} as never,
          repositories: projectScope.repositories,
          requestMatrix: foundation.buildProjectContextRequestMatrixV2(projectScope.manifest, plans),
          requestPlans: plans,
        },
        ports
      );
      const outcomes = artifact.facts.requestOutcomes as Array<{ kind: string; status?: string; outcome?: string; dependencyObservationCount?: number }>;
      entry.captureMs = Date.now() - started;
      entry.readiness = { verdict: artifact.readiness?.verdict, errors: (artifact.readiness?.errors ?? []).slice(0, 12), errorCount: (artifact.readiness?.errors ?? []).length };
      entry.outcomes = tally(outcomes.map((row) => `${row.kind}:${row.status ?? row.outcome ?? 'ok'}`));
      entry.inventoryRows = artifact.facts.inventory.files.length;
      // 失败的请求：把它的诊断原样留下，知道是哪条依赖、哪两个模块。
      entry.failedRows = (outcomes as Array<{ kind: string; terminalStatus?: string; errors?: unknown }>)
        .filter((row) => row.terminalStatus === 'failed')
        .map((row) => ({ kind: row.kind, errors: JSON.stringify(row.errors).slice(0, 2500) }));
      entry.outcomes = tally(
        (outcomes as Array<{ kind: string; terminalStatus?: string }>).map((row) => `${row.kind}:${row.terminalStatus}`)
      );
      entry.mapRowKeys = Object.keys(outcomes.find((row) => row.kind === 'map') ?? {});
      entry.conservation = (outcomes as Array<{ kind: string; dependencyObservationCount?: number; dependencyResolutions?: Array<{ dependencyName: string; classification: string; typedReason: string }>; errors?: Array<{ message: string; classification: string }> }>)
        .filter((row) => row.kind === 'map' || row.kind === 'repo')
        .map((row) => ({
          kind: row.kind,
          observations: row.dependencyObservationCount,
          resolutions: row.dependencyResolutions?.length,
          observed: (row.errors ?? []).filter((error) => error.message.startsWith('map external dependency is not owned by module seeds:')).map((error) => error.message.slice(error.message.indexOf(':') + 1).trim()),
          resolved: (row.dependencyResolutions ?? []).map((resolution) => `${resolution.dependencyName}:${resolution.classification}:${resolution.typedReason}`),
        }));
      entry.artifactId = artifact.artifactId;
    } catch (error) {
      entry.captureMs = Date.now() - started;
      entry.captureError = error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 600) : String(error);
    }
    result[name] = entry;
    fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  }
});
