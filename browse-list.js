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
