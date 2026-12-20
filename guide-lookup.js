var guideMetaCache=null,guideIdxCache={},GUIDE_TWINS={cz:["sk"],sk:["cz"],se:["no","dk","fi"],no:["se","dk","fi"],dk:["no","se","fi"],fi:["se","no","dk"],at:["de"],de:["at"]};function guideGet(n){return new Promise(function(e,t){var r=new XMLHttpRequest;r.open("GET",n,!0),r.timeout=15e3,r.onload=function(){try{if(200!==r.status)throw Error();e(JSON.parse(r.responseText))}catch(n){t(Error())}},r.onerror=r.ontimeout=function(){t(Error())},r.send()})}function guideCached(n,e,t){var r=n.get();return(!r||r.until<now())&&(r={until:now()+216e5,p:guideGet(e).then(t).catch(function(){return r.until=now()+6e5,null})},n.set(r)),r.p}function guideMeta(){return guideCached({get:function(){return guideMetaCache},set:function(n){guideMetaCache=n}},GUIDE_BASE+"guide.json",function(n){return n&&n.v>=2&&Array.isArray(n.lands)?{lands:n.lands,full:n.full||[]}:null})}function guideCallSigns(n){for(var e,t=[],r=/\b([KW][A-Z]{3})\b/g;e=r.exec(String(n||""));)/^(KIDS|WILD|WEST|WORK|WIFE|WIRE|KING|KICK|WINE|WOOD|WAVE|WEEK|WORD|WALL|WIND|WISH|WITH|WHAT|WHEN|WIZE)$/.test(e[1])||t.push(e[1].toLowerCase());return t}
// One cache shared by the programme detail and the visible channel rows.
var countriesLRU=[], nowRevision=0, manualLogoPaths=null;
function guideIdx(n){
 if(n.indexOf('idx/')===0){
  let i=countriesLRU.indexOf(n);
  if(i>=0)countriesLRU.splice(i,1);
  countriesLRU.push(n);
  if(countriesLRU.length>5)delete guideIdxCache[countriesLRU.shift()]
 }
 return guideCached({get:function(){return guideIdxCache[n]},set:function(value){guideIdxCache[n]=value}},GUIDE_BASE+n+'.json',function(data){
  let index=Object.create(null);
  (data&&data.ch||[]).forEach(function(row){
   let key=row[0],value=row.length>2?row[1]+' '+row[2]:row[1];
   index[key]=index[key]?index[key]+'|'+value:value
  });
  return index
 })
}
function guideLookup(name,groupName){
 if(typeof logoKeys!=='function')return Promise.resolve('');
 let info=logoKeys(name),land=info.land||logoGroupLand(groupName);
 let keys=info.keys.filter(k=>/^[a-z0-9]/.test(k));
 if(land==='us')keys=keys.concat(guideCallSigns(name));
 if(/\s1(\s+(hd|fhd|uhd|sd|4k))*\s*$/i.test(name))
  keys=keys.concat(logoKeys(name.replace(/\s1((\s+(hd|fhd|uhd|sd|4k))*)\s*$/i,'$1')).keys.filter(k=>/^[a-z0-9]/.test(k)));
 function local(index){
  if(index)for(let k of keys)if(index[k])return index[k].split('|')[0];
  return ''
 }
 return guideMeta().then(function(meta){
  if(!meta)return '';
  let neighbours=(GUIDE_TWINS[land]||[]).filter(cc=>meta.lands.indexOf(cc)>=0);
  let primary=land&&meta.lands.indexOf(land)>=0?guideIdx('idx/'+land):Promise.resolve(null);
  function sports(){
   return guideIdx('sport').then(function(index){
    if(!index)return '';
    for(let k of keys){
     if(!index[k])continue;
     let hits=index[k].split('|').map(s=>s.split(' '));
     let exact=hits.find(row=>row[0]===land);
     if(exact)return exact[1];
     if(!land){/* No country in the name ("AR: beIN Sport 3"): the international feed when there is one. */let worldwide=hits.find(row=>row[0]==='int');return worldwide?worldwide[1]:hits.length===1?hits[0][1]:''}
     let international=hits.find(row=>row[0]==='int');
     if(international&&hits.length===1)return international[1];
     // Never choose a competing regional sports schedule just because it comes first.
     return ''
    }
    return ''
   })
  }
  function nearby(i){
   if(i>=neighbours.length)return '';
   return guideIdx('idx/'+neighbours[i]).then(idx=>local(idx)||nearby(i+1))
  }
  return primary.then(function(idx){
   let hit=local(idx);if(hit)return hit;
   return sports().then(function(found){
    if(found||!land)return found;
    if(guideIdxCache.sport)return guideIdxCache.sport.p.then(function(index){
     if(!index||keys.some(k=>index[k]))return '';
     return nearby(0)
    });
    return ''
   })
  })
 }).then(function(v){return /^[a-z0-9]+$/.test(v||'')?v:''})
}
function stationMapping(k){
 let entry=typeof cloudOn!=='undefined'&&cloudOn&&cloudPrefs&&cloudPrefs.stationMap&&cloudPrefs.stationMap[k];
 return entry&&typeof entry==='object'?entry:{}
}
function pinnedGuide(k){
 let g=stationMapping(k).g;
 return extraGuide&&typeof g==='string'&&/^[a-z]{2,3}[a-f0-9]{24}$/.test(g)?g:''
}
function pinnedLogo(k){
 let file=stationMapping(k).l;
 if(!file||typeof file!=='string')return '';
 if(packFiles.has(file))return 'station-'+file;
 if(!externalLogos)return '';
 // Logos chosen from the full tv-logos list are stored with their folder: "germany/sky-sport/sky-sport-de.png".
 if(file.indexOf('/')>0)return /^[a-z0-9-]+(\/[a-z0-9._+-]+)+\.png$/i.test(file)&&file.indexOf('..')<0?'https://raw.githubusercontent.com/tv-logo/tv-logos/d32e347bb7c4c640dceec23957802ad9182f58a6/countries/'+file:'';
 if(!manualLogoPaths){
  manualLogoPaths=Object.create(null);
  stationUrls.forEach(function(r){r[2].forEach(function(f){manualLogoPaths[f[1]]=r[1]+'/'+f[1]})})
 }
 let path=manualLogoPaths[file];
 return path?'https://raw.githubusercontent.com/tv-logo/tv-logos/d32e347bb7c4c640dceec23957802ad9182f58a6/countries/'+path:''
}
function chosenEvents(file){
 return guideFetch('manual-'+file,GUIDE_BASE+'ch/'+file+'.json',3600000,function(rows){
  return rows.filter(x=>x&&typeof x[2]==='string'&&goodName(x[2])&&x[1]>x[0]&&x[1]-x[0]<=86400)
   .map(x=>[1000*x[0],1000*x[1],x[2].slice(0,350),'Manager · LiveFlow guide'])
 })
}
function readChosen(file,valid){
 guideStatus='Loading selected guide';
 return chosenEvents(file).then(function(events){
  if(!valid())return;
  program=[];mergeEvents(events||[]);
  guideStatus=program.length?'':'Selected guide unavailable · Check Logo & EPG in Manager'
 }).catch(function(){if(valid())guideStatus='Selected guide unavailable'}).then(function(){
  if(!valid())return;
  guideBusy=false;guideDue=now()+(program.length?600000:180000);
  let current=guidePair(now())[0];if(current)guideDue=Math.min(guideDue,current[1]+500);
  updateGuide()
 })
}
function clearRowGuide(){
 nowRevision++;nowQueue=[];nowTitles.clear();nowPending.clear()
}
function incomingPrefs(next){
 let previous=cloudPrefs||{},before=previous.stationMap||{},after=next.stationMap||{};
 let stream=live?streamIds[id]:null;
 if(JSON.stringify(before)!==JSON.stringify(after)){
  clearRowGuide();
  if(stream&&((before[stream]||{}).g!==(after[stream]||{}).g)){
   guideEpoch++;guideBusy=false;guideStatus='';guideDue=0;guideKey='';program=[]
  }
 }
 let onlyMap=live&&JSON.stringify(Object.assign({},previous,{stationMap:null}))===JSON.stringify(Object.assign({},next,{stationMap:null}));
 cloudPrefs=next;
 return onlyMap
}
function redrawMappings(){
 let box=$('list'),top=box.scrollTop,selected=document.activeElement;
 let pos=selected&&selected.getAttribute('data-pos');
 fill();box.scrollTop=top;details();
 if(pos!==null&&pos!==undefined&&rowAt(Number(pos)))point(rowAt(Number(pos)));
 else if(selected&&selected.closest('#info'))focusCurrent();
 artwork()
}
