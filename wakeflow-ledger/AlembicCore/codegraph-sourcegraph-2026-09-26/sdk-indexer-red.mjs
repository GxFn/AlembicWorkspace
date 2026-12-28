import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openAlembicDatabase } from '../../../AlembicCore/dist/database.js';
import { createAlembicRepositories } from '../../../AlembicCore/dist/repositories.js';
import { pathGuard } from '../../../AlembicCore/dist/io.js';
import { SourceGraphLifecycleService } from '../../../AlembicCore/dist/index.js';
const root=mkdtempSync(join(tmpdir(),'alembic-sdk-indexer-red-'));
let runtime;
try {
  mkdirSync(join(root,'src'));
  writeFileSync(join(root,'src/index.ts'), '// export class Phantom {}\nexport class App { run() { return 1; } }\n');
  pathGuard.configure({projectRoot:root,knowledgeBaseDir:'Alembic'});
  runtime=await openAlembicDatabase({path:'.asd/probe.db'});
  const graph=new SourceGraphLifecycleService(createAlembicRepositories(runtime.connection).sourceGraphRepository);
  const result=await graph.buildColdStartIndex({projectRoot:root,projectScope:'src',codeGraph:{dataRoot:join(root,'private')}});
  const names=result.build.symbols.map(s=>s.qualifiedName??s.displayName);
  console.log(JSON.stringify({build:result.action,symbols:names,engine:result.build.snapshot.extractionVersion}));
  assert(!names.includes('Phantom'),'comments must not become persisted symbols');
  assert(names.includes('App.run'),'CodeGraph method must be persisted');
} finally {runtime?.close();pathGuard._reset();rmSync(root,{recursive:true,force:true});}
