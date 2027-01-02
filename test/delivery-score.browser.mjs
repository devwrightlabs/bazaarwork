// Delivery score rendering test against a local production build.
// Usage: npm run build && npm run test:browser-delivery
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
let playwright;
for (const candidate of [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core', '/workspace/verifier/_tools/node_modules/playwright-core'].filter(Boolean)) {
  try { playwright = require(candidate); break; } catch { /* try next */ }
}
if (!playwright) throw new Error('Playwright is required. Set PLAYWRIGHT_MODULE.');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const port = await new Promise(resolve => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const base = 'http://127.0.0.1:' + port;
let serverLog = '';
const server = spawn(process.execPath, ['dist-server/index.js'], {
  cwd,
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: 'production',
    PORT: String(port),
    DATABASE_URL: 'pglite://memory://',
    SESSION_SECRET: randomUUID(),
    AUTO_SEED: 'false',
    VALIDATION_KEY_TXT: 'local-test',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', d => { serverLog += d; });
server.stderr.on('data', d => { serverLog += d; });

let browser;
let passed = 0;
const errors = [];
function check(condition, label) {
  assert.ok(condition, label);
  passed++;
  console.log('PASS ' + label);
}

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) { ready = true; break; }
    } catch { /* starting */ }
    if (server.exitCode !== null) break;
    await sleep(200);
  }
  assert.ok(ready, 'local server started');
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox'],
  });

  const cases = [
    { name: 'null score', delivered: 3, score: null, label: 'On-time rate not yet available', stat: '—' },
    { name: 'undefined score', delivered: 3, score: undefined, label: 'On-time rate not yet available', stat: '—' },
    { name: 'no deliveries', delivered: 0, score: null, label: 'No deliveries yet', stat: '—' },
    { name: 'real zero', delivered: 3, score: 0, label: '0% On-Time Delivery', stat: '0%' },
    { name: 'real percentage', delivered: 3, score: 67, label: '67% On-Time Delivery', stat: '67%' },
  ];

  for (const c of cases) {
    const seller = {
      id: 'delivery-seller', username: 'delivery', displayName: 'Delivery Seller', avatar: '',
      bio: '', country: '', isFreelancer: true, level: 'New', skills: [], verifiedSkills: [],
      portfolio: [], responseTime: '1 hour', sellerRating: 0, sellerReviewCount: 0,
      clientRating: 0, clientReviewCount: 0, completedOrders: c.delivered,
      totalDeliveredOrders: c.delivered, onTimeOrders: 0,
      ...(c.score !== undefined ? { onTimeDeliveryScore: c.score } : {}),
    };
    const pack = { name: 'Basic', description: 'Work', price: 20, deliveryDays: 2, revisions: 1, features: [] };
    const gig = {
      id: 'delivery-gig', sellerId: seller.id, title: 'Delivery test gig', description: 'Description',
      category: 'design', image: '', tags: [], deliveryDays: 2, active: true, featured: false,
      rating: 0, reviewCount: 0, createdAt: '2026-12-01T00:00:00Z', reviews: [],
      packages: { basic: pack, standard: pack, pro: pack }, seller,
    };
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.route('**/api/sellers/delivery-seller', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ user: seller, gigs: [gig], reviews: [] }),
    }));
    await page.route('**/api/gigs/delivery-gig', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(gig),
    }));

    for (const [name, path] of [['seller profile', '/seller/delivery-seller'], ['gig detail', '/gig/delivery-gig']]) {
      await page.goto(base + path, { waitUntil: 'networkidle' });
      const label = name === 'seller profile' && c.score != null && c.delivered > 0 ? c.label + ' Score' : c.label;
      const element = page.getByText(label, { exact: true });
      await element.waitFor({ timeout: 10000 });
      const text = await page.locator('main').innerText();
      const unknown = c.score == null;
      const bad = /NaN|null%|undefined%/.test(text) || (unknown && (
        /100% On-Time/.test(text) || /(^|[^0-9])0% On-Time/.test(text)
      ));
      check((await element.count()) === 1 && !bad, name + ': ' + c.name + ' renders "' + label + '"');
      if (name === 'seller profile') {
        const stat = page.getByText('On-Time Score', { exact: true }).locator('..');
        check((await stat.innerText()).includes('On-Time Score') && (await stat.locator('p').nth(1).innerText()) === c.stat,
          name + ': ' + c.name + ' shows summary "' + c.stat + '"');
      }
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(passed + ' delivery score browser checks passed; 0 page errors');
} catch (error) {
  console.error(error);
  console.error(JSON.stringify({ errors }));
  console.error(serverLog.slice(-3000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
