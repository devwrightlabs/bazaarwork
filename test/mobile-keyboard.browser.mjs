// Keyboard interaction test against a local production build.
// Usage: npm run build && npm run test:browser-keyboard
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

async function state(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('.page-mobile-thumb-cta');
    return {
      exists: Boolean(bar),
      visible: Boolean(bar && getComputedStyle(bar).display !== 'none'),
      footer: getComputedStyle(document.querySelector('footer')).paddingBottom,
      scroll: getComputedStyle(document.documentElement).scrollPaddingBottom,
    };
  });
}
async function waitVisible(page, visible) {
  await page.waitForFunction(expected => {
    const bar = document.querySelector('.page-mobile-thumb-cta');
    return Boolean(bar) && (getComputedStyle(bar).display !== 'none') === expected;
  }, visible);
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

  for (const [width, height] of [[390, 844], [375, 812]]) {
    for (const mode of ['visual', 'fallback']) {
      const label = width + 'x' + height + ' ' + mode;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      await context.addInitScript((mode) => {
        if (mode === 'fallback') {
          Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
          return;
        }
        const vv = new EventTarget();
        let simulatedHeight = null;
        Object.defineProperty(vv, 'height', { get: () => simulatedHeight ?? window.innerHeight });
        Object.defineProperty(vv, 'width', { get: () => window.innerWidth });
        vv.scale = 1;
        vv.offsetTop = 0;
        vv.offsetLeft = 0;
        vv.pageTop = 0;
        vv.pageLeft = 0;
        const active = new Set();
        const add = vv.addEventListener.bind(vv);
        const remove = vv.removeEventListener.bind(vv);
        vv.addEventListener = (type, fn, ...rest) => {
          if (type === 'resize') active.add(fn);
          add(type, fn, ...rest);
        };
        vv.removeEventListener = (type, fn, ...rest) => {
          if (type === 'resize') active.delete(fn);
          remove(type, fn, ...rest);
        };
        window.__keyboardTest = {
          set(height) {
            simulatedHeight = height;
            vv.dispatchEvent(new Event('resize'));
          },
          listeners() { return active.size; },
        };
        Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
      }, mode);

      const page = await context.newPage();
      page.on('pageerror', e => errors.push(String(e)));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(base + '/', { waitUntil: 'networkidle' });
      await waitVisible(page, true);
      const initial = await state(page);
      check(initial.footer === '96px', label + ': CTA initially visible with footer padding');

      if (mode === 'visual' && width === 390 && process.env.SCREENSHOT_DIR) {
        await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/cta-visible-390x844.png' });
      }

      await page.getByRole('button', { name: /toggle menu/i }).click();
      const search = page.locator('#mobile-nav-menu input');
      await search.focus();

      if (mode === 'visual') {
        await page.evaluate(() => window.__keyboardTest.set(window.innerHeight - 80));
        await sleep(50);
        check((await state(page)).visible, label + ': small viewport change keeps CTA visible');

        await page.evaluate(() => window.__keyboardTest.set(window.innerHeight - 320));
        await waitVisible(page, false);
        const hidden = await state(page);
        check(!hidden.visible && hidden.footer === '24px' && hidden.scroll !== '96px', label + ': focused search and shrinking viewport hide CTA and footer padding');

        if (width === 390 && process.env.SCREENSHOT_DIR) {
          await page.screenshot({ path: process.env.SCREENSHOT_DIR + '/cta-hidden-keyboard-390x844.png' });
        }

        await page.evaluate(() => window.__keyboardTest.set(null));
        await waitVisible(page, true);
        const restored = await state(page);
        check(restored.visible && restored.footer === '96px', label + ': closing keyboard restores CTA while input remains focused');

        check(await page.evaluate(() => window.__keyboardTest.listeners()) === 1, label + ': one viewport listener while CTA is mounted');
        // Navigate within the app by clicking a menu link that leads to a page without the sticky CTA.
        await page.locator('#mobile-nav-menu').getByRole('link', { name: 'Browse Gigs', exact: true }).click();
        await page.waitForURL('**/browse');
        await page.waitForFunction(() => !document.querySelector('.page-mobile-thumb-cta'));
        check(await page.evaluate(() => window.__keyboardTest.listeners()) === 0, label + ': viewport listener removed after leaving the page');

        await page.goto(base + '/login', { waitUntil: 'networkidle' });
        await waitVisible(page, true);
        await page.getByRole('button', { name: /toggle menu/i }).click();
        await page.locator('#mobile-nav-menu input').focus();
        await page.evaluate(() => window.__keyboardTest.set(window.innerHeight - 320));
        await waitVisible(page, false);
        check((await state(page)).footer === '24px', label + ': login CTA also hides for the keyboard');
        await page.evaluate(() => window.__keyboardTest.set(null));
        await waitVisible(page, true);
        check(await page.locator('button').filter({ hasText: /^Sign in with Pi$/ }).count() === 1, label + ': login retains a single sign-in button');
      } else {
        await waitVisible(page, false);
        const hidden = await state(page);
        check(!hidden.visible && hidden.footer === '24px', label + ': focusing text input hides CTA without visualViewport');

        await page.evaluate(() => {
          const second = document.createElement('textarea');
          second.id = 'second-text-field';
          document.querySelector('#main').appendChild(second);
        });
        await page.locator('#second-text-field').focus();
        await sleep(50);
        check(!(await state(page)).visible, label + ': moving between text fields keeps CTA hidden');

        await page.locator('#second-text-field').blur();
        await waitVisible(page, true);
        check((await state(page)).footer === '96px', label + ': blurring text field restores CTA and footer padding');

        await page.evaluate(() => {
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.id = 'test-checkbox';
          document.querySelector('#main').appendChild(checkbox);
        });
        await page.locator('#test-checkbox').focus();
        await sleep(50);
        check((await state(page)).visible, label + ': focusing a checkbox keeps CTA visible');

        await search.focus();
        await waitVisible(page, false);
        // Follow a client-side link without clicking the page first, so the input is still focused.
        check(await search.evaluate(el => document.activeElement === el), label + ': search input remains focused before navigation');
        await page.locator('#mobile-nav-menu').getByRole('link', { name: 'Sign In with Pi', exact: true }).evaluate(el => el.click());
        await page.waitForURL('**/login');
        await page.locator('.login-thumb-cta').waitFor({ state: 'visible' });
        const destination = await state(page);
        check(destination.visible && destination.footer === '96px', label + ': navigating away with a focused input restores CTA on the destination');
        check(await page.locator('.page-mobile-thumb-cta.keyboard-hidden').count() === 0, label + ': destination has no hidden keyboard state');

        await page.getByRole('button', { name: /toggle menu/i }).click();
        await page.waitForSelector('#mobile-nav-menu input');
        await page.locator('#mobile-nav-menu input').focus();
        await waitVisible(page, false);
        await page.locator('#mobile-nav-menu').getByRole('link', { name: 'Browse Gigs', exact: true }).evaluate((el) => el.click());
        await page.waitForURL('**/browse');
        await page.waitForFunction(() => !document.querySelector('.page-mobile-thumb-cta'));
        await page.goBack();
        await page.waitForURL('**/login');
        await waitVisible(page, true);
        const returned = await state(page);
        check(returned.visible && returned.footer === '96px', label + ': leaving a hidden CTA and returning restores CTA and footer padding');


      }
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log(passed + ' mobile keyboard browser checks passed; 0 console errors');
} catch (error) {
  console.error(error);
  console.error(JSON.stringify({ errors }));
  console.error(serverLog.slice(-3000));
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
