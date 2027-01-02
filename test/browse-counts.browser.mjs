// Usage: npm run build && npm run test:browser-browse-counts
// Optional: PLAYWRIGHT_MODULE, CHROME_PATH, BROWSE_COUNTS_SCREENSHOTS (directory)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const require = createRequire(import.meta.url);
let playwright;
for (const candidate of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core', '/workspace/verifier/_tools/node_modules/playwright-core'].filter(Boolean)) {
  try { playwright = require(candidate); break; } catch { /* try next */ }
}
if (!playwright) throw new Error('Playwright is required. Set PLAYWRIGHT_MODULE.');
assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'Run npm run build first');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  let file = path.join(dist, pathname);
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;

const categories = [
  { id: 'design', name: 'Design', icon: '', slug: 'design' },
  { id: 'development', name: 'Development', icon: '', slug: 'development' },
  { id: 'writing', name: 'Writing', icon: '', slug: 'writing' },
];
const seller = { id: 'seller', username: 'seller', displayName: 'Seller', avatar: '', bio: '', country: '', isFreelancer: true, level: 'New', skills: [], portfolio: [] };
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#24443f"/><circle cx="300" cy="150" r="65" fill="#3d756b"/></svg>');
function gig(id, category, title, price, deliveryDays = 3, rating = 5) {
  const pack = { name: 'Basic', description: '', price, deliveryDays, revisions: 1, features: [] };
  seller.avatar = image;
  return { id: String(id), sellerId: seller.id, title, description: '', category, image, tags: [], deliveryDays, active: true, featured: false, rating, reviewCount: 1, createdAt: '2026-12-01T00:00:00Z', packages: { basic: pack, standard: pack, pro: pack }, seller };
}
const fixtures = [
  gig(1, 'design', 'Logo design', 40),
  gig(2, 'design', 'Logo refresh', 80, 7, 4),
  gig(3, 'development', 'Logo app', 60, 3, 4),
  gig(4, 'development', 'Logo integration', 90, 5, 4.5),
  gig(5, 'writing', 'Logo copy', 70),
  gig(6, 'design', 'Other design', 60),
  gig(7, 'design', 'Logo cheap', 10),
  gig(8, 'development', 'Logo expensive', 200),
  gig(9, 'design', 'Logo slow', 60, 14),
  gig(10, 'writing', 'Logo low rating', 60, 3, 2),
];
const large = Array.from({ length: 125 }, (_, i) => gig(i + 1, categories[i % 3].slug, 'Logo large ' + (i + 1), 60));
let data = fixtures;
let browser;
let page;
const errors = [];
const requests = [];

async function ready(expected) {
  await page.waitForLoadState('networkidle');
  await page.waitForFunction((n) => {
    const heading = document.querySelector('.browse-heading p');
    const all = document.querySelector('.browse-chip-rail a');
    return heading && heading.textContent.trim().startsWith(n.toLocaleString('en-US') + ' ') &&
      heading.textContent.includes('available') && all && all.textContent.includes('(');
  }, expected, { timeout: 10000 });
}

async function snapshot() {
  return page.evaluate(() => ({
    header: document.querySelector('.browse-heading p')?.textContent.trim(),
    cards: document.querySelectorAll('.browse-page article').length,
    chips: [...document.querySelectorAll('.browse-chip-rail a')].map(a => a.textContent.trim()),
  }));
}

async function verify(expected, label) {
  await ready(expected);
  const s = await snapshot();
  assert.equal(s.header, expected.toLocaleString('en-US') + ' ' + (expected === 1 ? 'service' : 'services') + ' available', label + ': ' + JSON.stringify(s));
  assert.equal(s.cards, expected, label + ': rendered cards');
  return s;
}

try {
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  browser = await playwright.chromium.launch({
    headless: true, ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(String(e)));
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (u.origin !== base) return route.abort();
    if (!u.pathname.startsWith('/api/')) return route.continue();
    const p = u.pathname;
    if (p === '/api/auth/me') return json({ user: null, piMode: 'live' });
    if (p === '/api/categories') return json(categories.map(c => ({ ...c, gigCount: data.filter(g => g.category === c.slug).length })));
    if (p === '/api/gigs') {
      const q = u.searchParams;
      requests.push(u.search);
      let list = data.filter(g =>
        (!q.get('category') || g.category === q.get('category')) &&
        (!q.get('q') || g.title.toLowerCase().includes(q.get('q').toLowerCase())) &&
        (!q.has('minBudget') || g.packages.basic.price >= Number(q.get('minBudget'))) &&
        (!q.has('maxBudget') || g.packages.basic.price <= Number(q.get('maxBudget'))));
      if (q.has('limit') || q.has('offset') || q.has('page')) {
        const limit = Math.min(Number(q.get('limit') || 20), 100);
        const offset = Number(q.get('offset') || 0);
        list = list.slice(offset, offset + limit);
      }
      return json(list);
    }
    if (p.includes('saved-searches') || p.includes('savedSearches')) return json({ searches: [], savedSearches: [] });
    if (p === '/api/features') return json({ flags: {} });
    if (p === '/api/me/saved' || p === '/api/me/saved/ids') return json([]);
    return json({});
  });

  const screenshotDir = process.env.BROWSE_COUNTS_SCREENSHOTS;
  await page.goto(base + '/browse');
  let s = await verify(10, 'no filters');
  assert.deepEqual(s.chips, ['All (10)', 'Design (5)', 'Development (3)', 'Writing (2)']);
  if (screenshotDir) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(screenshotDir, 'browse-counts-no-filters-375.png') });
  }
  console.log('PASS unfiltered counts match results');

  const combined = '/browse?ss=1&q=Logo&min=30&max=100&days=7&rating=4&sort=budget_asc';
  // Design 1 and 2, Development 3 and 4, Writing 5. Each remaining fixture fails one filter.
  const expectedChips = ['All (5)', 'Design (2)', 'Development (2)', 'Writing (1)'];
  const expectedCounts = [5, 2, 2, 1];
  await page.goto(base + combined);
  s = await verify(5, 'combined filters');
  assert.deepEqual(s.chips, expectedChips);

  for (const index of [1, 2, 3, 0]) {
    const label = ['All', ...categories.map(c => c.name)][index];
    const before = await snapshot();
    const chip = page.locator('.browse-chip-rail a').nth(index);
    await chip.click();
    await page.waitForFunction((i) => document.querySelectorAll('.browse-chip-rail a')[i]?.getAttribute('aria-current') === 'page', index);
    await page.waitForTimeout(300);
    s = await verify(expectedCounts[index], 'select ' + label);
    assert.equal(before.chips[index], label + ' (' + s.cards + ')', label + ' chip equals resulting card count');
    assert.deepEqual(s.chips, expectedChips, 'counts remain stable after selecting ' + label);
    assert.equal(new URL(page.url()).searchParams.get('q'), 'Logo');
    assert.equal(await page.locator('select[aria-label="Sort gigs"]').inputValue(), 'budget_asc');
  }
  console.log('PASS combined search, price, delivery and rating counts match every category');

  // Also start directly on a category page, without visiting All first.
  await page.goto(base + combined.replace('/browse?', '/browse/design?'));
  s = await verify(2, 'direct category');
  assert.deepEqual(s.chips, expectedChips);

  await page.goto(base + '/browse/design?ss=1&q=Logo&min=30&max=100&days=7&rating=4');
  await verify(2, 'category before changing client filters');
  await page.locator('.browse-filters-btn').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Up to 3 days', exact: true }).click();
  await page.locator('.browse-clear-btn').waitFor();
  await page.getByRole('button', { name: 'Close filters' }).click();
  s = await verify(1, 'changed delivery filter');
  assert.deepEqual(s.chips, ['All (3)', 'Design (1)', 'Development (1)', 'Writing (1)']);

  await page.locator('.browse-filters-btn').click();
  await page.getByRole('dialog').getByRole('button', { name: /5\.0|4\.5/ }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Development', exact: true }).click();
  s = await verify(0, 'drawer category change');
  assert.deepEqual(s.chips, ['All (2)', 'Design (1)', 'Development (0)', 'Writing (1)']);
  console.log('PASS client-side filter changes and drawer category selection');

  await page.goto(base + '/browse?q=nonexistent');
  s = await verify(0, 'no matching results');
  assert.equal((await page.locator('.browse-heading h1').textContent()).trim(), 'Results for “nonexistent”');
  assert.deepEqual(s.chips, ['All (0)', 'Design (0)', 'Development (0)', 'Writing (0)']);
  await page.getByRole('heading', { name: 'No gigs match your filters' }).waitFor();
  const clear = page.getByRole('button', { name: 'Clear filters', exact: true });
  const box = await clear.boundingBox();
  assert.ok(box && box.width >= 44 && box.height >= 44, 'Clear filters tap target');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  if (screenshotDir) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(screenshotDir, 'browse-counts-no-match-375.png') });
  }
  await clear.click();
  s = await verify(10, 'clear filters');
  assert.deepEqual(s.chips, ['All (10)', 'Design (5)', 'Development (3)', 'Writing (2)']);
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/browse');
  assert.equal(await page.getByRole('searchbox', { name: 'Search gigs' }).inputValue(), '');
  console.log('PASS filtered empty state and Clear filters');

  data = large;
  await page.goto(base + '/browse');
  s = await verify(125, 'more than one server page');
  assert.deepEqual(s.chips, ['All (125)', 'Design (42)', 'Development (42)', 'Writing (41)']);
  await page.goto(base + '/browse/design?q=Logo');
  s = await verify(42, 'category with more than one server page');
  assert.deepEqual(s.chips, ['All (125)', 'Design (42)', 'Development (42)', 'Writing (41)']);
  for (const request of requests) {
    const q = new URLSearchParams(request);
    assert.ok(!q.has('limit') && !q.has('offset') && !q.has('page'), 'Browse must request the full result set: ' + request);
  }

  data = [];
  await page.goto(base + '/browse');
  s = await verify(0, 'empty catalog');
  assert.deepEqual(s.chips, ['All (0)', 'Design (0)', 'Development (0)', 'Writing (0)']);
  await page.getByRole('heading', { name: 'No gigs found', exact: true }).waitFor();
  assert.equal(await clear.count(), 0);
  console.log('PASS counts above the pagination limit and empty catalog');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
