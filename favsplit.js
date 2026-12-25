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
  var render0 = render;
  render = function () {
    ensure();
    var out = render0.apply(this, arguments), nav = document.getElementById("nav");
    if (nav) {
      nav.innerHTML = [0, gHome, gOther, 2].map(function (e) {
        return btn((e === gHome || e === gOther ? title(e) : libraryTitle(e)) + "<i>" + ids(e).length + "</i>", "selectGroup(" + e + ")", e === group ? "on" : "");
      }).join("");
    }
    var cats = document.getElementById("cats");
    if (cats) [gHome, gOther].forEach(function (e) {
      var b = cats.querySelector('[onclick="selectGroup(' + e + ')"]');
      if (b && b.parentNode) b.parentNode.removeChild(b);
    });
    return out;
  };
  window.lfFavSplit = { isHome: isHome, groups: function () { ensure(); return [gHome, gOther]; } };
})();
