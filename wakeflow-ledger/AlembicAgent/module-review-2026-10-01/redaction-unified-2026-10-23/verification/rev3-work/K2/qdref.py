import re,sys
L=open('K2-r1.md',encoding='utf8').read().split('\n')
heads=[]
for i,l in enumerate(L):
    m=re.match(r'^(#{2,4}) (\d+(?:\.\d+)*)[ .　]',l)
    if m: heads.append((i,m.group(2)))
def sec_text(sec):
    # all lines whose heading number starts with sec
    out=[]
    for k,(i,num) in enumerate(heads):
        if num==sec or num.startswith(sec+'.'):
            end=heads[k+1][0] if k+1<len(heads) else len(L)
            out+=L[i:end]
    return '\n'.join(out)
# find QD items in 13.2-13.4
start=[i for i,l in enumerate(L) if l.startswith('### 13.2')][0]
end=[i for i,l in enumerate(L) if l.startswith('### 13.5')][0]
cur=None;items={}
for i in range(start,end):
    m=re.match(r'^\*\*(QD-\d+)',L[i])
    if m: cur=m.group(1); items[cur]=[]
    elif cur: items[cur].append(L[i])
for qd,lines in items.items():
    zl=[l for l in lines if l.lstrip('- ').startswith('正文')]
    if not zl: print(qd,'NO 正文 line'); continue
    refs=re.findall(r'§(\d+(?:\.\d+)*)',' '.join(zl))
    miss=[r for r in refs if qd not in sec_text(r)]
    print(qd, 'refs',refs,'MISSING',miss)
