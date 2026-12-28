/**
 * 脱敏阶段 4c 的性能预算（用户决定 D13；口径同 test/redaction-floor-performance.test.ts 的文件头：4a–4e 沿用阶段 1
 * 的硬门禁“对抗输入 ≤8× HEAD 且线性”，4× 只报告，在 4f 验收）。
 *
 * PEM 状态机自身必须对任何输入都是线性的，且相对“只有 T1 表的底线”（上一包的门面）的增量有界。对抗形态针对状态机
 * 的每条扫描路径：密集的 BEGIN 标记（每个块都要停止与 K 行前瞻）、BEGIN 之后的超长单行、交替出现的 64 字符 MII 行
 * （无 BEGIN 块的候选反复被否决）、正文态里密集的方括号 / 圆括号 / 省略号（省略标记的有界窗口）、密集的载体键与数组
 * 项界、END 远在 K 行之外的长间隙、字面 \n 转义的单行载体；RED-P4c 复查补上的“无 BEGIN 块反复停止、私钥 END 在 K 行
 * 以外”（字面 \n、XML &#10;、JSON 载体，各分带与不带 BEGIN：间隙续扫窗口每个区间只判定一次），以及自查补上的不是
 * 省略标记的长点串 / 省略号串、单物理行里 MII 之前的大量逻辑行。断言：
 * - 状态机单独运行：输入放大 4 倍，耗时不超过 7 倍（远低于平方级的 16 倍）；相对 v3 的倍数只报告；
 * - 门面相对 v3（HEAD）不超过阶段 1 的 8× 硬门禁且线性，相对只有 T1 表的底线的增量只报告（T1 底线在这些形态上几乎
 *   不做事，增量倍数没有意义）；
 * - 底线主导的形态（v3 一次便宜的正则就吞掉 BEGIN 之后的整行或 BEGIN 到 END 的整段，只有 T1 表的底线自身已在 8× 上下，
 *   与总控 2026-10-22 对 4b 的 FLOOR_DOMINATED 裁定同一原则）：断言线性与“门面 ≤ 只有 T1 表的底线的
 *   PEM_INCREMENT_GATE 倍”，相对 v3 的倍数只报告，≤8× 与 ≤4× 在 RED-P4f 验收。每个形态都报告只有 T1 表的底线自身
 *   相对 v3 的倍数，分类可复核。
 * 单次只有几十微秒的测量按 copiesFor 重复到至少 MIN_SAMPLE_MS（small 与 large 同一次数），免得计时抖动左右倍数。
 * 样本全部是运行时拼接的合成值。
 */
import { describe, expect, test } from 'vitest';
import { redactDeveloperText } from '../src/agent/utils/Redaction.js';
import { detectT1Spans } from '../src/agent/utils/redaction/detectors.js';
import { applyRedactionFloor } from '../src/agent/utils/redaction/legacyFloor.js';
import { detectPemSpans } from '../src/agent/utils/redaction/pemStateMachine.js';
import { redactDeveloperText as redactAtB60a61e } from './fixtures/redaction-baselines/redaction-at-b60a61e.js';
import { seededRandom } from './fixtures/redaction-catalog/fuzzCorpus.js';
import { pemMarker, randomBase64Line } from './fixtures/redaction-catalog/pemGrammar.js';

const ADVERSARIAL_GATE = 8;
const STAGE4_TARGET = 4;
/** 门面相对只有 T1 表的底线（上一包）的增量上限。 */
const PEM_INCREMENT_GATE = 2;

const LABEL = ['PRIVATE', 'KEY'].join(' ');
const BEGIN = pemMarker('BEGIN', LABEL);
const END = pemMarker('END', LABEL);
const random = seededRandom(20261022);
const LINE = randomBase64Line(random, 64, 'MIISYNTHETIC');
const OTHER = randomBase64Line(random, 64, 'SYNTHETIC');

function interleavedBest(
  inputs: readonly string[],
  baseline: (text: string) => unknown,
  candidate: (text: string) => unknown,
  rounds: number
): { baseline: number; candidate: number } {
  let baselineBest = Number.POSITIVE_INFINITY;
  let candidateBest = Number.POSITIVE_INFINITY;
  for (let round = 0; round < rounds; round++) {
    let started = performance.now();
    for (const input of inputs) {
      baseline(input);
    }
    baselineBest = Math.min(baselineBest, performance.now() - started);
    started = performance.now();
    for (const input of inputs) {
      candidate(input);
    }
    candidateBest = Math.min(candidateBest, performance.now() - started);
  }
  return { baseline: baselineBest, candidate: candidateBest };
}

/** 一次测量至少累计的毫秒数：单次只有几十微秒的形态（长点串上的检测器）要重复多次，免得计时抖动左右倍数。 */
const MIN_SAMPLE_MS = 3;

/**
 * 重复次数：按 small 上一次调用（基线与候选里较快者）的耗时，让两边的一次测量都至少累计 MIN_SAMPLE_MS。small 与 large
 * 用同一个次数，增长倍数与相对倍数不受影响。
 */
function copiesFor(
  small: string,
  baseline: (text: string) => unknown,
  candidate: (text: string) => unknown
): number {
  const probe = interleavedBest([small], baseline, candidate, 3);
  const fastest = Math.max(Math.min(probe.baseline, probe.candidate), 0.001);
  return Math.min(200, Math.max(1, Math.ceil(MIN_SAMPLE_MS / fastest)));
}

function repeated(input: string, copies: number): string[] {
  return Array.from({ length: copies }, () => input);
}

function withoutPem(text: string): string {
  return applyRedactionFloor(text, { detectors: [detectT1Spans] }).text;
}

interface PemForm {
  name: string;
  build: (count: number) => string;
  /** 底线主导：只有 T1 表的底线自身已在 8× 上下，断言增量门禁，相对 v3 的倍数只报告。 */
  floorDominated?: boolean;
}

/**
 * 无 BEGIN 块反复停止：每三条逻辑行是“MII 开头的 64 字符行 + 64 字符行 + 短停止行”，凑成一个无 BEGIN 块后停下一次。
 * 单物理行载体（字面 \n、XML &#10;、JSON 转义）里没有裸换行，私钥 END 在 K 行以外时，每个停止行都要判定间隙续扫窗口
 * （RED-P4c 复查：逐个停止行向前看 K 行是 K/3 的常数，到 END 之前的裸换行计数不截到区间末尾是平方级）。
 */
function repeatedHeaderlessStops(count: number, newline: string): string {
  return `${LINE}${newline}${OTHER}${newline}x${newline}`.repeat(count / 4);
}

const FORMS: readonly PemForm[] = [
  {
    name: 'dense BEGIN blocks with a stop line each',
    build: (count) =>
      Array.from({ length: count / 4 }, (_, index) => `${BEGIN}\n${LINE}\nWARN ${index}: x`).join(
        '\n'
      ),
  },
  {
    name: 'one very long line after BEGIN',
    build: (count) => `${BEGIN} ${`${OTHER.slice(0, 15)} `.repeat(count / 2)}`,
    floorDominated: true,
  },
  {
    name: 'alternating 64-character MII lines without BEGIN',
    build: (count) =>
      Array.from({ length: count / 4 }, (_, index) => `${LINE}\nnote ${index}`).join('\n'),
  },
  {
    name: 'dense brackets, parentheses and ellipses inside a body',
    build: (count) => `${BEGIN}\n${'[a] (b) ...c [d'.repeat(count / 3)}`,
  },
  {
    name: 'minified code line after a BEGIN mention',
    build: (count) =>
      `// ${BEGIN}\nfunction someLongFunctionName(a){${'var x=a.b(c,d);'.repeat(count / 4)}}`,
  },
  {
    name: 'dense carrier keys and array items inside a body',
    build: (count) => `${BEGIN}\n${LINE}\n${'"k": "v", '.repeat(count / 2)}`,
  },
  {
    name: 'END far beyond the gap window, many blocks',
    build: (count) =>
      Array.from(
        { length: count / 160 },
        () =>
          `${BEGIN}\n${LINE}\nWARN x\n${Array.from({ length: 150 }, (_, line) => `n${line}`).join('\n')}\n${END}`
      ).join('\n'),
    // 每块 BEGIN 到 END 都被 v3 的 PEM 正则一次吞掉：只有 T1 表的底线自身实测 7.7–11.3× HEAD（RED-P4c 返工，负载
    // 10–15），本包的增量 1.1–1.2×。按增量门禁（与 FLOOR_DOMINATED 裁定同一原则），相对 v3 的倍数只报告。
    floorDominated: true,
  },
  {
    name: 'escaped-newline carrier on one physical line',
    build: (count) =>
      JSON.stringify({
        stdout: Array.from({ length: count / 4 }, () => `${BEGIN}\n${LINE}\n${OTHER}\n${END}`).join(
          '\n'
        ),
      }),
    // 同上：v3 一次吞掉每块，只有 T1 表的底线自身实测 8.2–9.0× HEAD，本包的增量 1.0–1.2×。按增量门禁。
    floorDominated: true,
  },
  {
    name: 'literal \\n carrier, repeated headerless stops, END beyond the window',
    build: (count) => `${repeatedHeaderlessStops(count, '\\n')}\n${END}`,
  },
  {
    // v3 的 PEM 正则一次就吞掉 BEGIN 到 END 的整段，只有 T1 表的底线自身已在 8× 上下：按增量门禁。
    name: 'literal \\n carrier, BEGIN then repeated stops, END beyond the window',
    build: (count) => `${BEGIN}\\n${repeatedHeaderlessStops(count, '\\n')}\n${END}`,
    floorDominated: true,
  },
  {
    name: 'XML &#10; carrier, repeated headerless stops, END beyond the window',
    build: (count) => `<out>${repeatedHeaderlessStops(count, '&#10;')}</out>\n${END}`,
  },
  {
    name: 'XML &#10; carrier, BEGIN then repeated stops, END beyond the window',
    build: (count) => `<out>${BEGIN}&#10;${repeatedHeaderlessStops(count, '&#10;')}</out>\n${END}`,
  },
  {
    name: 'JSON carrier, repeated headerless stops, END beyond the window',
    build: (count) => JSON.stringify({ stdout: `${repeatedHeaderlessStops(count, '\n')}${END}\n` }),
  },
  {
    // 同上，v3 一次吞掉整段，按增量门禁。
    name: 'JSON carrier, BEGIN then repeated stops, END beyond the window',
    build: (count) =>
      JSON.stringify({ stdout: `${BEGIN}\n${repeatedHeaderlessStops(count, '\n')}${END}\n` }),
    floorDominated: true,
  },
  {
    // 不是省略标记的长点串（后面紧跟 base64 字符）：逐字符判定省略标记会在每个位置重扫到串尾。
    name: 'long dot run that is not an elision',
    build: (count) => `${BEGIN}\n${'.'.repeat(count * 10)}a`,
  },
  {
    // \u95f2\u7f6e\u6001\u91cc\u626b\u63cf\u7684\u884c\uff08\u884c\u5185\u6709 MII\uff09\uff1a\u4e0d\u906e\u4efb\u4f55\u5185\u5bb9\uff0c\u95e8\u9762\u53ea\u591a\u51fa\u68c0\u6d4b\u5668\u81ea\u8eab\u7684\u626b\u63cf\u3002BEGIN \u4e4b\u540e\u7684\u540c\u5f62\u6001\u91cc\u505c\u6b62\u884c\u7684 a \u88ab\u906e\uff0c
    // \u95e8\u9762\u56e0\u6b64\u591a\u8dd1\u4e00\u8f6e\u4e0d\u52a8\u70b9\uff08\u5e95\u7ebf\u5728 v3 \u51e0\u4e4e\u4e0d\u505a\u4e8b\u7684\u957f\u7701\u7565\u53f7\u4e32\u4e0a\u6574\u8f6e\u91cd\u8dd1\uff09\uff0c\u90a3\u662f\u6d41\u6c34\u7ebf\u7684\u56fa\u5b9a\u5f00\u9500\uff0c\u4e0d\u662f\u68c0\u6d4b\u5668\u7684\u626b\u63cf\uff1a
    // \u53ea\u6709 T1 \u8868\u7684\u5e95\u7ebf\u5728\u540c\u4e00\u957f\u4e32\u540e\u63a5\u4e00\u4e2a T1 \u547d\u4e2d\u65f6\u540c\u6837\u591a\u4e00\u8f6e\uff08\u89c1\u56de\u62a5\u7684\u5256\u6790\uff09\uff0c\u7531 RED-P4f \u7684 4\u00d7 \u9a8c\u6536\u5904\u7406\u3002
    name: 'long ellipsis-character run that is not an elision',
    build: (count) => `MII${'\u2026'.repeat(count * 10)}a`,
  },
  {
    // 单物理行里 MII 之前有大量逻辑行：闲置态逐行向后找 MII 所在物理行的起点会每行扫到当前位置。
    name: 'many escaped-newline lines before a far MII on one physical line',
    build: (count) => `${'x\\n'.repeat(count * 5)}${LINE}\\n${OTHER}`,
  },
];

describe('PEM state machine performance (D13)', () => {
  test.for(FORMS)(
    '$name: the detector alone grows linearly',
    ({ build }, context) => {
      const small = build(2_000);
      const large = build(8_000);
      const copies = copiesFor(small, redactAtB60a61e, detectPemSpans);
      const smallTiming = interleavedBest(
        repeated(small, copies),
        redactAtB60a61e,
        detectPemSpans,
        7
      );
      const largeTiming = interleavedBest(
        repeated(large, copies),
        redactAtB60a61e,
        detectPemSpans,
        7
      );
      const growth = largeTiming.candidate / smallTiming.candidate;
      void context.annotate(
        `detector growth for 4x input: ${growth.toFixed(2)}x; detector alone ${(largeTiming.candidate / largeTiming.baseline).toFixed(2)}x HEAD (reported only)`
      );
      expect(growth).toBeLessThanOrEqual(7);
    },
    120_000
  );

  test.for(FORMS)(
    '$name: the facade stays within the stage-1 gate (or the increment gate when floor-dominated)',
    ({ build, floorDominated }, context) => {
      const small = build(2_000);
      const large = build(8_000);
      const copies = copiesFor(small, redactAtB60a61e, redactDeveloperText);
      interleavedBest([small], withoutPem, redactDeveloperText, 1);
      const increment = interleavedBest(
        repeated(large, copies),
        withoutPem,
        redactDeveloperText,
        7
      );
      const floorHead = interleavedBest(repeated(large, copies), redactAtB60a61e, withoutPem, 7);
      const smallHead = interleavedBest(
        repeated(small, copies),
        redactAtB60a61e,
        redactDeveloperText,
        7
      );
      const largeHead = interleavedBest(
        repeated(large, copies),
        redactAtB60a61e,
        redactDeveloperText,
        7
      );
      const ratio = largeHead.candidate / largeHead.baseline;
      const incrementRatio = increment.candidate / increment.baseline;
      const growth = largeHead.candidate / smallHead.candidate;
      void context.annotate(
        `facade ${ratio.toFixed(2)}x HEAD (gate ${ADVERSARIAL_GATE}x${floorDominated === true ? ' reported only: floor-dominated, accepted in RED-P4f' : ''}; stage-4 target ${STAGE4_TARGET}x reported only); ${incrementRatio.toFixed(2)}x the T1-only floor${floorDominated === true ? ` (gate ${PEM_INCREMENT_GATE}x)` : ''}; the T1-only floor alone ${(floorHead.candidate / floorHead.baseline).toFixed(2)}x HEAD; facade growth for 4x input ${growth.toFixed(2)}x (copies ${copies})`
      );
      if (floorDominated === true) {
        expect(incrementRatio).toBeLessThanOrEqual(PEM_INCREMENT_GATE);
      } else {
        expect(ratio).toBeLessThanOrEqual(ADVERSARIAL_GATE);
      }
      expect(growth).toBeLessThanOrEqual(7);
    },
    180_000
  );
});
