// LiveFlow for the web browser: the LG app's code runs unchanged; this file adapts what differs.
//  - The private key (the same one the Manager uses) is typed once and kept in this browser only.
//  - Provider requests go through this site's /p/ relay when the browser cannot reach the provider
//    itself (an http:// provider on an https:// page, or a provider that blocks web pages).
//  - Streams play with hls.js (HLS) or mpegts.js (MPEG-TS) instead of the TV's built-in player.
//  - Audio tracks of HLS streams appear in the Audio menu, as the TV's media pipeline does on LG.
(function () {
  'use strict';
  var KEY_RE = /^[0-9a-f]{32}$/;

  // ---- private key -------------------------------------------------------------------------
  function storedKey() { try { return localStorage.lfWebKey || ''; } catch (e) { return ''; } }
  window.lfWebKey = storedKey();

  // Synchronous SHA-256, so the relay address is ready before the first request.
  function sha256hex(text) {
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(text)), n = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var s = 56; s >= 0; s -= 8) bytes.push(s >= 32 ? Math.floor(n / Math.pow(2, s)) & 255 : (n >>> s) & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], W = new Array(64);
    function r(x, c) { return (x >>> c) | (x << (32 - c)); }
    for (var o = 0; o < bytes.length; o += 64) {
      for (var i = 0; i < 16; i++) W[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
      for (i = 16; i < 64; i++) W[i] = (W[i - 16] + (r(W[i - 15], 7) ^ r(W[i - 15], 18) ^ (W[i - 15] >>> 3)) + W[i - 7] + (r(W[i - 2], 17) ^ r(W[i - 2], 19) ^ (W[i - 2] >>> 10))) | 0;
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join('');
  }
  var token = KEY_RE.test(window.lfWebKey) ? sha256hex('LiveFlow auth ' + window.lfWebKey) : '';

  // ---- relay -------------------------------------------------------------------------------
  function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function providerHost() {
    try { return typeof account !== 'undefined' && account && account.base ? new URL(account.base).host : ''; } catch (e) { return ''; }
  }
  // Which addresses need the relay: the provider (its API and streams), and anything http:// on this https:// page.
  function needsRelay(u) {
    if (!token) return false;
    var x;
    try { x = new URL(u, location.href); } catch (e) { return false; }
    if (x.protocol !== 'http:' && x.protocol !== 'https:') return false;
    if (x.host === location.host || x.host === '127.0.0.1:47800') return false;
    if (x.protocol === 'http:' && location.protocol === 'https:') return true;
    if (x.host === providerHost()) return true;
    return /\/(player_api|get|xmltv)\.php$|\/live\/[^/]+\/[^/]+\//.test(x.pathname);
  }
  // A provider behind Cloudflare may refuse requests from Cloudflare's own servers (the relay).
  // Then this browser asks it directly, over https: that works if the provider allows web pages.
  var HTTPS_PORT = { '': '', '80': '', '8080': '8443', '2052': '2053', '2082': '2083', '2086': '2087', '2095': '2096', '8880': '' };
  function directHosts() { try { return JSON.parse(localStorage.lfDirect || '{}'); } catch (e) { return {}; } }
  function direct(x) {
    if (x.protocol === 'http:') { x.protocol = 'https:'; x.port = HTTPS_PORT[x.port] !== undefined ? HTTPS_PORT[x.port] : x.port; }
    return x.href;
  }
  // The LiveFlow helper on this PC (LiveFlowHelper.exe) reaches the provider from your own connection,
  // like the LG app does. When it runs, every provider request goes through it.
  var HELPER = 'http://127.0.0.1:47800', helperOn = false, helperSound = false;
  function findHelper() {
    if (!token) return;
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 2500);
    nativeFetch(HELPER + '/ping', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }).then(function (r) { return r.json(); })
      .then(function (j) { helperOn = !!(j && j.liveflow === 'helper'); helperSound = helperOn && !!j.sound; })
      .catch(function () { helperOn = helperSound = false; })
      .then(function () { clearTimeout(timer); window.lfHelper = helperOn; });
  }
  window.lfFindHelper = findHelper;
  function route(u) {
    if (typeof u !== 'string' || !needsRelay(u)) return u;
    var x = new URL(u, location.href);
    if (helperOn) return HELPER + '/p/' + token + '/' + b64url(x.href);
    if (directHosts()[x.hostname]) return direct(x);
    return location.origin + '/p/' + token + '/' + b64url(x.href);
  }
  function hostOfRelayed(url) {
    var m = /\/p\/[0-9a-f]{64}\/([A-Za-z0-9_-]+)/.exec(url || '');
    if (!m) return '';
    try { return new URL(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))).hostname; } catch (e) { return ''; }
  }
  window.lfRoute = route;

  var xhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var args = Array.prototype.slice.call(arguments);
    args[1] = route(String(url));
    if (args[1] !== String(url)) this.addEventListener('load', relayRefusal);
    return xhrOpen.apply(this, args);
  };
  // When the provider refuses the relay, say who refused (the relay adds a short note, without the address).
  function relayRefusal() {
    var why = this.status >= 400 && this.getResponseHeader('X-LiveFlow-Upstream');
    if (!why) return;
    window.lfRelayRefusal = why;
    var host = /cloudflare/.test(why) && hostOfRelayed(this.responseURL);
    if (host) {
      var d = directHosts(); d[host] = 1;
      try { localStorage.lfDirect = JSON.stringify(d); } catch (e) {}
      why += ' | the provider blocks Cloudflare: start LiveFlowHelper.exe on this PC, then press Connect / check now again';
    }
    var bar = document.getElementById('lfRelayNote');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'lfRelayNote';
      bar.setAttribute('role', 'alert');
      bar.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483647;padding:14px 18px;border-radius:12px;background:#fff4e5;color:#5c3b00;font:600 16px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0006';
      document.body.appendChild(bar);
      bar.onclick = function () { bar.remove(); };
    }
    bar.textContent = 'Provider refused the web relay · ' + why + ' · (click to close)';
    // Dialogs sit in the top layer: show the note in the open one as well.
    var open = document.querySelector('dialog[open]');
    if (open && !open.querySelector('.lfRelayCopy')) { var p = document.createElement('p'); p.className = 'lfRelayCopy'; p.style.cssText = 'color:#ffb74d;font-weight:600'; open.appendChild(p); }
    if (open) open.querySelector('.lfRelayCopy').textContent = 'Relay: ' + why;
  }
  var nativeFetch = window.fetch;
  setTimeout(findHelper, 0);
  setInterval(function () { if (!helperOn) findHelper(); }, 15000);
  window.fetch = function (input, init) {
    if (typeof input === 'string') input = route(input);
    else if (input && input.url) { var to = route(input.url); if (to !== input.url) input = new Request(to, input); }
    var asked = typeof input === 'string' ? input : input && input.url || '';
    var answer = nativeFetch.call(this, input, init);
    if (asked.indexOf(HELPER + '/t/') === 0) answer.then(function (r) {
      var t = r.headers.get('X-LiveFlow-Audio');
      if (t && current && current.sound) try { lgMedia.audio = t.split('|').filter(Boolean); } catch (e) {}
    }, function () {});
    return answer;
  };

  // ---- player ------------------------------------------------------------------------------
  var mediaSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  var current = null; // { el, hls?, ts? }
  var STREAM = /\/live\/[^/]+\/[^/]+\/[^/?#]+\.(m3u8|ts)(\?|#|$)/i;

  function destroy() {
    var c = current;
    current = null;
    if (!c) return;
    try { if (c.hls) c.hls.destroy(); } catch (e) {}
    try { if (c.ts) { c.ts.pause(); c.ts.unload(); c.ts.detachMediaElement(); c.ts.destroy(); } } catch (e) {}
    try { if (window.lgMedia) lgMedia.audio = []; } catch (e) {}
  }
  // Tells the app the stream failed, so its own recovery (reconnect, switch to TS/HLS) runs.
  function fail(el, c) {
    if (current !== c) return;
    destroy();
    try { mediaSrc.set.call(el, 'data:video/mp4;base64,'); } catch (e) {}
  }
  function savedTrack() {
    try { var a = saved.audio[streamIds[id]]; return a >= 0 ? a : 0; } catch (e) { return 0; }
  }
  function attach(el, url, track) {
    destroy();
    var to = route(url), c = { el: el, src: url };
    current = c;
    el._lfSrc = url;
    // With the helper's sound conversion, every channel plays as MPEG-TS with AAC sound: Chrome cannot
    // play the MP2 and AC-3 sound most TV channels have.
    if (helperSound && window.mpegts && mpegts.getFeatureList().mseLivePlayback) {
      c.sound = true;
      c.track = track >= 0 ? track : savedTrack();
      var ts0 = new URL(url, location.href).href.replace(/\.m3u8(\?|#|$)/i, '.ts$1');
      var conv = HELPER + '/t/' + token + '/' + b64url(ts0) + '?a=' + c.track;
      var tp = c.ts = mpegts.createPlayer({ type: 'mpegts', isLive: true, url: conv }, { enableWorker: false, lazyLoad: false, liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 8, liveBufferLatencyMinRemain: 2, autoCleanupSourceBuffer: true });
      tp.on(mpegts.Events.ERROR, function () { fail(el, c); });
      tp.attachMediaElement(el);
      tp.load();
      return;
    }
    if (/\.m3u8(\?|#|$)/i.test(url) && window.Hls && Hls.isSupported()) {
      var hls = c.hls = new Hls({ backBufferLength: 30, maxBufferLength: 30, liveSyncDurationCount: 3, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 3, fragLoadingMaxRetry: 3 });
      var recovered = 0;
      hls.on(Hls.Events.ERROR, function (ev, d) {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && recovered++ < 2) return hls.recoverMediaError();
        fail(el, c);
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, function () {
        try { lgMedia.audio = hls.audioTracks.map(function (t) { return [t.lang && t.lang.toUpperCase(), t.name, t.audioCodec].filter(Boolean).join(' · '); }); } catch (e) {}
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, function (ev, d) {
        var lv = hls.levels[d.level];
        try { if (lv && lv.bitrate && typeof showBits === 'function') showBits(lv.bitrate, 'provider'); } catch (e) {}
      });
      hls.loadSource(to);
      hls.attachMedia(el);
    } else if (/\.ts(\?|#|$)/i.test(url) && window.mpegts && mpegts.getFeatureList().mseLivePlayback) {
      var ts = c.ts = mpegts.createPlayer({ type: 'mpegts', isLive: true, url: to }, { enableWorker: false, lazyLoad: false, liveBufferLatencyChasing: true, liveBufferLatencyMaxLatency: 8, liveBufferLatencyMinRemain: 2, autoCleanupSourceBuffer: true });
      ts.on(mpegts.Events.ERROR, function () { fail(el, c); });
      ts.attachMediaElement(el);
      ts.load();
    } else {
      mediaSrc.set.call(el, to);
    }
  }
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    configurable: true,
    enumerable: true,
    get: function () { return this._lfSrc || mediaSrc.get.call(this); },
    set: function (v) {
      v = String(v);
      if (STREAM.test(v)) return attach(this, v);
      // hls.js and mpegts.js hand the element their own blob: address: keep the player.
      if (v.indexOf('blob:') !== 0 && !fromPlayer()) { if (current && current.el === this) destroy(); this._lfSrc = ''; }
      mediaSrc.set.call(this, v);
    }
  });
  // hls.js and mpegts.js set and clear src themselves while they work: that must not end the stream.
  function fromPlayer() { return /vendor\/(hls\.min|mpegts)\.js/.test(String(new Error().stack)); }
  var removeAttr = Element.prototype.removeAttribute;
  Element.prototype.removeAttribute = function (name) {
    // Only the app's own "stop" (removeAttribute then load) ends the stream; hls.js and mpegts.js
    // also clear src while they work, which must not.
    if (this instanceof HTMLMediaElement && String(name).toLowerCase() === 'src' && !fromPlayer()) {
      if (current && current.el === this) destroy();
      this._lfSrc = '';
    }
    return removeAttr.apply(this, arguments);
  };

  // ---- after the app's scripts ---------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', function () {
    // The Audio menu's track list (filled above) switches tracks here instead of the TV's media service.
    window.selectLGTrack = function (i) {
      if (current && current.hls && current.hls.audioTracks.length > i) { current.hls.audioTrack = i; return true; }
      // Converted sound: start the stream again with the other track.
      if (current && current.sound && i >= 0) {
        var el = current.el, src = current.src;
        attach(el, src, i);
        try { var p = el.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
        return true;
      }
      return false;
    };
    if (!KEY_RE.test(window.lfWebKey)) askKey();
  });

  function askKey() {
    var manual = false;
    try { manual = localStorage.lfCloud === 'manual'; } catch (e) {}
    if (manual) return;
    // A modal dialog, so it stays above the app's own dialogs (they share the browser's top layer).
    var box = document.createElement('dialog');
    box.id = 'lfKey';
    box.innerHTML = '<form><h1>LiveFlow</h1><p>Type the private key from LiveFlow on your LG TV (Settings › Cloud sync). It is the same key the Manager asks for, and it stays in this browser.</p>' +
      '<label for="lfKeyIn">Private key</label><input id="lfKeyIn" autocomplete="off" spellcheck="false" inputmode="latin" placeholder="xxxx xxxx xxxx xxxx xxxx xxxx xxxx xxxx">' +
      '<p id="lfKeyErr" role="alert"></p><div><button type="submit">Connect</button><button type="button" id="lfKeyLocal">Use without sync</button></div></form>';
    document.body.appendChild(box);
    box.showModal();
    box.addEventListener('cancel', function (e) { e.preventDefault(); });
    setInterval(function () {
      if (box.open && document.querySelector('dialog[open]:not(#lfKey)')) { box.close(); box.showModal(); }
    }, 300);
    var input = box.querySelector('input');
    input.focus();
    box.querySelector('form').onsubmit = function (e) {
      e.preventDefault();
      var k = input.value.toLowerCase().replace(/[^0-9a-f]/g, '');
      if (!KEY_RE.test(k)) { box.querySelector('#lfKeyErr').textContent = 'The key has 32 characters, 0–9 and a–f.'; return; }
      try { localStorage.lfWebKey = k; localStorage.lfCloud = 'yes'; } catch (err) {}
      location.reload();
    };
    box.querySelector('#lfKeyLocal').onclick = function () {
      try { localStorage.lfCloud = 'manual'; } catch (err) {}
      location.reload();
    };
    // Keys typed here are not remote-control keys for the app behind.
    box.addEventListener('keydown', function (e) { e.stopPropagation(); }, true);
  }

  // Forget the key in this browser: lfForgetKey() in the console, or the link in Settings › Cloud sync.
  window.lfForgetKey = function () { try { delete localStorage.lfWebKey; localStorage.lfCloud = 'manual'; } catch (e) {} location.reload(); };
})();
