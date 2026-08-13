/**
 * popup-proof.mjs — Standalone Playwright proof that the app's own Pi Allow/Deny
 * popup renders on button click (no QA harness mock injected).
 *
 * Covers:
 *   1. Allow flow: type username -> click "Sign in with Pi" -> popup appears ->
 *      click Allow -> signed in (dashboard/logout visible).
 *   2. Deny flow: type username -> click "Sign in with Pi" -> popup appears ->
 *      click Deny -> NOT signed in + error visible.
 *
 * Screenshots saved to /data/.openclaw/workspace/previews/
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PREVIEWS = '/data/.openclaw/workspace/previews';
mkdirSync(PREVIEWS, { recursive: true });

const BASE_URL = 'http://localhost:5150/login';
const LAUNCH = {
  headless: true,
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
};

let passed = 0;
let failed = 0;

function assert(label, cond, detail = '') {
  if (cond) {
    console.log(`  PASS  ${label}`);
    passed++;
  } else {
    console.error(`  FAIL  ${label}${detail ? ': ' + detail : ''}`);
    failed++;
  }
}

async function runTest() {
  const browser = await chromium.launch(LAUNCH);

  // ── TEST 1: Allow flow ──────────────────────────────────────────────────────
  console.log('\n[1] ALLOW FLOW — popup appears, click Allow → signed in');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // NO pi-mock injection — we want the app's own dev mock to install window.Pi
    const page = await ctx.newPage();
    const consoleErrors = [];
    page.on('pageerror', (e) => consoleErrors.push(String(e)));

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(1500);

    // Type a dev username
    const input = page.locator('input[placeholder*="username"]').first();
    await input.fill('testpilot');
    await page.waitForTimeout(300);

    // Click "Sign in with Pi"
    const signInBtn = page.locator('button').filter({ hasText: /sign in with pi/i }).first();
    const btnEnabled = await signInBtn.isEnabled().catch(() => false);
    assert('Sign in with Pi button is enabled after typing username', btnEnabled);

    await signInBtn.click({ timeout: 5000 });
    await page.waitForTimeout(500);

    // The app's own popup should appear (NOT the QA harness popup)
    const popup = await page.waitForSelector('#pi-mock-popup [data-testid="pi-allow"]', { timeout: 5000 }).catch(() => null);
    assert('App\'s Pi popup renders on click', !!popup, popup ? 'popup visible' : 'no #pi-mock-popup');

    await page.screenshot({ path: `${PREVIEWS}/bazaarwork-pi-popup.png`, fullPage: true });
    console.log(`  📸  Screenshot saved: bazaarwork-pi-popup.png`);

    if (popup) {
      await page.click('#pi-mock-popup [data-testid="pi-allow"]');
      await page.waitForTimeout(2000);

      const signedIn = await page.evaluate(() => {
        const t = document.body.innerText.toLowerCase();
        return t.includes('logout') || t.includes('sign out') || t.includes('dashboard') ||
               t.includes('post a gig') || t.includes('welcome') ||
               !!document.querySelector('[data-signed-in]');
      });
      assert('Allow → user is signed in', signedIn);

      await page.screenshot({ path: `${PREVIEWS}/bazaarwork-pi-signedin.png`, fullPage: true });
      console.log(`  📸  Screenshot saved: bazaarwork-pi-signedin.png`);
    }

    if (consoleErrors.length > 0) {
      console.warn('  WARN  Page errors:', consoleErrors.slice(0, 3));
    }

    await ctx.close();
  }

  // ── TEST 2: Deny flow ───────────────────────────────────────────────────────
  console.log('\n[2] DENY FLOW — popup appears, click Deny → NOT signed in + error shown');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // NO pi-mock injection
    const page = await ctx.newPage();

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForTimeout(1500);

    const input = page.locator('input[placeholder*="username"]').first();
    await input.fill('testpilot');
    await page.waitForTimeout(300);

    const signInBtn = page.locator('button').filter({ hasText: /sign in with pi/i }).first();
    await signInBtn.click({ timeout: 5000 });
    await page.waitForTimeout(500);

    const popup = await page.waitForSelector('#pi-mock-popup [data-testid="pi-deny"]', { timeout: 5000 }).catch(() => null);
    assert('App\'s Pi popup renders for Deny test', !!popup);

    if (popup) {
      await page.click('#pi-mock-popup [data-testid="pi-deny"]');
      await page.waitForTimeout(1500);

      const signedOut = await page.evaluate(() => {
        const t = document.body.innerText.toLowerCase();
        // Must NOT be signed in
        return !t.includes('logout') && !t.includes('post a gig') &&
               !t.includes('my orders') && !document.querySelector('[data-signed-in]');
      });
      assert('Deny → user stays signed out', signedOut);

      const errorVisible = await page.evaluate(() => {
        const t = document.body.innerText.toLowerCase();
        return t.includes('denied') || t.includes('failed') || t.includes('error') ||
               !!document.querySelector('[style*="error"], .error, [class*="error"]');
      });
      assert('Deny → error message shown', errorVisible);

      await page.screenshot({ path: `${PREVIEWS}/bazaarwork-pi-denied.png`, fullPage: true });
      console.log(`  📸  Screenshot saved: bazaarwork-pi-denied.png`);
    }

    await ctx.close();
  }

  await browser.close();

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log('\n' + '─'.repeat(50));
  console.log(`Popup proof: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.error('[RED] Standalone popup check FAILED');
    process.exit(1);
  } else {
    console.log('[GREEN] Standalone popup check PASSED');
    process.exit(0);
  }
}

runTest().catch((e) => {
  console.error('TEST HARNESS ERROR:', e);
  process.exit(2);
});
