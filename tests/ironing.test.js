// Checks the ironing guide data: every item is complete and the heat levels are consistent with care-label rules.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const load = () => import(pathToFileURL(path.join(__dirname, '..', 'walk', 'ironing.js')).href);
const celsius = (t) => Number(/(\d+) °C/.exec(t)[1]);

test('heat levels follow the care-label dots, and temperatures rise with the dots', async () => {
  const { HEAT } = await load();
  assert.deepEqual([HEAT.low.dots, HEAT.medium.dots, HEAT.high.dots, HEAT.none.dots], [1, 2, 3, 0]);
  assert.ok(celsius(HEAT.low.temp) < celsius(HEAT.medium.temp) && celsius(HEAT.medium.temp) < celsius(HEAT.high.temp));
  assert.equal(HEAT.none.temp, null);
});

test('every item has a label, steam advice, a cloth rule and at least 3 steps', async () => {
  const { IRON_ITEMS, HEAT } = await load();
  const ids = IRON_ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate ironing item id');
  for (const i of IRON_ITEMS) {
    assert.ok(i.label && i.steam, i.id + ': missing label or steam');
    assert.ok(i.heat in HEAT, i.id + ': unknown heat');
    assert.equal(typeof i.cloth, 'boolean', i.id + ': cloth must be true or false');
    assert.ok(Array.isArray(i.steps) && i.steps.length >= 3 && i.steps.every((s) => typeof s === 'string' && s.length > 10), i.id + ': needs 3+ real steps');
    assert.ok(Array.isArray(i.avoid), i.id + ': avoid must be a list');
    assert.ok(['main', 'more'].includes(i.group));
  }
});

test('delicate fabrics are never given high heat, and leather is never ironed', async () => {
  const { IRON_ITEMS } = await load();
  const by = (id) => IRON_ITEMS.find((i) => i.id === id);
  for (const id of ['silk-tie', 'pocket-silk', 'knit', 'poly-shirt']) assert.equal(by(id).heat, 'low', id);
  for (const id of ['silk-tie', 'pocket-silk', 'wool-suit']) assert.equal(by(id).cloth, true, id + ' needs a pressing cloth');
  assert.equal(by('leather-belt').heat, 'none');
  for (const id of ['cotton-shirt', 'linen', 'denim']) assert.equal(by(id).heat, 'high', id);
  assert.equal(by('wool-suit').heat, 'medium');
});

test('the short list stays short: at most 6 items are shown before "More items"', async () => {
  const { IRON_ITEMS } = await load();
  assert.ok(IRON_ITEMS.filter((i) => i.group === 'main').length <= 6);
});