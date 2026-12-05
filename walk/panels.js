// Content panels: suits, stylist, accessories, iron & info, saved looks, window.
// The stylist uses the same backend as the main site: POST /.netlify/functions/stylist
import { IRON_ITEMS, IRON_GENERAL, HEAT } from './ironing.js';

const API = '/.netlify/functions/stylist';
let OUTFITS = null, ITEMS = null, loading = null;
function loadData() {
  if (!loading) {
    loading = Promise.all([fetch('../data/outfits.json').then((r) => r.json()), fetch('../data/items.json').then((r) => r.json())])
      .then(([o, i]) => { OUTFITS = o; ITEMS = i; }).catch((e) => { loading = null; throw e; });
  }
  return loading;
}
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c); });
  return e;
}
const isPocket = (i) => String(i.id).startsWith('pocket-');
const RULES = {
  shirt: (i) => i.category === 'shirt', tie: (i) => i.category === 'tie', pocket: isPocket,
  shoes: (i) => i.category === 'shoes', belt: (i) => i.category === 'belt', watch: (i) => i.category === 'watch',
  pants: (i) => i.category === 'pants', sweater: (i) => i.category === 'sweater', blazer: (i) => i.category === 'blazer',
  outerwear: (i) => i.category === 'outerwear', accessory: (i) => i.category === 'accessory' && !isPocket(i),
};
const img = (src, alt) => h('img', { src: '../' + src, alt, loading: 'lazy', width: 120, height: 120 });
const slim = (p) => ({ slot: p.slot, id: p.id, name: p.name });
const loadError = (what) => h('p', { class: 'error' }, 'Could not load ' + what + '. Check your connection and reopen this panel.');

// ---------- saved looks (stored in this browser only) ----------
const LOOKS_KEY = 'gw_walk_looks', MAX_LOOKS = 12;
function readLooks() { try { const a = JSON.parse(localStorage.getItem(LOOKS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function writeLooks(a) { try { localStorage.setItem(LOOKS_KEY, JSON.stringify(a.slice(0, MAX_LOOKS))); return true; } catch (e) { return false; } }
function restore(l) {   // rebuild a saved look from the catalog, so edited or corrupt storage can never inject anything
  if (!l || typeof l !== 'object') return null;
  const fix = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 9).map((p) => {
    if (!p || typeof p.slot !== 'string' || !RULES[p.slot]) return null;
    const it = p.id && ITEMS.find((i) => i.id === p.id);
    if (it) return { slot: p.slot, id: it.id, name: it.name, image: it.image || null };
    const name = typeof p.name === 'string' ? p.name.slice(0, 40) : '';
    return name ? { slot: p.slot, id: null, name, image: null } : null;
  }).filter(Boolean);
  const o = l.suit && OUTFITS.find((x) => x.id === l.suit.outfitId);
  const suit = o ? { outfitId: o.id, reason: String(l.suit.reason || '').slice(0, 300), pieces: fix(l.suit.pieces) } : null;
  const alt = l.alternative && Array.isArray(l.alternative.pieces) && l.alternative.pieces.length ? { title: String(l.alternative.title || 'Without a suit').slice(0, 40), reason: String(l.alternative.reason || '').slice(0, 300), pieces: fix(l.alternative.pieces) } : null;
  if (!suit && !alt) return null;
  return { id: String(l.id || '').slice(0, 40), savedAt: +l.savedAt || 0, message: String(l.message || '').slice(0, 300), suit, alternative: alt };
}
function describe(suit, alt) {
  const lines = [];
  if (suit) { const o = OUTFITS && OUTFITS.find((x) => x.id === suit.outfitId); lines.push((o ? o.name : 'Suit look') + ': ' + suit.pieces.map((p) => p.name).join(', ')); }
  if (alt) lines.push((alt.title || 'Without a suit') + ': ' + alt.pieces.map((p) => p.name).join(', '));
  return "My Gentleman's Wardrobe look\n" + lines.join('\n') + '\n' + location.origin + '/walk/';
}
async function shareText(t) {
  try { if (navigator.share) { await navigator.share({ title: "Gentleman's Wardrobe", text: t }); return; } await navigator.clipboard.writeText(t); toast('Look copied. Paste it anywhere to share.'); }
  catch (e) { if (e && e.name === 'AbortError') return; toast('Could not share. Select and copy the look manually.'); }
}

// ---------- suits ----------
function suitsPanel(body) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading suits…'));
  loadData().then(() => grid(), () => body.replaceChildren(loadError('the suits')));
  function grid() {
    body.replaceChildren(h('p', { class: 'lead' }, 'Tap a suit to see the full look.'),
      h('div', { class: 'grid' }, OUTFITS.map((o) => h('button', { class: 'card', type: 'button', onclick: () => detail(o) }, img(o.image, o.alt), h('span', { class: 'card-name' }, o.name), h('span', { class: 'badge' }, o.badge)))));
  }
  function detail(o) {
    body.replaceChildren(h('button', { class: 'link-btn', type: 'button', onclick: grid }, '← All suits'),
      h('h3', {}, o.name), h('img', { class: 'hero', src: '../' + o.image, alt: o.alt }), h('p', {}, o.desc),
      h('ul', { class: 'detail' }, o.details.map((d) => h('li', {}, h('strong', {}, d.type + ': '), d.val, ' — ', d.tip))),
      h('blockquote', {}, o.quote), h('p', { class: 'status' }, 'Good for: ' + o.occasions.join(', ')));
    body.scrollTop = 0;
  }
}

// ---------- stylist ----------
function stylistPanel(body, api) {
  let last = null, lastMsg = '', busy = false;
  const input = h('input', { id: 'q', type: 'text', maxlength: '300', autocomplete: 'off', placeholder: 'e.g. Interview next week, navy, mid budget' });
  const send = h('button', { class: 'btn', type: 'submit' }, 'Send');
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const out = h('div', { class: 'looks' });
  const saveBtn = h('button', { class: 'btn', type: 'button', onclick: save }, 'Save this look');
  const tools = h('div', { class: 'row tools', hidden: true },
    saveBtn, h('button', { class: 'btn ghost', type: 'button', onclick: () => shareText(describe(last.suit, last.alternative)) }, 'Share this look'),
    h('button', { class: 'link-btn', type: 'button', onclick: reset }, 'Start over'));
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); ask(input.value); } },
    h('label', { for: 'q' }, 'What do you need to wear?'), h('div', { class: 'row' }, input, send));
  body.replaceChildren(form, status, out, tools);
  loadData().catch(() => { status.textContent = 'Swap needs the catalog, which did not load. You can still ask for a look.'; status.className = 'error'; });
  setTimeout(() => input.focus(), 50);

  async function ask(raw) {
    const message = raw.trim();
    if (busy) return;
    if (message.length < 3) { status.className = 'error'; status.textContent = 'Add a little more detail, for example the occasion and your budget.'; return; }
    busy = true; send.disabled = true; status.className = 'status'; status.textContent = 'Styling your look…';
    const previous = last ? { message: lastMsg, suit: last.suit ? { outfitId: last.suit.outfitId, pieces: last.suit.pieces.map(slim) } : null, alternative: last.alternative ? { title: last.alternative.title, pieces: last.alternative.pieces.map(slim) } : null } : undefined;
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, previous }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      if (data.offTopic) { status.className = 'error'; status.textContent = 'I can only help with clothing and style. Try asking about an occasion, a colour or a budget.'; return; }
      if (data.couldNot) { status.className = 'error'; status.textContent = 'I could not change that look. Try rephrasing, for example "a darker suit".'; return; }
      last = data; lastMsg = message; input.value = ''; input.placeholder = 'Follow up, e.g. make it cheaper';
      status.className = 'status'; status.textContent = data.fallback ? 'The AI answer was not usable, so this is the closest suit from our guides.' : '';
      saveBtn.disabled = false; saveBtn.textContent = 'Save this look';
      render(); tools.hidden = false;
    } catch (e) { status.className = 'error'; status.textContent = e.message || 'Could not reach the stylist. Check your connection and try again.'; }
    finally { busy = false; send.disabled = false; }
  }
  function render() {
    out.replaceChildren();
    if (last.suit) {
      const o = OUTFITS && OUTFITS.find((x) => x.id === last.suit.outfitId);
      out.append(look(o ? o.name : 'Suit look', last.suit.reason, last.suit.pieces, o));
    }
    if (last.alternative) out.append(look(last.alternative.title || 'Without a suit', last.alternative.reason, last.alternative.pieces));
  }
  function look(title, reason, pieces, outfit) {
    return h('section', { class: 'look' }, h('h3', {}, title), outfit ? h('img', { class: 'hero', src: '../' + outfit.image, alt: outfit.alt }) : null,
      reason ? h('p', {}, reason) : null,
      h('div', { class: 'pieces' }, pieces.map((p) => h('div', { class: 'piece' },
        p.image ? img(p.image, p.name) : h('div', { class: 'noimg' }, p.slot),
        h('span', { class: 'piece-name' }, p.name), h('span', { class: 'piece-slot' }, p.slot),
        ITEMS ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => { swap(p); render(); saveBtn.disabled = false; saveBtn.textContent = 'Save this look'; } }, 'Swap') : null))));
  }
  function swap(p) {   // instant, from the catalog, no AI call
    const pool = ITEMS.filter((i) => RULES[p.slot] && RULES[p.slot](i));
    if (!pool.length) return;
    const at = pool.findIndex((i) => i.id === p.id), n = pool[(at + 1) % pool.length];
    p.id = n.id; p.name = n.name; p.image = n.image || null;
  }
  function save() {
    if (!last) return;
    const entry = { id: 'l' + Date.now().toString(36), savedAt: Date.now(), message: lastMsg,
      suit: last.suit ? { outfitId: last.suit.outfitId, reason: last.suit.reason, pieces: last.suit.pieces.map(slim) } : null,
      alternative: last.alternative ? { title: last.alternative.title, reason: last.alternative.reason, pieces: last.alternative.pieces.map(slim) } : null };
    const all = readLooks(), sig = (l) => JSON.stringify([l.suit, l.alternative]);
    if (all[0] && sig(all[0]) === sig(entry)) { toast('This look is already saved.'); return; }
    all.unshift(entry);
    if (!writeLooks(all)) { toast('Could not save. Your browser may be blocking storage.'); return; }
    saveBtn.disabled = true; saveBtn.textContent = 'Saved ✓';
    toast(all.length > MAX_LOOKS ? 'Saved. The oldest look was removed to make room.' : 'Look saved. Find it under Saved looks.');
    api.refreshLooks();
  }
  function reset() { last = null; lastMsg = ''; out.replaceChildren(); tools.hidden = true; status.textContent = ''; input.placeholder = 'e.g. Interview next week, navy, mid budget'; input.focus(); }
}

// ---------- accessories drawer ----------
function accessoriesPanel(body, api) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading accessories…'));
  loadData().then(() => {
    const groups = [['Watches', RULES.watch], ['Belts', RULES.belt], ['Ties', RULES.tie], ['Pocket squares', RULES.pocket], ['Other accessories', RULES.accessory]];
    body.replaceChildren(h('p', { class: 'lead' }, 'Everything the stylist can add to a look.'),
      ...groups.flatMap(([title, rule]) => {
        const list = ITEMS.filter(rule); if (!list.length) return [];
        return [h('h3', {}, title), h('div', { class: 'grid' }, list.map((i) => h('div', { class: 'card static' }, img(i.image, i.name), h('span', { class: 'card-name' }, i.name), h('span', { class: 'badge' }, i.formality))))];
      }),
      h('div', { class: 'row tools' }, h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist to match these')));
  }, () => body.replaceChildren(loadError('the accessories')));
}

// ---------- saved looks ----------
function looksPanel(body, api) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading your looks…'));
  loadData().then(render, () => body.replaceChildren(loadError('your looks')));
  function render() {
    const looks = readLooks().map(restore).filter(Boolean);
    if (!looks.length) {
      body.replaceChildren(h('p', { class: 'lead' }, 'No saved looks yet.'),
        h('p', {}, 'Ask the stylist for an outfit, then tap "Save this look". Saved looks stay on this device only.'),
        h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist'));
      return;
    }
    body.replaceChildren(h('p', { class: 'lead' }, looks.length + (looks.length === 1 ? ' saved look' : ' saved looks') + ' (up to ' + MAX_LOOKS + ', stored on this device)'), ...looks.map(card));
  }
  function card(l) {
    const o = l.suit && OUTFITS.find((x) => x.id === l.suit.outfitId);
    const date = l.savedAt ? new Date(l.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
    const all = [...(l.suit ? l.suit.pieces : []), ...(l.alternative ? l.alternative.pieces : [])];
    const remove = h('button', { class: 'btn ghost small danger', type: 'button' }, 'Remove');
    let armed = null;
    remove.addEventListener('click', () => {
      if (!armed) { remove.textContent = 'Tap again to remove'; armed = setTimeout(() => { armed = null; remove.textContent = 'Remove'; }, 4000); return; }
      clearTimeout(armed); writeLooks(readLooks().filter((x) => x.id !== l.id)); api.refreshLooks(); render();
    });
    return h('article', { class: 'look saved' },
      h('h3', {}, (o ? o.name : l.alternative.title) + (date ? ' · ' + date : '')),
      o ? h('img', { class: 'hero', src: '../' + o.image, alt: o.alt }) : null,
      l.message ? h('p', { class: 'status' }, 'You asked: ' + l.message) : null,
      l.suit && l.suit.reason ? h('p', {}, l.suit.reason) : null,
      l.alternative ? h('p', {}, h('strong', {}, l.alternative.title + ': '), l.alternative.pieces.map((p) => p.name).join(', ')) : null,
      h('div', { class: 'thumbs' }, all.filter((p) => p.image).slice(0, 9).map((p) => img(p.image, p.name))),
      h('div', { class: 'row tools' }, h('button', { class: 'btn ghost small', type: 'button', onclick: () => shareText(describe(l.suit, l.alternative)) }, 'Share'), remove));
  }
}

// ---------- iron & info ----------
function ironPanel(body, api) {
  const tabs = [['guide', 'Iron guide'], ['reviews', 'Reviews'], ['faq', 'FAQ'], ['terms', 'Terms'], ['privacy', 'Privacy']];
  const bar = h('div', { class: 'row tabs', role: 'tablist' }), view = h('div', { class: 'tabview' });
  body.replaceChildren(bar, view);
  const views = { guide: ironGuide, reviews: reviewsView, faq: faqView, terms: (v) => legalView(v, 'terms'), privacy: (v) => legalView(v, 'privacy') };
  function show(k) { [...bar.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === k))); view.replaceChildren(); views[k](view, api); }
  tabs.forEach(([k, label]) => bar.append(h('button', { class: 'btn ghost small', type: 'button', role: 'tab', 'data-t': k, onclick: () => show(k) }, label)));
  show('guide');
}
function ironGuide(view) {
  const result = h('div', { 'aria-live': 'polite' }, h('p', { class: 'status' }, 'Pick an item above to see the heat setting and the steps. Always check the care label first.'));
  const buttons = [];
  const chip = (it) => { const b = h('button', { class: 'chip2', type: 'button', 'aria-pressed': 'false', onclick: () => choose(it) }, it.label); buttons.push([it, b]); return b; };
  function choose(it) {
    buttons.forEach(([x, b]) => b.setAttribute('aria-pressed', String(x === it)));
    const H = HEAT[it.heat];
    result.replaceChildren(h('section', { class: 'look' }, h('h3', {}, it.label),
      h('p', { class: 'heat' }, h('strong', {}, H.temp ? H.label + ' heat' : 'Do not iron'), H.temp ? '  ·  ' + '●'.repeat(H.dots) + '  ·  ' + H.temp : ''),
      h('p', {}, 'Steam: ' + it.steam), h('p', {}, 'Pressing cloth: ' + (it.cloth ? 'yes, use a clean cotton cloth.' : 'not needed.')),
      h('h4', {}, 'Steps'), h('ol', {}, it.steps.map((s) => h('li', {}, s))),
      ...(it.avoid.length ? [h('h4', {}, 'Avoid'), h('ul', {}, it.avoid.map((s) => h('li', {}, s)))] : []),
      it.tip ? h('p', { class: 'lead' }, 'Tip: ' + it.tip) : null));
  }
  view.replaceChildren(
    h('p', { class: 'lead', id: 'iron-q' }, 'What do you want to iron?'),
    h('div', { class: 'chips', role: 'group', 'aria-labelledby': 'iron-q' }, IRON_ITEMS.filter((i) => i.group === 'main').map(chip)),
    h('details', {}, h('summary', {}, 'More items'), h('div', { class: 'chips' }, IRON_ITEMS.filter((i) => i.group !== 'main').map(chip))),
    result,
    h('details', {}, h('summary', {}, 'How to read the iron dots on a care label'),
      h('ul', {}, h('li', {}, '●●● High (about 200 °C / 390 °F): cotton, linen, denim.'), h('li', {}, '●● Medium (about 150 °C / 300 °F): wool and many blends.'), h('li', {}, '● Low (about 110 °C / 230 °F): silk, polyester, nylon.'), h('li', {}, 'Crossed-out iron: do not iron.'))),
    h('h3', {}, 'Before you start'), h('ul', {}, IRON_GENERAL.map((s) => h('li', {}, s))),
    h('p', { class: 'status' }, 'This is general guidance. Your garment label always comes first.'));
}
const FAQ = [
  ['How does the AI stylist work?', 'You type what you need, such as the occasion, budget and colours. An AI model suggests a look with a suit, one without, or both, using our suit guides and clothing catalog.'],
  ['Does it use my photos or personal details?', "No photos. The stylist only receives the text you type, so please don't include your name, phone number or other personal details."],
  ['Can the AI get it wrong?', "Sometimes. If the AI gives an answer we don't recognise, we pick the closest suit from our own guides and tell you so."],
  ['Is it free?', 'Yes, completely free. Some shopping links are affiliate links, which may earn us a small commission at no cost to you.'],
  ['Where are my reviews and saved looks stored?', "In your own browser only, so other visitors can't see them."],
];
function faqView(view) { view.replaceChildren(h('h3', {}, 'FAQ'), ...FAQ.map(([q, a]) => h('details', {}, h('summary', {}, q), h('p', {}, a)))); }
function reviewsView(view) {
  let reviews = []; try { reviews = JSON.parse(localStorage.getItem('gw_reviews') || '[]'); if (!Array.isArray(reviews)) reviews = []; } catch (e) { reviews = []; }
  const avg = reviews.length ? reviews.reduce((a, r) => a + (+r.stars || 0), 0) / reviews.length : 0;
  view.replaceChildren(h('h3', {}, 'Reviews'),
    reviews.length ? h('p', { class: 'lead' }, avg.toFixed(1) + ' / 5 from ' + reviews.length + (reviews.length > 1 ? ' reviews' : ' review')) : h('p', { class: 'lead' }, 'No reviews yet. Leave the first one on the main site, then it will show up here.'),
    h('div', {}, reviews.slice(0, 20).map((r) => h('div', { class: 'review' }, h('strong', {}, String(r.name || 'Anonymous Gentleman').slice(0, 60)), h('span', { class: 'stars' }, '★'.repeat(Math.max(0, Math.min(5, +r.stars || 0)))), h('p', {}, String(r.text || '').slice(0, 500))))),
    h('a', { class: 'btn ghost', href: '../' }, 'Write a review on the main site'));
}
let legalDoc = null;   // the real Terms and Privacy text is read from the main site, so it never goes out of date
function loadLegal() {
  if (!legalDoc) legalDoc = fetch('../index.html').then((r) => { if (!r.ok) throw new Error('x'); return r.text(); }).then((t) => new DOMParser().parseFromString(t, 'text/html')).catch((e) => { legalDoc = null; throw e; });
  return legalDoc;
}
function legalView(view, which) {
  view.replaceChildren(h('p', { class: 'status' }, 'Loading…'));
  loadLegal().then((doc) => {
    const n = doc.querySelector('#page-' + which + ' .legal'); if (!n) throw new Error('missing');
    const box = h('div', { class: 'legal' }); box.innerHTML = n.innerHTML; view.replaceChildren(box);
  }).catch(() => view.replaceChildren(h('p', { class: 'error' }, 'Could not load this page. Open it from the main site footer instead.'), h('a', { class: 'btn ghost', href: '../' }, 'Go to the main site')));
}

// ---------- window ----------
function windowPanel(body, api) {
  body.replaceChildren(h('p', { class: 'lead' }, 'Take a moment. The wardrobe is yours to explore.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist'), h('button', { class: 'btn ghost', type: 'button', onclick: () => api.goTo('suits') }, 'See the suits')),
    h('p', { class: 'status' }, 'Prefer the plain version? '), h('a', { href: '../' }, 'Go to the main site'));
}

// ---------- shell ----------
const TITLES = { suits: 'The suit rail', style: 'Ask the stylist', accessories: 'Accessories drawer', iron: 'Iron & Info', looks: 'Saved looks', window: 'The view outside' };
const BUILD = { suits: suitsPanel, style: stylistPanel, accessories: accessoriesPanel, iron: ironPanel, looks: looksPanel, window: windowPanel };
let toastTimer;
export function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }

export function initPanels({ onOpen, onClose, goTo, onLooksChanged }) {
  const root = document.getElementById('panel'), body = document.getElementById('panel-body'), title = document.getElementById('panel-title'), closeBtn = document.getElementById('panel-close');
  let isOpen = false, opener = null;
  async function refreshLooks() {   // paints the saved-looks board in the room with each saved suit's colour
    try {
      await loadData();
      const colors = readLooks().map(restore).filter(Boolean).map((l) => { const o = l.suit && OUTFITS.find((x) => x.id === l.suit.outfitId); return o ? o.swatch : '#c9b38a'; });
      onLooksChanged && onLooksChanged(colors);
    } catch (e) { /* the board simply stays empty */ }
  }
  const api = { goTo, refreshLooks };
  function open(id) {
    title.textContent = TITLES[id] || ''; BUILD[id](body, api); body.scrollTop = 0;
    root.hidden = false; isOpen = true; opener = document.activeElement; closeBtn.focus(); onOpen && onOpen(id);
  }
  function close() { if (!isOpen) return; root.hidden = true; isOpen = false; body.replaceChildren(); if (opener && opener.focus) opener.focus(); onClose && onClose(); }
  closeBtn.addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return { open, close, isOpen: () => isOpen, refreshLooks };
}