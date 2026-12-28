// 把一次采集的结果摘成可比较的小结构：种子、请求数、模块、依赖图、语言、耗时。
type Seed = {
  moduleName: string;
  modulePath?: string;
  kind?: string;
  role?: string;
  fileCount?: number;
  ownedFiles?: string[];
};

export function summarizeAnalysis(analysis: Record<string, unknown>, durationMs: number) {
  const envelopes = (analysis.envelopes as Array<{ queryLevel: string; errors?: unknown[] }>) ?? [];
  const presenter = (analysis.presenterInput as Record<string, unknown>) ?? {};
  const map = (presenter.map as Record<string, unknown> | undefined) ?? undefined;
  const requestCounts: Record<string, number> = {};
  for (const envelope of envelopes) {
    requestCounts[envelope.queryLevel] = (requestCounts[envelope.queryLevel] ?? 0) + 1;
  }
  const mapModules = ((map?.modules as Array<Record<string, unknown>>) ?? []).map(
    (module) => `${module.name} (${module.ownedFileCount ?? '?'})`
  );
  const summary = (map?.dependencySummary as Record<string, unknown>) ?? {};
  const hotspots = ((map?.hotspots as Array<Record<string, unknown>>) ?? [])
    .slice(0, 8)
    .map(
      (hotspot) =>
        `${(hotspot.ref as { label?: string } | undefined)?.label ?? '?'} in=${hotspot.fanIn ?? '?'} out=${hotspot.fanOut ?? '?'} ext=${hotspot.externalFanOut ?? '?'}`
    );
  const externalDeps = ((map?.externalDependencyHotspots as Array<Record<string, unknown>>) ?? [])
    .map((dependency) => dependency.name)
    .slice(0, 30);
  const warnings = (presenter.warnings as Array<{ message: string }>) ?? [];
  return {
    durationMs,
    requestCounts,
    requestTotal: envelopes.length,
    seeds: ((analysis.moduleSeeds as Seed[]) ?? []).map(
      (seed) =>
        `${seed.kind ?? seed.role ?? '?'} ${seed.moduleName} @ ${seed.modulePath ?? '.'} files=${seed.fileCount ?? seed.ownedFiles?.length ?? '?'}`
    ),
    modulesAll: ((analysis.modules as Seed[]) ?? []).length || undefined,
    mapModules,
    mapEdgeCount: summary.edgeCount,
    mapCycles: ((map?.cycles as unknown[]) ?? []).length,
    hotspots,
    externalDeps: { count: ((map?.externalDependencyHotspots as unknown[]) ?? []).length, top: externalDeps },
    fileCount: analysis.fileCount,
    moduleCount: analysis.moduleCount,
    primaryLanguage: analysis.primaryLanguage,
    secondaryLanguages: analysis.secondaryLanguages,
    languageStats: analysis.languageStats,
    presenterFiles: ((presenter.files as unknown[]) ?? []).length,
    presenterModules: ((presenter.modules as unknown[]) ?? []).length,
    warningCount: warnings.length,
    warningSample: warnings.slice(0, 5).map((warning) => warning.message),
    gaps: ((analysis.understandingGaps as Array<{ code: string }>) ?? []).map((gap) => gap.code),
    collection: analysis.collection,
  };
}
