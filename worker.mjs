// LiveFlow TV Web 0.6.0. ASSETS_REV pins the release to a reviewed commit.
// PLAYBACK_DIGEST verifies a playback-only token. No vault token goes to this service.
const types={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',png:'image/png',css:'text/css',json:'application/json',txt:'text/plain; charset=utf-8'};
const policy="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' blob: https:; connect-src 'self' https: http://127.0.0.1:47801; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const plain={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'};
const fail=status=>new Response(null,{status,headers:plain});
function valid(u,own){
 const h=u.hostname;
 return /^https?:$/.test(u.protocol)&&!u.username&&!u.password&&u.href.length<=8192&&h!==own&&h.includes('.')&&!h.endsWith('.')&&!h.endsWith('.local')&&!h.endsWith('.localhost')&&!h.includes(':')&&!/^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|2[2-5]\d)\./.test(h);
}
async function relay(req,url,env){
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return fail(403);
 const match=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.get('Authorization')||'');
 if(!match)return fail(401);
 const sum=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]));
 if(Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('')!==env.PLAYBACK_DIGEST)return fail(401);
 if(+req.headers.get('Content-Length')>16384)return fail(413);
 let u,x;
 try{x=await req.json();u=new URL(x.url)}catch{return fail(400)}
 const headers={'User-Agent':'LiveFlowTV/0.6','Accept':'*/*','Accept-Encoding':'identity'};
 if(/^bytes=\d+-\d*$/.test(x.range))headers.Range=x.range;
 for(let i=0;i<6;i++){
  if(!valid(u,url.hostname))return fail(400);
  const r=await fetch(u.href,{headers,redirect:'manual',cache:'no-store',signal:req.signal});
  if(r.status>=300&&r.status<400&&r.headers.has('location')){
   await r.body?.cancel();
   const next=new URL(r.headers.get('location'),u);
   if(u.protocol==='https:'&&next.protocol!=='https:')return fail(502);
   u=next;continue;
  }
  if(!r.ok){await r.body?.cancel();return fail(r.status>=400?r.status:502)}
  const out=new Headers(plain);
  out.set('Content-Type','application/octet-stream');
  out.set('X-LiveFlow-Base',u.href);
  for(const key of ['Accept-Ranges','Content-Range'])if(r.headers.has(key))out.set(key,r.headers.get(key));
  return new Response(r.body,{status:r.status,headers:out});
 }
 return fail(502);
}
export default {
 async fetch(req,env){
  const u=new URL(req.url);
  try{
   if(u.pathname==='/relay')return await relay(req,u,env);
   if(!['GET','HEAD'].includes(req.method))return fail(405);
   const p=u.pathname==='/'?'index.html':u.pathname.slice(1);
   const ext=p.split('.').pop().toLowerCase();
   if(!/^(vendor\/)?[A-Za-z0-9_.-]+$/.test(p)||p.includes('..')||!Object.hasOwn(types,ext)||!/^[a-f0-9]{40}$/.test(env.ASSETS_REV))return fail(404);
   const res=await fetch('https://raw.githubusercontent.com/xsval13/liveflow-guide/'+env.ASSETS_REV+'/'+p,{cf:{cacheTtlByStatus:{'200-299':86400,'400-599':0},cacheEverything:true}});
   if(!res.ok)return fail(res.status===404?404:502);
   const headers={...plain,'Content-Type':types[ext],'Cache-Control':ext==='html'?'no-store':'public, max-age=60'};
   if(ext==='html'){headers['Content-Security-Policy']=policy;headers['X-Frame-Options']='DENY'}
   return new Response(req.method==='HEAD'?null:res.body,{headers});
  }catch{return fail(502)}
 }
};
