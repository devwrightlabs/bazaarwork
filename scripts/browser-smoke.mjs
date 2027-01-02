// Quick mobile Chrome check against a local production build.
// Usage: npm run build && node scripts/browser-smoke.mjs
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
    DATABASE_URL: process.env.SMOKE_DATABASE_URL || 'pglite://memory://',
    SESSION_SECRET: randomUUID(),
    AUTO_SEED: 'false',
    VALIDATION_KEY_TXT: 'local-test',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', d => { serverLog += d; });
server.stderr.on('data', d => { serverLog += d; });

let browser;
const errors = [];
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
  const response = await fetch(base + '/api/gigs');
  assert.equal(response.status, 200);
  const gigs = await response.json();

  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  for (const path of ['/', '/browse']) {
    const res = await page.goto(base + path, { waitUntil: 'networkidle' });
    assert.equal(res?.status(), 200, path + ' returns 200');
    await page.locator('main').waitFor({ state: 'visible' });
    if (gigs.length > 0) await page.locator('article.price-first-card').first().waitFor({ state: 'visible' });
    const layout = await page.evaluate(() => ({
      main: document.querySelectorAll('main').length,
      cards: document.querySelectorAll('article.price-first-card').length,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    assert.equal(layout.main, 1, path + ' has one main landmark');
    assert.equal(layout.overflow, false, path + ' has no horizontal overflow');
    if (process.env.SMOKE_DATABASE_URL) assert.ok(layout.cards > 0, path + ' displays gig cards');
    console.log('PASS 390x844 ' + path + ': ' + layout.cards + ' gig cards, one main landmark, no horizontal overflow');
  }
  assert.deepEqual(errors, []);
  console.log('Chrome check passed; 0 console or page errors');
} catch (error) {
  console.error(error);
  console.error(serverLog.slice(-3000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise(resolve => server.once('exit', resolve));
    server.kill('SIGTERM');
    await stopped;
  }
}
