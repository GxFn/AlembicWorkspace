import { redactDeveloperTextWithReport, redactDeveloperTextInContextWithReport } from '../../../src/agent/utils/Redaction.ts';
const cands = [
  "const password = 'SYNTHETICpw\\nmore';\nconst x = 1;",
  "password = 'SYNTHETICpw\\n'\nfoo = 1",
  "const msg = 'token=SYNTHETICtok123456\\nnext';\nother();",
  "echo 'password=SYNTHETICpw123\\nuser=x'\nls",
  "{'password': 'SYNTHETICpw\\nx'}\nok",
  "s = 'Authorization: Bearer SYNTHETICtok\\nHost: x'\nz",
  "cfg = 'api_key: SYNTHETICabcdef123\\nname: x'\nq",
  "x='password: \"SYNTHETICpw\"\\nfoo'\nbar",
  "print('-----BEGIN RSA PRIVATE KEY-----\\nMIIEowIBAAKCAQEAsynthetic\\n-----END RSA PRIVATE KEY-----')\nok()",
  "const p = 'secret=abc\\ndef';\nconst q = 'x';",
  "line1\nconst a = 'password=\\n';\nline3",
];
for (const c of cands) {
  const r = redactDeveloperTextWithReport(c);
  const r64 = redactDeveloperTextInContextWithReport(c, { tool: 'code.read', file: 'deploy/.env' });
  console.log(JSON.stringify(c));
  console.log('  H16', r.report.renderSkeletons, r.report.unalignedLines, r.report.skeletonFallbacks, r.report.untrustedLineMasks, JSON.stringify(r.text));
  console.log('  H64', (r64 as any).report?.renderSkeletons ?? (r64 as any).floor?.renderSkeletons, JSON.stringify(r64.text));
}
