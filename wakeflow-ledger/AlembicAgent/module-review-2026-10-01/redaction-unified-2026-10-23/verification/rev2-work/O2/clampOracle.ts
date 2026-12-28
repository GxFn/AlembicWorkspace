// O2 rev2 一次性推演脚本：按 rev2 §4.1 的截断定义，计算每个锚点的 R（包含锚点的最内层 JSON 字符串字面量，
// 排除候选自身的引号键），并输出 R 的内侧终点（原文坐标）。只用于台账推演，不入仓。
// JSON 子串 = 整个视图 ∪ 每一行 ∪ 行内（可跨行）从深度 0 的 { 或 [ 起配平的片段；逐层视图链深度 ≤ 8。

type Lit = { iStart: number; iEnd: number; role: 'key' | 'value'; depth: number; text: string };

interface View { text: string; rs: number[]; re: number[]; depth: number }

function isEscapedQuote(t: string, i: number): boolean {
  let k = 0;
  for (let j = i - 1; j >= 0 && t[j] === '\\'; j--) k++;
  return k % 2 === 1;
}

// 严格 JSON 解析：返回终点或 -1；收集字符串 token（视图坐标的开、闭引号位置与角色）
function parseJson(s: string, from: number, to: number, out: Array<[number, number, 'key' | 'value']>): number {
  let i = from;
  const ws = () => { while (i < to && ' \t\n\r'.includes(s[i])) i++; };
  const str = (role: 'key' | 'value'): boolean => {
    if (s[i] !== '"') return false;
    const o = i; i++;
    while (i < to) {
      const c = s[i];
      if (c === '"') { out.push([o, i, role]); i++; return true; }
      if (c.charCodeAt(0) < 0x20) return false;
      if (c === '\\') {
        const n = s[i + 1];
        if (n === undefined || i + 1 >= to) return false;
        if ('"\\/bfnrt'.includes(n)) { i += 2; continue; }
        if (n === 'u' && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6)) && i + 6 <= to) { i += 6; continue; }
        return false;
      }
      i++;
    }
    return false;
  };
  const val = (): boolean => {
    ws();
    const c = s[i];
    if (c === '"') return str('value');
    if (c === '{') {
      i++; ws();
      if (s[i] === '}') { i++; return true; }
      for (;;) {
        ws(); if (!str('key')) return false; ws();
        if (s[i] !== ':') return false; i++;
        if (!val()) return false; ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return true; }
        return false;
      }
    }
    if (c === '[') {
      i++; ws();
      if (s[i] === ']') { i++; return true; }
      for (;;) {
        if (!val()) return false; ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return true; }
        return false;
      }
    }
    const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i, to));
    if (m) { i += m[0].length; return true; }
    return false;
  };
  const save = out.length;
  if (!val()) { out.length = save; return -1; }
  ws();
  if (i !== to) { out.length = save; return -1; }
  return i;
}

function shapeScan(v: View): Array<[number, number, 'key' | 'value', 'whole' | 'line' | 'fragment']> {
  const t = v.text;
  const res: Array<[number, number, 'key' | 'value', 'whole' | 'line' | 'fragment']> = [];
  const tryRange = (a: number, b: number, kind: 'whole' | 'line' | 'fragment') => {
    const out: Array<[number, number, 'key' | 'value']> = [];
    if (parseJson(t, a, b, out) >= 0) for (const o of out) res.push([...o, kind]);
  };
  tryRange(0, t.length, 'whole');
  let ls = 0;
  for (let i = 0; i <= t.length; i++) {
    if (i === t.length || t[i] === '\n') { if (i > ls) tryRange(ls, i, 'line'); ls = i + 1; }
  }
  // 片段：引号状态逐行重置，深度 0 的开括号到配平的闭括号
  let inStr = false; let depth = 0; let fragStart = -1;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '\n') { inStr = false; }
    if (inStr) { if (c === '"' && !isEscapedQuote(t, i)) inStr = false; continue; }
    if (c === '"' && !isEscapedQuote(t, i)) { inStr = true; continue; }
    if (c === '{' || c === '[') { if (depth === 0) fragStart = i; depth++; }
    else if (c === '}' || c === ']') { if (depth > 0) { depth--; if (depth === 0 && fragStart >= 0) { tryRange(fragStart, i + 1, 'fragment'); fragStart = -1; } } }
  }
  return res;
}

function decode(v: View, a: number, b: number): View {
  const text: string[] = []; const rs: number[] = []; const re: number[] = [];
  let i = a;
  while (i < b) {
    const c = v.text[i];
    if (c === '\\' && i + 1 < b) {
      const n = v.text[i + 1];
      const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
      if (n in map) { text.push(map[n]); rs.push(v.rs[i]); re.push(v.re[i + 1]); i += 2; continue; }
      if (n === 'u' && /^[0-9a-fA-F]{4}$/.test(v.text.slice(i + 2, i + 6)) && i + 6 <= b) {
        text.push(String.fromCharCode(parseInt(v.text.slice(i + 2, i + 6), 16))); rs.push(v.rs[i]); re.push(v.re[i + 5]); i += 6; continue;
      }
    }
    text.push(c); rs.push(v.rs[i]); re.push(v.re[i]); i++;
  }
  return { text: text.join(''), rs, re, depth: v.depth + 1 };
}

function regions(v: View): Array<[number, number]> {
  const t = v.text; const res: Array<[number, number]> = [];
  let open = -1;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '"' && !isEscapedQuote(t, i)) {
      if (open < 0) open = i; else { if (t.slice(open + 1, i).includes('\\')) res.push([open + 1, i]); open = -1; }
    }
  }
  if (open >= 0 && t.slice(open + 1).includes('\\')) res.push([open + 1, t.length]);
  return res;
}

export function literalForest(root: string): Lit[] {
  const lits: Lit[] = [];
  const rootView: View = { text: root, rs: [...root].map((_, i) => i), re: [...root].map((_, i) => i + 1), depth: 0 };
  const walk = (v: View) => {
    const toks = shapeScan(v);
    const byOpen = new Map<number, Lit>();
    for (const [o, c, role] of toks) {
      const iStart = v.re[o]; const iEnd = v.rs[c];
      const prev = byOpen.get(iStart);
      if (prev) { if (role === 'key') prev.role = 'key'; continue; }
      const lit: Lit = { iStart, iEnd, role, depth: v.depth, text: v.text.slice(o + 1, c) };
      byOpen.set(iStart, lit); lits.push(lit);
    }
    if (v.depth >= 8) return;
    for (const [a, b] of regions(v)) walk(decode(v, a, b));
  };
  walk(rootView);
  return lits;
}

export function clampFor(root: string, anchor: number, ownKeyWord?: string): { lit: Lit | null; end: number } {
  const lits = literalForest(root);
  let best: Lit | null = null;
  for (const l of lits) {
    if (anchor < l.iStart || anchor >= l.iEnd) continue;
    if (l.role === 'key' && ownKeyWord !== undefined && /^[\w$.-]+$/.test(l.text) && l.text.toLowerCase().endsWith(ownKeyWord)) continue;
    if (!best || l.iEnd - l.iStart < best.iEnd - best.iStart) best = l;
  }
  return { lit: best, end: best ? best.iEnd : root.length };
}

const cases: Array<[string, string, string]> = [
  // [名称, 输入, 锚点词]
  ['V4-major1 L pretty', '{\n  "password":\n    "SYNTHETICpw"\n}', 'password'],
  ['V4-major1 nested pretty', JSON.stringify({ stdout: '{\n  "password":\n    "SYNTHETICpw"\n}' }), 'password'],
  ['V4-major1 must-still D2', '{"a":"password=\'abc","token":"x"}', 'token'],
  ['V4-major2 kv empty', '{"a":"password=","b":"x"}', 'password'],
  ['V4-major2 inner empty', '{"stdout":"{\\"password\\": ","b":"x"}', 'password'],
  ['V4-major2 auth ${', '{"a":"Authorization: Bearer ${X","b":"x"}', 'authorization'],
  ['V4-major2 Ht export', '{"stdout":"export API_TOKEN=\'abc","exit":0}', 'token'],
  ['V4-major3 G', JSON.stringify({ o: JSON.stringify({ a: 'cfg = {"password": [1, 2', b: 1 }) }), 'password'],
  ['V4-major3 2', JSON.stringify({ o: JSON.stringify({ a: '{"password": "SYNTHunterm', b: 1 }) }), 'password'],
  ['V4-major3 3', JSON.stringify({ o: JSON.stringify({ a: 'x password="SYNTHunterm', b: 1 }) }), 'password'],
  ['V4-minor DB17 url arr', '["http://h:${X", "next", "items"]', '://'],
  ['V4-minor DB17 pg arr', '["postgres://u:${X", "y@h", "z"]', '://'],
  ['V4-minor embedded I', 'data: {"stdout":"cfg = {\\"password\\": [1, 2"}', 'password'],
  ['V4-minor embedded I2', 'resp={"a":"password=\'abc","b":"x"}', 'password'],
  ['V4 N ndjson', '{"a":"password=\'abc","b":"x"}\n{"c":1}', 'password'],
  ['V4 T key outer', '{"password":"{\\"a\\":\\"b\\"}","c":"d"}', 'password'],
  ['V4 C wrapped', '{"stdout":"{\\"password\\": 12345678}"}', 'password'],
  ['probe9 u0022 L2', '{"o":"{\\"i\\":\\"{\\\\u0022password\\\\u0022: 12345678}\\"}"}', 'password'],
  ['probe9 u0022 L1', '{"stdout":"{\\u0022password\\u0022: 12345678}"}', 'password'],
  ['probe10 pem obj', '{"a":"-----BEGIN PRIVATE KEY-----\\nMIIEv","b":"x","c":[1,2]}', '-----begin'],
  ['own key not pure ident', '{"password=\'x": 1, "b": 2}', 'password'],
];

for (const [name, input, word] of cases) {
  const at = input.toLowerCase().indexOf(word);
  const r = clampFor(input, at, word === '://' || word.startsWith('-') ? undefined : word);
  const desc = r.lit ? `R depth=${r.lit.depth} role=${r.lit.role} interior(root)=${JSON.stringify(input.slice(r.lit.iStart, r.lit.iEnd))} clampEnd=${r.end} after=${JSON.stringify(input.slice(r.end))}` : 'R=none（不截断）';
  console.log(`${name}\n  IN ${JSON.stringify(input)}\n  anchor@${at} ${desc}`);
}
