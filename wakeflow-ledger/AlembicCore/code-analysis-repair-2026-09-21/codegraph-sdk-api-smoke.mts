import codegraph from '@colbymchenry/codegraph';
import type { ExtractionResult } from '@colbymchenry/codegraph';

export async function extractFixture(root: string): Promise<ExtractionResult> {
  const graph = await codegraph.CodeGraph.init(root, { index: false });
  try {
    await codegraph.loadGrammarsForLanguages(['typescript']);
    return graph.extractFromSource('fixture.ts', 'export class Fixture {}');
  } finally {
    graph.close();
  }
}
