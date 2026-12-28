const fs=require('fs');const path=require('path');
const ids=['S00','S0','S1','S2','S3h31','S32','S33','S34a','S344','S35','S36','S37','S38','S39','S4h43','S44','S45','S46','S4748','S5','S6','S7','S8','S9','S10','S11','S12','S13','SAPP'];
const dir=process.argv[2];let out=[];
ids.forEach((id,i)=>{let t=fs.readFileSync(path.join(dir,`seg-${id}.md`),'utf8').replace(/\s+$/,'');t.split('\n').forEach(()=>out.push(id));if(i<ids.length-1)out.push(id);});
fs.writeFileSync(process.argv[3],out.join('\n')+'\n');
