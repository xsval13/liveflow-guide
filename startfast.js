/* LiveFlow TV | Start-up speed. With 100 000 channels the first screen escaped every name, even
   names that hold nothing to escape. */
(function () {
  'use strict';
  if (typeof esc === 'function') {
    var esc0 = esc, special = /[&<>]/;
    esc = function (e) {
      var s = String(e);
      return special.test(s) ? esc0(s) : s;
    };
  }
  // TVs: the LG font has no superscript capital V (ⱽ, as in "ⱽᴵᴾ"), so it shows an empty box.
  // On screen only, it becomes the superscript small v (ᵛ) from the same set as ᴵ and ᴾ.
  if (/Web0S|webOS|Tizen/i.test(navigator.userAgent) && window.MutationObserver) {
    var odd = /\u2c7d/g, has = function (t) { return t && t.indexOf('\u2c7d') >= 0; };
    var mend = function (n) {
      if (!n) return;
      if (n.nodeType === 3) { if (has(n.data)) n.data = n.data.replace(odd, '\u1d5b'); return; }
      if (n.nodeType !== 1 || !has(n.textContent)) return;
      var w = document.createTreeWalker(n, 4, null, false), t;
      while ((t = w.nextNode())) if (has(t.data)) t.data = t.data.replace(odd, '\u1d5b');
    };
    var start = function () {
      mend(document.body);
      new MutationObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var r = list[i];
          if (r.type === 'characterData') mend(r.target);
          else for (var j = 0; j < r.addedNodes.length; j++) mend(r.addedNodes[j]);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
  // The sister-channel logo index stays built on first use, as before: building it later changed
  // which logo some channels got (a later source won while the index was not ready).
})();
