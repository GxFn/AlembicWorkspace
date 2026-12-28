// V2 emulation of the design's PEM family on one view: state machine (paused patch, design markers: stop-line -> [redacted],
// other clauses -> [redacted-private-key]) ∪ pem.block-cover (v3 R13 interval, [redacted-private-key]); merge per design 4.3
// (maximal runs; marker = most specific among intervals exactly covering the run, else [redacted]); render marker + bare
// newlines (4.4). Second pass applies the design re-entry rule (marker core [redacted-private-key] counts as one >=16 segment)
// by substituting a placeholder for classification only. Only PEM rules are emulated (no other families).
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
const RD = '[redacted]';
const PLACEHOLDER = 'MIIPLACEHOLDER0123456789';

interface Iv { start: number; end: number; marker: string; rule: string }

function blockCover(text: string): Iv[] {
  const re = /(-----BEGIN ((?:[A-Z0-9]+ )*)PRIVATE KEY( BLOCK)?-----)((?:(?:Proc-Type|DEK-Info|Version|Comment|Hash|Charset): [^\r\n\\]*|\\[nr]|[A-Za-z0-9+/=\s])*)(-----END \2PRIVATE KEY\3-----)?/g;
  const out: Iv[] = [];
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    const bodyStart = m.index + (m[1] ?? '').length;
    const b = m[4] ?? '';
    let s = 0;
    while (s < b.length && /\s/.test(b[s] as string)) s++;
    let e = b.length;
    while (e > s && /\s/.test(b[e - 1] as string)) e--;
    if (s < e) out.push({ start: bodyStart + s, end: bodyStart + e, marker: PK, rule: 'pem.block-cover' });
  }
  return out;
}

function pemIntervals(text: string, _placeholderMode: boolean): Iv[] {
  const smRaw = detectPemSpans(text);
  const sm = smRaw.map((s) => ({ start: s.start, end: s.end, marker: s.ruleId === 'pem-stop-line' ? RD : PK, rule: s.ruleId }));
  const lineStart = (at: number): number => { let c = at; while (c > 0 && text[c - 1] !== '\n' && text[c - 1] !== '\r') c--; return c; };
  const bodyLines = new Set(smRaw.filter((s) => s.ruleId !== 'pem-stop-line').map((s) => lineStart(s.start)));
  const out: Iv[] = [];
  for (const bc of blockCover(text)) {
    let a = bc.start;
    while (a < bc.end) {
      let b = a;
      while (b < bc.end && text[b] !== '\n' && text[b] !== '\r') b++;
      let s = a; while (s < b && /\s/.test(text[s] as string)) s++;
      if (s < b) out.push({ start: a === bc.start ? a : lineStart(a) === a ? a : a, end: b, marker: bodyLines.has(lineStart(a)) ? PK : RD, rule: 'pem.block-cover(per-line)' });
      a = b;
      while (a < bc.end && (text[a] === '\n' || text[a] === '\r')) a++;
    }
  }
  return [...sm, ...out];
}

function render(text: string, ivs: Iv[]): { out: string; runs: string[] } {
  const sorted = [...ivs].sort((a, b) => a.start - b.start || b.end - a.end);
  const runs: { start: number; end: number }[] = [];
  for (const iv of sorted) {
    const last = runs[runs.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else runs.push({ start: iv.start, end: iv.end });
  }
  let out = '';
  let pos = 0;
  const desc: string[] = [];
  for (const r of runs) {
    out += text.slice(pos, r.start);
    const exact = ivs.filter((iv) => iv.start === r.start && iv.end === r.end);
    const marker = exact.some((iv) => iv.marker === PK) ? PK : exact.length > 0 ? exact[0]!.marker : RD;
    const nl = (text.slice(r.start, r.end).match(/\r\n|\r|\n/g) ?? []).join('');
    out += marker + nl;
    desc.push(`${JSON.stringify(text.slice(r.start, r.end)).slice(0, 70)} -> ${marker} (exact: ${exact.map((e) => e.rule).join(',') || 'none'})`);
    pos = r.end;
  }
  return { out: out + text.slice(pos), runs: desc };
}

function newMaskingOnSecondPass(y: string): string[] {
  // classification with the re-entry rule; report spans that touch bytes other than markers, newlines and spaces
  const yp = y.split(PK).join(PLACEHOLDER);
  const res: string[] = [];
  for (const iv of pemIntervals(yp, true)) {
    const frag = yp.slice(iv.start, iv.end);
    const residue = frag.split(PLACEHOLDER).join('').split(RD).join('').replace(/\s/g, '');
    if (residue.length > 0) res.push(`${iv.rule}:${JSON.stringify(frag)}`);
  }
  return res;
}

const cases: Record<string, string> = {
  'S1 truncated PEM + Done + date': [BEGIN_RSA, body(1, 'MII'), 'Done', 'Mon Oct 26 16:47:00 UTC 2026'].join('\n'),
  'S2 truncated PEM + prose + Status: ok': [BEGIN_RSA, body(1, 'MII'), body(2), 'Loaded key from vault', 'Status: ok'].join('\n'),
  'S3 comment BEGIN + code lines (DC-08)': [`// ${BEGIN_PK}`, 'const a = 1', 'let b = 2', 'foo(x)'].join('\n'),
  'S4 truncated PEM + INFO: loaded': [BEGIN_RSA, body(1, 'MII'), 'INFO: loaded'].join('\n'),
  'S5 truncated PEM + DATABASE_URL (L-15 shape)': [BEGIN_RSA, body(1, 'MII'), 'DATABASE_URL=postgres://app:SYNTHETICpw@db/x'].join('\n'),
  'S6 YAML indented PEM': ['tls:', '  key: |', `    ${BEGIN_PK}`, `    ${body(1, 'MII')}`, `    ${body(2)}`, `    ${D}END PRIVATE KEY${D}`, 'other: 1'].join('\n'),
  'S7 encrypted PEM': [BEGIN_RSA, 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,0123456789ABCDEF0123456789ABCDEF', '', body(1, 'MII'), body(2), `${D}END RSA PRIVATE KEY${D}`].join('\n'),
};

for (const [name, x] of Object.entries(cases)) {
  const first = render(x, pemIntervals(x, false));
  console.log(`\n================ ${name}\n--- x\n${x}\n--- runs\n  ${first.runs.join('\n  ')}\n--- y = f(x)\n${first.out}`);
  const again = newMaskingOnSecondPass(first.out);
  console.log(`--- second pass new masking: ${again.length ? again.join(' | ') : 'none'}`);
}
