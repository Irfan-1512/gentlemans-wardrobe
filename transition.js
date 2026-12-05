/* Page opening: a pair of scissors slices the screen exactly in half, then the two halves open
   like the flaps of a carton to reveal the new page. Load after app.js. */
(function () {
  var CUT = 550, OPEN = 850; // ms: the scissors cross the screen, then the flaps open
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slow = (navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 4;
  if (calm || slow || !Element.prototype.animate || typeof showPage !== 'function') return;

  var orig = showPage, root = document.documentElement, live = null;

  // little scissors drawn in SVG, tip on the right; the two halves are .blade so they can snip
  var SCISSORS = '<svg viewBox="0 0 60 40" width="60" height="40" aria-hidden="true" focusable="false" style="display:block;overflow:visible">'
    + '<g class="blade" style="transform-box:view-box;transform-origin:24px 20px;transform:rotate(12deg)" fill="#D4C0A3" stroke="#2A1A16" stroke-width="1">'
    + '<polygon points="24,18.4 60,20 24,21.6"/><line x1="24" y1="20" x2="11" y2="20" stroke-width="3"/><circle cx="6" cy="20" r="5" fill="none" stroke="#D4C0A3" stroke-width="2.5"/></g>'
    + '<g class="blade" style="transform-box:view-box;transform-origin:24px 20px;transform:rotate(-12deg)" fill="#D4C0A3" stroke="#2A1A16" stroke-width="1">'
    + '<polygon points="24,18.4 60,20 24,21.6"/><line x1="24" y1="20" x2="11" y2="20" stroke-width="3"/><circle cx="6" cy="20" r="5" fill="none" stroke="#D4C0A3" stroke-width="2.5"/></g>'
    + '<circle cx="24" cy="20" r="2.2" fill="#2A1A16" stroke="#D4C0A3" stroke-width="1"/></svg>';

  // a picture-perfect copy of what is on screen now: the open page and the footer, shifted by the scroll position
  function snapshot(width) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;left:0;top:' + (-window.scrollY) + 'px;width:' + width + 'px';
    [document.querySelector('.page.active'), document.querySelector('footer')].forEach(function (el) {
      if (!el) return;
      var copy = el.cloneNode(true);
      var from = el.querySelectorAll('textarea, input'), to = copy.querySelectorAll('textarea, input');
      for (var i = 0; i < from.length; i++) if (to[i]) to[i].value = from[i].value; // cloneNode does not copy typed text
      wrap.appendChild(copy);
    });
    return wrap;
  }

  function end() {
    if (!live) return;
    live.anims.forEach(function (a) { a.cancel(); });
    live.box.remove();
    root.classList.remove('vt');
    window.removeEventListener('resize', end);
    live = null;
  }

  window.showPage = function (name) {
    var self = this, args = arguments;
    if (live) end();
    var page = document.querySelector('.page.active'), target = document.getElementById('page-' + name);
    if (!page || !target || page === target) return orig.apply(self, args);

    var vw = root.clientWidth || innerWidth, vh = innerHeight, mid = vh / 2;   // the cut runs exactly through the middle
    var bg = getComputedStyle(document.body).backgroundColor;
    var total = CUT + OPEN, hold = CUT / total, N = Math.max(900, vh * 1.6);

    var box = document.createElement('div');   // one camera for both flaps, so they tilt toward you together
    box.setAttribute('aria-hidden', 'true');
    box.inert = true;
    box.style.cssText = 'position:fixed;inset:0;z-index:90;overflow:hidden;pointer-events:none;perspective:' + N.toFixed(0) + 'px;perspective-origin:50% 50%';

    var anims = [];

    // Each half is a clipped copy of the page, hinged on the outer edge of the screen like a carton flap.
    // It holds still while the scissors cut, then its cut edge lifts toward you, it darkens as it tilts, and it folds open.
    var flap = null;
    function half(top) {
      var tf = function (deg) { return 'rotateX(' + ((top ? 1 : -1) * deg) + 'deg)'; };
      var outer = document.createElement('div');
      outer.style.cssText = 'position:absolute;inset:0;will-change:transform;transform-origin:50% ' + (top ? '0%' : '100%') + ';filter:drop-shadow(0 0 14px rgba(0,0,0,.5))';
      var inner = document.createElement('div');
      inner.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:' + bg + ';clip-path:inset(' + (top ? '0 0 50% 0' : '50% 0 0 0') + ')';
      inner.appendChild(snapshot(vw));
      var shade = document.createElement('div');   // darker as the flap tilts away from the light
      shade.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0';
      inner.appendChild(shade);
      outer.appendChild(inner);
      box.appendChild(outer);
      flap = outer.animate([
        { offset: 0, transform: tf(0) },
        { offset: hold, transform: tf(0), easing: 'ease-in-out' },
        { offset: hold + (1 - hold) * 0.4, transform: tf(28), easing: 'cubic-bezier(.5,.05,.85,.45)' },
        { offset: 1, transform: tf(112) }
      ], { duration: total, easing: 'linear', fill: 'forwards' });
      anims.push(flap);
      anims.push(shade.animate([
        { offset: 0, opacity: 0 }, { offset: hold, opacity: 0 }, { offset: 1, opacity: 0.75 }
      ], { duration: total, easing: 'linear', fill: 'forwards' }));
    }
    half(true);
    half(false);
    var lastFlap = flap;

    // the cut line grows behind the scissors, left to right across the exact middle
    var line = document.createElement('div');
    line.style.cssText = 'position:absolute;left:0;top:' + (mid - 1) + 'px;width:' + vw + 'px;height:2px;background:#D4C0A3;'
      + 'box-shadow:0 0 10px 2px rgba(212,192,163,.7);transform-origin:0 50%;opacity:0';
    box.appendChild(line);
    anims.push(line.animate([
      { offset: 0, transform: 'scaleX(0)', opacity: 1 },
      { offset: hold, transform: 'scaleX(1)', opacity: 1 },
      { offset: Math.min(1, hold + 0.2), transform: 'scaleX(1)', opacity: 0 },
      { offset: 1, transform: 'scaleX(1)', opacity: 0 }
    ], { duration: total, easing: 'linear', fill: 'forwards' }));

    // the scissors enter from the left edge and drag across the line, snipping as they go
    var sc = document.createElement('div');
    sc.innerHTML = SCISSORS;
    sc.style.cssText = 'position:absolute;left:-60px;top:' + (mid - 20) + 'px;width:60px;height:40px;opacity:0;will-change:transform';
    box.appendChild(sc);
    var go = 'translateX(' + (vw + 60) + 'px)';
    anims.push(sc.animate([
      { offset: 0, transform: 'translateX(0px)', opacity: 1 },
      { offset: hold, transform: go, opacity: 1 },
      { offset: Math.min(1, hold + 0.01), transform: go, opacity: 0 },
      { offset: 1, transform: go, opacity: 0 }
    ], { duration: total, easing: 'linear', fill: 'forwards' }));
    var blades = sc.querySelectorAll('.blade');
    for (var b = 0; b < blades.length; b++) {
      var open = b ? -12 : 12, shut = b ? -1 : 1;
      anims.push(blades[b].animate(
        [{ transform: 'rotate(' + open + 'deg)' }, { transform: 'rotate(' + shut + 'deg)' }],
        { duration: 70, iterations: Math.floor(CUT / 70), direction: 'alternate', easing: 'ease-in-out' }
      ));
    }

    root.classList.add('vt');   // keeps the new page's own fade-in off while the carton opens
    document.body.appendChild(box);
    live = { box: box, anims: anims };
    window.addEventListener('resize', end);
    try {
      orig.apply(self, args);   // the new page is built underneath, hidden behind the copies
    } catch (e) {
      end();
      throw e;
    }
    lastFlap.onfinish = end;
  };
})();