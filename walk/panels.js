// Content panels: suits, stylist, accessories, iron & info, saved looks, window.
// The stylist uses the same backend as the main site: POST /.netlify/functions/stylist
import { IRON_ITEMS, IRON_GENERAL, HEAT } from './ironing.js';

const API = '/.netlify/functions/stylist';
let OUTFITS = null, ITEMS = null, loading = null;
function loadData() {
  if (!loading) {
    loading = Promise.all([
      fetch('../data/outfits.json').then((r) => { if (!r.ok) throw new Error('outfits'); return r.json(); }),
      fetch('../data/items.json').then((r) => { if (!r.ok) throw new Error('items'); return r.json(); })
    ]).then(([o, i]) => { OUTFITS = o; ITEMS = i; }).catch((e) => { loading = null; throw e; });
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
const hasRule = (slot) => typeof slot === 'string' && Object.prototype.hasOwnProperty.call(RULES, slot);
const safeImgPath = (src) => (typeof src === 'string' && /^images\/[a-z0-9._-]+\.(webp|png|jpg|jpeg)$/i.test(src) ? src : null);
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
    if (!p || !hasRule(p.slot)) return null;
    const it = typeof p.id === 'string' && ITEMS ? ITEMS.find((i) => i.id === p.id) : null;
    if (it && RULES[p.slot](it)) return { slot: p.slot, id: it.id, name: it.name, image: safeImgPath(it.image) };
    const name = typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
    return name ? { slot: p.slot, id: null, name, image: null } : null;
  }).filter(Boolean);
  const o = l.suit && typeof l.suit === 'object' && OUTFITS ? OUTFITS.find((x) => x.id === l.suit.outfitId) : null;
  const suit = o ? { outfitId: o.id, reason: typeof l.suit.reason === 'string' ? l.suit.reason.slice(0, 300) : '', pieces: fix(l.suit.pieces) } : null;
  const altPieces = l.alternative && typeof l.alternative === 'object' ? fix(l.alternative.pieces) : [];
  const alt = altPieces.length ? { title: typeof l.alternative.title === 'string' && l.alternative.title.trim() ? l.alternative.title.trim().slice(0, 40) : 'Without a suit', reason: typeof l.alternative.reason === 'string' ? l.alternative.reason.slice(0, 300) : '', pieces: altPieces } : null;
  if (!suit && !alt) return null;
  const savedAt = Number.isFinite(+l.savedAt) && +l.savedAt > 0 ? +l.savedAt : 0;
  return { id: typeof l.id === 'string' ? l.id.slice(0, 40) : '', savedAt, message: typeof l.message === 'string' ? l.message.slice(0, 300) : '', suit, alternative: alt };
}
function describe(suit, alt) {
  const lines = [];
  if (suit) { const o = OUTFITS && OUTFITS.find((x) => x.id === suit.outfitId); lines.push((o ? o.name : 'Suit look') + ': ' + (suit.pieces || []).map((p) => p.name).join(', ')); }
  if (alt) lines.push((alt.title || 'Without a suit') + ': ' + (alt.pieces || []).map((p) => p.name).join(', '));
  return "My Gentleman's Wardrobe look\n" + lines.join('\n') + '\n' + location.origin + '/walk/';
}
async function shareText(t) {
  try { if (navigator.share) { await navigator.share({ title: "Gentleman's Wardrobe", text: t }); return; } await navigator.clipboard.writeText(t); toast('Look copied. Paste it anywhere to share.'); }
  catch (e) { if (e && e.name === 'AbortError') return; toast('Could not share. Select and copy the look manually.'); }
}

// ---------- suits ----------
function suitsPanel(body, api) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading suits…'));
  loadData().then(() => { if (api.isAlive()) grid(); }, () => { if (api.isAlive()) body.replaceChildren(loadError('the suits')); });
  function grid(focusId) {
    const cards = new Map();
    body.replaceChildren(h('p', { class: 'lead' }, 'Tap a suit to see the full look.'),
      h('div', { class: 'grid' }, OUTFITS.map((o) => {
        const card = h('button', { class: 'card', type: 'button', onclick: () => detail(o) }, img(o.image, o.alt), h('span', { class: 'card-name' }, o.name), h('span', { class: 'badge' }, o.badge));
        cards.set(o.id, card);
        return card;
      })));
    if (focusId && cards.has(focusId)) cards.get(focusId).focus();
  }
  function detail(o) {
    const back = h('button', { class: 'link-btn', type: 'button', onclick: () => grid(o.id) }, '← All suits');
    body.replaceChildren(back,
      h('h3', {}, o.name), h('img', { class: 'hero', src: '../' + o.image, alt: o.alt }), h('p', {}, o.desc),
      h('ul', { class: 'detail' }, o.details.map((d) => h('li', {}, h('strong', {}, d.type + ': '), d.val, ' — ', d.tip))),
      h('blockquote', {}, o.quote), h('p', { class: 'status' }, 'Good for: ' + o.occasions.join(', ')));
    body.scrollTop = 0;
    back.focus();
  }
}

// ---------- stylist ----------
function stylistPanel(body, api) {
  let last = null, lastMsg = '', busy = false, inflight = null;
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
  loadData().catch(() => { if (api.isAlive()) { status.textContent = 'Swap needs the catalog, which did not load. You can still ask for a look.'; status.className = 'error'; } });
  api.onClose(() => { if (inflight) inflight.abort(); });
  setTimeout(() => { if (api.isAlive() && input.isConnected) input.focus(); }, 50);

  function sanitizePieces(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, 9).map((p) => {
      if (!p || typeof p !== 'object' || !hasRule(p.slot)) return null;
      const it = typeof p.id === 'string' && ITEMS ? ITEMS.find((i) => i.id === p.id) : null;
      if (it && RULES[p.slot](it)) return { slot: p.slot, id: it.id, name: it.name, image: safeImgPath(it.image) };
      const name = typeof p.name === 'string' ? p.name.trim().slice(0, 40) : '';
      if (!name) return null;
      return { slot: p.slot, id: typeof p.id === 'string' ? p.id.slice(0, 40) : null, name, image: safeImgPath(p.image) };
    }).filter(Boolean);
  }

  function sanitizeResponse(data) {
    if (!data || typeof data !== 'object') return null;
    if (data.offTopic === true) return { offTopic: true };
    if (data.couldNot === true) return { couldNot: true };
    let suit = null;
    if (data.suit && typeof data.suit === 'object' && typeof data.suit.outfitId === 'string') {
      const outfit = OUTFITS ? OUTFITS.find((x) => x.id === data.suit.outfitId) : null;
      const pieces = sanitizePieces(data.suit.pieces);
      if (outfit || (!OUTFITS && /^[a-z0-9-]+$/i.test(data.suit.outfitId) && (pieces.length || data.fallback))) {
        suit = {
          outfitId: outfit ? outfit.id : data.suit.outfitId,
          reason: typeof data.suit.reason === 'string' ? data.suit.reason.slice(0, 300) : '',
          pieces,
        };
      }
    }
    let alternative = null;
    if (data.alternative && typeof data.alternative === 'object') {
      const pieces = sanitizePieces(data.alternative.pieces);
      if (pieces.length) {
        alternative = {
          title: typeof data.alternative.title === 'string' && data.alternative.title.trim() ? data.alternative.title.trim().slice(0, 40) : 'Without a suit',
          reason: typeof data.alternative.reason === 'string' ? data.alternative.reason.slice(0, 300) : '',
          pieces,
        };
      }
    }
    if (!suit && !alternative) return null;
    return { suit, alternative, fallback: Boolean(data.fallback) };
  }

  async function ask(raw) {
    const message = raw.trim();
    if (busy) return;
    if (message.length < 3) { status.className = 'error'; status.textContent = 'Add a little more detail, for example the occasion and your budget.'; return; }
    busy = true; send.disabled = true; status.className = 'status'; status.textContent = 'Styling your look…';
    const previous = last ? { message: lastMsg, suit: last.suit ? { outfitId: last.suit.outfitId, pieces: last.suit.pieces.map(slim) } : null, alternative: last.alternative ? { title: last.alternative.title, pieces: last.alternative.pieces.map(slim) } : null } : undefined;
    const ctl = new AbortController();
    inflight = ctl;
    const timer = setTimeout(() => ctl.abort(), 15000);
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, previous }), signal: ctl.signal });
      const rawJson = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((typeof rawJson.error === 'string' && rawJson.error) || 'Something went wrong. Please try again.');
      await loadData().catch(() => {});
      if (!api.isAlive()) return;
      const data = sanitizeResponse(rawJson);
      if (!data) throw new Error('Could not understand the stylist response. Please try again.');
      if (data.offTopic) { status.className = 'error'; status.textContent = 'I can only help with clothing and style. Try asking about an occasion, a colour or a budget.'; return; }
      if (data.couldNot) { status.className = 'error'; status.textContent = 'I could not change that look. Try rephrasing, for example "a darker suit".'; return; }
      last = data; lastMsg = message; input.value = ''; input.placeholder = 'Follow up, e.g. make it cheaper';
      status.className = 'status'; status.textContent = data.fallback ? 'The AI answer was not usable, so this is the closest suit from our guides.' : '';
      saveBtn.disabled = false; saveBtn.textContent = 'Save this look';
      render(); tools.hidden = false;
    } catch (e) {
      if (!api.isAlive() || (e && e.name === 'AbortError' && !api.isAlive())) return;
      status.className = 'error';
      status.textContent = (e && e.name === 'AbortError') ? 'The stylist took too long to answer. Please try again.' : (e.message || 'Could not reach the stylist. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
      if (inflight === ctl) inflight = null;
      busy = false; send.disabled = false;
    }
  }
  function render(focusTarget) {
    out.replaceChildren();
    let focusEl = null;
    if (last.suit) {
      const o = OUTFITS && OUTFITS.find((x) => x.id === last.suit.outfitId);
      out.append(look(o ? o.name : 'Suit look', last.suit.reason, last.suit.pieces, o));
    }
    if (last.alternative) out.append(look(last.alternative.title || 'Without a suit', last.alternative.reason, last.alternative.pieces));
    if (focusEl && focusEl.isConnected) focusEl.focus();

    function look(title, reason, pieces, outfit) {
      return h('section', { class: 'look' }, h('h3', {}, title), outfit ? h('img', { class: 'hero', src: '../' + outfit.image, alt: outfit.alt }) : null,
        reason ? h('p', {}, reason) : null,
        h('div', { class: 'pieces' }, pieces.map((p) => {
          const btn = ITEMS ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => { swap(p); render(p); saveBtn.disabled = false; saveBtn.textContent = 'Save this look'; } }, 'Swap') : null;
          if (focusTarget && p === focusTarget && btn) focusEl = btn;
          return h('div', { class: 'piece' },
            p.image ? img(p.image, p.name) : h('div', { class: 'noimg' }, p.slot),
            h('span', { class: 'piece-name' }, p.name), h('span', { class: 'piece-slot' }, p.slot),
            btn);
        })));
    }
  }
  function swap(p) {   // instant, from the catalog, no AI call
    const pool = ITEMS.filter((i) => RULES[p.slot] && RULES[p.slot](i));
    if (!pool.length) return;
    const at = pool.findIndex((i) => i.id === p.id), n = pool[(at + 1) % pool.length];
    p.id = n.id; p.name = n.name; p.image = safeImgPath(n.image);
  }
  function save() {
    if (!last) return;
    const entry = { id: 'l' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), savedAt: Date.now(), message: lastMsg,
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
  function reset() { last = null; lastMsg = ''; out.replaceChildren(); tools.hidden = true; status.className = 'status'; status.textContent = ''; saveBtn.disabled = false; saveBtn.textContent = 'Save this look'; input.placeholder = 'e.g. Interview next week, navy, mid budget'; input.focus(); }
}

// ---------- accessories drawer ----------
function accessoriesPanel(body, api) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading accessories…'));
  loadData().then(() => {
    if (!api.isAlive()) return;
    const groups = [['Watches', RULES.watch], ['Belts', RULES.belt], ['Ties', RULES.tie], ['Pocket squares', RULES.pocket], ['Other accessories', RULES.accessory]];
    body.replaceChildren(h('p', { class: 'lead' }, 'Everything the stylist can add to a look.'),
      ...groups.flatMap(([title, rule]) => {
        const list = ITEMS.filter(rule); if (!list.length) return [];
        return [h('h3', {}, title), h('div', { class: 'grid' }, list.map((i) => h('div', { class: 'card static' }, img(i.image, i.name), h('span', { class: 'card-name' }, i.name), h('span', { class: 'badge' }, i.formality))))];
      }),
      h('div', { class: 'row tools' }, h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist to match these')));
  }, () => { if (api.isAlive()) body.replaceChildren(loadError('the accessories')); });
}

// ---------- saved looks ----------
function looksPanel(body, api) {
  body.replaceChildren(h('p', { class: 'status' }, 'Loading your looks…'));
  loadData().then(() => { if (api.isAlive()) render(); }, () => { if (api.isAlive()) body.replaceChildren(loadError('your looks')); });
  function render(focusIdx = -1) {
    const looks = readLooks().map((rawItem, rawIdx) => ({ rawIdx, look: restore(rawItem) })).filter((x) => x.look);
    if (!looks.length) {
      const askBtn = h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist');
      body.replaceChildren(h('p', { class: 'lead' }, 'No saved looks yet.'),
        h('p', {}, 'Ask the stylist for an outfit, then tap "Save this look". Saved looks stay on this device only.'),
        askBtn);
      if (focusIdx >= 0) askBtn.focus();
      return;
    }
    const removeBtns = [];
    body.replaceChildren(h('p', { class: 'lead' }, looks.length + (looks.length === 1 ? ' saved look' : ' saved looks') + ' (up to ' + MAX_LOOKS + ', stored on this device)'), ...looks.map((entry, idx) => card(entry.look, entry.rawIdx, idx, removeBtns)));
    if (focusIdx >= 0 && removeBtns.length) {
      const target = removeBtns[Math.min(focusIdx, removeBtns.length - 1)];
      if (target) target.focus();
    }
  }
  function card(l, rawIdx, idx, removeBtns) {
    const o = l.suit && OUTFITS.find((x) => x.id === l.suit.outfitId);
    const date = l.savedAt ? new Date(l.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
    const all = [...(l.suit ? l.suit.pieces : []), ...(l.alternative ? l.alternative.pieces : [])];
    const remove = h('button', { class: 'btn ghost small danger', type: 'button' }, 'Remove');
    removeBtns.push(remove);
    let armed = null;
    remove.addEventListener('click', () => {
      if (!armed) { remove.textContent = 'Tap again to remove'; armed = setTimeout(() => { armed = null; if (remove.isConnected) remove.textContent = 'Remove'; }, 4000); return; }
      clearTimeout(armed);
      const raw = readLooks();
      const filtered = l.id ? raw.filter((x) => x && x.id !== l.id) : raw.filter((_, i) => i !== rawIdx);
      writeLooks(filtered);
      api.refreshLooks();
      render(idx);
    });
    const heading = o ? o.name : (l.alternative ? l.alternative.title : 'Saved look');
    return h('article', { class: 'look saved' },
      h('h3', {}, heading + (date ? ' · ' + date : '')),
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
  const bar = h('div', { class: 'row tabs', role: 'tablist', 'aria-label': 'Iron and info sections' });
  const view = h('div', { class: 'tabview', role: 'tabpanel', tabindex: '0' });
  body.replaceChildren(bar, view);
  const views = { guide: ironGuide, reviews: reviewsView, faq: faqView, terms: (v, a, ok) => legalView(v, 'terms', ok), privacy: (v, a, ok) => legalView(v, 'privacy', ok) };
  let tabSeq = 0;
  function show(k, focusTab = false) {
    if (!views[k]) return;
    const seq = ++tabSeq;
    let activeBtn = null;
    [...bar.children].forEach((b) => {
      const on = b.dataset.t === k;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) activeBtn = b;
    });
    view.id = 'panel-' + k;
    view.setAttribute('aria-labelledby', 'tab-' + k);
    view.replaceChildren();
    views[k](view, api, () => api.isAlive() && tabSeq === seq);
    if (focusTab && activeBtn) activeBtn.focus();
  }
  tabs.forEach(([k, label]) => bar.append(h('button', {
    class: 'btn ghost small', type: 'button', role: 'tab', id: 'tab-' + k, 'aria-controls': 'panel-' + k,
    'aria-selected': 'false', tabindex: '-1', 'data-t': k, onclick: () => show(k)
  }, label)));
  bar.addEventListener('keydown', (e) => {
    const btns = [...bar.children];
    const idx = btns.indexOf(e.target);
    if (idx === -1) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % btns.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + btns.length) % btns.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = btns.length - 1;
    if (next !== -1) {
      e.preventDefault();
      show(btns[next].dataset.t, true);
    }
  });
  show('guide');
}
function ironGuide(view) {
  const result = h('div', { 'aria-live': 'polite' }, h('p', { class: 'status' }, 'Pick an item above to see the heat setting and the steps. Always check the care label first.'));
  const buttons = [];
  const chip = (it) => { const b = h('button', { class: 'chip2', type: 'button', 'aria-pressed': 'false', onclick: () => choose(it) }, it.label); buttons.push([it, b]); return b; };
  function choose(it) {
    if (!it || typeof it !== 'object') return;
    buttons.forEach(([x, b]) => b.setAttribute('aria-pressed', String(x === it)));
    const H = HEAT[it.heat] || HEAT.none;
    const steps = Array.isArray(it.steps) ? it.steps : [];
    const avoid = Array.isArray(it.avoid) ? it.avoid : [];
    const steam = typeof it.steam === 'string' && it.steam ? it.steam : 'Check the garment care label.';
    const clothText = H.temp ? (it.cloth ? 'yes, use a clean cotton cloth.' : 'not needed.') : 'not applicable (do not iron).';
    result.replaceChildren(h('section', { class: 'look' }, h('h3', {}, String(it.label || 'Garment')),
      h('p', { class: 'heat' }, h('strong', {}, H.temp ? H.label + ' heat' : 'Do not iron'), H.temp ? '  ·  ' + '●'.repeat(H.dots) + '  ·  ' + H.temp : ''),
      h('p', { class: 'status' }, 'Care label first: follow your garment label if it shows a lower setting or crossed-out iron.'),
      h('p', {}, 'Steam: ' + steam), h('p', {}, 'Pressing cloth: ' + clothText),
      steps.length ? h('h4', {}, 'Steps') : null,
      steps.length ? h('ol', {}, steps.map((s) => h('li', {}, s))) : null,
      ...(avoid.length ? [h('h4', {}, 'Avoid'), h('ul', {}, avoid.map((s) => h('li', {}, s)))] : []),
      it.tip ? h('p', { class: 'lead' }, 'Tip: ' + it.tip) : null));
  }
  view.replaceChildren(
    h('p', { class: 'lead', id: 'iron-q' }, 'What do you want to iron?'),
    h('div', { class: 'chips', role: 'group', 'aria-labelledby': 'iron-q' }, IRON_ITEMS.filter((i) => i.group === 'main').map(chip)),
    h('details', {}, h('summary', {}, 'More items'), h('div', { class: 'chips', role: 'group', 'aria-label': 'More items to iron' }, IRON_ITEMS.filter((i) => i.group !== 'main').map(chip))),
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
  let reviews = [];
  try {
    const parsed = JSON.parse(localStorage.getItem('gw_reviews') || '[]');
    if (Array.isArray(parsed)) reviews = parsed.filter((r) => r && typeof r === 'object');
  } catch (e) { reviews = []; }
  const starsOf = (r) => Math.max(0, Math.min(5, Math.round(+r.stars) || 0));
  const avg = reviews.length ? reviews.reduce((a, r) => a + starsOf(r), 0) / reviews.length : 0;
  view.replaceChildren(h('h3', {}, 'Reviews'),
    reviews.length ? h('p', { class: 'lead' }, avg.toFixed(1) + ' / 5 from ' + reviews.length + (reviews.length > 1 ? ' reviews' : ' review')) : h('p', { class: 'lead' }, 'No reviews yet. Leave the first one on the main site, then it will show up here.'),
    h('div', {}, reviews.slice(0, 20).map((r) => h('div', { class: 'review' },
      h('strong', {}, (typeof r.name === 'string' && r.name.trim() ? r.name.trim() : 'Anonymous Gentleman').slice(0, 60)),
      h('span', { class: 'stars' }, '★'.repeat(starsOf(r))),
      h('p', {}, (typeof r.text === 'string' ? r.text : '').slice(0, 500))))),
    h('a', { class: 'btn ghost', href: '../' }, 'Write a review on the main site'));
}
let legalDoc = null;   // the real Terms and Privacy text is read from the main site, so it never goes out of date
function loadLegal() {
  if (!legalDoc) legalDoc = fetch('../index.html').then((r) => { if (!r.ok) throw new Error('x'); return r.text(); }).then((t) => new DOMParser().parseFromString(t, 'text/html')).catch((e) => { legalDoc = null; throw e; });
  return legalDoc;
}
const SAFE_LEGAL_TAGS = new Set(['DIV', 'H2', 'H3', 'P', 'UL', 'OL', 'LI', 'STRONG', 'EM', 'B', 'I', 'BR', 'SPAN']);
function cloneSafeLegal(srcNode) {
  const frag = document.createDocumentFragment();
  for (const child of srcNode.childNodes) {
    if (child.nodeType === 3) {
      frag.append(document.createTextNode(child.textContent));
    } else if (child.nodeType === 1 && SAFE_LEGAL_TAGS.has(child.tagName)) {
      const el = document.createElement(child.tagName.toLowerCase());
      const cls = child.getAttribute('class');
      if (cls) el.className = cls;
      if (child.tagName !== 'BR') el.append(cloneSafeLegal(child));
      frag.append(el);
    }
  }
  return frag;
}
function legalView(view, which, isStillActive) {
  view.replaceChildren(h('p', { class: 'status' }, 'Loading…'));
  loadLegal().then((doc) => {
    if (isStillActive && !isStillActive()) return;
    const n = doc.querySelector('#page-' + which + ' .legal'); if (!n) throw new Error('missing');
    const box = h('div', { class: 'legal' });
    box.append(cloneSafeLegal(n));
    view.replaceChildren(box);
  }).catch(() => {
    if (isStillActive && !isStillActive()) return;
    view.replaceChildren(h('p', { class: 'error' }, 'Could not load this page. Open it from the main site footer instead.'), h('a', { class: 'btn ghost', href: '../' }, 'Go to the main site'));
  });
}

// ---------- window ----------
function windowPanel(body, api) {
  body.replaceChildren(h('p', { class: 'lead' }, 'Take a moment. The wardrobe is yours to explore.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => api.goTo('style') }, 'Ask the stylist'), h('button', { class: 'btn ghost', type: 'button', onclick: () => api.goTo('suits') }, 'See the suits')),
    h('p', { class: 'status' }, 'Prefer the plain version? '), h('a', { class: 'link', href: '../' }, 'Go to the main site'));
}

// ---------- shell ----------
const TITLES = { suits: 'The suit rail', style: 'Ask the stylist', accessories: 'Accessories drawer', iron: 'Iron & Info', looks: 'Saved looks', window: 'The view outside' };
const BUILD = { suits: suitsPanel, style: stylistPanel, accessories: accessoriesPanel, iron: ironPanel, looks: looksPanel, window: windowPanel };
let toastTimer;
export function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600); }

export function initPanels({ onOpen, onClose, goTo, onLooksChanged }) {
  const root = document.getElementById('panel'), body = document.getElementById('panel-body'), title = document.getElementById('panel-title'), closeBtn = document.getElementById('panel-close');
  const bgNodes = ['hud', 'intro', 'act', 'joy'].map((id) => document.getElementById(id)).filter(Boolean);
  let isOpen = false, opener = null, openSeq = 0, closeHooks = [], savedInert = [];
  async function refreshLooks() {   // paints the saved-looks board in the room with each saved suit's colour
    try {
      await loadData();
      const colors = readLooks().map(restore).filter(Boolean).map((l) => { const o = l.suit && OUTFITS.find((x) => x.id === l.suit.outfitId); return o ? o.swatch : '#c9b38a'; });
      onLooksChanged && onLooksChanged(colors);
    } catch (e) { /* the board simply stays empty */ }
  }
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  function getFocusable() {
    return [...root.querySelectorAll(FOCUSABLE)].filter((el) => {
      if (el.closest('[hidden], [inert]')) return false;
      const closedDetails = el.closest('details:not([open])');
      if (closedDetails && el.tagName !== 'SUMMARY') return false;
      return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
  }
  function isVisibleFocusable(el) {
    return !!(el && el !== document.body && el !== document.documentElement && el.isConnected
      && !el.closest('[hidden], [inert]') && el.getClientRects().length > 0 && typeof el.focus === 'function');
  }
  function open(id, customOpener) {
    if (!BUILD[id]) return;
    if (!isOpen) {
      opener = customOpener || document.activeElement;
      savedInert = bgNodes.map((n) => [n, n.inert]);
      bgNodes.forEach((n) => { n.inert = true; });
    }
    closeHooks.forEach((fn) => { try { fn(); } catch (e) {} });
    closeHooks = [];
    const seq = ++openSeq;
    const api = {
      goTo,
      refreshLooks,
      isAlive: () => isOpen && openSeq === seq,
      onClose: (fn) => closeHooks.push(fn),
    };
    title.textContent = TITLES[id] || '';
    root.hidden = false; isOpen = true;
    BUILD[id](body, api);
    body.scrollTop = 0;
    closeBtn.focus();
    onOpen && onOpen(id);
  }
  function close() {
    if (!isOpen) return;
    isOpen = false;
    openSeq++;
    closeHooks.forEach((fn) => { try { fn(); } catch (e) {} });
    closeHooks = [];
    root.hidden = true;
    body.replaceChildren();
    savedInert.forEach(([n, prev]) => { n.inert = prev; });
    savedInert = [];
    onClose && onClose();
    if (isVisibleFocusable(opener)) opener.focus();
    else {
      const fallbackBtn = ['act', 'sound-toggle', 'open-door'].map((id) => document.getElementById(id)).find(isVisibleFocusable)
        || [...document.querySelectorAll('#hud button, #hud a, #fallback a, #fallback button')].find(isVisibleFocusable);
      if (fallbackBtn) fallbackBtn.focus();
    }
    opener = null;
  }
  closeBtn.addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  window.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const list = getFocusable();
      if (!list.length) { e.preventDefault(); return; }
      const first = list[0], last = list[list.length - 1];
      if (!root.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  document.addEventListener('focusin', (e) => {
    if (!isOpen) return;
    if (!root.contains(e.target)) {
      const list = getFocusable();
      if (list.length) list[0].focus();
    }
  });
  return { open, close, isOpen: () => isOpen, refreshLooks };
}