const fs=require('fs');const {make}=require('./env.js');const c=make();
const G=require('path').resolve(process.env.GUIDE||'../data')+'/';const idx={};
function load(l){if(!idx[l]){try{idx[l]=JSON.parse(fs.readFileSync(G+'idx/'+l+'.json','utf8')).ch}catch(e){idx[l]=[]}}return idx[l]}
const sport=JSON.parse(fs.readFileSync(G+'sport.json','utf8')).ch;
const TW={cz:['sk'],sk:['cz'],se:['no','dk','fi'],no:['se','dk','fi'],dk:['no','se','fi'],fi:['se','no','dk'],at:['de'],de:['at']};
function lev(a,b){const m=a.length,n=b.length;if(Math.abs(m-n)>3)return 9;let p=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=m;i++){let q=[i];for(let j=1;j<=n;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[n]}
const o=JSON.parse(fs.readFileSync('guide-now.json','utf8'));
const core=new RegExp(process.argv[2]||'^(czech|slovakia)','i');
const res=[];
for(const [sid,name,g,id] of o){ if(id||!core.test(g)) continue;
  if(/^\[|^\(\d/.test(name)) continue; // event names
  const b=c.logoKeys(name),L=b.land||c.logoGroupLand(g),k=b.keys[0]||''; if(k.length<2) continue;
  const lands=[L].concat(TW[L]||[]);let best=null;
  for(const l of lands){for(const e of load(l)){const key=e[0];let s=99;
    if(key===k+'channel'||key===k+'tv'||key===k+'hd')s=1;else if(k.length>=4&&(key.startsWith(k)||k.startsWith(key))&&Math.abs(key.length-k.length)<=4)s=2+Math.abs(key.length-k.length)/10;
    else if(k.replace(/\D/g,'')===key.replace(/\D/g,'')&&k.length>=5){const d=lev(k,key);if(d<=2)s=3+d}
    if(s<99&&(!best||s<best.s))best={s,key,land:l,id:e[e.length>2?1:1]}}}
  for(const e of sport){const key=e[0];if(key===k&&!best)best={s:5,key,land:e[1]+'(sport)'}}
  res.push([name,g,L,k,best?best.land+':'+best.key:'—']);
}
console.log(res.map(r=>r.join(' | ')).join('\n'));
