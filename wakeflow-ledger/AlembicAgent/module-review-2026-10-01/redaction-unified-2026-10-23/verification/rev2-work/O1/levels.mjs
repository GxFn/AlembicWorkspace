// O1 rev2: check the two level formulas of §4.4 against real JSON.stringify nesting (SYNTHETIC values only).
// newline bare at view depth d -> 2^(d-1) backslashes + n in the root text;
// wrapped quote for a key whose closing quote sits in view depth d -> (2^d - 1) backslashes + quote in the root text.
const nest = (obj, d) => { let t = JSON.stringify(obj); for (let i = 1; i < d; i++) t = JSON.stringify({ s: t }); return t; };
const unnest = (t, d) => { let v = JSON.parse(t); for (let i = 1; i < d; i++) v = JSON.parse(v.s); return v; };
for (let d = 1; d <= 4; d++) {
  // depth-d view holds {"password":"a\nb"} -> the newline is bare at view depth d+? : the string literal is in the depth-(d-1) view
  // root = nest(inner, d): inner object text lives at view depth d-1; its string value's newline is bare at view depth d.
  const root = nest({ password: 'SYNTHETICa\nSYNTHETICb', n: 1 }, d);
  const nl = '\\'.repeat(2 ** (d - 1)) + 'n';
  const seen = root.match(/\\+n/g).map((m) => m.length - 1);
  const keyQ = '\\'.repeat(2 ** (d - 1) - 1) + '"';
  const yNl = root.replace(/SYNTHETICa\\+nSYNTHETICb/, '[redacted]' + nl);
  let ok = true; try { const v = unnest(yNl, d); ok = v.password === '[redacted]\n'; } catch (e) { ok = false; }
  // wrapped: number value of key "n" at view depth d-1 -> key closing quote has 2^(d-1)-1 backslashes
  const wq = '\\'.repeat(2 ** (d - 1) - 1) + '"';
  const yW = root.replace(new RegExp(`(n${wq.replace(/\\/g, '\\\\')}:)1`), `$1${wq}[redacted]${wq}`);
  let okW = true; try { okW = unnest(yW, d).n === '[redacted]'; } catch (e) { okW = false; }
  console.log(`object at view depth ${d - 1}: newline escape backslashes in root = ${seen}; formula 2^(newline depth ${d} - 1) = ${2 ** (d - 1)}; decodes ok: ${ok}; key quote backslashes = ${2 ** (d - 1) - 1} = 2^(${d - 1}) - 1; wrapped ok: ${okW}`);
}
