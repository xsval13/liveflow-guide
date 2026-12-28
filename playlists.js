/* LiveFlow multi-playlist support.
   The Manager login slot keeps the first provider as before ({base,user,pass}) and adds
   {name, extra:[{id:"p2",name,base,user,pass} or {id:"p3",name,type:"m3u",url}], nextId}. Channels and groups of extra
   providers get ids "p2:<id>", so the first provider keeps its ids, favourites and history.
   Shared by LG, Samsung, Android and web. ES2016 only (LG C8). */
var lfPl = (function () {
  var SEL_KEY = "lfPlaylist",
    PREFIX = /^(p\d+):(.+)$/,
    errors = {},
    sel = "";
  try {
    sel = localStorage.getItem(SEL_KEY) || "";
  } catch (e) {}

  function login0() {
    return typeof account !== "undefined" && account ? account : null;
  }
  function extras(acc) {
    acc = acc || login0();
    return acc && Array.isArray(acc.extra)
      ? acc.extra.filter(function (x) {
          var ok = x && /^p\d+$/.test(x.id) && (isM3u(x) ? /^https?:\/\//i.test(x.url) : /^https?:\/\//i.test(x.base));
          // Same clean-up the first provider gets in login(): no "/player_api.php", no trailing slash,
          // so requests do not go to "//player_api.php".
          if (ok && !isM3u(x)) x.base = x.base.replace(/\/(get|player_api|xmltv)\.php\/*$/i, "").replace(/\/+$/, "");
          return ok;
        })
      : [];
  }
  function isM3u(x) {
    return !!x && x.type === "m3u";
  }
  function host(u) {
    try {
      return new URL(u).host;
    } catch (e) {
      return "";
    }
  }
  function list() {
    var a = login0();
    if (!a) return [];
    return [{ id: "", name: a.name || host(a.base) || "Playlist 1", base: a.base }].concat(
      extras(a).map(function (x) {
        return { id: x.id, name: x.name || host(x.base || x.url) || x.id, base: x.base || x.url };
      })
    );
  }
  function many() {
    return extras().length > 0;
  }
  function pid(sid) {
    var m = PREFIX.exec(String(sid));
    return m ? m[1] : "";
  }
  function rid(sid) {
    var m = PREFIX.exec(String(sid));
    return m ? m[2] : String(sid);
  }
  function accOf(sid) {
    var p = pid(sid),
      a = login0();
    if (!p || !a) return a;
    var x = extras(a).filter(function (y) {
      return y.id === p;
    })[0];
    return x || null;
  }
  function nameOf(p) {
    var l = list().filter(function (x) {
      return x.id === p;
    })[0];
    return l ? l.name : p;
  }

  /* M3U playlists: channel addresses come from the file itself. */
  var m3uUrls = {};
  function m3uOf(sid) {
    var a = accOf(sid);
    if (!a) return "";
    return isM3u(a) ? m3uUrls[String(sid)] || "" : null;
  }

  /* Stream address for any channel id, used where the apps build /live/ URLs. */
  window.lfLive = function (sid) {
    var a = accOf(sid), u = m3uOf(sid);
    if (u != null) return u;
    return (
      a.base.replace(/\/+$/, "") +
      "/live/" +
      encodeURIComponent(a.user) +
      "/" +
      encodeURIComponent(a.pass) +
      "/" +
      rid(sid)
    );
  };

  /* Full playback address: Xtream Codes gets the stream type as an extension; an M3U channel plays
     its own address unchanged. */
  window.lfUrl = function (sid, mode) {
    var u = m3uOf(sid);
    if (u != null) return u;
    return window.lfLive(sid) + (mode === "HLS" ? ".m3u8" : ".ts");
  };

  /* Provider API: requests for a prefixed channel go to that channel's provider. */
  if (typeof api === "function") {
    var providerApi = api;
    api = function (acc, action, o) {
      if (o && o.stream_id != null && pid(o.stream_id)) {
        var x = accOf(o.stream_id);
        if (!x || isM3u(x)) return Promise.resolve({ epg_listings: [] });
        return providerApi.call(this, x, action, Object.assign({}, o, { stream_id: rid(o.stream_id) }));
      }
      return providerApi.apply(this, arguments);
    };
  }

  /* Catch-up: Xtream Codes lists say per channel whether the provider keeps an archive
     (tv_archive) and for how many days. Counted on every load, per playlist, for the Manager. */
  var archive = Object.create(null), loading = null;
  // Counts last seen, kept on this device, so a fast start from the saved catalogue still reports them.
  try { var keptArc = JSON.parse(localStorage.getItem("lfArchive") || "{}"); for (var ka in keptArc) archive[ka] = keptArc[ka]; } catch (e) {}
  function keepArchive() { try { localStorage.setItem("lfArchive", JSON.stringify(archive)); } catch (e) {} }
  function norm(b) { return String(b || "").replace(/\/(get|player_api|xmltv)\.php\/*$/i, "").replace(/\/+$/, "").toLowerCase(); }
  function plOfAccount(acc) {
    // While the apps load, the login being loaded is not yet the app's account.
    var a = loading || login0();
    if (!a || !acc) return null;
    if (norm(acc.base) === norm(a.base) && String(acc.user) === String(a.user)) return "";
    var x = extras(a).filter(function (y) { return !isM3u(y) && norm(y.base) === norm(acc.base) && String(y.user) === String(acc.user); })[0];
    return x ? x.id : null;
  }
  if (typeof api === "function") {
    var countedApi = api;
    api = function (acc, action) {
      var p = countedApi.apply(this, arguments);
      if (action === "get_live_streams" && p && typeof p.then === "function") {
        var who = plOfAccount(acc);
        p.then(function (t) {
          if (who === null) return;
          var rows = t && (t.streams || t), n = 0, total = 0, days = Object.create(null);
          rows = Array.isArray(rows) ? rows : rows && typeof rows === "object" ? Object.keys(rows).map(function (k) { return rows[k]; }) : [];
          rows.forEach(function (r) {
            if (!r || r.stream_id == null) return;
            total++;
            if (String(r.tv_archive) === "1") { n++; var d = String(r.tv_archive_duration || "?"); days[d] = (days[d] || 0) + 1; }
          });
          if (total) { archive[who] = { n: n, days: days, base: norm(acc.base) }; keepArchive(); }
        }, function () {});
      }
      return p;
    };
  }

  /* Reading an M3U file. The web app passes requests through its relay (lfFetchText); the TV and
     phone apps fetch the provider directly, as they do for Xtream Codes. */
  function fetchText(url) {
    if (typeof window.lfFetchText === "function") return window.lfFetchText(url);
    // The Android app loads provider files through its own loader; try that first, then directly.
    if (typeof LiveDroid !== "undefined")
      return get("/catalog?src=" + encodeURIComponent(url)).catch(function () {
        return get(url);
      });
    return get(url);
  }
  function get(url) {
    return new Promise(function (ok, no) {
      var r = new XMLHttpRequest();
      r.open("GET", url, true);
      r.timeout = 90000;
      r.onload = function () {
        if (r.status !== 200) return no(Error("HTTP " + r.status));
        ok(r.responseText);
      };
      r.onerror = r.ontimeout = function () {
        no(Error("Could not load the M3U playlist"));
      };
      r.send();
    });
  }
  function attr(line, k) {
    var m = new RegExp("\\b" + k + '\\s*=\\s*"([^"]*)"', "i").exec(line) || new RegExp("\\b" + k + "\\s*=\\s*([^\\s,]+)", "i").exec(line);
    return m ? m[1].trim() : "";
  }
  /* M3U channels have no ids of their own. Ids are made from the channel's
     tvg-id (or name) and group, not its position, so favourites, recents and
     chosen logos stay on the same channel when the provider adds channels. */
  function hash36(s) {
    var a = 2166136261, b = 2654435761;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619) >>> 0;
      b = Math.imul(b ^ c, 2246822519) >>> 0;
      b = (b << 13 | b >>> 19) >>> 0;
    }
    return a.toString(36) + b.toString(36);
  }
  function m3uKeys() {
    var used = Object.create(null);
    return function (tvg, name, group) {
      var g = group.toLowerCase(), n = name.replace(/\s+/g, " ").trim().toLowerCase(),
        tries = tvg ? ["t\n" + tvg.toLowerCase() + "\n" + g, "t\n" + tvg.toLowerCase() + "\n" + g + "\n" + n] : ["n\n" + n + "\n" + g];
      for (var i = 0; i < tries.length; i++) if (!used[tries[i]]) { used[tries[i]] = 1; return "m" + hash36(tries[i]); }
      var k = tries[tries.length - 1], x = 2;
      while (used[k + "\n" + x]) x++;
      used[k + "\n" + x] = 1;
      return "m" + hash36(k + "\n" + x);
    };
  }
  /* Channels become [id, name, group id, logo] like an Xtream Codes catalogue. */
  function parseM3u(text) {
    var lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/),
      list = [], groups = [], gid = {}, hints = Object.create(null), urls = [], info = null, grp = "", key = m3uKeys();
    if (!/^#EXTM3U/i.test((lines[0] || "").trim()) && !/#EXTINF/i.test(text)) throw Error("Not an M3U playlist");
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i].trim();
      if (!l) continue;
      if (/^#EXTINF/i.test(l)) {
        var c = l.indexOf(",", l.lastIndexOf('"') + 1);
        if (c < 0) c = l.indexOf(",");
        info = { line: l, name: c >= 0 ? l.slice(c + 1).trim() : "" };
        grp = "";
        continue;
      }
      if (/^#EXTGRP:/i.test(l)) { grp = l.slice(8).trim(); continue; }
      if (l.charAt(0) === "#") continue;
      if (!info || !/^(https?|rtmp|rtsp):\/\//i.test(l)) { info = null; continue; }
      var name = info.name || attr(info.line, "tvg-name") || "Channel " + (list.length + 1),
        g = attr(info.line, "group-title") || grp || "Other",
        logo = attr(info.line, "tvg-logo"),
        id = key(attr(info.line, "tvg-id"), name, g);
      if (!(g in gid)) { gid[g] = "g" + hash36(g); groups.push([gid[g], g]); }
      hints[id] = { icon: logo, epg: attr(info.line, "tvg-id"), name: name };
      list.push([id, name, gid[g], logo]);
      urls.push(l);
      info = null;
    }
    if (!list.length) throw Error("No channels in the M3U playlist");
    return { list: list, groups: groups, hints: hints, urls: urls };
  }
  function loadM3u(x, pre) {
    if (pre) delete early[x.url];
    return (pre || fetchText(x.url)).then(function (text) {
      var r = parseM3u(text), P = x.id + ":";
      Object.keys(m3uUrls).forEach(function (k) {
        if (k.indexOf(P) === 0) delete m3uUrls[k];
      });
      r.list.forEach(function (e, i) {
        m3uUrls[P + e[0]] = r.urls[i];
      });
      logoHints = r.hints;
      providerBits = Object.create(null);
      providerFps = Object.create(null);
      return { list: r.list, groups: r.groups };
    });
  }
  window.lfParseM3u = parseM3u;
  /* The format a channel plays in when none was chosen for it: M3U playlists give their own
     addresses, mostly HLS with no MPEG-TS version, so they start as HLS; Xtream stays MPEG-TS. */
  window.lfDefRoute = function (sid) {
    try { return isM3u(accOf(sid)) ? "HLS" : "MPEG-TS"; } catch (e) { return "MPEG-TS"; }
  };

  /* Start-up: the playlists used to download one after another, so a TV with three large
     playlists waited for the sum of the downloads. All downloads now start at once; each playlist
     is still read and added in the same order as before. */
  var early = Object.create(null);
  function earlyKey(x, action) { return x.base + "|" + x.user + "|" + x.pass + "|" + action; }
  function prefetch(xs) {
    early = Object.create(null);
    xs.forEach(function (x) {
      if (isM3u(x)) {
        var t = (early[x.url] = fetchText(x.url));
        t.catch(function () {});
        return;
      }
      // Only the big channel list, and one request per account: providers that allow one
      // connection per account refuse a second request running at the same time.
      var copy = { base: x.base, user: x.user, pass: x.pass }, k = earlyKey(copy, "get_live_streams");
      if (early[k] || sameAccount(copy, loading)) return;
      var q = (early[k] = api(copy, "get_live_streams"));
      if (q && q.catch) q.catch(function () {});
    });
  }
  function sameAccount(a, b) {
    return !!(a && b && String(a.user) === String(b.user) &&
      String(a.base || "").replace(/\/+$/, "").toLowerCase() === String(b.base || "").replace(/\/+$/, "").toLowerCase());
  }

  /* Catalogue: load the first provider as before, then every extra provider in turn. */
  if (typeof login === "function") {
    var firstLogin = login;
    login = function (acc) {
      var xs = extras(acc);
      loading = acc;
      prefetch(xs);
      return firstLogin(acc).catch(function (e) {
        // The first provider is down: still load the other playlists, with the same profile number
        // login() gives, so this device keeps its settings.
        if (!xs.length) throw e;
        var o = 0;
        for (var c of acc.base + "|" + acc.user) o = (Math.imul(31, o) + c.charCodeAt(0)) | 0;
        logoHints = Object.create(null);
        providerBits = Object.create(null);
        providerFps = Object.create(null);
        return { profile: o, list: [], groups: [], firstFailed: e };
      }).then(function (res) {
        errors = {};
        if (res.firstFailed) {
          errors[""] = (res.firstFailed && res.firstFailed.message) || "Could not load";
          delete res.firstFailed;
        }
        if (!xs.length) { setTimeout(report, 4000); return res; }
        var H = logoHints,
          B = providerBits,
          F = providerFps;
        var step = Promise.resolve();
        xs.forEach(function (x) {
          step = step.then(function () {
            var copy = { base: x.base, user: x.user, pass: x.pass };
            return (isM3u(x) ? loadM3u(x, early[x.url]) : firstLogin(copy))
              .then(function (r) {
                var P = x.id + ":";
                Object.keys(logoHints).forEach(function (k) {
                  H[P + k] = logoHints[k];
                });
                Object.keys(providerBits).forEach(function (k) {
                  B[P + k] = providerBits[k];
                });
                Object.keys(providerFps).forEach(function (k) {
                  F[P + k] = providerFps[k];
                });
                r.list.forEach(function (e) {
                  res.list.push([P + e[0], e[1], P + e[2], e[3]]);
                });
                r.groups.forEach(function (g) {
                  res.groups.push([P + g[0], g[1]]);
                });
              })
              .catch(function (e) {
                errors[x.id] = (e && e.message) || "Could not load";
              })
              .then(function () {
                logoHints = H;
                providerBits = B;
                providerFps = F;
              });
          });
        });
        return step.then(function () {
          var failed = Object.keys(errors);
          if (failed.length === xs.length + (errors[""] ? 1 : 0) && errors[""]) throw Error(errors[""]);
          res.partial = failed.length > 0;
          setTimeout(report, 4000);
          if (failed.length && typeof toast === "function")
            setTimeout(function () {
              toast(
                failed
                  .map(function (p) {
                    return nameOf(p) + " · " + errors[p];
                  })
                  .join(" · "),
                6000
              );
            }, 1500);
          return res;
        });
      });
    };
  }

  /* Status for the Manager. The catalogue carries when and by which app it was last confirmed
     complete and how many channels each playlist had. A playlist that fails to load is noted on the catalogue
     (its channel list stays as it was) and the note goes once everything loads again. */
  function appLabel() {
    var re = /((?:LG|Samsung|Web|Android) \d+\.\d+\.\d+)/, m = re.exec(document.title || "");
    if (!m && typeof connect === "function") m = re.exec(String(connect));
    return m ? m[1] : "LiveFlow";
  }
  function plCounts() {
    var n = Object.create(null);
    (typeof streamIds !== "undefined" ? streamIds : []).forEach(function (id) { var k = pid(id) || ""; n[k] = (n[k] || 0) + 1; });
    return list().map(function (x) {
      var o = { id: x.id, name: x.name, n: n[x.id] || 0 }, a = archive[x.id];
      if (a && (!a.base || a.base === norm(x.base))) { o.arc = a.n; o.arcDays = a.days; }
      return o;
    });
  }
  function cloudVault() {
    return typeof vault === "object" && vault && typeof vault.write === "function" && typeof cloudOn !== "undefined" && cloudOn ? vault : null;
  }
  function stamp() {
    var v = cloudVault();
    if (!v || v.lfStamp) return;
    var w = v.write;
    v.write = function (slot, val, r) {
      if (slot === "catalog" && val && typeof val === "object" && val.bank && !val.issue)
        val = Object.assign({}, val, { at: Date.now(), by: appLabel(), pls: plCounts() });
      return w.call(this, slot, val, r);
    };
    v.lfStamp = true;
  }
  var lastIssue = "";
  function report() {
    var v = cloudVault();
    if (!v) return;
    stamp();
    var failed = Object.keys(errors), sig = failed.sort().join(",");
    if (failed.length && sig === lastIssue) return;
    v.read("catalog").then(function (c) {
      if (!c || !c.value || !c.value.bank) return;
      var meta = Object.assign({}, c.value);
      if (failed.length) {
        if (meta.issue && meta.issue.sig === sig && Date.now() - meta.issue.at < 18e5) { lastIssue = sig; return; }
        meta.issue = {
          at: Date.now(), by: appLabel(), sig: sig,
          failed: failed.map(function (id) { return { id: id, name: nameOf(id), msg: String(errors[id] || "").slice(0, 120) }; })
        };
      } else {
        // Everything loaded: the catalogue is confirmed complete now (at most every 6 hours).
        // (sooner when the catalogue has no catch-up counts yet and this load has them)
        var newArc = Object.keys(archive).length && (meta.pls || []).some(function (x) { return x && x.arc == null && archive[x.id]; });
        if (!meta.issue && meta.at && Date.now() - meta.at < 216e5 && !newArc) return;
        delete meta.issue;
        delete meta.lfKeep;
      }
      return v.write("catalog", meta, c.rev).then(function () { lastIssue = sig; });
    }).catch(function () {});
  }

  /* Fast start keeps only complete catalogues: after a failed playlist the next start loads afresh. */
  function guardFast() {
    if (typeof lfFast !== "object" || !lfFast || typeof lfFast.write !== "function" || lfFast.write.lfGuard) return;
    var w = lfFast.write;
    lfFast.write = function () {
      if (Object.keys(errors).length) return;
      return w.apply(this, arguments);
    };
    lfFast.write.lfGuard = true;
  }
  guardFast();
  window.addEventListener("load", guardFast);

  /* Manager catalogue: group names carry the playlist name when there is more than one. */
  if (typeof publish === "function") {
    var plainPublish = publish;
    publish = function () {
      stamp();
      // A playlist failed to load: the Manager keeps the last complete catalogue.
      if (Object.keys(errors).length) {
        if (arguments[0] === true && typeof toast === "function") toast("Not all playlists loaded · catalogue not refreshed", 3000);
        return;
      }
      if (!many() || typeof raw === "undefined" || !raw || !raw.groups) return plainPublish.apply(this, arguments);
      var keep = raw.groups;
      raw.groups = keep.map(function (g) {
        return [g[0], nameOf(pid(g[0])) + " · " + g[1]];
      });
      try {
        return plainPublish.apply(this, arguments);
      } finally {
        raw.groups = keep;
      }
    };
  }

  /* Which playlist a group belongs to: "" first provider, "p2"…, "*" mixed (Manager groups). */
  var plOfGroup = {}, plOfSig = "";
  function groupPl(g) {
    var sig = streamIds.length + "|" + (typeof names !== "undefined" ? names.length : 0);
    if (sig !== plOfSig) { plOfSig = sig; plOfGroup = {}; }
    if (g in plOfGroup) return plOfGroup[g];
    return (plOfGroup[g] = groupPl0(g));
  }
  function groupPl0(g) {
    var ids = (typeof indexGroups !== "undefined" && indexGroups[g]) || [];
    if (!ids.length) return null;
    var p = pid(streamIds[ids[0]]);
    for (var i = 1; i < ids.length; i += Math.max(1, ids.length >> 4))
      if (pid(streamIds[ids[i]]) !== p) return "*";
    return p;
  }
  var countsSig = "", countsVal = {};
  function counts() {
    var sig = streamIds.length + "|" + streamIds[0] + "|" + streamIds[streamIds.length - 1];
    if (sig === countsSig) return countsVal;
    var c = {};
    countsSig = sig;
    countsVal = c;
    for (var i = 0; i < streamIds.length; i++) {
      var p = pid(streamIds[i]);
      c[p] = (c[p] || 0) + 1;
    }
    return c;
  }

  /* "All Playlist Channels": every channel of one playlist, as a group of that playlist. */
  var ALL = "All Playlist Channels", allIdx = [], allSig = "";
  function ensureAll() {
    if (typeof names === "undefined" || typeof indexGroups === "undefined" || typeof streamIds === "undefined") return false;
    if (allSig === streamIds.length + "|" + names.length && allIdx.every(function (g) { return names[g] === ALL; })) return false;
    allIdx = [];
    var by = {};
    for (var i = 0; i < streamIds.length; i++) {
      var p = pid(streamIds[i]);
      (by[p] || (by[p] = [])).push(i);
    }
    list().forEach(function (x) {
      if (!by[x.id] || !by[x.id].length) return;
      var g = names.push(ALL) - 1;
      indexGroups[g] = by[x.id];
      allIdx.push(g);
    });
    allSig = streamIds.length + "|" + names.length;
    return true;
  }
  var busy = false;
  function decorate() {
    if (busy) return;
    busy = true;
    try {
      var on = typeof live !== "undefined" && live && many(),
        bar = $("plbar"),
        lab = $("plLabel");
      if (!bar) {
        var nav = $("nav");
        if (!nav) return;
        lab = document.createElement("label");
        lab.id = "plLabel";
        lab.textContent = "Playlists";
        bar = document.createElement("div");
        bar.id = "plbar";
        nav.parentNode.insertBefore(lab, nav.nextSibling);
        nav.parentNode.insertBefore(bar, lab.nextSibling);
      }
      lab.hidden = bar.hidden = !on;
      lab.style.display = bar.style.display = on ? "" : "none";
      if (!on) {
        document.body.classList.remove("multiPl");
        return;
      }
      document.body.classList.add("multiPl");
      if (ensureAll() && typeof render === "function") return void setTimeout(render, 0);
      var ls = list(),
        c = counts();
      if (
        !ls.some(function (x) {
          return x.id === sel;
        })
      )
        sel = "";
      var html = ls
        .map(function (x) {
          return (
            '<button class="' +
            (x.id === sel ? "on" : "") +
            '" onclick="lfPl.pick(\'' +
            x.id +
            '\')"><span class="plName">' +
            esc(x.name) +
            "</span><i>" +
            (errors[x.id] ? "!" : c[x.id] || 0) +
            "</i></button>"
          );
        })
        .join("");
      if (bar.getAttribute("data-html") !== html) {
        bar.innerHTML = html;
        bar.setAttribute("data-html", html);
      }
      var cats = $("cats"),
        shown = 0;
      if (cats)
        Array.prototype.forEach.call(cats.querySelectorAll("button"), function (b) {
          if (b.lfPl === sel) { if (b.style.display !== "none") shown++; return; }
          b.lfPl = sel;
          var m = /selectGroup\((\d+)\)/.exec(b.getAttribute("onclick") || "");
          if (!m) return;
          var p = groupPl(+m[1]),
            hide = p !== null && p !== "*" && p !== sel;
          b.style.display = hide ? "none" : "";
          if (!hide) shown++;
        });
      if (cats)
        allIdx.forEach(function (g) {
          var b = cats.querySelector('[onclick="selectGroup(' + g + ')"]');
          if (b && b.style.display !== "none" && b !== cats.firstElementChild) cats.insertBefore(b, cats.firstChild);
        });
      if (cats) {
        var none = cats.querySelector(".plNone");
        if (!shown && !none) cats.insertAdjacentHTML("beforeend", '<small class="plNone">No groups in this playlist</small>');
        if (shown && none) none.parentNode.removeChild(none);
      }
      var list2 = $("list"),
        gp = typeof group !== "undefined" ? (group > 2 ? groupPl(group) : "*") : "*";
      var plNames = {};
      ls.forEach(function (x) { plNames[x.id] = x.name; });
      if (list2 && gp === "*")
        Array.prototype.forEach.call(list2.querySelectorAll("button:not([data-pl])"), function (b) {
          if (b.getAttribute("data-pl")) return;
          var m = /tune\((\d+)\)/.exec(b.getAttribute("onclick") || "");
          if (!m) return;
          b.setAttribute("data-pl", "1");
          var name = b.querySelector("b");
          if (name)
            name.insertAdjacentHTML(
              "beforeend",
              ' <em class="plTag">' + esc(plNames[pid(streamIds[+m[1]])] || nameOf(pid(streamIds[+m[1]]))) + "</em>"
            );
        });
    } finally {
      busy = false;
    }
  }
  var due = false;
  function soon() {
    if (due) return;
    due = true;
    Promise.resolve().then(function () { due = false; decorate(); });
  }
  function watchLists() {
    ["cats", "list", "nav"].forEach(function (k) {
      var el = $(k);
      if (el && window.MutationObserver)
        new MutationObserver(soon).observe(el, { childList: true });
    });
    decorate();
  }

  function pick(p) {
    sel = p;
    try {
      localStorage.setItem(SEL_KEY, p);
    } catch (e) {}
    if (typeof render === "function") render();
    decorate();
    var b = document.querySelector("#plbar .on");
    if (b && typeof point === "function") point(b);
  }

  /* Settings › Playlists: add, rename and remove providers. Saved through the Manager vault. */
  function canEdit() {
    return typeof cloudOn !== "undefined" && cloudOn && typeof vault !== "undefined" && vault && login0();
  }
  function saveLogin(next, done) {
    var value = Object.assign({}, login0(), {
      name: next.name,
      extra: next.extra,
      nextId: next.nextId
    });
    return vault.write("login", value, authRev).then(function () {
      if (typeof toast === "function") toast(done || "Saved · reloading channels", 2500);
      setTimeout(function () {
        if (typeof lfFast !== "undefined" && lfFast.forget)
          lfFast.forget().then(function () {
            location.reload();
          });
        else location.reload();
      }, 900);
    });
  }
  function current() {
    var a = login0() || {};
    var nums = extras(a).map(function (x) {
      return +x.id.slice(1);
    });
    return {
      name: a.name || "",
      // Every saved field is kept, so an M3U playlist keeps its type and address when another
      // playlist is renamed, added or removed here.
      extra: extras(a).map(function (x) {
        var y = Object.assign({}, x);
        y.name = x.name || "";
        return y;
      }),
      nextId: Math.max(a.nextId || 2, nums.length ? Math.max.apply(null, nums) + 1 : 2)
    };
  }
  function menu() {
    if (!canEdit()) {
      popup(
        "Playlists",
        "<p>Playlists are saved through LiveFlow Manager. Connect this device with your Manager key to add a provider.</p>"
      );
      return;
    }
    var ls = list(),
      c = counts();
    popup(
      "Playlists",
      "<p>Channels from every playlist appear in All Channels, Favourites, Recent and search. Logins are saved encrypted in your Manager and reach all your devices.</p>" +
        ls
          .map(function (x) {
            return (
              '<div class="plItem"><b>' +
              esc(x.name) +
              "</b><small>" +
              esc(host(x.base)) +
              " · " +
              (errors[x.id] ? esc(errors[x.id]) : (c[x.id] || 0) + " channels") +
              '</small><div class="plActions">' +
              btn("Rename", "lfPl.rename('" + x.id + "')", "chip") +
              (x.id ? btn("Remove", "lfPl.remove('" + x.id + "')", "chip") : "") +
              "</div></div>"
            );
          })
          .join("") +
        btn("Add playlist", "lfPl.addForm()", "on")
    );
  }
  function rename(p) {
    var x = list().filter(function (y) {
      return y.id === p;
    })[0];
    if (!x) return;
    popup(
      "Rename playlist",
      '<form id="plForm" autocomplete="off"><label>Name</label><input id="plName" required maxlength="40" value="' +
        esc(x.name).replace(/"/g, "&quot;") +
        '"><p id="plMsg"></p><button class="on">Save</button>' +
        btn("Back", "lfPl.menu()", "chip").replace("<button", '<button type="button"') +
        "</form>"
    );
    $("plName").focus();
    $("plForm").onsubmit = function (e) {
      e.preventDefault();
      var n = $("plName").value.trim().slice(0, 40);
      if (!n) return;
      var next = current();
      if (!p) next.name = n;
      else
        next.extra.forEach(function (y) {
          if (y.id === p) y.name = n;
        });
      $("plMsg").textContent = "Saving…";
      saveLogin(next, "Renamed · reloading").catch(function (er) {
        $("plMsg").textContent = er.message || "Could not save";
      });
    };
  }
  function remove(p) {
    popup(
      "Remove " + esc(nameOf(p)) + "?",
      "<p>Its channels, favourites and history disappear from all your devices. You can add it again later.</p>" +
        btn("Cancel", "lfPl.menu()", "on") +
        btn("Remove", "lfPl.removeNow('" + p + "')")
    );
  }
  function removeNow(p) {
    var next = current();
    next.extra = next.extra.filter(function (y) {
      return y.id !== p;
    });
    if (sel === p) pick("");
    saveLogin(next, "Removed · reloading").catch(function (er) {
      if (typeof toast === "function") toast(er.message || "Could not save", 3000);
    });
  }
  function addForm() {
    popup(
      "Add playlist",
      '<form id="plForm" autocomplete="off"><label>Name</label><input id="plName" required maxlength="40" placeholder="e.g. Provider B"><label>Provider server including port</label><input id="plBase" required type="url" placeholder="https://provider.example:443"><label>Username</label><input id="plUser" required><label>Password</label><input id="plPass" required type="password" autocomplete="off"><p id="plMsg">Xtream Codes login. It is checked first, then saved encrypted in your Manager.</p><button class="on">Add</button>' +
        btn("Back", "lfPl.menu()", "chip").replace("<button", '<button type="button"') +
        "</form>"
    );
    $("plName").focus();
    $("plForm").onsubmit = function (e) {
      e.preventDefault();
      var msg = $("plMsg"),
        go = $("plForm").querySelector("button.on"),
        u;
      try {
        u = new URL($("plBase").value.trim());
      } catch (er) {
        msg.textContent = "Check server address and port";
        return;
      }
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) {
        msg.textContent = "Use http:// or https:// with the provider host and port.";
        return;
      }
      u.search = "";
      u.hash = "";
      var acc = {
        base: u.href.replace(/\/(get|player_api|xmltv)\.php\/*$/i, "").replace(/\/+$/, ""),
        user: $("plUser").value.trim(),
        pass: $("plPass").value
      };
      if (u.protocol === "http:" && $("plForm").getAttribute("data-ok") !== acc.base) {
        $("plForm").setAttribute("data-ok", acc.base);
        msg.textContent = "HTTP sends login and video unencrypted. Press Add again to continue.";
        return;
      }
      go.disabled = true;
      msg.textContent = "Checking login…";
      var H = logoHints,
        B = providerBits,
        F = providerFps;
      firstLogin(acc)
        .then(function (r) {
          logoHints = H;
          providerBits = B;
          providerFps = F;
          var next = current();
          var idn = "p" + next.nextId;
          next.nextId++;
          next.extra.push({
            id: idn,
            name: $("plName").value.trim().slice(0, 40) || host(acc.base),
            base: acc.base,
            user: acc.user,
            pass: acc.pass
          });
          msg.textContent = r.list.length + " channels found · saving…";
          return saveLogin(next, "Playlist added · reloading");
        })
        .catch(function (er) {
          logoHints = H;
          providerBits = B;
          providerFps = F;
          go.disabled = false;
          msg.textContent = (er && er.message) || "Login failed";
        });
    };
  }

  /* Settings gets a Playlists button. */
  if (typeof settings === "function") {
    var plainSettings = settings;
    settings = function () {
      var r = plainSettings.apply(this, arguments);
      try {
        if (typeof live !== "undefined" && live && m.open && !$("plSettings")) {
          // Before the first full-width row button, not into a row of small choices.
          var all = m.querySelectorAll("button:not(.chip)"), first = null;
          for (var i = 0; i < all.length && !first; i++) {
            var pw = all[i].parentNode && all[i].parentNode.clientWidth;
            if (pw && all[i].offsetWidth >= pw * 0.8 && !/close/i.test(all[i].textContent)) first = all[i];
          }
          first = first || m.querySelector("button:not(.chip)") || m.querySelector("button");
          var b = document.createElement("button");
          b.id = "plSettings";
          b.setAttribute("onclick", "lfPl.menu()");
          b.textContent = "Playlists · " + list().length;
          if (first && first.parentNode) first.parentNode.insertBefore(b, first);
          else m.appendChild(b);
        }
      } catch (e) {}
      return r;
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchLists);
  else watchLists();

  /* Hands the downloads started early to the normal loading, once each. */
  if (typeof api === "function") {
    var lateApi = api;
    api = function (acc, action, o) {
      if (!o && acc && action === "get_live_streams") {
        var k = earlyKey(acc, action), q = early[k];
        if (q) { delete early[k]; return q; }
      }
      // A refused or empty group list would leave every channel of that playlist in an unnamed
      // "Other" group: ask once more after a moment.
      if (!o && acc && action === "get_live_categories") {
        var self = this, args = arguments;
        var again = function () {
          return new Promise(function (ok) { setTimeout(ok, 1500); }).then(function () { return lateApi.apply(self, args); });
        };
        return lateApi.apply(this, arguments).then(function (r) {
          var n = Array.isArray(r) ? r.length : r && typeof r === "object" ? Object.keys(r).length : 0;
          return n ? r : again().catch(function () { return r; });
        }, again);
      }
      return lateApi.apply(this, arguments);
    };
  }

  return {
    list: list,
    pid: pid,
    raw: rid,
    acc: accOf,
    pick: pick,
    menu: menu,
    rename: rename,
    remove: remove,
    removeNow: removeNow,
    addForm: addForm,
    decorate: decorate,
    archive: function () { return archive; },
    errors: function () {
      return errors;
    }
  };
})();
