// V6 只读核查：YAML 子集引理的反例探针。对四个冻结副本与现行门面跑同一组输入，看历史各版是否遮住
// “内层悬空子键走分支 2、目标行落在外层块之外/外层只遮值的行”上的值。秘密一律含 SYNTH。
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import {
  redactDeveloperText as head,
  redactDeveloperTextInContext as headCtx,
} from '../../../src/agent/utils/Redaction.ts';

const cases: Record<string, string> = {
  // 外层 password: 分支 1（下一行更深）；内层 token: 悬空但下一非空行不更深 → 设计分支 2 目标行在外层块之外
  'A outer-block-exit': 'password:\n  token:\nabcdefgh1234SYNTH\n',
  'A2 with gutter': '10: password:\n11:   token:\n12: abcdefgh1234SYNTH\n',
  // 内层分支 2 的目标行在外层块内，但外层按“子键: 值”只遮值
  'B sibling-key line': 'password:\n  token:\n  hunter2SYNTHkey: x\n',
  // 对照：独立的 Token:\n 写法（设计 K7 必遮）
  'C plain Token newline': 'Token:\nabcdefgh1234SYNTH\n',
  // 对照：修订轮修好的内层块标量
  'D inner block scalar': 'password:\n  note: |\n    k: hello SYNTH\n',
};

for (const [name, input] of Object.entries(cases)) {
  console.log(`=== ${name}: ${JSON.stringify(input)}`);
  for (const [id, fn] of [
    ['v0', v0],
    ['v1', v1],
    ['v2', v2],
    ['v3', v3],
    ['head', head],
  ] as const) {
    console.log(`  ${id.padEnd(5)} ${JSON.stringify(fn(input))}`);
  }
  console.log(`  head-terminal ${JSON.stringify(headCtx(input, { tool: 'terminal.exec' } as never))}`);
}
