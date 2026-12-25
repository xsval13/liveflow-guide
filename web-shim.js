// LiveFlow Web 0.6 · UI, session and transport for the browser.
'use strict';
const LF=(()=>{
 const local='http://127.0.0.1:47801', native=window.fetch.bind(window);
 const bus=window.BroadcastChannel?new BroadcastChannel('lf-v3'):null;
 let helper=null, token='', player=null, busy=false, muted=false, hideTimer;
 let lastProbe=0,probePromise=null, activeSession=0;
 const read=(k,d='')=>{try{return localStorage.getItem(k)??d}catch{return d}};
 function put(k,v){try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,v);return true}catch{return false}}
 const auto=()=>read('lfAutoPlay')==='yes';
 function probe(force=false){
  if(!token)return Promise.resolve(null);
  if(probePromise)return probePromise;
  if(!force&&Date.now()-lastProbe<8000)return Promise.resolve(helper);
  const epoch=activeSession;
  probePromise=native(local+'/ping',{cache:'no-store',signal:AbortSignal.timeout(1800)})
   .then(r=>r.json()).catch(()=>null).then(h=>{
    if(epoch===activeSession){helper=h?.liveflow==='helper'&&h.v===3?h:null;lastProbe=Date.now()}
    probePromise=null;return helper
   });
  return probePromise
 }
 function via(){
  return !token?'direct':helper?'helper':read('lfV3Direct')==='yes'?'direct':'cloud'
 }
 function endpoint(route,op){return (route==='helper'?local:'')+'/'+op}
 function headers(){return {'Content-Type':'application/json','Authorization':'Bearer '+token}}
 function post(route,op,body,signal){
  if(!token)throw Error('Pair with Manager to use the relay or Helper.');
  return native(endpoint(route,op),{method:'POST',headers:headers(),body:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',signal,keepalive:op==='stop'})
 }
 function send(route,url,signal,convert=false,track=0){
  if(route==='direct'){
   if(!/^https:\/\//i.test(url))throw Error('For HTTP providers, use Manager pairing and the relay or Helper 3.');
   return native(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal})
  }
  return post(route,convert?'audio':'relay',{url,track},signal)
 }
 async function api(auth,action,options){
  if(action==='get_live_streams')await probe(true);
  const url=new URL(auth.base+'/player_api.php');
  url.search=new URLSearchParams({username:auth.user,password:auth.pass,action,...(options?{stream_id:options.stream_id,limit:8}:{})});
  const route=via();
  let r;
  try{r=await send(route,url.href,AbortSignal.timeout(options?9000:45000))}
  catch(e){if(route==='helper'){helper=null;lastProbe=0}throw Error(route==='direct'?'Direct access requires HTTPS and provider CORS. Pair with Manager for relay access.':'Provider unavailable. Check your connection and start Helper 3 if needed.')}
  if(!r.ok)throw Error('Provider request failed · HTTP '+r.status+(route==='cloud'?' · Try LiveFlow Helper 3 on this PC.':''));
  try{return await r.json()}catch{throw Error('Invalid provider response')}
 }
 // M3U playlists are read through the same route as the provider API (relay, Helper or direct).
 window.lfFetchText=async function(url){
  const route=via();let r;
  try{r=await send(route,url,AbortSignal.timeout(90000))}catch(e){throw Error('Could not load the M3U playlist')}
  if(!r.ok)throw Error('M3U playlist · HTTP '+r.status);
  return r.text()
 };
 function forget(){
  activeSession++;cloudOn=false;busy=false;
  end();account=raw=vault=null;deviceKey=token='';helper=null;
  for(const k of ['lfWebKey','lfCloud','lfRemember','lfDirect','lfV3Direct','lfAutoPlay'])put(k,null);
  try{for(const k of Object.keys(localStorage))if(k.startsWith('lfTV-')||k.startsWith('lfSound-'))localStorage.removeItem(k)}catch{}
  location.replace(location.origin+'/')
 }
 function ask(){
  if(live)return menu();
  popup('LiveFlow TV · Web','<form id="pairForm"><p>Use your private key from LG → Sync → Show private pairing key.</p><input id="lfKeyIn" type="password" aria-label="Private key" placeholder="32-character private key" autocomplete="off" spellcheck="false" required>'+
  '<label class="remember"><input id="lfRemember" type="checkbox"> Remember key on this device</label><small>Only on a private PC. The key stays in this browser profile until you forget it.</small>'+
  '<p id="cloudNote" aria-live="polite"></p><button class="on" type="submit">Connect</button></form>'+
  btn('Use Xtream Codes without sync','LF.manual()','chip')+btn('Forget this device','LF.forget()','chip'),'loginWeb');
  $('lfRemember').checked=read('lfRemember')==='yes';
  $('pairForm').onsubmit=e=>{e.preventDefault();signIn($('lfKeyIn').value,$('lfRemember').checked)};
  $('lfKeyIn').focus()
 }
 async function signIn(key,remember){
  if(busy||checking)return;
  key=key.trim().toLowerCase().replace(/[\s-]/g,'');
  if(!/^[a-f0-9]{32}$/.test(key))return report('Enter a 32-character hexadecimal key.');
  const epoch=++activeSession;busy=true;report('Checking Manager…');
  try{
   const proof=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('LiveFlow playback v3 '+key)));
   const boxClient=box(key,cloudBase),res=await boxClient.read('login',0);
   if(activeSession!==epoch)return;
   if(!res.value)throw Error('Save your provider login in Manager first.');
   deviceKey=key;token=proof;vault=boxClient;helper=null;lastProbe=0;
   if($('lfKeyIn'))$('lfKeyIn').value='';put('lfCloud','yes');put('lfRemember',remember?'yes':null);put('lfWebKey',remember?key:null);
   cloudPrefs=defaults();prefRev=authRev=0;cloudOn=true;pollCloud(true)
  }catch(e){if(activeSession===epoch)report(e.message||'Could not sign in.')}
  finally{busy=false}
 }
 function manual(){
  if(checking)return report('Please wait for the connection check.');
  activeSession++;cloudOn=false;deviceKey=token='';vault=null;
  for(const k of ['lfWebKey','lfRemember','lfCloud'])put(k,null);
  connect();$('msg').textContent='Direct login needs an HTTPS provider that allows browser access. For HTTP or Helper 3, use the Manager key.'
 }
 function menu(){
  popup('Cloud sync','<p id="cloudNote">'+esc(cloudNote)+'</p>'+btn('Sync now','pollCloud(true)','on')+
  btn('Refresh Manager catalogue','publish(true)','chip')+btn('Sign out and forget this device','LF.forget()','chip')+
  '<small>Removes the saved key, local channel history and playback preferences here. Your Manager and LG stay paired.</small>')
 }
 function begin(){
  const k=read('lfWebKey');const remember=read('lfRemember')==='yes';
  if(!remember)put('lfWebKey',null);
  ask();if(k&&read('lfCloud')==='yes')signIn(k,remember)
 }
 function source(format,num=streamIds[id]){
  return lfUrl(num,format)
 }
 function active(c){return c===player&&c.seq===seq&&video===c.el&&!recovering}
 function destroy(){
  const c=player;player=null;
  if(!c)return;
  clearTimeout(c.flush);clearTimeout(c.age);c.ac.abort();
  try{c.hls?.destroy()}catch{}
  try{c.ts?.destroy()}catch{}
 }
 function measure(c,data){
  if(!active(c)||!data?.byteLength)return;
  const bytes=new Uint8Array(data.buffer||data,data.byteOffset||0,Math.min(data.byteLength,6500000));
  const result=parseTS(bytes);
  if(result.fps>=5&&result.fps<=240)c.fps=result.fps;
  if(result.bits>=1e4&&result.bits<1e9)c.bits=result.bits;
  if(result.codec)c.codec=result.codec;
  if(result.fps||result.bits){
   clearTimeout(c.age);c.age=setTimeout(()=>{if(active(c)){c.bits=c.fps=0;updateBadges()}},18000);updateBadges()
  }
 }
 function buffer(c,part){
  if(!active(c))return;
  c.chunks.push(part.slice());c.bytes+=part.byteLength;
  const flush=()=>{clearTimeout(c.flush);c.flush=0;if(!active(c)||!c.bytes)return;
   const b=new Uint8Array(c.bytes);let offset=0;for(const chunk of c.chunks){b.set(chunk,offset);offset+=chunk.length}
   c.chunks=[];c.bytes=0;measure(c,b)
  };
  if(c.bytes>=6e6)flush();else if(!c.flush)c.flush=setTimeout(flush,c.fps?4200:1750)
 }
 // Only intercept the current player's synthetic same-origin request.
 window.fetch=async function(input,init){
  const c=player,name=typeof input==='string'?input:input?.url||input?.href;
  if(!c||!c.tsUrl||c.tsUrl!==name)return native(input,init);
  const r=await send(c.route,c.url,c.ac.signal,c.convert,c.track);
  if(!r.ok||!r.body)return r;
  c.tracks=(r.headers.get('X-LiveFlow-Audio')||'').split('|').filter(Boolean);
  return new Response(r.body.pipeThrough(new TransformStream({transform(bytes,ctl){buffer(c,bytes);ctl.enqueue(bytes)}})),{headers:{'Content-Type':'video/mp2t'}})
 };
 function loadHls(c){
  class RelayLoader extends Hls.DefaultConfig.loader{
   load(ctx,config,cb){
    const done=cb.onSuccess;
    super.load(ctx,config,{...cb,onSuccess:(response,stats,context,xhr)=>{
     if(!active(c))return;
     if(c.route!=='direct')response.url=xhr?.getResponseHeader?.('X-LiveFlow-Base')||context.url;
     if(context.frag?.type==='main'&&response.data?.byteLength)measure(c,response.data);
     done(response,stats,context,xhr)
    }})
   }
  }
  const opts={loader:RelayLoader,backBufferLength:25,maxBufferLength:28,liveSyncDurationCount:3};
  if(c.route!=='direct')opts.xhrSetup=(xhr,url)=>{
   if(!/^https?:\/\//i.test(url))throw Error('Invalid playlist URL');
   xhr.open('POST',endpoint(c.route,'relay'),true);
   for(const [name,value] of Object.entries(headers()))xhr.setRequestHeader(name,value);
   const send=xhr.send.bind(xhr),set=xhr.setRequestHeader.bind(xhr);
   let range='';
   xhr.setRequestHeader=(k,v)=>{if(k.toLowerCase()==='range')range=v;else set(k,v)};
   xhr.send=()=>send(JSON.stringify({url,range}))
  };
  const h=c.hls=new Hls(opts);let retries=0;
  h.on(Hls.Events.ERROR,(_,ev)=>{
   if(!active(c)||!ev.fatal)return;
   if(ev.type===Hls.ErrorTypes.MEDIA_ERROR&&retries++<2)return h.recoverMediaError();
   recover('HLS '+ev.details,c.seq)
  });
  h.on(Hls.Events.MANIFEST_PARSED,()=>{if(active(c)){if(h.audioTracks[c.track]&&saved.audio[c.num]!=null)h.audioTrack=c.track;play(c)}});
  h.on(Hls.Events.LEVEL_SWITCHED,(_,ev)=>{if(active(c)){const level=h.levels[ev.level];c.declared=level?.bitrate||0;c.fpsHint=level?.frameRate||0}});
  h.loadSource(c.url);h.attachMedia(c.el)
 }
 function play(c){
  if(!active(c))return;c.gesture=false;
  c.el.play().catch(e=>{if(!active(c)||e.name==='AbortError')return;
   if(e.name==='NotAllowedError'){c.gesture=true;setStatus('Click to play');return}
   recover('Playback unavailable',c.seq)
  })
 }
 async function attach(el,t,num){
  bus?.postMessage('play');const c=player={el,seq:t,num,format:mode,url:source(mode,num),track:saved.audio[num]||0,tracks:[],ac:new AbortController(),bytes:0,chunks:[]};
  controls();volume();
  try{
   await probe();if(!active(c))return;
   c.route=via();c.convert=c.route==='helper'&&helper.sound&&mode==='MPEG-TS'&&read('lfSound-'+profile+num)!=='off';
   if(mode==='HLS'&&window.Hls?.isSupported())return loadHls(c);
   if(mode==='HLS'&&c.route==='direct'&&el.canPlayType('application/vnd.apple.mpegurl')){el.src=c.url;return play(c)}
   if(mode!=='MPEG-TS'||!window.mpegts?.isSupported())throw Error('Unsupported format');
   c.tsUrl=location.origin+'/__player/'+crypto.randomUUID()+'.ts';
   const p=c.ts=mpegts.createPlayer({type:'mpegts',isLive:true,url:c.tsUrl},{enableWorker:false,lazyLoad:false,liveBufferLatencyChasing:true,liveBufferLatencyMaxLatency:45,liveBufferLatencyMinRemain:8,autoCleanupSourceBuffer:true});
   p.on(mpegts.Events.ERROR,()=>{if(active(c))recover('MPEG-TS playback error',t)});
   p.on(mpegts.Events.MEDIA_INFO,info=>{if(active(c)){c.fpsHint=info.fps||0;c.codec=info.videoCodec||c.codec}});
   p.attachMediaElement(el);p.load();play(c)
  }catch{if(active(c))recover('Playback failed',t)}
 }
 function metrics(){
  if(!video)return '<span class="chip">'+('Stopped · '+mode+' selected')+'</span>';
  const c=player||{},fps=c.fps?c.fps+' fps · source':c.fpsHint?c.fpsHint+' fps · declared':rate;
  const bits=c.bits?'Video '+(c.bits/1e6).toFixed(2)+' Mbps':videoMbps?'Video ≈ '+videoMbps.toFixed(2)+' Mbps':c.declared?'Stream '+(c.declared/1e6).toFixed(2)+' Mbps':'Bitrate …';
  return [c.format||mode,c.convert?'AAC stereo':'',video.videoWidth?video.videoWidth+' × '+video.videoHeight:'',fps,bits].filter(Boolean).map(s=>'<span class="chip">'+esc(s)+'</span>').join('')
 }
 function reportVideo(){
  if(!video)return 'Select a channel to play';
  const c=player||{};
  return [c.route==='helper'?'Helper 3':c.route==='cloud'?'Cloudflare relay':c.route==='direct'?'Direct':'Connecting',c.codec,c.fps?'FPS from video timestamps':c.fpsHint?'Declared FPS':frameReport(),c.bits?'Video rate from stream packets':'',lastRecovery].filter(Boolean).join(' · ')
 }
 function controls(){
  $('lfBar').hidden=!live;
  $('lfStop').textContent=video?'Stop':'Play';
  $('lfStop').classList.toggle('paused',!video);
  $('lfLive').disabled=!video;
  const retry=document.querySelector('#info .compactActions button[onclick="playLive()"]');
  if(retry)retry.textContent=video?'Retry':'Play'
 }
 function ready(){
  mode=saved.routes[streamIds[id]]||'MPEG-TS';status='Ready';program=[];guideDue=0;guideBusy=false;
  $('screen').innerHTML='<div class="ready"><img src="largeIcon.png" alt=""><b>'+('Select a channel')+'</b><span>'+('Click to play '+channels[id][0])+'</span></div>';
  details();controls();readGuide();updateGuide();rect()
 }
 function first(){if(auto())restoreRoute();else ready()}
 function stop(){
  if(!live)return;if(full)leave();end();ready();focusCurrent()
 }
 function stopPlay(){if(video)stop();else restoreRoute()}
 function goLive(){
  const c=player;if(!video||!c||!active(c))return;
  const b=video.buffered;if(!b.length){toast('Live: nothing buffered yet',1800);return}
  const end=b.end(b.length-1),edge=c.hls&&isFinite(c.hls.liveSyncPosition)?Math.min(c.hls.liveSyncPosition,end-1):end-3,skip=edge-video.currentTime;
  if(skip<1.5){toast('Already at the live edge',1800);return}
  video.currentTime=edge;if(video.paused)play(c);
  toast('Live · skipped '+Math.round(skip)+' s',1800)
 }
 function paint(slider,out){
  slider.style.setProperty('--at',100*(slider.value-slider.min)/(slider.max-slider.min)+'%');
  $(out).textContent=slider.value+'%';
  slider.setAttribute('aria-valuetext',slider.value+'%')
 }
 function brightness(){
  const s=$('lfBrightness');
  document.documentElement.style.setProperty('--lfLight',s.value+'%');
  // At 100 % no filter at all: a CSS filter takes the video off the browser's normal video path,
  // which can show the picture with lighter, washed-out tones.
  document.documentElement.classList.toggle('lfAdj',+s.value!==100);
  paint(s,'lightNum')
 }
 function volume(){
  const s=$('lfVolume'),b=$('lfMute'),off=muted||+s.value===0;
  if(video){video.volume=+s.value/100;video.muted=muted}
  b.classList.toggle('off',off);b.title=off?'Unmute':'Mute';
  b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(off));
  paint(s,'volNum');
  if(muted){$('volNum').textContent='0%';s.style.setProperty('--at','0%')}
 }
 function mute(){
  if(!+$('lfVolume').value){$('lfVolume').value=60;muted=false}else muted=!muted;
  volume();if(player?.gesture)play(player)
 }
 function showBar(){
  if(!full)return;
  document.body.classList.add('lfShow');clearTimeout(hideTimer);
  hideTimer=setTimeout(()=>document.body.classList.remove('lfShow'),3100)
 }
 const appToggle=toggle;
 function leave(){
  if(full)appToggle();
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  controls()
 }
 toggle=function(){
  if(full)return leave();
  if(live&&!video){restoreRoute()}
  if(player?.gesture)return play(player);
  appToggle();document.documentElement.requestFullscreen?.().catch(()=>{});
  showBar();controls()
 };
 function choose(i){
  const c=player;if(!c)return;
  if(c.hls&&c.hls.audioTracks[i])c.hls.audioTrack=i;
  else if(c.el.audioTracks?.[i])Array.from(c.el.audioTracks).forEach((a,j)=>a.enabled=i===j);
  else if(!c.convert)return;
  saved.audio[c.num]=i;save();m.close();if(c.convert)playLive()
 }
 function audio(){
  if(!live)return oldAudio();
  const c=player||{};
  const tracks=c.hls?c.hls.audioTracks:c.convert?c.tracks:Array.from(video?.audioTracks||[]);
  const list=tracks.map((a,i)=>btn(esc(typeof a==='string'?a:(a.name||a.label||a.lang||a.language||'Track '+(i+1))),'LF.choose('+i+')',(c.hls?c.hls.audioTrack===i:c.convert?c.track===i:a.enabled)?'on':'chip')).join('');
  popup('Audio & sync','<p class="streamName">'+channels[id][0]+'</p>'+
   btn('Re-sync at live edge','m.close();playLive()','chip')+
   (helper?.sound&&mode==='MPEG-TS'?btn(c.convert?'Use original sound':'Convert to AAC stereo','LF.sound()','chip'):'')+
   '<label>Audio tracks</label>'+(list||'<small>No additional tracks exposed.</small>'),'streamPanel')
 }
 function sound(){put('lfSound-'+profile+streamIds[id],player?.convert?'off':'on');m.close();playLive()}
 function options(){
  if(!live)return;
  m.insertAdjacentHTML('beforeend',btn('Autoplay on startup · '+(auto()?'On':'Off'),'LF.autoplay()','chip')+
   (cloudOn?btn('Provider route · '+(read('lfV3Direct')==='yes'?'Direct HTTPS':'Cloudflare')+' when Helper is off','LF.route()','chip'):'')+
   btn('Sign out and forget this device','LF.forget()','chip'))
 }
 function autoplay(){put('lfAutoPlay',auto()?'no':'yes');settings();m.scrollTop=m.scrollHeight}
 function route(){put('lfV3Direct',read('lfV3Direct')==='yes'?'no':'yes');settings();m.scrollTop=m.scrollHeight;toast('Applies on the next request')}
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||(e.target.closest('#lfBar')&&['ArrowRight','ArrowLeft','Enter',' '].includes(e.key))){e.stopPropagation();return}
  if(full&&e.target.closest('#lfBar')&&['ArrowUp','ArrowDown'].includes(e.key))$('screen').focus({preventScroll:true});
  if(e.target.tagName==='INPUT'){
   if(e.target.closest('form')&&e.key!=='Escape')e.stopPropagation();
   return
  }
  if(m.open||!live)return;
  const k=e.key.toLowerCase();
  if(k==='l'){e.preventDefault();e.stopPropagation();if(!e.repeat)goLive();return}
  if(k==='m'||k===' '){
   e.preventDefault();e.stopPropagation();if(e.repeat)return;
   if(k==='m')mute();else stopPlay()
  }
 },true);
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&full)leave();requestAnimationFrame(rect)});
 document.addEventListener('pointermove',showBar);
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&video){
   if(recovering&&attempt<=3&&!retryHandle)playLive(true);
   else if(video.error||video.ended)recover('Playback interrupted',seq);
   else if(!video.paused&&video.readyState>=3)video.onplaying?.()
  }
 });
 if(bus)bus.onmessage=e=>{if(e.data==='forget'){location.reload();return}if(video)stop()};
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 addEventListener('storage',e=>{if(e.key==='lfWebKey'&&e.oldValue&&!e.newValue&&live)location.reload()});
 $('lfVolume').value=read('lfVolume','90');
 $('lfVolume').oninput=()=>{muted=false;put('lfVolume',$('lfVolume').value);volume()};
 $('lfBrightness').value=read('lfBrightness','100');
 $('lfBrightness').oninput=()=>{put('lfBrightness',$('lfBrightness').value);brightness()};
 $('lfReset').onclick=()=>{$('lfBrightness').value=100;$('lfBrightness').oninput()};
 $('lfBar').addEventListener('click',e=>{if(full&&e.detail>0)$('screen').focus({preventScroll:true})});
 brightness();volume();new ResizeObserver(rect).observe($('screen'));
 return {begin,ask,manual,menu,api,forget,first,ready,stopPlay,goLive,mute,showBar,attach,destroy,metrics,reportVideo,audio,choose,sound,options,autoplay,route,controls,gesture:()=>!!player?.gesture};
})();
api=LF.api;audioMenu=LF.audio;
settings=(()=>{const original=settings;return ()=>{original();LF.options()}})();
disconnect=()=>!live?LF.ask():cloudOn?LF.menu():LF.forget();
exitTV=()=>live?LF.forget():LF.ask();
LF.begin();
// The mouse focuses what it points at (as on the TV). When it leaves the preview for a place
// that takes no focus (the details under the video), the preview must not stay outlined.
document.addEventListener('mousemove',e=>{
 const s=$('screen');
 if(full||document.activeElement!==s||(e.target.closest&&e.target.closest('#screen')))return;
 s.blur()
},true);
