// Usage: npm run build && node test/browse-toolbar.browser.mjs
// Optional: PLAYWRIGHT_MODULE, CHROME_PATH, BROWSE_TOOLBAR_SCREENSHOT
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
let browser;
const failures = [];
const pageErrors = [];
let checks = 0;

async function measure(page, label) {
  const result = await page.evaluate(() => {
    const list = document.querySelector('button[aria-label="List view"]');
    const toolbar = list.parentElement.parentElement;
    const filters = document.querySelector('.browse-mobile-row');
    const issues = [];
    const visible = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';

    for (const [name, section] of [['sort and view', toolbar], ['filters', filters]]) {
      if (!section || !visible(section)) { issues.push(name + ': controls are not visible'); continue; }
      const bounds = section.parentElement.getBoundingClientRect();
      const rect = section.getBoundingClientRect();
      if (section.scrollWidth > section.clientWidth + 1) {
        issues.push(name + ': content width ' + section.scrollWidth + ' exceeds container width ' + section.clientWidth);
      }
      const left = Math.max(0, bounds.left);
      const right = Math.min(window.innerWidth, bounds.right);
      for (const e of [section, ...section.querySelectorAll('*')]) {
        if (e.parentElement && e.parentElement.closest('svg')) continue;
        if (!visible(e)) continue;
        const r = e.getBoundingClientRect();
        const title = e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40) || e.tagName;
        if (r.left < left - 1 || r.right > right + 1 || r.left < rect.left - 1 || r.right > rect.right + 1) {
          issues.push(name + ': "' + title + '" (' + r.left.toFixed(1) + '-' + r.right.toFixed(1) + ') is outside ' + left.toFixed(1) + '-' + right.toFixed(1));
        }
        for (let parent = e.parentElement; parent; parent = parent.parentElement) {
          const ps = getComputedStyle(parent);
          if (['hidden', 'clip', 'auto', 'scroll'].includes(ps.overflowX)) {
            const pr = parent.getBoundingClientRect();
            if (r.left < pr.left - 1 || r.right > pr.right + 1) {
              issues.push(name + ': "' + title + '" is clipped by ' + (parent.className || parent.tagName));
              break;
            }
          }
        }
        if (e.matches('button, a, select, input')) {
          if (r.width < 43.99 || r.height < 43.99) issues.push(name + ': "' + title + '" tap target is ' + r.width + 'x' + r.height);
          if ((e.matches('button, a')) && e.scrollWidth > e.clientWidth + 1) issues.push(name + ': "' + title + '" content is wider than the control');
        }
      }
    }
    const rail = document.querySelector('.browse-chip-rail');
    if (rail && visible(rail)) {
      const r = rail.getBoundingClientRect();
      if (r.left < -1 || r.right > window.innerWidth + 1) issues.push('Category rail is outside the viewport');
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) {
      issues.push('Page scrolls horizontally: ' + document.documentElement.scrollWidth + ' > ' + document.documentElement.clientWidth);
    }
    return { issues: [...new Set(issues)] };
  });
  checks++;
  if (result.issues.length) {
    failures.push(label + ': ' + result.issues.join('; '));
    console.error('FAIL ' + label + ': ' + result.issues.join('; '));
  } else {
    console.log('PASS ' + label);
  }
}

try {
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
  browser = await playwright.chromium.launch({
    headless: true, ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  for (const signedIn of [true, false]) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => pageErrors.push(String(e)));
      const user = { id: 'toolbar_user', username: 'toolbar_user', displayName: 'Toolbar User', avatar: '', bio: '', country: '', piUid: 'toolbar-pi', isClient: true, isFreelancer: true, freelancerStatus: 'approved', portfolio: [], skills: [], verifiedSkills: [] };
      await context.route('**/*', async route => {
        const u = new URL(route.request().url());
        const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
        if (u.origin !== base) return route.abort();
        if (!u.pathname.startsWith('/api/')) return route.continue();
        const p = u.pathname;
        if (p === '/api/auth/me') return json({ user: signedIn ? user : null, piMode: 'live' });
        if (p === '/api/categories') return json([
          { id: 'design', name: 'Design', icon: '', slug: 'design', gigCount: 3 },
          { id: 'dev', name: 'Development', icon: '', slug: 'dev', gigCount: 2 },
          { id: 'writing', name: 'Writing', icon: '', slug: 'writing', gigCount: 1 },
        ]);
        if (['/api/gigs', '/api/me/saved', '/api/me/gigs', '/api/me/saved/ids'].includes(p)) return json([]);
        if (p.includes('saved-searches') || p.includes('savedSearches')) return json({ searches: [], savedSearches: [] });
        if (p === '/api/features') return json({ flags: {} });
        return json({});
      });

      for (const filtered of [false, true]) {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto(base + (filtered ? '/browse/design?q=logo' : '/browse'), { waitUntil: 'networkidle' });
        const toolbar = page.locator('button[aria-label="List view"]').locator('xpath=../..');
        await toolbar.waitFor();
        if (signedIn) await toolbar.getByRole('link', { name: 'Saved' }).waitFor();
        await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
        if (filtered) await page.getByRole('button', { name: 'Reset all filters' }).waitFor();

        const widths = filtered ? [375, 430] : [375, 390, 414, 430];
        for (const width of widths) {
          await page.setViewportSize({ width, height: 812 });
          await page.evaluate(() => document.fonts.ready);
          const label = (signedIn ? 'signed in' : 'guest') + ', ' + (filtered ? 'active filters' : 'default') + ', ' + width + 'px';
          if (!filtered && width === 375 && signedIn && process.env.BROWSE_TOOLBAR_SCREENSHOT) {
            await page.evaluate(() => {
              const e = document.querySelector('.browse-mobile-controls');
              window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - 180));
            });
            await page.screenshot({ path: process.env.BROWSE_TOOLBAR_SCREENSHOT });
          }
          await measure(page, label);
          if (!signedIn && !filtered && width !== 375) continue;
          await page.selectOption('select[aria-label="Sort gigs"]', 'budget_desc');
          // Dispatch directly so the baseline overflow is reported by the layout assertions.
          await page.getByRole('button', { name: 'List view' }).dispatchEvent('click');
          assert.equal(await page.getByRole('button', { name: 'List view' }).getAttribute('aria-pressed'), 'true');
          await measure(page, label + ', longest sort and list view');
          await page.getByRole('button', { name: 'Grid view' }).dispatchEvent('click');
          await page.selectOption('select[aria-label="Sort gigs"]', 'relevance');
        }
      }
    } finally {
      await context.close();
    }
  }
  if (pageErrors.length) failures.push('Page errors: ' + pageErrors.join('; '));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
if (failures.length) {
  console.error(failures.length + ' browse toolbar checks failed');
  process.exitCode = 1;
} else {
  console.log(checks + ' browse toolbar layout checks passed');
}
