import { derive, fmt } from './sim.ts';
const cases: Array<[string, any]> = [
  ['Cookie: sid=api_key=token=secret=password=; x=1', undefined],
  ['Cookie: sid=api_key=token=SYNTHETICcookie123', undefined],
  ['Cookie: sid=SYNTHa; api_key=SYNTHb; token=SYNTHc', undefined],
  ['Authorization: Basic SYNTHETICabc Password=SYNTHETICpw', undefined],
  ['password=token=secret=SYNTHETICchain1', undefined],
  ['api_key=password=SYNTHETICchain2 tail', undefined],
  ["DB_PASSWORD=SYNTHETICpw1\n  case 'x':\n    return 1;\n  }\n},\n{", { tool: 'code.read', file: 'src/ForgotPassword.tsx' }],
  ['export TOKEN=api_key=SYNTHETICenv1', { tool: 'terminal.exec' }],
];
for (const [x, ctx] of cases) {
  const d = derive(x, ctx);
  console.log('INPUT', JSON.stringify(x), 'ctx', JSON.stringify(ctx ?? 'unknown'));
  console.log('  OUT    ', JSON.stringify(d.out), 'rounds', d.report.rounds);
  console.log('  m(H)   ', fmt(x, d.m));
  console.log('  cascade', fmt(x, d.cascade));
}
