// Tests for the stylist serverless function. The Groq API is replaced by a mock, so no key or network is needed.
const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GROQ_API_KEY = 'test-key-not-real';
const { handler } = require('../netlify/functions/stylist.js');
const OUTFITS = require('../data/outfits.json');
const ITEMS = require('../data/items.json');

const first = (cat) => ITEMS.find((i) => i.category === cat);
const pocket = ITEMS.find((i) => i.id.startsWith('pocket-'));
let calls = 0, nextAnswer = null, ipCounter = 0;
const realFetch = global.fetch;
function mockGroq(answer) {   // answer: a string the "AI" returns, or an Error to throw
  calls = 0; nextAnswer = answer;
  global.fetch = async () => {
    calls++;
    if (nextAnswer instanceof Error) throw nextAnswer;
    if (nextAnswer === 'HTTP500') return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, json: async () => ({ choices: [{ message: { content: nextAnswer } }] }) };
  };
}
test.after(() => { global.fetch = realFetch; });

const post = (body, ip) => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': ip || '10.0.0.' + (++ipCounter) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const json = (r) => JSON.parse(r.body);
const goodAnswer = (extra = {}) => JSON.stringify({
  show: 'both',
  suit: { suitId: OUTFITS[0].id, reason: 'Navy is a safe choice.', pieces: { shirt: first('shirt').id, tie: first('tie').id, pocket: pocket.id, shoes: first('shoes').id, belt: first('belt').id, watch: first('watch').id } },
  alternative: { title: 'Smart casual', reason: 'Relaxed but sharp.', pieces: { shirt: first('shirt').id, blazer: first('blazer').id, pants: first('pants').id, shoes: first('shoes').id, belt: first('belt').id }, },
  ...extra,
});

test('rejects anything but POST', async () => {
  const r = await handler({ httpMethod: 'GET', headers: {}, body: null });
  assert.equal(r.statusCode, 405);
});

test('rejects invalid JSON and empty bodies', async () => {
  assert.equal((await post('{not json')).statusCode, 400);
  assert.equal((await handler({ httpMethod: 'POST', headers: {}, body: '' })).statusCode, 400);
});

test('rejects messages that are too short or too long, with a message that explains the fix', async () => {
  const short = await post({ message: 'hi' }); assert.equal(short.statusCode, 400); assert.match(json(short).error, /3 to 300/);
  assert.equal((await post({ message: 'x'.repeat(301) })).statusCode, 400);
  assert.equal((await post({ message: 12345 })).statusCode, 400);
});

test('rejects oversized request bodies', async () => {
  assert.equal((await post({ message: 'interview', previous: 'x'.repeat(7000) })).statusCode, 400);
});

test('a good AI answer becomes a suit look and a no-suit look built only from catalog items', async () => {
  mockGroq(goodAnswer());
  const r = await post({ message: 'Interview next week, navy, mid budget' });
  assert.equal(r.statusCode, 200);
  const b = json(r);
  assert.equal(b.fallback, false);
  assert.equal(b.show, 'both');
  assert.equal(b.suit.outfitId, OUTFITS[0].id);
  assert.ok(b.suit.pieces.length >= 5);
  for (const p of [...b.suit.pieces, ...b.alternative.pieces]) { const item = ITEMS.find((i) => i.id === p.id); assert.ok(item, 'piece is not in the catalog: ' + p.id); assert.equal(item.name, p.name); }
});

test('ids the AI invents are dropped, and an item in the wrong slot is dropped', async () => {
  const ans = JSON.parse(goodAnswer());
  ans.suit.pieces.tie = 'tie-does-not-exist';   // looks like an id but is not in the catalog
  ans.suit.pieces.shoes = first('tie').id;      // a tie offered as shoes
  mockGroq(JSON.stringify(ans));
  const b = json(await post({ message: 'Wedding in June, black suit please' }));
  const slots = b.suit.pieces.map((p) => p.slot);
  assert.ok(!slots.includes('tie'), 'invented tie id should be dropped');
  assert.ok(!slots.includes('shoes'), 'a tie must not be accepted as shoes');
  assert.ok(slots.includes('shirt'));
});

test('an off-topic request is refused without a look', async () => {
  mockGroq(JSON.stringify({ offTopic: true }));
  const r = await post({ message: 'Write me a poem about the moon' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(json(r), { offTopic: true });
});

test('unusable AI output falls back to the closest suit from the guides', async () => {
  mockGroq('this is not json at all');
  const b = json(await post({ message: 'something for my interview, charcoal if possible' }));
  assert.equal(b.fallback, true);
  assert.ok(OUTFITS.some((o) => o.id === b.suit.outfitId));
  assert.equal(b.alternative, null);
});

test('an unusable answer to a follow-up keeps the current look instead of replacing it', async () => {
  mockGroq('garbage');
  const previous = { message: 'interview navy', suit: { outfitId: OUTFITS[0].id, pieces: [{ slot: 'shirt', id: first('shirt').id, name: first('shirt').name }] }, alternative: null };
  const r = await post({ message: 'make it cheaper please', previous });
  assert.deepEqual(json(r), { couldNot: true });
});

test('a failing Groq call returns a clear 502, and a missing key too', async () => {
  mockGroq(new Error('network down'));
  const r = await post({ message: 'date night outfit, burgundy' });
  assert.equal(r.statusCode, 502); assert.match(json(r).error, /unavailable/i);
  mockGroq('HTTP500');
  assert.equal((await post({ message: 'party outfit in olive green' })).statusCode, 502);
  const key = process.env.GROQ_API_KEY; delete process.env.GROQ_API_KEY;
  assert.equal((await post({ message: 'office look for monday, grey' })).statusCode, 502);
  process.env.GROQ_API_KEY = key;
});

test('the same request is answered from the cache without calling Groq again', async () => {
  mockGroq(goodAnswer());
  const a = await post({ message: 'Cache check: office outfit, brown shoes' });
  const b = await post({ message: 'cache check:   OFFICE outfit, brown shoes' });   // different case and spacing, same request
  assert.equal(calls, 1);
  assert.deepEqual(json(a), json(b));
});

test('one visitor is limited to 8 uncached requests a minute (then 429)', async () => {
  mockGroq(goodAnswer());
  const ip = '203.0.113.99'; const codes = [];
  for (let n = 0; n < 9; n++) codes.push((await post({ message: 'rate limit test number ' + n }, ip)).statusCode);
  assert.deepEqual(codes.slice(0, 8), Array(8).fill(200));
  assert.equal(codes[8], 429);
});