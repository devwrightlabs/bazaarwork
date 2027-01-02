// Two-tab browser test against a local production build with an in-memory database.
// Usage: npm run build && node test/saved-searches-cross-tab.browser.mjs
// Optional: CROSS_TAB_MODE=both|storage|broadcast runs only that mode.
// Optional: PLAYWRIGHT_MODULE=/path/to/playwright-core CHROME_PATH=/usr/bin/google-chrome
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
const A = 'Alice cross-tab search';
const B = 'Bob cross-tab search';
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
let passed = 0;
let layouts = 0;
const errors = [];

function pass(label) {
  passed++;
  console.log('PASS ' + label);
}

async function scenario(mode) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const heldGigRoutes = [];
  let holdGigs = false;
  try {
    await context.addInitScript(({ mode, A, B }) => {
      if (location.protocol !== 'http:') return;
      if (!localStorage.getItem('test_initialized')) {
        const now = new Date().toISOString();
        const search = (id, name, query) => JSON.stringify([{
          id, name, query, category: '', minBudget: 0, maxBudget: 500,
          sort: 'relevance', minRating: 0, deliveryDays: 30, savedAt: now, lastCheckedAt: now,
        }]);
        localStorage.setItem('bazaarwork_saved_searches_v2:pi_alice_001', search('alice', A, 'alicequery'));
        localStorage.setItem('bazaarwork_saved_searches_v2:pi_bob_002', search('bob', B, 'bobquery'));
        localStorage.setItem('test_initialized', '1');
      }
      if (mode === 'storage') {
        Object.defineProperty(window, 'BroadcastChannel', { value: undefined, configurable: true });
      }
      if (mode === 'broadcast') {
        const add = window.addEventListener.bind(window);
        window.addEventListener = (type, listener, options) => {
          if (type === 'storage') {
            // Allow only the synthetic event used by this test to recheck saved searches.
            return add(type, (event) => {
              if (!event.isTrusted) {
                if (typeof listener === 'function') listener.call(window, event);
                else listener.handleEvent(event);
              }
            }, options);
          }
          return add(type, listener, options);
        };
      }
      window.__authMessages = [];
      if (window.BroadcastChannel) {
        const monitor = new window.BroadcastChannel('bazaarwork_auth');
        monitor.onmessage = (event) => window.__authMessages.push(event.data);
      }
      window.__queryLog = [];
      const originalFetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = String(input instanceof Request ? input.url : input);
        if (url.includes('/api/gigs?')) {
          const entry = { url, aborted: false };
          window.__queryLog.push(entry);
          init?.signal?.addEventListener('abort', () => { entry.aborted = true; }, { once: true });
        }
        return originalFetch(input, init);
      };
    }, { mode, A, B });

    await context.route('https://sdk.minepi.com/pi-sdk.js', (route) => route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: 'window.Pi={init:async()=>{},authenticate:async()=>({accessToken:sessionStorage.getItem("test_pi_user")||"tok_a"})};',
    }));

    const open = async (path) => {
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on('console', (m) => { if (m.type() === 'error') errors.push(mode + ': ' + m.text()); });
      page.on('pageerror', (e) => errors.push(mode + ': ' + String(e)));
      await page.goto(base + path);
      await page.waitForLoadState('networkidle');
      return page;
    };
    const spa = async (page, path) => {
      await page.evaluate((p) => {
        const state = { usr: null, key: Math.random().toString(36).slice(2), idx: (history.state?.idx || 0) + 1 };
        history.pushState(state, '', p);
        window.dispatchEvent(new PopStateEvent('popstate', { state }));
      }, path);
      await page.waitForURL(base + path);
    };
    const login = async (page, token) => {
      await spa(page, '/login');
      await page.evaluate((t) => sessionStorage.setItem('test_pi_user', t), token);
      await page.locator('.container').getByRole('button', { name: 'Sign in with Pi', exact: true }).click();
      await page.waitForURL((u) => u.pathname !== '/login');
      await page.waitForLoadState('networkidle');
    };
    const logout = async (page, expectTokenChange = true) => {
      await page.getByRole('button', { name: 'Toggle menu' }).click();
      const response = page.waitForResponse((r) => r.url().endsWith('/api/auth/logout'));
      await page.locator('#mobile-nav-menu').getByRole('button', { name: 'Sign Out' }).click();
      await response;
      await page.waitForFunction(() => !localStorage.getItem('bw_session_token'));
    };
    const chip = (page, name) => page.locator('.saved-search-chip').filter({ hasText: name });
    const inspect = async (page, label, expected) => {
      if (expected) await chip(page, expected).waitFor({ state: 'visible' });
      else await chip(page, A).waitFor({ state: 'hidden' });
      await sleep(150);
      const data = await page.evaluate(() => ({
        chips: [...document.querySelectorAll('.saved-search-chip-name')].map((e) => e.textContent),
        width: innerWidth,
        height: innerHeight,
        doc: document.documentElement.scrollWidth,
        body: document.body.scrollWidth,
        marker: window.__documentMarker,
        url: location.pathname,
      }));
      assert.deepEqual(data.chips, expected ? [expected] : [], label);
      assert.equal(data.width, 390);
      assert.equal(data.height, 844);
      assert.ok(data.doc <= 390 && data.body <= 390, label + ': horizontal overflow');
      layouts++;
      pass(mode + ': ' + label);
    };
    const mark = async (page) => page.evaluate(() => {
      window.__documentMarker = Math.random().toString(36);
      return window.__documentMarker;
    });
    const unchanged = async (page, marker) => {
      assert.equal(await page.evaluate(() => window.__documentMarker), marker, 'tab must not reload');
    };
    const aliceQueries = (page) => page.evaluate(() => window.__queryLog.filter((q) => q.url.includes('q=alicequery')));

    const tabA = await open('/login');
    await login(tabA, 'tok_a');
    await spa(tabA, '/browse');
    const tabB = await open('/browse');
    await inspect(tabA, 'tab A shows Alice', A);
    await inspect(tabB, 'tab B shows Alice', A);
    const markerB = await mark(tabB);
    await tabB.waitForLoadState('networkidle');

    await tabB.route('**/api/gigs?**', async (route) => {
      const url = new URL(route.request().url());
      if (holdGigs && url.searchParams.get('q') === 'alicequery') {
        heldGigRoutes.push(route);
        return;
      }
      await route.continue();
    });
    holdGigs = true;
    await tabB.evaluate(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bazaarwork_saved_searches_v2:pi_alice_001' }));
    });
    for (let i = 0; i < 50 && heldGigRoutes.length === 0; i++) await sleep(100);
    assert.ok(heldGigRoutes.length > 0, 'tab B started a new-match query');

    // Keep a fallback token in tab B to verify that cross-tab sign-out removes it.
    await tabB.evaluate(() => sessionStorage.setItem('bw_session_token', localStorage.getItem('bw_session_token')));

    await logout(tabA);
    await inspect(tabB, 'tab B hides Alice immediately after tab A signs out', null);
    await unchanged(tabB, markerB);
    pass(mode + ': tab B did not reload');
    const stopped = await aliceQueries(tabB);
    assert.equal(stopped.at(-1).aborted, true, 'pending query for Alice was aborted');
    assert.equal(await tabB.evaluate(() => sessionStorage.getItem('bw_session_token')), null);
    pass(mode + ': pending queries aborted and tab fallback session cleared');

    holdGigs = false;
    for (const route of heldGigRoutes.splice(0)) await route.abort().catch(() => {});
    await tabB.evaluate(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'bazaarwork_saved_searches_v2:pi_alice_001' }));
    });
    await sleep(400);
    assert.equal((await aliceQueries(tabB)).length, stopped.length, 'no new queries for signed-out user');
    pass(mode + ': no further queries for signed-out Alice');

    // Hold the new account lookup to prove Alice stays hidden while Bob is loading.
    let releaseMe;
    const meGate = new Promise((resolve) => { releaseMe = resolve; });
    let holdMe = true;
    await tabB.route('**/api/auth/me', async (route) => {
      if (holdMe) await meGate;
      await route.continue().catch(() => {});
    });
    await tabA.waitForLoadState('networkidle');
    await login(tabA, 'tok_b');
    await inspect(tabB, 'tab B shows no previous account while new account loads', null);
    holdMe = false;
    releaseMe();
    await inspect(tabB, 'signing in as Bob in tab A shows Bob in tab B', B);
    const storedNotice = await tabB.evaluate(() => JSON.parse(localStorage.getItem('bw_auth_sync')));
    assert.deepEqual(Object.keys(storedNotice).sort(), ['id', 'type']);
    assert.equal(storedNotice.type, 'signin');
    if (mode !== 'storage') {
      const notices = await tabB.evaluate(() => window.__authMessages.filter((m) => m.type === 'signin'));
      assert.ok(notices.length > 0);
      for (const notice of notices) assert.deepEqual(Object.keys(notice).sort(), ['id', 'type']);
    }
    pass(mode + ': sign-in notification contains no user identifiers');
    await unchanged(tabB, markerB);

    // Force a direct switch while tab B continues to see the previous credential.
    await tabB.evaluate(({ A, B }) => {
      const previousToken = localStorage.getItem('bw_session_token');
      const originalGet = Storage.prototype.getItem;
      const originalFetch = window.fetch;
      const state = { started: false, available: false, hidden: false, restoredPrevious: false, auth: [], timeline: [] };
      const record = (addedNames = []) => {
        const shown = [...document.querySelectorAll('.saved-search-chip-name')].map((el) => el.textContent);
        if (shown.length === 0) state.hidden = true;
        if (state.hidden && (shown.includes(B) || addedNames.includes(B))) state.restoredPrevious = true;
        const value = shown.join('|');
        if (state.timeline.at(-1) !== value) state.timeline.push(value);
      };
      Storage.prototype.getItem = function (key) {
        if (this === window.localStorage && key === 'bw_session_token' && !state.available) return previousToken;
        return originalGet.call(this, key);
      };
      window.fetch = function (input, init) {
        const url = String(input instanceof Request ? input.url : input);
        if (!url.includes('/api/auth/me')) return originalFetch.call(this, input, init);
        if (!state.started) {
          state.started = true;
          setTimeout(() => { state.available = true; }, 350);
        }
        return originalFetch.call(this, input, init).then((response) => {
          response.clone().json().then((data) => state.auth.push(data.user?.piUid ?? null)).catch(() => {});
          return response;
        });
      };
      const observer = new MutationObserver((mutations) => {
        const added = [];
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (!(node instanceof Element)) continue;
            const chips = node.matches('.saved-search-chip-name') ? [node] : [...node.querySelectorAll('.saved-search-chip-name')];
            for (const chip of chips) added.push(chip.textContent);
          }
        }
        record(added);
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      window.__delayedSwitch = {
        state,
        stop() {
          record();
          observer.disconnect();
          Storage.prototype.getItem = originalGet;
          window.fetch = originalFetch;
          return state;
        },
      };
    }, { A, B });

    const directSwitch = async (piToken) => tabA.evaluate(async (piToken) => {
      const res = await fetch('/api/auth/pi', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: piToken }),
      });
      if (!res.ok) throw new Error('login failed');
      const data = await res.json();
      localStorage.setItem('bw_session_token', data.sessionToken);
      const message = { type: 'signin', id: 'delayed-switch-' + Date.now() + '-' + Math.random() };
      if (window.BroadcastChannel) {
        const channel = new BroadcastChannel('bazaarwork_auth');
        channel.postMessage(message);
        setTimeout(() => channel.close(), 1000);
      }
      localStorage.setItem('bw_auth_sync', JSON.stringify(message));
    }, piToken);

    let delayed;
    try {
      await directSwitch('tok_a');
      await chip(tabB, A).waitFor({ state: 'visible' });
      await sleep(200);
    } finally {
      delayed = await tabB.evaluate(() => window.__delayedSwitch.stop());
    }
    assert.equal(delayed.available, true);
    assert.equal(delayed.hidden, true, 'saved searches were hidden during the switch');
    assert.equal(delayed.auth[0], 'pi_bob_002', 'first check returned the previous account');
    assert.equal(delayed.auth.at(-1), 'pi_alice_001');
    assert.equal(delayed.restoredPrevious, false, 'previous saved searches reappeared: ' + JSON.stringify(delayed));
    await inspect(tabB, 'delayed direct account switch never restores previous saved searches', A);
    await unchanged(tabB, markerB);

    // Restore Bob for the remaining scenarios.
    await directSwitch('tok_b');
    await chip(tabB, B).waitFor({ state: 'visible' });

    if (mode === 'both') {
      // Direct account change, without an intervening sign-out.
      await tabB.evaluate(() => { window.__oldBobChip = document.querySelector('.saved-search-rail'); });
      let releaseDirect;
      const directGate = new Promise((resolve) => { releaseDirect = resolve; });
      let holdDirect = true;
      await tabB.route('**/api/auth/me', async (route) => {
        if (holdDirect) await directGate;
        await route.fallback();
      });

      // The UI signs out before allowing another account to sign in. Switch the
      // session directly here and deliver the notifications that the app sends.
      await tabA.evaluate(async () => {
        const res = await fetch('/api/auth/pi', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken: 'tok_a' }),
        });
        if (!res.ok) throw new Error('login failed');
        const data = await res.json();
        localStorage.setItem('bw_session_token', data.sessionToken);
        const message = {
          type: 'signin', userId: data.user.id, piUid: data.user.piUid,
          id: 'direct-switch-' + Date.now(),
        };
        const channel = new BroadcastChannel('bazaarwork_auth');
        channel.postMessage(message);
        channel.close();
        localStorage.setItem('bw_auth_sync', JSON.stringify(message));
      });
      await inspect(tabB, 'direct account switch clears Bob before Alice loads', null);
      holdDirect = false;
      releaseDirect();
      await inspect(tabB, 'direct account switch remounts with Alice', A);
      assert.equal(await tabB.evaluate(() => window.__oldBobChip.isConnected), false);
      await unchanged(tabB, markerB);

      await tabA.reload();
      await spa(tabA, '/browse');

      await tabB.goto(base + '/saved');
      await tabB.locator('.saved-search-card-title').filter({ hasText: A }).waitFor();
      const savedMarker = await mark(tabB);
      await logout(tabA);
      await tabB.waitForURL('**/login');
      assert.equal((await tabB.locator('body').innerText()).includes(A), false);
      await unchanged(tabB, savedMarker);
      pass('both: cross-tab sign-out hides saved page and redirects without reload');
    }
    if (process.env.SCREENSHOT_PATH && mode === 'both') {
      await tabB.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
    }
  } finally {
    await context.close();
  }
}

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base + '/api/health')).ok) { ready = true; break; }
    } catch { /* server starting */ }
    if (server.exitCode !== null) break;
    await sleep(200);
  }
  assert.ok(ready, 'local server started');
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
  browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const allModes = ['both', 'storage', 'broadcast'];
  const selected = process.env.CROSS_TAB_MODE;
  if (selected) assert.ok(allModes.includes(selected), 'Unknown CROSS_TAB_MODE: ' + selected);
  for (const mode of selected ? [selected] : allModes) await scenario(mode);
  assert.deepEqual(errors, []);
  console.log(passed + ' cross-tab browser checks passed; ' + layouts + ' layouts at 390x844; ' + errors.length + ' console errors');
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
