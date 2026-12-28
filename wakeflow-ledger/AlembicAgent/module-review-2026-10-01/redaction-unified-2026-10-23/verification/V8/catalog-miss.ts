// V8：找出 catalog 中四个冻结副本输出都仍含合成秘密片段的条目（只读）。
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { readFileSync } from 'node:fs';
const c = JSON.parse(readFileSync('test/fixtures/redaction-catalog/catalog.json', 'utf8'));
const leak = (o: string) => /synth/i.test(o);
const out: string[] = [];
for (const e of [...c.catalog, ...c.newFindings]) {
  if (e.expect !== 'mask') { continue; }
  if ([v0, v1, v2, v3].every((f) => leak(f(e.input)))) { out.push(e.id); }
}
console.log(out.length, out.join(' '));
