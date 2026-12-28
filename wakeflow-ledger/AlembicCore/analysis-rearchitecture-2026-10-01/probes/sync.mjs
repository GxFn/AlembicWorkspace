import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire('<WORKSPACE>/AlembicCore/package.json');
const { CodeGraph } = require('@colbymchenry/codegraph');
const [, , projectDir, relFile] = process.argv;
const root = path.resolve(projectDir);
let t = performance.now();
const cg = await CodeGraph.open(root, {});
console.log('open ms', (performance.now() - t).toFixed(1));
t = performance.now();
let r = await cg.sync({});
console.log('sync(no change) ms', (performance.now() - t).toFixed(1), JSON.stringify(r).slice(0, 300));
const abs = path.join(root, relFile);
const original = fs.readFileSync(abs, 'utf8');
fs.writeFileSync(abs, original + '\n// touched\n');
t = performance.now();
r = await cg.sync({});
console.log('sync(1 file changed) ms', (performance.now() - t).toFixed(1), JSON.stringify(r).slice(0, 400));
fs.writeFileSync(abs, original);
t = performance.now();
r = await cg.sync({});
console.log('sync(reverted) ms', (performance.now() - t).toFixed(1));
console.log('stats', JSON.stringify({ n: cg.getStats().nodeCount, e: cg.getStats().edgeCount }));
// query API sanity
const nodes = cg.getNodesByName(process.argv[4] ?? 'fetchUserInfo');
for (const n of nodes.slice(0, 3)) {
  t = performance.now();
  const callers = cg.getCallers(n.id, 1);
  const impact = cg.getImpactRadius(n.id, 2);
  console.log(`node ${n.qualifiedName} (${n.filePath}:${n.startLine}) callers=${callers.length} impactNodes=${impact.nodes.size} in ${(performance.now() - t).toFixed(1)}ms`);
  for (const c of callers.slice(0, 5)) console.log('   <-', c.node.qualifiedName, c.node.filePath + ':' + c.edge.line, JSON.stringify(c.edge.metadata));
}
cg.close();
