/* Ask the stylist: one text bar, two outfit options. Loaded after app.js (uses $, esc, findOutfit, openSuit). */
(function () {
  var form = $('stylist-form'), box = $('f-text'), send = $('f-submit'), out = $('stylist-out'), count = $('f-count');
  if (!form || !box || !send || !out) return;

  var LABELS = { shirt: 'Shirt', sweater: 'Sweater', blazer: 'Blazer', outerwear: 'Outerwear', pants: 'Pants', tie: 'Tie', pocket: 'Pocket square', shoes: 'Shoes', belt: 'Belt', watch: 'Watch', accessory: 'Accessory' };
  var busy = false;

  function tile(p) {
    var pic = p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" width="480" height="720" loading="lazy">' : '';
    return '<figure class="tile' + (p.image ? '' : ' no-img') + '">' + pic
      + '<figcaption><b>' + esc(LABELS[p.slot] || p.slot) + '</b>' + esc(p.name) + '</figcaption></figure>';
  }

  function board(pieces) {
    return pieces.length ? '<div class="board">' + pieces.map(tile).join('') + '</div>' : '';
  }

  function show(j) {
    if (j && j.offTopic) {
      fail('I can only help with outfits. Tell me the occasion, your budget or colours you like, for example: "Night wedding, ₹20,000, burgundy."');
      return;
    }
    var suit = j && j.suit && findOutfit(j.suit.outfitId);
    if (!suit) throw new Error('empty result');
    var alt = j.alternative;
    var html = '<div class="outfit-result reveal"><p class="tag">Option 1 · With a suit</p><h3>' + esc(suit.name) + '</h3>' + (j.suit.reason ? '<p>' + esc(j.suit.reason) + '</p>' : '')
      + (j.fallback ? '<p class="msg">The AI could not read that request, so this is a safe pick from our guides. For two full looks, tell me the occasion, your budget or a colour you like.</p>' : '')
      + '<div class="board-wrap has-suit"><img class="suit-photo" src="' + esc(suit.image) + '" alt="' + esc(suit.alt) + '" width="900" height="900">'
      + board(j.suit.pieces || []) + '</div>'
      + '<div class="actions" style="margin-top:1rem"><button type="button" class="btn btn-ghost" data-open="' + esc(suit.id) + '">View full suit guide</button></div></div>';
    html += alt
      ? '<div class="outfit-result reveal"><p class="tag">Option 2 · Instead of a suit</p><h3>' + esc(alt.title) + '</h3><p>' + esc(alt.reason) + '</p>'
        + '<div class="board-wrap">' + board(alt.pieces) + '</div></div>'
      : (j.fallback ? '' : '<p class="msg">We could not build a no-suit look this time. Try adding the occasion or a colour you like.</p>');
    out.innerHTML = html;
  }

  function fail(message) {
    out.innerHTML = '<p class="msg" role="alert">' + esc(message) + '</p>';
  }

  function submit() {
    if (busy) return;
    var msg = box.value.trim();
    if (msg.length < 3) {
      fail('Tell the stylist what you need, for example: "Interview next week, budget ₹10,000, I like navy."');
      box.focus();
      return;
    }
    busy = true;
    send.disabled = true;
    send.textContent = 'Styling...';
    out.innerHTML = '<p class="msg">The stylist is thinking. This takes a few seconds...</p>';
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 15000);
    fetch('/.netlify/functions/stylist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg }),
      signal: ctl.signal
    })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) { var e = new Error(j.error || 'bad response'); e.shown = r.status === 400 || r.status === 429; throw e; }
          return j;
        });
      })
      .then(show)
      .catch(function (e) {
        fail(e && e.shown ? e.message : 'The stylist is unavailable right now. Check your connection and try again in a moment, or open Suits from the menu.');
      })
      .finally(function () {
        clearTimeout(timer);
        busy = false;
        send.disabled = false;
        send.textContent = 'Send';
      });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  if (count) box.addEventListener('input', function () { count.textContent = box.value.length + '/300'; });

  // open the full suit guide
  out.addEventListener('click', function (e) {
    var op = e.target.closest && e.target.closest('[data-open]');
    if (op) openSuit(op.dataset.open);
  });
  // a picture that fails to load becomes a name-only card
  out.addEventListener('error', function (e) {
    var im = e.target, t = im && im.closest && im.closest('.tile');
    if (im && im.tagName === 'IMG' && t) { t.classList.add('no-img'); im.remove(); }
  }, true);
})();