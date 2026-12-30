// @ts-check
// Phase 1 templates: home, hub, misura, legal, default page, 404. Uses the fixture pages in
// tests/fixtures/content/pages (synced into wp-env by env-setup.js).
import { test, expect } from '@playwright/test';

const MISURA = '/misura-esempio-letto/';
const MISURA_NO_MARKERS = '/misura-esempio-armadio/';

test.describe('site header and footer', () => {
  test('header shows the logo and the hubs in menu order, footer the legal pages', async ({ page }) => {
    await page.goto(MISURA);
    await expect(page.locator('.qm-header .qm-brand')).toHaveAttribute('href', /\/$/);
    const nav = page.getByRole('navigation', { name: 'Menu principale' });
    await expect(nav.getByRole('link')).toHaveText(['Camera da letto', 'Bagno']);
    // The current page belongs to "Camera da letto": that hub is marked.
    await expect(nav.getByRole('link', { name: 'Camera da letto' })).toHaveAttribute('aria-current', 'true');
    const footer = page.getByRole('navigation', { name: 'Informazioni' });
    await expect(footer.getByRole('link', { name: 'Privacy di prova' })).toBeVisible();
    await expect(page.locator('.qm-footer')).toContainText('Le misure sono indicative');
    const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Rome' }).format(new Date());
    await expect(page.locator('.qm-footer__copy')).toHaveText(`© ${year} QuantoMisura`);
  });

  test('skip link is the first focusable element and targets main', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium');
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveText('Vai al contenuto');
    await expect(page.locator('main#contenuto')).toHaveCount(1);
  });
});

test.describe('home', () => {
  test('uses the front_page Markdown page, the tool, hubs and top sizes', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('Pagina iniziale di prova');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.qm-tool')).toHaveCount(1);
    await expect(page.locator('#categorie + .qm-cards .qm-card__link')).toHaveText(['Camera da letto', 'Bagno']);
    await expect(page.locator('#piu-cercate + .qm-cards .qm-card__link')).toHaveCount(2);
    await expect(page.locator('.qm-crumbs')).toHaveCount(0);

    // Text before <!-- qm:tool --> sits above the tool, the rest (guide, FAQ) below it, before the hubs.
    const order = await page.locator('main').evaluate((main) =>
      Array.from(main.querySelectorAll('.qm-hero__intro, .qm-tool, .qm-home__guide, #categorie')).map((el) => el.className || el.id),
    );
    expect(order).toEqual(['qm-prose qm-hero__intro', 'qm-tool', 'qm-prose qm-home__guide', 'categorie']);
    await expect(page.locator('.qm-hero__intro')).not.toContainText('Guida di prova');
    await expect(page.locator('.qm-home__guide h2').first()).toHaveText('Guida di prova');
    // The marker itself never shows (a card description in the fixtures names it, so check these two only).
    for (const box of ['.qm-hero', '.qm-home__guide']) await expect(page.locator(box)).not.toContainText('qm:tool');

    // The FAQ below the tool feeds the FAQPage schema.
    const types = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(types.join('')).toContain('"FAQPage"');
    expect(types.join('')).toContain('Domanda di prova sulla home?');
  });
});

test.describe('misura page', () => {
  test('follows the SPEC order: answer, table, tool, ad 1, guide, ad 2, next, related, sources', async ({ page }) => {
    await page.goto(MISURA);
    await expect(page.locator('.qm-crumbs li')).toHaveText(['Home', 'Camera da letto', 'Misura di prova con marcatori']);
    await expect(page.locator('.qm-crumbs [aria-current="page"]')).toHaveText('Misura di prova con marcatori');

    const order = await page.locator('.qm-misura').evaluate((article) =>
      Array.from(article.querySelectorAll('.qm-prose > p:first-child, .qm-table, .qm-tool, .qm-ad, .qm-prose > h2, .qm-next, .qm-related, .qm-sources'))
        .map((el) => (el.tagName === 'H2' ? 'h2' : el.className.split(' ')[0] + (el.getAttribute('data-qm-ad') ? ':' + el.getAttribute('data-qm-ad') : ''))),
    );
    expect(order).toEqual([
      '',
      'qm-table',
      'qm-tool',
      'qm-ad:after-tool',
      'h2',
      'h2',
      'qm-ad:in-content',
      'h2',
      'h2',
      'qm-next',
      'qm-related',
      'qm-sources',
    ]);

    await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'bed');
    await expect(page.locator('.qm-next__link')).toHaveAttribute('href', /\/misura-esempio-armadio\/$/);
    // Missing related slugs are skipped.
    await expect(page.locator('.qm-related a')).toHaveText(['Misura di prova senza marcatori', 'Camera da letto']);
    await expect(page.locator('.qm-sources time')).toHaveText('15 dicembre 2026');
    await expect(page.locator('.qm-sources time')).toHaveAttribute('datetime', '2026-12-15');
    // One clear wording for the two dates (E-03): the byline repeats the checked date.
    await expect(page.locator('.qm-sources')).toContainText('Misure controllate il 15 dicembre 2026');
    await expect(page.locator('.qm-byline')).toContainText('misure controllate il 15 dicembre 2026');
    // No marker comment leaks into the page.
    expect(await page.content()).not.toMatch(/<!--\s*qm:/);
  });

  test('without markers the tool goes after the table and ad 2 before the middle H2', async ({ page }) => {
    await page.goto(MISURA_NO_MARKERS);
    const sequence = await page.locator('.qm-prose').evaluate((prose) =>
      Array.from(prose.children).map((el) => el.className.split(' ')[0] || el.tagName.toLowerCase()),
    );
    const table = sequence.indexOf('qm-table');
    expect(sequence.slice(table, table + 3)).toEqual(['qm-table', 'qm-tool', 'qm-ad']);
    const ads = sequence.flatMap((name, i) => (name === 'qm-ad' ? [i] : []));
    expect(ads).toHaveLength(2);
    // Two guide H2s before ad 2, two after.
    expect(sequence.slice(ads[0], ads[1]).filter((n) => n === 'h2')).toHaveLength(2);
    expect(sequence.slice(ads[1]).filter((n) => n === 'h2')).toHaveLength(2);
    // Invalid "checked" date (2026-02-30) is dropped, so no sources box.
    await expect(page.locator('.qm-sources')).toHaveCount(0);
  });

  test('ad slots are labelled, reserve space and never contain or touch inputs', async ({ page }) => {
    await page.goto(MISURA);
    const slots = page.locator('main .qm-ad:visible');
    const count = await slots.count();
    expect(count).toBeGreaterThanOrEqual(2);
    expect(count).toBeLessThanOrEqual(3);
    for (let i = 0; i < count; i += 1) {
      const slot = slots.nth(i);
      await expect(slot.locator('.qm-ad__label')).toHaveText('Pubblicità');
      const box = await slot.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(280);
      await expect(slot.locator('input, select, button, textarea')).toHaveCount(0);
      await expect(slot.locator('xpath=ancestor::*[contains(@class,"qm-tool")]')).toHaveCount(0);
    }
    // At least 24 px between the tool box and the first ad.
    const tool = await page.locator('.qm-tool').boundingBox();
    const ad = await page.locator('[data-qm-ad="after-tool"]').boundingBox();
    expect((ad?.y ?? 0) - ((tool?.y ?? 0) + (tool?.height ?? 0))).toBeGreaterThanOrEqual(24);
  });

  test('sidebar ad only on wide screens, 600 px reserved', async ({ page }) => {
    await page.goto(MISURA);
    const side = page.locator('[data-qm-ad="sidebar"]');
    const width = page.viewportSize()?.width ?? 0;
    if (width >= 1100) {
      await expect(side).toBeVisible();
      expect((await side.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(600);
    } else {
      await expect(side).toBeHidden();
    }
  });
});

test.describe('hub, legal, default page, 404', () => {
  test('hub lists its pages as cards', async ({ page }) => {
    await page.goto('/camera-da-letto/');
    await expect(page.locator('h1')).toHaveText('Camera da letto');
    await expect(page.locator('.qm-crumbs li')).toHaveText(['Home', 'Camera da letto']);
    await expect(page.locator('#tutte-le-misure + .qm-cards .qm-card__link')).toHaveText([
      'Misura di prova con marcatori',
      'Misura di prova senza marcatori',
    ]);
    await expect(page.getByRole('navigation', { name: 'Menu principale' }).getByRole('link', { name: 'Camera da letto' })).toHaveAttribute('aria-current', 'page');
  });

  test('legal page has no ads and no tool', async ({ page }) => {
    await page.goto('/privacy-esempio/');
    await expect(page.locator('h1')).toHaveText('Privacy di prova');
    await expect(page.locator('.qm-ad')).toHaveCount(0);
    await expect(page.locator('.qm-tool')).toHaveCount(0);
    await expect(page.locator('.qm-updated time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  });

  test('default page has no ads and no tool', async ({ page }) => {
    await page.goto('/prova-sincronizzazione/');
    await expect(page.locator('.qm-ad')).toHaveCount(0);
    await expect(page.locator('.qm-tool')).toHaveCount(0);
  });

  test('404 page uses the site layout', async ({ page }) => {
    await page.goto('/questa-pagina-non-esiste/');
    await expect(page.locator('.qm-header')).toHaveCount(1);
    await expect(page.locator('.qm-footer')).toHaveCount(1);
    await expect(page.locator('#categorie + .qm-cards .qm-card')).toHaveCount(2);
  });
});

test.describe('layout quality', () => {
  for (const path of ['/', MISURA, '/camera-da-letto/', '/privacy-esempio/']) {
    test(`${path}: no horizontal scroll, no layout shift, small inline CSS`, async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'horizontal overflow (px)').toBeLessThanOrEqual(0);

      const cls = await page.evaluate(
        () =>
          new Promise((resolve) => {
            let total = 0;
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                const shift = /** @type {PerformanceEntry & {value: number, hadRecentInput: boolean}} */ (entry);
                if (!shift.hadRecentInput) total += shift.value;
              }
            }).observe({ type: 'layout-shift', buffered: true });
            setTimeout(() => resolve(total), 500);
          }),
      );
      expect(cls).toBeLessThan(0.05);

      const css = await page.locator('style#qm-base').textContent();
      expect(css?.length ?? 0, 'inlined CSS bytes').toBeLessThan(14 * 1024);
      // No external stylesheets or fonts from the theme.
      await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(0);
    });
  }
});
