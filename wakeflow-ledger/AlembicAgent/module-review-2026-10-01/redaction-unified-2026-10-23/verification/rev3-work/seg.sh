#!/bin/bash
# usage: seg.sh pattern  -> prints seg:line: text (truncated)
awk -v pat="$1" 'BEGIN{split("1 S00 21 S0 101 S1 159 S2 607 S3h31 648 S32 676 S33 694 S34a 794 S344 896 S35 1191 S36 1217 S37 1284 S38 1439 S39 1490 S4h43 1727 S44 1772 S45 1793 S46 1950 S4748 2000 S5 2048 S6 2445 S7 2533 S8 2759 S9 3243 S10 3303 S11 3561 S12 3619 S13 4023 SAPP",a," "); n=0; for(i=1;i<=length(a);i+=2){n++; st[n]=a[i]; nm[n]=a[i+1]}} {s=""; for(i=1;i<=n;i++) if(NR>=st[i]) s=nm[i]; if($0 ~ pat) print s":"NR": "substr($0,1,LIM)}' LIM=${2:-400} K1-r1.md
