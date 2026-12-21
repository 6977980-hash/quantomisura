// @ts-check
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const THEME = '/wp-content/themes/quantomisura';

const BLOCKED = [
  '/',
  '/CLAUDE.md',
  '/README.md',
  '/docs/SPEC.md',
  '/docs/handoffs/phase-0.md',
  '/tooling/package.json',
  '/tooling/package-lock.json',
  '/tooling/composer.json',
  '/tooling/composer.lock',
  '/tooling/phpcs.xml.dist',
  '/tooling/.wp-env.json',
  '/tooling/tests/unit/calc.test.js',
  '/tooling/tests/e2e/mu-plugins/qm-test-fixtures.php',
  '/content/pages/.gitkeep',
  '/.github/workflows/ci.yml',
  '/.htaccess',
  '/functions.php',
  '/inc/content-sync.php',
  '/inc/lib/Parsedown.php',
  '/inc/template.php',
  '/inc/ads.php',
  '/inc/indexnow.php',
  '/inc/launch.php',
  '/tooling/tests/e2e/mu-plugins/qm-test-ads.php',
  '/parts/header.php',
  '/templates/page-misura.php',
  '/front-page.php',
  '/data/items/example.json',
  '/data/items/bed.json',
  '/data/items/fridge.json',
  '/content/sources.json',
  '/content/site.json',
];

const ALLOWED = ['/style.css', '/assets/data/fridge.json', '/assets/css/main.css', '/assets/js/calc.js', '/assets/js/tool.js', '/assets/js/ads.js', '/assets/img/favicon.svg', '/assets/img/logo.png'];

test.describe('theme .htaccess', () => {
  for (const path of BLOCKED) {
    test(`blocks ${path}`, async ({ request }) => {
      const response = await request.get(THEME + path, { maxRedirects: 0 });
      expect(response.status(), `${path} must not be public`).toBe(403);
    });
  }

  for (const path of ALLOWED) {
    test(`serves ${path}`, async ({ request }) => {
      const response = await request.get(THEME + path);
      expect(response.status()).toBe(200);
    });
  }
});

test('XML-RPC is disabled and the users REST endpoint is hidden', async ({ request }) => {
  const users = await request.get('/wp-json/wp/v2/users');
  expect(users.status()).toBe(404);
  /** @param {string} method */
  const call = (method) =>
    request.post('/xmlrpc.php', {
      data: `<?xml version="1.0"?><methodCall><methodName>${method}</methodName><params><param><value>a</value></param><param><value>b</value></param></params></methodCall>`,
      headers: { 'content-type': 'text/xml' },
    });
  const methods = await (await call('system.listMethods')).text();
  expect(methods).not.toContain('pingback.ping');
  expect(methods).not.toContain('wp.getUsersBlogs');
  expect(await (await call('wp.getUsersBlogs')).text()).toContain('<name>faultCode</name>');
});

test('IndexNow key file is served at the site root, other .txt names are not', async ({ request }) => {
  const key = '0123456789abcdef0123456789abcdef'; // set by tests/bin/env-setup.js
  const ok = await request.get(`/${key}.txt`);
  expect(ok.status()).toBe(200);
  expect(ok.headers()['content-type']).toContain('text/plain');
  expect(await ok.text()).toBe(key);
  const wrong = await request.get('/ffffffffffffffffffffffffffffffff.txt');
  expect(wrong.status()).toBe(404);
});

test('feeds, archives and internal search are 404 (pages-only site)', async ({ request }) => {
  for (const path of ['/feed/', '/comments/feed/', '/misura-esempio-letto/feed/', '/category/uncategorized/', '/?s=letto', '/author/admin/', '/2026/']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    expect(response.headers()['content-type'], path).toContain('text/html');
    // Same lean 404 page as everywhere else: no core block stylesheets (audit X-02).
    expect(await response.text(), path).not.toMatch(/wp-block-(?!styles-placeholder)[a-z-]+-(inline-)?css/);
  }
});

test('Search Console verification file is served at the site root, other google*.html names are not', async ({ request }) => {
  const site = JSON.parse(readFileSync(new URL('../../../content/site.json', import.meta.url), 'utf8'));
  const name = site.verification?.google_file;
  test.skip(!name, 'no verification file configured');
  const ok = await request.get(`/${name}.html`);
  expect(ok.status()).toBe(200);
  expect(await ok.text()).toBe(`google-site-verification: ${name}.html`);
  const wrong = await request.get('/google0000000000000000.html');
  expect(wrong.status()).toBe(404);
});
