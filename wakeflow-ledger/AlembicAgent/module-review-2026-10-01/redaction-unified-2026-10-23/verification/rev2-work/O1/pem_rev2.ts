// O1 rev2: emulate the revised PEM family (design §3.4.4 / §4.4 / §4.6 rev2) on a single view.
// - State machine: paused patch copy (V2/pemSM.ts). Stop-line spans -> [redacted]; other clauses -> [redacted-private-key].
// - pem.block-cover: own grammar (= v3 R13 interval, trimmed like pemContentBounds), emitted per logical-line piece;
//   piece marker = PK when the state machine classified that logical line as body-class, else [redacted];
//   whitespace-only pieces are covered but render as empty.
// - Logical separators: bare CRLF/LF/CR, escaped newline (backslash run k>=1 + n|r, \r\n pairs merged). Separators are
//   never inside a PEM interval; separators inside a block-cover interval are re-emitted verbatim (R3a).
// - Second pass: [PK] counts as a >=16 (and >=32 with digits) segment for classification only (placeholder substitution);
//   other markers are neither segments nor carrier (paused semantics). New masking = SM / block-cover intervals on y
//   that cover bytes other than marker cores and whitespace.
// Only the PEM family is emulated (no kv / format / views); all secrets are SYNTHETIC.
import { detectPemSpans } from '../../V2/pemSM.js';

const D = '-----';
const PK = '[redacted-private-key]';
const RD = '[redacted]';
const PLACEHOLDER = 'MIIPLACEHOLDER0123456789abcdefghABCDEFGH'; // 40 chars, digits, not 64

function body(n: number, lead = ''): string {
  let s = `${lead}SYNTHETIC${n}abcdEFGH0123456789+/ijklMNOPqrstUVWXyz`;
  while (s.length < 64) s += 'Qx7+';
  return s.slice(0, 64);
}

interface Iv { start: number; end: number; bodyClass: boolean; pemOnlyWs?: boolean; rule: string }

const SEP = /\r\n|\r|\n|\\+r\\+n|\\+[nr]/g;
function separators(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  SEP.lastIndex = 0;
  for (let m = SEP.exec(text); m !== null; m = SEP.exec(text)) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}
function lineIndexer(text: string): (at: number) => number {
  const seps = separators(text);
  return (at: number) => {
    let lo = 0;
    let hi = seps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((seps[mid] as { end: number }).end <= at) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}

const BLOCK =
  /(-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY( BLOCK)?-----)((?:(?:Proc-Type|DEK-Info|Version|Comment|Hash|Charset): [^\r\n\\]*|\\[nr]|[A-Za-z0-9+/=\s])*)(-----END \2PRIVATE KEY\3-----)?/g;
function blockCoverIntervals(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  BLOCK.lastIndex = 0;
  for (let m = BLOCK.exec(text); m !== null; m = BLOCK.exec(text)) {
    const bodyStart = m.index + (m[1] ?? '').length;
    const b = m[4] ?? '';
    let s = 0;
    for (;;) {
      if (s < b.length && /\s/.test(b[s] as string)) s++;
      else if (b[s] === '\\' && (b[s + 1] === 'n' || b[s + 1] === 'r')) s += 2;
      else break;
    }
    let e = b.length;
    for (;;) {
      if (e > s && /\s/.test(b[e - 1] as string)) e--;
      else if (e - 2 >= s && b[e - 2] === '\\' && (b[e - 1] === 'n' || b[e - 1] === 'r')) e -= 2;
      else break;
    }
    if (s < e) out.push({ start: bodyStart + s, end: bodyStart + e });
  }
  return out;
}

function pemIntervals(text: string): { ivs: Iv[]; reemit: Set<number> } {
  const lineOf = lineIndexer(text);
  const sm = detectPemSpans(text);
  const bodyLines = new Set<number>();
  for (const s of sm) if (s.ruleId !== 'pem-stop-line') bodyLines.add(lineOf(s.start));
  const ivs: Iv[] = sm.map((s) => ({ start: s.start, end: s.end, bodyClass: s.ruleId !== 'pem-stop-line', rule: s.ruleId }));
  const reemit = new Set<number>();
  const seps = separators(text);
  for (const bc of blockCoverIntervals(text)) {
    let a = bc.start;
    for (const sp of seps) {
      if (sp.end <= bc.start || sp.start >= bc.end) continue;
      reemit.add(sp.start);
      if (sp.start > a) push(a, sp.start);
      a = sp.end;
    }
    if (a < bc.end) push(a, bc.end);
  }
  function push(a: number, b: number): void {
    const ws = /^\s*$/.test(text.slice(a, b));
    ivs.push({ start: a, end: b, bodyClass: bodyLines.has(lineOf(a)), pemOnlyWs: ws, rule: 'pem.block-cover' });
  }
  return { ivs, reemit };
}

function render(text: string, ivs: Iv[]): { out: string; runs: string[] } {
  const sorted = [...ivs].sort((a, b) => a.start - b.start || b.end - a.end);
  const runs: { start: number; end: number; members: Iv[] }[] = [];
  for (const iv of sorted) {
    const last = runs[runs.length - 1];
    if (last && iv.start <= last.end) {
      last.end = Math.max(last.end, iv.end);
      last.members.push(iv);
    } else runs.push({ start: iv.start, end: iv.end, members: [iv] });
  }
  let out = '';
  let pos = 0;
  const desc: string[] = [];
  for (const r of runs) {
    out += text.slice(pos, r.start);
    const frag = text.slice(r.start, r.end);
    let piece: string;
    if (r.members.every((m) => m.pemOnlyWs)) piece = '';
    else if (/^(?:\[redacted(?:-[a-z]+)*\]|\s)*$/.test(frag)) piece = frag;
    else piece = r.members.some((m) => m.bodyClass && !m.pemOnlyWs) ? PK : RD;
    // separators never lie inside a PEM interval (pieces exclude them), so nothing to append here
    out += piece;
    desc.push(`${JSON.stringify(frag).slice(0, 72)} -> ${JSON.stringify(piece)} [${r.members.map((m) => m.rule).join(',')}]`);
    pos = r.end;
  }
  return { out: out + text.slice(pos), runs: desc };
}

function newMaskingOnSecondPass(y: string): string[] {
  const res: string[] = [];
  const yp = y.split(PK).join(PLACEHOLDER);
  for (const s of detectPemSpans(yp)) {
    const frag = yp.slice(s.start, s.end);
    const residue = frag.split(PLACEHOLDER).join('').replace(/\[redacted(?:-[a-z]+)*\]/g, '').replace(/\s/g, '');
    if (residue.length > 0) res.push(`sm:${s.ruleId}:${JSON.stringify(frag)}`);
  }
  for (const bc of blockCoverIntervals(y)) {
    const frag = y.slice(bc.start, bc.end);
    const residue = frag.replace(/\[redacted(?:-[a-z]+)*\]/g, '').replace(/\s|\\[nr]/g, '');
    if (residue.length > 0) res.push(`block-cover:${JSON.stringify(frag)}`);
  }
  return res;
}

const BEGIN_RSA = `${D}BEGIN RSA PRIVATE KEY${D}`;
const BEGIN_PK = `${D}BEGIN PRIVATE KEY${D}`;
const END_PK = `${D}END PRIVATE KEY${D}`;
const MIIE = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm';
const cases: Record<string, string> = {
  S1: [BEGIN_RSA, body(1, 'MII'), 'Done', 'Mon Oct 26 16:47:00 UTC 2026'].join('\n'),
  S2: [BEGIN_RSA, body(1, 'MII'), body(2), 'Loaded key from vault', 'Status: ok'].join('\n'),
  S3: [`// ${BEGIN_PK}`, 'const a = 1', 'let b = 2', 'foo(x)'].join('\n'),
  S4: [BEGIN_RSA, body(1, 'MII'), 'INFO: loaded'].join('\n'),
  S5: [BEGIN_RSA, body(1, 'MII'), 'DATABASE_URL=postgres://app:SYNTHETICpw@db/x'].join('\n'),
  S6: ['tls:', '  key: |', `    ${BEGIN_PK}`, `    ${body(1, 'MII')}`, `    ${body(2)}`, `    ${END_PK}`, 'other: 1'].join('\n'),
  S7: [BEGIN_RSA, 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,0123456789ABCDEF0123456789ABCDEF', '', body(1, 'MII'), body(2), `${D}END RSA PRIVATE KEY${D}`].join('\n'),
  dc08: `// ${BEGIN_PK}\n// see below\nreturn parse(x1SYNTHETIC);\n`,
  trunc: `${BEGIN_PK}\n${MIIE}\nsee the note below\nfoo(bar1234SYNTHETIC)\n`,
  prose: `${BEGIN_PK}\n${MIIE}\n\nNext paragraph here.\nThe end of log 42\n`,
  sq: `key = '${BEGIN_PK}\\n${MIIE}\\nsee note\\nfoo(x1SYNTHETIC)'\n`,
  sqCRLF: `key = '${BEGIN_PK}\\r\\n${MIIE}\\r\\nsee note\\r\\nfoo(x1SYNTHETIC)'\n`,
  elided: [BEGIN_PK, body(1, 'MII'), '... [3 lines omitted] ...', body(2), END_PK].join('\n'),
  elidedMid: [BEGIN_PK, `${body(1, 'MII').slice(0, 30)}... [3 lines omitted] ...`, body(2), END_PK].join('\n'),
  gapRescan: [BEGIN_PK, body(1, 'MII'), 'INFO: interrupted by logger', body(3), 'tail', END_PK].join('\n'),
  carrierLine: [`// ${BEGIN_PK}`, `// ${body(1, 'MII')}`, '//', `// ${body(2)}`, `// ${END_PK}`].join('\n'),
  catN: [`     1\t${BEGIN_PK}`, `     2\t${body(1, 'MII')}`, `     3\t${END_PK}`].join('\n'),
  diffPlus: [`+${BEGIN_PK}`, `+${body(1, 'MII')}`, `+${body(2)}`, `+${END_PK}`].join('\n'),
  indentWsLine: ['k: |', `  ${BEGIN_PK}`, `  ${body(1, 'MII')}`, '  ', `  ${body(2)}`, `  ${END_PK}`].join('\n'),
  crlf: [BEGIN_PK, body(1, 'MII'), 'Done: x', 'more'].join('\r\n'),
  headerless: [body(1, 'MII'), `MII${body(2).slice(3)}`, 'Done here'].join('\n'),
  markerTail: `${BEGIN_PK} abc\n${body(1, 'MII')}\nstop here\n`,
  pgp: ['-----BEGIN PGP PRIVATE KEY BLOCK-----', 'Version: GnuPG v2', 'Comment: SYNTHETIC test', '', body(1, 'lQ'), body(2), '-----END PGP PRIVATE KEY BLOCK-----'].join('\n'),
};

let failures = 0;
for (const [name, x] of Object.entries(cases)) {
  const first = render(x, pemIntervals(x).ivs);
  const again = newMaskingOnSecondPass(first.out);
  const secretsLeft = (first.out.match(/SYNTHETIC\d?abcd|MIIEvQ/g) ?? []).length;
  if (again.length > 0) failures++;
  console.log(`\n=== ${name}\n--- x\n${x}\n--- runs\n  ${first.runs.join('\n  ')}\n--- y\n${first.out}`);
  console.log(`--- second-pass new masking: ${again.length ? again.join(' | ') : 'none'}; body-secret fragments left in y: ${secretsLeft}`);
}
console.log(`\nTOTAL cases with new second-pass masking: ${failures}`);
