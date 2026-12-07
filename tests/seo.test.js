// Checks SEO files, legal text and the walk links. Plain text checks, no browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://gentlemans-wardrobe-ai.netlify.app';
const index = read('index.html');

test('index.html has canonical, social image tags and valid schema', () => {
  assert.ok(index.includes('<link rel="canonical" href="' + SITE + '/">'));
  assert.ok(index.includes('<meta property="og:image" content="' + SITE + '/images/'));
  assert.ok(index.includes('<meta name="twitter:image" content="' + SITE + '/images/'));
  assert.ok(!index.includes('gentlemanswardrobe.com'), 'old domain still present');
  const m = index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'no JSON-LD block');
  const data = JSON.parse(m[1]);
  assert.ok(data['@graph'].some((n) => n['@type'] === 'WebSite'));
});

test('the og:image file exists in the repo', () => {
  const file = index.match(/og:image" content="[^"]*\/(images\/[^"]+)"/)[1];
  assert.ok(fs.existsSync(path.join(root, file)), file + ' is missing');
});

test('home page links to the 3D walk (hero, menus, footer)', () => {
  assert.ok(index.includes('Walk through the wardrobe'));
  assert.ok((index.match(/href="walk\/"/g) || []).length >= 4);
});

test('walk page has breadcrumbs', () => {
  const walk = read('walk/index.html');
  const m = walk.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.equal(JSON.parse(m[1])['@type'], 'BreadcrumbList');
});

test('robots.txt points at the sitemap and sitemap lists both pages', () => {
  assert.ok(read('robots.txt').includes('Sitemap: ' + SITE + '/sitemap.xml'));
  const sm = read('sitemap.xml');
  assert.ok(sm.includes('<loc>' + SITE + '/</loc>') && sm.includes('<loc>' + SITE + '/walk/</loc>'));
});

test('404.html exists and links home', () => {
  const f = read('404.html');
  assert.ok(f.includes('href="/"') && f.includes('noindex'));
});

test('Terms and Privacy match what the site really does', () => {
  assert.ok(index.includes('Last updated: December 2026'));
  assert.ok(!index.includes('Last updated: November 2026'));
  for (const word of ['Netlify', 'jsDelivr', 'Groq', 'gentlemans.wardrobe.official', 'about 10 minutes', 'IP address']) assert.ok(index.includes(word), word + ' missing from legal text');
  assert.ok(!index.includes('Only the occasion, budget'), 'old claim that only occasion/budget is sent');
});

test('walk UI fixes are present', () => {
  const css = read('walk/walk.css');
  assert.ok(css.includes('FINAL-FIXES-APPLIED') && css.includes('#jump.at-end::after') && css.includes('.act{left:auto'));
  assert.ok(read('walk/scene.js').includes('FINAL-FIXES-FACADE'));
  assert.ok(read('walk/main.js').includes('FINAL-FIXES-JUMP'));
});
