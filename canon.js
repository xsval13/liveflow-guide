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
  var DECOR_PLUS = new RegExp(DECOR.source + '\\+', 'g');
  function clean(s) {
    s = String(s || '').replace(/\bSPRTS\b/g, 'SPORTS').replace(/SP\u26bdRTS/gi, 'SPORTS');
    DECOR.lastIndex = 0;
    if (!DECOR.test(s)) return s.trim();
    return s.replace(DECOR_PLUS, ' ').replace(DECOR, ' ').replace(/\s+[&\/](?=\s*(?:\(|$))/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  // Lookups repeat for the same channels on every scroll, group change and search keystroke, and each
  // one runs through about a thousand pack rules, so answers are kept until the pack or the logo
  // setting changes.
  var memo = Object.create(null), memoN = 0, memoRev = null;
  function memoKey() {
    var r = (typeof lfPack !== 'undefined' && lfPack ? lfPack.rev : '') + '|' + (typeof externalLogos !== 'undefined' && externalLogos ? 1 : 0);
    if (r !== memoRev || memoN > 60000) { memo = Object.create(null); memoN = 0; memoRev = r; }
  }
  function cached(id, fn) {
    return function (name, group, mode) {
      memoKey();
      var k = id + '\u0001' + name + '\u0001' + group + '\u0001' + (mode || ''), v = memo[k];
      if (v !== undefined) return v;
      v = fn.apply(this, arguments);
      if (typeof v === 'string') { memo[k] = v; memoN++; }
      return v;
    };
  }
  window.lfCanon = function (name, group) {
    memoKey();
    var k = 'c\u0001' + name + '\u0001' + group, v = memo[k];
    if (v !== undefined) return v;
    memoN++;
    return (memo[k] = canon(name, group));
  };
  // IPTV.org-style playlists: groups named after countries, names with decorations such as
  // "(1080p)", "[Geo-blocked]", "(Czech Republic)" or a trailing "Czechia". Those come off, and the
  // group's country is put in front ("CZ: CT Sport"), as for providers that write it themselves.
  var COUNTRY = "Saint Vincent and the Grenadines|Democratic Republic of the Congo|British Virgin Islands|Bosnia and Herzegovina|Saint Kitts and Nevis|Republic of the Congo|United Arab Emirates|Antigua and Barbuda|Trinidad and Tobago|Dominican Republic|Russian Federation|Equatorial Guinea|French Polynesia|Papua New Guinea|Northern Ireland|North Macedonia|Czech Republic|Western Sahara|United Kingdom|French Guiana|Faroe Islands|United States|New Caledonia|Côte d'Ivoire|Liechtenstein|Great Britain|Hong Kong SAR|Sint Maarten|Turkmenistan|Vatican City|Sierra Leone|Saudi Arabia|Burkina Faso|South Africa|Saint Lucia|Afghanistan|South Sudan|Puerto Rico|North Korea|Philippines|Ivory Coast|South Korea|New Zealand|Netherlands|El Salvador|Switzerland|Azerbaijan|Mauritania|San Marino|Martinique|Costa Rica|Luxembourg|Guadeloupe|Montenegro|Kyrgyzstan|Cape Verde|Mozambique|Tajikistan|Uzbekistan|Bangladesh|Madagascar|Kazakhstan|Macedonia|Guatemala|Sri Lanka|Australia|Lithuania|Indonesia|Hong Kong|Greenland|Mauritius|Nicaragua|Argentina|Venezuela|Singapore|Palestine|Pakistan|Zimbabwe|Colombia|Slovakia|Suriname|Maldives|Slovenia|Paraguay|Tanzania|Barbados|Cambodia|Scotland|Cameroon|Guernsey|Honduras|Mongolia|Ethiopia|Bulgaria|Portugal|Thailand|Malaysia|Morocco|Bahamas|Austria|Uruguay|Holland|Albania|Reunion|Eritrea|Somalia|Andorra|Bolivia|Finland|Iceland|Nigeria|England|Moldova|Ukraine|Belarus|Denmark|Vietnam|Bahrain|Comoros|Ecuador|Germany|Algeria|Romania|Vatican|Lebanon|Belgium|Burundi|Hungary|Curacao|Tunisia|Ireland|Bonaire|Estonia|Czechia|Türkiye|Namibia|Croatia|Georgia|Senegal|Turkiye|Jamaica|Armenia|Myanmar|Guinea|Guyana|Brazil|Kosovo|Russia|Canada|Jordan|Sweden|Taiwan|Cyprus|Malawi|Uganda|Bosnia|Kuwait|Latvia|Mexico|Gambia|Greece|Rwanda|Monaco|Serbia|Turkey|France|Poland|Norway|Belize|Israel|Angola|Panama|Brunei|Niger|Yemen|Macao|Samoa|Sudan|Korea|China|Wales|Aland|Spain|Ghana|Malta|Egypt|Haiti|Japan|Libya|Nepal|Syria|Chile|Kenya|Italy|Aruba|Qatar|India|Benin|Guam|Oman|Iran|Mali|Togo|Fiji|Peru|Iraq|Chad|Cuba|Laos|USA|UK";
  var COUNTRY_GROUP = new RegExp("^\\s*(?:" + COUNTRY + ")\\s*$", "i"),
    COUNTRY_PAREN = new RegExp("\\s*\\((?:" + COUNTRY + ")\\)", "ig"),
    COUNTRY_TAIL = new RegExp("\\s+(?:" + COUNTRY + ")\\s*$", "i");
  function tidy(s, countryGroup) {
    if (!countryGroup) return s;
    s = s.replace(/\s*\[[^\]]{1,24}\]/g, "").replace(/\s*\(\d{3,4}[pi]\d{0,2}\)/gi, "").replace(COUNTRY_PAREN, "");
    for (var i = 0; i < 2; i++) {
      var t = s.replace(COUNTRY_TAIL, "");
      if (t === s || !/[a-z0-9]/i.test(t)) break;
      s = t;
    }
    return s.replace(/\s{2,}/g, " ").trim();
  }
  function canon(name, group) {
    var raw = String(name || ''), cg = !!group && COUNTRY_GROUP.test(String(group)), c = tidy(clean(raw), cg);
    if (!group || typeof logoGroupLand !== 'function') return c;
    if (cg) {
      var l = logoGroupLand(group);
      return l && l !== 'int' && !/^\s*[a-z]{2,3}\s*:/i.test(c) ? l.toUpperCase() + ': ' + c : c;
    }
    if (/^[^a-z0-9]/i.test(c)) return c;
    var p = /^\s*([a-z]{2,3})\s*:\s*/i.exec(c);
    if (p && (logoLand(p[1]) || (typeof LOGO_NOLAND !== 'undefined' && LOGO_NOLAND[p[1].toLowerCase()]))) return c;
    var gl = logoGroupLand(group), tag = /^\s*[a-z0-9&+.]{1,6}(?:\s(?:en|fr|es|de|it|pt|ar|nl))?\s*[:|]\s*/i.exec(c);
    if (!gl || gl === 'int') return tag ? c.slice(tag[0].length) : c;
    if (tag) c = c.slice(tag[0].length);
    else if (!/^[a-z0-9]{2,5}\s*\|/i.test(String(group).trim())) return tidy(clean(raw), false);
    return gl.toUpperCase() + ': ' + c;
  }
  function wrap2(fn) { return function (name, group) { var a = Array.prototype.slice.call(arguments); a[0] = lfCanon(name, group); return fn.apply(this, a); }; }
  if (typeof brandLogo === 'function') brandLogo = cached('b', wrap2(brandLogo));
  if (typeof packLogo === 'function') { window.packLogo = cached('p', wrap2(packLogo)); }
  // "guideLands": [group pattern, name pattern, land] give a country, for the guide only, to channels
  // in mixed groups without one ("4K| UHD": "4K: ESPN" → "US: ESPN"), so the guide and its pack
  // corrections can find them. Logos keep the name as it is.
  var glRev = null, glRows = [];
  function guideLand(name, group) {
    if (typeof lfPack === 'undefined') return '';
    if (lfPack.rev !== glRev) {
      glRev = lfPack.rev; glRows = [];
      try {
        var raw = JSON.parse(localStorage.getItem('lfPack1') || 'null');
        if (raw && String(raw.rev) === String(lfPack.rev) && Array.isArray(raw.guideLands))
          raw.guideLands.slice(0, 300).forEach(function (x) {
            if (!Array.isArray(x) || !/^[a-z]{2,3}$/.test(x[2]) || String(x[0]).length > 300 || String(x[1]).length > 300) return;
            try { glRows.push([new RegExp(x[0], 'i'), new RegExp(x[1], 'i'), x[2]]); } catch (e) {}
          });
      } catch (e) {}
    }
    for (var i = 0; i < glRows.length; i++) if (glRows[i][0].test(group) && glRows[i][1].test(name)) return glRows[i][2];
    return '';
  }
  if (typeof guideLookup === 'function') {
    var gl0 = guideLookup;
    guideLookup = function (name, group) {
      var a = Array.prototype.slice.call(arguments), c = lfCanon(name, group);
      if (!/^\s*[a-z]{2,3}\s*:/i.test(c) && /^[a-z0-9]/i.test(c)) {
        var gl = '';
        try { gl = logoGroupLand(group); } catch (e) {}
        if (!gl || gl === 'int') { var l = guideLand(c, String(group || '')); if (l) c = l.toUpperCase() + ': ' + c; }
      }
      a[0] = c;
      if (a.length > 2) return gl0.apply(this, a);
      // The same channel's guide is asked for again on every redraw; keep the found answer.
      memoKey();
      var k = 'g\u0001' + c + '\u0001' + group, v = memo[k];
      if (v) return v;
      v = gl0.apply(this, a);
      if (v && typeof v.then === 'function') {
        memo[k] = v; memoN++;
        v.then(function (r) { if (!r && memo[k] === v) delete memo[k]; }, function () { if (memo[k] === v) delete memo[k]; });
      }
      return v;
    };
  }
  // Logos that only see a name (station files, tv-logos, the directory) get the same shape:
  // the channel's provider hint carries the lookup name, the list still shows the original.
  // Playlists whose own channel icons are poor (squashed, stretched) can be listed in the pack as
  // "providerLast": group patterns. For those channels LiveFlow's own reliable logos come first
  // and the provider's icon is only the fallback.
  var plRev = null, plRe = [];
  function providerLast(group) {
    if (typeof lfPack === 'undefined') return false;
    if (lfPack.rev !== plRev) {
      plRev = lfPack.rev; plRe = [];
      try {
        var raw = JSON.parse(localStorage.getItem('lfPack1') || 'null');
        if (raw && String(raw.rev) === String(lfPack.rev) && Array.isArray(raw.providerLast))
          raw.providerLast.slice(0, 20).forEach(function (x) { if (typeof x === 'string' && x.length <= 300) try { plRe.push(new RegExp(x, 'i')); } catch (e) {} });
      } catch (e) {}
    }
    for (var i = 0; i < plRe.length; i++) if (plRe[i].test(group)) return true;
    return false;
  }
  // Directory match only when it is exact: the channel's own key, in the channel's own country.
  function trustedFind(db, name, group) {
    if (!db) return '';
    var b = logoKeys(name), u = b.land || logoGroupLand(group), k = b.keys[0];
    if (!k || k.charAt(0) === '~' || k.charAt(0) === '^') return '';
    var s = db[k]; if (!s) return '';
    s = s.split('|');
    for (var n = 0; n < s.length; n++) {
      var d = s[n].slice(0, s[n].indexOf(' ')), h = s[n].slice(s[n].indexOf(' ') + 1);
      if (!u || d === u) return logoUrl(h);
    }
    return '';
  }
  // Stalker-style providers send their channel icons squeezed into squares (".../logos/320/123.png").
  // The same host keeps the logo in its real shape under ".../logos/original/123.png".
  window.lfIconFix = function (u) { return typeof u === 'string' ? u.replace(/(\/stalker_portal\/misc\/logos\/)(?:\d{2,4})\//, '$1original/') : u; };
  var iconWrapped = false;
  function wrapIcon() {
    if (iconWrapped || typeof iconUrl !== 'function') return;
    iconWrapped = true; var i0 = iconUrl;
    iconUrl = function (e) { var a = i0(e), b = i0(lfIconFix(e)); if (b !== a) iconOrig[b] = a; return b; };
  }
  // Some providers keep only the small square copy. When the full-size icon fails to load, the
  // picture falls back to the small one instead of showing no logo.
  var iconOrig = Object.create(null);
  if (typeof document !== 'undefined' && document.addEventListener)
    document.addEventListener('error', function (ev) {
      var im = ev.target;
      if (!im || im.tagName !== 'IMG') return;
      var src = im.getAttribute('src') || '', back = iconOrig[src];
      if (back && !im.lfIconBack) { im.lfIconBack = 1; ev.stopImmediatePropagation(); im.setAttribute('src', back); }
    }, true);
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('DOMContentLoaded', wrapIcon);
  if (typeof attachArt === 'function') {
    var art0 = attachArt;
    attachArt = function (e, t) {
      var self = this, args = arguments, ch, n, nm, g;
      wrapIcon();
      try {
        var o = streamIds[t], h = logoHints[o]; ch = channels[t];
        if (h && ch && !h.lfRaw) { h.lfRaw = h.name || ''; h.name = lfCanon(h.lfRaw || ch[0], ch[2]); }
        g = ch && ch[2];
        if (!(art[t] && ch && externalLogos && providerLast(g)) || userArt()[o] || pinnedLogo(o)) return art0.apply(self, args);
        n = h || { name: textName(t) }; nm = n.name || textName(t);
        if (packFile(nm) || packFile(textName(t))) return art0.apply(self, args);
        var b = brandLogo(nm, g), fill = b && typeof packLogo === 'function' && packLogo(nm, g, 'fill') === b && packLogo(nm, g, 'force') !== b;
        if (b && !fill) return art0.apply(self, args);
      } catch (x) { return art0.apply(self, args); }
      var go = function (url) {
        url = url || b;
        if (!url) return art0.apply(self, args);
        var b0 = brandLogo; brandLogo = function () { return url; };
        try { return art0.apply(self, args); } finally { brandLogo = b0; }
      };
      var mine = '';
      try { var al = alternativeFile(n); mine = al ? 'station-' + al : (networkFile(n) || ''); } catch (x) {}
      if (mine) return go(mine);
      if (typeof nameIndex !== 'function') return go('');
      nameIndex().then(function (db) { go(trustedFind(db, nm, g)); }, function () { go(''); });
    };
  }
})();
