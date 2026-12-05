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
async function step(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push(`PASS  ${name} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; results.push(`FAIL  ${name} (${Date.now() - t0}ms)\n      ` + String(e.message).split('\n').slice(0, 4).join(' | ')); }
}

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
    const opener = page.locator('#jump .chip >> text=Suits');
    await opener.focus();
    await opener.click();
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'The suit rail');
    // Focus moved inside dialog
    assert.equal(await page.evaluate(() => document.getElementById('panel').contains(document.activeElement)), true);
    assert.equal(await page.locator('#panel-body .card').count(), 15);
    await page.locator('#panel-body .card').first().click();
    assert.ok((await page.locator('#panel-body h3').first().textContent()).length > 2);
    // Focus stays inside dialog after switching to detail view
    assert.equal(await page.evaluate(() => document.getElementById('panel').contains(document.activeElement)), true);
    await page.keyboard.press('Escape'); assert.equal(await page.locator('#panel').isHidden(), true);
    // Focus returned to original opener
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Suits');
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
    // Check Swap (.btn.small) touch target size on 390x780 mobile
    const swapBox = await page.locator('.piece button:has-text("Swap")').first().boundingBox();
    assert.ok(swapBox && swapBox.width >= 43.5 && swapBox.height >= 43.5, 'Swap button too small: ' + JSON.stringify(swapBox));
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
  await step('Style panel handles malformed and HTTP 500 responses gracefully', async () => {
    let mode = 'badjson';
    await page.unroute('**/.netlify/functions/stylist');
    await page.route('**/.netlify/functions/stylist', (r) => {
      if (mode === 'badjson') r.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      else r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Server busy' }) });
    });
    await page.click('#jump .chip >> text=Style');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.fill('#q', 'Navy suit for office'); await page.click('button[type=submit]');
    await page.waitForSelector('#panel .error', { timeout: 10000 });
    assert.match(await page.locator('#panel .error').textContent(), /Could not understand/i);
    mode = 'err500';
    await page.fill('#q', 'Charcoal suit for wedding'); await page.click('button[type=submit]');
    await page.waitForFunction(() => /Server busy/.test(document.querySelector('#panel .error')?.textContent || ''), null, { timeout: 10000 });
    await page.keyboard.press('Escape');
    await page.unroute('**/.netlify/functions/stylist');
    await page.route('**/.netlify/functions/stylist', (r) => { stylistCalls++; lastBody = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockLook) }); });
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
    await page.locator('summary >> text=More items').click();
    await page.locator('.chip2 >> text=Leather belt').click();
    assert.match(await page.locator('.heat').textContent(), /Do not iron/i);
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
    await page.keyboard.press('Escape');
  });
  await step('direct 3D clicks distinguish Accessories drawer (closed & open) from Style and Suits cupboards', async () => {
    // Move to the Style cupboard (drawer is still closed) and close the panel
    await page.click('#jump .chip >> text=Style');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel', { state: 'hidden', timeout: 5000 });
    const box = await page.locator('#stage canvas').boundingBox();
    // Click upper half (y = 42%): Style cupboard doors/interior -> opens Ask the stylist
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.42);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'Ask the stylist');
    await page.keyboard.press('Escape');
    // Click the CLOSED Accessories drawer at the bottom of the same cabinet (y = 87%) -> must open Accessories drawer, NOT Style!
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.87);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'Accessories drawer');
    await page.keyboard.press('Escape');
    // Now click center of the OPEN Accessories drawer (y = 55% from Accessories viewpoint) -> must still open Accessories drawer!
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.55);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'Accessories drawer');
    // Click upper Style area above the open drawer (y = 20%) -> must open Ask the stylist!
    await page.keyboard.press('Escape');
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.20);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'Ask the stylist');
    await page.keyboard.press('Escape');
    // Visit Suits, close panel, and click 3D Suits cupboard -> opens The suit rail
    await page.click('#jump .chip >> text=Suits');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.keyboard.press('Escape');
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    assert.equal(await page.locator('#panel-title').textContent(), 'The suit rail');
    await page.keyboard.press('Escape');
  });
  await step('drag-to-look, keyboard movement, joystick, and nearby Open button work without accidental clicks', async () => {
    const box = await page.locator('#stage canvas').boundingBox();
    // Drag-to-look across the canvas (> 30px) must NOT open any panel
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5 + 60, box.y + box.height * 0.5, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#panel').isHidden(), true, 'drag-to-look opened a panel');

    // Touch joystick moves knob and resets on release
    const joyVisible = await page.locator('#joy').isVisible();
    assert.equal(joyVisible, true);
    const jbox = await page.locator('#joy').boundingBox();
    await page.evaluate(({ x, y }) => {
      const el = document.getElementById('joy');
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: x, clientY: y, bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, clientX: x + 25, clientY: y - 20, bubbles: true }));
    }, { x: jbox.x + jbox.width / 2, y: jbox.y + jbox.height / 2 });
    const knobMoved = await page.evaluate(() => document.getElementById('knob').style.transform);
    assert.match(knobMoved, /^translate\(25px,\s*-20px\)$/);
    await page.evaluate(() => {
      const el = document.getElementById('joy');
      el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, bubbles: true }));
    });
    const knobReset = await page.evaluate(() => document.getElementById('knob').style.transform);
    assert.match(knobReset, /^translate\(0(px)?,\s*0(px)?\)$/);

    // Nearby #act button (we are near Suits from previous step) opens panel and restores focus to #act on close
    await page.waitForSelector('#act:not([hidden])', { timeout: 5000 });
    await page.locator('#act').focus();
    await page.locator('#act').click();
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('#panel', { state: 'hidden', timeout: 5000 });
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'act');

    // Keyboard movement (WASD / Arrow keys) executes cleanly without errors
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(150);
    await page.keyboard.up('ArrowDown');
  });
  await step('dialog traps keyboard focus and ignores hidden details content', async () => {
    await page.click('#jump .chip >> text=Iron');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    // Tab 25 times forward and 5 times backward; focus must stay inside #panel and skip closed details buttons
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const state = await page.evaluate(() => ({
        inPanel: document.getElementById('panel').contains(document.activeElement),
        text: document.activeElement?.textContent?.trim() || ''
      }));
      assert.equal(state.inPanel, true, 'focus escaped modal on Tab #' + i);
      assert.notEqual(state.text, 'Leather belt', 'hidden details button received focus');
    }
    // Open More items <details> and verify Leather belt becomes focusable
    await page.locator('summary >> text=More items').click();
    let sawLeather = false;
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.textContent?.trim() === 'Leather belt')) { sawLeather = true; break; }
    }
    assert.equal(sawLeather, true, 'opened details item should be reachable via Tab');
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.getElementById('panel').contains(document.activeElement)), true);
    }
    await page.keyboard.press('Escape');
  });
  await step('tabs support ARIA roles, roving tabindex, and Left/Right/Home/End keys', async () => {
    await page.click('#jump .chip >> text=Iron');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    const firstTab = page.locator('[role=tab]').first();
    await firstTab.focus();
    const checkTabs = async (expectedLabel) => {
      const info = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].map((b) => ({
        label: b.textContent.trim(),
        selected: b.getAttribute('aria-selected'),
        tabindex: b.getAttribute('tabindex'),
        controls: b.getAttribute('aria-controls'),
        focused: document.activeElement === b
      })));
      const tp = await page.evaluate(() => {
        const p = document.querySelector('[role=tabpanel]');
        return p ? { id: p.id, labelledby: p.getAttribute('aria-labelledby') } : null;
      });
      assert.ok(tp && tp.id && tp.labelledby);
      const active = info.filter((t) => t.selected === 'true');
      assert.equal(active.length, 1);
      assert.equal(active[0].label, expectedLabel);
      assert.equal(active[0].tabindex, '0');
      assert.equal(active[0].focused, true);
      assert.equal(active[0].controls, tp.id);
      for (const t of info.filter((x) => x.label !== expectedLabel)) {
        assert.equal(t.selected, 'false');
        assert.equal(t.tabindex, '-1');
      }
    };
    await checkTabs('Iron guide');
    await page.keyboard.press('ArrowRight');
    await checkTabs('Reviews');
    // Tab from active Reviews tab moves straight to tabpanel, skipping inactive tabs
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'tabpanel');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Reviews');
    await page.keyboard.press('End');
    await checkTabs('Privacy');
    await page.keyboard.press('ArrowRight');
    await checkTabs('Iron guide');
    await page.keyboard.press('ArrowLeft');
    await checkTabs('Privacy');
    await page.keyboard.press('Home');
    await checkTabs('Iron guide');
    await page.keyboard.press('Escape');
  });
  await step('all interactive touch targets meet 44x44 minimum on 390x780 mobile', async () => {
    const checkMinSize = async (selector) => {
      const bad = await page.evaluate((sel) => {
        return [...document.querySelectorAll(sel)]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5);
          })
          .map((el) => ({ text: el.textContent.trim().slice(0, 30), cls: el.className, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }));
      }, selector);
      assert.deepEqual(bad, [], 'undersized targets for ' + selector + ': ' + JSON.stringify(bad));
    };
    await checkMinSize('#jump .chip, #hud a, #hud button');
    await page.click('#jump .chip >> text=Suits');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await checkMinSize('#panel button, #panel a');
    await page.locator('#panel-body .card').first().click();
    await checkMinSize('#panel button, #panel a');
    await page.keyboard.press('Escape');
    await page.click('#jump .chip >> text=Saved looks');
    await page.waitForSelector('article.saved', { timeout: 10000 });
    await checkMinSize('#panel button, #panel a');
    await page.keyboard.press('Escape');
    await page.click('#jump .chip >> text=Iron');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await checkMinSize('#panel button, #panel summary, #panel a');
    await page.keyboard.press('Escape');
    await page.click('#jump .chip >> text=Window');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await checkMinSize('#panel button, #panel a');
    await page.keyboard.press('Escape');
  });
  await step('corrupted localStorage and XSS payloads cannot inject markup or crash panels', async () => {
    await page.evaluate(() => {
      window.__xss = false;
      localStorage.setItem('gw_walk_looks', JSON.stringify([
        null,
        'corrupt',
        { id: 'bad1', suit: { outfitId: 'does-not-exist', pieces: [{ slot: 'toString', id: 'x' }] } },
        { id: 'xss1', savedAt: 'bad-date', message: '<img src=x onerror="window.__xss=true">',
          alternative: { title: '<script>window.__xss=true</script>', reason: '<b>test</b>', pieces: [{ slot: 'shoes', id: 'tie-black', name: 'Bad slot' }, { slot: 'shirt', name: '<i>Plain Shirt</i>' }] } }
      ]));
      localStorage.setItem('gw_reviews', JSON.stringify([null, { name: '<img src=x onerror="window.__xss=true">', stars: 99, text: '<b>Nice</b>' }]));
    });
    await page.click('#jump .chip >> text=Saved looks');
    await page.waitForSelector('article.saved', { timeout: 10000 });
    assert.equal(await page.locator('article.saved').count(), 1);
    assert.equal(await page.evaluate(() => window.__xss), false);
    await page.keyboard.press('Escape');
    await page.click('#jump .chip >> text=Iron');
    await page.waitForSelector('#panel:not([hidden])', { timeout: 20000 });
    await page.click('button[role=tab] >> text=Reviews');
    assert.match(await page.locator('.tabview .lead').first().textContent(), /5\.0 \/ 5 from 1 review/);
    assert.equal(await page.evaluate(() => window.__xss), false);
    await page.keyboard.press('Escape');
  });
  await step('WebGL context loss pauses rendering, shows fallback cleanly, and restores without duplicate loops', async () => {
    const lost = await page.evaluate(() => {
      const c = document.querySelector('#stage canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_lose_context');
      if (!ext) return false;
      window.__ctxExt = ext;
      window.__rafCalls = 0;
      const origRaf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => { window.__rafCalls++; return origRaf(cb); };
      ext.loseContext();
      return true;
    });
    if (lost) {
      await page.waitForSelector('#fallback', { state: 'visible', timeout: 10000 });
      assert.match(await page.locator('#fallback-msg').textContent(), /interrupted/i);
      // visibilitychange while context is lost must NOT restart rendering or hide fallback
      await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
      const countAtLoss = await page.evaluate(() => window.__rafCalls);
      await page.waitForTimeout(300);
      const countWhileLost = await page.evaluate(() => window.__rafCalls);
      assert.ok(countWhileLost - countAtLoss <= 1, 'rendering loop continued after WebGL context loss');
      assert.equal(await page.locator('#fallback').isVisible(), true);
      await page.evaluate(() => {
        window.__rafCalls = 0;
        window.__ctxExt.restoreContext();
      });
      await page.waitForSelector('#fallback', { state: 'hidden', timeout: 10000 });
      await page.waitForSelector('#hud', { state: 'visible', timeout: 10000 });
      await page.waitForTimeout(400);
      const rafAfterRestore = await page.evaluate(() => window.__rafCalls);
      assert.ok(rafAfterRestore >= 1 && rafAfterRestore <= 35, 'unexpected animation loop rate after restore: ' + rafAfterRestore);
    }
  });
  await step('no JavaScript errors in the console during the whole walk', async () => { assert.deepEqual(errors, []); });
  await page.context().close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: threeFile, contentType: 'text/javascript' }));
  await page.goto(`${base}/walk/index.html?force=1`);
  await step('desktop viewport (1280x800) loads cleanly and opens the door', async () => {
    await page.waitForSelector('#open-door', { state: 'visible', timeout: 30000 });
    await page.click('#open-door');
    await page.waitForSelector('#hud', { state: 'visible', timeout: 60000 });
    assert.deepEqual(errors, []);
  });
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort());
  await page.goto(`${base}/walk/index.html?force=1`);
  await step('CDN / Three.js load failure shows fallback instead of infinite loading', async () => {
    await page.waitForSelector('#fallback', { state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('#loading').isHidden(), true);
    assert.equal(await page.locator('#fallback a[href="../"]').first().isVisible(), true);
  });
  await ctx.close();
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