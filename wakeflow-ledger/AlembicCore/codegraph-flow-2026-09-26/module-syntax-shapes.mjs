import '../../../AlembicCore/dist/core/ast/index.js';
import { getParserClass } from '../../../AlembicCore/dist/core/ast/parserInit.js';
import { plugin } from '../../../AlembicCore/dist/core/ast/lang-typescript.js';
const source = [
  'import Default, {a as local, type Shape} from "./dep";',
  'import * as ns from "./ns";',
  'import type {Other} from "./other";',
  'import "./side";',
  'const {a: renamed, ...rest} = require("./cjs");',
  'const lazy = () => import("./dynamic");',
  'export const first = 1, second = 2;',
  'export default function named() {}',
  'export default Default;',
  'export type {Shape};',
  'export {local as publicName} from "./reexport";',
  'export * as all from "./all";',
  'export * from "./star";',
].join('\n');
const Parser = getParserClass();
const parser = new Parser();
parser.setLanguage(plugin.getGrammar());
const tree = parser.parse(source);
try {
  for (const node of tree.rootNode.namedChildren) {
    console.log(JSON.stringify({ text: node.text, type: node.type, sexp: node.toString(), fields: Object.fromEntries(['source','name','alias','value','declaration','function','arguments'].map(key => [key,node.childForFieldName(key)?.text])), children: node.namedChildren.map(child => ({type:child.type,text:child.text})) }));
  }
} finally { tree.delete(); parser.delete(); }
