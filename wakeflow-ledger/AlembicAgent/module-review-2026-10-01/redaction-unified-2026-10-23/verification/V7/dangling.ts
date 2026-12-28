// V7 临时探针：悬空键分支 1 涉及的代码形态在 HEAD 门面与四个冻结副本上的输出。
import { redactDeveloperText as head } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';

const samples: Record<string, string> = {
  pyIf: 'def f(token):\n    if token:\n        headers = build_headers()\n        session.mount(adapter)\n    return None\n',
  pyClass: 'class Token:\n    kind = "bearer"\n    ttl = 3600\n\nx = 1\n',
  pyWhile: 'while not password:\n    password = prompt()\n    attempts += 1\n',
  jsObj: 'const cfg = {\n  password:\n    getPassword(),\n  user: "a",\n};\n',
  jsAssign: 'const password =\n    fetch(\n      url,\n    );\n',
  tsInterfaceMultiline: 'function f(\n  token:\n    string,\n  b: number,\n) {}\n',
};

const impls: Array<[string, (s: string) => string]> = [
  ['v0', v0],
  ['v1', v1],
  ['v2', v2],
  ['v3', v3],
  ['HEAD', head],
];

for (const [name, text] of Object.entries(samples)) {
  console.log(`===== ${name}`);
  console.log(JSON.stringify(text));
  for (const [id, fn] of impls) {
    console.log(`${id.padEnd(4)} ${JSON.stringify(fn(text))}`);
  }
}
