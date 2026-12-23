// LiveFlow: one channel-name shape for logos and the guide, whatever the provider writes.
// Providers put operator tags in front of names ("SKY: AMC", "TV: LA 1", "RK: 48 HOURS") and
// decorations behind them ("ᴿᴬᵂ", "⁶⁰ᶠᵖˢ", "◉"). For lookups only (never for display), a name
// whose prefix is not a country gets the country of its group instead ("CZ: AMC"), and the
// decorations are dropped, so the same channel finds the same logo and guide in every playlist.
// Load after logos.js, logo-rules.js, pack.js and guide-lookup.js.
var LOGO_REAL = {};
"ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg eh er es fi fj fk fo fr ga gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in int io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pn pr ps pt pw py qa re ro rs ru rw sa sb sd se sg sh si sj sk sl sm sn so sv sx sy sz tc td tg th tj tk tl tm tn tr tt tw tz ua ug uk um us uy uz va vc ve vi vn vu wf ws xk ye yt za zm zw".split(" ").forEach(function (l) { LOGO_REAL[l] = 1; });
(function () {
  if (typeof logoLand !== 'function') return;
  var land0 = logoLand;
  // "SR:" is Serbia in IPTV lists; two-letter tags that are not countries are no country at all.
  logoLand = function (e) { e = String(e || '').toLowerCase(); if (e === 'sr') return 'rs'; var l = land0(e); return l && (l.length > 2 || LOGO_REAL[l]) ? l : ''; };
  var DECOR = /[\u00b2\u00b3\u00b9\u02b0-\u02ff\u1d2c-\u1d6a\u1d9c-\u1dbf\u2070-\u209f\u2c7c\u2c7d\u2190-\u21ff\u2300-\u27bf\u2b00-\u2bff\ufe0f]+/g;
  function clean(s) { s = String(s || '').replace(/\bSPRTS\b/g, 'SPORTS'); DECOR.lastIndex = 0; return DECOR.test(s) ? s.replace(DECOR, ' ').replace(/\s{2,}/g, ' ').trim() : s.trim(); }
  window.lfCanon = function (name, group) {
    var raw = String(name || ''), c = clean(raw);
    if (!group || typeof logoGroupLand !== 'function') return c;
    var p = /^\s*([a-z]{2,3})\s*:\s*/i.exec(c);
    if (p && (logoLand(p[1]) || (typeof LOGO_NOLAND !== 'undefined' && LOGO_NOLAND[p[1].toLowerCase()]))) return c;
    var gl = logoGroupLand(group), tag = /^\s*[a-z0-9&+.]{1,6}\s*[:|]\s*/i.exec(c);
    if (!gl || gl === 'int') return tag ? c.slice(tag[0].length) : c;
    if (tag) c = c.slice(tag[0].length);
    else if (!/^[a-z0-9]{2,5}\s*\|/i.test(String(group).trim())) return clean(raw);
    return gl.toUpperCase() + ': ' + c;
  };
  function wrap2(fn) { return function (name, group) { var a = Array.prototype.slice.call(arguments); a[0] = lfCanon(name, group); return fn.apply(this, a); }; }
  if (typeof brandLogo === 'function') brandLogo = wrap2(brandLogo);
  if (typeof packLogo === 'function') { window.packLogo = wrap2(packLogo); }
  if (typeof guideLookup === 'function') guideLookup = wrap2(guideLookup);
  // Logos that only see a name (station files, tv-logos, the directory) get the same shape:
  // the channel's provider hint carries the lookup name, the list still shows the original.
  if (typeof attachArt === 'function') {
    var art0 = attachArt;
    attachArt = function (e, t) {
      try {
        var o = streamIds[t], h = logoHints[o], ch = channels[t];
        if (h && ch && !h.lfRaw) { h.lfRaw = h.name || ''; h.name = lfCanon(h.lfRaw || ch[0], ch[2]); }
      } catch (x) {}
      return art0.apply(this, arguments);
    };
  }
})();
