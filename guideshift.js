/* LiveFlow guide shift check.
   Some providers send their short EPG with a wrong time zone, so every programme
   shows an hour or two early or late. When the LiveFlow guide also has this
   channel, the two are compared on programmes with the same title. If the
   provider is off by whole or half hours, its listing is dropped for this
   channel, so the LiveFlow guide shows instead. No match, no change.
   ES2016, no dependencies beyond listings.js, timing.js and pack.js. */
(function () {
  "use strict";
  var verdict = Object.create(null); // stream id -> { bad, until }
  function norm(t) {
    return String(t || "").toLowerCase().replace(/^(live|živě|zive|en vivo|direct|live:)\s*[:\-–]?\s*/i, "")
      .replace(/[^a-z0-9á-ž]+/g, " ").trim();
  }
  function seconds(x) {
    var s = x.start_timestamp || x.start || x.starts_at || x.start_time;
    if (typeof programmeTime === "function") { var ms = programmeTime(s); return ms ? ms / 1000 : 0; }
    return /^\d{10}$/.test(String(s)) ? +s : 0;
  }
  function title(x) {
    var t = x.title || x.name || "";
    return typeof programmeTitle === "function" ? programmeTitle(t) : String(t);
  }
  function channelOf(id) {
    var j = -1;
    try { j = streamIds.indexOf(id); if (j < 0) j = streamIds.indexOf(Number(id)); } catch (e) {}
    var name = "";
    try { name = (logoHints[id] && logoHints[id].name) || ""; } catch (e) {}
    if (!name && j >= 0) name = channels[j][0];
    var group = j >= 0 ? String(channels[j][2] || "").replace(/&amp;/g, "&") : "";
    return { name: name, group: group };
  }
  /* Offset of the provider against the LiveFlow guide, in seconds, or null when unclear. */
  function offset(list, ours) {
    var mine = Object.create(null);
    ours.forEach(function (e) {
      if (!e || typeof e[2] !== "string") return;
      var k = norm(e[2]);
      if (k.length >= 3) (mine[k] || (mine[k] = [])).push(e[0]);
    });
    var votes = Object.create(null), n = 0;
    list.forEach(function (x) {
      var t = norm(title(x)), s = seconds(x);
      if (!t || !s || !mine[t]) return;
      var best = null;
      mine[t].forEach(function (m) { var d = s - m; if (Math.abs(d) <= 4 * 3600 && (best === null || Math.abs(d) < Math.abs(best))) best = d; });
      if (best === null) return;
      var r = Math.round(best / 1800) * 1800;
      if (Math.abs(best - r) > 300) return;
      votes[r] = (votes[r] || 0) + 1; n++;
    });
    if (votes[0]) return 0;
    var top = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; })[0];
    return top !== undefined && votes[top] >= 2 && votes[top] >= n * 0.6 ? +top : null;
  }
  function ourGuide(id, ch) {
    if (typeof guideLookup !== "function" || typeof guideFetch !== "function" || typeof GUIDE_BASE !== "string") return Promise.resolve(null);
    if (/(\+\s*\d+|timeshift|delay\b)/i.test(ch.name)) return Promise.resolve(null);
    return Promise.resolve(guideLookup(ch.name, ch.group)).then(function (g) {
      if (!g || !/^[a-z0-9]+$/.test(g)) return null;
      return guideFetch("lfshift-" + g, GUIDE_BASE + "ch/" + g + ".json", 36e5, function (e) { return Array.isArray(e) ? e : null; });
    });
  }
  function check(id, res) {
    var list = res && res.epg_listings;
    if (!Array.isArray(list) || list.length < 2) return Promise.resolve(res);
    var v = verdict[id], now = Date.now();
    if (v && v.until > now) return Promise.resolve(v.bad ? { epg_listings: [] } : res);
    var ch = channelOf(id);
    if (!ch.name) return Promise.resolve(res);
    return ourGuide(id, ch).then(function (ours) {
      if (!ours || !ours.length) return res;
      var d = offset(list, ours);
      if (d === null) return res;
      verdict[id] = { bad: d !== 0, shift: d, until: now + 36e5 };
      return d !== 0 ? { epg_listings: [] } : res;
    }).catch(function () { return res; });
  }
  function wrap() {
    if (typeof api !== "function" || api.lfShift) return;
    var inner = api;
    api = function (account, action, o) {
      var p = inner.apply(this, arguments);
      if (action !== "get_short_epg" || !o || !p || typeof p.then !== "function") return p;
      var id = String(o.stream_id);
      return p.then(function (res) { return check(id, res); });
    };
    api.lfShift = true; if (inner.lfPrefer) api.lfPrefer = true;
  }
  window.lfGuideShift = { verdict: verdict, offset: offset };
  window.addEventListener("load", function () { setTimeout(wrap, 50); });
  setTimeout(wrap, 50);
})();
