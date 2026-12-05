// End-to-end test of the 3D walk in a real (headless) phone-sized browser.
// Covers: door, glide, every section, stylist flow (mocked backend), swap, fallback when 3D is unavailable, no console errors.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const threeFile = path.join(root, 'tests', 'node_modules', 'three', 'build', 'three.module.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };

const server = http.createServer((req, res) => {   // tiny static server for the repo
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = []; let failed = 0;
async function step(name, fn) { try { await fn(); results.push('PASS  ' + name); } catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); } }

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: threeFile, contentType: 'text/javascript' }));   // serve three.js locally so the test needs no internet
  return { page, errors };
}

// a fixed "AI" answer, so the test is repeatable and needs no key
const items = JSON.parse(fs.readFileSync(path.join(root, 'data/items.json'), 'utf8').replace(/^\uFEFF/, ''));
const outfits = JSON.parse(fs.readFileSync(path.join(root, 'data/outfits.json'), 'utf8').replace(/^\uFEFF/, ''));
const pick = (cat) => items.find((i) => i.category === cat);
const piece = (slot, cat) => { const i = pick(cat); return { slot, id: i.id, name: i.name, image: i.image }; };
const mockLook = { show: 'both', fallback: false,
  suit: { outfitId: outfits[0].id, reason: 'A confident choice for an interview.', pieces: [piece('shirt', 'shirt'), piece('tie', 'tie'), piece('shoes', 'shoes')] },
  alternative: { title: 'Smart casual', reason: 'Relaxed but sharp.', pieces: [piece('shirt', 'shirt'), piece('blazer', 'blazer'), piece('pants', 'pants')] } };

{
  const { page, errors } = await newPage();
  let stylistCalls = 0, lastBody = null;
  await page.route('**/.netlify/functions/stylist', (r) => { stylistCalls++; lastBody = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockLook) }); });
  await page.goto(`${base}/walk/index.html?force=1`);

  await step('the door screen shows and the 3D canvas is created', async () => {
    await page.waitForSelector('#open-door', { state: 'visible', timeout: 20000 });
    assert.equal(await page.locator('#stage canvas').count(), 1);
    assert.equal(await page.locator('#hud').isHidden(), true);
  });
  await step('opening the door glides inside and shows the menu', async () => {
    await page.click('#open-door');
    await page.waitForSelector('#hud', { state: 'visible', timeout: 20000 });
    assert.equal(await page.locator('#jump .chip').count(), 6);
  });
  await step('Suits cupboard lists all 15 suits and opens a detail view', async () => {
    await page.click('#jump .chip >> text=Suits');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'The suit rail');
    assert.equal(await page.locator('#panel-body .card').count(), 15);
    await page.locator('#panel-body .card').first().click();
    assert.ok((await page.locator('#panel-body h3').first().textContent()).length > 2);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('#panel').isHidden(), true);
  });
  await step('Style cupboard: a short request is refused with an explanation, no server call', async () => {
    await page.click('#jump .chip >> text=Style');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.fill('#q', 'hi'); await page.click('button[type=submit]');
    assert.match(await page.locator('.error').textContent(), /more detail/i);
    assert.equal(stylistCalls, 0);
  });
  await step('Style cupboard: a request returns a suit look and a no-suit look', async () => {
    await page.fill('#q', 'Interview next week, navy, mid budget'); await page.click('button[type=submit]');
    await page.waitForSelector('.look', { timeout: 10000 });
    assert.equal(await page.locator('.look').count(), 2);
    assert.equal(lastBody.message, 'Interview next week, navy, mid budget');
    assert.ok(await page.locator('.piece img').count() >= 3);
  });
  await step('Swap changes a piece instantly with no extra server call', async () => {
    const before = await page.locator('.piece-name').first().textContent(); const calls = stylistCalls;
    await page.locator('.piece button:has-text("Swap")').first().click();
    const after = await page.locator('.piece-name').first().textContent();
    assert.notEqual(after, before); assert.equal(stylistCalls, calls);
  });
  await step('Follow-up request sends the previous look to the server', async () => {
    await page.fill('#q', 'make it cheaper'); await page.click('button[type=submit]');
    await page.waitForFunction(() => document.querySelector('#q').value === '', null, { timeout: 10000 });
    assert.equal(lastBody.message, 'make it cheaper'); assert.equal(lastBody.previous.suit.outfitId, outfits[0].id);
  });
  await step('Save this look stores it, and saving again after a swap adds a second look', async () => {
    await page.click('text=Save this look');
    assert.match(await page.locator('#toast').textContent(), /saved/i);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gw_walk_looks')).length), 1);
    await page.locator('.piece button:has-text("Swap")').first().click();   // changing the look re-enables Save
    await page.click('text=Save this look');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gw_walk_looks')).length), 2);
  });
  await step('Start over clears the looks', async () => {
    await page.click('text=Start over'); assert.equal(await page.locator('.look').count(), 0);
    await page.keyboard.press('Escape');
  });
  await step('Accessories drawer lists watches, belts, ties and pocket squares', async () => {
    await page.click('#jump .chip >> text=Accessories');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.waitForSelector('#panel-body .card', { timeout: 10000 });
    const heads = await page.locator('#panel-body h3').allTextContents();
    for (const t of ['Watches', 'Belts', 'Ties', 'Pocket squares']) assert.ok(heads.includes(t), 'missing section ' + t);
    await page.keyboard.press('Escape');
  });
  await step('Saved looks shows the two saved cards, and Remove needs two taps', async () => {
    await page.click('#jump .chip >> text=Saved looks');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.waitForSelector('article.saved', { timeout: 10000 });
    assert.equal(await page.locator('article.saved').count(), 2);
    await page.locator('article.saved').first().locator('text=Remove').click();
    assert.equal(await page.locator('article.saved').count(), 2, 'first tap must only ask for confirmation');
    await page.locator('article.saved').first().locator('text=Tap again to remove').click();
    assert.equal(await page.locator('article.saved').count(), 1);
    await page.keyboard.press('Escape');
  });
  await step('Iron guide asks what to iron and gives heat and steps for a wool suit', async () => {
    await page.click('#jump .chip >> text=Iron');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.match(await page.locator('#panel-body').textContent(), /What do you want to iron/);
    await page.locator('.chip2 >> text=Wool suit').click();
    assert.match(await page.locator('.heat').textContent(), /Medium heat.*150 °C/);
    assert.ok(await page.locator('#panel-body ol li').count() >= 5);
    await page.locator('.chip2 >> text=Silk tie').click();
    assert.match(await page.locator('.heat').textContent(), /Low heat.*110 °C/);
  });
  await step('Iron & Info also holds Reviews, FAQ, Terms and Privacy', async () => {
    await page.click('button[role=tab] >> text=Reviews');
    assert.match(await page.locator('.tabview .lead').first().textContent(), /No reviews yet/);
    await page.click('button[role=tab] >> text=FAQ');
    assert.equal(await page.locator('.tabview details').count(), 5);
    await page.click('button[role=tab] >> text=Terms');
    await page.waitForSelector('.legal', { timeout: 10000 });
    assert.match(await page.locator('.legal').textContent(), /Terms of Use/);
    await page.click('button[role=tab] >> text=Privacy');
    await page.waitForFunction(() => /Privacy/.test(document.querySelector('.legal')?.textContent || ''), null, { timeout: 10000 });
    await page.keyboard.press('Escape');
  });
  await step('Window shows its panel', async () => {
    await page.click('#jump .chip >> text=Window');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.match(await page.locator('#panel-body').textContent(), /explore/i);
  });
  await step('no JavaScript errors in the console during the whole walk', async () => { assert.deepEqual(errors, []); });
  await page.context().close();
}

{
  const { page } = await newPage();
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });   // pretend 3D is unavailable
  await page.goto(`${base}/walk/index.html`);
  await step('without WebGL the visitor gets a clear fallback and a link to the main site', async () => {
    await page.waitForSelector('#fallback', { state: 'visible', timeout: 10000 });
    assert.match(await page.locator('#fallback-msg').textContent(), /cannot show the 3D walk/);
    assert.equal(await page.locator('#fallback a[href="../"]').first().isVisible(), true);
  });
  await page.context().close();
}

await browser.close(); server.close();
console.log(results.join('\n') + `\n\n${results.length - failed}/${results.length} steps passed`);
process.exit(failed ? 1 : 0);