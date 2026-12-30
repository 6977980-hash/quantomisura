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
    return { slug: get('slug'), title: get('title'), item: get('item'), template: get('template'), status: get('status') || 'publish', home: get('front_page') === 'true' };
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
      // Loads eagerly (desktop LCP; lazily on the planner page, where it is below the planner) and offers 600/900/1200 px files (P-01, P-02).
      const planner = p.item === 'planner';
      if (planner) await expect(chart).toHaveAttribute('loading', 'lazy');
      else await expect(chart).not.toHaveAttribute('loading', 'lazy');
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
      // The chart sits after the table and before the tool (SPEC §3 order); the planner comes before both.
      const order = await page.evaluate(() => {
        const at = (/** @type {string} */ sel) => {
          const el = document.querySelector(sel);
          return el ? el.getBoundingClientRect().top + window.scrollY : -1;
        };
        return [at('.qm-prose table'), at('.qm-chart'), at('#ci-sta') > 0 ? at('#ci-sta') : at('#pianta')];
      });
      expect(order[0]).toBeGreaterThan(0);
      expect(order[1]).toBeGreaterThan(order[0]);
      if (planner) expect(order[2]).toBeLessThan(order[0]);
      else expect(order[2]).toBeGreaterThan(order[1]);
      // Never an ad beside the planner's buttons.
      if (planner) await expect(page.locator('.qm-aside')).toHaveCount(0);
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

test('hubs list their pages and the header shows the four categories and the planner', async ({ page }) => {
  await page.goto('/camera-da-letto/');
  await expect(page.locator('.qm-nav__link')).toHaveText(['Camera da letto', 'Bagno', 'Porte', 'Cucina e soggiorno', 'Pianta 2D']);
  await expect(page.locator('#tutte-le-misure ~ .qm-cards .qm-card')).toHaveCount(10); // 5 beds, mattresses, sheets, bed-wardrobe distance, bed-frame study, planner
});

test('bed-frame study page: Dataset schema and the bed type select', async ({ page }) => {
  await page.goto('/ingombro-letto/');
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? '{}')['@graph'];
  const dataset = graph.find((/** @type {{'@type': string}} */ n) => n['@type'] === 'Dataset');
  expect(dataset?.name).toBe('Ingombro esterno dei letti in vendita in Italia');
  expect(dataset?.description?.length).toBeGreaterThan(50);
  expect(dataset?.distribution?.contentUrl).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/[0-9a-f]{40}\/.+\/bed-frames\.json$/);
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
  expect(dataset?.distribution?.contentUrl).toMatch(/^https:\/\/raw\.githubusercontent\.com\/.+\/[0-9a-f]{40}\/.+\/lavatrici\.json$/);
  await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'washer');
  await page.fill('#qm-was-w', '65');
  await page.fill('#qm-was-d', '55');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('.qm-result')).toContainText('Ci sta una lavatrice slim, profonda al massimo 50 cm');
  await expect(page.locator('.qm-result')).toContainText('Compatibilità stimata');
  await page.fill('#qm-was-w', '30');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(page.locator('.qm-result__head')).toHaveText('Tra i modelli analizzati, nessuna lavatrice risulta compatibile: lo spazio è troppo piccolo.');
  await expect(page.locator('.qm-result')).not.toContainText('Compatibilità stimata');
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
  await expect(page.locator('.qm-result')).toContainText('Compatibilità stimata');
  // Level from the number of models with the recommended space; a limited choice is said in the headline.
  await page.fill('#qm-fri-h', '123');
  await page.fill('#qm-fri-d', '56');
  await page.locator('.qm-tool button[type="submit"]').first().click();
  await expect(page.locator('.qm-result__head')).toContainText('Ci sta un frigorifero da incasso alto fino a 123 cm');
  await page.fill('#qm-fri-w', '55');
  await page.locator('.qm-tool button[type="submit"]').first().click();
  await expect(page.locator('.qm-result__head')).toContainText('La scelta è limitata: 39 modelli con lo spazio consigliato');
  await expect(page.locator('.qm-result')).toContainText('Solo senza margine: 737 modelli');
  await page.fill('#qm-fri-w', '30');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(page.locator('.qm-result__head')).toHaveText('Tra i modelli analizzati, nessun frigorifero da incasso risulta compatibile con questa nicchia.');
  await expect(page.locator('.qm-result')).not.toContainText('Compatibilità stimata');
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
  await expect(page.locator('.qm-result')).toContainText('Compatibilità stimata');
  await page.fill('#qm-dish-w', '30');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(page.locator('.qm-result__head')).toHaveText('Tra i modelli analizzati, nessuna lavastoviglie da incasso risulta compatibile con questo vano.');
  await expect(page.locator('.qm-result')).not.toContainText('Compatibilità stimata');
  await page.fill('#qm-dish-w', '60');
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
  // Example: 350 × 400 room, double bed with storage frame (176 × 209), nightstands, wardrobe, door.
  await expect(page.locator('#qm-plan-w')).toHaveValue('350');
  await expect(plan.locator('.qm-plan__item')).toHaveCount(5);
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(plan.locator('.qm-result')).toContainText('Letto matrimoniale, passaggio a sinistra: 87 cm (comodo)');
  await expect(plan.locator('.qm-result')).toContainText('Armadio, passaggio davanti: 131 cm (comodo)');
  await expect(plan.locator('.qm-plan__area')).toContainText('14 m²');
  // No ad right below the planner (many buttons): the first ad comes after the next heading.
  expect(await page.locator('#pianta + .qm-ad').count()).toBe(0);

  // Keyboard: move the bed 30 cm down (10 cm steps with Shift): the foot passage shrinks to 101 cm.
  const bed = plan.locator('.qm-plan__item--bed');
  await bed.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowDown');
  await expect(plan.locator('.qm-result')).toContainText('Armadio, passaggio davanti: 101 cm (comodo)');

  // Smaller room: the wardrobe passage becomes tight (hinged doors need 80 cm) and the area note appears.
  await page.fill('#qm-plan-d', '320');
  await page.locator('#qm-plan-d').dispatchEvent('change');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(plan.locator('.qm-plan__area')).toContainText('14 m²');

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

test('room planner: new pieces, saved plan, share link, PNG and living room example', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const items = plan.locator('.qm-plan__item');
  const result = plan.locator('.qm-result');
  for (const kind of ['chest', 'window', 'radiator']) {
    await page.selectOption('#qm-plan-add', kind);
    await plan.locator('.qm-plan__add').click();
    await expect(plan.locator(`.qm-plan__item--${kind}`)).toHaveCount(1);
  }
  await expect(items).toHaveCount(8);
  await expect(result).toContainText('Comò, spazio per aprire i cassetti');
  await expect(result).toContainText('Termosifone, spazio libero davanti');
  await expect(result).toContainText('Finestra: nessun armadio davanti.');

  // Saved in this browser.
  const saved = await page.evaluate(() => localStorage.getItem('qm-plan'));
  expect(saved).toMatch(/^350x400_b,87,0,176,209,0,matrimoniale_/);
  await page.reload();
  await expect(items).toHaveCount(8);

  // PNG download: the module loads on click only.
  const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('planner-png')));
  expect(await loaded()).toBe(false);
  const [download] = await Promise.all([page.waitForEvent('download'), plan.locator('.qm-plan__png').click()]);
  expect(download.suggestedFilename()).toBe('pianta-stanza.png');

  // Living room example: other room size, no bedroom area note.
  await plan.locator('.qm-plan__living').click();
  await expect(page.locator('#qm-plan-d')).toHaveValue('500');
  await expect(result).toHaveAttribute('data-qm-level', 'ok');
  await expect(result).toContainText('Divano, passaggio davanti: 205 cm (comodo)');
  await expect(plan.locator('.qm-plan__area')).not.toContainText('D.M. 5 luglio 1975');

  // A shared link shows its plan and leaves the saved one alone; the page stays canonical.
  const own = await page.evaluate(() => localStorage.getItem('qm-plan'));
  await page.goto('about:blank');
  await page.goto(`/progettare-camera-da-letto/#p=${saved}`);
  await expect(items).toHaveCount(8);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/progettare-camera-da-letto\/$/);
  await plan.locator('.qm-plan__item--bed').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page).toHaveURL(/#p=350x400_b,87,1,/);
  expect(await page.evaluate(() => localStorage.getItem('qm-plan'))).toBe(own);
  await plan.locator('.qm-plan__mine').click();
  await expect(page.locator('#qm-plan-d')).toHaveValue('500');
  await expect(plan.locator('.qm-plan__mine')).toBeHidden();
  expect(errors).toEqual([]);
});

test('planner proposes ready layouts, applies one and goes back', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const cards = plan.locator('.qm-plan__card');
  const saved = () => page.evaluate(() => localStorage.getItem('qm-plan'));
  const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('planner-layouts')));
  // A piece more than the example; the door stays where it is.
  await page.selectOption('#qm-plan-add', 'chest');
  await plan.locator('.qm-plan__add').click();
  await expect(plan.locator('.qm-plan__item')).toHaveCount(6);
  const before = await saved();
  const door = before?.split('_').find((r) => r.startsWith('p,'));
  expect(await loaded()).toBe(false);

  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(cards.first()).toBeVisible();
  expect(await loaded()).toBe(true);
  await cards.first().click();
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(plan.locator('.qm-plan__item')).toHaveCount(6);
  expect(await saved()).not.toBe(before);
  expect(await saved()).toContain(String(door));

  await plan.getByRole('button', { name: 'Torna alla mia disposizione' }).click();
  expect(await saved()).toBe(before);
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'false');

  // Another room: the proposals no longer apply.
  await page.fill('#qm-plan-w', '300');
  await page.locator('#qm-plan-w').dispatchEvent('change');
  await expect(plan.locator('.qm-plan__auto')).toBeHidden();

  // Small room: tells what had to change.
  await plan.locator('.qm-plan__reset').click();
  await page.fill('#qm-plan-d', '300');
  await page.locator('#qm-plan-d').dispatchEvent('change');
  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(plan.locator('.qm-plan__auto')).toContainText('non ci stanno tutti');
  await cards.first().click();
  await expect(plan.locator('.qm-result')).not.toHaveAttribute('data-qm-level', 'bad');
  await expect(cards.first()).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('planner: nightstand without a bed and door wider than the wall give one clear message, route from the door', async ({ page }) => {
  const plan = page.locator('.qm-plan');
  const open = async (/** @type {string} */ code) => {
    await page.goto('about:blank');
    await page.goto(`/progettare-camera-da-letto/#p=${code}`);
    await expect(plan).toHaveClass(/qm-plan--ready/);
  };
  const auto = plan.locator('.qm-plan__auto');
  await open('400x400_n,0,0,45,40,0');
  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(auto).toHaveText('Per posizionare automaticamente il comodino, aggiungi prima un letto.');
  await open('400x400_n,0,0,45,40,0_a,100,0,200,60,0,b,50');
  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(auto).toContainText('Ecco 3 disposizioni possibili senza comodini: per posizionare i comodini, aggiungi prima un letto.');
  await expect(auto).toContainText('Percorso dall\'ingresso non verificato');
  await open('400x400_b,110,0,180,200,0,matrimoniale_p,s,180,35,s');
  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(auto).toContainText('La porta è larga solo 35 cm.');
  await open('400x400_b,110,0,180,200,0,matrimoniale_p,s,180,80,s');
  await plan.getByRole('button', { name: 'Proponi disposizioni' }).click();
  await expect(plan.locator('.qm-plan__card').first()).toBeVisible();
  await expect(auto.locator('.qm-plan__autohead')).toHaveCount(1);
  // E-01: the bed behind a wardrobe with 30 cm to pass, then with 60 cm.
  await open('400x500_b,110,0,180,200,0,matrimoniale_a,30,280,370,60,0,s_p,s,150,80,s');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'warn');
  await expect(plan.locator('.qm-result')).toContainText('Letto matrimoniale: dalla porta non ci si arriva con almeno 50 cm di passaggio.');
  await open('400x500_b,110,0,180,200,0,matrimoniale_a,60,280,340,60,0,s_p,s,150,80,s');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await open('400x400_p,s,0,450,s');
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'bad');
  await expect(plan.locator('.qm-result__list li')).toHaveText(['Porta: è più larga della parete.']);
});

test('bed and wardrobe results open in the planner with the same verdict', async ({ page }) => {
  await page.goto('/misure-letto-matrimoniale/');
  await page.fill('#qm-bed-w', '300');
  await page.fill('#qm-bed-d', '350');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await page.locator('.qm-result a.qm-chip').click();
  await expect(page.locator('#qm-plan-w')).toHaveValue('300');
  await expect(page.locator('#pianta .qm-result')).toHaveAttribute('data-qm-level', 'ok');
  await expect(page.locator('#pianta .qm-result')).toContainText('passaggio a sinistra: 62 cm (comodo)');

  await page.goto('/distanza-letto-armadio/');
  await page.fill('#qm-war-room', '330');
  await page.fill('#qm-war-bed', '205');
  await page.click('#ci-sta button[type="submit"]');
  await expect(page.locator('.qm-result')).toHaveAttribute('data-qm-level', 'warn');
  await page.locator('.qm-result a.qm-chip').click();
  await expect(page.locator('#pianta .qm-result')).toContainText('Armadio, passaggio davanti: 65 cm');
});

test('planner refuses impossible sizes and reports openings that collide (T-29 to T-33)', async ({ page }) => {
  const url = '/progettare-camera-da-letto/';
  const result = page.locator('#pianta .qm-result');
  /** Open a plan link in a fresh page. @param {string} code */
  const open = async (code) => {
    await page.goto('about:blank');
    await page.goto(`${url}#p=${code}`);
  };
  // A bed of a link is never smaller than its mattress; typing a smaller one is refused; tenths are kept.
  await open('400x400_b,100,0,90,180,0,matrimoniale');
  const bed = page.locator('.qm-plan__item--bed');
  await expect(bed).toHaveAttribute('aria-label', /160 × 190 cm/);
  await bed.focus();
  await page.fill('#qm-plan-f0', '159,5');
  await page.press('#qm-plan-f0', 'Tab');
  await expect(page.locator('#qm-plan-f0-err')).toContainText('più piccolo del materasso (160 × 190 cm)');
  await expect(bed).toHaveAttribute('aria-label', /160 × 190 cm/);
  await page.fill('#qm-plan-f0', '170,5');
  await page.press('#qm-plan-f0', 'Tab');
  await expect(page.locator('#qm-plan-f0-err')).toBeEmpty();
  await expect(bed).toHaveAttribute('aria-label', /170,5 × 190 cm/);
  // The spoken name starts with the words drawn on the piece (WCAG 2.5.3, A-1).
  const drawn = (await bed.locator('.qm-plan__label').allTextContents()).join(' ');
  expect(drawn).toBe('Letto 170,5 × 190');
  await expect(bed).toHaveAttribute('aria-label', new RegExp(`^${drawn} cm, matrimoniale\\.`));

  // Room change: a wardrobe on the bottom wall stays on it (U-02).
  await open('350x400_a,75,340,200,60,180,b,50');
  await page.fill('#qm-plan-d', '450');
  await page.press('#qm-plan-d', 'Tab');
  await expect(result).toContainText('Armadio, passaggio davanti: 390 cm');

  await open('400x400_p,s,100,90,s_f,s,110,90,s');
  await expect(result).toHaveAttribute('data-qm-level', 'warn');
  await expect(result).toContainText('si sovrappongono sulla stessa parete');

  await open('400x400_p,s,0,450,s');
  await expect(result).toHaveAttribute('data-qm-level', 'bad');
  await expect(result).toContainText('è più larga della parete');
  await page.locator('.qm-plan__item--door').focus();
  await page.fill('#qm-plan-f0', '420');
  await page.press('#qm-plan-f0', 'Tab');
  await expect(page.locator('#qm-plan-f0-err')).toContainText('la parete misura 400 cm');
});

test('planner: the example and an edited plan survive a smaller room and back, also after a reload (PL-2, PL-3, PL-4)', async ({ page }) => {
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const code = () => page.evaluate(() => localStorage.getItem('qm-plan'));
  const size = async (/** @type {string} */ w, /** @type {string} */ d) => {
    for (const [id, v] of [['w', w], ['d', d]]) {
      await page.fill(`#qm-plan-${id}`, v);
      await page.press(`#qm-plan-${id}`, 'Tab');
    }
  };
  const stands = plan.locator('.qm-plan__item--nightstand');
  await size('250', '300');
  await expect(stands).toHaveCount(0);
  await expect(plan.locator('.qm-plan__status')).toContainText('servono almeno 266 cm');
  await page.reload();
  await size('350', '400');
  await expect(stands).toHaveCount(2);
  await expect(plan.locator('.qm-result')).toHaveAttribute('data-qm-level', 'ok');
  // One centimetre less than the bed with both nightstands: left out, never outside the room.
  for (const [w, n] of /** @type {[string, number][]} */ ([['265', 0], ['265,9', 0], ['266', 2], ['266,5', 2], ['267', 2]])) {
    await size(w, '400');
    await expect(stands).toHaveCount(n);
    await expect(plan.locator('.qm-result')).not.toContainText('esce dalla stanza');
  }
  // Edited plan: same places after smaller and back, whatever field comes first.
  await size('350', '400');
  await plan.locator('.qm-plan__item--wardrobe').focus();
  await page.keyboard.press('ArrowLeft');
  const before = await code();
  await size('250', '300');
  expect(await code()).not.toBe(before);
  await page.fill('#qm-plan-d', '400');
  await page.press('#qm-plan-d', 'Tab');
  await page.fill('#qm-plan-w', '350');
  await page.press('#qm-plan-w', 'Tab');
  expect(await code()).toBe(before);
});

test('planner: undo and redo, also after "Ricomincia" and the living room example (PL-7)', async ({ page }) => {
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const code = () => page.evaluate(() => localStorage.getItem('qm-plan'));
  const undo = plan.locator('.qm-plan__undo');
  const redo = plan.locator('.qm-plan__redo');
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await plan.locator('.qm-plan__item--wardrobe').focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
  const mine = await code();
  await plan.locator('.qm-plan__living').click();
  await expect(plan.locator('.qm-plan__status')).toContainText('«Annulla»');
  await undo.click();
  expect(await code()).toBe(mine);
  await expect(page.locator('#qm-plan-d')).toHaveValue('400');
  await plan.locator('.qm-plan__reset').click();
  expect(await code()).not.toBe(mine);
  await undo.click();
  expect(await code()).toBe(mine);
  // Steps with the arrow keys on one piece are one step back.
  await undo.click();
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await expect(plan.locator('.qm-result')).toContainText('Armadio, passaggio davanti: 131 cm');
  await redo.click();
  expect(await code()).toBe(mine);
  // A new change ends "Ripeti"; undo in a shared plan leaves the own plan alone.
  await undo.click();
  await plan.locator('.qm-plan__item--bed').focus();
  await page.keyboard.press('r');
  await expect(redo).toHaveAttribute('aria-disabled', 'true');
  const own = await code();
  await page.goto('about:blank');
  await page.goto('/progettare-camera-da-letto/#p=400x400_b,100,0,172,199,0,matrimoniale');
  await expect(plan.locator('.qm-plan__item--bed')).toHaveAttribute('aria-label', /172 × 199 cm/);
  await plan.locator('.qm-plan__item--bed').focus();
  await page.keyboard.press('Delete');
  await undo.click();
  await expect(plan.locator('.qm-plan__item--bed')).toHaveCount(1);
  expect(await code()).toBe(own);
});

test('planner: every piece can be resized with the keyboard only (PL-8)', async ({ page }) => {
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const wardrobe = plan.locator('.qm-plan__item--wardrobe');
  await plan.locator('.qm-plan__item--bed').focus();
  for (const kind of ['bed', 'wardrobe', 'door']) {
    const item = plan.locator(`.qm-plan__item--${kind}`);
    await item.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#qm-plan-f0')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(item).toBeFocused();
  }
  await wardrobe.focus();
  await page.keyboard.press('Enter');
  await page.fill('#qm-plan-f0', '150');
  await page.keyboard.press('Escape');
  await expect(wardrobe).toHaveAttribute('aria-label', /150 × 60 cm/);
  // The panel button keeps the focus; Escape on the piece closes the panel; delete moves on.
  const turn = plan.locator('.qm-plan__sel button', { hasText: 'Ruota 90°' });
  await turn.focus();
  await page.keyboard.press('Enter');
  await expect(turn).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(plan.locator('.qm-plan__sel')).toBeHidden();
  await page.keyboard.press('Delete');
  await expect(wardrobe).toHaveCount(0);
  await expect(plan.locator('.qm-plan__item--door')).toBeFocused();
  await expect(plan.locator('.qm-plan__sel')).toBeHidden();
});

test('planner: narrow door, separate area note, numbered pieces and visible messages (PL-5, PL-6, PL-11, C-1)', async ({ page }) => {
  const plan = page.locator('#pianta');
  const result = plan.locator('.qm-result');
  const area = plan.locator('.qm-plan__area');
  const open = async (/** @type {string} */ code) => {
    await page.goto('about:blank');
    await page.goto(`/progettare-camera-da-letto/#p=${code}`);
    await expect(result).toBeVisible();
  };
  const bed = '350x400_b,0,0,176,209,0,matrimoniale';
  await open(`${bed}_p,s,250,40,s`);
  await expect(result).toHaveAttribute('data-qm-level', 'warn');
  await expect(result).toContainText('Porta: passaggio di 40 cm, meno dei 50 cm');
  await open(`${bed}_p,s,250,80,s`);
  await expect(result).toHaveAttribute('data-qm-level', 'ok');
  await plan.locator('.qm-plan__item--door').focus();
  await page.fill('#qm-plan-f1', '81');
  await page.press('#qm-plan-f1', 'Tab');
  await expect(page.locator('#qm-plan-f1-err')).toContainText('non può superare');
  await page.fill('#qm-plan-f1', '49');
  await page.press('#qm-plan-f1', 'Tab');
  await expect(result).toHaveAttribute('data-qm-level', 'warn');
  await expect(page).toHaveURL(/p,s,250,80,s,49$/);
  await page.fill('#qm-plan-f1', '');
  await page.press('#qm-plan-f1', 'Tab');
  await expect(result).toHaveAttribute('data-qm-level', 'ok');
  await expect(page).toHaveURL(/p,s,250,80,s$/);

  // Under 9 m² with comfortable passages: the area is a note outside a green result.
  await open('300x279_b,0,0,176,209,0,matrimoniale');
  await expect(result).toHaveAttribute('data-qm-level', 'ok');
  await expect(result).not.toContainText('m²');
  await expect(area).toContainText('almeno 9 m²');
  await open('236x400_b,0,0,176,209,0,matrimoniale');
  await expect(area).toContainText('se in camera dormono due persone');
  // Too tight is not the same as does not fit.
  await open('225x400_b,0,0,176,209,0,matrimoniale');
  await expect(result.locator('.qm-result__head')).toHaveText('I mobili ci stanno, ma lo spazio per muoversi è troppo poco.');
  await open('350x400_n,0,0,45,40,0_n,20,0,45,40,0');
  await expect(result.locator('.qm-result__head')).toContainText('Così non ci sta');
  await expect(result).toContainText('Comodino 1 e il comodino 2: si sovrappongono.');

  await page.evaluate(() => localStorage.clear());
  await open('rotto');
  await expect(plan.locator('.qm-plan__status')).toContainText('Il link della pianta non è valido');
  await expect(plan.locator('.qm-plan__item')).toHaveCount(5);
  for (let i = 0; i < 7; i++) {
    await page.selectOption('#qm-plan-add', 'nightstand');
    await plan.locator('.qm-plan__add').click();
    await expect(plan.locator('.qm-plan__item')).toHaveCount(6 + i);
  }
  await plan.locator('.qm-plan__add').click();
  await expect(plan.locator('.qm-plan__status')).toBeVisible();
  await expect(plan.locator('.qm-plan__status')).toContainText('al massimo 12 elementi');
});

test('the planner is one tap away: menu, home link, first phone screens (U-1, U-2)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto('/');
  await expect(page.locator('.qm-home__guide a[href$="/progettare-camera-da-letto/"]')).toHaveCount(1);
  expect((await page.locator('.qm-nav').boundingBox())?.height).toBeLessThan(110); // Two rows.
  await page.getByRole('navigation', { name: 'Menu principale' }).getByRole('link', { name: 'Pianta 2D' }).click();
  await expect(page.locator('.qm-nav__link[aria-current]')).toHaveText('Pianta 2D');
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await page.locator('#pianta').boundingBox())?.y).toBeLessThan(812);
});

test('planner on a phone: verdict above the plan, sizes in view after a tap, larger touch area (U-4, U-5)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto('/progettare-camera-da-letto/');
  const plan = page.locator('#pianta');
  const verdict = plan.locator('.qm-plan__verdict');
  await expect(verdict).toHaveText('Ci sta: i passaggi sono comodi.');
  const stage = plan.locator('.qm-plan__stage');
  await stage.scrollIntoViewIfNeeded();
  const stand = plan.locator('.qm-plan__item--nightstand').first();
  const body = await stand.locator('.qm-plan__body').boundingBox();
  if (!body) throw new Error('no nightstand');
  // 7 px below the piece still selects it; the plan itself does not move while the finger is down.
  await page.mouse.click(body.x + body.width / 2, body.y + body.height + 7);
  await expect(stand).toHaveAttribute('aria-pressed', 'true');
  await expect(plan.locator('.qm-plan__sel')).toBeInViewport({ ratio: 0.95 });
  // The touch area never covers another piece: the edge of the bed is still the bed.
  const now = await stand.locator('.qm-plan__body').boundingBox();
  if (!now) throw new Error('no nightstand');
  await page.mouse.click(now.x + now.width + 4, now.y + now.height / 2);
  await expect(plan.locator('.qm-plan__item--bed')).toHaveAttribute('aria-pressed', 'true');
  await page.fill('#qm-plan-w', '225');
  await page.press('#qm-plan-w', 'Tab');
  await expect(verdict).toHaveText((await plan.locator('.qm-result__head').textContent()) ?? '');
});
