// 从 AlembicAgent 仓根执行；只导入本地 dist，不调用网络、不改产品代码。
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.cwd();
const local = (file) => import(pathToFileURL(path.join(root, 'dist', file)).href);
const { measureLlmInputAssembly } = await local('agent/runtime/LLMInputMeasurement.js');
const { validateLlmInputSize } = await local('agent/runtime/llmInput.js');
const { toSdkPrompt } = await local('ai/transport/sdkProtocol.js');
const { estimateProviderHistoryTokens } = await local('agent/context/ContextWindow.js');
const { cleanFinalAnswer } = await local('agent/runtime/finalAnswer.js');
const messages = [
  { role: 'user', content: 'inspect' },
  { role: 'assistant', content: null, reasoningContent: 'synthetic '.repeat(10000),
    toolCalls: [{ id: 'read-1', name: 'code', args: { action: 'read', params: { filePath: 'sample.ts' } } }] },
  { role: 'tool', toolCallId: 'read-1', name: 'code', content: 'const sample = 1;' },
];
const assembly = { dynamicContext: null, inputLayerMessage: null, messages, metadata: {}, providerMessages: messages, sections: [], stageProfile: 'generic', systemPrompt: 'test' };
const measured = measureLlmInputAssembly(assembly);
const prompt = toSdkPrompt(messages, 'test', 'deepseek', 'deepseek-chat', 'chat', 'fixture');
const reasoningChars = prompt.flatMap(m => Array.isArray(m.content) ? m.content : [])
  .filter(p => p.type === 'reasoning').reduce((n, p) => n + p.text.length, 0);
const r1 = { id: 'R1', measuredTokens: measured.estimatedTokens,
  contextWindowHistoryTokens: estimateProviderHistoryTokens(messages), budgetTokens: 1000,
  guard: validateLlmInputSize({ maxProviderInputTokens: 1000 }, measured), sdkReasoningChars: reasoningChars };
const examples = ['```', '~~~'].map(fence => {
  const input = `文档示例：\n${fence}text\n[MEMORY:demo]\n此行是示例内容，必须保留\n[/MEMORY]\n${fence}`;
  const output = cleanFinalAnswer(input);
  return { fence, input, output, preserved: output.includes('此行是示例内容') };
});
const reproduced = r1.guard.ok && r1.contextWindowHistoryTokens > r1.budgetTokens && reasoningChars === 100000 && examples.every(e => !e.preserved);
console.log(JSON.stringify({ purpose: 'read-only defect reproduction, not a production validation', reproduced, probes: [r1, { id: 'R2', examples }] }, null, 2));
if (!reproduced) process.exitCode = 1;
