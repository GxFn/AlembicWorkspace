import { redactDeveloperText as H, redactDeveloperTextInContext as HC } from '../../../src/agent/utils/Redaction.ts';
import { redactDeveloperText as v0 } from '../../../test/fixtures/redaction-baselines/redaction-at-246055e.ts';
import { redactDeveloperText as v1 } from '../../../test/fixtures/redaction-baselines/redaction-at-1b394ce.ts';
import { redactDeveloperText as v2 } from '../../../test/fixtures/redaction-baselines/redaction-at-d113986.ts';
import { redactDeveloperText as v3 } from '../../../test/fixtures/redaction-baselines/redaction-at-b60a61e.ts';

const cases: Record<string, string> = {
  A_container_unclosed: '{"stdout":"cfg = {\\"password\\": [1, 2"}',
  B_unterminated_after_newline: '{"stdout":"{\\"pass\\": 1}\\npassword: \\"unterminated"}',
  C_wrapped_number: '{"stdout":"{\\"password\\": 12345678}"}',
  D_single_quote_unterminated: '{"a":"password=\'abc","b":"x"}',
  D2_token_after: '{"a":"password=\'abc","token":"SYNTHETICx"}',
  E_url_no_at: '{"a":"see https://user:SYNTHETICpw and more","b":"x"}',
  E2_url_no_at_end: '{"a":"https://user:SYNTHETICpw","b":"x"}',
  E3_url_escaped_slash: '{"a":"https:\\/\\/user:SYNTHETICpw","b":"x"}',
  F_nested_single_quote: '{"o":"{\\"a\\":\\"password=\'abc\\",\\"b\\":\\"x\\"}"}',
  G_nested_container: '{"o":"{\\"a\\":\\"cfg = {\\\\\\"password\\\\\\": [1, 2\\",\\"b\\":1}"}',
  H_nested_wrapped_number: '{"o":"{\\"i\\":\\"{\\\\\\"password\\\\\\": 12345678}\\"}"}',
  I_embedded_container: 'data: {"stdout":"cfg = {\\"password\\": [1, 2"}',
  I2_embedded_single: 'resp={"a":"password=\'abc","b":"x"}',
  J_u0022_key: '{"stdout":"{\\u0022password\\u0022: 12345678}"}',
  K_escaped_value_unterminated: '{"stdout":"password=\\"SYNTHETICv"}',
  K2_escaped_value_unterminated_more: '{"stdout":"password=\\"SYNTHETICv","b":"x"}',
  L_pretty_newline_after_colon: '{\n  "password":\n    "SYNTHETICpw"\n}',
  M_nested_url: '{"o":"{\\"u\\":\\"https://user:SYNTHETICpw\\",\\"b\\":\\"x\\"}"}',
  N_ndjson: '{"a":"password=\'abc","b":"x"}\n{"c":1}',
  O_key_literal_escape_number: '{"pass\\u0077ord": 12345678}',
  P_nested_unterminated_escaped: '{"stdout":"{\\"password\\": \\"SYNTHunterm"}',
  Q_python_repr_in_json: '{"stdout":"{\'password\': 12345678}"}',
  R_esc_single_key: '{"stdout":"{\\\\\'password\\\\\': 12345678}"}',
  S_dangling_in_literal: '{"stdout":"password:\\n  SYNTHETICnext","b":"x"}',
  T_key_outer_value_inner: '{"password":"{\\"a\\":\\"b\\"}","c":"d"}',
  U_token_wrapped_bool: '{"stdout":"{\\"token\\": true, \\"x\\": 1}"}',
};

function valid(s: string): string {
  try { JSON.parse(s); return 'ok'; } catch { return 'INVALID'; }
}
const impls: Array<[string, (s: string) => string]> = [['v0', v0], ['v1', v1], ['v2', v2], ['v3', v3], ['H', H], ['Ht', (s) => HC(s, { kind: 'tool', tool: 'terminal' } as never)]];
for (const [name, input] of Object.entries(cases)) {
  console.log(`== ${name}  input-valid=${valid(input)}`);
  console.log(`   IN : ${JSON.stringify(input)}`);
  for (const [iname, f] of impls) {
    let out: string;
    try { out = f(input); } catch (e) { out = `THROW ${(e as Error).message}`; }
    console.log(`   ${iname.padEnd(3)}: ${valid(out).padEnd(7)} ${JSON.stringify(out)}`);
  }
}
