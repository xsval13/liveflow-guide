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
    // NOW and NEXT read as under the preview: label, start – end, title.
    ref.title=element('div','lfTitle',box);
    element('span','lfNowKey',ref.title).textContent='NOW';
    ref.when=element('span','lfWhen',ref.title);
    ref.text=element('span','lfText',ref.title);
    ref.rail=element('div','lfRail',box);
    ref.bar=element('div','lfPart',ref.rail);
    ref.next=element('div','lfNext',box);
    element('div','lfNextKey',ref.next).textContent='NEXT';
    ref.nextWhen=element('div','lfNextWhen',ref.next);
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
    var span=has ? fmt(item[0])+' – '+fmt(item[1]) : '';
    write(ref.clock,showTitle ? '' : has ? span : fmt(t));
    ref.clock.hidden=showTitle;
    write(ref.when,showTitle?span:'');
    write(ref.text,showTitle?String(item[2]):'');
    ref.title.hidden=!showTitle;
    ref.rail.hidden=!has;
    ref.bar.style.width=(has ? Math.min(100,Math.max(0,100*(t-item[0])/(item[1]-item[0]))) : 0)+'%';
    ref.next.hidden=!(after && after[2]);
    if (after) {
      write(ref.nextWhen,fmt(after[0])+(after[1]>after[0]?' – '+fmt(after[1]):''));
      write(ref.follow,String(after[2]));
    }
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
    place(controls);
  }
  // Phones: with the player buttons shown, the programme panel sits right above them instead of
  // reaching over them (their height differs by screen and orientation, so it is measured).
  function place(controls) {
    var bar = controls && by('hud') && by('hud').lastElementChild, top = 0;
    if (bar) { var r = bar.getBoundingClientRect(); if (r.height) top = r.top; }
    var gap = top ? Math.max(0, Math.round(window.innerHeight - top)) + 'px' : '';
    if (strip.style.bottom !== gap) strip.style.bottom = gap;
    strip.classList.toggle('lfAbove', !!gap);
    // The band under the panel, behind the buttons, keeps the panel's shade so there is no edge.
    if (by('hud')) by('hud').style.setProperty('--lfGap', gap || '0px');
  }
  function refresh(){queued=false;mark();sync(true);}
  function schedule(){if(!queued){queued=true;requestAnimationFrame(refresh);}}
  // The summary in Stream info opens the full guide of this channel (as the preview's schedule does).
  function openable(box){
    box.setAttribute('role','button');box.setAttribute('tabindex','0');box.setAttribute('aria-label','Open the full TV guide');
    // No hint line: OK (or a tap) on the programme still opens the full guide.
    var open=function(ev){if(ev){ev.preventDefault();ev.stopPropagation();}if(typeof guide==='function')guide();};
    box.addEventListener('click',open);
    // The remote's OK acts when the key is let go (remote.js), so the guide must open on that
    // release and swallow it. Opened on the press, the release would hit the guide's Close.
    var pending=0;
    box.addEventListener('keydown',function(ev){
      if(ev.keyCode!==13&&ev.key!=='Enter')return;
      ev.preventDefault();if(ev.stopImmediatePropagation)ev.stopImmediatePropagation();
      if(ev.repeat||pending)return;
      pending=setTimeout(function(){pending=0;open();},800);
    });
    window.addEventListener('keyup',function(ev){
      if(!pending||(ev.keyCode!==13&&ev.key!=='Enter'))return;
      clearTimeout(pending);pending=0;
      ev.preventDefault();if(ev.stopImmediatePropagation)ev.stopImmediatePropagation();
      open();
    },true);
  }
  // Close alone at the top right; Stop playback joins the other actions; rows of equal length.
  function arrange(){
    var head=modal.querySelector('.row'),stop=null,btns=[];
    if(head)Array.prototype.forEach.call(head.querySelectorAll('button'),function(b){if(!/close/i.test(b.textContent)&&/stop|play/i.test(b.textContent))stop=b;});
    Array.prototype.forEach.call(modal.children,function(c){if(c.tagName==='BUTTON')btns.push(c);});
    if(stop){stop.classList.add('chip');btns.push(stop);}
    // Channel logo is not used from here; the format button is just "Video format".
    btns=btns.filter(function(b){
      if(/^\s*channel logo/i.test(b.textContent)){b.parentNode.removeChild(b);return false;}
      if(/^\s*channel format/i.test(b.textContent))b.textContent='Video format';
      if(/^\s*measure fps/i.test(b.textContent))b.textContent='Measure FPS & bitrate';
      return true;
    });
    if(btns.length<2)return;
    var wrap=document.createElement('div');wrap.className='lfActions';
    modal.insertBefore(wrap,btns[0].parentNode===modal?btns[0]:null);
    btns.forEach(function(b){wrap.appendChild(b);});
    // Rows as full as each other (7 buttons: 4 + 3). Flexbox with fixed widths and margins only:
    // the LG C8 browser (Chromium 53) has neither CSS grid nor gap.
    var n=btns.length,per=window.innerWidth<640?2:4,rows=Math.ceil(n/per),sizes=[],i,k=0;
    for(i=0;i<rows;i++)sizes.push(Math.floor(n/rows)+(i<n%rows?1:0));
    sizes.forEach(function(s){for(var j=0;j<s;j++,k++){btns[k].style.width='calc('+(100/s)+'% - 0.5em)';}});
    if(!modal.contains(document.activeElement)||document.activeElement===stop||document.activeElement===document.body)btns[0].focus();
  }
  // Let the original Info dialog keep all original controls, focus and key handlers.
  var oldStats=stats;
  stats=function(){
    var result=oldStats.apply(this,arguments);
    // The same panel opens from the preview as over the full-screen picture.
    if(modal.open && by('streamstats') && channels[id]) {
      if(full){hide();until=0;}
      var name=modal.querySelector('.streamName');
      if(name && !modal.querySelector('.lfSummary')) {
        modal.classList.add('lfGlass');
        var box=build(modal);
        modal.insertBefore(box,name);
        paint(box);
        openable(box);
        arrange();
        modal.scrollTop=0;
      }
    }
    return result;
  };
  // Full-screen nearby channels: every arrow press redraws the list, which used to put each logo
  // back to its initials until the picture loaded again. Logos already shown are moved over.
  if(typeof showNearby==='function'){
    var near0=showNearby;
    showNearby=function(){
      var box=document.getElementById('nearby'),keep={};
      if(box)Array.prototype.forEach.call(box.querySelectorAll('[data-near]'),function(b){
        var L=b.querySelector('.logo');
        if(L&&!L.hasAttribute('data-art'))keep[b.getAttribute('data-near')]=L;
      });
      var r=near0.apply(this,arguments);
      if(box)Array.prototype.forEach.call(box.querySelectorAll('[data-near]'),function(b){
        var old=keep[b.getAttribute('data-near')],L=b.querySelector('.logo');
        if(old&&L&&old!==L)L.parentNode.replaceChild(old,L);
      });
      return r;
    };
  }
  // Every other menu over the full-screen picture (Audio tracks, Video format, the guide…)
  // wears the same see-through panel as Stream info.
  if(typeof popup==='function'){
    var basePopup=popup;
    popup=function(title){
      if(title==='Channel format')arguments[0]='Video format';
      var r=basePopup.apply(this,arguments);
      if(full)modal.classList.add('lfSub');
      return r;
    };
  }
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
    if(!full && modal.open){var own=modal.querySelector('.lfSummary');if(own&&own.lf)paint(own);}
  },350);
  schedule();
})();

/* Every menu: the remote's arrows follow what is on screen. Left and right move within a row,
   up and down to the row above or below, and an arrow with nothing in its direction does
   nothing (it used to step to the next item, so up and down also walked along a row). */
(function () {
  'use strict';
  var modal = document.getElementById('modal');
  if (!modal) return;
  var DIR = { 37: 'l', 38: 'u', 39: 'r', 40: 'd', ArrowLeft: 'l', ArrowUp: 'u', ArrowRight: 'r', ArrowDown: 'd' };
  function boxOf(e) { var r = e.getBoundingClientRect(); return { e: e, x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; }
  function targets() {
    return Array.prototype.filter.call(modal.querySelectorAll('button,[tabindex="0"]'), function (e) {
      return !e.disabled && e.offsetParent !== null && e.getBoundingClientRect().width > 0;
    }).map(boxOf);
  }
  function pick(dir, from, all) {
    var row = Math.max(from.h / 2, 6), best = null, score = Infinity;
    if (dir === 'l' || dir === 'r') {
      all.forEach(function (b) {
        if (b.e === from.e || Math.abs(b.y - from.y) > row) return;
        var dx = dir === 'r' ? b.x - from.x : from.x - b.x;
        if (dx > 1 && dx < score) { score = dx; best = b; }
      });
      return best;
    }
    var next = null;
    all.forEach(function (b) {
      var dy = dir === 'd' ? b.y - from.y : from.y - b.y;
      if (b.e !== from.e && dy > row && (next === null || dy < next)) next = dy;
    });
    if (next === null) return null;
    all.forEach(function (b) {
      var dy = dir === 'd' ? b.y - from.y : from.y - b.y;
      if (b.e === from.e || Math.abs(dy - next) > row) return;
      var dx = Math.abs(b.x - from.x);
      if (dx < score) { score = dx; best = b; }
    });
    return best;
  }
  window.addEventListener('keydown', function (ev) {
    if (!modal.open || document.body.classList.contains('lfTouch')) return;
    var dir = DIR[ev.key] || DIR[ev.keyCode], cur = document.activeElement;
    if (!dir || !cur || !modal.contains(cur) || /^(INPUT|SELECT|TEXTAREA)$/.test(cur.tagName)) return;
    var all = targets();
    if (!all.length) return;
    var to = pick(dir, boxOf(cur), all);
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (!to) return;
    to.e.focus();
  }, true);
})();
