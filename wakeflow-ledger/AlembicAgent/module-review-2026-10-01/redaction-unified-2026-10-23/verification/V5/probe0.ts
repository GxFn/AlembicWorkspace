import { redactDeveloperText } from '../../../src/agent/utils/Redaction.ts';
console.log(JSON.stringify(redactDeveloperText('password=SYNTHETICvalue123')));
