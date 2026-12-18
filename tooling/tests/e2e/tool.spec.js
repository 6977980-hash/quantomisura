// @ts-check
// Phase 2: the "Ci sta?" tool with fixture inputs, on mobile and desktop (both projects).
// Expected numbers come from data/items/*.json (see tests/unit/rules.test.js for the maths).
import { test, expect } from '@playwright/test';

/** @param {import('@playwright/test').Page} page */
function watchErrors(page) {
  /** @type {string[]} */
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
  return problems;
}

const result = (/** @type {import('@playwright/test').Page} */ page) => page.locator('#ci-sta .qm-result');

test.describe('bed tool on a misura page', () => {
  test('comfortable room: green, clearances per side, largest bed', async ({ page }) => {
    const problems = watchErrors(page);
    await page.goto('/misura-esempio-letto/');
    await expect(page.locator('#qm-bed-size')).toHaveValue('matrimoniale');
    await expect(page.locator('#qm-tool-type')).toHaveCount(0);
    await page.fill('#qm-bed-w', '290');
    await page.fill('#qm-bed-d', '275');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('Ci sta, con spazio comodo');
    await expect(result(page)).toContainText('Lato sinistro: 60 cm (comodo)');
    await expect(result(page)).toContainText('Ai piedi del letto: 70 cm (comodo)');
    await expect(result(page)).toContainText('Matrimoniale (160 × 190 cm)');
    const compare = result(page).locator('.qm-compare');
    await expect(compare.locator('tbody tr')).toHaveCount(7);
    await expect(compare.locator('.qm-compare__on')).toContainText(/Matrimoniale\s*160 × 190/);
    await expect(result(page)).toContainText('Misure indicative');
    expect(page.url()).not.toContain('?');
    expect(problems).toEqual([]);
  });

  test('too small room, comma decimals and the legal note', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.fill('#qm-bed-w', '169,5');
    await page.fill('#qm-bed-d', '300');
    await page.press('#qm-bed-d', 'Enter');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'bad');
    await expect(result(page)).toContainText('Non ci sta');
    await expect(result(page)).toContainText('almeno 9 m²');
  });

  test('wrong input is flagged next to the field', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.fill('#qm-bed-w', 'abc');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-w')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#qm-bed-w-err')).toContainText('Scrivi un numero');
    await expect(page.locator('#qm-bed-d-err')).toContainText('Inserisci una misura');
    await expect(result(page)).toHaveCount(0);
    await page.fill('#qm-bed-w', '300');
    await page.fill('#qm-bed-d', '300');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-w')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(result(page)).toHaveCount(1);
  });

  test('real bed size smaller than the mattress is refused', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.fill('#qm-bed-w', '300');
    await page.fill('#qm-bed-d', '400');
    await page.locator('.qm-tool__more summary').click();
    await page.fill('#qm-bed-rw', '90');
    await page.fill('#qm-bed-rl', '180');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-rw')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#qm-bed-rw-err')).toContainText('non possono essere più piccole del materasso');
    await expect(result(page)).toHaveCount(0);
    await page.fill('#qm-bed-rw', '170');
    await page.fill('#qm-bed-rl', '');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-rl-err')).toContainText('sia la larghezza sia la lunghezza');
    await page.fill('#qm-bed-rl', '205');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-rw')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(result(page)).toContainText('armadio');
  });

  test('item suffix preselects the size', async ({ page }) => {
    await page.goto('/misura-esempio-armadio/');
    await expect(page.locator('.qm-tool')).toHaveAttribute('data-qm-item', 'bed-francese');
    await expect(page.locator('#qm-bed-size')).toHaveValue('francese');
  });

  test('item data is inlined, nothing is fetched from /data', async ({ page }) => {
    /** @type {string[]} */
    const urls = [];
    page.on('request', (req) => urls.push(req.url()));
    await page.goto('/misura-esempio-letto/');
    const json = await page.locator('#ci-sta .qm-tool__data').textContent();
    expect(Object.keys(JSON.parse(json ?? '{}'))).toEqual(['bed']);
    expect(urls.filter((u) => u.includes('/data/'))).toEqual([]);
  });
});

test.describe('universal tool on the home page', () => {
  test('picker switches panels; mattress, shower tray, door and table', async ({ page }) => {
    const problems = watchErrors(page);
    await page.goto('/');
    const picker = page.locator('#qm-tool-type');
    await expect(picker).toHaveValue('bed');
    await expect(page.locator('[data-qm-panel="mattress"]')).toBeHidden();

    await picker.selectOption('mattress');
    await expect(page.locator('[data-qm-panel="bed"]')).toBeHidden();
    await page.fill('#qm-mat-w', '160');
    await page.fill('#qm-mat-l', '190');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('Ci sta: materasso 160 × 190 cm');

    await picker.selectOption('shower');
    await expect(result(page)).toHaveCount(0);
    await page.fill('#qm-sho-w', '120');
    await page.fill('#qm-sho-d', '80');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('il piatto standard più grande è 80 × 120 cm');
    await expect(result(page)).toContainText('(girato)');

    await picker.selectOption('door');
    await page.fill('#qm-door-w', '90');
    await page.fill('#qm-door-h', '215');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('Ci sta una porta 80 × 210 cm');

    await picker.selectOption('table');
    await page.selectOption('#qm-tab-n', '4');
    await page.selectOption('#qm-tab-shape', 'rettangolare');
    await page.fill('#qm-tab-w', '260');
    await page.fill('#qm-tab-l', '300');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('120 × 80 cm');
    await expect(result(page)).toContainText('90 cm (comodo)');

    await page.selectOption('#qm-tab-shape', 'quadrato');
    await page.selectOption('#qm-tab-n', '8');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');

    await picker.selectOption('wardrobe');
    await page.fill('#qm-war-room', '320');
    await page.fill('#qm-war-bed', '205');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('restano solo 55 cm');
    await expect(result(page)).toContainText('Ti mancano 25 cm');
    await expect(result(page)).toContainText('usiamo 60 cm');
    await page.selectOption('#qm-war-doors', 'scorrevole');
    await page.fill('#qm-war-room', '340');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('restano 75 cm');
    expect(problems).toEqual([]);
  });

  test('result keeps the ad below the tool, never inside it', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.fill('#qm-bed-w', '290');
    await page.fill('#qm-bed-d', '275');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#ci-sta .qm-ad')).toHaveCount(0);
    const tool = await page.locator('.qm-tool').boundingBox();
    const ad = await page.locator('[data-qm-ad="after-tool"]').boundingBox();
    expect((ad?.y ?? 0) - ((tool?.y ?? 0) + (tool?.height ?? 0))).toBeGreaterThanOrEqual(24);
  });
});
