// Recent Channels shared by every LiveFlow (LG TV, web, …) paired with the same private key.
// The list lives in its own encrypted vault slot, "recent", next to the Manager's preferences, so the
// frequent updates never collide with edits made in the Manager.
//   { list: [{ j: streamId, t: watchedAt }], gone: { streamId: removedAt }, cleared: clearedAt }
// Lists from different devices are merged: the newest time per channel wins, removals and "Clear all"
// win over anything watched before them.
(function () {
  if (typeof save !== 'function' || typeof vault === 'undefined') return;
  var rev = 0, remote = { list: [], gone: {}, cleared: 0 }, pushTimer = 0, pushAt = 0, busy = false, synced = '', last = [];
  // Removals made on this device, kept until they are a month old so a read from the vault never loses them.
  var mineGone = {}, mineCleared = 0;
  function joinGone(a, b) { var o = {}; [a || {}, b || {}].forEach(function (g) { Object.keys(g).forEach(function (k) { if (!(o[k] >= g[k])) o[k] = g[k]; }); }); return o; }
  function ids(list) { return list.map(function (e) { return e.j; }).join(','); }

  function ready() { return cloudOn && vault && live && saved && Array.isArray(saved.recent); }
  function localList() { return saved.recent.map(function (e) { return { j: streamIds[e.j], t: e.t }; }).filter(function (e) { return e.j != null; }); }
  function sig(list) { return list.map(function (e) { return e.j + '@' + e.t; }).join(','); }

  // Newest watch per channel, minus removed and cleared ones, newest first, cut to the limit.
  function merge(a, b, gone, cleared) {
    var best = {};
    a.concat(b).forEach(function (e) {
      if (!e || e.j == null || !(e.t > 0)) return;
      if (e.t <= cleared || e.t <= (gone[e.j] || 0)) return;
      if (!best[e.j] || best[e.j].t < e.t) best[e.j] = { j: e.j, t: e.t };
    });
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (x, y) { return y.t - x.t; }).slice(0, saved.limit || 50);
  }
  function apply(list) {
    var mine = sig(localList());
    if (sig(list) === mine) return;
    saved.recent = list.map(function (e) { return { t: e.t, j: streamIds.indexOf(e.j) }; }).filter(function (e) { return e.j >= 0; });
    plainSave();
    if (typeof group !== 'undefined' && group === 2 && typeof render === 'function') render();
  }
  function tidy(gone) {
    // Removals older than a month are forgotten; by then no device still lists the channel.
    var cut = Date.now() - 2592000000, out = {};
    Object.keys(gone || {}).forEach(function (k) { if (gone[k] > cut) out[k] = gone[k]; });
    return out;
  }

  function pull() {
    if (!ready() || busy) return Promise.resolve();
    busy = true;
    return vault.read('recent', rev).then(function (r) {
      if (r.value) { remote = { list: r.value.list || [], gone: joinGone(r.value.gone, mineGone), cleared: Math.max(r.value.cleared || 0, mineCleared) }; rev = r.rev; }
      else if (!r.rev) rev = 0;
      var list = merge(localList(), remote.list, remote.gone, remote.cleared);
      apply(list);
      last = localList();
      busy = false;
      if (sig(list) !== sig(remote.list)) schedule(500);
      else synced = sig(list);
    }).catch(function () { busy = false; });
  }

  function push() {
    if (!ready()) return;
    if (busy) return schedule(2000);
    busy = true;
    var mine = localList();
    var gone = tidy(joinGone(remote.gone, mineGone)), cleared = Math.max(remote.cleared, mineCleared);
    mineGone = tidy(mineGone);
    var value = { list: merge(mine, remote.list, gone, cleared), gone: gone, cleared: cleared };
    vault.write('recent', value, rev).then(function (r) {
      rev = r.rev; remote = value; synced = sig(value.list); busy = false;
    }).catch(function (e) {
      busy = false;
      // Another device wrote first: take its list in, then try again.
      if (/Reload/.test(e && e.message || '')) { rev = -1; pull(); }
    });
  }
  function schedule(ms, keepSooner) {
    var at = Date.now() + ms;
    if (keepSooner && pushAt > Date.now() && pushAt <= at) return;
    clearTimeout(pushTimer); pushAt = at; pushTimer = setTimeout(function () { pushAt = 0; push(); }, ms);
  }

  window.lfRecentState = function () { return { rev: rev, remote: remote, last: last, synced: synced, busy: busy }; };

  // Every local change of the list (a channel watched, one removed, all cleared) goes to the vault.
  var plainSave = save;
  save = function () {
    var out = plainSave.apply(this, arguments);
    if (!ready()) return out;
    var now = localList(), seen = {}, t = Date.now();
    now.forEach(function (e) { seen[e.j] = 1; });
    if (!now.length && last.length) { mineCleared = remote.cleared = t; remote.list = []; }
    else if (now.length < (saved.limit || 50)) last.forEach(function (e) { if (!seen[e.j]) mineGone[e.j] = remote.gone[e.j] = t; });
    last = now;
    // A new or removed channel goes out within seconds; only a newer time for the same channels waits a minute.
    if (sig(now) !== synced) schedule(ids(now) !== synced.replace(/@\d+/g, '') ? 3000 : 60000, true);
    return out;
  };

  // Changes from the other devices: checked every 30 s (and when this tab or the TV app wakes up).
  setInterval(function () { if (!document.hidden) pull(); }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  var started = setInterval(function () { if (ready()) { clearInterval(started); last = localList(); pull(); } }, 1000);
})();
