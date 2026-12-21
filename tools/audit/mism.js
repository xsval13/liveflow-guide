const fs=require('fs');const {make}=require('./env.js');const c=make();
const o=JSON.parse(fs.readFileSync('guide-now.json','utf8'));const re=new RegExp(process.argv[2],'i');
const G=require('path').resolve(process.env.GUIDE||'../data')+'/';const back={};
for(const f of fs.readdirSync(G+'idx')){const l=f.slice(0,-5);for(const e of JSON.parse(fs.readFileSync(G+'idx/'+f,'utf8')).ch){(back[e[e.length>2&&e[1].length<=3?2:1]]=back[e[e.length>2&&e[1].length<=3?2:1]]||[]).push(l+':'+e[0])}}
for(const e of JSON.parse(fs.readFileSync(G+'sport.json','utf8')).ch){(back[e[2]]=back[e[2]]||[]).push('sport/'+e[1]+':'+e[0])}
for(const [sid,name,g,id] of o){ if(!id||!re.test(g)) continue;
  const b=c.logoKeys(name),L=b.land||c.logoGroupLand(g);
  const keys=(back[id]||[]);const exact=keys.some(k=>k.split(':')[1]===b.keys[0]&&(k.startsWith(L+':')||k.startsWith('sport/'+L+':')));
  if(!exact) console.log(name,' => ',keys.slice(0,3).join(', '),' ['+L+'/'+b.keys[0]+']');
}
