// @ts-check
// Phase 3: SEO tags, JSON-LD (schema.org lint + Google required fields), robots.txt, sitemap.
import { test, expect } from '@playwright/test';
import { loadVocab, lintJsonLd, nodesOfType, allNodes } from './lib/schema-lint.js';

const BRAND = 'QuantoMisura';

const PAGES = [
  { path: '/', kind: 'home' },
  { path: '/prova-sincronizzazione/', kind: 'page' },
  { path: '/camera-da-letto/', kind: 'hub' },
  { path: '/bagno/', kind: 'hub' },
  { path: '/misura-esempio-letto/', kind: 'misura' },
  { path: '/misura-esempio-armadio/', kind: 'misura' },
  { path: '/privacy-esempio/', kind: 'page' },
];

/** @type {import('./lib/schema-lint.js').Vocab} */
let vocab;
test.beforeAll(async () => {
  vocab = await loadVocab();
});

/**
 * JSON-LD documents in a page.
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<any[]>}
 */
async function jsonLd(page) {
  const texts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return texts.map((t) => JSON.parse(t));
}

/** @param {import('@playwright/test').Page} page */
const robotsMeta = async (page) => (await page.locator('meta[name="robots"]').getAttribute('content')) ?? '';

for (const { path, kind } of PAGES) {
  test(`${path}: title, description, canonical, OG and robots meta`, async ({ page, baseURL }) => {
    await page.goto(path);
    const url = new URL(path, baseURL).href;

    const title = await page.title();
    expect([...title].length, `title "${title}"`).toBeLessThanOrEqual(60);
    if (kind === 'home') expect(title.startsWith(BRAND)).toBe(true);
    else expect(title).toMatch(new RegExp(` \\| ${BRAND}$`));

    const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
    expect(description.length).toBeGreaterThan(0);
    expect([...description].length).toBeLessThanOrEqual(155);

    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);

    const og = async (/** @type {string} */ p) => page.locator(`meta[property="${p}"]`).getAttribute('content');
    expect(await og('og:url')).toBe(url);
    expect(await og('og:locale')).toBe('it_IT');
    expect(await og('og:site_name')).toBe(BRAND);
    expect(await og('og:type')).toBe(kind === 'misura' ? 'article' : 'website');
    expect(await og('og:title')).toBeTruthy();
    expect(await og('og:description')).toBe(description);
    expect(await og('og:image')).toMatch(/\/assets\/img\/.+\.(png|webp|jpe?g)$/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveCount(1);

    const robots = await robotsMeta(page);
    expect(robots).toContain('max-image-preview:large');
    expect(robots).not.toContain('noindex');
  });

  test(`${path}: JSON-LD is valid schema.org with the right nodes`, async ({ page, baseURL }) => {
    await page.goto(path);
    const url = new URL(path, baseURL).href;
    const docs = await jsonLd(page);
    expect(docs).toHaveLength(1);
    const doc = docs[0];
    expect(lintJsonLd(vocab, doc)).toEqual([]);

    // No ratings, reviews or fake people anywhere.
    const json = JSON.stringify(doc);
    expect(json).not.toMatch(/aggregateRating|"review"|"Review"|ratingValue/);

    const [org] = nodesOfType(doc, 'Organization');
    expect(org.name).toBe(BRAND);
    expect(org.url).toBe(new URL('/', baseURL).href);
    expect(org.logo.url).toMatch(/\/assets\/img\/logo\.png$/);
    expect(nodesOfType(doc, 'WebSite')).toHaveLength(1);

    const pageType = kind === 'hub' ? 'CollectionPage' : 'WebPage';
    const [webpage] = nodesOfType(doc, pageType);
    expect(webpage, pageType).toBeTruthy();
    expect(webpage.url).toBe(url);
    expect(webpage.inLanguage).toBe('it-IT');

    // Breadcrumbs: same trail as the visible ones, every item with a URL.
    const crumbs = await page.locator('.qm-crumbs li').allTextContents();
    const lists = nodesOfType(doc, 'BreadcrumbList');
    if (kind === 'home') {
      expect(lists).toHaveLength(0);
    } else {
      expect(lists).toHaveLength(1);
      const items = lists[0].itemListElement;
      expect(items.map((/** @type {any} */ i) => i.name)).toEqual(crumbs.map((c) => c.trim()));
      items.forEach((/** @type {any} */ item, /** @type {number} */ i) => {
        expect(item.position).toBe(i + 1);
        expect(item.item).toMatch(/^http/);
      });
      expect(items.at(-1).item).toBe(url);
      expect(webpage.breadcrumb['@id']).toBe(lists[0]['@id']);
    }

    // Article only on misura pages; author is a real Person or the Organization.
    const articles = nodesOfType(doc, 'Article');
    if (kind === 'misura') {
      expect(articles).toHaveLength(1);
      const a = articles[0];
      expect(a.headline).toBe(await page.locator('h1').textContent());
      expect(a.author['@id']).toMatch(/#(organization|author)$/);
      if (a.author['@id'].endsWith('#author')) {
        const [person] = nodesOfType(doc, 'Person');
        expect(person.name).toBeTruthy();
      }
      expect(Date.parse(a.dateModified)).toBeGreaterThanOrEqual(Date.parse(a.datePublished));
      // Visible byline under the H1: same author and same date as the JSON-LD.
      const byline = page.locator('.qm-byline');
      await expect(byline).toHaveCount(1);
      await expect(byline.locator('time').first()).toHaveAttribute('datetime', a.dateModified.slice(0, 10));
      if (a.author['@id'].endsWith('#author')) {
        const [person] = nodesOfType(doc, 'Person');
        // Linked (rel=author) to the about page when it exists; the fixtures have none.
        await expect(byline).toContainText(`Di ${person.name}`);
        if (person.url) await expect(byline.locator('a[rel="author"]')).toHaveAttribute('href', person.url);
        const [org] = nodesOfType(doc, 'Organization');
        expect(org.founder['@id']).toBe(person['@id']);
      }
    } else {
      expect(articles).toHaveLength(0);
    }

    // The tool: WebApplication on home and misura pages only.
    const apps = nodesOfType(doc, 'WebApplication');
    expect(apps).toHaveLength(kind === 'home' || kind === 'misura' ? 1 : 0);
    expect(await page.locator('.qm-tool').count()).toBe(apps.length);

    // Every @id reference points to a node in the graph.
    const ids = new Set(allNodes(doc).map((n) => n['@id']).filter(Boolean));
    for (const ref of json.matchAll(/\{"@id":"([^"]+)"\}/g)) expect(ids.has(ref[1]), `dangling @id ${ref[1]}`).toBe(true);
  });
}

test('misura page: FAQPage from the "Domande frequenti" H3s, tool named after the item', async ({ page }) => {
  await page.goto('/misura-esempio-letto/');
  const [doc] = await jsonLd(page);
  const [faq] = nodesOfType(doc, 'FAQPage');
  expect(faq['@type']).toEqual(['WebPage', 'FAQPage']);
  expect(faq.mainEntity).toEqual([
    { '@type': 'Question', name: 'Domanda frequente di prova?', acceptedAnswer: { '@type': 'Answer', text: 'Risposta di prova.' } },
  ]);
  expect(nodesOfType(doc, 'WebApplication')[0].name).toBe('Ci sta? – Letto');
  expect(await page.locator('meta[property="article:modified_time"]').getAttribute('content')).toMatch(/^\d{4}-\d{2}-\d{2}T/);
});

test('page without a FAQ section has no FAQPage', async ({ page }) => {
  await page.goto('/misura-esempio-armadio/');
  const [doc] = await jsonLd(page);
  expect(nodesOfType(doc, 'FAQPage')).toHaveLength(0);
});

test('tool state or odd query strings are never indexable; tracking params are fine', async ({ page, baseURL }) => {
  await page.goto('/misura-esempio-letto/?larghezza=300');
  expect(await robotsMeta(page)).toContain('noindex');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new URL('/misura-esempio-letto/', baseURL).href);

  await page.goto('/misura-esempio-letto/?utm_source=newsletter');
  expect(await robotsMeta(page)).not.toContain('noindex');
});

test('404 is noindex, without canonical or JSON-LD', async ({ page }) => {
  const response = await page.goto('/questa-pagina-non-esiste/');
  expect(response?.status()).toBe(404);
  expect(await robotsMeta(page)).toContain('noindex');
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  expect(await page.title()).toBe(`Pagina non trovata | ${BRAND}`);
});

test('robots.txt allows everyone incl. AI crawlers and points to the sitemap', async ({ request, baseURL }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const body = await res.text();
  for (const bot of ['*', 'GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) expect(body).toContain(`User-agent: ${bot}\n`);
  expect(body).not.toMatch(/^Disallow: \/$/m);
  expect(body).toContain('Disallow: /wp-admin/');
  expect(body).toContain(`Sitemap: ${new URL('/wp-sitemap.xml', baseURL).href}`);
});

test('sitemap lists pages only, with lastmod', async ({ request, baseURL }) => {
  const index = await (await request.get('/wp-sitemap.xml')).text();
  const sitemaps = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(sitemaps).toEqual([new URL('/wp-sitemap-posts-page-1.xml', baseURL).href]);
  expect((await request.get('/wp-sitemap-users-1.xml')).status()).toBe(404);
  expect((await request.get('/wp-sitemap-posts-post-1.xml')).status()).toBe(404);

  const pages = await (await request.get('/wp-sitemap-posts-page-1.xml')).text();
  for (const { path } of PAGES) expect(pages).toContain(`<loc>${new URL(path, baseURL).href}</loc>`);
  const urls = [...pages.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  expect(urls.length).toBe(PAGES.length);
  for (const u of urls) expect(u).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}T[^<]+<\/lastmod>/);
});
