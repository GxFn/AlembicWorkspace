import { redactDeveloperTextWithReport, redactDeveloperTextInContextWithReport } from '../../../src/agent/utils/Redaction.ts';
const keys = ['password', 'token', 'secret', 'api_key', 'Authorization', 'PASSWORD'];
const seps = ['=', ': ', ' = ', '=>', ':'];
const vals = [
  "'SYNTHa\\nSYNTHb'", "'SYNTHa\\n\nSYNTHb'", "'SYNTHa\nSYNTHb\\n'", "'\\nSYNTHa'", "'SYNTHa\\n", "'SYNTHa\\\\n'",
  "'a\\n' + 'SYNTHb'", "'it\\'s\\nSYNTH'", "'SYNTH\\r\\n\\n'", "\"SYNTH\\n\" + '\\n'", "'SYNTHa\\nb\\nc\\nd'",
];
const wraps = [(s: string) => s, (s: string) => `foo('${s}')`, (s: string) => `x = '${s}'\ny = 1`, (s: string) => `{"stdout":"${s}"}`, (s: string) => `print('a\\n')\n${s}\nz()`, (s: string) => `cmd '${s}\\n' && ls`];
let n = 0;
for (const k of keys) for (const sp of seps) for (const v of vals) for (const w of wraps) {
  const input = w(`${k}${sp}${v}`);
  const r = redactDeveloperTextWithReport(input);
  const rep = r.report;
  const flag = rep.renderSkeletons + rep.skeletonFallbacks + rep.unalignedLines + rep.untrustedLineMasks + rep.wildLineMasks + rep.replayMismatchLines;
  for (const ctx of [{ tool: 'terminal.exec' }, { tool: 'code.read', file: 'deploy/.env' }]) {
    const r2 = redactDeveloperTextInContextWithReport(input, ctx) as any;
    const fr = r2.report ?? r2.floor;
    if (r2.text.includes('[redacted-unaligned]') && n < 12) { n++; console.log('CTX', ctx.tool, JSON.stringify(input), '=>', JSON.stringify(r2.text)); }
  }
  if ((flag > 0 || r.text.includes('[redacted-unaligned]')) && n < 25) {
    n++;
    console.log(JSON.stringify(input), '=>', JSON.stringify(r.text), JSON.stringify({rs: rep.renderSkeletons, sf: rep.skeletonFallbacks, ul: rep.unalignedLines, ut: rep.untrustedLineMasks, wl: rep.wildLineMasks, rm: rep.replayMismatchLines}));
  }
}
console.log('done', n);
