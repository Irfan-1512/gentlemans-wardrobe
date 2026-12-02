/* Page opening: the new page grows out of the button you tapped (slow circle reveal). Load after app.js. */
(function () {
  var DUR = 1100;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slow = (navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 4;
  if (!document.startViewTransition || calm || slow || typeof showPage !== 'function') return;

  var orig = showPage, root = document.documentElement, last = { x: 0, y: 0, t: 0 }, pending = 0;

  // remember where the last tap/click happened
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button, a, [onclick]');
    if (!b) return;
    var r = b.getBoundingClientRect();
    last = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: Date.now() };
  }, true);

  window.showPage = function (name) {
    var self = this, args = arguments, el = document.getElementById('page-' + name);
    if (!el || el.classList.contains('active')) return orig.apply(self, args);

    var fresh = Date.now() - last.t < 1000;
    var x = fresh ? last.x : innerWidth / 2, y = fresh ? last.y : 0;
    var r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty('--vt-x', x + 'px');
    root.style.setProperty('--vt-y', y + 'px');
    root.style.setProperty('--vt-r', Math.ceil(r) + 'px');
    root.style.setProperty('--vt-dur', DUR + 'ms');
    root.classList.add('vt');
    pending++;
    var done = function () { if (--pending === 0) root.classList.remove('vt'); };

    var t;
    try {
      t = document.startViewTransition(function () { orig.apply(self, args); });
    } catch (e) {
      done();
      return orig.apply(self, args);
    }
    t.ready.catch(function () {});
    t.finished.then(done, done);
  };
})();