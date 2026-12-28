// LiveFlow web: desktop additions on top of the TV app.
//  - Text size (Settings), kept in this browser.
//  - Column widths can be dragged; double-click a grip to reset.
//  - The picture can pop out into its own window (picture-in-picture), sized freely and kept on top.
//  - Keep keyboard shortcuts active without displaying hints.
(function () {
  var SIZES = [0.72, 0.8, 0.88, 0.94, 1, 1.07, 1.15, 1.25, 1.4];
  var DEFAULT_SIZE = 4, DEFAULT_COLS = [20, 30];
  function load(k, d) { try { var v = localStorage[k]; return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function store(k, v) { try { localStorage[k] = JSON.stringify(v); } catch (e) {} }
  var root = document.documentElement.style;
  var size = load('lfUiSize', DEFAULT_SIZE); if (!(size >= 0 && size < SIZES.length)) size = DEFAULT_SIZE;
  var cols = load('lfCols', DEFAULT_COLS); if (!Array.isArray(cols) || cols.length !== 2) cols = DEFAULT_COLS.slice();

  function relayout() {
    requestAnimationFrame(function () { try { rect(); } catch (e) {} try { artwork(); } catch (e) {} });
  }
  function applySize() { root.setProperty('--k', SIZES[size]); relayout(); }
  function applyCols() { root.setProperty('--c1', cols[0] + '%'); root.setProperty('--c2', cols[1] + '%'); relayout(); }
  applySize(); applyCols();

  window.lfTextSize = function (step) {
    size = step === 0 ? DEFAULT_SIZE : Math.max(0, Math.min(SIZES.length - 1, size + step));
    store('lfUiSize', size); applySize();
    var s = document.getElementById('lfSizeNow'); if (s) s.textContent = Math.round(SIZES[size] / SIZES[DEFAULT_SIZE] * 100) + ' %';
  };

  // ---- Column grips ----
  var main = document.querySelector('main'), first = main.querySelector('section'), pane = document.getElementById('channelPane');
  function grip(i, after) {
    var g = document.createElement('div'); g.className = 'lfGrip'; g.title = 'Drag to resize · double-click to reset';
    after.parentNode.insertBefore(g, after.nextSibling);
    g.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('on'); document.body.classList.add('lfDragging');
      var box = main.getBoundingClientRect(), start = e.clientX, c0 = cols.slice();
      function move(ev) {
        var d = (ev.clientX - start) / box.width * 100;
        if (i === 0) { cols[0] = clamp(c0[0] + d, 10, 40); cols[1] = c0[1]; }
        else cols[1] = clamp(c0[1] + d, 16, 55);
        if (100 - cols[0] - cols[1] < 22) cols[1] = 100 - cols[0] - 22;
        cols = [round(cols[0]), round(cols[1])]; applyCols();
      }
      function up() {
        g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
        g.classList.remove('on'); document.body.classList.remove('lfDragging'); store('lfCols', cols);
      }
      g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
    });
    g.addEventListener('dblclick', function () { cols = DEFAULT_COLS.slice(); store('lfCols', cols); applyCols(); });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function round(v) { return Math.round(v * 10) / 10; }
  grip(0, first); grip(1, pane);

  // ---- Picture in its own window ----
  window.lfPopOut = function () {
    var v = document.getElementById('picture');
    if (document.pictureInPictureElement) { document.exitPictureInPicture().catch(function () {}); return; }
    if (!document.pictureInPictureEnabled || !v || !v.requestPictureInPicture) return toast('This browser cannot show the picture in a separate window', 3000);
    if (!live || v.readyState < 1) return toast('Start a channel first', 2200);
    v.disablePictureInPicture = false;
    v.requestPictureInPicture().then(function () { if (full) toggle(); }).catch(function (e) { toast('Separate window not available · ' + (e && e.message || 'blocked'), 3200); });
  };
  function pipNote() {
    var s = document.getElementById('screen'); if (!s || document.getElementById('lfPipNote')) return;
    var n = document.createElement('div'); n.id = 'lfPipNote';
    n.innerHTML = '<span>Playing in a separate window</span><button onclick="lfPopOut()">Bring the picture back</button>';
    s.appendChild(n);
  }
  pipNote();
  new MutationObserver(pipNote).observe(document.getElementById('screen'), { childList: true });
  setInterval(function () {
    var on = !!document.pictureInPictureElement;
    if (on !== document.body.classList.contains('lfPip')) { document.body.classList.toggle('lfPip', on); try { details(); } catch (e) {} }
  }, 400);

  // ---- Keyboard: G guide, P pop-out (the rest is handled by the app) ----
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    var a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    if (m.open) return;
    if (e.keyCode === 71) { e.preventDefault(); guide(); }
    else if (e.keyCode === 80) { e.preventDefault(); lfPopOut(); }
  }, true);

  hints=function(){};
  var showDetails = details;
  details = function () {
    showDetails();
    var row = document.querySelector('#info .compactActions');
    if (live && row && !document.getElementById('lfPopBtn')) {
      var b = document.createElement('button'); b.id = 'lfPopBtn'; b.className = 'chip';
      b.textContent = document.pictureInPictureElement ? 'Window back' : 'Separate window';
      b.onclick = function () { lfPopOut(); };
      b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="11" width="8" height="6" rx=".7" fill="currentColor" stroke="none"/></svg>');
      row.appendChild(b);
    }
  };
  var showSettings = settings;
  settings = function () {
    showSettings();
    var head = m.querySelector('.row'); if (!head) return;
    var box = document.createElement('div');
    box.innerHTML = '<label>Text size</label><div class="lfSize">' + btn('A −', 'lfTextSize(-1)', 'chip') + '<span id="lfSizeNow"></span>' + btn('A +', 'lfTextSize(1)', 'chip') + btn('Default', 'lfTextSize(0)', 'chip') + '</div>';
    head.parentNode.insertBefore(box, head.nextSibling);
    document.getElementById('lfSizeNow').textContent = Math.round(SIZES[size] / SIZES[DEFAULT_SIZE] * 100) + ' %';
  };
  try { hints(); details(); } catch (e) {}
})();

// Stream info on the web: the TV panel is sized to the screen width, so on a large monitor it is
// scaled down to what a 1400-pixel-wide screen shows (the Text size setting still applies).
(function () {
  var html = document.documentElement;
  html.classList.add('lfWeb');
  function scale() { html.style.setProperty('--lfWebScale', Math.min(1, 1400 / Math.max(1, window.innerWidth)).toFixed(3)); }
  scale(); window.addEventListener('resize', scale);
  // The web player measures FPS and bitrate from the stream packets all the time; the button
  // starts a fresh reading and reports it.
  window.lfWebMeasure = function () {
    if (typeof video === 'undefined' || !video) { toast('Start the channel first', 1800); return; }
    toast('Measuring FPS & bitrate…', 2600);
    var at = id;
    setTimeout(function () {
      if (at !== id) return;
      var box = document.createElement('div'); box.innerHTML = LF.metrics();
      var parts = Array.prototype.map.call(box.querySelectorAll('.chip'), function (c) { return c.textContent; })
        .filter(function (t) { return /fps|Mbps/i.test(t); });
      toast(parts.length ? 'Measured · ' + parts.join(' · ') : 'Measurement unavailable for this stream', 4200);
    }, 3000);
  };
})();
