import * as v0 from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import * as v1 from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import * as v2 from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import * as v3 from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText, redactDeveloperTextInContext } from '../../../src/agent/utils/Redaction.ts';
export const versions: Array<[string, (t: string) => string]> = [
  ['v0', (t) => v0.redactDeveloperText(t)],
  ['v1', (t) => v1.redactDeveloperText(t)],
  ['v2', (t) => v2.redactDeveloperText(t)],
  ['v3', (t) => v3.redactDeveloperText(t)],
  ['H16', (t) => redactDeveloperText(t)],
  ['H32', (t) => redactDeveloperTextInContext(t, { tool: 'terminal.exec' })],
  ['H64', (t) => redactDeveloperTextInContext(t, { tool: 'code.read', file: 'deploy/.env' })],
];
export function show(inputs: string[]) {
  for (const input of inputs) {
    console.log('INPUT ' + JSON.stringify(input));
    for (const [id, f] of versions) {
      let out: string;
      try { out = f(input); } catch (e: unknown) { out = 'THROW ' + String(e); }
      console.log('  ' + id.padEnd(4) + JSON.stringify(out));
    }
  }
}
