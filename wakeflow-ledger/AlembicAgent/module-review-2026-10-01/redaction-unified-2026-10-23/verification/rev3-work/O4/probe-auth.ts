import { versions } from '../../V5/lib.ts';
const inputs = [
  'Authorization: Bearer {{token}}',
  'Authorization: Bearer <YOUR_API_TOKEN>',
  'Authorization: Bearer $GITHUB_TOKEN',
  'Authorization: Basic $CREDS',
  '5: token:\n6: SYNTHETICv',
  'let token: Record<string, string> = SYNTHETICrec;',
  'let token: T = a < b, c = SYNTHETICcmp;',
  'let token: Map<string, number> = SYNTHETICmap;',
  'const token: Array<Array<string>> = SYNTHETICarr;',
];
for (const input of inputs) {
  console.log('INPUT ' + JSON.stringify(input));
  for (const [id, f] of versions) {
    const o1 = f(input);
    console.log('  ' + id.padEnd(4) + JSON.stringify(o1));
  }
}
