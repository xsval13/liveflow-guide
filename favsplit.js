/* LiveFlow TV: two favourites lists in the library, "Favourites - CZ/SK" and "Favourites - Other".
   Favourites stay one saved list (group 1, synced as before); these two lists show its Czech and
   Slovak channels and the rest. A channel counts as CZ/SK when its name or its group carries the
   country (CZ:, SK:, "CZ| SKYLINK" ...). Load after remote.js and playlists.js. */
(function () {
  "use strict";
  if (typeof render !== "function" || typeof ids !== "function" || typeof names === "undefined") return;
  var HOME = "Favourites - CZ/SK", OTHER = "Favourites - Other", gHome = -1, gOther = -1;
  var homeOf = {}, homeSig = "";

  function ensure() {
    if (names[gHome] !== HOME) { gHome = names.indexOf(HOME); if (gHome < 0) gHome = names.push(HOME) - 1; }
    if (names[gOther] !== OTHER) { gOther = names.indexOf(OTHER); if (gOther < 0) gOther = names.push(OTHER) - 1; }
  }
  function plain(s) {
    return String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  }
  function isHome(j) {
    var sig = streamIds.length + "|" + streamIds[0];
    if (sig !== homeSig) { homeSig = sig; homeOf = {}; }
    var k = streamIds[j];
    if (k in homeOf) return homeOf[k];
    var c = channels[j] || [], name = plain(c[0]), grp = plain(c[2]), land = "";
    try { name = typeof lfCanon === "function" ? lfCanon(name, grp) : name; } catch (e) {}
    var m = /^\s*([a-z]{2,3})\s*:/i.exec(name);
    if (m) land = m[1].toLowerCase();
    if (!land) try { land = String(logoGroupLand(grp) || "").toLowerCase(); } catch (e) {}
    if (!land) { m = /^\s*([a-z]{2})\s*[|:]/i.exec(grp); if (m) land = m[1].toLowerCase(); }
    return (homeOf[k] = land === "cz" || land === "sk");
  }

  var ids0 = ids;
  ids = function (e) {
    if (e === gHome && gHome > 2) return (saved.fav || []).filter(isHome);
    if (e === gOther && gOther > 2) return (saved.fav || []).filter(function (j) { return !isHome(j); });
    return ids0(e);
  };

  function title(e) {
    var t = libraryTitle(1);
    return t.indexOf(">" + names[1] + "<") >= 0 ? t.replace(">" + names[1] + "<", ">" + esc(names[e]) + "<") : esc(names[e]);
  }
  function drawNav() {
    var nav = document.getElementById("nav");
    if (!nav) return;
    nav.innerHTML = [0, gHome, gOther, 2].map(function (e) {
      return btn((e === gHome || e === gOther ? title(e) : libraryTitle(e)) + "<i>" + ids(e).length + "</i>", "selectGroup(" + e + ")", e === group ? "on" : "");
    }).join("");
  }
  /* The combined list (group 1) is never shown on its own: the Favourites tab on phones, a
     restored last group or any other way in opens the split list used last. */
  var LAST = "lfFavLast";
  function lastSplit() {
    ensure();
    var v = "";
    try { v = localStorage.getItem(LAST) || ""; } catch (e) {}
    return v === "other" ? gOther : gHome;
  }
  if (typeof selectGroup === "function") {
    var select0 = selectGroup;
    selectGroup = function (e) {
      if (e === 1) e = lastSplit();
      if (e === gHome || e === gOther) try { localStorage.setItem(LAST, e === gOther ? "other" : "home"); } catch (x) {}
      return select0.call(this, e);
    };
  }
  var render0 = render;
  render = function () {
    ensure();
    if (group === 1) group = lastSplit();
    var out = render0.apply(this, arguments);
    drawNav();
    var cats = document.getElementById("cats");
    if (cats) [gHome, gOther].forEach(function (e) {
      var b = cats.querySelector('[onclick="selectGroup(' + e + ')"]');
      if (b && b.parentNode) b.parentNode.removeChild(b);
    });
    return out;
  };
  /* The catalogue and the favourites can change without a full redraw (cached catalogue first,
     then the fresh one; favourites from sync). Keep the four counts in the menu current. */
  var due = false;
  function counts() {
    due = false;
    var nav = document.getElementById("nav");
    if (!nav || names[gHome] !== HOME) return;
    Array.prototype.forEach.call(nav.querySelectorAll("button"), function (b) {
      var m = /selectGroup\((\d+)\)/.exec(b.getAttribute("onclick") || ""), i = b.querySelector("i");
      if (!m || !i) return;
      var n = String(ids(+m[1]).length);
      if (i.textContent !== n) i.textContent = n;
    });
  }
  function soon() {
    if (due) return;
    due = true;
    setTimeout(counts, 0);
  }
  function watch() {
    ["list", "cats", "info"].forEach(function (k) {
      var el = document.getElementById(k);
      if (el && window.MutationObserver) new MutationObserver(soon).observe(el, { childList: true });
    });
    setInterval(counts, 4000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();
  /* The first screen was drawn before this module loaded: split its menu too. */
  try { ensure(); drawNav(); } catch (e) {}

  window.lfFavSplit = { isHome: isHome, groups: function () { ensure(); return [gHome, gOther]; } };
})();
