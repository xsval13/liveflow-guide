/* LiveFlow TV: open where you left off.
   The app starts on the channel you played last, inside the group you played it from
   ("Favourites - CZ/SK", a provider group, Recent...), not in All channels. A settings sync
   from the Manager keeps the group that is open. Nothing starts playing by itself: playctl.js
   still waits for a click, OK or Play. Load last, after favsplit.js and air.js. ES2016 (LG C8). */
(function () {
  "use strict";
  if (typeof applyCloud !== "function" || typeof tune !== "function" || typeof names === "undefined") return;
  var STORE = "lfLastGroup", restored = false;

  /* Group indexes change with every catalogue; names do not. Same-named groups (two playlists
     with "Sport") are told apart by their order. */
  function keyOf(g) {
    if (typeof g !== "number" || g < 0) return "";
    if (g <= 2) return "lib:" + g;
    var n = names[g];
    if (n == null) return "";
    var k = 0;
    for (var i = 3; i < g; i++) if (names[i] === n) k++;
    return "name:" + k + ":" + n;
  }
  function find(key) {
    if (!key) return -1;
    if (key.indexOf("lib:") === 0) { var x = +key.slice(4); return x >= 0 && x <= 2 ? x : -1; }
    var m = /^name:(\d+):([\s\S]*)$/.exec(key);
    if (!m) return -1;
    for (var i = 3, c = 0; i < names.length; i++) if (names[i] === m[2]) { if (c === +m[1]) return i; c++; }
    return -1;
  }
  function slot() { return STORE + ":" + (typeof profile === "string" ? profile : ""); }
  function remember() {
    if (typeof live === "undefined" || !live) return;
    try { localStorage.setItem(slot(), keyOf(group)); } catch (e) {}
  }
  function stored() { try { return localStorage.getItem(slot()) || ""; } catch (e) { return ""; } }
  function has(g, j) { try { return ids(g).indexOf(j) >= 0; } catch (e) { return false; } }
  function show(g) {
    group = g;
    if (typeof shown !== "undefined") shown = 200;
    render();
    // Long groups show the first 200 rows: let the playing channel's row be among them.
    try { var at = ids(g).indexOf(id); if (at >= 200) { shown = at + 50; render(); } } catch (e) {}
    if (typeof focusCurrent === "function") focusCurrent();
  }

  /* Played from a group: that group is the one to come back to. */
  var tune0 = tune;
  tune = function () {
    var r = tune0.apply(this, arguments);
    remember();
    return r;
  };
  if (typeof lfPlay === "object" && lfPlay && typeof lfPlay.play === "function") {
    var play0 = lfPlay.play;
    lfPlay.play = function () { var r = play0.apply(this, arguments); remember(); return r; };
  }

  var apply0 = applyCloud;
  applyCloud = function (raw, first) {
    var open = keyOf(group), was = typeof live !== "undefined" && live && channels.length > 0;
    var r = apply0.apply(this, arguments);
    try {
      var g;
      if (!restored) {
        // First catalogue of this start: the group the last channel was played from.
        restored = true;
        g = find(stored());
        if (g > 0 && has(g, id)) show(g);
      } else if (was && open) {
        // A sync or a fresh catalogue later on: stay in the group that is open.
        g = find(open);
        if (g > 0 && g !== group) show(g);
      }
    } catch (e) {}
    return r;
  };
  window.lfLastPlace = { keyOf: keyOf, find: find, stored: stored };
})();
