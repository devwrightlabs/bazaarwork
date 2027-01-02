// Browser test against a local production build: sign-out inside a Pi iframe survives reload.
// Usage: npm run build && node test/pi-iframe-signout.browser.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    'playwright',
    'playwright-core',
    '/workspace/verifier/_tools/node_modules/playwright-core',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try { return require(candidate); } catch { /* try the next location */ }
  }
  throw new Error('Playwright is required for this browser test. Set PLAYWRIGHT_MODULE to its installation path.');
}

const { chromium } = loadPlaywright();
const identities = {
  tok_a: { uid: 'pi_alice_001', username: 'alice_test' },
  tok_b: { uid: 'pi_bob_002', username: 'bob_test' },
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stub = http.createServer((req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const identity = identities[token];
  res.writeHead(identity ? 200 : 401, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(identity || { error: 'invalid' }));
});
await new Promise((resolve) => stub.listen(0, '127.0.0.1', resolve));
const port = await new Promise((resolve) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
const base = 'http://localhost:' + port;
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
    PI_PLATFORM_ME_URL: 'http://127.0.0.1:' + stub.address().port + '/v2/me',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

let browser;

async function until(fn, label, timeout = 10000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) { last = e; }
    await sleep(100);
  }
  throw new Error('Timed out: ' + label + ' (' + String(last) + ')');
}

const errors = [];
let passed = 0;
function pass(label) { passed++; console.log('PASS ' + label); }

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) { ready = true; break; }
    } catch { /* starting */ }
    await sleep(100);
  }
  assert.ok(ready, 'local server started');
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
  browser = await chromium.launch({
    headless: true, ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US' });
  const app = 'https://bazaarwork-app.pages.dev';
  await context.route(app + '/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { ...req.headers() };
    try {
      const response = await route.fetch({ url: base + url.pathname + url.search, headers });
      await route.fulfill({ response });
    } catch {
      await route.abort().catch(() => {});
    }
  });
  for (const parent of ['https://sandbox.minepi.com/', 'https://app-cdn.minepi.com/', app + '/__plain_parent']) {
    await context.route(parent, (route) => route.fulfill({
      status: 200, contentType: 'text/html',
      headers: { 'Referrer-Policy': 'strict-origin-when-cross-origin' },
      body: '<!doctype html><iframe src="' + app + '/login" style="width:380px;height:830px"></iframe>',
    }));
  }
  await context.route('https://sdk.minepi.com/pi-sdk.js', (route) => route.fulfill({
    status: 200, contentType: 'application/javascript',
    body: 'window.Pi={init:async(options)=>{window.__piInit=options;window.sessionStorage.setItem("test_pi_init",JSON.stringify(options))},authenticate:async()=>({accessToken:"tok_a"})};',
  }));
  const calls = [];
  context.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (req.method() === 'POST' && (path === '/api/auth/pi' || path === '/api/auth/logout')) {
      let tab = '';
      try { tab = req.frame().page(); } catch { /* no frame */ }
      calls.push({ path, tab });
    }
  });
  const count = (page, path = '/api/auth/pi') => calls.filter((c) => c.tab === page && c.path === path).length;

  async function appFrame(page) {
    return until(() => page.frames().find((f) => f !== page.mainFrame() && f.url().startsWith(app)), 'app iframe');
  }
  async function open(parent) {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(parent);
    await appFrame(page);
    await page.waitForLoadState('networkidle');
    return page;
  }
  async function state(page) {
    const f = await appFrame(page);
    return f.evaluate(() => ({
      flag: sessionStorage.getItem('bw_signed_out'),
      shared: localStorage.getItem('bw_signed_out'),
      token: localStorage.getItem('bw_session_token') || sessionStorage.getItem('bw_session_token'),
      path: location.pathname,
      ancestors: Array.from(location.ancestorOrigins || []),
      referrer: document.referrer,
    }));
  }
  async function signedIn(page) {
    await until(async () => {
      const s = await state(page);
      return s.token && s.path !== '/login';
    }, 'signed in');
  }
  async function signedOut(page) {
    await until(async () => {
      const s = await state(page);
      const f = await appFrame(page);
      if (!s.token && s.path !== '/login') {
        await f.evaluate(() => {
          history.pushState({}, '', '/login');
          window.dispatchEvent(new PopStateEvent('popstate'));
        });
      }
      const visible = await f.locator('.container').getByRole('button', { name: 'Sign in with Pi', exact: true }).isVisible();
      return !s.token && visible;
    }, 'signed-out login page');
  }
  async function reload(page) {
    await page.reload();
    await page.waitForLoadState('networkidle');
    await appFrame(page);
    await sleep(500);
  }
  async function signOut(page) {
    const f = await appFrame(page);
    await f.getByRole('button', { name: 'Toggle menu' }).click();
    const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/logout'));
    response.catch(() => {});
    await f.locator('#mobile-nav-menu').getByRole('button', { name: 'Sign Out' }).click();
    assert.equal((await response).status(), 200);
  }

  // Separate plain iframe context afterwards; first visit in the Pi Sandbox.
  const tabA = await open('https://sandbox.minepi.com/');
  await signedIn(tabA);
  assert.equal(count(tabA), 1);
  assert.equal((await state(tabA)).flag, null);
  assert.deepEqual(JSON.parse(await (await appFrame(tabA)).evaluate(() => sessionStorage.getItem('test_pi_init'))), { version: '2.0', sandbox: true });
  pass('first visit inside Pi Sandbox auto-signs in with sandbox mode');

  const tabB = await open('https://app-cdn.minepi.com/');
  await signedIn(tabB);
  assert.equal(count(tabB), 0);
  pass('second Pi tab restores the existing session');

  await signOut(tabA);
  await signedOut(tabA);
  await signedOut(tabB);
  assert.equal((await state(tabA)).flag, '1');
  assert.equal((await state(tabB)).flag, '1');
  assert.equal((await state(tabA)).shared, null);

  await reload(tabA);
  await signedOut(tabA);
  assert.equal(count(tabA), 1, 'reload must not call /api/auth/pi');
  assert.equal((await state(tabA)).flag, '1');
  pass('sign-out inside Pi iframe survives reload without /api/auth/pi');

  await reload(tabB);
  await signedOut(tabB);
  assert.equal(count(tabB), 0, 'receiving tab reload must not call /api/auth/pi');
  assert.equal((await state(tabB)).flag, '1');
  pass('cross-tab sign-out stays signed out after the other tab reloads');

  await (await appFrame(tabA)).locator('.container').getByRole('button', { name: 'Sign in with Pi', exact: true }).click();
  await signedIn(tabA);
  assert.equal(count(tabA), 2);
  assert.equal((await state(tabA)).flag, null);
  pass('explicit Sign in with Pi button clears the flag and signs in');

  await signOut(tabA);
  await signedOut(tabA);

  // A new tab has its own sessionStorage and still auto-signs in.
  const tabC = await open('https://app-cdn.minepi.com/');
  await signedIn(tabC);
  assert.equal(count(tabC), 1);
  assert.equal((await state(tabC)).flag, null);
  assert.deepEqual(JSON.parse(await (await appFrame(tabC)).evaluate(() => sessionStorage.getItem('test_pi_init'))), { version: '2.0' });
  pass('new Pi Browser tab auto-signs in without sandbox mode');

  await signOut(tabC);
  await signedOut(tabC);
  const plain = await open(app + '/__plain_parent');
  await signedOut(plain);
  assert.equal(count(plain), 0);
  assert.equal((await state(plain)).flag, null);
  pass('plain iframe does not auto-sign in even when the Pi SDK is loaded');

  assert.deepEqual(errors, []);
  console.log(passed + ' Pi iframe sign-out browser checks passed');

} catch (error) {
  console.error(error);
  console.error(JSON.stringify({ errors }));
  console.error(serverLog.slice(-3000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  stub.close();
}

