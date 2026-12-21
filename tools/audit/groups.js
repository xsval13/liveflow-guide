const fs=require('fs');const out=JSON.parse(fs.readFileSync('logos-now.json','utf8'));
const pri=/^(czech|czechia|slovakia|usa|us\b|united states|united kingdom|uk\b|ireland|germany|poland|hungary|canada|austria|sweden|norway|denmark|finland|australia|new zealand|nordic|scandinavia)/i;
const sport=/sport|dazn|espn|fox|nba|nfl|nhl|mlb|ufc|ppv|bein|eurosport|arena|tnt|sky|golf|tennis|f1|racing|football|soccer|hockey|fight|wrestling|boxing|match|league|liga|cup/i;
const by=new Map();
for(const [sid,name,g,r] of out){ if(!(pri.test(g)||sport.test(g))) continue; let s=by.get(g); if(!s){s={n:0,none:0,low:0,other:0,ok:0};by.set(g,s)} s.n++; if(r.trust==='none')s.none++; else if(r.trust==='low'||r.trust==='mid')s.low++; else if(r.trust==='other-land')s.other++; else s.ok++; }
const rows=[...by.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
let T={n:0,none:0,low:0,other:0,ok:0};rows.forEach(([g,s])=>{for(const k in T)T[k]+=s[k]});
console.log('groups',rows.length,JSON.stringify(T));
fs.writeFileSync('groups.tsv',rows.map(([g,s])=>[s.n,s.ok,s.other,s.low,s.none,g].join('\t')).join('\n'));
