import re
L=open('K2-r3.md',encoding='utf8').read().split('\n')
seg=open('K2/segmap3.txt').read().split('\n')
pat=re.compile(r'\b(QD|DB|DA|DF|DC|MM|BL)-(\d+)([a-z]?)')
defs={}
for i,l in enumerate(L):
    m=re.match(r'^\|\s*\**((?:QD|DB|DA|DF|DC|MM|BL)-\d+[a-z]?)',l)
    if m: defs.setdefault(m.group(1),[]).append(i+1)
    m=re.match(r'^(?:- )?\*\*((?:QD|DB|DA|DF|DC|MM|BL)-\d+[a-z]?)',l)
    if m: defs.setdefault(m.group(1),[]).append(i+1)
    m=re.match(r'^#+ .*?((?:QD|DB|DA|DF|DC|MM|BL)-\d+[a-z]?)',l)
refs={}
for i,l in enumerate(L):
    for m in pat.finditer(l):
        k=m.group(1)+'-'+m.group(2)+m.group(3)
        refs.setdefault(k,[]).append(i+1)
base=lambda k: re.sub(r'[a-z]$','',k)
print('DEFS', sorted(defs, key=lambda k:(k[:2],int(re.findall(r'\d+',k)[0]))))
for k in sorted(refs):
    if k not in defs and base(k) not in defs:
        print('UNDEF',k,[(n,seg[n-1]) for n in refs[k][:6]])
for k,v in defs.items():
    if len(v)>1: print('MULTIDEF',k,v)
