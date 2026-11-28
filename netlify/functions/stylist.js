// netlify/functions/stylist.js
const OUTFITS = require('../../data/outfits.json');
const ITEMS = require('../../data/items.json');

const MODEL = 'openai/gpt-oss-20b'; // change here if Groq retires it
const OCCASIONS = ['interview', 'office', 'wedding', 'date', 'party'];
const COLORS = ['any', 'black', 'charcoal', 'gray', 'navy', 'blue', 'olive', 'green', 'burgundy', 'brown', 'cream', 'tan'];

const isPocket = (i) => i.id.startsWith('pocket-');
const RULES = {
  shirt: (i) => i.category === 'shirt',
  tie: (i) => i.category === 'tie',
  pocket: isPocket,
  shoes: (i) => i.category === 'shoes',
  belt: (i) => i.category === 'belt',
  watch: (i) => i.category === 'watch',
  pants: (i) => i.category === 'pants',
  sweater: (i) => i.category === 'sweater',
  blazer: (i) => i.category === 'blazer',
  outerwear: (i) => i.category === 'outerwear',
  accessory: (i) => i.category === 'accessory' && !isPocket(i),
};
const MODE_KEYS = {
  suit: ['shirt', 'tie', 'pocket', 'shoes', 'belt', 'watch'],
  separates: ['shirt', 'sweater', 'blazer', 'pants', 'shoes', 'belt', 'watch', 'outerwear', 'accessory'],
};
const SYSTEM = 'You are a menswear stylist. Build one outfit using ONLY the ids you are given. Never invent an id. '
  + 'Reply with JSON only: {"mode":"suit" or "separates","suitId":"<suit id, only for mode suit>","reason":"<two sentences at most>","pieces":{"shirt":"<id>","tie":"<id>","pocket":"<id>","shoes":"<id>","belt":"<id>","watch":"<id>"}}. '
  + 'For mode suit use the keys shirt, tie, pocket, shoes, belt, watch. '
  + 'For mode separates (no suit) use the keys shirt, sweater, blazer, pants, shoes, belt, watch, outerwear, accessory, and leave out any you do not need. '
  + 'Interviews, offices and weddings need mode suit. Dates and parties can be either. '
  + 'Match the occasion first, then the colour preference. Keep colours harmonious: shoes and belt in the same colour family, tie and pocket square that complement the suit. '
  + 'Be practical and confident, no hype. If your pick differs from what was asked (for example the colour), say how.';

const reply = (status, body) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const bandsFor = (budget) => (budget <= 8000 ? ['budget'] : budget <= 20000 ? ['budget', 'mid'] : ['budget', 'mid', 'premium']);

function closest(list, occasion, color) {
  let best = list[0], top = -1;
  list.forEach((o) => {
    const score = (o.occasions.includes(occasion) ? 3 : 0) + (color !== 'any' && o.colors.includes(color) ? 2 : 0);
    if (score > top) { top = score; best = o; }
  });
  return best;
}

// keep only pieces whose id exists and belongs to the right slot
function validPieces(mode, raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  MODE_KEYS[mode].forEach((k) => {
    const item = ITEMS.find((i) => i.id === raw[k]);
    if (item && RULES[k](item)) out[k] = item.id;
  });
  return out;
}

function catalogFor() {
  const slim = (i) => ({ id: i.id, name: i.name, colours: i.colors, formality: i.formality });
  const keys = ['shirt', 'tie', 'pocket', 'shoes', 'belt', 'watch', 'pants', 'sweater', 'blazer', 'outerwear', 'accessory'];
  const out = {};
  keys.forEach((k) => { out[k] = ITEMS.filter(RULES[k]).map(slim); });
  return out;
}

async function askGroq(key, candidates, occasion, budget, color) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal: ctl.signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        max_completion_tokens: 1500,
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: JSON.stringify({
            occasion, budgetInr: budget, colourPreference: color,
            suits: candidates.map((o) => ({ id: o.id, name: o.name, colours: o.colors, occasions: o.occasions })),
            items: catalogFor(),
          }) },
        ],
      }),
    });
    if (!res.ok) throw new Error('Groq status ' + res.status);
    const data = await res.json();
    return data.choices[0].message.content;
  } finally {
    clearTimeout(timer);
  }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!event.body || event.body.length > 500) return reply(400, { error: 'Invalid request.' });

  let input;
  try { input = JSON.parse(event.body); } catch (e) { return reply(400, { error: 'Invalid request.' }); }
  const occasion = input.occasion, color = input.colorPref, budget = Number(input.budget);
  if (!OCCASIONS.includes(occasion) || !COLORS.includes(color) || !Number.isFinite(budget) || budget < 1000 || budget > 200000) {
    return reply(400, { error: 'Please choose an occasion, a budget and a colour.' });
  }

  const candidates = OUTFITS.filter((o) => bandsFor(budget).includes(o.priceBand));
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    console.error('GROQ_API_KEY is not set');
    return reply(502, { error: 'The stylist is unavailable right now.' });
  }

  let text;
  try {
    text = await askGroq(key, candidates, occasion, budget, color);
  } catch (e) {
    console.error('Groq call failed:', e.message);
    return reply(502, { error: 'The stylist is unavailable right now.' });
  }

  try {
    const pick = JSON.parse((String(text).match(/\{[\s\S]*\}/) || [''])[0]);
    const reason = typeof pick.reason === 'string' ? pick.reason.trim().slice(0, 300) : '';
    const mode = pick.mode === 'separates' ? 'separates' : 'suit';
    const pieces = validPieces(mode, pick.pieces);
    if (reason && mode === 'suit') {
      const suit = candidates.find((o) => o.id === pick.suitId);
      if (suit) return reply(200, { mode, outfitId: suit.id, reason, pieces, fallback: false });
    }
    if (reason && mode === 'separates' && Object.keys(pieces).length >= 3) {
      return reply(200, { mode, outfitId: null, reason, pieces, fallback: false });
    }
  } catch (e) { /* unusable model output: fall through to the fallback */ }

  const fb = closest(candidates, occasion, color);
  return reply(200, { mode: 'suit', outfitId: fb.id, reason: 'Closest match from our guides for your occasion and budget.', pieces: {}, fallback: true });
};