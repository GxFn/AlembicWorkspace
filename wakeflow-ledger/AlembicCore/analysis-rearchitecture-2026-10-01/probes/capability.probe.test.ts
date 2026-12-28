// Read-only capability probe for call analysis. Writes only under the scratch directory.
import fs from 'node:fs/promises';
import path from 'node:path';
import { CallGraphAnalyzer } from '<WORKSPACE>/AlembicCore/src/core/analysis/CallGraphAnalyzer.js';
import { analyzeFile, analyzeProject } from '<WORKSPACE>/AlembicCore/src/core/AstAnalyzer.js';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { collectPlanProjectContext } from '<WORKSPACE>/AlembicCore/src/service/plan/facts/collectProjectContext.js';
import { withProjectContextSession } from '<WORKSPACE>/AlembicCore/src/service/project-context/ProjectContextService.js';

const WS = '<WORKSPACE>';
const OUT = path.join(import.meta.dirname, 'out');
const PART = process.env.PROBE_PART ?? '';

const SNIPPETS: Record<string, { lang: string; source: string }> = {
  swift: {
    lang: 'swift',
    source: `import Foundation
import AOXNetworkKit

protocol Greeter { func greet() }

class Base {
    func setup() {}
}

final class UserService: Base, Greeter {
    static let shared = UserService()
    private let repo = UserRepo()
    lazy var formatter: DateFormatter = { let f = DateFormatter(); return f }()

    init(flag: Bool) {
        super.init()
        self.setup()
        configure()
    }
    deinit { teardown() }

    func greet() {
        helper()
        self.helper()
        repo.load(id: 1).map { $0.name }.first()
        UserService.shared.helper()
        let x = Formatter.make(style: 1)
        fetch { result in
            self.handle(result)
        }
    }
    func helper() {}
    func configure() {}
    func teardown() {}
    func handle(_ r: Int) {}
    func fetch(_ cb: (Int) -> Void) {}
}

extension UserService {
    func extra() { greet() }
}

func topLevel() { UserService.shared.greet() }
let instance = UserService(flag: true)
instance.greet()
`,
  },
  objectivec: {
    lang: 'objectivec',
    source: `#import "UserService.h"
#import <Foundation/Foundation.h>
@implementation UserService
- (void)greet {
    [self helper];
    [[UserRepo shared] loadWithId:1];
    NSLog(@"x");
    dispatch_async(dispatch_get_main_queue(), ^{ [self helper]; });
}
- (void)helper {}
@end
`,
  },
  kotlin: {
    lang: 'kotlin',
    source: `package com.x
import com.x.repo.UserRepo
class UserService(private val repo: UserRepo) : Base() {
    init { setup() }
    fun greet() {
        helper()
        this.helper()
        repo.load(1).map { it.name }.first()
        UserService.create()
        val u = User("a")
        fetch { r -> handle(r) }
    }
    fun helper() {}
    companion object { fun create(): UserService = UserService(UserRepo()) }
}
fun top() { UserService.create().greet() }
`,
  },
  java: {
    lang: 'java',
    source: `package com.x;
import com.x.repo.UserRepo;
public class UserService extends Base {
    private final UserRepo repo = new UserRepo();
    static { init(); }
    public UserService() { super(); setup(); }
    public void greet() {
        helper();
        this.helper();
        repo.load(1).map(x -> x.name()).findFirst();
        UserService.create();
        User u = new User("a");
        list.forEach(x -> handle(x));
        super.greet();
    }
    void helper() {}
    static UserService create() { return new UserService(); }
}
`,
  },
  python: {
    lang: 'python',
    source: `import os
from .repo import UserRepo
from pkg.util import helper as h

def top():
    h()
    UserRepo().load(1).first()

class UserService(Base):
    def __init__(self):
        super().__init__()
        self.setup()
    def greet(self):
        self.helper()
        h(1)
        data = [f(x) for x in items]
        def inner():
            nested_call()
        inner()
    @staticmethod
    def create():
        return UserService()

top()
UserService.create().greet()
`,
  },
  go: {
    lang: 'go',
    source: `package svc
import (
    "fmt"
    "example.com/app/repo"
)
type UserService struct{ repo *repo.UserRepo }
func NewUserService() *UserService { return &UserService{repo: repo.NewUserRepo()} }
func (s *UserService) Greet() {
    s.helper()
    s.repo.Load(1).First()
    helperFn()
    go s.async()
    defer cleanup()
    fmt.Println("x")
    func() { inner() }()
}
func (s *UserService) helper() {}
func helperFn() {}
`,
  },
  rust: {
    lang: 'rust',
    source: `use crate::repo::UserRepo;
pub struct UserService { repo: UserRepo }
impl UserService {
    pub fn new() -> Self { Self { repo: UserRepo::new() } }
    pub fn greet(&self) {
        self.helper();
        self.repo.load(1).map(|x| x.name()).first();
        helper_fn();
        UserService::create();
        let v = items.iter().map(|x| transform(x)).collect::<Vec<_>>();
        println!("x");
        my_macro!(a);
    }
    fn helper(&self) {}
}
fn helper_fn() {}
`,
  },
  dart: {
    lang: 'dart',
    source: `import 'package:app/repo.dart';
class UserService extends Base {
  final UserRepo repo = UserRepo();
  UserService() { setup(); }
  void greet() {
    helper();
    this.helper();
    repo.load(1).map((x) => x.name).first();
    UserService.create();
    final u = User('a');
    items.forEach((x) { handle(x); });
  }
  void helper() {}
  static UserService create() => UserService();
}
void top() { UserService.create().greet(); }
`,
  },
  javascript: {
    lang: 'javascript',
    source: `const fs = require('fs');
const { helper } = require('./util');
import { named } from './mod.js';
import def from './def.js';
export class UserService extends Base {
  constructor(repo) { super(); this.repo = repo; this.setup(); }
  greet() {
    helper(); named(); def();
    this.helper();
    this.repo.load(1).map((x) => transform(x)).first();
    items.forEach((x) => { handle(x); });
  }
  helper() {}
}
export function top() { new UserService().greet(); }
`,
  },
  typescript: {
    lang: 'typescript',
    source: `import { helper } from './util.js';
import type { T } from './types.js';
import * as ns from './ns.js';
export class UserService extends Base {
  private cache = createCache();
  constructor(private readonly repo: UserRepo) { super(); this.setup(); }
  greet(): void {
    helper(); ns.run(); this.helper();
    this.repo.load(1).map((x) => transform(x)).first();
    items.forEach((x) => { handle(x); });
  }
  helper() {}
}
export const top = () => { new UserService(makeRepo()).greet(); };
`,
  },
};

const EXT_LANG: Record<string, string> = {
  '.swift': 'swift',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
};

async function listFiles(root: string, subs: string[], exts: string[]): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string) {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', '.git', '.build', 'Pods', 'Tests', 'test'].includes(entry.name)) {
          await walk(abs);
        }
      } else if (entry.isFile() && exts.includes(path.extname(entry.name)) && !entry.name.endsWith('.d.ts')) {
        out.push(path.relative(root, abs).split(path.sep).join('/'));
      }
    }
  }
  for (const sub of subs) {
    await walk(path.join(root, sub));
  }
  return out;
}

const histogram = (values: (string | undefined)[]) => {
  const map: Record<string, number> = {};
  for (const value of values) {
    const key = value ?? '(none)';
    map[key] = (map[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]));
};

beforeAll(async () => {
  await loadPlugins();
  await fs.mkdir(OUT, { recursive: true });
});

describe('call analysis capability probe', () => {
  it.runIf(PART === 'snippets')('E1: per-language call site extraction', async () => {
    const report: Record<string, unknown> = {};
    for (const [name, { lang, source }] of Object.entries(SNIPPETS)) {
      let evidence: { complete: boolean; count: number } | undefined;
      const summary = analyzeFile(source, lang, {
        onCallSiteEvidence: (facts) => {
          evidence = { complete: facts.complete, count: facts.callSites.length };
        },
      });
      if (!summary) {
        report[name] = { unavailable: true };
        continue;
      }
      report[name] = {
        evidence,
        imports: summary.imports.map((imp: unknown) => {
          const record = imp as { path?: string; symbols?: string[]; kind?: string; alias?: string | null };
          return typeof imp === 'string'
            ? `STRING ${imp}`
            : `${record.path} kind=${record.kind} symbols=[${(record.symbols ?? []).join(',')}]${record.alias ? ` alias=${record.alias}` : ''}`;
        }),
        classes: summary.classes.map((c) => `${c.name}${c.superclass ? ` : ${c.superclass}` : ''}`),
        methods: summary.methods.map((m) => `${m.className ? `${m.className}.` : ''}${m.name}@${m.line}`),
        callSites: summary.callSites.map(
          (c) =>
            `L${c.line} ${c.callerClass ? `${c.callerClass}.` : ''}${c.callerMethod} -> ${c.receiver ? `${c.receiver}.` : ''}${c.callee} [${c.callType}${c.receiverType ? ` rt=${c.receiverType}` : ''}${c.isAwait ? ' await' : ''}]`
        ),
      };
    }
    await fs.writeFile(path.join(OUT, 'E1-snippets.json'), JSON.stringify(report, null, 1));
  });

  const LEGACY = [
    { name: 'BiliDili', root: path.join(WS, 'BiliDili'), subs: ['BiliDili', 'Sources', 'Packages'], exts: ['.swift'], primary: 'swift' },
    { name: 'AlembicDashboard', root: path.join(WS, 'AlembicDashboard'), subs: ['src'], exts: ['.ts', '.tsx'], primary: 'typescript' },
    { name: 'AlembicCore', root: path.join(WS, 'AlembicCore'), subs: ['src'], exts: ['.ts'], primary: 'typescript' },
  ];
  for (const corpus of LEGACY) {
    it.runIf(PART === 'legacy')(`E2: orphaned call-graph pipeline on ${corpus.name}`, async () => {
      const files = await listFiles(corpus.root, corpus.subs, corpus.exts);
      const inputs = await Promise.all(
        files.map(async (rel) => ({
          name: path.basename(rel),
          relativePath: rel,
          content: await fs.readFile(path.join(corpus.root, rel), 'utf8'),
        }))
      );
      const t0 = performance.now();
      const summary = analyzeProject(inputs, corpus.primary, {
        preprocessFile: (content, ext) => ({ content, lang: EXT_LANG[ext] ?? corpus.primary }),
      });
      const astMs = performance.now() - t0;
      const t1 = performance.now();
      const result = await new CallGraphAnalyzer(corpus.root).analyze(summary as never, { timeout: 120_000 });
      const graphMs = performance.now() - t1;
      const allSites = summary.fileSummaries.flatMap((f) => f.callSites.map((c) => ({ ...c, file: f.file })));
      const declared = new Set<string>();
      for (const f of summary.fileSummaries) {
        for (const m of f.methods) {
          declared.add(`${f.file}::${m.className ? `${m.className}.` : ''}${m.name}`);
        }
        for (const c of f.classes) {
          declared.add(`${f.file}::${c.name}`);
        }
      }
      const fileOf = (fqn: string) => fqn.split('::')[0];
      const cross = result.callEdges.filter((e) => fileOf(e.caller) !== fileOf(e.callee));
      const sample = (edges: typeof result.callEdges, n: number) => {
        const step = Math.max(1, Math.floor(edges.length / n));
        return edges.filter((_, i) => i % step === 0).slice(0, n).map((e) => `${e.caller}  =>  ${e.callee}  [${e.resolveMethod}/${e.callType}] L${e.line}`);
      };
      const out = {
        corpus: corpus.name,
        files: files.length,
        parsedFiles: summary.fileCount,
        classes: summary.classes.length,
        methods: summary.fileSummaries.reduce((s, f) => s + f.methods.length, 0),
        callSites: allSites.length,
        callSitesByType: histogram(allSites.map((c) => c.callType)),
        callSitesWithReceiver: allSites.filter((c) => c.receiver).length,
        callerNotDeclared: allSites.filter(
          (c) => !declared.has(`${c.file}::${c.callerClass ? `${c.callerClass}.` : ''}${c.callerMethod}`)
        ).length,
        callerKinds: histogram(
          allSites.map((c) => (c.callerMethod === '<module>' ? '<module>' : c.callerMethod === '<anonymous>' ? '<anonymous>' : 'named'))
        ),
        stats: result.stats,
        astMs: Math.round(astMs),
        graphMs: Math.round(graphMs),
        edges: result.callEdges.length,
        edgesByResolveMethod: histogram(result.callEdges.map((e) => e.resolveMethod)),
        crossFileEdges: cross.length,
        crossFileByResolveMethod: histogram(cross.map((e) => e.resolveMethod)),
        calleeDeclared: result.callEdges.filter((e) => declared.has(e.callee)).length,
        callerDeclaredInEdges: result.callEdges.filter((e) => declared.has(e.caller)).length,
        sampleCrossDirect: sample(cross.filter((e) => e.resolveMethod === 'direct'), 10),
        sampleInferred: sample(result.callEdges.filter((e) => e.resolveMethod === 'inferred'), 14),
        sampleSameFileDirectWithReceiver: sample(
          result.callEdges.filter((e) => fileOf(e.caller) === fileOf(e.callee) && e.callType === 'method'),
          10
        ),
        dataFlowEdges: result.dataFlowEdges.length,
      };
      await fs.writeFile(path.join(OUT, `E2-${corpus.name}.json`), JSON.stringify(out, null, 1));
    });
  }

  const FLOW = [
    { name: 'BiliDili', root: path.join(WS, 'BiliDili'), subs: ['BiliDili', 'Sources', 'Packages'], exts: ['.swift'] },
    { name: 'AlembicDashboard', root: path.join(WS, 'AlembicDashboard'), subs: ['src'], exts: ['.ts', '.tsx'] },
  ];
  for (const corpus of FLOW) {
    it.runIf(PART === 'flow')(`E3: live file-flow on ${corpus.name}`, async () => {
      const files = await listFiles(corpus.root, corpus.subs, corpus.exts);
      const rows: Record<string, unknown>[] = [];
      await withProjectContextSession(async (context) => {
        for (const rel of files) {
          const response = await context.execute({
            kind: 'file-flow',
            scope: { projectRoot: corpus.root },
            payload: { filePath: rel },
          });
          const data = response.data as {
            available?: boolean;
            imports?: { unresolved?: boolean; reason?: string }[];
            callers?: { unresolved?: boolean; reason?: string; to?: { filePath?: string } }[];
            inflow?: unknown[];
            outflow?: unknown[];
          };
          rows.push({
            file: rel,
            unavailable: data.available === false,
            errors: (response.errors ?? []).length,
            imports: (data.imports ?? []).length,
            importsResolved: (data.imports ?? []).filter((r) => r.unresolved === false).length,
            importReasons: (data.imports ?? []).filter((r) => r.unresolved).map((r) => r.reason),
            calls: (data.callers ?? []).length,
            callsResolved: (data.callers ?? []).filter((r) => r.unresolved === false).length,
            callsCrossFile: (data.callers ?? []).filter((r) => r.unresolved === false && r.to?.filePath && r.to.filePath !== rel).length,
            callReasons: (data.callers ?? []).filter((r) => r.unresolved).map((r) => r.reason),
            inflow: (data.inflow ?? []).length,
            outflow: (data.outflow ?? []).length,
          });
        }
      });
      const sum = (key: string) => rows.reduce((s, r) => s + (r[key] as number), 0);
      const out = {
        corpus: corpus.name,
        files: rows.length,
        unavailable: rows.filter((r) => r.unavailable).length,
        filesWithErrors: rows.filter((r) => (r.errors as number) > 0).length,
        imports: sum('imports'),
        importsResolvedToFile: sum('importsResolved'),
        importUnresolvedReasons: histogram(rows.flatMap((r) => r.importReasons as string[])),
        calls: sum('calls'),
        callsResolved: sum('callsResolved'),
        callsCrossFile: sum('callsCrossFile'),
        callUnresolvedReasons: histogram(rows.flatMap((r) => r.callReasons as string[])),
        inflow: sum('inflow'),
        outflow: sum('outflow'),
      };
      await fs.writeFile(path.join(OUT, `E3-${corpus.name}.json`), JSON.stringify(out, null, 1));
    });

    it.runIf(PART === 'plan')(`E4: plan facts (space/repo/map/module) on ${corpus.name}`, async () => {
      const t0 = performance.now();
      const analysis = (await collectPlanProjectContext(corpus.root, undefined)) as unknown as {
        contextStatus: string;
        moduleCount: number;
        moduleSeeds: { moduleName?: string; modulePath?: string; ownedFiles?: string[] }[];
        requestKinds: string[];
        primaryLanguage: string;
        understandingGaps: Record<string, unknown>[];
        envelopes: { queryLevel: string; errors?: { code: string; message: string }[] }[];
        presenterInput: {
          map?: {
            modules: { name: string }[];
            dependencySummary?: { edgeCount?: number; notes?: string[] };
            majorFlows: { summary: string }[];
            cycles: { summary: string }[];
            hotspots: { reason: string; ref: { label?: string; id: string } }[];
            layers: { name: string; fileGroups?: string[] }[];
            externalDependencyHotspots: { name: string; category?: string }[];
          };
          modules: { module: { name: string }; outflow: { kind: string; unresolved?: boolean }[]; inflow: unknown[]; ownedFiles: unknown[] }[];
          moduleLayers: { module: { name: string }; layers: { name: string }[]; boundaryCrossings: { kind: string }[] }[];
          fileFlows: unknown[];
        };
      };
      const map = analysis.presenterInput.map;
      const out = {
        corpus: corpus.name,
        ms: Math.round(performance.now() - t0),
        contextStatus: analysis.contextStatus,
        primaryLanguage: analysis.primaryLanguage,
        requestKinds: analysis.requestKinds,
        moduleSeeds: analysis.moduleSeeds.map((s) => `${s.moduleName} (${s.modulePath}) files=${s.ownedFiles?.length ?? '-'}`).slice(0, 40),
        envelopeCount: analysis.envelopes.length,
        envelopeErrorCodes: histogram(analysis.envelopes.flatMap((e) => (e.errors ?? []).map((x) => x.code))),
        gaps: analysis.understandingGaps.map((g) => `${g.code}: ${g.message}`),
        map: map
          ? {
              modules: map.modules.length,
              dependencySummary: map.dependencySummary,
              majorFlows: map.majorFlows.map((f) => f.summary).slice(0, 40),
              cycles: map.cycles.map((c) => c.summary).slice(0, 10),
              hotspots: map.hotspots.slice(0, 8).map((h) => `${h.ref.label ?? h.ref.id}: ${h.reason}`),
              layers: map.layers.map((l) => `${l.name}: ${(l.fileGroups ?? []).join(',')}`),
              externalDeps: map.externalDependencyHotspots.length,
              externalSample: [...new Set(map.externalDependencyHotspots.map((d) => d.name))].slice(0, 25),
            }
          : null,
        modules: analysis.presenterInput.modules.map((m) => ({
          name: m.module.name,
          ownedFiles: m.ownedFiles.length,
          inflow: m.inflow.length,
          outflowByKind: histogram(m.outflow.map((r) => `${r.kind}${r.unresolved ? ':unresolved' : ''}`)),
        })).slice(0, 40),
        moduleLayers: analysis.presenterInput.moduleLayers.map((l) => ({
          name: l.module.name,
          layers: l.layers.map((x) => x.name),
          boundaryCrossingsByKind: histogram(l.boundaryCrossings.map((r) => r.kind)),
        })).slice(0, 40),
        fileFlowsInPresenter: analysis.presenterInput.fileFlows.length,
      };
      await fs.writeFile(path.join(OUT, `E4-${corpus.name}.json`), JSON.stringify(out, null, 1));
    });
  }
});
