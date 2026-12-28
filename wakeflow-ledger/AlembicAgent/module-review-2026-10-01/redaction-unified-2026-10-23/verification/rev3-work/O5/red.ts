import * as R from '../../../../src/agent/utils/Redaction.ts';
const ins = ['{"a":"password=\'abc","b":"x"}', '{"a":"password=","b":"x"}', 'let token: Record<string, string> = SYNTHETICrec;'];
for (const x of ins) {
  const out = (R as any).redactDeveloperText(x);
  let ok = true; try { JSON.parse(out); } catch { ok = false; }
  console.log(JSON.stringify(x), '=>', JSON.stringify(out), 'json:', ok);
  for (const tool of ['terminal.exec']) {
    const f = (R as any).redactDeveloperTextInContext;
    if (f) { const o2 = f(x, { tool }); let ok2=true; try{JSON.parse(o2)}catch{ok2=false}; console.log('  Ht', JSON.stringify(o2), ok2); }
  }
}
