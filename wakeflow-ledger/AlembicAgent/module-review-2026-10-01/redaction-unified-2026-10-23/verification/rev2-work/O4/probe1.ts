import { versions } from '../../V5/lib.ts';
const inputs = [
  'password := "SYNTHETICq"',
  "'password' => 'SYNTHETICr'",
  '5: token:\n6: SYNTHETICv',
  '10: const password =\n11: getPassword();',
  'Authorization:\n  Bearer SYNTHETICtok123',
  'Authorization: Bearer "SYNTHETICtok123"',
  'Authorization: Bearer {{token}}',
  'Authorization: Bearer $GITHUB_TOKEN',
  'Authorization: Bearer [redacted-token]',
  '10| password:\n11| SYNTHETICv',
];
for (const input of inputs) {
  console.log('INPUT ' + JSON.stringify(input));
  for (const [id, f] of versions) {
    const o1 = f(input); const o2 = f(o1);
    console.log('  ' + id.padEnd(4) + JSON.stringify(o1) + (o1 === o2 ? '' : '  2nd=' + JSON.stringify(o2)));
  }
}
