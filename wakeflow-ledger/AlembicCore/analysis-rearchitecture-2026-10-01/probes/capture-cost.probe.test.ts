import fs from 'node:fs';
import {
  FileCertifiedProjectFactsStore,
  NodeProjectContextFoundationHostPorts,
} from '@alembic/core/project-context-foundation';
import { test, vi } from 'vitest';
import { captureMainCertifiedProjectFacts } from '../../lib/project-facts/CertifiedProjectFactsRuntime.js';

test('capture cost probe', async () => {
  const projectRoot = process.env.PROBE_ROOT as string;
  const out: Record<string, unknown> = {};
  const counts: Record<string, number> = {};
  const kinds: Record<string, number> = {};
  for (const method of ['enumerateEligibleFiles', 'readFile', 'observeRevision', 'verifySnapshot', 'createInputCapture'] as const) {
    const original = NodeProjectContextFoundationHostPorts.prototype[method] as (...args: unknown[]) => unknown;
    vi.spyOn(NodeProjectContextFoundationHostPorts.prototype, method as never).mockImplementation(function (this: unknown, ...args: unknown[]) {
      counts[method] = (counts[method] ?? 0) + 1;
      return original.apply(this, args);
    } as never);
  }
  const originalPut = FileCertifiedProjectFactsStore.prototype.put;
  vi.spyOn(FileCertifiedProjectFactsStore.prototype, 'put').mockImplementation(function (this: FileCertifiedProjectFactsStore, artifact: never) {
    const a = artifact as unknown as Record<string, any>;
    out.readiness = a.readiness;
    out.outcomeStatus = (a.facts?.requestOutcomes ?? []).reduce((acc: any, o: any) => {
      const key = `${o.kind}:${o.terminalStatus}`;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {});
    out.errorCodes = (a.facts?.requestOutcomes ?? []).flatMap((o: any) => (o.errors ?? []).map((e: any) => `${o.kind}:${e.classification}:${e.code}:${String(e.message).slice(0, 200)}`)).slice(0, 40);
    out.dependency = (a.facts?.requestOutcomes ?? []).filter((o: any) => o.kind === 'repo' || o.kind === 'map').map((o: any) => ({ kind: o.kind, observationCount: o.dependencyObservationCount, resolutions: (o.dependencyResolutions ?? []).length, reconciliation: o.dependencyGraphReconciliation, resolutionSample: (o.dependencyResolutions ?? []).slice(0, 4) }));
    return originalPut.call(this, artifact);
  } as never);
  const originalExecute = NodeProjectContextFoundationHostPorts.prototype.executeRequest;
  const reads: string[] = [];
  vi.spyOn(NodeProjectContextFoundationHostPorts.prototype, 'executeRequest').mockImplementation(async function (this: NodeProjectContextFoundationHostPorts, input: never) {
    counts.executeRequest = (counts.executeRequest ?? 0) + 1;
    const plan = (input as any).plan;
    kinds[plan.kind] = (kinds[plan.kind] ?? 0) + 1;
    const result = (await originalExecute.call(this, input)) as any;
    if (reads.length < 12) reads.push(`${plan.kind}: ${(result.sourceFileReads ?? []).length} reads`);
    return result;
  } as never);
  const startedAt = Date.now();
  try {
    const state = (await captureMainCertifiedProjectFacts({ projectRoot, dimensions: [], source: 'alembic-main-bootstrap' })) as any;
    out.ok = true;
    out.artifactId = state.artifactId;
  } catch (cause) {
    const chain: string[] = [];
    let current: unknown = cause;
    while (current instanceof Error && chain.length < 6) {
      chain.push(`${current.name}: ${current.message}`);
      current = current.cause;
    }
    out.errorChain = chain;
  }
  out.durationMs = Date.now() - startedAt;
  out.counts = counts;
  out.requestKinds = kinds;
  out.reads = reads;
  fs.writeFileSync(process.env.PROBE_OUT as string, JSON.stringify(out, null, 1));
}, 1_800_000);
