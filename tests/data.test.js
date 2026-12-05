// Checks the catalog the stylist depends on: ids, images, categories.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const OUTFITS = require('../data/outfits.json');
const ITEMS = require('../data/items.json');
const CATEGORIES = ['shirt', 'tie', 'shoes', 'belt', 'watch', 'pants', 'sweater', 'blazer', 'outerwear', 'accessory'];

test('there are 15 suit guides and a non-empty clothing catalog', () => {
  assert.equal(OUTFITS.length, 15);
  assert.ok(ITEMS.length >= 40);
});

test('suit ids are unique and every suit has the fields the site needs', () => {
  const ids = OUTFITS.map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate suit id');
  for (const o of OUTFITS) {
    for (const f of ['id', 'name', 'desc', 'badge', 'image', 'alt', 'quote']) assert.ok(typeof o[f] === 'string' && o[f].length, `${o.id}: missing ${f}`);
    assert.ok(Array.isArray(o.occasions) && o.occasions.length, `${o.id}: no occasions`);
    assert.ok(Array.isArray(o.colors) && o.colors.length, `${o.id}: no colors`);
    assert.ok(Array.isArray(o.details) && o.details.length, `${o.id}: no details`);
    assert.match(o.swatch, /^#([0-9a-f]{3}|[0-9a-f]{6})$/i, `${o.id}: bad swatch colour`);
  }
});

test('item ids are unique and every item has a valid category', () => {
  const ids = ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate item id');
  for (const i of ITEMS) {
    assert.ok(CATEGORIES.includes(i.category), `${i.id}: unknown category ${i.category}`);
    assert.ok(typeof i.name === 'string' && i.name.length, `${i.id}: no name`);
  }
});

test('every category the stylist uses has at least one item', () => {
  for (const c of CATEGORIES) assert.ok(ITEMS.some((i) => i.category === c), `no items in category ${c}`);
  assert.ok(ITEMS.some((i) => i.id.startsWith('pocket-')), 'no pocket squares');
});

test('every referenced image file exists', () => {
  const missing = [...OUTFITS, ...ITEMS].filter((x) => x.image && !fs.existsSync(path.join(root, x.image))).map((x) => `${x.id} -> ${x.image}`);
  assert.deepEqual(missing, []);
});