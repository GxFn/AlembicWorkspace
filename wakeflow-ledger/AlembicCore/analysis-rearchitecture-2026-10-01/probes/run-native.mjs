// Native CodeGraph evaluation: index a scratch copy of a project the way the SDK
// is designed to be used (on-disk .codegraph, own extraction + resolution), then
// dump stats so the result can be compared with Alembic's own engines.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const CORE = '<WORKSPACE>/AlembicCore';
const require = createRequire(path.join(CORE, 'package.json'));
const sdk = require('@colbymchenry/codegraph');
const CodeGraph = sdk.CodeGraph ?? sdk.default ?? sdk;

const [, , projectDir, outFile] = process.argv;
if (!projectDir || !outFile) {
  console.error('usage: run-native.mjs <projectDir> <outFile>');
  process.exit(2);
}

const root = path.resolve(projectDir);
fs.rmSync(path.join(root, '.codegraph'), { recursive: true, force: true });

const out = {
  root,
  node: process.version,
  kernelEnv: process.env.CODEGRAPH_KERNEL ?? null,
  timings: {},
};
const t0 = performance.now();
const rss0 = process.memoryUsage().rss;

const cg = await CodeGraph.init(root, { index: false });
out.timings.initMs = performance.now() - t0;

const t1 = performance.now();
const indexResult = await cg.indexAll({});
out.timings.indexAllMs = performance.now() - t1;
out.indexResult = JSON.parse(
  JSON.stringify(indexResult, (_k, v) => (typeof v === 'bigint' ? Number(v) : v))
);
out.pendingAfterIndex = cg.getPendingReferenceCount();

// indexAll may already run resolution; run again only if refs are still pending.
if (out.pendingAfterIndex > 0) {
  const t2 = performance.now();
  out.resolution = await cg.resolveReferencesBatched();
  out.timings.resolveMs = performance.now() - t2;
}
out.rssMb = Math.round((process.memoryUsage().rss / 1024 / 1024) * 10) / 10;
out.rssDeltaMb = Math.round(((process.memoryUsage().rss - rss0) / 1024 / 1024) * 10) / 10;
out.stats = cg.getStats();
out.frameworks = cg.getDetectedFrameworks();
out.indexState = cg.getIndexState();
out.journalMode = cg.getJournalMode();

// Raw SQL over the graph DB for histograms the public API does not expose.
out.backend = cg.getBackend();
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(path.join(root, '.codegraph', 'codegraph.db'), { readOnly: true });
const q = (sql, ...args) => {
  try {
    return db.prepare(sql).all(...args);
  } catch (error) {
    return { error: String(error?.message ?? error) };
  }
};
out.schema = q("select name, sql from sqlite_master where type='table' order by name");
out.edgeByKindProvenance = q(
  'select kind, provenance, count(*) as n from edges group by kind, provenance order by n desc'
);
out.unresolvedByKind = q(
  'select reference_kind as kind, count(*) as n from unresolved_refs group by reference_kind order by n desc'
);
out.unresolvedColumns = q('pragma table_info(unresolved_refs)');
out.edgeColumns = q('pragma table_info(edges)');
out.nodeColumns = q('pragma table_info(nodes)');

// Call edges: same-file vs cross-file, and metadata keys in use.
out.callEdgeLocality = q(`
  select case when s.file_path = t.file_path then 'same-file' else 'cross-file' end as locality,
         count(*) as n
  from edges e join nodes s on s.id = e.source join nodes t on t.id = e.target
  where e.kind = 'calls' group by locality`);
out.callEdgeMetadataSample = q(
  "select metadata, count(*) as n from edges where kind='calls' group by metadata order by n desc limit 40"
);
out.callEdgeTargetKinds = q(`
  select t.kind as targetKind, count(*) as n
  from edges e join nodes t on t.id = e.target where e.kind='calls' group by t.kind order by n desc`);
out.callEdgeSourceKinds = q(`
  select s.kind as sourceKind, count(*) as n
  from edges e join nodes s on s.id = e.source where e.kind='calls' group by s.kind order by n desc`);
out.edgeLanguagePairs = q(`
  select e.kind as kind, s.language as fromLang, t.language as toLang, count(*) as n
  from edges e join nodes s on s.id = e.source join nodes t on t.id = e.target
  where e.kind in ('calls','references','instantiates','extends','implements','overrides','imports')
  group by e.kind, s.language, t.language order by n desc limit 60`);
out.nodesByLanguageKind = q(
  'select language, kind, count(*) as n from nodes group by language, kind order by language, n desc'
);

// Deterministic sample of resolved call edges for manual precision review.
out.callEdgeSample = q(`
  select s.file_path as fromFile, s.qualified_name as fromName, s.kind as fromKind,
         t.file_path as toFile, t.qualified_name as toName, t.kind as toKind,
         e.line as line, e.col as col, e.provenance as provenance, e.metadata as metadata
  from edges e join nodes s on s.id = e.source join nodes t on t.id = e.target
  where e.kind='calls' and s.file_path <> t.file_path
  order by (abs(random()) % 1000000) limit 0`);
const allCross = q(`
  select s.file_path as fromFile, s.qualified_name as fromName, s.kind as fromKind,
         t.file_path as toFile, t.qualified_name as toName, t.kind as toKind,
         e.line as line, e.col as col, e.provenance as provenance, e.metadata as metadata
  from edges e join nodes s on s.id = e.source join nodes t on t.id = e.target
  where e.kind='calls' and s.file_path <> t.file_path
  order by s.file_path, e.line, e.col, t.qualified_name`);
if (Array.isArray(allCross)) {
  const step = Math.max(1, Math.floor(allCross.length / 60));
  out.callEdgeSample = allCross.filter((_row, index) => index % step === 0).slice(0, 60);
  out.crossFileCallEdges = allCross.length;
}
out.unresolvedSample = q(
  'select * from unresolved_refs order by file_path, line, col limit 0'
);
const allUnresolved = q(
  "select reference_name as name, reference_kind as kind, file_path as file, line, col from unresolved_refs where reference_kind='calls' order by file_path, line, col"
);
if (Array.isArray(allUnresolved)) {
  const step = Math.max(1, Math.floor(allUnresolved.length / 60));
  out.unresolvedSample = allUnresolved.filter((_row, index) => index % step === 0).slice(0, 60);
  out.unresolvedCalls = allUnresolved.length;
  const byName = new Map();
  for (const row of allUnresolved) {
    byName.set(row.name, (byName.get(row.name) ?? 0) + 1);
  }
  out.unresolvedTopNames = [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
}

// Extra tables that may record failed/parked references.
out.tableCounts = {};
if (Array.isArray(out.schema)) {
  for (const table of out.schema) {
    const rows = q(`select count(*) as n from "${table.name}"`);
    out.tableCounts[table.name] = Array.isArray(rows) ? rows[0]?.n : rows;
  }
}

const dbDir = path.join(root, '.codegraph');
out.dataDirEntries = fs.existsSync(dbDir)
  ? fs.readdirSync(dbDir).map((name) => ({ name, size: fs.statSync(path.join(dbDir, name)).size }))
  : null;

out.timings.totalMs = performance.now() - t0;
db.close();
cg.close();
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(
  outFile,
  JSON.stringify(out, (_k, v) => (typeof v === 'bigint' ? Number(v) : v), 2)
);
console.log(
  JSON.stringify(
    {
      root,
      timings: out.timings,
      stats: { nodes: out.stats.nodeCount, edges: out.stats.edgeCount, files: out.stats.fileCount },
      edgesByKind: out.stats.edgesByKind,
      pendingAfterIndex: out.pendingAfterIndex,
      rssMb: out.rssMb,
    },
    null,
    1
  )
);
