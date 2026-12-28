import { show } from './lib.ts';
show(['Authorization: Bearer {{token}}', 'Authorization: Bearer <YOUR_API_TOKEN>', 'curl -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com']);
