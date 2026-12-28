"""把一次探针输出里与项目结构有关的各段，摘成一份小的 JSON（供台账留存与人工对照）。"""
import json
import sys


def plugin_view(briefing):
    """Plugin 冷启动下发给宿主 Agent 之前对这几段做的摘要（节点数 / 边数 / 前 12 个节点，前 8 个热点，前 20 个子包）。"""
    graph = briefing.get('dependencyGraph') or {}
    panorama = briefing.get('panorama') or {}
    must = briefing.get('mustCoverModules')
    return {
        'dependencyGraph': {
            'nodeCount': len(graph.get('nodes', [])),
            'edgeCount': len(graph.get('edges', [])),
            'nodes': [n.get('label') for n in graph.get('nodes', [])[:12]],
        } if graph else None,
        'couplingHotspots': panorama.get('couplingHotspots', [])[:8],
        'mustCoverModules': [
            {'name': m['name'], 'fileCount': m['fileCount']} for m in must['modules'][:20]
        ] if must else None,
    }


def summarize(briefing):
    overview = briefing.get('architectureOverview') or {}
    graph = briefing.get('dependencyGraph') or {}
    nodes = graph.get('nodes', [])
    starters = {
        d['id']: {k: v.get('data') for k, v in (d.get('evidenceStarters') or {}).items()}
        for d in briefing.get('dimensions', []) if d.get('evidenceStarters')
    }
    return {
        'meta': {k: (briefing.get('meta') or {}).get(k) for k in ('responseSizeKB', 'compressionLevel', 'warnings')},
        'projectMeta.fileCount': (briefing.get('projectMeta') or {}).get('fileCount'),
        'architectureOverview': {
            'style': overview.get('style'),
            'layers': [
                {'name': l['name'], 'modules': len(l['modules']), 'fileCount': l['fileCount']}
                for l in overview.get('layers', [])
            ],
            'keyInsights': overview.get('keyInsights'),
            'externalDeps': overview.get('externalDeps'),
        },
        'technologyStack': briefing.get('technologyStack'),
        'dependencyGraph': {
            'nodeCount': len(nodes),
            'edgeCount': len(graph.get('edges', [])),
            'nodes': [[n.get('label'), n.get('fileCount'), n.get('dependentCount')] for n in nodes],
            'edgesSample': graph.get('edges', [])[:6],
        } if graph else None,
        'targets': [[t.get('name'), t.get('fileCount')] for t in briefing.get('targets', [])],
        'mustCoverModules': [
            {'name': m['name'], 'fileCount': m['fileCount'], 'keyFiles': m.get('keyFiles', [])[:3]}
            for m in briefing['mustCoverModules']['modules']
        ] if briefing.get('mustCoverModules') else None,
        'panorama.couplingHotspots': (briefing.get('panorama') or {}).get('couplingHotspots'),
        'panorama.cyclicDependencies': (briefing.get('panorama') or {}).get('cyclicDependencies'),
        'evidenceStarters': starters,
        'pluginColdStartView': plugin_view(briefing),
    }


result = {}
for spec in sys.argv[2:]:
    label, path = spec.split('=', 1)
    data = json.load(open(path))
    for key, value in data.items():
        if key.endswith(':briefing'):
            result[f'{label}:{key[:-len(":briefing")]}'] = summarize(value)
        elif key.endswith(':seeds'):
            # 只留名字、目录、种类与文件数；引用里带着探针机器上的绝对路径，不进台账。
            result[f'{label}:{key}'] = [
                {
                    'moduleName': seed.get('moduleName'),
                    'modulePath': seed.get('modulePath'),
                    'kind': seed.get('kind'),
                    'ownedFiles': seed['ownedFiles'] if isinstance(seed.get('ownedFiles'), int)
                    else len(seed.get('ownedFiles') or []),
                }
                for seed in value
            ]
json.dump(result, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print('written', sys.argv[1], len(json.dumps(result)))
