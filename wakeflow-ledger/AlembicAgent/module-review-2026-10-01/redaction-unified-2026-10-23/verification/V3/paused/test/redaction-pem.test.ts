/**
 * 脱敏阶段 4c：单一 PEM 状态机与无 BEGIN 的私钥正文行（设计 redaction-design-2026-10-19 第 4.4 节“PEM 单一状态机”、
 * 第 6 节阶段 4 测试要求 3、8）。
 *
 * 覆盖：
 * - 失败目录里四个历史版本共有的 PEM 缺口（L07e–i、L09a/b、V4-3..5）与阶段 1 复查者列出的写法（正文行带 #、NN|、
 *   path:N: 前缀；截断 PEM 吞掉下一行 DATABASE_URL 前半后 DSN 尾段露出）；
 * - 无 BEGIN 的 MII 正文块（连续多行 64 字符）；
 * - PEM 专项生成器：秘密的任何不短于 4 字符的 base64 片段都不得出现在输出里（载体 × 前缀 × 截断位置矩阵）。
 * 全部样本是运行时拼接的合成值，本文件源码里不出现完整的 BEGIN / END 标记或正文行。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import {
  redactDeveloperText,
  redactDeveloperTextInContextWithProvenance,
  redactDeveloperTextWithReport,
} from '../src/agent/utils/Redaction.js';
import { detectT1Spans } from '../src/agent/utils/redaction/detectors.js';
import { REDACTION_MARKERS } from '../src/agent/utils/redaction/hiddenSpans.js';
import {
  applyRedactionFloor,
  applyRedactionFloorWithProvenance,
  DEFAULT_FLOOR_DETECTORS,
} from '../src/agent/utils/redaction/legacyFloor.js';
import {
  detectPemSpans,
  PEM_LIMITS,
  PEM_MARKER,
  PEM_PREFILTERED_RULES,
  PEM_RULES,
  type PemRuleId,
  scanPem,
  validatePemRules,
} from '../src/agent/utils/redaction/pemStateMachine.js';
import { seededRandom } from './fixtures/redaction-catalog/fuzzCorpus.js';
import {
  assertNoLegacyRegression,
  exemptPositions,
} from './fixtures/redaction-catalog/legacyRegressionOracle.js';
import {
  PEM_CARRIERS,
  PEM_LABELS,
  PEM_LINE_PREFIXES,
  PEM_MARKER_TAILS,
  PEM_TRUNCATION_MARKERS,
  PEM_TRUNCATIONS,
  pemGrammarCases,
  pemLeakedFragments,
  pemMarker,
  randomBase64Line,
} from './fixtures/redaction-catalog/pemGrammar.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface CatalogEntry {
  id: string;
  input: string;
}

const catalog = JSON.parse(
  readFileSync(path.join(repoRoot, 'test/fixtures/redaction-catalog/catalog.json'), 'utf8')
) as { catalog: CatalogEntry[]; newFindings: CatalogEntry[] };

const SEED = 20261022;
const PRIVATE_KEY = ['PRIVATE', 'KEY'].join(' ');
const RSA_KEY = ['RSA', PRIVATE_KEY].join(' ');
const BEGIN = pemMarker('BEGIN', PRIVATE_KEY);
const END = pemMarker('END', PRIVATE_KEY);
const BEGIN_RSA = pemMarker('BEGIN', RSA_KEY);

/** 合成正文行：64 个固定种子的随机 base64 字符（含数字，真实私钥的形态），以 lead 与 SYNTHETIC 开头。 */
function bodyLine(seed: number, lead = ''): string {
  return randomBase64Line(seededRandom(seed * 7919), 64, `${lead}SYNTHETIC`);
}

const LINE1 = bodyLine(1, 'MII');
const LINE2 = bodyLine(2);
const LINE3 = bodyLine(3);
const TAIL = 'SYNTHq0Z9+ab/cdEF==';

/** 秘密里不短于 4 字符、且只出现在秘密之内的片段，若出现在输出里就返回。 */
function survivingFragments(input: string, output: string, secrets: readonly string[]): string[] {
  let elsewhere = input;
  for (const secret of secrets) {
    elsewhere = elsewhere.split(secret).join('\u0000');
  }
  const found: string[] = [];
  for (const secret of secrets) {
    for (let index = 0; index + 4 <= secret.length; index++) {
      const gram = secret.slice(index, index + 4);
      if (elsewhere.includes(gram) || REDACTION_MARKERS.some((marker) => marker.includes(gram))) {
        continue;
      }
      if (output.includes(gram)) {
        found.push(gram);
      }
    }
  }
  return found;
}

function expectMasked(input: string, secrets: readonly string[]): string {
  const output = redactDeveloperText(input);
  expect(survivingFragments(input, output, secrets), output).toEqual([]);
  expect(redactDeveloperText(output)).toBe(output);
  expect(output.replace(/[^\r\n]/g, '')).toBe(input.replace(/[^\r\n]/g, ''));
  assertNoLegacyRegression(input);
  return output;
}

describe('shared PEM gaps from the failure catalog are closed (design 6 stage 4 item 8)', () => {
  // 与 catalog.json 里的合成正文行相同，按片段拼接（源码里不出现完整的正文行）。
  const ONE = ['MIIEvQIBADANBgkqhkiG9w0B', 'AQEFAASCSYNTHETICPEMONE', 'A'.repeat(17)].join('');
  const TWO = `SYNTHETICPEMTWO${'B'.repeat(49)}`;
  const entries = catalog.catalog.filter((entry) =>
    ['L07e', 'L07f', 'L07g', 'L07h', 'L07i', 'L09a', 'L09b', 'V4-3', 'V4-4', 'V4-5'].includes(
      entry.id
    )
  );

  test('the catalog carries all ten shared PEM gaps', () => {
    expect(entries.map((entry) => entry.id).sort()).toEqual(
      ['L07e', 'L07f', 'L07g', 'L07h', 'L07i', 'L09a', 'L09b', 'V4-3', 'V4-4', 'V4-5'].sort()
    );
  });

  test.each(
    entries.map((entry) => [entry.id, entry.input] as const)
  )('%s: no fragment of either body line survives', (_id, input) => {
    // V4-4 把第一行的 / 写成 \/：按解码后的正文判定，两段都不得留下。
    const secrets = input.includes('\\/')
      ? ['MIIEvQIBADANBgkqhkiG', '9w0BAQEFAASCSYNTHETICPEMONEAAAAAAAAAAAAAAAAA', TWO]
      : [ONE, TWO];
    expectMasked(input, secrets);
  });
});

describe('writings the stage-1 reviewer listed as missed by all four versions', () => {
  test.each([
    ['NN| prefix', `11|${BEGIN}\n12|${LINE1}\n13|${LINE2}\n14|${END}`, [LINE1, LINE2]],
    ['NN| prefix without END', `11|${BEGIN}\n12|${LINE1}\n13|${LINE2}`, [LINE1, LINE2]],
    [
      'path:N: prefix',
      `key.pem:1:${BEGIN}\nkey.pem:2:${LINE1}\nkey.pem:3:${LINE2}`,
      [LINE1, LINE2],
    ],
    ['# prefix', `# ${BEGIN}\n# ${LINE1}\n# ${LINE2}\n# ${END}`, [LINE1, LINE2]],
    ['NN| and comment prefix', `41|// k: ${BEGIN}\n42|// ${LINE1}\n43|// ${LINE2}`, [LINE1, LINE2]],
    [
      'grep -n prefix with a short last line',
      `a.pem:7:${BEGIN}\na.pem:8:${LINE1}\na.pem:9:${TAIL}`,
      [LINE1, TAIL],
    ],
  ])('%s', (_name, input, secrets) => {
    expectMasked(input, secrets);
  });

  test('a truncated PEM that swallows the first half of DATABASE_URL no longer leaks the DSN tail', () => {
    const input = `${BEGIN_RSA}\n${LINE1}\nDATABASE_URL=postgres://admin:SYNTHETICpw@db.example.com/SYNTHETICdb`;
    const output = expectMasked(input, [LINE1, 'SYNTHETICpw', 'SYNTHETICdb']);
    expect(output).not.toContain('SYNTHETICdb');
  });

  test('L-15: the stop line keeps its key masked by the floor and its value masked', () => {
    for (const key of ['password', 'api_key']) {
      const input = `${BEGIN_RSA}\n${LINE1}\n${key}: SYNTHETICleak`;
      const output = expectMasked(input, [LINE1, 'SYNTHETICleak']);
      expect(output).not.toContain('SYNTHETICleak');
    }
  });
});

describe('carriers are read as the body without the carrier', () => {
  const slashEscaped = (line: string): string => line.replace(/\//g, '\\/');
  test.each([
    [
      'python string concatenation',
      `KEY = (\n    "${BEGIN}\\n"\n    "${LINE1}\\n"\n    "${LINE2}\\n"\n)`,
      [LINE1, LINE2],
    ],
    [
      'js string concatenation',
      `const k =\n  '${BEGIN}\\n' +\n  '${LINE1}\\n' +\n  '${LINE2}\\n';`,
      [LINE1, LINE2],
    ],
    ['json array', `["${BEGIN}", "${LINE1}", "${LINE2}", "${END}"]`, [LINE1, LINE2]],
    [
      'xml carriage-return entity',
      `<Key>${BEGIN}&#13;\n${LINE1}&#13;\n${LINE2}&#13;\n${END}</Key>`,
      [LINE1, LINE2],
    ],
    [
      'properties continuation',
      `tls.pem=${BEGIN}\\\n    ${LINE1}\\\n    ${LINE2}\\\n    ${END}`,
      [LINE1, LINE2],
    ],
    [
      'json with escaped slashes',
      JSON.stringify({ content: `${BEGIN}\n${LINE1}\n${LINE2}\n` }).replace(/\//g, '\\/'),
      [slashEscaped(LINE1), slashEscaped(LINE2)],
    ],
    [
      'double json with line numbers',
      JSON.stringify({
        message: JSON.stringify({ stdout: `12|${BEGIN}\n13|${LINE1}\n14|${LINE2}` }),
      }),
      [LINE1, LINE2],
    ],
  ])('%s', (_name, input, secrets) => {
    expectMasked(input, secrets);
  });
});

describe('elision markers are transparent', () => {
  test.each([
    [
      'omitted lines',
      `13|${BEGIN}\n14|${LINE1}\n15|... [120 lines omitted] ...\n16|${LINE2}\n17|${END}`,
      [LINE1, LINE2],
    ],
    [
      'line cut with an ellipsis, body continues',
      `12|${BEGIN}\n13|${LINE1.slice(0, 20)}\u2026 [truncated]\n14|${LINE2}\n15|${LINE3}`,
      [LINE1.slice(0, 20), LINE2, LINE3],
    ],
    [
      'cut mid-line and dropped',
      `12|${BEGIN}\n13|${LINE1}\n14|${LINE2.slice(0, 9)}...`,
      [LINE1, LINE2.slice(0, 9)],
    ],
  ])('%s', (_name, input, secrets) => {
    expectMasked(input, secrets);
  });
});

describe('PEM body lines without BEGIN (consecutive 64-character MII lines)', () => {
  test.each([
    ['bare', `${LINE1}\n${LINE2}\n${TAIL}`],
    ['line-numbered', `21|${LINE1}\n22|${LINE2}\n23|${TAIL}`],
    ['diff added', `+${LINE1}\n+${LINE2}\n+${TAIL}`],
    ['json array items', `{"der": ["${LINE1}", "${LINE2}", "${TAIL}"]}`],
  ])('%s', (_name, input) => {
    expectMasked(input, [LINE1, LINE2, TAIL]);
  });
});

/**
 * RED-P4c 返工：间隙续扫的窗口判定改成逐行游标与裸换行前瞻（每条逻辑行在一个区间里只扫描一次）之后，判定仍与“从停止行
 * 之后逐行数 K 行”逐例相同。形态取复查者的对抗输入：无 BEGIN 块反复停止（每块“MII 行 + 64 字符行 + 短停止行”），
 * 最后一个停止行之后隔 j 行是一条续扫行（长度不少于 32、含数字），再接私钥 END。续扫行被遮当且仅当 j + 1 ≤ K，
 * 在每种载体（裸换行、字面 \n、XML &#10;、JSON 转义、CRLF、&#13; 加换行、字面 \n 与裸换行交替）上都一样。
 */
describe('the gap window is decided exactly on every carrier, each logical line scanned once', () => {
  const GAP = 'SYNTHETICgapRescan0123456789wxyzAB';
  const CARRIERS: ReadonlyArray<readonly [string, (lines: readonly string[]) => string]> = [
    ['bare newline', (lines) => `${lines.join('\n')}\n${END}`],
    ['literal \\n', (lines) => `${lines.join('\\n')}\n${END}`],
    ['XML &#10;', (lines) => `<out>${lines.join('&#10;')}&#10;${END}</out>`],
    ['JSON escaped', (lines) => JSON.stringify({ stdout: `${lines.join('\n')}\n${END}` })],
    ['CRLF', (lines) => `${lines.join('\r\n')}\r\n${END}`],
    ['&#13; and newline', (lines) => `${lines.join('&#13;\n')}&#13;\n${END}`],
    [
      'literal \\n alternating with bare newlines',
      (lines) =>
        `${lines.map((line, index) => `${line}${index % 2 === 0 ? '\\n' : '\n'}`).join('')}${END}`,
    ],
  ];

  function logicalLines(blocks: number, fillers: number, withBegin: boolean): string[] {
    const lines: string[] = withBegin ? [BEGIN] : [];
    for (let block = 0; block < blocks; block++) {
      lines.push(LINE1, LINE2, 'x');
    }
    for (let filler = 0; filler < fillers; filler++) {
      lines.push(`note ${filler}`);
    }
    lines.push(GAP);
    return lines;
  }

  function gapRule(text: string, limits: typeof PEM_LIMITS, sink?: { event: () => void }) {
    const at = text.indexOf(GAP);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(text.indexOf(GAP, at + 1)).toBe(-1);
    const covering = scanPem(text, limits, sink).filter(
      (span) => span.start <= at && span.end >= at + GAP.length
    );
    return covering.map((span) => span.ruleId);
  }

  for (const window of [3, 5]) {
    const limits = { ...PEM_LIMITS, gapLineWindow: window };
    for (const withBegin of [false, true]) {
      for (const fillers of [window - 2, window - 1, window, window + 1]) {
        test(`K=${window}, ${withBegin ? 'BEGIN then ' : ''}20 repeated stops, ${fillers} lines between the last stop and the gap line`, () => {
          const within = fillers + 1 <= window;
          const lines = logicalLines(20, fillers, withBegin);
          for (const [name, carrier] of CARRIERS) {
            const text = carrier(lines);
            const rules = gapRule(text, limits);
            expect(rules, name).toEqual(within ? ['pem-gap-rescan'] : []);
          }
        });
      }
    }
  }

  test('the default K: the literal \\n carrier decides like bare newlines on both sides of K', () => {
    const window = PEM_LIMITS.gapLineWindow;
    for (const fillers of [window - 1, window]) {
      const lines = logicalLines(60, fillers, false);
      const expected = fillers + 1 <= window ? ['pem-gap-rescan'] : [];
      for (const [name, carrier] of CARRIERS) {
        expect(gapRule(carrier(lines), PEM_LIMITS), name).toEqual(expected);
      }
    }
  });

  test('every carrier reports the same window-exceeded and rejected counts', () => {
    const limits = { ...PEM_LIMITS, gapLineWindow: 4 };
    const lines = logicalLines(30, 6, true);
    const counts = CARRIERS.map(([, carrier]) => {
      const events: Record<string, number> = {};
      scanPem(carrier(lines), limits, {
        event: (kind: string) => {
          events[kind] = (events[kind] ?? 0) + 1;
        },
      });
      return [events['window-exceeded'] ?? 0, events.rejected ?? 0];
    });
    // 30 个停止行全都超窗（最后一个停止行之后还有 7 行），没有被否决的候选。
    for (const count of counts) {
      expect(count).toEqual([30, 0]);
    }
  });

  test('the facade masks the gap line inside the window and keeps it beyond (reviewer forms)', () => {
    const inside = logicalLines(40, PEM_LIMITS.gapLineWindow - 1, false);
    const beyond = logicalLines(40, PEM_LIMITS.gapLineWindow + 5, false);
    for (const [name, carrier] of CARRIERS) {
      expect(redactDeveloperText(carrier(inside)), name).not.toContain(GAP.slice(0, 12));
      const output = redactDeveloperText(carrier(beyond));
      expect(output, name).not.toContain(LINE1.slice(4, 16));
      expect(output, name).not.toContain(LINE2.slice(4, 16));
    }
  });
});

describe('long dot and ellipsis runs, and an MII far into one physical line', () => {
  test('a long dot run followed by a letter is a stop line, not an elision', () => {
    for (const run of ['.'.repeat(5_000), '…'.repeat(5_000)]) {
      const text = `${BEGIN}\n${LINE1}\n${run}abc\nexport const answer = 42;`;
      const spans = detectPemSpans(text);
      const at = text.indexOf('abc');
      expect(
        spans.filter((span) => span.start <= at && span.end >= at + 3).map((span) => span.ruleId)
      ).toEqual(['pem-stop-line']);
      expect(spans.every((span) => span.end <= text.indexOf('export'))).toBe(true);
      // 点串本身是载体标点，不进遮蔽区间。
      expect(spans.some((span) => /^[.…]/.test(text.slice(span.start, span.end)))).toBe(false);
    }
  });

  test('a long dot run ending the line is an elision and the body continues', () => {
    for (const run of ['.'.repeat(5_000), '…'.repeat(5_000)]) {
      const text = `${BEGIN}\n${LINE1}\n${LINE2.slice(0, 10)}${run}\n${LINE3}\n${END}`;
      const rules = new Set(detectPemSpans(text).map((span) => span.ruleId));
      expect(rules).toEqual(new Set(['pem-body', 'pem-elided-line']));
      expectMasked(text, [LINE1, LINE2.slice(0, 10), LINE3]);
    }
  });

  test('two dots, a spread operator and a run before an existing marker are not elisions', () => {
    for (const run of ['..', '...', '.'.repeat(400)]) {
      const text = `${BEGIN}\n${LINE1}\n${run}args\nexport const answer = 42;`;
      const spans = detectPemSpans(text);
      const at = text.indexOf('args');
      expect(
        spans.filter((span) => span.start <= at && span.end >= at + 4).map((span) => span.ruleId)
      ).toEqual(['pem-stop-line']);
    }
    const marked = `${BEGIN}\n${LINE1}\n${'.'.repeat(400)}[redacted]\nexport const answer = 42;`;
    expect(detectPemSpans(marked).every((span) => span.end <= marked.indexOf('...'))).toBe(true);
  });

  test('an MII block after thousands of logical lines on one physical line is still found', () => {
    for (const filler of ['x\\n', 'x&#10;', '"a", ']) {
      const text = `${filler.repeat(3_000)}${LINE1}\\n${LINE2}\\n${TAIL}`;
      const rules = detectPemSpans(text).map((span) => span.ruleId);
      expect(rules, filler).toContain('pem-headerless-body');
      expect(redactDeveloperText(text), filler).not.toContain(LINE1.slice(4, 16));
    }
  });
});

/** 只有 T1 表、没有 PEM 状态机的底线（上一包的门面）：度量本包的增量与不变量 A。 */
function withoutPem(text: string): string {
  return applyRedactionFloor(text, { detectors: [detectT1Spans] }).text;
}

/** 输出里仍可见的输入位置（逐字符来源）。 */
function visiblePositions(length: number, origin: Int32Array): Uint8Array {
  const visible = new Uint8Array(length);
  for (const from of origin) {
    if (from >= 0 && from < length) {
      visible[from] = 1;
    }
  }
  return visible;
}

/**
 * 不变量 A：挂上 PEM 状态机后仍可见的非结构输入位置，没挂时也可见（只会多遮）。结构位置（裸换行、JSON 载体里的
 * 转义换行、值边界上的定界引号、原有标记）按 oracle 的同一口径豁免。返回违反的位置数。
 */
function onlyAddsMasking(text: string): number {
  const withPem = applyRedactionFloorWithProvenance(text);
  const before = applyRedactionFloorWithProvenance(text, { detectors: [detectT1Spans] });
  const visibleWith = visiblePositions(text.length, withPem.origin);
  const visibleBefore = visiblePositions(text.length, before.origin);
  const exempt = exemptPositions(text);
  let violations = 0;
  for (let index = 0; index < text.length; index++) {
    if (exempt[index] !== 1 && visibleWith[index] === 1 && visibleBefore[index] !== 1) {
      violations++;
    }
  }
  return violations;
}

describe('rule data: constants and positive / negative examples (design 4.4, stage 4 item 1)', () => {
  test('every rule example is covered by its own rule and every negative keeps its fragments', () => {
    expect(validatePemRules()).toEqual([]);
  });

  test('the constants 16, 32, K, 64 and MII live in the rule data', () => {
    expect(PEM_LIMITS).toEqual({
      bodySegmentMin: 16,
      gapSegmentMin: 32,
      gapLineWindow: 128,
      headerlessLineLength: 64,
      headerlessLead: 'MII',
    });
    expect(Object.isFrozen(PEM_LIMITS)).toBe(true);
    expect(Object.isFrozen(PEM_RULES)).toBe(true);
    expect(PEM_RULES.map((rule) => rule.id).sort()).toEqual(
      [
        'pem-body',
        'pem-marker-tail',
        'pem-elided-line',
        'pem-gap-rescan',
        'pem-headerless-body',
        'pem-stop-line',
      ].sort()
    );
    for (const rule of PEM_RULES) {
      expect(rule.tier).toBe('T1');
      expect(rule.marker).toBe(PEM_MARKER);
      expect(rule.examples.length).toBeGreaterThan(0);
      expect(rule.negativeExamples.length).toBeGreaterThan(0);
    }
  });

  test('the state machine reads its thresholds from the data (moving a constant moves the boundary)', () => {
    const sixteen = bodyLine(9).slice(0, 16);
    const text = `${BEGIN}\n${sixteen}\n${LINE2}`;
    const ruleOf = (limits: typeof PEM_LIMITS): PemRuleId[] =>
      scanPem(text, limits)
        .filter((span) => text.slice(span.start, span.end) === sixteen)
        .map((span) => span.ruleId);
    expect(ruleOf(PEM_LIMITS)).toEqual(['pem-body']);
    // 门槛升到 17：长度 16 的行变成停止行（仍遮），其后的正文不再按正文态扫描。
    expect(ruleOf({ ...PEM_LIMITS, bodySegmentMin: 17 })).toEqual(['pem-stop-line']);
    const headerless = `${LINE1}\n${LINE2}`;
    expect(scanPem(headerless, PEM_LIMITS).length).toBeGreaterThan(0);
    expect(scanPem(headerless, { ...PEM_LIMITS, headerlessLineLength: 65 })).toEqual([]);
  });

  test('every rule example is masked through the facade and every negative adds nothing to it', () => {
    for (const rule of PEM_RULES) {
      for (const example of rule.examples) {
        const output = redactDeveloperText(example.text);
        expect(survivingFragments(example.text, output, example.secrets), rule.id).toEqual([]);
      }
      for (const negative of rule.negativeExamples) {
        // 反例逐字保留：没挂状态机时输出里原样出现的 kept 片段，挂上之后仍原样出现（底线自身照常遮蔽，例如 v3
        // 吞掉标记之后的单词；反例里正文部分照常被遮）。
        const before = withoutPem(negative.text);
        const output = redactDeveloperText(negative.text);
        let checkedKept = 0;
        for (const kept of negative.kept) {
          if (before.includes(kept)) {
            checkedKept++;
            expect(output, `${rule.id}: ${kept}`).toContain(kept);
          }
        }
        expect(checkedKept, `${rule.id}: ${negative.text}`).toBeGreaterThan(0);
      }
    }
  });

  test('the default detector table carries the state machine after T1', () => {
    expect(DEFAULT_FLOOR_DETECTORS).toEqual([detectT1Spans, detectPemSpans]);
  });
});

describe('spans are computed on the original text and never touch structure', () => {
  const inputs = [
    `11|${BEGIN}\n12|${LINE1}\n13|${LINE2}\n14|${END}`,
    JSON.stringify({ stdout: `${BEGIN}\n${LINE1}\n${LINE2}` }).replace(/\//g, '\\/'),
    `<Key>${BEGIN}&#13;\n${LINE1}&#13;\n${END}</Key>`,
    `["${BEGIN}", "${LINE1}", "${LINE2}"]`,
    `KEY = (\n    "${BEGIN}\\n"\n    "${LINE1}\\n"\n)`,
    `${LINE1}\r\n${LINE2}\r\n${TAIL}`,
  ];

  test.each(inputs.map((input) => [input]))('%j', (input) => {
    const spans = detectPemSpans(input);
    expect(spans.length).toBeGreaterThan(0);
    for (const span of spans) {
      expect(span.marker).toBe(PEM_MARKER);
      expect(span.start).toBeGreaterThanOrEqual(0);
      expect(span.end).toBeLessThanOrEqual(input.length);
      const covered = input.slice(span.start, span.end);
      // 只覆盖正文段与段间的普通标点（含 \/ 斜杠转义）：不含换行、转义换行、引号、XML 实体与已有标记，首尾是
      // base64 字符。
      expect(covered).not.toMatch(/["'`\r\n]|\\[nr]|&#|\[redacted/);
      expect(covered).toMatch(/^[A-Za-z0-9+/=]/);
      expect(covered).toMatch(/[A-Za-z0-9+/=]$/);
    }
    // 确定性、无模块级状态：同一输入两次结果相同。
    expect(detectPemSpans(input)).toEqual(spans);
  });

  test('text without BEGIN or MII is skipped by the prefilter', () => {
    const events: string[] = [];
    const sink = { event: (kind: string, ruleId: string) => events.push(`${kind}:${ruleId}`) };
    expect(detectPemSpans('const total = items.length;', sink)).toEqual([]);
    expect(events.sort()).toEqual(
      PEM_PREFILTERED_RULES.map((ruleId) => `prefilter-skip:${ruleId}`).sort()
    );
  });
});

describe('invariant A: the state machine only adds masking', () => {
  test('catalog, attack inputs and generated keys keep every previously masked position masked', () => {
    const inputs = [
      ...catalog.catalog.map((entry) => entry.input),
      ...catalog.newFindings.map((entry) => entry.input),
      ...pemGrammarCases(300, SEED + 1).map((entry) => entry.input),
    ];
    let checked = 0;
    for (const input of inputs) {
      expect(onlyAddsMasking(input), input).toBe(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(450);
  }, 120_000);

  test('the evidence ledger entry (any source) masks at least what the facade masks', () => {
    for (const input of pemGrammarCases(60, SEED + 2).map((entry) => entry.input)) {
      const facade = redactDeveloperTextInContextWithProvenance(input);
      const visibleFacade = visiblePositions(input.length, facade.origin);
      const exempt = exemptPositions(input);
      for (const context of [
        { tool: 'terminal' },
        { tool: 'code.read', file: 'keys/server.pem' },
      ]) {
        const ledger = redactDeveloperTextInContextWithProvenance(input, context);
        const visibleLedger = visiblePositions(input.length, ledger.origin);
        for (let index = 0; index < input.length; index++) {
          if (exempt[index] !== 1 && visibleLedger[index] === 1) {
            expect(visibleFacade[index], `${context.tool} ${index}`).toBe(1);
          }
        }
      }
    }
  }, 120_000);
});

describe('FloorReport carries the state machine counts and kinds, never text', () => {
  test('hits by rule id and the truncated, rejected and window-exceeded events', () => {
    const noise = 'WARN stream interrupted';
    const far = Array.from(
      { length: PEM_LIMITS.gapLineWindow + 1 },
      (_, index) => `n${index}`
    ).join('\n');
    const input = [
      `11|${BEGIN}`,
      `12|${LINE1}`,
      `13|${LINE2.slice(0, 12)}... [truncated]`,
      `14|${LINE3}`,
      'DATABASE_URL=postgres://app:SYNTHETICpw@db.example.com/SYNTHETICdb',
      '',
      `${LINE1}`,
      `${LINE2}`,
      '',
      `${BEGIN}`,
      `${LINE3}`,
      noise,
      far,
      END,
      'docs: see the BEGIN marker',
    ].join('\n');
    const { text, report } = redactDeveloperTextWithReport(input);
    expect(report.detectorHits['pem-body']).toBeGreaterThan(0);
    expect(report.detectorHits['pem-elided-line']).toBeGreaterThan(0);
    expect(report.detectorHits['pem-stop-line']).toBeGreaterThan(0);
    expect(report.detectorHits['pem-headerless-body']).toBeGreaterThan(0);
    expect(report.detectorEvents.truncated).toBeGreaterThan(0);
    expect(report.detectorEvents['window-exceeded']).toBeGreaterThan(0);
    expect(report.kinds).toEqual(
      expect.arrayContaining(['detector-span', 'detector-truncated', 'detector-window-exceeded'])
    );
    expect(report.fixpointReached).toBe(true);
    const serialized = JSON.stringify(report);
    for (const secret of [LINE1, LINE2, LINE3, 'SYNTHETICdb']) {
      expect(serialized).not.toContain(secret.slice(4, 12));
    }
    expect(text).not.toContain('SYNTHETICdb');

    // 载体键按载体结构原样保留（不遮），计入 carrier-quote。
    const carrier = redactDeveloperTextWithReport(
      JSON.stringify({ stdout: `${LINE1}\n${LINE2}\n${TAIL}` })
    );
    expect(carrier.text).toContain('"stdout"');
    expect(carrier.report.detectorEvents['carrier-quote']).toBeGreaterThan(0);
    expect(carrier.report.kinds).toContain('detector-carrier-quote');

    const gap = `${BEGIN}\n${LINE1}\n${noise}\n${LINE2}\n${END}`;
    expect(redactDeveloperTextWithReport(gap).report.detectorHits['pem-gap-rescan']).toBe(1);
    const mention = redactDeveloperTextWithReport(`const RE = /${BEGIN}/;\nreturn x;`).report;
    expect(mention.detectorEvents.rejected).toBeGreaterThan(0);
    expect(mention.kinds).toContain('detector-rejected');
  });
});

describe('fixpoint: masked lines never let a later round scan further', () => {
  test('spread operators after a BEGIN mention converge in two rounds', () => {
    const lines = Array.from(
      { length: 60 },
      (_, index) => `  const v${index} = [...items${index}, ...rest(...args${index})];`
    );
    const input = [`// ${BEGIN}`, ...lines].join('\n');
    const { text, report } = redactDeveloperTextWithReport(input);
    expect(report.fixpointReached).toBe(true);
    expect(report.rounds).toBeLessThanOrEqual(2);
    expect(redactDeveloperText(text)).toBe(text);
    // 只有停止行（第一行代码）被遮，后面的代码原样保留。
    expect(text).toContain(lines[1]);
    assertNoLegacyRegression(input);
  });

  test('generated keys converge within three rounds', () => {
    for (const entry of pemGrammarCases(400, SEED + 3)) {
      const { text, report } = redactDeveloperTextWithReport(entry.input);
      expect(report.fixpointReached, entry.input).toBe(true);
      expect(report.rounds, entry.input).toBeLessThanOrEqual(3);
      expect(redactDeveloperText(text)).toBe(text);
    }
  }, 120_000);
});

describe('review contract: crafted attack inputs through the exact oracle (at least 30)', () => {
  const random = seededRandom(424242);
  const line = (length = 64, lead = ''): string => randomBase64Line(random, length, lead);
  const begin = (label: string): string => pemMarker('BEGIN', label);
  const end = (label: string): string => pemMarker('END', label);
  const END_RSA = pemMarker('END', RSA_KEY);
  const EC_KEY = ['EC', PRIVATE_KEY].join(' ');
  const PGP = ['PGP', PRIVATE_KEY, 'BLOCK'].join(' ');
  const CERTIFICATE = ['CERTI', 'FICATE'].join('');
  const ssh2 = (kind: string): string =>
    ['----', kind, 'SSH2 ENCRYPTED', PRIVATE_KEY, '----'].join(' ');
  const cases: Array<[string, string, string[]]> = [];
  const add = (name: string, input: string, secrets: string[]): void => {
    cases.push([name, input, secrets]);
  };
  {
    const [a, b, c] = [line(64, 'MHcC'), line(), line(36)];
    add(
      'EC key after a dump tail, numbered, no END',
      `12|${begin(EC_KEY)} dump\n13|${a}\n14|${b}\n15|${c}`,
      [a, b, c]
    );
    add(
      'EC key after a dump tail, numbered, with END',
      `12|${begin(EC_KEY)} dump\n13|${a}\n14|${b}\n15|${c}\n16|${end(EC_KEY)}`,
      [a, b, c]
    );
  }
  {
    const [a, b, c] = [line(64, 'MII'), line(), line(20)];
    add(
      'JSON carrier with a long sibling key after the body',
      JSON.stringify({ stdout: `${BEGIN}\n${a}\n${b}\n${c}`, someVeryLongPropertyName: 'v' }),
      [a, b, c]
    );
  }
  {
    const [a, b, c] = [line(64, 'MII'), line(), line()];
    add(
      'body interrupted by a stderr line',
      `${BEGIN_RSA}\n${a}\n[stderr] connection reset\n${b}\n${c}\n${END_RSA}`,
      [a, b, c]
    );
  }
  {
    const [a, b] = [line(64, 'MII'), line()];
    const escapedSlash = (value: string): string => value.replace(/\//g, '\\/');
    const unicodeSlash = (value: string): string => value.replace(/\//g, '\\u002f');
    add('markdown table', `| key |\n|---|\n| ${BEGIN} |\n| ${a} |\n| ${b} |\n| ${END} |`, [a, b]);
    add(
      'ANSI colours',
      `\u001b[32m${BEGIN}\u001b[0m\n\u001b[32m${a}\u001b[0m\n\u001b[32m${b}\u001b[0m`,
      [a, b]
    );
    add('HTML <br> on one line', `<pre>${BEGIN}<br>${a}<br>${b}<br>${END}</pre>`, [a, b]);
    add(
      'PHP-style escaped slashes',
      escapedSlash(JSON.stringify({ k: `${BEGIN}\n${a}\n${b}\n${END}` })),
      [escapedSlash(a), escapedSlash(b)]
    );
    add('unicode-escaped slashes', unicodeSlash(JSON.stringify({ k: `${BEGIN}\n${a}\n${b}` })), [
      unicodeSlash(a),
      unicodeSlash(b),
    ]);
    add(
      'YAML block with NN: prefixes',
      `  10: tls:\n  11:   key: |\n  12:     ${BEGIN}\n  13:     ${a}\n  14:     ${b}`,
      [a, b]
    );
    add('JS template literal', `const pem = \`${BEGIN}\n${a}\n${b}\n${END}\`;`, [a, b]);
    add('shell continuation', `echo "${BEGIN}\\\n${a}\\\n${b}\\\n${END}"`, [a, b]);
    add('Python list with single quotes', `lines = ['${BEGIN}', '${a}', '${b}', '${END}']`, [a, b]);
    add(
      'double JSON with CRLF escapes',
      JSON.stringify({ m: JSON.stringify({ s: `${BEGIN}\r\n${a}\r\n${b}\r\n` }) }),
      [a, b]
    );
    add(
      'cat -n with tabs and CRLF',
      `     1\t${BEGIN}\r\n     2\t${a}\r\n     3\t${b}\r\n     4\t${END}`,
      [a, b]
    );
    add(
      'numbered multi-line JSON array',
      `10|[\n11|  "${BEGIN}",\n12|  "${a}",\n13|  "${b}",\n14|  "${END}"\n15|]`,
      [a, b]
    );
    add('numbered properties continuation', `7|tls.key=${BEGIN}\\\n8|    ${a}\\\n9|    ${b}`, [
      a,
      b,
    ]);
    add('[... N more lines ...] elision', `${BEGIN}\n${a}\n[... 20 more lines ...]\n${b}\n${END}`, [
      a,
      b,
    ]);
    add(
      'GCP service-account JSON',
      JSON.stringify({
        type: 'service_account',
        private_key_id: 'abc',
        private_key: `${BEGIN}\n${a}\n${b}\n${END}\n`,
        client_email: 'x@y.iam.gserviceaccount.com',
      }),
      [a, b]
    );
    add(
      'pretty GCP JSON inside a stdout carrier',
      JSON.stringify({
        stdout: JSON.stringify({ private_key: `${BEGIN}\n${a}\n${b}\n${END}\n` }, null, 2),
      }),
      [a, b]
    );
  }
  {
    const [a, b] = [line(76, 'MII'), line(76)];
    add('76-character lines', `${BEGIN}\n${a}\n${b}`, [a, b]);
  }
  {
    const [a, b, c] = [line(64, 'MII'), line(), line(10)];
    add('headerless JSON array', `["${a}", "${b}", "${c}"]`, [a, b, c]);
    add('headerless Markdown quote', `> ${a}\n> ${b}\n> ${c}`, [a, b, c]);
    add('headerless pytest E prefix', `E   ${a}\nE   ${b}\nE   ${c}`, [a, b, c]);
  }
  {
    const [cert, a, b, c, d] = [line(64, 'MIID'), line(64, 'MII'), line(), line(64, 'MII'), line()];
    add(
      'certificate then key',
      `${begin(CERTIFICATE)}\n${cert}\n${end(CERTIFICATE)}\n${BEGIN}\n${a}\n${b}\n${END}`,
      [a, b]
    );
    add(
      'two keys back to back',
      `${BEGIN}\n${a}\n${b}\n${END}\n${BEGIN_RSA}\n${c}\n${d}\n${END_RSA}`,
      [a, b, c, d]
    );
    add(
      'encrypted key in a removed diff hunk',
      `-${BEGIN_RSA}\n-Proc-Type: 4,ENCRYPTED\n-DEK-Info: AES-128-CBC,0123456789ABCDEF0123456789ABCDEF\n-\n-${a}\n-${b}\n-${END_RSA}`,
      [a, b]
    );
  }
  {
    const [a, b] = [line(70), line(70)];
    add(
      'SSH2 key with a Comment header',
      `${ssh2('BEGIN')}\nComment: "rsa-key-20261022"\n${a}\n${b}\n${ssh2('END')}`,
      [a, b]
    );
  }
  {
    const [a, b] = [line(), line(40)];
    add(
      'PGP block with a Version header and checksum',
      `${begin(PGP)}\nVersion: GnuPG v2\n\n${a}\n${b}\n=AbCd\n${end(PGP)}`,
      [a, b]
    );
  }
  {
    const [a, b, c] = [line(64, 'MII'), line(), line()];
    add('ellipsis in the middle of a body line', `${BEGIN}\n${a.slice(0, 30)}…\n${b}\n${c}`, [
      a.slice(0, 30),
      b,
      c,
    ]);
    add(
      'cut, then code',
      `${BEGIN}\n${a}\n${b}\n${c.slice(0, 12)}... [truncated]\n}\nfunction next() {}`,
      [a, b, c.slice(0, 12)]
    );
  }
  {
    const a = line(64, 'MII');
    add('L-15 with token=', `${BEGIN_RSA}\n${a}\ntoken=SYNTHETICleakA1`, [a, 'SYNTHETICleakA1']);
    add('L-15 with secret:', `${BEGIN_RSA}\n${a}\nsecret: SYNTHETICleakB2`, [a, 'SYNTHETICleakB2']);
    add(
      'DSN tail inside a JSON carrier',
      JSON.stringify({
        stdout: `${BEGIN_RSA}\n${a}\nDATABASE_URL=postgres://u:SYNTHETICpwC3@db/SYNTHETICdbC3`,
      }),
      [a, 'SYNTHETICdbC3', 'SYNTHETICpwC3']
    );
  }

  test('at least 30 crafted inputs', () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
  });

  test.each(cases)('%s', (_name, input, secrets) => {
    expectMasked(input, secrets);
    const { report } = redactDeveloperTextWithReport(input);
    expect(report.fixpointReached).toBe(true);
    expect(report.rounds).toBeLessThanOrEqual(3);
  });
});

describe('PEM grammar generator (carriers x prefixes x truncation positions, design stage 4 item 3)', () => {
  const TOTAL = 6_500;
  const cases = pemGrammarCases(TOTAL, SEED);

  test('the matrix covers every label, carrier, prefix, truncation position and marker', () => {
    const count = (predicate: (entry: (typeof cases)[number]) => boolean): number =>
      cases.filter(predicate).length;
    for (const label of PEM_LABELS) {
      expect(
        count((entry) => entry.dims.label === label.id),
        label.id
      ).toBeGreaterThan(200);
    }
    for (const carrier of PEM_CARRIERS) {
      expect(
        count((entry) => entry.dims.carrier === carrier.id),
        carrier.id
      ).toBeGreaterThan(400);
    }
    for (const prefix of PEM_LINE_PREFIXES) {
      expect(
        count((entry) => entry.dims.prefix === prefix.id),
        prefix.id
      ).toBeGreaterThan(300);
    }
    for (const truncation of PEM_TRUNCATIONS) {
      expect(
        count((entry) => entry.dims.truncation === truncation),
        truncation
      ).toBeGreaterThan(600);
    }
    for (const marker of PEM_TRUNCATION_MARKERS) {
      expect(
        count((entry) => entry.dims.marker === marker),
        marker
      ).toBeGreaterThan(150);
    }
    expect(count((entry) => entry.dims.headerless)).toBeGreaterThan(TOTAL / 7);
    for (const tail of PEM_MARKER_TAILS.filter((value) => value !== '')) {
      expect(
        count((entry) => entry.dims.markerTail === tail),
        tail
      ).toBeGreaterThan(600);
    }
    expect(
      count((entry) => entry.dims.follow === 'database-url' && entry.secrets.length > 0)
    ).toBeGreaterThan(200);
  });

  test('JSON carriers stay valid JSON (keys are carrier structure, never masked)', () => {
    let carriers = 0;
    for (const entry of cases.slice(0, 3_000)) {
      let parsed = true;
      try {
        JSON.parse(entry.input);
      } catch (err: unknown) {
        void err;
        parsed = false;
      }
      if (!parsed) {
        continue;
      }
      carriers++;
      const output = redactDeveloperText(entry.input);
      expect(() => JSON.parse(output), JSON.stringify(entry.dims)).not.toThrow();
    }
    expect(carriers).toBeGreaterThan(500);
  }, 120_000);

  test.each(
    Array.from({ length: 5 }, (_, chunk) => ({ chunk }))
  )('chunk $chunk: no 4-character fragment of a generated private key survives', ({ chunk }) => {
    const size = TOTAL / 5;
    const problems: string[] = [];
    for (const entry of cases.slice(chunk * size, (chunk + 1) * size)) {
      const output = redactDeveloperText(entry.input);
      const leaks = pemLeakedFragments(entry, output, REDACTION_MARKERS);
      if (leaks.length > 0) {
        problems.push(
          `leak ${JSON.stringify(leaks.slice(0, 3))} ${JSON.stringify(entry.dims)}: ${JSON.stringify(entry.input)} -> ${JSON.stringify(output)}`
        );
      }
      if (output.replace(/[^\r\n]/g, '') !== entry.input.replace(/[^\r\n]/g, '')) {
        problems.push(`newline sequence changed: ${JSON.stringify(entry.input)}`);
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120_000);
});
