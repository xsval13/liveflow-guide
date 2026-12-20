// Full-screen Up/Down shows the channels around the one playing, from the list it was started in.
// Before: Up/Down used whatever list was last shown in the middle column, even if nothing was started from it.
// Now: starting a channel from a list remembers that list (group or search results). Channels started
// elsewhere (Recent, Guide, numbers, Previous) keep the remembered list if it holds them, otherwise
// the channel's own group is used.
var playOrder = null, playName = '', browseName = '';
(function () {
  function listName() {
    var q = $('query').value.trim();
    return names[group] + (q ? ' · “' + esc(q) + '”' : '');
  }
  var tuneBefore = tune;
  tune = function (e) {
    if (!full && visibleIds.indexOf(e) >= 0) { playOrder = visibleIds.slice(); playName = listName(); }
    else if (!(playOrder && playOrder.indexOf(e) >= 0)) { playOrder = null; playName = ''; }
    return tuneBefore.apply(this, arguments);
  };
  startBrowse = function () {
    if (!browseOrder) {
      var order = playOrder && playOrder.indexOf(id) >= 0 ? playOrder : null;
      browseName = playName;
      if (!order) {
        var g = channels[id] && channels[id][4], own = g != null && indexGroups[g];
        if (own && own.indexOf(id) >= 0) { order = own; browseName = names[g]; }
        else { order = all; browseName = names[0]; }
      }
      browseOrder = order.slice();
    }
    return browseOrder;
  };
  var showBefore = showNearby;
  showNearby = function (e) {
    showBefore(e);
    var b = document.querySelector('#nearby .nearHead b');
    if (b && browseName) b.innerHTML = browseName;
  };
})();

// What is on now, in the full-screen nearby list and in Recent Channels (instead of the date watched).
// Titles come from the same now-playing cache as the channel list; missing ones are loaded in the background.
function nowAsk(list) {
  if (!live || typeof account === 'undefined' || !account) return;
  for (var i = 0; i < list.length; i++) {
    var j = list[i];
    if (channels[j] && !nowFresh(j) && !nowPending.has(streamIds[j]) && nowQueue.indexOf(j) < 0) nowQueue.push(j);
  }
  nowNext();
}
(function () {
  var showBefore = showNearby;
  showNearby = function (e) {
    showBefore(e);
    var asked = [];
    Array.prototype.forEach.call(document.querySelectorAll('#nearby [data-near]'), function (b) {
      var j = +b.getAttribute('data-near'), span = Array.prototype.filter.call(b.children, function (c) { return c.tagName === 'SPAN' && !c.classList.contains('logo'); })[0] || b;
      if (!channels[j] || span.querySelector('.nearNow')) return;
      var s = document.createElement('small');
      s.className = 'nearNow' + (nowFresh(j) && nowFresh(j).title ? ' nowon' : '');
      s.setAttribute('data-now', j);
      s.innerHTML = nowText(j, '');
      span.appendChild(s); asked.push(j);
    });
    nowAsk(asked);
  };
  recent = function () {
    popup('Recent Channels', '<div class="strip">' + saved.recent.map(function (r) {
      var e = r.j;
      return btn(logo(e) + '<span class="recentName">' + channels[e][0] + '</span><small class="recentNow' + (nowFresh(e) && nowFresh(e).title ? ' nowon' : '') + '" data-now="' + e + '">' + nowText(e, '') + '</small>', 'tune(' + e + ')', e === id ? 'on' : '');
    }).join('') + '</div>' + (saved.recent.length ? '' : 'Start a channel to add it here.'), 'wide');
    nowAsk(saved.recent.slice(0, 12).map(function (r) { return r.j; }));
  };
  var css = document.createElement('style');
  css.textContent = '#nearby .nearNow{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:calc(1 * var(--u));line-height:1.3;color:#8fb0d4;min-height:calc(1.3 * var(--u))}' +
    '#nearby .nearNow.nowon{color:#9ee6bd}#nearby .picked .nearNow.nowon{color:#d9fbe6}' +
    '.wide .strip small.recentNow{display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(1.02 * var(--u));line-height:1.25;min-height:1.3em}.wide .strip small.recentNow.nowon{color:#9ee6bd}';
  document.head.appendChild(css);
})();
