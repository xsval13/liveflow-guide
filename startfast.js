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
  // The sister-channel logo index stays built on first use, as before: building it later changed
  // which logo some channels got (a later source won while the index was not ready).
})();
