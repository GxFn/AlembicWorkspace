// 按旧设计的分段边界（标题行）把 rev2/seg-<id>.md 拼回，输出到 rev2/design-rev2.md；缺失的分段保留旧文并报告。
const fs = require('fs');
const path = require('path');
const [src, segDir, out] = process.argv.slice(2);
const SEG = [
  ['S00', null], ['S0', '## 0. 一页摘要'], ['S1', '## 1. 需求基线、范围与原则'], ['S2', '## 2. 架构与模块'],
  ['S3h31', '## 3. 规则模型'], ['S32', '### 3.2 硬区间与软区间'], ['S33', '### 3.3 触发词：必要性由结构保证'],
  ['S34a', '### 3.4 格式层与 PEM'], ['S344', '#### 3.4.4 PEM：状态机加块覆盖'], ['S35', '### 3.5 关键字与赋值层'],
  ['S36', '### 3.6 来源层'], ['S37', '### 3.7 规则 fixture、来源说明与构建期校验'], ['S38', '### 3.8 封闭放行（`releases.ts`）'],
  ['S39', '### 3.9 历史规则归宿表'], ['S4h43', '## 4. 载体与渲染'], ['S44', '### 4.4 渲染（`render.ts`）'],
  ['S45', '### 4.5 有界窗口'], ['S46', '### 4.6 换行守恒、幂等、确定性'], ['S4748', '### 4.7 封闭词表'],
  ['S5', '## 5. 不变量'], ['S6', '## 6. 性能与线性论证'], ['S7', '## 7. 契约与兼容'],
  ['S8', '## 8. 有意差异逐条清单（交用户确认）'], ['S9', '## 9. 测试策略'], ['S10', '## 10. 与现有代码的映射'],
  ['S11', '## 11. 实施拆包'], ['S12', '## 12. 风险与回退'], ['S13', '## 13. 待用户确认事项'], ['SAPP', '## 附录 A　评审必须修正项对照'],
];
const lines = fs.readFileSync(src, 'utf8').split('\n');
const starts = SEG.map(([id, h]) => {
  if (h === null) { return 0; }
  const hits = lines.map((l, i) => (l === h ? i : -1)).filter((i) => i >= 0);
  if (hits.length !== 1) { throw new Error(`heading ${h} found ${hits.length} times`); }
  return hits[0];
});
for (let i = 1; i < starts.length; i++) { if (starts[i] <= starts[i - 1]) { throw new Error(`segment order broken at ${SEG[i][0]}`); } }
const parts = []; const report = [];
SEG.forEach(([id], i) => {
  const end = i + 1 < starts.length ? starts[i + 1] : lines.length;
  const old = lines.slice(starts[i], end).join('\n');
  const f = path.join(segDir, `seg-${id}.md`);
  if (fs.existsSync(f)) {
    let t = fs.readFileSync(f, 'utf8').replace(/\s+$/, '');
    parts.push(t); report.push(`${id}\treplaced\told=${old.length}\tnew=${t.length}`);
  } else {
    parts.push(old.replace(/\s+$/, '')); report.push(`${id}\tKEPT-OLD\told=${old.length}`);
  }
});
fs.writeFileSync(out, parts.join('\n\n') + '\n');
console.log(report.join('\n'));
