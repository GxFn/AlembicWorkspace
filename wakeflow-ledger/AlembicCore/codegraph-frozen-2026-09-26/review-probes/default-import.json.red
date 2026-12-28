{
  "version": "1.6.0",
  "node": "v22.23.2",
  "files": {
    "dep.ts": "export function decoy() { return 1; }\nexport default function actual() { return 2; }\n",
    "use.ts": "import invoke from \"./dep\";\nexport function run() { invoke(); }\n"
  },
  "indexed": {
    "success": true,
    "filesIndexed": 2,
    "filesSkipped": 0,
    "filesErrored": 0,
    "nodesCreated": 6,
    "edgesCreated": 4,
    "errors": [],
    "durationMs": 37
  },
  "declaredExpectedTarget": "actual",
  "calls": [
    {
      "original": {
        "fromNodeId": "function:1cc9fe49369b5e56a9cec8757cf023ae",
        "referenceName": "invoke",
        "referenceKind": "calls",
        "line": 2,
        "column": 24,
        "filePath": "use.ts",
        "language": "typescript",
        "rowId": 3
      },
      "targetNodeId": "function:e5db1e3e4ac52edec51c414fbae4b875",
      "confidence": 0.9,
      "resolvedBy": "import",
      "target": {
        "id": "function:e5db1e3e4ac52edec51c414fbae4b875",
        "kind": "function",
        "name": "decoy",
        "qualifiedName": "decoy",
        "filePath": "dep.ts",
        "language": "typescript",
        "startLine": 1,
        "endLine": 1,
        "startColumn": 7,
        "endColumn": 37,
        "signature": "()",
        "visibility": null,
        "isExported": true,
        "isAsync": false,
        "isStatic": false,
        "isAbstract": false,
        "updatedAt": 1790473311195
      }
    }
  ]
}
