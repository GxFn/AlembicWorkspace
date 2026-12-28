import { show } from './lib.ts';
show([
  "const s = 'a\\nb';\nconst password = 'SYNTHETICpw123';\nconst other = 1;",
  "PRIVATE_KEY='line1\\nline2'\nDB_PASSWORD=SYNTHETICpw123\nAPI_HOST=internal.example",
  "x = 'foo\\nbar'\ntoken = SYNTHETICtok123456\ny = 2",
  "print('hello\\nworld')\nAPI_KEY=glpat-SYNTHETICabcdefghijkl\n",
]);
