// @ts-check
// Real content (content/pages) rendered by WordPress: every published page loads clean, is
// valid HTML, and misura pages show their chart, tool, ads, FAQ schema and sources.
// Runs only with QM_CONTENT=real after tests/bin/env-content.js (npm run e2e:content).
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { htmlvalidate, PHP_ERROR } from './lib/html.js';

const dir = new URL('../../../content/pages/', import.meta.url);
const pages = readdirSync(dir)
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const head = readFileSync(new URL(f, dir), 'utf8').split('\n---')[0];
    /** @param {string} key */
    const get = (key) => head.match(new RegExp(`^${key}:\\s*(.*)$`, 'm'))?.[1].trim() ?? '';
    return { slug: get('slug'), title: get('title'), template: get('template'), status: get('status') || 'publish', home: get('front_page') === 'true' };
  })
  .filter((p) => p.status === 'publish');

for (const p of pages) {
  const path = p.home ? '/' : `/${p.slug}/`;
  test(`${path} (real content) loads clean`, async ({ page }) => {
    /** @type {string[]} */
    const problems = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
    page.on('requestfailed', (req) => problems.push(`request failed: ${req.url()}`));

    const response = await page.goto(path, { waitUntil: 'load' });
    expect(response?.status(), 'HTTP status').toBe(200);
    const html = (await response?.text()) ?? '';
    expect(html, 'PHP warnings/notices in output').not.toMatch(PHP_ERROR);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText(p.title);

    const report = await htmlvalidate.validateString(html);
    const messages = report.results.flatMap((r) => r.messages.map((m) => `${m.ruleId} (line ${m.line}): ${m.message}`));
    expect(messages, 'HTML validation').toEqual([]);

    // No horizontal scroll on any viewport.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'horizontal overflow (px)').toBeLessThanOrEqual(0);

    if (p.template === 'templates/page-misura.php') {
      const chart = page.locator('.qm-chart img');
      await expect(chart).toHaveCount(1);
      await chart.scrollIntoViewIfNeeded();
      // Loads eagerly (desktop LCP) and offers 600/900/1200 px files (P-01, P-02).
      await expect(chart).not.toHaveAttribute('loading', 'lazy');
      await expect(chart).toHaveAttribute('srcset', /-600\.webp\?v=\w+ 600w, .*-900\.webp\?v=\w+ 900w, .*\.webp\?v=\w+ 1200w$/);
      // With srcset, naturalWidth is density-corrected (= slot width), so check that a file loaded.
      await expect.poll(() => chart.evaluate((img) => /** @type {HTMLImageElement} */ (img).naturalWidth)).toBeGreaterThan(0);
      expect(await chart.evaluate((img) => /** @type {HTMLImageElement} */ (img).currentSrc)).toMatch(/\/assets\/img\/charts\/[a-z0-9-]+\.webp\?v=\w+$/);
      await expect(chart).toHaveAttribute('alt', /.{30,}/);
      // The tool, or the bedroom planner on its own page.
      await expect(page.locator('#ci-sta, #pianta')).toHaveCount(1);
      await expect(page.locator('.qm-ad')).not.toHaveCount(0);
      await expect(page.locator('.qm-sources time')).toHaveCount(1);
      await expect(page.locator('.qm-next__link')).toHaveCount(1);
      const graph = await page.locator('script[type="application/ld+json"]').first().textContent();
      expect(graph ?? '', 'FAQPage schema').toContain('"FAQPage"');
      expect(graph ?? '').toContain('"Article"');
      // The chart sits after the table and before the tool (SPEC §3 order).
      const order = await page.evaluate(() => {
        const at = (/** @type {string} */ sel) => {
          const el = document.querySelector(sel);
          return el ? el.getBoundingClientRect().top + window.scrollY : -1;
        };
        return [at('.qm-prose table'), at('.qm-chart'), at('#ci-sta') > 0 ? at('#ci-sta') : at('#pianta')];
      });
      expect(order[0]).toBeGreaterThan(0);
      expect(order[1]).toBeGreaterThan(order[0]);
      expect(order[2]).toBeGreaterThan(order[1]);
    }

    if (p.template === 'templates/page-legal.php') {
      await expect(page.locator('.qm-ad')).toHaveCount(0);
      await expect(page.locator('#ci-sta')).toHaveCount(0);
    }

    expect(problems).toEqual([]);
  });
}

test('footer lists the legal and trust pages', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('.qm-footer__nav a');
  for (const name of ['Chi siamo', 'Metodologia e fonti', 'Contatti', 'Privacy policy', 'Cookie policy', 'Termini e condizioni', 'Disclaimer']) {
    await expect(links.filter({ hasText: name })).toHaveCount(1);
  }
});

test('hubs list their pages and the header shows the four categories', async ({ page }) => {
  await page.goto('/camera-da-letto/');
  await expect(page.locator('.qm-nav__link')).toHaveText(['Camera da letto', 'Bagno', 'Porte', 'Cucina e soggiorno']);
  await expect(page.locator('#tutte-le-misure ~ .qm-cards .qm-card')).toHaveCount(10); // 5 beds, mattresses, sheets, bed-wardrobe distance, bed-frame study, planner
});

test('bed-frame study page: Dataset schema and the bed type select', async ({ page }) => {
  await page.goto('/ingombro-letto/');
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}')['@graph'];
  const dataset = graph.find((/** @type {{'@type': string}} */ n) => n['@type'] === 'Dataset');
  expect(dataset?.name).toBe('Ingombro esterno dei letti in vendita in Italia');
  expect(dataset?.description?.length).toBeGreaterThan(50);
  expect(dataset?.distribution?.contentUrl).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/bed-frames\.json$/);
  expect(dataset?.license).toBe('https://creativecommons.org/licenses/by/4.0/');
  await expect(page.locator('#qm-bed-type option')).toHaveText(['Struttura semplice (legno o metallo)', 'Con contenitore o cassetti', 'Imbottito (tessuto o similpelle)']);
});

test('washing machine page: EPREL Dataset schema and the washer tool', async ({ page }) => {
  await page.goto('/misure-lavatrice/');
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}')['@graph'];
  const dataset = graph.find((/** @type {{'@type': string}} */ n) => n['@type'] === 'Dataset');
  expect(dataset?.name).toBe('Misure delle lavatrici in vendita in Italia (banca dati europea EPREL)');
  expect(dataset?.license).toMatch(/^https:\/\/ec\.europa\.eu\/assets\/move-ener\/eprel\/.+API_TERMS_AND_CONDITIONS_EN\.pdf$/);
  expect(dataset?.creditText).toContain('EPREL');
  expect(dataset?.distribution?.contentUrl).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/lavatrici\.json$/);
  await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'washer');
  await page.fill('#qm-was-w', '65');
  await page.fill('#qm-was-d', '55');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('Ci sta una lavatrice slim, profonda al massimo 50 cm');
});

test('table height page: chair + table tools in one box (I-02)', async ({ page }) => {
  await page.goto('/altezza-tavolo/');
  await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'chair_table');
  const json = await page.locator('#ci-sta .qm-tool__data').textContent();
  expect(Object.keys(JSON.parse(json ?? '{}'))).toEqual(['chair', 'table']);
  await expect(page.locator('#qm-tool-type')).toHaveValue('chair');
  await page.fill('#qm-cha-table', '75');
  await page.fill('#qm-cha-seat', '45');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('tra seduta e piano restano 30 cm');
  // Example: apron at 68 cm, armrests at 70 cm -> the armrests do not slide under.
  await page.getByRole('button', { name: 'Tavolo con fascia e braccioli' }).click();
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'warn');
  await expect(page.locator('.qm-result')).toContainText('Spazio per le cosce sotto la fascia: 22 cm');
  await expect(page.locator('.qm-result')).toContainText('I braccioli non passano sotto la fascia');
  await page.selectOption('#qm-tool-type', 'table');
  await page.fill('#qm-tab-w', '260');
  await page.fill('#qm-tab-l', '300');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toContainText('120 × 80 cm');
});

test('fridge page: EPREL Dataset schema and the fridge tool (free-standing and built-in)', async ({ page }) => {
  await page.goto('/misure-frigorifero/');
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}')['@graph'];
  const dataset = graph.find((/** @type {{'@type': string}} */ n) => n['@type'] === 'Dataset');
  expect(dataset?.name).toBe('Misure dei frigoriferi in vendita in Italia (banca dati europea EPREL)');
  expect(dataset?.license).toMatch(/^https:\/\/ec\.europa\.eu\/assets\/move-ener\/eprel\/.+API_TERMS_AND_CONDITIONS_EN\.pdf$/);
  expect(dataset?.creditText).toContain('EPREL');
  await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'fridge');
  await page.fill('#qm-fri-w', '70');
  await page.fill('#qm-fri-h', '200');
  await page.fill('#qm-fri-d', '70');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('Ci sta un frigorifero standard da 60 cm');
  await page.selectOption('#qm-fri-type', 'incasso');
  await page.fill('#qm-fri-w', '56');
  await page.fill('#qm-fri-h', '178');
  await page.fill('#qm-fri-d', '55');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('Ci sta un frigorifero da incasso alto fino a 178 cm');
  // T-18: without the margin the capacity is bigger: the headline gives both.
  await page.selectOption('#qm-fri-type', 'libero');
  await page.fill('#qm-fri-w', '50');
  await page.fill('#qm-fri-h', '90');
  await page.fill('#qm-fri-d', '60');
  await page.click('#ci-sta button[type="submit"]');
  // Free-standing gap 5 cm per side, 10 cm behind, 10 cm above (Ali 2026-12-21): 40 × 80 × 50 cm with the gap.
  await expect(page.locator('.qm-result__head')).toContainText('fino a 100 litri senza margine, fino a 30 litri con lo spazio consigliato');
  // I-03: the fridge table is not inlined; it is fetched from assets/data/ (columns, smaller).
  const json = JSON.parse((await page.locator('#ci-sta .qm-tool__data').textContent()) ?? '{}');
  expect(json.fridge).toBeUndefined();
  await expect(page.locator('[data-qm-panel="fridge"]')).toHaveAttribute('data-qm-src', /\/assets\/data\/fridge\.json\?v=/);
});

test('dishwasher page: EPREL Dataset schema and the dishwasher tool (built-in niche depth)', async ({ page }) => {
  await page.goto('/misure-lavastoviglie/');
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}')['@graph'];
  const dataset = graph.find((/** @type {{'@type': string}} */ n) => n['@type'] === 'Dataset');
  expect(dataset?.name).toBe('Misure delle lavastoviglie in vendita in Italia (banca dati europea EPREL)');
  expect(dataset?.license).toMatch(/^https:\/\/ec\.europa\.eu\/assets\/move-ener\/eprel\/.+API_TERMS_AND_CONDITIONS_EN\.pdf$/);
  expect(dataset?.creditText).toContain('EPREL');
  await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'dishwasher');
  await page.fill('#qm-dish-w', '60');
  await page.fill('#qm-dish-h', '82');
  await page.fill('#qm-dish-d', '55');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('Ci sta una lavastoviglie da incasso da 60 cm');
  await page.fill('#qm-dish-d', '50');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(page.locator('.qm-result')).toContainText('servono almeno 55 cm');
});

test('home tool: the fridge is in the picker, its data is fetched only when chosen', async ({ page }) => {
  /** @type {string[]} */
  const urls = [];
  page.on('request', (req) => urls.push(req.url()));
  await page.goto('/');
  for (const type of ['washer', 'fridge', 'dishwasher']) await expect(page.locator(`#qm-tool-type option[value="${type}"]`)).toHaveCount(1);
  expect(urls.filter((u) => u.includes('fridge.json'))).toEqual([]);
  await page.selectOption('#qm-tool-type', 'fridge');
  await page.locator('[data-qm-panel="fridge"] .qm-chip', { hasText: 'Spazio medio' }).click();
  await expect(page.locator('.qm-result')).toContainText('Ci sta un frigorifero standard da 60 cm');
});

test('home: short answer above the tool, the tool title on the first phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  const box = await page.locator('#ci-sta-titolo').boundingBox();
  expect(box && box.y + box.height).toBeLessThan(667);
  // No internal links above the tool: they belong below it (table, guide, cards).
  await expect(page.locator('.qm-hero__intro a')).toHaveCount(0);
  await expect(page.locator('.qm-home__guide table a').first()).toBeVisible();
});

test('bedroom planner: example plan, drag, rotate, overlap and door checks', async ({ page, isMobile }) => {
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  // Example: 350 × 400 room, double bed with storage frame (172 × 199), nightstands, wardrobe, door.
  await expect(page.locator('#qm-plan-w')).toHaveValue('350');
  await expect(plan.locator('.qm-plan__item')).toHaveCount(5);
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(plan.locator('.qm-result')).toContainText('Letto matrimoniale, passaggio a sinistra: 89 cm (comodo)');
  await expect(plan.locator('.qm-result')).toContainText('Armadio, passaggio davanti: 141 cm (comodo)');
  await expect(plan.locator('.qm-result')).toContainText('14 m²');
  // No ad right below the planner (many buttons): the first ad comes after the next heading.
  expect(await page.locator('#pianta + .qm-ad').count()).toBe(0);

  // Keyboard: move the bed 30 cm down (10 cm steps with Shift): the foot passage shrinks to 111 cm.
  const bed = plan.locator('.qm-plan__item--bed');
  await bed.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown');
  await expect(plan.locator('.qm-result')).toContainText('Armadio, passaggio davanti: 111 cm (comodo)');

  // Smaller room: the wardrobe passage becomes tight (hinged doors need 80 cm) and the area note appears.
  await page.fill('#qm-plan-d', '320');
  await page.locator('#qm-plan-d').dispatchEvent('change');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(plan.locator('.qm-result')).toContainText('14 m²');

  // Start again, then move the wardrobe onto the bed (keyboard): overlap is reported.
  await page.fill('#qm-plan-d', '400');
  await page.locator('#qm-plan-d').dispatchEvent('change');
  await plan.locator('.qm-plan__reset').click();
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await plan.locator('.qm-plan__item--wardrobe').focus();
  for (let i = 0; i < 15; i++) await page.keyboard.press('Shift+ArrowUp');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(plan.locator('.qm-result')).toContainText('si sovrappongono');

  // Mouse drag (desktop): back down, the overlap goes away.
  if (!isMobile) {
    await plan.locator('.qm-plan__stage').scrollIntoViewIfNeeded();
    const box = await plan.locator('.qm-plan__item--wardrobe .qm-plan__body').boundingBox();
    const stage = await plan.locator('.qm-plan__stage').boundingBox();
    if (!box || !stage) throw new Error('no boxes');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, stage.y + stage.height - 5, { steps: 8 });
    await page.mouse.up();
    await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
    await plan.locator('.qm-plan__item--wardrobe').focus();
  }

  // Rotate button on the selected item and remove it.
  await plan.locator('.qm-plan__sel button', { hasText: 'Ruota 90°' }).click();
  await plan.locator('.qm-plan__sel button', { hasText: 'Togli' }).click();
  await expect(plan.locator('.qm-plan__item')).toHaveCount(4);
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');

  // Add a desk: it goes to a free spot.
  await page.selectOption('#qm-plan-add', 'desk');
  await plan.locator('.qm-plan__add').click();
  await expect(plan.locator('.qm-plan__item')).toHaveCount(5);
  await expect(plan.locator('.qm-result')).toContainText('Scrivania');
});
