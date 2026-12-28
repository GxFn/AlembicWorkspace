import fs from 'node:fs';
import {
  FileCertifiedProjectFactsStore,
  NodeProjectContextFoundationHostPorts,
} from '@alembic/core/project-context-foundation';
import { test, vi } from 'vitest';
import { captureMainCertifiedProjectFacts } from '../../lib/project-facts/CertifiedProjectFactsRuntime.js';

// 认证捕获的成本探针：每个宿主端口被调用的次数与累计耗时，以及就绪结论。
test('capture cost probe', async () => {
  const projectRoot = process.env.PROBE_ROOT as string;
  const out: Record<string, unknown> = {};
  const counts: Record<string, number> = {};
  const millis: Record<string, number> = {};
  const kinds: Record<string, number> = {};
  const timed = <T>(name: string, run: () => T): T => {
    counts[name] = (counts[name] ?? 0) + 1;
    const startedAt = performance.now();
    const done = () => {
      millis[name] = (millis[name] ?? 0) + (performance.now() - startedAt);
    };
    let result: T;
    try {
      result = run();
    } catch (error) {
      done();
      throw error;
    }
    if (result instanceof Promise) {
      return result.finally(done) as T;
    }
    done();
    return result;
  };
  for (const method of [
    'enumerateEligibleFiles',
    'readFile',
    'observeRevision',
    'verifySnapshot',
    'createInputCapture',
    'executeRequest',
  ] as const) {
    const original = NodeProjectContextFoundationHostPorts.prototype[method] as (
      ...args: unknown[]
    ) => unknown;
    vi.spyOn(NodeProjectContextFoundationHostPorts.prototype, method as never).mockImplementation(
      function (this: unknown, ...args: unknown[]) {
        if (method === 'executeRequest') {
          const kind = (args[0] as { plan: { kind: string } }).plan.kind;
          kinds[kind] = (kinds[kind] ?? 0) + 1;
        }
        return timed(method, () => original.apply(this, args));
      } as never
    );
  }
  const originalPut = FileCertifiedProjectFactsStore.prototype.put;
  vi.spyOn(FileCertifiedProjectFactsStore.prototype, 'put').mockImplementation(function (
    this: FileCertifiedProjectFactsStore,
    artifact: never
  ) {
    const a = artifact as unknown as Record<string, any>;
    out.readiness = a.readiness;
    out.artifactIdAtPut = a.artifactId;
    out.factsContentHash = a.factsContentHash;
    out.sourceVectorHash = a.sourceVectorHash;
    out.dependency = (a.facts?.requestOutcomes ?? [])
      .filter((o: any) => o.kind === 'repo' || o.kind === 'map')
      .map((o: any) => ({
        kind: o.kind,
        observationCount: o.dependencyObservationCount,
        resolutions: (o.dependencyResolutions ?? []).length,
        classifications: (o.dependencyResolutions ?? []).reduce((acc: any, r: any) => {
          acc[r.classification] = (acc[r.classification] ?? 0) + 1;
          return acc;
        }, {}),
        reconciliation: {
          original: o.dependencyGraphReconciliation?.originalExternalHotspotCount,
          remaining: o.dependencyGraphReconciliation?.remainingExternalHotspotCount,
          names: (o.dependencyGraphReconciliation?.originalExternalDependencyNames ?? []).length,
        },
      }));
    return timed('store.put', () => originalPut.call(this, artifact));
  } as never);
  const startedAt = performance.now();
  try {
    const state = (await captureMainCertifiedProjectFacts({
      projectRoot,
      dimensions: [],
      source: 'alembic-main-bootstrap',
    })) as any;
    out.ok = true;
    out.artifactId = state.artifactId;
  } catch (cause) {
    const chain: string[] = [];
    let current: unknown = cause;
    while (current instanceof Error && chain.length < 6) {
      chain.push(`${current.name}: ${current.message}`.slice(0, 600));
      current = current.cause;
    }
    out.errorChain = chain;
  }
  out.durationMs = Math.round(performance.now() - startedAt);
  out.counts = counts;
  out.millis = Object.fromEntries(Object.entries(millis).map(([key, value]) => [key, Math.round(value)]));
  out.requestKinds = kinds;
  fs.writeFileSync(process.env.PROBE_OUT as string, JSON.stringify(out, null, 1));
}, 1_800_000);
