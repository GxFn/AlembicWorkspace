import re,collections
L=open('K2-r2.md',encoding='utf8').read().split('\n')
seg=open('K2/segmap2.txt').read().split('\n')
pat=re.compile(r'\b(QD|DB|DA|DF|DC|MM|BL)-(\d+)([a-z]?)')
# definitions: in sec 8 (2540-2765) and 13 (3629-3998): lines starting with defining pattern
defs=collections.defaultdict(list)
for i,l in enumerate(L):
    ln=i+1
    if 2540<=ln<=2765 or 3629<=ln<=3998:
        m=re.match(r'^\s*(?:[-*|]\s*)?(?:\*\*)?\s*((?:QD|DB|DA|DF|DC|MM|BL)-\d+[a-z]?)',l)
        if m: defs[m.group(1)].append(ln)
refs=collections.defaultdict(list)
for i,l in enumerate(L):
    for m in pat.finditer(l):
        refs[m.group(1)+'-'+m.group(2)+m.group(3)].append(i+1)
def base(x): return re.sub(r'[a-z]$','',x)
defb=set(base(d) for d in defs)
for r in sorted(refs):
    if r not in defs and base(r) not in defb:
        print('UNDEF',r,[(n,seg[n-1]) for n in refs[r][:6]])
print('---defs only once referenced (self)')
for d in sorted(defs):
    others=[n for n in refs[d] if n not in defs[d]]
    if not others: print('NOREF',d,defs[d])
print('---suffix refs')
for r in sorted(refs):
    if re.search(r'[a-z]$',r): print(r, 'DEF' if r in defs else 'nodef', refs[r][:8])
print('---defs')
print(sorted(defs.keys()))
dups={d:v for d,v in defs.items() if len(v)>1}
print('multi-def',dups)
