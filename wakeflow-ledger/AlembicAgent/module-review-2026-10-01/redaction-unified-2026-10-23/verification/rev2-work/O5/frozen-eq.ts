// O5：src 侧 frozenBaselines 与 test 侧四个冻结副本在 catalog 与对抗语料上是否逐字相同。
import { readFileSync } from 'node:fs';
import * as src from '../../../../src/agent/utils/redaction/frozenBaselines.ts';
import { redactDeveloperText as t0 } from '../../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as t1 } from '../../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as t2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as t3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { adversarialInputs } from '../../../../test/fixtures/redaction-catalog/fuzzCorpus.ts';
const repo = new URL('../../../../', import.meta.url).pathname;
const cat = JSON.parse(readFileSync(repo + 'test/fixtures/redaction-catalog/catalog.json', 'utf8'));
const inputs: string[] = [...cat.catalog, ...cat.newFindings].map((x: { input: string }) => x.input);
try { inputs.push(...(adversarialInputs as unknown as () => string[])().slice(0, 3000)); } catch { /* 形状不同则跳过 */ }
const pairs = [[src.redactAt246055e, t0], [src.redactAt1b394ce, t1], [src.redactAtD113986, t2], [src.redactAtB60a61e, t3]] as const;
let diff = 0;
for (const x of inputs) pairs.forEach(([a, b], i) => { if (a(x) !== b(x)) { diff++; if (diff < 5) console.log('diff v' + i, JSON.stringify(x).slice(0, 80)); } });
console.log('inputs', inputs.length, 'diffs', diff);
