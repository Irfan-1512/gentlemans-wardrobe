/* Letter portal: tap the "o" in the hero headline to zoom through it into Ask the stylist. */
(function () {
  var KEY = 'gw-portal', DUR = 1500, HOLE = 0.28, SCROLL_TRIGGER = true;
  var hero = document.querySelector('.hero'),
      letter = document.querySelector('.portal-o'),
      btn = document.getElementById('portal-btn'),
      skip = document.getElementById('portal-skip'),
      styler = document.getElementById('page-styler');
  if (!hero || !letter || !btn || !skip || !styler || !Element.prototype.animate) return;

  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slow = (navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 4;
  var seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
  if (calm || slow || seen) return;

  var running = false, anims = [], raf = 0;

  /* Centre and radius of the hole, in the hero's own pixel space. */
  function measure() {
    if (!hero.offsetParent) return null;
    var h = hero.getBoundingClientRect(), l = letter.getBoundingClientRect();
    var cs = getComputedStyle(letter), c = document.createElement('canvas').getContext('2d');
    c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var m = c.measureText('o');
    var asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
    var w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    var p = document.createElement('i');
    p.style.cssText = 'display:inline-block;width:0;height:0';
    letter.appendChild(p);
    var base = p.getBoundingClientRect().bottom;
    letter.removeChild(p);
    return {
      x: l.left + l.width / 2 - h.left,
      y: base - (asc - desc) / 2 - h.top,
      r: Math.max(2, Math.min(w, asc + desc) * HOLE),
      left: h.left, top: h.top
    };
  }

  function place() {
    var g = measure();
    if (!g) return null;
    btn.style.left = (g.x - 22) + 'px';
    btn.style.top = (g.y - 22) + 'px';
    hero.style.setProperty('--px', g.x + 'px');
    hero.style.setProperty('--py', g.y + 'px');
    hero.style.setProperty('--pr', g.r + 'px');
    return g;
  }

  function onResize() {
    if (running) return finish();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(place);
  }

  function onScroll() {
    if (running || !SCROLL_TRIGGER || !hero.offsetParent) return;
    var r = hero.getBoundingClientRect();
    if (window.scrollY > 30 && r.bottom > innerHeight * 0.4) run();
  }

  function onKey(e) { if (e.key === 'Escape' && running) finish(); }

  function run() {
    if (running) return;
    var g = place();
    if (!g) return;
    running = true;
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}

    var cx = g.x + g.left, cy = g.y + g.top, vw = innerWidth, vh = innerHeight;
    var far = Math.max(Math.hypot(cx, cy), Math.hypot(vw - cx, cy),
                       Math.hypot(cx, vh - cy), Math.hypot(vw - cx, vh - cy));
    var s = (far / g.r) * 1.05, frames = [];
    for (var i = 0; i <= 8; i++) frames.push({ transform: 'scale(' + Math.pow(s, i / 8) + ')' });

    document.body.classList.add('portal-run');
    skip.hidden = false;
    skip.focus({ preventScroll: true });

    var a = hero.animate(frames, { duration: DUR, easing: 'cubic-bezier(.5,0,.35,1)', fill: 'forwards' });
    var b = styler.animate([{ opacity: 0 }, { opacity: 1 }], { duration: DUR * 0.8, easing: 'ease-out', fill: 'forwards' });
    anims = [a, b];
    a.onfinish = finish;
  }

  function finish() {
    if (!running) return;
    running = false;
    if (typeof showPage === 'function') showPage('styler');
    document.body.classList.remove('portal-run');
    anims.forEach(function (x) { x.cancel(); });
    skip.hidden = true;
    btn.hidden = true;
    removeEventListener('resize', onResize);
    removeEventListener('scroll', onScroll);
    removeEventListener('keydown', onKey);
    var h = styler.querySelector('h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  btn.addEventListener('click', run);
  skip.addEventListener('click', finish);
  addEventListener('resize', onResize);
  addEventListener('keydown', onKey);
  addEventListener('scroll', onScroll, { passive: true });

  btn.hidden = false;
  place();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();