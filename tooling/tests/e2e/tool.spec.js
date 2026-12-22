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
    // Default bed type "con contenitore" (Ali 2026-12-20): 160 × 190 + 16 / 19 cm (study median of this size, D-1) = 176 × 209.
    await expect(page.locator('#qm-bed-type')).toHaveValue('contenitore');
    await page.fill('#qm-bed-w', '296');
    await page.fill('#qm-bed-d', '279');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('Ci sta, con spazio comodo');
    await expect(result(page)).toContainText('Lato sinistro: 60 cm (comodo)');
    await expect(result(page)).toContainText('Ai piedi del letto: 70 cm (comodo)');
    await expect(result(page)).toContainText('più grande che ci sta comodo: Matrimoniale lungo (160 × 200 cm)');
    const compare = result(page).locator('.qm-compare');
    await expect(compare.locator('tbody tr')).toHaveCount(12);
    await expect(compare.locator('.qm-compare__on')).toContainText(/Matrimoniale\s*160 × 190/);
    await expect(result(page)).toContainText('Ingombro stimato del letto: 176 × 209 cm');
    // I-06: the 19 real 160 × 190 beds of the study, each with its own outer size.
    await expect(result(page)).toContainText('dei 154 letti in vendita in Italia del nostro studio, 19 sono per materasso 160 × 190 cm. Con il loro ingombro reale, in questa stanza 4 ci stanno comodi, 14 ci stanno ma stretti e 1 non ci sta');
    await expect(result(page)).toContainText('Misure indicative');
    expect(page.url()).not.toContain('?');

    // An upholstered bed is bigger (+34 / +20 cm for this size): same room, sides just tight.
    await page.selectOption('#qm-bed-type', 'imbottito');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('Ingombro stimato del letto: 194 × 210 cm');
    await expect(result(page)).toContainText('Lato sinistro: 51 cm (stretto)');
    await expect(result(page)).toContainText('Ai piedi del letto: 69 cm (stretto)');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('la mediana di 10 letti');
    expect(problems).toEqual([]);
  });

  test('too small room, comma decimals and the legal note', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.fill('#qm-bed-w', '167,5');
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

    // T-10: a square table for 8 is not offered.
    await page.selectOption('#qm-tab-shape', 'quadrato');
    await expect(page.locator('#qm-tab-n option[value="8"]')).toBeDisabled();
    await page.selectOption('#qm-tab-shape', 'rettangolare');
    await page.selectOption('#qm-tab-n', '8');
    await expect(page.locator('#qm-tab-shape option[value="quadrato"]')).toBeDisabled();
    await page.selectOption('#qm-tab-n', '4');
    await page.fill('#qm-tab-w', '240');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('80 cm (sufficiente)');
    await expect(result(page)).toContainText('80 cm è il minimo');

    await picker.selectOption('chair');
    await page.fill('#qm-cha-table', '72');
    await page.fill('#qm-cha-seat', '45');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('Ci sta, ma al limite: tra seduta e piano restano 27 cm');
    await page.fill('#qm-cha-under', '44');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'bad');
    await expect(result(page)).toContainText('Le gambe non entrano sotto');
    await page.fill('#qm-cha-seat', '80');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-cha-seat-err')).toHaveText('La seduta deve essere più bassa del tavolo.');

    await picker.selectOption('wardrobe');
    await page.fill('#qm-war-room', '320');
    await page.fill('#qm-war-bed', '205');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('il passaggio è di 55 cm: davanti all\'anta aperta lo spazio è solo di 5 cm');
    await expect(result(page)).toContainText('Ti mancano 25 cm');
    await expect(result(page)).toContainText('usiamo 60 cm');
    await page.selectOption('#qm-war-doors', 'scorrevole');
    await page.fill('#qm-war-room', '340');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('restano 75 cm');

    await picker.selectOption('washer');
    await page.fill('#qm-was-w', '65');
    await page.fill('#qm-was-d', '65');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('entra una lavatrice standard da 60 cm');
    await expect(result(page)).toContainText('Altezza non inserita');
    await page.fill('#qm-was-w', '60');
    await page.fill('#qm-was-d', '60');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('senza lo spazio consigliato');
    await page.fill('#qm-was-w', '45');
    await page.fill('#qm-was-d', '65');
    await page.fill('#qm-was-h', '90');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'bad');
    await expect(result(page)).toContainText('il coperchio non si aprirebbe');
    expect(problems).toEqual([]);
  });

  test('audit fixes: 90 × 200 mattress, 90 × 208 door, metres typed as cm', async ({ page }) => {
    const problems = watchErrors(page);
    await page.goto('/');
    const picker = page.locator('#qm-tool-type');

    await page.fill('#qm-bed-w', '3,50');
    await page.fill('#qm-bed-d', '1.600');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-bed-w-err')).toContainText('Sembra una misura in metri');
    await expect(page.locator('#qm-bed-d')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(result(page)).toHaveCount(0);

    await picker.selectOption('mattress');
    await page.fill('#qm-mat-w', '90');
    await page.fill('#qm-mat-l', '200');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page)).toContainText('Ci sta: materasso 90 × 200 cm');
    await page.fill('#qm-mat-w', '190');
    await page.fill('#qm-mat-l', '160');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('Ci sta: materasso 160 × 190 cm');

    await picker.selectOption('door');
    await page.fill('#qm-door-w', '90');
    await page.fill('#qm-door-h', '208');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('Ci sta una porta 80 × 200 cm');
    await page.fill('#qm-door-w', '80');
    await page.fill('#qm-door-h', '210');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('Ci sta una porta 70 × 200 cm');
    await page.fill('#qm-door-w', '60');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'bad');
    await expect(result(page)).toContainText('hai misurato la porta invece del foro');
    expect(problems).toEqual([]);
  });

  test('audit 2026-12-21: appliances, doors, shower, wardrobe, stale result', async ({ page }) => {
    const problems = watchErrors(page);
    await page.goto('/');
    const picker = page.locator('#qm-tool-type');

    // T-13: 90 × 190 and 80 × 200 can be chosen.
    await expect(page.locator('#qm-bed-size option[value="singolo-largo"]')).toHaveText(/Singolo largo/);
    await expect(page.locator('#qm-bed-size option[value="singolo-200"]')).toHaveCount(1);

    // T-22: a result that no longer matches the inputs is marked.
    await page.fill('#qm-bed-w', '350');
    await page.fill('#qm-bed-d', '400');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await page.fill('#qm-bed-w', '100');
    await expect(result(page)).toHaveClass(/qm-result--stale/);
    await expect(result(page)).toContainText('Le misure sono cambiate');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).not.toHaveClass(/qm-result--stale/);

    // T-11: 60 × 45 under a worktop: up to 8 kg, not the one 12 kg sheet.
    await picker.selectOption('washer');
    await page.fill('#qm-was-w', '0,6');
    await page.fill('#qm-was-d', '45');
    await page.click('#ci-sta button[type="submit"]');
    await expect(page.locator('#qm-was-w-err')).toContainText('Sembra una misura in metri');
    await page.fill('#qm-was-w', '60');
    await page.fill('#qm-was-h', '90');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('fino a 8 kg');
    await expect(result(page)).not.toContainText('12 kg');

    // T-12: a 59 cm built-in niche: only a few odd sheets, no "60 cm" headline.
    await picker.selectOption('dishwasher');
    await page.fill('#qm-dish-w', '59');
    await page.fill('#qm-dish-h', '80');
    await page.fill('#qm-dish-d', '55');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page).locator('.qm-result__head')).toContainText('pochi modelli particolari');
    await expect(result(page).locator('.qm-result__head')).not.toContainText('60 cm');

    // T-14 / T-21: clear width note; an opening bigger than any standard one.
    await picker.selectOption('door');
    await page.fill('#qm-door-w', '90');
    await page.fill('#qm-door-h', '215');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toContainText('luce netta');
    await expect(result(page)).toContainText('non basta per l\'ingresso');
    await page.fill('#qm-door-w', '160');
    await page.fill('#qm-door-h', '270');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page).locator('.qm-result__head')).toContainText('troppo grande per una porta standard');
    await expect(result(page)).toContainText('più grande di quello della porta standard più grande (circa 100 × 215 cm)');

    // T-16: 68 × 68 gives 65 × 65, under the recommended 70 × 70.
    await picker.selectOption('shower');
    await page.fill('#qm-sho-w', '68');
    await page.fill('#qm-sho-d', '68');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('misura minima consigliata per una doccia è 70 × 70 cm');

    // T-20: a 90 cm hinged door in a 90 cm passage touches the bed.
    await picker.selectOption('wardrobe');
    await page.fill('#qm-war-room', '350');
    await page.fill('#qm-war-bed', '200');
    await page.fill('#qm-war-door', '90');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('Con le ante chiuse restano 90 cm, ma l\'anta aperta tocca il letto: davanti restano 0 cm e non si passa.');
    await expect(page.locator('#qm-war-bed-hint')).toContainText('circa 209 cm');
    // T-28: a door 1 cm narrower than the passage opens, but nobody can pass in front of it.
    await page.fill('#qm-war-door', '89');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page)).toContainText('Passaggio tra letto e armadio con le ante chiuse: 90 cm (comodo)');
    await expect(result(page)).toContainText('Davanti all\'anta aperta (89 cm): 1 cm');

    // T-26: 5 cm for the thighs is not comfortable.
    await picker.selectOption('chair');
    await page.fill('#qm-cha-table', '75');
    await page.fill('#qm-cha-seat', '45');
    await page.fill('#qm-cha-under', '50');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'warn');
    await expect(result(page).locator('.qm-result__head')).toContainText('Poco spazio per le gambe');

    // T-27: the nearest standard mattress is 1 cm too big.
    await picker.selectOption('mattress');
    await page.fill('#qm-mat-w', '159');
    await page.fill('#qm-mat-l', '190');
    await page.click('#ci-sta button[type="submit"]');
    await expect(result(page).locator('.qm-result__head')).toContainText('Il più vicino è 160 × 190 cm, ma è più grande della rete di 1 cm in larghezza');
    expect(problems).toEqual([]);
  });

  test('phase 3: fridge fetched on demand, example buttons, copy result', async ({ page, context }) => {
    const problems = watchErrors(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    /** @type {string[]} */
    const urls = [];
    page.on('request', (req) => urls.push(req.url()));
    await page.goto('/');
    const picker = page.locator('#qm-tool-type');

    // I-03: the fridge is on the picker, its data is not inlined and is fetched only when chosen.
    const inline = await page.locator('#ci-sta .qm-tool__data').textContent();
    expect(Object.keys(JSON.parse(inline ?? '{}'))).not.toContain('fridge');
    expect(urls.filter((u) => u.includes('fridge.json'))).toEqual([]);
    const fetched = page.waitForResponse((res) => res.url().includes('/assets/data/fridge.json') && res.ok());
    await picker.selectOption('fridge');
    await fetched;

    // I-04: an example fills the fields and runs the check.
    await page.locator('[data-qm-panel="fridge"] .qm-chip', { hasText: 'Spazio medio' }).click();
    await expect(page.locator('#qm-fri-w')).toHaveValue('70');
    await expect(result(page)).toHaveAttribute('data-qm-level', 'ok');
    await expect(result(page).locator('.qm-result__head')).toContainText('frigorifero standard da 60 cm');
    await page.locator('[data-qm-panel="fridge"] .qm-chip', { hasText: 'Nicchia da incasso' }).click();
    await expect(page.locator('#qm-fri-type')).toHaveValue('incasso');
    await expect(result(page).locator('.qm-result__head')).toContainText('frigorifero da incasso');

    // I-05: the result is copied as plain text with the inputs and the page address.
    await result(page).locator('.qm-result__copy').click();
    await expect(result(page).locator('.qm-result__copy')).toHaveText('Copiato');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('Larghezza dello spazio (cm): 56');
    expect(copied).toContain('Ci sta un frigorifero da incasso');
    expect(copied).not.toContain('Copia risultato');
    expect(copied.trim().split('\n').pop()).toMatch(/^http:\/\/localhost:8888\/$/);

    // An example empties the panel's other fields (no height left over under a worktop).
    await picker.selectOption('washer');
    await page.locator('[data-qm-panel="washer"] .qm-chip', { hasText: 'Sotto un piano' }).click();
    await expect(page.locator('#qm-was-h')).toHaveValue('85');
    await page.locator('[data-qm-panel="washer"] .qm-chip', { hasText: 'Spazio piccolo' }).click();
    await expect(page.locator('#qm-was-h')).toHaveValue('');
    await expect(result(page)).toContainText('carica dall\'alto');

    await picker.selectOption('dishwasher');
    await page.locator('[data-qm-panel="dishwasher"] .qm-chip', { hasText: 'Vano da 45 cm' }).click();
    await expect(result(page).locator('.qm-result__head')).toContainText('slim da 45 cm');
    expect(problems).toEqual([]);
  });

  test('bed in the centre: comparison shows sides and head gap apart', async ({ page }) => {
    await page.goto('/misura-esempio-letto/');
    await page.selectOption('#qm-bed-size', 'una-piazza-e-mezza');
    await page.fill('#qm-bed-w', '300');
    await page.fill('#qm-bed-d', '350');
    await page.selectOption('#qm-bed-pos', 'centro');
    await page.click('#ci-sta button[type="submit"]');
    const compare = result(page).locator('.qm-compare');
    await expect(compare.locator('thead')).toContainText('Dietro la testata');
    const single = compare.locator('tbody tr').filter({ hasText: /Singolo\s*80 × 190/ });
    // Singolo 80 × 190 (few study beds: general median) + default frame (+12 / +9) = 92 × 199: (300 − 92) / 2 = 104, (350 − 199) / 2 = 75,5.
    await expect(single.locator('td').nth(0)).toHaveText('104');
    await expect(single.locator('td').nth(2)).toHaveText('75,5');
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
