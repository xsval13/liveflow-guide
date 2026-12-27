/* LiveFlow TV | Playback decoration only. No stream, EPG or storage requests. */
(function () {
  'use strict';
  var body = document.body, by = function (k) {return document.getElementById(k);};
  var modal = by('modal'), near = by('nearby'), phone = !!by('hud'), web = !!by('lfBar');
  var strip = document.createElement('div'), ready = false, previous = '', until = 0, queued = false;
  strip.id = 'lfRibbon';
  strip.setAttribute('aria-hidden','true');
  body.appendChild(strip);
  if (phone) body.classList.add('lfTouch');
  function active() {
    return live && !document.hidden && !!video && !video.closed && !video.paused &&
      !video.ended && !video.error && status === 'LIVE' &&
      (typeof stoppedByUser === 'undefined' || !stoppedByUser);
  }
  function meter() {
    var el = document.createElement('lf-meter');
    el.setAttribute('aria-hidden','true');
    el.innerHTML = '<u></u><u></u><u></u><u></u>';
    return el;
  }
  function each(selector, cb) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), cb);
  }
  function mark() {
    var playing = active(), selected = String(id);
    // Virtual rows are recreated as the viewer scrolls. Never change their size or tab order.
    each('[data-lf-current]', function (row) {
      if (playing && row.getAttribute('data-lf-current') === selected) return;
      row.removeAttribute('data-lf-current');
      row.removeAttribute('aria-current');
      var eq = row.querySelector('lf-meter');
      if (eq) eq.parentNode.removeChild(eq);
    });
    if (!playing) return;
    var q = '#list [data-id="'+id+'"],#nearby [data-near="'+id+'"],#modal [data-station="'+id+'"],#modal .strip button[onclick="tune('+id+')"]';
    each(q,function(row) {
      var label = row.querySelector('.recentName') || row.querySelector('.entryCopy b') || row.querySelector('span:nth-child(2) b') || row.querySelector('b');
      if (!label || row.querySelector('lf-meter')) return;
      row.setAttribute('data-lf-current',selected);
      row.setAttribute('aria-current','true');
      label.insertBefore(meter(),label.firstChild);
    });
  }
  function element(tag,cls,parent) {
    var e = document.createElement(tag);e.className=cls;parent.appendChild(e);return e;
  }
  function write(el,value){if(el.textContent!==value)el.textContent=value;}
  function build(host) {
    var box=element('div','lfSummary',host), line=element('div','lfIntro',box);
    var ref={};
    ref.signal=element('div','lfSignal',line);
    ref.name=element('div','lfStation',line);
    ref.clock=element('div','lfTime',line);
    ref.title=element('div','lfTitle',box);
    ref.rail=element('div','lfRail',box);
    ref.bar=element('div','lfPart',ref.rail);
    ref.next=element('div','lfNext',box);
    element('div','lfNextKey',ref.next).textContent='NEXT';
    ref.follow=element('div','lfFollow',ref.next);
    box.lf=ref;return box;
  }
  function paint(box) {
    var ref=box.lf, t=now(), pair=guidePair(t), item=pair[0], after=pair[1];
    var has=!!(item && item[1]>item[0]), on=active(), name=textName(id);
    var showTitle=has && item[2] && item[2]!==name;
    write(ref.signal,on?'LIVE':String(status || '').split(' · ')[0].slice(0,28));
    ref.signal.classList.toggle('isLive',on);
    write(ref.name,name);
    write(ref.clock,has ? fmt(item[0])+' – '+fmt(item[1]) : fmt(t));
    write(ref.title,showTitle?String(item[2]):'');
    ref.title.hidden=!showTitle;
    ref.rail.hidden=!has;
    ref.bar.style.width=(has ? Math.min(100,Math.max(0,100*(t-item[0])/(item[1]-item[0]))) : 0)+'%';
    ref.next.hidden=!(after && after[2]);
    if (after) write(ref.follow,fmt(after[0])+'   '+after[2]);
    box.classList.toggle('lfNoTitle',!showTitle);
  }
  var summary=build(strip);
  function hide(){if(phone)by('hud').classList.remove('lfOn');strip.classList.remove('lfShown');}
  function sync(force) {
    if (!live || !full || document.hidden || !channels[id]) {
      previous='';ready=false;until=0;hide();return;
    }
    var key=String(streamIds[id]), on=active(), controls=phone && body.classList.contains('controls');
    if (previous!==key) {previous=key;ready=false;until=0;hide();}
    if (on && !ready) {
      ready=true;until=Date.now()+4100;
      var toast=by('toast');
      if (toast && toast.textContent===(id+1)+'   '+textName(id)) toast.hidden=true;
    }
    if (modal.open || (near && !near.hidden)) {
      until=0;hide();
      var inDialog=modal.querySelector('.lfSummary');
      if (modal.open && inDialog && inDialog.lf) paint(inDialog);
      return;
    }
    if (phone && ready && !controls && !force) until=0;
    var show=on && (Date.now()<until || controls || (web && body.classList.contains('lfShow')));
    if (!show) {hide();return;}
    paint(summary);if(phone)by('hud').classList.add('lfOn');strip.classList.add('lfShown');
  }
  function refresh(){queued=false;mark();sync(true);}
  function schedule(){if(!queued){queued=true;requestAnimationFrame(refresh);}}
  // Let the original Info dialog keep all original controls, focus and key handlers.
  var oldStats=stats;
  stats=function(){
    var result=oldStats.apply(this,arguments);
    if(live && full && modal.open && by('streamstats')) {
      hide();until=0;
      var name=modal.querySelector('.streamName');
      if(name && !modal.querySelector('.lfSummary')) {
        modal.classList.add('lfGlass');
        var box=build(modal);
        modal.insertBefore(box,name);
        paint(box);
        modal.scrollTop=0;
      }
    }
    return result;
  };
  if(typeof setStatus==='function'){
    var baseStatus=setStatus;
    setStatus=function(){var r=baseStatus.apply(this,arguments);schedule();return r;};
  }
  var watch=new MutationObserver(schedule);
  [by('list'),near,modal].forEach(function(n){if(n)watch.observe(n,{childList:true,attributes:true,attributeFilter:['open','hidden']});});
  new MutationObserver(function(){
    sync(false);schedule();
  }).observe(body,{attributes:true,attributeFilter:['class']});
  if(phone) {
    // Android recreates rows inside the scrollable track, not at the top level.
    var track=new MutationObserver(function(records){
      if(records.some(function(x){return x.target.classList && x.target.classList.contains('trackSpace');}))schedule();
    });
    [near,modal].forEach(function(n){track.observe(n,{childList:true,subtree:true});});
  }
  document.addEventListener('visibilitychange',schedule);
  var last='';
  setInterval(function(){
    if(!live||document.hidden)return;
    var state=String(id)+'/'+active()+'/'+full;
    if(last!==state){last=state;schedule();}
    else if(full && (modal.open || strip.classList.contains('lfShown')))sync(true);
  },350);
  schedule();
})();
