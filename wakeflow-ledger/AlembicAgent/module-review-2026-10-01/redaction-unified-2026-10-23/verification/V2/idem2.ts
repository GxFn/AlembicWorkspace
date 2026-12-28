// V2 idempotence probe: pem.block-cover (v3 R13 interval, marker [redacted-private-key]) + design re-entry rule.
// y is emulated with the frozen v3 output (block-cover ∪ state machine = v3 R13 interval on these inputs, rendered as
// marker + bare newlines, same as v3). Second pass: paused state machine on y, with the [redacted-private-key] core
// replaced by a >=16 base64 placeholder to emulate design 3.4.4 rework point 4 ("marker counts as one >=16 segment").
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.js';
import { redactDeveloperText as head } from '../../../src/agent/utils/Redaction.js';
import { detectPemSpans } from './pemSM.js';

const D = '-----';
const BEGIN_RSA = `${D}BEGIN RSA PRIVATE KEY${D}`;
const BEGIN_PK = `${D}BEGIN PRIVATE KEY${D}`;
function body(n: number, lead = ''): string {
  let s = `${lead}SYNTHETIC${n}abcdEFGH0123456789+/ijklMNOPqrstUVWXyz`;
  while (s.length < 64) s += 'Qx7+';
  return s.slice(0, 64);
}
const PK = '[redacted-private-key]';
const PLACEHOLDER = 'MIIPLACEHOLDER0123456789';

function v3Interval(text: string): [number, number] | null {
  const re = /(-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY( BLOCK)?-----)((?:(?:Proc-Type|DEK-Info|Version|Comment|Hash|Charset): [^\r\n\\]*|\\[nr]|[A-Za-z0-9+/=\s])*)(-----END \2PRIVATE KEY\3-----)?/g;
  const m = re.exec(text);
  if (!m) return null;
  const bodyStart = m.index + (m[1] ?? '').length;
  const b = m[4] ?? '';
  let s = 0;
  while (s < b.length && /\s/.test(b[s] as string)) s++;
  let e = b.length;
  while (e > s && /\s/.test(b[e - 1] as string)) e--;
  return s < e ? [bodyStart + s, bodyStart + e] : null;
}

function show(text: string, spans: { start: number; end: number; ruleId: string }[]): string {
  return spans.map((s) => `${s.ruleId}:${JSON.stringify(text.slice(s.start, s.end))}`).join(' | ');
}

const cases: Record<string, string> = {
  'YAML indented PEM': ['tls:', '  key: |', `    ${BEGIN_PK}`, `    ${body(1,'MII')}`, `    ${body(2)}`, `    ${D}END PRIVATE KEY${D}`, 'other: 1'].join('\n'),
  'encrypted PEM': [BEGIN_RSA, 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,0123456789ABCDEF0123456789ABCDEF', '', body(1,'MII'), body(2), `${D}END RSA PRIVATE KEY${D}`].join('\n'),
  '// prefixed PEM': [`// ${BEGIN_PK}`, `// ${body(1,'MII')}`, `// ${body(2)}`, `// ${D}END PRIVATE KEY${D}`, 'export const x = 1;'].join('\n'),
  'truncated PEM + log line with colon first': [BEGIN_RSA, body(1,'MII'), 'INFO: loaded'].join('\n'),
  'truncated PEM + two prose lines + key=value;': [BEGIN_RSA, body(1,'MII'), 'Done', 'exit code 0', 'next_step=deploy;'].join('\n'),
};

for (const [name, x] of Object.entries(cases)) {
  console.log(`\n================ ${name}\n--- x\n${x}`);
  const smX = detectPemSpans(x);
  console.log(`--- pass1 state machine spans on x: ${show(x, smX)}`);
  const iv = v3Interval(x);
  console.log(`--- pass1 block-cover (v3 R13) interval: ${iv ? JSON.stringify(x.slice(iv[0], iv[1])) : 'none'}`);
  const covered = iv !== null && smX.every((s) => s.start >= iv[0] && s.end <= iv[1]);
  console.log(`--- every SM span inside block-cover interval (so merged run == block-cover interval, marker private-key): ${covered}`);
  const y = v3(x);
  console.log(`--- y = f(x) (rendered as v3 renders that interval)\n${y}`);
  console.log(`--- HEAD(x)\n${head(x)}`);
  console.log(`--- v3(y) === y: ${v3(y) === y}; HEAD(y) === HEAD(x): ${head(y) === head(x)}`);
  const yp = y.split(PK).join(PLACEHOLDER);
  const smY = detectPemSpans(yp).filter((s) => {
    const frag = yp.slice(s.start, s.end);
    return frag.replace(PLACEHOLDER, '').replace(/[\s\-:]/g, '').length > 0 && !(frag === PLACEHOLDER);
  });
  console.log(`--- pass2 state machine spans on y outside the marker (new masking => not idempotent): ${show(yp, smY) || 'none'}`);
  console.log(`--- block-cover on y: ${(() => { const j = v3Interval(y); return j ? JSON.stringify(y.slice(j[0], j[1])) : 'none'; })()}`);
}
