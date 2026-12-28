import { readFileSync } from 'node:fs';
import { redactDeveloperTextInContext } from '../../../src/agent/utils/Redaction.ts';
for (const [f, a, b] of [['../../../src/agent/evidence/evidenceFileClass.ts', 9000, 9320], ['../../../src/agent/utils/redaction/sourcePolicy.ts', 14700, 14860]] as const) {
  const x = readFileSync(new URL(f, import.meta.url), 'utf8');
  const lineStart = x.lastIndexOf('\n', a) + 1;
  const lineEnd = x.indexOf('\n', b);
  const startLine = x.slice(0, lineStart).split('\n').length;
  console.log('== ', f, 'lines from', startLine);
  console.log(x.slice(lineStart, lineEnd));
  const out = redactDeveloperTextInContext(x, { tool: 'code.read', file: 'deploy/.env' });
  const ol = out.split('\n');
  const il = x.slice(lineStart, lineEnd).split('\n').length;
  console.log('-- HEAD secret-bearing output');
  console.log(ol.slice(startLine - 1, startLine - 1 + il).join('\n'));
}
