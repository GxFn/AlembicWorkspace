import { detectPemSpans } from './pemStateMachine.ts';
const B = 'BEGIN';
const body = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQSYNTHETICSYNTHETICabcd';
const cases = [
  JSON.stringify({ a: `-----${B} PRIVATE KEY-----\n${body}\n${body}`, b: 'x', c: [1, 2], d: true }),
  JSON.stringify({ a: `-----${B} PRIVATE KEY-----${body}`, b: 'xyz', c: [12, 2], d: true }),
];
for (const input of cases) {
  const spans = detectPemSpans(input);
  let out = '';
  let cur = 0;
  for (const s of [...spans].sort((x, y) => x.start - y.start)) {
    if (s.start < cur) { continue; }
    out += input.slice(cur, s.start) + '[redacted-private-key]';
    cur = s.end;
  }
  out += input.slice(cur);
  let ok = 'ok'; try { JSON.parse(out); } catch { ok = 'INVALID'; }
  console.log(ok, out);
}
