import { redactDeveloperTextWithReport as h } from '../../../src/agent/utils/Redaction.ts';
const xs = [
  '// -----BEGIN PRIVATE KEY-----\n// see below\nreturn parse(x1SYNTHETIC);\n',
  '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\n\nNext paragraph here.\nThe end of log 42\n',
  JSON.stringify({ stdout: JSON.stringify({ private_key: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\n-----END PRIVATE KEY-----\n' }) }),
];
for (const x of xs) {
  const r = h(x); const r2 = h(r.text);
  console.log(JSON.stringify(r.text), 'rounds', r.report.rounds, 'idem', r2.text === r.text);
}
