/**
 * 脱敏阶段 4c：单一 PEM 状态机与无 BEGIN 的私钥正文行（设计 redaction-design-2026-10-19 第 4.4 节“PEM 单一状态机”与
 * T1“无 BEGIN 的 PEM 正文行”、第 4.6 节、第 6 节阶段 4 测试要求 3、8；决定 D3、D8、D10、D13）。
 *
 * 边界：
 * - 与 detectors.ts 的 T1 表一样，只在原文上计算“要遮住的区间与标记”，由 legacyFloor 的检测器挂点与四个历史版本的
 *   追踪重放位置取并集，再统一按位置渲染一次；不在任何别的规则输出上继续匹配（不串接），所以只会多遮（不变量 A）。
 *   HEAD（v3）的 PEM 区间就在底线里：与它取并集是挂点的构造性质，这里不加任何可信度过滤（P4d 在下界上加过滤才漏出
 *   残段，失败模式 L-08）。
 * - 标记沿用封闭词表：全部区间用 [redacted-private-key]（设计 4.6）。区间覆盖一行里的 base64 段（含 JSON 的 \/ 一类
 *   斜杠转义）与段间的普通标点（相邻段合成一个区间，见下“遮蔽区间”），从不覆盖裸换行、转义换行、引号、反斜杠转义、
 *   XML 的 &#13; 与标签名、载体的键、省略标记与已有标记，所以渲染的换行结构与载体合法性都不受影响。
 * - 行号、路径一类前缀（NN|、path:N:）落在正文行上时按“该行全部 base64 段都遮”一并遮住（D8：本包只保证正文被遮，
 *   代理字节的还原由 4f 做）。
 * - 对所有来源生效（T1），不能按来源收窄（不变量 A）。
 *
 * 状态机（每个私钥标签的 BEGIN 标记之后，到下一个 BEGIN / END 标记为止；逻辑行见下）：
 * - 正文态：一行里只要有长度不少于 bodySegmentMin（16）的 base64 段就是正文行，该行全部 base64 段都遮，不论长短。
 *   BEGIN 标记同一行的剩余部分（标记尾）算第一行：有长段时是正文行（换行被换成空白的单行正文）；只有短段时
 *   （工具追加的 dump、header、日志后缀）也遮，但不当作停止行，正文从下一行照常扫描；没有 base64 段、又不只是载体
 *   标点时（源码里的 /;、');）是停止行。
 * - 省略标记透明：... [N lines omitted] ...、…、[truncated]、(output truncated) 一类标记不算 base64 段；只剩省略标记
 *   与载体标点的行跳过，带省略标记的行（行中截断）其 base64 段都遮且继续扫描，不当作停止行。
 * - 只含载体标点的行（引号、逗号、+、.、\ 续行、#、*、>、-、//、空白）跳过：字符串拼接与数组逐项的“去掉载体后的正文”。
 *   RFC 1421 / OpenPGP 头行（Proc-Type:、DEK-Info: …）跳过（有长段时仍按正文行遮）。
 * - 第一条非正文行是停止行，它上面的 base64 段也遮（所以 L-15 的“吞键露值”在并集下不会出现：值由底线遮住，键的
 *   残段由这里遮住，紧贴的级联触发前缀由挂点保留）。
 * - 停止后做一次间隙续扫：只在区间以私钥 END 结束（BEGIN 块要求同标签）、且 END 在停止行之后 gapLineWindow（K）行
 *   以内时进行，遇到长度不少于 gapSegmentMin（32）、且含数字或 +、/ 的 base64 段，就把该行当正文行遮住并回到正文态
 *   （行中被别的输出打断后，正文的其余行与短尾行一并遮住）。END 不在 K 行内或区间不以 END 结束时不续扫，记诊断。
 * - 无 BEGIN 的正文块：连续两行（之间只允许载体行）各有一个恰好 headerlessLineLength（64）字符的 base64 段、且第一行
 *   的这一段以 headerlessLead（MII）开头时，从第一行起按正文态处理（停止行与间隙续扫同上，END 可以是任一私钥标签）。
 *   diff 的 + 前缀紧贴正文时不计入这 64 个字符。
 *
 * 逻辑行：裸换行（CRLF 合一）、转义换行（\n、\r、\r\n，任意层反斜杠）、XML 的 &#13; / &#10;（与紧随的换行合一）、JSON
 * 数组的“引号 , 引号”项界都断行。base64 段是 [A-Za-z0-9+/=] 的极大串，另把 \/ 与 \u002f、\u002b、\u003d（任意层
 * 反斜杠）当作段内字符（按解码后的一个字符计长）；= 后面紧跟非 = 的 base64 字符时是赋值号不是填充，断段；不含字母
 * 数字的串（//、+、==）是载体标点不是段；已有的完整标记（[redacted…]）不是段，也不是载体。载体的键（引号里的短串
 * 隔着空白紧跟冒号：JSON 与 Python 字典的键，含转义引号的多层载体）与 XML 标签名是载体结构，不算段、不遮：遮住
 * JSON 键会让历史版本把标记（含 private-key）当成敏感键，整段值在不动点后续轮里坍成一个标记。
 *
 * 遮蔽区间：一行要遮时，相邻段之间只隔着普通标点或空白就合成一个区间，遇到引号、反斜杠转义、载体键、标签名、省略
 * 标记或已有标记就断开。整行本来就要改写，合并不增加改写行（误伤棘轮按行计），却免得长行（压缩代码、长日志行）
 * 里每个短段各写一个标记、输出膨胀数倍后不动点轮在膨胀的文本上重跑四个冻结版本（D13）。
 *
 * 不动点：后续轮的原文里，上一轮遮住的行只剩标记与标点，不再是正文行；“...” 紧跟标记时不算省略标记（否则 ...args
 * 的 args 被遮之后，停止行会被改判为“继续扫描”，逐轮多遮一行），所以后续轮的扫描不会越过第一轮遮住的行（PEM
 * 生成器与代码样本上两到三轮收敛，由测试钉住；轮数上限与 fixpoint-cap 诊断仍由 legacyFloor 兜底）。RFC 1421 头块之后
 * 的分隔空行（带行前缀时只剩前缀）不当作停止行。
 *
 * 常数（16、32、K、64、MII）写在规则数据 PEM_LIMITS 里；规则表 PEM_RULES 的每条规则带正反例（运行时按片段拼接的
 * 合成值，源码里不出现完整的标记或正文行，宿主投影与见证闸门扫描本文件时不会命中），由 validatePemRules 逐条检查，
 * test/redaction-pem.test.ts 在 CI 里强制执行，另有 PEM 专项生成器（test/fixtures/redaction-catalog/pemGrammar.ts）。
 *
 * 诊断（只计数，不含正文；经 sink 交给 legacyFloor 写进 FloorReport）：预过滤短路（全文没有 BEGIN / MII，整条规则
 * 没有运行）、带省略标记的行按截断形态继续扫描（truncated）、无 BEGIN 的候选第二行不符被否决、BEGIN 之后没有遮住
 * 任何内容（源码里只提到标记）、停止后区间不以私钥 END 结束而不续扫（rejected）、END 超出 K 行而不续扫
 * （window-exceeded）、要遮的行里按载体结构原样保留了载体键或 XML 标签名（carrier-quote）。各规则的区间个数由
 * legacyFloor 按规则 id 计入 detectorHits。
 *
 * 性能（D13）：全文先做两次 indexOf 预过滤，都不命中时直接返回；否则一遍正则找出全部 BEGIN / END 标记，从第一个私钥
 * BEGIN 或第一个 MII 所在的物理行起向前扫描。每条逻辑行在一个区间里只被逐行扫描一次：间隙续扫的窗口判定从停止行
 * 之后向前看至多 K + 1 行，这些行放进逐行游标（LineCursor）的队列，主扫描与窗口内的续扫按起点复用，不重扫；下一个
 * 停止行只接着上次向前看到的位置继续（单物理行载体里无 BEGIN 块反复停止、私钥 END 远在 K 行之外时，总的前瞻仍是
 * 一遍）；逐行之前先看裸换行（BareNewlineLookahead）：到 END 之间的裸换行多于 K 个时直接判超窗（精确），每个裸换行
 * 在全文里只被 indexOf 找到一次，不按停止行或区间重复，也不越过已找到的位置重找；区间不以私钥 END 结束时不前瞻。
 * 闲置态直接跳到下一个标记或下一个 MII 所在行（每个 MII 所在物理行的起点只
 * 向后找一次）。省略标记、载体键、标签名的窗口都有界（至多 80 / 32 / 64 个字符），段内连续 base64 字符与不是省略
 * 标记的点串各一次读完，载体键之后的空白串、反斜杠串只属于一个引号。所以对任何输入都是线性的；对抗形态（含单物理行
 * 载体里反复停止、END 远在 K 行之外，长点串，MII 之前的大量逻辑行）由 test/redaction-pem-performance.test.ts 钉住。
 * 本模块是纯函数：模块级只有冻结的规则表、常数与无状态（非全局、非粘连）的正则，带位置的匹配与逐行游标每次调用
 * 另建实例。
 */

import {
  ALL_DETECTOR_SOURCES,
  type DetectorSink,
  type DetectorSource,
  type DetectorTier,
} from '../../../../src/agent/utils/redaction/detectors.ts';
import { coreMarkerLengthAt } from '../../../../src/agent/utils/redaction/render.ts';

export const PEM_MARKER = '[redacted-private-key]' as const;

export type PemRuleId =
  | 'pem-body'
  | 'pem-marker-tail'
  | 'pem-elided-line'
  | 'pem-stop-line'
  | 'pem-gap-rescan'
  | 'pem-headerless-body';

/**
 * 带预过滤的入口规则：全文没有 BEGIN（或没有私钥标签的 BEGIN 标记）、没有 MII 时整条规则不运行，各记一次
 * prefilter-skip（与 T1 表一样只计数，不进 kinds）。
 */
export const PEM_PREFILTERED_RULES: readonly PemRuleId[] = Object.freeze([
  'pem-body',
  'pem-headerless-body',
]);

/** 状态机给出的一个区间（原文上的 [start, end)），marker 恒为 [redacted-private-key]。 */
export interface PemSpan {
  readonly start: number;
  readonly end: number;
  readonly marker: typeof PEM_MARKER;
  readonly ruleId: PemRuleId;
}

/** 规则数据里的常数（设计：16、32、K 写进规则数据，配专项生成器的正反例）。 */
export interface PemLimits {
  /** 正文态里一行算正文行所需的最短 base64 段（按解码后的字符计）。 */
  readonly bodySegmentMin: number;
  /** 间隙续扫遮蔽所需的最短 base64 段（还必须含数字或 +、/）。 */
  readonly gapSegmentMin: number;
  /** 间隙续扫最多看的逻辑行数 K：私钥 END 必须在停止行之后这么多行以内。 */
  readonly gapLineWindow: number;
  /** 无 BEGIN 正文块里每一整行的 base64 段长度。 */
  readonly headerlessLineLength: number;
  /** 无 BEGIN 正文块的首行开头（PKCS#1 / PKCS#8 的 DER 序列头）。 */
  readonly headerlessLead: string;
}

export const PEM_LIMITS: PemLimits = Object.freeze({
  bodySegmentMin: 16,
  gapSegmentMin: 32,
  gapLineWindow: 128,
  headerlessLineLength: 64,
  headerlessLead: 'MII',
});

export interface PemExample {
  /** 完整输入（合成值）。 */
  readonly text: string;
  /** 必须被本规则的区间完整覆盖的秘密；完整门面输出里不得出现其任何不短于 4 字符的片段。 */
  readonly secrets: readonly string[];
}

export interface PemNegativeExample {
  /** 完整输入（合成值）。 */
  readonly text: string;
  /** 不得被状态机的任何区间触到的片段（整段反例写成 [text]）。 */
  readonly kept: readonly string[];
}

export interface PemRule {
  readonly id: PemRuleId;
  readonly tier: DetectorTier;
  readonly sources: readonly DetectorSource[];
  readonly marker: typeof PEM_MARKER;
  /** 本规则用到的常数（PEM_LIMITS 的键）；正反例落在这些常数的两侧。 */
  readonly limits: readonly (keyof PemLimits)[];
  readonly examples: readonly [PemExample, ...PemExample[]];
  readonly negativeExamples: readonly [PemNegativeExample, ...PemNegativeExample[]];
}

// =============================================================================================
// 规则数据：正反例全部在运行时按片段拼接（合成值，SYNTHETIC 字母表）
// =============================================================================================

const DASHES = '-'.repeat(5);
const PRIVATE_KEY_LABEL = ['PRIVATE', 'KEY'].join(' ');
const RSA_LABEL = ['RSA', PRIVATE_KEY_LABEL].join(' ');

function marker(kind: 'BEGIN' | 'END', label: string): string {
  return [DASHES, kind, ' ', label, DASHES].join('');
}

/**
 * 确定性的合成 base64 段：以 SYNTHETIC 开头（lead 在它之前，例如 MII），其余是按 salt 生成的伪随机 base64 字符，
 * 末尾补一个数字与 + /（真实私钥正文的形态）。不同 salt 的随机部分互不相同，正反例互不干扰。
 */
function syntheticBase64(length: number, salt: number, lead = ''): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let state = Math.imul(salt + 1, 0x9e3779b1) >>> 0;
  let out = `${lead}SYNTHETIC`;
  while (out.length < length - 3) {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    out += alphabet[((value ^ (value >>> 14)) >>> 0) % alphabet.length];
  }
  return `${out}7+/`.slice(0, length);
}

/** 只含字母（不含数字与 +、/）的合成段：间隙续扫的反例。 */
function syntheticLetters(length: number): string {
  return 'SYNTHETICletters'.repeat(Math.ceil(length / 16)).slice(0, length);
}

const BODY_A = syntheticBase64(64, 1, 'MII');
const BODY_B = syntheticBase64(64, 2);
const BODY_C = syntheticBase64(64, 3);
const BEGIN_PK = marker('BEGIN', PRIVATE_KEY_LABEL);
const END_PK = marker('END', PRIVATE_KEY_LABEL);
const BEGIN_RSA = marker('BEGIN', RSA_LABEL);
const END_RSA = marker('END', RSA_LABEL);
const BODY_15 = syntheticBase64(15, 4);
const BODY_16 = syntheticBase64(16, 5);
const GAP_31 = syntheticBase64(31, 6);
const GAP_32 = syntheticBase64(32, 7);
const NOISE = 'WARN stream interrupted: retrying';
/** K 行省略之后再接 END（用于 K 的两侧）。 */
const fillerLines = (count: number): string =>
  Array.from({ length: count }, (_, index) => `note ${index}`).join('\n');

export const PEM_RULES: readonly PemRule[] = Object.freeze([
  {
    id: 'pem-body',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: ['bodySegmentMin'],
    examples: [
      // 正文行带行号前缀：四个历史版本都漏（L07e），行号一并遮住（D8）。
      {
        text: `11|${BEGIN_PK}\n12|${BODY_A}\n13|${BODY_B}\n14|${END_PK}`,
        secrets: [BODY_A, BODY_B],
      },
      // grep -n 的 path:N: 前缀（L07f）。
      { text: `key.pem:1:${BEGIN_PK}\nkey.pem:2:${BODY_A}`, secrets: [BODY_A] },
      // 正文态下长度恰好 16 的段就是正文行（bodySegmentMin 的下侧），后续行照常扫描。
      { text: `${BEGIN_PK}\n${BODY_16}\n${BODY_B}`, secrets: [BODY_16, BODY_B] },
      // JSON 数组逐项（L09b），正文里的 \/ 转义算段内字符。
      {
        text: `["${BEGIN_PK}", "${BODY_A}", "${BODY_B.replace(/\//g, '\\/')}", "${END_PK}"]`,
        secrets: [BODY_A, BODY_B.replace(/\//g, '\\/')],
      },
    ],
    negativeExamples: [
      // 只提到标记的源码：BEGIN 后面是代码，停止行上没有 base64 段。
      { text: `const PEM_RE = /${BEGIN_PK}/;\nreturn x;`, kept: ['return x'] },
      // END 之后的内容不属于私钥块。
      {
        text: `${BEGIN_PK}\n${BODY_A}\n${END_PK}\nhostname: db.internal`,
        kept: ['hostname', 'internal'],
      },
    ],
  },
  {
    id: 'pem-marker-tail',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: ['bodySegmentMin'],
    examples: [
      // BEGIN 标记后接工具追加的短尾、正文行带行前缀、没有 END（L08c 的带前缀变体）：短尾也遮，正文照常扫描。
      {
        text: `12|${BEGIN_RSA} dump\n13|${BODY_B}\n14|${BODY_C}`,
        secrets: ['dump'],
      },
    ],
    negativeExamples: [
      // 没有 base64 段的标记尾仍是停止行：下一行代码不遮。
      {
        text: `const RE = /${BEGIN_PK}/;\nexport const answer = 42;`,
        kept: ['export const answer'],
      },
    ],
  },
  {
    id: 'pem-elided-line',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: [],
    examples: [
      // 行中截断接省略标记：该行的短残段也遮，并继续扫描下一行正文。
      {
        text: `${BEGIN_RSA}\n${BODY_A.slice(0, 10)}… [truncated]\n${BODY_B}`,
        secrets: [BODY_A.slice(0, 10)],
      },
      { text: `${BEGIN_PK}\n${BODY_A}\nINFO SYNTHfrag12...`, secrets: ['SYNTHfrag12', 'INFO'] },
    ],
    negativeExamples: [
      // 省略标记本身不是 base64 段，不遮。
      {
        text: `${BEGIN_PK}\n${BODY_A}\n... [120 lines omitted] ...\n${BODY_B}\n${END_PK}`,
        kept: ['lines omitted'],
      },
    ],
  },
  {
    id: 'pem-stop-line',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: ['bodySegmentMin'],
    examples: [
      // 截断 PEM 后接 DATABASE_URL：停止行上的 DSN 尾段（四个历史版本都漏）。
      {
        text: `${BEGIN_RSA}\n${BODY_A}\nDATABASE_URL=postgres://app:SYNTHETICpw@db.example.com/SYNTHETICdb`,
        secrets: ['SYNTHETICdb', 'SYNTHETICpw', 'DATABASE'],
      },
      // 停止行上的短残段（长度 15，bodySegmentMin 的上侧）也遮。
      { text: `${BEGIN_PK}\n${BODY_A}\n${BODY_15}`, secrets: [BODY_15] },
    ],
    negativeExamples: [
      // 停止行之后的行不再属于正文（没有 END，不续扫）。
      {
        text: `${BEGIN_PK}\n${BODY_A}\nfoo();\nexport const answer = 42;`,
        kept: ['export const answer'],
      },
    ],
  },
  {
    id: 'pem-gap-rescan',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: ['gapSegmentMin', 'gapLineWindow'],
    examples: [
      // 正文被一行别的输出打断，END 在 K 行内：含数字的长段被续扫遮住，并回到正文态（其后的正文与短尾行照常遮住，
      // 规则 id 分别是 pem-body 与 pem-stop-line，门面层的检查覆盖它们）。
      {
        text: `${BEGIN_RSA}\n${BODY_A}\n${NOISE}\n${BODY_B}\n${BODY_C}\nSYNTHtail==\n${END_RSA}`,
        secrets: [BODY_B],
      },
      // 长度恰好 32、含数字（gapSegmentMin 的下侧）。
      { text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${GAP_32}\n${END_PK}`, secrets: [GAP_32] },
      // 停止行与 END 之间恰好 K 行（gapLineWindow 的下侧）。
      {
        text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${fillerLines(PEM_LIMITS.gapLineWindow - 1)}\n${BODY_C}\n${END_PK}`,
        secrets: [BODY_C],
      },
    ],
    negativeExamples: [
      // 长度 31 的段不续扫（gapSegmentMin 的上侧）。
      { text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${GAP_31}\n${END_PK}`, kept: [GAP_31] },
      // 不含数字与 +、/ 的长段不续扫。
      {
        text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${syntheticLetters(40)}\n${END_PK}`,
        kept: [syntheticLetters(40)],
      },
      // 停止行与 END 之间有 K + 1 行（gapLineWindow 的上侧）：不续扫。
      {
        text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${fillerLines(PEM_LIMITS.gapLineWindow)}\n${BODY_C}\n${END_PK}`,
        kept: [BODY_C],
      },
      // 区间不以 END 结束：不续扫。
      { text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${BODY_C}`, kept: [BODY_C] },
      // END 标签不同：不续扫。
      { text: `${BEGIN_PK}\n${BODY_A}\n${NOISE}\n${BODY_C}\n${END_RSA}`, kept: [BODY_C] },
    ],
  },
  {
    id: 'pem-headerless-body',
    tier: 'T1',
    sources: ALL_DETECTOR_SOURCES,
    marker: PEM_MARKER,
    limits: ['headerlessLineLength', 'headerlessLead'],
    examples: [
      { text: `${BODY_A}\n${BODY_B}`, secrets: [BODY_A, BODY_B] },
      { text: `21|${BODY_A}\n22|${BODY_B}`, secrets: [BODY_A, BODY_B] },
      { text: `+${BODY_A}\n+${BODY_B}`, secrets: [BODY_A, BODY_B] },
    ],
    negativeExamples: [
      // 单独一行不算块（连续多行）。
      { text: `der: ${BODY_A}\nnext: value`, kept: [BODY_A] },
      // 首行不以 MII 开头。
      { text: `${BODY_B}\n${BODY_C}`, kept: [BODY_B, BODY_C] },
      // 首行长度 63（不是整行）。
      { text: `${BODY_A.slice(0, 63)}\n${BODY_B}`, kept: [BODY_A.slice(0, 63), BODY_B] },
      // 第二行长度 63。
      { text: `${BODY_A}\n${BODY_B.slice(0, 63)}`, kept: [BODY_A, BODY_B.slice(0, 63)] },
    ],
  },
] satisfies PemRule[]);

// =============================================================================================
// 逻辑行扫描
// =============================================================================================

const PEM_BOUNDARY_SOURCE = '-{4,5} ?(BEGIN|END) ((?:[A-Z0-9]{1,40} ){0,8}[A-Z0-9]{1,40}) ?-{4,5}';
const PRIVATE_LABEL = /^(?:[A-Z0-9]{1,40} ){0,6}PRIVATE KEY(?: BLOCK)?$/;
/** RFC 1421 / OpenPGP 头行：行首（可带 diff 的 +/- 前缀）或非词字符之后的头名加冒号。 */
const HEADER_LINE =
  /(?:^[-+]?|[^A-Za-z0-9-])(?:Proc-Type|DEK-Info|Version|Comment|Hash|Charset|MessageID):/;
/** 方括号 / 圆括号省略标记的内文关键字。 */
const ELISION_WORD = /truncat|omit|elid|snip|skipp|more\b/i;
/** 方括号 / 圆括号省略标记的最长内文：有界窗口，密集的 [ ( 也只让每个位置多看常数个字符。 */
const ELISION_WINDOW = 80;
const ELISION_BRACKET_SOURCE = `\\[[^\\]\\r\\n]{0,${ELISION_WINDOW}}\\]`;
const ELISION_PAREN_SOURCE = `\\([^)\\r\\n]{0,${ELISION_WINDOW}}\\)`;
/**
 * 载体键（引号内）的最长长度：信封的键（stdout、message、content、status）都很短；放宽到一整行正文（64）会让
 * “正文当键”的写法漏掉，所以只到 32。也是有界窗口，密集的引号只让每个位置多看常数个字符。
 */
const QUOTED_KEY_WINDOW = 32;

interface Boundary {
  readonly start: number;
  readonly end: number;
  readonly begin: boolean;
  readonly label: string;
  readonly privateKey: boolean;
}

/** 一条逻辑行（只记分类要用的汇总与遮蔽区间，不保留逐段明细）。 */
interface PemLine {
  readonly start: number;
  /** 下一条逻辑行的起点（断行记号之后；到区间末尾时等于区间末尾）。 */
  readonly next: number;
  /** base64 段（含字母数字）的个数。 */
  readonly segCount: number;
  /**
   * 遮蔽用的合并区间（[start, end] 平铺）：同一行里相邻的段之间只隔着普通标点或空白时合成一段，遇到引号、反斜杠、
   * 载体键、XML 标签名、已有标记或省略标记就断开。整行本来就要改写，合并不增加改写行，却免得长行（压缩代码、
   * 长日志行）里每个短段各写一个标记、输出膨胀数倍后不动点轮在膨胀的文本上重跑四个冻结版本（D13）；引号与转义
   * 单元从不落进区间，载体保持合法。
   */
  readonly runs: readonly number[];
  readonly maxSeg: number;
  readonly has64: boolean;
  readonly has64Lead: boolean;
  readonly gapHit: boolean;
  readonly elided: boolean;
  /** 没有 base64 段，且除省略标记外只有载体标点与空白。 */
  readonly carrierOnly: boolean;
  /** 行里有冒号（RFC 1421 头行判定的必要条件，免得对每一行都切片跑正则）。 */
  readonly hasColon: boolean;
  /** 行里按载体结构跳过（不遮）的载体键与 XML 标签名个数。 */
  readonly carrierSkips: number;
  /**
   * 这一行止于“引号 , 引号”项界，且下一项是载体键（"accessKeyId": 一类兄弟字段）：所在的字符串值到此结束，正文块
   * 也到此结束（下一行是别的字段，不是正文的下一行，也不是停止行）。
   */
  readonly nextIsKey: boolean;
  /** 行内容的结束位置（不含断行记号）。 */
  readonly end: number;
}

function isBase64Code(code: number): boolean {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    code === 43 ||
    code === 47 ||
    code === 61
  );
}

function isAlnumCode(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
}

function isHexCode(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
}

/** 不算 base64 段、也不让一行变成停止行的载体标点（引号、逗号、+、.、\、#、*、>、-、空白）。 */
function isCarrierCode(code: number): boolean {
  return (
    code === 32 ||
    code === 9 ||
    code === 11 ||
    code === 12 ||
    code === 160 ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 34 ||
    code === 39 ||
    code === 96 ||
    code === 44 ||
    code === 46 ||
    code === 92 ||
    code === 35 ||
    code === 42 ||
    code === 62 ||
    code === 45
  );
}

/** \uXXXX 转义（反斜杠之后从 at 开始的 u 加 4 位十六进制）解码出的 base64 字符；不是 / + = 时返回 0。 */
function escapedBase64At(text: string, at: number, limit: number): number {
  if (at + 4 >= limit || text.charCodeAt(at) !== 117) {
    return 0;
  }
  for (let offset = 1; offset <= 4; offset++) {
    if (!isHexCode(text.charCodeAt(at + offset))) {
      return 0;
    }
  }
  const value = Number.parseInt(text.slice(at + 1, at + 5), 16);
  return value === 47 || value === 43 || value === 61 ? value : 0;
}

/** \u 后接 4 位十六进制（任意字符的转义）。 */
function isUnicodeEscapeAt(text: string, at: number, limit: number): boolean {
  if (at + 4 >= limit || text.charCodeAt(at) !== 117) {
    return false;
  }
  for (let offset = 1; offset <= 4; offset++) {
    if (!isHexCode(text.charCodeAt(at + offset))) {
      return false;
    }
  }
  return true;
}

/**
 * 每次调用私有的扫描上下文：带位置的正则实例（粘连匹配会读写 lastIndex，不能放在模块级），以及本次的诊断与区间。
 */
class PemScanner {
  private readonly entity = /&#(?:0*1[03]|[xX]0*[aAdD]);/y;
  private readonly bracket = new RegExp(ELISION_BRACKET_SOURCE, 'y');
  private readonly paren = new RegExp(ELISION_PAREN_SOURCE, 'y');
  private readonly tag = /<\/?[A-Za-z][\w:.-]{0,63}/y;
  private readonly dotRun = /\.+/y;
  private readonly ellipsisRun = /\u2026+/y;
  readonly spans: PemSpan[] = [];

  constructor(
    readonly text: string,
    readonly limits: PemLimits,
    readonly sink: DetectorSink | undefined
  ) {}

  /** at 处的 XML 换行实体长度（&#13;、&#10;、&#xD;、&#xA;）；不是时为 0。 */
  private entityAt(at: number): number {
    this.entity.lastIndex = at;
    const match = this.entity.exec(this.text);
    return match === null ? 0 : match[0].length;
  }

  private isCrEntity(at: number, length: number): boolean {
    const body = this.text.slice(at + 2, at + length - 1).replace(/^[xX]?0*/, '');
    return body === '13' || body.toLowerCase() === 'd';
  }

  /**
   * at 处的点串或省略号串（同一字符的极大串，code 是 . 或 …）的结束位置，不超过 limit。用粘连正则一次读完：长串
   * 上不逐字符循环（D13）。
   */
  private charRunEnd(at: number, limit: number, code: number): number {
    const scanner = code === 46 ? this.dotRun : this.ellipsisRun;
    scanner.lastIndex = at;
    return scanner.test(this.text) ? Math.min(scanner.lastIndex, limit) : at + 1;
  }

  /** 点串或省略号串 [at, end)（charRunEnd 的结果）是不是省略标记。 */
  private isDotElision(at: number, end: number, limit: number, code: number): boolean {
    // 三个以上的点（或省略号）后面紧跟 base64 字符时是展开运算符一类写法（...args），不是省略标记。紧跟已有的
    // 完整标记时同样不算：不动点轮里 ...args 的 args 已换成 [redacted…]，若此时改判为省略标记，这一行会从停止行
    // 变成“继续扫描”，下一轮又多遮一行，逐轮级联到不动点上限（不幂等）。按原文第一轮的判定为准。
    const long = code === 0x2026 || end - at >= 3;
    if (!long) {
      return false;
    }
    if (end >= limit) {
      return true;
    }
    const text = this.text;
    const following = text.charCodeAt(end);
    return !(isBase64Code(following) || (following === 91 && coreMarkerLengthAt(text, end) > 0));
  }

  /** at 处方括号 / 圆括号省略标记的长度（[… truncated …]、(output truncated)）；不是时为 0。 */
  private elisionAt(at: number, limit: number): number {
    const text = this.text;
    const code = text.charCodeAt(at);
    const scanner = code === 91 ? this.bracket : code === 40 ? this.paren : null;
    if (scanner === null) {
      return 0;
    }
    scanner.lastIndex = at;
    const match = scanner.exec(text);
    if (match === null || match.index + match[0].length > limit) {
      return 0;
    }
    return ELISION_WORD.test(match[0]) ? match[0].length : 0;
  }

  /**
   * 从 from 起扫描一条逻辑行，到断行记号或 limit（下一个 BEGIN / END 标记的起点或文本末尾）为止。
   * 断行：裸换行（CRLF 合一）、转义换行（\n、\r、\r\n，任意层反斜杠）、XML 换行实体（&#13; 与紧随的换行合一）、
   * 数组项界（引号 [空白] , [空白] 引号，引号前可带反斜杠）。
   */
  scanLine(from: number, limit: number): PemLine {
    const text = this.text;
    const { headerlessLineLength, headerlessLead, gapSegmentMin } = this.limits;
    let segCount = 0;
    const runs: number[] = [];
    let runStart = -1;
    let runEnd = -1;
    let maxSeg = 0;
    let has64 = false;
    let has64Lead = false;
    let gapHit = false;
    let elided = false;
    let nonCarrier = false;
    let hasColon = false;
    let carrierSkips = 0;
    let segStart = -1;
    let segLen = 0;
    let segAlnum = false;
    let segDigitish = false;
    let segLeadPlus = 0;
    let segPlusRun = true;
    /** 合并区间的断点：引号、反斜杠、载体键、标签名、已有标记、省略标记不进遮蔽区间。 */
    const barrier = (): void => {
      if (runStart >= 0) {
        runs.push(runStart, runEnd);
        runStart = -1;
        runEnd = -1;
      }
    };
    const flush = (at: number): void => {
      if (segStart < 0) {
        return;
      }
      if (segAlnum) {
        segCount++;
        if (runStart < 0) {
          runStart = segStart;
        }
        runEnd = at;
        if (segLen > maxSeg) {
          maxSeg = segLen;
        }
        // diff 的 + 前缀紧贴正文时不计入整行长度：段首的 + 串里，超出整行长度的那几个算前缀（正文本身也可能以 +
        // 开头，所以不是把 + 全部剥掉）。
        const extra = segLen - headerlessLineLength;
        if (extra >= 0 && extra <= segLeadPlus) {
          has64 = true;
          if (text.startsWith(headerlessLead, segStart + extra)) {
            has64Lead = true;
          }
        }
        if (segLen >= gapSegmentMin && segDigitish) {
          gapHit = true;
        }
      }
      // 不含字母数字的串（//、+、==）是载体标点，不是段。
      segStart = -1;
      segLen = 0;
      segAlnum = false;
      segDigitish = false;
      segLeadPlus = 0;
      segPlusRun = true;
    };
    const addChar = (at: number, decoded: number): void => {
      if (segStart < 0) {
        segStart = at;
      }
      segLen++;
      if (isAlnumCode(decoded)) {
        segAlnum = true;
      }
      if ((decoded >= 48 && decoded <= 57) || decoded === 43 || decoded === 47) {
        segDigitish = true;
      }
      if (segPlusRun && decoded === 43) {
        segLeadPlus++;
      } else {
        segPlusRun = false;
      }
    };
    const done = (end: number, next: number, nextIsKey = false): PemLine => {
      flush(end);
      barrier();
      return {
        start: from,
        nextIsKey,
        end,
        next,
        segCount,
        runs,
        maxSeg,
        has64,
        has64Lead,
        gapHit,
        elided,
        carrierOnly: segCount === 0 && !nonCarrier,
        hasColon,
        carrierSkips,
      };
    };
    let at = from;
    while (at < limit) {
      const code = text.charCodeAt(at);
      if (code === 10) {
        return done(at, at + 1);
      }
      if (code === 13) {
        return done(at, at + 1 < limit && text.charCodeAt(at + 1) === 10 ? at + 2 : at + 1);
      }
      if (code === 92) {
        let run = at;
        while (run < limit && text.charCodeAt(run) === 92) {
          run++;
        }
        const after = run < limit ? text.charCodeAt(run) : -1;
        if (after === 110 || after === 114) {
          // 转义换行（任意层反斜杠）：断行；\r 之后紧跟的转义 \n 合成一个换行。
          let next = run + 1;
          if (after === 114) {
            let more = next;
            while (more < limit && text.charCodeAt(more) === 92) {
              more++;
            }
            if (more > next && more < limit && text.charCodeAt(more) === 110) {
              next = more + 1;
            }
          }
          return done(at, next);
        }
        if (after === 47) {
          // JSON 的斜杠转义：正文里的 /，整个转义单元算段内一个字符（遮蔽时连反斜杠一起遮，载体保持合法）。
          addChar(at, 47);
          at = run + 1;
          continue;
        }
        const decoded = after === 117 ? escapedBase64At(text, run, limit) : 0;
        if (decoded !== 0) {
          addChar(at, decoded);
          at = run + 5;
          continue;
        }
        flush(at);
        barrier();
        if (after === 117 && isUnicodeEscapeAt(text, run, limit)) {
          // 其他字符的 \u 转义是内容，不是 base64 段。
          nonCarrier = true;
          at = run + 5;
          continue;
        }
        if (after === 116) {
          at = run + 1;
          continue;
        }
        if (after === 34 || after === 39) {
          const keyEnd = this.quotedKeyEnd(run, limit);
          if (keyEnd >= 0) {
            // 载体的键（\"stdout\": 一类转义引号里的 JSON 键）：载体结构，不是正文段，不遮也不计长。
            carrierSkips++;
            at = keyEnd;
            continue;
          }
          const boundary = this.itemBoundaryEnd(run, limit);
          if (boundary >= 0) {
            return done(at, boundary, this.quotedKeyEnd(boundary, limit) >= 0);
          }
          at = run + 1;
          continue;
        }
        // 续行反斜杠或其他转义：反斜杠串本身是载体，其后的字符照常处理。
        at = run;
        continue;
      }
      if (code === 34 || code === 39 || code === 96) {
        flush(at);
        barrier();
        const keyEnd = code === 96 ? -1 : this.quotedKeyEnd(at, limit);
        if (keyEnd >= 0) {
          // 载体的键（"stdout": 、'key': ）：去掉载体后的正文不含它，不遮也不计长。遮住 JSON 键会让历史版本把
          // 标记（含 private-key）当成敏感键，整段值在后续轮里坍成一个标记。
          carrierSkips++;
          at = keyEnd;
          continue;
        }
        const boundary = code === 96 ? -1 : this.itemBoundaryEnd(at, limit);
        if (boundary >= 0) {
          return done(at, boundary, this.quotedKeyEnd(boundary, limit) >= 0);
        }
        at++;
        continue;
      }
      if (code === 60) {
        const tagEnd = this.tagNameEnd(at, limit);
        if (tagEnd > at) {
          // XML 标签名（<Key>、</Key>）：载体结构，不是正文段。
          flush(at);
          barrier();
          carrierSkips++;
          nonCarrier = true;
          at = tagEnd;
          continue;
        }
      }
      if (code === 38) {
        const length = this.entityAt(at);
        if (length > 0 && at + length <= limit) {
          let next = at + length;
          if (this.isCrEntity(at, length)) {
            // &#13; 紧随的换行（裸 \n、\r\n 或 &#10;）与它合成一个断行。
            if (next < limit && text.charCodeAt(next) === 10) {
              next++;
            } else if (
              next + 1 < limit &&
              text.charCodeAt(next) === 13 &&
              text.charCodeAt(next + 1) === 10
            ) {
              next += 2;
            } else {
              const lf = this.entityAt(next);
              if (lf > 0 && next + lf <= limit && !this.isCrEntity(next, lf)) {
                next += lf;
              }
            }
          }
          return done(at, next);
        }
        flush(at);
        nonCarrier = true;
        at++;
        continue;
      }
      if (code === 61 && at + 1 < limit) {
        const following = text.charCodeAt(at + 1);
        if (isBase64Code(following) && following !== 61) {
          // = 后面紧跟非 = 的 base64 字符：赋值号，不是填充（填充只在段尾），断段。
          flush(at);
          at++;
          continue;
        }
      }
      if (isBase64Code(code)) {
        if (code === 61) {
          addChar(at, code);
          at++;
          continue;
        }
        // 段内的连续 base64 字符（不含 =）一次读完：长行（压缩代码、展平的正文）上不逐字符调用闭包。
        if (segStart < 0) {
          segStart = at;
        }
        let cursor = at;
        while (cursor < limit) {
          const current = text.charCodeAt(cursor);
          if (current === 61 || !isBase64Code(current)) {
            break;
          }
          segLen++;
          if (current === 43 || current === 47 || (current >= 48 && current <= 57)) {
            segDigitish = true;
          }
          if (current !== 43 && current !== 47) {
            segAlnum = true;
          }
          if (segPlusRun) {
            if (current === 43) {
              segLeadPlus++;
            } else {
              segPlusRun = false;
            }
          }
          cursor++;
        }
        at = cursor;
        continue;
      }
      if (code === 46 || code === 0x2026) {
        // 点串 / 省略号串整串一次处理：是省略标记（...、…）时断开遮蔽区间并记截断形态；不是时（展开运算符 ...args、
        // 两个点、紧跟已有标记）按载体标点跳过整串。与逐字符处理的结果相同——串的每个后缀更短、后面紧跟的字符相同，
        // 同样不是省略标记，逐字符时每个字符也只做 flush 与载体判定；逐字符处理却会在每个位置重扫到串尾，长串上是
        // 平方级（D13）。
        const end = this.charRunEnd(at, limit, code);
        flush(at);
        if (this.isDotElision(at, end, limit, code)) {
          barrier();
          elided = true;
        } else if (!isCarrierCode(code)) {
          nonCarrier = true;
        }
        at = end;
        continue;
      }
      if (code === 91 || code === 40) {
        const length = this.elisionAt(at, limit);
        if (length > 0) {
          flush(at);
          barrier();
          elided = true;
          at += length;
          continue;
        }
      }
      if (code === 91) {
        const length = coreMarkerLengthAt(text, at);
        if (length > 0 && at + length <= limit) {
          // 已有的完整标记（例如不动点轮里上一轮写出的）：不是段，也不是载体。
          flush(at);
          barrier();
          nonCarrier = true;
          at += length;
          continue;
        }
      }
      flush(at);
      if (code === 58) {
        hasColon = true;
      }
      if (!isCarrierCode(code)) {
        nonCarrier = true;
      }
      at++;
    }
    return done(limit, limit);
  }

  /**
   * quote 处（可带前导反斜杠串）开始的引号串是不是载体的键：引号内是不含引号、反斜杠与换行的短串（至多
   * QUOTED_KEY_WINDOW 个字符），闭引号（同样可带反斜杠串）之后隔着空白紧跟冒号。是则返回闭引号之后的位置，否则 -1。
   */
  private quotedKeyEnd(quote: number, limit: number): number {
    const text = this.text;
    let at = quote;
    while (at < limit && text.charCodeAt(at) === 92) {
      at++;
    }
    const open = text.charCodeAt(at);
    if (open !== 34 && open !== 39) {
      return -1;
    }
    at++;
    const contentStart = at;
    while (at < limit && at - contentStart <= QUOTED_KEY_WINDOW) {
      const code = text.charCodeAt(at);
      if (code === 92 || code === open) {
        break;
      }
      if (code === 10 || code === 13 || code === 34 || code === 39) {
        return -1;
      }
      at++;
    }
    if (at === contentStart || at >= limit || at - contentStart > QUOTED_KEY_WINDOW) {
      return -1;
    }
    while (at < limit && text.charCodeAt(at) === 92) {
      at++;
    }
    if (at >= limit || text.charCodeAt(at) !== open) {
      return -1;
    }
    const close = at + 1;
    at = close;
    while (at < limit && (text.charCodeAt(at) === 32 || text.charCodeAt(at) === 9)) {
      at++;
    }
    return at < limit && text.charCodeAt(at) === 58 ? close : -1;
  }

  /** at 处（<）的 XML 标签名结束位置；不是标签时返回 at。 */
  private tagNameEnd(at: number, limit: number): number {
    this.tag.lastIndex = at;
    const match = this.tag.exec(this.text);
    if (match === null || at + match[0].length > limit) {
      return at;
    }
    return at + match[0].length;
  }

  /**
   * quote 处（可带前导反斜杠串，quote 指向其中第一个字符）的引号之后是否是数组项界“, 引号”：是则返回下一项开引号
   * （含其前导反斜杠）的位置，否则 -1。只看同一行内的空白，窗口有界于行内空白串的长度。
   */
  private itemBoundaryEnd(quote: number, limit: number): number {
    const text = this.text;
    let at = quote;
    while (at < limit && text.charCodeAt(at) === 92) {
      at++;
    }
    at++;
    while (at < limit && (text.charCodeAt(at) === 32 || text.charCodeAt(at) === 9)) {
      at++;
    }
    if (at >= limit || text.charCodeAt(at) !== 44) {
      return -1;
    }
    at++;
    while (at < limit && (text.charCodeAt(at) === 32 || text.charCodeAt(at) === 9)) {
      at++;
    }
    const open = at;
    while (at < limit && text.charCodeAt(at) === 92) {
      at++;
    }
    if (at < limit && (text.charCodeAt(at) === 34 || text.charCodeAt(at) === 39)) {
      return open;
    }
    return -1;
  }

  /** 遮住一行的全部 base64 段（按合并区间，见 PemLine.runs）。 */
  mask(line: PemLine, ruleId: PemRuleId): void {
    if (line.carrierSkips > 0) {
      // 要遮的行里有载体键或 XML 标签名：按载体结构原样保留（跳过），计数（只含规则 id 与事件种类）。
      this.sink?.event('carrier-quote', ruleId);
    }
    const runs = line.runs;
    for (let index = 0; index < runs.length; index += 2) {
      const start = runs[index] ?? 0;
      const end = runs[index + 1] ?? 0;
      if (end > start) {
        this.spans.push({ start, end, marker: PEM_MARKER, ruleId });
      }
    }
  }

  maskGapSegments(line: PemLine): void {
    // 续扫命中的行按正文行处理：该行全部 base64 段都遮。
    this.mask(line, 'pem-gap-rescan');
  }

  event(
    kind: 'rejected' | 'truncated' | 'window-exceeded' | 'prefilter-skip' | 'carrier-quote',
    ruleId: PemRuleId
  ): void {
    this.sink?.event(kind, ruleId);
  }
}

function findBoundaries(text: string): Boundary[] {
  const boundaries: Boundary[] = [];
  if (!text.includes('----')) {
    return boundaries;
  }
  const scanner = new RegExp(PEM_BOUNDARY_SOURCE, 'g');
  for (let match = scanner.exec(text); match !== null; match = scanner.exec(text)) {
    const label = match[2] ?? '';
    boundaries.push({
      start: match.index,
      end: match.index + match[0].length,
      begin: match[1] === 'BEGIN',
      label,
      privateKey: PRIVATE_LABEL.test(label),
    });
  }
  return boundaries;
}

/** 正文块：BEGIN 块带标签（间隙续扫要求同标签 END），无 BEGIN 块的标签为 null（任一私钥 END 都可以）。 */
interface Block {
  readonly label: string | null;
  readonly bodyRule: PemRuleId;
  masked: boolean;
  /** 上一行是 RFC 1421 头行：头块与正文之间的分隔空行（带行前缀时只剩前缀）不当作停止行。 */
  afterHeader: boolean;
  /** 下一行是 BEGIN 标记同一行的剩余部分（标记尾）。 */
  markerTail: boolean;
}

/** 区间 [from, limit) 以哪个标记结束（null 表示文本末尾）。 */
function closesWithEnd(block: Block, closing: Boundary | null): boolean {
  if (closing === null || closing.begin || !closing.privateKey) {
    return false;
  }
  return block.label === null || block.label === closing.label;
}

/**
 * PEM 状态机检测入口（legacyFloor 默认检测器表 DEFAULT_FLOOR_DETECTORS 在 T1 表之后挂上它，门面与台账入口都经过它）：
 * 在原文上返回要遮住的区间。区间可能与底线或别的检测器重叠，由 legacyFloor 取并集。纯函数；sink 只接收计数事件。
 */
export function detectPemSpans(text: string, sink?: DetectorSink): PemSpan[] {
  return scanPem(text, PEM_LIMITS, sink);
}

/** 同 detectPemSpans，常数可替换（只供测试在常数两侧构造正反例）。 */
export function scanPem(text: string, limits: PemLimits, sink?: DetectorSink): PemSpan[] {
  const firstBegin = text.indexOf('BEGIN');
  const firstLead = text.indexOf(limits.headerlessLead);
  if (firstBegin < 0) {
    sink?.event('prefilter-skip', 'pem-body');
  }
  if (firstLead < 0) {
    sink?.event('prefilter-skip', 'pem-headerless-body');
  }
  if (firstBegin < 0 && firstLead < 0) {
    return [];
  }
  // 无 BEGIN 块也要知道后面的 END（间隙续扫的边界），所以两条规则任一可能运行时都找一遍标记。
  const boundaries = findBoundaries(text);
  const firstPrivate = boundaries.find((boundary) => boundary.begin && boundary.privateKey);
  if (firstBegin >= 0 && firstPrivate === undefined) {
    // 有 BEGIN 字样但没有私钥标签的 BEGIN 标记：BEGIN 规则精确跳过（与预过滤同义）。
    sink?.event('prefilter-skip', 'pem-body');
  }
  if (firstPrivate === undefined && firstLead < 0) {
    return [];
  }
  const scanner = new PemScanner(text, limits, sink);
  let start = text.length;
  if (firstPrivate !== undefined) {
    start = firstPrivate.start;
  }
  if (firstLead >= 0) {
    start = Math.min(start, physicalLineStart(text, firstLead, 0));
  }
  runMachine(scanner, boundaries, start);
  return scanner.spans;
}

/** at 所在物理行的起点，但不早于 floor（向后扫描在 floor 处停下，保证总开销线性）。 */
function physicalLineStart(text: string, at: number, floor: number): number {
  let cursor = at;
  while (cursor > floor) {
    const code = text.charCodeAt(cursor - 1);
    if (code === 10 || code === 13) {
      break;
    }
    cursor--;
  }
  return cursor;
}

const IDLE = 0;
const BODY = 1;

function runMachine(scanner: PemScanner, boundaries: readonly Boundary[], start: number): void {
  const { text, limits } = scanner;
  const length = text.length;
  let boundaryIndex = 0;
  while (boundaryIndex < boundaries.length && (boundaries[boundaryIndex]?.start ?? 0) < start) {
    boundaryIndex++;
  }
  let pos = start;
  let state = IDLE;
  let block: Block | null = null;
  /** 无 BEGIN 块的候选首行（等待第二行确认）。 */
  let pending: PemLine | null = null;
  let nextLead = text.indexOf(limits.headerlessLead, pos);
  /**
   * nextLead 所在物理行的起点（-1 表示尚未计算）：每个 nextLead 只向后扫描一次，以首次计算时的 pos 为下界。此后 pos 只增
   * 不减，max(pos, 缓存值) 与按当前 pos 重算的结果相同；单物理行载体里 MII 前面有大量逻辑行时，逐行重算会让每一行都
   * 向后扫到当前 pos，是平方级（D13）。
   */
  let leadLineStart = -1;
  /** 逐行游标：间隙续扫向前看扫过的行由主扫描复用（见 LineCursor）。 */
  const cursor = new LineCursor(scanner, limits.gapLineWindow);
  /** 裸换行前瞻：间隙续扫判定的快路径（见 BareNewlineLookahead）。 */
  const newlines = new BareNewlineLookahead(text, limits.gapLineWindow);

  const closeBlock = (): void => {
    if (state === BODY && block !== null && !block.masked) {
      // BEGIN 之后没有遮住任何内容：源码或文档里只提到标记。
      scanner.event('rejected', block.bodyRule);
    }
    if (pending !== null) {
      scanner.event('rejected', 'pem-headerless-body');
      pending = null;
    }
    state = IDLE;
    block = null;
  };

  while (pos < length) {
    const closing = boundaries[boundaryIndex] ?? null;
    const limit = closing?.start ?? length;
    if (pos >= limit && closing !== null) {
      closeBlock();
      if (closing.begin && closing.privateKey) {
        state = BODY;
        block = {
          label: closing.label,
          bodyRule: 'pem-body',
          masked: false,
          afterHeader: false,
          markerTail: true,
        };
      }
      pos = closing.end;
      boundaryIndex++;
      continue;
    }
    if (state === IDLE) {
      if (pending === null) {
        // 闲置态只关心无 BEGIN 块的候选：直接跳到下一个 MII 所在的物理行，或下一个标记。
        if (nextLead >= 0 && nextLead < pos) {
          nextLead = text.indexOf(limits.headerlessLead, pos);
          leadLineStart = -1;
        }
        if (nextLead < 0 || nextLead >= limit) {
          pos = limit;
          continue;
        }
        if (leadLineStart < 0) {
          leadLineStart = physicalLineStart(text, nextLead, pos);
        }
        pos = Math.max(pos, leadLineStart);
      }
      const line = cursor.take(pos, limit);
      pos = line.next;
      if (pending !== null) {
        if (line.carrierOnly && !line.elided && !line.nextIsKey) {
          continue;
        }
        if (line.has64) {
          block = {
            label: null,
            bodyRule: 'pem-headerless-body',
            masked: true,
            afterHeader: false,
            markerTail: false,
          };
          scanner.mask(pending, 'pem-headerless-body');
          scanner.mask(line, 'pem-headerless-body');
          pending = null;
          state = BODY;
          continue;
        }
        scanner.event('rejected', 'pem-headerless-body');
        pending = null;
      }
      if (line.has64Lead && !line.nextIsKey) {
        // 候选首行止于兄弟字段之前（JSON 对象里各字段各有一个 64 字符的值）时不算连续多行。
        pending = line;
      }
      continue;
    }
    // 正文态。
    const current: Block | null = block;
    if (current === null) {
      state = IDLE;
      continue;
    }
    const line = cursor.take(pos, limit);
    pos = line.next;
    const outcome = classifyBodyLine(scanner, line, current);
    if (outcome === 'continue' && line.nextIsKey) {
      // 所在的字符串值到此结束，下一项是兄弟字段（JSON 对象的下一个键）：正文块结束，兄弟字段不当作正文或停止行。
      closeBlock();
      continue;
    }
    if (outcome === 'stop') {
      pos = line.nextIsKey
        ? pos
        : gapRescan(scanner, current, pos, limit, closing, cursor, newlines);
      if (line.nextIsKey || pos < limit) {
        // 不续扫：回到闲置态，停止行之后的行照常参与无 BEGIN 块的候选判定。
        closeBlock();
      }
    }
  }
  closeBlock();
}

/** RFC 1421 头行判定：先把载体里的转义空白（\t，任意层反斜杠）还原成空白，cat -n 的制表符进了 JSON 载体也认得。 */
function isHeaderLine(content: string): boolean {
  return HEADER_LINE.test(content.includes('\\') ? content.replace(/\\+t/g, ' ') : content);
}

/** 正文态下一行的处理：正文行、带省略标记的行、跳过的行都继续；否则是停止行。 */
function classifyBodyLine(scanner: PemScanner, line: PemLine, block: Block): 'continue' | 'stop' {
  const afterHeader = block.afterHeader;
  const markerTail = block.markerTail;
  block.afterHeader = false;
  block.markerTail = false;
  if (line.hasColon && isHeaderLine(scanner.text.slice(line.start, line.end))) {
    // RFC 1421 / OpenPGP 头行（Proc-Type:、DEK-Info: …）：继续扫描；值里有长段（DEK-Info 的 IV）时按正文行遮。
    if (line.maxSeg >= scanner.limits.bodySegmentMin) {
      scanner.mask(line, block.bodyRule);
      block.masked = true;
    }
    block.afterHeader = true;
    return 'continue';
  }
  if (line.maxSeg >= scanner.limits.bodySegmentMin) {
    scanner.mask(line, block.bodyRule);
    block.masked = true;
    return 'continue';
  }
  if (line.elided) {
    // 行中截断接省略标记（或只有省略标记的行）：残段也遮，继续扫描，不当作停止行。
    if (line.segCount > 0) {
      scanner.mask(line, 'pem-elided-line');
      block.masked = true;
    }
    scanner.event('truncated', 'pem-elided-line');
    return 'continue';
  }
  if (line.carrierOnly) {
    // 空行或只有载体标点的行（字符串拼接、数组逐项的残余）：跳过；紧跟头行时仍算头块的分隔空行。
    block.afterHeader = afterHeader;
    return 'continue';
  }
  if (markerTail && line.segCount > 0) {
    // BEGIN 标记同一行的剩余部分（真正的 PEM 在标记之后不接任何内容）：工具追加的短尾（dump、header、日志后缀）
    // 也遮，但不当作停止行，正文从下一行开始照常扫描（L08c 带行前缀时四个历史版本都漏）。没有 base64 段的标记尾
    // （源码里的 /;、'); 一类）仍是停止行。标记尾之后若是兄弟字段（nextIsKey），调用方在这一行之后结束正文块。
    scanner.mask(line, 'pem-marker-tail');
    block.masked = true;
    return 'continue';
  }
  if (afterHeader) {
    // 头块之后的分隔空行，带行前缀（NN|、path:N:、INFO）时只剩前缀的短段：短段也遮，继续扫描正文。
    if (line.segCount > 0) {
      scanner.mask(line, block.bodyRule);
      block.masked = true;
    }
    return 'continue';
  }
  if (line.segCount > 0) {
    scanner.mask(line, 'pem-stop-line');
    block.masked = true;
  }
  return 'stop';
}

/**
 * 一次 runMachine 调用私有的逐行游标（局部状态，不是模块级状态）：间隙续扫的窗口判定向前看的逻辑行放进环形队列，
 * 主扫描（闲置态、正文态）随后按起点复用这些行，不重扫。所以每条逻辑行在一个区间里只被 scanLine 扫描一次（D13：
 * 单物理行载体里无 BEGIN 块反复停止、私钥 END 远在 K 行之外时，逐个停止行各自向前看 K 行是 K/3 的常数），窗口判定
 * 仍是从停止行之后的位置逐行数 K 行（精确，与逐个停止行各自前瞻的结果相同）。
 *
 * 复用的前提：区间里状态机开始扫描一行的位置，要么是上一行的 next，要么是裸换行（或单独的 \r）之后的物理行起点
 * （闲置态跳到 MII 所在行）；scanLine 从不越过裸换行（省略标记、载体键、标签名、实体与项界的窗口都不含裸换行，CRLF、
 * &#13; 与紧随换行的合并都以换行为行尾），所以这些位置都落在从停止行之后逐行扫描的同一条链上，按起点就能取到同一行。
 * scanLine 只依赖 (起点, 区间末尾)，复用的行与重扫的结果逐字段相同；对不上起点时照常扫描（只多花时间，结果不变）。
 */
class LineCursor {
  private readonly queue: Array<PemLine | undefined>;
  private head = 0;
  private size = 0;
  /** 队列所属的区间末尾（-1 表示还没有向前看过）。 */
  private limit = -1;
  /** 队列最后一行的 next：向前看已经扫到的位置。 */
  private frontier = 0;

  constructor(
    private readonly scanner: PemScanner,
    window: number
  ) {
    // 判定时从停止行之后最多向前看 K + 1 行，队列里同时最多有这么多行。
    this.queue = new Array<PemLine | undefined>(Math.max(window, 0) + 2);
  }

  private pop(): PemLine | undefined {
    const line = this.queue[this.head];
    this.queue[this.head] = undefined;
    this.head = (this.head + 1) % this.queue.length;
    this.size--;
    return line;
  }

  /** 丢掉起点早于 at 的行（闲置态跳过的行）；队首正好从 at 开始时返回 true。 */
  private alignTo(at: number, limit: number): boolean {
    if (this.limit !== limit) {
      return false;
    }
    while (this.size > 0 && (this.queue[this.head]?.start ?? at) < at) {
      this.pop();
    }
    return this.size > 0 && this.queue[this.head]?.start === at;
  }

  /**
   * 主扫描取 at 处的一行：队首正好从 at 开始时复用向前看扫过的行，否则照常扫描。照常扫描只是缓存未命中（队列为空、
   * 属于别的区间），得到的行与复用时逐字段相同，不是降级路径，所以不记诊断；判定结果不受影响。
   */
  take(at: number, limit: number): PemLine {
    if (this.size > 0 && this.alignTo(at, limit)) {
      const line = this.pop();
      if (line !== undefined) {
        return line;
      }
    }
    return this.scanner.scanLine(at, limit);
  }

  /**
   * 从 from 起不超过 window 条逻辑行就到达 limit 时，按顺序取出并返回这些行；否则返回 null，向前看扫过的行留在队列里
   * 由主扫描复用。向前看最多扫到 from 之后第 window + 1 行，队列里已有的行不重扫。
   */
  linesWithin(from: number, limit: number, window: number): PemLine[] | null {
    if (!this.alignTo(from, limit)) {
      // 队列为空、属于别的区间或与 from 对不上：从 from 起重新向前看。
      this.head = 0;
      this.size = 0;
      this.limit = limit;
      this.frontier = from;
    }
    while (this.size <= window && this.frontier < limit) {
      const line = this.scanner.scanLine(this.frontier, limit);
      this.queue[(this.head + this.size) % this.queue.length] = line;
      this.size++;
      this.frontier = line.next;
    }
    if (this.frontier < limit || this.size > window) {
      return null;
    }
    const lines: PemLine[] = [];
    while (this.size > 0) {
      const line = this.pop();
      if (line !== undefined) {
        lines.push(line);
      }
    }
    return lines;
  }
}

/**
 * 裸换行的前瞻（每次 runMachine 调用私有一份，局部状态）：间隙续扫判定的快路径。裸换行一定断行（scanLine 从不越过
 * 裸换行，见 LineCursor），停止行之后到 END 之间的裸换行多于 K 个时，逻辑行必然多于 K 行，不必逐行扫描（精确，不是
 * 近似）。队列里按顺序存着 [某个停止行之后的位置, searched) 内找到的裸换行（至多 K + 1 个，加上至多一个已在区间
 * 末尾之后的），每个裸换行只被 indexOf 找到一次：下一个停止行（同一区间或后面的区间）只从 searched 接着找，
 * indexOf 越过区间末尾找到的换行留给后面的区间用。所以总的查找是全文一遍（不按停止行重复，也不按区间重复）。
 */
class BareNewlineLookahead {
  private readonly queue: number[];
  private head = 0;
  private size = 0;
  /** [.., searched) 内的裸换行都已入队（或因早于停止行而丢弃）。 */
  private searched = 0;

  constructor(
    private readonly text: string,
    window: number
  ) {
    this.queue = new Array<number>(Math.max(window, 0) + 2).fill(0);
  }

  /** 停止行之后的位置 from 到区间末尾 limit 之间的裸换行是否多于 window 个。 */
  exceeds(from: number, limit: number, window: number): boolean {
    const capacity = this.queue.length;
    if (from > this.searched) {
      // 闲置态或区间切换跳过了一段：那一段不再需要，从 from 起重新找。
      this.head = 0;
      this.size = 0;
      this.searched = from;
    }
    while (this.size > 0 && (this.queue[this.head] ?? from) < from) {
      this.head = (this.head + 1) % capacity;
      this.size--;
    }
    while (this.size <= window && this.searched < limit) {
      const at = this.text.indexOf('\n', this.searched);
      if (at < 0) {
        this.searched = this.text.length;
        break;
      }
      this.queue[(this.head + this.size) % capacity] = at;
      this.size++;
      this.searched = at + 1;
    }
    // 队列按位置有序，且至多最后一个在 limit 之后（找到它之后 searched 已越过 limit，不再入队）。
    const last = this.size > 0 ? (this.queue[(this.head + this.size - 1) % capacity] ?? 0) : 0;
    const before = this.size > 0 && last >= limit ? this.size - 1 : this.size;
    return before > window;
  }
}

/**
 * 停止之后的间隙续扫：区间在停止行之后 K 行以内以（同标签的）私钥 END 结束时，其余各行按“续扫态”处理——遇到长度
 * 不少于 gapSegmentMin、含数字或 +、/ 的段，该行按正文行遮住并回到正文态，此后同正文态（再停下时继续续扫），返回
 * 区间末尾；否则不续扫（记诊断），返回停止行之后的位置，由调用方回到闲置态照常扫描这些行（向前看扫过的行经游标
 * 复用，不重扫）。
 */
function gapRescan(
  scanner: PemScanner,
  block: Block,
  from: number,
  limit: number,
  closing: Boundary | null,
  cursor: LineCursor,
  newlines: BareNewlineLookahead
): number {
  if (from >= limit) {
    // 停止行就紧挨着区间末尾（例如 END 之前的行号前缀）：没有可续扫的行。
    return from;
  }
  if (!closesWithEnd(block, closing)) {
    // 区间不以（同标签的）私钥 END 结束：不续扫，停止行之后的行回到闲置态。
    scanner.event('rejected', 'pem-gap-rescan');
    return from;
  }
  const window = scanner.limits.gapLineWindow;
  // 快路径：到 END 之间的裸换行已多于 K 个（精确）；否则逐行数（向前看扫过的行由主扫描复用）。
  const lines = newlines.exceeds(from, limit, window)
    ? null
    : cursor.linesWithin(from, limit, window);
  if (lines === null) {
    // END 在停止行之后超过 K 行：不续扫。
    scanner.event('window-exceeded', 'pem-gap-rescan');
    return from;
  }
  // 窗口内：其余各行（不超过 K 行）逐行处理到 END。每个区间至多走到这里一次（返回区间末尾）。
  let inBody = false;
  for (const line of lines) {
    if (!inBody) {
      if (line.gapHit) {
        scanner.maskGapSegments(line);
        block.masked = true;
        inBody = true;
      }
    } else if (classifyBodyLine(scanner, line, block) === 'stop') {
      inBody = false;
    }
    if (line.nextIsKey) {
      // 字符串值到此结束：其后是兄弟字段，不再续扫。
      break;
    }
  }
  return limit;
}

/**
 * 规则表本身的问题描述（空数组表示通过）：每条正例的秘密必须被本规则的区间完整覆盖，每条反例的 kept 片段不得被
 * 状态机的任何区间触到；规则 id 唯一，T1 对全部来源生效，标记是 [redacted-private-key]，常数键都在 PEM_LIMITS 里。
 * 由 test/redaction-pem.test.ts 在 CI 里强制执行（设计：规则正反例在构建期强制校验）。
 */
export function validatePemRules(rules: readonly PemRule[] = PEM_RULES): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const rule of rules) {
    if (ids.has(rule.id)) {
      problems.push(`duplicate rule id ${rule.id}`);
    }
    ids.add(rule.id);
    if (rule.marker !== PEM_MARKER) {
      problems.push(`${rule.id}: marker must be ${PEM_MARKER}`);
    }
    if (ALL_DETECTOR_SOURCES.some((source) => !rule.sources.includes(source))) {
      problems.push(`${rule.id}: T1 rules apply to every source`);
    }
    for (const key of rule.limits) {
      if (!(key in PEM_LIMITS)) {
        problems.push(`${rule.id}: unknown limit ${String(key)}`);
      }
    }
    for (const [index, example] of rule.examples.entries()) {
      const covered = new Uint8Array(example.text.length);
      for (const span of detectPemSpans(example.text)) {
        if (span.ruleId === rule.id) {
          covered.fill(1, span.start, span.end);
        }
      }
      if (example.secrets.length === 0) {
        problems.push(`${rule.id} example ${index}: no secret declared`);
      }
      for (const secret of example.secrets) {
        let from = example.text.indexOf(secret);
        if (from < 0) {
          problems.push(`${rule.id} example ${index}: secret not present in the text`);
        }
        while (from >= 0) {
          for (let offset = 0; offset < secret.length; offset++) {
            if (covered[from + offset] !== 1) {
              problems.push(`${rule.id} example ${index}: secret not fully covered`);
              break;
            }
          }
          from = example.text.indexOf(secret, from + 1);
        }
      }
    }
    for (const [index, negative] of rule.negativeExamples.entries()) {
      const touched = new Uint8Array(negative.text.length);
      for (const span of detectPemSpans(negative.text)) {
        touched.fill(1, span.start, span.end);
      }
      for (const kept of negative.kept) {
        let from = negative.text.indexOf(kept);
        if (from < 0) {
          problems.push(`${rule.id} negative ${index}: kept fragment not present in the text`);
        }
        while (from >= 0) {
          if (touched.subarray(from, from + kept.length).some((bit) => bit === 1)) {
            problems.push(`${rule.id} negative ${index}: a span touches a kept fragment`);
            break;
          }
          from = negative.text.indexOf(kept, from + 1);
        }
      }
    }
  }
  return problems;
}
