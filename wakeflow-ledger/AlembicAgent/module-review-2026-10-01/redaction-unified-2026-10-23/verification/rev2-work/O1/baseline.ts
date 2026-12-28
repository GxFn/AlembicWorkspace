// O1 rev2: history/HEAD baselines for the idempotence regression forms (SYNTHETIC only). Read-only use of frozen copies.
import { redactDeveloperTextWithReport as headR } from '../../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v2 } from '../../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
const g36 = 'SYNTHETIC0123456789abcdefghijklmnopq'.slice(0, 36);
const inputs: Record<string, string> = {
  authQuoted: 'Authorization: Bearer "SYNTHETICtok123"',
  ghpSk: `ghp_${g36}sk-SYNTHETICabcdef12 tail`,
  ghpAIza: `ghp_${g36}AIzaSy_-SYNTHETICabcdefghij tail`,
  tabEsc: 'password=abcSYNTHETIC\\\tdefSYNTHETIC',
  nested2: JSON.stringify({ stdout: JSON.stringify({ private_key: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\nDone here\n' }) }),
};
for (const [k, x] of Object.entries(inputs)) {
  const r = headR(x);
  console.log(`\n== ${k}\n x    ${JSON.stringify(x)}\n v2   ${JSON.stringify(v2(x))}\n v3   ${JSON.stringify(v3(x))}\n HEAD ${JSON.stringify(r.text)} idem=${headR(r.text).text === r.text}`);
}
