import { redactDeveloperText as head } from '../../../src/agent/utils/Redaction.js';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.js';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.js';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.js';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.js';
const D='-----';
const xs = [
  'password:\n  - SYNTHETICitem1\n  - SYNTHETICitem2\nnext: 1',
  `/**\n * ${D}BEGIN PRIVATE KEY${D}\n * MIISYNTHETIC1abcdEFGH0123456789+/ijklMNOPqrstUVWXyzQx7+Qx7+Qx7+Q\n * ${D}END PRIVATE KEY${D}\n */`,
  `+${D}BEGIN PRIVATE KEY${D}\n+MIISYNTHETIC1abcdEFGH0123456789+/ijklMNOPqrstUVWXyzQx7+Qx7+Qx7+Q\n+${D}END PRIVATE KEY${D}`,
  `     1\t${D}BEGIN PRIVATE KEY${D}\n     2\tMIISYNTHETIC1abcdEFGH0123456789+/ijklMNOPqrstUVWXyzQx7+Qx7+Qx7+Q\n     3\t${D}END PRIVATE KEY${D}`,
];
for (const x of xs) {
  console.log('==== x\n'+x);
  for (const [n,f] of [['v0',v0],['v1',v1],['v2',v2],['v3',v3],['H',head]] as const) console.log(`-- ${n}\n`+f(x));
}
