var nowTitles=new Map,nowPending=new Set,nowQueue=[],nowBusy=0,nowTimer=0,nowFiles=new Map,nowGuide=null;function nowFresh(n){var e=nowTitles.get(streamIds[n]);return e&&e.stop>now()?e:null}function nowText(n,e){var t=nowFresh(n);return t&&t.title?esc(t.title):e}function nowSoon(){clearTimeout(nowTimer),nowTimer=setTimeout(nowScan,350)}function nowScan(){var n=$("list");if(n&&!document.hidden&&"undefined"!=typeof account&&account){var e=n.getBoundingClientRect(),t=n.querySelectorAll("small[data-now]");nowQueue=[];for(var o=0;o<t.length;o++){var r=t[o].getBoundingClientRect();if(!(!r.width||r.bottom<e.top-150||r.top>e.bottom+150)){var u=Number(t[o].getAttribute("data-now"));!channels[u]||nowFresh(u)||nowPending.has(streamIds[u])||nowQueue.push(u)}}nowNext()}}function nowNext(){for(;nowBusy<2&&nowQueue.length;)nowLoad(nowQueue.shift())}function nowCurrent(n){var e,t=now();for(e=0;e<n.length;e++)if(n[e]&&n[e][0]<=t+6e4&&n[e][1]>t)return n[e];return null}function nowLoad(n){
 let key=streamIds[n],revision=nowRevision,file=pinnedGuide(key);
 nowBusy++;nowPending.add(key);
 function valid(){return revision===nowRevision&&streamIds[n]===key}
 let result=file?chosenEvents(file).then(events=>nowCurrent(events||[])):
  api(account,'get_short_epg',{stream_id:key}).then(function(x){
    return nowCurrent(values(x.epg_listings||[]).map(t=>listingSlot(t,'')).filter(Boolean))
  }).catch(()=>null).then(e=>e||!extraGuide||!valid()?e:nowFromGuide(n));
 result.catch(()=>null).then(function(t){
  if(!valid())return;
  nowTitles.set(key,t?{title:t[2],stop:t[1]}:{title:'',stop:now()+(file?180000:1200000)});
  if(nowTitles.size>3000)nowTitles.delete(nowTitles.keys().next().value);
  if(t)nowShow(n,t[2])
 }).then(function(){
  nowBusy--;if(revision===nowRevision)nowPending.delete(key);nowNext()
 })
}
function nowShow(n,e){for(var t=document.querySelectorAll('small[data-now="'+n+'"]'),o=0;o<t.length;o++)t[o].innerHTML=esc(e),t[o].className="nowon"}function nowJSON(n){return new Promise(function(e,t){var o=new XMLHttpRequest;o.open("GET",n,!0),o.timeout=12e3,o.onload=function(){try{if(200!==o.status)throw Error();e(JSON.parse(o.responseText))}catch(n){t(Error())}},o.onerror=o.ontimeout=function(){t(Error())},o.send()})}function nowFromGuide(n){if("function"!=typeof guideLookup)return Promise.resolve(null);var e=(logoHints[streamIds[n]]||{}).name||textName(n),t=String(channels[n][2]||"").replace(/&amp;/g,"&");return/(\+\s*\d+|timeshift|delay\b)/i.test(e)?Promise.resolve(null):guideLookup(e,t).then(function(n){if(!n||!/^[a-z0-9]+$/.test(n))return null;var e=nowFiles.get(n);return(!e||e.until<now())&&(e={until:now()+36e5,list:nowJSON(GUIDE_BASE+"ch/"+n+".json").then(function(n){return n.map(function(n){return n&&"string"==typeof n[2]&&goodName(n[2])&&n[1]>n[0]&&n[1]-n[0]<=86400?[1e3*n[0],1e3*n[1],n[2].slice(0,200)]:null}).filter(Boolean)}).catch(function(){return[]})},nowFiles.set(n,e),nowFiles.size>120&&nowFiles.delete(nowFiles.keys().next().value)),e.list.then(nowCurrent)})}document.addEventListener("scroll",nowSoon,!0),setInterval(function(){document.hidden||nowScan()},6e4);