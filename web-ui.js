// LiveFlow web: desktop additions on top of the TV app.
//  - Text size (Settings), kept in this browser.
//  - Column widths can be dragged; double-click a grip to reset.
//  - The picture can pop out into its own window (picture-in-picture), sized freely and kept on top.
//  - Footer and Shortcuts show keyboard keys instead of the TV remote's colour buttons.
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

  // ---- Footer hints and Shortcuts ----
  function k(key, text) { return '<kbd>' + key + '</kbd>' + text + '<span class="gap"></span>'; }
  hints = function () {
    $('keys').innerHTML = full
      ? k('↑ ↓', 'Browse') + k('Enter', 'Watch') + k('←', 'Recent') + k('→', 'Info') + k('A', 'Audio') + k('P', 'Separate window') + k('Esc', 'Back to list')
      : k('Enter', 'Preview / full screen') + k('F', 'Favourite') + k('R', 'Recent') + k('G', 'Guide') + k('A', 'Audio') + k('I', 'Info') + k('P', 'PiP') + k('/', 'Search');
  };
  help = function () {
    popup('Keyboard &amp; mouse',
      '<p><b>Mouse</b> · Click a channel to preview it, click it again (or the picture) for full screen. Drag the lines between the columns to resize them; double-click a line to reset.</p>' +
      '<p><b>Keys</b> · ↑ ↓ ← → move, Enter selects, Esc goes back. PgUp / PgDn change channel. Type a channel number and press Enter; 0 or Q switches back to the previous channel.</p>' +
      '<p>F favourite · R recent · G guide · A audio · I stream info · P picture in a separate window · / search all channels.</p>' +
      '<p>M mute · Space stop / play · V open in VLC. Text size and autoplay are in Settings.</p>' + btn('Close', 'm.close()', 'on'));
  };
  var showDetails = details;
  details = function () {
    showDetails();
    var row = document.querySelector('#info .compactActions');
    if (live && row && !document.getElementById('lfPopBtn')) {
      var b = document.createElement('button'); b.id = 'lfPopBtn'; b.className = 'chip';
      b.textContent = document.pictureInPictureElement ? 'Window back' : 'Separate window';
      b.onclick = function () { lfPopOut(); };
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
