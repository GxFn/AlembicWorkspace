import re,sys
L=open('K2-r3.md',encoding='utf8').read().split('\n')
seg=open('K2/segmap3.txt').read().split('\n')
pat=re.compile(sys.argv[1]); w=int(sys.argv[2]) if len(sys.argv)>2 else 120
for i,l in enumerate(L):
    for m in pat.finditer(l):
        print(f'{seg[i]}:{i+1}: …{l[max(0,m.start()-w):m.end()+w]}…')
