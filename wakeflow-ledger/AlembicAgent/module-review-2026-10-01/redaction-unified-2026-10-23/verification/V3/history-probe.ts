// V3 核查：在现行门面（HEAD 多轮不动点）与四个冻结副本上看反例形态的单轮/多轮行为。只读。
import { redactDeveloperTextWithReport as headR } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';

const inputs: Record<string, string> = {
  // 闭定界被另一读法吞掉（引号交替）
  quoteAlt: `password="abcSYNTHETIC token='x" rest' tail`,
  // 转义引号载体（修订轮反例 1）
  escCarrier: '{\\"password\\":\\"hunter2SYNTHETIC\\"}',
  // 行内反斜杠空格（边界吸附）
  bsSpace: 'export PASSWORD=abcSYNTHETIC\\ defSYNTHETIC',
  bsComma: 'password=abcSYNTHETIC\\,defSYNTHETIC',
  // 行号栏 + 悬空键
  gutter: '10: password:\n11:   SYNTHETICvalue\n12: other: 1',
  // 认证头悬空 YAML
  authDangling: 'Authorization:\n  Bearer SYNTHETICtok123',
  authBasic: 'Authorization: Bearer SYNTHETICtok123',
};

for (const [name, x] of Object.entries(inputs)) {
  const r = headR(x);
  const r2 = headR(r.text);
  console.log(`\n== ${name}\n x   = ${JSON.stringify(x)}`);
  for (const [tag, fn] of [['v0', v0], ['v1', v1], ['v2', v2], ['v3', v3]] as const) {
    const once = fn(x);
    console.log(` ${tag}(x) = ${JSON.stringify(once)}  ${tag}(${tag}(x))===${tag}(x): ${fn(once) === once}`);
  }
  console.log(` HEAD(x) = ${JSON.stringify(r.text)} rounds=${r.report.rounds} fixpoint=${r.report.fixpointReached} idempotent=${r2.text === r.text}`);
}
