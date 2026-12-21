// Runs the app's guideLookup offline against the published guide data and classifies results.
const fs=require('fs');const {make}=require('./env.js');const c=make();
const G=require('path').resolve(process.env.GUIDE||'../data')+'/';
c.guideGet=function(u){return new Promise((ok,no)=>{const p=G+u.replace(c.GUIDE_BASE||'','').replace(/^https?:\/\/[^/]+\/[^/]+\/[^/]+\/[^/]+\//,'');try{ok(JSON.parse(fs.readFileSync(p,'utf8')))}catch(e){no(Error(p))}})};
const vm=require('vm');vm.runInContext("GUIDE_BASE='';now=function(){return Date.now()};",c);
const d=JSON.parse(fs.readFileSync(process.env.CHANNELS||'channels.json','utf8'));const g=new Map(d.groups.map(x=>[x[0],x[1]]));
const pkg=/flo |svensk|blackbox|magicbox|veikkaus|dazn|tod sports|sport europe|prime video|leijonat|league one|championship|disney\+|direktesport|peacock|expressen|ruutu|matsi|milb|bleachers|formula 1|ohl tv|qmjhl|hbo max|ppv|ncaaf|victory\+|mls|movies club|pluto|24-7|sportsnet\+|tsn\+|paramount\+|nhl|nba|nfl|mlb|ufc|espn\+|fubo|events?|replay|vod|series|kids|music|radio|adult|xxx|liga de campeones|ice center/i;
const pri=/^(czech|czechia|slovakia|usa|united kingdom|ireland|germany|poland|hungary|canada|austria|sweden|norway|denmark|finland|australia|new zealand)\b/i;
const sport=/sport/i;
(async()=>{
  const rows=d.rows.filter(r=>{const gn=g.get(r[2])||'';return (pri.test(gn)||sport.test(gn))&&!pkg.test(gn)&&!/\[live during events only\]|event \d|ppv/i.test(r[1])});
  const out=[];let i=0;
  for(const r of rows){const gn=g.get(r[2])||'';const delayed=/(\+\s*\d+|timeshift|delay\b)/i.test(r[1]);
    const id=delayed?'':await c.guideLookup(r[1],gn);
    out.push([r[0],r[1],gn,id]); if(++i%2000==0)console.error(i)}
  fs.writeFileSync('guide-now.json',JSON.stringify(out));
  const by=new Map();out.forEach(x=>{let s=by.get(x[2]);if(!s){s={n:0,hit:0};by.set(x[2],s)}s.n++;if(x[3])s.hit++});
  const tot=out.length,hit=out.filter(x=>x[3]).length;console.log('linear priority/sport channels',tot,'with repo guide',hit,(100*hit/tot).toFixed(1)+'%');
  fs.writeFileSync('guide-groups.tsv',[...by.entries()].sort((a,b)=>(b[1].n-b[1].hit)-(a[1].n-a[1].hit)).map(([k,s])=>[s.n,s.hit,k].join('\t')).join('\n'));
})();
