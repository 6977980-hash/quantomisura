// @ts-check
// Phase 5: ad units, Google CMP wiring and GA4 only after consent.
// The cookie qm_test_ads=1 makes the test mu-plugin set fake AdSense/GA4 ids. Every Google URL is
// answered by a local stub that plays the CMP (IAB TCF API) and AdSense (fills pushed units with a
// 300×250 box). Nothing reaches Google.
import { test, expect } from '@playwright/test';
import { htmlvalidate, PHP_ERROR } from './lib/html.js';

const MISURA = '/misura-esempio-letto/';
const ADSENSE = /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/;
const GTAG = /googletagmanager\.com\/gtag\/js/;

// Stub for adsbygoogle.js: CMP (TCF API from window.__qmTestConsent) + ad filling.
const STUB_ADSENSE = `(() => {
  const w = window;
  const listeners = [];
  let tc = w.__qmTestConsent;
  w.__tcfapi = (cmd, v, cb) => { if (cmd === 'addEventListener') { listeners.push(cb); cb(tc, true); } };
  w.__qmTcfUpdate = (next) => { tc = next; listeners.forEach((cb) => cb(tc, true)); };
  w.googlefc.showRevocationMessage = () => { w.__qmRevoked = (w.__qmRevoked || 0) + 1; };
  const run = (items) => items.forEach((it) => { if (typeof it === 'function') it(); else if (it && it.CONSENT_API_READY) it.CONSENT_API_READY(); });
  const q = w.googlefc.callbackQueue;
  run(q.splice(0));
  q.push = (...items) => { run(items); return q.length; };
  w.__qmFills = 0;
  const fill = () => document.querySelectorAll('ins.adsbygoogle[data-qm-pushed]:not([data-ad-status])').forEach((ins) => {
    ins.setAttribute('data-ad-status', 'filled');
    const ad = document.createElement('div');
    ad.style.cssText = 'width:300px;height:250px;max-width:100%;background:#ddd';
    ins.appendChild(ad);
    w.__qmFills += 1;
  });
  const arr = w.adsbygoogle;
  arr.push = (...a) => { Array.prototype.push.apply(arr, a); setTimeout(fill, 0); return arr.length; };
  setTimeout(fill, 0);
})();`;

const ACCEPT = {
  gdprApplies: true,
  eventStatus: 'useractioncomplete',
  purpose: { consents: { 1: true } },
  vendor: { consents: { 755: true } },
};
const REJECT = { ...ACCEPT, purpose: { consents: { 1: false } }, vendor: { consents: { 755: false } } };
const OPEN = { ...REJECT, eventStatus: 'cmpuishown' };

/**
 * Turn on the fake ids, stub Google, record its requests.
 *
 * @param {import('@playwright/test').Page} page
 * @param {object} consent TCData the stub CMP reports first.
 */
async function setup(page, consent) {
  /** @type {string[]} */
  const google = [];
  await page.context().addCookies([{ name: 'qm_test_ads', value: '1', url: test.info().project.use.baseURL || 'http://localhost:8888' }]);
  await page.addInitScript((c) => {
    // @ts-ignore test hook
    window.__qmTestConsent = c;
  }, consent);
  await page.route(/^https:\/\/[^/]*(google|doubleclick|gstatic)[^/]*\//, (route) => {
    const url = route.request().url();
    google.push(url);
    const body = ADSENSE.test(url) ? STUB_ADSENSE : GTAG.test(url) ? 'window.__qmGtag = true;' : '';
    return route.fulfill({ status: 200, contentType: 'text/javascript', body });
  });
  return google;
}

test.describe('ads off (no publisher id)', () => {
  test('no AdSense, CMP, GA4 or privacy button', async ({ page }) => {
    const res = await page.goto(MISURA);
    const html = (await res?.text()) ?? '';
    expect(html).not.toContain('google-adsense-account');
    expect(html).not.toContain('qm-ads-config');
    expect(html).not.toContain('adsbygoogle');
    await expect(page.locator('[data-qm-privacy]')).toHaveCount(0);
    await expect(page.locator('.qm-ad__label').first()).toHaveText('Pubblicità');
  });

  test('launch default: no empty ad boxes and no empty sidebar', async ({ page }) => {
    await page.context().addCookies([{ name: 'qm_test_placeholders', value: '0', url: test.info().project.use.baseURL || 'http://localhost:8888' }]);
    for (const url of ['/', MISURA]) {
      await page.goto(url);
      await expect(page.locator('.qm-ad')).toHaveCount(0);
      await expect(page.locator('.qm-aside')).toHaveCount(0);
      await expect(page.locator('h1')).toHaveCount(1);
    }
  });
});

test.describe('ads on (test ids)', () => {
  test('page is valid and clean, units carry ids, verification meta present', async ({ page }) => {
    await setup(page, ACCEPT);
    /** @type {string[]} */
    const problems = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(e.message));
    const res = await page.goto(MISURA);
    const html = (await res?.text()) ?? '';
    expect(html).not.toMatch(PHP_ERROR);
    await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute('content', 'ca-pub-0000000000000000');
    const units = page.locator('ins.adsbygoogle');
    await expect(units).toHaveCount(3);
    await expect(page.locator('[data-qm-ad="after-tool"] ins')).toHaveAttribute('data-ad-slot', '1111111111');
    await expect(page.locator('[data-qm-ad="sidebar"] ins')).toHaveAttribute('data-ad-slot', '4444444444');
    for (const ins of await units.all()) {
      await expect(ins).toHaveAttribute('data-ad-client', 'ca-pub-0000000000000000');
    }
    const report = await htmlvalidate.validateString(html);
    const messages = report.results.flatMap((r) => r.messages.map((m) => `${m.ruleId} (line ${m.line}): ${m.message}`));
    expect(messages, 'HTML validation').toEqual([]);
    // Scroll far enough that the after-tool unit enters the 600 px fill margin (the bed tool has a
    // "Tipo di letto" select since 0.14.0, so the unit sits lower on mobile).
    await page.mouse.wheel(0, 500);
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__qmFills)).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  test('AdSense waits for the first interaction', async ({ page }) => {
    const google = await setup(page, ACCEPT);
    await page.goto(MISURA, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    expect(google.filter((u) => ADSENSE.test(u))).toEqual([]);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => google.filter((u) => ADSENSE.test(u)).length).toBe(1);
    expect(google.find((u) => ADSENSE.test(u))).toContain('client=ca-pub-0000000000000000');
  });

  test('AdSense loads by itself 3 s after load (idle fallback)', async ({ page }) => {
    const google = await setup(page, ACCEPT);
    await page.goto(MISURA, { waitUntil: 'load' });
    await expect.poll(() => google.filter((u) => ADSENSE.test(u)).length, { timeout: 8000 }).toBe(1);
  });

  test('only shown slots are filled; filled ads do not move the layout', async ({ page }) => {
    await setup(page, ACCEPT);
    await page.goto(MISURA, { waitUntil: 'load' });
    await page.evaluate(() => {
      // @ts-ignore test hook
      window.__qmCls = 0;
      new PerformanceObserver((list) => {
        for (const e of /** @type {any[]} */ (list.getEntries())) {
          // @ts-ignore test hook
          if (!e.hadRecentInput) window.__qmCls += e.value;
        }
      }).observe({ type: 'layout-shift', buffered: false });
    });
    // Positions in the document (not the viewport), so scrolling does not count.
    const positions = () =>
      page.evaluate(() =>
        ['[data-qm-ad="after-tool"]', '[data-qm-ad="in-content"]', '.qm-next, .qm-related'].map((sel) => {
          const r = /** @type {Element} */ (document.querySelector(sel)).getBoundingClientRect();
          return [Math.round(r.top + scrollY), Math.round(r.height)];
        })
      );
    const before = await positions();
    // Units are filled only near the viewport: bring the first one close.
    await page.locator('[data-qm-ad="after-tool"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-qm-ad="after-tool"] ins')).toHaveAttribute('data-ad-status', 'filled');

    const sidebar = page.locator('[data-qm-ad="sidebar"] ins');
    if ((page.viewportSize()?.width ?? 0) >= 1100) {
      await expect(sidebar).toHaveAttribute('data-ad-status', 'filled');
    } else {
      await page.waitForTimeout(300);
      await expect(sidebar).not.toHaveAttribute('data-qm-pushed', '');
    }
    await page.locator('[data-qm-ad="in-content"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-qm-ad="in-content"] ins')).toHaveAttribute('data-ad-status', 'filled');
    expect(await positions()).toEqual(before);
    expect(await page.evaluate(() => /** @type {any} */ (window).__qmCls)).toBeLessThan(0.05);
  });

  test('GA4 never loads when consent is refused', async ({ page }) => {
    const google = await setup(page, REJECT);
    await page.goto(MISURA, { waitUntil: 'load' });
    await page.mouse.wheel(0, 200);
    await expect.poll(() => google.filter((u) => ADSENSE.test(u)).length).toBe(1);
    await page.waitForTimeout(500);
    expect(google.filter((u) => GTAG.test(u))).toEqual([]);
  });

  test('GA4 waits for the choice, then loads after consent', async ({ page }) => {
    const google = await setup(page, OPEN);
    await page.goto(MISURA, { waitUntil: 'load' });
    await page.mouse.wheel(0, 200);
    await expect.poll(() => google.filter((u) => ADSENSE.test(u)).length).toBe(1);
    await page.waitForTimeout(300);
    expect(google.filter((u) => GTAG.test(u))).toEqual([]);
    await page.evaluate((c) => /** @type {any} */ (window).__qmTcfUpdate(c), ACCEPT);
    await expect.poll(() => google.filter((u) => GTAG.test(u)).length).toBe(1);
    expect(google.find((u) => GTAG.test(u))).toContain('id=G-TEST1234');
    const config = await page.evaluate(() => JSON.stringify(/** @type {any} */ (window).dataLayer.map((a) => Array.from(a))));
    expect(config).toContain('"analytics_storage":"granted"');
    expect(config).toContain('"ad_storage":"denied"');
    expect(config).toContain('"allow_google_signals":false');
  });

  test('GA4 loads when GDPR does not apply', async ({ page }) => {
    const google = await setup(page, { gdprApplies: false, eventStatus: 'tcloaded' });
    await page.goto(MISURA, { waitUntil: 'load' });
    await page.mouse.wheel(0, 200);
    await expect.poll(() => google.filter((u) => GTAG.test(u)).length).toBe(1);
  });

  test('footer "Preferenze privacy" re-opens the consent message', async ({ page }) => {
    const google = await setup(page, ACCEPT);
    await page.goto(MISURA, { waitUntil: 'domcontentloaded' });
    const button = page.locator('.qm-footer [data-qm-privacy]');
    await expect(button).toHaveText('Preferenze privacy');
    await button.click();
    await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).__qmRevoked)).toBe(1);
    expect(google.filter((u) => ADSENSE.test(u))).toHaveLength(1);
  });
});
