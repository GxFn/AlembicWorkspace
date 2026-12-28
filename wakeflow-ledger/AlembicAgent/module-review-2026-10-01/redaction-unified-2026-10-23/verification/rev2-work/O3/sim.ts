// O3 rev2 推演模拟器（只读、近似）：按第二轮修订后的 §3.4.3、§3.5 规则在未知来源上产出遮蔽位置，
// 与四个冻结副本、现行门面的遮蔽位置逐位比较，给出少遮 / 多遮。只覆盖本段规则（kv、hdr.authorization、
// fmt.bearer、rel.ze1、rel.auth-scheme 默认词表、pendingDifference 补充规则、定界补并），不含视图解码、PEM、来源层。
// 全部秘密为含 SYNTHETIC 的合成值。

export type Span = { s: number; e: number; hard: boolean; rule: string };

const SUFFIXES = ['password', 'secret', 'token', 'apikey', 'api_key', 'api-key', 'authorization', 'passwd', 'passphrase'];
const STATEMENT_KEYWORDS = new Set(['if', 'elif', 'else', 'while', 'for', 'with', 'class', 'def', 'async', 'except', 'case', 'match', 'lambda', 'try', 'finally', 'not', 'and', 'or', 'in', 'is', 'as']);
const LEADING_KEYWORDS = new Set(['if', 'elif', 'else', 'while', 'for', 'with', 'class', 'def', 'async', 'except', 'case', 'match', 'lambda', 'try', 'finally']);
const SCHEMES = ['basic', 'bearer', 'digest', 'token', 'negotiate', 'ntlm', 'aws4-hmac-sha256', 'hoba', 'mutual', 'scram-sha-1', 'scram-sha-256', 'vapid', 'dpop', 'privatetoken'];
const RELEASE_SCHEMES = ['basic', 'bearer'];

const isWS = (c: string | undefined) => c !== undefined && /\s/.test(c);
const isLT = (c: string | undefined) => c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029';
const isHWS = (c: string | undefined) => isWS(c) && !isLT(c);
const isIdent = (c: string | undefined) => c !== undefined && /[\w$.-]/.test(c);
const isQuote = (c: string | undefined) => c === '"' || c === "'";
const isOp = (c: string | undefined) => c !== undefined && '=<>!|&'.includes(c);
const isCred = (c: string | undefined) => c !== undefined && /[A-Za-z0-9._~+/=:%@!*$-]/.test(c);

function physEnd(t: string, i: number): number {
  while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++;
  return i;
}
function lineStart(t: string, i: number): number {
  while (i > 0 && t[i - 1] !== '\n' && t[i - 1] !== '\r' && t[i - 1] !== '\u2028' && t[i - 1] !== '\u2029') i--;
  return i;
}
function structEnd(t: string, i: number): number {
  while (i < t.length && !isLT(t[i])) i++;
  return i;
}
function nextLineStart(t: string, i: number): number {
  const e = structEnd(t, i);
  if (e >= t.length) return -1;
  if (t[e] === '\r' && t[e + 1] === '\n') return e + 2;
  return e + 1;
}
// 行号栏：`  12: `、`12| `、`12\t`；返回 [栏终点, 编号] 或 null
function gutter(t: string, ls: number): [number, number] | null {
  const m = /^\s*(\d{1,7})(?:: |\| ?|\t)/.exec(t.slice(ls, structEnd(t, ls)));
  return m ? [ls + m[0].length, Number(m[1])] : null;
}
function firstNonBlank(t: string, ls: number): number {
  let i = ls;
  const e = structEnd(t, ls);
  while (i < e && isHWS(t[i])) i++;
  return i;
}
function contentStart(t: string, ls: number, useGutter: boolean): number {
  const g = useGutter ? gutter(t, ls) : null;
  return firstNonBlank(t, g ? g[0] : ls);
}
function indentOf(t: string, ls: number, useGutter: boolean): number {
  const g = useGutter ? gutter(t, ls) : null;
  const b = g ? g[0] : ls;
  return firstNonBlank(t, b) - b;
}
function nextNonBlankLine(t: string, i: number): number {
  let ls = nextLineStart(t, i);
  while (ls >= 0) {
    const fb = firstNonBlank(t, ls);
    if (fb < structEnd(t, ls)) return ls;
    ls = nextLineStart(t, ls);
  }
  return -1;
}
function isMarkerAt(t: string, i: number): number {
  const m = /^\[redacted(?:-[a-z]+)*\]/.exec(t.slice(i, i + 40));
  return m ? i + m[0].length : -1;
}
function bsRun(t: string, i: number): number {
  let j = i;
  while (t[j] === '\\') j++;
  return j - i;
}
function oddBackslashBefore(t: string, i: number): boolean {
  let n = 0;
  let j = i - 1;
  while (j >= 0 && t[j] === '\\') { n++; j--; }
  return n % 2 === 1;
}

// 裸值 E：奇数反斜杠加任一字符为一个单元；“反斜杠串+引号”记号处停
export function E(t: string, s: number): number {
  let i = s;
  let depth = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '\\') {
      const r = bsRun(t, i);
      if (isQuote(t[i + r])) break;
      if (r % 2 === 1) { i = Math.min(t.length, i + r + 1); continue; }
      i += r;
      continue;
    }
    if (isWS(c) || c === '"' || c === "'" || c === ',') break;
    if (c === '{') depth++;
    if (c === '}') { if (depth > 0) depth--; else break; }
    i++;
  }
  return i;
}
function onlyMarkers(t: string, s: number, e: number): boolean {
  let i = s;
  let any = false;
  while (i < e) {
    const m = isMarkerAt(t, i);
    if (m > 0 && m <= e) { i = m; any = true; continue; }
    if (isWS(t[i])) { i++; continue; }
    return false;
  }
  return any;
}

type Ctx = { spans: Span[]; pairs: Array<[number, number, number]>; skipLines: Set<number> };

function emit(c: Ctx, s: number, e: number, hard: boolean, rule: string) {
  if (e > s) c.spans.push({ s, e, hard, rule });
}

function nextUnescaped(t: string, from: number, q: string, apostropheAware: boolean): number {
  for (let i = from; i < t.length; i++) {
    if (t[i] !== q) continue;
    if (oddBackslashBefore(t, i)) continue;
    if (apostropheAware && q === "'" && /\w/.test(t[i - 1] ?? '') && /\w/.test(t[i + 1] ?? '')) continue;
    return i;
  }
  return -1;
}

function containerEnd(t: string, s: number): number {
  // 简化：一组读法（" 与 ' 定界、撇号作定界、反引号只在同一行内配对时定界）
  const stack: string[] = [];
  let i = s;
  while (i < t.length) {
    const c = t[i];
    if (c === '"' || c === "'") {
      const j = nextUnescaped(t, i + 1, c, false);
      if (j < 0) return t.length;
      i = j + 1;
      continue;
    }
    if (c === '`') {
      const le = physEnd(t, i);
      const j = t.indexOf('`', i + 1);
      if (j >= 0 && j < le) { i = j + 1; continue; }
      i++;
      continue;
    }
    if (c === '[' || c === '{') stack.push(c === '[' ? ']' : '}');
    else if (c === ']' || c === '}') {
      if (stack.pop() !== c) return i + 1;
      if (stack.length === 0) return i + 1;
    }
    i++;
  }
  return t.length;
}

function blockIndicatorEnd(t: string, i: number): number {
  const m = /^[|>](?:[+-]?\d?[+-]?)(?=[ \t]*(?:#.*)?$)/m.exec(t.slice(i, physEnd(t, i)));
  return m ? i + m[0].length : -1;
}

function value(c: Ctx, t: string, s: number, keyQuoted: boolean, rule: string): void {
  const ch = t[s];
  const m = isMarkerAt(t, s);
  if (m > 0) {
    const e = E(t, s);
    if (!onlyMarkers(t, s, e)) emit(c, s, e, false, rule);
    return;
  }
  if (ch === '"' || ch === "'") {
    for (const aware of ch === "'" ? [true, false] : [false]) {
      const j = nextUnescaped(t, s + 1, ch, aware);
      const end = j < 0 ? t.length : j;
      if (!onlyMarkers(t, s + 1, end)) emit(c, s + 1, end, false, rule + ':quote');
      if (j >= 0) c.pairs.push([s, j, 1]);
    }
    return;
  }
  if (ch === '\\') {
    const r = bsRun(t, s);
    const q = t[s + r];
    if (isQuote(q)) {
      const tok = t.slice(s, s + r + 1);
      let j = t.indexOf(tok, s + r + 1);
      while (j >= 0 && t[j - 1] === '\\') j = t.indexOf(tok, j + 1);
      const end = j < 0 ? t.length : j;
      if (!onlyMarkers(t, s + r + 1, end)) emit(c, s + r + 1, end, false, rule + ':esc');
      if (j >= 0) c.pairs.push([s, j, r + 1]);
      const e2 = E(t, s + r + 1);
      if (!onlyMarkers(t, s + r + 1, e2)) emit(c, s + r + 1, e2, false, rule + ':escE');
      return;
    }
  }
  if (ch === '[' || ch === '{') {
    const ce = containerEnd(t, s);
    const e2 = E(t, ce);
    emit(c, s, Math.max(ce, e2), false, rule + ':container');
    return;
  }
  if (isOp(ch)) {
    let j = s;
    while (isOp(t[j])) j++;
    if (j < t.length && !isWS(t[j])) {
      emit(c, s, j, false, rule + ':op');
      value(c, t, j, keyQuoted, rule);
      return;
    }
  }
  const e = E(t, s);
  if (!onlyMarkers(t, s, e)) emit(c, s, e, false, rule + ':E');
}

function keyLineHasLeadingKeyword(t: string, keyStart: number, useGutter: boolean): boolean {
  const ls = lineStart(t, keyStart);
  const cs = contentStart(t, ls, useGutter);
  const before = t.slice(cs, keyStart);
  const words = before.match(/[A-Za-z_]+/g) ?? [];
  return words.some((w) => LEADING_KEYWORDS.has(w));
}

function dangling(c: Ctx, t: string, keyStart: number, sep: string, sepEnd: number, indicator: number): void {
  const keyLs = lineStart(t, keyStart);
  const keyG = gutter(t, keyLs);
  const L = nextNonBlankLine(t, sepEnd);
  if (L < 0) return;
  const lG = gutter(t, L);
  const useG = !!(keyG && lG && lG[1] === keyG[1] + 1);
  const keyIndent = indentOf(t, keyLs, !!keyG && useG);
  const lIndent = indentOf(t, L, useG);
  const branch1 = (sep === ':' || indicator >= 0) && !keyLineHasLeadingKeyword(t, keyStart, useG) && lIndent > keyIndent;
  // 目标行的行号栏：软区间（rel.line-gutter 获批时放行）
  if (useG && lG) { const gs = firstNonBlank(t, L); let ge = gs; while (ge < lG[0] && !isHWS(t[ge])) ge++; emit(c, gs, ge, false, 'kv.dangling:gutter'); }
  if (!branch1) {
    // 分支 2：原始首记号（含行号栏）∪ 跳过行号栏后的值
    const raw = firstNonBlank(t, L);
    const re = E(t, raw);
    if (!onlyMarkers(t, raw, re)) emit(c, raw, re, false, 'kv.dangling:raw');
    const cs = contentStart(t, L, useG);
    value(c, t, cs, false, 'kv.dangling:b2');
    return;
  }
  // 分支 1
  if (indicator >= 0) {
    let ls: number = L;
    while (ls >= 0) {
      const fe = structEnd(t, ls);
      const cs = contentStart(t, ls, useG);
      if (cs < fe) {
        if (indentOf(t, ls, useG) <= keyIndent) break;
        emit(c, cs, physEnd(t, cs), false, 'kv.dangling:block');
        c.skipLines.add(ls);
      }
      ls = nextLineStart(t, ls);
    }
    return;
  }
  // 嵌套映射 + 模式栈
  const firstCs = contentStart(t, L, useG);
  const firstE = E(t, firstCs);
  const firstTok = t.slice(firstCs, firstE);
  if (!useG && (firstTok.endsWith(':') || firstTok === '-')) emit(c, firstCs, firstE, true, 'kv.dangling.retain:DB-06bc');
  const stack: Array<{ indent: number; mode: 'map' | 'block' }> = [{ indent: keyIndent, mode: 'map' }];
  let ls: number = L;
  while (ls >= 0) {
    const fe = structEnd(t, ls);
    const cs = contentStart(t, ls, useG);
    if (cs >= fe) { ls = nextLineStart(t, ls); continue; }
    const ind = indentOf(t, ls, useG);
    if (ind <= keyIndent) break;
    while (stack.length > 1 && ind <= stack[stack.length - 1]!.indent) stack.pop();
    const top = stack[stack.length - 1]!;
    const pe = physEnd(t, cs);
    if (top.mode === 'block') {
      emit(c, cs, pe, false, 'kv.dangling:b1-block');
    } else {
      const line = t.slice(cs, fe);
      const km = /^([^\s:#][^:]*?):(?=\s|$)/.exec(line);
      if (line.startsWith('- ') || line === '-') {
        const fb = firstNonBlank(t, cs + 1);
        if (fb > cs + 1) emit(c, fb, pe, false, 'kv.dangling:b1-item');
      } else if (km) {
        const after = cs + km[0].length;
        const vs = firstNonBlank(t, after);
        const bi = blockIndicatorEnd(t, vs);
        if (vs >= fe) {
          // 子键悬空：下一非空行更深时压栈，内层候选可跳过；否则内层走分支 2（不跳过）
          const nl = nextNonBlankLine(t, after);
          if (nl >= 0 && indentOf(t, nl, useG) > ind) { stack.push({ indent: ind, mode: 'map' }); c.skipLines.add(ls); }
        } else if (bi >= 0) {
          stack.push({ indent: ind, mode: 'block' });
          c.skipLines.add(ls);
        } else {
          emit(c, vs, pe, false, 'kv.dangling:b1-value');
        }
      } else {
        emit(c, cs, pe, false, 'kv.dangling:b1-other');
      }
    }
    ls = nextLineStart(t, ls);
  }
}

// 语句终点（与键同深度的 ; 或 ,；尖括号计入深度；=> 中的 > 不计）
function typedValue(c: Ctx, t: string, from: number): void {
  let depth = 0;
  const pe = physEnd(t, from);
  for (let i = from; i < pe; i++) {
    const ch = t[i]!;
    if ('([{<'.includes(ch)) { if (ch === '<' && t[i + 1] === '=') { i++; continue; } depth++; continue; }
    if (')]}'.includes(ch) || (ch === '>' && t[i - 1] !== '=' && t[i - 1] !== '-')) {
      if (ch === '>' && depth === 0) continue;
      depth--;
      if (depth < 0) return;
      continue;
    }
    if (depth === 0 && (ch === ';' || ch === ',')) return;
    if (depth === 0 && ch === '=') {
      const p = t[i - 1] ?? '';
      const n = t[i + 1] ?? '';
      if ('=<>!+-*/%&|^?:'.includes(p) || n === '=' || n === '>') continue;
      let vs = i + 1;
      while (isHWS(t[vs])) vs++;
      if (vs < pe) value(c, t, vs, false, 'kv.typed');
      return;
    }
  }
}

function credentialRun(t: string, s: number): number {
  let i = s;
  const le = physEnd(t, s);
  if (t[i] === '<') {
    const m = /^<[^\s<>]{1,256}>/.exec(t.slice(i, le));
    if (m) return i + m[0].length;
  }
  while (i < le) {
    if ((t[i] === '{' && (t[i - 1] === '$' || t[i + 1] === '{')) || (t[i] === '(' && t[i - 1] === '$')) {
      const op = t[i]!, cl = op === '{' ? '}' : ')';
      let d = 0; let j = i;
      for (; j < le; j++) { if (t[j] === op) d++; else if (t[j] === cl) { d--; if (d === 0) break; } }
      if (j >= le) break;
      i = j + 1;
      continue;
    }
    if (!isCred(t[i])) break;
    i++;
  }
  return i;
}
function credentialAt(t: string, s: number): { start: number; end: number; marker: boolean } | null {
  let i = s;
  let q = '';
  if (isQuote(t[i])) {
    q = t[i]!; i++;
    const mq = isMarkerAt(t, i);
    if (mq > 0 && t[mq] === q) return { start: i, end: mq, marker: true };
    const j = nextUnescaped(t, i, q, false);
    const le = physEnd(t, i);
    return { start: i, end: j >= 0 && j < le ? j : le, marker: false };
  }
  const m = isMarkerAt(t, i);
  if (m > 0) return { start: i, end: m, marker: true };
  if (/^[A-Za-z][\w-]*[ \t]*=[ \t]*(?:"|[^\s=,"'\\])/.test(t.slice(i, i + 300))) {
    // auth-param 列表：到最后一个值
    let j = i;
    let last = i;
    for (;;) {
      const mm = /^[A-Za-z][\w-]*[ \t]*=[ \t]*(?:"(?:[^"\\]|\\.)*"|[^\s,"'\\]+)/.exec(t.slice(j));
      if (!mm) break;
      last = j + mm[0].length;
      j = last;
      const sep = /^[ \t]*,[ \t]*/.exec(t.slice(j));
      if (!sep) break;
      j += sep[0].length;
    }
    return { start: i, end: last, marker: false };
  }
  const e = credentialRun(t, i);
  if (e > i) return { start: i, end: e, marker: false };
  if (q) {
    const j = nextUnescaped(t, i, q, false);
    if (j > i) return { start: i, end: j, marker: false };
  }
  return null;
}
function schemeAt(t: string, s: number): number {
  const m = /^[A-Za-z][A-Za-z0-9._~+/-]*/.exec(t.slice(s, s + 64));
  return m ? s + m[0].length : -1;
}
function isScheme(w: string) { return SCHEMES.includes(w.toLowerCase()); }

function authorization(c: Ctx, t: string, keyEnd: number, sepEnd: number, releases: Array<[number, number]>): void {
  let v = sepEnd;
  while (isHWS(t[v])) v++;
  const quoted = isQuote(t[v]) || t[v] === '`';
  if (quoted) v++;
  const pe = physEnd(t, v);
  const hard = (s: number, e: number) => emit(c, s, e, true, 'hdr.authorization');
  const release = (schemeStart: number, credStart: number) => { if (!quoted) releases.push([schemeStart, credStart]); };
  const sameLineScheme = (s: number): boolean => {
    const se = schemeAt(t, s);
    if (se < 0) return false;
    let w = se;
    while (isHWS(t[w])) w++;
    if (w === se && w < physEnd(t, s) && w < t.length) return false;
    if (w >= physEnd(t, s)) {
      // 方案词后到行尾
      if (!isScheme(t.slice(s, se))) { hard(s, se); return true; }
      const nl = nextNonBlankLine(t, w);
      if (nl < 0) { hard(s, se); return true; }
      const cs = firstNonBlank(t, nl);
      const cr = credentialAt(t, cs) ?? { start: cs, end: E(t, cs), marker: false };
      // 跨行凭据串遇到其后紧接空白或行尾的 ':' 时止于冒号之前（头名形态）
      for (let k = cr.start; k < cr.end; k++) if (t[k] === ':' && (isWS(t[k + 1]) || k + 1 >= t.length)) { cr.end = k; break; }
      if (!cr.marker) hard(cr.start, cr.end);
      if (RELEASE_SCHEMES.includes(t.slice(s, se).toLowerCase())) release(s, cs);
      return true;
    }
    const cr = credentialAt(t, w);
    if (!cr) return false;
    if (!cr.marker) hard(cr.start, cr.end);
    if (RELEASE_SCHEMES.includes(t.slice(s, se).toLowerCase())) release(s, w);
    return true;
  };
  if (v >= pe) {
    // 形态 Y：下一非空行
    const nl = nextNonBlankLine(t, v);
    if (nl < 0) return;
    const cs = firstNonBlank(t, nl);
    const se = schemeAt(t, cs);
    if (se > 0 && isScheme(t.slice(cs, se))) { if (sameLineScheme(cs)) return; }
    const e = credentialRun(t, cs);
    if (e > cs && t[e] !== ':') hard(cs, e);
    return;
  }
  if (sameLineScheme(v)) return;
  const se = schemeAt(t, v);
  if (se > 0 && isScheme(t.slice(v, se)) && se >= physEnd(t, v)) {
    const nl = nextNonBlankLine(t, se);
    if (nl < 0) { hard(v, se); return; }
  }
  const cr = credentialAt(t, v);
  if (cr && !cr.marker) hard(cr.start, cr.end);
}

export function simulate(t: string): { hard: Uint8Array; soft: Uint8Array; mask: Uint8Array; spans: Span[] } {
  const c: Ctx = { spans: [], pairs: [], skipLines: new Set() };
  const releases: Array<[number, number]> = [];
  const keys: Array<{ s: number; e: number }> = [];
  for (let i = 0; i < t.length; i++) {
    if (!isIdent(t[i]) || isIdent(t[i - 1])) continue;
    let j = i;
    while (isIdent(t[j])) j++;
    const k = t.slice(i, j).toLowerCase();
    if (SUFFIXES.some((s) => k.endsWith(s))) keys.push({ s: i, e: j });
    i = j - 1;
  }
  // 键字面量（局部候选：相邻两个未转义双引号之间，含反斜杠，闭引号后空白接 : 或 =）
  {
    const qs: number[] = [];
    for (let i = 0; i < t.length; i++) if (t[i] === '"' && !oddBackslashBefore(t, i)) qs.push(i);
    for (let k = 0; k + 1 < qs.length; k++) {
      const a = qs[k]!, b = qs[k + 1]!;
      const inner = t.slice(a + 1, b);
      if (!inner.includes('\\')) continue;
      let p = b + 1; while (isWS(t[p])) p++;
      if (t[p] !== ':' && t[p] !== '=') continue;
      let dec = inner;
      try { dec = JSON.parse('"' + inner + '"'); } catch { /* 宽松：保留原字节 */ }
      if (SUFFIXES.some((s) => dec.toLowerCase().endsWith(s))) keys.push({ s: a + 1, e: b });
    }
  }
  // fmt.bearer
  for (const m of t.matchAll(/\bBearer\s+([A-Za-z0-9._~+/=-]+)/gi)) {
    const s = (m.index ?? 0) + m[0].length - m[1]!.length;
    if (isMarkerAt(t, s - 1) < 0) emit(c, s, s + m[1]!.length, true, 'fmt.bearer');
  }
  // 先算分支 1 外层，以便内层跳过（按位置递增）
  for (const key of keys) {
    const ls = lineStart(t, key.s);
    if (c.skipLines.has(ls)) continue;
    let p = key.e;
    let keyQuoted = false;
    // 可选不配对闭引号记号
    if (t[p] === '\\') { const r = bsRun(t, p); if (isQuote(t[p + r])) { p += r + 1; keyQuoted = true; } }
    else if (isQuote(t[p])) { p++; keyQuoted = true; }
    // 键与分隔符之间：任意空白，跨行时跳过行号栏
    let q = p;
    for (;;) {
      while (q < t.length && isWS(t[q])) {
        if (isLT(t[q])) {
          const nls = nextLineStart(t, q - 0) ;
          q++;
          if (t[q - 1] === '\r' && t[q] === '\n') q++;
          const g = gutter(t, q);
          const kg = gutter(t, ls);
          if (g && kg && g[1] === kg[1] + 1) q = g[0];
          void nls;
          continue;
        }
        q++;
      }
      break;
    }
    if (oddBackslashBefore(t, q)) continue;
    let sep = '';
    for (const s of ['::=', ':=', '?=', '=>', '=', ':']) {
      if (t.startsWith(s, q)) {
        if (s === '=>' && !keyQuoted) continue;
        sep = s;
        break;
      }
    }
    if (!sep) continue;
    const sepEnd = q + sep.length;
    // pendingDifference DB-04 / DB-05（硬）
    if (sep === ':=') emit(c, q + 1, q + 2, true, 'kv.sep.retain:DB-04');
    if (sep === '=>') emit(c, q + 1, q + 2, true, 'kv.sep.retain:DB-05');
    const isAuth = t.slice(key.s, key.e).toLowerCase().endsWith('authorization');
    if (isAuth && (sep === ':' || sep === '=' || sep === ':=')) authorization(c, t, key.e, sepEnd, releases);
    let vs = sepEnd;
    while (isHWS(t[vs])) vs++;
    const bi = sep === ':' ? blockIndicatorEnd(t, vs) : -1;
    if (bi >= 0) emit(c, vs, bi, true, 'kv.dangling.retain:DB-06a');
    if (vs >= physEnd(t, vs) || vs >= structEnd(t, vs) || bi >= 0) {
      dangling(c, t, key.s, sep, sepEnd, bi);
      continue;
    }
    value(c, t, vs, keyQuoted, 'kv.assignment');
    if (sep === ':') typedValue(c, t, vs);
  }
  // 归并
  const n = t.length;
  const hard = new Uint8Array(n);
  const soft = new Uint8Array(n);
  for (const sp of c.spans) for (let i = sp.s; i < sp.e && i < n; i++) (sp.hard ? hard : soft)[i] = 1;
  // 定界补并：闭定界被遮而开定界可见时，开定界并入
  let changed = true;
  while (changed) {
    changed = false;
    for (const [o, cl, len] of c.pairs) {
      const closerMasked = hard[cl + len - 1] || soft[cl + len - 1];
      const openerMasked = hard[o] || soft[o];
      if (closerMasked && !openerMasked) { for (let i = o; i < o + len; i++) soft[i] = 1; changed = true; }
    }
  }
  // 放行：rel.auth-scheme（方案词加其后空白），rel.ze1
  const rel = new Uint8Array(n);
  for (const [a, b] of releases) for (let i = a; i < b; i++) rel[i] = 1;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = hard[i] || (soft[i] && !rel[i]) ? 1 : 0;
  // rel.ze1：软极大段只由运算符组成、≤3、两侧未遮
  let i = 0;
  while (i < n) {
    if (!mask[i]) { i++; continue; }
    let j = i;
    while (j < n && mask[j]) j++;
    const seg = t.slice(i, j);
    let allSoft = true;
    for (let k = i; k < j; k++) if (hard[k]) allSoft = false;
    if (allSoft && seg.length <= 3 && /^[=<>!|&]+$/.test(seg)) for (let k = i; k < j; k++) mask[k] = 0;
    i = j;
  }
  return { hard, soft, mask, spans: c.spans };
}

export function render(t: string, mask: Uint8Array): string {
  let out = '';
  let i = 0;
  while (i < t.length) {
    if (!mask[i]) { out += t[i]; i++; continue; }
    let j = i;
    while (j < t.length && mask[j]) j++;
    const seg = t.slice(i, j);
    if (onlyMarkers(t, i, j)) { out += seg; i = j; continue; }
    const nl = seg.replace(/[^\n\r]/g, '');
    if (seg.length >= 2 && isQuote(seg[0]) && seg[seg.length - 1] === seg[0]) out += seg[0] + '[redacted]' + seg[0] + nl;
    else out += '[redacted]' + nl;
    i = j;
  }
  return out;
}
