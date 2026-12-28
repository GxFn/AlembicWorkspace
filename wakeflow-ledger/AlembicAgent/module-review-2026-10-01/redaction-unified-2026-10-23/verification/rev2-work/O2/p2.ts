import { redactDeveloperText as H, redactDeveloperTextInContext as HC } from '../../../../src/agent/utils/Redaction.ts';
const Ht = (s: string) => HC(s, { kind: 'tool', tool: 'terminal.exec' } as never);
const Hs = (s: string) => HC(s, { kind: 'tool', tool: 'code.read', file: 'deploy/.env' } as never);
const v = (s: string) => { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } };
const cases = [
  '{"stdout":"export MONKEY=\'abc","exit":0}',
  '{"stdout":"export AUTHOR=\'abc","exit":0}',
  '{"stdout":"export MY_KEY=\'abc","exit":0}',
  '{"stdout":"export MONKEY=\\"abc","exit":0}',
  '{"stdout":"MONKEY=abc\\\\\\nmore","exit":0}',
  '{"stdout":"> X-Session-Id: abc","exit":0}',
  '{"stdout":"machine h login u password","b":"SYNTHETICpw"}',
  '["export MONKEY=\'abc", "SYNTHETICnext"]',
  '{"a":"name: \'abc","b":"x"}',
  '{"a":"name: x","b":"y"}',
];
for (const c of cases) {
  console.log('IN', c);
  for (const [n, f] of [['H', H], ['Ht', Ht], ['Hs', Hs]] as const) { const o = f(c); console.log('  ', n, v(o), o); }
}
