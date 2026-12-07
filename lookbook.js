/* lookbook.js - book-flip lookbook. Reads the suits app.js already loaded and opens app.js's modal (openSuit). */
(function () {
  var stage = $('bk-stage'), book = $('bk'), grid = $('suits-grid'), note = $('bk-note');
  var tabBook = $('bk-tab-book'), tabGrid = $('bk-tab-grid');
  var prev = $('bk-prev'), next = $('bk-next'), eprev = $('bk-eprev'), enext = $('bk-enext');
  var list = [], leaves = [], cur = 0, view = 'book', dragged = false, x0 = null;
  var rm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // Why flipping is off ('' = it is on). Reduced motion, no CSS 3D, data saver, slow network, 2 GB or less memory.
  function why() {
    var c = navigator.connection || {};
    if (rm.matches) return 'Your device asks for reduced motion';
    if (!(window.CSS && CSS.supports && CSS.supports('transform-style', 'preserve-3d'))) return "Your browser can't show 3D pages";
    if (c.saveData) return 'Data saver is on';
    if (/2g$/.test(c.effectiveType || '')) return 'Your connection is slow';
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) return 'This device is low on memory';
    return '';
  }
  function txt(o) {
    return '<h3 class="bk-name">' + esc(o.name) + '</h3><p class="bk-quote">\u201c' + esc(o.quote) + '\u201d</p><p class="bk-desc">' + esc(o.desc) + '</p>';
  }
  // load a page image only when needed (current page + next 2)
  function load(k, retry) {
    var l = leaves[k]; if (!l || (l.dataset.s && !retry)) return;
    var im = l.querySelector('img');
    l.dataset.s = '1'; l.classList.remove('bad');
    im.onload = function () { l.classList.add('ok'); };
    im.onerror = function () { l.classList.add('bad'); l.dataset.s = ''; };
    im.src = im.dataset.src + (retry ? '?r=' + Date.now() : '');
  }
  function build(l) {
    list = l; cur = 0;
    [].forEach.call(stage.querySelectorAll('.bk-leaf'), function (n) { n.remove(); });
    leaves = [];
    $('bk-base').innerHTML = list.length ? txt(list[0]) : '';
    if (!list.length) return;
    var h = '';
    list.forEach(function (o, k) {
      h += '<div class="bk-leaf" style="z-index:' + (list.length - k) + '"><div class="bk-face bk-front">' +
        '<button type="button" class="bk-open" data-id="' + esc(o.id) + '"><img data-src="' + esc(o.image) + '" alt="' + esc(o.alt) + '" width="900" height="900" decoding="async" draggable="false">' +
        '<span class="bk-sr">Open the full guide for ' + esc(o.name) + '</span></button>' +
        '<div class="bk-cap" aria-hidden="true">' + txt(o) + '</div>' +
        '<p class="bk-load" aria-hidden="true">Loading\u2026</p>' +
        '<button type="button" class="bk-retry">This board did not load. Check your connection, then tap here to try again.</button></div>' +
        '<div class="bk-face bk-back" aria-hidden="true">' + (list[k + 1] ? txt(list[k + 1]) : '') + '</div></div>';
    });
    $('bk-base').insertAdjacentHTML('afterend', h);
    leaves = [].slice.call(stage.querySelectorAll('.bk-leaf'));
    sync();
  }
  function sync() {
    var n = list.length; if (!n) return;
    var refocus = document.activeElement && document.activeElement.classList.contains('bk-open');
    leaves.forEach(function (l, k) {
      l.toggleAttribute('inert', k !== cur);
      l.setAttribute('aria-hidden', k !== cur);
      l.style.setProperty('--o', Math.min(Math.max(k - cur, 0), 2));   // next two pages peek out on phones
    });
    for (var i = cur; i < Math.min(cur + 3, n); i++) load(i);
    $('bk-count').textContent = (cur + 1) + ' / ' + n;
    $('bk-status').textContent = 'Suit ' + (cur + 1) + ' of ' + n + ': ' + list[cur].name + '. ' + list[cur].quote;
    prev.disabled = eprev.disabled = cur === 0;
    next.disabled = enext.disabled = cur === n - 1;
    $('bk-hint').textContent = n === 1 ? '' : cur === 0 ? 'This is the first suit, so Previous is off. Swipe left, tap the right edge or press Next.'
      : cur === n - 1 ? 'This is the last suit, so Next is off. Not sure which to wear? Ask the stylist.'
      : 'Swipe, tap a page edge, or use the arrow keys.';
    if (refocus) leaves[cur].querySelector('.bk-open').focus({ preventScroll: true });
  }
  function go(d) {
    var t = cur + d; if (t < 0 || t >= list.length) return;
    var k = d > 0 ? cur : t, l = leaves[k];
    l.style.zIndex = 999;                       // the turning page stays on top while it moves
    l.classList.toggle('flipped', d > 0);
    clearTimeout(l._t);
    l._t = setTimeout(function () { l.style.zIndex = l.classList.contains('flipped') ? k : list.length - k; }, 800);
    cur = t; sync();
  }
  function apply() {
    var r = why(), show = !r && view === 'book';
    book.hidden = !(show && list.length); grid.hidden = show;
    tabBook.disabled = !!r; tabBook.setAttribute('aria-pressed', show); tabGrid.setAttribute('aria-pressed', !show);
    note.hidden = !r; note.textContent = r ? r + ', so the lookbook does not flip. The grid shows the same suits.' : '';
  }

  prev.onclick = eprev.onclick = function () { go(-1); };
  next.onclick = enext.onclick = function () { go(1); };
  book.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { go(1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
  });
  stage.addEventListener('pointerdown', function (e) { x0 = e.clientX; dragged = false; });
  stage.addEventListener('pointerup', function (e) {
    if (x0 === null) return;
    var dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) { dragged = true; go(dx < 0 ? 1 : -1); }
  });
  stage.addEventListener('pointercancel', function () { x0 = null; });
  stage.addEventListener('click', function (e) {   // a swipe must not also open the suit or turn a page twice
    if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); return; }
    var r = e.target.closest('.bk-retry');
    if (r) load(leaves.indexOf(r.closest('.bk-leaf')), true);
  }, true);
  tabBook.onclick = function () { view = 'book'; apply(); };
  tabGrid.onclick = function () { view = 'grid'; apply(); };
  if (rm.addEventListener) rm.addEventListener('change', apply);

  window.renderBook = function (l) { build(l); apply(); };
  if (window.OUTFITS && OUTFITS.length) renderBook(filteredSuits());   // the data may have loaded before this file did
  else apply();
})();