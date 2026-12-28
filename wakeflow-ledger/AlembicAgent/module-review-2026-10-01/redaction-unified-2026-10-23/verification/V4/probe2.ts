import { redactDeveloperText as H } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
const cases: Record<string, string> = {
  U1_url_unbalanced_group: '{"a":"postgres://app:${DB_PASS:-SYNTHETICpw","b":"x"}',
  U2_url_unbalanced_group_esc: '{"a":"postgres:\\/\\/app:${DB_PASS:-SYNTHETICpw","b":"x"}',
  U3_nested_url_unbalanced: '{"o":"{\\"u\\":\\"postgres://app:${DB_PASS:-SYNTHETICpw\\",\\"b\\":\\"x\\"}"}',
  U4_url_unbalanced_two_lines: '{"a":"postgres://app:${DB_PASS:-SYNTHETICpw","b":"x"}\n{"c":"d"}',
  U5_url_group_in_value_then_key: '{"a":"postgres://app:${X","token":"SYNTHETICtok"}',
  V1_nested_double_single: '{"o":"{\\"a\\":\\"password=\'abc\\",\\"b\\":\\"x\\"}","c":"keep"}',
  V2_escaped_container_bare_key: '{"stdout":"token: [\\"SYNTHa\\", 1","b":"x"}',
  V3_container_reading_in_literal: '{"stdout":"password = {a: 1","b":"x"}',
  V4_unterminated_double_in_literal_key_after: '{"stdout":"x password=\\"abc","token":"SYNTHETICt"}',
  V5_wrapped_bool_nested2: '{"o":"{\\"i\\":\\"{\\\\\\"token\\\\\\": true}\\"}"}',
  V6_bare_key_number_in_literal: '{"stdout":"password: 12345678"}',
  V7_python_esc_repr: '{"stdout":"{\\\\\'password\\\\\': \\\\\'SYNTHpw\\\\\'}"}',
};
function valid(s: string): string { try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; } }
for (const [name, input] of Object.entries(cases)) {
  console.log(`== ${name}  input-valid=${valid(input)}`);
  console.log(`   IN : ${input}`);
  for (const [n, f] of [['v0', v0], ['v1', v1], ['v2', v2], ['v3', v3], ['H', H]] as const) {
    const out = f(input);
    console.log(`   ${n.padEnd(3)}: ${valid(out).padEnd(7)} ${out}`);
  }
}
