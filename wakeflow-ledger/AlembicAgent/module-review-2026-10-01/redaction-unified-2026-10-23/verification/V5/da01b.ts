import { versions } from './lib.ts';
const words = ['Bearer','Basic','Token','Digest','Negotiate','NTLM','HOBA','Mutual','vapid','DPoP','PrivateToken','AWS4-HMAC-SHA256','SCRAM-SHA-256','SCRAM-SHA-1','Bot','OAuth','JWT','ApiKey','Key','bearer','BEARER'];
const forms = [(w: string) => `Authorization: ${w} SYNTHETICcred123`, (w: string) => `authorization=${w} SYNTHETICcred123`];
for (const form of forms) {
  for (const w of words) {
    const input = form(w);
    const idx = input.indexOf(w, 'authorization'.length);
    const res: string[] = [];
    for (const [id, f] of versions) {
      const out = f(input);
      // scheme word visible iff output contains the prefix up to and including scheme word
      const visible = out.startsWith(input.slice(0, idx + w.length));
      res.push(id + (visible ? ':vis' : ':MASK'));
    }
    console.log(JSON.stringify(input).padEnd(52), res.join(' '));
  }
}
