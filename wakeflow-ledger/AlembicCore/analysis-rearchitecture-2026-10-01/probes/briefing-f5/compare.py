import json, sys
before = json.load(open(sys.argv[1])); after = json.load(open(sys.argv[2]))
suffix = sys.argv[3] if len(sys.argv) > 3 else ':briefing'
def size(v): return len(json.dumps(v, ensure_ascii=False))
def short(v, n=8):
    if isinstance(v, list): return v[:n] + (['…+%d' % (len(v) - n)] if len(v) > n else [])
    return v
for key in sorted(before):
    if key not in after: print('MISSING after', key); continue
    same = before[key] == after[key]
    if not key.endswith(suffix):
        print(f'## {key}: identical={same} size {size(before[key])} -> {size(after[key])}')
        continue
    b, a = before[key], after[key]
    print(f'\n## {key}: identical={same} size {size(b)} -> {size(a)}')
    print('changed top-level keys:', [k for k in b if b.get(k) != a.get(k)], '| key order same:', list(b) == list(a))
    for label, v in (('BEFORE', b), ('AFTER', a)):
        ao = v.get('architectureOverview') or {}
        print(f'-- {label}')
        print('  style:', ao.get('style'))
        print('  layers:', [(l['name'], len(l['modules']), l.get('fileCount')) for l in ao.get('layers', [])])
        print('  keyInsights:', ao.get('keyInsights'))
        ext = ao.get('externalDeps') or []
        print('  externalDeps:', len(ext), short([e['name'] for e in ext], 14))
        ts = v.get('technologyStack') or []
        print('  technologyStack:', len(ts), short([(t['name'], t['role'], t.get('usedBy')) for t in ts], 5))
        dg = v.get('dependencyGraph') or {}
        nodes = dg.get('nodes') or []; edges = dg.get('edges') or []
        print('  dependencyGraph keys:', list(dg))
        print('  dependencyGraph nodes:', len(nodes), short([n if isinstance(n, str) else (n.get('label') or n.get('id')) for n in nodes], 12))
        print('  dependencyGraph edges:', len(edges), short(edges, 3))
        mc = v.get('mustCoverModules')
        print('  mustCoverModules:', None if not mc else (mc.get('totalLocalPackages'), [(m['name'], m.get('fileCount')) for m in mc.get('modules', [])][:10]))
        pn = v.get('panorama') or {}
        print('  panorama.layers:', short([(l.get('name'), len(l.get('modules', []))) for l in pn.get('layers', [])], 6))
        print('  panorama.couplingHotspots:', short(pn.get('couplingHotspots') or [], 8))
        print('  panorama.cyclicDependencies:', short(pn.get('cyclicDependencies') or [], 4))
        dims = v.get('dimensions') or []
        print('  evidenceStarters:', {d['id']: sorted((d.get('evidenceStarters') or {}).keys()) for d in dims if d.get('evidenceStarters')})
        print('  targets:', short([(t.get('name'), t.get('fileCount')) if isinstance(t, dict) else t for t in (v.get('targets') or [])], 8))
        print('  meta.responseSizeKB:', (v.get('meta') or {}).get('responseSizeKB'), 'warnings:', (v.get('meta') or {}).get('warnings'))
