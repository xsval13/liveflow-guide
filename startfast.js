/* LiveFlow TV | Start-up speed. With 100 000 channels the first screen waited for work it does not
   need: escaping names that hold nothing to escape, and matching every channel's name to build
   the "logo of a sister channel" index. The index is now built in small steps after the screen is
   up; logos that could only come from it are retried when it is ready. */
(function () {
  'use strict';
  if (typeof esc === 'function') {
    var esc0 = esc, special = /[&<>]/;
    esc = function (e) {
      var s = String(e);
      return special.test(s) ? esc0(s) : s;
    };
  }
  if (typeof siblingIcon !== 'function' || typeof matchKey !== 'function' || typeof logoMatcher !== 'function') return;
  var sibling0 = siblingIcon, job = null, missed = false;
  function retry() {
    if (!missed) return;
    missed = false;
    Array.prototype.forEach.call(document.querySelectorAll('.logo'), function (el) {
      if (el.lfArt == null || el.classList.contains('loaded') || el.querySelector('img') || el.hasAttribute('data-art')) return;
      el.setAttribute('data-art', el.lfArt);
    });
    if (typeof artwork === 'function') artwork();
  }
  function build(rows) {
    job = rows;
    var keys = Object.keys(rows), i = 0, list = [], seen = new Set();
    (function step() {
      if (job !== rows || logoHints !== rows) return;
      var end = Math.min(keys.length, i + 3000);
      for (; i < end; i++) {
        var n = rows[keys[i]];
        if (!n || !n.icon || typeof n.icon !== 'string' || badArt.has(n.icon)) continue;
        var a = matchKey(n.name), k = a.key + '|' + a.country;
        if (a.key && !seen.has(k)) { seen.add(k); list.push({ key: a.key, cc: a.country, url: n.icon }); }
      }
      if (i < keys.length) return setTimeout(step, 0);
      siblingLookup = logoMatcher(list);
      siblingRows = rows;
      job = null;
      retry();
    })();
  }
  siblingIcon = function (e) {
    if (siblingRows === logoHints && siblingLookup) return sibling0(e);
    if (job !== logoHints) setTimeout(function () { if (job !== logoHints) build(logoHints); }, 0);
    missed = true;
    return '';
  };
  if (typeof attachArt === 'function') {
    var attach0 = attachArt;
    attachArt = function (e, t) {
      if (e) e.lfArt = t;
      return attach0.apply(this, arguments);
    };
  }
})();
