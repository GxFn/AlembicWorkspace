// V3 核查：截断私钥后接普通散文（无 END）。只读。
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { detectPemSpans } from './engine/pemStateMachine.ts';
const MARK = '[redacted-private-key]';
const AS_BODY = 'QUFBQUFBQUFBQUFBQUFBQUFB';
const x = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\n\nNext paragraph here.\nThe end of log 42\n';
const show = (label: string, t: string) => {
  console.log(`--- ${label}\n${JSON.stringify(t)}`);
  for (const s of detectPemSpans(t)) console.log(`  span ${s.ruleId} ${JSON.stringify(t.slice(s.start, s.end))}`);
};
show('x', x);
const y = v3(x);
console.log('v3(x) = 设计 y（块覆盖段一个标记 + 裸换行）:', JSON.stringify(y));
show('y（标记按 ≥16 段计，占位模拟）', y.split(MARK).join(AS_BODY));
