// @ts-check
import { test, expect } from '@playwright/test';
import { HtmlValidate } from 'html-validate';

const PAGES = [
  '/',
  '/prova-sincronizzazione/',
  '/camera-da-letto/',
  '/misura-esempio-letto/',
  '/misura-esempio-armadio/',
  '/privacy-esempio/',
];

// Text WordPress prints when PHP emits warnings/notices with WP_DEBUG_DISPLAY on.
const PHP_ERROR = /(Fatal error|Warning|Notice|Deprecated|Parse error)<\/b>:|PHP (Warning|Notice|Deprecated|Fatal)/;

const htmlvalidate = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: {
    // WordPress core markup we do not control in Phase 0.
    'no-inline-style': 'off',
    'void-style': 'off',
    'no-trailing-whitespace': 'off',
    'attribute-boolean-style': 'off',
    'attribute-empty-style': 'off',
    'long-title': 'off',
    'attr-quotes': 'off', // core prints single-quoted attributes (e.g. meta robots); valid HTML.
  },
});

for (const path of PAGES) {
  test(`${path} loads clean`, async ({ page }) => {
    /** @type {string[]} */
    const problems = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`console ${msg.type()}: ${msg.text()}`);
    });
    page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
    page.on('requestfailed', (req) => problems.push(`request failed: ${req.url()}`));

    const response = await page.goto(path, { waitUntil: 'load' });
    expect(response?.status(), 'HTTP status').toBe(200);

    const html = await response?.text() ?? '';
    expect(html, 'PHP warnings/notices in output').not.toMatch(PHP_ERROR);
    expect(html).toMatch(/<html lang="it-IT"/);

    // Front-end cleanup: no jQuery, emoji, block library CSS or generator tag for visitors.
    expect(html).not.toContain('jquery');
    expect(html).not.toContain('wp-emoji');
    expect(html).not.toContain('wp-block-library');
    expect(html).not.toContain('name="generator"');

    // Security headers.
    const headers = response?.headers() ?? {};
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');

    // Valid HTML.
    const report = await htmlvalidate.validateString(html);
    const messages = report.results.flatMap((r) => r.messages.map((m) => `${m.ruleId} (line ${m.line}): ${m.message}`));
    expect(messages, 'HTML validation').toEqual([]);

    expect(problems).toEqual([]);
  });
}

test('content sync turned the Markdown fixture into a WordPress page', async ({ page }) => {
  await page.goto('/prova-sincronizzazione/');
  await expect(page.locator('h1')).toHaveText('Pagina di prova sincronizzazione');
  await expect(page.locator('main table td').first()).toHaveText('Esempio A');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Pagina di test usata solo nei controlli automatici (wp-env).',
  );
});

test('unknown URL returns a clean 404', async ({ page }) => {
  const response = await page.goto('/questa-pagina-non-esiste/');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Pagina non trovata');
});
