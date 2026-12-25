// LiveFlow online pack: logo rules and guide fixes kept in the liveflow-guide repository
// (pack/pack.json), so they can be corrected without installing a new app version.
// The last good pack is kept in this device's storage; the built-in rules stay as the fallback.
//  - logos: [{g: group regex, n: name regex, skip: name regex, logo: file in pack/logos or https URL,
//            mode: "force" (always) | "fill" (only when there is no built-in station logo)}]
//            logo "none" keeps a channel on its letters instead of a wrong logo from the directory.
//  - guide: {"land/key": "land:key"} sends a channel to another guide entry, "" turns the guide off for it
//  - guideNames: [land, anchored name pattern, target] checked before lossy logo keys
//  - lands: [[group regex, land]] the country of groups the app does not recognise ("Malaysia" → my)
//  - prefer: [name regex] channels whose provider listing is wrong: the LiveFlow guide is used instead
//  - events: shows the event written in a channel's name ("[DS] (20/12) 11:40 Aalborg - Vojens",
//            "PEACOCK 01| NFL … (2026-12-21 03:30:00)") as what is on, when there is no guide.
var PACK_BASE = 'https://raw.githubusercontent.com/xsval13/liveflow-guide/main/pack/';
var lfPack = { v: 0, rules: [], guide: {}, guideNames: [], prefer: [], lands: [], events: true };
(function () {
  var STORE = 'lfPack1';
  function re(s) { if (!s || typeof s !== 'string' || s.length > 300) return null; try { return new RegExp(s, 'i'); } catch (e) { return null; } }
  function use(p) {
    if (!p || p.v !== 1) return false;
    var rules = [];
    (Array.isArray(p.logos) ? p.logos : []).slice(0, 1200).forEach(function (r) {
      if (!r || typeof r.logo !== 'string' || !/^(none|[\w.+-]+\.png|https:\/\/[^\s"'<>]+)$/.test(r.logo)) return;
      var x = { g: re(r.g), n: re(r.n), skip: re(r.skip), url: r.logo === 'none' ? '' : /^https:/.test(r.logo) ? r.logo : PACK_BASE + 'logos/' + r.logo, mode: r.logo === 'none' ? 'none' : r.mode === 'fill' ? 'fill' : 'force' };
      if (x.g || x.n) rules.push(x);
    });
    var guide = {};
    if (p.guide && typeof p.guide === 'object') Object.keys(p.guide).slice(0, 5000).forEach(function (k) {
      var v = p.guide[k]; if (/^[a-z]{2,3}\/[a-z0-9]+$/.test(k) && typeof v === 'string' && (v === '' || /^[a-z]{2,3}:[a-z0-9]+$/.test(v))) guide[k] = v;
    });
    var guideNames = Object.create(null);
    (Array.isArray(p.guideNames) ? p.guideNames : []).slice(0, 500).forEach(function (row) {
      if (!Array.isArray(row) || !/^[a-z]{2,3}$/.test(row[0]) || typeof row[2] !== 'string' ||
          (row[2] && !/^[a-z]{2,3}:[a-z0-9]+$/.test(row[2]))) return;
      var pattern = re(row[1]);
      if (!pattern || row[1].charAt(0) !== '^' || row[1].slice(-1) !== '$') return;
      (guideNames[row[0]] || (guideNames[row[0]] = [])).push({ pattern: pattern, to: row[2] });
    });
    var prefer = (Array.isArray(p.prefer) ? p.prefer : []).slice(0, 200).map(re).filter(Boolean);
    var lands = (Array.isArray(p.lands) ? p.lands : []).slice(0, 100).map(function (x) { return Array.isArray(x) && /^[a-z]{2,3}$/.test(x[1]) ? { g: re(x[0]), land: x[1] } : null; }).filter(function (x) { return x && x.g; });
    lfPack = { v: p.v, rev: p.rev || '', rules: rules, guide: guide, guideNames: guideNames, prefer: prefer, lands: lands, events: p.events !== false };
    return true;
  }
  try { use(JSON.parse(localStorage.getItem(STORE) || 'null')); } catch (e) {}
  function refresh() {
    var x = new XMLHttpRequest();
    x.open('GET', PACK_BASE + 'pack.json?t=' + Math.floor(Date.now() / 600000), true);
    x.timeout = 15000;
    x.onload = function () {
      if (x.status !== 200) return;
      var p; try { p = JSON.parse(x.responseText); } catch (e) { return; }
      var before = lfPack.rev;
      if (!use(p)) return;
      try { localStorage.setItem(STORE, x.responseText); } catch (e) {}
      if (before !== lfPack.rev) {
        eventCache = {};
        // Ask again what is on: a new pack can change where a channel's programme comes from.
        try { nowRevision++; nowPending.clear(); nowTitles.clear(); } catch (e) {}
        if (typeof live !== 'undefined' && live) try { render(); details(); } catch (e) {}
      }
    };
    x.send();
  }
  setTimeout(refresh, 1500);
  setInterval(refresh, 6 * 3600000);

  function plain(s) { return String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }
  // Rules split by mode once per pack, so a lookup only walks the rules of its own mode.
  var byModeOf = null, byMode = {};
  window.packLogo = function (name, group, mode) {
    name = plain(name).trim(); group = plain(group).trim();
    if (byModeOf !== lfPack.rules) {
      byModeOf = lfPack.rules; byMode = {};
      for (var j = 0; j < byModeOf.length; j++) (byMode[byModeOf[j].mode] = byMode[byModeOf[j].mode] || []).push(byModeOf[j]);
    }
    var rules = byMode[mode] || [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.g && !r.g.test(group)) continue;
      if (r.n && !r.n.test(name)) continue;
      if (r.skip && r.skip.test(name)) continue;
      return r.url || 'none';
    }
    return '';
  };
  window.packBlocked = function (name, group) { return packLogo(name, group, 'none') === 'none'; };
  // Country of a group the built-in rules do not know, for logos and the guide.
  if (typeof logoGroupLand === 'function') {
    var groupLand = logoGroupLand;
    logoGroupLand = function (group) {
      var l = groupLand(group); if (l) return l;
      var g = plain(group);
      for (var i = 0; i < lfPack.lands.length; i++) if (lfPack.lands[i].g.test(g)) return lfPack.lands[i].land;
      return '';
    };
  }

  // Guide: for channels in "prefer" the provider's own listing is skipped, so the LiveFlow guide shows.
  window.packPrefers = function (name) {
    name = plain(name);
    for (var i = 0; i < lfPack.prefer.length; i++) if (lfPack.prefer[i].test(name)) return true;
    return false;
  };
  function wrapApi() {
    if (typeof api !== 'function' || api.lfPrefer) return;
    var provider = api;
    api = function (account, action, o) {
      if (action === 'get_short_epg' && o && lfPack.prefer.length) {
        var id = String(o.stream_id), name = '';
        try { name = (logoHints[id] && logoHints[id].name) || ''; } catch (e) {}
        if (!name) try { var j = streamIds.indexOf(id); if (j < 0) j = streamIds.indexOf(Number(id)); if (j >= 0) name = channels[j][0]; } catch (e) {}
        if (name && packPrefers(name)) return Promise.resolve({ epg_listings: [] });
      }
      return provider.apply(this, arguments);
    };
    api.lfPrefer = true;
  }
  window.addEventListener('load', wrapApi);
  setTimeout(wrapApi, 0);

  // Logos: pack "force" rules first, then the built-in rules, then pack "fill" rules for channels
  // without a built-in station logo. Everything that asks brandLogo (TV list, phone remote) gets it.
  var builtIn = brandLogo;
  brandLogo = function (name, group) {
    var f = packLogo(name, group, 'force'); if (f) return f;
    var b = builtIn(name, group); if (b) return b;
    var fill = packLogo(name, group, 'fill');
    if (fill) {
      var own = ''; try { own = packFile(plain(name)) || networkFile({ name: plain(name) }); } catch (e) {}
      if (!own) return fill;
    }
    return '';
  };

  // Guide: corrections by country and channel key.
  // Keep Live, directions, numbers and parenthesized regions, even if the
  // logo directory groups them under one brand. Never modify the display name.
  function guideVariant(name, land) {
    var rules = lfPack.guideNames[land];
    if (!rules) return null;
    var label = plain(name).trim().replace(/^[a-z]{2,3}\s*:\s*/i, '')
      .replace(/\b(?:full\s*hd|hd|sd|fhd|uhd|4k|hevc|hdr|p50|p60|50fps|60fps)\b/gi, ' ')
      .replace(/[()!\[\]_-]/g, ' ').replace(/\s+/g, ' ').trim();
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].pattern.test(label)) return rules[i];
    }
    return null;
  }
  var lookup = guideLookup;
  guideLookup = function (name, group) {
    var k, land;
    try { var b = logoKeys(name); land = b.land || logoGroupLand(group); k = land && b.keys[0] ? land + '/' + b.keys[0] : ''; } catch (e) { k = ''; }
    var exact = guideVariant(name, land);
    if (!exact && (!k || !Object.prototype.hasOwnProperty.call(lfPack.guide, k))) return lookup(name, group);
    var to = exact ? exact.to : lfPack.guide[k];
    if (!to) return Promise.resolve('');
    var p = to.split(':');
    function fallback() { return exact ? '' : lookup(name, group); }
    return guideIdx('idx/' + p[0]).then(function (m) {
      var v = m && m[p[1]];
      if (!v || (exact && v.indexOf('|') >= 0)) return fallback();
      return v.split('|')[0].split(' ').pop();
    }).catch(fallback);
  };

  // What is on, from the channel name, for event channels without a guide.
  var eventCache = {};
  var DATED = /^\s*\[[^\]]{1,24}\]\s*\((\d{1,2})\/(\d{1,2})\)\s*(\d{1,2}:\d{2})\s+(.{3,})$/;
  var STAMPED = /^(?:.{0,40}?\|\s*)(?:now playing\s*:?\s*)?(.{3,}?)\s*\((\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?\)\s*$/i;
  function eventOf(j) {
    var raw = plain(channels[j][0]);
    if (Object.prototype.hasOwnProperty.call(eventCache, raw)) return eventCache[raw];
    var m, title = '', day = '', time = '';
    if ((m = DATED.exec(raw))) { day = ('0' + m[1]).slice(-2) + '/' + ('0' + m[2]).slice(-2); time = m[3]; title = m[4]; }
    else if ((m = STAMPED.exec(raw))) { day = m[4] + '/' + m[3]; time = m[5] + ':' + m[6]; title = m[1]; }
    title = title.replace(/\s+/g, ' ').trim();
    // "FloLive: India vs South Africa (India vs South Africa)" → drop the repeated part.
    var rep = /^(.*)\s\(([^()]+)\)$/.exec(title);
    if (rep && rep[1].indexOf(rep[2]) >= 0) title = rep[1];
    title = title.replace(/:\s+vs\.?$/i, '').trim();
    var d = new Date(), today = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2);
    var out = title && !/^(vs\.?|tbd|tba)$/i.test(title) ? { title: (day && day !== today ? day + ' ' : '') + time + ' · ' + title, stop: Infinity, event: true } : null;
    eventCache[raw] = out;
    return out;
  }
  var fresh = nowFresh;
  nowFresh = function (j) {
    var t = fresh(j);
    if ((t && t.title) || !lfPack.events || !channels[j]) return t;
    return eventOf(j) || t;
  };
})();
