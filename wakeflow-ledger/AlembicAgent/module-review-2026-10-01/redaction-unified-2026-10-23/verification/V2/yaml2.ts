import { redactDeveloperText as head } from '../../../src/agent/utils/Redaction.js';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.js';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.js';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.js';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.js';
const xs = [
  'password: |\n  SYNTHETICblock\nnext: 1',
  'password:\n  prod: SYNTHETICchild\nnext: 1',
  'password:\n  - SYNTHETICitem1\nnext: 1',
  'db:\n  password:\n    - SYNTHETICitem1\n',
];
for (const x of xs) {
  console.log('==== x\n'+x);
  for (const [n,f] of [['v0',v0],['v1',v1],['v2',v2],['v3',v3],['H',head]] as const) console.log(`-- ${n}: `+JSON.stringify(f(x)));
}
