// V3 核查：PEM 再入（设计 4.6 PEM 再入引理）。只读：引用仓库冻结副本与暂停补丁副本（已复制到本目录 engine/）。
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as head } from '../../../src/agent/utils/Redaction.ts';
import { detectPemSpans } from './engine/pemStateMachine.ts';

const MARK = '[redacted-private-key]';
// 用一个 ≥16 的 base64 段模拟设计返工点 4“[redacted-private-key] 标记核按一个 ≥16 的 base64 段计入正文判定”。
const AS_BODY = 'QUFBQUFBQUFBQUFBQUFBQUFB';

function show(label: string, text: string): void {
  const spans = detectPemSpans(text);
  console.log(`--- ${label}`);
  console.log(JSON.stringify(text));
  for (const s of spans) {
    console.log(`  span ${s.ruleId} [${s.start},${s.end}) ${JSON.stringify(text.slice(s.start, s.end))}`);
  }
  if (spans.length === 0) {
    console.log('  (no spans)');
  }
}

const cases: Record<string, string> = {
  // DC-08 / PAIR-6 形态：注释里的 BEGIN 后接代码（18c 默认保持块覆盖）
  dc08: '// -----BEGIN PRIVATE KEY-----\n// see below\nreturn parse(x1SYNTHETIC);\n',
  // 真 PEM 截断后接说明与代码
  trunc: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\nsee the note below\nfoo(bar1234SYNTHETIC)\n',
  // 非 JSON 单引号载体里的字面 \n（返工点 2 的逻辑行分隔），块覆盖吞掉的转义换行不放回
  sq: "key = '-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCSYNTHETIC0123456789abcdefghijklm\\nsee note\\nfoo(x1SYNTHETIC)'\n",
};

for (const [name, x] of Object.entries(cases)) {
  console.log(`\n======== ${name}`);
  show('x：暂停状态机在 x 上的区间', x);
  const yv3 = v3(x);
  console.log('v3(x)（= 块覆盖 v3 R13 区间的渲染）:', JSON.stringify(yv3));
  console.log('HEAD(x):', JSON.stringify(head(x)));
  // 设计渲染：块覆盖整段一个标记，段内只放回裸换行（4.4）；非 JSON 字面转义换行被吞
  const yDesign = yv3.replace(/\[redacted-private-key\]((?:\\n|\n)*)/g, (_m, br: string) => `${MARK}${br.replace(/\\n/g, '')}`);
  console.log('设计 y（块覆盖段：一个标记 + 裸换行）:', JSON.stringify(yDesign));
  show('y 按暂停语义（标记不是段）', yDesign);
  show('y 按设计返工点 4（标记计为 ≥16 段，用占位模拟）', yDesign.split(MARK).join(AS_BODY));
}
