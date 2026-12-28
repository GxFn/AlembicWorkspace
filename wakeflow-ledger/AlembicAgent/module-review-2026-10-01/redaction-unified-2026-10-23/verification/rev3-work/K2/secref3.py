import re
L=open('K2-r3.md',encoding='utf8').read().split('\n')
seg=open('K2/segmap3.txt').read().split('\n')
secs=set()
for l in L:
    m=re.match(r'^(#{2,4}) (\d+(?:\.\d+)*)[ .　]',l)
    if m: secs.add(m.group(2))
for i,l in enumerate(L):
    for m in re.finditer(r'(?:第 ?(\d+(?:\.\d+)*) ?节|§(\d+(?:\.\d+)*))',l):
        s=m.group(1) or m.group(2)
        if s not in secs:
            print(i+1,seg[i],s,l[max(0,m.start()-40):m.end()+20])
