// V3 核查：4.4 “按层级写成 (2^d − 1) 个反斜杠加 n” 与真实 JSON 嵌套编码对照。只读。
const inner = { password: 'x\ny' };
const lvl1 = JSON.stringify(inner);            // 第 1 层文本
const root = JSON.stringify({ a: lvl1 });       // 原文
const count = (s) => (s.match(/\\+n/g) || []).map((m) => m.length - 1);
console.log('root =', root, ' 换行转义的反斜杠数:', count(root));
const triple = JSON.stringify({ a: JSON.stringify({ b: lvl1 }) });
console.log('三层 root 换行转义反斜杠数:', count(triple));
// 设计渲染（d=2 写 2^2-1=3 个反斜杠 + n）
const yDesign = root.replace('x\\\\ny', '[redacted]' + '\\'.repeat(3) + 'n');
console.log('设计 y =', yDesign);
const y1 = JSON.parse(yDesign).a;
console.log('y 的第 1 层文本 =', JSON.stringify(y1), ' 含裸换行:', y1.includes('\n'));
try { JSON.parse(y1); console.log('第 1 层仍是合法 JSON'); } catch (e) { console.log('第 1 层不再是合法 JSON:', e.message); }
// HEAD 口径（render.ts:189 “k 个反斜杠加 n/r 是第 1 + log2(k) 层”）：第 2 层写 2 个反斜杠
const yHead = root.replace('x\\\\ny', '[redacted]' + '\\'.repeat(2) + 'n');
const h1 = JSON.parse(yHead).a;
console.log('按 2^(d-1) 写的第 1 层 =', JSON.stringify(h1), ' 合法:', (() => { try { JSON.parse(h1); return true; } catch { return false; } })());
