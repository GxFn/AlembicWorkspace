/**
 * PEM 专项生成器（设计 redaction-design-2026-10-19 第 6 节阶段 4 测试要求 3，阶段 4c）。
 *
 * 判据只来自生成器自身的元数据，不调用被测实现：每个用例记下私钥正文每一可见行在最终输入里的区间（secret），测试
 * 据此判定“秘密的任何不短于 4 字符的 base64 片段都不得出现在脱敏输出里”（只计输入里仅出现在秘密之内的片段，并排除
 * 标记词表自身的片段，口径同凭据语法生成器 G 的 leakedFragments）。
 *
 * 维度：标签 × 是否带 BEGIN（无 BEGIN 的 MII 正文块）× BEGIN 标记尾 × 载体 × 行前缀 × 截断位置 × 后接行。
 * - 标签：PRIVATE KEY、RSA / EC / ENCRYPTED / OPENSSH PRIVATE KEY、PGP PRIVATE KEY BLOCK；RSA 另有带 RFC 1421 头行
 *   （Proc-Type、DEK-Info 加空行）的加密形态。
 * - 载体分两段：源码载体先把每一行包进源码写法（Python 字符串拼接、JS 字符串拼接、单行与多行 JSON 数组、XML 的
 *   &#13;、properties 的 \ 续行、YAML 块标量、CRLF），再按物理行加行前缀（code.read / cat -n 看到的样子）；传输
 *   载体先加行前缀，再整体编码（JSON、二次 JSON、字面 \n 转义、PHP 式 \/ 转义的 JSON）。
 * - 行前缀：同 G（N|、cat -n、path:N:、NN: 、diff +/-、//、#、*、>、INFO 、pytest 的 E   ）。
 * - 截断：不截断（带 END）；正文中途截断后接 ...、…、[truncated]、 [truncated]、... [N lines omitted] ...，其后的
 *   正文全部丢弃（可再接一行别的内容）；中间若干行被省略标记行替换、其余正文与 END 保留；某一行在行中被截断并接
 *   省略标记、其后各行照常；没有 END 的完整正文。
 * - 后接行：无、L-15 形态的 password: / api_key: 键值、DATABASE_URL 的 DSN（阶段 1 复查者列出的“PEM 吞掉下一行
 *   DATABASE_URL 前半后 DSN 尾段露出”）、代码行。只有设计规定会被遮住的位置才记作秘密：停止行（正文态里第一条
 *   非正文行）上的 DSN 尾段算秘密；END 之后、或停止行之后的行不算。
 *
 * 正文是固定种子生成的随机 base64（每行至少一个数字，与真实私钥一致），首行按标签以 MII 或 OpenSSH 的魔数开头，
 * 部分行嵌入 SYNTHETIC 哨兵；BEGIN / END 标记在运行时按片段拼接，本文件源码里不出现完整的标记或正文行，宿主投影与
 * 见证闸门扫描本文件时不会命中。
 */
import { seededRandom } from './fuzzCorpus.js';

type Random = () => number;

function pick<T>(random: Random, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error('pem grammar: empty pick');
  }
  return item;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const DIGITS = '0123456789';
const DASHES = '-'.repeat(5);

/** BEGIN / END 标记（运行时拼接，源码里不出现完整标记）。 */
export function pemMarker(kind: 'BEGIN' | 'END', label: string): string {
  return [DASHES, kind, ' ', label, DASHES].join('');
}

/** 固定种子的随机 base64 行，至少含一个数字；lead 放在行首（MII、OpenSSH 魔数）。 */
export function randomBase64Line(random: Random, length: number, lead = ''): string {
  let out = lead;
  while (out.length < length) {
    out += BASE64[Math.floor(random() * BASE64.length)];
  }
  out = out.slice(0, length);
  if (!/[0-9]/.test(out.slice(lead.length)) && length > lead.length) {
    const at = lead.length + Math.floor(random() * (length - lead.length));
    out = `${out.slice(0, at)}${DIGITS[Math.floor(random() * DIGITS.length)]}${out.slice(at + 1)}`;
  }
  return out;
}

export interface PemLabel {
  id: string;
  label: string;
  /** 首行的开头：PKCS#1/#8 的 DER 以 MII 开头，OpenSSH 是 b3BlbnNzaC1rZXktdjE（"openssh-key-v1"）。 */
  lead: string;
  /** 是否带 RFC 1421 加密头行。 */
  encryptedHeaders: boolean;
}

export const PEM_LABELS: readonly PemLabel[] = [
  { id: 'pkcs8', label: ['PRIVATE', 'KEY'].join(' '), lead: 'MII', encryptedHeaders: false },
  { id: 'rsa', label: ['RSA', 'PRIVATE', 'KEY'].join(' '), lead: 'MII', encryptedHeaders: false },
  {
    id: 'rsa-encrypted',
    label: ['RSA', 'PRIVATE', 'KEY'].join(' '),
    lead: 'MII',
    encryptedHeaders: true,
  },
  { id: 'ec', label: ['EC', 'PRIVATE', 'KEY'].join(' '), lead: 'MII', encryptedHeaders: false },
  {
    id: 'pkcs8-encrypted',
    label: ['ENCRYPTED', 'PRIVATE', 'KEY'].join(' '),
    lead: 'MII',
    encryptedHeaders: false,
  },
  {
    id: 'openssh',
    label: ['OPENSSH', 'PRIVATE', 'KEY'].join(' '),
    lead: ['b3Blbn', 'NzaC1rZXktdjE'].join(''),
    encryptedHeaders: false,
  },
  {
    id: 'pgp',
    label: ['PGP', 'PRIVATE', 'KEY', 'BLOCK'].join(' '),
    lead: '',
    encryptedHeaders: false,
  },
];

export const PEM_TRUNCATION_MARKERS: readonly string[] = [
  '...',
  '…',
  '[truncated]',
  ' [truncated]',
  '... [42 lines omitted] ...',
];

export const PEM_ELISION_LINES: readonly string[] = [
  '... [120 lines omitted] ...',
  '... (output truncated)',
  '[... 30 more lines ...]',
  '…',
];

export type PemTruncation = 'none' | 'cut-marker' | 'omitted-lines' | 'line-elided' | 'no-end';

export const PEM_TRUNCATIONS: readonly PemTruncation[] = [
  'none',
  'cut-marker',
  'omitted-lines',
  'line-elided',
  'no-end',
];

export interface PemFollow {
  id: string;
  /** 后接行的文本；tail 是停止行上必须被遮住的 DSN 尾段（只在它确实是停止行时记作秘密）。 */
  make: (random: Random) => { text: string; tail: string | null };
}

export const PEM_FOLLOWS: readonly PemFollow[] = [
  { id: 'none', make: () => ({ text: '', tail: null }) },
  {
    id: 'password',
    make: (random) => ({
      text: `password: SYNTHETICleak${Math.floor(random() * 1000)}`,
      tail: null,
    }),
  },
  {
    id: 'api-key',
    make: (random) => ({
      text: `api_key: SYNTHETICleak${Math.floor(random() * 1000)}`,
      tail: null,
    }),
  },
  {
    id: 'database-url',
    make: (random) => {
      const tail = `SYNTHETICdb${Math.floor(random() * 1000)}`;
      return {
        text: `DATABASE_URL=postgres://app:SYNTHETICpw@db.example.com/${tail}`,
        tail,
      };
    },
  },
  { id: 'code', make: () => ({ text: 'return next();', tail: null }) },
];

/** 一条逻辑行：pre / post 是结构文本，secret 是私钥正文（可为空）。 */
interface RawLine {
  pre: string;
  secret: string;
  post: string;
}

/** 追加文本并记下秘密区间的拼接器。 */
class Builder {
  text = '';
  readonly spans: Array<[number, number]> = [];

  add(text: string): void {
    this.text += text;
  }

  line(line: RawLine): void {
    this.text += line.pre;
    if (line.secret.length > 0) {
      this.spans.push([this.text.length, this.text.length + line.secret.length]);
      this.text += line.secret;
    }
    this.text += line.post;
  }

  lines(lines: readonly RawLine[], before: string, after: string, separator: string): void {
    lines.forEach((line, index) => {
      if (index > 0) {
        this.add(separator);
      }
      this.add(before);
      this.line(line);
      this.add(after);
    });
  }
}

export interface PemCarrier {
  id: string;
  /** source：先套源码写法再加行前缀；transport：先加行前缀再整体编码。 */
  stage: 'source' | 'transport';
  /** 源码载体在行里放不下的 lead（含引号会打乱字符串拼接）不用。 */
  quoteSafe: boolean;
  build: (lines: readonly RawLine[], builder: Builder) => void;
}

const plain = (lines: readonly RawLine[], builder: Builder): void => {
  builder.lines(lines, '', '', '\n');
};

export const PEM_CARRIERS: readonly PemCarrier[] = [
  { id: 'raw', stage: 'source', quoteSafe: true, build: plain },
  {
    id: 'crlf',
    stage: 'source',
    quoteSafe: true,
    build: (lines, builder) => builder.lines(lines, '', '', '\r\n'),
  },
  {
    id: 'py-concat',
    stage: 'source',
    quoteSafe: false,
    build: (lines, builder) => {
      builder.add('KEY = (\n');
      builder.lines(lines, '    "', '\\n"', '\n');
      builder.add('\n)');
    },
  },
  {
    id: 'js-concat',
    stage: 'source',
    quoteSafe: false,
    build: (lines, builder) => {
      builder.add('const pem =\n');
      builder.lines(lines, "  '", "\\n'", ' +\n');
      builder.add(';');
    },
  },
  {
    id: 'json-array',
    stage: 'source',
    quoteSafe: false,
    build: (lines, builder) => {
      builder.add('{"key": [');
      builder.lines(lines, '"', '"', ', ');
      builder.add(']}');
    },
  },
  {
    id: 'json-array-multiline',
    stage: 'source',
    quoteSafe: false,
    build: (lines, builder) => {
      builder.add('[\n');
      builder.lines(lines, '  "', '"', ',\n');
      builder.add('\n]');
    },
  },
  {
    id: 'xml-entity',
    stage: 'source',
    quoteSafe: true,
    build: (lines, builder) => {
      builder.add('<Key>');
      builder.lines(lines, '', '', '&#13;\n');
      builder.add('</Key>');
    },
  },
  {
    id: 'properties',
    stage: 'source',
    quoteSafe: true,
    build: (lines, builder) => {
      builder.add('tls.pem=');
      builder.lines(lines, '', '', '\\\n    ');
    },
  },
  {
    id: 'yaml-block',
    stage: 'source',
    quoteSafe: true,
    build: (lines, builder) => {
      builder.add('tls:\n  key: |\n');
      builder.lines(lines, '    ', '', '\n');
    },
  },
  { id: 'json', stage: 'transport', quoteSafe: true, build: plain },
  { id: 'json2', stage: 'transport', quoteSafe: true, build: plain },
  { id: 'escaped-newline', stage: 'transport', quoteSafe: true, build: plain },
  { id: 'json-slash', stage: 'transport', quoteSafe: true, build: plain },
];

export interface PemLinePrefix {
  id: string;
  make: (line: number) => string;
}

export const PEM_LINE_PREFIXES: readonly PemLinePrefix[] = [
  { id: 'none', make: () => '' },
  { id: 'N|', make: (line) => `${line}|` },
  { id: 'cat -n', make: (line) => `    ${line}\t` },
  { id: 'path:N:', make: (line) => `config/tls/key.pem:${line}:` },
  { id: 'NN: ', make: (line) => `  ${line}: ` },
  { id: 'diff +', make: () => '+' },
  { id: 'diff -', make: () => '-' },
  { id: '//', make: () => '// ' },
  { id: '#', make: () => '# ' },
  { id: '*', make: () => ' * ' },
  { id: '>', make: () => '> ' },
  { id: 'INFO', make: () => 'INFO ' },
  { id: 'pytest E', make: () => 'E   ' },
];

/** 一层逐字符编码；map[i] 是输入字符 i 的输出起点，map[length] 是正文结束位置。 */
interface Encoded {
  text: string;
  map: Int32Array;
}

function encodeEach(
  text: string,
  encodeChar: (char: string) => string,
  prefix = '',
  suffix = ''
): Encoded {
  const map = new Int32Array(text.length + 1);
  let out = prefix;
  for (let index = 0; index < text.length; index++) {
    map[index] = out.length;
    out += encodeChar(text[index] ?? '');
  }
  map[text.length] = out.length;
  return { text: out + suffix, map };
}

function compose(inner: Int32Array, outer: Int32Array): Int32Array {
  const map = new Int32Array(inner.length);
  for (let index = 0; index < inner.length; index++) {
    map[index] = outer[inner[index] ?? 0] ?? 0;
  }
  return map;
}

const jsonEscape = (char: string): string => JSON.stringify(char).slice(1, -1);

function transportEncode(carrier: string, text: string): Encoded {
  switch (carrier) {
    case 'json':
      return encodeEach(text, jsonEscape, '{"stdout":"', '","status":"success"}');
    case 'json2': {
      const inner = encodeEach(text, jsonEscape, '{"stdout":"', '"}');
      const outer = encodeEach(inner.text, jsonEscape, '{"message":"', '"}');
      return { text: outer.text, map: compose(inner.map, outer.map) };
    }
    case 'escaped-newline':
      return encodeEach(text, (char) => (char === '\n' ? '\\n' : char === '\r' ? '\\r' : char));
    case 'json-slash':
      return encodeEach(
        text,
        (char) => (char === '/' ? '\\/' : jsonEscape(char)),
        '{"content":"',
        '"}'
      );
    default:
      return encodeEach(text, (char) => char);
  }
}

/** 在每个物理行行首插入前缀（行号从 11 起；CRLF 只在 \n 之后插入）。 */
function prefixLines(text: string, prefix: PemLinePrefix): Encoded {
  const map = new Int32Array(text.length + 1);
  let line = 11;
  let out = prefix.make(line);
  for (let index = 0; index < text.length; index++) {
    map[index] = out.length;
    const char = text[index] ?? '';
    out += char;
    if (char === '\n') {
      line++;
      out += prefix.make(line);
    }
  }
  map[text.length] = out.length;
  return { text: out, map };
}

export interface PemCase {
  input: string;
  /** 可见的私钥正文行（截断后只剩可见部分），以及停止行上的 DSN 尾段。 */
  secrets: string[];
  /** 秘密在输入里的区间 [start, end)（json-slash 载体里含 \/ 转义）。 */
  secretSpans: Array<[number, number]>;
  dims: {
    label: string;
    headerless: boolean;
    carrier: string;
    prefix: string;
    truncation: PemTruncation;
    marker: string;
    follow: string;
    lead: string;
    /** BEGIN 标记同一行的尾巴（空串表示没有）。 */
    markerTail: string;
  };
}

/** BEGIN 标记同一行的尾巴（工具或日志追加的短文本；设计 L08c 的形态）。 */
export const PEM_MARKER_TAILS: readonly string[] = [
  '',
  '',
  ' dump',
  ' (exported 2026-10-22)',
  ' from vault',
];

const LEADS: readonly { id: string; text: string; quoteFree: boolean }[] = [
  { id: 'none', text: '', quoteFree: true },
  { id: 'yaml-key', text: 'tls_key: ', quoteFree: true },
  { id: 'comment', text: '// fixture: ', quoteFree: true },
  { id: 'env-quoted', text: 'export SIGNING_PEM="', quoteFree: false },
];

/**
 * 固定种子生成 count 个用例：载体按轮转分层，其余维度取自随机数。headerless 用例（约 1/6）不带 BEGIN / END，
 * 正文至少保留两整行 64 字符（设计：连续多行、以 MII 开头），截断只在两整行之后发生。
 */
export function pemGrammarCases(count: number, seed: number): PemCase[] {
  const random = seededRandom(seed);
  const cases: PemCase[] = [];
  for (let index = 0; index < count; index++) {
    const carrier = PEM_CARRIERS[index % PEM_CARRIERS.length];
    if (carrier === undefined) {
      throw new Error('pem grammar: no carrier');
    }
    const headerless = index % 6 === 5;
    const label = headerless ? (PEM_LABELS[0] as PemLabel) : pick(random, PEM_LABELS);
    const prefix = pick(random, PEM_LINE_PREFIXES);
    const truncation: PemTruncation = headerless
      ? pick(random, ['none', 'cut-marker', 'omitted-lines', 'line-elided'] as const)
      : pick(random, PEM_TRUNCATIONS);
    const follow = pick(random, PEM_FOLLOWS);
    const lead = headerless
      ? (LEADS[0] as (typeof LEADS)[number])
      : pick(
          random,
          LEADS.filter((entry) => carrier.quoteSafe || entry.quoteFree)
        );
    const marker = pick(random, PEM_TRUNCATION_MARKERS);
    const markerTail = pick(random, PEM_MARKER_TAILS);

    // 正文：n 整行（64 字符）加一个短尾行（带 = 填充或不带）。
    const fullLines = (headerless ? 3 : 2) + Math.floor(random() * 8);
    const body: string[] = [];
    for (let line = 0; line < fullLines; line++) {
      let text = randomBase64Line(random, 64, line === 0 ? (headerless ? 'MII' : label.lead) : '');
      if (random() < 0.3) {
        const at = 8 + Math.floor(random() * 40);
        text = `${text.slice(0, at)}SYNTHETIC${text.slice(at + 9)}`;
      }
      body.push(text);
    }
    const lastLength = 4 + Math.floor(random() * 56);
    const padding = pick(random, ['', '=', '==']);
    body.push(`${randomBase64Line(random, lastLength)}${padding}`);

    const lines: RawLine[] = [];
    if (!headerless) {
      lines.push({
        pre: `${lead.text}${pemMarker('BEGIN', label.label)}${markerTail}`,
        secret: '',
        post: '',
      });
      if (label.encryptedHeaders) {
        lines.push({ pre: 'Proc-Type: 4,ENCRYPTED', secret: '', post: '' });
        lines.push({
          pre: `DEK-Info: AES-128-CBC,${randomBase64Line(random, 32)
            .replace(/[^A-F0-9]/gi, 'A')
            .toUpperCase()}`,
          secret: '',
          post: '',
        });
        lines.push({ pre: '', secret: '', post: '' });
      }
    }
    // 正文态里最后一条可见行是不是正文行（不少于 16 个 base64 字符，或带省略标记、扫描照常继续的行）：决定后接行
    // 是不是停止行。
    let lastIsBody = true;
    let closed = !headerless;
    const minimumFull = headerless ? 2 : 0;
    const pushBody = (secret: string, post = ''): void => {
      lines.push({ pre: '', secret, post });
      lastIsBody = secret.length >= 16 || post.length > 0;
    };
    switch (truncation) {
      case 'none': {
        for (const text of body) {
          pushBody(text);
        }
        break;
      }
      case 'no-end': {
        for (const text of body) {
          pushBody(text);
        }
        closed = false;
        break;
      }
      case 'cut-marker': {
        // 在第 minimumFull 行之后的某一行行中截断（至少保留 4 个字符），接截断标记，其后的正文与 END 全部丢弃。
        const lineIndex = minimumFull + Math.floor(random() * (body.length - minimumFull));
        const text = body[lineIndex] ?? '';
        const cut = 4 + Math.floor(random() * Math.max(1, text.length - 4));
        for (let line = 0; line < lineIndex; line++) {
          pushBody(body[line] ?? '');
        }
        pushBody(text.slice(0, cut), marker);
        closed = false;
        break;
      }
      case 'omitted-lines': {
        // 中间若干行换成一行省略标记，其余正文与 END 保留。
        const keepHead = Math.max(minimumFull, 1 + Math.floor(random() * (body.length - 1)));
        const resume = Math.min(body.length - 1, keepHead + 1 + Math.floor(random() * 3));
        for (let line = 0; line < keepHead; line++) {
          pushBody(body[line] ?? '');
        }
        lines.push({ pre: pick(random, PEM_ELISION_LINES), secret: '', post: '' });
        for (let line = resume; line < body.length; line++) {
          pushBody(body[line] ?? '');
        }
        break;
      }
      case 'line-elided': {
        // 某一行在行中截断并接省略标记，其后各行照常。
        const lineIndex = minimumFull + Math.floor(random() * (body.length - minimumFull));
        for (const [line, text] of body.entries()) {
          if (line === lineIndex) {
            const cut = 4 + Math.floor(random() * Math.max(1, text.length - 4));
            pushBody(
              text.slice(0, cut),
              pick(random, [' \u2026 [truncated]', '...', '... [+20 chars truncated]'])
            );
          } else {
            pushBody(text);
          }
        }
        break;
      }
    }
    if (closed) {
      lines.push({ pre: pemMarker('END', label.label), secret: '', post: '' });
    }
    const followText = follow.make(random);
    // 停止行（正文态里第一条非正文行）上的 DSN 尾段必须被遮住；END 之后或正文已在短尾行停下时不算秘密。
    const followIsStopLine = !closed && lastIsBody;
    if (followText.text.length > 0) {
      if (followText.tail !== null && followIsStopLine) {
        const head = followText.text.slice(0, followText.text.length - followText.tail.length);
        lines.push({ pre: head, secret: followText.tail, post: '' });
      } else {
        lines.push({ pre: followText.text, secret: '', post: '' });
      }
    }

    const builder = new Builder();
    carrier.build(lines, builder);
    const lined = prefixLines(builder.text, prefix);
    const encoded = carrier.stage === 'transport' ? transportEncode(carrier.id, lined.text) : null;
    const at = (position: number): number => {
      const afterPrefix = lined.map[position] ?? 0;
      return encoded === null ? afterPrefix : (encoded.map[afterPrefix] ?? 0);
    };
    const secretSpans: Array<[number, number]> = builder.spans.map(([start, end]) => [
      at(start),
      at(end),
    ]);
    cases.push({
      input: encoded === null ? lined.text : encoded.text,
      secrets: builder.spans.map(([start, end]) => builder.text.slice(start, end)),
      secretSpans,
      dims: {
        label: label.id,
        headerless,
        carrier: carrier.id,
        prefix: prefix.id,
        truncation,
        marker: truncation === 'cut-marker' ? marker : 'none',
        follow: follow.id,
        lead: lead.id,
        markerTail: headerless ? '' : markerTail,
      },
    });
  }
  return cases;
}

/** 把 JSON 的斜杠转义（\/、\\/、/）还原成 /，便于在输出里按原始 base64 片段查找。 */
export function normalizeSlashEscapes(text: string): string {
  return text.replace(/\\+\//g, '/').replace(/\\+u002[fF]/g, '/');
}

/**
 * 秘密泄漏判据（只用元数据）：秘密的 4 字符片段出现在（斜杠转义还原后的）输出里即泄漏。排除输入里在秘密之外也
 * 出现的片段与标记词表自身的片段（巧合，不能归因到秘密）。返回泄漏的片段。
 */
export function pemLeakedFragments(
  entry: PemCase,
  output: string,
  vocabulary: readonly string[]
): string[] {
  const outside: string[] = [];
  let cursor = 0;
  const ordered = [...entry.secretSpans].sort((left, right) => left[0] - right[0]);
  for (const [start, end] of ordered) {
    outside.push(entry.input.slice(cursor, start));
    cursor = end;
  }
  outside.push(entry.input.slice(cursor));
  const elsewhere = normalizeSlashEscapes(outside.join('\u0000'));
  const visible = normalizeSlashEscapes(output);
  const leaks: string[] = [];
  for (const secret of entry.secrets) {
    for (let index = 0; index + 4 <= secret.length; index++) {
      const gram = secret.slice(index, index + 4);
      if (elsewhere.includes(gram) || vocabulary.some((marker) => marker.includes(gram))) {
        continue;
      }
      if (visible.includes(gram)) {
        leaks.push(gram);
      }
    }
  }
  return leaks;
}
