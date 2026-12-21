// Resolves which logo the app would show for each catalogue channel (cloud mode: no provider icons,
// no Manager pins / TV choices) and how trustworthy that match is.
const {make}=require('./env.js');
const c=make();
const LOGO_DB=c.LOGO_DB;
function find(name,group){
  const b=c.logoKeys(name), u=b.land||c.logoGroupLand(group), p=c.logoNear(LOGO_DB,b.keys[0],u);
  const keys=b.keys.slice(); if(p) keys.splice(1,0,'~'+p);
  for(let t=0;t<keys.length;t++){
    let k=keys[t], g=k[0]==='~'; if(g||k[0]==='^')k=k.slice(1);
    const s=LOGO_DB[k]; if(!s) continue;
    if(g && !(u && (' '+s.replace(/\|/g,' ')).indexOf(' '+u+' ')>=0)) continue;
    let best='',bi=99,bl='';
    s.split('|').forEach((x,n)=>{const d=x.slice(0,x.indexOf(' ')),h=x.slice(x.indexOf(' ')+1);if(g&&d!==u)return;const l=d===u?-1:c.LOGO_ORDER.indexOf(d)<0?50+n:c.LOGO_ORDER.indexOf(d);if(l<bi){bi=l;best=h;bl=d}});
    if(best) return {url:c.logoUrl(best),key:k,ki:t,fuzzy:g||keys[t][0]==='^'||t>0,land:u||'',from:bl};
  }
  return null;
}
function resolve(name,group){
  const n={name};
  const br=c.brandLogo(name,group); if(br) return {logo:br,src:'rule',trust:'high'};
  const s=c.packFile(name); if(s) return {logo:'station-'+s,src:'pack',trust:'high'};
  const a=c.alternativeFile(n); if(a) return {logo:'station-'+a,src:'pack-alt',trust:'mid'};
  if(c.packBlocked && c.packBlocked(name,group)) return {logo:'',src:'blocked',trust:'none'};
  let nf=''; try{nf=c.networkFile(n)}catch(e){} if(nf) return {logo:nf,src:'tvlogos',trust:'high'};
  const f=find(name,group);
  if(f) return {logo:f.url,src:'dir',key:f.key,land:f.land,from:f.from,trust:f.fuzzy?'low':(f.land&&f.from!==f.land?'other-land':'high')};
  return {logo:'',src:'none',trust:'none'};
}
module.exports={resolve,c};
if(require.main===module){
  const fs=require('fs');const d=JSON.parse(fs.readFileSync(process.env.CHANNELS||'channels.json','utf8'));const g=new Map(d.groups.map(x=>[x[0],x[1]]));
  const out=d.rows.map(r=>{const gn=g.get(r[2])||'';return [r[0],r[1],gn,resolve(r[1],gn)]});
  fs.writeFileSync('logos-now.json',JSON.stringify(out));
  const cnt={};out.forEach(x=>{const k=x[3].src+'/'+x[3].trust;cnt[k]=(cnt[k]||0)+1});console.log(cnt);
}
