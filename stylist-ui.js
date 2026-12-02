/* Ask the stylist: one text bar, one or two looks, follow-up changes, a Swap button on every item, and sharing.
   Loaded after app.js (uses $, esc, findOutfit, openSuit). */
(function () {
  var form = $('stylist-form'), box = $('f-text'), send = $('f-submit'), out = $('stylist-out'), count = $('f-count'), reset = $('f-reset');
  if (!form || !box || !send || !out) return;

  var label = form.querySelector('label');
  var LABEL0 = label ? label.textContent : '', PH0 = box.placeholder;
  var LABELS = { shirt: 'Shirt', sweater: 'Sweater', blazer: 'Blazer', outerwear: 'Outerwear', pants: 'Pants', tie: 'Tie', pocket: 'Pocket square', shoes: 'Shoes', belt: 'Belt', watch: 'Watch', accessory: 'Accessory' };
  var SK_CARD = '<div class="sk-card"><i class="sk-line w60"></i><i class="sk-line"></i><i class="sk-line"></i><div class="sk-board"><i></i><i></i><i></i></div></div>';
  var busy = false, last = null, lastMessage = '', CATALOG = null;
  // last = the look(s) on screen: { message, suit: {outfitId, pieces} | null, alternative: {title, pieces} | null }

  // the clothing catalog powers the Swap buttons (no AI call needed)
  fetch('data/items.json')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (Array.isArray(d)) CATALOG = d; })
    .catch(function () {});

  function fits(slot, it) {
    var pocket = it.id.indexOf('pocket-') === 0;
    if (slot === 'pocket') return pocket;
    if (slot === 'accessory') return it.category === 'accessory' && !pocket;
    return it.category === slot;
  }

  // items that can replace this piece: same slot, and the same formality where possible
  function poolFor(p, opt) {
    if (!CATALOG) return { pool: [], cur: null };
    var pool = CATALOG.filter(function (it) { return fits(p.slot, it); });
    var cur = p.id ? CATALOG.filter(function (it) { return it.id === p.id; })[0] : null;
    var want = cur ? cur.formality : (opt === 'suit' ? 'formal' : '');
    var same = want ? pool.filter(function (it) { return it.formality === want; }) : [];
    if (same.length >= (cur ? 2 : 1)) pool = same;
    return { pool: pool, cur: cur };
  }

  function canSwap(p, opt) {
    var r = poolFor(p, opt);
    return r.pool.length >= (r.cur ? 2 : 1);
  }

  function nextItem(p, opt) {
    var pool = poolFor(p, opt).pool, at = -1;
    pool.forEach(function (it, i) { if (it.id === p.id) at = i; });
    return pool[(at + 1) % pool.length];
  }

  function tile(p, opt, i) {
    var pic = p.image ? '<img src="' + esc(p.image) + '" alt="' + esc(p.name) + '" width="480" height="720" loading="lazy">' : '';
    var slot = LABELS[p.slot] || p.slot;
    var sw = canSwap(p, opt) ? '<button type="button" class="swap" aria-label="Swap ' + esc(slot.toLowerCase()) + ': ' + esc(p.name) + '">Swap</button>' : '';
    return '<figure class="tile' + (p.image ? '' : ' no-img') + '" data-opt="' + opt + '" data-i="' + i + '">' + pic
      + '<figcaption><b>' + esc(slot) + '</b>' + esc(p.name) + '</figcaption>' + sw + '</figure>';
  }

  function board(pieces, opt) {
    return pieces.length ? '<div class="board">' + pieces.map(function (p, i) { return tile(p, opt, i); }).join('') + '</div>' : '';
  }

  // swap one item for the next one in the catalog, in place
  function swap(btn) {
    var fig = btn.closest('.tile');
    if (!fig || !last) return;
    var opt = fig.dataset.opt, i = +fig.dataset.i;
    var group = opt === 'suit' ? last.suit : last.alternative;
    var p = group && group.pieces[i];
    if (!p) return;
    var nx = nextItem(p, opt);
    if (!nx) return;
    group.pieces[i] = { slot: p.slot, id: nx.id, name: nx.name };
    var tmp = document.createElement('div');
    tmp.innerHTML = tile({ slot: p.slot, id: nx.id, name: nx.name, image: nx.image || null }, opt, i);
    var fresh = tmp.firstChild;
    fresh.classList.add('swapped');
    fig.replaceWith(fresh);
    var nb = fresh.querySelector('.swap');
    if (nb) nb.focus({ preventScroll: true });
  }

  // a message shown above the current look (the look stays on screen)
  function note(text) {
    var n = out.querySelector('.note');
    if (n) n.remove();
    out.insertAdjacentHTML('afterbegin', '<p class="msg note" role="alert">' + esc(text) + '</p>');
  }

  function fail(text) {
    if (last && out.querySelector('.outfit-result')) note(text);
    else out.innerHTML = '<p class="msg" role="alert">' + esc(text) + '</p>';
  }

  function setMode() {
    if (label) label.textContent = last ? 'Want to change something?' : LABEL0;
    box.placeholder = last ? 'e.g. Make it cheaper, or a different colour' : PH0;
    if (reset) reset.hidden = !last;
  }

  function show(j) {
    if (j && j.offTopic) {
      fail('I can only help with outfits. Tell me the occasion, your budget or colours you like, for example: "Night wedding, ₹20,000, burgundy."');
      return;
    }
    if (j && j.couldNot) {
      fail('I could not apply that change. Try different words, for example "a navy tie instead". Your current look is unchanged.');
      return;
    }
    var suit = j && j.suit ? findOutfit(j.suit.outfitId) : null;
    var alt = j && j.alternative;
    if ((j && j.suit && !suit) || (!suit && !alt)) throw new Error('empty result');

    var html = '';
    if (suit) {
      html += '<div class="outfit-result reveal"><p class="tag">With a suit</p><h3>' + esc(suit.name) + '</h3>' + (j.suit.reason ? '<p>' + esc(j.suit.reason) + '</p>' : '')
        + (j.fallback ? '<p class="msg">The AI could not read that request, so this is a safe pick from our guides. For a full look, tell me the occasion, your budget or a colour you like.</p>' : '')
        + '<div class="board-wrap has-suit"><img class="suit-photo" src="' + esc(suit.image) + '" alt="' + esc(suit.alt) + '" width="900" height="900">'
        + board(j.suit.pieces || [], 'suit') + '</div>'
        + '<div class="actions" style="margin-top:1rem"><button type="button" class="btn btn-ghost" data-open="' + esc(suit.id) + '">View full suit guide</button></div></div>';
    }
    if (alt) {
      html += '<div class="outfit-result reveal"><p class="tag">Instead of a suit</p><h3>' + esc(alt.title) + '</h3><p>' + esc(alt.reason) + '</p>'
        + '<div class="board-wrap">' + board(alt.pieces, 'alt') + '</div></div>';
    } else if (suit && j.show === 'both' && !j.fallback) {
      html += '<p class="msg">We could not build a no-suit look this time. Try adding the occasion or a colour you like.</p>';
    }
    if (!j.fallback) html += '<div class="share-row"><button type="button" class="btn btn-ghost" id="share-look">Share this look</button><span class="msg" id="share-msg" role="status"></span></div>';
    out.innerHTML = html;

    // remember what is on screen so the next message (or a swap) changes it
    if (!j.fallback) {
      var keep = function (list) { return (list || []).map(function (p) { return { slot: p.slot, id: p.id || null, name: p.name }; }); };
      last = {
        message: lastMessage,
        suit: j.suit ? { outfitId: j.suit.outfitId, pieces: keep(j.suit.pieces) } : null,
        alternative: alt ? { title: alt.title, pieces: keep(alt.pieces) } : null
      };
      box.value = '';
      if (count) count.textContent = '0/300';
      setMode();
    }
  }

  function submit() {
    if (busy) return;
    var msg = box.value.trim();
    if (msg.length < 3) {
      fail(last
        ? 'Tell me what to change, for example: "make it cheaper" or "a different colour".'
        : 'Tell the stylist what you need, for example: "Interview next week, budget ₹10,000, I like navy."');
      box.focus();
      return;
    }
    busy = true;
    lastMessage = msg;
    send.disabled = true;
    send.textContent = 'Styling...';
    if (last) {
      out.classList.add('busy');
      note('Updating your look...');
    } else {
      out.innerHTML = '<p class="msg">The stylist is thinking. This takes a few seconds...</p><div class="skeleton" aria-hidden="true">' + SK_CARD + SK_CARD + '</div>';
    }
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 15000);
    fetch('/.netlify/functions/stylist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, previous: last || undefined }),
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
        out.classList.remove('busy');
        send.disabled = false;
        send.textContent = 'Send';
      });
  }

  // plain-text summary of what is on screen
  function shareText() {
    var lines = ["My look from Gentleman's Wardrobe"];
    var add = function (p) { lines.push('- ' + (LABELS[p.slot] || p.slot) + ': ' + p.name); };
    if (last.suit) {
      var suit = findOutfit(last.suit.outfitId);
      lines.push('', 'With a suit: ' + (suit ? suit.name : 'Suit'));
      last.suit.pieces.forEach(add);
    }
    if (last.alternative) {
      lines.push('', 'Without a suit: ' + last.alternative.title);
      last.alternative.pieces.forEach(add);
    }
    lines.push('', 'Get yours: ' + location.origin + location.pathname);
    return lines.join('\n');
  }

  function share() {
    if (!last) return;
    var text = shareText();
    function say(t) {
      var m = $('share-msg');
      if (m) { m.textContent = t; setTimeout(function () { if (m.textContent === t) m.textContent = ''; }, 3500); }
    }
    function copy() {
      if (!navigator.clipboard) { say('Copying is not available in this browser.'); return; }
      navigator.clipboard.writeText(text).then(
        function () { say('Copied. Paste it anywhere.'); },
        function () { say('Could not copy. Please try again.'); }
      );
    }
    if (navigator.share) {
      navigator.share({ title: "My look from Gentleman's Wardrobe", text: text })
        .catch(function (e) { if (!e || e.name !== 'AbortError') copy(); });
    } else {
      copy();
    }
  }

  function startOver() {
    last = null;
    box.value = '';
    if (count) count.textContent = '0/300';
    out.innerHTML = '';
    setMode();
    box.focus();
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  if (count) box.addEventListener('input', function () { count.textContent = box.value.length + '/300'; });
  if (reset) reset.addEventListener('click', startOver);

  out.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-open], #share-look, .swap');
    if (!t) return;
    if (t.id === 'share-look') share();
    else if (t.classList.contains('swap')) swap(t);
    else openSuit(t.dataset.open);
  });
  // a picture that fails to load becomes a name-only card
  out.addEventListener('error', function (e) {
    var im = e.target, t = im && im.closest && im.closest('.tile');
    if (im && im.tagName === 'IMG' && t) { t.classList.add('no-img'); im.remove(); }
  }, true);
})();