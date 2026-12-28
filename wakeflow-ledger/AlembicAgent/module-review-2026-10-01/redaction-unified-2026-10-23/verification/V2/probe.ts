// V2 probe: compare HEAD facade, frozen v3 (b60a61e), v2 (d113986), and the paused PEM state machine on PEM shapes.
import { redactDeveloperText as head, redactDeveloperTextInContext as headCtx } from '../../../src/agent/utils/Redaction.js';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.js';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.js';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.js';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.js';
import { detectPemSpans } from './pemSM.js';

const D = '-----';
const BEGIN_RSA = `${D}BEGIN RSA PRIVATE KEY${D}`;
const END_RSA = `${D}END RSA PRIVATE KEY${D}`;
const BEGIN_PK = `${D}BEGIN PRIVATE KEY${D}`;
const END_PK = `${D}END PRIVATE KEY${D}`;
function body(n: number, lead = ''): string {
  const base = `${lead}SYNTHETIC${n}abcdEFGH0123456789+/ijklMNOPqrstUVWXyz`;
  let s = base;
  while (s.length < 64) s += 'Qx7+';
  return s.slice(0, 64);
}
const B1 = body(1, 'MII');
const B2 = body(2);
const B3 = body(3);

function overlay(text: string): string {
  const spans = detectPemSpans(text);
  const mark = new Uint8Array(text.length);
  for (const s of spans) mark.fill(1, s.start, s.end);
  let out = '';
  let open = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (mark[i] && !open) { out += '⟦'; open = true; }
    if (!mark[i] && open) { out += '⟧'; open = false; }
    out += ch;
  }
  if (open) out += '⟧';
  return out + `\n   spans: ${spans.map((s) => `${s.ruleId}[${JSON.stringify(text.slice(s.start, s.end)).slice(0, 40)}]`).join(', ')}`;
}

const cases: Record<string, { text: string; ctx?: { tool?: string; file?: string } }> = {
  'A code.search ledger (all lines matched)': {
    text: [`10: ${BEGIN_RSA}`, `11: ${B1}`, `12: ${B2}`, `13: ${B3.slice(0, 20)}`, `14: ${END_RSA}`].join('\n'),
    ctx: { tool: 'code.search', file: 'deploy/key.pem' },
  },
  'A2 code.search ledger (BEGIN/END only)': {
    text: [`10: ${BEGIN_RSA}`, `37: ${END_RSA}`].join('\n'),
    ctx: { tool: 'code.search', file: 'deploy/key.pem' },
  },
  'A3 code.search ledger (BEGIN + sparse body + other)': {
    text: [`10: ${BEGIN_RSA}`, `11: ${B1}`, `40: const x = loadKey();`].join('\n'),
    ctx: { tool: 'code.search', file: 'src/keys.ts' },
  },
  'B head -3 key.pem + annotation': {
    text: [BEGIN_RSA, B1, B2].join('\n') + '\n\n[evidence] E-1=key.pem',
    ctx: { tool: 'terminal.exec', file: 'key.pem' },
  },
  'B2 head -3 + annotation with range': {
    text: [BEGIN_RSA, B1, B2].join('\n') + '\n\n[evidence] E-1=deploy/key.pem:1-3',
  },
  'C YAML indented PEM': {
    text: ['tls:', '  key: |', `    ${BEGIN_PK}`, `    ${B1}`, `    ${B2}`, `    ${END_PK}`, 'other: 1'].join('\n'),
  },
  'D encrypted PEM': {
    text: [BEGIN_RSA, 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,0123456789ABCDEF0123456789ABCDEF', '', B1, B2, END_RSA].join('\n'),
  },
  'D2 encrypted PEM short IV': {
    text: [BEGIN_RSA, 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: DES-EDE3-CBC,A1B2C3D4E5F60718', '', B1, B2, END_RSA].join('\n'),
  },
  'E // prefixed PEM': {
    text: [`// ${BEGIN_PK}`, `// ${B1}`, `// ${B2}`, `// ${END_PK}`, 'export const x = 1;'].join('\n'),
  },
  'F # prefixed PEM': {
    text: [`# ${BEGIN_PK}`, `# ${B1}`, `# ${B2}`, `# ${END_PK}`].join('\n'),
  },
  'G PGP armored': {
    text: [`${D}BEGIN PGP PRIVATE KEY BLOCK${D}`, 'Version: GnuPG v2', 'Comment: SYNTHETIC user <synthetic@example.com>', '', B1, B2, `=AbCd`, `${D}END PGP PRIVATE KEY BLOCK${D}`].join('\n'),
  },
  'H body ending with ==': {
    text: [BEGIN_PK, B1, 'SYNTHETICshortTail==', END_PK].join('\n'),
  },
  'I code.search gutter + PEM in JSON stdout': {
    text: JSON.stringify({ stdout: [BEGIN_RSA, B1, B2].join('\n') }) + '\n\n[evidence] E-1=key.pem',
  },
};

for (const [name, c] of Object.entries(cases)) {
  console.log(`\n================ ${name}`);
  console.log('--- input\n' + c.text);
  console.log('--- v0\n' + v0(c.text));
  console.log('--- v1\n' + v1(c.text));
  console.log('--- v2\n' + v2(c.text));
  console.log('--- v3\n' + v3(c.text));
  console.log('--- HEAD(unknown)\n' + head(c.text));
  if (c.ctx) console.log(`--- HEAD(ctx ${JSON.stringify(c.ctx)})\n` + headCtx(c.text, c.ctx));
  console.log('--- paused PEM state machine overlay\n' + overlay(c.text));
}
