// Why do type-target edges fail to align with own declarations?
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPlugins } from '<WORKSPACE>/AlembicCore/src/core/ast/index.js';
import { readFileSyntaxEvidence } from '<WORKSPACE>/AlembicCore/src/core/facts/fileSyntaxEvidence.js';
import { indexWithCodeGraphNative } from '<WORKSPACE>/AlembicCore/src/infrastructure/analysis/CodeGraphNativeIndex.js';

const SCRATCH = path.resolve(import.meta.dirname, '..');
function walk(dir: string, root: string, acc: { relativePath: string; absolutePath: string }[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.codegraph', 'Tests', 'Pods', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, root, acc);
    else if (/\.swift$/.test(entry.name)) acc.push({ relativePath: path.relative(root, full).split(path.sep).join('/'), absolutePath: full });
  }
  return acc;
}
it.runIf(process.env.PROBE_PART === 'align')('align', async () => {
  await loadPlugins();
  const root = fs.realpathSync(path.join(SCRATCH, 'native', 'bilidili'));
  const files = walk(root, root);
  const dataRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'alembic-align-probe-')));
  const result = await indexWithCodeGraphNative({ dataRoot, files });
  const own = new Map<string, { name: string; kind: string; line: number }[]>();
  for (const file of files) {
    const text = fs.readFileSync(file.absolutePath, 'utf8');
    const evidence = readFileSyntaxEvidence({ text, filePath: file.relativePath, lineCount: text.split('\n').length }, false);
    own.set(file.relativePath, evidence.symbols.symbols.map((symbol) => ({ name: symbol.qualifiedName ?? symbol.name, kind: symbol.kind, line: (symbol.declarationRange ?? symbol.range).startLine })));
  }
  const reasons: Record<string, number> = {};
  const samples: string[] = [];
  for (const edge of result.edges) {
    if (edge.kind === 'calls' || edge.kind === 'imports') continue;
    const symbols = own.get(edge.to.filePath) ?? [];
    const atLine = symbols.filter((symbol) => symbol.line === edge.to.startLine);
    const named = symbols.filter((symbol) => symbol.name === edge.to.name || symbol.name === edge.to.qualifiedName.replaceAll('::', '.'));
    const typeKinds = ['class', 'struct', 'enum', 'interface', 'type'];
    let reason = 'aligned';
    if (!atLine.some((symbol) => symbol.name.split('.').at(-1) === edge.to.name && typeKinds.includes(symbol.kind))) {
      const sourceLine = fs.readFileSync(path.join(root, edge.to.filePath), 'utf8').split('\n')[edge.to.startLine - 1]?.trim() ?? '';
      reason = /^(public |private |internal |fileprivate |final |open )*extension\b/.test(sourceLine)
        ? 'target-is-extension'
        : named.length === 0
          ? 'own-has-no-such-symbol'
          : named.some((symbol) => typeKinds.includes(symbol.kind))
            ? `own-type-at-other-line`
            : 'own-symbol-not-a-type';
      if (reason !== 'target-is-extension' && samples.length < 30) samples.push(`${reason}: ${edge.kind} ${edge.to.filePath}:${edge.to.startLine} ${edge.to.qualifiedName} (${edge.to.kind}) src="${sourceLine.slice(0, 70)}" ownNamed=${JSON.stringify(named.slice(0, 3))} ownAtLine=${JSON.stringify(atLine.slice(0, 3))}`);
    }
    reasons[`${edge.kind}:${reason}`] = (reasons[`${edge.kind}:${reason}`] ?? 0) + 1;
  }
  fs.rmSync(dataRoot, { recursive: true, force: true });
  fs.writeFileSync(path.join(import.meta.dirname, 'out', 'N-align.json'), JSON.stringify({ reasons, samples }, null, 1));
});
