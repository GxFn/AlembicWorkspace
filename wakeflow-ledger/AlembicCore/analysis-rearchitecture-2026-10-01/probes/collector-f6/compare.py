"""比较两份采集探针输出（before / after），按项目逐项打印。"""
import json, sys
before = json.load(open(sys.argv[1])); after = json.load(open(sys.argv[2]))
KEYS = ['durationMs', 'requestTotal', 'requestCounts', 'fileCount', 'moduleCount', 'modulesAll', 'primaryLanguage',
        'secondaryLanguages', 'languageStats', 'presenterFiles', 'presenterModules', 'mapEdgeCount', 'mapCycles',
        'externalDeps', 'warningCount', 'gaps', 'allFiles', 'targets', 'warnings']
def show(label, value):
    print(f'  {label}: {json.dumps(value, ensure_ascii=False)}')
for project in sorted(before):
    b, a = before[project], after.get(project, {})
    print(f'\n## {project}')
    for key in KEYS:
        if key in b or key in a:
            flag = '' if b.get(key) == a.get(key) else '   <-- changed'
            print(f'- {key}: {json.dumps(b.get(key), ensure_ascii=False)} -> {json.dumps(a.get(key), ensure_ascii=False)}{flag}')
    for key in ('seeds', 'mapModules', 'hotspots', 'projectMapModules', 'warningSample'):
        if key in b or key in a:
            print(f'- {key} BEFORE ({len(b.get(key) or [])}):'); [print('    ', s) for s in (b.get(key) or [])]
            print(f'- {key} AFTER ({len(a.get(key) or [])}):'); [print('    ', s) for s in (a.get(key) or [])]
    if a.get('collection'):
        show('collection AFTER', a['collection'])
